// « Demander un compte » sur l'écran de connexion, puis validation par l'administrateur Vigie
// dans Réglages > Demandes de compte (vrai serveur Vigie lancé en local, BOAMP simulé).
"use strict";
const { test, expect } = require("@playwright/test");
const crypto = require("crypto");
const fs = require("fs"), path = require("path");
const { demarrerServeur } = require("../../server/test/aide");

const SERVEUR = "https://vigie-marches-dce.onrender.com";
const BOAMP = JSON.parse(fs.readFileSync(path.join(__dirname, "donnees", "boamp.json"), "utf8"));
const empreinte = mdp => { const sel = crypto.randomBytes(8).toString("hex"); return sel + ":" + crypto.scryptSync(mdp, sel, 32).toString("hex"); };

let serveur;
test.beforeAll(async () => {
  serveur = await demarrerServeur({
    ORIGINES_TEST: "http://localhost:4173",
    VIGIE_COMPTES: JSON.stringify([{ e: "farid@exemple.fr", n: "Farid", r: "admin", h: empreinte("motdepasse-farid"), v: 1, c: "2026-11-20" }]),
  });
});
test.afterAll(() => serveur && serveur.arreter());

async function preparer(page) {
  await page.route(u => !u.href.startsWith("http://localhost"), async route => {
    const u = route.request().url();
    if (u.startsWith(SERVEUR + "/plateformes")) return route.fulfill({ json: { ok: true, plateformes: [] }, headers: { "Access-Control-Allow-Origin": "*" } });
    if (u.startsWith(SERVEUR)) {
      const r = await route.fetch({ url: serveur.base + u.slice(SERVEUR.length), headers: { ...route.request().headers(), origin: "http://localhost:4173" } });
      return route.fulfill({ response: r });
    }
    if (u.includes("/catalog/datasets/boamp/records")) return route.fulfill({ json: BOAMP, headers: { "Access-Control-Allow-Origin": "*" } });
    if (u.includes("cdnjs.cloudflare.com")) return route.fulfill({ body: "window.JSZip=function(){};", contentType: "text/javascript" });
    return route.abort();
  });
}
async function seConnecter(page, email, motdepasse, url = "/index.html") {
  await page.goto(url);
  await page.fill(".cx-voile input[name=email]", email);
  await page.fill(".cx-voile input[name=motdepasse]", motdepasse);
  await page.click(".cx-voile button[type=submit]");
  await expect(page.locator(".cx-voile")).toHaveCount(0);
}

test("un visiteur demande un compte, l'administrateur le valide dans Réglages, le visiteur se connecte", async ({ page, browser }) => {
  const erreurs = []; page.on("pageerror", e => erreurs.push(e.message));
  await preparer(page);

  // 1) la demande, depuis l'écran de connexion
  await page.goto("/index.html");
  await page.click(".cx-voile a:has-text('Demander un compte')");
  const v = page.locator(".cx-voile");
  await expect(v).toContainText("Demander un compte");
  await v.locator("input[name=nom]").fill("Paul Martin");
  await v.locator("input[name=societe]").fill("BTP Martin");
  await v.locator("input[name=email]").fill("paul@btp-martin.fr");
  await v.locator("input[name=telephone]").fill("06 11 22 33 44");
  await v.locator("textarea[name=message]").fill("Nous répondons aux marchés de plomberie.");
  await v.locator("input[name=motdepasse]").fill("motdepasse-paul");
  await v.locator("input[name=confirmation]").fill("motdepasse-paul");
  await v.locator("button[type=submit]").click();
  await expect(v.locator(".cx-msg.ok")).toContainText("Demande envoyée");
  if (process.env.CAPTURES) await page.screenshot({ path: process.env.CAPTURES + "/1-demande.png" });

  // pas encore de connexion possible
  await v.locator("a:has-text('Retour à la connexion')").click();
  await page.fill(".cx-voile input[name=email]", "paul@btp-martin.fr");
  await page.fill(".cx-voile input[name=motdepasse]", "motdepasse-paul");
  await page.click(".cx-voile button[type=submit]");
  await expect(page.locator(".cx-voile .cx-msg.err")).toContainText("incorrect");

  // 2) l'administrateur ouvre le lien du mail (#demandes) : Réglages s'ouvre sur les demandes
  const ctx2 = await browser.newContext();
  const p2 = await ctx2.newPage();
  p2.on("pageerror", e => erreurs.push(e.message));
  await preparer(p2);
  await p2.goto("/index.html#demandes");
  await p2.fill(".cx-voile input[name=email]", "farid@exemple.fr");
  await p2.fill(".cx-voile input[name=motdepasse]", "motdepasse-farid");
  await p2.click(".cx-voile button[type=submit]");
  const encart = p2.locator("#encartDemandes");
  await expect(encart).toBeVisible();
  await expect(p2.locator(".onglet[data-vue=reglages] .cx-pastille-dem")).toHaveText("1");
  const dem = encart.locator(".cx-demande[data-email='paul@btp-martin.fr']");
  await expect(dem).toContainText("BTP Martin");
  await expect(dem).toContainText("06 11 22 33 44");
  await expect(dem.locator("select").first()).toHaveValue("nouvelle");
  await expect(dem.locator("select").nth(1)).toHaveValue("gerant");
  if (process.env.CAPTURES) await encart.screenshot({ path: process.env.CAPTURES + "/2-reglages.png" });
  await dem.locator("button:has-text('Valider')").click();
  await expect(encart.locator(".cx-msg.ok")).toContainText("Compte de paul@btp-martin.fr ouvert");
  await expect(encart).toContainText("Aucune demande en attente");
  expect(await encart.evaluate(e => [...e.childNodes].some(n => n.nodeType === 3))).toBe(false); // pas de texte « null » parasite
  await expect(p2.locator(".onglet[data-vue=reglages] .cx-pastille-dem")).toHaveCount(0);
  await ctx2.close();

  // 3) le demandeur se connecte avec le mot de passe qu'il a choisi
  await page.fill(".cx-voile input[name=motdepasse]", "motdepasse-paul");
  await page.click(".cx-voile button[type=submit]");
  await expect(page.locator(".cx-voile")).toHaveCount(0);
  await expect(page.locator("#encartDemandes")).toBeHidden(); // réservé à l'administrateur Vigie
  expect(erreurs).toEqual([]);
});

test("une demande arrivée pendant que Vigie est ouvert apparaît en ouvrant l'onglet Réglages", async ({ page }) => {
  await preparer(page);
  await seConnecter(page, "farid@exemple.fr", "motdepasse-farid");
  await page.click(".onglet[data-vue=reglages]");
  await expect(page.locator("#encartDemandes")).toContainText("Aucune demande en attente");
  const r = await serveur.appel("/compte/demande", { corps: { nom: "Léa", societe: "Elec Plus", email: "lea@elec-plus.fr", motdepasse: "motdepasse-lea" } });
  expect(r.statut).toBe(200);
  await page.click(".onglet[data-vue=recherche]");
  await page.click(".onglet[data-vue=reglages]");
  await expect(page.locator("#encartDemandes .cx-demande[data-email='lea@elec-plus.fr']")).toBeVisible();
});

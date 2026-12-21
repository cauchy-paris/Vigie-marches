// Réglages communs de la société : l'administrateur règle le drive et le profil, le collaborateur
// les retrouve à sa connexion (vrai serveur Vigie lancé en local, BOAMP simulé).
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
    VIGIE_COMPTES: JSON.stringify({ v: 2, societes: [{ id: "soc_c", nom: "Cauchy" }], comptes: [
      { e: "farid@exemple.fr", n: "Farid", r: "admin", s: "soc_c", h: empreinte("motdepasse-farid"), v: 1, c: "2026-11-20" },
      { e: "julie@exemple.fr", n: "Julie", r: "utilisateur", s: "soc_c", h: empreinte("motdepasse-julie"), v: 1, c: "2026-11-20" }] }),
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
async function seConnecter(page, email, motdepasse) {
  await page.goto("/index.html");
  await page.fill(".cx-voile input[name=email]", email);
  await page.fill(".cx-voile input[name=motdepasse]", motdepasse);
  await page.click(".cx-voile button[type=submit]");
  await expect(page.locator(".cx-voile")).toHaveCount(0);
}
const OD = { lien: "https://x-my.sharepoint.com/:f:/abc", driveId: "d1", id: "i1", nom: "01_Appel d'offres", webUrl: "https://x-my.sharepoint.com/abc" };
const PROFIL = { metiers: ["m:plomberie"], deps: ["75", "92"], types: [], min: 0, max: 0, favoris: "", exclus: "" };

test("le drive et le profil réglés par l'administrateur s'appliquent au collaborateur", async ({ page, browser }) => {
  const erreurs = []; page.on("pageerror", e => erreurs.push(e.message));
  await preparer(page);
  await seConnecter(page, "farid@exemple.fr", "motdepasse-farid");
  const encart = page.locator("#encartSociete");
  await expect(encart).toContainText("Réglages communs de la société « Cauchy »");
  // l'administrateur choisit son dossier et son profil : ils partent au serveur quelques secondes plus tard
  await page.evaluate(([od, p]) => { localStorage.setItem("vigie.onedrive.v1", JSON.stringify(od)); localStorage.setItem("vigie.profil.v1", JSON.stringify(p)); }, [OD, PROFIL]);
  await expect(encart).toContainText("dossier « 01_Appel d'offres »", { timeout: 10000 });
  await expect(encart).toContainText("1 métier(s), 2 département(s)");

  // la collaboratrice, sur un autre navigateur, avec un ancien réglage à elle
  const ctx2 = await browser.newContext();
  const p2 = await ctx2.newPage();
  p2.on("pageerror", e => erreurs.push(e.message));
  await preparer(p2);
  await p2.addInitScript(() => { if (!sessionStorage.getItem("fait")) { sessionStorage.setItem("fait", "1"); localStorage.setItem("vigie.onedrive.v1", JSON.stringify({ nom: "Mon dossier perso" })); } });
  await seConnecter(p2, "julie@exemple.fr", "motdepasse-julie");
  await expect.poll(() => p2.evaluate(() => JSON.parse(localStorage.getItem("vigie.onedrive.v1") || "{}").nom)).toBe("01_Appel d'offres");
  expect(await p2.evaluate(() => JSON.parse(localStorage.getItem("vigie.profil.v1")).deps)).toEqual(["75", "92"]);
  await p2.click(".onglet[data-vue=reglages]");
  const e2 = p2.locator("#encartSociete");
  await expect(e2).toContainText("définis par l'administrateur de votre société");
  await expect(e2).toContainText("Farid");
  await expect(e2.locator("button:has-text('Envoyer mes réglages')")).toHaveCount(0);
  expect(await e2.evaluate(e => [...e.childNodes].some(n => n.nodeType === 3))).toBe(false); // pas de texte « null » parasite
  if (process.env.CAPTURES) await e2.screenshot({ path: process.env.CAPTURES + "/3-societe.png" });

  // un changement local de la collaboratrice est remplacé par celui de la société à l'ouverture suivante
  await p2.evaluate(() => localStorage.setItem("vigie.onedrive.v1", JSON.stringify({ nom: "Autre" })));
  await p2.reload();
  await expect.poll(() => p2.evaluate(() => JSON.parse(localStorage.getItem("vigie.onedrive.v1") || "{}").nom)).toBe("01_Appel d'offres");
  await ctx2.close();
  expect(erreurs).toEqual([]);
});

test("l'administrateur Vigie ouvre l'espace d'une société : comptes, réglages communs, notes de suivi", async ({ page }) => {
  const erreurs = []; page.on("pageerror", e => erreurs.push(e.message));
  await preparer(page);
  await seConnecter(page, "farid@exemple.fr", "motdepasse-farid");
  await page.click("#btnCompte");
  await page.click(".cx-menu button:has-text('Gérer les comptes')");
  const gestion = page.locator("dialog.cx-dlg").first();
  await gestion.locator("tr:has-text('Cauchy') button:has-text('Espace')").click();
  const espace = page.locator("dialog.cx-dlg:has-text('Espace de « Cauchy »')");
  await expect(espace).toContainText("julie@exemple.fr");
  await expect(espace).toContainText("Dossier de réponse (drive)");
  await espace.locator("textarea").fill("Contrat annuel, contact : Farid.");
  await espace.locator("button:has-text('Enregistrer les notes')").click();
  await expect(espace.locator(".cx-msg.ok")).toContainText("Notes enregistrées");
  if (process.env.CAPTURES) await espace.screenshot({ path: process.env.CAPTURES + "/4-espace.png" });
  await espace.locator(".cx-fermer").click();
  await gestion.locator("tr:has-text('Cauchy') button:has-text('Espace')").click();
  await expect(page.locator("dialog.cx-dlg:has-text('Espace de « Cauchy »') textarea")).toHaveValue("Contrat annuel, contact : Farid.");
  expect(erreurs).toEqual([]);
});

test("un compte déplacé dans une autre société perd les réglages de l'ancienne et ne les lui transmet pas", async ({ page }) => {
  const erreurs = []; page.on("pageerror", e => erreurs.push(e.message));
  await preparer(page);
  const A = (await serveur.appel("/compte/connexion", { corps: { email: "farid@exemple.fr", motdepasse: "motdepasse-farid" } })).json.jeton;
  // le drive de Cauchy est réglé
  await serveur.appel("/compte/reglages", { jeton: A, corps: { cles: { "vigie.onedrive.v1": JSON.stringify(OD) } } });
  await serveur.appel("/compte/creer", { jeton: A, corps: { nom: "Commercial 4G", email: "commercial@4g.fr", role: "utilisateur" } }).then(async r => {
    // mot de passe provisoire : on le remplace pour se connecter simplement
    const j = (await serveur.appel("/compte/connexion", { corps: { email: "commercial@4g.fr", motdepasse: r.json.motdepasse } })).json.jeton;
    await serveur.appel("/compte/motdepasse", { jeton: j, corps: { ancien: r.json.motdepasse, nouveau: "motdepasse-4g-ok" } });
  });
  await page.goto("/index.html");
  await page.fill(".cx-voile input[name=email]", "commercial@4g.fr");
  await page.fill(".cx-voile input[name=motdepasse]", "motdepasse-4g-ok");
  await page.click(".cx-voile button[type=submit]");
  await expect(page.locator(".cx-voile")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("vigie.onedrive.v1") || "{}").nom)).toBe("01_Appel d'offres");

  // l'administrateur Vigie crée la société 4G et y déplace le compte comme administrateur de la société
  const soc = (await serveur.appel("/compte/societe/creer", { jeton: A, corps: { nom: "4G Ingénierie" } })).json.societe;
  expect((await serveur.appel("/compte/modifier", { jeton: A, corps: { email: "commercial@4g.fr", societe: soc.id, role: "gerant" } })).statut).toBe(200);

  await page.reload();
  await expect(page.locator("#encartSociete")).toContainText("Réglages communs de la société « 4G Ingénierie »");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("vigie.onedrive.v1"))).toBeNull();
  await page.waitForTimeout(4000); // laisse passer un éventuel envoi au serveur
  const r = await serveur.appel("/compte/societe/espace?id=" + soc.id, { jeton: A });
  expect(r.json.reglages).toEqual({});
  expect(erreurs).toEqual([]);
});

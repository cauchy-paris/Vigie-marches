// « J'y réponds » : la personne qui répond est demandée, puis le dossier est créé avec ses sous-dossiers.
"use strict";
const { test, expect, ouvrir } = require("./commun");

async function preparer(page) {
  await page.route(/exceljs/, route => route.fulfill({ path: require.resolve("exceljs/dist/exceljs.min.js"), contentType: "text/javascript" }));
  await page.addInitScript(() => { if (window.FileSystemHandle) { FileSystemHandle.prototype.queryPermission = async () => "granted"; FileSystemHandle.prototype.requestPermission = async () => "granted"; } });
  await ouvrir(page);
  // dossier du PC simulé : le dossier privé du navigateur
  await page.evaluate(() => { window.idbGet = (orig => async k => k === "racine" ? navigator.storage.getDirectory() : orig(k))(idbGet); });
}
const carte = page => page.locator('#liste .carte[data-id="26-123456"]');

test("J'y réponds : « Qui répond ? », nom sur l'encart, dossier avec les 6 sous-dossiers", async ({ page, erreurs }) => {
  await preparer(page);
  await carte(page).locator("button.statut[data-s=reponse]").click();
  const boite = page.locator(".qui-repond");
  await expect(boite).toBeVisible();
  await expect(boite.locator("input")).toHaveValue("Test"); // nom du compte proposé
  await expect(boite).toContainText("00_DCE, 01_Etudes, 02_Candidature, 03_Offre, 04_Contrôle, 05_Depot");
  await boite.locator("input").fill("Farid D.");
  await boite.locator("button[type=submit]").click();
  await expect(boite).toHaveCount(0);
  await expect(carte(page).locator("button.statut[data-s=reponse]")).toHaveAttribute("aria-pressed", "true");
  await expect(carte(page).locator(".responsable-nom")).toHaveText("Farid D.");
  expect(await page.evaluate(() => [statuts["26-123456"].qui, collaborateurDe("26-123456")])).toEqual(["Farid D.", "Farid D."]);

  // dossier de la consultation à la racine, avec ses sous-dossiers
  await expect.poll(() => page.evaluate(async () => {
    const racine = await navigator.storage.getDirectory();
    for await (const [, h] of racine.entries()) if (h.kind === "directory") { const r = []; for await (const [n, x] of h.entries()) if (x.kind === "directory") r.push(n); return r.sort(); }
    return [];
  }), { timeout: 15000 }).toEqual(["00_DCE", "01_Etudes", "02_Candidature", "03_Offre", "04_Contrôle", "05_Depot"]);

  // le nom tapé est proposé la fois suivante
  await page.locator('#liste .carte[data-id="26-123457"] button.statut[data-s=reponse]').click();
  await expect(page.locator(".qui-repond input")).toHaveValue("Farid D.");
  await page.keyboard.press("Escape");
  expect(erreurs).toEqual([]);
});

test("Annuler « Qui répond ? » ne change rien", async ({ page }) => {
  await ouvrir(page);
  await carte(page).locator("button.statut[data-s=reponse]").click();
  await page.click(".qui-repond button:has-text('Annuler')");
  await expect(page.locator(".qui-repond")).toHaveCount(0);
  await expect(carte(page).locator("button.statut[data-s=reponse]")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#nbSuivis")).toHaveText("0");
});

test("l'encart : ⭐ À suivre, J'y réponds, ⬇ DCE et le menu « … »", async ({ page }) => {
  await ouvrir(page);
  await expect(carte(page).locator("button.statut")).toHaveText(["⭐ À suivre", "J'y réponds"]);
  const menu = carte(page).locator(".menu-plus");
  await expect(menu.locator(".pop")).toBeHidden();
  await menu.locator("summary").click();
  await expect(menu.locator(".pop")).toContainText("Télécharger le RC");
  await expect(menu.locator(".pop")).toContainText("Historique acheteur");
});

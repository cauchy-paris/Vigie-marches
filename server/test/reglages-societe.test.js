// Réglages communs d'une société (drive, tableau, profil, alertes mail) : l'administrateur de la société
// les règle, ses collaborateurs les lisent, les autres sociétés ne les voient pas ; mot de passe chiffré pour la société.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { demarrerServeur, baseNeuve } = require("./aide");

for (const mode of ["variable", "base"]) test("réglages communs de la société (" + mode + ")", { skip: mode === "base" && !process.env.TEST_DATABASE_URL && "TEST_DATABASE_URL absent" }, async t => {
  const env = mode === "base" ? { DATABASE_URL: await baseNeuve() } : {};
  let s = await demarrerServeur(env);
  t.after(() => s.arreter());
  const inst = await s.appel("/compte/installation", { corps: { code: "code-test", nom: "Farid", societe: "Cauchy", email: "farid@exemple.fr", motdepasse: "motdepasse-farid" } });
  let A = inst.json.jeton;
  const connecter = async (email, mdp) => (await s.appel("/compte/connexion", { corps: { email, motdepasse: mdp } })).json.jeton;
  const creer = async (corps) => (await s.appel("/compte/creer", { jeton: A, corps })).json.motdepasse;
  const C = await connecter("collab@exemple.fr", await creer({ nom: "Collab", email: "collab@exemple.fr", role: "utilisateur" }));
  const autre = (await s.appel("/compte/societe/creer", { jeton: A, corps: { nom: "Autre" } })).json.societe;
  const X = await connecter("x@autre.fr", await creer({ nom: "X", email: "x@autre.fr", role: "gerant", societe: autre.id }));

  const OD = JSON.stringify({ lien: "https://x-my.sharepoint.com/:f:/abc", driveId: "d1", id: "i1", nom: "01_Appel d'offres" });
  await t.test("l'administrateur règle le drive et le profil", async () => {
    const r = await s.appel("/compte/reglages", { jeton: A, corps: { cles: { "vigie.onedrive.v1": OD, "vigie.profil.v1": JSON.stringify({ metiers: ["m:plomberie"] }) } } });
    assert.equal(r.statut, 200, r.texte);
    assert.equal(r.json.chef, true);
    assert.equal(r.json.reglages["vigie.onedrive.v1"].v, OD);
    assert.equal(r.json.reglages["vigie.onedrive.v1"].nom, "Farid");
  });

  await t.test("le collaborateur les lit mais ne peut pas les changer", async () => {
    const r = await s.appel("/compte/reglages", { jeton: C });
    assert.equal(r.statut, 200, r.texte);
    assert.equal(r.json.chef, false);
    assert.equal(r.json.societe, "Cauchy");
    assert.equal(r.json.reglages["vigie.onedrive.v1"].v, OD);
    assert.equal((await s.appel("/compte/reglages", { jeton: C, corps: { cles: { "vigie.onedrive.v1": "{}" } } })).statut, 403);
  });

  await t.test("une autre société ne les voit pas", async () => {
    const r = await s.appel("/compte/reglages", { jeton: X });
    assert.deepEqual(r.json.reglages, {});
    assert.equal(r.json.societe, "Autre");
  });

  await t.test("clés inconnues et mot de passe en clair refusés", async () => {
    assert.equal((await s.appel("/compte/reglages", { jeton: A, corps: { cles: { "vigie.session.v1": "{}" } } })).statut, 400);
    assert.equal((await s.appel("/compte/reglages", { jeton: A, corps: { cles: { "vigie.imap.v1": JSON.stringify({ utilisateur: "a@b.fr", motdepasse: "secret" }) } } })).statut, 400);
  });

  await t.test("mot de passe de la boîte chiffré pour la société : seul l'administrateur chiffre", async () => {
    assert.equal((await s.appel("/compte/chiffrer", { jeton: C, corps: { texte: "secret", societe: true } })).statut, 403);
    const r = await s.appel("/compte/chiffrer", { jeton: A, corps: { texte: "secret", societe: true } });
    assert.equal(r.statut, 200);
    assert.match(r.json.chiffre, /^s1\./);
    const imap = JSON.stringify({ type: "gmail", hote: "imap.gmail.com", utilisateur: "alertes@exemple.fr", motdepasse: "", souvenir: true, motdepasseChiffre: r.json.chiffre });
    assert.equal((await s.appel("/compte/reglages", { jeton: A, corps: { cles: { "vigie.imap.v1": imap } } })).statut, 200);
  });

  await t.test("retirer un réglage", async () => {
    const r = await s.appel("/compte/reglages", { jeton: A, corps: { cles: { "vigie.profil.v1": null } } });
    assert.ok(!("vigie.profil.v1" in r.json.reglages));
  });

  await t.test("espace d'une société pour l'administrateur Vigie (SAV) : comptes, réglages, notes", async () => {
    let r = await s.appel("/compte/societe/espace?id=" + autre.id, { jeton: A });
    assert.equal(r.statut, 200, r.texte);
    assert.equal(r.json.societe.nom, "Autre");
    assert.deepEqual(r.json.comptes.map(x => x.email), ["x@autre.fr"]);
    assert.deepEqual(r.json.reglages, {});
    // réglage posé pour la société cliente, sans toucher celle de Cauchy
    r = await s.appel("/compte/societe/reglages", { jeton: A, corps: { id: autre.id, cles: { "vigie.profil.v1": "{\"deps\":[\"69\"]}" } } });
    assert.equal(r.statut, 200, r.texte);
    assert.equal((await s.appel("/compte/reglages", { jeton: X })).json.reglages["vigie.profil.v1"].v, "{\"deps\":[\"69\"]}");
    assert.ok(!("vigie.profil.v1" in (await s.appel("/compte/reglages", { jeton: C })).json.reglages));
    r = await s.appel("/compte/societe/modifier", { jeton: A, corps: { id: autre.id, notes: "Client depuis le 21/12. Demande : export PDF." } });
    assert.equal(r.statut, 200, r.texte);
    assert.equal((await s.appel("/compte/societe/espace?id=" + autre.id, { jeton: A })).json.societe.notes, "Client depuis le 21/12. Demande : export PDF.");
    // l'administrateur d'une société n'a pas accès aux espaces
    assert.equal((await s.appel("/compte/societe/espace?id=" + autre.id, { jeton: X })).statut, 403);
    assert.equal((await s.appel("/compte/societe/reglages", { jeton: X, corps: { id: autre.id, cles: {} } })).statut, 403);
    // ni les collaborateurs aux notes
    assert.ok(!JSON.stringify((await s.appel("/compte/reglages", { jeton: X })).json).includes("export PDF"));
  });

  if (mode === "base") await t.test("gardés au redémarrage", async () => {
    await s.arreter();
    s = await demarrerServeur(env);
    const r = await s.appel("/compte/reglages", { jeton: C });
    assert.equal(r.json.reglages["vigie.onedrive.v1"].v, OD);
    const e = await s.appel("/compte/societe/espace?id=" + autre.id, { jeton: A });
    assert.match(e.json.societe.notes, /export PDF/);
  });
});

test("chiffrement : clé de la société (s1) relue pour ses membres seulement", () => {
  process.env.VIGIE_SECRET = "secret-unitaire";
  const { chiffrer, dechiffrer } = require("../comptes");
  const s1 = chiffrer("secret", "farid@exemple.fr", "soc_a");
  assert.match(s1, /^s1\./);
  assert.equal(dechiffrer(s1, { e: "collab@exemple.fr", s: "soc_a" }), "secret");
  assert.equal(dechiffrer(s1, { e: "x@autre.fr", s: "soc_b" }), null);
  const v1 = chiffrer("perso", "farid@exemple.fr");
  assert.equal(dechiffrer(v1, { e: "farid@exemple.fr", s: "soc_a" }), "perso");
  assert.equal(dechiffrer(v1, { e: "collab@exemple.fr", s: "soc_a" }), null);
});

// Demandes d'ouverture de compte : formulaire public, mail à l'administrateur Vigie,
// validation ou refus une par une (Réglages > Demandes de compte), mail au demandeur.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");
const { demarrerServeur, baseNeuve } = require("./aide");

// faux Brevo : garde les mails reçus
async function fauxBrevo() {
  const mails = [];
  const srv = http.createServer((req, res) => { let b = ""; req.on("data", d => { b += d; }); req.on("end", () => { mails.push(JSON.parse(b)); res.writeHead(201, { "Content-Type": "application/json" }); res.end("{}"); }); });
  await new Promise(ok => srv.listen(0, "127.0.0.1", ok));
  return { url: "http://127.0.0.1:" + srv.address().port + "/", mails, fermer: () => new Promise(ok => srv.close(ok)) };
}
const attendre = async (f, ms = 3000) => { for (let i = 0; i < ms / 50; i++) { if (f()) return; await new Promise(r => setTimeout(r, 50)); } };

for (const mode of ["variable", "base"]) test("demandes de compte (" + mode + ")", { skip: mode === "base" && !process.env.TEST_DATABASE_URL && "TEST_DATABASE_URL absent" }, async t => {
  const brevo = await fauxBrevo();
  t.after(brevo.fermer);
  const env = { BREVO_API_KEY: "cle-test", MAIL_EXPEDITEUR: "vigie@exemple.fr", BREVO_URL: brevo.url, ...(mode === "base" ? { DATABASE_URL: await baseNeuve() } : {}) };
  let s = await demarrerServeur(env);
  t.after(() => s.arreter());

  await t.test("pas de demande avant l'installation", async () => {
    assert.equal((await s.appel("/compte/etat")).json.inscription, false);
    assert.equal((await s.appel("/compte/demande", { corps: { nom: "X", societe: "Y", email: "x@y.fr", motdepasse: "motdepasse-solide" } })).statut, 403);
  });

  const r0 = await s.appel("/compte/installation", { corps: { code: "code-test", nom: "Farid", societe: "Cauchy", email: "farid@exemple.fr", motdepasse: "motdepasse-farid" } });
  let A = r0.json.jeton;
  const cauchy = r0.json.compte.societe;

  await t.test("le formulaire est ouvert et contrôle les champs", async () => {
    assert.equal((await s.appel("/compte/etat")).json.inscription, true);
    assert.equal((await s.appel("/compte/demande", { corps: { nom: "Paul", societe: "BTP", email: "pas-un-mail", motdepasse: "motdepasse-solide" } })).statut, 400);
    assert.equal((await s.appel("/compte/demande", { corps: { nom: "Paul", societe: "BTP", email: "paul@btp.fr", motdepasse: "court" } })).statut, 400);
    assert.equal((await s.appel("/compte/demande", { corps: { nom: "", societe: "BTP", email: "paul@btp.fr", motdepasse: "motdepasse-solide" } })).statut, 400);
    assert.equal((await s.appel("/compte/demande", { corps: { nom: "Farid", societe: "Cauchy", email: "farid@exemple.fr", motdepasse: "motdepasse-solide" } })).statut, 409, "compte existant");
  });

  await t.test("une demande prévient l'administrateur par mail et ne permet pas encore de se connecter", async () => {
    const r = await s.appel("/compte/demande", { corps: { nom: "Paul Martin", societe: "BTP Martin", email: "Paul@BTP-Martin.fr", telephone: "06 00 00 00 00", message: "Bonjour <b>", motdepasse: "motdepasse-paul" } });
    assert.equal(r.statut, 200, r.texte);
    await attendre(() => brevo.mails.length >= 1);
    const m = brevo.mails.find(x => x.to[0].email === "farid@exemple.fr");
    assert.ok(m, "mail à l'administrateur");
    assert.match(m.subject, /Paul Martin/);
    assert.match(m.htmlContent, /#demandes/);
    assert.match(m.htmlContent, /Bonjour &lt;b&gt;/, "texte échappé");
    assert.equal((await s.appel("/compte/connexion", { corps: { email: "paul@btp-martin.fr", motdepasse: "motdepasse-paul" } })).statut, 401);
    // refaire la demande remplace la précédente (une seule par adresse)
    assert.equal((await s.appel("/compte/demande", { corps: { nom: "Paul M.", societe: "BTP", email: "paul@btp-martin.fr", motdepasse: "motdepasse-autre" } })).statut, 200);
    assert.equal((await s.appel("/compte/demande", { corps: { nom: "Paul Martin", societe: "BTP Martin", email: "paul@btp-martin.fr", telephone: "06 00 00 00 00", message: "Bonjour <b>", motdepasse: "motdepasse-paul" } })).statut, 200);
    // champ piège rempli : rien n'est enregistré
    assert.equal((await s.appel("/compte/demande", { corps: { nom: "Robot", societe: "R", email: "robot@spam.fr", motdepasse: "motdepasse-solide", site: "http://spam" } })).statut, 200);
    assert.equal((await s.appel("/compte/demande", { corps: { nom: "Julie", societe: "Cauchy", email: "julie@exemple.fr", motdepasse: "motdepasse-julie" } })).statut, 200);
    assert.equal((await s.appel("/compte/demande", { corps: { nom: "Spam", societe: "Spam", email: "spam@exemple.fr", motdepasse: "motdepasse-spam" } })).statut, 200);
  });

  await t.test("seul l'administrateur Vigie voit les demandes", async () => {
    assert.equal((await s.appel("/compte/demandes")).statut, 401);
    const r = await s.appel("/compte/demandes", { jeton: A });
    assert.equal(r.statut, 200, r.texte);
    assert.deepEqual(r.json.demandes.map(x => x.email), ["paul@btp-martin.fr", "julie@exemple.fr", "spam@exemple.fr"]);
    assert.equal(r.json.demandes[0].telephone, "06 00 00 00 00");
    assert.ok(!("h" in r.json.demandes[0]) && !JSON.stringify(r.json).includes("scrypt"), "pas d'empreinte de mot de passe");
    // un administrateur de société ne les voit pas
    const g = await s.appel("/compte/creer", { jeton: A, corps: { nom: "Gérant", email: "gerant@exemple.fr", role: "gerant" } });
    const G = (await s.appel("/compte/connexion", { corps: { email: "gerant@exemple.fr", motdepasse: g.json.motdepasse } })).json.jeton;
    assert.equal((await s.appel("/compte/demandes", { jeton: G })).statut, 403);
  });

  // redémarrage : les demandes en attente sont gardées (base Postgres ; en mode variable seulement si la variable est réécrite)
  if (mode === "base") {
    await t.test("les demandes survivent au redémarrage", async () => {
      await s.arreter();
      s = await demarrerServeur(env);
      A = (await s.appel("/compte/connexion", { corps: { email: "farid@exemple.fr", motdepasse: "motdepasse-farid" } })).json.jeton;
      assert.equal((await s.appel("/compte/demandes", { jeton: A })).json.demandes.length, 3);
    });
  }

  await t.test("valider : nouvelle société, administrateur de sa société, mot de passe choisi, mail au demandeur", async () => {
    const l = (await s.appel("/compte/demandes", { jeton: A })).json.demandes;
    const avant = brevo.mails.length;
    const r = await s.appel("/compte/demande/valider", { jeton: A, corps: { id: l[0].id, societe: "nouvelle" } });
    assert.equal(r.statut, 200, r.texte);
    assert.equal(r.json.compte.role, "gerant");
    assert.equal(r.json.compte.societe.nom, "BTP Martin");
    assert.equal(r.json.prevenu, true);
    assert.equal(brevo.mails.length, avant + 1);
    assert.equal(brevo.mails.at(-1).to[0].email, "paul@btp-martin.fr");
    assert.match(brevo.mails.at(-1).subject, /ouvert/);
    const c = await s.appel("/compte/connexion", { corps: { email: "paul@btp-martin.fr", motdepasse: "motdepasse-paul" } });
    assert.equal(c.statut, 200, c.texte);
    assert.equal(c.json.compte.provisoire, false);
    assert.equal((await s.appel("/compte/demande/valider", { jeton: A, corps: { id: l[0].id } })).statut, 404, "déjà traitée");
  });

  await t.test("valider dans une société existante, comme utilisateur", async () => {
    const l = (await s.appel("/compte/demandes", { jeton: A })).json.demandes;
    const julie = l.find(x => x.email === "julie@exemple.fr");
    const r = await s.appel("/compte/demande/valider", { jeton: A, corps: { id: julie.id, societe: cauchy.id, role: "utilisateur" } });
    assert.equal(r.statut, 200, r.texte);
    assert.equal(r.json.compte.societe.id, cauchy.id);
    assert.equal(r.json.compte.role, "utilisateur");
  });

  await t.test("refuser : la demande disparaît, mail au demandeur, connexion impossible", async () => {
    const l = (await s.appel("/compte/demandes", { jeton: A })).json.demandes;
    assert.equal(l.length, 1);
    const r = await s.appel("/compte/demande/refuser", { jeton: A, corps: { id: l[0].id } });
    assert.equal(r.statut, 200, r.texte);
    assert.equal(r.json.prevenu, true);
    assert.match(brevo.mails.at(-1).subject, /demande/);
    assert.equal((await s.appel("/compte/demandes", { jeton: A })).json.demandes.length, 0);
    assert.equal((await s.appel("/compte/connexion", { corps: { email: "spam@exemple.fr", motdepasse: "motdepasse-spam" } })).statut, 401);
  });

  await t.test("VIGIE_INSCRIPTION=non ferme le formulaire", async () => {
    const s2 = await demarrerServeur({ VIGIE_INSCRIPTION: "non", VIGIE_COMPTES: JSON.stringify([{ e: "a@b.fr", n: "A", r: "admin", h: "x:y", v: 1 }]) });
    t.after(s2.arreter);
    assert.equal((await s2.appel("/compte/etat")).json.inscription, false);
    assert.equal((await s2.appel("/compte/demande", { corps: { nom: "X", societe: "Y", email: "x@y.fr", motdepasse: "motdepasse-solide" } })).statut, 403);
  });
});

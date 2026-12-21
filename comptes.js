/* Vigie Marchés : comptes et mot de passe.
   - Écran de connexion avant l'application (et installation du premier compte administrateur).
   - Tout fetch vers le serveur DCE reçoit l'en-tête X-Vigie (session) ; tout lien <a> vers ce serveur
     reçoit &acces= au moment du clic (lien valable 7 jours).
   - Menu du compte dans le bandeau : changer son mot de passe, gérer les comptes (administrateur), se déconnecter.
   Les données de veille (statuts, filtres, connexions drive et mail) restent dans ce navigateur. */
(function () {
  "use strict";
  const SERVEUR = "https://vigie-marches-dce.onrender.com";
  const CLE = "vigie.session.v1";
  let session = null;
  try { session = JSON.parse(localStorage.getItem(CLE) || "null"); } catch (e) {}
  const garder = s => { session = s; try { s ? localStorage.setItem(CLE, JSON.stringify(s)) : localStorage.removeItem(CLE); } catch (e) {} };
  const derniereAdresse = () => { try { const s = JSON.parse(localStorage.getItem(CLE) || "null"); return (s && s.compte && s.compte.email) || ""; } catch (e) { return ""; } };
  const expire = j => { try { return JSON.parse(atob(j.split(".")[0].replace(/-/g, "+").replace(/_/g, "/"))).x < Date.now() + 60000; } catch (e) { return true; } };

  /* ---------- en-tête X-Vigie sur les appels au serveur ---------- */
  const fetchOrigine = window.fetch.bind(window);
  window.fetch = function (entree, init) {
    const url = typeof entree === "string" ? entree : entree instanceof URL ? entree.href : (entree && entree.url) || "";
    if (!url.startsWith(SERVEUR) || url.startsWith(SERVEUR + "/compte/") || !session) return fetchOrigine(entree, init);
    const h = new Headers((init && init.headers) || (entree instanceof Request ? entree.headers : undefined));
    h.set("X-Vigie", session.jeton);
    return fetchOrigine(entree, { ...(init || {}), headers: h }).then(rep => {
      if (rep.status === 401 && rep.headers.get("X-Vigie-Connexion")) setTimeout(() => sessionPerdue(), 0);
      return rep;
    });
  };
  const appel = (chemin, corps) => fetchOrigine(SERVEUR + "/compte/" + chemin, {
    method: corps ? "POST" : "GET",
    headers: { ...(corps ? { "Content-Type": "application/json" } : {}), ...(session ? { "X-Vigie": session.jeton } : {}) },
    body: corps ? JSON.stringify(corps) : undefined, signal: AbortSignal.timeout(90000),
  }).then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.message || "Erreur " + r.status); e.statut = r.status; throw e; } return j; });

  /* ---------- jeton sur les liens ouverts dans un nouvel onglet ---------- */
  function avecAcces(a) {
    if (!session || !session.lien) return;
    try { const u = new URL(a.href); if (u.origin !== SERVEUR) return; u.searchParams.set("acces", session.lien); a.href = u.href; } catch (e) {}
  }
  for (const ev of ["click", "auxclick", "contextmenu"]) document.addEventListener(ev, e => { const a = e.target.closest && e.target.closest("a[href]"); if (a) avecAcces(a); }, true);

  /* ---------- styles ---------- */
  const css = document.createElement("style");
  css.textContent = `
.cx-voile{position:fixed;inset:0;z-index:1000;background:var(--fond,#f3f6fc);display:grid;place-items:center;padding:20px;overflow:auto}
.cx-boite{width:min(420px,100%);background:#fff;border-radius:14px;box-shadow:0 20px 60px rgba(13,34,87,.18);overflow:hidden}
.cx-tete{background:var(--bleu,#16337a);color:#fff;border-bottom:4px solid var(--rouge,#d22d39);padding:18px 22px}
.cx-tete h1{margin:0;font:800 22px/1.2 var(--f-titre,system-ui)}
.cx-tete p{margin:4px 0 0;opacity:.85;font-size:13.5px}
.cx-corps{padding:20px 22px;display:grid;gap:12px}
.cx-corps label{display:grid;gap:4px;font-weight:600;font-size:13px;color:var(--bleu-fonce,#0d2257)}
.cx-corps input,.cx-corps select{border:1.5px solid var(--trait,#d5ddef);border-radius:8px;padding:9px 11px;font:inherit;font-weight:400;width:100%;box-sizing:border-box;background:#fff}
.cx-corps input:focus{border-color:var(--bleu-moyen,#3a5fc4);outline:none;box-shadow:0 0 0 3px var(--bleu-clair,#e8eefb)}
.cx-msg{font-size:13.5px;border-radius:8px;padding:9px 12px;margin:0}
.cx-msg.err{background:var(--rouge-clair,#fdeced);border-left:4px solid var(--rouge,#d22d39)}
.cx-msg.info{background:var(--bleu-clair,#e8eefb);border-left:4px solid var(--bleu,#16337a)}
.cx-msg.ok{background:#e3f4ea;border-left:4px solid #1c7c4d}
.cx-msg:empty{display:none}
.cx-petit{font-size:12.5px;color:var(--gris,#5b6785);margin:0}
.cx-code{font:600 18px/1.3 var(--f-mono,ui-monospace,monospace);letter-spacing:.06em;background:var(--bleu-clair,#e8eefb);padding:8px 12px;border-radius:8px;user-select:all;word-break:break-all}
.cx-coller{font:12px/1.4 var(--f-mono,ui-monospace,monospace);width:100%;min-height:70px;box-sizing:border-box}
dialog.cx-dlg{border:0;border-radius:14px;padding:0;width:min(640px,calc(100% - 32px));box-shadow:0 20px 60px rgba(13,34,87,.25)}
dialog.cx-dlg::backdrop{background:rgba(13,34,87,.45)}
.cx-dlg .cx-tete{display:flex;justify-content:space-between;align-items:center;gap:10px}
.cx-dlg .cx-tete h1{font-size:18px}
.cx-fermer{background:none;border:0;color:#fff;font-size:22px;cursor:pointer;line-height:1}
.cx-table{width:100%;border-collapse:collapse;font-size:13px}
.cx-table th{text-align:left;color:var(--bleu,#16337a);font-size:11.5px;text-transform:uppercase;letter-spacing:.05em;border-bottom:1.5px solid var(--trait,#d5ddef);padding:6px 4px}
.cx-table td{border-bottom:1px solid var(--trait,#d5ddef);padding:7px 4px;vertical-align:middle}
.cx-table td:last-child{text-align:right;white-space:nowrap}
.cx-table .btn{padding:4px 8px;font-size:12px}
.cx-ligne{display:grid;grid-template-columns:1fr 1fr auto;gap:8px;align-items:end}
dialog.cx-dlg.cx-large{width:min(900px,calc(100% - 32px))}
.cx-h2{margin:10px 0 0;font:700 14px/1.2 var(--f-titre,system-ui);color:var(--bleu,#16337a);text-transform:uppercase;letter-spacing:.05em}
.cx-h3{margin:4px 0 0;font:700 12.5px/1.2 var(--f-titre,system-ui);color:var(--bleu-fonce,#0d2257)}
.cx-titre-ligne{display:flex;gap:10px;align-items:end;justify-content:space-between;flex-wrap:wrap}
.cx-options{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.cx-options select,.cx-titre-ligne select,.cx-table select{width:auto}
.cx-options label{display:flex;gap:6px;align-items:center;font-weight:600;font-size:13px}
.cx-corps select,.cx-table select{border:1.5px solid var(--trait,#d5ddef);border-radius:8px;padding:5px 8px;font:inherit;font-size:13px;background:#fff;max-width:100%}
.cx-table tr.cx-suspendu td{color:var(--gris,#5b6785);background:var(--rouge-clair,#fdeced)}
@media (max-width:560px){.cx-ligne{grid-template-columns:1fr}.cx-table .cx-mail{display:none}}
.cx-menu{position:absolute;z-index:50;background:#fff;color:var(--encre,#14203d);border-radius:10px;box-shadow:0 12px 32px rgba(13,34,87,.25);min-width:230px;padding:6px;display:grid}
.cx-menu .cx-qui{padding:8px 10px;font-size:12.5px;color:var(--gris,#5b6785);border-bottom:1px solid var(--trait,#d5ddef);margin-bottom:4px}
.cx-menu .cx-qui b{display:block;color:var(--bleu-fonce,#0d2257);font-size:14px}
.cx-menu button{background:none;border:0;text-align:left;padding:9px 10px;border-radius:6px;cursor:pointer;font-weight:600;color:var(--bleu,#16337a)}
.cx-menu button:hover{background:var(--bleu-clair,#e8eefb)}
.cx-menu button.rouge{color:var(--rouge,#d22d39)}
.cx-menu .cx-titre{padding:8px 10px 2px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--rouge,#d22d39)}
.cx-menu .cx-note{padding:2px 10px 6px;font-size:12px;color:var(--gris,#5b6785);max-width:260px}
.cx-roue{width:40px;height:40px;flex:none;border-radius:50%;border:1.5px solid rgba(255,255,255,.5);background:transparent;color:#fff;display:grid;place-items:center;cursor:pointer;padding:0}
.cx-roue:hover{background:rgba(255,255,255,.15)}
@media (max-width:900px){.bandeau-in{position:relative}.cx-roue{position:absolute;top:12px;right:14px}.bandeau .marque{padding-right:48px}}
.cx-menu{max-width:calc(100vw - 16px)}
.cx-roue svg{transition:transform .3s}.cx-roue:hover svg{transform:rotate(45deg)}
.cx-demo-btn{background:#fff;color:var(--rouge,#d22d39);border:1.5px solid var(--rouge,#d22d39)}
.cx-demo-btn:hover{background:var(--rouge-clair,#fdeced)}
.cx-demande{display:grid;gap:8px;border:1.5px solid var(--trait,#d5ddef);border-left:4px solid var(--rouge,#d22d39);border-radius:10px;padding:10px 12px;background:#fff}
.cx-demande .cx-options label{font-weight:600;font-size:13px}
.cx-sep{display:flex;align-items:center;gap:10px;color:var(--gris,#5b6785);font-size:12px;margin:2px 0}.cx-sep::before,.cx-sep::after{content:"";flex:1;border-top:1px solid var(--trait,#d5ddef)}
.cx-bandeau-demo{background:var(--rouge,#d22d39);color:#fff;font-size:13.5px;padding:7px 16px;display:flex;gap:6px 14px;align-items:center;justify-content:center;flex-wrap:wrap;text-align:center}
.cx-bandeau-demo b{font-weight:800;letter-spacing:.04em}
.cx-bandeau-demo button{background:#fff;color:var(--rouge,#d22d39);border:0;border-radius:6px;padding:4px 10px;font-weight:700;cursor:pointer;font-size:12.5px}`;
  document.head.appendChild(css);

  const el = (tag, attrs = {}, ...enfants) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === "text") n.textContent = v; else if (k.startsWith("on")) n[k] = v; else if (v !== null && v !== undefined && v !== false) n.setAttribute(k, v === true ? "" : v); }
    for (const e of enfants.flat()) if (e !== null && e !== undefined && e !== false) n.append(e);
    return n;
  };
  const champ = (lib, attrs) => el("label", {}, lib, el("input", attrs));
  const bouton = (texte, cls, attrs = {}) => el("button", { type: "submit", class: "btn " + (cls || ""), text: texte, ...attrs });
  function occupe(form, oui, texte) {
    const b = form.querySelector("button[type=submit]");
    if (!b) return;
    if (oui) { b.dataset.t = b.textContent; b.textContent = texte || "Un instant…"; b.disabled = true; }
    else { b.textContent = b.dataset.t || b.textContent; b.disabled = false; }
  }
  // le serveur gratuit s'endort : on prévient si la réponse tarde
  function patience(msg) { return setTimeout(() => { msg.className = "cx-msg info"; msg.textContent = "Le serveur se réveille (jusqu'à une minute la première fois de la journée)…"; }, 4000); }

  /* ---------- texte à coller dans Render quand la sauvegarde n'est pas automatique ---------- */
  function blocSauvegarde(s) {
    if (!s || s.auto) return null;
    if (s.admin) return el("p", { class: "cx-msg info", text: "Prévenez l'administrateur de Vigie : votre nouveau mot de passe doit encore être enregistré de son côté pour durer après le prochain redémarrage du serveur." });
    return el("div", { class: "cx-msg info" },
      el("p", { style: "margin:0 0 6px", text: "Pour que ce changement survive au prochain redémarrage du serveur, copiez le texte ci-dessous dans Render, service vigie-marches-dce, onglet Environment, variable VIGIE_COMPTES (ou ajoutez la variable RENDER_API_KEY pour que ce soit automatique, voir l'aide)." }),
      el("textarea", { class: "cx-coller", readonly: true, onclick: e => e.target.select() }, s.valeur),
      el("p", { class: "cx-petit", style: "margin-top:6px" }, el("a", { href: "aide/comptes.html", target: "_blank", rel: "noopener", text: "Aide : comptes et mot de passe" })));
  }

  /* ---------- écran de connexion / installation ---------- */
  function ecran(contenu, sousTitre) {
    const v = el("div", { class: "cx-voile", role: "dialog", "aria-modal": "true", "aria-labelledby": "cxTitre" },
      el("div", { class: "cx-boite" },
        el("div", { class: "cx-tete" }, el("h1", { id: "cxTitre", text: "Vigie Marchés" }), el("p", { text: sousTitre })),
        el("div", { class: "cx-corps" }, contenu)));
    document.body.appendChild(v);
    const f = v.querySelector("input"); if (f) setTimeout(() => f.focus(), 50);
    return v;
  }
  function ecranConnexion(suite, message) {
    const msg = el("p", { class: "cx-msg " + (message ? "info" : ""), role: "alert", text: message || "" });
    const form = el("form", { style: "display:grid;gap:12px" },
      champ("Adresse mail", { type: "email", name: "email", autocomplete: "username", required: true, value: derniereAdresse() }),
      champ("Mot de passe", { type: "password", name: "motdepasse", autocomplete: "current-password", required: true }),
      msg, bouton("Se connecter", "btn-plein"),
      el("p", { class: "cx-petit" }, el("a", { href: "#", text: "Mot de passe oublié ?", onclick: e => { e.preventDefault(); v.remove(); ecranOubli(suite, form.email.value); } })));
    const zoneDemande = el("p", { class: "cx-petit", style: "font-size:13.5px", hidden: true }, "Pas encore de compte ? ",
      el("a", { href: "#", text: "Demander un compte", onclick: e => { e.preventDefault(); v.remove(); ecranDemande(suite); } }));
    form.append(zoneDemande);
    const zoneDemo = el("div", { style: "display:grid;gap:8px", hidden: true },
      el("div", { class: "cx-sep", text: "ou" }),
      el("button", { type: "button", class: "btn cx-demo-btn", onclick: () => { v.remove(); lancerDemo(suite); } }, "Essayer la démo, sans inscription"),
      el("p", { class: "cx-petit", text: "Un espace vierge pour découvrir Vigie : vous connectez votre propre drive et votre messagerie, jusqu'à " + MAX_DEMO + " dossiers de réponse, tout est effacé au bout de 48 heures." }));
    const v = ecran([form, zoneDemo], "Connectez-vous pour accéder à votre veille.");
    form.onsubmit = async e => {
      e.preventDefault(); occupe(form, true, "Connexion…"); msg.className = "cx-msg"; msg.textContent = "";
      const t = patience(msg);
      try {
        const r = await appel("connexion", { email: form.email.value, motdepasse: form.motdepasse.value });
        clearTimeout(t); garder(r); v.remove(); entrer(suite);
      } catch (err) { clearTimeout(t); msg.className = "cx-msg err"; msg.textContent = err.message === "Failed to fetch" ? "Serveur injoignable, réessayez dans un instant." : err.message; occupe(form, false); }
    };
    // vérifie (et réveille le serveur) : propose l'installation s'il n'existe encore aucun compte
    appel("etat").then(r => { if (!r.installe) { v.remove(); ecranInstallation(suite, r); } else { if (r.demo) zoneDemo.hidden = false; if (r.inscription) zoneDemande.hidden = false; } }).catch(() => {});
  }

  /* ---------- accès démo ----------
     Compte éphémère sans inscription (jeton du serveur valable 48 h, rien n'est gardé côté serveur).
     L'espace démarre vierge (les données d'un compte déjà présent sur l'appareil sont mises de côté),
     pas de synchronisation entre appareils, au plus MAX_DEMO dossiers « J'y réponds ».
     En quittant la démo, ou à son expiration, tout ce qu'elle a laissé dans le navigateur est effacé. */
  const MAX_DEMO = 3, CLE_DEMO = "vigie.demo.v1";
  const enDemo = () => !!(session && session.compte && session.compte.role === "demo");
  const estDemo = e => /@demo\.vigie-marches$/i.test(String(e || ""));
  async function lancerDemo(suite) {
    const msg = el("p", { class: "cx-msg info", role: "status", text: "Ouverture de la démo…" });
    const v = ecran(el("div", { style: "display:grid;gap:12px" }, msg), "Démo");
    const t = patience(msg);
    try {
      const r = await appel("demo", {});
      clearTimeout(t); garder(r); v.remove(); entrer(suite);
    } catch (err) {
      clearTimeout(t); v.remove();
      ecranConnexion(suite, err.message === "Failed to fetch" ? "Serveur injoignable, réessayez dans un instant." : err.message);
    }
  }
  const lireDemo = () => { try { return JSON.parse(localStorage.getItem(CLE_DEMO) || "null") || { dossiers: [] }; } catch (e) { return { dossiers: [] }; } };
  const dateHeure = x => new Date(x).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(" ", " à ");
  // un dossier de réponse de plus ? (« J'y réponds » ou « 📁 Dossier de réponse ») ; refusé au-delà de MAX_DEMO
  function demoDossier(m) {
    if (!enDemo()) return true;
    const id = String((m && m.idweb) || ""), d = lireDemo();
    if (!id || d.dossiers.includes(id)) return true;
    if (d.dossiers.length >= MAX_DEMO) { limiteDemo(); return false; }
    d.dossiers.push(id);
    try { localStorage.setItem(CLE_DEMO, JSON.stringify(d)); } catch (e) {}
    majBandeauDemo();
    return true;
  }
  function limiteDemo() {
    const f = fenetre("Démo : " + MAX_DEMO + " dossiers au maximum", [
      el("p", { class: "cx-msg info", text: "La démo permet de suivre " + MAX_DEMO + " dossiers de réponse de bout en bout, et vous les avez utilisés. Vous pouvez continuer à rechercher, lire et suivre les marchés, et à ouvrir les dossiers déjà créés." }),
      el("p", { class: "cx-petit", style: "font-size:13.5px", text: "Pour répondre à davantage de marchés, demandez un compte Vigie." }),
      el("div", { style: "display:flex;gap:8px;justify-content:flex-end" }, el("button", { type: "button", class: "btn btn-plein", onclick: () => f.close() }, "Compris"))]);
  }
  let bandeauDemo = null;
  function majBandeauDemo() {
    if (!enDemo()) { if (bandeauDemo) { bandeauDemo.remove(); bandeauDemo = null; } return; }
    if (!bandeauDemo) { bandeauDemo = el("div", { class: "cx-bandeau-demo", role: "status" }); document.body.prepend(bandeauDemo); }
    const n = lireDemo().dossiers.length, fin = session.compte.demo && session.compte.demo.fin;
    bandeauDemo.replaceChildren(el("b", { text: "MODE DÉMO" }),
      el("span", { text: n + " dossier" + (n > 1 ? "s" : "") + " sur " + MAX_DEMO + " utilisé" + (n > 1 ? "s" : "") + " · rien n'est gardé : tout est effacé" + (fin ? " le " + dateHeure(fin) : "") + " ou quand vous quittez la démo" }),
      el("button", { type: "button", onclick: quitterDemo }, "Quitter la démo"));
  }
  // efface tout ce que la démo a laissé dans ce navigateur (marchés, statuts, drive, boîte mail, connexion Microsoft)
  async function effacerDemo() { try { await ranger("efface:" + Date.now()); } catch (e) {} garder(null); }
  async function quitterDemo() {
    if (!confirm("Quitter la démo ? Tout ce que vous avez fait dans Vigie sera effacé de ce navigateur (les fichiers créés dans votre propre drive restent à vous).")) return;
    await effacerDemo(); location.reload();
  }
  function ecranOubli(suite, adresse) {
    const msg = el("p", { class: "cx-msg", role: "alert" });
    const form = el("form", { style: "display:grid;gap:12px" },
      el("p", { class: "cx-petit", style: "font-size:13.5px", text: "Indiquez l'adresse mail de votre compte : vous recevrez un lien pour créer un nouveau mot de passe." }),
      champ("Adresse mail", { type: "email", name: "email", autocomplete: "username", required: true, value: adresse || derniereAdresse() }),
      msg, bouton("Recevoir le lien", "btn-plein"),
      el("p", { class: "cx-petit" }, el("a", { href: "#", text: "← Retour à la connexion", onclick: e => { e.preventDefault(); v.remove(); ecranConnexion(suite); } })));
    const v = ecran(form, "Mot de passe oublié");
    form.onsubmit = async e => {
      e.preventDefault(); occupe(form, true, "Envoi…"); msg.className = "cx-msg"; msg.textContent = "";
      const t = patience(msg);
      try { const r = await appel("oubli", { email: form.email.value }); clearTimeout(t); msg.className = "cx-msg ok"; msg.textContent = r.message; form.querySelector("button[type=submit]").remove(); }
      catch (err) { clearTimeout(t); msg.className = "cx-msg err"; msg.textContent = err.message === "Failed to fetch" ? "Serveur injoignable, réessayez dans un instant." : err.message; occupe(form, false); }
    };
  }
  /* ---------- « Demander un compte » : la demande attend la validation de l'administrateur Vigie ---------- */
  function ecranDemande(suite) {
    const msg = el("p", { class: "cx-msg", role: "alert" });
    const form = el("form", { style: "display:grid;gap:12px" },
      el("p", { class: "cx-petit", style: "font-size:13.5px", text: "Remplissez ce formulaire : l'administrateur de Vigie reçoit votre demande et la valide. Vous recevrez un mail dès que votre compte sera ouvert." }),
      champ("Votre nom", { name: "nom", required: true, autocomplete: "name", maxlength: "80" }),
      champ("Votre société", { name: "societe", required: true, autocomplete: "organization", maxlength: "80" }),
      champ("Adresse mail", { type: "email", name: "email", required: true, autocomplete: "username" }),
      champ("Téléphone (facultatif)", { type: "tel", name: "telephone", autocomplete: "tel", maxlength: "30" }),
      el("label", {}, "Message (facultatif)", el("textarea", { name: "message", rows: "2", maxlength: "600", style: "border:1.5px solid var(--trait,#d5ddef);border-radius:8px;padding:9px 11px;font:inherit;font-weight:400;resize:vertical" })),
      champ("Mot de passe (10 caractères minimum)", { type: "password", name: "motdepasse", required: true, minlength: "10", autocomplete: "new-password" }),
      champ("Mot de passe, encore une fois", { type: "password", name: "confirmation", required: true, minlength: "10", autocomplete: "new-password" }),
      // champ piège invisible : seul un robot le remplit
      el("input", { name: "vg_piege", tabindex: "-1", autocomplete: "off", "aria-hidden": "true", style: "position:absolute;left:-9999px;width:1px;height:1px;opacity:0" }),
      msg, bouton("Envoyer ma demande", "btn-plein"),
      el("p", { class: "cx-petit" }, el("a", { href: "#", text: "← Retour à la connexion", onclick: e => { e.preventDefault(); v.remove(); ecranConnexion(suite); } })));
    const v = ecran(form, "Demander un compte");
    form.onsubmit = async e => {
      e.preventDefault(); msg.className = "cx-msg"; msg.textContent = "";
      if (form.motdepasse.value !== form.confirmation.value) { msg.className = "cx-msg err"; msg.textContent = "Les deux mots de passe sont différents."; return; }
      occupe(form, true, "Envoi…");
      const t = patience(msg);
      try {
        const r = await appel("demande", { nom: form.nom.value, societe: form.societe.value, email: form.email.value, telephone: form.telephone.value, message: form.message.value, motdepasse: form.motdepasse.value, site: form.vg_piege.value });
        clearTimeout(t);
        form.replaceChildren(el("p", { class: "cx-msg ok", text: r.message }),
          el("p", { class: "cx-petit" }, el("a", { href: "#", text: "← Retour à la connexion", onclick: ev => { ev.preventDefault(); v.remove(); ecranConnexion(suite); } })));
      } catch (err) { clearTimeout(t); msg.className = "cx-msg err"; msg.textContent = err.message === "Failed to fetch" ? "Serveur injoignable, réessayez dans un instant." : err.message; occupe(form, false); }
    };
  }

  /* ---------- Réglages > Demandes de compte (administrateur Vigie) : validation une par une ---------- */
  const dateCourte = x => new Date(x).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(" ", " à ");
  function pastilleReglages(n) {
    const o = document.querySelector('.onglet[data-vue="reglages"]');
    if (!o) return;
    let p = o.querySelector(".cx-pastille-dem");
    if (!n) { if (p) p.remove(); return; }
    if (!p) { p = el("span", { class: "pastille cx-pastille-dem", title: "Demandes de compte à valider" }); o.append(" ", p); }
    p.textContent = n;
  }
  const msgDemandes = el("div", { role: "status" });
  async function chargerDemandes(aMontrer) {
    const zone = document.getElementById("encartDemandes");
    if (!zone || !session || !session.compte || session.compte.role !== "admin") return;
    let r;
    try { r = await appel("demandes"); }
    catch (e) {
      // on le dit au lieu de cacher la rubrique (serveur endormi, session expirée…)
      zone.hidden = false;
      zone.replaceChildren(el("h2", { text: "Demandes de compte" }), el("p", { class: "cx-msg err", text: "Liste des demandes illisible pour le moment : " + (e.message === "Failed to fetch" ? "serveur injoignable" : e.message) + ". Réessayez dans une minute (onglet Réglages)." }));
      if (aMontrer) { const o = document.querySelector('.onglet[data-vue="reglages"]'); if (o) o.click(); }
      return;
    }
    zone.hidden = false;
    pastilleReglages(r.demandes.length);
    const msg = msgDemandes;
    const afficher = (texte, cls, extra) => { msg.replaceChildren(...[el("p", { class: "cx-msg " + cls, text: texte }), extra].filter(Boolean)); };
    const lignes = r.demandes.map(x => {
      const memeNom = r.societes.find(y => y.nom.toLowerCase() === x.societe.toLowerCase());
      const selSoc = el("select", { "aria-label": "Société de " + x.email },
        memeNom ? null : el("option", { value: "nouvelle", text: "Nouvelle société : " + x.societe }),
        r.societes.map(y => el("option", { value: y.id, text: y.nom + " (" + y.comptes + " compte" + (y.comptes > 1 ? "s" : "") + ")", selected: memeNom && y.id === memeNom.id })));
      const roleParDefaut = () => { const y = r.societes.find(z => z.id === selSoc.value); return !y || !y.comptes ? "gerant" : "utilisateur"; };
      const selRole = el("select", { "aria-label": "Rôle de " + x.email },
        el("option", { value: "gerant", text: ROLES_LIB.gerant }), el("option", { value: "utilisateur", text: ROLES_LIB.utilisateur }));
      selRole.value = roleParDefaut();
      selSoc.onchange = () => { selRole.value = roleParDefaut(); };
      const agir = async (b, chemin, corps, ok) => {
        b.disabled = true;
        try {
          const res = await appel(chemin, corps);
          afficher(ok + (res.prevenu ? " Un mail l'a prévenu(e)." : " Aucun mail n'est parti (envoi de mail non configuré) : prévenez-le(la) vous-même."), "ok", blocSauvegarde(res.sauvegarde));
          await chargerDemandes();
        } catch (e) { b.disabled = false; afficher(e.message, "err"); }
      };
      return el("div", { class: "cx-demande", "data-email": x.email },
        el("div", {}, el("b", { text: x.nom }), " · ", el("span", { text: x.societe }), el("span", { class: "cx-petit", text: " · reçue le " + dateCourte(x.cree) }),
          el("div", { class: "cx-petit" }, el("a", { href: "mailto:" + x.email, text: x.email }), x.telephone ? " · " + x.telephone : ""),
          x.message ? el("div", { class: "cx-petit", style: "font-style:italic;white-space:pre-wrap", text: "« " + x.message + " »" }) : null),
        el("div", { class: "cx-options" }, el("label", {}, "Société", selSoc), el("label", {}, "Rôle", selRole)),
        el("div", { style: "display:flex;gap:8px;flex-wrap:wrap" },
          el("button", { type: "button", class: "btn btn-plein", text: "✓ Valider", onclick: e => agir(e.currentTarget, "demande/valider", { id: x.id, societe: selSoc.value, role: selRole.value }, "Compte de " + x.email + " ouvert.") }),
          el("button", { type: "button", class: "btn btn-rouge", text: "Refuser", onclick: e => { if (confirm("Refuser la demande de " + x.nom + " (" + x.email + ") ?")) agir(e.currentTarget, "demande/refuser", { id: x.id }, "Demande de " + x.email + " refusée."); } })));
    });
    zone.replaceChildren(...[
      el("h2", { text: "Demandes de compte" + (r.demandes.length ? " (" + r.demandes.length + " en attente)" : "") }),
      el("p", { class: "note-docs", text: "Les personnes qui cliquent « Demander un compte » sur l'écran de connexion apparaissent ici" + (r.mail ? " et vous recevez un mail pour chaque demande" : "") + ". Rien n'est ouvert tant que vous n'avez pas validé ; la personne se connecte ensuite avec le mot de passe qu'elle a choisi." }),
      r.mail ? null : el("p", { class: "cx-msg info", text: "L'envoi de mail n'est pas configuré (BREVO_API_KEY et MAIL_EXPEDITEUR dans Render) : ni vous ni les demandeurs ne recevez de mail, regardez ici de temps en temps." }),
      msg,
      lignes.length ? el("div", { style: "display:grid;gap:10px;margin-top:8px" }, lignes) : el("p", { class: "cx-petit", text: "Aucune demande en attente." })].filter(Boolean));
    if (aMontrer) {
      const o = document.querySelector('.onglet[data-vue="reglages"]'); if (o) o.click();
      setTimeout(() => zone.scrollIntoView({ block: "start", behavior: "smooth" }), 100);
    }
  }

  /* ---------- réglages communs de la société ----------
     Dossier de réponse (drive), tableau Excel, profil entreprise et alertes mail sont les mêmes pour tous
     les collaborateurs d'une société : l'administrateur de la société (ou de Vigie) les règle, le serveur
     les garde, chaque collaborateur les reçoit à l'ouverture de Vigie. Le mot de passe de la boîte des alertes
     n'est jamais envoyé en clair : il est chiffré par le serveur avec une clé propre à la société. */
  const CLES_SOC = ["vigie.onedrive.v1", "vigie.tableau.v1", "vigie.profil.v1", "vigie.imap.v1", "vigie.mail.v1"];
  const META_SOC = "vigie.societe.v1";
  const lsSetOrig = Storage.prototype.setItem, lsRemoveOrig = Storage.prototype.removeItem;
  let regSoc = null, minuterieSoc = null, envoiSoc = null;
  const chefSoc = () => !!(session && session.compte && (session.compte.role === "admin" || session.compte.role === "gerant"));
  const lireMetaSoc = () => { try { const m = JSON.parse(localStorage.getItem(META_SOC) || "null"); if (m && m.t && m.l) return m; } catch (e) {} return { t: {}, l: {} }; };
  const sauverMetaSoc = m => { try { lsSetOrig.call(localStorage, META_SOC, JSON.stringify(m)); } catch (e) {} };
  const posee = (k, v) => { if (v == null) lsRemoveOrig.call(localStorage, k); else lsSetOrig.call(localStorage, k, v); };
  // une modification locale d'un réglage commun par l'administrateur de la société part au serveur quelques secondes plus tard
  function surveiller(k) {
    if (!CLES_SOC.includes(k) || !regSoc || !regSoc.chef || enDemo()) return;
    clearTimeout(minuterieSoc); minuterieSoc = setTimeout(() => envoyerSociete(false).catch(e => console.log("Réglages société", e.message)), 3000);
  }
  Storage.prototype.setItem = function (k, v) { lsSetOrig.call(this, k, v); if (this === localStorage) surveiller(k); };
  Storage.prototype.removeItem = function (k) { lsRemoveOrig.call(this, k); if (this === localStorage) surveiller(k); };
  // boîte des alertes : jamais de mot de passe en clair ; chiffré pour la société
  async function imapVersSociete(brut) {
    let c; try { c = JSON.parse(brut); } catch (e) { return brut; }
    const n = { ...c, motdepasse: "" };
    if (c.motdepasse && c.souvenir) n.motdepasseChiffre = await appel("chiffrer", { texte: c.motdepasse, societe: true }).then(r => r.chiffre);
    else if (!/^s1\./.test(String(c.motdepasseChiffre || ""))) delete n.motdepasseChiffre; // chiffré pour une seule personne : inutilisable par l'équipe
    return JSON.stringify(n);
  }
  function imapVersLocal(v) {
    try {
      const d = JSON.parse(v), l = JSON.parse(localStorage.getItem("vigie.imap.v1") || "null");
      // même boîte : on garde le mot de passe en clair déjà connu sur cet appareil
      if (l && l.motdepasse && l.utilisateur === d.utilisateur) { d.motdepasse = l.motdepasse; d.souvenir = true; }
      return JSON.stringify(d);
    } catch (e) { return v; }
  }
  // envoie au serveur les réglages communs changés sur cet appareil (tous si tout = true)
  async function envoyerSociete(tout) {
    if (envoiSoc) await envoiSoc.catch(() => {});
    envoiSoc = (async () => {
      const m = lireMetaSoc(), cles = {}, locaux = {};
      for (const k of CLES_SOC) {
        const brut = localStorage.getItem(k);
        if (!tout && brut === (k in m.l ? m.l[k] : (regSoc.reglages[k] ? undefined : null))) continue;
        if (brut == null && !regSoc.reglages[k]) continue;
        cles[k] = brut == null ? null : k === "vigie.imap.v1" ? await imapVersSociete(brut) : brut;
        locaux[k] = brut;
      }
      if (!Object.keys(cles).length) return false;
      const r = await appel("reglages", { cles });
      for (const k of Object.keys(locaux)) { m.l[k] = locaux[k]; m.t[k] = r.reglages[k] ? r.reglages[k].t : Date.now(); }
      sauverMetaSoc(m); regSoc = r; majEncartSociete();
      return true;
    })();
    try { return await envoiSoc; } finally { envoiSoc = null; }
  }
  // lit les réglages communs ; renvoie true si un réglage de cet appareil a changé
  async function reglagesSociete() {
    if (!session || enDemo()) return false;
    // société connue de cet appareil avant la lecture (la session gardée date de la dernière connexion)
    const avant = lireMetaSoc().s || (session.compte && session.compte.societe && session.compte.societe.id) || null;
    let r; try { r = await appel("reglages"); } catch (e) { return false; }
    regSoc = r;
    let m = lireMetaSoc();
    let change = false;
    // compte déplacé dans une autre société : les réglages reçus de l'ancienne sont retirés de cet appareil
    // (sinon un nouvel administrateur enverrait à sa société le drive de la précédente)
    if (r.id && avant && avant !== r.id) {
      for (const k of CLES_SOC) if (k in m.l && localStorage.getItem(k) === m.l[k]) { posee(k, null); change = true; }
      m = { t: {}, l: {} };
    }
    m.s = r.id;
    for (const [k, x] of Object.entries(r.reglages)) {
      if (!CLES_SOC.includes(k)) continue;
      const brut = localStorage.getItem(k);
      // plus récent sur le serveur, ou (collaborateur) réglage changé sur cet appareil : on applique celui de la société
      if ((m.t[k] || 0) < x.t || (!r.chef && brut !== m.l[k])) {
        const v = k === "vigie.imap.v1" ? imapVersLocal(x.v) : x.v;
        if (v !== brut) { posee(k, v); change = true; }
        m.t[k] = x.t; m.l[k] = v;
      }
    }
    sauverMetaSoc(m);
    // administrateur : ce qui existe ici et pas encore sur le serveur (ou qui a changé) part à l'équipe
    if (r.chef) await envoyerSociete(false).catch(e => console.log("Réglages société", e.message));
    majEncartSociete();
    return change;
  }
  // clés que la synchronisation entre appareils (OneDrive personnel) doit laisser : elles viennent de la société
  const clesCommunes = () => (regSoc && !regSoc.chef ? Object.keys(regSoc.reglages) : []);
  function resumeReglage(k, v) {
    let d; try { d = JSON.parse(v); } catch (e) { d = null; }
    if (!d) return "défini";
    if (k === "vigie.onedrive.v1") return d.nom ? "dossier « " + d.nom + " »" : "dossier OneDrive";
    if (k === "vigie.tableau.v1") return d.webUrl ? "00_Suivi des marchés.xlsx" : "défini";
    if (k === "vigie.profil.v1") return (d.metiers || []).length + " métier(s), " + (d.deps || []).length + " département(s)";
    if (k === "vigie.imap.v1") return (d.utilisateur || "boîte") + (d.motdepasseChiffre ? ", mot de passe partagé" : ", sans mot de passe (chacun le saisit)");
    if (k === "vigie.mail.v1") return "alertes déjà importées ou écartées";
    return "défini";
  }
  const LIB_SOC = { "vigie.onedrive.v1": "Dossier de réponse (drive)", "vigie.tableau.v1": "Tableau Excel de suivi", "vigie.profil.v1": "Profil entreprise", "vigie.imap.v1": "Boîte des alertes mail", "vigie.mail.v1": "Tri des alertes mail" };
  function majEncartSociete() {
    const zone = document.getElementById("encartSociete");
    if (!zone) return;
    if (!regSoc || enDemo()) { zone.hidden = true; return; }
    zone.hidden = false;
    const r = regSoc, msg = el("p", { class: "cx-msg", role: "status" });
    zone.replaceChildren(...[
      el("h2", { text: "Réglages communs de la société « " + r.societe + " »" }),
      el("p", { class: "note-docs", text: r.chef
        ? "Ce que vous réglez ici (dossier de réponse, tableau Excel, profil entreprise, alertes mail) s'applique automatiquement à vos " + Math.max(0, r.collaborateurs - 1) + " collaborateur(s) à l'ouverture de Vigie. Ajoutez vos collaborateurs dans l'engrenage ⚙, « Gérer les comptes ». Chacun se connecte à Microsoft avec son propre compte : il doit avoir accès au dossier partagé."
        : "Ces réglages sont définis par l'administrateur de votre société et s'appliquent automatiquement sur cet appareil. Connectez-vous à Microsoft (Mon drive) avec votre propre compte pour ouvrir le dossier partagé." }),
      el("table", { class: "cx-table" }, el("tbody", {}, CLES_SOC.map(k => {
        const x = r.reglages[k];
        return el("tr", {}, el("td", { text: LIB_SOC[k] }), el("td", { text: x ? resumeReglage(k, x.v) : "pas encore réglé" }),
          el("td", { class: "cx-petit", text: x ? (x.nom || x.par) + ", " + dateCourte(x.t) : "" }));
      }))),
      r.chef ? el("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin-top:8px" },
        el("button", { type: "button", class: "btn", onclick: async e => {
          e.currentTarget.disabled = true;
          try { await envoyerSociete(true); } catch (err) { msg.className = "cx-msg err"; msg.textContent = err.message; return; }
          const m2 = document.querySelector("#encartSociete [role=status]"); if (m2) { m2.className = "cx-msg ok"; m2.textContent = "Réglages envoyés à l'équipe."; }
        } }, "Envoyer mes réglages actuels à l'équipe")) : null,
      msg].filter(Boolean));
  }

  function ecranReinitialisation(suite, jeton) {
    const msg = el("p", { class: "cx-msg", role: "alert" });
    const form = el("form", { style: "display:grid;gap:12px" },
      champ("Nouveau mot de passe (10 caractères minimum)", { type: "password", name: "nouveau", required: true, minlength: "10", autocomplete: "new-password" }),
      champ("Nouveau mot de passe, encore une fois", { type: "password", name: "confirmation", required: true, minlength: "10", autocomplete: "new-password" }),
      msg, bouton("Enregistrer et me connecter", "btn-plein"));
    const v = ecran(form, "Créer un nouveau mot de passe");
    form.onsubmit = async e => {
      e.preventDefault(); msg.className = "cx-msg"; msg.textContent = "";
      if (form.nouveau.value !== form.confirmation.value) { msg.className = "cx-msg err"; msg.textContent = "Les deux mots de passe sont différents."; return; }
      occupe(form, true, "Enregistrement…");
      const t = patience(msg);
      try {
        const r = await appel("reinitialisation", { jeton, nouveau: form.nouveau.value });
        clearTimeout(t); garder({ jeton: r.jeton, lien: r.lien, compte: r.compte });
        const b = blocSauvegarde(r.sauvegarde);
        if (b) form.replaceChildren(el("p", { class: "cx-msg ok", text: "Mot de passe enregistré." }), b, el("button", { type: "button", class: "btn btn-plein", text: "Continuer", onclick: () => { v.remove(); entrer(suite); } }));
        else { v.remove(); entrer(suite); }
      } catch (err) {
        clearTimeout(t); msg.className = "cx-msg err"; msg.textContent = err.message; occupe(form, false);
        if (err.statut === 400 && /expiré/.test(err.message)) form.append(el("p", { class: "cx-petit" }, el("a", { href: "#", text: "Redemander un lien", onclick: ev => { ev.preventDefault(); v.remove(); ecranOubli(suite); } })));
      }
    };
  }
  function ecranInstallation(suite, etat) {
    const msg = el("p", { class: "cx-msg", role: "alert" });
    const form = el("form", { style: "display:grid;gap:12px" },
      el("p", { class: "cx-msg info", text: "Première installation : créez le compte administrateur. Le code d'installation se trouve dans Render, service vigie-marches-dce, onglet Environment, variable VIGIE_CODE_INSTALLATION." }),
      champ("Code d'installation", { name: "code", required: true, autocomplete: "off", spellcheck: "false" }),
      champ("Votre nom", { name: "nom", required: true, autocomplete: "name" }),
      champ("Votre société", { name: "societe", required: true, autocomplete: "organization" }),
      champ("Adresse mail", { type: "email", name: "email", required: true, autocomplete: "username" }),
      champ("Mot de passe (10 caractères minimum)", { type: "password", name: "motdepasse", required: true, minlength: "10", autocomplete: "new-password" }),
      champ("Mot de passe, encore une fois", { type: "password", name: "confirmation", required: true, minlength: "10", autocomplete: "new-password" }),
      msg, bouton("Créer le compte administrateur", "btn-plein"),
      el("p", { class: "cx-petit" }, el("a", { href: "aide/comptes.html", target: "_blank", rel: "noopener", text: "Aide pas à pas" })));
    if (etat && !etat.installable) { msg.className = "cx-msg err"; msg.textContent = "Le serveur n'a pas encore de code d'installation : attendez la fin de son déploiement sur Render, puis rechargez la page."; }
    const v = ecran(form, "Installation");
    form.onsubmit = async e => {
      e.preventDefault(); msg.className = "cx-msg"; msg.textContent = "";
      if (form.motdepasse.value !== form.confirmation.value) { msg.className = "cx-msg err"; msg.textContent = "Les deux mots de passe sont différents."; return; }
      occupe(form, true, "Création…");
      try {
        const r = await appel("installation", { code: form.code.value, nom: form.nom.value, societe: form.societe.value, email: form.email.value, motdepasse: form.motdepasse.value });
        garder({ jeton: r.jeton, lien: r.lien, compte: r.compte });
        const b = blocSauvegarde(r.sauvegarde);
        if (b) { form.replaceChildren(el("p", { class: "cx-msg ok", text: "Compte administrateur créé." }), b, el("button", { type: "button", class: "btn btn-plein", text: "Continuer", onclick: () => { v.remove(); entrer(suite); } })); }
        else { v.remove(); entrer(suite); }
      } catch (err) { msg.className = "cx-msg err"; msg.textContent = err.message; occupe(form, false); }
    };
  }

  /* ---------- fenêtres (dialog) ---------- */
  function fenetre(titre, contenu, { obligatoire } = {}) {
    const d = el("dialog", { class: "cx-dlg" },
      el("div", { class: "cx-tete" }, el("h1", { text: titre }), obligatoire ? null : el("button", { type: "button", class: "cx-fermer", "aria-label": "Fermer", text: "×", onclick: () => d.close() })),
      el("div", { class: "cx-corps" }, contenu));
    if (obligatoire) d.addEventListener("cancel", e => e.preventDefault());
    d.addEventListener("close", () => d.remove());
    document.body.appendChild(d); d.showModal();
    return d;
  }
  function changerMotDePasse(obligatoire) {
    const msg = el("p", { class: "cx-msg", role: "alert" });
    const form = el("form", { style: "display:grid;gap:12px" },
      obligatoire ? el("p", { class: "cx-msg info", text: "Vous utilisez un mot de passe provisoire : choisissez le vôtre pour continuer." }) : null,
      champ(obligatoire ? "Mot de passe provisoire" : "Mot de passe actuel", { type: "password", name: "ancien", required: true, autocomplete: "current-password" }),
      champ("Nouveau mot de passe (10 caractères minimum)", { type: "password", name: "nouveau", required: true, minlength: "10", autocomplete: "new-password" }),
      champ("Nouveau mot de passe, encore une fois", { type: "password", name: "confirmation", required: true, minlength: "10", autocomplete: "new-password" }),
      msg, bouton("Enregistrer", "btn-plein"));
    const d = fenetre("Changer mon mot de passe", form, { obligatoire });
    form.onsubmit = async e => {
      e.preventDefault(); msg.className = "cx-msg"; msg.textContent = "";
      if (form.nouveau.value !== form.confirmation.value) { msg.className = "cx-msg err"; msg.textContent = "Les deux mots de passe sont différents."; return; }
      occupe(form, true, "Enregistrement…");
      try {
        const r = await appel("motdepasse", { ancien: form.ancien.value, nouveau: form.nouveau.value });
        garder({ jeton: r.jeton, lien: r.lien, compte: r.compte }); majBouton();
        const b = blocSauvegarde(r.sauvegarde);
        form.replaceChildren(el("p", { class: "cx-msg ok", text: "Mot de passe changé. Vos autres appareils devront se reconnecter." }), b, el("button", { type: "button", class: "btn btn-plein", text: "Fermer", onclick: () => d.close() }));
      } catch (err) { msg.className = "cx-msg err"; msg.textContent = err.message; occupe(form, false); }
    };
  }
  const ROLES_LIB = { admin: "Administrateur Vigie", gerant: "Administrateur de la société", utilisateur: "Utilisateur" };
  const sousTitre = texte => el("h2", { class: "cx-h2", text: texte });
  function telecharger(nom, objet) {
    const a = el("a", { href: URL.createObjectURL(new Blob([JSON.stringify(objet, null, 1)], { type: "application/json" })), download: nom });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  /* ---------- espace d'une société (administrateur Vigie, SAV) : ses comptes, ses réglages communs, des notes de suivi ---------- */
  async function espaceSociete(id, apres) {
    const msg = el("div", { role: "status" }), corps = el("div", { style: "display:grid;gap:10px" }, el("p", { class: "cx-petit", text: "Chargement…" }));
    const d = fenetre("Espace de la société", [corps, msg]);
    d.classList.add("cx-large");
    const dire = (texte, cls) => msg.replaceChildren(el("p", { class: "cx-msg " + cls, text: texte }));
    async function charger() {
      let r;
      try { r = await appel("societe/espace?id=" + encodeURIComponent(id)); } catch (e) { corps.replaceChildren(el("p", { class: "cx-msg err", text: e.message })); return; }
      const x = r.societe;
      d.querySelector(".cx-tete h1").textContent = "Espace de « " + x.nom + " »";
      const notes = el("textarea", { rows: "4", maxlength: "4000", style: "width:100%;box-sizing:border-box;border:1.5px solid var(--trait,#d5ddef);border-radius:8px;padding:9px 11px;font:inherit", placeholder: "Contrat, contacts, demandes de modification, incidents…" });
      notes.value = x.notes || "";
      corps.replaceChildren(
        el("p", { class: "cx-petit", text: "Tout ce qui est ici appartient à cette société seule : ses comptes, ses réglages communs (drive, tableau Excel, profil, alertes mail) et son travail d'équipe sont rangés à part sur le serveur. " + (x.actif ? "Accès ouvert" : "Accès suspendu") + ", créée le " + new Date(x.cree + "T12:00:00").toLocaleDateString("fr-FR") + "." }),
        sousTitre("Comptes (" + r.comptes.length + (x.places != null ? " sur " + x.places : "") + ")"),
        el("table", { class: "cx-table" }, el("tbody", {}, r.comptes.length ? r.comptes.map(c => el("tr", {},
          el("td", { text: c.nom + (c.provisoire ? " (provisoire)" : "") }), el("td", { class: "cx-mail", text: c.email }), el("td", { text: ROLES_LIB[c.role] || c.role })))
          : el("tr", {}, el("td", { class: "cx-petit", text: "Aucun compte." })))),
        sousTitre("Réglages communs"),
        el("table", { class: "cx-table" }, el("tbody", {}, CLES_SOC.map(k => {
          const v = r.reglages[k];
          return el("tr", {}, el("td", { text: LIB_SOC[k] }), el("td", { text: v ? resumeReglage(k, v.v) : "pas encore réglé" }),
            el("td", { class: "cx-petit", text: v ? (v.nom || v.par) + ", " + dateCourte(v.t) : "" }),
            el("td", {}, v ? el("button", { type: "button", class: "btn btn-rouge", text: "Effacer", title: "Le collaborateur concerné le réglera de nouveau", onclick: async () => {
              if (!confirm("Effacer le réglage « " + LIB_SOC[k] + " » de « " + x.nom + " » ? Son administrateur devra le refaire.")) return;
              try { const res = await appel("societe/reglages", { id, cles: { [k]: null } }); await charger(); dire("Réglage effacé.", "ok"); const b = blocSauvegarde(res.sauvegarde); if (b) msg.append(b); } catch (e) { dire(e.message, "err"); }
            } }) : null));
        }))),
        sousTitre("Notes de suivi (visibles par vous seul)"), notes,
        el("div", {}, el("button", { type: "button", class: "btn btn-plein", text: "Enregistrer les notes", onclick: async () => {
          try { const res = await appel("societe/modifier", { id, notes: notes.value }); dire("Notes enregistrées.", "ok"); const b = blocSauvegarde(res.sauvegarde); if (b) msg.append(b); } catch (e) { dire(e.message, "err"); }
        } })));
    }
    d.addEventListener("close", () => { if (apres) apres(); });
    await charger();
  }
  async function gererComptes() {
    const msg = el("div", { role: "status" });
    const zoneSocietes = el("div"), zoneComptes = el("div"), zoneSauvegarde = el("div"), entete = el("p", { class: "cx-petit" });
    const d = fenetre("Gérer les comptes", [entete, zoneSocietes, zoneComptes, msg, zoneSauvegarde]);
    d.classList.add("cx-large");
    const afficher = (texte, cls, extra) => { msg.replaceChildren(...[el("p", { class: "cx-msg " + cls, text: texte }), extra].filter(Boolean)); msg.scrollIntoView({ block: "nearest" }); };
    const remettre = (email, mdp, sauvegarde) => afficher("Mot de passe provisoire de " + email + " (à lui transmettre ; il le changera à sa première connexion) :", "ok",
      el("div", { style: "display:grid;gap:8px;margin-top:8px" }, el("div", { class: "cx-code", text: mdp }), blocSauvegarde(sauvegarde)));
    const agir = async (f, ok) => { try { const x = await f(); if (ok) afficher(ok, "ok", blocSauvegarde(x && x.sauvegarde)); await charger(); return x; } catch (e) { afficher(e.message, "err"); } };
    let filtre = "";

    async function charger() {
      let r;
      try { r = await appel("liste"); } catch (e) { afficher(e.message, "err"); return; }
      const admin = r.moi.role === "admin";
      const nomSoc = Object.fromEntries(r.societes.map(x => [x.id, x.nom]));
      const ma = r.societes.find(x => x.id === r.moi.societe);
      entete.textContent = admin
        ? "Chaque société cliente a ses comptes et son administrateur. Les marchés suivis, filtres et connexions (drive, messagerie) restent dans le navigateur de chacun."
        : "Société « " + (ma ? ma.nom : "") + " » : " + (ma ? ma.comptes + (ma.places != null ? " compte(s) sur " + ma.places + " prévus" : " compte(s)") : "") + ". Les marchés suivis, filtres et connexions (drive, messagerie) restent dans le navigateur de chacun.";

      // ----- sociétés (administrateur Vigie) -----
      if (admin) {
        const formSoc = el("form", { class: "cx-ligne" },
          champ("Nom de la société", { name: "nom", required: true }),
          champ("Nombre de comptes (vide = sans limite)", { type: "number", name: "places", min: "1", max: "1000" }),
          bouton("Créer la société", "btn-plein"));
        formSoc.onsubmit = async e => { e.preventDefault(); occupe(formSoc, true, "Création…"); const x = await agir(() => appel("societe/creer", { nom: formSoc.nom.value, places: formSoc.places.value }), "Société créée."); if (x) { filtre = x.societe.id; formSoc.reset(); await charger(); } occupe(formSoc, false); };
        zoneSocietes.replaceChildren(sousTitre("Sociétés clientes"),
          el("table", { class: "cx-table" },
            el("thead", {}, el("tr", {}, el("th", { text: "Société" }), el("th", { text: "Comptes" }), el("th", { text: "Accès" }), el("th"))),
            el("tbody", {}, r.societes.map(x => el("tr", { class: x.actif ? null : "cx-suspendu" },
              el("td", { text: x.nom + (x.id === r.moi.societe ? " (la vôtre)" : "") }),
              el("td", { text: x.comptes + (x.places != null ? " / " + x.places : "") }),
              el("td", { text: x.actif ? "Ouvert" : "Suspendu" }),
              el("td", {},
                el("button", { type: "button", class: "btn btn-plein", text: "Espace", title: "Comptes, réglages communs et notes de suivi de cette société", onclick: () => espaceSociete(x.id, charger) }), " ",
                el("button", { type: "button", class: "btn", text: "Renommer", onclick: () => { const n = prompt("Nouveau nom de la société :", x.nom); if (n && n.trim() && n.trim() !== x.nom) agir(() => appel("societe/modifier", { id: x.id, nom: n.trim() }), "Société renommée."); } }), " ",
                el("button", { type: "button", class: "btn", text: "Nombre de comptes", onclick: () => { const n = prompt("Nombre de comptes prévus pour « " + x.nom + " » (vide = sans limite) :", x.places == null ? "" : x.places); if (n !== null) agir(() => appel("societe/modifier", { id: x.id, places: n.trim() }), "Nombre de comptes enregistré."); } }), " ",
                x.id === r.moi.societe ? null : el("button", { type: "button", class: "btn" + (x.actif ? " btn-rouge" : ""), text: x.actif ? "Suspendre" : "Réactiver", onclick: () => { if (x.actif && !confirm("Suspendre l'accès de « " + x.nom + " » ? Ses comptes ne pourront plus se connecter jusqu'à la réactivation.")) return; agir(() => appel("societe/modifier", { id: x.id, actif: !x.actif }), x.actif ? "Accès suspendu." : "Accès réactivé."); } }), " ",
                x.comptes ? null : el("button", { type: "button", class: "btn btn-rouge", text: "Supprimer", onclick: () => { if (confirm("Supprimer la société « " + x.nom + " » ?")) agir(() => appel("societe/supprimer", { id: x.id }), "Société supprimée."); } })))))),
          el("h3", { class: "cx-h3", text: "Nouvelle société" }), formSoc);
      }

      // ----- comptes -----
      if (admin && filtre && !nomSoc[filtre]) filtre = "";
      const choixFiltre = admin ? el("select", { "aria-label": "Société affichée", onchange: e => { filtre = e.target.value; charger(); } },
        el("option", { value: "", text: "Toutes les sociétés" }), r.societes.map(x => el("option", { value: x.id, text: x.nom, selected: x.id === filtre }))) : null;
      const liste = r.comptes.filter(c => !filtre || (c.societe && c.societe.id === filtre));
      const choixRole = (valeur, attrs = {}) => el("select", attrs, r.roles.map(k => el("option", { value: k, text: ROLES_LIB[k], selected: k === valeur })));
      const lignes = liste.map(c => {
        const vous = c.email === session.compte.email;
        const role = vous || !r.roles.includes(c.role) ? el("span", { text: ROLES_LIB[c.role] || c.role }) : choixRole(c.role, { "aria-label": "Rôle de " + c.email, onchange: e => agir(() => appel("modifier", { email: c.email, role: e.target.value }), "Rôle changé.") });
        const soc = !admin ? null : vous ? el("span", { text: c.societe ? c.societe.nom : "" })
          : el("select", { "aria-label": "Société de " + c.email, onchange: e => agir(() => appel("modifier", { email: c.email, societe: e.target.value }), "Compte déplacé.") }, r.societes.map(x => el("option", { value: x.id, text: x.nom, selected: c.societe && x.id === c.societe.id })));
        return el("tr", {},
          el("td", { text: c.nom + (c.provisoire ? " (provisoire)" : "") }), el("td", { class: "cx-mail", text: c.email }),
          admin ? el("td", {}, soc) : null, el("td", {}, role),
          el("td", {}, vous ? el("span", { class: "cx-petit", text: "vous" }) : [
            el("button", { type: "button", class: "btn", text: "Nouveau mot de passe", onclick: async () => { if (!confirm("Donner un nouveau mot de passe provisoire à " + c.email + " ? L'ancien ne marchera plus.")) return; try { const x = await appel("reinitialiser", { email: c.email }); remettre(c.email, x.motdepasse, x.sauvegarde); charger(); } catch (e) { afficher(e.message, "err"); } } }), " ",
            el("button", { type: "button", class: "btn btn-rouge", text: "Supprimer", onclick: () => { if (confirm("Supprimer le compte de " + c.email + " ?")) agir(() => appel("supprimer", { email: c.email }), "Compte supprimé."); } })]));
      });
      const form = el("form", { class: "cx-ligne" },
        champ("Nom", { name: "nom", required: true }),
        champ("Adresse mail", { type: "email", name: "email", required: true }),
        bouton("Créer le compte", "btn-plein"));
      const selRole = choixRole("utilisateur", { name: "role" });
      const selSoc = admin ? el("select", { name: "societe" }, r.societes.map(x => el("option", { value: x.id, text: x.nom, selected: x.id === (filtre || r.moi.societe) }))) : null;
      const options = el("div", { class: "cx-options" }, el("label", {}, "Rôle", selRole), selSoc ? el("label", {}, "Société", selSoc) : null);
      form.onsubmit = async e => {
        e.preventDefault(); occupe(form, true, "Création…");
        try {
          const x = await appel("creer", { nom: form.nom.value, email: form.email.value, role: selRole.value, ...(selSoc ? { societe: selSoc.value } : {}) });
          remettre(form.email.value.trim().toLowerCase(), x.motdepasse, x.sauvegarde); form.reset(); await charger();
        } catch (err) { afficher(err.message, "err"); }
        occupe(form, false);
      };
      zoneComptes.replaceChildren(
        el("div", { class: "cx-titre-ligne" }, sousTitre("Comptes"), choixFiltre),
        el("table", { class: "cx-table" },
          el("thead", {}, el("tr", {}, el("th", { text: "Nom" }), el("th", { class: "cx-mail", text: "Adresse mail" }), admin ? el("th", { text: "Société" }) : null, el("th", { text: "Rôle" }), el("th"))),
          el("tbody", {}, lignes.length ? lignes : el("tr", {}, el("td", { colspan: "5", class: "cx-petit", text: "Aucun compte." })))),
        el("h3", { class: "cx-h3", text: "Nouveau compte" }), form, options,
        el("p", { class: "cx-petit", text: "Administrateur de la société : peut créer et gérer les comptes de sa société." + (admin ? " Administrateur Vigie : gère toutes les sociétés." : "") }));

      // ----- sauvegarde (administrateur Vigie) -----
      if (admin) {
        const copies = r.base ? await appel("copies").then(x => x.copies).catch(() => []) : [];
        const choixCopie = copies.length ? el("select", { "aria-label": "Copie automatique" }, copies.map(x => el("option", { value: x.jour, text: new Date(x.jour + "T12:00:00").toLocaleDateString("fr-FR") + " (" + x.comptes + " comptes)" }))) : null;
        zoneSauvegarde.replaceChildren(sousTitre("Sauvegarde"),
          el("p", { class: "cx-petit", text: r.base
            ? "Les comptes sont enregistrés dans la base de données, avec une copie automatique chaque jour (30 jours gardés). Téléchargez aussi une sauvegarde de temps en temps et gardez-la en lieu sûr : elle contient les empreintes des mots de passe."
            : "Les comptes sont enregistrés dans la variable VIGIE_COMPTES de Render. Téléchargez une sauvegarde de temps en temps et gardez-la en lieu sûr : elle contient les empreintes des mots de passe." }),
          el("div", { class: "cx-options" },
            el("button", { type: "button", class: "btn btn-plein", text: "Télécharger une sauvegarde", onclick: async () => { try { telecharger("vigie-comptes-" + new Date().toISOString().slice(0, 10) + ".json", await appel("sauvegarde")); } catch (e) { afficher(e.message, "err"); } } }),
            choixCopie ? el("span", { class: "cx-options" }, choixCopie, el("button", { type: "button", class: "btn", text: "Télécharger cette copie", onclick: async () => { try { telecharger("vigie-comptes-" + choixCopie.value + ".json", await appel("sauvegarde?jour=" + choixCopie.value)); } catch (e) { afficher(e.message, "err"); } } })) : null),
          el("p", { class: "cx-petit" }, el("a", { href: "aide/comptes.html#sauvegarde", target: "_blank", rel: "noopener", text: "Aide : sauvegarde et restauration" })));
      }
    }
    charger();
  }

  /* ---------- engrenage des réglages, en haut à droite du bandeau ---------- */
  let btn = null;
  function majBouton() {
    if (!btn || !session) return;
    btn.title = "Réglages · " + (session.compte.nom || session.compte.email);
  }
  async function deconnecter() { if (enDemo()) await effacerDemo(); else garder(null); location.reload(); }
  function cliquer(sel) { const b = document.querySelector(sel); if (b) b.click(); }
  function menu() {
    const ouvert = document.querySelector(".cx-menu"); if (ouvert) { ouvert.remove(); return; }
    const c = session.compte, r = btn.getBoundingClientRect();
    const item = (texte, action, cls) => el("button", { type: "button", role: "menuitem", class: cls || null, onclick: () => { m.remove(); action(); } }, texte);
    const synchro = window.Synchro && window.Synchro.etat();
    const m = el("div", { class: "cx-menu", role: "menu", style: `top:${r.bottom + window.scrollY + 6}px;right:${Math.max(8, document.documentElement.clientWidth - r.right)}px` },
      el("div", { class: "cx-qui" }, el("b", { text: c.nom }), enDemo() ? "Accès démo, sans compte" : c.email + (c.societe ? " · " + c.societe.nom : "") + (c.role === "admin" ? " · administrateur Vigie" : c.role === "gerant" ? " · administrateur" : "")),
      el("div", { class: "cx-titre", text: "Connexions" }),
      document.querySelector("#btnOd") ? item("☁  Mon drive (OneDrive, dossier du PC…)", () => cliquer("#btnOd")) : null,
      document.querySelector("#btnMail") ? item("✉  Alertes mail", () => cliquer("#btnMail")) : null,
      synchro ? el("div", { class: "cx-note", text: synchro }) : null,
      el("div", { class: "cx-titre", text: enDemo() ? "Démo" : "Mon compte" }),
      enDemo() ? el("div", { class: "cx-note", text: "Espace de démonstration : " + lireDemo().dossiers.length + " dossier(s) sur " + MAX_DEMO + ", aucune synchronisation, tout est effacé en quittant." }) : null,
      enDemo() ? null : item("🔑  Changer mon mot de passe", () => changerMotDePasse(false)),
      c.role === "admin" || c.role === "gerant" ? item("👥  Gérer les comptes", gererComptes) : null,
      c.role === "admin" ? item("📨  Demandes de compte", () => chargerDemandes(true)) : null,
      enDemo() ? item("↩  Quitter la démo (tout effacer)", quitterDemo, "rouge") : item("↩  Se déconnecter", deconnecter, "rouge"));
    document.body.appendChild(m);
    setTimeout(() => document.addEventListener("click", function f(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener("click", f); } }), 0);
  }
  function poserBouton() {
    if (btn) return;
    const nav = document.querySelector(".bandeau .onglets"), zone = document.querySelector(".bandeau-in");
    if (!zone) return;
    btn = el("button", { type: "button", class: "cx-roue", id: "btnCompte", "aria-label": "Mon compte", title: "Mon compte", "aria-haspopup": "menu", onclick: menu });
    btn.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6a.5.5 0 0 0 .1-.6l-2-3.5a.5.5 0 0 0-.6-.2l-2.5 1a7.3 7.3 0 0 0-1.7-1l-.4-2.6a.5.5 0 0 0-.5-.4h-4a.5.5 0 0 0-.5.4l-.4 2.6a7.3 7.3 0 0 0-1.7 1l-2.5-1a.5.5 0 0 0-.6.2l-2 3.5a.5.5 0 0 0 .1.6L4.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6a.5.5 0 0 0-.1.6l2 3.5c.1.2.4.3.6.2l2.5-1c.5.4 1.1.7 1.7 1l.4 2.6c0 .2.2.4.5.4h4c.3 0 .5-.2.5-.4l.4-2.6c.6-.3 1.2-.6 1.7-1l2.5 1c.2.1.5 0 .6-.2l2-3.5a.5.5 0 0 0-.1-.6L19.4 13ZM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7Z"/></svg>';
    if (nav) nav.after(btn); else zone.appendChild(btn);
    majBouton();
  }

  /* ---------- un espace par compte Vigie sur un même navigateur ----------
     Quand un autre compte se connecte sur cet appareil, les données du compte précédent
     (marchés, statuts, drive, boîte mail, connexion Microsoft, dossier du PC) sont mises de côté
     dans IndexedDB et le nouveau compte démarre vierge ; elles reviennent quand ce compte se reconnecte. */
  const PROPRIO = "vigie.proprietaire.v1";
  const GARDEES = new Set([CLE, PROPRIO, "vigie.espaces.v2"]);
  const estDuCompte = k => (/^vigie\./.test(k) && !GARDEES.has(k))
    || /^msal\.|login\.(windows\.net|microsoftonline\.com)|6b6c5506-bb5e-48d4-a594-eca34bf48837/i.test(k);
  function idb() { return new Promise((ok, ko) => { const r = indexedDB.open("vigie", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); }); }
  async function idbFaire(mode, f) { const db = await idb(); return new Promise((ok, ko) => { const t = db.transaction("kv", mode); const s = t.objectStore("kv"); let res; const r = f(s); if (r) r.onsuccess = () => { res = r.result; }; t.oncomplete = () => ok(res); t.onerror = () => ko(t.error); }); }
  // range les données présentes sous le nom d'un compte, puis les efface de l'appareil
  async function ranger(proprio) {
    const ls = window.localStorage;
    const cles = []; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && estDuCompte(k)) cles.push(k); }
    const local = {}; cles.forEach(k => { local[k] = ls.getItem(k); });
    let racine = null; try { racine = await idbFaire("readonly", s => s.get("racine")); } catch (e) {}
    let deja = null; try { deja = await idbFaire("readonly", s => s.get("espace:" + proprio)); } catch (e) {}
    if (!deja && !proprio.startsWith("efface:") && !estDemo(proprio) && (cles.length || racine)) await idbFaire("readwrite", s => s.put({ local, racine: racine || null, le: new Date().toISOString() }, "espace:" + proprio));
    cles.forEach(k => ls.removeItem(k));
    try { await idbFaire("readwrite", s => s.delete("racine")); } catch (e) {}
  }
  // compte Microsoft mémorisé sur l'appareil (cache MSAL)
  function utilisateurMicrosoft() {
    const ls = window.localStorage;
    try {
      for (let i = 0; i < ls.length; i++) {
        const k = ls.key(i); if (!k || !/login\.(windows\.net|microsoftonline\.com)/i.test(k)) continue;
        const v = JSON.parse(ls.getItem(k) || "null"); if (v && v.username && v.homeAccountId) return String(v.username).toLowerCase();
      }
    } catch (e) {}
    return "";
  }
  // vérification unique : réglages laissés par un autre compte avant la séparation des espaces
  // (compte Microsoft mémorisé différent du compte Vigie connecté) : le compte connecté repart vierge
  async function verifierHeritage(email) {
    const ls = window.localStorage, DRAPEAU = "vigie.espaces.v2";
    if (ls.getItem(DRAPEAU)) return false;
    try { ls.setItem(DRAPEAU, "1"); } catch (e) {}
    const autre = utilisateurMicrosoft();
    if (!autre || autre === email) return false;
    // automatique, sans question : ces réglages sont rangés sous le compte Microsoft qui les a créés
    await ranger(autre);
    ls.setItem(PROPRIO, email);
    return true;
  }
  async function basculerCompte(email) {
    const ls = window.localStorage;
    let proprio = ls.getItem(PROPRIO);
    if (!proprio) {
      // première fois : les données présentes appartiennent au dernier compte synchronisé, sinon à celui qui se connecte
      try { const m = JSON.parse(ls.getItem("vigie.synchro.v1") || "null"); proprio = (m && m.compte) || email; } catch (e) { proprio = email; }
    }
    if (proprio === email) { ls.setItem(PROPRIO, email); return verifierHeritage(email); }
    try { ls.setItem("vigie.espaces.v2", "1"); } catch (e) {}
    // 1) mise de côté des données du compte précédent
    await ranger(proprio);
    // 2) retour des données de ce compte s'il s'est déjà servi de cet appareil
    let espace = null; try { espace = await idbFaire("readonly", s => s.get("espace:" + email)); } catch (e) {}
    if (espace) {
      Object.entries(espace.local || {}).forEach(([k, v]) => { try { ls.setItem(k, v); } catch (e) {} });
      if (espace.racine) { try { await idbFaire("readwrite", s => s.put(espace.racine, "racine")); } catch (e) {} }
      try { await idbFaire("readwrite", s => s.delete("espace:" + email)); } catch (e) {}
    }
    ls.setItem(PROPRIO, email);
    return true;
  }

  /* ---------- démarrage ---------- */
  let suiteLancee = false;
  async function entrer(suite) {
    // l'appli a déjà lu les données au chargement : si elles appartenaient à un autre compte, on les range puis on recharge
    try { if (await basculerCompte(String(session.compte.email || "").toLowerCase())) { location.reload(); return; } }
    catch (e) { console.log("Espace du compte", e && e.message); }
    poserBouton(); majBandeauDemo();
    if (enDemo() && session.compte.demo && session.compte.demo.fin) setTimeout(sessionPerdue, Math.min(2e9, Math.max(1000, session.compte.demo.fin - Date.now())));
    // démo : pas de copie dans le OneDrive (synchronisation entre appareils)
    if (!suiteLancee) {
      suiteLancee = true;
      // réglages communs de la société avant le démarrage de l'appli (5 s au plus : le serveur peut dormir)
      if (!enDemo()) {
        let lance = false;
        const p = reglagesSociete().then(change => { if (lance && change && typeof toast === "function") { toast("Réglages de votre société mis à jour…"); setTimeout(() => location.reload(), 800); } }).catch(() => {});
        await Promise.race([p, new Promise(r => setTimeout(r, 5000))]);
        lance = true;
      }
      suite(); if (window.Synchro && !enDemo()) window.Synchro.demarrer(session.compte.email);
    }
    if (session.compte.provisoire) changerMotDePasse(true);
    chargerDemandes(voirDemandes); voirDemandes = false;
    // demandes et réglages communs relus à chaque ouverture de l'onglet Réglages (une demande peut arriver Vigie ouvert)
    const ongletReglages = document.querySelector('.onglet[data-vue="reglages"]');
    if (ongletReglages && !ongletReglages.dataset.cxDemandes) { ongletReglages.dataset.cxDemandes = "1"; ongletReglages.addEventListener("click", () => { chargerDemandes(); }); }
    setInterval(() => { if (document.visibilityState === "visible") chargerDemandes(); }, 5 * 60e3);
  }
  let voirDemandes = false;
  function sessionPerdue() {
    if (document.querySelector(".cx-voile")) return;
    if (enDemo()) { effacerDemo().then(() => { session = null; majBandeauDemo(); ecranConnexion(() => location.reload(), "La démo est terminée : tout ce qu'elle contenait a été effacé de ce navigateur."); }); return; }
    garder(session && { compte: session.compte }); // garde l'adresse pour pré-remplir
    session = null;
    ecranConnexion(() => {}, "Votre session a expiré : reconnectez-vous pour continuer.");
  }
  function demarrer(suite) {
    // lien « mot de passe oublié » reçu par mail : #reinit=jeton
    const m = /[#&]reinit=([\w.-]+)/.exec(location.hash);
    if (m) { history.replaceState(null, "", location.pathname + location.search); garder(null); return ecranReinitialisation(suite, m[1]); }
    // lien direct vers la démo : https://vigie-marches.onrender.com/#demo
    // lien du mail « demande de compte » : https://vigie-marches.onrender.com/#demandes
    if (/^#demandes\b/.test(location.hash)) { voirDemandes = true; history.replaceState(null, "", location.pathname + location.search); }
    const versDemo = /^#demo\b/.test(location.hash);
    if (versDemo) history.replaceState(null, "", location.pathname + location.search);
    if (session && session.compte && session.compte.role === "demo" && (!session.jeton || expire(session.jeton))) {
      // démo expirée : on efface ce qu'elle a laissé avant toute chose
      return effacerDemo().then(() => { const reste = () => (versDemo ? lancerDemo(suite) : ecranConnexion(suite, "La démo est terminée : tout ce qu'elle contenait a été effacé de ce navigateur.")); reste(); });
    }
    if (versDemo && !(session && session.jeton && !expire(session.jeton))) return lancerDemo(suite);
    if (!session || !session.jeton || expire(session.jeton)) return ecranConnexion(suite);
    entrer(suite);
    // en arrière-plan : vérifie le compte et renouvelle le jeton des liens
    const rafraichir = () => appel("moi").then(r => { session.lien = r.lien; session.compte = r.compte; garder(session); majBouton(); chargerDemandes(); })
      .catch(e => { if (e.statut === 401) sessionPerdue(); });
    rafraichir(); setInterval(() => { rafraichir(); reglagesSociete(); }, 6 * 3600e3);
  }
  window.addEventListener("hashchange", () => { if (/[#&]reinit=/.test(location.hash)) location.reload(); });
  // « Repartir de zéro sur cet appareil » : tout ce compte Vigie redevient vierge ici (son fichier OneDrive de synchronisation reste)
  async function repartirDeZero() { await ranger("efface:" + Date.now()); location.reload(); }
  window.Comptes = { clesCommunes, envoyerReglagesSociete: () => envoyerSociete(true), demarrer, deconnecter, repartirDeZero, demoDossier, enDemo, session: () => session, chiffrer: texte => appel("chiffrer", { texte }).then(r => r.chiffre) };
})();

/* Vigie Marchés : Statuts, multi-sélecteurs, filtres, sources, divers. */
"use strict";
/* ---------- Statuts ---------- */
function snapshot(m){ const {source,nbLots,horsBoamp,idweb,objet,acheteur,parution,limite,types,deps,descripteurs,procedure,famille,nature,urlAvis,description,lieu,duree,montant,lots,cpv,urlDocs,urlDepot,urlProfil,urls,refAcheteur,refDocs,villeAcheteur,accordCadre,manuel,lienSaisi,siretAcheteur}=m; return {...(source?{source,nbLots,horsBoamp}:{}),siretAcheteur,manuel,lienSaisi,villeAcheteur,accordCadre,idweb,objet,acheteur,parution,limite,types,deps,descripteurs,procedure,famille,nature,urlAvis,description:(description||"").slice(0,1500),lieu,duree,montant,lots,cpv,urlDocs,urlDepot,urlProfil,urls,refAcheteur,refDocs}; }
function changerStatut(m,k){
  const actuel=statuts[m.idweb]&&statuts[m.idweb].statut;
  if(k==="reponse"&&actuel!=="reponse"){
    // travail d'équipe : un marché « J'y réponds » n'est pris que par un collaborateur de la société
    if(equipeVisible()&&!equipePeutPrendre(m)) return;
    // « Qui répond ? » : la personne qui répond est identifiée sur l'encart et dans le tableau Excel
    demanderQuiRepond(m).then(qui=>{
      if(!qui) return;
      // accès démo : 3 dossiers « J'y réponds » au plus
      if(window.Comptes&&Comptes.demoDossier&&!Comptes.demoDossier(m)) return;
      if(equipeVisible()) equipePrendre(m,qui.email&&qui.email!==Equipe.moi?qui.email:undefined).then(ok=>{ if(ok) appliquerStatut(m,k,actuel,qui.nom); });
      else appliquerStatut(m,k,actuel,qui.nom);
    });
    return;
  }
  if(actuel==="reponse"&&(equipeVisible()||Equipe.entrees[m.idweb])) equipeLiberer(m.idweb);
  appliquerStatut(m,k,actuel);
}
function appliquerStatut(m,k,actuel,qui){
  if(actuel===k){ delete statuts[m.idweb]; toast("Statut retiré"); }
  else{ if(typeof oublierSupprime==="function") oublierSupprime(m.idweb); statuts[m.idweb]={statut:k,date:new Date().toISOString(),m:snapshot(m),...(statuts[m.idweb]&&statuts[m.idweb].dce?{dce:statuts[m.idweb].dce}:{}),...(k==="reponse"&&qui?{qui}:{})}; toast("« "+LIB_STATUT[k]+" » enregistré"); if(k==="reponse") preparerDossier(m).finally(()=>synchroTableau(false)); }
  if(!ecrire(CLE_STATUTS,statuts)) toast("Attention : ce navigateur bloque l'enregistrement local");
  document.querySelectorAll('.carte[data-id="'+CSS.escape(m.idweb)+'"]').forEach(c=>c.replaceWith(carte(m)));
  majCompteSuivis(); afficherRappels();
  if(!$("#vue-suivi").hidden) afficherSuivi();
}
/* ---------- « Qui répond ? » (au clic sur « J'y réponds ») ---------- */
const CLE_QUI="vigie.qui.v1";
function nomDuCompte(){ const s=window.Comptes&&Comptes.session&&Comptes.session(); return s&&s.compte?(s.compte.nom||s.compte.email||""):""; }
// Renvoie {nom, email?} ou null si annulé.
// Équipe : l'administrateur choisit un collaborateur, un collaborateur répond lui-même (pas de question).
// Compte seul : nom proposé = celui du compte, modifiable (plusieurs personnes peuvent partager un compte).
function demanderQuiRepond(m){
  if(equipeVisible()&&!Equipe.chef) return Promise.resolve({nom:nomMembre(Equipe.moi),email:Equipe.moi});
  return new Promise(fini=>{
    let champ;
    if(equipeVisible()){
      champ=el("select",{"aria-label":"Personne qui répond"},Equipe.membres.map(x=>el("option",{value:x.email,text:x.nom+(x.email===Equipe.moi?" (vous)":""),selected:x.email===Equipe.moi})));
    }else{
      const anciens=lire(CLE_QUI,[]).filter(Boolean);
      champ=el("input",{type:"text",list:"quiListe",value:anciens[0]||nomDuCompte(),placeholder:"Prénom Nom","aria-label":"Personne qui répond",autocomplete:"off"});
      champ.style.cssText="font:15px var(--f-texte,inherit);letter-spacing:0";
      champ._liste=el("datalist",{id:"quiListe"},[...new Set([nomDuCompte(),...anciens])].filter(Boolean).map(n=>el("option",{value:n})));
    }
    const fermer=r=>{ fond.remove(); document.removeEventListener("keydown",echap); fini(r); };
    const echap=e=>{ if(e.key==="Escape") fermer(null); };
    const form=el("form",{class:"captcha qui-repond",role:"dialog","aria-modal":"true","aria-label":"Qui répond ?"},
      el("h3",{text:"Qui répond à ce marché ?"}),
      el("p",{class:"note-docs",text:"« "+(m.objet||"").slice(0,120)+" »"}),
      el("label",{class:"qui-champ"},"Personne qui répond",champ,champ._liste||null),
      el("p",{class:"note-docs",text:"Vigie crée ensuite le dossier de la consultation, y télécharge et dézippe le DCE, et crée les sous-dossiers : "+SOUS_DOSSIERS_REPONSE.join(", ")+"."}),
      el("div",{class:"actions"},
        el("button",{type:"button",class:"btn",onclick:()=>fermer(null)},"Annuler"),
        el("button",{type:"submit",class:"btn btn-rouge",style:"background:var(--rouge);color:var(--blanc)"},"J'y réponds")));
    form.onsubmit=e=>{
      e.preventDefault();
      if(champ.tagName==="SELECT"){ fermer({email:champ.value,nom:nomMembre(champ.value)}); return; }
      const nom=champ.value.trim(); if(!nom){ champ.focus(); return; }
      ecrire(CLE_QUI,[nom,...lire(CLE_QUI,[]).filter(x=>x!==nom)].slice(0,10));
      fermer({nom});
    };
    const fond=el("div",{class:"captcha-fond"},form);
    fond.addEventListener("mousedown",e=>{ if(e.target===fond) fermer(null); });
    document.addEventListener("keydown",echap);
    document.body.append(fond);
    champ.focus(); if(champ.select) champ.select();
  });
}
function majSnapshots(items){ let chg=false; items.forEach(m=>{ if(statuts[m.idweb]&&!manuels[m.idweb]){ statuts[m.idweb].m=snapshot(m); chg=true; } }); if(chg) ecrire(CLE_STATUTS,statuts); }
function majCompteSuivis(){ $("#nbSuivis").textContent=Object.keys(statuts).length; }

let filtreSuivi="";
function afficherSuivi(){
  const f=$("#suiviFiltres"); f.innerHTML="";
  const tousS=Object.values(statuts);
  const comptes={"":tousS.length}; Object.keys(LIB_STATUT).forEach(k=>comptes[k]=tousS.filter(s=>s.statut===k).length);
  [["","Tous"],...Object.entries(LIB_STATUT)].forEach(([k,lib])=>{
    const b=el("button",{type:"button",class:"statut","data-s":k||"tous","aria-pressed":String(filtreSuivi===k),text:lib+" ("+comptes[k]+")"});
    b.onclick=()=>{ filtreSuivi=k; afficherSuivi(); };
    f.append(b);
  });
  const items=tousS.filter(s=>!filtreSuivi||s.statut===filtreSuivi)
    .sort((a,b)=>(a.m.limite||"9999").localeCompare(b.m.limite||"9999")).map(s=>s.m);
  const cont=$("#listeSuivi"); cont.innerHTML="";
  if(!items.length) cont.append(el("div",{class:"etat",text:"Aucun marché suivi pour l'instant. Dans la recherche, cliquez sur « ⭐ À suivre » ou « J'y réponds » sur un encart pour le retrouver ici."}));
  else{ const frag=document.createDocumentFragment(); items.forEach(m=>frag.append(ligneSuivi(m))); cont.append(frag); }
  majBarreSuivi(items.map(m=>m.idweb));
}

/* ---------- Multi-sélecteurs ---------- */
function multiSelecteur(cont,options,choix,placeholder,surChange){
  cont.innerHTML="";
  const opts=typeof options==="function"?options:()=>options;
  const btn=el("button",{type:"button",class:"multi-btn","aria-expanded":"false"});
  const pop=el("div",{class:"multi-pop",hidden:true});
  const rech=el("input",{type:"search",placeholder:"Filtrer la liste…","aria-label":"Filtrer la liste"});
  const lst=el("div",{class:"multi-liste"});
  const puces=el("div",{class:"puces"});
  pop.append(rech,lst);
  cont.append(btn,pop,puces);
  function rendre(){
    btn.textContent=choix.length?choix.length+" sélectionné"+(choix.length>1?"s":""):placeholder;
    const filtre=rech.value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
    lst.innerHTML="";
    let groupe=null;
    opts().forEach(([v,lib,g])=>{
      const norm=lib.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
      if(filtre&&!norm.includes(filtre)&&!v.toLowerCase().startsWith(filtre)) return;
      const cb=el("input",{type:"checkbox",checked:choix.includes(v)});
      cb.onchange=()=>{ const i=choix.indexOf(v); if(cb.checked&&i<0) choix.push(v); if(!cb.checked&&i>=0) choix.splice(i,1); rendrePuces(); btn.textContent=choix.length?choix.length+" sélectionné"+(choix.length>1?"s":""):placeholder; surChange(); };
      if(g&&g!==groupe){ groupe=g; lst.append(el("div",{class:"multi-groupe",text:g})); }
      lst.append(el("label",{},cb,lib));
    });
  }
  function rendrePuces(){
    puces.innerHTML="";
    choix.forEach(v=>{
      const o=opts().find(o=>o[0]===v); const lib=o?String(o[1]).replace(/\s+\(\d[\d\s\u202f]*\)$/,""):v;
      const x=el("button",{type:"button","aria-label":"Retirer "+lib,text:"×"});
      x.onclick=()=>{ choix.splice(choix.indexOf(v),1); rendrePuces(); rendre(); surChange(); };
      puces.append(el("span",{class:"puce"},lib,x));
    });
  }
  btn.onclick=()=>{ const ouvrir=pop.hidden; pop.hidden=!ouvrir; btn.setAttribute("aria-expanded",String(ouvrir)); if(ouvrir){ rech.value=""; rendre(); rech.focus(); } };
  rech.oninput=rendre;
  document.addEventListener("click",e=>{ if(!cont.contains(e.target)){ pop.hidden=true; btn.setAttribute("aria-expanded","false"); } });
  rendre(); rendrePuces();
  return {rafraichir(){ rendre(); rendrePuces(); }};
}

/* ---------- Filtres : sauvegarde / restauration ---------- */
function sauverFiltres(){
  ecrire(CLE_FILTRES,{type:etat.type,metiers:etat.metiers,regions:etat.regions,deps:etat.deps,liste:etat.liste,mots:$("#fMots").value,complet:$("#fTexteComplet").checked,acheteur:$("#fAcheteur").value,nature:$("#fNature").value,publie:$("#fPublie").value,enCours:$("#fEnCours").checked,plateformes:$("#fPlateformes")?$("#fPlateformes").checked:true,tri:$("#fTri").value});
}
function restaurerFiltres(){
  const f=lire(CLE_FILTRES,null); if(!f) return;
  etat.type=f.type||""; etat.metiers.splice(0,etat.metiers.length,...(f.metiers||[])); etat.deps.splice(0,etat.deps.length,...(f.deps||[])); etat.regions.splice(0,etat.regions.length,...(f.regions||[])); etat.liste.splice(0,etat.liste.length,...(Array.isArray(f.liste)?f.liste:[]));
  $("#fMots").value=f.mots||""; $("#fTexteComplet").checked=!!f.complet; $("#fAcheteur").value=f.acheteur||"";
  $("#fNature").value=f.nature??"APPEL_OFFRE"; $("#fPublie").value=f.publie||""; $("#fEnCours").checked=f.enCours!==false; if($("#fPlateformes")) $("#fPlateformes").checked=f.plateformes!==false; $("#fTri").value=f.tri||"datelimitereponse asc";
}
/* ---------- Liste de mots-clés (au moins un) ---------- */
function afficherListeMots(){
  const c=$("#fListe"); if(!c) return; c.innerHTML="";
  etat.liste.forEach((k,i)=>{
    const x=el("button",{type:"button","aria-label":"Retirer "+k,text:"×"});
    x.onclick=()=>{ etat.liste.splice(i,1); afficherListeMots(); rechercher(0); };
    c.append(el("span",{class:"puce"},k,x));
  });
  if(etat.liste.length>1){
    const v=el("button",{type:"button",class:"puce-vider",text:"Vider la liste"});
    v.onclick=()=>{ etat.liste.length=0; afficherListeMots(); rechercher(0); };
    c.append(v);
  }
}
// ajoute les mots tapés (séparés par des virgules) ; renvoie vrai si la liste a changé
function ajouterMotsListe(){
  const champ=$("#fListeMot"), vus=new Set(etat.liste.map(k=>sansAccent(k)));
  let ajout=false;
  decouperMots(champ.value).forEach(k=>{ const n=sansAccent(k); if(!vus.has(n)){ vus.add(n); etat.liste.push(k.slice(0,80)); ajout=true; } });
  champ.value="";
  if(ajout) afficherListeMots();
  return ajout;
}
function majSegments(){ document.querySelectorAll("#fType button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.v===etat.type))); }

/* ---------- Sources ---------- */
const SOURCES=[
  {nom:"BOAMP",url:"https://www.boamp.fr/",etat:"ok",lib:"Intégré",txt:"API open data publique, interrogée en direct par cet outil. Filtres, compteur et encarts reposent sur ces données."},
  {nom:"DECP · marchés attribués",url:"https://data.economie.gouv.fr/explore/dataset/decp-v3-marches-valides/",etat:"ok",lib:"Intégré",txt:"API open data publique. Elle alimente l'onglet « Marchés attribués », le bouton « Historique acheteur » et, sur chaque encart, le volet « Qui gagne chez cet acheteur ? » : titulaires, montants, nombre d'offres reçues, prix constatés dans le département."},
  {nom:"TED (Journal officiel de l'UE)",url:"https://ted.europa.eu/",etat:"partiel",lib:"Non branché",txt:"API publique ouverte, mais pour la France elle reprend les mêmes avis que le BOAMP (marchés au-dessus des seuils européens). La brancher ferait des doublons."},
  {nom:"PLACE (État)",url:"https://www.marches-publics.gouv.fr/",etat:"partiel",lib:"Via BOAMP",txt:"Pas d'API publique de recherche. Les marchés de l'État publiés au BOAMP renvoient vers PLACE. Le DCE s'y télécharge sans compte (identification facultative)."},
  {nom:"Maximilien (Île-de-France)",url:"https://marches.maximilien.fr/",etat:"partiel",lib:"Via BOAMP",txt:"Pas d'API publique. Même moteur que PLACE : DCE en général téléchargeable sans compte. Les annonces publiées au BOAMP y renvoient."},
  {nom:"AWS-Achat",url:"https://www.marches-publics.info/",etat:"partiel",lib:"Via BOAMP",txt:"Pas d'API publique. Compte entreprise gratuit souvent nécessaire pour télécharger le DCE."},
  {nom:"achatpublic.com",url:"https://www.achatpublic.com/",etat:"partiel",lib:"Via BOAMP",txt:"Pas d'API publique. Compte gratuit nécessaire pour télécharger le DCE."},
  {nom:"e-marchespublics",url:"https://www.e-marchespublics.com/",etat:"partiel",lib:"Via BOAMP",txt:"Pas d'API publique. Compte gratuit nécessaire pour télécharger le DCE."},
];
function afficherSources(){
  const c=$("#sources"); c.innerHTML="";
  SOURCES.forEach(s=>c.append(el("div",{class:"source"},
    el("div",{style:"display:flex;justify-content:space-between;gap:8px;align-items:center"},el("h3",{text:s.nom}),el("span",{class:"tag "+s.etat,text:s.lib})),
    el("p",{text:s.txt}),
    el("a",{class:"btn",href:s.url,target:"_blank",rel:"noopener",style:"align-self:flex-start"},"Ouvrir le site"))));
}

/* ---------- Divers ---------- */
function $(s){ return document.querySelector(s); }
let toastT; function toast(t){ const e=$("#toast"); e.textContent=t; e.hidden=false; clearTimeout(toastT); toastT=setTimeout(()=>e.hidden=true,2200); }

function changerVue(v){
  document.querySelectorAll(".onglet").forEach(b=>b.setAttribute("aria-selected",String(b.dataset.vue===v)));
  ["recherche","suivi","reglages","attribues"].forEach(x=>$("#vue-"+x).hidden=(x!==v));
  if(v==="suivi"){ afficherSuivi(); afficherBord(); }
}

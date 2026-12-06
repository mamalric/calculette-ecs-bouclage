/* Calculette ECS et bouclage : onglet "Besoins et production". Besoins journaliers par postes
   (annexe B de la NF EN 12831-3), profil horaire, production à charge, mélangée ou sans
   stockage, couples volume-puissance et courbes cumulées de la journée. Tout le calcul vient du
   moteur src/en12831_3.js ; ce fichier assemble les données, contrôle et dessine.
   Global ECS_PRODUCTION. */
(function (racine) {
  "use strict";
  // Dans Node (pilotage par une IA, tests), le moteur se charge par require ; le dessin reste propre à la page.
  const E = racine.EN12831_3 || (typeof require !== "undefined" ? require("./en12831_3.js") : null);
  // Guides ADEME/COSTIC, en option non normative (besoins, profils, pointes, estimation du bouclage)
  const C = racine.ECS_COSTIC || (typeof require !== "undefined" ? require("./costic.js") : null);
  const VOLUMES = [100, 150, 200, 300, 400, 500, 750, 1000, 1500, 2000, 2500, 3000, 4000, 5000];
  const TYPES = { charge: "stockage à charge", melange: "stockage mélangé", instantanee: "production sans stockage" };
  const $ = id => document.getElementById(id);
  const fmt = (x, d) => (x == null || !isFinite(x)) ? "-" : Number(x).toLocaleString("fr-FR", { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  const f1 = x => (x == null || !isFinite(x)) ? "-" : Number(x).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const num = (v, d) => (v === "" || v == null || !isFinite(Number(v))) ? d : Number(v);
  const trouve = (liste, id) => liste.find(b => b.id === id);
  const pluriel = u => /^kg /.test(u) ? u : u.replace(/^(\S+)/, "$1(s)").replace(/ installée$/, " installée(s)");
  const heure = i => `${Math.floor(i / 60)} h ${String(i % 60).padStart(2, "0")}`;
  const somme = x => x.reduce((a, b) => a + (Number(b) || 0), 0);

  /* ---------------- modèle */
  function defaut() {
    return { postes: [], profil: "logementCollectif", profilSaisi: null, type: "charge",
      tStockMax: 60, tFroide: E.T_FROIDE, tPuisage: E.T_PUISAGE, hRel: 0.5, tAmbiante: 20,
      generateur: "chaudiereSol", delai: 6, position: "vertical", tCharge: 70, puissanceEchangeur: "",
      qsbMode: "defaut", conduites: 2, qsb: "", sWatts: "",
      distMode: "bouclage", distW: "", sommeDebits: 1, typeDebit: "logement",
      estArchi: "colonnes", estLa: "", estDea: 28, estLr: "", estDer: 16, estClasse: 4, estTa: 20,
      volume: 500, puissance: "", existant: false };
  }
  const normaliser = pr => Object.assign(defaut(), pr || {});

  // Fourchette d'un besoin COSTIC : valeurs types, ou moyenne plus ou moins un écart-type
  function plageCostic(b) { return b.et ? `${f1(b.defaut)} l plus ou moins ${f1(b.et)}` : `${f1(b.min)} à ${f1(b.max)} l`; }
  /* Postes de besoin : un choix par ligne de l'annexe B, les valeurs des guides COSTIC en option,
     plus la saisie du projet. */
  const CATALOGUE = [
    { groupe: "Logements (annexe B, formules B.1 à B.5)", items: [["log:collectif", "Logements collectifs"], ["log:individuel", "Logements individuels ou maisons mitoyennes"]] },
    { groupe: "Volume par unité (tableau B.4)", items: E.BESOINS_VOLUME.map(b => ["vol:" + b.id, `${b.nom} (${fmt(b.litres)} l par ${b.unite})`]) },
    { groupe: "Énergie par unité (tableau B.3)", items: E.BESOINS_ENERGIE.map(b => ["enu:" + b.id, `${b.nom} (${fmt(b.kwh, 2)} kWh par ${b.unite})`]) },
    { groupe: "Énergie par surface (tableau B.3)", items: E.BESOINS_ENERGIE.filter(b => b.whm2).map(b => ["ens:" + b.id, `${b.nom} (${fmt(b.whm2)} Wh/m² de ${b.surface})`]) },
    { groupe: "Litres par personne (tableau B.5, formule 20)", items: E.BESOINS_PERSONNE.map(b => ["per:" + b.id, `${b.nom} (${b.min} à ${b.max} l par personne)`]) },
    ...(C ? [
      { groupe: "Guide COSTIC habitat, non normatif (moyenne annuelle à 40 °C)", items: C.BESOINS.filter(b => b.groupe === "habitat").map(b => ["cos:" + b.id, b.nom]) },
      { groupe: "Guide COSTIC tertiaire, non normatif (moyenne annuelle à 40 °C)", items: C.BESOINS.filter(b => b.groupe === "tertiaire").map(b => ["cos:" + b.id, `${b.nom} (${plageCostic(b)} par ${b.unite})`]) }] : []),
    { groupe: "Donnée du projet (hors annexe B)", items: [["lib:litres", "Volume journalier saisi"], ["lib:kwh", "Énergie journalière saisie"]] }
  ];
  const LIBELLES = Object.fromEntries(CATALOGUE.flatMap(g => g.items));
  const libelle = cle => String(LIBELLES[cle] || cle).replace(/ \([^()]*\)$/, "");
  const nomPoste = po => po.nom || libelle(po.cle);

  const PROFILS_B1 = ["XXS", "XS", "S", "M", "L", "XL", "XXL"];
  const PROFILS_B2 = ["logementIndividuel", "logementCollectif", "foyerPersonnesAgees", "residenceEtudiants", "hopital"];
  // Profils des guides COSTIC : clé "cos:<profil>", en option non normative
  const estCostic = k => String(k || "").startsWith("cos:");
  const profilDef = k => estCostic(k) ? (C && C.PROFILS[String(k).slice(4)]) || null : E.PROFILS[k] || null;
  const profilOk = k => profilDef(k) || E.PROFILS.logementCollectif;
  const nomProfil = pr => pr.profil === "saisi" ? "profil saisi (donnée du projet)"
    : estCostic(pr.profil) ? `${profilOk(pr.profil).nom}, ${profilOk(pr.profil).jours} (${profilOk(pr.profil).source}, non normatif)`
    : `${profilOk(pr.profil).nom} (NF EN 12831-3, ${profilOk(pr.profil).source})`;

  /* ---------------- calcul */
  function calculPoste(po, pr) {
    const [t, ref] = String(po.cle || "").split(":");
    const n = Math.max(0, num(po.n, 0));
    const r = { kwh: 0, litres: null, tC: null, tF: null, detail: "", source: "", unite: "", param: null, alerte: null, saisi: false };
    if (t === "log") {
      r.unite = "logement(s)"; r.param = { k: "surface", lib: "Surface habitable par logement", unite: "m²" };
      r.source = "annexe B, formules (B.1) à (B.5)";
      const S = num(po.surface, 0);
      if (S <= 0) { r.detail = "surface habitable à saisir"; return r; }
      const b = E.besoinLogement(S, ref === "collectif");
      r.litres = n * b.litres; r.tC = b.tChaude; r.tF = b.tFroide; r.kwh = E.energieVolume(r.litres, r.tC, r.tF);
      r.detail = `Par logement : ${fmt(b.nEq, 2)} personne équivalente, ${fmt(b.litresParPersonne, 1)} l par personne, ${fmt(b.litres, 1)} l à 60 °C (eau froide 13,5 °C).`;
    } else if (t === "vol") {
      const b = trouve(E.BESOINS_VOLUME, ref); if (!b) return r;
      r.unite = pluriel(b.unite); r.source = "tableau B.4";
      r.litres = n * b.litres; r.tC = E.B4_T_CHAUDE; r.tF = E.B4_T_FROIDE; r.kwh = E.energieVolume(r.litres, r.tC, r.tF);
      r.detail = `${fmt(b.litres)} l à 60 °C par ${b.unite} et par jour, eau froide à 13,5 °C.`;
    } else if (t === "enu") {
      const b = trouve(E.BESOINS_ENERGIE, ref); if (!b) return r;
      r.unite = pluriel(b.unite); r.source = "tableau B.3";
      r.kwh = n * b.kwh; r.detail = `${fmt(b.kwh, 2)} kWh par ${b.unite} et par jour.`;
    } else if (t === "ens") {
      const b = trouve(E.BESOINS_ENERGIE, ref); if (!b) return r;
      r.unite = "m²"; r.source = "tableau B.3";
      r.kwh = n * b.whm2 / 1000; r.detail = `${fmt(b.whm2)} Wh par m² de ${b.surface} et par jour.`;
    } else if (t === "per") {
      const b = trouve(E.BESOINS_PERSONNE, ref); if (!b) return r;
      r.unite = "personne(s)"; r.source = "tableau B.5 et formule (20)";
      r.param = { k: "lpp", lib: "Litres par personne et par jour", unite: "l/j", defaut: b.max };
      const lpp = num(po.lpp, b.max);
      r.litres = n * lpp; r.tC = num(pr.tPuisage, E.T_PUISAGE); r.tF = num(pr.tFroide, E.T_FROIDE); r.kwh = E.energieVolume(r.litres, r.tC, r.tF);
      r.detail = `${fmt(lpp)} l par personne à la température de puisage (fourchette du tableau : ${b.min} à ${b.max} l).`;
      if (lpp < b.min || lpp > b.max) r.alerte = `${fmt(lpp)} l par personne, hors de la fourchette du tableau B.5 (${b.min} à ${b.max} l)`;
    } else if (t === "cos") {
      // Guides COSTIC : moyenne annuelle à 40 °C, portée au jour de pointe (non normatif)
      const b = C && C.besoin(ref); if (!b) return r;
      const hab = b.groupe === "habitat", par = hab ? "par logement standard et par jour" : (C.PAR[b.unite] || `par ${b.unite} et par jour`);
      r.unite = pluriel(b.unite); r.source = b.source; r.costic = b;
      r.param = { k: "lpp", lib: `Litres à 40 °C ${par}, moyenne annuelle`, unite: "l/j", defaut: b.defaut };
      r.param2 = { k: "pointe", lib: "Coefficient du jour de pointe", unite: "x", defaut: b.pointe ? b.pointe.k : 1 };
      const lpp = num(po.lpp, b.defaut), k = Math.max(0, num(po.pointe, b.pointe ? b.pointe.k : 1));
      r.k = k; r.nLog = hab ? n : 0; r.ns = hab ? n * b.ns : 0;
      r.litres = n * (hab ? b.ns : 1) * lpp * k; r.tC = C.T_REF; r.tF = num(pr.tFroide, E.T_FROIDE); r.kwh = E.energieVolume(r.litres, r.tC, r.tF);
      r.detail = (hab ? `${fmt(b.ns, 1)} logement standard x ${fmt(lpp)} l à 40 °C` : `${f1(lpp)} l à 40 °C ${par}`) + `, moyenne annuelle, x ${f1(k)} pour le jour de pointe (guide COSTIC, non normatif).`;
      if (b.min != null && (lpp < b.min || lpp > b.max)) r.alerte = `${f1(lpp)} l à 40 °C, hors de la fourchette du guide (${plageCostic(b)})`;
    } else if (ref === "litres") {
      r.unite = "l/j"; r.source = "donnée du projet"; r.saisi = true;
      r.param = { k: "tChaude", lib: "Température de ce volume", unite: "°C", defaut: 60 };
      r.litres = n; r.tC = num(po.tChaude, 60); r.tF = num(pr.tFroide, E.T_FROIDE); r.kwh = E.energieVolume(n, r.tC, r.tF);
      r.detail = `Volume saisi, chauffé depuis l'eau froide (formule 19).`;
    } else {
      r.unite = "kWh/j"; r.source = "donnée du projet"; r.saisi = true; r.kwh = n; r.detail = "Énergie journalière saisie.";
    }
    return r;
  }

  function calculer(pr, bouclage, par) {
    const res = { postes: pr.postes.map(po => calculPoste(po, pr)), alertes: [], erreurs: [], type: pr.type };
    res.besoinJour = somme(res.postes.map(r => r.kwh));
    res.profilX = pr.profil === "saisi" ? (pr.profilSaisi || E.PROFILS.logementCollectif.x).map(v => Math.max(0, Number(v) || 0)) : profilOk(pr.profil).x;
    res.sommeProfil = somme(res.profilX);
    const tS = num(pr.tStockMax, 60), tF = num(pr.tFroide, E.T_FROIDE), tP = num(pr.tPuisage, E.T_PUISAGE);
    res.volumeEquivalent = res.besoinJour > 0 && tS > tF ? res.besoinJour * 3600 / (E.CW * (tS - tF)) : 0;

    // Pertes de distribution : celles des boucles de circulation (§ 6.4.2.6), reprises du synoptique.
    res.dist = { w: 0, texte: "non comptées" };
    if (pr.distMode === "bouclage") {
      if (par.mode === "boucle" && bouclage && bouclage.boucles && bouclage.boucles.length) res.dist = { w: bouclage.pertes, texte: "pertes du réseau bouclé, NF DTU 60.11 P1-2" };
      else if (par.mode === "boucle") {
        res.dist = { w: 0, texte: "aucune boucle calculée sur le synoptique" };
        if (pr.postes.length) res.alertes.push({ niveau: "moyenne", texte: "Pertes du bouclage non comptées : aucune boucle n'est encore calculée sur le synoptique", source: "NF EN 12831-3, § 6.4.2.6" });
      } else res.dist = { w: 0, texte: par.mode === "tracage" ? "ruban chauffant : pertes compensées par le ruban" : "sans maintien : aucune boucle de circulation" };
    } else if (pr.distMode === "estimation") {
      // Estimation rapide d'avant-projet (guide COSTIC des réseaux bouclés), avant le tracé du synoptique
      if (par.mode === "boucle") {
        const est = res.estimation = C.estimationBouclage({ architecture: pr.estArchi, la: pr.estLa, dea: pr.estDea, lr: pr.estLr, der: pr.estDer,
          classe: pr.estClasse, tEau: num(par.tDepart, 60), ta: pr.estTa, majoration: num(par.singulieres, 0) / 100 });
        est.erreurs.forEach(e => res.erreurs.push(e));
        res.dist = { w: est.total, texte: "estimation rapide d'avant-projet, guide COSTIC des réseaux bouclés" };
        if (!est.erreurs.length) res.alertes.push({ niveau: "moyenne", texte: "Pertes du bouclage estimées en avant-projet sur des longueurs estimées (guide non normatif) : à remplacer par le calcul du synoptique une fois le réseau tracé", source: "guide COSTIC des réseaux bouclés, § 3.5.1 et fig. 15" });
      } else res.dist = { w: 0, texte: par.mode === "tracage" ? "ruban chauffant : pertes compensées par le ruban" : "sans maintien : aucune boucle de circulation" };
    } else if (pr.distMode === "saisie") res.dist = { w: Math.max(0, num(pr.distW, 0)), texte: "pertes saisies" };
    const kwDis = res.dist.w / 1000;

    pr.postes.forEach((po, i) => {
      const r = res.postes[i];
      if (r.alerte) res.alertes.push({ niveau: "moyenne", texte: `${nomPoste(po)} : ${r.alerte}`, source: r.costic ? r.source : "NF EN 12831-3, tableau B.5" });
      if (r.costic && !r.costic.pointe && !(num(po.pointe, 0) > 1)) res.alertes.push({ niveau: "moyenne", texte: `${nomPoste(po)} : le guide ne donne pas de jour de pointe pour cet usage, coefficient à fixer (${f1(r.k)} retenu)`, source: r.source });
      if (r.saisi) res.alertes.push({ niveau: "moyenne", texte: `Besoin du poste ${nomPoste(po)} saisi, hors annexe B : donnée du projet à justifier`, source: "NF EN 12831-3, § 6.5" });
      if (r.param && r.param.k === "surface" && !(num(po.surface, 0) > 0)) res.erreurs.push(`${nomPoste(po)} : surface habitable à saisir`);
    });
    if (res.postes.some(r => r.costic)) res.alertes.push({ niveau: "moyenne", texte: "Besoins des guides COSTIC, non normatifs : moyennes annuelles mesurées en sortie de production, portées au jour de pointe ; elles comprennent déjà une part des pertes de distribution, comptées aussi avec le bouclage", source: "guide habitat, p. 5 et 6 ; guide tertiaire, p. 6" });
    if (pr.profil === "saisi") res.alertes.push({ niveau: "moyenne", texte: "Profil horaire saisi, hors des tableaux B.1 et B.2 : donnée du projet à justifier", source: "NF EN 12831-3, § 6.5.1" });
    if (estCostic(pr.profil)) res.alertes.push({ niveau: "moyenne", texte: String(pr.profil).startsWith("cos:habitat") ? "Profil horaire du guide COSTIC habitat, non normatif : moyenne de 32 immeubles, relevée sur la courbe du guide" : "Profil horaire du guide COSTIC tertiaire, non normatif : relevé sur un seul site, que le guide présente comme un exemple", source: profilOk(pr.profil).source });
    // Logements des guides COSTIC : contrôle des volumes de pointe (habitat, fig. 30)
    res.nLogCostic = somme(res.postes.map(r => r.nLog || 0)); res.nsCostic = somme(res.postes.map(r => r.ns || 0));
    if (!pr.postes.length) return res;
    if (!(res.besoinJour > 0)) { res.erreurs.push("Besoin journalier nul : saisir les quantités des postes"); return res; }
    if (!(res.sommeProfil > 0)) { res.erreurs.push("Profil horaire vide"); return res; }
    res.besoins = E.courbeBesoins(res.besoinJour, res.profilX);
    let pointe = 0; for (const v of res.besoins.parMinute) pointe = Math.max(pointe, v * 60);
    res.pointe = pointe;
    if (tP <= tF) { res.erreurs.push("La température de puisage doit dépasser celle de l'eau froide"); return res; }

    if (pr.type === "instantanee") {
      const vd = E.debitConception(num(pr.sommeDebits, 0), pr.typeDebit);
      res.debit = vd;
      if (!(vd > 0)) { res.erreurs.push("Somme des débits de soutirage trop faible : le débit de conception de la formule (B.6) n'est pas positif"); return res; }
      res.puissanceEff = E.puissanceDirecte(vd, tP, tF);
      res.puissanceN = res.puissanceEff + kwDis;
      if (pr.existant) {
        const pe = num(pr.puissance, 0) > 0 ? num(pr.puissance) : null;
        res.existant = { puissance: pe };
        if (pe == null) res.erreurs.push("Installation existante : saisir sa puissance");
        else if (pe + 1e-9 < res.puissanceN) res.alertes.unshift({ niveau: "haute", texte: `Installation existante insuffisante : ${f1(pe)} kW pour ${fmt(res.puissanceN, 1)} kW nécessaires au débit de conception`, source: "NF EN 12831-3, § 6.4.3.5" });
      }
      if (res.nLogCostic > 0) res.alertes.push({ niveau: "moyenne", texte: "Pointes du guide COSTIC non contrôlées : elles ne conviennent pas à une production sans stockage, qui se dimensionne sur les débits instantanés", source: "guide habitat, p. 16" });
      return res;
    }

    if (tS <= tP) { res.erreurs.push("La température maximale de stockage doit dépasser la température de puisage"); return res; }
    const delai = pr.generateur === "saisi" ? Math.max(0, num(pr.delai, 0)) : ((trouve(E.DELAIS_GENERATEURS, pr.generateur) || {}).min || 0);
    const base = { besoins: res.besoins, type: pr.type, tStockMax: tS, tFroide: tF, tPuisage: tP, hRel: Math.min(0.99, Math.max(0, num(pr.hRel, 0.5))),
      position: pr.position, tCharge: num(pr.tCharge, 70), tAmbiante: num(pr.tAmbiante, 20), pertesDistribution: kwDis, delai: delai + E.DELAI_DISTRIBUTION };
    const phiEch = pr.type === "melange" && num(pr.puissanceEchangeur, 0) > 0 ? num(pr.puissanceEchangeur) : null;
    if (phiEch != null) base.puissanceEchangeur = phiEch;
    res.delai = base.delai; res.base = base;
    if (pr.type === "melange" && base.tCharge <= tS) { res.erreurs.push("La température de charge du générateur doit dépasser la température maximale de stockage (formule 14)"); return res; }
    if (par.mode === "boucle" && num(par.tDepart, 0) > tS + 1e-9) res.alertes.push({ niveau: "haute", texte: `Départ du bouclage à ${f1(par.tDepart)} °C, au-dessus de la température maximale de stockage (${f1(tS)} °C)`, source: "cohérence avec le synoptique" });

    // Couples volume-puissance, pertes en veille par défaut du tableau B.8.
    res.couples = E.couples(Object.assign({}, base, { flAuto: true, qsbAuto: true, conduites: num(pr.conduites, 2) }), VOLUMES)
      .map(c => Object.assign(c, { qMax: c.fl ? E.capaciteMax(c.volume, tS, tF, c.fl) : null }));

    // Volume retenu
    const V = num(pr.volume, 0);
    if (!(V > 0)) { res.erreurs.push("Volume de stockage retenu à saisir"); return res; }
    const fl = E.facteurCharge(pr.type, pr.position, V);
    let qsb = null, qsbTexte;
    if (pr.qsbMode === "fabricant") { qsb = num(pr.qsb, null); qsbTexte = "donnée du fabricant (NF EN 12897)"; }
    else if (pr.qsbMode === "s") { const s = num(pr.sWatts, null); qsb = s == null ? null : E.pertesVeilleDepuisS(s); qsbTexte = `S = ${f1(s)} W, formule (7)`; }
    else { qsb = E.pertesVeilleDefaut(V, num(pr.conduites, 2)); qsbTexte = `tableau B.8, ${fmt(num(pr.conduites, 2))} conduites`; }
    if (qsb == null) {
      res.erreurs.push(pr.qsbMode === "defaut" ? "Au-delà de 2 000 l, le tableau B.8 ne donne pas de pertes en veille : saisir la valeur du fabricant (NF EN 12897) ou la valeur S" : "Pertes en veille du réservoir à saisir");
      return res;
    }
    const p = Object.assign({}, base, { volume: V, fl, qsb });
    const ret = res.retenu = { volume: V, fl, qsb, qsbTexte, qMax: E.capaciteMax(V, tS, tF, fl),
      pertesStockageJour: E.pertesStockageMinute(qsb, tS, base.tAmbiante) * 1440, plancher: E.puissancePlancher(p) };
    res.minimale = E.puissanceMinimale(p);
    const saisie = num(pr.puissance, 0) > 0 ? num(pr.puissance) : null;
    if (pr.existant && saisie == null) res.erreurs.push("Installation existante : saisir la puissance de sa production");
    ret.puissanceSaisie = saisie != null;
    ret.puissance = saisie != null ? saisie : (res.minimale != null ? Math.ceil(res.minimale * 10 - 1e-9) / 10 : null);
    if (V >= 400 && tS < 55) res.alertes.push({ niveau: "moyenne", texte: `Stockage de ${fmt(V)} l sous 55 °C : l'eau stockée doit être portée chaque jour à une température suffisante pendant la durée de l'annexe 1`, source: "arrêté du 23 juin 1978 modifié, art. 36" });
    if (ret.puissance == null) {
      res.erreurs.push(pr.type === "melange" ? "Aucune puissance n'assure les besoins avec ce volume : sa capacité minimale (formule 5) est trop proche de sa capacité, augmenter le volume" : "Aucune puissance n'assure les besoins avec ce volume");
      return res;
    }
    res.sim = E.simuler(Object.assign({}, p, { puissance: ret.puissance, jours: 2, puissanceEchangeur: phiEch != null ? phiEch : ret.puissance }));
    if (pr.existant) res.existant = { volume: V, puissance: ret.puissance, assure: res.sim.assure };
    if (!res.sim.assure) res.alertes.unshift({ niveau: "haute",
      texte: `${pr.existant ? "Installation existante insuffisante : alimentation" : "Alimentation"} non assurée avec ${fmt(V)} l et ${f1(ret.puissance)} kW : il manque ${fmt(-res.sim.margeMin, 2)} kWh vers ${heure(res.sim.minuteMarge % 1440)}` + (res.minimale != null ? ` ; ${fmt(res.minimale, 1)} kW au moins pour ce volume` : ""),
      source: "NF EN 12831-3, § 6.4.3.3" });
    controlePointes(res, ret, base, kwDis);
    return res;
  }

  /* Contrôle non normatif des logements saisis par le guide COSTIC habitat : chaque volume de pointe
     de la fig. 30 (litres à 60 °C, eau froide à 9 °C), dans son domaine de validité, doit être fourni
     par le stockage plein (capacité maximale moins la capacité minimale) et par le générateur après
     son délai, pertes de distribution retranchées. */
  function controlePointes(res, ret, base, kwDis) {
    if (!(res.nLogCostic > 0) || !C) return;
    const utile = ret.qMax - (res.sim.qMin || 0), p = Math.max(0, ret.puissance - kwDis);
    res.pointesCostic = C.pointesHabitat(res.nLogCostic, res.nsCostic).map(x => {
      const besoin = E.energieVolume(x.litres, 60, C.T_FROIDE_POINTES), dispo = utile + p * Math.max(0, x.heures - base.delai / 60);
      return Object.assign(x, { besoin, dispo, couvert: dispo + 1e-9 >= besoin });
    });
    const val = res.pointesCostic.filter(x => x.valide), ko = val.filter(x => !x.couvert);
    const duree = x => x.heures < 1 ? "10 min" : `${fmt(x.heures)} h`;
    if (!val.length) res.alertes.push({ niveau: "moyenne", texte: `Pointes du guide COSTIC non contrôlées : ${fmt(res.nLogCostic)} logements, hors du domaine des formules (plus de 10 logements pour 10 min et de 10 logements standards pour 1 h, plus de 20 au-delà)`, source: "guide habitat, fig. 30" });
    else if (ko.length) res.alertes.push({ niveau: "moyenne", texte: `Pointes du guide COSTIC non couvertes (contrôle non normatif) : ${ko.map(x => `${duree(x)}, ${fmt(x.besoin, 1)} kWh pour ${fmt(x.dispo, 1)} disponibles`).join(" ; ")}`, source: "guide habitat, fig. 30" });
  }

  /* ---------------- dessins */
  function graduations(max, n) {
    if (!(max > 0)) return { pas: 1, max: 1 };
    const brut = max / n, p = Math.pow(10, Math.floor(Math.log10(brut)));
    const pas = [1, 2, 2.5, 5, 10].map(k => k * p).find(s => s >= brut - 1e-12);
    return { pas, max: Math.ceil(max / pas - 1e-9) * pas };
  }
  const fmtPas = (v, pas) => fmt(v, pas < 1 ? (pas < 0.1 ? 2 : 1) : 0);
  const COUL_PAGE = { besoin: "var(--serie-besoin)", fourni: "var(--serie-fourni)", barre: "var(--primaire)", texte: "var(--discret)", grille: "var(--ligne-2)", axe: "var(--ligne)", marche: "var(--encre-2)" };
  const COUL_NOTE = { besoin: "#1b6fb0", fourni: "#c2452d", barre: "#7da32f", texte: "#676e69", grille: "#e6e9e5", axe: "#c9ccc8", marche: "#525754" };
  const GEO = { W: 720, H: 290, g: 56, d: 16, h: 14, b: 46 };

  function svgCourbes(res, coul, page) {
    const { W, H, g, d, h, b } = GEO;
    const sim = res.sim, B = res.besoins.cumul, F = i => sim.contenu[i] + B[i], qMin = sim.qMin;
    let ymax = 0;
    for (let i = 0; i < 1440; i++) ymax = Math.max(ymax, F(i), B[i] + qMin);
    const gr = graduations(ymax * 1.04, 5);
    const X = i => g + (W - g - d) * i / 1440, Y = v => h + (H - h - b) * (1 - v / gr.max);
    const t = (x, y, s, ancre, extra) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${ancre || "middle"}" style="fill:${coul.texte};font-size:10.5px"${extra || ""}>${s}</text>`;
    let s = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg"${page ? ' class="courbe" id="svgCourbes"' : ""} role="img" aria-label="Courbes cumulées des besoins et de la fourniture sur la journée" font-family="Inter, Segoe UI, Arial, sans-serif">`;
    for (let v = 0; v <= gr.max + 1e-9; v += gr.pas) s += `<line x1="${g}" x2="${W - d}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" style="stroke:${v === 0 ? coul.axe : coul.grille};stroke-width:1"/>` + t(g - 7, Y(v) + 3.5, fmtPas(v, gr.pas), "end");
    for (let hh = 0; hh <= 24; hh += 3) s += t(X(hh * 60), H - b + 15, hh + " h");
    const ym = h + (H - h - b) / 2;
    s += t(13, ym, "énergie cumulée (kWh)", "middle", ` transform="rotate(-90 13 ${ym.toFixed(1)})"`);
    // bande de marche du générateur
    const yb = H - b + 24;
    for (let i = 0; i < 1440;) {
      if (!sim.enMarche[i]) { i++; continue; }
      let j = i; while (j < 1440 && sim.enMarche[j]) j++;
      s += `<rect x="${X(i).toFixed(1)}" y="${yb}" width="${Math.max(1, X(j) - X(i)).toFixed(1)}" height="7" rx="2" style="fill:${coul.marche};opacity:.38"/>`;
      i = j;
    }
    s += t(g - 7, yb + 6.5, "marche", "end");
    const chemin = f => { let p = `M${X(0).toFixed(1)},${Y(f(0)).toFixed(1)}`; for (let k = 2; k < 1440; k += 2) p += `L${X(k + 1).toFixed(1)},${Y(f(k)).toFixed(1)}`; return p + `L${X(1440).toFixed(1)},${Y(f(1439)).toFixed(1)}`; };
    if (qMin > 0) s += `<path d="${chemin(k => B[k] + qMin)}" style="fill:none;stroke:${coul.besoin};stroke-width:1.5;stroke-dasharray:5 4"/>`;
    s += `<path d="${chemin(k => B[k])}" style="fill:none;stroke:${coul.besoin};stroke-width:2;stroke-linejoin:round"/>`;
    s += `<path d="${chemin(F)}" style="fill:none;stroke:${coul.fourni};stroke-width:2;stroke-linejoin:round"/>`;
    // étiquettes directes en bout de courbe
    s += t(W - d - 2, Y(F(1439)) - 7, "fourniture", "end") + t(W - d - 2, Y(B[1439]) + 15, "besoins", "end");
    if (page) s += `<line id="croixCourbes" y1="${h}" y2="${H - b}" style="stroke:var(--encre-2);stroke-width:1;stroke-dasharray:3 3" visibility="hidden"/>` +
      `<circle id="ptFourni" r="4.5" style="fill:${coul.fourni};stroke:var(--papier);stroke-width:2" visibility="hidden"/><circle id="ptBesoin" r="4.5" style="fill:${coul.besoin};stroke:var(--papier);stroke-width:2" visibility="hidden"/>` +
      `<rect id="zoneCourbes" x="${g}" y="${h}" width="${W - g - d}" height="${H - h - b + 34}" style="fill:transparent;cursor:crosshair"/>`;
    return s + "</svg>";
  }

  function svgProfil(x, coul, page) {
    const W = 720, H = 170, g = 44, d = 12, h = 10, b = 26;
    const tot = somme(x) || 1, pc = x.map(v => 100 * (Number(v) || 0) / tot);
    const gr = graduations(Math.max(...pc, 1) * 1.05, 4);
    const pas = (W - g - d) / 24, Y = v => h + (H - h - b) * (1 - v / gr.max);
    const t = (x0, y0, s0, ancre) => `<text x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" text-anchor="${ancre || "middle"}" style="fill:${coul.texte};font-size:10.5px">${s0}</text>`;
    let s = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg"${page ? ' class="courbe"' : ""} role="img" aria-label="Profil horaire de puisage, en pourcentage du besoin journalier" font-family="Inter, Segoe UI, Arial, sans-serif">`;
    for (let v = 0; v <= gr.max + 1e-9; v += gr.pas) s += `<line x1="${g}" x2="${W - d}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" style="stroke:${v === 0 ? coul.axe : coul.grille};stroke-width:1"/>` + t(g - 7, Y(v) + 3.5, fmtPas(v, gr.pas) + " %", "end");
    for (let hh = 0; hh <= 24; hh += 3) s += t(g + hh * pas, H - b + 15, hh + " h");
    pc.forEach((v, i) => {
      if (!(v > 0)) return;
      const x0 = g + i * pas + 1, w = pas - 2, y0 = Y(v), y1 = Y(0), r = Math.min(3, w / 2, y1 - y0);
      s += `<path d="M${x0.toFixed(1)},${y1.toFixed(1)}V${(y0 + r).toFixed(1)}Q${x0.toFixed(1)},${y0.toFixed(1)} ${(x0 + r).toFixed(1)},${y0.toFixed(1)}H${(x0 + w - r).toFixed(1)}Q${(x0 + w).toFixed(1)},${y0.toFixed(1)} ${(x0 + w).toFixed(1)},${(y0 + r).toFixed(1)}V${y1.toFixed(1)}Z" style="fill:${coul.barre}">` +
        `<title>${i} h à ${i + 1} h : ${fmt(v, 1)} % du besoin journalier</title></path>`;
    });
    return s + "</svg>";
  }

  /* ---------------- page */
  let ctx = null, dernier = null;
  const opt = (v, l, sel) => `<option value="${esc(v)}"${v === sel ? " selected" : ""}>${esc(l)}</option>`;
  function optionsPostes(sel) {
    return CATALOGUE.map(gp => `<optgroup label="${esc(gp.groupe)}">${gp.items.map(([v, l]) => opt(v, l, sel)).join("")}</optgroup>`).join("");
  }

  function brancher(c) {
    ctx = c;
    $("prProfil").innerHTML = `<optgroup label="Tableau B.1, logements (EN 50440)">${PROFILS_B1.map(k => opt(k, E.PROFILS[k].nom.replace("EN 50440, profil", "Profil"), "")).join("")}</optgroup>` +
      `<optgroup label="Tableau B.2, par catégorie de bâtiment">${PROFILS_B2.map(k => opt(k, E.PROFILS[k].nom, "")).join("")}</optgroup>` +
      (C ? `<optgroup label="Guide COSTIC habitat, non normatif">${Object.entries(C.PROFILS).filter(([k]) => k.startsWith("habitat")).map(([k, p]) => opt("cos:" + k, p.nom, "")).join("")}</optgroup>` +
        `<optgroup label="Guide COSTIC tertiaire, non normatif (un site par profil)">${Object.entries(C.PROFILS).filter(([k]) => !k.startsWith("habitat")).map(([k, p]) => opt("cos:" + k, `${p.nom}, ${p.jours}`, "")).join("")}</optgroup>` : "") +
      `<optgroup label="Donnée du projet">${opt("saisi", "Profil saisi (hors annexe B)", "")}</optgroup>`;
    $("prGenerateur").innerHTML = E.DELAIS_GENERATEURS.map(x => opt(x.id, `${x.nom} (${x.min} min)`, "")).join("") + opt("saisi", "Délai saisi", "");
    $("prTypeDebit").innerHTML = Object.entries(E.CONSTANTES_DEBIT).map(([k, x]) => opt(k, x.nom, "")).join("");
    if (C) $("prEstArchi").innerHTML = C.ARCHITECTURES.map(a => opt(a.id, a.nom + (a.ecart ? ` (${a.ecart > 0 ? "+" : ""}${fmt(100 * a.ecart)} %)` : ""), "")).join("");

    $("bAjoutPoste").addEventListener("click", () => {
      const pr = ctx.pr(), der = pr.postes[pr.postes.length - 1];
      pr.postes.push(der ? { cle: der.cle, nom: "", n: 1, surface: der.surface } : { cle: "log:collectif", nom: "", n: 1, surface: 65 });
      ctx.changement(true);
    });
    const tab = $("tabPostes");
    tab.addEventListener("change", e => {
      const el = e.target; if (el.dataset.p !== "cle") return;
      const po = ctx.pr().postes[Number(el.dataset.i)];
      po.cle = el.value; delete po.lpp; delete po.tChaude; delete po.pointe;
      if (po.cle.startsWith("log:") && !(num(po.surface, 0) > 0)) po.surface = 65;
      ctx.changement(true);
    });
    tab.addEventListener("input", e => {
      const el = e.target, k = el.dataset.p; if (!k || k === "cle") return;
      const po = ctx.pr().postes[Number(el.dataset.i)];
      po[k] = el.type === "number" ? (el.value === "" ? "" : Number(el.value)) : el.value;
      ctx.changement(false);
    });
    tab.addEventListener("click", e => {
      const b = e.target.closest("[data-suppr]"); if (!b) return;
      ctx.pr().postes.splice(Number(b.dataset.suppr), 1);
      ctx.changement(true);
    });

    $("prProfil").addEventListener("change", e => {
      const pr = ctx.pr(), avant = pr.profil;
      pr.profil = e.target.value;
      if (pr.profil === "saisi" && !pr.profilSaisi) pr.profilSaisi = ((E.PROFILS[avant] || E.PROFILS.logementCollectif).x).slice();
      ctx.changement(true);
    });
    $("profilSaisi").addEventListener("input", e => {
      const el = e.target; if (el.dataset.h == null) return;
      ctx.pr().profilSaisi[Number(el.dataset.h)] = Math.max(0, Number(el.value) || 0);
      ctx.changement(false);
    });

    document.querySelectorAll("[data-pr]").forEach(el => el.addEventListener(el.tagName === "SELECT" ? "change" : "input", () => {
      const pr = ctx.pr();
      pr[el.dataset.pr] = el.type === "checkbox" ? el.checked : el.type === "number" ? (el.value === "" ? "" : Number(el.value)) : el.value;
      visibilite(pr);
      ctx.changement(false);
    }));
    $("prType").addEventListener("click", e => {
      const b = e.target.closest("[data-type]"); if (!b) return;
      ctx.pr().type = b.dataset.type; remplir(ctx.pr()); ctx.changement(false);
    });
    $("tabCouples").addEventListener("click", e => {
      const tr = e.target.closest("tr[data-v]"); if (!tr) return;
      const pr = ctx.pr(); pr.volume = Number(tr.dataset.v); pr.puissance = "";
      $("prVolume").value = pr.volume; $("prPuissance").value = "";
      ctx.changement(false);
    });
    survolCourbes();
  }

  function remplir(pr) {
    document.querySelectorAll("[data-pr]").forEach(el => { const v = pr[el.dataset.pr]; if (el.type === "checkbox") el.checked = !!v; else el.value = v == null ? "" : v; });
    $("prProfil").value = pr.profil;
    document.querySelectorAll("#prType [data-type]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.type === pr.type)));
    visibilite(pr);
  }
  function visibilite(pr) {
    const sto = pr.type !== "instantanee";
    for (const id of ["fldStock", "blocStockage", "sepVeille", "blocVeille", "blocCouples", "blocCourbes"]) $(id).hidden = !sto;
    $("blocChoix").hidden = !sto && !pr.existant; $("fldVolume").hidden = !sto;
    $("libVolume").firstChild.nodeValue = pr.existant ? "Volume du stockage existant" : "Volume de stockage retenu";
    $("libPuissance").firstChild.nodeValue = pr.existant ? "Puissance de la production existante" : "Puissance du générateur";
    $("prPuissance").placeholder = pr.existant ? "à saisir" : "minimale";
    $("blocMelange").hidden = pr.type !== "melange";
    $("blocInstant").hidden = sto;
    $("fldDelai").hidden = pr.generateur !== "saisi";
    $("fldConduites").hidden = pr.qsbMode !== "defaut"; $("fldQsb").hidden = pr.qsbMode !== "fabricant"; $("fldS").hidden = pr.qsbMode !== "s";
    $("fldDistW").hidden = pr.distMode !== "saisie";
    $("blocEstimation").hidden = pr.distMode !== "estimation";
    $("aideType").textContent = pr.type === "charge" ? "Réservoir à zone de mélange minimale, en charge comme en décharge : charge stratifiée ou échangeur extérieur (§ 3.8). Facteur de charge 1 (tableau B.7), pas de capacité minimale."
      : pr.type === "melange" ? "Réservoir à zone de mélange prononcée pendant la charge, échangeur intérieur par exemple (§ 3.7) : la puissance transmise baisse quand le réservoir chauffe (formule 14) et une capacité minimale reste due (formule 5)."
      : "Production instantanée, sans stockage : puissance au débit de conception (§ 6.4.3.5, formule 18), débit tiré de la somme des débits de soutirage (formule B.6, tableau B.14).";
  }

  function lignePoste(po, r, i) {
    const champ = p => p ? `<div class="ligne"><input type="number" step="any" min="0" data-p="${p.k}" data-i="${i}" value="${esc(po[p.k] != null && po[p.k] !== "" ? po[p.k] : (p.defaut != null ? p.defaut : ""))}" aria-label="${esc(p.lib)}" title="${esc(p.lib)}"><span class="unite">${esc(p.unite)}</span></div>` : "";
    const param = champ(r.param) + champ(r.param2);
    return `<tr data-i="${i}"><td class="g"><select data-p="cle" data-i="${i}" aria-label="Poste de besoin">${optionsPostes(po.cle)}</select><span class="sous" data-sous="${i}">${esc(r.detail)}</span></td>
      <td class="g"><input type="text" data-p="nom" data-i="${i}" value="${esc(po.nom || "")}" placeholder="Désignation" aria-label="Désignation du poste"></td>
      <td class="g"><div class="ligne"><input type="number" step="any" min="0" data-p="n" data-i="${i}" value="${esc(po.n != null ? po.n : "")}" aria-label="Quantité"><span class="unite">${esc(r.unite)}</span></div></td>
      <td class="g">${param}</td><td data-kwh="${i}"><b>${fmt(r.kwh, 2)}</b></td><td data-l="${i}">${r.litres != null ? `${fmt(r.litres, 0)} l à ${f1(r.tC)} °C` : ""}</td>
      <td><button type="button" class="bouton-icone" data-suppr="${i}" aria-label="Retirer ce poste" title="Retirer ce poste">${CHARTE.ico("corbeille", 14)}</button></td></tr>`;
  }
  function piedPostes(res, pr) {
    return `<tr class="tot"><td class="g" colspan="4">Besoin journalier Q<sub>W,day</sub></td><td>${fmt(res.besoinJour, 2)}</td><td>${res.volumeEquivalent ? `soit ${fmt(res.volumeEquivalent, 0)} l à ${f1(num(pr.tStockMax, 60))} °C` : ""}</td><td></td></tr>`;
  }
  function afficherPostes(res, pr, complet) {
    const tab = $("tabPostes");
    if (!pr.postes.length) { tab.innerHTML = `<tbody><tr><td class="vide">Aucun poste : ajoutez les besoins du bâtiment avec le bouton Poste.</td></tr></tbody>`; return; }
    if (complet || tab.querySelectorAll("tbody tr[data-i]").length !== pr.postes.length) {
      tab.innerHTML = `<thead><tr><th class="g">Poste (NF EN 12831-3, annexe B, ou guide COSTIC)</th><th class="g">Désignation</th><th class="g">Quantité</th><th class="g">Donnée</th><th>Besoin (kWh/j)</th><th>Volume</th><th></th></tr></thead><tbody>` +
        pr.postes.map((po, i) => lignePoste(po, res.postes[i], i)).join("") + `</tbody><tfoot>${piedPostes(res, pr)}</tfoot>`;
      return;
    }
    res.postes.forEach((r, i) => {
      tab.querySelector(`[data-kwh="${i}"]`).innerHTML = `<b>${fmt(r.kwh, 2)}</b>`;
      tab.querySelector(`[data-l="${i}"]`).textContent = r.litres != null ? `${fmt(r.litres, 0)} l à ${f1(r.tC)} °C` : "";
      tab.querySelector(`[data-sous="${i}"]`).textContent = r.detail;
    });
    tab.querySelector("tfoot").innerHTML = piedPostes(res, pr);
  }

  function afficherProfil(res, pr, complet) {
    const el = $("profilSaisi");
    el.hidden = pr.profil !== "saisi";
    if (pr.profil === "saisi" && (complet || !el.children.length)) el.innerHTML = res.profilX.map((v, h) => `<label>${h} h à ${h + 1} h<input type="number" step="0.1" min="0" data-h="${h}" value="${v}" aria-label="Part de ${h} h à ${h + 1} h, en %"></label>`).join("");
    $("graphProfil").outerHTML = svgProfil(res.profilX, COUL_PAGE, true).replace("<svg ", '<svg id="graphProfil" ');
    const pd = profilOk(pr.profil);
    const src = pr.profil === "saisi" ? "Profil saisi, à justifier." : estCostic(pr.profil) ? `Profil du ${pd.source}, ${pd.jours}, non normatif${String(pr.profil).startsWith("cos:habitat") ? "" : " : relevé sur un seul site, à titre d'exemple"}.`
      : PROFILS_B1.includes(pr.profil) ? "Profil de l'EN 50440 repris au tableau B.1, pour des logements à puisages domestiques." : `Profil du tableau B.2 (${pd.nom.toLowerCase()}).`;
    $("aideProfil").textContent = `${src} Somme des parts : ${fmt(res.sommeProfil, 1)} %, ramenée à 100 % au calcul (§ 6.4.1).`;
  }

  function chiffre(val, lib) { return `<div class="chiffre"><div class="val">${val}</div><div class="lib">${lib}</div></div>`; }
  function afficher(res, pr, complet) {
    dernier = res;
    afficherPostes(res, pr, complet);
    afficherProfil(res, pr, complet);
    const est = res.estimation;
    $("distInfo").textContent = est && !est.erreurs.length
      ? `${fmt(res.dist.w, 0)} W : ${res.dist.texte}. Aller ${fmt(est.pa, 0)} W (Ul ${fmt(est.ulA, 3)} W/(m.K)), retour ${fmt(est.pr, 0)} W (Ul ${fmt(est.ulR, 3)}), classe ${est.classe}, eau à ${f1(est.dT + num(pr.estTa, 20))} °C, ambiance ${f1(num(pr.estTa, 20))} °C, pertes singulières +${fmt(100 * est.majoration)} %` + (est.architecture.ecart ? `, ${est.architecture.nom.charAt(0).toLowerCase() + est.architecture.nom.slice(1)} ${est.architecture.ecart > 0 ? "+" : ""}${fmt(100 * est.architecture.ecart)} %` : "") + "."
      : `${fmt(res.dist.w, 0)} W : ${res.dist.texte}.`;
    if (!$("fldDelai").hidden) { /* délai saisi */ } else $("prDelaiInfo").textContent = res.delai != null ? `${fmt(res.delai)} min (tableau B.10)` : "";
    let ch = res.besoinJour > 0 ? chiffre(`${fmt(res.besoinJour, 1)} kWh/j`, res.volumeEquivalent ? `besoin journalier, soit ${fmt(res.volumeEquivalent, 0)} l à ${f1(num(pr.tStockMax, 60))} °C` : "besoin journalier") : "";
    if (res.besoinJour > 0) ch += chiffre(`${fmt(res.dist.w, 0)} W`, pr.type === "instantanee" ? "pertes de distribution, ajoutées à la puissance" : "pertes de distribution, retranchées de la puissance utile");
    if (pr.type === "instantanee" && res.puissanceN != null) ch += chiffre(`${fmt(res.debit, 2)} l/s`, "débit de conception (formule B.6)") + chiffre(`${fmt(res.puissanceEff, 1)} kW`, "puissance efficace (formule 18)") + chiffre(`${fmt(res.puissanceN, 1)} kW`, "puissance du générateur, pertes comprises");
    else if (res.retenu && res.retenu.puissance != null) {
      const r = res.retenu;
      ch += chiffre(`${fmt(r.volume)} l`, `stockage retenu, Q<sub>sto,max</sub> ${fmt(r.qMax, 1)} kWh`) +
        chiffre(`${f1(r.puissance)} kW`, r.puissanceSaisie ? `puissance saisie (minimale ${fmt(res.minimale, 1)} kW)` : "puissance minimale, arrondie au dixième") +
        chiffre(`${fmt(r.pertesStockageJour, 2)} kWh/j`, `pertes du réservoir, q<sub>sb</sub> ${fmt(r.qsb, 2)} kWh/j`);
    }
    $("prChiffres").innerHTML = ch;
    const al = [...res.erreurs.map(t => ({ niveau: "haute", texte: t })), ...res.alertes];
    let li = "";
    const pc = (res.pointesCostic || []).filter(x => x.valide);
    if (res.sim && res.sim.assure && pc.length && pc.every(x => x.couvert)) li += `<li class="ok">Pointes du guide COSTIC couvertes (contrôle non normatif) : ${pc.map(x => `${x.heures < 1 ? "10 min" : fmt(x.heures) + " h"} ${fmt(x.besoin, 1)}/${fmt(x.dispo, 1)} kWh`).join(", ")}.</li>`;
    if (res.sim && res.sim.assure) li += `<li class="ok">${pr.existant ? "Installation existante suffisante. " : ""}Alimentation assurée : la fourniture reste au-dessus des besoins${res.sim.qMin > 0 ? " augmentés de la capacité minimale" : ""}, avec une réserve minimale de ${fmt(res.sim.margeMin, 2)} kWh vers ${heure(res.sim.minuteMarge % 1440)} (§ 6.4.3.3).</li>`;
    li += al.map(a => `<li class="${a.niveau}">${esc(a.texte)}${a.source ? ` <i>(${esc(a.source)})</i>` : ""}</li>`).join("");
    if (!pr.postes.length) li = `<li class="moyenne">Ajoutez les postes de besoin du bâtiment pour dimensionner la production.</li>`;
    else if (pr.type === "instantanee" && res.puissanceN != null && !al.length) li = `<li class="ok">${pr.existant ? `Installation existante suffisante : ${f1(num(pr.puissance))} kW pour ${fmt(res.puissanceN, 1)} kW nécessaires.` : "Puissance au débit de conception, sans stockage (§ 6.4.3.5)."}</li>`;
    $("prAlertes").innerHTML = li;

    // Courbes
    const courbes = $("zoneGraphe");
    if (res.sim) {
      courbes.innerHTML = svgCourbes(res, COUL_PAGE, true) + `<div class="bulle-graphe" id="bulleCourbes" hidden></div>`;
      $("legCourbes").innerHTML = `<span><i style="border-color:var(--serie-besoin)"></i>besoins cumulés</span><span><i style="border-color:var(--serie-fourni)"></i>fourniture cumulée</span>` +
        (res.sim.qMin > 0 ? `<span><i class="tirets" style="border-color:var(--serie-besoin)"></i>besoins augmentés de Q<sub>sto,min</sub></span>` : "") +
        `<span><i style="border-top:7px solid var(--encre-2);opacity:.38;width:14px"></i>générateur en marche</span>`;
      const hRows = [];
      for (let hh = 0; hh < 24; hh++) {
        const i = hh * 60 + 59; let m = 0; for (let k = hh * 60; k <= i; k++) m += res.sim.enMarche[k];
        hRows.push(`<tr><td class="g">${hh} h à ${hh + 1} h</td><td>${fmt(100 * res.profilX[hh] / res.sommeProfil, 1)}</td><td>${fmt(res.besoins.cumul[i], 2)}</td><td>${fmt(res.sim.contenu[i] + res.besoins.cumul[i], 2)}</td><td>${fmt(res.sim.contenu[i], 2)}</td><td>${m}</td></tr>`);
      }
      $("tabHoraire").innerHTML = `<thead><tr><th class="g">Heure</th><th>Profil (%)</th><th>Besoins cumulés (kWh)</th><th>Fourniture cumulée (kWh)</th><th>Réserve (kWh)</th><th>Marche (min)</th></tr></thead><tbody>${hRows.join("")}</tbody>`;
    } else { courbes.innerHTML = `<p class="hint">Les courbes paraissent quand les besoins et le stockage sont renseignés.</p>`; $("legCourbes").innerHTML = ""; $("tabHoraire").innerHTML = ""; }

    // Couples
    if (res.couples) {
      $("tabCouples").innerHTML = `<thead><tr><th>Volume (l)</th><th>f<sub>l</sub></th><th>q<sub>sb</sub> (kWh/j)</th><th>Q<sub>sto,max</sub> (kWh)</th><th>Puissance minimale (kW)</th></tr></thead><tbody>` +
        res.couples.map(c => `<tr class="clic${res.retenu && c.volume === res.retenu.volume ? " choisi" : ""}" data-v="${c.volume}" title="Retenir ${fmt(c.volume)} l"><td>${fmt(c.volume)}</td><td>${c.fl != null ? fmt(c.fl, 2) : ""}</td><td>${c.qsb != null ? fmt(c.qsb, 2) : ""}</td><td>${c.qMax != null ? fmt(c.qMax, 1) : ""}</td>` +
          `<td>${c.puissance != null ? `<b>${fmt(c.puissance, 1)}</b>` : `<span class="vide">${esc(c.motif || "aucune puissance ne suffit")}</span>`}</td></tr>`).join("") + "</tbody>";
    } else $("tabCouples").innerHTML = "";
  }

  function survolCourbes() {
    const zone = $("zoneGraphe");
    zone.addEventListener("pointermove", e => {
      const res = dernier, z = e.target.closest("#zoneCourbes");
      const svg = $("svgCourbes"), bulle = $("bulleCourbes");
      if (!res || !res.sim || !svg || !z) { cacher(); return; }
      const bb = svg.getBoundingClientRect(), k = GEO.W / bb.width;
      const xs = (e.clientX - bb.left) * k;
      const i = Math.max(0, Math.min(1439, Math.round((xs - GEO.g) / (GEO.W - GEO.g - GEO.d) * 1440) - 1));
      const B = res.besoins.cumul[i], F = res.sim.contenu[i] + B;
      let ymax = 0; for (let j = 0; j < 1440; j++) ymax = Math.max(ymax, res.sim.contenu[j] + res.besoins.cumul[j], res.besoins.cumul[j] + res.sim.qMin);
      const gr = graduations(ymax * 1.04, 5);
      const X = GEO.g + (GEO.W - GEO.g - GEO.d) * (i + 1) / 1440, Y = v => GEO.h + (GEO.H - GEO.h - GEO.b) * (1 - v / gr.max);
      const cr = $("croixCourbes"); cr.setAttribute("x1", X); cr.setAttribute("x2", X); cr.setAttribute("visibility", "visible");
      for (const [id, v] of [["ptFourni", F], ["ptBesoin", B]]) { const c = $(id); c.setAttribute("cx", X); c.setAttribute("cy", Y(v)); c.setAttribute("visibility", "visible"); }
      bulle.hidden = false;
      bulle.innerHTML = `<b>${heure(i + 1)}</b><br>Fourniture : ${fmt(F, 2)} kWh<br>Besoins : ${fmt(B, 2)} kWh<br>Réserve : ${fmt(res.sim.contenu[i], 2)} kWh${res.sim.qMin > 0 ? ` (minimum ${fmt(res.sim.qMin, 2)})` : ""}<br>Générateur ${res.sim.enMarche[i] ? "en marche" : "à l'arrêt"}`;
      const bz = zone.getBoundingClientRect(), px = X / k + bb.left - bz.left, py = Y(F) / k + bb.top - bz.top;
      const large = bulle.offsetWidth;
      bulle.style.left = (px + 14 + large > bz.width ? px - 14 - large : px + 14) + "px";
      bulle.style.top = Math.max(0, py - 10) + "px";
    });
    zone.addEventListener("pointerleave", cacher);
    function cacher() {
      for (const id of ["croixCourbes", "ptFourni", "ptBesoin"]) { const el = $(id); if (el) el.setAttribute("visibility", "hidden"); }
      const b = $("bulleCourbes"); if (b) b.hidden = true;
    }
  }

  /* ---------------- note, synthèse, pastille, hypothèses */
  function hypotheses(res, pr) {
    const l = ["Besoin journalier QW,day par l'annexe B de la NF EN 12831-3 (juillet 2017), informative, appliquée faute d'annexe nationale française ; énergie d'un volume par la formule (19), avec 1 kg/l et 4,2 kJ/(kg.K) (B.4) ; pertes des canalisations de soutirage non comprises (§ 6.4.2.6).",
      "Courbe des besoins minute par minute à partir du profil horaire, ramené à 100 %, le besoin de chaque heure étant réparti également sur ses 60 minutes (§ 6.4.1, formules 1 à 3)."];
    if (pr.type === "instantanee") l.push("Production sans stockage : débit de conception par la formule (B.6) et les constantes du tableau B.14, puissance efficace par la formule (18) (§ 6.4.3.5) ; les pertes du bouclage s'y ajoutent, comme la formule (13) les retranche de la puissance nominale (lecture retenue).");
    else l.push("Courbe de fourniture selon l'organigramme de la figure 14 (§ 6.4.2) : capacité maximale (formule 4) corrigée du facteur de charge (tableau B.7), mise en marche quand le contenu descend à Qsto,max (1 - hrel) (formule 10), délai de réchauffage (tableau B.10), puissance efficace nette des pertes du réservoir (formule 6) et de distribution (formules 13 et 14, § 6.4.2.9)" + (pr.type === "melange" ? ", capacité minimale à garder en stockage mélangé (formule 5)." : "."),
      "Pertes de distribution : seuls les tronçons à boucle de circulation comptent (§ 6.4.2.6) ; ce sont les pertes du réseau bouclé calculées sur le synoptique selon le NF DTU 60.11 P1-2, sauf saisie ou estimation rapide d'avant-projet.",
      "Couples volume-puissance : plus petite puissance qui garde la fourniture au-dessus des besoins (§ 6.4.3.3), pertes en veille par défaut du tableau B.8 interpolé ; deux garde-fous retenus : puissance au moins égale à la pente moyenne des besoins, pertes comprises (B.3.5.2), et contrôle sur deux journées enchaînées.");
    if (res.postes.some(r => r.costic)) l.push("Besoins des guides ADEME/COSTIC (habitat, mai 2016 ; tertiaire, septembre 2020), en option non normative : moyennes annuelles par jour en litres à 40 °C, absences comprises, mesurées en sortie de production ; multipliées par un coefficient du jour de pointe, proposé au maximum observé par le guide pour l'usage, puis converties en énergie avec l'eau froide du projet (formule 19). Les guides préviennent que leurs valeurs, plus faibles que les anciennes, peuvent sous-dimensionner une production calculée par une autre méthode (guide tertiaire, p. 6).");
    if (estCostic(pr.profil)) l.push(`Profil horaire du ${profilOk(pr.profil).source}, en option non normative.`);
    if (res.pointesCostic) l.push("Contrôle non normatif des logements saisis par le guide COSTIC habitat : volumes de pointe sur 10 min et sur 1 h à 8 h (fig. 30, litres à 60 °C, eau froide à 9 °C), dans le domaine de validité de chaque formule, comparés au stockage plein jusqu'à sa capacité minimale plus le générateur après son délai, pertes de distribution retranchées.");
    if (res.estimation) l.push("Pertes du bouclage estimées en avant-projet : P = Ul L (θe - θa) sur l'aller et le retour (guide COSTIC des réseaux bouclés, février 2021, § 3.5.1), Ul au maximum de la classe d'isolation (NF EN 12828+A1, tableau C.2), eau à la température de départ sur tout le réseau (valeur majorante), pertes singulières des hypothèses ; écart de l'architecture calculé par le guide sur son immeuble de référence (fig. 15 et 16), appliqué à des longueurs estimées pour des colonnes montantes.");
    return l;
  }

  function lignesDonnees(res, pr) {
    const tS = num(pr.tStockMax, 60), tF = num(pr.tFroide, E.T_FROIDE), tP = num(pr.tPuisage, E.T_PUISAGE);
    const d = [["Type de production", TYPES[pr.type], pr.type === "instantanee" ? "§ 6.4.3.5" : pr.type === "charge" ? "§ 3.8" : "§ 3.7"],
      ["Profil de puisage", pr.profil === "saisi" ? "profil saisi" : profilOk(pr.profil).nom + (estCostic(pr.profil) ? ", " + profilOk(pr.profil).jours : ""), pr.profil === "saisi" ? "donnée du projet" : estCostic(pr.profil) ? profilOk(pr.profil).source + ", non normatif" : "NF EN 12831-3, " + profilOk(pr.profil).source],
      ["Température de l'eau froide", f1(tF) + " °C", tF === E.T_FROIDE ? "tableau B.6" : "donnée du projet"],
      ["Température de puisage", f1(tP) + " °C", tP === E.T_PUISAGE ? "tableau B.6" : "donnée du projet"]];
    if (pr.type === "instantanee") d.push(["Somme des débits de soutirage", fmt(num(pr.sommeDebits, 0), 2) + " l/s", "points de puisage du projet"], ["Constantes du débit de conception", E.CONSTANTES_DEBIT[pr.typeDebit].nom, "tableau B.14"]);
    else {
      d.push(["Température maximale de stockage", f1(tS) + " °C", "choix du projet"], ["Hauteur relative de la sonde", fmt(num(pr.hRel, 0.5), 2), "donnée du projet"],
        ["Ambiance du local de stockage", f1(num(pr.tAmbiante, 20)) + " °C", "donnée du projet"],
        ["Délai de réchauffage", fmt(res.delai) + " min", pr.generateur === "saisi" ? "donnée du projet" : "tableau B.10, " + trouve(E.DELAIS_GENERATEURS, pr.generateur).nom.toLowerCase()]);
      if (pr.type === "melange") d.push(["Température de charge du générateur", f1(num(pr.tCharge, 70)) + " °C", "donnée du projet"], ["Position du réservoir", pr.position === "horizontal" ? "horizontal" : "vertical", "tableau B.7"]);
      if (res.retenu) d.push(["Facteur de charge fl", fmt(res.retenu.fl, 2), "tableau B.7"], ["Pertes en veille qsb,sto", fmt(res.retenu.qsb, 2) + " kWh/j", res.retenu.qsbTexte]);
    }
    d.push(["Pertes de distribution", fmt(res.dist.w, 0) + " W", res.dist.texte]);
    const est = res.estimation;
    if (est && !est.erreurs.length) d.push(["Longueurs estimées, aller et retour", `${fmt(est.la)} m et ${fmt(est.lr)} m`, "donnée d'avant-projet"],
      ["Diamètres extérieurs, aller et retour", `${fmt(est.dea)} mm et ${est.lr > 0 ? fmt(est.der) + " mm" : "-"}`, "donnée d'avant-projet"],
      ["Calorifuge", `classe ${est.classe}, Ul ${fmt(est.ulA, 3)} et ${fmt(est.ulR, 3)} W/(m.K)`, "NF EN 12828+A1, tableau C.2 (maximum de la classe)"],
      ["Eau et ambiance", `${f1(est.dT + num(pr.estTa, 20))} °C et ${f1(num(pr.estTa, 20))} °C`, "départ du bouclage sur tout le réseau, valeur majorante"],
      ["Architecture", est.architecture.nom + (est.architecture.ecart ? ` (${est.architecture.ecart > 0 ? "+" : ""}${fmt(100 * est.architecture.ecart)} %)` : ""), "guide COSTIC des réseaux bouclés, fig. 15 et 16 (exemple)"]);
    return d;
  }

  function note(n, res, pr) {
    n.titre1("Besoins et production", true);
    n.titre2("Besoins journaliers");
    const lignes = pr.postes.map((po, i) => { const r = res.postes[i]; return [nomPoste(po), `${f1(num(po.n, 0))} ${r.unite}`, r.detail.replace(/\.$/, ""), r.litres != null ? `${fmt(r.litres, 0)} l à ${f1(r.tC)} °C` : "", fmt(r.kwh, 2)]; });
    lignes.push(["**Besoin journalier**", "", res.volumeEquivalent ? `soit ${fmt(res.volumeEquivalent, 0)} l à ${f1(num(pr.tStockMax, 60))} °C` : "", "", `**${fmt(res.besoinJour, 2)}**`]);
    const cos = res.postes.some(r => r.costic);
    n.tableau(["Poste", "Quantité", "Base", "Volume", "Besoin (kWh/j)"], lignes, { droite: [4], largeurs: [22, 13, 39, 14, 12], total: true,
      legende: "Valeurs de l'annexe B de la NF EN 12831-3 (juillet 2017), informative, appliquée faute d'annexe nationale ; pertes des canalisations de soutirage non comprises (tableaux B.3 et B.4)." +
        (cos ? " Postes des guides ADEME/COSTIC, non normatifs : moyennes annuelles mesurées en sortie de production, à 40 °C, portées au jour de pointe ; elles comprennent une part des pertes de distribution." : "") });
    n.titre2("Profil de puisage");
    n.para(`Profil retenu : **${nomProfil(pr)}**, ramené à 100 % du besoin journalier (§ 6.4.1).`);
    n.figureSvg(svgProfil(res.profilX, COUL_NOTE, false), "Profil horaire de puisage, en % du besoin journalier.");
    n.titre2("Données de la production");
    n.tableau(["Donnée", "Valeur", "Origine"], lignesDonnees(res, pr), { largeurs: [38, 24, 38] });
    n.titre2(pr.existant ? "Vérification de l'installation existante" : "Dimensionnement");
    if (pr.existant) n.para("La production existante est contrôlée par la même méthode : " + (pr.type === "instantanee" ? "sa puissance est comparée à la puissance nécessaire au débit de conception." : "son volume et sa puissance sont simulés sur la journée, et la fourniture doit rester au-dessus des besoins (§ 6.4.3.3) ; les couples volume-puissance donnent la puissance nécessaire pour d'autres volumes."));
    if (pr.type === "instantanee") {
      if (res.puissanceN != null) {
        n.chiffresCles([[fmt(res.debit, 2), "l/s", "débit de conception"], [fmt(res.puissanceEff, 1), "kW", "puissance efficace"], [fmt(res.puissanceN, 1), "kW", "puissance du générateur"]]);
        n.para(`Débit de conception de ${fmt(res.debit, 2)} l/s (formule B.6, tableau B.14) ; puissance efficace de ${fmt(res.puissanceEff, 1)} kW (formule 18), à laquelle s'ajoutent ${fmt(res.dist.w, 0)} W de pertes de distribution : **${fmt(res.puissanceN, 1)} kW** au générateur.`);
      }
      return;
    }
    if (res.retenu && res.retenu.puissance != null) n.chiffresCles([[fmt(res.retenu.volume), "l", "stockage"], [f1(res.retenu.puissance), "kW", "puissance du générateur"], [fmt(res.besoinJour, 1), "kWh/j", "besoin journalier"], [fmt(res.dist.w, 0), "W", "pertes de distribution"]]);
    if (res.couples) n.tableau(["Volume (l)", "Facteur de charge", "Pertes en veille (kWh/j)", "Capacité maximale (kWh)", "Puissance minimale (kW)"],
      res.couples.map(c => [(res.retenu && c.volume === res.retenu.volume ? "**" + fmt(c.volume) + "**" : fmt(c.volume)), c.fl != null ? fmt(c.fl, 2) : "", c.qsb != null ? fmt(c.qsb, 2) : "", c.qMax != null ? fmt(c.qMax, 1) : "", c.puissance != null ? fmt(c.puissance, 1) : (c.qsb == null ? "pertes en veille du fabricant" : "aucune")]),
      { droite: [0, 1, 2, 3, 4], largeurs: [16, 18, 22, 22, 22], legende: "Couples volume-puissance qui assurent l'alimentation sur la journée (§ 6.4.3.3), pertes en veille par défaut du tableau B.8. En gras, le volume retenu." });
    if (res.pointesCostic) {
      n.titre2("Contrôle des pointes du guide COSTIC (non normatif)");
      n.tableau(["Durée", "Formule", "Volume à 60 °C (l)", "Besoin (kWh)", "Disponible (kWh)", "Résultat"],
        res.pointesCostic.map(x => [x.heures < 1 ? "10 min" : fmt(x.heures) + " h", `${x.formule}, ${x.base === "n" ? "n" : "Ns"} = ${fmt(x.x, 1)}`, fmt(x.litres, 0), fmt(x.besoin, 1), fmt(x.dispo, 1), !x.valide ? "hors domaine" : x.couvert ? "couvert" : "**non couvert**"]),
        { droite: [2, 3, 4], largeurs: [10, 30, 16, 14, 16, 14], legende: `Volumes de pointe du logement collectif, eau froide à 9 °C (guide ADEME/COSTIC habitat, mai 2016, fig. 30) : ${fmt(res.nLogCostic)} logements, ${fmt(res.nsCostic, 1)} logements standards. Disponible : stockage plein jusqu'à sa capacité minimale, plus le générateur après son délai, pertes de distribution retranchées.` });
    }
    if (res.sim) n.figureSvg(svgCourbes(res, COUL_NOTE, false), `Courbes cumulées de la journée pour ${fmt(res.retenu.volume)} l et ${f1(res.retenu.puissance)} kW : la fourniture (rouge) reste au-dessus des besoins (bleu)` + (res.sim.qMin > 0 ? " augmentés de la capacité minimale (tirets)" : "") + " ; en pied, les périodes de marche du générateur.");
  }

  function conclusion(res, pr) {
    if (!pr.postes.length) return null;
    if (pr.existant && res.existant) {
      if (pr.type === "instantanee") return res.puissanceN != null && res.existant.puissance != null ? `installation existante sans stockage de ${f1(res.existant.puissance)} kW pour **${fmt(res.puissanceN, 1)} kW** nécessaires au débit de conception : ` + (res.existant.puissance + 1e-9 >= res.puissanceN ? "**suffisante**." : "**insuffisante**.") : null;
      if (res.existant.puissance == null) return null;
      return `installation existante (${TYPES[pr.type]} de ${fmt(res.existant.volume)} l, ${f1(res.existant.puissance)} kW) ` + (res.existant.assure ? "**suffisante** : alimentation assurée sur la journée." : `**insuffisante** : alimentation non assurée` + (res.minimale != null ? `, ${fmt(res.minimale, 1)} kW au moins avec ce volume.` : "."));
    }
    if (pr.type === "instantanee") return res.puissanceN != null ? `production sans stockage de **${fmt(res.puissanceN, 1)} kW** au débit de conception de ${fmt(res.debit, 2)} l/s.` : null;
    if (!res.retenu || res.retenu.puissance == null) return null;
    return `${TYPES[pr.type]} de **${fmt(res.retenu.volume)} l** et générateur de **${f1(res.retenu.puissance)} kW** pour ${fmt(res.besoinJour, 1)} kWh/j de besoins` + (res.dist.w ? ` et ${fmt(res.dist.w, 0)} W de pertes de distribution` : "") + (res.sim && res.sim.assure ? ", alimentation assurée sur la journée." : " : alimentation non assurée, voir les points d'attention.");
  }

  function synthese(res, pr) {
    if (!pr.postes.length) return [];
    const L = [`Besoins : ${fmt(res.besoinJour, 1)} kWh/j${res.volumeEquivalent ? ` (soit ${fmt(res.volumeEquivalent, 0)} l à ${f1(num(pr.tStockMax, 60))} °C)` : ""}, profil ${pr.profil === "saisi" ? "saisi" : profilOk(pr.profil).nom}. Méthode : NF EN 12831-3 (juillet 2017).`];
    for (let i = 0; i < pr.postes.length; i++) L.push(`- ${nomPoste(pr.postes[i])} : ${f1(num(pr.postes[i].n, 0))} ${res.postes[i].unite}, ${fmt(res.postes[i].kwh, 2)} kWh/j`);
    const c = conclusion(res, pr);
    if (c) L.push("Production : " + c.replace(/\*\*/g, ""));
    return L;
  }

  function pastille(res, pr) {
    if (!pr.postes.length) return { etat: "attente", ico: "thermometre", texte: "Production", titre: "Ajoutez les besoins du bâtiment", onglet: "production" };
    const ko = res.erreurs.length || res.alertes.some(a => a.niveau === "haute");
    if (pr.type === "instantanee") return res.puissanceN != null ? { etat: ko ? "ko" : "ok", ico: "thermometre", texte: `${f1(res.puissanceN)} kW sans stockage`, titre: "Production sans stockage", onglet: "production" } : { etat: "ko", ico: "thermometre", texte: "Production", titre: "Données de la production à compléter", onglet: "production" };
    if (!res.retenu || res.retenu.puissance == null) return { etat: "ko", ico: "thermometre", texte: "Production", titre: "Données de la production à compléter", onglet: "production" };
    if (pr.existant) return { etat: ko ? "ko" : "ok", ico: "thermometre", texte: `Existant ${res.sim && res.sim.assure ? "suffisant" : "insuffisant"}`, titre: `Installation existante : ${fmt(res.retenu.volume)} l, ${f1(res.retenu.puissance)} kW`, onglet: "production" };
    return { etat: ko ? "ko" : "ok", ico: "thermometre", texte: `${fmt(res.retenu.volume)} l, ${f1(res.retenu.puissance)} kW`, titre: "Stockage et puissance du générateur (NF EN 12831-3)", onglet: "production" };
  }

  // Liste des profils horaires, pour le pilotage par une IA
  const PROFILS_LISTE = () => PROFILS_B1.concat(PROFILS_B2).map(k => ({ cle: k, nom: E.PROFILS[k].nom, source: "NF EN 12831-3, " + E.PROFILS[k].source }))
    .concat(C ? Object.entries(C.PROFILS).map(([k, p]) => ({ cle: "cos:" + k, nom: `${p.nom}, ${p.jours}`, source: p.source + ", non normatif" })) : []);
  const API = { defaut, normaliser, calculer, brancher, remplir, afficher, note, conclusion, synthese, pastille, hypotheses, VOLUMES, svgCourbes, svgProfil, CATALOGUE, TYPES, PROFILS_LISTE };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else racine.ECS_PRODUCTION = API;
})(this);

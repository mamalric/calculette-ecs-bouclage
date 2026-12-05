/* Calculette ECS et Bouclage : moteur du NF DTU 60.11 P1-2 (août 2013), conception et
   dimensionnement des réseaux bouclés d'eau chaude sanitaire, avec les contrôles des textes qui
   s'y rattachent (arrêté du 23 juin 1978, art. 36 ; NF EN 806-2 ; NF DTU 60.1 P1-1-1 ;
   arrêté du 3 mai 2007, art. 22 ; NF EN 12828+A1, annexe C).
   Aucune dépendance, aucun accès au DOM : le même fichier sert à la page et aux tests (Node).
   Formules et tableaux relus en image dans les PDF de la bibliothèque le 2026-11-29. */
(function (racine) {
  "use strict";

  const SOURCE = "NF DTU 60.11 P1-2 (août 2013)";

  /* Constantes du DTU. Formule (4) : Δθ = Q / (1160 q), Q en W, q en m³/h (ρ = 1 000 kg/m³,
     c = 1,16 Wh/(kg.K), § 5.3.3). he = 10 W/(m².K) par défaut (§ 5.3.1). */
  const C_EAU = 1160;
  const HE = 10;
  const V_RETOUR_MIN = 0.2;          // § 4.2, nécessaire
  const V_RETOUR_MAX = 0.5;          // § 4.2, conseillée
  const V_COLLECTEUR_MAX = 1.0;      // § 5.4.6, vitesse inférieure à 1 m/s
  const T_MIN = 50;                  // § 4.1 et § 5 ; arrêté du 23 juin 1978, art. 36 § 2
  const MAJORATION_SINGULIERES = 0.10; // § 5.4.9 : environ 10 % sans calcul des singularités
  const ANTENNE_LMAX = 8;            // § 4.3, en m
  const ANTENNE_VMAX = 3;            // arrêté du 23 juin 1978, art. 36 § 2, en litres
  const ECART_CHAUFFE_EAU = 5;       // NF EN 806-2 (novembre 2005), § 9.2.1, en K
  const GALVA_TMAX = 60;             // NF DTU 60.1 P1-1-1 (décembre 2012), § 4.2.2
  const USAGES_DOMAINE = ["logement", "habitation", "bureaux"]; // § 1 : habitation et bureaux

  /* Tubes : tableaux 4 à 11 du NF DTU 60.11 P1-1 (août 2013), tels que relevés et audités pour
     la Calculette Eau froide ; diamètre extérieur tiré de la désignation (da x s).
     Le cuivre 28 x 1,0, 35 x 1,0 et 42 x 1,0 porte au tableau 4 un diamètre intérieur de 25, 32
     et 39 mm : la valeur du tableau est gardée.
     Acier galvanisé : DN 15 pris au NF DTU 60.11 P1-2 (16,7/21,3, § 4.2), le tableau 11 du P1-1
     arrondissant son diamètre intérieur à 16 ; le P1-1 ne donne pour les autres DN que le
     diamètre intérieur, et la NF EN 10255 n'a pas de PDF sur Batipédia : leur diamètre
     extérieur est à saisir.
     Conductivité du tube λtube : NF EN ISO 10456 (juin 2008), tableau 3 : cuivre 380, acier 50,
     acier inoxydable austénitique 17, PVC 0,17, polyéthylène haute densité 0,50,
     polypropylène 0,22 W/(m.K). Le polybutylène et le multicouche n'y figurent pas : la valeur
     du polyéthylène haute densité est retenue, hypothèse signalée (le terme du tube pèse peu
     devant celui de l'isolant). */
  function t(tube, di) {
    const m = /^(\d+(?:,\d+)?)\s*×/.exec(tube);
    return { tube, di, de: m ? parseFloat(m[1].replace(",", ".")) : null };
  }
  const MATERIAUX = {
    cuivre: { nom: "Cuivre", lambda: 380, diMinRetour: 12, tubes: [t("12 × 1,0", 10), t("14 × 1,0", 12), t("16 × 1,0", 14),
      t("18 × 1,0", 16), t("22 × 1,0", 20), t("28 × 1,0", 25), t("35 × 1,0", 32), t("42 × 1,0", 39)] },
    inox: { nom: "Acier inoxydable", lambda: 17, diMinRetour: 12, tubes: [t("15 × 1,0", 13), t("18 × 1,0", 16),
      t("22 × 1,0", 19.6), t("28 × 1,2", 25.6), t("35 × 1,5", 32), t("42 × 1,5", 39)] },
    pvcc4: { nom: "PVC-C série 4", lambda: 0.17, diMinRetour: 12.4, tubes: [t("16 × 1,8", 12.4), t("20 × 2,3", 15.4),
      t("25 × 2,8", 19.4), t("32 × 3,6", 24.8), t("40 × 4,5", 31), t("50 × 5,6", 38.8)] },
    pvcc63: { nom: "PVC-C série 6,3", lambda: 0.17, diMinRetour: 12.4, tubes: [{ tube: "DN 32", di: 27.2, de: 32 },
      { tube: "DN 40", di: 34, de: 40 }, { tube: "DN 50", di: 42.6, de: 50 }] },
    pex: { nom: "PEX ou PB série 5", lambda: 0.50, lambdaHypothese: true, diMinRetour: 13, tubes: [t("12 × 1,1", 9.8),
      t("16 × 1,5", 13), t("20 × 1,9", 16.2), t("25 × 2,3", 20.4), t("32 × 3", 26), t("40 × 3,7", 32.6), t("50 × 4,6", 40.8)] },
    ppr: { nom: "PPR série 2,5", lambda: 0.22, diMinRetour: 12, tubes: [t("16 × 2,7", 10.6), t("20 × 3,4", 13.2),
      t("25 × 4,2", 16.6), t("32 × 5,4", 21.2), t("40 × 6,7", 26.6), t("50 × 8,4", 33.2), t("63 × 10,5", 42)] },
    multicouche: { nom: "Multicouche", lambda: 0.50, lambdaHypothese: true, diMinRetour: 12, tubes: [t("16 × 2,25", 11.5),
      t("18 × 2", 14), t("20 × 2,5", 15), t("26 × 3", 20), t("32 × 3", 26), t("40 × 3,5", 33), t("50 × 4", 42)] },
    galva: { nom: "Acier galvanisé à chaud", lambda: 50, diMinRetour: 16.7, tubes: [{ tube: "DN 15", di: 16.7, de: 21.3 },
      { tube: "DN 20", di: 21.6, de: null }, { tube: "DN 25", di: 27.2, de: null }, { tube: "DN 32", di: 35.9, de: null },
      { tube: "DN 40", di: 41.8, de: null }, { tube: "DN 50", di: 53, de: null }] }
  };

  /* Diamètres minimaux (§ 4.2) : cuivre 14 x 1, PVC-C 12,4/16, PEX ou PB 16 x 1,5, galvanisé
     DN 15, autres matériaux 12 mm intérieurs. */
  function catalogue(mat) {
    const M = MATERIAUX[mat];
    if (!M) throw new Error("Matériau inconnu : " + mat);
    return M.tubes.filter(x => x.di >= M.diMinRetour - 1e-9);
  }
  function tubeDe(mat, tube, deSaisi) {
    const M = MATERIAUX[mat];
    if (!M) throw new Error("Matériau inconnu : " + mat);
    const x = M.tubes.find(y => y.tube === tube);
    if (!x) throw new Error("Tube inconnu pour " + M.nom + " : " + tube);
    return { mat, tube: x.tube, di: x.di, de: deSaisi != null ? deSaisi : x.de, lambda: M.lambda };
  }

  /* Classes d'isolation de la NF EN 12828+A1 (mai 2014), annexe C informative, tableau C.2 :
     Ul maximal = a.d + b, d diamètre extérieur du tube nu en m. Ces droites redonnent les
     valeurs tabulées (classe 1 à 100 mm : 0,55 ; classe 4 : 0,31 ; classe 6 : 0,20). */
  const CLASSES = { 1: [3.3, 0.22], 2: [2.6, 0.20], 3: [2.0, 0.18], 4: [1.5, 0.16], 5: [1.1, 0.14], 6: [0.8, 0.12] };
  function ulClasse(classe, deMm) { const [a, b] = CLASSES[classe]; return a * deMm / 1000 + b; }
  function classeAtteinte(ul, deMm) {
    let c = 0;
    for (let k = 1; k <= 6; k++) if (ul <= ulClasse(k, deMm) + 1e-12) c = k;
    return c;
  }
  // § 4.2 : Ul au plus 3,3.d + 0,22 pour les parties maintenues en température.
  function ulMaxDTU(deMm) { return 3.3 * deMm / 1000 + 0.22; }
  // Arrêté du 3 mai 2007, art. 22 : Ul au plus 2,0.d + 0,18 (d en m, voir docs/cadre-normatif.md).
  function ulMaxExistant(deMm) { return 2.0 * deMm / 1000 + 0.18; }

  /* Formule (1) : coefficient de transfert linéique d'une canalisation isolée, en W/(m.K).
     Isolant d'épaisseur e (mm) posé sur le tube : di,isol = de, de,isol = de + 2e. Sans isolant,
     le terme de l'isolant disparaît et he s'applique au diamètre extérieur du tube. */
  function ulFormule1(di, de, lambdaTube, lambdaIsol, epaisseur, he) {
    he = he || HE;
    const ri = di / 1000, re = de / 1000;
    let somme = Math.log(re / ri) / lambdaTube;
    let dExt = re;
    if (lambdaIsol && epaisseur > 0) {
      dExt = re + 2 * epaisseur / 1000;
      somme += Math.log(dExt / re) / lambdaIsol;
    }
    somme += 2 / (he * dExt);
    return 2 * Math.PI / somme;
  }
  /* Ul d'un tronçon. isolant : { ul } saisi, { classe } (valeur maximale de la classe, approche
     par défaut sûre), { lambda, epaisseur } (formule 1), ou null (tube nu, formule 1). */
  function ulTroncon(tr, he) {
    const iso = tr.isolant || null;
    if (iso && iso.ul != null) return { ul: iso.ul, methode: "saisi" };
    if (tr.de == null) throw new Error("Diamètre extérieur à saisir pour " + tr.tube + " (" + MATERIAUX[tr.mat].nom + ")");
    if (iso && iso.classe != null) return { ul: ulClasse(iso.classe, tr.de), methode: "classe " + iso.classe + " (NF EN 12828+A1, tableau C.2)" };
    if (iso && iso.lambda != null) return { ul: ulFormule1(tr.di, tr.de, tr.lambda, iso.lambda, iso.epaisseur, he), methode: "formule (1)" };
    return { ul: ulFormule1(tr.di, tr.de, tr.lambda, null, 0, he), methode: "formule (1), tube nu" };
  }

  // Formule (2) : perte thermique, en W.
  function perte(ul, L, te, ta) { return ul * L * (te - ta); }
  function section(diMm) { return Math.PI * Math.pow(diMm / 1000, 2) / 4; }
  function vitesse(qM3h, diMm) { return qM3h / 3600 / section(diMm); }
  function debitVitesse(v, diMm) { return v * section(diMm) * 3600; }
  // § 5.5 : J = 5,65 V^1,896 / D^1,276, J en Pa/m, V en m/s, D en m (rugosité 0,1 mm).
  function jPa(v, diMm) { return v <= 0 ? 0 : 5.65 * Math.pow(v, 1.896) / Math.pow(diMm / 1000, 1.276); }

  function preparer(tr, defaut, he) {
    const base = Object.assign({}, defaut || {}, tr || {});
    const x = tubeDe(base.mat, base.tube, base.de);
    const o = Object.assign({}, base, x);
    o.L = base.L != null ? base.L : (defaut ? defaut.L : 0);
    o.ta = base.ta != null ? base.ta : 20;
    const u = ulTroncon(o, he);
    o.ul = u.ul; o.methodeUl = u.methode;
    return o;
  }

  // Tube d'aller pris quand rien n'est saisi : le plus proche de 20 mm intérieurs, dont le
  // diamètre extérieur est connu ; signalé dans les alertes.
  function tubeParDefaut(mat) {
    const M = MATERIAUX[mat];
    if (!M) throw new Error("Matériau inconnu : " + mat);
    return M.tubes.filter(x => x.de != null).reduce((a, b) => (Math.abs(b.di - 20) < Math.abs(a.di - 20) ? b : a)).tube;
  }
  const garni = (base, spec) => {
    const o = Object.assign({}, base);
    for (const [k, v] of Object.entries(spec || {})) if (v != null && v !== "") o[k] = v;
    if (o.L != null) o.L = Number(o.L) || 0;
    if (o.ta != null) o.ta = Number(o.ta);
    return o;
  };

  /* Réseau en arbre, tel que le synoptique le décrit : des nœuds et des tronçons d'aller qui
     partent d'une seule production. En réseau bouclé, un nœud de type "boucle" marque la fin
     d'une boucle, d'où part son retour. Rôle de chaque tronçon d'après les fins de boucle qu'il
     dessert (§ 5.2) :
     - collecteur : plusieurs boucles en aval ; son retour suit le même chemin (longueur,
       matériau, isolant et ambiance de l'aller par défaut, diamètre choisi par le calcul) ;
     - boucle : une seule boucle en aval ; la boucle est la suite de ces tronçons depuis son
       piquage (ou depuis la production), et son retour est une seule canalisation, de la
       longueur de cet aller par défaut ;
     - antenne : aucune boucle en aval, eau non maintenue en température.
     En traçage, tout le réseau tracé est maintenu par le ruban ; sans maintien, tout est antenne.
     e : { mode: "boucle" | "tracage" | "sans", tDepart, dThetaCal, tMaintien, he, majoration,
           usage, existantHorsVolume, pdcGenerateur, pdcSingulieres (kPa),
           defaut: { mat, isolant, ta },
           noeuds: [{ id, type: "source" | "noeud" | "boucle", nom, retour }],
           troncons: [{ id, de, vers, L, mat, tube, dext, isolant, ta, retour }] }
     retour (fin de boucle ou tronçon de collecteur) : { L, mat, tube (imposé), dext, deParTube,
     isolant, ta } ; un champ vide reprend l'aller. isolant : { classe }, { lambda, epaisseur },
     { ul }, ou null pour un tube nu. Débits en m³/h, puissances en W, pressions en Pa. */
  function calculerReseau(e) {
    const he = e.he || HE;
    const maj = e.majoration != null ? e.majoration : MAJORATION_SINGULIERES;
    const mode = ["boucle", "tracage", "sans"].includes(e.mode) ? e.mode : "boucle";
    const def = e.defaut || {};
    const tDep = Number(e.tDepart), dCal = Number(e.dThetaCal);
    const alertes = [], erreurs = [];
    const alerte = (code, niveau, texte, source, cible) => {
      if (!alertes.some(a => a.code === code && a.texte === texte)) alertes.push({ code, niveau, texte, source, cible: cible || null });
    };
    const sortie = extra => Object.assign({ source: SOURCE, mode, tDepart: tDep, dThetaCal: dCal, troncons: {}, boucles: [],
      antennes: [], alertes, erreurs, debitTotal: 0, pertes: 0, pertesAller: 0, pertesRetour: 0 }, extra || {});

    const parId = {};
    for (const n of e.noeuds || []) parId[n.id] = n;
    const sources = (e.noeuds || []).filter(n => n.type === "source");
    if (sources.length !== 1) { erreurs.push("Le réseau doit partir d'une seule production."); return sortie(); }
    const src = sources[0];
    const enfants = {}, amontDe = {};
    for (const n of e.noeuds) enfants[n.id] = [];
    for (const t of e.troncons || []) {
      if (!parId[t.de] || !parId[t.vers] || amontDe[t.vers]) continue;
      enfants[t.de].push(t); amontDe[t.vers] = t;
    }
    // Tronçons reliés à la production, chacun après celui qui l'alimente
    const ordre = [], vus = new Set([src.id]), pile = [src.id];
    while (pile.length) {
      const u = pile.pop();
      for (const t of enfants[u]) { if (vus.has(t.vers)) continue; vus.add(t.vers); ordre.push(t); pile.push(t.vers); }
    }
    const nomN = id => (parId[id] && parId[id].nom) || id;
    const F = {};
    for (const id of vus) F[id] = mode === "boucle" && parId[id].type === "boucle" ? [id] : [];
    for (let i = ordre.length - 1; i >= 0; i--) { const t = ordre[i]; F[t.de] = F[t.de].concat(F[t.vers]); }
    const role = {};
    for (const t of ordre) role[t.id] = mode === "tracage" ? "trace" : mode === "sans" ? "antenne"
      : F[t.vers].length >= 2 ? "collecteur" : F[t.vers].length === 1 ? "boucle" : "antenne";
    // Une fin de boucle peut encore alimenter des antennes (vers les appareils, distribution
    // saisie) ; elle ne peut pas alimenter une autre boucle.
    if (mode === "boucle") for (const id of vus) if (parId[id].type === "boucle" && enfants[id].some(t => vus.has(t.vers) && F[t.vers].length))
      erreurs.push("La fin de boucle " + nomN(id) + " alimente une autre boucle : une fin de boucle n'a que des antennes en aval.");

    // Aller : tubes et coefficient Ul (formule 1) ; une antenne n'a besoin que de son diamètre.
    let tubesDefaut = 0;
    const A = {};
    try {
      for (const t of ordre) {
        const mat = t.mat || def.mat || "cuivre";
        let tube = t.tube;
        if (!tube) { tube = tubeParDefaut(mat); tubesDefaut++; }
        const base = { L: Number(t.L) || 0, mat, tube, de: t.dext,
          isolant: t.isolant !== undefined ? t.isolant : def.isolant,
          ta: t.ta != null && t.ta !== "" ? Number(t.ta) : (def.ta != null ? Number(def.ta) : 20) };
        A[t.id] = role[t.id] === "antenne" ? Object.assign(base, tubeDe(mat, tube, t.dext)) : preparer(base, null, he);
      }
    } catch (err) { erreurs.push(err.message); return sortie(); }
    if (tubesDefaut) alerte("tubedef", "moyenne", tubesDefaut + " tronçon" + (tubesDefaut > 1 ? "s" : "") + " d'aller sans diamètre saisi : diamètre pris par défaut, à remplacer par celui du dimensionnement de la distribution.", "NF DTU 60.11 P1-2, § 5.4.1 ; NF DTU 60.11 P1-1");

    // Antennes : volume et longueur de chaque bout non maintenu, depuis le réseau maintenu
    const antennes = [];
    for (const t of ordre) {
      if (role[t.id] !== "antenne" || enfants[t.vers].some(x => vus.has(x.vers))) continue;
      let vol = 0, lg = 0, x = t, premier = t;
      const ch = [];
      while (x && role[x.id] === "antenne") { vol += section(A[x.id].di) * A[x.id].L * 1000; lg += A[x.id].L; ch.unshift(x.id); premier = x; x = amontDe[x.de]; }
      const a = { fin: t.vers, depuis: premier.de, troncons: ch, volume: vol, longueur: lg };
      antennes.push(a);
      const lieu = nomN(premier.de) + " à " + nomN(t.vers);
      if (mode === "sans") {
        if (vol > ANTENNE_VMAX + 1e-9) alerte("v3", "haute", "De " + lieu + " : " + vol.toFixed(2).replace(".", ",") + " l d'eau sans maintien en température. Au-delà de 3 litres, la distribution doit être maintenue à 50 °C au moins (bouclage ou traçage).", "arrêté du 23 juin 1978 modifié, art. 36 § 2", t.id);
      } else {
        if (vol > ANTENNE_VMAX + 1e-9) alerte("v3", "haute", "Antenne de " + lieu + " : " + vol.toFixed(2).replace(".", ",") + " l, au-delà des 3 litres admis pour les tubes finaux non maintenus.", "arrêté du 23 juin 1978 modifié, art. 36 § 2", t.id);
        if (lg > ANTENNE_LMAX + 1e-9) alerte("l8", "haute", "Antenne de " + lieu + " : " + lg.toFixed(1).replace(".", ",") + " m, 8 m au plus.", "NF DTU 60.11 P1-2, § 4.3", t.id);
      }
    }

    // Contrôles communs à toute canalisation maintenue en température
    const controleUl = (x, cible) => {
      if (x.ul > ulMaxDTU(x.de) + 1e-9) alerte("ulmax", "haute", x.tube + " " + MATERIAUX[x.mat].nom + " : Ul de " + x.ul.toFixed(3) + " W/(m.K), au-delà de 3,3 d + 0,22 = " + ulMaxDTU(x.de).toFixed(3) + ".", "NF DTU 60.11 P1-2, § 4.2", cible);
      if (e.existantHorsVolume && x.ul > ulMaxExistant(x.de) + 1e-9) alerte("ulex", "haute", x.tube + " " + MATERIAUX[x.mat].nom + " : Ul au-delà de 2,0 d + 0,18 (classe 3), exigé hors volume chauffé en travaux sur l'existant.", "arrêté du 3 mai 2007 modifié, art. 22", cible);
      if (MATERIAUX[x.mat].lambdaHypothese && !(x.isolant && x.isolant.ul != null)) alerte("lambda", "moyenne", "Conductivité du " + MATERIAUX[x.mat].nom + " prise égale à celle du polyéthylène haute densité (0,50 W/(m.K)) : matériau absent du tableau 3.", "NF EN ISO 10456, tableau 3 (hypothèse retenue)", cible);
    };
    const controleGalva = (tous, avecBoucle) => {
      if (!tous.some(x => x.mat === "galva")) return;
      if (tDep > GALVA_TMAX) alerte("galva60", "haute", "Acier galvanisé parcouru par de l'eau à " + tDep + " °C : 60 °C au plus, sinon abaisseur de température.", "NF DTU 60.1 P1-1-1, § 4.2.2");
      if (avecBoucle && tous.some(x => x.mat === "cuivre")) alerte("galvacu", "haute", "Cuivre et acier galvanisé associés dans le réseau bouclé : association non admise.", "NF DTU 60.1 P1-1-1, § 4.2.2");
      for (const t of ordre) {
        if (A[t.id].mat !== "galva") continue;
        for (let x = amontDe[t.de]; x; x = amontDe[x.de]) if (A[x.id].mat === "cuivre") {
          alerte("cuamont", "haute", "Cuivre en amont de l'acier galvanisé du tronçon " + t.id + ".", "NF DTU 60.1 P1-1-1, § 4.2.2", t.id); break;
        }
      }
    };
    const controleDomaine = () => {
      if (e.usage && !USAGES_DOMAINE.includes(e.usage)) alerte("domaine", "moyenne", "Le NF DTU 60.11 P1-2 vise l'habitation et les bureaux : appliqué ici par extension.", "NF DTU 60.11 P1-2, § 1");
    };
    const lignes = {};
    for (const t of ordre) {
      const a = A[t.id];
      lignes[t.id] = { role: role[t.id], L: a.L, mat: a.mat, tube: a.tube, di: a.di, de: a.de, defaut: !t.tube };
      if (role[t.id] === "antenne") lignes[t.id].volume = section(a.di) * a.L * 1000;
    }

    if (mode === "sans") {
      controleGalva(ordre.map(t => A[t.id]), false);
      return sortie({ troncons: lignes, antennes });
    }

    if (mode === "tracage") {
      const tm = e.tMaintien != null && e.tMaintien !== "" ? Number(e.tMaintien) : tDep;
      let total = 0;
      for (const t of ordre) {
        const a = A[t.id], Q = perte(a.ul, a.L, tm, a.ta);
        total += Q;
        Object.assign(lignes[t.id], { ul: a.ul, methodeUl: a.methodeUl, ta: a.ta, Q, wParM: a.L > 0 ? Q / a.L : a.ul * (tm - a.ta), tIn: tm, tOut: tm });
        controleUl(a, t.id);
      }
      if (tm < T_MIN) alerte("t50", "haute", "Température maintenue de " + tm + " °C : 50 °C au moins en tout point de la distribution.", "arrêté du 23 juin 1978 modifié, art. 36 § 2");
      controleGalva(ordre.map(t => A[t.id]), false);
      controleDomaine();
      return sortie({ troncons: lignes, antennes, tMaintien: tm, pertes: total, pertesAller: total });
    }

    // ---------------- Réseau bouclé
    const finsIds = [...vus].filter(id => parId[id].type === "boucle");
    if (!finsIds.length) { erreurs.push("Aucune fin de boucle : marquez sur le synoptique la fin de chaque boucle, d'où part son retour."); return sortie({ troncons: lignes, antennes }); }
    if (erreurs.length) return sortie({ troncons: lignes, antennes });
    const maint = ordre.filter(t => role[t.id] !== "antenne");
    const tronconRetour = R => {
      const tube = R.impose ? R.spec.tube : R.cat[R.idx].tube;
      const dx = R.impose ? R.spec.dext : (R.spec.deParTube || {})[tube];
      return preparer(Object.assign({}, R.spec, { tube, de: dx }), null, he);
    };
    let B, C;
    try {
      B = finsIds.map(fid => {
        const chemin = [];
        let v = fid;
        while (amontDe[v] && role[amontDe[v].id] === "boucle") { chemin.unshift(amontDe[v].id); v = amontDe[v].de; }
        // Retour : matériau et calorifuge du premier tronçon de l'aller, ambiance moyenne de l'aller
        // pondérée par les longueurs (mêmes pertes qu'un retour posé le long de chaque tronçon)
        const a0 = A[chemin[0]], r0 = parId[fid].retour || {};
        const Ltot = chemin.reduce((s, id) => s + A[id].L, 0);
        const taMoy = Ltot > 0 ? chemin.reduce((s, id) => s + A[id].L * A[id].ta, 0) / Ltot : a0.ta;
        const spec = garni({ mat: a0.mat, isolant: a0.isolant, ta: taMoy, L: Ltot }, r0);
        return { id: fid, nom: parId[fid].nom || fid, chemin, piquage: v, R: { spec, cat: catalogue(spec.mat), impose: !!r0.tube, idx: 0 } };
      });
      C = maint.filter(t => role[t.id] === "collecteur").map(t => {
        const a = A[t.id], r0 = t.retour || {};
        const spec = garni({ mat: a.mat, isolant: a.isolant, ta: a.ta, L: a.L }, r0);
        return { t, R: { spec, cat: catalogue(spec.mat), impose: !!r0.tube, idx: 0 } };
      });
      for (const b of B) tronconRetour(b.R);
      for (const c of C) tronconRetour(c.R);
    } catch (err) { erreurs.push(err.message); return sortie({ troncons: lignes, antennes }); }
    const parBoucle = {}, premier = {};
    for (const b of B) { for (const id of b.chemin) parBoucle[id] = b; premier[b.chemin[0]] = b; }

    const dbou = {};
    for (const b of B) dbou[b.id] = dCal / 2;                   // § 5.4.2, hypothèse de départ
    const AJUST_MAX = 200;
    let S = null, ajust = 0, nonTenue = false;
    for (ajust = 0; ajust < AJUST_MAX; ajust++) {
      // Températures moyennes, d'abord à la température de départ (tableau 2, étape 3)
      const Tm = {};
      for (const t of maint) Tm["A:" + t.id] = tDep;
      for (const b of B) Tm["R:" + b.id] = tDep;
      for (const c of C) Tm["C:" + c.t.id] = tDep;
      let QA, q, qb, plancher, trR, trC, QR, QC, TA, TR, TC, tProd;
      for (let it = 0; it < 100; it++) {
        QA = {};
        for (const t of maint) { const a = A[t.id]; QA[t.id] = perte(a.ul, a.L, Tm["A:" + t.id], a.ta); }
        // Débit de chaque boucle (§ 5.4.2) et diamètre de son retour (§ 5.4.3)
        qb = {}; plancher = {}; trR = {};
        for (const b of B) {
          const qa = b.chemin.reduce((s, id) => s + QA[id], 0);
          b.R.idx = 0;
          for (;;) {
            const tr = tronconRetour(b.R);
            const qr = perte(tr.ul, tr.L, Tm["R:" + b.id], tr.ta);
            let qq = (qa + qr) / (C_EAU * dbou[b.id]);
            const v = vitesse(qq, tr.di);
            if (v > V_RETOUR_MAX && !b.R.impose && b.R.idx < b.R.cat.length - 1) { b.R.idx++; continue; }
            plancher[b.id] = !(v >= V_RETOUR_MIN);
            if (plancher[b.id]) qq = debitVitesse(V_RETOUR_MIN, tr.di);
            qb[b.id] = qq; trR[b.id] = tr;
            break;
          }
        }
        // Débits de l'aller et du collecteur (§ 5.4.4, 5.4.5), diamètres du collecteur retour (§ 5.4.6)
        q = {};
        for (const t of maint) q[t.id] = F[t.vers].reduce((s, f) => s + qb[f], 0);
        trC = {};
        for (const c of C) {
          if (!c.R.impose) {
            c.R.idx = 0;
            while (c.R.idx < c.R.cat.length - 1 && vitesse(q[c.t.id], c.R.cat[c.R.idx].di) >= V_COLLECTEUR_MAX) c.R.idx++;
          }
          trC[c.t.id] = tronconRetour(c.R);
        }
        QR = {};
        for (const b of B) { const x = trR[b.id]; QR[b.id] = perte(x.ul, x.L, Tm["R:" + b.id], x.ta); }
        QC = {};
        for (const c of C) { const x = trC[c.t.id]; QC[c.t.id] = perte(x.ul, x.L, Tm["C:" + c.t.id], x.ta); }
        // Températures, formule (4) : l'aller de la production vers les fins de boucle...
        TA = {};
        for (const t of maint) {
          const p = amontDe[t.de];
          const tin = p && TA[p.id] ? TA[p.id][1] : tDep;
          TA[t.id] = [tin, tin - QA[t.id] / (C_EAU * q[t.id])];
        }
        TR = {};
        for (const b of B) { const tf = TA[b.chemin[b.chemin.length - 1]][1]; TR[b.id] = [tf, tf - QR[b.id] / (C_EAU * qb[b.id])]; }
        // ... puis les retours, mélangés à chaque nœud au prorata des débits (§ 5.4.8)
        TC = {};
        const melange = v => {
          let sq = 0, sqt = 0;
          for (const t of enfants[v]) {
            if (role[t.id] === "collecteur" && TC[t.id]) { sq += q[t.id]; sqt += q[t.id] * TC[t.id][1]; }
            else if (premier[t.id]) { const b = premier[t.id]; sq += qb[b.id]; sqt += qb[b.id] * TR[b.id][1]; }
          }
          return sq > 0 ? sqt / sq : tDep;
        };
        for (let i = maint.length - 1; i >= 0; i--) {
          const t = maint[i];
          if (role[t.id] !== "collecteur") continue;
          const tin = melange(t.vers);
          TC[t.id] = [tin, tin - QC[t.id] / (C_EAU * q[t.id])];
        }
        tProd = melange(src.id);
        let ecart = 0;
        const fixe = (k, v) => { ecart = Math.max(ecart, Math.abs(v - Tm[k])); Tm[k] = v; };
        for (const t of maint) fixe("A:" + t.id, (TA[t.id][0] + TA[t.id][1]) / 2);
        for (const b of B) fixe("R:" + b.id, (TR[b.id][0] + TR[b.id][1]) / 2);
        for (const c of C) fixe("C:" + c.t.id, (TC[c.t.id][0] + TC[c.t.id][1]) / 2);
        if (ecart < 1e-6) break;
      }
      // Chute maximale au point le plus froid du collecteur retour (§ 5.4.8) : les boucles en
      // amont de ce point voient leur chute réduite dans le rapport Δθmax / Δθcal (boucles i à n).
      let froid = { t: tProd, fins: B.map(b => b.id), cible: src.id };
      for (const c of C) if (TC[c.t.id][1] < froid.t) froid = { t: TC[c.t.id][1], fins: F[c.t.vers], cible: c.t.id };
      const dMax = tDep - froid.t;
      S = { QA, q, qb, plancher, trR, trC, QR, QC, TA, TR, TC, tProd, dMax, froid, dbou: Object.assign({}, dbou) };
      if (dMax <= dCal + 1e-6) break;
      if (ajust === AJUST_MAX - 1) { nonTenue = true; break; }
      // Une boucle tenue à 0,2 m/s ne gagne de débit que lorsque la chute réduite dépasse ce plancher.
      for (const f of froid.fins) dbou[f] = dbou[f] / (dMax / dCal);
    }

    // Pertes de charge (§ 5.4.9 à 5.4.11, formule simplifiée du § 5.5, singularités majorées)
    const pdc = (tr, qq) => { const v = vitesse(qq, tr.di), j = jPa(v, tr.di); return { v, j, dp: j * tr.L * (1 + maj) }; };
    const PA = {}, PC = {}, PR = {};
    for (const t of maint) PA[t.id] = pdc(A[t.id], S.q[t.id]);
    for (const c of C) PC[c.t.id] = pdc(S.trC[c.t.id], S.q[c.t.id]);
    for (const b of B) PR[b.id] = pdc(S.trR[b.id], S.qb[b.id]);
    const circuit = {}, cheminTotal = {};
    for (const b of B) {
      let dp = PR[b.id].dp + b.chemin.reduce((s, id) => s + PA[id].dp, 0);
      const ids = b.chemin.slice();
      for (let v = b.piquage; amontDe[v]; v = amontDe[v].de) { const t = amontDe[v]; dp += PA[t.id].dp + (PC[t.id] ? PC[t.id].dp : 0); ids.unshift(t.id); }
      circuit[b.id] = dp; cheminTotal[b.id] = ids;
    }
    const dpMax = Math.max(...B.map(b => circuit[b.id]));
    const defav = B.find(b => circuit[b.id] === dpMax);
    const hmtPa = dpMax + 1000 * ((Number(e.pdcGenerateur) || 0) + (Number(e.pdcSingulieres) || 0));

    // Résultats
    const somme = o => Object.values(o).reduce((a, b) => a + b, 0);
    const pertesAller = somme(S.QA), pertesRetour = somme(S.QR) + somme(S.QC);
    for (const t of maint) {
      const a = A[t.id];
      Object.assign(lignes[t.id], { ul: a.ul, methodeUl: a.methodeUl, ta: a.ta, Q: S.QA[t.id], q: S.q[t.id], tIn: S.TA[t.id][0], tOut: S.TA[t.id][1],
        v: PA[t.id].v, j: PA[t.id].j, dp: PA[t.id].dp, boucle: parBoucle[t.id] ? parBoucle[t.id].id : null });
      if (role[t.id] === "collecteur") {
        const x = S.trC[t.id];
        lignes[t.id].retour = { tube: x.tube, mat: x.mat, di: x.di, de: x.de, L: x.L, ul: x.ul, ta: x.ta, Q: S.QC[t.id], tIn: S.TC[t.id][0], tOut: S.TC[t.id][1],
          v: PC[t.id].v, j: PC[t.id].j, dp: PC[t.id].dp, impose: !!(t.retour && t.retour.tube) };
      }
    }
    const boucles = B.map(b => {
      const x = S.trR[b.id];
      return { id: b.id, nom: b.nom, troncons: b.chemin, circuit: cheminTotal[b.id], piquage: b.piquage, debit: S.qb[b.id],
        retour: x.tube, matRetour: x.mat, diRetour: x.di, LRetour: x.L, ulRetour: x.ul, taRetour: x.ta, impose: b.R.impose,
        vRetour: PR[b.id].v, jRetour: PR[b.id].j, dpRetour: PR[b.id].dp, plancherVitesse: S.plancher[b.id], chuteVisee: S.dbou[b.id],
        pertesAller: b.chemin.reduce((s, id) => s + S.QA[id], 0), pertesRetour: S.QR[b.id],
        tEntree: S.TA[b.chemin[0]][0], tFin: S.TR[b.id][0], tRetour: S.TR[b.id][1],
        dpCircuit: circuit[b.id], dpVanne: dpMax - circuit[b.id] };
    });
    const points = [];
    for (const t of maint) points.push({ ou: "fin de l'aller du tronçon " + t.id, t: S.TA[t.id][1], cible: t.id });
    for (const b of B) points.push({ ou: "fin du retour de " + b.nom, t: S.TR[b.id][1], cible: b.id });
    for (const c of C) points.push({ ou: "retour du tronçon " + c.t.id, t: S.TC[c.t.id][1], cible: c.t.id });
    points.push({ ou: "retour à la production", t: S.tProd, cible: src.id });
    const pointFroid = points.reduce((a, b) => (b.t < a.t ? b : a));

    // Contrôles
    if (dCal > ECART_CHAUFFE_EAU) alerte("chute", "haute", "Chute de calcul de " + dCal + " K : l'écart entre aller et retour au chauffe-eau ne doit pas dépasser 5 K.", "NF EN 806-2, § 9.2.1");
    if (tDep - dCal <= T_MIN) alerte("depart", "haute", "Départ à " + tDep + " °C : avec la chute de calcul, l'eau descend à 50 °C ou moins.", "NF DTU 60.11 P1-2, § 5 ; arrêté du 23 juin 1978, art. 36");
    if (pointFroid.t <= T_MIN) alerte("t50", "haute", "Température de " + pointFroid.t.toFixed(1).replace(".", ",") + " °C au point le plus froid (" + pointFroid.ou + ") : le calcul doit viser plus de 50 °C en tout point.", "NF DTU 60.11 P1-2, § 5 ; arrêté du 23 juin 1978, art. 36 § 2", pointFroid.cible);
    if (tDep - S.tProd > ECART_CHAUFFE_EAU + 1e-6) alerte("ecart", "haute", "Retour à la production à " + S.tProd.toFixed(1).replace(".", ",") + " °C, soit plus de 5 K sous le départ.", "NF EN 806-2, § 9.2.1", src.id);
    if (nonTenue) alerte("dmax", "haute", "Chute maximale de " + S.dMax.toFixed(2).replace(".", ",") + " K au-delà de la chute de calcul, non résorbée : revoir la conception des boucles.", "NF DTU 60.11 P1-2, § 5.4.8", S.froid.cible);
    for (const b of boucles) {
      if (b.vRetour > V_RETOUR_MAX + 1e-9) alerte("vret", "moyenne", "Retour de " + b.nom + " à " + b.vRetour.toFixed(2).replace(".", ",") + " m/s, au-delà des 0,5 m/s conseillés.", "NF DTU 60.11 P1-2, § 4.2 et 5.4.3", b.id);
      const diAller = Math.min(...b.troncons.map(id => A[id].di));
      if (b.diRetour > diAller + 1e-9) alerte("retgros", "haute", "Retour de " + b.nom + " (" + b.retour + ") plus gros qu'un tronçon de son aller : revoir la conception des boucles.", "NF DTU 60.11 P1-2, § 5.4.3", b.id);
    }
    for (const c of C) {
      const r = lignes[c.t.id].retour;
      if (r.v >= V_COLLECTEUR_MAX) alerte("vcol", "haute", "Retour du tronçon " + c.t.id + " : " + r.v.toFixed(2).replace(".", ",") + " m/s, la vitesse doit rester sous 1 m/s.", "NF DTU 60.11 P1-2, § 5.4.6", c.t.id);
      if (r.di > A[c.t.id].di + 1e-9) alerte("colgros", "haute", "Retour du tronçon " + c.t.id + " (" + r.tube + ") plus gros que son aller : revoir la conception du réseau.", "NF DTU 60.11 P1-2, § 5.4.6", c.t.id);
    }
    for (const t of maint) controleUl(A[t.id], t.id);
    for (const b of B) controleUl(S.trR[b.id], b.id);
    for (const c of C) controleUl(S.trC[c.t.id], c.t.id);
    controleGalva([...maint.map(t => A[t.id]), ...B.map(b => S.trR[b.id]), ...C.map(c => S.trC[c.t.id])], true);
    controleDomaine();

    return sortie({ troncons: lignes, boucles, antennes, debitTotal: B.reduce((s, b) => s + S.qb[b.id], 0),
      pertesAller, pertesRetour, pertes: pertesAller + pertesRetour, tRetourProduction: S.tProd, chuteMax: S.dMax,
      pointFroid, iterations: ajust, nonTenue, dpMax, circuitDefavorise: defav.id, hmtPa, hmtmCE: hmtPa / 9810 });
  }

  /* Réseau décrit comme au § 5.2 : un collecteur et n boucles, la boucle i piquée au bout du
     tronçon i du collecteur. Converti en arbre pour calculerReseau ; le dernier tronçon du
     collecteur, qui ne dessert plus que la dernière boucle, en fait partie.
     r : { tDepart, dThetaCal, ..., collecteur: [{ aller, retour }], boucles: [{ nom, aller: [], retour }] }
     Tronçon : { L, mat, tube, de (diamètre extérieur à saisir), isolant, ta }. */
  function calculerBouclage(r) {
    const n = r.boucles.length;
    if (r.collecteur.length !== n) throw new Error("Un tronçon de collecteur par boucle (§ 5.2)");
    const conv = x => { const o = Object.assign({}, x || {}); if (o.de != null) { o.dext = o.de; delete o.de; } return o; };
    const noeuds = [{ id: "P", type: "source", nom: "Production" }], troncons = [];
    let amont = "P";
    for (let i = 0; i < n; i++) {
      const c = "C" + (i + 1);
      noeuds.push({ id: c, type: "noeud", nom: "" });
      troncons.push(Object.assign(conv(r.collecteur[i].aller), { id: "TC" + (i + 1), de: amont, vers: c, retour: conv(r.collecteur[i].retour) }));
      amont = c;
      let u = c;
      r.boucles[i].aller.forEach((x, k) => {
        const fin = k === r.boucles[i].aller.length - 1, v = fin ? "F" + (i + 1) : "B" + (i + 1) + "_" + (k + 1);
        noeuds.push(fin ? { id: v, type: "boucle", nom: r.boucles[i].nom || "Boucle " + (i + 1), retour: conv(r.boucles[i].retour) } : { id: v, type: "noeud", nom: "" });
        troncons.push(Object.assign(conv(x), { id: "TB" + (i + 1) + "_" + (k + 1), de: u, vers: v }));
        u = v;
      });
    }
    const res = calculerReseau(Object.assign({}, r, { mode: "boucle", noeuds, troncons }));
    if (res.erreurs.length) throw new Error(res.erreurs[0]);
    const parFin = {};
    for (const b of res.boucles) parFin[b.id] = b;
    const collecteur = r.collecteur.map((c, i) => {
      const t = res.troncons["TC" + (i + 1)];
      const b = parFin["F" + (i + 1)];
      return t.retour
        ? { debit: t.q, aller: t.tube, retour: t.retour.tube, vAller: t.v, vRetour: t.retour.v, pertesAller: t.Q, pertesRetour: t.retour.Q, tAller: [t.tIn, t.tOut], tRetour: [t.retour.tIn, t.retour.tOut] }
        : { debit: t.q, aller: t.tube, retour: b.retour, vAller: t.v, vRetour: b.vRetour, pertesAller: t.Q, pertesRetour: 0, tAller: [t.tIn, t.tOut], tRetour: null };
    });
    return Object.assign(res, { collecteur });
  }

  /* Ruban chauffant (NF DTU 60.1 P1-1-1, § 4.5.2, note) : pas de débit, pertes compensées sur
     l'aller par les formules (1) et (2) à la température maintenue. */
  function tracage(troncons, tMaintien, he) {
    const T = troncons.map(x => preparer(x, null, he));
    const alertes = [];
    const pertes = T.map(x => perte(x.ul, x.L, tMaintien, x.ta));
    T.forEach(x => { if (x.ul > ulMaxDTU(x.de) + 1e-9) alertes.push({ code: "ulmax", texte: x.tube + " : Ul au-delà de 3,3 d + 0,22.", source: "NF DTU 60.11 P1-2, § 4.2" }); });
    if (tMaintien < T_MIN) alertes.push({ code: "t50", texte: "Température maintenue sous 50 °C.", source: "arrêté du 23 juin 1978, art. 36 § 2" });
    return { troncons: T, pertes: pertes.reduce((a, b) => a + b, 0), parTroncon: pertes, alertes };
  }

  /* Antenne ou distribution sans maintien : volume d'eau et longueur (arrêté du 23 juin 1978,
     art. 36 § 2 : 3 litres ; NF DTU 60.11 P1-2, § 4.3 : 8 m). */
  function antenne(troncons) {
    let volume = 0, longueur = 0;
    for (const x of troncons) {
      const tb = tubeDe(x.mat, x.tube, x.de);
      volume += section(tb.di) * x.L * 1000;
      longueur += x.L;
    }
    const alertes = [];
    if (volume > ANTENNE_VMAX + 1e-9) alertes.push({ code: "v3", texte: "Volume de " + volume.toFixed(2) + " l : au-delà de 3 litres, la distribution doit être maintenue à 50 °C au moins.", source: "arrêté du 23 juin 1978, art. 36 § 2" });
    if (longueur > ANTENNE_LMAX + 1e-9) alertes.push({ code: "l8", texte: "Antenne de " + longueur.toFixed(1) + " m : 8 m au plus.", source: "NF DTU 60.11 P1-2, § 4.3" });
    return { volume, longueur, alertes };
  }

  const API = { SOURCE, C_EAU, HE, V_RETOUR_MIN, V_RETOUR_MAX, V_COLLECTEUR_MAX, T_MIN, MAJORATION_SINGULIERES,
    ANTENNE_LMAX, ANTENNE_VMAX, ECART_CHAUFFE_EAU, GALVA_TMAX, USAGES_DOMAINE, MATERIAUX, CLASSES,
    catalogue, tubeDe, ulClasse, classeAtteinte, ulMaxDTU, ulMaxExistant, ulFormule1, ulTroncon, perte, vitesse,
    debitVitesse, jPa, section, tubeParDefaut, calculerReseau, calculerBouclage, tracage, antenne };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else racine.DTU6011P12 = API;
})(this);

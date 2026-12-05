/* Calculette ECS et Bouclage : moteur de la distribution d'eau chaude sanitaire (l'aller, de la
   production aux appareils) selon le NF DTU 60.11 P1-1 (août 2013), méthode générale (§ 3.2).
   Repris du moteur de la Calculette Eau froide (src/dtu6011.js), avec ce qui change pour l'eau
   chaude : appareils alimentés en eau chaude, formule de perte de charge de l'eau chaude
   (§ 3.2.1.3), notes 1 et 3 du § 3.2.2. Tableau 1 et ses notes, tableau 2, figures 1 et 4, § 3.1
   et § 3.2.1.3 relus en image dans le PDF de la bibliothèque le 2026-12-05.
   Aucun accès au DOM : le même fichier sert à la page et aux tests (Node). Les tubes sont ceux
   du moteur du bouclage (src/dtu6011_p12.js, tableaux 4 à 11 du P1-1), pour qu'un diamètre
   calculé ici soit repris tel quel par le bouclage. */
(function (racine) {
  "use strict";
  const P12 = racine.DTU6011P12 || (typeof require !== "undefined" ? require("./dtu6011_p12.js") : null);

  const SOURCE = "NF DTU 60.11 P1-1 (août 2013)";

  /* Appareils alimentés en eau chaude. q : débit minimal de calcul en l/s et dmin : diamètre
     intérieur minimal de l'alimentation individuelle en mm (tableau 1), valables à la sortie d'un
     robinet d'eau froide, d'eau chaude ou d'un mitigeur (tableau 1, note 2) ; coef : coefficient
     des installations individuelles (tableau 2) ; machine : machine à laver le linge, une seule
     comptée dans la somme des débits (§ 3.2.2, même lecture que la Calculette Eau froide).
     ecs : "oui" pour un appareil qui reçoit l'eau chaude ; "option" pour un appareil le plus
     souvent en eau froide seule (machines, postes d'eau), proposé mais pas repris d'office d'un
     réseau d'eau froide. WC et urinoirs, en eau froide seule, ne sont pas au catalogue. */
  const APPAREILS = [
    { id: "evier",    nom: "Évier",                 court: "Év",  q: 0.20, dmin: 12, coef: 2.5, ecs: "oui" },
    { id: "lavabo",   nom: "Lavabo",                court: "Lav", q: 0.20, dmin: 10, coef: 1.5, ecs: "oui", tous: true },
    { id: "lavemain", nom: "Lave-mains",            court: "LM",  q: 0.10, dmin: 10, coef: 0.5, ecs: "oui" },
    { id: "bidet",    nom: "Bidet",                 court: "Bid", q: 0.20, dmin: 10, coef: 1,   ecs: "oui" },
    { id: "baignoire",nom: "Baignoire (≤ 150 l)",   court: "Bai", q: 0.33, dmin: 13, coef: 3,   ecs: "oui" },
    { id: "douche",   nom: "Douche",                court: "Dch", q: 0.20, dmin: 12, coef: 2,   ecs: "oui", tous: true },
    { id: "bac",      nom: "Bac à laver",           court: "Bac", q: 0.33, dmin: 13, coef: null, ecs: "oui" },
    { id: "lavelinge",nom: "Lave-linge",            court: "LL",  q: 0.20, dmin: 10, coef: 1,   ecs: "option", machine: true },
    { id: "lavevaisselle", nom: "Lave-vaisselle",   court: "LV",  q: 0.10, dmin: 10, coef: 1,   ecs: "option" },
    { id: "poste12",  nom: "Poste d'eau, robinet ½", court: "PE½", q: 0.33, dmin: 12, coef: 2,   ecs: "option" },
    { id: "poste34",  nom: "Poste d'eau, robinet ¾", court: "PE¾", q: 0.42, dmin: 13, coef: 2,   ecs: "option" }
  ];
  const APP = Object.fromEntries(APPAREILS.map(a => [a.id, a]));
  // Appareils de la Calculette Eau froide en eau froide seule : jamais repris en eau chaude.
  const EAU_FROIDE_SEULE = { wc: "WC à réservoir de chasse", wccollectif: "WC à réservoir, usage collectif",
    wcrobinet: "WC à robinet de chasse", urinoir: "Urinoir à robinet individuel", urinoirsiph: "Urinoir à action siphonique" };

  /* Coefficient de simultanéité des parties collectives (§ 3.2.2, figure 4) :
     y = 0,8 / racine(x - 1), valable pour x > 5. Pour x ≤ 5 le texte renvoie au § 3.2.1.2, qui
     donne un diamètre (figure 1) mais pas de débit : pour les pertes de charge, la formule est
     prolongée et plafonnée à 1 (hypothèse signalée, comme dans la Calculette Eau froide). */
  function simultaneite(x) {
    if (x <= 1) return 1;
    return Math.min(1, 0.8 / Math.sqrt(x - 1));
  }

  /* Figure 1 : diamètre intérieur minimal d'une installation individuelle selon la somme des
     coefficients du tableau 2 (de 2 à 15), relevée point par point (Calculette Eau froide). */
  const FIGURE1 = [[2, 11], [3, 12.3], [4, 13.6], [5, 14.9], [6, 15.8], [7, 16.4], [8, 16.9], [9, 17.5],
                   [10, 18], [11, 18.5], [12, 19], [13, 19.5], [14, 20], [15, 20]];
  function diametreFigure1(somme) {
    if (somme <= FIGURE1[0][0]) return FIGURE1[0][1];
    for (let i = 1; i < FIGURE1.length; i++) {
      const [x1, y1] = FIGURE1[i - 1], [x2, y2] = FIGURE1[i];
      if (somme <= x2) return y1 + (y2 - y1) * (somme - x1) / (x2 - x1);
    }
    return FIGURE1[FIGURE1.length - 1][1];
  }

  // Tubes d'un matériau, du plus petit au plus gros diamètre intérieur (tableaux 4 à 11).
  function tubes(mat) {
    const M = P12.MATERIAUX[mat];
    if (!M) throw new Error("Matériau inconnu : " + mat);
    return M.tubes.slice().sort((a, b) => a.di - b.di);
  }

  /* Vitesses (§ 3.1) : 2 m/s en sous-sol, vide sanitaire ou local technique, 1,5 m/s en colonne
     montante ; la vitesse obtenue doit rester sous 2 m/s majorés de 10 %. */
  const V_CALCUL = { distribution: 2.0, colonne: 1.5 };
  const V_LIMITE = 2.0 * 1.1;
  const P_STAT_MAX = 4;     // bar au point de puisage (§ 3.1)
  const P_LOGEMENT_MIN = 1; // bar à l'entrée de chaque logement d'un collectif d'habitation (§ 3.1)
  const RHO_G = 1000 * 9.81; // Pa par mètre de colonne d'eau
  // Hauteur piézométrique d'au moins 3 m en tout point de mise à disposition, à l'heure de pointe
  // (§ 3.1, note 3, qui cite l'article R. 1321-58 du code de la santé publique)
  const P_PUISAGE_MIN = 3 * RHO_G / 1e5;
  const USAGES_DOMAINE = ["habitation", "bureaux"];              // § 1
  const USAGES_TOUS = ["enseignement", "sport"];                 // § 3.2.2, note 1

  /* Perte de charge linéaire de l'eau chaude (§ 3.2.1.3), formule approchée de Colebrook avec une
     rugosité de 0,1 mm : j = 5,65 V^1,896 / D^1,276, j en Pa/m, V en m/s, D en m. */
  function jEauChaude(v, diMm) {
    if (v <= 0) return 0;
    return 5.65 * Math.pow(v, 1.896) / Math.pow(diMm / 1000, 1.276);
  }
  function vitesse(qLs, diMm) { return qLs / 1000 / (Math.PI * Math.pow(diMm / 1000, 2) / 4); }

  function altitude(reseau, n) {
    const et = ((reseau.parametres || {}).etages || [])[n.etage || 0];
    return (et ? Number(et.altitude) || 0 : 0) + (Number(n.hauteur) || 0);
  }
  // Un groupe d'appareils (ou un appareil seul) porte la liste de ses appareils ; une fin de
  // boucle dessinée en boîte (réseau du bouclage seul) n'en porte pas.
  const estGroupe = n => n.type === "groupe" && !!n.appareils;

  /* Bilan des appareils d'eau chaude en aval. Note 3 du § 3.2.2 : pour une chambre d'hôpital,
     seul l'appareil le plus demandeur compte en eau chaude. */
  function bilanAval(groupes) {
    const compte = {}, ignores = {};
    let groupesTotal = 0, chambres = 0;
    for (const g of groupes) {
      const k = Math.max(1, Math.round(Number(g.nombre) || 1));
      groupesTotal += k;
      const liste = Object.entries(g.appareils || {}).map(([id, n]) => [id, Math.max(0, Math.round(Number(n) || 0))]).filter(([, n]) => n > 0);
      for (const [id] of liste) if (!APP[id]) ignores[id] = true;
      const ok = liste.filter(([id]) => APP[id]);
      if (g.chambre && ok.length) {
        const [id] = ok.reduce((a, b) => (APP[b[0]].q > APP[a[0]].q ? b : a));
        compte[id] = (compte[id] || 0) + k; chambres += k;
        continue;
      }
      for (const [id, n] of ok) compte[id] = (compte[id] || 0) + n * k;
    }
    return { compte, groupesTotal, chambres, ignores: Object.keys(ignores) };
  }

  /* Débit de calcul (§ 3.2.2) : somme des débits du tableau 1, une seule machine à laver comptée,
     multipliée par le coefficient de la figure 4. tous : lavabos et douches pouvant fonctionner
     tous ensemble (note 1) ; ils sont alors comptés à plein débit, hors simultanéité. */
  function debit(compte, tous) {
    let x = 0, somme = 0, machines = 0, sommeCoef = 0, coefManquant = false, dminMax = 0, nTous = 0, qTous = 0;
    for (const [id, nb] of Object.entries(compte)) {
      const a = APP[id];
      if (!a) continue;
      if (a.coef == null) coefManquant = true; else sommeCoef += a.coef * nb;
      if (a.dmin) dminMax = Math.max(dminMax, a.dmin);
      x += nb;
      if (a.machine) { machines += nb; continue; }
      if (tous && a.tous) { nTous += nb; qTous += a.q * nb; continue; }
      somme += a.q * nb;
    }
    if (machines > 0) somme += APP.lavelinge.q;  // une seule machine à laver comptée
    const y = simultaneite(x - nTous);
    return { x, somme: somme + qTous, sommeSimult: somme, y, nTous, qTous, q: y * somme + qTous, sommeCoef, coefManquant, dminMax, machines };
  }

  /* Réseau de la page : { noeuds, troncons, parametres }.
     noeud : { id, nom, type: "source" | "noeud" | "groupe", etage, hauteur, appareils: { id: n },
               nombre, logement, chambre } ; un groupe sans appareils est une fin de boucle.
     troncon : { id, de, vers, longueur, materiau?, tube? } ; tube : diamètre imposé.
     parametres : { materiau, singulieres (%), usage, etages, distribution: { pression,
                    pressionStatique (bar au départ de la production), tousSimultanes } }.
     Débits en l/s, vitesses en m/s, pertes de charge en Pa, pressions en bar. */
  function calculer(reseau) {
    const p = reseau.parametres || {}, d = p.distribution || {};
    const res = { source: SOURCE, troncons: {}, noeuds: {}, alertes: [], hypotheses: [], erreurs: [], critique: null, depart: null, avecAppareils: false };
    const alerte = (code, niveau, texte, source, cible) => {
      if (!res.alertes.some(a => a.code === code && a.texte === texte)) res.alertes.push({ code, niveau, texte, source: source || SOURCE, cible: cible || null });
    };
    const parId = Object.fromEntries((reseau.noeuds || []).map(n => [n.id, n]));
    const fils = {}, tronconVers = {};
    for (const n of reseau.noeuds || []) fils[n.id] = [];
    for (const t of reseau.troncons || []) {
      if (!parId[t.de] || !parId[t.vers] || tronconVers[t.vers]) continue;
      tronconVers[t.vers] = t; fils[t.de].push(t);
    }
    const sources = (reseau.noeuds || []).filter(n => n.type === "source");
    if (sources.length !== 1) { res.erreurs.push("Le réseau doit partir d'une seule production."); return res; }
    const src = sources[0];
    const ordre = [], vus = new Set([src.id]), pile = [src.id];
    while (pile.length) {
      const u = pile.pop(); ordre.push(u);
      for (const t of fils[u]) if (!vus.has(t.vers)) { vus.add(t.vers); pile.push(t.vers); }
    }
    const groupes = ordre.map(id => parId[id]).filter(estGroupe);
    res.avecAppareils = groupes.some(g => Object.values(g.appareils || {}).some(v => Number(v) > 0));
    if (!res.avecAppareils) return res;

    const usage = p.usage || "habitation";
    const tous = d.tousSimultanes != null ? !!d.tousSimultanes : USAGES_TOUS.includes(usage);
    if (!USAGES_DOMAINE.includes(usage)) alerte("domaine11", "moyenne", "Le NF DTU 60.11 P1-1 vise l'habitation et les bureaux (§ 1) ; sa méthode générale ne vise pas les établissements de santé, hôtels, écoles, internats, stades, casernes et gymnases (§ 3.1, note 4) : appliqué ici par extension.", SOURCE + ", § 1 et § 3.1");

    // Groupes en aval de chaque nœud, des feuilles vers la production
    const aval = {};
    for (let i = ordre.length - 1; i >= 0; i--) {
      const id = ordre[i], n = parId[id];
      aval[id] = estGroupe(n) ? [n] : [];
      for (const t of fils[id]) if (aval[t.vers]) aval[id] = aval[id].concat(aval[t.vers]);
    }
    const sing = (Number(p.singulieres) || 0) / 100;
    const ignores = new Set();
    let hypSimult = false, hypFig1 = false, hyp2ms = false, hypChambre = false, hypTous = false;
    for (const id of ordre) {
      const t = tronconVers[id];
      if (!t) continue;
      const b = bilanAval(aval[t.vers]);
      b.ignores.forEach(x => ignores.add(x));
      const dq = debit(b.compte, tous);
      const mat = t.materiau || p.materiau || "cuivre";
      const longueur = Math.max(0, Number(t.longueur) || 0);
      const colonne = (parId[t.de].etage || 0) !== (parId[t.vers].etage || 0);
      const vCalc = colonne ? V_CALCUL.colonne : V_CALCUL.distribution;
      const r = Object.assign({ id: t.id, mat, longueur, groupesTotal: b.groupesTotal, vCalc, emplacement: colonne ? "colonne" : "distribution" }, dq);
      if (dq.x === 0) { r.vide = true; res.troncons[t.id] = r; continue; }
      if (dq.x - dq.nTous >= 2 && dq.x - dq.nTous <= 5) hypSimult = true;
      if (b.chambres) hypChambre = true;
      if (dq.nTous) hypTous = true;
      let cat;
      try { cat = tubes(mat); } catch (err) { res.erreurs.push(err.message); return res; }
      // Installation individuelle : un seul logement ou groupe en aval (§ 3.2.1.2)
      const individuel = b.groupesTotal === 1 && !dq.coefManquant && dq.sommeCoef <= 15;
      let diMin = 0, regle;
      if (individuel) {
        diMin = dq.x <= 1 ? dq.dminMax : diametreFigure1(dq.sommeCoef);
        if (dq.x >= 2 && dq.sommeCoef < 2) hypFig1 = true;
        regle = dq.x <= 1 ? "tableau 1" : "figure 1 (somme des coefficients " + fmt(dq.sommeCoef, 1) + ")";
      } else regle = "vitesse de " + fmt(vCalc, 1) + " m/s (§ 3.1)";
      if (!colonne) hyp2ms = true;
      let choix = cat.find(c => c.di >= diMin - 1e-9 && vitesse(dq.q, c.di) <= vCalc + 1e-9) || null;
      if (!choix) alerte("horscat", "haute", "Tronçon " + t.id + " : aucun tube " + P12.MATERIAUX[mat].nom + " du DTU ne suffit (" + fmt(dq.q, 2) + " l/s) : diamètre à choisir hors tableau.", SOURCE + ", § 3.1", t.id);
      if (t.tube) {
        const f = cat.find(c => c.tube === t.tube);
        if (f) {
          choix = f; r.impose = true; regle = "diamètre imposé";
          if (f.di + 1e-9 < diMin) alerte("dimin", "haute", "Tronçon " + t.id + " : " + f.tube + " imposé, di " + fmt(f.di, 1) + " mm sous les " + fmt(diMin, 1) + " mm exigés (" + (dq.x <= 1 ? "tableau 1" : "figure 1") + ").", SOURCE + ", § 3.2.1", t.id);
        } else alerte("tubeinconnu", "moyenne", "Tronçon " + t.id + " : tube " + t.tube + " absent des tubes " + P12.MATERIAUX[mat].nom + " du DTU, diamètre calculé à la place.", SOURCE + ", tableaux 4 à 11", t.id);
      }
      Object.assign(r, { individuel, regle, diMin });
      if (choix) poser(r, choix, sing);
      if (r.v > V_LIMITE) alerte("vlimite", "haute", "Tronçon " + t.id + " : vitesse de " + fmt(r.v, 2) + " m/s, au-delà de 2 m/s majorés de 10 %.", SOURCE + ", § 3.1", t.id);
      res.troncons[t.id] = r;
    }
    // Règle de conception : en remontant vers la production, le diamètre ne diminue jamais. Un
    // tronçon plus petit qu'un tronçon qu'il alimente est porté au diamètre de l'aval.
    let remontes = 0;
    for (let i = ordre.length - 1; i >= 0; i--) {
      const t = tronconVers[ordre[i]], r = t && res.troncons[t.id];
      if (!r || r.vide || !r.di) continue;
      const diAval = Math.max(0, ...fils[t.vers].map(f => (res.troncons[f.id] || {}).di || 0));
      if (r.di + 1e-9 >= diAval) continue;
      if (r.impose) { alerte("imposepetit", "moyenne", "Tronçon " + t.id + " : diamètre imposé (" + r.tube + ") plus petit que celui d'un tronçon qu'il alimente (di " + fmt(diAval, 1) + " mm).", "règle de conception", t.id); continue; }
      const c = tubes(r.mat).find(x => x.di >= diAval - 1e-9);
      if (!c) continue;
      poser(r, c, sing);
      r.remonte = true; r.regle += " ; porté au diamètre de l'aval";
      remontes++;
    }
    if (ignores.size) alerte("efseule", "moyenne", "Appareils hors du catalogue de l'eau chaude ignorés : " + [...ignores].map(x => EAU_FROIDE_SEULE[x] || x).join(", ") + ".", SOURCE + ", tableau 1");
    if (remontes) res.hypotheses.push("Règle de conception : en remontant vers la production, le diamètre ne diminue pas ; " + remontes + " tronçon" + (remontes > 1 ? "s ont été portés" : " a été porté") + " au diamètre du tronçon qu'il" + (remontes > 1 ? "s alimentent" : " alimente") + ".");
    res.hypotheses.push("Débits du tableau 1, valables à la sortie d'un robinet d'eau chaude ou d'un mitigeur (tableau 1, note 2) : un mitigeur est compté pour son débit entier en eau chaude, sans réduction pour l'eau mitigée (la note 5 du § 3.2.2 l'admettrait, avec une note de calcul justificative).");
    if (hypSimult) res.hypotheses.push("De 2 à 5 appareils, le DTU renvoie aux installations individuelles (§ 3.2.1.2), qui donnent un diamètre mais pas de débit : pour les pertes de charge, la formule de la figure 4 est prolongée et plafonnée à 1.");
    if (hyp2ms) res.hypotheses.push("Le § 3.1 fixe 2 m/s pour les canalisations en sous-sol, vide sanitaire ou local technique, et 1,5 m/s pour les colonnes montantes ; il ne dit rien des distributions d'étage : le calcul leur applique aussi 2 m/s. Un tronçon qui change de niveau est une colonne.");
    if (hypFig1) res.hypotheses.push("Somme des coefficients inférieure à 2 : la figure 1 commence à 2 ; le calcul retient le diamètre lu pour 2 (11 mm).");
    if (hypTous) res.hypotheses.push("Tous les lavabos et toutes les douches peuvent fonctionner ensemble (§ 3.2.2, note 1) : ils sont comptés à plein débit, hors coefficient de simultanéité, qui s'applique aux autres appareils.");
    if (hypChambre) res.hypotheses.push("Chambres d'hôpital : seul l'appareil le plus demandeur de chaque chambre est compté en eau chaude (§ 3.2.2, note 3).");

    // Pertes de charge cumulées depuis la production, et pressions si celle du départ est connue
    const pDep = d.pression !== "" && d.pression != null && isFinite(Number(d.pression)) ? Number(d.pression) : null;
    const pSta = d.pressionStatique !== "" && d.pressionStatique != null && isFinite(Number(d.pressionStatique)) ? Number(d.pressionStatique) : null;
    res.noeuds[src.id] = { dp: 0, z: altitude(reseau, src), dz: 0, p: pDep, pStat: pSta };
    for (const id of ordre) {
      const t = tronconVers[id];
      if (!t) continue;
      const a = res.noeuds[t.de], r = res.troncons[t.id] || {}, z = altitude(reseau, parId[id]);
      const dp = a.dp + (r.dp || 0), dzBar = (z - res.noeuds[src.id].z) * RHO_G / 1e5;
      res.noeuds[id] = { dp, z, dz: dzBar, p: pDep != null ? pDep - dzBar - dp / 1e5 : null, pStat: pSta != null ? pSta - dzBar : null };
    }
    // Point le plus défavorisé : le groupe qui demande la plus forte pression au départ
    let crit = null, besoin = -Infinity;
    for (const id of ordre) {
      const n = parId[id], rn = res.noeuds[id];
      if (!estGroupe(n) || !rn) continue;
      const seuil = n.logement && usage === "habitation" ? Math.max(P_LOGEMENT_MIN, P_PUISAGE_MIN) : P_PUISAGE_MIN;
      const b = rn.dp / 1e5 + rn.dz + seuil;
      rn.besoin = b;
      if (b > besoin) { besoin = b; crit = id; }
      if (rn.pStat != null && rn.pStat >= P_STAT_MAX) alerte("pstat", "moyenne", (n.nom || id) + " : pression statique de " + fmt(rn.pStat, 2) + " bar, qui doit rester sous 4 bar : réducteur de pression à prévoir.", SOURCE + ", § 3.1", id);
      if (rn.p != null && n.logement && usage === "habitation" && rn.p < P_LOGEMENT_MIN)
        alerte("plogement", "haute", (n.nom || id) + " : " + fmt(rn.p, 2) + " bar à l'entrée du logement, sous le minimum de 1 bar.", SOURCE + ", § 3.1", id);
      if (rn.p != null && rn.p < P_PUISAGE_MIN)
        alerte("ppuisage", "haute", (n.nom || id) + " : " + fmt(rn.p, 2) + " bar à l'heure de pointe, sous les 3 m de hauteur piézométrique (" + fmt(P_PUISAGE_MIN, 2) + " bar) exigés en tout point de puisage.", SOURCE + ", § 3.1, note 3 (code de la santé publique, art. R. 1321-58)", id);
    }
    res.hypotheses.push("Pression contrôlée au point de raccordement de chaque groupe d'appareils : les pertes à l'intérieur du groupe ne sont pas comptées.");
    if (crit) {
      res.critique = chemin(res, tronconVers, crit);
      res.critique.besoin = besoin;
      res.critique.p = res.noeuds[crit].p;
    }
    const b0 = bilanAval(aval[src.id]);
    res.depart = Object.assign(debit(b0.compte, tous), { compte: b0.compte, groupesTotal: b0.groupesTotal, pressionNecessaire: crit ? besoin : null, pression: pDep, pressionStatique: pSta, tous });
    return res;
  }
  function poser(r, c, sing) {
    r.tube = c.tube; r.di = c.di;
    r.v = vitesse(r.q, c.di);
    r.j = jEauChaude(r.v, c.di);
    r.dpLin = r.j * r.longueur;
    r.dpSing = r.dpLin * sing;
    r.dp = r.dpLin + r.dpSing;
  }

  /* Chemin de la production au nœud cible : une étape par tronçon, avec la perte linéaire, la
     perte singulière et le dénivelé en bar. */
  function chemin(res, tronconVers, cible) {
    const etapes = [];
    let id = cible;
    while (tronconVers[id]) {
      const t = tronconVers[id], r = res.troncons[t.id] || {}, rn = res.noeuds[id], ra = res.noeuds[t.de];
      etapes.unshift({ troncon: t.id, de: t.de, vers: t.vers, q: r.q, tube: r.tube, di: r.di, v: r.v, longueur: r.longueur,
        lin: (r.dpLin || 0) / 1e5, sing: (r.dpSing || 0) / 1e5, dz: rn.dz - ra.dz, p: rn.p });
      id = t.de;
    }
    const tot = k => etapes.reduce((s, e) => s + (e[k] || 0), 0);
    return { noeud: cible, depart: id, etapes, lin: tot("lin"), sing: tot("sing"), dz: tot("dz"), longueur: tot("longueur") };
  }

  function fmt(x, d) {
    if (x == null || !isFinite(x)) return "-";
    return Number(x).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  /* Reprise d'un réseau enregistré par la Calculette Eau froide : niveaux, nœuds, tracé et
     appareils. Les appareils en eau froide seule (WC, urinoirs, et ceux de garder qui n'y sont
     pas) sont retirés ; un groupe qui n'a plus d'appareil, et le tronçon qui ne mène qu'à lui,
     disparaissent. garder : { id: true } des appareils "option" à reprendre en eau chaude ;
     les appareils "oui" sont toujours repris. Rend { reseau, retires, groupesRetires }. */
  function repriseEauFroide(ef, garder) {
    garder = garder || {};
    if (!ef || !Array.isArray(ef.noeuds) || !Array.isArray(ef.troncons)) throw new Error("Ce fichier n'est pas un réseau de la Calculette Eau froide.");
    const pris = id => APP[id] && (APP[id].ecs === "oui" || !!garder[id]);
    const retires = {};
    const noeuds = ef.noeuds.map(n => {
      const c = JSON.parse(JSON.stringify(n));
      if (c.type === "source") return Object.assign(c, { nom: "Production ECS" });
      if (c.type !== "groupe") { delete c.batiment; return c; }
      const app = {};
      for (const [id, v] of Object.entries(c.appareils || {})) {
        const nb = Math.max(0, Math.round(Number(v) || 0));
        if (!nb) continue;
        if (pris(id)) app[id] = nb; else retires[id] = (retires[id] || 0) + nb * Math.max(1, Math.round(Number(c.nombre) || 1));
      }
      c.appareils = app;
      return c;
    });
    const vide = n => n.type === "groupe" && !Object.keys(n.appareils).length;
    // Retire les groupes vides puis, de proche en proche, les nœuds en bout de ligne devenus sans objet
    let ns = noeuds, ts = ef.troncons.map(t => ({ id: t.id, de: t.de, vers: t.vers, longueur: t.longueur, ...(t.materiau ? { materiau: t.materiau } : {}) }));
    const groupesRetires = ns.filter(vide).map(n => n.nom || n.id);
    const aRetirer = new Set(ns.filter(vide).map(n => n.id));
    for (;;) {
      ns = ns.filter(n => !aRetirer.has(n.id));
      ts = ts.filter(t => !aRetirer.has(t.de) && !aRetirer.has(t.vers));
      const avant = new Set(ns.filter(n => n.type === "noeud" && !ts.some(t => t.de === n.id) && ef.troncons.some(t => t.de === n.id)).map(n => n.id));
      if (!avant.size) break;
      avant.forEach(id => aRetirer.add(id));
    }
    // Une seule production : les autres compteurs (autres bâtiments) deviennent des nœuds
    const srcs = ns.filter(n => n.type === "source");
    srcs.slice(1).forEach(n => { n.type = "noeud"; n.nom = n.nom || ""; });
    const pe = ef.parametres || {};
    return {
      reseau: {
        projet: String(ef.projet || "").replace(/eau froide/i, "eau chaude sanitaire"),
        parametres: { materiau: P12.MATERIAUX[pe.materiau] ? pe.materiau : "cuivre", etages: (pe.etages || []).map(e => ({ nom: e.nom, altitude: Number(e.altitude) || 0 })) },
        noeuds: ns, troncons: ts
      },
      retires, groupesRetires, sourcesDevenues: srcs.slice(1).map(n => n.id)
    };
  }

  const API = { SOURCE, APPAREILS, APP, EAU_FROIDE_SEULE, V_CALCUL, V_LIMITE, P_STAT_MAX, P_LOGEMENT_MIN, P_PUISAGE_MIN, USAGES_DOMAINE, USAGES_TOUS,
    simultaneite, diametreFigure1, tubes, jEauChaude, vitesse, bilanAval, debit, calculer, chemin, altitude, estGroupe, repriseEauFroide, fmt };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else racine.DTU6011P11 = API;
})(this);

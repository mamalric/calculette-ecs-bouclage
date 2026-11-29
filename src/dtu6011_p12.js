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
  const USAGES_DOMAINE = ["logement", "bureaux"]; // § 1 : habitation et bureaux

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

  /* Calcul d'un réseau bouclé selon le § 5.4 et le tableau 2 : un collecteur et n boucles,
     la boucle i étant piquée au bout du tronçon i du collecteur (§ 5.2).
     r : { tDepart, dThetaCal, he, majoration, usage, existantHorsVolume,
           collecteur: [{ aller: tronçon, retour: tronçon partiel (diamètre choisi par le calcul
                          sauf tube imposé) }],
           boucles: [{ nom, aller: [tronçons], retour: tronçon partiel }],
           pdcGenerateur, pdcSingulieres (kPa) }
     Tronçon : { L (m), mat, tube, de (si à saisir), isolant, ta (°C) }. */
  function calculerBouclage(r) {
    const he = r.he || HE;
    const maj = r.majoration != null ? r.majoration : MAJORATION_SINGULIERES;
    const n = r.boucles.length;
    if (r.collecteur.length !== n) throw new Error("Un tronçon de collecteur par boucle (§ 5.2)");
    const alertes = [];
    const alerte = (code, texte, source) => { if (!alertes.some(a => a.code === code && a.texte === texte)) alertes.push({ code, texte, source }); };

    const colA = r.collecteur.map(c => preparer(c.aller, null, he));
    const bouA = r.boucles.map(b => b.aller.map(x => preparer(x, null, he)));
    /* Retours : matériau, isolant, ambiance et longueur de l'aller par défaut, diamètre choisi
       par le calcul en partant du diamètre minimal (§ 5.4.2), sauf tube imposé. Un diamètre
       extérieur à saisir (acier galvanisé au-delà du DN 15) se donne par deParTube. */
    const retourDe = (spec, aller, L) => {
      const s = Object.assign({ mat: aller.mat, isolant: aller.isolant, ta: aller.ta, L }, spec || {});
      return { spec: s, cat: catalogue(s.mat), impose: !!(spec && spec.tube), idx: 0 };
    };
    const bouR = r.boucles.map((b, i) => retourDe(b.retour, bouA[i][0], bouA[i].reduce((a, x) => a + x.L, 0)));
    const colR = r.collecteur.map((c, i) => retourDe(c.retour, colA[i], colA[i].L));
    const tronconRetour = R => {
      const tube = R.impose ? R.spec.tube : R.cat[R.idx].tube;
      const de = R.impose ? R.spec.de : (R.spec.deParTube || {})[tube];
      return preparer(Object.assign({}, R.spec, { tube, de }), null, he);
    };

    const dbou = Array(n).fill(r.dThetaCal / 2);           // § 5.4.2, hypothèse de départ
    let res = null;
    const AJUST_MAX = 200;
    for (let ajust = 0; ajust < AJUST_MAX; ajust++) {
      // Températures moyennes des tronçons, d'abord à la température de départ (tableau 2, étape 3).
      let Tm = { colA: colA.map(() => r.tDepart), bouA: bouA.map(l => l.map(() => r.tDepart)),
        bouR: Array(n).fill(r.tDepart), colR: Array(n).fill(r.tDepart) };
      let qbou = Array(n).fill(0), qcol = Array(n).fill(0), Q = null, theta = null, trR = null, trC = null, plancher = Array(n).fill(false);
      for (let it = 0; it < 100; it++) {
        const QcolA = colA.map((x, i) => perte(x.ul, x.L, Tm.colA[i], x.ta));
        const QbouA = bouA.map((l, i) => l.map((x, k) => perte(x.ul, x.L, Tm.bouA[i][k], x.ta)));
        // Débit de chaque boucle (§ 5.4.2) et diamètre de son retour (§ 5.4.3).
        trR = [];
        for (let i = 0; i < n; i++) {
          const R = bouR[i];
          const qa = QbouA[i].reduce((a, b) => a + b, 0);
          R.idx = 0;
          for (;;) {
            const tr = tronconRetour(R);
            const qr = perte(tr.ul, tr.L, Tm.bouR[i], tr.ta);
            let q = (qa + qr) / (C_EAU * dbou[i]);
            const v = vitesse(q, tr.di);
            if (v > V_RETOUR_MAX && !R.impose && R.idx < R.cat.length - 1) { R.idx++; continue; }
            plancher[i] = v < V_RETOUR_MIN;
            if (plancher[i]) q = debitVitesse(V_RETOUR_MIN, tr.di);
            qbou[i] = q; trR[i] = tr;
            break;
          }
        }
        // Débits du collecteur (§ 5.4.4, 5.4.5) et diamètres du collecteur retour (§ 5.4.6).
        for (let i = n - 1, s = 0; i >= 0; i--) { s += qbou[i]; qcol[i] = s; }
        trC = colR.map((R, i) => {
          if (!R.impose) {
            R.idx = 0;
            while (R.idx < R.cat.length - 1 && vitesse(qcol[i], R.cat[R.idx].di) >= V_COLLECTEUR_MAX) R.idx++;
          }
          return tronconRetour(R);
        });
        const QbouR = trR.map((x, i) => perte(x.ul, x.L, Tm.bouR[i], x.ta));
        const QcolR = trC.map((x, i) => perte(x.ul, x.L, Tm.colR[i], x.ta));
        Q = { colA: QcolA, bouA: QbouA, bouR: QbouR, colR: QcolR };
        // Températures (formule 4), mélange des retours pondéré par les débits (§ 5.4.8).
        theta = { colA: [], bouA: [], bouRfin: [], colR: [] };
        const nouv = { colA: [], bouA: [], bouR: [], colR: [] };
        let ti = r.tDepart;
        for (let i = 0; i < n; i++) {
          const to = ti - QcolA[i] / (C_EAU * qcol[i]);
          theta.colA.push([ti, to]); nouv.colA.push((ti + to) / 2); ti = to;
          let tb = to; theta.bouA.push([]); nouv.bouA.push([]);
          for (let k = 0; k < bouA[i].length; k++) {
            const tbo = tb - QbouA[i][k] / (C_EAU * qbou[i]);
            theta.bouA[i].push([tb, tbo]); nouv.bouA[i].push((tb + tbo) / 2); tb = tbo;
          }
          const trf = tb - QbouR[i] / (C_EAU * qbou[i]);
          theta.bouRfin.push([tb, trf]); nouv.bouR.push((tb + trf) / 2);
        }
        let entree = null;
        for (let i = n - 1; i >= 0; i--) {
          const tin = i === n - 1 ? theta.bouRfin[i][1]
            : (qcol[i + 1] * entree + qbou[i] * theta.bouRfin[i][1]) / qcol[i];
          const tout = tin - QcolR[i] / (C_EAU * qcol[i]);
          theta.colR[i] = [tin, tout]; nouv.colR[i] = (tin + tout) / 2; entree = tout;
        }
        let ecart = 0;
        const cmp = (a, b) => { ecart = Math.max(ecart, Math.abs(a - b)); };
        nouv.colA.forEach((v, i) => cmp(v, Tm.colA[i])); nouv.bouR.forEach((v, i) => cmp(v, Tm.bouR[i]));
        nouv.colR.forEach((v, i) => cmp(v, Tm.colR[i])); nouv.bouA.forEach((l, i) => l.forEach((v, k) => cmp(v, Tm.bouA[i][k])));
        Tm = nouv;
        if (ecart < 1e-6) break;
      }
      // Chute maximale au point le plus froid du collecteur retour (§ 5.4.8).
      let jmin = 0;
      for (let i = 1; i < n; i++) if (theta.colR[i][1] < theta.colR[jmin][1]) jmin = i;
      const dMax = r.tDepart - theta.colR[jmin][1];
      res = { qbou: qbou.slice(), qcol: qcol.slice(), Q, theta, trR, trC, dMax, jmin, plancher: plancher.slice(), dbou: dbou.slice(), ajustements: ajust };
      if (dMax <= r.dThetaCal + 1e-6) break;
      // Boucles en amont du point le plus froid : i à n (note du § 5.4.8). Une boucle tenue à
      // 0,2 m/s ne gagne de débit que lorsque la chute réduite le fait dépasser ce plancher.
      if (ajust === AJUST_MAX - 1) { res.nonTenue = true; break; }
      for (let k = jmin; k < n; k++) dbou[k] = dbou[k] / (dMax / r.dThetaCal);
    }

    // Pertes de charge (§ 5.4.9 à 5.4.11, formule simplifiée du § 5.5, majoration des singularités).
    const pdc = (tr, q) => { const v = vitesse(q, tr.di); return { v, j: jPa(v, tr.di), dp: jPa(v, tr.di) * tr.L * (1 + maj) }; };
    const pColA = colA.map((x, i) => pdc(x, res.qcol[i]));
    const pColR = res.trC.map((x, i) => pdc(x, res.qcol[i]));
    const pBouA = bouA.map((l, i) => l.map(x => pdc(x, res.qbou[i])));
    const pBouR = res.trR.map((x, i) => pdc(x, res.qbou[i]));
    const circuits = [];
    for (let i = 0; i < n; i++) {
      let dp = pBouR[i].dp + pBouA[i].reduce((a, b) => a + b.dp, 0);
      for (let k = 0; k <= i; k++) dp += pColA[k].dp + pColR[k].dp;
      circuits.push(dp);
    }
    const dpMax = Math.max(...circuits);
    const iDefavorise = circuits.indexOf(dpMax);
    const hmtPa = dpMax + 1000 * ((r.pdcGenerateur || 0) + (r.pdcSingulieres || 0));

    // Pertes totales et contrôles.
    const somme = a => a.reduce((x, y) => x + y, 0);
    const pertesAller = somme(res.Q.colA) + somme(res.Q.bouA.map(somme));
    const pertesRetour = somme(res.Q.bouR) + somme(res.Q.colR);
    const tRetourProduction = res.theta.colR[0][1];
    const points = [];
    res.theta.colA.forEach((x, i) => points.push({ ou: "collecteur aller, tronçon " + (i + 1), t: x[1] }));
    res.theta.bouRfin.forEach((x, i) => points.push({ ou: "fin du retour de " + (r.boucles[i].nom || "la boucle " + (i + 1)), t: x[1] }));
    res.theta.colR.forEach((x, i) => points.push({ ou: "collecteur retour, tronçon " + (i + 1), t: x[1] }));
    const pointFroid = points.reduce((a, b) => (b.t < a.t ? b : a));

    if (r.dThetaCal > ECART_CHAUFFE_EAU) alerte("chute", "Chute de calcul de " + r.dThetaCal + " K : l'écart entre aller et retour au chauffe-eau ne doit pas dépasser 5 K.", "NF EN 806-2, § 9.2.1");
    if (r.tDepart - r.dThetaCal <= T_MIN) alerte("depart", "Départ à " + r.tDepart + " °C : avec la chute de calcul, l'eau descend à 50 °C ou moins.", "NF DTU 60.11 P1-2, § 5 ; arrêté du 23 juin 1978, art. 36");
    if (pointFroid.t <= T_MIN) alerte("t50", "Température de " + pointFroid.t.toFixed(1) + " °C au point le plus froid (" + pointFroid.ou + ") : le calcul doit viser plus de 50 °C en tout point.", "NF DTU 60.11 P1-2, § 5 ; arrêté du 23 juin 1978, art. 36 § 2");
    if (r.tDepart - tRetourProduction > ECART_CHAUFFE_EAU + 1e-6) alerte("ecart", "Retour à la production à " + tRetourProduction.toFixed(1) + " °C, soit plus de 5 K sous le départ.", "NF EN 806-2, § 9.2.1");
    if (res.nonTenue) alerte("dmax", "Chute maximale de " + res.dMax.toFixed(2) + " K au-delà de la chute de calcul, non résorbée par l'itération : revoir la conception des boucles.", "NF DTU 60.11 P1-2, § 5.4.8");
    res.trR.forEach((x, i) => {
      const v = vitesse(res.qbou[i], x.di);
      const nom = r.boucles[i].nom || "boucle " + (i + 1);
      if (v > V_RETOUR_MAX + 1e-9) alerte("vret", "Retour de " + nom + " à " + v.toFixed(2) + " m/s, au-delà des 0,5 m/s conseillés.", "NF DTU 60.11 P1-2, § 4.2 et 5.4.3");
      const diAller = Math.min(...bouA[i].map(y => y.di));
      if (x.di > diAller + 1e-9) alerte("retgros", "Retour de " + nom + " (" + x.tube + ") plus gros qu'un tronçon de son aller : revoir la conception des boucles.", "NF DTU 60.11 P1-2, § 5.4.3");
    });
    res.trC.forEach((x, i) => {
      const v = vitesse(res.qcol[i], x.di);
      if (v >= V_COLLECTEUR_MAX) alerte("vcol", "Collecteur retour, tronçon " + (i + 1) + " : " + v.toFixed(2) + " m/s, la vitesse doit rester sous 1 m/s.", "NF DTU 60.11 P1-2, § 5.4.6");
      if (x.di > colA[i].di + 1e-9) alerte("colgros", "Collecteur retour, tronçon " + (i + 1) + " (" + x.tube + ") plus gros que le collecteur aller : revoir la conception du réseau.", "NF DTU 60.11 P1-2, § 5.4.6");
    });
    const tous = [...colA, ...bouA.flat(), ...res.trR, ...res.trC];
    for (const x of tous) {
      if (x.ul > ulMaxDTU(x.de) + 1e-9) alerte("ulmax", x.tube + " " + MATERIAUX[x.mat].nom + " : Ul de " + x.ul.toFixed(3) + " W/(m.K), au-delà de 3,3 d + 0,22 = " + ulMaxDTU(x.de).toFixed(3) + ".", "NF DTU 60.11 P1-2, § 4.2");
      if (r.existantHorsVolume && x.ul > ulMaxExistant(x.de) + 1e-9) alerte("ulex", x.tube + " " + MATERIAUX[x.mat].nom + " : Ul au-delà de 2,0 d + 0,18 (classe 3) exigé hors volume chauffé en travaux sur l'existant.", "arrêté du 3 mai 2007 modifié, art. 22");
      if (MATERIAUX[x.mat].lambdaHypothese && !(x.isolant && x.isolant.ul != null)) alerte("lambda", "Conductivité du " + MATERIAUX[x.mat].nom + " prise égale à celle du polyéthylène haute densité (0,50 W/(m.K)) : matériau absent du tableau 3.", "NF EN ISO 10456, tableau 3 (hypothèse de l'outil)");
    }
    /* Acier galvanisé (NF DTU 60.1 P1-1-1, § 4.2.2) : 60 °C au plus ; cuivre et galvanisé non
       admis ensemble dans une boucle de circulation d'ECS. L'eau d'un réseau bouclé passe par
       tous ses tronçons : un seul tronçon de cuivre avec du galvanisé suffit à l'alerte. */
    if (tous.some(x => x.mat === "galva")) {
      if (r.tDepart > GALVA_TMAX) alerte("galva60", "Acier galvanisé parcouru par de l'eau à " + r.tDepart + " °C : 60 °C au plus, sinon abaisseur de température.", "NF DTU 60.1 P1-1-1, § 4.2.2");
      if (tous.some(x => x.mat === "cuivre")) alerte("galvacu", "Cuivre et acier galvanisé associés dans le réseau bouclé : association non admise.", "NF DTU 60.1 P1-1-1, § 4.2.2");
    }
    if (r.usage && !USAGES_DOMAINE.includes(r.usage)) alerte("domaine", "Le NF DTU 60.11 P1-2 vise l'habitation et les bureaux : appliqué ici par extension.", "NF DTU 60.11 P1-2, § 1");

    return {
      source: SOURCE, tDepart: r.tDepart, dThetaCal: r.dThetaCal,
      boucles: r.boucles.map((b, i) => ({ nom: b.nom || "Boucle " + (i + 1), debit: res.qbou[i], retour: res.trR[i].tube,
        diRetour: res.trR[i].di, vRetour: vitesse(res.qbou[i], res.trR[i].di), plancherVitesse: res.plancher[i],
        chuteVisee: res.dbou[i], pertesAller: somme(res.Q.bouA[i]), pertesRetour: res.Q.bouR[i],
        tEntree: res.theta.bouA[i][0][0], tFin: res.theta.bouRfin[i][1],
        dpCircuit: circuits[i], dpVanne: dpMax - circuits[i] })),
      collecteur: res.qcol.map((q, i) => ({ debit: q, aller: colA[i].tube, retour: res.trC[i].tube, vAller: vitesse(q, colA[i].di),
        vRetour: vitesse(q, res.trC[i].di), pertesAller: res.Q.colA[i], pertesRetour: res.Q.colR[i],
        tAller: res.theta.colA[i], tRetour: res.theta.colR[i] })),
      troncons: { colA, bouA, bouR: res.trR, colR: res.trC },
      debitTotal: res.qcol[0], pertesAller, pertesRetour, pertes: pertesAller + pertesRetour,
      tRetourProduction, chuteMax: res.dMax, pointFroid, iterations: res.ajustements,
      dpMax, circuitDefavorise: iDefavorise, hmtPa, hmtmCE: hmtPa / 9810,
      alertes
    };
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
    debitVitesse, jPa, calculerBouclage, tracage, antenne };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else racine.DTU6011P12 = API;
})(this);

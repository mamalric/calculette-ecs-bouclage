// Tests du moteur de bouclage : node tests/test_dtu6011_p12.js
const assert = require("assert");
const D = require("../src/dtu6011_p12.js");
let n = 0;
function test(nom, f) { f(); n++; console.log("ok -", nom); }
const proche = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ""} ${a} attendu ${b} (tolérance ${tol})`);
const codes = r => r.alertes.map(a => a.code);

test("formule (1) : cuivre 28 x 1, isolant de 30 mm à 0,035 W/(m.K)", () => {
  // Calcul à la main : di 25, de 28 (tableau 4), de,isol 88 mm, he 10
  const somme = Math.log(28 / 25) / 380 + Math.log(88 / 28) / 0.035 + 2 / (10 * 0.088);
  proche(D.ulFormule1(25, 28, 380, 0.035, 30), 2 * Math.PI / somme, 1e-12);
  proche(D.ulFormule1(25, 28, 380, 0.035, 30), 0.17956, 1e-4);
  // Tube nu : seul l'échange superficiel compte, à peu près pi.he.de
  proche(D.ulFormule1(25, 28, 380, null, 0), Math.PI * 10 * 0.028, 0.001);
});

test("classes de la NF EN 12828+A1, tableau C.2, et limite du § 4.2", () => {
  proche(D.ulClasse(1, 100), 0.55, 1e-12);
  proche(D.ulClasse(4, 100), 0.31, 1e-12);
  proche(D.ulClasse(6, 100), 0.20, 1e-12);
  assert.strictEqual(D.classeAtteinte(0.20, 100), 6);
  assert.strictEqual(D.classeAtteinte(0.31, 100), 4);
  assert.strictEqual(D.classeAtteinte(0.60, 100), 0);
  proche(D.ulMaxDTU(28), D.ulClasse(1, 28), 1e-12);         // 3,3 d + 0,22 = classe 1
  proche(D.ulMaxExistant(28), D.ulClasse(3, 28), 1e-12);    // 2,0 d + 0,18 = classe 3
});

test("diamètres minimaux du § 4.2", () => {
  assert.strictEqual(D.catalogue("cuivre")[0].tube, "14 × 1,0");
  assert.strictEqual(D.catalogue("pex")[0].tube, "16 × 1,5");
  assert.strictEqual(D.catalogue("pvcc4")[0].di, 12.4);
  assert.strictEqual(D.catalogue("galva")[0].tube, "DN 15");
  for (const m of Object.keys(D.MATERIAUX)) assert.ok(D.catalogue(m)[0].di >= 12, m);
});

test("formule simplifiée du § 5.5 : Pa/m et mCE/m concordent à 3 % près", () => {
  for (const [v, d] of [[0.2, 12], [0.5, 20], [1, 39]]) {
    const pa = D.jPa(v, d), mce = 3.8 * Math.pow(v, 1.896) / Math.pow(d, 1.276);
    proche(pa / 9810 / mce, 1, 0.03, `v ${v}, d ${d}`);
  }
});

// Cas par défaut de la v24 : 100 m d'aller en cuivre 28 x 1 et 100 m de retour, classe 4,
// départ 60 °C, ambiance 20 °C, chute de calcul 5 K ; une seule boucle, collecteur de longueur nulle.
function casV24() {
  return D.calculerBouclage({ tDepart: 60, dThetaCal: 5, usage: "logement",
    collecteur: [{ aller: { L: 0, mat: "cuivre", tube: "28 × 1,0", isolant: { classe: 4 } } }],
    boucles: [{ nom: "Boucle 1", aller: [{ L: 100, mat: "cuivre", tube: "28 × 1,0", isolant: { classe: 4 } }], retour: {} }] });
}

test("une boucle : débit sur la moitié de la chute de calcul (§ 5.4.2)", () => {
  const r = casV24();
  const b = r.boucles[0];
  proche(b.chuteVisee, 2.5, 1e-9);
  proche(b.debit * D.C_EAU * 2.5, b.pertesAller + b.pertesRetour, 1e-6);
  assert.ok(b.debit > 0.45 && b.debit < 0.56, "environ 500 l/h : " + b.debit);
  // La v24 divisait les mêmes pertes par 1,16 x 5 : deux fois moins de débit
  proche(r.pertes / (1.16 * 5) / 1000 / b.debit, 0.5, 0.01);
  // Le retour en 14 x 1 dépasserait 0,5 m/s : le calcul monte au diamètre suivant (§ 5.4.3)
  assert.ok(b.vRetour <= D.V_RETOUR_MAX && b.vRetour >= D.V_RETOUR_MIN, "vitesse " + b.vRetour);
  assert.notStrictEqual(b.retour, "14 × 1,0");
  assert.deepStrictEqual(codes(r), []);
});

test("conservation de l'énergie : pertes = 1 160 q (départ - retour)", () => {
  const r = casV24();
  proche(r.pertes, D.C_EAU * r.debitTotal * (r.tDepart - r.tRetourProduction), 1e-6);
});

// Trois boucles sur un collecteur de 3 x 20 m en cuivre 35 x 1.
function casTrois(Lcol, opts) {
  const iso = { classe: 4 };
  return D.calculerBouclage(Object.assign({ tDepart: 60, dThetaCal: 5, usage: "logement",
    collecteur: [0, 1, 2].map(() => ({ aller: { L: Lcol, mat: "cuivre", tube: "35 × 1,0", isolant: iso } })),
    boucles: [
      { nom: "B1", aller: [{ L: 30, mat: "cuivre", tube: "22 × 1,0", isolant: iso }], retour: {} },
      { nom: "B2", aller: [{ L: 40, mat: "cuivre", tube: "22 × 1,0", isolant: iso }, { L: 20, mat: "cuivre", tube: "18 × 1,0", isolant: iso }], retour: {} },
      { nom: "B3", aller: [{ L: 15, mat: "cuivre", tube: "18 × 1,0", isolant: iso }], retour: {} }] }, opts || {}));
}

test("trois boucles : débits, vitesses, collecteur et équilibrage", () => {
  const r = casTrois(20);
  // § 5.4.4 et 5.4.5 : débits du collecteur
  proche(r.debitTotal, r.boucles.reduce((a, b) => a + b.debit, 0), 1e-12);
  proche(r.collecteur[1].debit, r.collecteur[0].debit - r.boucles[0].debit, 1e-12);
  for (const b of r.boucles) {
    assert.ok(b.vRetour <= D.V_RETOUR_MAX + 1e-9, b.nom);
    assert.ok(b.vRetour >= D.V_RETOUR_MIN - 1e-9, b.nom);
    if (!b.plancherVitesse) proche(b.debit * D.C_EAU * b.chuteVisee, b.pertesAller + b.pertesRetour, 1e-6, b.nom);
  }
  for (const c of r.collecteur) assert.ok(c.vRetour < D.V_COLLECTEUR_MAX, "collecteur " + c.vRetour);   // § 5.4.6
  assert.ok(r.chuteMax <= 5 + 1e-6, "chute maximale " + r.chuteMax);                                   // § 5.4.8
  assert.ok(r.pointFroid.t > 50);
  proche(r.pertes, D.C_EAU * r.debitTotal * (60 - r.tRetourProduction), 1e-6);
  // § 5.4.10 et 5.4.11 : le circuit le plus défavorisé n'a pas de vanne à fermer, les autres oui
  const v = r.boucles.map(b => b.dpVanne);
  assert.strictEqual(Math.min(...v), 0);
  assert.ok(v.every(x => x >= 0));
  proche(r.hmtPa, r.dpMax, 1e-9);
});

test("chute maximale au-delà de la chute de calcul : les boucles sont reprises (§ 5.4.8)", () => {
  const r = casTrois(150);                        // collecteur de 3 x 150 m : il consomme une large part de la chute
  assert.ok(r.iterations > 0, "au moins une reprise");
  assert.ok(r.chuteMax <= 5 + 1e-6, "chute maximale " + r.chuteMax);
  assert.ok(r.boucles.some(b => b.chuteVisee < 2.5 - 1e-6));
  assert.ok(!codes(r).includes("dmax"));
});

test("boucle courte : débit porté à 0,2 m/s dans le retour (§ 5.4.3)", () => {
  const r = D.calculerBouclage({ tDepart: 60, dThetaCal: 5,
    collecteur: [{ aller: { L: 0, mat: "cuivre", tube: "22 × 1,0", isolant: { classe: 4 } } }],
    boucles: [{ aller: [{ L: 5, mat: "cuivre", tube: "16 × 1,0", isolant: { classe: 4 } }], retour: {} }] });
  const b = r.boucles[0];
  assert.ok(b.plancherVitesse);
  proche(b.vRetour, 0.2, 1e-9);
  assert.strictEqual(b.retour, "14 × 1,0");
});

test("contrôles et alertes avec leur texte", () => {
  // Chute de calcul de 6 K : au-delà des 5 K de la NF EN 806-2
  assert.ok(codes(D.calculerBouclage(Object.assign({}, casV24Entree(), { dThetaCal: 6 }))).includes("chute"));
  // Départ à 54 °C avec 5 K de chute de calcul : le critère admettrait 49 °C ; la boucle seule
  // ne chute que de 2,5 K, son point le plus froid reste au-dessus de 50 °C
  const tiede = D.calculerBouclage(Object.assign({}, casV24Entree(), { tDepart: 54 }));
  assert.ok(codes(tiede).includes("depart") && !codes(tiede).includes("t50"), JSON.stringify(codes(tiede)));
  // Départ à 52 °C : 49,5 °C au bout de la boucle
  assert.ok(codes(D.calculerBouclage(Object.assign({}, casV24Entree(), { tDepart: 52 }))).includes("t50"));
  // Hors habitation et bureaux : DTU appliqué par extension
  assert.ok(codes(D.calculerBouclage(Object.assign({}, casV24Entree(), { usage: "hotel" }))).includes("domaine"));
  // Travaux sur l'existant hors volume chauffé : classe 2 insuffisante (arrêté du 3 mai 2007, art. 22)
  const ex = casV24Entree(); ex.existantHorsVolume = true;
  ex.boucles[0].aller[0].isolant = { classe: 2 };
  assert.ok(codes(D.calculerBouclage(ex)).includes("ulex"));
  // Tube nu : Ul au-delà de 3,3 d + 0,22
  const nu = casV24Entree(); nu.boucles[0].aller[0].isolant = null;
  assert.ok(codes(D.calculerBouclage(nu)).includes("ulmax"));
  // Toutes les alertes citent leur texte
  for (const a of D.calculerBouclage(nu).alertes) assert.ok(a.source && a.texte, a.code);
});

test("acier galvanisé : 60 °C au plus, pas d'association avec le cuivre (NF DTU 60.1 P1-1-1, § 4.2.2)", () => {
  const g = { mat: "galva", tube: "DN 15", isolant: { classe: 4 } };
  const base = { dThetaCal: 5,
    collecteur: [{ aller: Object.assign({ L: 0 }, g) }],
    boucles: [{ aller: [Object.assign({ L: 20 }, g)], retour: {} }] };
  const ok = D.calculerBouclage(Object.assign({ tDepart: 60 }, base));
  assert.ok(!codes(ok).includes("galva60") && !codes(ok).includes("galvacu"), JSON.stringify(ok.alertes));
  assert.ok(codes(D.calculerBouclage(Object.assign({ tDepart: 65 }, base))).includes("galva60"));
  const mixte = JSON.parse(JSON.stringify(base));
  mixte.collecteur[0].aller = { L: 10, mat: "cuivre", tube: "22 × 1,0", isolant: { classe: 4 } };
  assert.ok(codes(D.calculerBouclage(Object.assign({ tDepart: 60 }, mixte))).includes("galvacu"));
  // DN 20 sans diamètre extérieur saisi : le calcul le demande au lieu de l'inventer
  const dn20 = JSON.parse(JSON.stringify(base)); dn20.boucles[0].aller[0].tube = "DN 20";
  assert.throws(() => D.calculerBouclage(Object.assign({ tDepart: 60 }, dn20)), /Diamètre extérieur à saisir/);
});

test("antennes : 3 litres et 8 m au plus", () => {
  const a = D.antenne([{ mat: "cuivre", tube: "14 × 1,0", L: 8 }]);
  proche(a.volume, Math.PI * 0.012 * 0.012 / 4 * 8 * 1000, 1e-12);
  assert.deepStrictEqual(a.alertes, []);
  const b = D.antenne([{ mat: "cuivre", tube: "16 × 1,0", L: 30 }]);
  assert.deepStrictEqual(b.alertes.map(x => x.code).sort(), ["l8", "v3"]);
});

test("traçage : pertes de l'aller à la température maintenue", () => {
  const t = D.tracage([{ L: 50, mat: "cuivre", tube: "28 × 1,0", isolant: { classe: 4 } }], 55);
  proche(t.pertes, D.ulClasse(4, 28) * 50 * (55 - 20), 1e-9);
  assert.deepStrictEqual(t.alertes, []);
  assert.ok(D.tracage([{ L: 50, mat: "cuivre", tube: "28 × 1,0", isolant: { classe: 4 } }], 48).alertes.some(a => a.code === "t50"));
});

// Réseau en arbre, comme le synoptique le décrit : production P, collecteur P-N1, sous-collecteur
// N1-N2 qui dessert deux boucles, une troisième boucle piquée sur N1, une antenne sur N2.
function arbre(extra) {
  const iso = { classe: 4 };
  return Object.assign({ mode: "boucle", tDepart: 60, dThetaCal: 5, usage: "habitation", defaut: { mat: "cuivre", isolant: iso, ta: 20 },
    noeuds: [{ id: "P", type: "source", nom: "Production" }, { id: "N1", type: "noeud" }, { id: "N2", type: "noeud" }, { id: "N3", type: "noeud" },
      { id: "F1", type: "boucle", nom: "B1" }, { id: "F2", type: "boucle", nom: "B2" }, { id: "F3", type: "boucle", nom: "B3" }, { id: "A1", type: "noeud" }],
    troncons: [
      { id: "T1", de: "P", vers: "N1", L: 25, tube: "42 × 1,0" },
      { id: "T2", de: "N1", vers: "N2", L: 15, tube: "35 × 1,0" },
      { id: "T3", de: "N2", vers: "F1", L: 30, tube: "22 × 1,0" },
      { id: "T4", de: "N2", vers: "N3", L: 10, tube: "22 × 1,0" },
      { id: "T5", de: "N3", vers: "F2", L: 20, tube: "18 × 1,0" },
      { id: "T6", de: "N1", vers: "F3", L: 40, tube: "22 × 1,0" },
      { id: "T7", de: "N2", vers: "A1", L: 10, tube: "16 × 1,0" }] }, extra || {});
}

test("arbre : rôles des tronçons, débits cumulés et retours (§ 5.2, 5.4.4, 5.4.5)", () => {
  const r = D.calculerReseau(arbre());
  assert.deepStrictEqual(r.erreurs, []);
  const T = r.troncons, b = Object.fromEntries(r.boucles.map(x => [x.id, x]));
  assert.deepStrictEqual(["T1", "T2", "T3", "T4", "T5", "T6", "T7"].map(id => T[id].role),
    ["collecteur", "collecteur", "boucle", "boucle", "boucle", "boucle", "antenne"]);
  assert.deepStrictEqual(b.F2.troncons, ["T4", "T5"]);              // la boucle 2 part du piquage N2
  assert.strictEqual(b.F2.piquage, "N2");
  proche(b.F2.LRetour, 30, 1e-12);                                  // retour de la longueur de son aller
  proche(T.T2.q, b.F1.debit + b.F2.debit, 1e-12);
  proche(T.T1.q, b.F1.debit + b.F2.debit + b.F3.debit, 1e-12);
  proche(r.debitTotal, T.T1.q, 1e-12);
  proche(T.T1.retour.L, 25, 1e-12);                                 // retour du collecteur sur le même chemin
  assert.ok(T.T1.retour.v < D.V_COLLECTEUR_MAX && T.T2.retour.v < D.V_COLLECTEUR_MAX);
  assert.ok(r.chuteMax <= 5 + 1e-6);
  proche(r.pertes, D.C_EAU * r.debitTotal * (60 - r.tRetourProduction), 1e-6);
  // Circuit le plus défavorisé : vanne nulle ; les autres boucles ont une vanne à régler
  assert.strictEqual(r.boucles.find(x => x.id === r.circuitDefavorise).dpVanne, 0);
  assert.ok(r.boucles.every(x => x.dpVanne >= 0));
  assert.deepStrictEqual(b.F2.circuit, ["T1", "T2", "T4", "T5"]);
  // L'antenne de 10 m dépasse les 8 m du § 4.3, son volume reste sous 3 litres
  assert.strictEqual(r.antennes.length, 1);
  proche(r.antennes[0].volume, Math.PI * 0.014 * 0.014 / 4 * 10 * 1000, 1e-12);
  assert.ok(codes(r).includes("l8") && !codes(r).includes("v3"));
});

test("arbre : erreurs et alertes de saisie", () => {
  const sans = arbre(); sans.noeuds = sans.noeuds.map(n => n.type === "boucle" ? Object.assign({}, n, { type: "noeud" }) : n);
  assert.ok(D.calculerReseau(sans).erreurs[0].startsWith("Aucune fin de boucle"));
  const def = arbre(); delete def.troncons[5].tube;
  assert.ok(codes(D.calculerReseau(def)).includes("tubedef"));
  const deux = arbre(); deux.noeuds.push({ id: "P2", type: "source" });
  assert.ok(D.calculerReseau(deux).erreurs.length);
  const imp = arbre(); imp.noeuds[4].retour = { tube: "28 × 1,0" };      // retour imposé plus gros que l'aller
  const ri = D.calculerReseau(imp);
  assert.strictEqual(ri.boucles.find(x => x.id === "F1").retour, "28 × 1,0");
  assert.ok(codes(ri).includes("retgros"));
});

test("sans maintien : 3 litres au plus de la production au puisage (art. 36)", () => {
  const r = D.calculerReseau({ mode: "sans", tDepart: 60, defaut: { mat: "cuivre" },
    noeuds: [{ id: "P", type: "source" }, { id: "N1", type: "noeud" }, { id: "N2", type: "noeud" }, { id: "N3", type: "noeud" }],
    troncons: [{ id: "T1", de: "P", vers: "N1", L: 6, tube: "22 × 1,0" }, { id: "T2", de: "N1", vers: "N2", L: 4, tube: "16 × 1,0" }, { id: "T3", de: "N1", vers: "N3", L: 1, tube: "14 × 1,0" }] });
  // N2 : 6 m de 22 x 1 (1,88 l) et 4 m de 16 x 1 (0,62 l) ; N3 : 1,88 + 0,11 l
  assert.strictEqual(r.antennes.length, 2);
  const a = Object.fromEntries(r.antennes.map(x => [x.fin, x]));
  proche(a.N2.volume, (Math.PI * 0.02 * 0.02 / 4 * 6 + Math.PI * 0.014 * 0.014 / 4 * 4) * 1000, 1e-12);
  assert.ok(!codes(r).includes("v3"));
  const long = D.calculerReseau({ mode: "sans", tDepart: 60, defaut: { mat: "cuivre" },
    noeuds: [{ id: "P", type: "source" }, { id: "N1", type: "noeud" }], troncons: [{ id: "T1", de: "P", vers: "N1", L: 12, tube: "22 × 1,0" }] });
  assert.ok(codes(long).includes("v3"));
});

test("traçage : pertes du réseau tracé, cuivre en amont du galvanisé", () => {
  const r = D.calculerReseau({ mode: "tracage", tDepart: 60, tMaintien: 55, defaut: { mat: "cuivre", isolant: { classe: 4 }, ta: 20 },
    noeuds: [{ id: "P", type: "source" }, { id: "N1", type: "noeud" }, { id: "N2", type: "noeud" }],
    troncons: [{ id: "T1", de: "P", vers: "N1", L: 30, tube: "28 × 1,0" }, { id: "T2", de: "N1", vers: "N2", L: 20, mat: "galva", tube: "DN 15" }] });
  proche(r.pertes, D.ulClasse(4, 28) * 30 * 35 + D.ulClasse(4, 21.3) * 20 * 35, 1e-9);
  assert.ok(codes(r).includes("cuamont"));
  assert.ok(!codes(r).includes("galva60"));
});

function casV24Entree() {
  return { tDepart: 60, dThetaCal: 5, usage: "logement",
    collecteur: [{ aller: { L: 0, mat: "cuivre", tube: "28 × 1,0", isolant: { classe: 4 } } }],
    boucles: [{ nom: "Boucle 1", aller: [{ L: 100, mat: "cuivre", tube: "28 × 1,0", isolant: { classe: 4 } }], retour: {} }] };
}

console.log(n + " tests passés");

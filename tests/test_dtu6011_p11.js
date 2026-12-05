// Tests du moteur de la distribution d'eau chaude : node tests/test_dtu6011_p11.js
const assert = require("assert");
const D = require("../src/dtu6011_p11.js");
const B = require("../src/dtu6011_p12.js");
let n = 0;
function test(nom, f) { f(); n++; console.log("ok -", nom); }
const proche = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ""} ${a} attendu ${b} (tolérance ${tol})`);

test("tableau 1 : débits et diamètres minimaux des appareils d'eau chaude", () => {
  const attendu = { evier: [0.20, 12], lavabo: [0.20, 10], lavemain: [0.10, 10], bidet: [0.20, 10], baignoire: [0.33, 13],
    douche: [0.20, 12], bac: [0.33, 13], lavelinge: [0.20, 10], lavevaisselle: [0.10, 10], poste12: [0.33, 12], poste34: [0.42, 13] };
  for (const [id, [q, dmin]] of Object.entries(attendu)) { assert.strictEqual(D.APP[id].q, q, id); assert.strictEqual(D.APP[id].dmin, dmin, id); }
  // WC et urinoirs, en eau froide seule, ne sont pas au catalogue de l'eau chaude
  for (const id of Object.keys(D.EAU_FROIDE_SEULE)) assert.ok(!D.APP[id], id);
});

test("§ 3.2.1.3 : perte de charge de l'eau chaude, et équivalence en mm et mCE/m", () => {
  proche(D.jEauChaude(1, 20), 5.65 / Math.pow(0.02, 1.276), 1e-9);
  // la même formule sert au bouclage (NF DTU 60.11 P1-2, § 5.5)
  for (const [v, di] of [[0.5, 14], [1.2, 20], [2, 32]]) proche(D.jEauChaude(v, di), B.jPa(v, di), 1e-9);
  // D en mm et J en mCE/m : coefficient 3,8 donné par le texte (arrondi)
  const k = D.jEauChaude(1, 1) * 1 / 9810;
  proche(k, 3.8, 0.1);
  assert.strictEqual(D.jEauChaude(0, 20), 0);
});

test("§ 3.2.2, figure 4 : coefficient de simultanéité", () => {
  proche(D.simultaneite(6), 0.8 / Math.sqrt(5), 1e-12);
  proche(D.simultaneite(101), 0.08, 1e-12);
  assert.strictEqual(D.simultaneite(1), 1);
  assert.strictEqual(D.simultaneite(2), 0.8);     // prolongée sous x = 5 (hypothèse signalée)
});

test("débit de calcul : somme du tableau 1, une seule machine, note 1 du § 3.2.2", () => {
  const a = D.debit({ lavabo: 10 });
  proche(a.q, 0.8 / 3 * 2.0, 1e-12);
  const b = D.debit({ lavelinge: 2, lavabo: 4 });
  proche(b.somme, 0.2 + 0.8, 1e-12);              // une machine comptée sur deux
  proche(b.y, 0.8 / Math.sqrt(5), 1e-12);         // les deux machines comptent dans le nombre d'appareils
  // Note 1 : lavabos et douches à plein débit, la simultanéité pour le reste
  const c = D.debit({ lavabo: 10, evier: 2 }, true);
  proche(c.q, 10 * 0.2 + 0.8 * 0.4, 1e-12);
});

test("note 3 du § 3.2.2 : une chambre d'hôpital compte son appareil le plus demandeur", () => {
  const g = { appareils: { baignoire: 1, lavabo: 1 }, chambre: true, nombre: 3 };
  const b = D.bilanAval([g]);
  assert.deepStrictEqual(b.compte, { baignoire: 3 });
});

function reseau() {
  // Production au sous-sol, colonne vers deux étages, un logement par étage
  return {
    parametres: { materiau: "cuivre", singulieres: 10, usage: "habitation", etages: [{ altitude: -3 }, { altitude: 0 }, { altitude: 3 }] },
    noeuds: [
      { id: "P", type: "source", etage: 0 }, { id: "N1", type: "noeud", etage: 0 }, { id: "N2", type: "noeud", etage: 1 }, { id: "N3", type: "noeud", etage: 2 },
      { id: "L1", type: "groupe", etage: 1, nom: "Logement 1", appareils: { evier: 1, lavabo: 1, douche: 1 }, logement: true },
      { id: "L2", type: "groupe", etage: 2, nom: "Logement 2", appareils: { evier: 1, lavabo: 2, baignoire: 1 }, nombre: 4, logement: true }
    ],
    troncons: [
      { id: "T1", de: "P", vers: "N1", longueur: 10 }, { id: "T2", de: "N1", vers: "N2", longueur: 3 },
      { id: "T3", de: "N2", vers: "N3", longueur: 3 }, { id: "T4", de: "N2", vers: "L1", longueur: 4 }, { id: "T5", de: "N3", vers: "L2", longueur: 4 }
    ]
  };
}

test("diamètres : figure 1 pour un logement, vitesse du § 3.1 sinon, jamais plus petit en remontant", () => {
  const r = D.calculer(reseau());
  assert.deepStrictEqual(r.erreurs, []);
  const T = r.troncons;
  // Logement 1 : coefficients 2,5 + 1,5 + 2 = 6, figure 1 : 15,8 mm, donc 18 x 1,0 (di 16)
  assert.ok(T.T4.individuel);
  proche(T.T4.diMin, 15.8, 1e-9);
  assert.strictEqual(T.T4.tube, "18 × 1,0");
  // Quatre logements 2 en aval de T5 : plus une installation individuelle, vitesse de 2 m/s
  assert.ok(!T.T5.individuel);
  assert.strictEqual(T.T5.emplacement, "distribution");
  // T3 change de niveau : colonne, 1,5 m/s au plus
  assert.strictEqual(T.T3.emplacement, "colonne");
  assert.ok(T.T3.v <= 1.5 + 1e-9);
  // Débit de T2 : 3 + 4 x 4 = 19 appareils
  proche(T.T2.x, 19, 0);
  proche(T.T2.q, D.simultaneite(19) * (0.6 + 4 * (0.2 + 0.4 + 0.33)), 1e-9);
  // en remontant vers la production, le diamètre ne diminue jamais
  for (const [amont, aval] of [["T1", "T2"], ["T2", "T3"], ["T2", "T4"], ["T3", "T5"]]) assert.ok(T[amont].di >= T[aval].di, amont + " < " + aval);
  // pertes de charge : formule de l'eau chaude et 10 % de singularités
  proche(T.T1.dp, D.jEauChaude(T.T1.v, T.T1.di) * 10 * 1.1, 1e-6);
});

test("pressions : depuis le départ de la production, contrôles du § 3.1", () => {
  const r0 = reseau();
  r0.parametres.distribution = { pression: 3, pressionStatique: 3.5 };
  const r = D.calculer(r0);
  const n = r.noeuds.L2;
  proche(n.p, 3 - (3 + 3) * 9810 / 1e5 - n.dp / 1e5, 1e-9);
  proche(n.pStat, 3.5 - 6 * 9810 / 1e5, 1e-9);
  assert.ok(r.critique && r.critique.etapes.length >= 3);
  // Pression nécessaire au départ : 3 m au puisage, 1 bar à l'entrée d'un logement
  proche(r.depart.pressionNecessaire, Math.max(...["L1", "L2"].map(id => r.noeuds[id].dp / 1e5 + r.noeuds[id].dz + 1)), 1e-9);
  r0.parametres.distribution.pression = 1.2;
  assert.ok(D.calculer(r0).alertes.some(a => a.code === "plogement"));
});

test("diamètre imposé : gardé, et contrôlé", () => {
  const r0 = reseau();
  r0.troncons[3].tube = "12 × 1,0";
  const r = D.calculer(r0);
  assert.strictEqual(r.troncons.T4.tube, "12 × 1,0");
  assert.ok(r.alertes.some(a => a.code === "dimin" && a.cible === "T4"));
});

test("hors habitation et bureaux : appliqué par extension et signalé ; note 1 d'office en enseignement", () => {
  const r0 = reseau();
  r0.parametres.usage = "enseignement";
  const r = D.calculer(r0);
  assert.ok(r.alertes.some(a => a.code === "domaine11"));
  assert.ok(r.depart.tous);
});

test("réseau sans appareils (bouclage seul) : rien de calculé", () => {
  const r = D.calculer({ parametres: {}, noeuds: [{ id: "P", type: "source" }, { id: "F", type: "groupe", seul: true }], troncons: [{ id: "T1", de: "P", vers: "F", longueur: 5 }] });
  assert.ok(!r.avecAppareils);
  assert.deepStrictEqual(r.troncons, {});
});

test("reprise d'un réseau d'eau froide : appareils d'eau froide seule retirés", () => {
  const ef = {
    projet: "Essai : eau froide (PRO)",
    parametres: { materiau: "cuivre", etages: [{ nom: "RDC", altitude: 0 }, { nom: "R+1", altitude: 3 }] },
    noeuds: [
      { id: "C", type: "source", nom: "Compteur" }, { id: "A", type: "noeud", etage: 0 }, { id: "B", type: "noeud", etage: 1 },
      { id: "G1", type: "groupe", etage: 1, appareils: { wc: 1, lavabo: 1, lavevaisselle: 1 } },
      { id: "G2", type: "groupe", etage: 1, appareils: { wc: 1 }, seul: true },
      { id: "G3", type: "groupe", etage: 0, appareils: { lavelinge: 2 } }
    ],
    troncons: [{ id: "T1", de: "C", vers: "A", longueur: 2 }, { id: "T2", de: "A", vers: "B", longueur: 3 }, { id: "T3", de: "B", vers: "G1", longueur: 2 },
      { id: "T4", de: "A", vers: "G2", longueur: 5 }, { id: "T5", de: "A", vers: "G3", longueur: 1 }]
  };
  const x = D.repriseEauFroide(ef);
  const ids = x.reseau.noeuds.map(m => m.id);
  assert.deepStrictEqual(ids, ["C", "A", "B", "G1"]);
  assert.deepStrictEqual(x.reseau.noeuds.find(m => m.id === "G1").appareils, { lavabo: 1 });
  assert.deepStrictEqual(x.reseau.troncons.map(t => t.id), ["T1", "T2", "T3"]);
  assert.deepStrictEqual(x.retires, { wc: 2, lavevaisselle: 1, lavelinge: 2 });
  assert.strictEqual(x.reseau.projet, "Essai : eau chaude sanitaire (PRO)");
  // Le fichier lu n'est pas modifié
  assert.deepStrictEqual(ef.noeuds[3].appareils, { wc: 1, lavabo: 1, lavevaisselle: 1 });
  // Une machine cochée est reprise en eau chaude
  const y = D.repriseEauFroide(ef, { lavelinge: true });
  assert.ok(y.reseau.noeuds.some(m => m.id === "G3"));
});

test("bouclage : une fin de boucle sur un nœud qui alimente encore des appareils", () => {
  const e = { mode: "boucle", tDepart: 60, dThetaCal: 5, defaut: { mat: "cuivre", isolant: { classe: 4 }, ta: 20 },
    noeuds: [{ id: "P", type: "source" }, { id: "N1", type: "noeud" }, { id: "F", type: "boucle", nom: "Colonne" }, { id: "G1", type: "noeud" }, { id: "G2", type: "noeud" }],
    troncons: [{ id: "T1", de: "P", vers: "N1", L: 10, tube: "28 × 1,0" }, { id: "T2", de: "N1", vers: "F", L: 6, tube: "22 × 1,0" },
      { id: "T3", de: "N1", vers: "G1", L: 3, tube: "16 × 1,0" }, { id: "T4", de: "F", vers: "G2", L: 2, tube: "16 × 1,0" }] };
  const r = B.calculerReseau(e);
  assert.deepStrictEqual(r.erreurs, []);
  assert.strictEqual(r.boucles.length, 1);
  assert.strictEqual(r.troncons.T4.role, "antenne");
  assert.strictEqual(r.troncons.T2.role, "boucle");
  assert.ok(r.antennes.some(a => a.depuis === "F" && a.fin === "G2"));
  // Une fin de boucle en amont d'une autre fin de boucle reste refusée
  e.noeuds[4].type = "boucle";
  assert.ok(B.calculerReseau(e).erreurs.some(x => /autre boucle/.test(x)));
});

console.log(n + " tests passés");

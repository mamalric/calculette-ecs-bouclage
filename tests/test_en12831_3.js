// Tests du moteur de production : node tests/test_en12831_3.js
const assert = require("assert");
const E = require("../src/en12831_3.js");
let n = 0;
function test(nom, f) { f(); n++; console.log("ok -", nom); }
const proche = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ""} ${a} attendu ${b} (tolérance ${tol})`);

test("profils des tableaux B.1 et B.2 : sommes à 100 % aux arrondis près", () => {
  for (const [id, p] of Object.entries(E.PROFILS)) {
    assert.strictEqual(p.x.length, 24, id);
    proche(p.x.reduce((a, b) => a + b, 0), 100, 0.4, id);
  }
});

test("logements, formules B.1 à B.5", () => {
  // Collectif de 70 m² : nP,eq,max = 0,035 x 70 = 2,45 ; nP,eq = 1,75 + 0,3 x 0,70 = 1,96 ; min(40,71 ; 3,26 x 70 / 1,96)
  const r = E.besoinLogement(70, true);
  proche(r.nMax, 2.45, 1e-9);
  proche(r.nEq, 1.96, 1e-9);
  proche(r.litresParPersonne, 40.71, 1e-9);
  // Bornes continues des formules par morceaux
  proche(E.personnesEqMax(10, true), 1, 1e-9);
  proche(E.personnesEqMax(50, true), 1.75, 1e-9);
  proche(E.personnesEqMax(30, false), 1, 1e-9);
  proche(E.personnesEqMax(70, false), 1.75, 1e-9);
  // Petit logement : le plafond y.Ah/nP,eq joue
  const s = E.besoinLogement(20, true);
  proche(s.litresParPersonne, Math.min(40.71, 3.26 * 20 / s.nEq), 1e-9);
});

test("pertes en veille, tableau B.8", () => {
  proche(E.pertesVeilleDefaut(400), 2.20, 1e-9);
  proche(E.pertesVeilleDefaut(450), 2.33, 1e-9);
  proche(E.pertesVeilleDefaut(400, 4), 2.40, 1e-9);
  proche(E.pertesVeilleDefaut(2000), 4.92, 1e-9);
  assert.strictEqual(E.pertesVeilleDefaut(2500), null);
  proche(E.pertesVeilleDepuisS(100), 2.4, 1e-9);           // formule (7)
});

test("facteur de charge, tableau B.7", () => {
  assert.strictEqual(E.facteurCharge("charge"), 1.0);
  assert.strictEqual(E.facteurCharge("melange", "vertical", 1000), 0.96);
  assert.strictEqual(E.facteurCharge("melange", "horizontal", 300), 0.94);
  assert.strictEqual(E.facteurCharge("melange", "horizontal", 500), 0.90);
});

test("production sans stockage, formules B.6 et 18", () => {
  proche(E.debitConception(1, "logement"), 1.48 - 0.94, 1e-9);
  proche(E.puissanceDirecte(0.54, 42, 10), 0.54 * 4.2 * 32, 1e-9);
});

// Exemple du FD CEN/TR 12831-4 (octobre 2019), § 7 : 400 l, 60 °C, fD = 0,9, sonde à mi-hauteur,
// générateur de 5 kW, pertes en veille 3 kWh/j, distribution 7 W/m sur 50 m, 1 200 l/j à 45 °C,
// eau froide 10 °C, cw = 4,19 ; Qsto,start = 50 %. Tableau 1 : courbe de fourniture heure par heure.
const TR_XH = [1.8, 0.8, 0.5, 0.3, 0.4, 0.7, 3.1, 6.1, 8.3, 5.9, 5.0, 5.0, 5.7, 6.0, 4.7, 4.1, 3.8, 4.7, 5.7, 6.6, 6.5, 6.1, 5.0, 3.2];
const TR_FOURNITURE = [12.500, 17.025, 21.550, 22.158, 21.683, 21.208, 20.733, 20.258, 19.783, 23.475, 28.000, 32.525,
  37.050, 41.575, 46.100, 48.542, 48.067, 47.592, 47.117, 47.642, 52.167, 56.692, 61.217, 65.742];
function exempleTR(delai) {
  const besoinJour = E.energieVolume(1200, 45, 10, 4.19);
  const besoins = E.courbeBesoins(besoinJour, TR_XH);
  return { besoinJour, r: E.simuler({ besoins, type: "charge", volume: 400, tStockMax: 60, tFroide: 10, tPuisage: 45,
    fl: 0.9, hRel: 0.5, puissance: 5, pertesStockageJour: 3, pertesDistribution: 7 * 50 / 1000, delai, cw: 4.19 }) };
}

test("exemple du FD CEN/TR 12831-4 : capacités et besoin journalier", () => {
  const { besoinJour, r } = exempleTR(30);
  proche(besoinJour, 48.883, 0.001);                        // Qw,b du tableau 1
  proche(r.qMax, 21, 0.06);                                 // Qsto,max = 21 kWh (20,95 avant arrondi)
  proche(r.qOn, 10.5, 0.03);                                // Qsto,on = 10,5 kWh
});

test("exemple du FD CEN/TR 12831-4 : courbe de fourniture heure par heure", () => {
  // Le tableau 1 est retrouvé à moins d'une minute de chauffe près (5 kW x 1 min = 0,083 kWh)
  // avec un délai de 30 min. Le délai de 70 min annoncé dans les données de l'exemple ne le
  // reproduit pas : écarts de plusieurs kWh. Voir docs/cadre-normatif.md.
  const { r } = exempleTR(30);
  for (let h = 0; h < 24; h++) proche(r.fourniture[h * 60 + 59], TR_FOURNITURE[h], 0.09, "heure " + (h + 1));
  assert.ok(r.assure);
  const r70 = exempleTR(70).r;
  const ecart = Math.max(...TR_FOURNITURE.map((v, h) => Math.abs(r70.fourniture[h * 60 + 59] - v)));
  assert.ok(ecart > 1, "avec 70 min l'écart devrait dépasser 1 kWh, il vaut " + ecart);
});

test("dimensionnement : la puissance baisse quand le volume augmente", () => {
  const besoins = E.courbeBesoins(E.energieVolume(5000, 42, 10), "logementCollectif");
  const base = { besoins, type: "charge", tStockMax: 60, tFroide: 10, tPuisage: 42, fl: 1, hRel: 0.5,
    qsbAuto: true, tAmbiante: 20, pertesDistribution: 2, delai: 6 };
  const c = E.couples(base, [500, 1000, 2000]);
  for (const x of c) assert.ok(x.puissance > 0, "puissance trouvée pour " + x.volume);
  assert.ok(c[0].puissance >= c[1].puissance && c[1].puissance >= c[2].puissance, JSON.stringify(c));
  // La puissance trouvée assure l'alimentation, 0,1 kW de moins ne l'assure plus
  const p = Object.assign({}, base, { volume: 1000, qsb: E.pertesVeilleDefaut(1000) });
  const phi = E.puissanceMinimale(p);
  assert.ok(E.simuler(Object.assign({}, p, { puissance: phi })).assure);
  assert.ok(!E.simuler(Object.assign({}, p, { puissance: phi - 0.1 })).assure);
  // Plancher : la journée entière doit être produite, pertes comprises
  assert.ok(phi * 24 >= besoins.total + E.pertesJour(p) - 1e-9);
  // Un grand réservoir ne fait pas descendre sous ce plancher (il se viderait de jour en jour)
  const g = c[2];
  assert.ok(g.puissance * 24 >= besoins.total + E.pertesJour(Object.assign({}, base, { volume: 2000, qsb: g.qsb })) - 1e-9, JSON.stringify(g));
});

test("une puissance sous la moyenne vide le réservoir dès la deuxième journée", () => {
  const besoins = E.courbeBesoins(100, "logementCollectif");
  // 3,5 kW x 24 h = 84 kWh pour 100 kWh de besoins : 16 kWh de déficit par jour
  const p = { besoins, type: "charge", volume: 1000, tStockMax: 60, tFroide: 10, tPuisage: 42, fl: 1, hRel: 0.5, puissance: 3.5 };
  assert.ok(E.simuler(Object.assign({}, p, { jours: 1 })).assure);      // une journée passe sur le stock
  assert.ok(!E.simuler(Object.assign({}, p, { jours: 2 })).assure);     // pas deux
  assert.ok(E.puissanceMinimale(p) >= 100 / 24 - 1e-9);
});

test("stockage mélangé : plus exigeant qu'un stockage à charge de même volume", () => {
  const besoins = E.courbeBesoins(E.energieVolume(3000, 42, 10), "hopital");
  const commun = { besoins, volume: 1000, tStockMax: 60, tFroide: 10, tPuisage: 42, hRel: 0.5, qsb: 3.48, tAmbiante: 20, delai: 6 };
  const pc = E.puissanceMinimale(Object.assign({ type: "charge", fl: 1 }, commun));
  const pm = E.puissanceMinimale(Object.assign({ type: "melange", fl: 0.96, tCharge: 75 }, commun));
  assert.ok(pm == null || pm > pc, `mélangé ${pm} contre charge ${pc}`);
  proche(E.capaciteMin(1000, 42, 10, 0.96, 0.5), 1000 * 4.2 * 0.75 * 32 * 0.96 / 3600, 1e-9);   // formule (5)
});

test("stockage mélangé : la puissance minimale est la première qui convient, et toute puissance au-dessus convient", () => {
  // 48,3 kWh/j de logements collectifs, 500 l mélangé, 929 W de pertes du bouclage : cas où une
  // dichotomie seule s'arrêtait vers 12,8 kW alors que 6,5 kW suffisaient déjà.
  const besoins = E.courbeBesoins(48.3334, "logementCollectif");
  const p = { besoins, type: "melange", volume: 500, tStockMax: 60, tFroide: 10, tPuisage: 42, fl: 0.96, hRel: 0.5,
    tCharge: 70, qsb: 2.46, tAmbiante: 20, pertesDistribution: 0.929, delai: 6 };
  const phi = E.puissanceMinimale(p);
  assert.ok(phi < 7, `minimale ${phi}`);
  for (let x = phi; x <= 40; x += 0.1) assert.ok(E.simuler(Object.assign({}, p, { puissance: x, puissanceEchangeur: x, jours: 2 })).assure, `échec à ${x.toFixed(1)} kW`);
  assert.ok(!E.simuler(Object.assign({}, p, { puissance: phi - 0.1, puissanceEchangeur: phi - 0.1, jours: 2 })).assure);
});

test("valeurs initiales B.3.5", () => {
  const besoins = E.courbeBesoins(24, Array(24).fill(1));    // besoin uniforme : 1 kW, aucun stockage
  const v = E.valeursInitiales(besoins);
  proche(v.puissance, 1, 1e-9);
  proche(v.energieStockage, 0, 1e-6);
});

console.log(n + " tests passés");

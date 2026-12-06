// Tests des options des guides ADEME/COSTIC (non normatives) : node tests/test_costic.js
const assert = require("assert");
const C = require("../src/costic.js");
const P = require("../src/production.js");
const M = require("../src/modele_ecs.js");
const IA = require("../src/api_ia.js");
let n = 0;
function test(nom, f) { f(); n++; console.log("ok -", nom); }
const proche = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ""} ${a} attendu ${b} (tolérance ${tol})`);
const par = M.parametresDefaut();
const production = x => Object.assign(P.defaut(), x);

test("données : profils de 24 heures à 100 %, fourchettes et logements standards des guides", () => {
  for (const [id, p] of Object.entries(C.PROFILS)) {
    assert.strictEqual(p.x.length, 24, id);
    proche(p.x.reduce((a, b) => a + b, 0), 100, 0.5, id);
    assert.match(p.source, /^guide (habitat|tertiaire), fig\. \d+/, id);
  }
  for (const b of C.BESOINS) {
    assert.ok(b.defaut > 0 && /guide (habitat|tertiaire)/.test(b.source), b.id);
    if (b.min != null) assert.ok(b.min <= b.defaut && b.defaut <= b.max, b.id);
  }
  // Guide habitat, fig. 13 et 29 ; guide tertiaire, fig. 144
  assert.strictEqual(C.besoin("log-T3-social").ns, 1);
  assert.strictEqual(C.besoin("log-T6-prive").ns, 1.4);
  assert.strictEqual(C.besoin("log-T1").ns, 0.6);
  assert.deepStrictEqual([C.besoin("ehpad-sp-ecs").min, C.besoin("ehpad-sp-ecs").max, C.besoin("ehpad-sp-ecs").pointe.k], [40, 95, 2.5]);
  assert.deepStrictEqual([C.besoin("hotel-3").defaut, C.besoin("hotel-3").et, C.besoin("hotel-3").pointe.k], [78, 21, 3]);
  assert.strictEqual(C.besoin("hopital").pointe.k, 4.5);
  assert.strictEqual(C.besoin("creche").pointe, null);
});

test("logements : 125 l à 40 °C par logement standard, portés au jour de pointe", () => {
  // 30 T3 et 10 T4 du parc social : 30 x 1,0 + 10 x 1,4 = 44 logements standards ; 44 x 125 x 2 = 11 000 l à 40 °C
  const r = P.calculer(production({ postes: [{ cle: "cos:log-T3-social", n: 30 }, { cle: "cos:log-T4-social", n: 10 }] }), null, par);
  proche(r.postes[0].litres + r.postes[1].litres, 11000, 1e-9);
  proche(r.besoinJour, 11000 * 4.2 * (40 - 10) / 3600, 1e-9, "formule 19, eau froide à 10 °C");
  assert.strictEqual(r.nsCostic, 44);
  assert.strictEqual(r.nLogCostic, 40);
  assert.ok(r.alertes.some(a => /guides COSTIC, non normatifs/.test(a.texte) && /p\. 6/.test(a.source)));
});

test("tertiaire : valeur et coefficient saisis, fourchette contrôlée, jour de pointe à fixer s'il manque", () => {
  const r = P.calculer(production({ postes: [{ cle: "cos:ehpad-sp-ecs", n: 80, lpp: 100, pointe: 2 }, { cle: "cos:creche", n: 20 }] }), null, par);
  proche(r.postes[0].litres, 80 * 100 * 2, 1e-9);
  proche(r.postes[1].litres, 20 * 22.5 * 1, 1e-9, "milieu de la fourchette 5 à 40, coefficient 1");
  assert.ok(r.alertes.some(a => /hors de la fourchette du guide \(40 à 95 l\)/.test(a.texte)));
  assert.ok(r.alertes.some(a => /Crèche.*pas de jour de pointe/.test(a.texte)));
});

test("volumes de pointe du logement collectif : formules et domaines de la fig. 30", () => {
  const p = C.pointesHabitat(30, 25);
  proche(p[0].litres, 61 * Math.pow(30, 0.503), 1e-9);
  proche(p[1].litres, 83 * Math.pow(25, 0.708), 1e-9);
  proche(p[8].litres, 294 * Math.pow(25, 0.762), 1e-9);
  assert.deepStrictEqual(p.map(x => x.valide), [true, true, true, true, true, true, true, true, true]);
  const q = C.pointesHabitat(10, 15);
  assert.deepStrictEqual(q.map(x => x.valide), [false, true, false, false, false, false, false, false, false]);
});

test("contrôle des pointes : couvert avec un gros stockage, signalé sinon, sans objet sans stockage", () => {
  const postes = [{ cle: "cos:log-T3-social", n: 30 }, { cle: "cos:log-T4-social", n: 10 }];
  const petit = P.calculer(production({ postes, profil: "cos:habitatDimanche", volume: 1500 }), null, par);
  assert.ok(petit.sim && petit.sim.assure, "la méthode de la NF EN 12831-3 est satisfaite");
  assert.ok(petit.pointesCostic.some(x => x.valide && !x.couvert));
  assert.ok(petit.alertes.some(a => /Pointes du guide COSTIC non couvertes/.test(a.texte) && a.source === "guide habitat, fig. 30"));
  const gros = P.calculer(production({ postes, profil: "cos:habitatDimanche", volume: 5000, puissance: 60, qsbMode: "fabricant", qsb: 3 }), null, par);
  assert.ok(gros.pointesCostic.every(x => !x.valide || x.couvert));
  assert.ok(!gros.alertes.some(a => /non couvertes/.test(a.texte)));
  // Disponible sur 8 h : stockage plein moins la capacité minimale, plus le générateur après son délai
  const x8 = gros.pointesCostic[8];
  proche(x8.dispo, gros.retenu.qMax - gros.sim.qMin + 60 * (8 - gros.delai / 60), 1e-9);
  const inst = P.calculer(production({ postes, type: "instantanee" }), null, par);
  assert.ok(inst.alertes.some(a => /ne conviennent pas à une production sans stockage/.test(a.texte)));
});

test("profils COSTIC : repris tels quels, signalés, dans les hypothèses de la note", () => {
  const r = P.calculer(production({ postes: [{ cle: "cos:hotel-3", n: 100 }], profil: "cos:hotel3" }), null, par);
  assert.deepStrictEqual(r.profilX, C.PROFILS.hotel3.x);
  assert.ok(r.alertes.some(a => /relevé sur un seul site/.test(a.texte) && /fig\. 75/.test(a.source)));
  const h = P.hypotheses(r, production({ postes: [{ cle: "cos:hotel-3", n: 100 }], profil: "cos:hotel3" }));
  assert.ok(h.some(l => /coefficient du jour de pointe/.test(l)) && h.some(l => /fig\. 75/.test(l)));
});

test("estimation rapide du bouclage : Ul de la classe, majoration, architecture", () => {
  // (0,202 x 100 + 0,184 x 100) x (60 - 20) x 1,1 : classe 4, De 28 et De 16 (NF EN 12828+A1, tableau C.2)
  const e = C.estimationBouclage({ la: 100, dea: 28, lr: 100, der: 16, classe: 4, tEau: 60, ta: 20, majoration: 0.1 });
  proche(e.ulA, 1.5 * 0.028 + 0.16, 1e-12);
  proche(e.total, (0.202 + 0.184) * 100 * 40 * 1.1, 1e-9);
  const u = C.estimationBouclage({ la: 100, dea: 28, lr: 100, der: 16, classe: 4, tEau: 60, ta: 20, majoration: 0.1, architecture: "uInverse" });
  proche(u.total, e.total * 0.84, 1e-9);
  assert.ok(C.estimationBouclage({ dea: 28 }).erreurs.some(x => /longueur de l'aller/.test(x)));
  // Dans la production : départ et pertes singulières des hypothèses, mode boucle seulement
  const pr = production({ postes: [{ cle: "cos:hotel-3", n: 50 }], distMode: "estimation", estLa: 100, estDea: 28, estLr: 100, estDer: 16, estClasse: 4, estTa: 20 });
  const r = P.calculer(pr, null, par);
  proche(r.dist.w, e.total, 1e-9);
  assert.ok(r.alertes.some(a => /estimées en avant-projet/.test(a.texte)));
  assert.strictEqual(P.calculer(pr, null, Object.assign({}, par, { mode: "tracage" })).dist.w, 0);
});

test("pilotage par une IA : clés et profils au catalogue, champs reconnus, résumé des pointes", () => {
  const cat = IA.catalogue();
  assert.ok(cat.postes.some(g => g.cles.some(c => c.cle === "cos:log-T3-social")));
  assert.ok(cat.profils.some(p => p.cle === "cos:habitatDimanche") && cat.profils.some(p => p.cle === "logementCollectif"));
  assert.ok(cat.architectures_bouclage.some(a => a.id === "uInverse"));
  const ex = IA.exemple();
  ex.production = Object.assign(ex.production, { postes: [{ cle: "cos:log-T3-social", n: 30 }], profil: "cos:habitatDimanche", distMode: "estimation", estLa: 120, estLr: 120 });
  const { resume } = IA.calculer(ex);
  assert.deepStrictEqual(resume.erreurs, []);
  assert.ok(resume.production.pointes_costic_non_normatif.length === 9);
  assert.match(resume.production.pertes_distribution, /estimation rapide/);
});

console.log(n + " tests passés");

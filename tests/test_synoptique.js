// Tests de la disposition automatique du synoptique : node tests/test_synoptique.js
// disposer() place un réseau reçu sans coordonnées (pilotage par une IA, reprise d'un réseau
// d'Eau froide). Rien ne doit se recouper : le trait commun d'un nœud est une chaîne de coudes reliés
// par des tronçons de longueur nulle, sans trait posé sur un autre.
const assert = require("assert");
const { Synoptique } = require("../src/synoptique.js");
let n = 0;
function test(nom, f) { f(); n++; console.log("ok -", nom); }

function disposer(res) {
  const s = Object.create(Synoptique.prototype);
  s.o = { reseau: () => res };
  return { s, coudes: s.disposer() };
}
// Tous les conflits que le synoptique signalerait en rouge
function conflits(s, res) {
  const tout = new Set();
  for (const t of res.troncons) tout.add("T:" + t.id);
  for (const x of res.noeuds) tout.add("N:" + x.id);
  return s.conflits(null, tout).map(c => c.ids.join(" / ") + " : " + c.texte);
}
const copie = r => JSON.parse(JSON.stringify(r));
// Structure conservée : chaque tronçon d'origine dessert le même nœud avec la même longueur, et
// part de son nœud d'origine ou d'un coude que relie à lui une suite de tronçons de longueur nulle.
function structureConservee(avant, apres) {
  const T = Object.fromEntries(apres.troncons.map(t => [t.id, t]));
  const amont = id => apres.troncons.find(t => t.vers === id);
  for (const t0 of avant.troncons) {
    const t = T[t0.id];
    assert.ok(t, t0.id + " présent");
    assert.strictEqual(t.vers, t0.vers, t0.id + " dessert le même nœud");
    assert.strictEqual(t.longueur, t0.longueur, t0.id + " garde sa longueur");
    let de = t.de;
    for (let c = amont(de); de !== t0.de && c && c.coude && c.longueur === 0; c = amont(de)) de = c.de;
    assert.strictEqual(de, t0.de, t0.id + " part de " + t0.de + " ou d'un coude qui en dépend");
  }
  assert.strictEqual(apres.troncons.length - avant.troncons.length, apres.noeuds.length - avant.noeuds.length, "un tronçon par coude ajouté");
  const ids = new Set(avant.troncons.map(t => t.id));
  for (const t of apres.troncons) if (!ids.has(t.id)) assert.ok(t.coude && t.longueur === 0, t.id + " ajouté : coude de longueur nulle");
}
// Nœud dont deux fils traversent son niveau (leur sous-arbre monte au-dessus et descend en
// dessous) : avec des bandes de niveau et des colonnes droites, le trait commun recoupe forcément
// la branche de l'un d'eux, qui va du haut au bas de la bande
function deuxTraversees(res) {
  const F = {}, N = Object.fromEntries(res.noeuds.map(x => [x.id, x])), H = {}, B = {};
  for (const x of res.noeuds) F[x.id] = [];
  for (const t of res.troncons) F[t.de].push(N[t.vers]);
  const et = x => { let h = x.etage, b = h; for (const m of F[x.id]) { et(m); h = Math.max(h, H[m.id]); b = Math.min(b, B[m.id]); } H[x.id] = h; B[x.id] = b; };
  et(res.noeuds[0]);
  const trav = (m, L) => m.etage > L ? B[m.id] < L : m.etage < L ? H[m.id] > L : H[m.id] > L && B[m.id] < L;
  return res.noeuds.some(x => F[x.id].filter(m => trav(m, x.etage)).length >= 2);
}
// Réseau construit nœud par nœud : N(id, niveau, type, nom), L(de, vers)
function construit(f, nbNiv = 5) {
  const noeuds = [], troncons = [];
  let k = 0;
  const N = (id, etage, type = "noeud", nom = "") => { noeuds.push({ id, type, nom, etage, ...(type === "groupe" ? { appareils: { lavabo: 1, douche: 1 } } : {}) }); return id; };
  const L = (de, vers) => troncons.push({ id: "T" + (++k), de, vers, longueur: 2 + (k % 5) });
  f(N, L);
  return { parametres: { etages: Array.from({ length: nbNiv }, (_, i) => ({ nom: "N" + i, altitude: 3 * i })) }, noeuds, troncons };
}

/* Cas du défaut constaté le 2026-12-05 (réseau d'eau froide d'un château réhabilité, repris dans
   la calculette ECS) : un départ général dessert, au même niveau, plusieurs pieds de colonne qui
   montent chacun sur plusieurs étages, où ils se ramifient en circulations et en groupes. Les
   colonnes et les tuiles des étages se chevauchaient (31 éléments signalés). */
function chateau() {
  const etages = ["Sous-sol", "RDC", "R+1", "R+2", "R+3"].map((nom, i) => ({ nom, altitude: 3 * i }));
  const noeuds = [{ id: "S", type: "source", nom: "Production", etage: 0 }, { id: "D", type: "noeud", nom: "Départ général en plafond du sous-sol", etage: 0 }];
  const troncons = [];
  let k = 0;
  const lien = (de, vers) => troncons.push({ id: "T" + (++k), de, vers, longueur: 2 + (k % 7) });
  const noeud = (id, etage, nom = "") => { noeuds.push({ id, type: "noeud", nom, etage }); return id; };
  const groupe = (id, etage, extra = {}) => { noeuds.push(Object.assign({ id, type: "groupe", nom: "Groupe " + id, etage, appareils: { lavabo: 1, douche: 1 } }, extra)); return id; };
  lien("S", "D");
  lien("D", groupe("Gcuisine", 1));
  for (const col of ["O", "E", "C"]) {
    const pied = noeud(col + "0", 0, "Pied de colonne " + col);
    lien("D", pied);
    let bas = pied;
    for (let e = 1; e <= (col === "C" ? 4 : 3); e++) {
      const haut = noeud(col + e, e);
      lien(bas, haut);
      if (e === 1) { lien(pied, groupe(col + "bar", 1)); lien(haut, groupe(col + "a1", 1)); lien(haut, groupe(col + "b1", 1)); }
      if (e === 2) {
        const circ = noeud(col + "circ", 2, "Circulation " + col);
        lien(haut, circ); lien(haut, groupe(col + "sdb", 2));
        const entree = noeud(col + "ent", 2, "Entrée chambre " + col);
        lien(circ, entree); lien(entree, groupe(col + "wc", 2)); lien(entree, groupe(col + "sdb2", 2, { seul: true }));
        lien(circ, groupe(col + "ch", 2));
      }
      if (e === 3 && col !== "C") {
        const rangee = noeud(col + "rang", 3, "Rangée " + col);
        lien(haut, rangee);
        for (let g = 1; g <= (col === "O" ? 4 : 5); g++) lien(rangee, groupe(col + "d" + g, 3));
      }
      if (e === 3 && col === "C") lien(haut, groupe("Clinge", 3, { seul: true }));
      if (e === 4) lien(haut, groupe("Csuite", 4));
      bas = haut;
    }
  }
  return { parametres: { etages }, noeuds, troncons };
}

test("cas du défaut : plusieurs colonnes montantes au même niveau, rien ne se recoupe", () => {
  const avant = chateau(), res = copie(avant);
  const { s } = disposer(res);
  assert.deepStrictEqual(conflits(s, res), []);
  for (const x of res.noeuds) assert.ok(Number.isFinite(x.x) && Number.isFinite(x.y) && x.x % 10 === 0, x.id + " sur la grille");
  structureConservee(avant, res);
  assert.strictEqual(res.trace, Synoptique.VERSION_TRACE);
});

test("cas du défaut : une colonne montante reste droite, à l'aplomb de son pied", () => {
  const res = copie(chateau());
  disposer(res);
  const N = id => res.noeuds.find(x => x.id === id);
  for (const col of ["O", "E", "C"]) for (let e = 1; e <= (col === "C" ? 4 : 3); e++) assert.strictEqual(N(col + e).x, N(col + "0").x, col + e);
});

test("trois bouts de ligne autour d'un point d'alimentation : à gauche, au-dessus (son nom est dessous), puis à droite, sans coude", () => {
  const avant = { parametres: { etages: [{ nom: "RDC", altitude: 0 }] }, noeuds: [{ id: "S", type: "source", nom: "Compteur du pavillon (local ménage)", etage: 0 }, ...[1, 2, 3].map(i => ({ id: "G" + i, type: "groupe", nom: "G" + i, etage: 0 }))], troncons: [1, 2, 3].map(i => ({ id: "T" + i, de: "S", vers: "G" + i, longueur: 3 })) };
  const res = copie(avant), { s, coudes } = disposer(res);
  assert.strictEqual(coudes, 0);
  assert.deepStrictEqual(conflits(s, res), []);
  const N = id => res.noeuds.find(x => x.id === id), S = N("S");
  assert.ok(N("G1").x < S.x && N("G1").y === S.y, "à gauche");
  assert.ok(N("G2").x === S.x && N("G2").y < S.y, "au-dessus");
  assert.ok(N("G3").x > S.x && N("G3").y === S.y, "à droite, sur le trait");
});

test("trait commun d'un nœud à cinq fils : une chaîne de coudes, aucun tronçon posé sur un autre", () => {
  const avant = construit((N, L) => { N("S", 0, "source", "Production"); for (let i = 1; i <= 5; i++) L("S", N("G" + i, 0, "groupe", "G" + i)); });
  const res = copie(avant), { s } = disposer(res);
  assert.deepStrictEqual(conflits(s, res), []);
  structureConservee(avant, res);
  const ajoutes = res.troncons.filter(t => t.coude);
  assert.ok(ajoutes.length >= 1 && ajoutes.some(t => t.de !== "S"), "au moins un coude part d'un autre coude");
});

test("branches qui reviennent sur un niveau déjà occupé (production au RDC, distribution en sous-sol ou en combles, tés qui montent et descendent) : rien ne se recoupe", () => {
  const cas = [
    construit((N, L) => {
      N("S", 1, "source", "Production"); L("S", N("R", 1, "noeud", "Couloir RDC")); for (let i = 1; i <= 3; i++) L("R", N("Gr" + i, 1, "groupe", "Local " + i));
      L("S", N("D", 0, "noeud", "Distribution en sous-sol"));
      for (const c of ["A", "B", "C"]) { L("D", N(c + "0", 0, "noeud", "Pied " + c)); let b = c + "0"; for (let e = 1; e <= 3; e++) { L(b, N(c + e, e)); L(c + e, N(c + "g" + e, e, "groupe", "G" + c + e)); if (e < 3) L(c + e, N(c + "h" + e, e, "groupe", "H" + c + e)); b = c + e; } }
    }),
    construit((N, L) => {
      N("S", 1, "source", "Production"); L("S", N("D", 4, "noeud", "Distribution en combles")); L("S", N("Gc", 1, "groupe", "Chaufferie"));
      for (const c of ["A", "B", "C"]) { L("D", N(c + "4", 4, "noeud", "Tête " + c)); let h = c + "4"; for (let e = 3; e >= 0; e--) { L(h, N(c + e, e)); L(c + e, N(c + "g" + e, e, "groupe", "G" + c + e)); if (e % 2) L(c + e, N(c + "h" + e, e, "groupe", "H" + c + e)); h = c + e; } }
    }),
    construit((N, L) => {
      N("S", 1, "source", "Compteur"); let p = "S";
      for (const c of ["A", "B", "C", "D"]) { L(p, N(c, 1, "noeud", "Té " + c)); L(c, N(c + "h", 2)); L(c + "h", N(c + "gh", 2, "groupe", "Haut " + c)); L(c, N(c + "b", 0)); L(c + "b", N(c + "gb", 0, "groupe", "Bas " + c)); p = c; }
    }, 3)
  ];
  for (const [i, avant] of cas.entries()) {
    const res = copie(avant), { s } = disposer(res);
    assert.deepStrictEqual(conflits(s, res), [], "cas " + (i + 1));
    structureConservee(avant, res);
  }
});

test("la disposition ne change pas le calcul : distribution et bouclage identiques sur les tronçons d'origine", () => {
  const IA = require("../src/api_ia.js"), ex = IA.exemple();
  const avant = chateau();
  for (const id of ["O3", "Erang", "C4"]) avant.noeuds.find(x => x.id === id).finBoucle = true;
  const projet = r => Object.assign({}, ex, { parametres: Object.assign({}, ex.parametres, { etages: r.parametres.etages }), noeuds: r.noeuds, troncons: r.troncons });
  const res = copie(avant);
  disposer(res);
  const a = IA.calculer(projet(copie(avant))).resultat, b = IA.calculer(projet(res)).resultat;
  const proche = (x, y, quoi) => assert.ok(Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(x)), quoi + " : " + x + " / " + y);
  for (const t of avant.troncons) for (const k of ["q", "di", "v", "j", "dp"]) if (a.distribution.troncons[t.id][k] != null) proche(a.distribution.troncons[t.id][k], b.distribution.troncons[t.id][k], t.id + "." + k);
  proche(a.distribution.depart.pressionNecessaire, b.distribution.depart.pressionNecessaire, "pression nécessaire au départ");
  const bA = Object.fromEntries(a.bouclage.boucles.map(x => [x.id, x])), bB = Object.fromEntries(b.bouclage.boucles.map(x => [x.id, x]));
  assert.deepStrictEqual(Object.keys(bB).sort(), Object.keys(bA).sort(), "mêmes boucles");
  for (const id of Object.keys(bA)) for (const k of ["debit", "LRetour", "dpRetour"]) if (typeof bA[id][k] === "number") proche(bA[id][k], bB[id][k], id + "." + k);
  for (const t of avant.troncons) { const x = a.bouclage.troncons && a.bouclage.troncons[t.id]; if (x) for (const k of Object.keys(x)) if (typeof x[k] === "number") proche(x[k], b.bouclage.troncons[t.id][k], "bouclage " + t.id + "." + k); }
});

test("100 réseaux tirés au hasard (jusqu'à 70 nœuds, 6 niveaux) : rien ne se recoupe", () => {
  let graine = 12345;
  const hasard = () => (graine = (graine * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let essai = 0; essai < 100; essai++) {
    const nbNiv = 1 + Math.floor(hasard() * 6), nb = 3 + Math.floor(hasard() * 70);
    const noeuds = [{ id: "S", type: "source", nom: hasard() < 0.5 ? "Production" : "Compteur général du bâtiment principal", etage: Math.floor(hasard() * nbNiv) }], troncons = [];
    for (let i = 1; i < nb; i++) {
      const peres = noeuds.filter(x => x.type !== "groupe"), p = peres[Math.floor(hasard() * peres.length)];
      const sous = p.etage < noeuds[0].etage, t = hasard();
      // les branches montent, ou descendent une fois sous le point d'alimentation sans y revenir
      let e = p.etage;
      if (!sous && t < 0.25) e = Math.min(nbNiv - 1, e + 1); else if (!sous && t < 0.29) e = Math.min(nbNiv - 1, e + 2);
      else if (t < 0.33 && p.type === "source" && !noeuds.some(x => x.etage < p.etage)) e = Math.max(0, e - 1);
      const g = hasard() < 0.5;
      noeuds.push({ id: "N" + i, type: g ? "groupe" : "noeud", nom: hasard() < 0.3 ? "Nœud nommé " + i : "", etage: e, ...(g && hasard() < 0.3 ? { seul: true } : {}) });
      troncons.push({ id: "T" + i, de: p.id, vers: "N" + i, longueur: 3 });
    }
    const avant = { parametres: { etages: Array.from({ length: nbNiv }, (_, i) => ({ nom: "N" + i, altitude: 3 * i })) }, noeuds, troncons };
    const res = copie(avant), { s } = disposer(res);
    assert.deepStrictEqual(conflits(s, res), [], "essai " + essai);
    structureConservee(avant, res);
  }
});

test("200 réseaux tirés sans restriction (les branches montent et redescendent) : rien ne se recoupe, sauf sous un nœud dont deux fils traversent le niveau", () => {
  let graine = 777, inevitables = 0;
  const hasard = () => (graine = (graine * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let essai = 0; essai < 200; essai++) {
    const nbNiv = 1 + Math.floor(hasard() * 6), nb = 3 + Math.floor(hasard() * 70);
    const noeuds = [{ id: "S", type: "source", nom: hasard() < 0.5 ? "Production" : "Compteur général du bâtiment principal", etage: Math.floor(hasard() * nbNiv) }], troncons = [];
    for (let i = 1; i < nb; i++) {
      const peres = noeuds.filter(x => x.type !== "groupe"), p = peres[Math.floor(hasard() * peres.length)], t = hasard();
      let e = p.etage;
      if (t < 0.25) e = Math.min(nbNiv - 1, e + 1); else if (t < 0.35) e = Math.max(0, e - 1); else if (t < 0.39) e = Math.min(nbNiv - 1, e + 2); else if (t < 0.42) e = Math.max(0, e - 2);
      const g = hasard() < 0.5;
      noeuds.push({ id: "N" + i, type: g ? "groupe" : "noeud", nom: hasard() < 0.3 ? "Nœud nommé " + i : "", etage: e, ...(g && hasard() < 0.3 ? { seul: true } : {}) });
      troncons.push({ id: "T" + i, de: p.id, vers: "N" + i, longueur: 3 });
    }
    const avant = { parametres: { etages: Array.from({ length: nbNiv }, (_, i) => ({ nom: "N" + i, altitude: 3 * i })) }, noeuds, troncons };
    const res = copie(avant), { s } = disposer(res);
    structureConservee(avant, res);
    if (deuxTraversees(avant)) { inevitables++; continue; }
    assert.deepStrictEqual(conflits(s, res), [], "essai " + essai);
  }
  assert.ok(inevitables < 40, inevitables + " réseaux à deux traversées sous un même nœud");
});

console.log(`${n} tests passés`);

// Tests de la disposition automatique du synoptique : node tests/test_synoptique.js
// disposer() place un réseau reçu sans coordonnées (pilotage par une IA, reprise d'un réseau
// d'Eau froide). Rien ne doit se recouper, sauf le trait commun d'un même nœud : les traits qui en
// partent l'un sur l'autre et les coudes posés dessus sont la marque de ce trait, voulue.
const assert = require("assert");
const { Synoptique } = require("../src/synoptique.js");
let n = 0;
function test(nom, f) { f(); n++; console.log("ok -", nom); }

function disposer(res) {
  const s = Object.create(Synoptique.prototype);
  s.o = { reseau: () => res };
  return { s, coudes: s.disposer() };
}
// Conflits du synoptique (ceux qu'il signale en rouge) qui ne relèvent pas du trait commun
function horsTraitCommun(s, res) {
  const tout = new Set();
  for (const t of res.troncons) tout.add("T:" + t.id);
  for (const x of res.noeuds) tout.add("N:" + x.id);
  const T = Object.fromEntries(res.troncons.map(t => [t.id, t])), coudeDe = {};
  for (const t of res.troncons) if (t.coude) coudeDe[t.vers] = t.de;
  const depart = k => coudeDe[T[k].de] || T[k].de;
  return s.conflits(null, tout).filter(c => {
    const [p, q] = c.ids;
    if (p[0] === "T" && q[0] === "T") return depart(p.slice(2)) !== depart(q.slice(2));
    const nn = p[0] === "N" ? p : q, tt = p[0] === "T" ? p : q;
    return !(nn !== tt && coudeDe[nn.slice(2)] && tt[0] === "T" && depart(tt.slice(2)) === coudeDe[nn.slice(2)]);
  }).map(c => c.ids.join(" / ") + " : " + c.texte);
}
const copie = r => JSON.parse(JSON.stringify(r));
// Structure conservée : chaque tronçon d'origine dessert le même nœud avec la même longueur, et
// part de son nœud d'origine ou d'un coude que relie à lui un tronçon de longueur nulle.
function structureConservee(avant, apres) {
  const T = Object.fromEntries(apres.troncons.map(t => [t.id, t]));
  const amont = id => apres.troncons.find(t => t.vers === id);
  for (const t0 of avant.troncons) {
    const t = T[t0.id];
    assert.ok(t, t0.id + " présent");
    assert.strictEqual(t.vers, t0.vers, t0.id + " dessert le même nœud");
    assert.strictEqual(t.longueur, t0.longueur, t0.id + " garde sa longueur");
    if (t.de !== t0.de) { const c = amont(t.de); assert.ok(c && c.coude && c.longueur === 0 && c.de === t0.de, t0.id + " part d'un coude de " + t0.de); }
  }
  assert.strictEqual(apres.troncons.length - avant.troncons.length, apres.noeuds.length - avant.noeuds.length, "un tronçon par coude ajouté");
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

test("cas du défaut : plusieurs colonnes montantes au même niveau, rien ne se recoupe hors du trait commun", () => {
  const avant = chateau(), res = copie(avant);
  const { s } = disposer(res);
  assert.deepStrictEqual(horsTraitCommun(s, res), []);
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
  assert.deepStrictEqual(horsTraitCommun(s, res), []);
  const N = id => res.noeuds.find(x => x.id === id), S = N("S");
  assert.ok(N("G1").x < S.x && N("G1").y === S.y, "à gauche");
  assert.ok(N("G2").x === S.x && N("G2").y < S.y, "au-dessus");
  assert.ok(N("G3").x > S.x && N("G3").y === S.y, "à droite, sur le trait");
});

test("100 réseaux tirés au hasard (jusqu'à 70 nœuds, 6 niveaux) : rien ne se recoupe hors du trait commun", () => {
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
    assert.deepStrictEqual(horsTraitCommun(s, res), [], "essai " + essai);
    structureConservee(avant, res);
  }
});

console.log(`${n} tests passés`);

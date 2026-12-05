// Tests du pilotage par une IA : node tests/test_ia.js
// Module des outils (src/api_ia.js), calcul commun à la page (src/modele_ecs.js), description
// publiée (b27-outil.json) et serveur MCP (src/mcp_serveur.js) piloté comme le ferait un client :
// ancienne poignée de main initialize, puis MCP 2026-07-28 sans état ; WebMCP simulé.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const IA = require("../src/api_ia.js");
const M = require("../src/modele_ecs.js");
const D11 = require("../src/dtu6011_p11.js");
const C = require("../src/pilotage_ia.js");
let n = 0;
async function test(nom, f) { await f(); n++; console.log("ok -", nom); }
const proche = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ""} ${a} attendu ${b}`);
const client = () => C.clientMCP(path.join(__dirname, "..", "src", "mcp_serveur.js"));
const META = C.META_MCP;

(async () => {
  await test("exemple : distribution, boucle et production calculées, diamètres repris par le bouclage", () => {
    const { resume: r, resultat } = IA.calculer(IA.exemple());
    assert.strictEqual(r.conforme, true, r.verdict);
    assert.strictEqual(r.distribution.appareils, 18);
    proche(r.distribution.debit_pointe_ls, D11.simultaneite(18) * 6 * 0.6, 0.0005, "débit de pointe");
    assert.strictEqual(r.maintien.mode, "boucle");
    assert.strictEqual(r.maintien.boucles.length, 1);
    assert.ok(r.maintien.troncons.every(t => t.origine_tube === "distribution"), "tous les diamètres de l'aller viennent de la distribution");
    for (const t of r.maintien.troncons) assert.strictEqual(t.tube, resultat.distribution.troncons[t.id].tube, t.id);
    assert.strictEqual(r.maintien.antennes.length, 3, "un logement par niveau, en antenne");
    assert.ok(r.production && r.production.besoins_assures && r.production.puissance_kw > 0);
    assert.ok(r.distribution.groupe_le_plus_defavorise.chemin.length >= 4);
  });
  await test("même calcul que la page : src/modele_ecs.js", () => {
    const c = IA.completer(IA.exemple());
    const a = M.calculer(c.reseau), b = IA.calculer(IA.exemple()).resultat;
    assert.deepStrictEqual(JSON.parse(JSON.stringify(a.bouclage)), JSON.parse(JSON.stringify(b.bouclage)));
  });
  await test("projet incomplet : erreurs lisibles, eau froide seule refusée, rien n'est inventé", () => {
    const r = IA.calculer({ noeuds: [{ id: "P", type: "source" }, { id: "G", type: "groupe", appareils: { evier: 1, wc: 1, jacuzzi: 1 } }], troncons: [{ de: "P", vers: "X" }] }).resume;
    assert.strictEqual(r.conforme, false);
    assert.ok(r.erreurs.some(e => /WC/.test(e) && /eau froide seule/.test(e)), "WC refusé en eau chaude");
    assert.ok(r.erreurs.some(e => /jacuzzi/.test(e) && /evier/.test(e)), "appareil inconnu, avec la liste");
    assert.ok(r.erreurs.some(e => /X introuvable/.test(e)));
    assert.ok(r.erreurs.some(e => /longueur/.test(e)));
    assert.ok(r.completions.some(c => /tDepart = 60/.test(c)), "valeurs par défaut signalées");
  });
  await test("une seule production, tube imposé contrôlé", () => {
    const e = IA.exemple();
    e.noeuds.push({ id: "P2", type: "source" });
    assert.ok(IA.calculer(e).resume.erreurs.some(x => /une seule production/.test(x)));
    const f = IA.exemple(); f.troncons[4].tube = "22 x 1";
    assert.ok(IA.calculer(f).resume.erreurs.some(x => /tube "22 x 1" absent/.test(x)));
    const g = IA.exemple(); g.troncons[4].tube = "12 × 1,0";
    const r = IA.calculer(g).resume;
    assert.strictEqual(r.maintien.troncons.find(t => t.id === "T5").origine_tube, "imposé");
    assert.strictEqual(r.distribution.troncons.find(t => t.id === "T5").impose, true);
  });
  await test("hôtel : hors domaine signalé, sans fin de boucle le bouclage le dit", () => {
    const e = IA.exemple(); e.parametres.usage = "hotel"; delete e.noeuds[4].finBoucle;
    const r = IA.calculer(e).resume;
    assert.ok(r.alertes.some(a => /§ 3\.1, note 4/.test(a.texte)), "note 4 du § 3.1 citée");
    assert.ok(r.erreurs.some(x => /fin de boucle/.test(x)));
    assert.strictEqual(r.conforme, false);
  });
  await test("reprise d'un réseau d'eau froide : WC retirés, machine gardée sur demande, prêt à calculer", () => {
    const ef = { projet: "Essai : eau froide", parametres: { materiau: "cuivre", etages: [{ nom: "RDC", altitude: 0 }, { nom: "R+1", altitude: 3 }] },
      noeuds: [{ id: "C", type: "source" }, { id: "A", type: "noeud", etage: 0 }, { id: "B", type: "noeud", etage: 1 },
        { id: "G1", type: "groupe", etage: 1, appareils: { wc: 1, lavabo: 1, douche: 1 } }, { id: "G2", type: "groupe", etage: 1, seul: true, appareils: { wc: 1 } },
        { id: "G3", type: "groupe", etage: 0, appareils: { lavelinge: 1 } }],
      troncons: [{ id: "T1", de: "C", vers: "A", longueur: 2 }, { id: "T2", de: "A", vers: "B", longueur: 3 }, { id: "T3", de: "B", vers: "G1", longueur: 2 },
        { id: "T4", de: "B", vers: "G2", longueur: 3 }, { id: "T5", de: "A", vers: "G3", longueur: 2 }] };
    const x = IA.repriseEauFroide({ reseau_eau_froide: ef, garder: ["lavelinge"] });
    assert.deepStrictEqual(x.reseau.noeuds.map(m => m.id), ["C", "A", "B", "G1", "G3"]);
    assert.deepStrictEqual(x.appareils_non_repris, { wc: 2 });
    assert.strictEqual(x.reseau.parametres.mode, "boucle");
    x.reseau.noeuds.find(m => m.id === "B").finBoucle = true;
    const r = IA.calculer(x.reseau).resume;
    assert.deepStrictEqual(r.erreurs, []);
    assert.strictEqual(r.maintien.boucles.length, 1);
  });
  await test("schéma : l'exemple n'emploie que des valeurs admises", () => {
    const s = IA.schema(), apps = Object.keys(s.properties.noeuds.items.properties.appareils.properties);
    assert.deepStrictEqual(apps, D11.APPAREILS.map(a => a.id));
    for (const x of IA.exemple().noeuds) for (const k of Object.keys(x.appareils || {})) assert.ok(apps.includes(k), k);
    assert.ok(s.properties.parametres.properties.materiau.enum.includes(IA.exemple().parametres.materiau));
    for (const po of IA.exemple().production.postes) assert.ok(s.properties.production.properties.postes.items.properties.cle.enum.includes(po.cle), po.cle);
    for (const o of IA.description().outils) assert.ok(/^ecs_[a-z_]+$/.test(o.name) && o.description && o.inputSchema.type === "object", o.name);
  });
  await test("partie commune : copie identique à la copie maîtresse des outils B27", () => {
    const ok = C.copieAJour(path.join(__dirname, "..", "src", "pilotage_ia.js"));
    if (ok === null) { console.log("   (copie maîtresse absente de ce poste : comparaison sautée)"); return; }
    assert.ok(ok, "recopier : python _modele/_outils/pilotage-ia/copier.py <dossier>");
  });
  await test("b27-outil.json à jour (node src/mcp_serveur.js --description > b27-outil.json)", () => {
    const publie = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "b27-outil.json"), "utf8"));
    assert.deepStrictEqual(publie, JSON.parse(JSON.stringify(IA.description())));
  });
  await test("serveur MCP, ancienne poignée de main (clients 2025-11-25)", async () => {
    const c = client();
    const ini = await c.demander("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } });
    assert.strictEqual(ini.result.protocolVersion, "2025-11-25");
    assert.ok(ini.result.capabilities.tools && ini.result.serverInfo.name === "calculette-ecs-bouclage" && ini.result.instructions);
    c.notifier("notifications/initialized");
    const l = await c.demander("tools/list");
    assert.deepStrictEqual(l.result.tools.map(t => t.name), ["ecs_catalogue", "ecs_exemple", "ecs_calculer", "ecs_reprise_eau_froide"]);
    assert.ok(l.result.tools.every(t => t.annotations.readOnlyHint === true && !("lieu" in t)));
    const ex = await c.demander("tools/call", { name: "ecs_exemple", arguments: {} });
    const r = await c.demander("tools/call", { name: "ecs_calculer", arguments: { reseau: ex.result.structuredContent } });
    assert.strictEqual(r.result.isError, false);
    assert.deepStrictEqual(JSON.parse(r.result.content[0].text), r.result.structuredContent, "texte = JSON du contenu structuré");
    assert.strictEqual(r.result.structuredContent.conforme, true);
    const mauvais = await c.demander("tools/call", { name: "ecs_calculer", arguments: { reseau: { noeuds: [], troncons: [{ de: "A", vers: "B" }] } } });
    assert.strictEqual(mauvais.result.isError, true, "projet invalide signalé à l'agent");
    const inconnu = await c.demander("tools/call", { name: "eau_chaude", arguments: {} });
    assert.strictEqual(inconnu.error.code, -32602);
    const fin = await c.fermer();
    assert.strictEqual(fin.code, 0, "fin propre à la fermeture de stdin");
    assert.ok(!fin.recus.some(m => m.id === undefined), "aucune réponse à une notification");
  });
  await test("serveur MCP 2026-07-28 : server/discover, _meta à chaque requête", async () => {
    const c = client();
    const d = await c.demander("server/discover", {});
    assert.deepStrictEqual(d.result.supportedVersions, ["2026-07-28"]);
    assert.ok(d.result._meta["io.modelcontextprotocol/serverInfo"].name === "calculette-ecs-bouclage");
    const l = await c.demander("tools/list", { _meta: META });
    assert.strictEqual(l.result.resultType, "complete");
    assert.strictEqual(l.result.tools.length, 4);
    const r = await c.demander("tools/call", { name: "ecs_calculer", arguments: { reseau: IA.exemple() }, _meta: META });
    assert.strictEqual(r.result.resultType, "complete");
    assert.ok(r.result.structuredContent.distribution.debit_pointe_ls > 0);
    const v = await c.demander("tools/list", { _meta: { ...META, "io.modelcontextprotocol/protocolVersion": "2099-01-01" } });
    assert.strictEqual(v.error.code, -32022);
    await c.fermer();
  });
  await test("WebMCP : outils déclarés par registerTool et exécutés comme window.B27", async () => {
    const declares = [];
    global.document = { modelContext: { registerTool: o => { declares.push(o); } } };
    const stock = {};
    global.localStorage = { getItem: k => (k in stock ? stock[k] : null), setItem: (k, v) => { stock[k] = String(v); } };
    let reseau = { parametres: M.parametresDefaut(), noeuds: [{ id: "P", type: "source", x: 0, y: -75 }], troncons: [], production: { postes: [] } }, resultat = null;
    const page = { cle: "essai", versionTrace: 3, reseau: () => reseau, resultat: () => resultat, pret: () => !!resultat,
      installer: (r, disposer) => { reseau = r; if (disposer) r.noeuds.forEach((x, i) => { x.x = i * 180; x.y = -75; }); resultat = M.calculer(r); return 0; },
      affaire: () => {}, note: () => { throw new Error("pas de note hors navigateur"); } };
    const B27 = IA.brancherPage(page);
    try {
      assert.deepStrictEqual(declares.map(o => o.name), ["ecs_catalogue", "ecs_exemple", "ecs_calculer", "ecs_reprise_eau_froide", "ecs_lire", "ecs_charger", "ecs_restaurer", "ecs_note"]);
      assert.strictEqual(B27.webmcp, 8);
      assert.strictEqual(declares.find(o => o.name === "ecs_charger").annotations.readOnlyHint, false);
      const ch = await declares.find(o => o.name === "ecs_charger").execute({ reseau: IA.exemple() });
      assert.strictEqual(ch.ok, true); assert.strictEqual(ch.disposition, "automatique");
      assert.strictEqual(ch.resume.conforme, true);
      assert.ok(JSON.parse(stock.essai_avant_ia).noeuds.length === 1, "projet remplacé gardé");
      const re = await B27.appeler("ecs_restaurer", {});
      assert.strictEqual(re.ok, true); assert.strictEqual(reseau.noeuds.length, 1, "projet d'avant remis");
      await assert.rejects(B27.appeler("eau_froide_cvc_calculer", {}), /inconnu ici/);
    } finally { delete global.document; delete global.localStorage; }
  });
  console.log(`${n} tests passés`);
})().catch(e => { console.error(e); process.exit(1); });

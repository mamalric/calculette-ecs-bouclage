/* Calculette ECS et bouclage : la page. Relie le synoptique (src/synoptique.js), le moteur du
   NF DTU 60.11 P1-2 (src/dtu6011_p12.js) et les panneaux, sur le modèle de la Calculette Eau
   froide. Le calcul se refait à chaque modification. */
(function () {
  "use strict";
  const D = window.DTU6011P12;
  const P = window.ECS_PRODUCTION;
  const CLE = "calculette_ecs_bouclage";
  const $ = id => document.getElementById(id);
  const message = CHARTE.message;
  const H = Synoptique.HAUTEUR_NIVEAU;
  const yNiv = i => -(i * H + H / 2);
  const fmt = (x, d) => (x == null || !isFinite(x)) ? "-" : Number(x).toLocaleString("fr-FR", { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const ROLES = { collecteur: "collecteur", boucle: "boucle", antenne: "antenne non maintenue", trace: "tracé" };
  const MODES = { boucle: "réseau bouclé", tracage: "ruban chauffant", sans: "sans maintien" };
  const PICTO_BOUCLE = '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>';

  /* ---------------- modèle */
  function vierge() {
    return {
      projet: "",
      parametres: { mode: "boucle", usage: "habitation", tDepart: 60, dThetaCal: 5, tMaintien: 55, materiau: "cuivre",
        isolant: { type: "classe", classe: 4, lambda: 0.035, epaisseur: 30, ul: 0.25 }, ta: 20, singulieres: 10,
        pdcGenerateur: 0, pdcSingulieres: 0, existant: false, erp: false, circExistant: { debit: "", hmt: "" },
        etages: [{ nom: "Sous-sol", altitude: -3 }, { nom: "RDC", altitude: 0 }, { nom: "R+1", altitude: 3 }] },
      noeuds: [{ id: "P", nom: "Production ECS", type: "source", etage: 0, hauteur: 0, x: 0, y: yNiv(0) }],
      troncons: [], trace: Synoptique.VERSION_TRACE,
      production: P.defaut()
    };
  }
  function exemple() {
    const r = vierge();
    r.projet = "Exemple, petit collectif R+3";
    r.parametres.etages = [{ nom: "Sous-sol", altitude: -3 }, { nom: "RDC", altitude: 0 }, { nom: "R+1", altitude: 3 }, { nom: "R+2", altitude: 6 }, { nom: "R+3", altitude: 9 }];
    const nd = (id, nom, et, x) => ({ id, nom, type: "noeud", etage: et, hauteur: 0, x, y: yNiv(et) });
    const fin = (id, nom, x) => ({ id, nom, type: "groupe", seul: true, etage: 4, hauteur: 0, x, y: yNiv(4), retour: {} });
    r.noeuds.push(nd("N1", "Pied de colonne A", 0, 200), nd("A1", "", 2, 200), fin("F1", "Colonne A", 200), nd("L1", "Logement A11", 2, 340),
      nd("N2", "Pied de colonne B", 0, 480), fin("F2", "Colonne B", 480));
    r.troncons = [
      { id: "T1", de: "P", vers: "N1", longueur: 12, tube: "35 × 1,0", ta: 12 },
      { id: "T2", de: "N1", vers: "A1", longueur: 7, tube: "28 × 1,0" },
      { id: "T3", de: "A1", vers: "F1", longueur: 7, tube: "22 × 1,0" },
      { id: "T4", de: "A1", vers: "L1", longueur: 5, tube: "16 × 1,0" },
      { id: "T5", de: "N1", vers: "N2", longueur: 18, tube: "28 × 1,0", ta: 12 },
      { id: "T6", de: "N2", vers: "F2", longueur: 13, tube: "22 × 1,0" }
    ];
    r.production.postes = [{ cle: "log:collectif", nom: "Logements T3", n: 8, surface: 65 }, { cle: "log:collectif", nom: "Logements T2", n: 4, surface: 45 }];
    return r;
  }

  /* Un projet porte un ou plusieurs scénarios (variantes complètes : besoins, production,
     réseau) et une seule affaire, partagée. Ancien format : un réseau seul, repris comme
     scénario unique. */
  function normaliserEtat(lu) {
    if (lu && Array.isArray(lu.noeuds)) lu = { affaire: lu.affaire, scenarios: [lu], actif: 0 };
    if (!lu || !Array.isArray(lu.scenarios) || !lu.scenarios.length) lu = { scenarios: [vierge()], actif: 0 };
    const scenarios = lu.scenarios.filter(r => r && r.parametres && Array.isArray(r.noeuds) && Array.isArray(r.troncons));
    if (!scenarios.length) return null;
    const affaire = lu.affaire || (scenarios.find(r => r.affaire) || {}).affaire || null;
    scenarios.forEach((r, i) => {
      delete r.format; delete r.affaire;
      r.nom = r.nom || `Scénario ${i + 1}`;
      r.parametres = Object.assign(vierge().parametres, r.parametres);
      r.production = P.normaliser(r.production);
    });
    const actif = lu.actif >= 0 && lu.actif < scenarios.length ? lu.actif : 0;
    return { affaire, scenarios, actif };
  }
  function charger() {
    try { const s = localStorage.getItem(CLE); return s ? JSON.parse(s) : null; } catch (e) { return null; }
  }
  let etat = normaliserEtat(charger()) || normaliserEtat(null);
  let reseau = etat.scenarios[etat.actif];
  let resultat = null, prod = null, cleProd = "", alertesBouclage = [];
  const serialiser = () => ({ format: "calculette-ecs-bouclage 2", affaire: etat.affaire, actif: etat.actif,
    scenarios: etat.scenarios.map(r => Object.assign({}, r, { affaire: undefined })) });
  function memoriser() {
    try { localStorage.setItem(CLE, JSON.stringify(serialiser())); } catch (e) { /* stockage indisponible */ }
  }
  const noeud = id => reseau.noeuds.find(n => n.id === id);
  const troncon = id => reseau.troncons.find(t => t.id === id);
  const nomNoeud = id => { const n = noeud(id); return n ? (n.nom || n.id) : id; };
  const altitude = n => ((reseau.parametres.etages[n.etage] || {}).altitude || 0) + (Number(n.hauteur) || 0);

  /* Calorifuge : { type: "classe" | "lambda" | "ul" | "nu", classe, lambda, epaisseur, ul } dans la
     page, traduit pour le moteur ; absent : celui par défaut (ou celui de l'aller pour un retour). */
  const isolantMoteur = i => !i ? undefined : i.type === "nu" ? null
    : i.type === "lambda" ? { lambda: Number(i.lambda) || 0.04, epaisseur: Number(i.epaisseur) || 0 }
    : i.type === "ul" ? { ul: Number(i.ul) || 0 } : { classe: Number(i.classe) || 4 };
  const libIsolant = i => !i ? "" : i.type === "nu" ? "tube nu" : i.type === "lambda" ? `λ ${fmt(i.lambda, 3)} W/(m.K), ${fmt(i.epaisseur, 0)} mm`
    : i.type === "ul" ? `Ul ${fmt(i.ul, 3)} W/(m.K) saisi` : `classe ${i.classe} (NF EN 12828+A1)`;
  const nombre = v => (v === "" || v == null || !isFinite(Number(v))) ? undefined : Number(v);
  const retourMoteur = x => x ? { L: nombre(x.longueur), mat: x.materiau || undefined, tube: x.tube || undefined, dext: nombre(x.dext), ta: nombre(x.ta), isolant: isolantMoteur(x.isolant) } : undefined;

  function entree(r) {
    r = r || reseau;
    const p = r.parametres;
    return {
      mode: p.mode, tDepart: p.tDepart, dThetaCal: p.dThetaCal, tMaintien: p.tMaintien, majoration: (Number(p.singulieres) || 0) / 100,
      usage: p.usage, existantHorsVolume: !!p.existant, pdcGenerateur: p.pdcGenerateur, pdcSingulieres: p.pdcSingulieres,
      defaut: { mat: p.materiau, isolant: isolantMoteur(p.isolant), ta: p.ta },
      noeuds: r.noeuds.map(n => ({ id: n.id, nom: n.nom || n.id, type: n.type === "source" ? "source" : n.type === "groupe" ? "boucle" : "noeud", retour: retourMoteur(n.retour) })),
      troncons: r.troncons.map(t => ({ id: t.id, de: t.de, vers: t.vers, L: Number(t.longueur) || 0, mat: t.materiau || undefined, tube: t.tube || undefined,
        dext: nombre(t.dext), ta: nombre(t.ta), isolant: isolantMoteur(t.isolant), retour: retourMoteur(t.retour) }))
    };
  }

  /* ---------------- synoptique */
  const syn = new Synoptique($("synoptique"), {
    reseau: () => reseau,
    modifie: () => { recalculer(); panneauGarde(); },
    selection: () => { panneau(); recalculer(false); },
    barre: document.querySelector(".outils"),
    coloration: () => colorer(),
    aide: $("aideOutil"),
    nomGroupe: "fin de boucle", deGroupe: "d'une fin de boucle", extremite: "Une fin de boucle", nomSeul: "une fin de boucle",
    lettreSource: "P",
    message,
    pictogramme: () => PICTO_BOUCLE,
    resume: () => "",
    nouveauGroupe: n => {
      if (!n.nom) n.nom = "Boucle " + reseau.noeuds.filter(x => x.type === "groupe").length;
      n.retour = n.retour || {};
    },
    nouveauTroncon: (t, a, b) => {
      const dz = Math.abs(altitude(a) - altitude(b));
      t.longueur = dz > 0 ? Math.round(dz * 10) / 10 : 5;
    },
    retour: t => { const r = resultat && resultat.troncons[t.id]; return !!r && resultat.mode === "boucle" && (r.role === "collecteur" || r.role === "boucle"); },
    etiquette: t => {
      const r = resultat && resultat.troncons[t.id];
      if (!r) return { lignes: [t.id], niveau: null };
      const niveau = alerteDe(t.id) || "ok", nom = `${t.id}  ${r.tube}`;
      if (r.role === "antenne") return { lignes: [nom, `${fmt(r.volume, 2)} l d'eau`], niveau, classe: "antenne" };
      if (r.role === "trace") return { lignes: [nom, `${fmt(r.Q, 0)} W, ${fmt(r.wParM, 1)} W/m`], niveau, classe: "trace" };
      if (r.q == null) return { lignes: [nom], niveau, classe: r.role };
      return { lignes: [nom + (r.retour ? " / " + r.retour.tube : ""), `${fmt(r.q * 1000, 0)} l/h  ${fmt(r.tOut, 1)} °C`], niveau, classe: r.role };
    },
    critique: () => {
      if (affichage !== "critique" || !resultat || !resultat.circuitDefavorise) return null;
      const b = resultat.boucles.find(x => x.id === resultat.circuitDefavorise);
      return b ? { troncons: new Set(b.circuit), noeud: b.id } : null;
    },
    etatNoeud: n => {
      if (!resultat) return null;
      if (n.type === "source") {
        if (resultat.mode === "boucle" && resultat.boucles.length) return { niveau: alerteDe(n.id), texte: `retour ${fmt(resultat.tRetourProduction, 1)} °C` };
        if (resultat.mode === "tracage" && resultat.pertes) return { texte: `${fmt(resultat.pertes, 0)} W de ruban` };
        return null;
      }
      if (n.type === "groupe") {
        const b = resultat.boucles.find(x => x.id === n.id);
        if (!b) return { niveau: resultat.mode === "boucle" ? "moyenne" : null, texte: resultat.mode === "boucle" ? "hors calcul" : "sans objet ici" };
        return { niveau: alerteDe(n.id), texte: `${fmt(b.debit * 1000, 0)} l/h, ${b.retour.replace(/,0$/, "")}` };
      }
      return null;
    }
  });

  function alerteDe(id) {
    if (!resultat) return null;
    const a = resultat.alertes.filter(x => x.cible === id);
    if (a.some(x => x.niveau === "haute")) return "haute";
    if (a.length) return "moyenne";
    return null;
  }

  /* ---------------- calcul */
  function recalculer(sauver = true) {
    resultat = D.calculerReseau(entree());
    const c = calculerProduction();
    syn.dessiner();
    resultats();
    if (c) P.afficher(prod, reseau.production, false);
    resultatSelection();
    if (sauver) memoriser();
  }
  /* Production (NF EN 12831-3) : refaite seulement quand ses données, les pertes du bouclage ou
     le départ changent, pour garder le synoptique fluide. Renvoie vrai si elle a été refaite. */
  function calculerProduction(force) {
    const p = reseau.parametres;
    const cle = JSON.stringify([reseau.production, p.mode, p.tDepart, resultat && resultat.boucles.length ? Math.round(resultat.pertes * 10) : null]);
    if (!force && cle === cleProd && prod) return false;
    cleProd = cle;
    prod = P.calculer(reseau.production, resultat, p);
    return true;
  }
  function changementProduction(complet) {
    calculerProduction(true);
    P.afficher(prod, reseau.production, complet);
    schema(); rappelsPage(); comparaison();
    resumer(alertesBouclage);
    memoriser();
  }

  /* ---------------- couleurs du synoptique */
  let affichage = "critique";
  try { affichage = localStorage.getItem("calculette_ecs_affichage") || "critique"; } catch (e) { /* rien */ }
  $("affichage").value = affichage;
  if ($("affichage").value !== affichage) { affichage = "critique"; $("affichage").value = affichage; }
  $("affichage").addEventListener("change", () => {
    affichage = $("affichage").value;
    try { localStorage.setItem("calculette_ecs_affichage", affichage); } catch (e) { /* rien */ }
    syn.dessiner();
  });
  function colorer() {
    const leg = $("legendeSyn");
    const base = `<span class="item-leg"><span class="trait-leg"></span>Aller</span>` +
      (reseau.parametres.mode === "boucle" ? `<span class="item-leg"><span class="trait-leg retour"></span>Retour</span>` : "") +
      (reseau.parametres.mode !== "tracage" ? `<span class="item-leg"><span class="trait-leg antenne"></span>Non maintenu</span>` : "");
    if (affichage === "critique" || !resultat) {
      leg.innerHTML = base + (reseau.parametres.mode === "boucle" ? `<span class="item-leg"><span class="pastille-leg" style="background:var(--moyenne)"></span>Circuit le plus défavorisé</span>` : "");
      return null;
    }
    const vt = {};
    let c;
    const T = resultat.troncons;
    if (affichage === "role") {
      for (const t of reseau.troncons) if (T[t.id]) vt[t.id] = ROLES[T[t.id].role];
      c = Synoptique.categories(vt);
    } else if (affichage === "materiau") {
      for (const t of reseau.troncons) if (T[t.id]) vt[t.id] = D.MATERIAUX[T[t.id].mat].nom;
      c = Synoptique.categories(vt);
    } else if (affichage === "temperature") {
      for (const t of reseau.troncons) if (T[t.id] && T[t.id].tOut != null) vt[t.id] = T[t.id].tOut;
      c = Synoptique.degrade(vt, v => fmt(v, 1) + " °C");
    } else if (affichage === "debit") {
      for (const t of reseau.troncons) if (T[t.id] && T[t.id].q != null) vt[t.id] = T[t.id].q * 1000;
      c = Synoptique.degrade(vt, v => fmt(v, 0) + " l/h");
    } else {
      for (const t of reseau.troncons) if (T[t.id] && T[t.id].v != null) vt[t.id] = T[t.id].v;
      c = Synoptique.degrade(vt, v => fmt(v, 2) + " m/s");
    }
    leg.innerHTML = c.barre ? `<span class="item-leg">${esc(c.barre[0])}<span class="barre-degrade" style="background:${Synoptique.DEGRADE}"></span>${esc(c.barre[1])}</span><span class="vide">de la plus faible à la plus forte valeur de l'aller</span>`
      : c.legende.map(([coul, lib]) => `<span class="item-leg"><span class="pastille-leg" style="background:${coul}"></span>${esc(String(lib))}</span>`).join("") || `<span class="vide">Pas encore de résultat à afficher.</span>`;
    return { troncons: c.couleurs, noeuds: {} };
  }
  $("bVoirCritique").addEventListener("click", () => {
    if (affichage !== "critique") { $("affichage").value = "critique"; $("affichage").dispatchEvent(new Event("change")); }
    if (resultat && resultat.circuitDefavorise) syn.sel = { type: "noeud", id: resultat.circuitDefavorise };
    panneau(); CHARTE.montrerOnglet("reseau"); syn.dessiner();
  });

  /* ---------------- résultats */
  function chiffre(val, lib) { return `<div class="chiffre"><div class="val">${val}</div><div class="lib">${lib}</div></div>`; }
  const kPa = pa => fmt(pa / 1000, 1);
  function resultats() {
    const r = resultat, p = reseau.parametres, mode = r.mode;
    const boucle = mode === "boucle" && r.boucles.length > 0;
    let ch = "";
    if (boucle) ch = chiffre(`${fmt(r.debitTotal, 2)} m³/h`, `débit de bouclage (${fmt(r.debitTotal * 1000, 0)} l/h)`) +
      chiffre(`${fmt(r.hmtPa / 1000, 1)} kPa`, `hauteur manométrique (${fmt(r.hmtmCE, 2)} mCE)`) +
      chiffre(`${fmt(r.pertes, 0)} W`, "pertes thermiques du réseau") +
      chiffre(`${fmt(r.tRetourProduction, 1)} °C`, "retour à la production") +
      chiffre(`${fmt(r.pointFroid.t, 1)} °C`, "point le plus froid");
    else if (mode === "tracage" && reseau.troncons.length) ch = chiffre(`${fmt(r.pertes, 0)} W`, "puissance de ruban à compenser") +
      chiffre(`${fmt(Object.values(r.troncons).reduce((s, x) => s + x.L, 0), 1)} m`, "réseau tracé") + chiffre(`${fmt(r.tMaintien, 0)} °C`, "température maintenue");
    else if (mode === "sans" && r.antennes.length) ch = chiffre(`${fmt(Math.max(...r.antennes.map(a => a.volume)), 2)} l`, "volume le plus élevé jusqu'à un puisage") +
      chiffre(String(r.antennes.length), "puisages ou bouts de ligne");
    $("chiffres").innerHTML = ch;

    const al = [...r.erreurs.map(t => ({ niveau: "haute", texte: t })), ...r.alertes];
    $("alertes").innerHTML = al.length ? al.map(a => `<li class="${a.niveau}">${esc(a.texte)}${a.source ? ` <i>(${esc(a.source)})</i>` : ""}</li>`).join("")
      : (reseau.troncons.length ? `<li class="ok">Aucune alerte : températures, vitesses et calorifuges dans les limites des textes.</li>` : `<li class="moyenne">Tracez le réseau sur le synoptique, depuis la production.</li>`);

    // Boucles
    $("blocBoucles").hidden = !boucle; $("blocPompe").hidden = !boucle;
    if (boucle) {
      $("tabBoucles").innerHTML = `<thead><tr><th>Boucle</th><th>Piquage</th><th>Aller (m)</th><th>Retour</th><th>L retour (m)</th><th>Pertes (W)</th><th>Chute visée (K)</th>
        <th>Débit (l/h)</th><th>v retour (m/s)</th><th>Fin aller (°C)</th><th>Fin retour (°C)</th><th>ΔP circuit (kPa)</th><th>ΔP vanne (kPa)</th></tr></thead><tbody>` +
        r.boucles.map(b => {
          const la = b.troncons.reduce((s, id) => s + r.troncons[id].L, 0), cl = alerteDe(b.id) || "";
          const choisi = syn.sel && syn.sel.type === "noeud" && syn.sel.id === b.id;
          return `<tr class="clic ${choisi ? "choisi" : ""}" data-n="${esc(b.id)}"><td class="g ${cl}">${esc(b.nom)}${b.id === r.circuitDefavorise ? " *" : ""}</td><td class="g">${esc(nomNoeud(b.piquage))}</td><td>${fmt(la, 1)}</td>
            <td class="g">${esc(D.MATERIAUX[b.matRetour].nom)} ${esc(b.retour)}${b.impose ? " (imposé)" : ""}</td><td>${fmt(b.LRetour, 1)}</td><td>${fmt(b.pertesAller + b.pertesRetour, 0)}</td>
            <td>${fmt(b.chuteVisee, 2)}</td><td><b>${fmt(b.debit * 1000, 0)}</b>${b.plancherVitesse ? " ²" : ""}</td><td>${fmt(b.vRetour, 2)}</td><td>${fmt(b.tFin, 1)}</td><td>${fmt(b.tRetour, 1)}</td>
            <td>${kPa(b.dpCircuit)}</td><td>${kPa(b.dpVanne)}</td></tr>`;
        }).join("") + "</tbody>";
      $("aideBoucles").innerHTML = "* circuit le plus défavorisé, sans perte de charge à créer sur sa vanne. ² débit porté à 0,2 m/s dans le retour (§ 5.4.3). " +
        "ΔP vanne : perte de charge à créer sur l'organe d'équilibrage de la boucle pour l'aligner sur le circuit le plus défavorisé (§ 5.4.10), passage d'au moins 1 mm (§ 4.2).";
      const bd = r.boucles.find(b => b.id === r.circuitDefavorise);
      const lignes = bd.circuit.map(id => {
        const x = r.troncons[id];
        return `<tr class="clic" data-t="${esc(id)}"><td>${esc(id)}</td><td class="g">${ROLES[x.role]}</td><td class="g">${esc(x.tube)}</td><td>${fmt(x.L, 1)}</td><td>${fmt(x.q * 1000, 0)}</td><td>${fmt(x.v, 2)}</td><td>${fmt(x.j, 0)}</td><td>${kPa(x.dp)}</td>` +
          `<td class="g retour-l">${x.retour ? esc(x.retour.tube) : ""}</td><td>${x.retour ? fmt(x.retour.v, 2) : ""}</td><td>${x.retour ? kPa(x.retour.dp) : ""}</td></tr>`;
      }).join("");
      $("pompe").innerHTML = `<div class="chiffres">${chiffre(`${fmt(r.debitTotal, 2)} m³/h`, "débit du circulateur")}${chiffre(`${fmt(r.hmtPa / 1000, 1)} kPa`, `soit ${fmt(r.hmtmCE, 2)} mCE`)}</div>
        <dl class="det"><dt>Circuit le plus défavorisé, jusqu'à ${esc(bd.nom)} (aller, retour, singularités ${fmt(p.singulieres, 0)} %)</dt><dd>${kPa(r.dpMax)} kPa</dd>
        <dt>Production (échangeur, ballon)</dt><dd>${fmt(Number(p.pdcGenerateur) || 0, 1)} kPa</dd><dt>Organes du circuit (clapet, filtre)</dt><dd>${fmt(Number(p.pdcSingulieres) || 0, 1)} kPa</dd>
        <dt><b>Hauteur manométrique (§ 5.4.11)</b></dt><dd>${kPa(r.hmtPa)} kPa</dd></dl>
        <h3 style="margin-top:16px">Tronçons du circuit le plus défavorisé</h3>
        <div class="tableau"><table class="res"><thead><tr><th>Tronçon</th><th>Rôle</th><th>Aller</th><th>L (m)</th><th>Débit (l/h)</th><th>v (m/s)</th><th>J (Pa/m)</th><th>ΔP aller (kPa)</th><th>Retour</th><th>v retour (m/s)</th><th>ΔP retour (kPa)</th></tr></thead><tbody>${lignes}
        <tr><td>Retour de ${esc(bd.nom)}</td><td class="g">boucle</td><td></td><td>${fmt(bd.LRetour, 1)}</td><td>${fmt(bd.debit * 1000, 0)}</td><td></td><td></td><td></td><td class="g retour-l">${esc(bd.retour)}</td><td>${fmt(bd.vRetour, 2)}</td><td>${kPa(bd.dpRetour)}</td></tr></tbody></table></div>`;
    }

    // Tronçons
    let h = `<thead><tr><th>Tronçon</th><th>De, vers</th><th>Rôle</th><th>L (m)</th><th>Tube</th><th>Calorifuge</th><th>Ul (W/m.K)</th><th>θa (°C)</th><th>θ entrée (°C)</th><th>θ sortie (°C)</th><th>Pertes (W)</th><th>Débit (l/h)</th><th>v (m/s)</th><th>ΔP (kPa)</th></tr></thead><tbody>`;
    for (const t of reseau.troncons) {
      const x = r.troncons[t.id];
      const choisi = syn.sel && syn.sel.type === "troncon" && syn.sel.id === t.id;
      if (!x) { h += `<tr class="clic" data-t="${esc(t.id)}"><td>${esc(t.id)}</td><td class="g">${esc(nomNoeud(t.de))} vers ${esc(nomNoeud(t.vers))}</td><td colspan="12" class="g vide">non relié à la production</td></tr>`; continue; }
      const cl = alerteDe(t.id) || "";
      const iso = t.isolant ? libIsolant(t.isolant) : "défaut";
      h += `<tr class="clic ${choisi ? "choisi" : ""}" data-t="${esc(t.id)}"><td class="${cl}">${esc(t.id)}</td><td class="g">${esc(nomNoeud(t.de))} vers ${esc(nomNoeud(t.vers))}</td><td class="g">${ROLES[x.role]}</td>
        <td>${fmt(x.L, 1)}</td><td class="g">${esc(D.MATERIAUX[x.mat].nom)} ${esc(x.tube)}${x.defaut ? " (défaut)" : ""}</td><td class="g">${x.role === "antenne" ? "" : esc(iso)}</td>
        <td>${x.ul != null ? fmt(x.ul, 3) : ""}</td><td>${x.ta != null ? fmt(x.ta, 0) : ""}</td><td>${x.tIn != null ? fmt(x.tIn, 1) : ""}</td><td>${x.tOut != null ? fmt(x.tOut, 1) : ""}</td>
        <td>${x.Q != null ? fmt(x.Q, 0) : ""}</td><td>${x.q != null ? fmt(x.q * 1000, 0) : ""}</td><td>${x.v != null ? fmt(x.v, 2) : ""}</td><td>${x.dp != null ? kPa(x.dp) : ""}</td></tr>`;
      if (x.retour) h += `<tr class="clic" data-t="${esc(t.id)}"><td class="retour-l">${esc(t.id)} retour</td><td class="g">${esc(nomNoeud(t.vers))} vers ${esc(nomNoeud(t.de))}</td><td class="g">retour du collecteur</td>
        <td>${fmt(x.retour.L, 1)}</td><td class="g">${esc(D.MATERIAUX[x.retour.mat].nom)} ${esc(x.retour.tube)}${x.retour.impose ? " (imposé)" : ""}</td><td class="g"></td><td>${fmt(x.retour.ul, 3)}</td><td>${fmt(x.retour.ta, 0)}</td>
        <td>${fmt(x.retour.tIn, 1)}</td><td>${fmt(x.retour.tOut, 1)}</td><td>${fmt(x.retour.Q, 0)}</td><td>${fmt(x.q * 1000, 0)}</td><td>${fmt(x.retour.v, 2)}</td><td>${kPa(x.retour.dp)}</td></tr>`;
    }
    if (boucle) for (const b of r.boucles) h += `<tr class="clic" data-n="${esc(b.id)}"><td class="retour-l">Retour ${esc(b.nom)}</td><td class="g">${esc(nomNoeud(b.id))} vers ${esc(nomNoeud(b.piquage))}</td><td class="g">retour de boucle</td>
      <td>${fmt(b.LRetour, 1)}</td><td class="g">${esc(D.MATERIAUX[b.matRetour].nom)} ${esc(b.retour)}</td><td class="g"></td><td>${fmt(b.ulRetour, 3)}</td><td>${fmt(b.taRetour, 0)}</td><td>${fmt(b.tFin, 1)}</td><td>${fmt(b.tRetour, 1)}</td>
      <td>${fmt(b.pertesRetour, 0)}</td><td>${fmt(b.debit * 1000, 0)}</td><td>${fmt(b.vRetour, 2)}</td><td>${kPa(b.dpRetour)}</td></tr>`;
    $("tabTroncons").innerHTML = reseau.troncons.length ? h + "</tbody>" : `<tbody><tr><td class="vide">Aucun tronçon : tracez le réseau sur le synoptique.</td></tr></tbody>`;

    // Antennes
    $("blocAntennes").hidden = !r.antennes.length;
    $("tabAntennes").innerHTML = r.antennes.length ? `<thead><tr><th>Depuis</th><th>Jusqu'à</th><th>Tronçons</th><th>Longueur (m)</th><th>Volume (l)</th><th>Contrôle</th></tr></thead><tbody>` +
      r.antennes.map(a => {
        const ko3 = a.volume > D.ANTENNE_VMAX + 1e-9, ko8 = mode === "boucle" && a.longueur > D.ANTENNE_LMAX + 1e-9;
        const ctl = [ko3 ? "plus de 3 l" : "3 l au plus", ...(mode === "boucle" ? [ko8 ? "plus de 8 m" : "8 m au plus"] : [])].join(", ");
        return `<tr class="clic" data-t="${esc(a.troncons[a.troncons.length - 1])}"><td class="g">${esc(nomNoeud(a.depuis))}</td><td class="g">${esc(nomNoeud(a.fin))}</td><td class="g">${esc(a.troncons.join(", "))}</td><td>${fmt(a.longueur, 1)}</td><td>${fmt(a.volume, 2)}</td><td class="g ${ko3 || ko8 ? "haute" : ""}">${ctl}</td></tr>`;
      }).join("") + "</tbody>" : "";

    $("hypotheses").innerHTML = hypotheses().map(t => `<li>${esc(t)}</li>`).join("");
    alertesBouclage = al;
    schema(); rappelsPage(); comparaison(); circulateurExistant();
    resumer(al);
  }
  for (const tab of ["tabBoucles", "tabTroncons", "tabAntennes", "pompe"]) $(tab).addEventListener("click", e => {
    const tr = e.target.closest("tr[data-t], tr[data-n]");
    if (!tr) return;
    syn.selectionner(tr.dataset.t ? { type: "troncon", id: tr.dataset.t } : { type: "noeud", id: tr.dataset.n });
    CHARTE.montrerOnglet("reseau");
  });

  /* ---------------- schéma de principe */
  function donneesSchema() {
    const r = resultat, p = reseau.parametres, pr = reseau.production;
    const phi = pr.type === "instantanee" ? (prod && prod.puissanceN) : (prod && prod.retenu && prod.retenu.puissance);
    return { type: pr.type, maintien: p.mode, volume: pr.type !== "instantanee" && prod && prod.retenu ? `${fmt(prod.retenu.volume)} l` : "",
      puissance: phi ? `${fmt(phi, 1)} kW` : "", tDepart: `${fmt(p.tDepart, 0)} °C`,
      debit: p.mode === "boucle" && r && r.boucles.length ? `${fmt(r.debitTotal, 2)} m³/h, ${kPa(r.hmtPa)} kPa` : "" };
  }
  function schema() {
    const d = donneesSchema();
    $("zoneSchema").innerHTML = ECS_SCHEMA.svg(d, true);
    $("legSchema").innerHTML = ECS_SCHEMA.legende(d);
  }

  /* ---------------- rappels réglementaires selon le bâtiment */
  const USAGES = { habitation: "Habitation", bureaux: "Bureaux", hotel: "Hôtel, résidence de tourisme", sante: "Santé, social, médico-social",
    enseignement: "Enseignement", restauration: "Restauration", sport: "Sport, vestiaires et douches", autre: "Autre" };
  const erpParDefaut = u => !["habitation", "bureaux", "autre"].includes(u);
  function puissanceProduction() {
    const pr = reseau.production;
    if (!prod || !pr.postes.length) return null;
    return pr.type === "instantanee" ? (pr.existant && Number(pr.puissance) > 0 ? Number(pr.puissance) : prod.puissanceN) : (prod.retenu ? prod.retenu.puissance : null);
  }
  function rappels() {
    const p = reseau.parametres, pr = reseau.production, u = p.usage, erp = !!p.erp, l = [];
    l.push({ texte: "Température aux points de puisage : 50 °C au plus dans les pièces destinées à la toilette, 60 °C au plus dans les autres pièces" + (erp ? ", jusqu'à 90 °C en certains points signalés des cuisines et buanderies" : "") + ".", source: "arrêté du 23 juin 1978 modifié, art. 36 § 1" });
    l.push({ texte: "Au-delà de 3 litres entre la mise en distribution et le puisage le plus éloigné : 50 °C au moins en tout point de la distribution, tubes finaux de 3 litres au plus exceptés.", source: "arrêté du 23 juin 1978 modifié, art. 36 § 2" });
    const V = pr.type !== "instantanee" && prod && prod.retenu ? prod.retenu.volume : null;
    if (V != null && V >= 400) l.push({ texte: `Stockage de ${fmt(V)} l, ballons de préchauffage exclus : 55 °C au moins en permanence en sortie, ou élévation de la température au moins une fois par 24 heures pendant la durée de l'annexe 1 (2 min à 70 °C ou plus, 4 min à 65 °C, 60 min à 60 °C).`, source: "arrêté du 23 juin 1978 modifié, art. 36 § 2 et annexe 1" });
    if (p.mode === "boucle") l.push({ texte: "Installation collective : dispositifs de contrôle de la température au départ, au retour et sur les boucles les plus défavorisées hydrauliquement, et dispositif de contrôle du débit en retour de boucle.", source: "NF DTU 60.1 P1-1-1, § 4.5.2" });
    if (u === "sante" || u === "enseignement") l.push({ texte: "Points d'eau demandant une attention accrue (hôpitaux, écoles, résidences pour personnes âgées) : mitigeurs thermostatiques avec limiteur de température maximale, 43 °C au plus recommandés ; 38 °C au plus aux douches des écoles maternelles et de certaines parties de maternité.", source: "NF EN 806-2, § 9.3.2" });
    if (erp || u === "sante" || u === "hotel") l.push({ texte: "Installation collective alimentant des points d'usage à risque (douches, douchettes, bains à remous ou à jets) : surveillance par mesures de température et campagnes d'analyse de légionelles ; Legionella pneumophila sous 1 000 UFC/L à ces points" + (u === "sante" ? ", et sous la limite de détection aux points accessibles aux patients identifiés comme particulièrement vulnérables" : "") + ".", source: "arrêté du 1er février 2010 modifié, art. 1er à 4" });
    if (erp) {
      l.push({ texte: "Calorifuges des canalisations et récipients d'eau sanitaire : M1 ou CL-s3, d0 dans les locaux et dégagements accessibles au public, M3 ou DL-s3, d0 ailleurs.", source: "arrêté du 25 juin 1980 modifié, art. CH 27" });
      const phi = puissanceProduction();
      l.push({ texte: "Local de production : au-delà de 70 kW de puissance utile totale, un local d'appareils à combustion relève de l'article CH 5 et un local d'appareils électriques est assimilable à une sous-station (CH 11) ; jusqu'à 70 kW, combustion selon l'article CH 6 ; pompe à chaleur selon l'article CH 35." + (phi ? ` Production calculée : ${fmt(phi, 1)} kW${phi > 70 ? ", au-delà de 70 kW" : ""}.` : ""), source: "arrêté du 25 juin 1980 modifié, art. CH 26" });
    }
    return l;
  }
  function rappelsPage() {
    $("rappels").innerHTML = rappels().map(x => `<li>${esc(x.texte.replace(/\.$/, ""))} <i>(${esc(x.source)})</i>.</li>`).join("");
  }

  /* ---------------- circulateur existant */
  function verdictCirculateur() {
    const r = resultat, c = reseau.parametres.circExistant || {};
    const q = Number(c.debit) > 0 ? Number(c.debit) : null, h = Number(c.hmt) > 0 ? Number(c.hmt) : null;
    if (!(r && r.mode === "boucle" && r.boucles.length) || (q == null && h == null)) return null;
    const l = [], ecart = (a, b) => `${a >= b ? "+" : ""}${fmt((a - b) / b * 100, 0)} %`;
    if (q != null) l.push({ ok: q + 1e-9 >= r.debitTotal, texte: `Débit : ${fmt(q, 2)} m³/h pour ${fmt(r.debitTotal, 2)} m³/h calculés (${ecart(q, r.debitTotal)})` });
    if (h != null) l.push({ ok: h + 1e-9 >= r.hmtPa / 1000, texte: `Hauteur : ${fmt(h, 1)} kPa pour ${kPa(r.hmtPa)} kPa calculés (${ecart(h, r.hmtPa / 1000)})` });
    return l;
  }
  function circulateurExistant() {
    const v = verdictCirculateur();
    $("circVerdict").innerHTML = v ? `<ul class="alertes">${v.map(x => `<li class="${x.ok ? "ok" : "haute"}">${esc(x.texte)} : ${x.ok ? "suffisant" : "insuffisant"}.</li>`).join("")}</ul><p class="hint">Le point de fonctionnement calculé doit se trouver sous la courbe débit-hauteur du circulateur, donnée du fabricant.</p>` : "";
  }

  /* ---------------- scénarios */
  const cacheComparaison = new Map();
  function resultatsScenario(sc) {
    if (sc === reseau) return { r: resultat, pr: prod };
    const cle = JSON.stringify(sc);
    if (!cacheComparaison.has(cle)) {
      const r = D.calculerReseau(entree(sc));
      cacheComparaison.set(cle, { r, pr: P.calculer(sc.production, r, sc.parametres) });
      if (cacheComparaison.size > 20) cacheComparaison.delete(cacheComparaison.keys().next().value);
    }
    return cacheComparaison.get(cle);
  }
  function comparaison() {
    const sc = etat.scenarios;
    $("blocComparaison").hidden = sc.length < 2;
    if (sc.length < 2) return;
    $("tabComparaison").innerHTML = `<thead><tr><th class="g">Scénario</th><th>Besoin (kWh/j)</th><th class="g">Production</th><th>Pertes du réseau (W)</th><th>Circulateur</th><th class="g">Points à voir</th></tr></thead><tbody>` +
      sc.map((s, i) => {
        const { r, pr } = resultatsScenario(s), q = s.production;
        const prodTxt = !q.postes.length ? "non saisie" : q.type === "instantanee" ? (pr.puissanceN != null ? `sans stockage, ${fmt(pr.puissanceN, 1)} kW` : "à compléter")
          : pr.retenu && pr.retenu.puissance != null ? `${q.type === "charge" ? "à charge" : "mélangé"}, ${fmt(pr.retenu.volume)} l, ${fmt(pr.retenu.puissance, 1)} kW` : "à compléter";
        const boucle = r.mode === "boucle" && r.boucles.length;
        const nH = r.erreurs.length + r.alertes.filter(a => a.niveau === "haute").length + (q.postes.length ? pr.erreurs.length + pr.alertes.filter(a => a.niveau === "haute").length : 0);
        const nM = r.alertes.filter(a => a.niveau === "moyenne").length + (q.postes.length ? pr.alertes.filter(a => a.niveau === "moyenne").length : 0);
        return `<tr class="clic${i === etat.actif ? " choisi" : ""}" data-sc="${i}"><td class="g">${esc(s.nom)}</td><td>${q.postes.length ? fmt(pr.besoinJour, 1) : "-"}</td><td class="g">${esc(prodTxt)}</td>` +
          `<td>${r.troncons && Object.keys(r.troncons).length ? fmt(r.pertes, 0) : "-"}</td><td>${boucle ? `${fmt(r.debitTotal, 2)} m³/h, ${kPa(r.hmtPa)} kPa` : MODES[r.mode]}</td>` +
          `<td class="g ${nH ? "haute" : nM ? "moyenne" : ""}">${nH ? `${nH} alerte${nH > 1 ? "s" : ""}` : nM ? `${nM} point${nM > 1 ? "s" : ""} d'attention` : "aucune alerte"}</td></tr>`;
      }).join("") + "</tbody>";
  }
  $("tabComparaison").addEventListener("click", e => { const tr = e.target.closest("tr[data-sc]"); if (tr) afficherScenario(Number(tr.dataset.sc)); });
  function listeScenarios() {
    $("listeScenarios").innerHTML = etat.scenarios.map((s, i) => `<button type="button" data-sc="${i}" aria-pressed="${i === etat.actif}">${esc(s.nom)}</button>`).join("");
    $("nomScenario").value = reseau.nom || "";
    $("bSupprimerSc").disabled = etat.scenarios.length < 2;
  }
  function afficherScenario(i) {
    etat.actif = i; reseau = etat.scenarios[i];
    syn.normaliser(); syn.sel = { type: "noeud", id: (reseau.noeuds.find(n => n.type === "source") || {}).id };
    parametres(); P.remplir(reseau.production); cleProd = ""; recalculer(); panneau();
    P.afficher(prod, reseau.production, true);
    listeScenarios();
    if (!$("onglet-reseau").hidden) syn.cadrer(); else cadre = false;
  }
  $("listeScenarios").addEventListener("click", e => { const b = e.target.closest("[data-sc]"); if (b) afficherScenario(Number(b.dataset.sc)); });
  $("nomScenario").addEventListener("input", e => {
    reseau.nom = e.target.value; memoriser();
    const b = $("listeScenarios").querySelector(`[data-sc="${etat.actif}"]`); if (b) b.textContent = reseau.nom;
    comparaison();
  });
  $("bDupliquer").addEventListener("click", () => {
    const c = JSON.parse(JSON.stringify(Object.assign({}, reseau, { affaire: undefined })));
    c.nom = `${reseau.nom} (copie)`;
    etat.scenarios.splice(etat.actif + 1, 0, c);
    afficherScenario(etat.actif + 1);
    message("Scénario dupliqué : les modifications ne touchent plus que la copie.");
  });
  $("bSupprimerSc").addEventListener("click", () => {
    if (etat.scenarios.length < 2 || !confirm(`Supprimer le scénario "${reseau.nom}" ?`)) return;
    etat.scenarios.splice(etat.actif, 1);
    afficherScenario(Math.max(0, etat.actif - 1));
  });

  function hypotheses() {
    const p = reseau.parametres, m = p.mode;
    const l = [];
    if (m === "boucle") l.push(
      `Calcul sans puisage, objectif au-dessus de 50 °C en tout point ; départ ${fmt(p.tDepart, 0)} °C, chute de calcul ${fmt(p.dThetaCal, 1)} K (NF DTU 60.11 P1-2, § 5 ; NF EN 806-2, § 9.2.1).`,
      "Coefficient Ul de chaque canalisation par la formule (1), h_e = 10 W/(m².K) ; un calorifuge donné par sa classe prend le Ul maximal de la classe (NF EN 12828+A1, tableau C.2).",
      "Pertes Q = Ul.L.(θe - θa) et chutes de température Δθ = Q / (1 160 q), q en m³/h (formules 2 à 4), tronçon par tronçon, températures moyennes recalculées jusqu'à convergence.",
      "Débit de chaque boucle sur la moitié de la chute de calcul ; retour de boucle entre 0,2 et 0,5 m/s, en partant du diamètre minimal ; retour du collecteur sous 1 m/s ; reprise des boucles si la chute au point le plus froid du collecteur retour dépasse la chute de calcul (§ 5.4.2 à 5.4.8).",
      `Pertes de charge par la formule simplifiée J = 5,65 V^1,896 / D^1,276 (rugosité 0,1 mm, § 5.5), majorées de ${fmt(p.singulieres, 0)} % pour les singularités (§ 5.4.9) ; hauteur manométrique sur le circuit le plus défavorisé (§ 5.4.11).`,
      "Retour de chaque boucle : une canalisation de la longueur de son aller, du matériau et du calorifuge de son premier tronçon, dans l'ambiance moyenne de l'aller pondérée par les longueurs, sauf saisie ; retour de chaque collecteur sur le même chemin que son aller.");
    if (m === "tracage") l.push(
      `Ruban chauffant posé sur l'aller, sans retour ni circulation (NF DTU 60.1 P1-1-1, § 4.5.2) ; pertes à compenser à ${fmt(p.tMaintien, 0)} °C par les formules (1) et (2) du NF DTU 60.11 P1-2.`,
      "Un calorifuge donné par sa classe prend le Ul maximal de la classe (NF EN 12828+A1, tableau C.2).");
    if (m === "sans") l.push("Sans maintien en température : le volume d'eau entre la production et chaque bout de ligne reste de 3 litres au plus (arrêté du 23 juin 1978 modifié, art. 36 § 2).");
    if (m !== "sans") l.push("Conductivité des tubes : NF EN ISO 10456, tableau 3 ; PEX, PB et multicouche pris comme le polyéthylène haute densité, faute de valeur au tableau (hypothèse retenue).");
    l.push("Diamètres des tubes : tableaux 4 à 11 du NF DTU 60.11 P1-1 ; diamètres minimaux des retours : NF DTU 60.11 P1-2, § 4.2.");
    if (m === "boucle") l.push("Antenne non maintenue : 8 m au plus (NF DTU 60.11 P1-2, § 4.3) et 3 litres au plus (arrêté du 23 juin 1978 modifié, art. 36 § 2).");
    return l;
  }

  /* ---------------- panneau de sélection */
  function champ(lib, html, aide, pleine) {
    html = html.replace(/^<(input|select)/, `<$1 aria-label="${esc(lib)}"`);
    return `<div class="fld${pleine ? " pleine" : ""}"><span class="intitule"${aide ? ` data-aide="${aide}"` : ""}>${lib}</span>${html}</div>`;
  }
  function grilleMat(val, avecDefaut, attr) {
    attr = attr || "data-mat";
    const p = reseau.parametres;
    const carte = (id, nom, det, choisi, vue) => `<button type="button" class="mat-carte" ${attr}="${id}" aria-pressed="${choisi}" title="${esc(nom)}">${MATERIAUX_SVG.rendu(vue, 104, 60)}<span class="mat-nom">${esc(nom)}</span><span class="mat-det">${det}</span></button>`;
    let h = avecDefaut ? carte("", "Par défaut", esc(D.MATERIAUX[p.materiau].nom), val === "", p.materiau) : "";
    for (const [id, m] of Object.entries(D.MATERIAUX)) h += carte(id, m.nom, "λ " + fmt(m.lambda, m.lambda < 1 ? 2 : 0) + " W/(m.K)", val === id, id);
    return h;
  }
  /* Calorifuge : choix du mode et valeurs ; cle distingue les blocs d'un même panneau. */
  function blocIsolant(iso, cle, defaut) {
    const t = iso ? iso.type : "";
    let h = `<select data-iso="${cle}" data-k="type">${defaut ? `<option value="" ${!iso ? "selected" : ""}>${esc(defaut)}</option>` : ""}` +
      [["classe", "Classe d'isolation"], ["lambda", "λ et épaisseur"], ["ul", "Ul connu"], ["nu", "Tube nu"]].map(([v, l]) => `<option value="${v}" ${t === v ? "selected" : ""}>${l}</option>`).join("") + `</select>`;
    if (t === "classe") h += `<div class="sous" style="margin-top:6px"><select data-iso="${cle}" data-k="classe" aria-label="Classe">${[1, 2, 3, 4, 5, 6].map(k => `<option value="${k}" ${Number(iso.classe) === k ? "selected" : ""}>Classe ${k}</option>`).join("")}</select></div>`;
    if (t === "lambda") h += `<div class="sous" style="margin-top:6px"><div class="ligne"><input type="number" step="0.001" min="0.01" data-iso="${cle}" data-k="lambda" value="${iso.lambda ?? ""}" aria-label="Conductivité de l'isolant"><span class="unite">W/(m.K)</span></div><div class="ligne"><input type="number" step="1" min="0" data-iso="${cle}" data-k="epaisseur" value="${iso.epaisseur ?? ""}" aria-label="Épaisseur de l'isolant"><span class="unite">mm</span></div></div>`;
    if (t === "ul") h += `<div class="sous" style="margin-top:6px"><div class="ligne"><input type="number" step="0.001" min="0" data-iso="${cle}" data-k="ul" value="${iso.ul ?? ""}" aria-label="Ul"><span class="unite">W/(m.K)</span></div></div>`;
    return h;
  }
  /* Lie les champs data-iso="cle" : lire() rend l'objet courant (ou undefined), ecrire(o) le pose. */
  function lierIsolant(el, cle, lire, ecrire, redessiner) {
    el.querySelectorAll(`[data-iso="${cle}"]`).forEach(inp => inp.addEventListener(inp.tagName === "SELECT" ? "change" : "input", () => {
      const k = inp.dataset.k;
      if (k === "type") {
        if (!inp.value) ecrire(undefined);
        else ecrire(Object.assign({ classe: 4, lambda: 0.035, epaisseur: 30, ul: 0.25 }, lire() || reseau.parametres.isolant, { type: inp.value }));
        recalculer(); redessiner();
      } else {
        const o = Object.assign({}, lire()); o[k] = inp.tagName === "SELECT" ? Number(inp.value) : inp.value; ecrire(o); recalculer();
      }
    }));
  }

  function blocTroncon(t) {
    const p = reseau.parametres, r = resultat && resultat.troncons[t.id];
    const mat = t.materiau || p.materiau, M = D.MATERIAUX[mat];
    const tubeSel = M.tubes.find(c => c.tube === t.tube);
    let tubes = `<option value="">Par défaut (${esc(D.tubeParDefaut(mat))})</option>` + M.tubes.map(c => `<option value="${esc(c.tube)}" ${t.tube === c.tube ? "selected" : ""}>${esc(c.tube)} (di ${fmt(c.di, 1)})</option>`).join("");
    let h = `<section class="sel-bloc"><h3>Tronçon ${esc(t.id)} <span class="sel-de">${esc(nomNoeud(t.de))} vers ${esc(nomNoeud(t.vers))}${r ? ", " + ROLES[r.role] : ""}</span></h3><div class="grid2">` +
      champ("Longueur (m)", `<input type="number" min="0" step="0.5" data-t="longueur" value="${t.longueur ?? ""}">`) +
      champ("Ambiance (°C)", `<input type="number" step="1" data-t="ta" value="${t.ta ?? ""}" placeholder="${fmt(p.ta, 0)} par défaut">`, "ambiance") +
      champ("Matériau", `<div class="mat-grille">${grilleMat(t.materiau || "", true)}</div>`, null, true) +
      champ("Diamètre de l'aller", `<select data-t="tube">${tubes}</select>`, "diametre", true) +
      (tubeSel && tubeSel.de == null ? champ("Diamètre extérieur (mm)", `<input type="number" step="0.1" min="0" data-t="dext" value="${t.dext ?? ""}">`, "dext") : "") +
      (!r || r.role !== "antenne" ? champ("Calorifuge", blocIsolant(t.isolant, "t", "Par défaut : " + libIsolant(p.isolant)), "isolant", true) : "") +
      `</div>`;
    if (r && r.role === "collecteur") {
      const R = t.retour || {}, cat = D.catalogue(mat);
      h += `<h3 style="margin-top:14px">Retour du collecteur</h3><div class="grid2">` +
        champ("Longueur (m)", `<input type="number" min="0" step="0.5" data-tr="longueur" value="${R.longueur ?? ""}" placeholder="${fmt(t.longueur, 1)}, comme l'aller">`, "retourCol") +
        champ("Diamètre", `<select data-tr="tube"><option value="">Calculé : ${esc(r.retour.tube)}</option>${cat.map(c => `<option value="${esc(c.tube)}" ${R.tube === c.tube ? "selected" : ""}>${esc(c.tube)} imposé</option>`).join("")}</select>`, "retourCol") + `</div>`;
    }
    return h + `<div id="selRes"></div></section>`;
  }
  function blocRetourBoucle(n) {
    const b = resultat && resultat.boucles.find(x => x.id === n.id), R = n.retour || {};
    const matAller = b ? resultat.troncons[b.troncons[0]].mat : reseau.parametres.materiau;
    const mat = R.materiau || matAller;
    const opts = `<option value="">${esc(D.MATERIAUX[matAller].nom)}, comme l'aller</option>` + Object.entries(D.MATERIAUX).map(([id, m]) => `<option value="${id}" ${R.materiau === id ? "selected" : ""}>${esc(m.nom)}</option>`).join("");
    const cat = D.catalogue(mat);
    const laller = b ? b.troncons.reduce((s, id) => s + resultat.troncons[id].L, 0) : null;
    return `<section class="sel-bloc"><h3>Retour de la boucle</h3><div class="grid2">` +
      champ("Longueur (m)", `<input type="number" min="0" step="0.5" data-r="longueur" value="${R.longueur ?? ""}" placeholder="${laller != null ? fmt(laller, 1) + " (aller)" : "aller"}">`, "retour") +
      champ("Ambiance (°C)", `<input type="number" step="1" data-r="ta" value="${R.ta ?? ""}" placeholder="${b ? fmt(b.taRetour, 1) + " (aller)" : "aller"}">`, "ambiance") +
      champ("Matériau", `<select data-r="materiau">${opts}</select>`, null, true) +
      champ("Diamètre", `<select data-r="tube"><option value="">Calculé${b ? " : " + esc(b.retour) : ""}</option>${cat.map(c => `<option value="${esc(c.tube)}" ${R.tube === c.tube ? "selected" : ""}>${esc(c.tube)} imposé</option>`).join("")}</select>`, "retour", true) +
      champ("Calorifuge", blocIsolant(R.isolant, "r", "Comme l'aller"), "isolant", true) +
      `</div><div id="selResBoucle"></div></section>`;
  }

  function panneau() {
    const el = $("panneau"), sel = syn.sel;
    if (!sel) {
      el.innerHTML = `<p class="vide" style="margin-top:0">Cliquez un élément du synoptique pour le modifier.</p>
        <p class="vide">Pour saisir : outil Tracer, puis partez de la production et tracez l'aller de nœud en nœud, à angle droit ; un clic sur un tronçon y pose un piquage. En réseau bouclé, le nœud en haut de chaque boucle devient une fin de boucle par le bouton "Fin de boucle" : son retour part de là. Un bout de ligne qui n'est pas une fin de boucle est une antenne, non maintenue. Suppr efface l'élément, Échap arrête un tracé.</p>`;
      return;
    }
    const ALERTES = `<ul class="alertes sel-alertes" id="selAlertes"></ul>`;
    if (sel.type === "troncon") {
      const t = troncon(sel.id);
      if (!t) { syn.sel = null; return panneau(); }
      el.innerHTML = ALERTES + blocTroncon(t) + `<button type="button" class="btn sec petit danger" data-action="supprimer" data-ico="corbeille">Supprimer le tronçon</button>`;
      lierTroncon(el, t);
    } else {
      const n = noeud(sel.id);
      if (!n) { syn.sel = null; return panneau(); }
      const nomEt = (reseau.parametres.etages[n.etage] || {}).nom || "";
      const feuille = !reseau.troncons.some(t => t.de === n.id);
      const titre = n.type === "source" ? "Production d'eau chaude" : n.type === "groupe" ? "Fin de boucle" : feuille && n.id !== "P" ? "Bout de ligne" : "Nœud";
      let h = ALERTES + `<section class="sel-bloc"><h3>${titre} <span class="sel-de">${esc(nomEt)}</span></h3><div class="grid2">` +
        champ("Nom", `<input type="text" data-n="nom" value="${esc(n.nom || "")}">`, null, n.type !== "groupe");
      if (n.type === "groupe") h += champ("Type", `<select data-n="type"><option value="groupe" selected>Fin de boucle</option><option value="noeud">Nœud</option></select>`);
      h += `</div>`;
      if (n.type === "noeud" && feuille && reseau.parametres.mode === "boucle") h += `<p class="hint">Bout de ligne : une antenne non maintenue s'il reste tel quel, ou la fin d'une boucle par le bouton "Fin de boucle".</p>`;
      if (n.type === "source") h += `<p class="hint">Température de départ, chute de calcul et pertes de charge de la production : onglet Projet et hypothèses.</p><div id="selResSource"></div>`;
      h += `</section>`;
      if (n.type === "groupe") h += reseau.parametres.mode === "boucle" ? blocRetourBoucle(n) : `<section class="sel-bloc"><p class="hint">Une fin de boucle ne compte qu'en réseau bouclé (onglet Projet et hypothèses).</p></section>`;
      const t = reseau.troncons.find(x => x.vers === n.id);
      if (t) h += blocTroncon(t);
      if (n.type !== "source") h += `<button type="button" class="btn sec petit danger" data-action="supprimer" data-ico="corbeille">Supprimer</button>`;
      el.innerHTML = h;
      el.querySelectorAll("[data-n]").forEach(inp => inp.addEventListener(inp.tagName === "SELECT" ? "change" : "input", () => {
        const k = inp.dataset.n;
        if (k === "type") {
          if (inp.value === "noeud") { if (syn.transformer(n.id, "noeud")) { delete n.seul; panneauGarde(); } }
          return;
        }
        n[k] = inp.value; recalculer();
      }));
      el.querySelectorAll("[data-r]").forEach(inp => inp.addEventListener(inp.tagName === "SELECT" ? "change" : "input", () => {
        const k = inp.dataset.r;
        n.retour = n.retour || {};
        if (inp.value === "") delete n.retour[k]; else n.retour[k] = inp.type === "number" ? Number(inp.value) : inp.value;
        if (k === "materiau") delete n.retour.tube;
        recalculer();
        if (inp.tagName === "SELECT") panneauGarde();
      }));
      lierIsolant(el, "r", () => (n.retour || {}).isolant, o => { n.retour = n.retour || {}; if (o) n.retour.isolant = o; else delete n.retour.isolant; }, panneauGarde);
      if (t) lierTroncon(el, t);
    }
    const b = el.querySelector("[data-action=supprimer]");
    if (b) b.addEventListener("click", () => syn.supprimer(sel));
    CHARTE.poserIcones(el); CHARTE.poserAides(el);
  }
  function panneauGarde() { const el = $("panneau"), y = el.scrollTop; panneau(); el.scrollTop = y; resultatSelection(); }

  function lierTroncon(el, t) {
    el.querySelectorAll("[data-mat]").forEach(b => b.addEventListener("click", () => {
      t.materiau = b.dataset.mat || undefined; delete t.tube; delete t.dext; if (t.retour) delete t.retour.tube;
      recalculer(); panneauGarde();
    }));
    el.querySelectorAll("[data-t]").forEach(inp => inp.addEventListener(inp.tagName === "SELECT" ? "change" : "input", () => {
      const k = inp.dataset.t;
      if (k === "longueur") t.longueur = Math.max(0, Number(inp.value) || 0);
      else if (inp.value === "") delete t[k];
      else t[k] = inp.type === "number" ? Number(inp.value) : inp.value;
      if (k === "tube") delete t.dext;
      recalculer();
      if (k === "tube") panneauGarde();
    }));
    el.querySelectorAll("[data-tr]").forEach(inp => inp.addEventListener(inp.tagName === "SELECT" ? "change" : "input", () => {
      const k = inp.dataset.tr;
      t.retour = t.retour || {};
      if (inp.value === "") delete t.retour[k]; else t.retour[k] = inp.type === "number" ? Number(inp.value) : inp.value;
      recalculer();
    }));
    lierIsolant(el, "t", () => t.isolant, o => { if (o) t.isolant = o; else delete t.isolant; }, panneauGarde);
  }

  const det = lignes => `<dl class="det">${lignes.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl>`;
  function resultatSelection() {
    if (!syn.sel || !resultat) return;
    const r = resultat;
    let t = null;
    if (syn.sel.type === "troncon") t = troncon(syn.sel.id);
    else t = reseau.troncons.find(x => x.vers === syn.sel.id);
    const ul = $("selAlertes");
    if (ul) {
      const ids = new Set([syn.sel.id, t && t.id].filter(Boolean));
      const al = r.alertes.filter(a => ids.has(a.cible));
      ul.innerHTML = al.map(a => `<li class="${a.niveau}">${esc(a.texte)} <i>(${esc(a.source)})</i></li>`).join("");
      ul.hidden = !al.length;
    }
    const div = $("selRes");
    if (div) {
      const x = t && r.troncons[t.id];
      if (!x) div.innerHTML = `<p class="vide">Tronçon non relié à la production.</p>`;
      else if (x.role === "antenne") div.innerHTML = det([["Rôle", "antenne, eau non maintenue"], ["Volume d'eau", `${fmt(x.volume, 2)} l`], ["Tube", `${esc(x.tube)} (di ${fmt(x.di, 1)} mm)`]]);
      else {
        const l = [["Rôle", ROLES[x.role] + (x.boucle ? ` (${esc(nomNoeud(x.boucle))})` : "")], ["Ul", `${fmt(x.ul, 3)} W/(m.K) <small>${esc(x.methodeUl)}</small>`],
          ["Pertes thermiques", `${fmt(x.Q, 0)} W, ${fmt(x.L > 0 ? x.Q / x.L : 0, 1)} W/m`]];
        if (x.q != null) l.push(["Débit", `<b>${fmt(x.q * 1000, 0)} l/h</b>`], ["Températures", `${fmt(x.tIn, 1)} puis ${fmt(x.tOut, 1)} °C`], ["Vitesse", `${fmt(x.v, 2)} m/s`],
          ["Perte de charge", `${fmt(x.j, 0)} Pa/m, ${kPa(x.dp)} kPa`]);
        if (x.retour) l.push(["Retour", `<b>${esc(x.retour.tube)}</b>, ${fmt(x.retour.v, 2)} m/s`], ["Retour : températures", `${fmt(x.retour.tIn, 1)} puis ${fmt(x.retour.tOut, 1)} °C`], ["Retour : pertes", `${fmt(x.retour.Q, 0)} W, ${kPa(x.retour.dp)} kPa`]);
        div.innerHTML = det(l);
      }
    }
    const db = $("selResBoucle");
    if (db) {
      const b = r.boucles.find(x => x.id === syn.sel.id);
      db.innerHTML = !b ? `<p class="vide">${r.erreurs.length ? esc(r.erreurs[0]) : "Boucle hors calcul."}</p>` : det([
        ["Débit de la boucle", `<b>${fmt(b.debit * 1000, 0)} l/h</b> <small>(${fmt(b.debit, 3)} m³/h)</small>`],
        ["Chute visée", `${fmt(b.chuteVisee, 2)} K${b.plancherVitesse ? " <small>débit porté à 0,2 m/s</small>" : ""}`],
        ["Retour", `<b>${esc(D.MATERIAUX[b.matRetour].nom)} ${esc(b.retour)}</b>, ${fmt(b.vRetour, 2)} m/s`],
        ["θ entrée, fin aller, fin retour", `${fmt(b.tEntree, 1)} ; ${fmt(b.tFin, 1)} ; ${fmt(b.tRetour, 1)} °C`],
        ["Pertes aller, retour", `${fmt(b.pertesAller, 0)} ; ${fmt(b.pertesRetour, 0)} W`],
        ["ΔP du circuit", `${kPa(b.dpCircuit)} kPa${b.id === r.circuitDefavorise ? " <small>(le plus défavorisé)</small>" : ""}`],
        ["ΔP à créer sur la vanne", `<b>${kPa(b.dpVanne)} kPa</b>`]]);
    }
    const ds = $("selResSource");
    if (ds) ds.innerHTML = r.mode === "boucle" && r.boucles.length ? det([["Débit du circulateur", `<b>${fmt(r.debitTotal, 2)} m³/h</b>`], ["Hauteur manométrique", `${kPa(r.hmtPa)} kPa (${fmt(r.hmtmCE, 2)} mCE)`],
      ["Retour à la production", `${fmt(r.tRetourProduction, 1)} °C`], ["Pertes du réseau", `${fmt(r.pertes, 0)} W`]])
      : r.mode === "tracage" ? det([["Puissance de ruban", `${fmt(r.pertes, 0)} W`]]) : "";
  }

  /* ---------------- paramètres et niveaux */
  function parametres() {
    const p = reseau.parametres;
    $("pMode").value = p.mode; $("pUsage").value = p.usage;
    $("pDepart").value = p.tDepart; $("pChute").value = p.dThetaCal; $("pMaintien").value = p.tMaintien;
    $("pTa").value = p.ta; $("pSing").value = p.singulieres; $("pGen").value = p.pdcGenerateur; $("pPonct").value = p.pdcSingulieres;
    $("pExistant").checked = !!p.existant; $("pERP").checked = !!p.erp;
    $("pCircQ").value = (p.circExistant || {}).debit || ""; $("pCircH").value = (p.circExistant || {}).hmt || "";
    $("pMateriau").innerHTML = grilleMat(p.materiau, false);
    isolantParDefaut();
    visibilite();
    niveaux();
  }
  function isolantParDefaut() {
    const el = $("pIsolant");
    el.innerHTML = blocIsolant(reseau.parametres.isolant, "p", null);
    lierIsolant(el, "p", () => reseau.parametres.isolant, o => { reseau.parametres.isolant = o || { type: "classe", classe: 4 }; }, () => { isolantParDefaut(); panneauGarde(); });
  }
  function visibilite() {
    const m = reseau.parametres.mode;
    $("fldChute").hidden = m !== "boucle"; $("fldMaintien").hidden = m !== "tracage";
    for (const id of ["fldSing", "fldGen", "fldPonct"]) $(id).hidden = m !== "boucle";
    $("bFin").hidden = m !== "boucle";
    $("aideMode").textContent = m === "boucle" ? "Débits, retours, températures et circulateur selon le NF DTU 60.11 P1-2 (§ 5) : tracez l'aller et marquez la fin de chaque boucle."
      : m === "tracage" ? "Pas de retour : la puissance du ruban compense les pertes de l'aller à la température maintenue (NF DTU 60.1 P1-1-1, § 4.5.2)."
      : "Ni retour ni ruban : contrôle du volume d'eau jusqu'à chaque puisage, 3 litres au plus (arrêté du 23 juin 1978, art. 36 § 2).";
  }
  $("pMateriau").addEventListener("click", e => {
    const b = e.target.closest("[data-mat]"); if (!b) return;
    reseau.parametres.materiau = b.dataset.mat; $("pMateriau").innerHTML = grilleMat(b.dataset.mat, false); recalculer(); panneau();
  });
  const lies = { pMode: "mode", pUsage: "usage", pDepart: "tDepart", pChute: "dThetaCal", pMaintien: "tMaintien", pTa: "ta", pSing: "singulieres", pGen: "pdcGenerateur", pPonct: "pdcSingulieres" };
  for (const [id, k] of Object.entries(lies)) $(id).addEventListener($(id).tagName === "SELECT" ? "change" : "input", e => {
    reseau.parametres[k] = e.target.type === "number" ? (Number(e.target.value) || 0) : e.target.value;
    if (k === "mode") visibilite();
    recalculer(); panneau();
  });
  $("pExistant").addEventListener("change", e => { reseau.parametres.existant = e.target.checked; recalculer(); });
  $("pUsage").addEventListener("change", e => { reseau.parametres.erp = erpParDefaut(e.target.value); $("pERP").checked = reseau.parametres.erp; rappelsPage(); memoriser(); });
  $("pERP").addEventListener("change", e => { reseau.parametres.erp = e.target.checked; rappelsPage(); memoriser(); });
  for (const [id, k] of [["pCircQ", "debit"], ["pCircH", "hmt"]]) $(id).addEventListener("input", e => {
    reseau.parametres.circExistant = Object.assign({ debit: "", hmt: "" }, reseau.parametres.circExistant, { [k]: e.target.value === "" ? "" : Number(e.target.value) });
    circulateurExistant(); memoriser();
  });

  function niveaux() {
    const et = reseau.parametres.etages;
    $("listeEtages").innerHTML = et.map((e, i) => `<tr><td><input type="text" data-e="${i}" data-k="nom" value="${esc(e.nom)}" aria-label="Nom du niveau"></td>
      <td><input type="number" step="0.1" data-e="${i}" data-k="altitude" value="${e.altitude}" aria-label="Altitude"></td></tr>`).reverse().join("");
    $("listeEtages").querySelectorAll("input").forEach(inp => inp.addEventListener("input", () => {
      const e = et[Number(inp.dataset.e)];
      e[inp.dataset.k] = inp.dataset.k === "altitude" ? Number(inp.value) || 0 : inp.value;
      recalculer();
    }));
  }
  $("bAjoutEtage").addEventListener("click", () => {
    const et = reseau.parametres.etages, der = et[et.length - 1];
    et.push({ nom: "R+" + (et.length - 1), altitude: Math.round(((der ? der.altitude : 0) + 3) * 10) / 10 });
    niveaux(); recalculer(); syn.cadrer();
  });
  $("bRetireEtage").addEventListener("click", () => {
    const et = reseau.parametres.etages;
    if (et.length <= 1) return;
    const i = et.length - 1;
    if (reseau.noeuds.some(n => n.etage === i)) { message("Ce niveau porte encore des éléments : les déplacer d'abord."); return; }
    et.pop(); niveaux(); recalculer(); syn.cadrer();
  });

  /* ---------------- fin de boucle */
  $("bFin").addEventListener("click", () => {
    if (!syn.possibles().seul.ok) return;   // le synoptique a déjà dit pourquoi
    const n = noeud(syn.sel.id);
    n.seul = true;
    if (!syn.transformer(n.id, "groupe")) { delete n.seul; return; }
    panneauGarde();
  });

  /* ---------------- fichiers */
  $("bCadrer").addEventListener("click", () => syn.cadrer());
  /* Remplace tout le projet : un réseau seul (un scénario) ou un état complet. */
  function remplacerEtat(e) {
    etat = e; cacheComparaison.clear();
    initAffaire();
    afficherScenario(etat.actif);
  }
  const remplacer = r => remplacerEtat(normaliserEtat({ affaire: r.affaire, scenarios: [r], actif: 0 }));
  const plusieurs = () => etat.scenarios.length > 1 ? ` et ses ${etat.scenarios.length} scénarios` : "";
  $("bNouveau").addEventListener("click", () => { if (confirm(`Effacer le projet en cours${plusieurs()} ?`)) remplacer(vierge()); });
  $("bExemple").addEventListener("click", () => { if ((!reseau.troncons.length && etat.scenarios.length < 2) || confirm(`Remplacer le projet en cours${plusieurs()} par l'exemple ?`)) remplacer(exemple()); });
  $("bEnregistrer").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(serialiser(), null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = ((etat.affaire && etat.affaire.projet) || reseau.projet || "projet").replace(/[\\/:*?"<>|]+/g, "_") + " - ECS.json";
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $("bOuvrir").addEventListener("click", () => $("fichier").click());
  $("fichier").addEventListener("change", async e => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    try {
      const e2 = normaliserEtat(JSON.parse(await f.text()));
      if (!e2 || (!Array.isArray(e2.scenarios))) throw new Error();
      if (etat.scenarios.length > 1 && !confirm(`Remplacer le projet en cours${plusieurs()} par ce fichier ?`)) return;
      remplacerEtat(e2);
    } catch (err) { message("Ce fichier n'est pas un projet de la calculette ECS."); }
  });

  /* ---------------- note de calcul */
  const NB = window.NOTE_B27;
  function initAffaire() {
    etat.affaire = NB.affaireParDefaut(etat.affaire);
    const a = etat.affaire;
    if (!a.projet) a.projet = (etat.scenarios.find(r => r.projet) || {}).projet || "";
    const change = k => { if (k === "projet") etat.scenarios.forEach(r => { r.projet = a.projet; }); memoriser(); };
    NB.formulaireAffaire($("formAffaire"), a, change, ["projet", "lieu", "etabli", "indice"]);
    NB.formulaireAffaire($("formNote"), a, change, ["phase", "numero", "reference", "date", "moa", "moaAdresse", "archi", "archiAdresse", "verifie"]);
  }
  function noteECS() {
    const r = resultat, p = reseau.parametres, a = etat.affaire, m = r.mode, pr = reseau.production;
    const avecProd = pr.postes.length > 0, avecReseau = reseau.troncons.length > 0;
    const n = new NoteB27(a, avecProd ? (avecReseau ? "Production et maintien en température de l'eau chaude sanitaire" : "Production d'eau chaude sanitaire") : "Maintien en température de l'eau chaude sanitaire", avecProd ? "ECS" : "bouclage ECS");
    const boucle = m === "boucle" && r.boucles.length > 0;
    n.titre1("Objet");
    const objet = [];
    if (avecProd) objet.push(`La présente note détermine les besoins journaliers d'eau chaude sanitaire de l'opération et dimensionne sa production (${pr.type === "instantanee" ? "puissance d'une production sans stockage" : "couple volume de stockage et puissance du générateur"}) selon la NF EN 12831-3.`);
    if (avecReseau) objet.push(m === "boucle" ? `${avecProd ? "Elle" : "La présente note"} dimensionne le réseau bouclé d'eau chaude sanitaire de l'opération : pertes thermiques, débits de bouclage, diamètres des retours, températures, pertes de charge, circulateur et équilibrage des boucles.`
      : m === "tracage" ? `${avecProd ? "Elle" : "La présente note"} dimensionne le maintien en température de l'eau chaude sanitaire de l'opération par ruban chauffant : pertes thermiques de l'aller et puissance à compenser.`
      : `${avecProd ? "Elle" : "La présente note"} vérifie que la distribution d'eau chaude sanitaire de l'opération peut se passer de maintien en température.`);
    n.para(objet.join(" "));
    const cp = avecProd ? P.conclusion(prod, pr) : null;
    if (avecProd && !avecReseau) { if (prod.retenu && prod.retenu.puissance != null) n.chiffresCles([[fmt(prod.retenu.volume), "l", "stockage"], [fmt(prod.retenu.puissance, 1), "kW", "puissance du générateur"], [fmt(prod.besoinJour, 1), "kWh/j", "besoin journalier"]]); }
    else if (boucle) n.chiffresCles([[fmt(r.debitTotal, 2), "m³/h", "débit du circulateur"], [fmt(r.hmtPa / 1000, 1), "kPa", "hauteur manométrique"], [fmt(r.pertes, 0), "W", "pertes thermiques du réseau"], [fmt(r.pointFroid.t, 1), "°C", "point le plus froid"]]);
    else if (m === "tracage") n.chiffresCles([[fmt(r.pertes, 0), "W", "puissance de ruban"], [fmt(r.tMaintien, 0), "°C", "température maintenue"]]);

    n.titre1("Hypothèses et méthode");
    n.titre2("Textes de référence");
    const textes = [];
    if (avecProd) textes.push("NF EN 12831-3 (juillet 2017) : besoins en eau chaude sanitaire et dimensionnement de la production, par les courbes cumulées des besoins et de la fourniture ; annexe B informative, appliquée faute d'annexe nationale.");
    if (avecReseau && m !== "sans") textes.push("NF DTU 60.11 P1-2 (août 2013) : conception et dimensionnement des réseaux bouclés et tracés d'eau chaude sanitaire ; domaine : bâtiments d'habitation et de bureaux (§ 1).");
    textes.push("Arrêté du 23 juin 1978 modifié, art. 36 : 50 °C au moins en tout point d'une distribution dont le volume dépasse 3 litres, hors tubes finaux de 3 litres au plus ; stockage de 400 litres ou plus à 55 °C au moins en sortie ou élévation quotidienne de température.");
    if (avecReseau) textes.push("NF EN 806-2 (novembre 2005), § 9.2.1 : écart de 5 K au plus entre aller et retour au chauffe-eau.",
      "NF DTU 60.1 P1-1-1 (décembre 2012, amendement A1 de décembre 2019), § 4.2.2 et § 4.5.2 : acier galvanisé, maintien en température, calorifuge.",
      "NF EN 12828+A1 (mai 2014), annexe C : classes d'isolation des canalisations.",
      "NF EN ISO 10456 (juin 2008), tableau 3 : conductivité des matériaux des tubes.",
      "NF DTU 60.11 P1-1 (août 2013), tableaux 4 à 11 : diamètres des tubes.");
    if (avecReseau && p.existant) textes.push("Arrêté du 3 mai 2007 modifié, art. 22 : canalisations hors volume chauffé, classe 3 au moins en travaux sur l'existant.");
    n.puces(textes);
    if (avecReseau && !["habitation", "bureaux"].includes(p.usage) && m !== "sans") n.encadre("Le bâtiment sort du domaine du NF DTU 60.11 P1-2 (habitation et bureaux, § 1) : la méthode est appliquée par extension.", "Domaine", "info");
    if (avecReseau) {
    n.titre2(avecProd ? "Données d'entrée du réseau" : "Données d'entrée");
    const d = [["Mode de maintien en température", MODES[m], "choix du projet"], ["Température de départ de la production", fmt(p.tDepart, 0) + " °C", "choix du projet"]];
    if (m === "boucle") d.push(["Chute de calcul Δθe,cal", fmt(p.dThetaCal, 1) + " K", "5 K au plus (NF EN 806-2, § 9.2.1)"]);
    if (m === "tracage") d.push(["Température maintenue par le ruban", fmt(p.tMaintien, 0) + " °C", "50 °C au moins (art. 36)"]);
    d.push(["Matériau par défaut", D.MATERIAUX[p.materiau].nom, "choix du projet"], ["Calorifuge par défaut", libIsolant(p.isolant), "choix du projet"],
      ["Ambiance par défaut", fmt(p.ta, 0) + " °C", "locaux traversés"]);
    if (m === "boucle") d.push(["Pertes de charge singulières", fmt(p.singulieres, 0) + " % des pertes linéaires", "environ 10 % (§ 5.4.9)"],
      ["Perte de charge de la production", fmt(Number(p.pdcGenerateur) || 0, 1) + " kPa", "donnée du fabricant"], ["Organes du circuit", fmt(Number(p.pdcSingulieres) || 0, 1) + " kPa", "donnée du fabricant"]);
    d.push(["Type de bâtiment", USAGES[p.usage] + (p.erp ? ", établissement recevant du public" : ""), "programme"]);
    n.tableau(["Donnée", "Valeur", "Origine"], d, { largeurs: [42, 26, 32] });
    }
    n.titre2("Méthode");
    n.puces([...(avecProd ? P.hypotheses(prod, pr) : []), ...(avecReseau ? hypotheses() : [])].map(NB.remis));

    if (etat.scenarios.length > 1) n.encadre(`scénario "${reseau.nom}", l'un des ${etat.scenarios.length} scénarios étudiés pour l'opération.`, "Scénario", "info");
    n.titre1("Schéma de principe", true);
    const ds = donneesSchema();
    n.figureSvg(ECS_SCHEMA.svg(ds, false), (avecProd ? ECS_SCHEMA.TITRES[pr.type] + ". " : "") + (m === "boucle" ? "Retour de bouclage en tirets, repris par le circulateur." : m === "tracage" ? "Ruban chauffant posé sur l'aller." : "Distribution sans maintien en température.") + " Schéma sans échelle ; le réseau est décrit par le synoptique.");
    if (avecProd) P.note(n, prod, pr);
    if (avecReseau) {
    n.titre1("Synoptique", true);
    syn.cadrer();
    n.figureSvg(NB.copieSynoptique($("synoptique")), m === "boucle" ? "Synoptique : aller en trait plein, retour en pointillé ; par tronçon, tube de l'aller (et du retour d'un collecteur), débit et température en fin de tronçon ; à chaque fin de boucle, débit et tube du retour."
      : "Synoptique du réseau : tube et résultat par tronçon.");

    n.titre1("Résultats", true);
    if (boucle) {
      n.titre2("Boucles et équilibrage");
      n.tableau(["Boucle", "Retour", "Pertes (W)", "Chute visée (K)", "Débit (l/h)", "v retour (m/s)", "Fin du retour (°C)", "ΔP circuit (kPa)", "ΔP vanne (kPa)"],
        r.boucles.map(b => [b.nom + (b.id === r.circuitDefavorise ? " *" : ""), `${D.MATERIAUX[b.matRetour].nom} ${b.retour}, ${fmt(b.LRetour, 1)} m`, fmt(b.pertesAller + b.pertesRetour, 0), fmt(b.chuteVisee, 2),
          fmt(b.debit * 1000, 0) + (b.plancherVitesse ? " (0,2 m/s)" : ""), fmt(b.vRetour, 2), fmt(b.tRetour, 1), kPa(b.dpCircuit), kPa(b.dpVanne)]),
        { droite: [2, 3, 4, 5, 6, 7, 8], largeurs: [14, 22, 8, 9, 10, 9, 9, 9, 10], legende: "* circuit le plus défavorisé. Chute visée : chute de la boucle sur laquelle son débit est calculé (§ 5.4.2 et 5.4.8). ΔP vanne : perte de charge à créer sur l'organe d'équilibrage de la boucle (§ 5.4.10), dont le passage reste d'au moins 1 mm (§ 4.2)." });
      n.titre2("Circulateur");
      const bd = r.boucles.find(b => b.id === r.circuitDefavorise);
      n.tableau(["Poste", "Perte de charge (kPa)"], [[`Circuit le plus défavorisé, jusqu'à ${bd.nom}, singularités comprises`, kPa(r.dpMax)], ["Production", fmt(Number(p.pdcGenerateur) || 0, 1)],
        ["Organes du circuit", fmt(Number(p.pdcSingulieres) || 0, 1)], ["**Hauteur manométrique**", `**${kPa(r.hmtPa)}**`]], { droite: [1], largeurs: [70, 30], total: true });
      n.para(`Débit du circulateur : **${fmt(r.debitTotal, 2)} m³/h** (${fmt(r.debitTotal * 1000, 0)} l/h) ; hauteur manométrique : **${kPa(r.hmtPa)} kPa**, soit ${fmt(r.hmtmCE, 2)} mCE (§ 5.4.11).`);
      const vc = verdictCirculateur();
      if (vc) n.encadre(vc.map(x => `${x.texte} : ${x.ok ? "suffisant" : "**insuffisant**"}`).join(" ; ") + ". Le point de fonctionnement calculé est à placer sous la courbe du circulateur, donnée du fabricant.", "Circulateur existant", vc.every(x => x.ok) ? "ok" : "info");
    }
    n.titre2("Tronçons");
    const lignesT = [];
    for (const t of reseau.troncons) {
      const x = r.troncons[t.id];
      if (!x) continue;
      lignesT.push([t.id, ROLES[x.role], fmt(x.L, 1), `${D.MATERIAUX[x.mat].nom} ${x.tube}`, x.ul != null ? fmt(x.ul, 3) : "", x.tOut != null ? `${fmt(x.tIn, 1)} / ${fmt(x.tOut, 1)}` : "",
        x.Q != null ? fmt(x.Q, 0) : "", x.q != null ? fmt(x.q * 1000, 0) : "", x.v != null ? fmt(x.v, 2) : "", x.dp != null ? kPa(x.dp) : ""]);
      if (x.retour) lignesT.push([t.id + " retour", "retour du collecteur", fmt(x.retour.L, 1), `${D.MATERIAUX[x.retour.mat].nom} ${x.retour.tube}`, fmt(x.retour.ul, 3), `${fmt(x.retour.tIn, 1)} / ${fmt(x.retour.tOut, 1)}`,
        fmt(x.retour.Q, 0), fmt(x.q * 1000, 0), fmt(x.retour.v, 2), kPa(x.retour.dp)]);
    }
    if (boucle) for (const b of r.boucles) lignesT.push(["Retour " + b.nom, "retour de boucle", fmt(b.LRetour, 1), `${D.MATERIAUX[b.matRetour].nom} ${b.retour}`, fmt(b.ulRetour, 3), `${fmt(b.tFin, 1)} / ${fmt(b.tRetour, 1)}`,
      fmt(b.pertesRetour, 0), fmt(b.debit * 1000, 0), fmt(b.vRetour, 2), kPa(b.dpRetour)]);
    n.tableau(["Tronçon", "Rôle", "L (m)", "Tube", "Ul (W/m.K)", "θ entrée / sortie (°C)", "Pertes (W)", "Débit (l/h)", "v (m/s)", "ΔP (kPa)"], lignesT,
      { droite: [2, 4, 5, 6, 7, 8, 9], largeurs: [11, 13, 7, 17, 9, 12, 8, 8, 7, 8], legende: "Ul : coefficient de transfert linéique de la canalisation calorifugée (formule 1) ; pertes Q = Ul.L.(θe - θa) ; ΔP : pertes linéaires et singulières." });
    if (r.antennes.length) {
      n.titre2(m === "sans" ? "Volumes jusqu'aux puisages" : "Antennes non maintenues");
      n.tableau(["Depuis", "Jusqu'à", "Longueur (m)", "Volume (l)", "Contrôle"], r.antennes.map(x => [nomNoeud(x.depuis), nomNoeud(x.fin), fmt(x.longueur, 1), fmt(x.volume, 2),
        [x.volume > D.ANTENNE_VMAX + 1e-9 ? "**plus de 3 l**" : "3 l au plus", ...(m === "boucle" ? [x.longueur > D.ANTENNE_LMAX + 1e-9 ? "**plus de 8 m**" : "8 m au plus"] : [])].join(", ")]),
        { droite: [2, 3], largeurs: [24, 24, 14, 14, 24] });
    }
    }
    const al = [...(avecProd ? [...prod.erreurs.map(t => t + "."), ...prod.alertes.map(x => `${x.texte} (${x.source}).`)] : []),
      ...(avecReseau ? [...r.erreurs, ...r.alertes.map(x => `${x.texte} (${x.source}).`)] : [])];
    if (al.length) n.encadre(al.join(" "), "Points d'attention", "info");

    n.titre1("Rappels réglementaires");
    n.puces(rappels().map(x => `${x.texte.replace(/\.$/, "")} (${x.source}).`));

    n.titre1("Conclusion");
    if (cp) n.encadre(cp, "Production", prod.sim && prod.sim.assure || (pr.type === "instantanee" && !prod.erreurs.length) ? "ok" : "info");
    const sans = !r.alertes.some(x => x.niveau === "haute") && !r.erreurs.length;
    if (!avecReseau) { /* pas de réseau saisi */ }
    else if (boucle) n.encadre(`circulateur de **${fmt(r.debitTotal, 2)} m³/h** sous **${kPa(r.hmtPa)} kPa** (${fmt(r.hmtmCE, 2)} mCE) ; ${r.boucles.length} boucle${r.boucles.length > 1 ? "s" : ""} équilibrée${r.boucles.length > 1 ? "s" : ""} par des organes d'équilibrage selon le tableau ci-dessus ; pertes thermiques du réseau de ${fmt(r.pertes, 0)} W, à couvrir par la production.` +
      (sans ? ` Le point le plus froid reste à ${fmt(r.pointFroid.t, 1)} °C, au-dessus de 50 °C.` : " Voir les points d'attention."), "Retenu", sans ? "ok" : "info");
    else if (m === "tracage") n.encadre(`ruban chauffant de **${fmt(r.pertes, 0)} W** au total pour maintenir l'aller à ${fmt(r.tMaintien, 0)} °C.` + (sans ? "" : " Voir les points d'attention."), "Retenu", sans ? "ok" : "info");
    else if (m === "sans") n.encadre(sans ? "distribution sans maintien en température admise : 3 litres au plus jusqu'à chaque puisage." : "maintien en température nécessaire : voir les points d'attention.", "Retenu", sans ? "ok" : "info");
    return n;
  }
  $("bNote").addEventListener("click", () => { if (!resultat || (!reseau.troncons.length && !reseau.production.postes.length)) { message("Rien à mettre dans la note : saisissez les besoins ou tracez le réseau."); return; } noteECS().ouvrir(); });

  /* ---------------- charte des outils B27 : pastilles, synthèse, à propos, aides */
  function resumer(al) {
    const r = resultat, nH = al.filter(a => a.niveau === "haute").length, nM = al.filter(a => a.niveau === "moyenne").length;
    const p = [];
    if (prod) p.push(P.pastille(prod, reseau.production));
    if (r.mode === "boucle") p.push(r.boucles.length ? { etat: "ok", ico: "boucle", texte: `${fmt(r.debitTotal, 2)} m³/h`, titre: "Débit de bouclage" } : { etat: "attente", ico: "boucle", texte: "Débit de bouclage", titre: "Tracez l'aller et marquez les fins de boucle", onglet: "reseau" });
    if (r.mode === "boucle" && r.boucles.length) p.push({ etat: "ok", ico: "pompe", texte: `${fmt(r.hmtPa / 1000, 1)} kPa`, titre: "Hauteur manométrique du circulateur" });
    if (r.mode === "tracage" && r.pertes) p.push({ etat: "ok", ico: "thermometre", texte: `${fmt(r.pertes, 0)} W`, titre: "Puissance de ruban" });
    if (reseau.troncons.length) p.push(nH ? { etat: "ko", ico: "echec", texte: `${nH} alerte${nH > 1 ? "s" : ""}` } : nM ? { etat: "ambre", ico: "attention", texte: `${nM} point${nM > 1 ? "s" : ""} d'attention` } : { etat: "ok", ico: "succes", texte: "Aucune alerte" });
    CHARTE.resume(p);
  }
  function synthese() {
    const r = resultat, p = reseau.parametres, a = etat.affaire || {};
    const L = [];
    L.push(`Eau chaude sanitaire${a.projet ? " : " + a.projet : ""}${a.lieu ? " (" + a.lieu + ")" : ""}${etat.scenarios.length > 1 ? ", scénario " + reseau.nom : ""}`);
    const lp = P.synthese(prod, reseau.production);
    if (lp.length) { L.push(""); lp.forEach(t => L.push(t)); L.push(""); }
    if (!reseau.troncons.length) return L.join("\n");
    L.push(`Maintien en température, mode : ${MODES[r.mode]}. Départ ${fmt(p.tDepart, 0)} °C${r.mode === "boucle" ? `, chute de calcul ${fmt(p.dThetaCal, 1)} K` : r.mode === "tracage" ? `, maintien à ${fmt(p.tMaintien, 0)} °C` : ""}. Méthode : NF DTU 60.11 P1-2 (août 2013).`);
    L.push("");
    if (r.mode === "boucle" && r.boucles.length) {
      L.push(`Circulateur : ${fmt(r.debitTotal, 2)} m³/h sous ${kPa(r.hmtPa)} kPa (${fmt(r.hmtmCE, 2)} mCE).`);
      L.push(`Pertes thermiques du réseau : ${fmt(r.pertes, 0)} W ; retour à la production ${fmt(r.tRetourProduction, 1)} °C ; point le plus froid ${fmt(r.pointFroid.t, 1)} °C.`);
      L.push("");
      L.push("Boucles (débit, retour, vanne d'équilibrage) :");
      for (const b of r.boucles) L.push(`- ${b.nom} : ${fmt(b.debit * 1000, 0)} l/h, retour ${D.MATERIAUX[b.matRetour].nom} ${b.retour} à ${fmt(b.vRetour, 2)} m/s, ${kPa(b.dpVanne)} kPa à créer sur la vanne`);
    } else if (r.mode === "tracage") L.push(`Puissance de ruban : ${fmt(r.pertes, 0)} W.`);
    if (r.antennes.length) { L.push(""); L.push("Antennes non maintenues :"); for (const x of r.antennes) L.push(`- ${nomNoeud(x.depuis)} à ${nomNoeud(x.fin)} : ${fmt(x.longueur, 1)} m, ${fmt(x.volume, 2)} l`); }
    const al = [...r.erreurs, ...r.alertes.map(x => `${x.texte} (${x.source})`)];
    if (al.length) { L.push(""); L.push("Points d'attention :"); al.forEach(t => L.push("- " + t)); }
    return L.join("\n");
  }

  const APROPOS = {
    versions: [
      { v: "v25", date: "2026-11-29", titre: "Bouclage sur synoptique selon le NF DTU 60.11 P1-2",
        texte: "Nouvelle page au format des calculettes B27 : réseau tracé sur un synoptique par niveaux, fins de boucle, calcul tronçon par tronçon selon le NF DTU 60.11 P1-2 (pertes, débits, diamètres des retours, chute maximale, pertes de charge, circulateur et équilibrage), ruban chauffant et distribution sans maintien, contrôles de l'arrêté du 23 juin 1978, de la NF EN 806-2, du NF DTU 60.1 et de l'arrêté du 3 mai 2007, note de calcul à la charte B27. Onglet des besoins et de la production selon la NF EN 12831-3 : besoins journaliers par postes de l'annexe B, profil horaire, stockage à charge, mélangé ou production sans stockage, couples volume-puissance, courbes cumulées de la journée, pertes du bouclage retranchées. Scénarios comparés, vérification d'une installation existante (production et circulateur), schéma de principe et rappels réglementaires selon le bâtiment." }
    ],
    outil: [["Domaine", "production d'eau chaude sanitaire de tout bâtiment (NF EN 12831-3) ; réseaux bouclés et tracés des bâtiments d'habitation et de bureaux (NF DTU 60.11 P1-2, § 1), ailleurs par extension, signalée"],
      ["Contrôle des moteurs", "node tests/test_en12831_3.js ; node tests/test_dtu6011_p12.js"], ["Cadre normatif", "docs/cadre-normatif.md du projet"]],
    methode: `<p><b>Besoins.</b> Besoin journalier par postes, avec les valeurs de l'annexe B de la NF EN 12831-3, informative, appliquée faute d'annexe nationale : logements par les formules (B.1) à (B.5), volumes du tableau B.4, énergies du tableau B.3, litres par personne du tableau B.5 ; énergie d'un volume par la formule (19). Courbe des besoins minute par minute à partir du profil horaire des tableaux B.1 ou B.2 (§ 6.4.1).</p>
      <p><b>Production.</b> Courbe de fourniture selon la figure 14 : capacité du réservoir (formule 4, facteur de charge du tableau B.7), mise en marche à la sonde (formule 10), délai (tableau B.10), puissance nette des pertes du réservoir (formule 6, tableau B.8) et de distribution, celles du bouclage (formules 13 et 14, § 6.4.2.9) ; capacité minimale en stockage mélangé (formule 5). La fourniture doit rester au-dessus des besoins toute la journée (§ 6.4.3.3) ; sans stockage, puissance au débit de conception (formule 18, formule B.6).</p>
      <p><b>Pertes thermiques.</b> Coefficient Ul de chaque canalisation calorifugée par la formule (1) du DTU, avec h<sub>e</sub> = 10 W/(m².K) ; un calorifuge donné par sa classe prend le Ul maximal de la classe (NF EN 12828+A1, tableau C.2). Pertes Q = Ul·L·(θe - θa), chute de température Δθ = Q / (1 160 q), q en m³/h (formules 2 à 4).</p>
      <p><b>Débits et diamètres.</b> Chaque boucle est calculée sur la moitié de la chute de calcul, son retour partant du diamètre minimal du § 4.2 ; vitesse du retour entre 0,2 et 0,5 m/s, collecteur retour sous 1 m/s ; si la chute au point le plus froid du collecteur retour dépasse la chute de calcul, les boucles en amont sont reprises avec une chute réduite dans ce rapport (§ 5.4.2 à 5.4.8).</p>
      <p><b>Pertes de charge et circulateur.</b> J = 5,65·V<sup>1,896</sup>/D<sup>1,276</sup> en Pa/m (rugosité 0,1 mm, § 5.5), majorée des singularités (environ 10 %, § 5.4.9) ; hauteur manométrique sur le circuit le plus défavorisé, production et organes en plus (§ 5.4.11) ; perte de charge à créer sur la vanne de chaque autre boucle (§ 5.4.10).</p>
      <p><b>Contrôles.</b> Plus de 50 °C en tout point (DTU § 5 ; arrêté du 23 juin 1978, art. 36) ; 5 K au plus entre aller et retour au chauffe-eau (NF EN 806-2, § 9.2.1) ; Ul ≤ 3,3 d + 0,22 (§ 4.2) ; classe 3 en travaux sur l'existant hors volume chauffé (arrêté du 3 mai 2007, art. 22) ; acier galvanisé à 60 °C au plus, sans cuivre en amont ni dans la boucle (NF DTU 60.1 P1-1-1, § 4.2.2) ; antennes de 8 m (§ 4.3) et 3 litres (art. 36) au plus.</p>`,
    sources: [
      ["Besoins et production", "NF EN 12831-3 (juillet 2017), § 6 et annexe B ; exemple de calcul du FD CEN/TR 12831-4 (2019) pour le contrôle du moteur"],
      ["Méthode de calcul du bouclage", "NF DTU 60.11 P1-2 (août 2013), § 4 et § 5, formules (1) à (6), tableau 2"],
      ["Diamètres des tubes", "NF DTU 60.11 P1-1 (août 2013), tableaux 4 à 11"],
      ["Températures", "Arrêté du 23 juin 1978 modifié, art. 36 et annexe 1 ; NF EN 806-2 (novembre 2005), § 9.2.1"],
      ["Matériaux", "NF DTU 60.1 P1-1-1 (décembre 2012, A1 décembre 2019), § 4.2.2 et § 4.5.2"],
      ["Classes d'isolation", "NF EN 12828+A1 (mai 2014), annexe C, tableau C.2"],
      ["Conductivité des tubes", "NF EN ISO 10456 (juin 2008), tableau 3"],
      ["Travaux sur l'existant", "Arrêté du 3 mai 2007 modifié, art. 22"],
      ["Rappels réglementaires", "Arrêté du 1er février 2010 modifié, art. 1er à 4 ; arrêté du 25 juin 1980 modifié, art. CH 26 et CH 27 ; NF EN 806-2, § 9.3.2 ; NF DTU 60.1 P1-1-1, § 4.5.2"]
    ]
  };
  const AIDES_PAGE = {
    mode: { titre: "Maintien en température", texte: "<p><b>Réseau bouclé</b> : un retour ramène l'eau à la production et un circulateur compense les pertes ; calcul du NF DTU 60.11 P1-2 (§ 5).</p><p><b>Ruban chauffant</b> : un ruban posé sur l'aller maintient la température, sans retour (NF DTU 60.1 P1-1-1, § 4.5.2) ; sa puissance vient des formules (1) et (2) du DTU.</p><p><b>Sans maintien</b> : admis seulement si le volume d'eau jusqu'à chaque puisage reste de 3 litres au plus (arrêté du 23 juin 1978, art. 36 § 2).</p>" },
    usage: { titre: "Bâtiment", texte: "<p>Le NF DTU 60.11 P1-2 vise les bâtiments d'habitation et de bureaux (§ 1). Pour un autre bâtiment, la méthode est appliquée par extension et l'outil le signale, dans les alertes comme dans la note.</p><p>Le type de bâtiment choisit aussi les rappels réglementaires de l'onglet Résultats : mitigeurs en santé et en enseignement (NF EN 806-2, § 9.3.2), surveillance des légionelles en santé, en hôtellerie et en ERP (arrêté du 1er février 2010).</p>" },
    erp: { titre: "Établissement recevant du public", texte: "<p>Cochée d'office pour l'hôtellerie, la santé, l'enseignement, la restauration et le sport, à corriger selon le classement du bâtiment. Elle ajoute les rappels propres aux ERP : 90 °C admis en certains points signalés des cuisines et buanderies (arrêté du 23 juin 1978, art. 36), surveillance des légionelles (arrêté du 1er février 2010), calorifuges M1 ou M3 (CH 27) et local de production (CH 26).</p>" },
    scenarios: { titre: "Scénarios", texte: "<p>Variantes complètes du projet : besoins, production, hypothèses et réseau. Dupliquer le scénario affiché pour en étudier une variante (autre volume, autre mode de maintien, autre tracé) ; l'onglet Résultats les compare. L'affaire et le cartouche sont communs à tous les scénarios ; la note de calcul porte sur le scénario affiché.</p>" },
    circExistant: { titre: "Circulateur existant", texte: "<p>Débit et hauteur du circulateur en place, lus sur sa courbe au point de fonctionnement. Ils sont comparés au débit de bouclage et à la hauteur manométrique calculés (NF DTU 60.11 P1-2, § 5.4.11). La comparaison reste à confirmer sur la courbe débit-hauteur du fabricant.</p>" },
    prodExistante: { titre: "Installation existante", texte: "<p>Le volume et la puissance saisis sont ceux de la production en place : la même simulation sur la journée dit si elle assure les besoins (NF EN 12831-3, § 6.4.3.3), et les couples volume-puissance donnent la puissance nécessaire pour d'autres volumes. Sans stockage, la puissance en place est comparée à la puissance au débit de conception.</p>" },
    depart: { titre: "Température de départ", texte: "<p>Température de l'eau au départ de la production. Le calcul vise plus de 50 °C en tout point (DTU § 5) : l'arrêté du 23 juin 1978 (art. 36 § 2) impose 50 °C au moins dans toute distribution dont le volume dépasse 3 litres.</p><p>Stockage de 400 litres ou plus : 55 °C au moins en permanence en sortie, ou élévation quotidienne de température (art. 36 et annexe 1).</p>" },
    chute: { titre: "Chute de calcul", texte: "<p>Baisse de température admise entre le départ et le point le plus froid, sans puisage. Le DTU ne la fixe pas : la NF EN 806-2 (§ 9.2.1) limite à 5 K l'écart entre aller et retour au chauffe-eau, et le calcul doit garder plus de 50 °C partout (DTU § 5).</p><p>Chaque boucle est calculée sur la moitié de cette chute (§ 5.4.2), l'autre moitié restant aux collecteurs.</p>" },
    maintien: { titre: "Température maintenue", texte: "<p>Température tenue par le ruban le long de l'aller : 50 °C au moins (arrêté du 23 juin 1978, art. 36 § 2).</p>" },
    isolant: { titre: "Calorifuge", texte: "<p><b>Classe</b> : Ul maximal de la classe de la NF EN 12828+A1 (annexe C, tableau C.2), valeur sûre tant que l'isolant n'est pas choisi.</p><p><b>λ et épaisseur</b> : Ul par la formule (1) du DTU, avec la conductivité utile de l'isolant (NF EN ISO 23993).</p><p><b>Ul connu</b> : valeur du fabricant, reprise telle quelle.</p><p>Plafond pour les parties maintenues en température : Ul ≤ 3,3 d + 0,22 (DTU § 4.2) ; classe 3 au moins hors volume chauffé en travaux sur l'existant (arrêté du 3 mai 2007, art. 22).</p>" },
    ambiance: { titre: "Ambiance", texte: "<p>Température de l'air autour de la canalisation (θa de la formule 2). Le DTU n'en donne pas de valeur : prendre la plus froide des locaux traversés (sous-sol, vide sanitaire, gaine).</p>" },
    singulieres: { titre: "Pertes singulières", texte: "<p>Majoration des pertes de charge linéaires pour les coudes, tés et vannes : environ 10 % quand les singularités ne sont pas calculées une à une (NF DTU 60.11 P1-2, § 5.4.9).</p>" },
    he: { titre: "Échange superficiel", texte: "<p>Coefficient d'échange superficiel extérieur de la formule (1) : 10 W/(m².K) par défaut (§ 5.3.1).</p>" },
    generateur: { titre: "Production", texte: "<p>Perte de charge de la production (échangeur, ballon) au débit de bouclage, donnée du fabricant. Elle s'ajoute au circuit le plus défavorisé dans la hauteur manométrique (§ 5.4.11).</p>" },
    ponctuelles: { titre: "Organes du circuit", texte: "<p>Pertes de charge des organes que la majoration ne couvre pas : clapet anti-retour, filtre, vannes du circulateur. Valeurs du fabricant (§ 5.4.11).</p>" },
    existant: { titre: "Travaux sur l'existant", texte: "<p>À l'installation ou au remplacement d'un chauffe-eau dans un bâtiment existant, les canalisations d'eau chaude raccordées situées hors du volume chauffé ont un Ul au plus égal à 2,0 d + 0,18, soit la classe 3 de la NF EN 12828+A1 (arrêté du 3 mai 2007 modifié, art. 22).</p>" },
    diametre: { titre: "Diamètre de l'aller", texte: "<p>Diamètre issu du dimensionnement de la distribution (NF DTU 60.11 P1-1, auquel renvoie le P1-2 au § 5.4.1). Il fixe les pertes et la perte de charge de l'aller : le bouclage ne le recalcule pas. Laissé par défaut, il est signalé dans les alertes.</p><p>Tubes des tableaux 4 à 11 du NF DTU 60.11 P1-1.</p>" },
    dext: { titre: "Diamètre extérieur", texte: "<p>Diamètre extérieur de l'acier galvanisé, à saisir au-delà du DN 15 : la norme qui le donne (NF EN 10255) n'est pas disponible dans la bibliothèque, l'outil ne l'invente pas.</p>" },
    retour: { titre: "Retour de la boucle", texte: "<p>Par défaut, une canalisation de la longueur de l'aller de la boucle, du matériau et du calorifuge de son premier tronçon, dans l'ambiance moyenne de l'aller pondérée par les longueurs. Son diamètre part du minimum du § 4.2 et grossit tant que la vitesse dépasse 0,5 m/s ; sous 0,2 m/s, le débit est porté à 0,2 m/s (§ 5.4.3). Un diamètre imposé est gardé tel quel et contrôlé.</p>" },
    postes: { titre: "Besoins journaliers", texte: "<p>Un poste par usage du bâtiment, avec les valeurs de l'annexe B de la NF EN 12831-3, informative, appliquée faute d'annexe nationale (§ 6.5.2.4).</p><p><b>Logements</b> : personnes équivalentes et litres par personne selon la surface habitable (formules B.1 à B.5), à 60 °C. <b>Volume par unité</b> : tableau B.4, à 60 °C avec une eau froide à 13,5 °C. <b>Énergie</b> : tableau B.3, par unité ou par m². <b>Litres par personne</b> : tableau B.5, à la température de puisage (formule 20) ; la valeur proposée est le haut de la fourchette.</p><p>Une valeur saisie hors annexe B est signalée comme donnée du projet. Les pertes des canalisations de soutirage ne sont pas comprises (tableaux B.3 et B.4).</p>" },
    profil: { titre: "Profil horaire", texte: "<p>Part du besoin journalier puisée à chaque heure. Tableau B.1 : profils de l'EN 50440, pour des logements à puisages domestiques ; tableau B.2 : profils par catégorie de bâtiment.</p><p>Pour un usage sans profil normé, un profil saisi reste possible ; il part d'une copie du profil affiché et il est signalé comme donnée du projet. Le profil est ramené à 100 % au calcul (§ 6.4.1).</p>" },
    stock: { titre: "Température maximale de stockage", texte: "<p>Température de l'eau stockée, θ<sub>w,sto,max</sub> de la formule (4). Stockage de 400 litres ou plus : 55 °C au moins en permanence en sortie, ou élévation quotidienne de température (arrêté du 23 juin 1978, art. 36 et annexe 1).</p>" },
    froide: { titre: "Eau froide", texte: "<p>Température de l'eau froide à l'entrée : 10 °C par défaut (NF EN 12831-3, tableau B.6), faute de valeur nationale.</p>" },
    puisage: { titre: "Température de puisage", texte: "<p>Température minimale de l'eau mélangée au robinet, θ<sub>W,draw</sub> : 42 °C par défaut (tableau B.6). Elle fixe la capacité minimale d'un stockage mélangé (formule 5) et les besoins exprimés en litres par personne (formule 20).</p>" },
    sonde: { titre: "Hauteur de la sonde", texte: "<p>Hauteur relative de la sonde de mise en marche, de 0 en bas à 1 en haut du réservoir. Le générateur démarre quand le contenu descend à Q<sub>sto,max</sub> (1 - h<sub>rel</sub>) (formule 10). Donnée du projet ; 0,5 pour une sonde à mi-hauteur.</p>" },
    ambianceSto: { titre: "Local de stockage", texte: "<p>Température ambiante autour du réservoir, θ<sub>a</sub> de la formule (6) : les pertes en veille du fabricant sont ramenées à l'écart entre l'eau stockée et ce local.</p>" },
    delai: { titre: "Délai de réchauffage", texte: "<p>Temps entre la demande et la puissance disponible, par type de générateur (tableau B.10). Pendant ce délai, le réservoir continue de se vider (§ 6.4.2.8). Un délai connu du fabricant peut être saisi.</p>" },
    position: { titre: "Position du réservoir", texte: "<p>Fixe le facteur de charge f<sub>l</sub> d'un stockage mélangé (tableau B.7) : part du volume réellement chauffée. Un stockage à charge prend 1.</p>" },
    charge: { titre: "Température de charge", texte: "<p>Température du fluide qui charge le réservoir par son échangeur intérieur. La puissance transmise baisse à mesure que le réservoir s'en approche (formule 14) : elle doit dépasser la température maximale de stockage. Donnée du projet.</p>" },
    echangeur: { titre: "Puissance de l'échangeur", texte: "<p>Puissance de l'échangeur du réservoir quand il est froid (formule 14). Laissée vide, elle suit celle du générateur.</p>" },
    veille: { titre: "Pertes en veille", texte: "<p><b>Par défaut</b> : tableau B.8, interpolé entre ses lignes, plus 0,1 kWh/j par conduite au-delà de deux ; aucune valeur au-delà de 2 000 l.</p><p><b>Du fabricant</b> : q<sub>sb,sto</sub> selon la NF EN 12897, ou valeur S des pertes statiques du règlement (UE) 812/2013, convertie par la formule (7).</p>" },
    distribution: { titre: "Pertes de distribution", texte: "<p>Seuls les tronçons à boucle de circulation comptent (NF EN 12831-3, § 6.4.2.6). Par défaut, ce sont les pertes du réseau bouclé calculées sur le synoptique ; elles sont retranchées de la puissance du générateur (§ 6.4.2.9). Avec un ruban chauffant, c'est le ruban qui les compense.</p>" },
    instantane: { titre: "Production sans stockage", texte: "<p>Somme des débits de soutirage des points de puisage desservis, en l/s ; le débit de conception en découle par la formule (B.6) et les constantes du tableau B.14, puis la puissance par la formule (18). Les pertes du bouclage s'y ajoutent.</p>" },
    volume: { titre: "Volume retenu", texte: "<p>Volume du réservoir à contrôler, le plus souvent choisi dans le tableau des couples volume-puissance (cliquer une ligne).</p>" },
    puissance: { titre: "Puissance du générateur", texte: "<p>Vide : la plus petite puissance qui assure l'alimentation avec le volume retenu, arrondie au dixième de kW. Saisie : puissance du générateur prévu, contrôlée sur la journée (§ 6.4.3.3).</p>" },
    retourCol: { titre: "Retour du collecteur", texte: "<p>Le retour d'un collecteur suit son aller : même longueur par défaut. Son diamètre est le plus petit qui garde la vitesse sous 1 m/s (§ 5.4.6).</p>" }
  };

  /* ---------------- démarrage */
  CHARTE.poserIcones();
  CHARTE.initTheme();
  CHARTE.initAide(AIDES_PAGE);
  CHARTE.initModales({ apropos: APROPOS, synthese });
  P.brancher({ pr: () => reseau.production, changement: changementProduction });
  P.remplir(reseau.production);
  initAffaire();
  parametres();
  listeScenarios();
  syn.normaliser();
  if (!syn.sel) { const s = reseau.noeuds.find(n => n.type === "source"); if (s) syn.sel = { type: "noeud", id: s.id }; }
  recalculer(false);
  P.afficher(prod, reseau.production, true);
  panneau();
  resultatSelection();
  let cadre = false;
  CHARTE.initOnglets("calculette_ecs_onglet", id => { if (id === "reseau" && !cadre) { cadre = true; requestAnimationFrame(() => syn.cadrer()); } });
  window.ECS_PAGE = { reseau: () => reseau, resultat: () => resultat, production: () => prod, etat: () => etat, remplacer, exemple, afficherScenario, note: () => noteECS() };
})();

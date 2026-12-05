/* Calculette ECS et Bouclage : le projet tel que la page l'enregistre (un scénario : réseau,
   paramètres, production) et son calcul complet, sans accès au DOM. Partagé par la page
   (src/ecs.js) et par le pilotage par une IA (src/api_ia.js, serveur MCP, Node), pour que les
   deux calculent exactement de la même façon.
   Ordre du calcul : la distribution (NF DTU 60.11 P1-1, src/dtu6011_p11.js) donne les diamètres
   de l'aller ; le bouclage (NF DTU 60.11 P1-2, src/dtu6011_p12.js) les reprend sauf diamètre
   imposé ; la production (NF EN 12831-3, src/production.js) reprend les pertes du bouclage. */
(function (racine) {
  "use strict";
  const enNode = typeof module !== "undefined" && module.exports;
  const charge = (fichier, global) => { if (racine && racine[global]) return racine[global]; try { return enNode ? require(fichier) : null; } catch (e) { return null; } };
  const D11 = charge("./dtu6011_p11.js", "DTU6011P11");
  const D12 = charge("./dtu6011_p12.js", "DTU6011P12");
  const P = charge("./production.js", "ECS_PRODUCTION");

  // Paramètres par défaut d'un scénario neuf (ceux de la page)
  function parametresDefaut() {
    return { mode: "boucle", usage: "habitation", tDepart: 60, dThetaCal: 5, tMaintien: 55, materiau: "cuivre",
      isolant: { type: "classe", classe: 4, lambda: 0.035, epaisseur: 30, ul: 0.25 }, ta: 20, singulieres: 10,
      pdcGenerateur: 0, pdcSingulieres: 0, existant: false, erp: false, circExistant: { debit: "", hmt: "" },
      distribution: { pression: "", pressionStatique: "", tousSimultanes: null },
      etages: [{ nom: "Sous-sol", altitude: -3 }, { nom: "RDC", altitude: 0 }, { nom: "R+1", altitude: 3 }] };
  }

  /* Calorifuge : { type: "classe" | "lambda" | "ul" | "nu", classe, lambda, epaisseur, ul } dans la
     page, traduit pour le moteur ; absent : celui par défaut (ou celui de l'aller pour un retour). */
  const isolantMoteur = i => !i ? undefined : i.type === "nu" ? null
    : i.type === "lambda" ? { lambda: Number(i.lambda) || 0.04, epaisseur: Number(i.epaisseur) || 0 }
    : i.type === "ul" ? { ul: Number(i.ul) || 0 } : { classe: Number(i.classe) || 4 };
  const nombre = v => (v === "" || v == null || !isFinite(Number(v))) ? undefined : Number(v);
  const retourMoteur = x => x ? { L: nombre(x.longueur), mat: x.materiau || undefined, tube: x.tube || undefined, dext: nombre(x.dext), ta: nombre(x.ta), isolant: isolantMoteur(x.isolant) } : undefined;

  // Fin de boucle : la boîte en bout de ligne (groupe sans appareils) ou un nœud marqué, qui peut
  // encore alimenter des antennes vers les appareils.
  const estFin = n => (n.type === "groupe" && !n.appareils) || (n.type === "noeud" && !!n.finBoucle);
  const estApp = n => n.type === "groupe" && !!n.appareils;
  // Diamètre de l'aller calculé par la distribution (undefined si le tronçon n'alimente aucun appareil)
  const tubeDist = (dr, id) => { const x = dr && dr.troncons[id]; return x && !x.vide && x.tube ? x.tube : undefined; };

  /* Entrée du moteur du bouclage : fins de boucle, calorifuges, et diamètre de l'aller pris dans
     la distribution quand il n'est pas imposé sur le tronçon. dr : résultat de la distribution
     (calculé ici s'il n'est pas donné). */
  function entree(r, dr) {
    if (dr === undefined) dr = D11.calculer(r);
    const p = r.parametres;
    return {
      mode: p.mode, tDepart: p.tDepart, dThetaCal: p.dThetaCal, tMaintien: p.tMaintien, majoration: (Number(p.singulieres) || 0) / 100,
      usage: p.usage, existantHorsVolume: !!p.existant, pdcGenerateur: p.pdcGenerateur, pdcSingulieres: p.pdcSingulieres,
      defaut: { mat: p.materiau, isolant: isolantMoteur(p.isolant), ta: p.ta },
      noeuds: r.noeuds.map(n => ({ id: n.id, nom: n.nom || n.id, type: n.type === "source" ? "source" : estFin(n) ? "boucle" : "noeud", retour: retourMoteur(n.retour) })),
      troncons: r.troncons.map(t => ({ id: t.id, de: t.de, vers: t.vers, L: Number(t.longueur) || 0, mat: t.materiau || undefined, tube: t.tube || tubeDist(dr, t.id),
        dext: nombre(t.dext), ta: nombre(t.ta), isolant: isolantMoteur(t.isolant), retour: retourMoteur(t.retour) }))
    };
  }

  /* Calcul complet d'un scénario : { distribution, bouclage, production } (production null si
     aucun poste de besoin, ou si le module de la production n'est pas chargé). */
  function calculer(r) {
    const distribution = D11.calculer(r);
    const bouclage = D12.calculerReseau(entree(r, distribution));
    const pr = r.production && P ? P.normaliser(r.production) : null;
    const production = pr && pr.postes.length ? P.calculer(pr, bouclage, r.parametres) : null;
    return { distribution, bouclage, production };
  }

  const API = { parametresDefaut, isolantMoteur, retourMoteur, nombre, estFin, estApp, tubeDist, entree, calculer };
  if (enNode) module.exports = API;
  else racine.ECS_MODELE = API;
})(typeof window !== "undefined" ? window : this);

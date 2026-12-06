/* Calculette ECS et Bouclage : pilotage par une IA, convention "b27-outil 1" des outils B27
   (docs/pilotage-ia.md de la Calculette Eau froide). Ce fichier décrit les outils (nom, rôle,
   schéma JSON des entrées), complète un projet saisi par un agent (valeurs par défaut), lance le
   calcul commun à la page (src/modele_ecs.js) et rend un résumé fait pour être lu par un agent :
   conformité, valeurs clés en unités explicites, alertes qui citent le texte, hypothèses.
   Aucune dépendance, aucun accès au DOM : le même fichier sert à la page (window.B27_IA, que
   ecs.js expose en window.B27 et en outils WebMCP), au serveur MCP (src/mcp_serveur.js), à la
   description publiée (b27-outil.json) et aux tests (Node). */
(function (racine) {
  "use strict";
  const enNode = typeof module !== "undefined" && module.exports;
  const charge = (fichier, global) => { if (racine && racine[global]) return racine[global]; try { return enNode ? require(fichier) : null; } catch (e) { return null; } };
  const D11 = charge("./dtu6011_p11.js", "DTU6011P11");    // distribution, NF DTU 60.11 P1-1
  const D12 = charge("./dtu6011_p12.js", "DTU6011P12");    // maintien en température, NF DTU 60.11 P1-2
  const P = charge("./production.js", "ECS_PRODUCTION");   // besoins et production, NF EN 12831-3
  const K = charge("./costic.js", "ECS_COSTIC");           // guides ADEME/COSTIC, en option non normative
  const M = charge("./modele_ecs.js", "ECS_MODELE");       // projet et calcul complet, communs à la page
  const C = charge("./pilotage_ia.js", "PILOTAGE_IA");     // partie commune du pilotage par une IA des outils B27

  const CONVENTION = C.CONVENTION;
  const OUTIL = {
    id: "calculette-ecs-bouclage",
    nom: "Calculette ECS et Bouclage",
    version: "1",
    url: "https://mamalric.github.io/calculette-ecs-bouclage/",
    description: "Eau chaude sanitaire : besoins et production selon la NF EN 12831-3 (juillet 2017), distribution de la production aux appareils selon le NF DTU 60.11 P1-1 (août 2013), maintien en température (réseau bouclé, ruban chauffant ou sans maintien) selon le NF DTU 60.11 P1-2 (août 2013), avec les contrôles de l'arrêté du 23 juin 1978 modifié (art. 36), de la NF EN 806-2 et du NF DTU 60.1.",
    avertissement: "Outil d'aide au dimensionnement à usage professionnel : il ne remplace pas le jugement de l'ingénieur, qui vérifie les hypothèses et signe la note."
  };
  const MODES = ["boucle", "tracage", "sans"];
  const USAGES = ["habitation", "bureaux", "hotel", "sante", "enseignement", "restauration", "sport", "autre"];
  const ISOLANTS = ["classe", "lambda", "ul", "nu"];
  const TYPES_PROD = ["charge", "melange", "instantanee"];

  const arr = (x, d = 3) => x == null || !isFinite(x) ? null : Math.round(x * Math.pow(10, d)) / Math.pow(10, d);
  const copie = x => JSON.parse(JSON.stringify(x == null ? {} : x));
  const clesPostes = () => P ? P.CATALOGUE.flatMap(g => g.items.map(i => i[0])) : [];

  /* ------------------------------------------------------------------ schéma de l'entrée */
  function schema() {
    const apps = D11 ? D11.APPAREILS : [], mats = D12 ? Object.keys(D12.MATERIAUX) : [];
    const appProps = Object.fromEntries(apps.map(a => [a.id, { type: "integer", minimum: 0, description: `${a.nom} : ${a.q} l/s (NF DTU 60.11 P1-1, tableau 1)${a.ecs === "option" ? ", seulement s'il reçoit l'eau chaude" : ""}` }]));
    const isolant = { type: "object", description: "Calorifuge : type classe (classe 1 à 6 de la NF EN 12828+A1, Ul maximal de la classe), lambda (conductivité en W/(m.K) et épaisseur en mm, formule 1 du NF DTU 60.11 P1-2), ul (W/(m.K) connu) ou nu (tube nu).",
      properties: { type: { type: "string", enum: ISOLANTS }, classe: { type: "integer", minimum: 1, maximum: 6 }, lambda: { type: "number" }, epaisseur: { type: "number" }, ul: { type: "number" } } };
    const retour = { type: "object", description: "Retour, champs facultatifs : longueur (m, celle de l'aller par défaut), materiau, tube (diamètre imposé, sinon calculé), ta (°C), isolant.",
      properties: { longueur: { type: "number" }, materiau: { type: "string", enum: mats }, tube: { type: "string" }, ta: { type: "number" }, isolant } };
    return {
      type: "object",
      description: "Projet d'eau chaude sanitaire (un scénario) : paramètres, réseau ramifié de la production aux appareils (nœuds, tronçons) et besoins de la production. Les coordonnées x et y sont facultatives : la page dispose le synoptique elle-même. Sans tronçon, seule la production est calculée.",
      required: ["noeuds", "troncons"],
      properties: {
        projet: { type: "string", description: "Nom de l'affaire." },
        nom: { type: "string", description: "Nom du scénario." },
        parametres: {
          type: "object", description: "Paramètres du projet ; chaque valeur absente prend sa valeur par défaut.",
          properties: {
            mode: { type: "string", enum: MODES, default: "boucle", description: "Maintien en température : boucle (réseau bouclé, NF DTU 60.11 P1-2, § 5), tracage (ruban chauffant sur l'aller), sans (3 litres au plus jusqu'à chaque puisage, arrêté du 23 juin 1978, art. 36)." },
            usage: { type: "string", enum: USAGES, default: "habitation", description: "Type de bâtiment. Les NF DTU 60.11 P1-1 et P1-2 visent l'habitation et les bureaux (§ 1) : ailleurs, ils sont appliqués par extension et signalés. Choisit aussi les rappels réglementaires et la note 1 du § 3.2.2 (enseignement, sport)." },
            erp: { type: "boolean", description: "Établissement recevant du public (rappels de l'arrêté du 25 juin 1980 et légionelles)." },
            tDepart: { type: "number", default: 60, description: "Température de départ de la production, en °C (50 °C au moins en tout point, art. 36)." },
            dThetaCal: { type: "number", default: 5, description: "Chute de calcul du bouclage, en K (5 K au plus, NF EN 806-2, § 9.2.1)." },
            tMaintien: { type: "number", default: 55, description: "Température maintenue par le ruban chauffant, en °C (mode tracage)." },
            materiau: { type: "string", enum: mats, default: "cuivre", description: "Matériau par défaut des tronçons (tubes des tableaux 4 à 11 du NF DTU 60.11 P1-1)." },
            isolant,
            ta: { type: "number", default: 20, description: "Ambiance par défaut autour des canalisations, en °C." },
            singulieres: { type: "number", default: 10, description: "Pertes de charge singulières en % des pertes linéaires (environ 10 %, NF DTU 60.11 P1-2, § 5.4.9), pour la distribution comme pour le bouclage." },
            pdcGenerateur: { type: "number", default: 0, description: "Perte de charge de la production au débit de bouclage, en kPa (fabricant)." },
            pdcSingulieres: { type: "number", default: 0, description: "Pertes de charge des organes du circuit (clapet, filtre), en kPa (fabricant)." },
            existant: { type: "boolean", default: false, description: "Travaux sur l'existant, canalisations hors volume chauffé (arrêté du 3 mai 2007, art. 22)." },
            distribution: { type: "object", description: "Distribution de la production aux appareils (NF DTU 60.11 P1-1).", properties: {
              pression: { type: ["number", "string"], description: "Pression de l'eau chaude au départ de la production à l'heure de pointe, en bar ; vide : l'outil rend la pression nécessaire au départ." },
              pressionStatique: { type: ["number", "string"], description: "Pression statique au départ, en bar (4 bar au plus au puisage, § 3.1)." },
              tousSimultanes: { type: ["boolean", "null"], description: "Tous les lavabos et toutes les douches fonctionnent ensemble (§ 3.2.2, note 1) ; null : oui en enseignement et sport, non ailleurs." } } },
            etages: { type: "array", description: "Niveaux du bas vers le haut ; l'indice sert de champ etage aux nœuds.", items: { type: "object", required: ["nom", "altitude"], properties: { nom: { type: "string" }, altitude: { type: "number", description: "Altitude du plancher en m." } } } }
          }
        },
        noeuds: {
          type: "array",
          items: {
            type: "object", required: ["id", "type"],
            properties: {
              id: { type: "string" },
              nom: { type: "string" },
              type: { type: "string", enum: ["source", "noeud", "groupe"], description: "source : la production (une seule) ; noeud : dérivation ; groupe : appareils desservis (avec appareils), ou fin de boucle en boîte en bout de ligne (sans appareils)." },
              etage: { type: "integer", minimum: 0, default: 0, description: "Indice du niveau dans parametres.etages." },
              hauteur: { type: "number", default: 0, description: "Hauteur du point au-dessus de son plancher, en m." },
              appareils: { type: "object", description: "Groupe : nombre de chaque appareil alimenté en eau chaude, par identifiant. WC et urinoirs, en eau froide seule, n'y vont pas.", properties: appProps, additionalProperties: false },
              nombre: { type: "integer", minimum: 1, default: 1, description: "Groupe : nombre de groupes identiques desservis depuis ce point." },
              seul: { type: "boolean", description: "Groupe réduit à un appareil seul." },
              logement: { type: "boolean", description: "Groupe : entrée d'un logement, 1 bar au moins en collectif d'habitation (§ 3.1). Par défaut vrai en habitation, sauf pour un appareil seul." },
              chambre: { type: "boolean", description: "Groupe : chambre d'hôpital, seul l'appareil le plus demandeur compte en eau chaude (§ 3.2.2, note 3)." },
              finBoucle: { type: "boolean", description: "Nœud : fin d'une boucle (mode boucle), d'où part son retour ; ce qu'il alimente encore est en antenne (8 m et 3 litres au plus)." },
              retour: retour,
              x: { type: "number" }, y: { type: "number" }
            }
          }
        },
        troncons: {
          type: "array",
          items: {
            type: "object", required: ["de", "vers", "longueur"],
            properties: {
              id: { type: "string", description: "Identifiant ; T1, T2... par défaut." },
              de: { type: "string", description: "Nœud amont (côté production)." },
              vers: { type: "string", description: "Nœud aval." },
              longueur: { type: "number", minimum: 0, description: "Longueur développée en m." },
              materiau: { type: "string", enum: mats, description: "Matériau propre au tronçon (sinon celui du projet)." },
              tube: { type: "string", description: "Diamètre de l'aller imposé, désignation du catalogue (\"22 × 1,0\"...) ; sinon calculé par la distribution quand des appareils sont en aval, ou pris par défaut (signalé)." },
              ta: { type: "number", description: "Ambiance du tronçon en °C." },
              isolant,
              dext: { type: "number", description: "Diamètre extérieur en mm (acier galvanisé au-delà du DN 15)." },
              retour: retour
            }
          }
        },
        production: {
          type: "object", description: "Besoins et production (NF EN 12831-3). Sans poste, la production n'est pas calculée.",
          properties: {
            postes: { type: "array", description: "Postes de besoin journalier, voir ecs_catalogue (postes).", items: { type: "object", required: ["cle", "n"], properties: {
              cle: { type: "string", enum: clesPostes() }, nom: { type: "string" }, n: { type: "number", description: "Nombre d'unités (logements, lits, repas, m², personnes) ou valeur saisie (l/j, kWh/j)." },
              surface: { type: "number", description: "Logements : surface habitable par logement, en m² (formules B.1 à B.5)." },
              lpp: { type: "number", description: "Litres par personne (tableau B.5) ; poste cos: (guides COSTIC, non normatifs), litres à 40 °C par unité et par jour en moyenne annuelle (par logement standard pour les logements), valeur type du guide par défaut." },
              pointe: { type: "number", description: "Poste cos: : coefficient du jour de pointe appliqué à la moyenne annuelle ; par défaut le maximum observé par le guide pour l'usage, 1 quand le guide n'en donne pas (à fixer)." },
              tChaude: { type: "number", description: "Volume saisi : sa température, en °C." } } } },
            profil: { type: "string", description: "Profil horaire : XXS à XXL (tableau B.1), logementIndividuel, logementCollectif, foyerPersonnesAgees, residenceEtudiants, hopital (tableau B.2), ou profil des guides COSTIC, non normatif (cos:habitatDimanche, cos:ehpad94... : voir ecs_catalogue, profils)." },
            distMode: { type: "string", enum: ["bouclage", "estimation", "saisie", "aucune"], default: "bouclage", description: "Pertes de distribution : bouclage (calculées sur le synoptique), estimation (estimation rapide d'avant-projet, guide COSTIC des réseaux bouclés, non normatif : champs est*), saisie (distW), aucune." },
            distW: { type: "number", description: "Pertes de distribution saisies, en W (distMode saisie)." },
            estArchi: { type: "string", enum: K ? K.ARCHITECTURES.map(a => a.id) : [], description: "Estimation rapide : architecture, écart des pertes du guide appliqué à des longueurs estimées en colonnes montantes (colonnes : aucun)." },
            estLa: { type: "number", description: "Estimation rapide : longueur de l'aller, en m." }, estDea: { type: "number", default: 28, description: "Estimation rapide : diamètre extérieur moyen de l'aller, en mm." },
            estLr: { type: "number", description: "Estimation rapide : longueur du retour, en m." }, estDer: { type: "number", default: 16, description: "Estimation rapide : diamètre extérieur moyen du retour, en mm." },
            estClasse: { type: "integer", minimum: 1, maximum: 6, default: 4, description: "Estimation rapide : classe d'isolation (NF EN 12828+A1, tableau C.2)." },
            estTa: { type: "number", default: 20, description: "Estimation rapide : ambiance minimale des locaux traversés, en °C." },
            type: { type: "string", enum: TYPES_PROD, default: "charge", description: "Stockage à charge, stockage mélangé ou production sans stockage." },
            volume: { type: "number", description: "Volume de stockage retenu, en l." },
            puissance: { type: ["number", "string"], description: "Puissance du générateur en kW ; vide : la plus petite qui assure les besoins." },
            existant: { type: "boolean", description: "Production existante à contrôler." }
          }
        }
      }
    };
  }

  /* ------------------------------------------------------------------ compléter un projet */
  function completer(entree) {
    const r = copie(entree), erreurs = [], ajouts = [];
    delete r.format; delete r.affaire;
    const def = M.parametresDefaut(), lu = (entree && entree.parametres) || {};
    const p = r.parametres = Object.assign({}, def, r.parametres || {});
    for (const k of Object.keys(def)) if (lu[k] == null) ajouts.push(`parametres.${k} = ${JSON.stringify(def[k])} (valeur par défaut)`);
    p.distribution = Object.assign({}, def.distribution, p.distribution || {});
    p.circExistant = Object.assign({}, def.circExistant, p.circExistant || {});
    if (!Array.isArray(p.etages) || !p.etages.length) p.etages = copie(def.etages);
    if (!MODES.includes(p.mode)) erreurs.push(`parametres.mode "${p.mode}" inconnu : ${MODES.join(", ")}.`);
    if (!USAGES.includes(p.usage)) erreurs.push(`parametres.usage "${p.usage}" inconnu : ${USAGES.join(", ")}.`);
    if (!D12.MATERIAUX[p.materiau]) erreurs.push(`parametres.materiau "${p.materiau}" inconnu : ${Object.keys(D12.MATERIAUX).join(", ")}.`);
    if (!p.isolant || !ISOLANTS.includes(p.isolant.type)) erreurs.push(`parametres.isolant.type inconnu : ${ISOLANTS.join(", ")}.`);
    if (lu.erp == null) p.erp = !["habitation", "bureaux", "autre"].includes(p.usage);
    if (!Array.isArray(r.noeuds)) { erreurs.push("noeuds doit être une liste."); r.noeuds = []; }
    if (!Array.isArray(r.troncons)) { erreurs.push("troncons doit être une liste."); r.troncons = []; }
    const ids = new Set();
    r.noeuds.forEach((n, i) => {
      if (n.id == null || n.id === "") { n.id = "N" + (i + 1); ajouts.push(`nœud ${i + 1} sans id : ${n.id}`); }
      n.id = String(n.id);
      if (ids.has(n.id)) erreurs.push(`Deux nœuds portent l'id ${n.id}.`); ids.add(n.id);
      if (!["source", "noeud", "groupe"].includes(n.type)) erreurs.push(`Nœud ${n.id} : type "${n.type}" inconnu (source, noeud ou groupe).`);
      n.etage = Number.isInteger(Number(n.etage)) ? Number(n.etage) : 0;
      if (n.etage < 0 || n.etage >= p.etages.length) erreurs.push(`Nœud ${n.id} : etage ${n.etage} hors des ${p.etages.length} niveaux de parametres.etages.`);
      n.hauteur = Number(n.hauteur) || 0;
      if (n.nom == null) n.nom = n.type === "source" ? "Production ECS" : "";
      if (n.finBoucle && n.type !== "noeud") erreurs.push(`Nœud ${n.id} : finBoucle ne se pose que sur un nœud de type noeud.`);
      if (n.type === "groupe" && n.appareils) {
        for (const [k, v] of Object.entries(n.appareils)) {
          if (D11.EAU_FROIDE_SEULE[k]) erreurs.push(`Nœud ${n.id} : ${D11.EAU_FROIDE_SEULE[k]} en eau froide seule, à retirer du réseau d'eau chaude.`);
          else if (!D11.APP[k]) erreurs.push(`Nœud ${n.id} : appareil "${k}" inconnu. Appareils d'eau chaude : ${D11.APPAREILS.map(a => a.id).join(", ")}.`);
          if (!(Number(v) >= 0)) erreurs.push(`Nœud ${n.id} : nombre de ${k} invalide.`);
        }
        n.nombre = Math.max(1, Math.round(Number(n.nombre) || 1));
        if (n.logement == null) { n.logement = p.usage === "habitation" && !n.seul; ajouts.push(`nœud ${n.id} : logement = ${n.logement}`); }
        if (!n.nom) n.nom = n.id;
      } else if (n.type === "groupe") {
        n.seul = true; n.retour = n.retour || {};
        if (!n.nom) n.nom = n.id;
        ajouts.push(`nœud ${n.id} : groupe sans appareils, lu comme une fin de boucle en bout de ligne`);
      }
      if (n.finBoucle) { n.retour = n.retour || {}; if (!n.nom) n.nom = n.id; }
    });
    const sources = r.noeuds.filter(n => n.type === "source");
    if (sources.length !== 1) erreurs.push(`Il faut une seule production (type source) : ${sources.length} trouvée${sources.length > 1 ? "s" : ""}.`);
    const tids = new Set();
    r.troncons.forEach((t, i) => {
      if (t.id == null || t.id === "") { let k = i + 1; while (r.troncons.some(u => u.id === "T" + k) || tids.has("T" + k)) k++; t.id = "T" + k; }
      t.id = String(t.id);
      if (tids.has(t.id)) erreurs.push(`Deux tronçons portent l'id ${t.id}.`); tids.add(t.id);
      t.de = String(t.de); t.vers = String(t.vers);
      if (!ids.has(t.de) || !ids.has(t.vers)) erreurs.push(`Tronçon ${t.id} : nœud ${!ids.has(t.de) ? t.de : t.vers} introuvable.`);
      if (!(Number(t.longueur) >= 0)) erreurs.push(`Tronçon ${t.id} : longueur manquante ou invalide (m).`);
      t.longueur = Number(t.longueur) || 0;
      const mat = t.materiau || p.materiau;
      if (t.materiau && !D12.MATERIAUX[t.materiau]) erreurs.push(`Tronçon ${t.id} : matériau "${t.materiau}" inconnu.`);
      else if (t.tube && D12.MATERIAUX[mat] && !D12.MATERIAUX[mat].tubes.some(c => c.tube === t.tube))
        erreurs.push(`Tronçon ${t.id} : tube "${t.tube}" absent des tubes ${D12.MATERIAUX[mat].nom} : ${D12.MATERIAUX[mat].tubes.map(c => c.tube).join(", ")}.`);
    });
    if (P) {
      const pr = r.production = P.normaliser(r.production);
      if (!entree || !entree.production) ajouts.push("production : aucun poste de besoin, production non calculée");
      if (!TYPES_PROD.includes(pr.type)) erreurs.push(`production.type "${pr.type}" inconnu : ${TYPES_PROD.join(", ")}.`);
      const cles = clesPostes();
      (pr.postes || []).forEach((po, i) => { if (!cles.includes(po.cle)) erreurs.push(`production.postes[${i}] : clé "${po.cle}" inconnue, voir ecs_catalogue (postes).`); });
    }
    r.nom = r.nom || "Scénario 1";
    return { reseau: r, erreurs, ajouts };
  }

  /* ------------------------------------------------------------------ résumé pour un agent */
  function resumer(r, res, complement) {
    const p = r.parametres, parId = Object.fromEntries(r.noeuds.map(n => [n.id, n]));
    const nomDe = id => (parId[id] && parId[id].nom) || id;
    const dv = res.distribution && res.distribution.avecAppareils ? res.distribution : null;
    const b = res.bouclage, avecReseau = r.troncons.length > 0, pr = res.production;
    const alertes = [...(dv ? dv.alertes : []), ...(avecReseau ? b.alertes : []), ...(pr ? pr.alertes : [])];
    const erreurs = [...(complement.erreurs || []), ...(dv ? dv.erreurs : []), ...(avecReseau ? b.erreurs : []), ...(pr ? pr.erreurs : [])];
    const hautes = alertes.filter(a => a.niveau === "haute");
    const conforme = !erreurs.length && !hautes.length && (avecReseau || !!pr);
    const etage = i => ((p.etages || [])[i] || {}).nom || String(i);
    const boucle = b.mode === "boucle" && b.boucles.length > 0;
    return {
      outil: "ecs",
      textes_reference: [dv ? "NF DTU 60.11 P1-1 (août 2013), distribution" : null, avecReseau && b.mode !== "sans" ? "NF DTU 60.11 P1-2 (août 2013), maintien en température" : null,
        pr ? "NF EN 12831-3 (juillet 2017), besoins et production" : null, "arrêté du 23 juin 1978 modifié, art. 36"].filter(Boolean),
      conforme,
      verdict: erreurs.length ? `Projet incomplet ou invalide : ${erreurs.length} erreur${erreurs.length > 1 ? "s" : ""} à corriger.`
        : !avecReseau && !pr ? "Rien à calculer : ni tronçon ni besoin de production."
        : hautes.length ? `Non conforme : ${hautes.length} alerte${hautes.length > 1 ? "s" : ""} haute${hautes.length > 1 ? "s" : ""} (voir alertes, chacune cite son texte).`
        : `Conforme aux contrôles de l'outil${alertes.length ? `, avec ${alertes.length} point${alertes.length > 1 ? "s" : ""} d'attention` : ""}.`,
      distribution: dv ? {
        debit_pointe_ls: arr(dv.depart.q), debit_pointe_m3h: arr(dv.depart.q * 3.6), appareils: dv.depart.x, simultaneite_y: arr(dv.depart.y),
        lavabos_douches_simultanes: dv.depart.tous, pression_depart_bar: arr(dv.depart.pression), pression_necessaire_depart_bar: arr(dv.depart.pressionNecessaire),
        groupe_le_plus_defavorise: dv.critique ? { id: dv.critique.noeud, nom: nomDe(dv.critique.noeud), longueur_m: arr(dv.critique.longueur, 1), pertes_lineaires_bar: arr(dv.critique.lin, 4),
          pertes_singulieres_bar: arr(dv.critique.sing, 4), denivele_bar: arr(dv.critique.dz, 4), pression_necessaire_depart_bar: arr(dv.critique.besoin), p_bar: arr(dv.critique.p),
          chemin: dv.critique.etapes.map(e => ({ troncon: e.troncon, q_ls: arr(e.q), tube: e.tube, v_ms: arr(e.v, 2), longueur_m: arr(e.longueur, 2) })) } : null,
        groupes: r.noeuds.filter(n => M.estApp(n) && dv.noeuds[n.id]).map(n => {
          const x = dv.noeuds[n.id];
          return { id: n.id, nom: n.nom, niveau: etage(n.etage), appareils: n.appareils, nombre: n.nombre || 1, ...(n.chambre ? { chambre: true } : {}),
            dp_depuis_production_bar: arr(x.dp / 1e5, 4), p_pointe_bar: arr(x.p), p_statique_bar: arr(x.pStat), pression_necessaire_depart_bar: arr(x.besoin) };
        }),
        troncons: r.troncons.filter(t => dv.troncons[t.id] && !dv.troncons[t.id].vide).map(t => {
          const x = dv.troncons[t.id];
          return { id: t.id, de: t.de, vers: t.vers, emplacement: x.emplacement, longueur_m: arr(x.longueur, 2), appareils_aval: x.x, somme_debits_ls: arr(x.somme), simultaneite_y: arr(x.y),
            q_ls: arr(x.q), materiau: x.mat, tube: x.tube || null, di_mm: arr(x.di, 1), v_ms: arr(x.v, 2), j_pa_m: arr(x.j, 1), dp_kpa: arr((x.dp || 0) / 1000, 2), regle: x.regle,
            ...(x.impose ? { impose: true } : {}), ...(x.remonte ? { porte_au_diametre_aval: true } : {}) };
        })
      } : null,
      maintien: avecReseau ? {
        mode: b.mode,
        ...(boucle ? { debit_bouclage_m3h: arr(b.debitTotal), debit_bouclage_lh: arr(b.debitTotal * 1000, 0), hmt_kpa: arr(b.hmtPa / 1000, 2), hmt_mce: arr(b.hmtmCE, 2),
          t_retour_production_c: arr(b.tRetourProduction, 1), point_le_plus_froid_c: arr(b.pointFroid && b.pointFroid.t, 1), circuit_le_plus_defavorise: b.circuitDefavorise ? nomDe(b.circuitDefavorise) : null } : {}),
        pertes_w: arr(b.pertes, 0),
        boucles: b.boucles.map(x => ({ id: x.id, nom: x.nom, piquage: x.piquage, debit_lh: arr(x.debit * 1000, 0), retour: x.retour, materiau_retour: x.matRetour, longueur_retour_m: arr(x.LRetour, 1),
          v_retour_ms: arr(x.vRetour, 2), t_fin_aller_c: arr(x.tFin, 1), t_fin_retour_c: arr(x.tRetour, 1), dp_circuit_kpa: arr(x.dpCircuit / 1000, 2), dp_vanne_kpa: arr(x.dpVanne / 1000, 2) })),
        antennes: b.antennes.map(a => ({ depuis: a.depuis, jusqu_a: a.fin, nom: nomDe(a.fin), longueur_m: arr(a.longueur, 1), volume_l: arr(a.volume, 2) })),
        troncons: r.troncons.filter(t => b.troncons[t.id]).map(t => {
          const x = b.troncons[t.id];
          return { id: t.id, role: x.role, tube: x.tube, origine_tube: t.tube ? "imposé" : M.tubeDist(res.distribution, t.id) ? "distribution" : x.defaut ? "défaut" : "saisi", longueur_m: arr(x.L, 2),
            ...(x.ul != null ? { ul_w_mk: arr(x.ul) } : {}), ...(x.Q != null ? { pertes_w: arr(x.Q, 1) } : {}), ...(x.q != null ? { debit_lh: arr(x.q * 1000, 0), t_sortie_c: arr(x.tOut, 1) } : {}),
            ...(x.volume != null ? { volume_l: arr(x.volume, 2) } : {}), ...(x.retour ? { retour: x.retour.tube } : {}) };
        })
      } : null,
      production: pr ? {
        type: r.production.type, besoin_kwh_j: arr(pr.besoinJour, 2),
        ...(r.production.type === "instantanee" ? { puissance_kw: arr(pr.puissanceN, 1) } : pr.retenu ? { volume_l: pr.retenu.volume, puissance_kw: arr(pr.retenu.puissance, 1), puissance_saisie: !!pr.retenu.puissanceSaisie } : {}),
        ...(pr.sim ? { besoins_assures: !!pr.sim.assure } : {}),
        pertes_distribution_w: arr(pr.dist.w, 0), pertes_distribution: pr.dist.texte,
        ...(pr.pointesCostic ? { pointes_costic_non_normatif: pr.pointesCostic.map(x => ({ duree_h: arr(x.heures, 3), volume_60c_l: arr(x.litres, 0), besoin_kwh: arr(x.besoin, 1), disponible_kwh: arr(x.dispo, 1), dans_le_domaine: x.valide, couvert: x.couvert })) } : {}),
        couples: (pr.couples || []).filter(c => c.puissance != null).map(c => ({ volume_l: c.volume, puissance_kw: arr(c.puissance, 1) }))
      } : null,
      alertes: alertes.map(a => ({ niveau: a.niveau, texte: a.texte, ...(a.source ? { source: a.source } : {}), ...(a.cible ? { cible: a.cible } : {}) })),
      erreurs,
      hypotheses: [...(dv ? dv.hypotheses : [])],
      completions: complement.ajouts || []
    };
  }

  function calculer(entree) {
    const c = completer(entree);
    const res = M.calculer(c.reseau);
    return { reseau: c.reseau, resultat: res, resume: resumer(c.reseau, res, c) };
  }

  /* Exemple : petit collectif, une colonne de trois niveaux, deux logements par niveau, fin de
     boucle en haut de la colonne et besoins des six logements. Sans coordonnées. */
  function exemple() {
    const T3 = { evier: 1, lavabo: 1, douche: 1 };
    const p = M.parametresDefaut();
    p.etages = [{ nom: "Sous-sol", altitude: -3 }, { nom: "RDC", altitude: 0 }, { nom: "R+1", altitude: 3 }, { nom: "R+2", altitude: 6 }];
    return {
      projet: "Exemple, petit collectif R+2", nom: "Scénario 1",
      parametres: p,
      noeuds: [
        { id: "P", nom: "Production ECS", type: "source", etage: 0 },
        { id: "N1", nom: "Pied de colonne", type: "noeud", etage: 0 },
        { id: "N2", nom: "", type: "noeud", etage: 1 }, { id: "N3", nom: "", type: "noeud", etage: 2 },
        { id: "N4", nom: "Boucle de la colonne", type: "noeud", etage: 3, finBoucle: true, retour: {} },
        { id: "L1", nom: "Logements RDC", type: "groupe", etage: 1, nombre: 2, logement: true, appareils: { ...T3 } },
        { id: "L2", nom: "Logements R+1", type: "groupe", etage: 2, nombre: 2, logement: true, appareils: { ...T3 } },
        { id: "L3", nom: "Logements R+2", type: "groupe", etage: 3, nombre: 2, logement: true, appareils: { ...T3 } }
      ],
      troncons: [
        { id: "T1", de: "P", vers: "N1", longueur: 12, ta: 12 }, { id: "T2", de: "N1", vers: "N2", longueur: 3 },
        { id: "T3", de: "N2", vers: "N3", longueur: 3 }, { id: "T4", de: "N3", vers: "N4", longueur: 3 },
        { id: "T5", de: "N2", vers: "L1", longueur: 4 }, { id: "T6", de: "N3", vers: "L2", longueur: 4 }, { id: "T7", de: "N4", vers: "L3", longueur: 4 }
      ],
      production: Object.assign(P ? P.defaut() : {}, { postes: [{ cle: "log:collectif", nom: "Logements T3", n: 6, surface: 65 }] })
    };
  }

  /* Reprise d'un réseau de la Calculette Eau froide (format de ses fichiers et de son outil
     eau_froide_cvc_lire) : niveaux, tracé et appareils d'eau chaude. */
  function repriseEauFroide(entree) {
    const ef = entree && (entree.reseau_eau_froide || entree.reseau || entree);
    const garder = Object.fromEntries((entree && entree.garder || []).map(k => [k, true]));
    const x = D11.repriseEauFroide(ef, garder);
    const r = x.reseau;
    r.parametres = Object.assign(M.parametresDefaut(), r.parametres, { etages: r.parametres.etages.length ? r.parametres.etages : M.parametresDefaut().etages });
    return { reseau: r, appareils_non_repris: x.retires, groupes_retires: x.groupesRetires, compteurs_devenus_noeuds: x.sourcesDevenues,
      remarque: "Fins de boucle à marquer (finBoucle sur un nœud) en mode boucle ; besoins de la production à ajouter (production.postes)." };
  }

  /* ------------------------------------------------------------------ catalogue */
  function catalogue() {
    return {
      appareils: D11.APPAREILS.map(a => ({ id: a.id, nom: a.nom, q_ls: a.q, dmin_mm: a.dmin, coefficient_tableau_2: a.coef, eau_chaude: a.ecs === "oui" ? "oui" : "seulement s'il reçoit l'eau chaude", ...(a.machine ? { machine_a_laver: true } : {}) })),
      appareils_eau_froide_seule: Object.entries(D11.EAU_FROIDE_SEULE).map(([id, nom]) => ({ id, nom })),
      materiaux: Object.entries(D12.MATERIAUX).map(([id, m]) => ({ id, nom: m.nom, tubes: m.tubes.slice().sort((a, b) => a.di - b.di).map(c => ({ tube: c.tube, di_mm: c.di, de_mm: c.de })) })),
      vitesses_de_calcul_ms: D11.V_CALCUL, vitesse_limite_ms: arr(D11.V_LIMITE, 2), pression_puisage_min_bar: arr(D11.P_PUISAGE_MIN), pression_logement_min_bar: D11.P_LOGEMENT_MIN, pression_statique_max_bar: D11.P_STAT_MAX,
      modes: MODES, usages: USAGES, isolants: ISOLANTS,
      postes: P ? P.CATALOGUE.map(g => ({ groupe: g.groupe, cles: g.items.map(([cle, nom]) => ({ cle, nom })) })) : [],
      profils: P ? P.PROFILS_LISTE() : [],
      architectures_bouclage: K ? K.ARCHITECTURES.map(a => ({ id: a.id, nom: a.nom, ecart_pertes: a.ecart })) : [],
      types_production: TYPES_PROD,
      textes_reference: { distribution: D11.SOURCE, maintien: "NF DTU 60.11 P1-2 (août 2013)", production: "NF EN 12831-3 (juillet 2017)", ...(K ? { options_non_normatives: Object.values(K.GUIDES) } : {}) }
    };
  }

  /* ------------------------------------------------------------------ outils */
  const sansEntree = { type: "object", properties: {}, additionalProperties: false };
  function outils() {
    return [
      { name: "ecs_catalogue", title: "Catalogue de la calculette ECS", lieu: "partout", lecture: true,
        description: "Rend les appareils d'eau chaude (identifiants, débits du tableau 1 du NF DTU 60.11 P1-1), ceux en eau froide seule à exclure, les matériaux et leurs tubes, les modes de maintien, les types de bâtiment et les postes de besoin de la NF EN 12831-3. À lire avant de saisir un projet.",
        inputSchema: sansEntree, executer: () => catalogue() },
      { name: "ecs_exemple", title: "Exemple de projet ECS", lieu: "partout", lecture: true,
        description: "Rend un projet complet (petit collectif R+2 : production, colonne bouclée, logements et leurs appareils, besoins) au format attendu par ecs_calculer : modèle à recopier.",
        inputSchema: sansEntree, executer: () => exemple() },
      { name: "ecs_calculer", title: "Calculer l'eau chaude sanitaire", lieu: "partout", lecture: true,
        description: "Calcule un projet d'eau chaude sanitaire : distribution de la production aux appareils (débits de pointe, diamètres, vitesses, pertes de charge, pressions ; NF DTU 60.11 P1-1), maintien en température (boucles, retours, températures, circulateur et équilibrage, ou ruban chauffant, ou volumes sans maintien ; NF DTU 60.11 P1-2, arrêté du 23 juin 1978 art. 36) et production (besoins, volume et puissance ; NF EN 12831-3). Le bouclage reprend les diamètres de la distribution. Rend conforme, verdict, alertes citées et hypothèses. Ne modifie rien.",
        inputSchema: { type: "object", required: ["reseau"], properties: { reseau: schema() } }, executer: a => calculer(a && a.reseau).resume },
      { name: "ecs_reprise_eau_froide", title: "Reprendre un réseau de la Calculette Eau froide", lieu: "partout", lecture: true,
        description: "Convertit un réseau enregistré par la Calculette Eau froide (ou rendu par eau_froide_cvc_lire) en projet d'eau chaude : niveaux, tracé et appareils ; WC et urinoirs retirés, machines et postes d'eau retirés sauf s'ils sont dans garder, groupe vidé retiré avec son tronçon. Rend le réseau à compléter (fins de boucle, besoins) puis à passer à ecs_calculer ou ecs_charger. Ne modifie rien.",
        inputSchema: { type: "object", required: ["reseau_eau_froide"], properties: {
          reseau_eau_froide: { type: "object", description: "Réseau de la Calculette Eau froide : parametres.etages, noeuds (source, noeud, groupe avec appareils), troncons." },
          garder: { type: "array", items: { type: "string", enum: D11.APPAREILS.filter(a => a.ecs === "option").map(a => a.id) }, description: "Appareils le plus souvent en eau froide seule à reprendre quand même en eau chaude." } } },
        executer: a => repriseEauFroide(a) }
    ];
  }
  // Outils propres à la page : ils agissent sur le scénario affiché. execute est donné par la page.
  function outilsPage() {
    return [
      { name: "ecs_lire", title: "Lire le projet de la page", lieu: "page", lecture: true,
        description: "Rend le scénario affiché dans la page (réseau, paramètres et production saisis par l'utilisateur) et le résumé de son calcul.", inputSchema: sansEntree },
      { name: "ecs_charger", title: "Charger un projet dans la page", lieu: "page", lecture: false,
        description: "Remplace le scénario affiché dans la page par celui donné, dispose le synoptique s'il n'a pas de coordonnées, recalcule et rend le résumé. Le scénario remplacé reste récupérable par ecs_restaurer.",
        inputSchema: { type: "object", required: ["reseau"], properties: { reseau: schema() } } },
      { name: "ecs_restaurer", title: "Restaurer le projet d'avant", lieu: "page", lecture: false,
        description: "Remet dans la page le scénario qu'avait remplacé le dernier ecs_charger.", inputSchema: sansEntree },
      { name: "ecs_note", title: "Note de calcul ECS", lieu: "page", lecture: true,
        description: "Produit la note de calcul à la charte B27 (page de garde, hypothèses et méthode, schéma de principe, besoins et production, synoptique, distribution, bouclage, rappels réglementaires, conclusion) pour le scénario de la page, à imprimer en PDF depuis le navigateur. Option affaire : champs de la page de garde (projet, lieu, phase, numero, reference, date, indice, moa, moaAdresse, archi, archiAdresse, etabli, verifie). L'indice ne change qu'à une nouvelle diffusion.",
        inputSchema: { type: "object", properties: {
          affaire: { type: "object", additionalProperties: { type: "string" }, description: "Champs de la page de garde à reprendre (ils restent enregistrés dans la page)." },
          sortie: { type: "string", enum: ["ouvrir", "telecharger", "html", "resume"], default: "ouvrir", description: "ouvrir : la note s'ouvre dans un nouvel onglet ; telecharger : fichier .html ; html : rend le HTML complet ; resume : titre, nom de fichier et sommaire seulement." } } } }
    ];
  }

  const publie = C.publie;
  function description() {
    return {
      convention: CONVENTION, ...OUTIL,
      pages: [{ url: OUTIL.url + "ecs.html", titre: "Calculette ECS et bouclage : production, distribution et maintien en température", api: "window.B27", webmcp: true }],
      moteurs: [
        { fichier: "src/api_ia.js", global: "B27_IA", node: "require('./src/api_ia.js')", role: "outils, schémas, calcul et résumé" },
        { fichier: "src/pilotage_ia.js", global: "PILOTAGE_IA", node: "require('./src/pilotage_ia.js')", role: "partie commune du pilotage par une IA des outils B27 (window.B27, WebMCP, serveur MCP)" },
        { fichier: "src/modele_ecs.js", global: "ECS_MODELE", node: "require('./src/modele_ecs.js')", role: "projet et calcul complet, communs à la page" },
        { fichier: "src/dtu6011_p11.js", global: "DTU6011P11", node: "require('./src/dtu6011_p11.js')", role: "distribution, NF DTU 60.11 P1-1" },
        { fichier: "src/dtu6011_p12.js", global: "DTU6011P12", node: "require('./src/dtu6011_p12.js')", role: "maintien en température, NF DTU 60.11 P1-2" },
        { fichier: "src/en12831_3.js", global: "EN12831_3", node: "require('./src/en12831_3.js')", role: "besoins et production, NF EN 12831-3" },
        { fichier: "src/production.js", global: "ECS_PRODUCTION", node: "require('./src/production.js')", role: "postes de besoin, production retenue et contrôles" },
        { fichier: "src/costic.js", global: "ECS_COSTIC", node: "require('./src/costic.js')", role: "guides ADEME/COSTIC en option non normative : besoins, profils, volumes de pointe des logements, estimation rapide du bouclage" }
      ],
      mcp: { transport: "stdio", commande: "node src/mcp_serveur.js", versions: [C.MCP_NOUVELLE, C.MCP_ANCIENNES[0]] },
      outils: [...outils().map(publie), ...outilsPage().map(publie)]
    };
  }

  /* ------------------------------------------------------------------ dans la page
     La page fournit cle, versionTrace, reseau(), resultat() ({ distribution, bouclage,
     production }), installer(r, disposer), pret(), affaire(champs) et note(). */
  function actionsPage(page) {
    return C.actionsPage({ page, cle: "reseau", completer, resumer,
      messages: { noteVide: () => ["Rien à mettre dans la note : chargez d'abord un projet avec des besoins ou un réseau relié à la production."] } });
  }
  function brancherPage(page) {
    return C.brancherPage({
      outil: OUTIL, prefixe: "ecs_", cle: "reseau", decrire: description,
      outils: outils(), outilsPage: outilsPage(), actions: actionsPage(page),
      aide: `Calculette ECS pilotable : B27.outils() liste les outils, B27.appeler(nom, entree) en lance un ; raccourcis B27.exemple(), B27.calculer(reseau), B27.charger(reseau), B27.lire(), B27.note(). Description complète : B27.decrire() ou ${OUTIL.url}b27-outil.json.`,
      raccourcis: { catalogue, exemple, calculer: reseau => calculer(reseau).resume, repriseEauFroide: (ef, garder) => repriseEauFroide({ reseau_eau_froide: ef, garder: garder || [] }) }
    });
  }

  const API = { CONVENTION, OUTIL, schema, completer, resumer, calculer, exemple, repriseEauFroide, catalogue, outils, outilsPage, publie, description, actionsPage, brancherPage };
  if (enNode) module.exports = API;
  else racine.B27_IA = API;
})(typeof window !== "undefined" ? window : this);

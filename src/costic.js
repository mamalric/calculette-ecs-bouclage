/* Calculette ECS et Bouclage : données et calculs repris des guides ADEME/COSTIC, proposés en
   option et toujours signalés non normatifs (décision de Marius du 2026-11-29 ; jour de pointe et
   contrôle des pointes du logement collectif, décisions du 2026-12-06).
   - Guide habitat : ADEME/COSTIC, "Les besoins d'eau chaude sanitaire en habitat individuel et
     collectif", guide technique réf. 8809, mai 2016.
   - Guide tertiaire : COSTIC, GRDF, ADEME, "Vers une meilleure connaissance des besoins d'eau chaude
     sanitaire en tertiaire", réf. ADEME 011290, septembre 2020.
   - Guide des réseaux bouclés : COSTIC, ADEME, EDF, "La conception des réseaux bouclés d'eau chaude
     sanitaire", réf. ADEME 011437, février 2021.
   Les besoins sont des moyennes annuelles par jour, en litres à 40 °C, mesurées en sortie de
   production : absences comprises, et une part des pertes de distribution aussi (habitat p. 5 et 6,
   tertiaire p. 6). Ils se multiplient par un coefficient du jour de pointe avant d'entrer dans la
   méthode de la NF EN 12831-3. Global ECS_COSTIC. */
(function (racine) {
  "use strict";
  const enNode = typeof module !== "undefined" && module.exports;
  const D12 = (racine && racine.DTU6011P12) || (enNode ? require("./dtu6011_p12.js") : null);

  const GUIDES = {
    habitat: "guide ADEME/COSTIC des besoins d'ECS en habitat (mai 2016)",
    tertiaire: "guide COSTIC des besoins d'ECS en tertiaire (septembre 2020)",
    bouclage: "guide COSTIC des réseaux bouclés d'ECS (février 2021)"
  };
  const T_REF = 40;                 // température de référence des besoins mesurés
  const T_FROIDE_POINTES = 9;       // eau froide des volumes de pointe (habitat p. 5, fig. 30)
  const LOGEMENT_STANDARD = 125;    // l/j à 40 °C par logement standard, à l'échelle de l'immeuble (habitat § 2.2.1, p. 14)
  const POINTE_HABITAT = { k: 2, source: "guide habitat, p. 15 : un immeuble consomme au plus 2 fois sa moyenne journalière (32 immeubles suivis)" };

  /* Logement standard : T3 du parc social, 2,1 personnes. Nombre de logements standards Ns par
     type de logement et par parc (guide habitat, fig. 13 p. 14 et fig. 29 p. 25). */
  const TYPES_LOGEMENT = [
    { id: "T1", prive: 0.6, social: 0.6 }, { id: "T2", prive: 0.7, social: 0.7 }, { id: "T3", prive: 0.9, social: 1.0 },
    { id: "T4", prive: 1.1, social: 1.4 }, { id: "T5", prive: 1.3, social: 1.8 }, { id: "T6", nom: "T6 et plus", prive: 1.4, social: 1.9 }
  ];

  /* Coefficients du jour de pointe : maximum observé par le guide pour l'usage. null : le guide n'en
     donne pas, le coefficient est à fixer par l'ingénieur. */
  const P150 = "guide tertiaire, § 6.3, p. 150";
  const PT = {
    ehpad: { k: 2.5, source: P150 + " : 1,5 à 2,5 fois la moyenne pour les EHPAD, les établissements pour personnes handicapées et les piscines municipales" },
    hotel: { k: 3, source: P150 + " : 2 à 3 fois pour les hôtels et les restaurants d'entreprise" },
    hopital: { k: 4.5, source: P150 + " : 2 à 4,5 fois pour les hôpitaux" },
    bureaux: { k: 1.7, source: "guide tertiaire, p. 137, fig. 135 : jusqu'à 1,7 fois sur un immeuble de bureaux suivi" },
    stade: { k: 5, source: "guide tertiaire, p. 119, fig. 115 : jusqu'à 5 fois sur un stade suivi" }
  };
  const F144 = "guide tertiaire, fig. 144, p. 149 et 150";

  /* Besoins par usage, en litres à 40 °C par unité et par jour, fourchette des valeurs types. */
  const virgule = x => String(x).replace(".", ",");
  const LOGEMENTS = TYPES_LOGEMENT.flatMap(t => (t.prive === t.social ? [["", t.prive]] : [["prive", t.prive], ["social", t.social]]).map(([parc, ns]) => ({
    id: "log-" + t.id + (parc ? "-" + parc : ""), groupe: "habitat", nom: `Logement ${t.nom || t.id}${parc ? ", parc " + (parc === "prive" ? "privé" : "social") : ""} (${virgule(ns)} logement standard)`,
    unite: "logement", ns, min: null, max: null, defaut: LOGEMENT_STANDARD, pointe: POINTE_HABITAT,
    source: "guide habitat, fig. 13 et 29 (logements standards), p. 14 (125 l à 40 °C par logement standard et par jour)" })));
  // et : écart-type publié, la fourchette retenue étant alors la moyenne plus ou moins un écart-type
  const t = (id, nom, unite, min, max, pointe, source, defaut, et) => ({ id, groupe: "tertiaire", nom, unite, min, max, defaut: defaut != null ? defaut : (min + max) / 2, et: et || null, pointe: pointe || null, source: source || F144 });
  const TERTIAIRE = [
    t("resto-lf-ef", "Restauration collective, liaison froide, lave-vaisselle en eau froide", "repas", 2, 3, PT.hotel),
    t("resto-lf-ecs", "Restauration collective, liaison froide, lave-vaisselle en ECS", "repas", 5, 10, PT.hotel),
    t("resto-sp-ef", "Restauration collective, repas préparés sur place, lave-vaisselle en eau froide", "repas", 5, 15, PT.hotel),
    t("resto-sp-ecs", "Restauration collective, repas préparés sur place, lave-vaisselle en ECS", "repas", 10, 25, PT.hotel),
    t("resto-rapide", "Restauration rapide et self-service (bibliographie)", "repas", 7, 14, null, "guide tertiaire, fig. 93, p. 100"),
    t("resto-trad", "Restauration traditionnelle (bibliographie)", "repas", 15, 35, null, "guide tertiaire, fig. 93, p. 100"),
    t("resto-gastro", "Restauration gastronomique (bibliographie)", "repas", 22, 40, null, "guide tertiaire, fig. 93, p. 100"),
    t("petit-dejeuner", "Petit-déjeuner (bibliographie)", "petit-déjeuner", 4, 7, null, "guide tertiaire, fig. 93, p. 100"),
    t("lingerie", "Lingerie, laveuses-essoreuses en ECS", "kg de linge", 4, 8, null, F144 + ", note 4", 6),
    t("ehpad-sans", "EHPAD ou MAS, sans restauration ni lingerie", "lit", 10, 20, PT.ehpad),
    t("ehpad-lf", "EHPAD, liaison froide, lave-vaisselle en ECS, sans lingerie", "lit", 20, 40, PT.ehpad),
    t("ehpad-lf-ling", "EHPAD, liaison froide, lave-vaisselle et lingerie en ECS", "lit", 30, 65, PT.ehpad),
    t("ehpad-sp-ef", "EHPAD, cuisine sur place, lave-vaisselle en eau froide, lingerie en ECS", "lit", 30, 75, PT.ehpad),
    t("ehpad-sp-ecs", "EHPAD, cuisine sur place, lave-vaisselle et lingerie en ECS", "lit", 40, 95, PT.ehpad),
    t("hopital", "Hôpital, services variés", "lit", 15, 90, PT.hopital),
    t("fam", "Foyer d'accueil médicalisé, cuisine sur place, lave-vaisselle et lingerie en ECS", "lit", 45, 130, PT.ehpad),
    t("foyer-sans", "Foyer de vie ou d'hébergement, sans restauration ni lingerie", "lit", 20, 70, PT.ehpad),
    t("foyer-sp", "Foyer de vie ou d'hébergement, cuisine sur place, lave-vaisselle et lingerie en ECS", "lit", 45, 145, PT.ehpad),
    t("residence-services", "Résidence services ou autonomie, T1 à T4", "logement", 43, 95, null, F144, 69, 26),
    t("hotel-3", "Hôtel-restaurant 3 étoiles, sans lingerie", "nuitée", 57, 99, PT.hotel, F144, 78, 21),
    t("hotel-4", "Hôtel-restaurant 4 étoiles, sans lingerie", "nuitée", 77, 139, PT.hotel, F144, 108, 31),
    t("piscine", "Piscine : douches, lavabos et snack éventuel", "baigneur", 10, 30, PT.ehpad),
    t("ecole-sans", "École, collège ou lycée sans internat, sans restaurant", "élève", 2, 4),
    t("ecole-lf-ef", "École, collège ou lycée sans internat, liaison froide, lave-vaisselle en eau froide", "élève", 4, 7),
    t("ecole-lf-ecs", "École, collège ou lycée sans internat, liaison froide, lave-vaisselle en ECS", "élève", 7, 12),
    t("ecole-sp-ef", "École, collège ou lycée sans internat, cuisine sur place, lave-vaisselle en eau froide", "élève", 7, 14),
    t("ecole-sp-ecs", "École, collège ou lycée sans internat, cuisine sur place, lave-vaisselle en ECS", "élève", 12, 21),
    t("lycee-int-lf", "Lycée avec internat (5 à 50 % d'internes), liaison froide, lave-vaisselle en eau froide", "élève", 6, 44),
    t("lycee-int-sp", "Lycée avec internat (5 à 50 % d'internes), cuisine sur place, lave-vaisselle en ECS", "élève", 14, 64),
    t("bureaux-employe", "Bureaux, par employé, hors douches de sport et restaurant", "employé", 5, 10, PT.bureaux),
    t("bureaux-m2", "Bureaux, par m², hors douches de sport et restaurant", "m²", 0.1, 0.3, PT.bureaux),
    t("camping", "Camping, blocs sanitaires, en juillet et août", "emplacement", 50, 190),
    t("fjt", "Foyer de jeunes travailleurs", "chambre", 45, 145),
    t("creche", "Crèche, par place offerte", "place", 5, 40),
    t("gymnase", "Gymnase, sports en salle (bibliographie)", "pratiquant", 45, 50, null, "guide tertiaire, fig. 114, p. 118"),
    t("stade", "Vestiaires de stade (bibliographie)", "pratiquant", 65, 75, PT.stade, "guide tertiaire, fig. 114, p. 118")
  ];
  const BESOINS = LOGEMENTS.concat(TERTIAIRE);
  // Précision sur l'unité, pour le détail du calcul
  const PAR = { "élève": "par élève et par jour de classe", "employé": "par employé et par jour ouvré", "m²": "par m² et par jour ouvré", place: "par place offerte et par jour d'ouverture", emplacement: "par emplacement nu et par jour" };

  /* Profils horaires de puisage, en % du besoin journalier. Logement collectif : courbe moyenne des
     32 immeubles suivis, relevée sur la figure (0,1 point près). Tertiaire : tableaux, chacun relevé
     sur un seul site, que le guide présente comme des exemples (p. 6). */
  const PROFILS = {
    habitatDimanche: { nom: "Logement collectif, dimanche (moyenne de 32 immeubles)", jours: "dimanche", source: "guide habitat, fig. 21 et 22, p. 20 et 21, courbe moyenne des 32 sites", x: [1.59, 0.98, 0.62, 0.48, 0.48, 0.65, 1.03, 1.72, 3.54, 5.69, 7.10, 7.40, 7.35, 6.91, 5.64, 4.70, 4.92, 5.67, 7.16, 7.87, 7.32, 5.25, 3.65, 2.33] },
    habitatSamedi: { nom: "Logement collectif, samedi (moyenne de 32 immeubles)", jours: "samedi", source: "guide habitat, fig. 21 et 22, p. 20 et 21, courbe moyenne des 32 sites", x: [1.67, 0.98, 0.62, 0.48, 0.57, 0.84, 1.59, 3.27, 5.12, 6.81, 7.19, 7.00, 7.22, 7.00, 5.73, 4.90, 4.71, 5.26, 6.09, 6.58, 6.03, 4.49, 3.41, 2.61] },
    habitatSemaine: { nom: "Logement collectif, jour de semaine (moyenne de 32 immeubles)", jours: "lundi à vendredi", source: "guide habitat, fig. 21 et 22, p. 20 et 21, courbe moyenne des 32 sites", x: [1.45, 0.79, 0.48, 0.48, 0.79, 1.64, 3.99, 5.84, 5.01, 5.18, 5.23, 5.31, 5.95, 5.43, 4.10, 3.69, 4.04, 5.51, 7.00, 8.27, 7.77, 5.62, 3.96, 2.64] },
    ehpad94: { nom: "EHPAD de 94 lits, cuisine sur place, lave-vaisselle et lingerie en ECS", jours: "tous les jours", source: "guide tertiaire, fig. 27, p. 34", x: [0.4, 0.4, 0.3, 0.3, 0.4, 0.8, 1.6, 3.6, 8.3, 9.3, 8.0, 6.7, 7.9, 11.4, 5.2, 3.5, 2.6, 3.5, 6.0, 9.2, 5.9, 2.1, 2.0, 0.7] },
    ehpad94ef: { nom: "EHPAD de 94 lits, cuisine sur place, lave-vaisselle en eau froide", jours: "tous les jours", source: "guide tertiaire, fig. 28, p. 35", x: [0.4, 0.4, 0.3, 0.4, 0.4, 1.1, 1.7, 4.3, 11.4, 11.7, 7.8, 8.4, 6.4, 9.1, 4.4, 3.5, 2.5, 2.9, 3.8, 7.0, 6.4, 3.1, 1.8, 0.8] },
    ehpad39: { nom: "EHPAD de 39 lits, lingerie, sans cuisine", jours: "tous les jours", source: "guide tertiaire, fig. 29, p. 36", x: [0.1, 0.2, 0.2, 0.1, 0.2, 0.3, 1.9, 12.0, 9.9, 16.1, 14.5, 11.2, 7.6, 6.6, 5.0, 2.4, 2.1, 1.3, 3.3, 2.0, 1.8, 0.5, 0.2, 0.2] },
    hopital327: { nom: "Hôpital de 327 lits (maternité, pédiatrie, hématologie)", jours: "tous les jours", source: "guide tertiaire, fig. 40, p. 46", x: [1.0, 0.9, 0.8, 0.9, 0.9, 0.9, 1.8, 6.2, 9.8, 13.1, 11.0, 8.4, 5.6, 6.4, 4.6, 3.5, 3.1, 3.4, 3.6, 3.8, 4.2, 2.6, 1.9, 1.4] },
    hopital115: { nom: "Hôpital de 115 lits (chirurgie, maternité)", jours: "lundi à vendredi", source: "guide tertiaire, fig. 41, p. 47", x: [0.5, 0.5, 0.5, 0.7, 1.6, 4.5, 7.9, 8.6, 7.9, 6.8, 6.1, 6.1, 5.6, 5.8, 7.0, 7.7, 6.5, 5.9, 4.8, 2.4, 1.0, 0.8, 0.6, 0.5] },
    hopital152: { nom: "Hôpital de 152 lits (maternité, chirurgie, médecine)", jours: "lundi à vendredi", source: "guide tertiaire, fig. 42, p. 48", x: [0.3, 0.2, 0.1, 0.1, 0.1, 0.2, 1.0, 5.7, 11.5, 13.3, 12.3, 9.2, 6.9, 11.8, 7.9, 7.5, 2.8, 1.5, 1.6, 3.4, 1.2, 0.6, 0.3, 0.3] },
    fam36: { nom: "Foyer d'accueil médicalisé de 36 lits, cuisine sur place, lingerie", jours: "lundi à vendredi", source: "guide tertiaire, fig. 54, p. 59", x: [0.1, 0.1, 0.1, 0.1, 0.1, 0.3, 1.3, 7.2, 8.7, 8.4, 6.7, 4.7, 7.0, 5.5, 2.0, 1.7, 6.5, 17.7, 12.3, 5.2, 3.2, 0.6, 0.3, 0.2] },
    foyer78: { nom: "Foyer d'hébergement et ESAT, 78 lits", jours: "lundi à vendredi", source: "guide tertiaire, fig. 55, p. 60", x: [0.0, 0.0, 0.0, 0.0, 0.1, 2.0, 7.1, 14.6, 6.5, 4.2, 4.4, 5.2, 6.9, 6.5, 4.6, 4.5, 5.5, 6.2, 4.4, 7.0, 6.9, 2.3, 0.6, 0.2] },
    foyer59: { nom: "Foyer d'accueil médicalisé et foyer de vie, 59 lits", jours: "lundi à vendredi", source: "guide tertiaire, fig. 56, p. 61", x: [0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.7, 13.8, 18.4, 12.3, 5.3, 3.5, 3.0, 3.5, 2.5, 1.5, 1.6, 14.5, 13.8, 2.3, 2.2, 0.3, 0.2, 0.1] },
    hotelNC: { nom: "Hôtel non classé de 97 chambres, sans restaurant", jours: "lundi à jeudi", source: "guide tertiaire, fig. 74, p. 81", x: [2.8, 1.5, 0.6, 0.4, 0.3, 0.4, 2.4, 8.0, 9.4, 7.7, 5.3, 2.5, 0.9, 0.6, 0.8, 0.9, 1.0, 1.8, 6.3, 12.8, 12.3, 8.9, 6.9, 5.5] },
    hotel3: { nom: "Hôtel-restaurant 3 étoiles de 86 chambres", jours: "mardi à vendredi", source: "guide tertiaire, fig. 75, p. 82", x: [1.3, 0.7, 0.4, 0.3, 0.4, 1.1, 9.6, 21.5, 11.7, 5.5, 4.6, 3.8, 1.5, 2.6, 2.2, 1.6, 1.4, 2.0, 4.4, 5.0, 3.9, 5.1, 5.5, 3.8] },
    hotel4: { nom: "Hôtel-restaurant 4 étoiles de 95 chambres", jours: "mardi à vendredi", source: "guide tertiaire, fig. 76, p. 83", x: [1.4, 0.9, 0.8, 0.8, 1.1, 4.1, 11.2, 14.2, 9.1, 5.9, 3.3, 2.7, 3.0, 2.9, 1.9, 1.6, 2.3, 4.4, 6.6, 5.4, 4.5, 5.2, 4.1, 2.7] },
    residenceHot: { nom: "Résidence hôtelière 3 étoiles de 106 logements", jours: "mardi à vendredi", source: "guide tertiaire, fig. 77, p. 84", x: [2.2, 0.7, 0.3, 0.2, 0.3, 1.0, 6.9, 16.8, 11.7, 6.6, 4.8, 2.8, 2.3, 2.0, 1.3, 1.4, 1.3, 2.4, 4.9, 6.7, 6.6, 6.4, 5.8, 4.6] },
    restoEntreprise: { nom: "Restaurant d'entreprise, 500 repas le midi", jours: "lundi à vendredi", source: "guide tertiaire, fig. 91, p. 96", x: [0.0, 0.0, 0.0, 0.0, 0.0, 0.3, 2.4, 10.4, 7.4, 7.2, 13.3, 10.0, 15.3, 15.8, 15.6, 1.2, 0.3, 0.2, 0.2, 0.1, 0.0, 0.0, 0.0, 0.0] },
    restoCollege: { nom: "Restaurant de collège, 430 repas", jours: "lundi, mardi, jeudi et vendredi", source: "guide tertiaire, fig. 92, p. 97", x: [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 7.0, 7.1, 10.1, 13.7, 12.1, 5.7, 12.7, 22.6, 7.8, 0.7, 0.2, 0.4, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0] },
    restaurant: { nom: "Restaurant (synthèse bibliographique)", jours: "tous les jours", source: "guide tertiaire, fig. 95, p. 102", x: [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 3.0, 6.0, 14.0, 13.0, 3.0, 9.0, 11.0, 9.0, 2.0, 3.0, 1.0, 3.0, 5.0, 6.0, 8.0, 2.0, 1.0] },
    detention: { nom: "Centre de détention de 400 places", jours: "lundi à vendredi", source: "guide tertiaire, fig. 124, p. 127", x: [0.1, 0.0, 0.0, 0.0, 0.0, 0.0, 1.1, 5.6, 7.1, 7.4, 7.4, 6.2, 5.0, 6.6, 6.0, 8.2, 10.5, 11.3, 11.7, 3.6, 1.1, 0.6, 0.3, 0.1] },
    nautique: { nom: "Centre nautique de 32 douches, hors vacances", jours: "dimanche (jour au pic le plus fort)", source: "guide tertiaire, fig. 109, p. 113", x: [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.1, 0.0, 6.1, 20.1, 27.2, 24.2, 17.8, 0.8, 0.4, 0.5, 2.0, 0.2, 0.4, 0.0, 0.0, 0.0, 0.0] },
    internat: { nom: "Internat de lycée, 125 internes", jours: "lundi (jour au pic le plus fort)", source: "guide tertiaire, fig. 132, p. 134", x: [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.3, 5.4, 2.8, 6.9, 7.7, 4.4, 2.6, 4.4, 6.9, 13.1, 1.0, 2.0, 1.0, 0.5, 5.9, 5.7, 27.0, 2.3] },
  };

  /* Volumes de pointe du logement collectif, en litres à 60 °C avec une eau froide à 9 °C (guide
     habitat, fig. 30, p. 25) : sur 10 min selon le nombre de logements n, sur 1 h à 8 h selon le
     nombre de logements standards Ns ; chaque formule a son domaine de validité. */
  const POINTES = [
    { h: 1 / 6, a: 61, b: 0.503, base: "n", min: 10 }, { h: 1, a: 83, b: 0.708, base: "ns", min: 10 },
    { h: 2, a: 108, b: 0.773, base: "ns", min: 20 }, { h: 3, a: 116, b: 0.815, base: "ns", min: 20 },
    { h: 4, a: 162, b: 0.789, base: "ns", min: 20 }, { h: 5, a: 189, b: 0.784, base: "ns", min: 20 },
    { h: 6, a: 241, b: 0.758, base: "ns", min: 20 }, { h: 7, a: 277, b: 0.75, base: "ns", min: 20 },
    { h: 8, a: 294, b: 0.762, base: "ns", min: 20 }
  ];
  function pointesHabitat(n, ns) {
    return POINTES.map(p => {
      const x = p.base === "n" ? n : ns;
      return { heures: p.h, litres: p.a * Math.pow(x, p.b), base: p.base, x, min: p.min, valide: x > p.min, formule: `${p.a} x ${p.base === "n" ? "n" : "Ns"}^${virgule(p.b)}` };
    });
  }

  /* Architectures du bouclage : écart des pertes par rapport à une distribution en colonnes
     montantes, calculé par le guide sur son immeuble de référence de 12 logements en R+2 (fig. 15,
     p. 18 à 20, et fig. 16, p. 21), à titre d'exemple. */
  const ARCHITECTURES = [
    { id: "colonnes", nom: "Colonnes montantes (référence)", ecart: 0 },
    { id: "horizontale", nom: "Distribution horizontale par étage", ecart: 0.03, note: "+3 % sur l'immeuble de référence, environ +30 % sur un EHPAD de 90 lits en R+3 (fig. 16)" },
    { id: "parapluieAller", nom: "Parapluie, collecteur aller vertical commun", ecart: -0.07 },
    { id: "parapluieRetour", nom: "Parapluie, collecteur retour vertical commun", ecart: -0.09 },
    { id: "premiereColonne", nom: "Parapluie, première colonne commune", ecart: -0.17 },
    { id: "uInverse", nom: "Colonnes en U inversé", ecart: -0.16 },
    { id: "retoursCourts", nom: "Horizontale avec retours plus courts", ecart: -0.17 }
  ];

  /* Estimation rapide des pertes d'un bouclage en avant-projet : P = Ul L (θe - θa) sur l'aller et le
     retour (guide des réseaux bouclés, § 3.5.1, p. 33), Ul pris au maximum de la classe
     d'isolation de la NF EN 12828+A1 (tableau C.2, comme le synoptique), eau à la température de
     départ sur tout le réseau (valeur majorante), majoration des pertes singulières, puis écart de
     l'architecture quand les longueurs sont estimées pour des colonnes montantes. */
  function estimationBouclage(e) {
    const num = (v, d) => (v === "" || v == null || !isFinite(Number(v))) ? d : Number(v);
    const classe = Math.min(6, Math.max(1, Math.round(num(e.classe, 4)))), dT = num(e.tEau, 60) - num(e.ta, 20);
    const la = Math.max(0, num(e.la, 0)), lr = Math.max(0, num(e.lr, 0)), dea = num(e.dea, 0), der = num(e.der, 0);
    const arch = ARCHITECTURES.find(a => a.id === e.architecture) || ARCHITECTURES[0];
    const erreurs = [];
    if (!(la > 0)) erreurs.push("Estimation rapide : longueur de l'aller à saisir");
    if (la > 0 && !(dea > 0)) erreurs.push("Estimation rapide : diamètre extérieur de l'aller à saisir");
    if (lr > 0 && !(der > 0)) erreurs.push("Estimation rapide : diamètre extérieur du retour à saisir");
    if (!(dT > 0)) erreurs.push("Estimation rapide : la température de l'eau doit dépasser l'ambiance");
    const ulA = dea > 0 ? D12.ulClasse(classe, dea) : 0, ulR = der > 0 ? D12.ulClasse(classe, der) : 0;
    const pa = ulA * la * Math.max(0, dT), pr = ulR * lr * Math.max(0, dT), maj = Math.max(0, num(e.majoration, 0));
    const brut = (pa + pr) * (1 + maj);
    return { classe, dT, la, lr, dea, der, ulA, ulR, pa, pr, majoration: maj, architecture: arch, brut, total: erreurs.length ? 0 : brut * (1 + arch.ecart), erreurs };
  }

  const API = { GUIDES, T_REF, T_FROIDE_POINTES, LOGEMENT_STANDARD, POINTE_HABITAT, TYPES_LOGEMENT, BESOINS, PAR, PROFILS, POINTES, ARCHITECTURES,
    besoin: id => BESOINS.find(b => b.id === id), pointesHabitat, estimationBouclage };
  if (enNode) module.exports = API;
  else racine.ECS_COSTIC = API;
})(typeof window !== "undefined" ? window : this);

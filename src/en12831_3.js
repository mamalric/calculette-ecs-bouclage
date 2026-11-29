/* Calculette ECS et Bouclage : moteur de la NF EN 12831-3 (juillet 2017), dimensionnement de la
   production d'eau chaude sanitaire par comparaison des courbes cumulées des besoins et de la
   fourniture, au pas d'une minute.
   Aucune dépendance, aucun accès au DOM : le même fichier sert à la page (script classique) et
   aux tests (Node, via module.exports).
   Textes de la bibliothèque : NF-EN-12831-3_2017_AICS-1 (formules et tableaux de l'annexe B relus
   en image le 2026-11-29) et FD-CEN-TR-12831-4_2019_ALGG-1 (exemple de calcul). La source est
   rappelée sur chaque valeur. L'annexe B est informative ; la France n'ayant pas publié d'annexe
   nationale, ses valeurs s'appliquent à défaut (§ 6.3 à 6.5). */
(function (racine) {
  "use strict";

  const SOURCE = "NF EN 12831-3 (juillet 2017)";

  /* Valeurs générales (B.4) : masse volumique de l'eau 1 kg/l (B.4.1), capacité thermique
     massique de l'eau 4,2 kJ/(kg.K) et du générateur 0,5 kJ/(kg.K) (B.4.2). */
  const RHO = 1;
  const CW = 4.2;
  const CM = 0.5;

  /* Températures par défaut (tableau B.6) : puisage 42 °C (température minimale de l'eau
     mélangée au robinet), eau froide 10 °C à l'entrée du bâtiment. */
  const T_PUISAGE = 42;
  const T_FROIDE = 10;

  /* Profils horaires en % du volume journalier, de 0 h à 24 h.
     Tableau B.1 : profils de l'EN 50440 (XXS à XXL), logements à puisages domestiques.
     Tableau B.2 : profils par catégorie de bâtiment. Les sommes publiées s'écartent de 100 %
     de quelques dixièmes (arrondis du tableau) : les profils sont normalisés à l'emploi
     (Σ xh = 1, § 6.4.1). */
  const PROFILS = {
    XXS: { nom: "EN 50440, profil XXS", source: "tableau B.1",
      x: [0, 0, 0, 0, 0, 0, 0, 10, 5, 5, 0, 10, 15, 0, 0, 0, 0, 0, 15, 10, 10, 20, 0, 0] },
    XS: { nom: "EN 50440, profil XS", source: "tableau B.1",
      x: [0, 0, 0, 0, 0, 0, 0, 25, 0, 0, 0, 0, 25, 0, 0, 0, 0, 0, 0, 0, 50, 0, 0, 0] },
    S: { nom: "EN 50440, profil S", source: "tableau B.1",
      x: [0, 0, 0, 0, 0, 0, 0, 10, 5, 5, 0, 10, 15, 0, 0, 0, 0, 0, 10, 0, 20, 25, 0, 0] },
    M: { nom: "EN 50440, profil M", source: "tableau B.1",
      x: [0, 0, 0, 0, 0, 0, 0, 27.5, 7.2, 3.6, 1.8, 3.6, 5.4, 0, 1.8, 1.8, 1.8, 0, 5.4, 1.8, 12.6, 25.7, 0, 0] },
    L: { nom: "EN 50440, profil L", source: "tableau B.1",
      x: [0, 0, 0, 0, 0, 0, 0, 14.7, 33.6, 1.8, 0.9, 1.8, 2.7, 0, 0.9, 0.9, 0.9, 0, 2.7, 0.9, 6.3, 31.8, 0, 0] },
    XL: { nom: "EN 50440, profil XL", source: "tableau B.1",
      x: [0, 0, 0, 0, 0, 0, 0, 33.8, 2.2, 1.1, 1.1, 1.7, 3.9, 0, 0.6, 1.1, 1.1, 0.6, 1.7, 0.6, 27.0, 23.7, 0, 0] },
    XXL: { nom: "EN 50440, profil XXL", source: "tableau B.1",
      x: [0, 0, 0, 0, 0, 0, 0, 33.7, 1.7, 0.9, 0.9, 1.3, 3.0, 0, 0.4, 0.9, 0.9, 0.4, 1.3, 0.4, 28.4, 25.9, 0, 0] },
    logementIndividuel: { nom: "Logement individuel", source: "tableau B.2",
      x: [1.8, 1.0, 0.6, 0.3, 0.4, 0.6, 2.4, 4.7, 6.8, 5.7, 6.1, 6.1, 6.3, 6.4, 5.1, 4.4, 4.3, 4.7, 5.7, 6.5, 6.6, 5.8, 4.5, 3.1] },
    logementCollectif: { nom: "Logement collectif", source: "tableau B.2",
      x: [1.0, 1.0, 1.0, 0, 0, 1.0, 3.0, 6.0, 8.0, 6.0, 5.0, 5.0, 6.0, 6.0, 5.0, 4.0, 4.0, 5.0, 6.0, 7.0, 7.0, 6.0, 5.0, 2.0] },
    foyerPersonnesAgees: { nom: "Foyer-résidence pour personnes âgées", source: "tableau B.2",
      x: [0.3, 0.3, 0.4, 0.7, 1.0, 1.8, 9.3, 15.7, 8.1, 7.5, 7.0, 6.6, 7.1, 5.1, 3.8, 3.3, 4.1, 2.9, 6.1, 4.1, 1.4, 1.8, 0.9, 0.4] },
    residenceEtudiants: { nom: "Résidence pour étudiants", source: "tableau B.2",
      x: [1.4, 1.0, 0.5, 0.6, 1.3, 3.4, 5.8, 5.8, 6.2, 5.4, 5.1, 4.7, 4.2, 4.5, 4.1, 4.3, 5.3, 6.0, 6.6, 6.0, 5.6, 5.4, 3.9, 2.8] },
    hopital: { nom: "Hôpital", source: "tableau B.2",
      x: [0.4, 0.4, 0.5, 0.8, 1.2, 2.8, 7.5, 10.5, 8.0, 7.5, 7.5, 7.0, 7.5, 5.5, 4.3, 3.7, 4.5, 3.2, 7.0, 4.5, 2.0, 2.0, 1.2, 0.5] }
  };

  /* Tableau B.3 : besoin énergétique net pour le chauffage de l'eau par jour, selon l'usage
     (kWh par unité et par jour) ou selon la surface (Wh par m² et par jour). Hors pertes des
     canalisations de soutirage (note du tableau). */
  const BESOINS_ENERGIE = [
    { id: "bureaux", nom: "Immeubles de bureaux", kwh: 0.4, unite: "personne", whm2: 30, surface: "surface de plancher de bureaux" },
    { id: "hopital", nom: "Service ou chambre d'hôpital", kwh: 8.0, unite: "lit", whm2: 530, surface: "services et chambres" },
    { id: "ecoleSansDouche", nom: "École sans douche", kwh: 0.5, unite: "personne", whm2: 170, surface: "salles de classe" },
    { id: "ecoleAvecDouches", nom: "École avec douches", kwh: 1.5, unite: "personne", whm2: 500, surface: "salles de classe" },
    { id: "magasin", nom: "Magasin de vente au détail, grand magasin", kwh: 1.0, unite: "employé", whm2: 10, surface: "zones de vente" },
    { id: "atelier", nom: "Atelier, installation industrielle (lavage et douche)", kwh: 1.5, unite: "employé", whm2: 75, surface: "surface d'atelier ou de fabrication" },
    { id: "hotelModeste", nom: "Hôtel modeste", kwh: 1.5, unite: "lit", whm2: 190, surface: "chambres d'hôtel" },
    { id: "hotelIntermediaire", nom: "Hôtel de classe intermédiaire", kwh: 4.5, unite: "lit", whm2: 450, surface: "chambres d'hôtel" },
    { id: "hotelLuxe", nom: "Hôtel de luxe", kwh: 7.0, unite: "lit", whm2: 580, surface: "chambres d'hôtel" },
    { id: "restaurant", nom: "Restaurant, auberge, bar", kwh: 1.5, unite: "place", whm2: 1250, surface: "pièces publiques" },
    { id: "maisonRetraite", nom: "Maison (de retraite, orphelinat...)", kwh: 3.5, unite: "personne", whm2: 230, surface: "pièces" },
    { id: "caserne", nom: "Caserne", kwh: 1.5, unite: "personne", whm2: 150, surface: "pièces" },
    { id: "sportDouches", nom: "Installation sportive avec douches", kwh: 1.5, unite: "personne", whm2: null, surface: null },
    { id: "cuisine", nom: "Cuisine, cantine de restauration commerciale", kwh: 0.4, unite: "repas", whm2: null, surface: null },
    { id: "boulangerie", nom: "Boulangerie", kwh: 5.0, unite: "employé", whm2: null, surface: null },
    { id: "coiffeur", nom: "Coiffeur, barbier", kwh: 8.0, unite: "employé", whm2: null, surface: null },
    { id: "boucher", nom: "Boucher avec production", kwh: 18.0, unite: "employé", whm2: null, surface: null },
    { id: "blanchisserie", nom: "Blanchisserie", kwh: 0.2, unite: "kg de linge", whm2: null, surface: null },
    { id: "brasserie", nom: "Brasserie", kwh: 0.15, unite: "litre de bière", whm2: null, surface: null },
    { id: "laiterie", nom: "Laiterie", kwh: 0.1, unite: "litre de lait", whm2: null, surface: null }
  ];

  /* Tableau B.4 : besoins quotidiens en volume (litres par unité et par jour), pour une eau
     chaude à 60 °C au puisage et une eau froide à 13,5 °C, hors pertes des canalisations de
     soutirage. Éducation, bureaux, théâtres, magasins, stockage, industrie, transport :
     "exigences d'eau chaude non prises en compte" par le tableau. */
  const B4_T_CHAUDE = 60;
  const B4_T_FROIDE = 13.5;
  const BESOINS_VOLUME = [
    { id: "hebergement", nom: "Hébergement", litres: 28, unite: "lit" },
    { id: "santeSansHebergement", nom: "Établissement de santé sans hébergement", litres: 10, unite: "lit" },
    { id: "santeSansBlanchisserie", nom: "Établissement de santé avec hébergement, sans blanchisserie", litres: 56, unite: "lit" },
    { id: "santeAvecBlanchisserie", nom: "Établissement de santé avec hébergement, avec blanchisserie", litres: 88, unite: "lit" },
    { id: "resto2Trad", nom: "Restauration, 2 repas par jour, cuisine traditionnelle", litres: 21, unite: "client par repas" },
    { id: "resto2Self", nom: "Restauration, 2 repas par jour, self-service", litres: 8, unite: "client par repas" },
    { id: "resto1Trad", nom: "Restauration, 1 repas par jour, cuisine traditionnelle", litres: 10, unite: "client par repas" },
    { id: "resto1Self", nom: "Restauration, 1 repas par jour, self-service", litres: 4, unite: "client par repas" },
    { id: "hotel1", nom: "Hôtel 1 étoile, sans blanchisserie", litres: 56, unite: "lit" },
    { id: "hotel1B", nom: "Hôtel 1 étoile, avec blanchisserie", litres: 70, unite: "lit" },
    { id: "hotel2", nom: "Hôtel 2 étoiles, sans blanchisserie", litres: 76, unite: "lit" },
    { id: "hotel2B", nom: "Hôtel 2 étoiles, avec blanchisserie", litres: 90, unite: "lit" },
    { id: "hotel3", nom: "Hôtel 3 étoiles, sans blanchisserie", litres: 97, unite: "lit" },
    { id: "hotel3B", nom: "Hôtel 3 étoiles, avec blanchisserie", litres: 111, unite: "lit" },
    { id: "hotel4", nom: "Hôtel 4 étoiles et grand confort, sans blanchisserie", litres: 118, unite: "lit" },
    { id: "hotel4B", nom: "Hôtel 4 étoiles et grand confort, avec blanchisserie", litres: 132, unite: "lit" },
    { id: "sport", nom: "Établissement sportif", litres: 101, unite: "douche installée" }
  ];

  /* Tableau B.5 : litres d'eau chaude par personne et par jour (fourchettes). */
  const BESOINS_PERSONNE = [
    { id: "residentielSimple", nom: "Bâtiments résidentiels, logement simple", min: 25, max: 60 },
    { id: "residentielLuxe", nom: "Bâtiments résidentiels, logement de luxe", min: 60, max: 100 },
    { id: "individuel", nom: "Logements individuels", min: 40, max: 70 },
    { id: "collectif", nom: "Logements collectifs", min: 25, max: 30 }
  ];

  /* Logements (B.2.2, formules B.1 à B.5) : personnes équivalentes et litres par personne,
     à 60 °C et 13,5 °C comme le tableau B.4. Valeurs par défaut x = 40,71 et y = 3,26. */
  function personnesEqMax(surface, collectif) {
    if (collectif) {                                               // formule (B.3)
      if (surface < 10) return 1;
      if (surface < 50) return 1.75 - 0.01875 * (50 - surface);
      return 0.035 * surface;
    }
    if (surface < 30) return 1;                                    // formule (B.1)
    if (surface < 70) return 1.75 - 0.01875 * (70 - surface);
    return 0.025 * surface;
  }
  function personnesEq(nMax) {                                     // formules (B.2) et (B.4)
    return nMax < 1.75 ? nMax : 1.75 + 0.3 * (nMax - 1.75);
  }
  function litresParPersonne(surface, nEq, x, y) {                 // formule (B.5)
    return Math.min(x == null ? 40.71 : x, (y == null ? 3.26 : y) * surface / nEq);
  }
  function besoinLogement(surface, collectif) {
    const nMax = personnesEqMax(surface, collectif);
    const nEq = personnesEq(nMax);
    const lp = litresParPersonne(surface, nEq);
    return { nMax, nEq, litresParPersonne: lp, litres: nEq * lp, tChaude: B4_T_CHAUDE, tFroide: B4_T_FROIDE };
  }

  /* Facteur de charge fl (tableau B.7). */
  function facteurCharge(type, position, volume) {
    if (type === "charge") return 1.0;
    if (position === "horizontal") return volume <= 400 ? 0.94 : 0.90;
    return 0.96;
  }

  /* Pertes en veille qsb,sto par défaut (tableau B.8), en kWh/j, pour un réservoir à deux
     conduites de raccordement ; + 0,1 kWh/j par conduite supplémentaire. Interpolation
     linéaire entre les lignes (hypothèse de l'outil) ; aucune valeur au-delà de 2 000 l :
     la donnée du fabricant est alors indispensable. */
  const PERTES_VEILLE = [[5, 0.35], [30, 0.60], [50, 0.78], [80, 0.98], [100, 1.10], [120, 1.20],
    [150, 1.35], [200, 1.56], [300, 1.91], [400, 2.20], [500, 2.46], [600, 2.69], [800, 3.11],
    [1000, 3.48], [1250, 3.89], [1500, 4.26], [2000, 4.92]];
  function pertesVeilleDefaut(volume, conduites) {
    const sup = Math.max(0, (conduites || 2) - 2) * 0.1;
    if (volume <= PERTES_VEILLE[0][0]) return PERTES_VEILLE[0][1] + sup;
    for (let i = 1; i < PERTES_VEILLE.length; i++) {
      const [v1, q1] = PERTES_VEILLE[i - 1], [v2, q2] = PERTES_VEILLE[i];
      if (volume <= v2) return q1 + (q2 - q1) * (volume - v1) / (v2 - v1) + sup;
    }
    return null;
  }
  // Formule (7) : pertes en veille à partir de la valeur des pertes statiques S (W) du règlement (UE) 812/2013.
  function pertesVeilleDepuisS(sWatts) { return sWatts * 0.024; }

  /* Pertes de distribution par défaut q'dis (tableau B.9), conduites de 10 à 150 mm,
     isolant d'épaisseur égale au diamètre, λ = 0,035 W/(m.K) : 7 W/m pour 35 K, 11 W/m pour
     50 K d'écart entre l'eau et l'ambiance. Température moyenne de l'eau par défaut 50 °C. */
  const PERTES_DISTRIBUTION = [{ ecart: 35, wParM: 7 }, { ecart: 50, wParM: 11 }];

  /* Délais (tableaux B.10 et B.11), en minutes. */
  const DELAIS_GENERATEURS = [
    { id: "chaudiereMurale", nom: "Chaudière murale ou au sol à échangeur aluminium", min: 2 },
    { id: "pac", nom: "Pompe à chaleur", min: 4 },
    { id: "chaudiereSol", nom: "Chaudière au sol, cogénération", min: 6 },
    { id: "granules", nom: "Chaudière à granulés (alimentation automatique)", min: 30 },
    { id: "boisManuel", nom: "Chaudière à bois (alimentation manuelle)", min: 45 }
  ];
  const DELAI_DISTRIBUTION = 0;
  // Facteurs de la formule (12) : tableaux B.12 (fHG,θ) et B.13 (fHG,Q).
  const F_HG_THETA = { chaudiere: 0.9, pac: 0.4, cogeneration: 0.3 };
  const F_HG_Q = { granules: [0.6, 0.8], plaquettes: [0.5, 0.75], autres: [1, 1] };

  /* Formule (12) : délai du générateur, en minutes. masseEau et masseGen en kg, puissance
     en kW, températures en °C. */
  function delaiGenerateur(p) {
    const cw = p.cw || CW;
    return ((p.masseEau * cw + p.masseGen * CM * p.fTheta) * (p.tStockMax - p.tAmbiante)) / (p.puissance * p.fQ * 60);
  }

  /* Débit de conception d'une production sans stockage (B.3.6, formule B.6, constantes du
     tableau B.14), en l/s, à partir de la somme des débits de soutirage en l/s. */
  const CONSTANTES_DEBIT = {
    logement: { nom: "Logement résidentiel", a: 1.48, b: 0.19, c: 0.94 },
    chambreHopital: { nom: "Chambre d'hôpital", a: 0.75, b: 0.44, c: 0.18 },
    hotel: { nom: "Hôtel", a: 0.70, b: 0.48, c: 0.13 },
    ecole: { nom: "École", a: 0.91, b: 0.31, c: 0.38 },
    bureaux: { nom: "Immeuble de bureaux", a: 0.91, b: 0.31, c: 0.38 },
    maisonRetraite: { nom: "Maison de retraite", a: 1.48, b: 0.19, c: 0.94 },
    maisonSante: { nom: "Maison de santé", a: 1.40, b: 0.14, c: 0.92 }
  };
  function debitConception(sommeDebits, type) {
    const k = CONSTANTES_DEBIT[type];
    return k.a * Math.pow(sommeDebits, k.b) - k.c;
  }
  // Formule (18) : puissance d'une production sans stockage, en kW.
  function puissanceDirecte(debitLs, tPuisage, tFroide, cw) {
    return debitLs * RHO * (cw || CW) * (tPuisage - tFroide);
  }

  // Énergie d'un volume d'eau chauffé de tFroide à tChaude, en kWh (formules 2 et 19).
  function energieVolume(litres, tChaude, tFroide, cw) {
    return litres * RHO * (cw || CW) * (tChaude - tFroide) / 3600;
  }

  function normaliser(x) {
    const s = x.reduce((a, b) => a + b, 0);
    return x.map(v => v / s);
  }

  /* Courbe des besoins (§ 6.4.1, formules 1 à 3) : besoin de chaque minute à partir du besoin
     journalier et du profil horaire, réparti également sur les 60 minutes de l'heure. */
  function courbeBesoins(besoinJour, profil) {
    const xh = normaliser(Array.isArray(profil) ? profil : PROFILS[profil].x);
    const parMinute = new Float64Array(1440);
    const cumul = new Float64Array(1440);
    let s = 0;
    for (let i = 0; i < 1440; i++) {
      parMinute[i] = besoinJour * xh[Math.floor(i / 60)] / 60;
      s += parMinute[i];
      cumul[i] = s;
    }
    return { parMinute, cumul, total: s };
  }

  // Formule (4) : capacité maximale du réservoir, en kWh.
  function capaciteMax(volume, tStockMax, tFroide, fl, cw) {
    return volume * RHO * (cw || CW) * (tStockMax - tFroide) * fl / 3600;
  }
  // Formule (10) : capacité résiduelle au point de mise en marche, en kWh.
  function capaciteMarche(qMax, hRel) { return qMax * (1 - hRel); }
  // Formule (5) : capacité minimale d'un stockage mélangé, en kWh (nulle pour un stockage à charge, § 6.4.2.4.2).
  function capaciteMin(volume, tPuisage, tFroide, fl, hRel, cw) {
    return volume * RHO * (cw || CW) * (1 - hRel / 2) * (tPuisage - tFroide) * fl / 3600;
  }
  // Formule (6) : pertes du réservoir sur une minute, en kWh.
  function pertesStockageMinute(qsb, tStockMax, tAmbiante) {
    return qsb * (tStockMax - tAmbiante) / 45 / 1440;
  }

  /* Courbe de fourniture (§ 6.4.2 et figure 14) et contrôle de l'alimentation (§ 6.4.3.3).
     p : besoins (résultat de courbeBesoins), type ("charge" ou "melange"), volume (l),
     tStockMax, tFroide, tPuisage (°C), fl, hRel (hauteur relative de la sonde), puissance
     (kW nominal du générateur), puissanceEchangeur (kW, stockage mélangé, à défaut la
     puissance), tCharge (°C, température de charge du générateur, stockage mélangé),
     qsb (kWh/j) et tAmbiante (°C) du réservoir, ou pertesStockageJour (kWh/j déjà ramenés aux
     conditions du projet), pertesDistribution (kW), delai (min), qStart (kWh), cw.
     Lecture retenue de la figure 14 : les formules (13) et (14) donnent une puissance déjà
     nette des pertes ; on ne retranche les pertes qu'une fois par minute, comme le montrent la
     figure 12 et l'exemple du FD CEN/TR 12831-4. Mise en marche quand le contenu du réservoir
     descend à Qsto,on (§ 6.4.2.3.1), arrêt quand il atteint Qsto,max (§ 6.4.2.7.2, approché ainsi
     pour le stockage mélangé), puissance disponible après le délai (§ 6.4.2.8). En stockage
     mélangé, la température moyenne du réservoir est tirée chaque minute du bilan d'énergie,
     ce que la formule (15) exprime en l'absence de puisage. Contenu de départ par défaut :
     Qsto,on, comme dans l'exemple du FD CEN/TR 12831-4 (Qsto,start = 50 % pour une sonde à
     mi-hauteur). */
  function simuler(p) {
    const cw = p.cw || CW;
    const melange = p.type === "melange";
    const qMax = capaciteMax(p.volume, p.tStockMax, p.tFroide, p.fl, cw);
    const qOn = capaciteMarche(qMax, p.hRel);
    const qMin = melange ? capaciteMin(p.volume, p.tPuisage, p.tFroide, p.fl, p.hRel, cw) : 0;
    const pSto = p.pertesStockageJour != null ? p.pertesStockageJour / 1440
      : (p.qsb != null ? pertesStockageMinute(p.qsb, p.tStockMax, p.tAmbiante) : 0);
    const pDis = (p.pertesDistribution || 0) / 60;
    const delai = p.delai || 0;
    const phiEch = p.puissanceEchangeur != null ? p.puissanceEchangeur : p.puissance;
    const capVol = p.volume * RHO * cw / 3600;      // kWh par kelvin du réservoir entier
    const jours = p.jours || 1;
    const B = p.besoins.parMinute;

    let fourni = p.qStart != null ? p.qStart : qOn;
    let besoin = 0, marche = fourni <= qOn, tpo = 0;
    const fourniture = new Float64Array(1440), contenu = new Float64Array(1440), enMarche = new Uint8Array(1440);
    let margeMin = Infinity, minuteMarge = -1, energieGen = 0;
    for (let k = 0; k < 1440 * jours; k++) {
      const i = k % 1440;
      const dernier = k >= 1440 * (jours - 1);
      besoin += B[i];
      const c = fourni - besoin;
      if (c - qMin < margeMin) { margeMin = c - qMin; minuteMarge = k; }
      if (marche && c >= qMax) marche = false;
      if (!marche && c <= qOn) { marche = true; tpo = 0; }
      let phi = 0;
      if (marche) {
        if (tpo >= delai) {
          if (melange) {
            // Formule (14), plafonnée par la puissance du générateur qui alimente l'échangeur.
            const tm = p.tFroide + Math.max(0, c) / capVol;
            phi = Math.min(p.puissance, Math.max(0, phiEch * (1 - (tm - p.tFroide) / (p.tCharge - p.tFroide))));
          } else phi = p.puissance;                                                         // formule (13)
        }
        tpo++;
      }
      fourni += phi / 60 - pSto - pDis;
      if (dernier) { fourniture[i] = fourni; contenu[i] = fourni - besoin; enMarche[i] = phi > 0 ? 1 : 0; energieGen += phi / 60; }
    }
    /* Tolérance numérique de l'outil : un millième de la capacité maximale. Au pas d'une
       minute, en stockage mélangé, les cycles de marche et d'arrêt font effleurer Q_sto,min de
       quelques Wh à des puissances qui conviennent par ailleurs ; sans elle, le contrôle
       basculerait d'une puissance à l'autre sur ces seuls écarts d'arrondi. */
    const tolerance = 1e-3 * qMax;
    return { qMax, qOn, qMin, pertesStockageMinute: pSto, pertesDistributionMinute: pDis,
      fourniture, contenu, enMarche, margeMin, minuteMarge, tolerance, assure: margeMin >= -tolerance, energieGenerateur: energieGen };
  }

  /* Valeurs initiales (B.3.5) : puissance égale à la pente moyenne de la courbe des besoins
     (figure B.1), énergie de stockage égale à l'écart vertical entre les droites de même pente
     qui enveloppent la courbe (figure B.2). */
  function valeursInitiales(besoins) {
    const pente = besoins.total / 24;                // kWh/h, soit kW
    let hi = -Infinity, lo = Infinity;
    for (let i = 0; i < 1440; i++) {
      const d = besoins.cumul[i] - pente * (i + 1) / 60;
      if (d > hi) hi = d;
      if (d < lo) lo = d;
    }
    hi = Math.max(hi, 0); lo = Math.min(lo, 0);     // la courbe part de zéro à minuit
    return { puissance: pente, energieStockage: hi - lo };
  }

  /* Dimensionnement (§ 6.4.3.3) : pour un volume donné, plus petite puissance du générateur
     qui assure l'alimentation, cherchée par dichotomie à 0,05 kW près. Renvoie null si aucune
     puissance jusqu'à la borne ne l'assure (stockage mélangé trop petit pour sa capacité
     minimale, par exemple).
     Deux garde-fous de l'outil, parce que la norme ne contrôle qu'une journée partant de
     Qsto,start et qu'un grand réservoir peut alors se vider sans jamais se reconstituer :
     la puissance ne descend pas sous la pente moyenne de la courbe des besoins (B.3.5.2),
     pertes de stockage et de distribution comprises (§ 6.4.2.9) ; le contrôle porte sur
     deux journées identiques enchaînées. */
  function pertesJour(p) {
    const pSto = p.pertesStockageJour != null ? p.pertesStockageJour
      : (p.qsb != null ? pertesStockageMinute(p.qsb, p.tStockMax, p.tAmbiante) * 1440 : 0);
    return pSto + (p.pertesDistribution || 0) * 24;
  }
  function puissancePlancher(p) { return (p.besoins.total + pertesJour(p)) / 24; }
  function puissanceMinimale(p, borne) {
    // En stockage mélangé, l'échangeur suit le générateur sauf puissance d'échangeur imposée.
    const essai = phi => simuler(Object.assign({}, p, { puissance: phi, jours: p.jours || 2,
      puissanceEchangeur: p.puissanceEchangeur != null ? p.puissanceEchangeur : phi })).assure;
    const plancher = puissancePlancher(p);
    let hi = borne != null ? borne : Math.max(pointe(p) * 4 + 20, plancher * 2);
    let n = 0;
    while (!essai(hi)) { if (borne != null || ++n > 4) return null; hi *= 2; }
    if (essai(plancher)) return plancher;
    /* Balayage montant avant la dichotomie : en stockage mélangé, la réussite n'est pas
       toujours monotone en puissance (cycles de marche et d'arrêt), et une dichotomie seule
       peut s'arrêter bien au-dessus de la première puissance qui convient. */
    const pas = Math.max(0.1, (hi - plancher) / 60);
    let lo = plancher;
    for (let x = plancher + pas; x < hi; x += pas) { if (essai(x)) { hi = x; break; } lo = x; }
    while (hi - lo > 0.05) {
      const m = (lo + hi) / 2;
      if (essai(m)) hi = m; else lo = m;
    }
    return hi;
  }
  function pointe(p) {
    let m = 0;
    for (const v of p.besoins.parMinute) if (v > m) m = v;
    return m * 60 + (p.pertesDistribution || 0) + (p.pertesStockageJour || p.qsb || 0) / 24;
  }
  function couples(p, volumes) {
    return volumes.map(v => {
      const fl = p.flAuto ? facteurCharge(p.type, p.position, v) : p.fl;
      const q = Object.assign({}, p, { volume: v, fl });
      if (p.qsbAuto) { q.qsb = pertesVeilleDefaut(v, p.conduites); if (q.qsb == null) return { volume: v, puissance: null, motif: "pertes en veille du fabricant à saisir au-delà de 2 000 l (tableau B.8)" }; }
      return { volume: v, fl, qsb: q.qsb, puissance: puissanceMinimale(q) };
    });
  }

  const API = { SOURCE, RHO, CW, CM, T_PUISAGE, T_FROIDE, PROFILS, BESOINS_ENERGIE, BESOINS_VOLUME, B4_T_CHAUDE, B4_T_FROIDE,
    BESOINS_PERSONNE, PERTES_VEILLE, PERTES_DISTRIBUTION, DELAIS_GENERATEURS, DELAI_DISTRIBUTION, F_HG_THETA, F_HG_Q,
    CONSTANTES_DEBIT, personnesEqMax, personnesEq, litresParPersonne, besoinLogement, facteurCharge,
    pertesVeilleDefaut, pertesVeilleDepuisS, delaiGenerateur, debitConception, puissanceDirecte, energieVolume,
    normaliser, courbeBesoins, capaciteMax, capaciteMarche, capaciteMin, pertesStockageMinute, simuler,
    valeursInitiales, pertesJour, puissancePlancher, puissanceMinimale, couples };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else racine.EN12831_3 = API;
})(this);

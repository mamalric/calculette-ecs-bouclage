# Cadre normatif et réglementaire de la calculette

Inventaire établi le 2026-11-29. Règle du projet à partir de cette date : chaque méthode, valeur et contrôle de la calculette repose sur un texte de la bibliothèque de normes de B27 (`dev/2026-10-27_Bible technique/prive/sources/`), lu pour l'occasion et cité par sa référence, son édition et son paragraphe. Les normes et DTU sont sous licence "usage exclusif et non collectif" : on les cite et on les reformule, on ne les recopie pas.

Le code entre crochets à la fin de chaque ligne est le nom du fichier dans la bibliothèque ; il permet de retrouver ou de retélécharger le texte.

## 1. Textes qui encadrent la calculette

### 1.1 Réglementation

| Texte | Version lue | Ce qu'il fixe pour la calculette |
|---|---|---|
| Arrêté du 23 juin 1978 modifié, art. 36 (rédaction de l'arrêté du 30 novembre 2005) et annexe 1 [`Arrete-chauffage-ECS-habitation_1978_ACM-1`] | Consolidée Batipédia | Champ : bâtiments d'habitation, de bureaux ou recevant du public (titre). Aux points de puisage : 50 °C au plus dans les pièces de toilette, 60 °C au plus ailleurs, jusqu'à 90 °C en des points signalés des cuisines et buanderies d'ERP (art. 36 § 1). Si le volume entre la mise en distribution et le puisage le plus éloigné dépasse 3 L : 50 °C au moins en tout point de la distribution, sauf les tubes finaux, eux-mêmes limités à 3 L (§ 2). Stockage total de 400 L ou plus, ballons de préchauffage exclus : 55 °C au moins en permanence en sortie, ou élévation quotidienne selon l'annexe 1 (2 min à 70 °C ou plus, 4 min à 65 °C, 60 min à 60 °C), lue dans le PDF le 2026-11-29. |
| Arrêté du 1er février 2010 modifié (dernière modification : arrêté du 30 décembre 2022) [`Arrete-surveillance-legionelles-ECS_2010_ACIB-2`] | Consolidée Batipédia | Champ : établissements de santé, sociaux et médico-sociaux, pénitentiaires, hôtels, résidences de tourisme, campings et autres ERP ayant des points d'usage à risque (art. 1er). Legionella pneumophila sous 1 000 UFC/L à tous les points d'usage à risque, sous le seuil de détection pour les patients vulnérables (art. 4). Surveillance par mesures de température et analyses (art. 3, annexes 1 et 2). Aucune valeur de dimensionnement : rappel affiché pour les usages concernés. |
| Arrêté du 3 mai 2007 modifié, art. 22 (rédaction de l'arrêté du 22 mars 2017) [`Arrete-thermique-existants-element-par-element_2007_JORFTEXT000000822199`] | Légifrance, en vigueur au 12 novembre 2026 | Bâtiments existants : à l'installation ou au remplacement d'un chauffe-eau, les canalisations d'eau chaude raccordées situées hors du volume chauffé ont un Ul au plus égal à 2,0 d + 0,18 ; une isolation de classe 3 ou plus de la NF EN 12828+A1 est réputée y satisfaire. Le texte donne d en millimètres, ce qui ne tient pas dimensionnellement : la formule est celle de la classe 3, avec d en mètres (vérifié sur le tableau C.2 de la NF EN 12828+A1). |
| Règlement de sécurité incendie ERP (arrêté du 25 juin 1980 modifié), art. CH 26 et CH 27 [`Arrete-ERP-securite-incendie-CH-ventilation_1980_EYX-12`] | Consolidée Batipédia | CH 26 : local de production d'ECS de plus de 70 kW assimilé à une sous-station (électrique) ou soumis à CH 5 (combustion). CH 27 (arrêté du 1er septembre 2025) : calorifuges en M1 ou CL-s3, d0 dans les locaux et dégagements accessibles au public, M3 ou DL-s3, d0 ailleurs. Rappel affiché pour les usages ERP. |
| RE2020 : arrêté du 4 août 2021 (exigences) [`Arrete-RE2020-exigences_2021_AMJB-10`] | Batipédia | Recherche faite sur "calorifuge", "isolation des réseaux" et "eau chaude sanitaire" : aucune exigence de moyens sur le stockage ou le bouclage relevée. La RE2020 évalue la consommation d'ECS, elle ne dimensionne pas l'installation. |

### 1.2 Normes et DTU

| Texte | Ce qu'il fixe pour la calculette |
|---|---|
| NF DTU 60.11 P1-2 (août 2013), conception et dimensionnement des réseaux bouclés [`NF-DTU-60.11-P1-2_2013_AESQ-1`] | Domaine : habitation et bureaux (§ 1). 50 °C au moins en tout point (§ 4.1). Calorifuge des parties maintenues en température avec Ul au plus égal à 3,3 d + 0,22 (§ 4.2). Retours : 0,20 m/s au moins, nécessaire, et 0,5 m/s au plus, conseillé (§ 4.2). Diamètres minimaux : galvanisé DN 15 (16,7/21,3), cuivre 14 × 1, PVC-C 12,4/16, PEX ou PB 16 × 1,5, autres 12 mm intérieur (§ 4.2). Organes d'équilibrage avec passage d'au moins 1 mm (§ 4.2, 5.4.10). Antennes de 8 m au plus, pas de boucle pour un point ou quelques points (§ 4.3). Méthode (§ 5) : calcul sans puisage, objectif au-dessus de 50 °C en tout point ; Ul par la formule (1) avec he = 10 W/(m².K) par défaut ; pertes Q = Ul.L.(θe - θa) ; chute de température Δθ = Q / (1160 q), q en m³/h ; débit de chaque boucle sur une chute égale à la moitié de la chute de calcul Δθe,cal, retour d'abord au diamètre minimal ; retour entre 0,2 et 0,5 m/s ; collecteur retour sous 1 m/s ; retour jamais plus gros que l'aller ; contrôle de la chute maximale au point le plus froid du collecteur retour ; pertes de charge par Colebrook, majorées d'environ 10 % sans calcul des singularités ; hauteur manométrique de la pompe (§ 5.4.1 à 5.4.11, tableau 2). Calcul simplifié des pertes de charge avec une rugosité de 0,1 mm (§ 5.5). |
| NF DTU 60.11 P1-1 (août 2013), réseaux d'alimentation [`NF-DTU-60.11-P1-1_2013_AESP-1`] | Dimensionne le réseau aller (renvoi du P1-2, § 5.4.1). Exclut explicitement le dimensionnement des appareils de production et de stockage d'eau chaude (§ 1) : aucun DTU ne dimensionne la production. |
| NF DTU 60.1 P1-1-1 (décembre 2012, amendement A1 de décembre 2019) [`NF-DTU-60.1-P1-1-1_2012_AESK-2`] | Réseau collectif maintenu en température par bouclage, rubans chauffants possibles (note), sauf les tubes finaux ; parties maintenues en température calorifugées, et toujours en volume non chauffé sauf encastrement (§ 4.5.2). Contrôle de température au départ, au retour et sur les boucles les plus défavorisées, contrôle du débit en retour de boucle (§ 4.5.2). Acier galvanisé : jamais en aval du cuivre, pas d'association cuivre et galvanisé dans une boucle, pas d'eau au-dessus de 60 °C (§ 4.2.2). Équilibrage selon les débits du NF DTU 60.11 P1-2 avec rapport (§ 8.5). |
| NF DTU 60.5 P1-1 (janvier 2008), canalisations en cuivre [`NF-DTU-60.5-P1-1_2008_AAZQ-1`] | Pas de cuivre en amont du galvanisé. Aucune vitesse limite propre au cuivre trouvée (recherche sur "vitesse"). |
| NF EN 806-2 (novembre 2005), conception des installations d'eau potable [`NF-EN-806-2_2005_HXZ-2`] | Légionelles : renvoi aux réglementations nationales (§ 9.1). Au chauffe-eau, écart de température entre aller et retour de 5 K au plus (§ 9.2.1). Mitigeurs thermostatiques limités à 43 °C recommandés dans les hôpitaux, écoles, résidences pour personnes âgées, 38 °C aux douches d'écoles maternelles (§ 9.3.2). Isolation des canalisations et stockages (§ 9.4). |
| NF EN 12831-3 (juillet 2017), charge thermique des systèmes de production d'ECS [`NF-EN-12831-3_2017_AICS-1`] | La norme de dimensionnement de la production : puissance et volume de stockage par comparaison, au pas d'une minute, de la courbe cumulée des besoins et de la courbe cumulée de fourniture (§ 5.1, 6.4). Distingue stockage à charge (stratifié, échangeur externe : Qsto,min = 0) et stockage mélangé (échangeur interne : capacité minimale à garder, § 6.4.2.4). Pertes de stockage et de distribution déduites de la puissance du générateur (§ 6.4.2.9). Production instantanée par un débit de conception (§ 6.4.3.5). Besoins : par profils, par volume, par surface ou tabulés (§ 6.5). Annexe A normative (modèle des choix nationaux), annexe B informative (valeurs par défaut) : profils horaires (tableaux B.1, B.2), besoins (B.3, B.4, B.5), températures 42 °C au puisage et 10 °C d'eau froide (B.6), facteur de charge (B.7), pertes en veille (B.8), pertes de distribution (B.9), délais (B.10 à B.13), débit de conception (B.14), constantes (B.4). La version française n'a pas d'annexe nationale : les valeurs de l'annexe B s'appliquent à défaut. |
| FD CEN/TR 12831-4 (octobre 2019), explication de la NF EN 12831-3 [`FD-CEN-TR-12831-4_2019_ALGG-1`] | Téléchargé le 2026-11-29. Exemple de calcul complet (1 200 L/j, 45 °C, eau froide 10 °C, résultats heure par heure) : cas de test du calcul de production. |
| NF EN 12828+A1 (mai 2014), annexe C informative [`NF-EN-12828-A1_2014_OJU-4`, dans `pour-plus-tard`] | Classes d'isolation 1 à 6 : Ul par diamètre extérieur (tableau C.2, interpolation linéaire admise). Les formules a.d + b de la v24 redonnent exactement le tableau (classe 1 à 100 mm : 0,55 ; classe 4 : 0,31 ; classe 6 : 0,20). |
| NF EN ISO 23993 (juin 2012) [`NF-EN-ISO-23993_2012_AELY-1`] | Téléchargée le 2026-11-29. Référence normative du NF DTU 60.11 P1-2 pour la conductivité utile de l'isolant λisol. |
| NF EN 15316-3 (juin 2017), pertes des systèmes de distribution [`NF-EN-15316-3_2017_ABCA-2`] | Calcul énergétique des pertes de distribution, cité par la NF EN 12831-3 (§ 6.4.2.6). Servira aux pertes annuelles de bouclage, piste de la fiche. |
| NF EN ISO 10456 (juin 2008), valeurs thermiques utiles, tableau 3 [`NF-EN-ISO-10456_2008_AAJM-2`] | Téléchargée le 2026-11-29. Conductivité du tube λtube de la formule (1) du DTU : cuivre 380, acier 50, acier inoxydable austénitique 17, PVC 0,17, polyéthylène haute densité 0,50, polypropylène 0,22 W/(m.K). Le polybutylène et le multicouche n'y figurent pas (voir § 6.2). |

Texte cherché sans succès : NF EN 10255+A1 (tubes en acier non allié soudables et filetables), seule source des diamètres extérieurs de l'acier galvanisé au-delà du DN 15. Batipédia la référence sans PDF (erreur 404 au téléchargement le 2026-11-29). La calculette demande donc ces diamètres en saisie au lieu de les inventer.

### 1.3 Cités par ces textes, sans effet sur le calcul (non téléchargés)

- EN 50440, EN 12897, EN 13203-2 : normes de produits citées par la NF EN 12831-3 pour les données des fabricants (pertes en veille, puisages). La calculette prend ces données en saisie.
- NF T90-431, FD T90-522, NF EN ISO 19458 : prélèvements et analyses de légionelles, cités par l'arrêté du 1er février 2010. Exploitation, hors calcul.
- NF EN 1717 : protection contre la pollution par retour, citée par la NF EN 806-2 et le NF DTU 60.1. Hors calcul.

## 2. Sources de la v24 qui ne sont pas des normes

La v24 s'appuie surtout sur des guides professionnels. Aucun n'est une norme ni un texte réglementaire, et aucun n'est dans la bibliothèque.

- Guides ADEME/COSTIC : besoins en habitat [G1] (2016), besoins en tertiaire [G2] (2020), dimensionnement de la production [S1] (2019), réseaux bouclés [B1] (2021). Ce sont les seules mesures françaises publiées sur les besoins d'ECS, mais leurs valeurs ne sont pas normatives.
- Guide RAGE/PACTE [B2] (2014), dossiers Cegibat [S3], livrets SOCOL [G3, S4], fiche Caleffi [B4].
- Sources sans légitimité pour une note de calcul française : ThermExcel [S2, B5] (programme d'un particulier), Energie+ [G4, T1] (site belge), Batirama [T2] (presse).

## 3. La v24 confrontée aux textes

Verdicts : "conforme" (le texte est respecté), "écart" (la v24 contredit le texte ou s'en écarte), "hors norme" (la valeur vient d'un guide et aucun texte ne la fixe), "manque" (le texte demande un contrôle ou un calcul que la v24 ne fait pas).

### 3.1 Bouclage

| N° | Point | v24 | Textes | Verdict |
|---|---|---|---|---|
| B1 | Débit de chaque boucle | Pertes totales / (1,16 x chute de calcul) | Débit de la boucle sur la moitié de la chute de calcul (NF DTU 60.11 P1-2, § 5.4.2), l'autre moitié restant aux collecteurs, puis contrôle de la chute maximale (§ 5.4.8) | Écart majeur : à pertes égales, la v24 donne la moitié du débit du DTU. Exemple de la v24 par défaut (100 m d'aller en cuivre De 28 et 100 m de retour, classe 4, 60 °C, ambiance 20 °C, chute 5 K) : environ 250 L/h au lieu d'environ 500 L/h. |
| B2 | Vitesse dans les retours | 0,2 à 0,3 m/s en cuivre, 0,2 à 0,5 m/s ailleurs | 0,2 m/s au moins nécessaire, 0,5 m/s au plus conseillé, tous matériaux (§ 4.2, 5.4.3). Aucune limite propre au cuivre dans le NF DTU 60.5 | Hors norme pour le 0,3 m/s du cuivre (guide [B1]) |
| B3 | Collecteur retour | Même plafond que les retours de boucle (0,3 ou 0,5 m/s) | Vitesse sous 1 m/s (§ 5.4.6) | Écart : collecteur surdimensionné |
| B4 | Retour plus gros que l'aller | Non contrôlé | Revoir la conception des boucles, ou du réseau pour le collecteur (§ 5.4.3, 5.4.6) | Manque |
| B5 | Chute de température admissible | 5 K par défaut, jusqu'à 7 K "si la production ne descend jamais sous 57 °C" | Au chauffe-eau, aller et retour à 5 K d'écart au plus (NF EN 806-2, § 9.2.1) | Écart pour la plage 5 à 7 K (guide [B1]) |
| B6 | 50 °C en tout point | Non contrôlé : un départ à 55 °C avec 7 K de chute passe | Au-dessus de 50 °C en tout point dans le calcul (NF DTU 60.11 P1-2, § 5 ; arrêté de 1978, art. 36) | Manque |
| B7 | Coefficient de perte du calorifuge | Valeur maximale de la classe NF EN 12828 choisie, classe 4 "recommandée" | Formule (1) du DTU à partir du tube, de l'isolant et de he = 10 W/(m².K) (§ 5.3.1) ; plafond 3,3 d + 0,22 (§ 4.2) ; classe 3 au moins hors volume chauffé en travaux sur l'existant (arrêté du 3 mai 2007, art. 22) | Écart de méthode (la classe est un plafond, pas la valeur réelle) ; la "recommandation" de la classe 4 est hors norme ; plafond du DTU et exigence de l'existant non contrôlés |
| B8 | Température de calcul des pertes | Température moyenne unique, départ moins la demi-chute | Pertes de chaque tronçon à sa température (§ 5.3.2, 5.4) | Écart mineur |
| B9 | Correction selon l'architecture | -7 % à -17 % sur les pertes, +5 % en horizontal | Aucun texte | Hors norme (guide [B1], fig. 15) |
| B10 | Découpage du réseau | n boucles identiques, sans collecteur | Boucles et tronçons de collecteur calculés un à un (§ 5.2, 5.4.5) | Écart de modèle |
| B11 | Pertes de charge et pompe | Non calculées | Colebrook ou formule simplifiée, +10 % sans singularités, réseau le plus défavorisé, organe d'équilibrage, hauteur manométrique (§ 5.4.9 à 5.4.11, 5.5) | Manque |
| B12 | Diamètres minimaux | Cuivre 12/14, PVC-C 12,4/16, multicouche 12 mm intérieur | Mêmes valeurs, plus PEX ou PB 16 x 1,5 et galvanisé DN 15 (§ 4.2) | Conforme, gamme incomplète |
| B13 | Acier galvanisé | Exclu, "à proscrire en bouclage" | Admis en bouclage, sans association avec le cuivre et sans eau au-dessus de 60 °C (NF DTU 60.1 P1-1-1, § 4.2.2) | Plus strict que les textes : à présenter comme un choix, pas comme une règle |
| B14 | Traçage électrique | Ordre de grandeur 7 W/m (Energie+), avertissements de Batirama | Rubans chauffants admis (NF DTU 60.1 P1-1-1, § 4.5.2, note) ; pertes par les formules (1) et (2) du DTU à la température maintenue | Hors norme pour les sources ; le calcul lui-même suit déjà la formule (2) |
| B15 | Sans maintien | 3 L et 8 m rappelés, non calculés | 3 L (arrêté, art. 36 § 2) et 8 m (NF DTU 60.11 P1-2, § 4.3) | Conforme sur le principe ; le volume de l'antenne pourrait être calculé |
| B16 | Équilibrage | 1 mm (DTU), 200 mmCE de vanne, 5 mCE de circuit, 2 mCE d'échangeur | 1 mm (§ 4.2, 5.4.10) | Conforme pour 1 mm ; les trois autres valeurs sont hors norme (guide [B1]) |
| B17 | Domaine d'emploi | Méthode appliquée à tous les usages sans mention | DTU limité à l'habitation et aux bureaux (§ 1) | Manque : signaler l'application par extension en hôtel, santé, restauration, scolaire, sport |
| B18 | Capacité thermique de l'eau | 1,163 Wh/(L.K) partout, 1,16 dans le débit | 1,16 Wh/(kg.K) pour le bouclage (DTU, § 5.3.3) ; 4,2 kJ/(kg.K) pour la production (NF EN 12831-3, B.4.2) | Écart mineur : prendre la constante de chaque norme dans son calcul |

### 3.2 Production et stockage

| N° | Point | v24 | Textes | Verdict |
|---|---|---|---|---|
| P1 | Méthode en logement | Abaques COSTIC volume/puissance (P = 14 V^-0,365 ou 17 V^-0,385 par logement standard) | Méthode des courbes cumulées de la NF EN 12831-3 (§ 5.1, 6.4) | Hors norme |
| P2 | Méthode en tertiaire | Bilan sur une pointe (ThermExcel), fraction et durée de pointe saisies, fenêtres de recharge fixées par l'outil | Même méthode des courbes cumulées, sur une journée au pas d'une minute, à partir d'un profil horaire | Hors norme ; les fractions de pointe et fenêtres de recharge étaient déjà signalées "non normées" |
| P3 | Efficacité du stockage | R = 0,85 à 0,90 (ThermExcel, Energie+) | Facteur de charge fl : 1,0 en stockage à charge, 0,90 à 0,96 en stockage mélangé selon la position et le volume (tableau B.7) ; capacité minimale à garder en stockage mélangé (§ 6.4.2.4) | Hors norme |
| P4 | Surpuissance due au bouclage | 2,5 fois les pertes (guide [S1]), 3 à 5 fois (guide [B1]) | Pertes de distribution retranchées de la puissance du générateur, minute par minute (§ 6.4.2.6, 6.4.2.9) | Hors norme |
| P5 | Pertes du ballon | Ignorées | Pertes en veille du fabricant, à défaut tableau B.8 (§ 6.4.2.5) | Manque |
| P6 | Délai de mise en chauffe | Ignoré | tlag selon le générateur et la distribution (§ 6.4.2.8, tableaux B.10 à B.13) | Manque |
| P7 | Production instantanée | Débit de pointe = 1,3 x pointe 10 min (guide [S1]) | Débit de conception à partir des débits des puisages et des constantes du tableau B.14 (§ 6.4.3.5, B.3.6) | Hors norme |
| P8 | Besoins journaliers | Mesures COSTIC en litres à 40 °C (guides [G1], [G2]), ratios propres par usage | Besoins "à fournir au niveau national" ; à défaut, annexe B : énergie par usage (tableau B.3, tous les usages de l'outil couverts), volume à 60 °C (tableau B.4, ni bureaux ni enseignement), logement par surface ou par personne (B.1 à B.5) | Hors norme. Pas d'annexe nationale française : voir 4.1 |
| P9 | Profil horaire | Fraction de pointe saisie | Profils horaires tableaux B.1 (profils de l'EN 50440) et B.2 (logement individuel et collectif, foyer pour personnes âgées, résidence étudiante, hôpital) ; aucun profil pour les bureaux, l'hôtel, la restauration, le scolaire ou le sport | Hors norme. Voir 4.1 |
| P10 | Températures de référence | Eau froide 10 °C par défaut, besoins exprimés à 40 °C | Puisage 42 °C et eau froide 10 °C par défaut (tableau B.6) | Écart sur la température des besoins |
| P11 | Température de stockage | 55 °C minimum dans le champ, 60 °C par défaut "recommandé" | 55 °C en sortie au moins, ou élévation quotidienne, pour 400 L et plus (arrêté de 1978, art. 36 et annexe 1). Pas de valeur imposée en dessous de 400 L. Galvanisé : 60 °C au plus (NF DTU 60.1 P1-1-1, § 4.2.2) | Conforme sur le minimum ; le "60 °C recommandé" est hors norme ; l'élévation quotidienne et la limite du galvanisé ne sont pas proposées |

### 3.3 Températures aux points de puisage et rappels réglementaires

| N° | Point | v24 | Verdict |
|---|---|---|---|
| R1 | 50 °C, 60 °C et 90 °C aux puisages (art. 36 § 1) | Rappelés dans la documentation | Conforme ; à afficher dans l'outil |
| R2 | Mitigeurs 43 °C et 38 °C (NF EN 806-2, § 9.3.2) | Absents | Manque pour la santé et le scolaire |
| R3 | Surveillance légionelles (arrêté du 1er février 2010) | Citée dans la documentation | Conforme ; à afficher pour les usages concernés |
| R4 | Calorifuges M1 ou M3 en ERP (CH 27) | Absent | Manque pour les usages ERP |
| R5 | Points de contrôle de température et de débit (NF DTU 60.1 P1-1-1, § 4.5.2) | Absent | Manque, rappel à afficher |

## 4. Ce que les textes laissent ouvert

### 4.1 Besoins et profils de puisage

La NF EN 12831-3 renvoie les besoins journaliers et les profils horaires au niveau national (§ 6.4.1, 6.5, annexe A) ; la France n'a pas publié d'annexe nationale, et l'annexe B, informative, s'applique à défaut. Elle donne des besoins pour tous les usages de l'outil (tableau B.3, en énergie), mais des profils horaires seulement pour le logement, les foyers pour personnes âgées, les résidences étudiantes et l'hôpital. Pour les bureaux, l'hôtel, la restauration, le scolaire et le sport, aucun texte de la bibliothèque ne donne de profil : il faudra une saisie du projet ou une source non normative signalée comme telle.

Les guides ADEME/COSTIC restent les seules mesures françaises publiées. Les garder demande une décision : ils ne sont pas des normes.

### 4.2 Chute de température de calcul

Le DTU ne fixe pas la chute de calcul Δθe,cal : elle découle des températures de départ et de puisage "à définir" (§ 4.2). Les textes la bornent par deux côtés : 5 K au plus entre aller et retour au chauffe-eau (NF EN 806-2, § 9.2.1), et plus de 50 °C partout dans le calcul (NF DTU 60.11 P1-2, § 5). Un départ à 55 °C laisse donc moins de 5 K.

### 4.3 Description du réseau

La méthode du DTU travaille boucle par boucle et tronçon de collecteur par tronçon de collecteur. Une saisie "n boucles identiques" n'en est qu'une simplification ; la calculette Eau froide a déjà un synoptique de réseau qui pourrait servir de modèle.

## 5. Décisions de Marius du 2026-11-29

- Besoins : valeurs par défaut de l'annexe B de la NF EN 12831-3 ; les mesures des guides ADEME/COSTIC restent proposées en option, signalées "guide non normatif" dans l'outil et dans la note.
- Production : méthode des courbes cumulées de la NF EN 12831-3 pour tous les usages, à la place des abaques COSTIC (logement) et du bilan de pointe (tertiaire).
- Bouclage : au démarrage, une estimation rapide des pertes par le guide COSTIC (architecture et longueurs estimées), signalée hors norme ; ensuite, un synoptique du réseau comme celui de la Calculette Eau froide, calculé selon le NF DTU 60.11 P1-2 à partir des longueurs, matériaux, isolants et ambiances saisis.
- Méthode de travail : carte du parcours validée avant le code (`CARTE.json`, `CARTE.pdf`), moteur dans `src/` avec tests, charte et note de calcul B27.
- Carte version 1 validée le même jour.
- Profil horaire des usages sans profil normé (bureaux, hôtel, restauration, scolaire, sport) : saisi pour le projet, avec en option le profil du guide COSTIC, signalé non normatif.
- Acier galvanisé : proposé, avec les contrôles du NF DTU 60.1 P1-1-1, § 4.2.2 (pas d'association avec le cuivre dans un réseau bouclé, pas d'eau au-dessus de 60 °C).
- Hors habitation et bureaux : le NF DTU 60.11 P1-2 est appliqué par extension, et l'outil le signale dans ses alertes et dans la note.

## 6. Le moteur de calcul

### 6.1 Fichiers

- `src/en12831_3.js` : production et stockage selon la NF EN 12831-3 (valeurs de l'annexe B, courbes cumulées au pas d'une minute, capacités, pertes, délai, dimensionnement). Tests : `node tests/test_en12831_3.js` (11 tests).
- `src/dtu6011_p12.js` : réseau bouclé selon le NF DTU 60.11 P1-2 (formules 1 à 4, § 5.4.2 à 5.4.11, § 5.5), traçage, distribution sans maintien, antennes, et contrôles des textes du § 1. Il calcule un réseau en arbre (`calculerReseau`, celui que trace le synoptique) ; la description linéaire du § 5.2 (`calculerBouclage`) en est un cas particulier. Tests : `node tests/test_dtu6011_p12.js` (17 tests).
- `ecs.html` et `src/ecs.js` : la page du bouclage, au format de la Calculette Eau froide (onglets, synoptique tracé à la souris, note de calcul à la charte B27), avec `src/synoptique.js`, `src/charte.js`, `src/note_b27.js`, `src/charte_b27.js`, `src/materiaux_svg.js` et `src/style.css` repris d'Eau froide et adaptés (retour dessiné en pointillé le long de l'aller, fins de boucle). Vérifiée dans le navigateur le 2026-11-29 sur l'exemple, avec une boucle tracée à la souris, un retour imposé, les trois modes de maintien et la note.
- `src/production.js` : l'onglet "Besoins et production" de la même page, sur le moteur `src/en12831_3.js` : postes de besoin de l'annexe B, profil horaire, stockage à charge, mélangé ou production sans stockage, couples volume-puissance, courbes cumulées, pertes du bouclage reprises du synoptique, contrôles, et sa part de la note de calcul et de la synthèse. Vérifié dans le navigateur le 2026-11-29 sur l'exemple (12 logements, 48,3 kWh/j, 500 l à charge et 3,1 kW), dans les trois types de production, avec un profil saisi et un poste du tableau B.4.
- `src/schema.js` : schéma de principe de la production (stockage à charge, mélangé, sans stockage) et du maintien en température, dans la page et dans la note. Dans `src/ecs.js` depuis le 2026-11-30 : scénarios comparés (variantes complètes d'un même projet, affaire commune), vérification d'une installation existante (production par la même simulation, circulateur comparé au débit et à la hauteur calculés), rappels réglementaires selon le type de bâtiment et la case ERP (points R1 à R5 du § 3.3). Vérifiés dans le navigateur le 2026-11-30.

Les moteurs n'utilisent ni le DOM ni aucune dépendance. La v24 (`index.html`) reste la page en ligne tant que `ecs.html` n'a pas été relue par Marius et publiée.

### 6.2 Choix d'interprétation, à relire par Marius

NF EN 12831-3 :

- Pertes retranchées une seule fois de la fourniture du générateur, comme sur la figure 14 ; les formules 13 et 14 et la figure 12 laissent une ambiguïté sur un double décompte.
- Stockage mélangé : arrêt du générateur à Qsto,max comme pour le stockage à charge ; température moyenne du stockage tirée chaque minute du bilan d'énergie (équivalent de la formule 15) ; puissance cédée bornée par celle du générateur.
- Contenu de départ Qsto,start pris par défaut à Qsto,on, comme dans l'exemple du FD CEN/TR 12831-4.
- Tableau B.8 (pertes en veille) interpolé linéairement entre les volumes du tableau ; au-delà de 2 000 L, la valeur se saisit (le tableau s'arrête là).
- Exemple du FD CEN/TR 12831-4 : son tableau 1 se retrouve à moins d'une minute de chauffe près avec un délai de 30 min, pas avec les 70 min annoncés dans ses données (écarts de plusieurs kWh). Le test documente cette incohérence de l'exemple.
- Garde-fous de l'outil, absents de la norme : la puissance retenue n'est jamais inférieure à la moyenne journalière des besoins et des pertes (sinon un grand stockage se vide de jour en jour), et chaque couple volume-puissance est vérifié sur deux journées enchaînées.
- Logements (formules B.1 à B.5) : calcul logement par logement, à partir de la surface habitable de chacun ; un poste regroupe des logements de même surface. Le besoin obtenu est à 60 °C avec une eau froide à 13,5 °C, comme le tableau B.4.
- Litres par personne (tableau B.5) : la valeur proposée est le haut de la fourchette, modifiable ; elle s'entend à la température de puisage (formule 20), 42 °C par défaut (tableau B.6).
- Un seul profil horaire pour tout le bâtiment, même quand les postes relèvent d'usages différents ; un profil saisi part d'une copie du profil affiché et reste signalé.
- Le besoin de chaque heure est réparti également sur ses 60 minutes : avec les profils assez réguliers du tableau B.2, un petit stockage suffit souvent ; c'est la méthode de la norme (§ 6.5.1, profils horaires suffisants).
- Pertes de distribution : celles du réseau bouclé calculé sur le synoptique (§ 6.4.2.6 : seuls les tronçons à boucle de circulation comptent) ; avec un ruban chauffant, aucune, le ruban les compensant ; une valeur saisie reste possible.
- Production sans stockage : les pertes du bouclage s'ajoutent à la puissance de la formule (18), comme la formule (13) les retranche de la puissance nominale d'un stockage.
- Couples volume-puissance toujours calculés avec les pertes en veille par défaut du tableau B.8 ; la valeur du fabricant (ou la valeur S) ne s'applique qu'au volume retenu.
- Puissance minimale : balayage montant à partir de la pente moyenne des besoins, puis dichotomie, parce qu'en stockage mélangé la réussite n'est pas monotone en puissance (cycles de marche et d'arrêt) ; sur l'exemple, la dichotomie seule rendait 12,8 kW quand 6,5 kW suffisaient. Tolérance numérique d'un millième de la capacité maximale dans le contrôle de la fourniture : au pas d'une minute, les cycles font effleurer Qsto,min de quelques Wh à des puissances qui conviennent ; sans elle, le verdict basculait d'une puissance à l'autre sur ces seuls arrondis. Test de non-régression dans `tests/test_en12831_3.js`.
- Installation existante : la production en place est contrôlée par la même simulation que le dimensionnement (§ 6.4.3.3) ; sans stockage, sa puissance est comparée à celle du débit de conception. Le circulateur en place est comparé au débit et à la hauteur manométrique calculés ; la lecture sur la courbe du fabricant reste à faire.
- Rappels réglementaires : la case ERP est cochée d'office pour l'hôtellerie, la santé, l'enseignement, la restauration et le sport, à corriger selon le classement ; la surveillance des légionelles est rappelée pour les ERP, la santé et l'hôtellerie (arrêté du 1er février 2010, art. 1er) ; les mitigeurs pour la santé et l'enseignement (NF EN 806-2, § 9.3.2) ; CH 26 et CH 27 pour les ERP, avec la puissance de production calculée en regard du seuil de 70 kW de CH 26.
- Valeurs par défaut de la page, données du projet à confirmer : sonde à mi-hauteur (hrel = 0,5, comme l'exemple du FD CEN/TR 12831-4), local de stockage à 20 °C, chaudière au sol (6 min, tableau B.10), température de charge de 70 °C en stockage mélangé.
- Contrôles ajoutés : stockage de 400 l ou plus sous 55 °C (arrêté du 23 juin 1978, art. 36 et annexe 1), départ du bouclage au-dessus de la température maximale de stockage, température de charge au-dessous du stockage (formule 14), alimentation non assurée (§ 6.4.3.3).

NF DTU 60.11 P1-2 :

- Réseau en arbre, de la production aux fins de boucle. Le rôle de chaque tronçon d'aller vient du nombre de fins de boucle qu'il dessert : plusieurs, c'est un collecteur (§ 5.2), dont le retour suit le même chemin ; une seule, il appartient à cette boucle, qui part de son piquage ; aucune, c'est une antenne, non maintenue, contrôlée à 8 m (§ 4.3) et 3 litres (art. 36). Un sous-collecteur qui dessert deux colonnes est donc un collecteur comme un autre.
- Retour d'une boucle : une seule canalisation, de la longueur de l'aller de la boucle, du matériau et du calorifuge de son premier tronçon, dans l'ambiance moyenne de l'aller pondérée par les longueurs (mêmes pertes qu'un retour posé le long de chaque tronçon) ; chaque valeur se remplace par une saisie, le diamètre aussi (retour imposé, contrôlé).
- Diamètre du collecteur retour (§ 5.4.6, "vitesse inférieure à 1 m/s") : le plus petit tube du matériau qui tient cette vitesse.
- Diamètre de l'aller : une donnée, issue du dimensionnement de la distribution (§ 5.4.1, renvoi au NF DTU 60.11 P1-1) ; laissé vide, il est pris au tube le plus proche de 20 mm intérieurs et signalé.
- Températures moyennes des tronçons recalculées jusqu'à convergence (tableau 2, étape 3), mélange des retours au collecteur pondéré par les débits.
- Chute maximale (§ 5.4.8) : prise au point le plus froid du collecteur retour ; les boucles i à n voient leur chute réduite dans le rapport Δθmax/Δθcal, et le calcul recommence jusqu'à tenir Δθcal. Une boucle tenue à 0,2 m/s garde ce débit tant que la chute réduite ne le dépasse pas.
- Retour "plus gros que l'aller" (§ 5.4.3) : comparé au plus petit tronçon de l'aller de la boucle, lecture prudente quand l'aller change de diamètre.
- Pertes de charge par la formule simplifiée du § 5.5 (rugosité 0,1 mm), majorées de 10 % pour les singularités (§ 5.4.9) ; les deux écritures de la formule (Pa/m avec D en m, mCE/m avec D en mm) concordent à 2 % près.
- Isolant donné par sa classe (NF EN 12828+A1, tableau C.2) : Ul pris égal au maximum de la classe, valeur sûre ; donné par λ et épaisseur : formule (1) ; Ul saisi : repris tel quel. Un retour hérite de l'isolant de son aller.
- Conductivité du PEX, du PB et du multicouche : celle du polyéthylène haute densité (0,50 W/(m.K)), faute de valeur au tableau 3 de la NF EN ISO 10456 ; signalé dans les alertes. Le terme du tube pèse peu devant celui de l'isolant.
- Diamètres intérieurs du cuivre 28, 35 et 42 x 1,0 : 25, 32 et 39 mm comme au tableau 4 du NF DTU 60.11 P1-1, gardés tels quels. Acier galvanisé DN 15 : 16,7/21,3 du § 4.2 du P1-2 (le tableau 11 du P1-1 arrondit à 16 mm).
- Contrôles levés en alerte avec leur texte : chute de calcul au-delà de 5 K et retour à la production plus de 5 K sous le départ (NF EN 806-2, § 9.2.1) ; départ moins chute de calcul à 50 °C ou moins, point le plus froid à 50 °C ou moins (DTU § 5, arrêté du 23 juin 1978, art. 36) ; vitesses de retour et de collecteur, retour plus gros que l'aller (§ 4.2, 5.4.3, 5.4.6) ; Ul au-delà de 3,3 d + 0,22 (§ 4.2) ; en travaux sur l'existant hors volume chauffé, Ul au-delà de la classe 3 (arrêté du 3 mai 2007, art. 22) ; acier galvanisé au-dessus de 60 °C ou avec du cuivre (NF DTU 60.1 P1-1-1, § 4.2.2) ; usage hors habitation et bureaux (DTU § 1) ; antenne au-delà de 3 L ou de 8 m (art. 36, DTU § 4.3).

Cas de la v24 par défaut recalculé par le moteur (une boucle sans collecteur, 100 m d'aller en cuivre 28 x 1, retour de même longueur, classe 4, 60 °C, 20 °C, chute 5 K) : 1,53 kW de pertes et 528 L/h, soit le double des 264 L/h que la v24 tire des mêmes pertes ; le retour en 14 x 1 dépasserait 0,5 m/s, le calcul le porte en 22 x 1.

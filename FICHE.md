---
id: 2026-08-28-calculette-ecs-et-bouclage     # AAAA-MM-JJ-slug, écrit une fois, jamais modifié (même si le dossier bouge)
nom: Calculette ECS et Bouclage               # nom affiché
type: application                             # application | outil | documentation | travail | affaire
statut: actif                                 # idee | actif | pause | termine | abandonne
pitch: Calculette web pour estimer le stockage ECS et dimensionner le bouclage d'un bâtiment selon son usage.  # une phrase sur une seule ligne, 120 caractères maximum
cree: 2026-08-28                              # AAAA-MM-JJ
maj: 2026-11-30                               # AAAA-MM-JJ, mis à jour par Claude Code en fin de session
tags: [cvc, plomberie, ecs, bouclage, calculette]  # exemple : [cvc, reglementation]
stack: HTML + CSS + JS vanilla, sans build
lancer: ouvrir index.html (v24) ; ecs.html pour la refonte (production et bouclage)
depot: https://github.com/mamalric/calculette-ecs-bouclage
site: https://mamalric.github.io/calculette-ecs-bouclage/
---


# Calculette ECS et Bouclage

## Objectif
Estimer le besoin de stockage ECS d'un bâtiment (logement, bureaux, hôtel, restaurant, etc.) et dimensionner son bouclage (débit, pertes thermiques, puissance de compensation, diamètre indicatif du retour). Outil de travail pour ingénieur BET fluides / CVC. Depuis le 2026-11-29, objectif de conformité aux normes et à la réglementation française : chaque méthode, valeur et contrôle repose sur un texte de la bibliothèque de normes de B27 (NF EN 12831-3, NF DTU 60.11 P1-2, arrêté du 23 juin 1978...), cité avec son édition et son paragraphe ; une source non normative n'est admise qu'en option et signalée comme telle.

## État actuel
Refonte engagée le 2026-11-29. Inventaire des textes qui encadrent la calculette et audit de la v24 point par point dans `docs/cadre-normatif.md` : la v24 repose surtout sur des guides professionnels, et s'écarte des textes sur plusieurs points (débit de boucle moitié de celui du NF DTU 60.11 P1-2, chute de 7 K au-delà des 5 K de la NF EN 806-2, 50 °C non contrôlé, production dimensionnée hors NF EN 12831-3). Décisions de Marius prises le même jour : besoins de l'annexe B de la NF EN 12831-3 avec les guides COSTIC en option signalée, production par les courbes cumulées de la NF EN 12831-3, bouclage par estimation COSTIC en avant-projet puis synoptique calculé selon le DTU, carte validée avant le code. Carte version 1 validée le même jour, avec ses trois questions tranchées (profil saisi et COSTIC en option, galvanisé avec contrôles, DTU par extension signalé). Deux moteurs codés et testés dans `src/` : `en12831_3.js` (production et stockage, vérifié sur l'exemple du FD CEN/TR 12831-4, sans interface encore) et `dtu6011_p12.js` (réseau bouclé en arbre, traçage, distribution sans maintien, antennes, contrôles réglementaires). Le bouclage a sa page, `ecs.html`, au format de la Calculette Eau froide : onglets, synoptique tracé à la souris avec fins de boucle et retours dessinés, résultats par boucle et par tronçon, circulateur et équilibrage, note de calcul à la charte B27 ; vérifiée dans le navigateur. La même page a son onglet "Besoins et production" (`src/production.js`) : postes de besoin de l'annexe B de la NF EN 12831-3, profil horaire B.1, B.2 ou saisi, stockage à charge, mélangé ou production sans stockage, couples volume-puissance, courbes cumulées de la journée, pertes du bouclage reprises du synoptique, contrôles, production dans la note et la synthèse ; vérifié dans le navigateur. Depuis le 2026-11-30, la page reprend aussi ce que la v24 offrait encore seule : scénarios comparés, vérification d'une installation existante (production et circulateur), schéma de principe, et rappels réglementaires selon le bâtiment (températures de puisage, légionelles, mitigeurs, CH 26 et CH 27). Choix d'interprétation à relire au § 6 de `docs/cadre-normatif.md`. La v24 reste celle en ligne.

Version v24 en ligne sur GitHub Pages, étiquetée sur `main` (le développement continue sur la branche `dev`). 7 usages (logement, bureaux, hôtel, restaurant, santé, scolaire, sport), stockage par méthode COSTIC (logement) ou bilan de pointe avec choix du mode de production et comparatif des quatre modes (tertiaire), maintien en température en trois modes (réseau bouclé, traçage électrique, sans maintien) avec architectures COSTIC et découpage en boucles, multi-scénarios, vérification d'existant, impression, thème clair/sombre et panneau "À propos" (rouage) repris du Sélectionneur de radiateurs, aides contextuelles derrière un bouton (i), schémas de principe du réseau, enregistrement et ouverture du projet en JSON. Toutes les valeurs sont sourcées (docs/methodes.md) ; les hypothèses non normées sont signalées dans l'interface. Vérifiée sur les 7 usages et les 4 modes dans le navigateur.

## Prochaine étape
Marius essaie `ecs.html` sur une affaire réelle (besoins, production et réseau) et relit les choix d'interprétation (§ 6 de `docs/cadre-normatif.md`). Ensuite : guides COSTIC en option (besoins, profils, estimation rapide du bouclage), seule partie de la v24 encore absente de `ecs.html`, une fois téléchargés avec son accord ; puis remplacement de la v24 en ligne.

## Utilisation
En ligne : https://mamalric.github.io/calculette-ecs-bouclage/ (GitHub Pages, publié depuis `main`). Hors ligne : ouvrir index.html dans un navigateur, le fichier est autonome et ne fait aucune requête externe. Les scénarios sont conservés dans le navigateur (localStorage), séparément pour chaque origine : ceux saisis sur le site en ligne et ceux saisis sur le fichier local ne se mélangent pas. Le bouton "Enregistrer" en produit un fichier JSON, que "Ouvrir" relit : c'est ce qui permet de ranger un projet avec les pièces de l'affaire, de le reprendre sur un autre poste ou de le passer à un collègue.

Le site sert la branche `main`. Le travail en cours sur `dev` n'apparaît en ligne qu'une fois fusionné dans `main`.

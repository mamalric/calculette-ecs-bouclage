#!/usr/bin/env node
/* Calculette ECS et Bouclage : serveur MCP local (transport stdio), sans dépendance.
   Il expose les outils de src/api_ia.js qui tournent partout (catalogue, exemple, calcul, reprise
   d'un réseau de la Calculette Eau froide) ; la note de calcul, elle, se produit dans la page
   (outil ecs_note en WebMCP ou window.B27.note()). La boucle du serveur (MCP 2026-07-28 et
   2025-11-25) est la partie commune des outils B27 (src/pilotage_ia.js).
   Usage :
     node src/mcp_serveur.js                 serveur MCP
     node src/mcp_serveur.js --description   écrit la description publiée (b27-outil.json) */
"use strict";
const IA = require("./api_ia.js");
const INSTRUCTIONS = `${IA.OUTIL.description} Commencer par ecs_catalogue et ecs_exemple pour le format ; un réseau déjà saisi dans la Calculette Eau froide se reprend par ecs_reprise_eau_froide (WC et urinoirs retirés), puis se complète (fins de boucle, besoins) avant ecs_calculer. Chaque résumé dit s'il est conforme, cite le texte dans ses alertes et liste les valeurs prises par défaut (completions) : les rapporter à l'utilisateur. La note de calcul se produit dans la page ${IA.OUTIL.url}ecs.html (outils WebMCP ou window.B27.note()). ${IA.OUTIL.avertissement}`;
require("./pilotage_ia.js").serveurMCP({ outil: IA.OUTIL, outils: IA.outils(), description: IA.description, etiquette: "calculette-ecs", instructions: INSTRUCTIONS });

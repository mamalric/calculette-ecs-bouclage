/* Calculette ECS et bouclage : schéma de principe de la production et du maintien en
   température retenus. Dessin sans échelle, en SVG, pour la page (couleurs de la charte par
   variables CSS) comme pour la note (couleurs fixes). Les trois productions suivent les
   définitions de la NF EN 12831-3 : stockage à charge, à zone de mélange minimale, par
   échangeur extérieur et pompe de charge (§ 3.8) ; stockage mélangé, échangeur intérieur
   (§ 3.7) ; production sans stockage, échangeur traversé par l'eau froide (§ 6.4.3.5).
   Global ECS_SCHEMA. */
(function (racine) {
  "use strict";
  const PAGE = { aller: "var(--chaud)", retour: "var(--froid)", froid: "var(--froid)", primaire: "var(--moyenne)", trait: "var(--encre-2)", fond: "var(--papier)", texte: "var(--encre-2)", discret: "var(--discret)" };
  const NOTE = { aller: "#c2452d", retour: "#20718f", froid: "#20718f", primaire: "#b87a15", trait: "#525754", fond: "#ffffff", texte: "#3a3f3c", discret: "#676e69" };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* d : { type: "charge" | "melange" | "instantanee", maintien: "boucle" | "tracage" | "sans",
     volume, puissance, tDepart, debit (m³/h), hmt (kPa) : libellés facultatifs } */
  function svg(d, page) {
    const C = page ? PAGE : NOTE;
    const W = 560, H = 250;
    const trait = (p, coul, l, extra) => `<path d="${p}" style="fill:none;stroke:${coul};stroke-width:${l};stroke-linecap:round;stroke-linejoin:round${extra ? ";" + extra : ""}"/>`;
    const txt = (x, y, s, ancre, taille, gras) => `<text x="${x}" y="${y}" text-anchor="${ancre || "start"}" style="fill:${C.texte};font-size:${taille || 10}px${gras ? ";font-weight:600" : ""}">${esc(s)}</text>`;
    const boite = (x, y, w, h, r) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r || 5}" style="fill:${C.fond};stroke:${C.trait};stroke-width:1.5"/>`;
    const pompe = (cx, cy, sens) => {
      const t = 3.6, s = sens || 1;
      return `<circle cx="${cx}" cy="${cy}" r="7.5" style="fill:${C.fond};stroke:${C.trait};stroke-width:1.6"/>` +
        `<path d="M${cx - t * s} ${cy - t} L${cx + t * 1.3 * s} ${cy} L${cx - t * s} ${cy + t} Z" style="fill:${C.trait}"/>`;
    };
    const echangeur = (x, y) => {
      let o = boite(x, y, 26, 56, 4);
      for (let i = 0; i < 4; i++) { const yc = y + 16 + i * 9; o += trait(`M${x + 4} ${yc} L${x + 13} ${yc - 3} L${x + 22} ${yc}`, C.trait, 1, "opacity:.7"); }
      return o;
    };
    const fleche = (x, y, coul) => `<path d="M${x - 7} ${y - 4.5} L${x} ${y} L${x - 7} ${y + 4.5}" style="fill:none;stroke:${coul};stroke-width:2;stroke-linecap:round;stroke-linejoin:round"/>`;

    let o = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Schéma de principe de la production et du maintien en température" font-family="Inter, Segoe UI, Arial, sans-serif">`;
    // Générateur et son primaire
    o += boite(16, 58, 80, 72, 6) + txt(56, 88, "Générateur", "middle", 10.5, true) + (d.puissance ? txt(56, 104, d.puissance, "middle") : "");
    const yAller = 52, xRes = 470;
    let sortieECS, entreeFroid;            // points de raccordement de l'eau sanitaire
    const yFroid = 228;

    if (d.type === "instantanee") {
      const xe = 236, ye = 72;
      o += trait(`M96 82 H${xe}`, C.primaire, 1.8) + trait(`M96 116 H${xe}`, C.primaire, 1.8, "stroke-dasharray:4 3");
      o += echangeur(xe, ye);
      sortieECS = [xe + 26, 82]; entreeFroid = [xe + 26, 116];
      o += trait(`M${sortieECS[0]} 82 H284 V${yAller} H${xRes}`, C.aller, 2.6);
      o += trait(`M16 ${yFroid} H300 V116 H${entreeFroid[0]}`, C.froid, 2.2);
      o += txt(xe + 13, ye + 74, "Échangeur à plaques", "middle", 9.5);
      if (d.maintien === "boucle") o += trait(`M${xRes} 158 H330 V200 H300`, C.retour, 2.2, "stroke-dasharray:6 4");
    } else {
      const xb = 250, yb = 40, wb = 54, hb = 156;
      o += boite(xb, yb, wb, hb, 16);
      o += trait(`M${xb} ${yb + 14} H${xb + wb}`, C.trait, 1, "opacity:.5");      // stratification : l'eau chaude en tête
      o += txt(xb + wb / 2, yb + 64, d.volume || "Ballon", "middle", 10.5, true);
      if (d.type === "melange") {
        // Échangeur intérieur : serpentin dans le bas du ballon, primaire en boucle fermée.
        const x0 = xb + 9, x1 = xb + wb - 9, y0 = yb + 104, pas = 9;
        let p = `M222 82 V${y0} H${x0}`;
        for (let i = 0; i < 4; i++) p += ` H${i % 2 ? x0 : x1} v${pas}`;
        p += ` H208 V116`;
        o += trait(`M96 82 H222`, C.primaire, 1.8) + trait(p, C.primaire, 1.8) + trait(`M96 116 H208`, C.primaire, 1.8, "stroke-dasharray:4 3");
        o += txt(xb + wb - 18, yb + hb + 14, "échangeur intérieur", "end", 9.5);
      } else {
        // Stockage à charge : échangeur extérieur, pompe de charge, charge par le haut du ballon.
        const xe = 150, ye = 66;
        o += trait(`M96 82 H${xe}`, C.primaire, 1.8) + trait(`M96 116 H${xe}`, C.primaire, 1.8, "stroke-dasharray:4 3");
        o += echangeur(xe, ye);
        o += trait(`M${xe + 26} 80 H206 V${yb - 10} H${xb + 14} V${yb}`, C.aller, 2);
        o += trait(`M${xb + 14} ${yb + hb} V${yb + hb + 14} H206 V116 H${xe + 26}`, C.froid, 2);
        o += pompe(206, 168, 1) + txt(xe + 13, ye + 74, "Échangeur", "middle", 9.5) + txt(214, 186, "charge", "start", 9);
      }
      sortieECS = [xb + wb, yAller];
      o += trait(`M${xb + wb} ${yAller} H${xRes}`, C.aller, 2.6);
      o += trait(`M16 ${yFroid} H${xb + wb - 12} V${yb + hb}`, C.froid, 2.2);
      if (d.maintien === "boucle") o += trait(`M${xRes} 158 H330 V${yb + hb - 24} H${xb + wb}`, C.retour, 2.2, "stroke-dasharray:6 4");
    }
    o += txt(18, yFroid - 6, "Eau froide", "start", 10);
    // Réseau de distribution
    o += `<rect x="${xRes}" y="30" width="74" height="146" rx="6" style="fill:none;stroke:${C.trait};stroke-width:1.3;stroke-dasharray:5 4"/>`;
    o += txt(xRes + 37, 96, "Réseau", "middle", 10.5, true) + txt(xRes + 37, 110, "voir le", "middle", 9.5) + txt(xRes + 37, 122, "synoptique", "middle", 9.5);
    o += fleche(xRes, yAller, C.aller);
    o += txt(338, yAller - 8, "Départ ECS" + (d.tDepart ? " " + d.tDepart : ""), "start", 10);
    if (d.maintien === "boucle") {
      o += pompe(402, 158, -1);
      o += txt(338, 178, "Retour de bouclage", "start", 10);
      if (d.debit) o += txt(402, 146, d.debit, "middle", 9.5);
    }
    if (d.maintien === "tracage") {
      o += trait(`M${sortieECS[0] + 6} ${yAller + 6} H${xRes - 4}`, C.aller, 1.4, "stroke-dasharray:1.5 3");
      o += txt(338, yAller + 20, "Ruban chauffant sur l'aller", "start", 9.5);
    }
    return o + "</svg>";
  }

  function legende(d) {
    const l = [["Eau chaude sanitaire", "var(--chaud)", ""], ["Eau froide", "var(--froid)", ""], ["Primaire du générateur", "var(--moyenne)", ""]];
    if (d.maintien === "boucle") l.splice(1, 0, ["Retour de bouclage", "var(--froid)", "tirets"]);
    return l.map(([t, c, cl]) => `<span><i class="${cl}" style="border-color:${c}"></i>${t}</span>`).join("");
  }
  const TITRES = { charge: "Stockage à charge : échangeur extérieur et pompe de charge, eau chaude en tête du ballon (NF EN 12831-3, § 3.8)",
    melange: "Stockage mélangé : échangeur intérieur au ballon (NF EN 12831-3, § 3.7)",
    instantanee: "Production sans stockage : l'eau froide traverse l'échangeur (NF EN 12831-3, § 6.4.3.5)" };

  racine.ECS_SCHEMA = { svg, legende, TITRES };
})(this);

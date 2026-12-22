// Gebäude-Illustrationen für Signaturen. Jede Illustration ist einmal als Geometrie beschrieben
// (64×64-Einheitsraster, Boden bei y≈58) und wird in zwei Stilen gerendert:
//   civ   – gemalte Miniatur mit Konturen und Schattenseite
//   scifi – Hologramm: transparente Flächen und leuchtende Kanten in der Signaturfarbe
// Fertige Bilder werden je (Motiv, Stil, Größe, Farbe) zwischengespeichert.

const CIV = {
  wall: "#efe3c4", wall2: "#cdb98e", stone: "#c2b597", stone2: "#968a6d", roof: "#b4533a", roof2: "#853a28",
  slate: "#6d7e8c", slate2: "#4d5c69", glass: "#a6d6e6", glass2: "#6aa3b8", metal: "#c9cfd2", metal2: "#8d989e",
  green: "#86b347", green2: "#5b8130", tree: "#4f8a3a", water: "#5aaee6", dark: "#2a2622", light: "#fff8e2",
  gold: "#e8b923", red: "#c8383d", copper: "#5fa58c", wood: "#9a6a3f", smoke: "rgba(235,235,235,.85)",
};
// Sci-Fi: Ton → Deckkraft der Füllung (Farbe = Signaturfarbe)
const HOLO = { wall: .16, wall2: .3, stone: .16, stone2: .3, roof: .34, roof2: .45, slate: .3, slate2: .42, glass: .4, glass2: .5,
  metal: .2, metal2: .34, green: .18, green2: .3, tree: .3, water: .38, dark: .5, light: .22, gold: .7, red: .7, copper: .3, wood: .3, smoke: .12 };

function pen(ctx, style, accent, unit) {
  const civ = style === "civ";
  const lw = (civ ? 1.25 : 1) * unit;
  const fillOf = t => civ ? (t === "accent" ? accent : CIV[t] || t) : hexA(accent, HOLO[t] ?? .2);
  const strokeOf = t => civ ? (t === "smoke" ? "rgba(120,120,120,.5)" : CIV.dark) : (t === "smoke" ? hexA(accent, .35) : accent);
  const finish = (t, closed = true, noStroke = false) => {
    if (closed) { ctx.fillStyle = fillOf(t); ctx.fill(); }
    if (!noStroke) { ctx.strokeStyle = strokeOf(t); ctx.lineWidth = lw; ctx.stroke(); }
  };
  const d = {
    civ,
    poly(pts, t, noStroke) { ctx.beginPath(); pts.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](x, y)); ctx.closePath(); finish(t, true, noStroke); },
    rect(x, y, w, h, t) { ctx.beginPath(); ctx.rect(x, y, w, h); finish(t); },
    ell(cx, cy, rx, ry, t, a0 = 0, a1 = Math.PI * 2) { ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, a0, a1); if (a1 - a0 < 6.2) ctx.closePath(); finish(t); },
    line(pts, t = "dark", w = 1) { ctx.beginPath(); pts.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](x, y)); ctx.strokeStyle = civ ? (CIV[t] || t) : accent; ctx.lineWidth = lw * w; ctx.stroke(); },
    // Quader in Dreiviertelansicht: Front (x,y,w,h), Tiefe nach rechts oben
    box(x, y, w, h, dep, front = "wall", side = "wall2", top = front) {
      const dx = dep * .7, dy = dep * .45;
      d.poly([[x + w, y], [x + w + dx, y - dy], [x + w + dx, y + h - dy], [x + w, y + h]], side);
      d.poly([[x, y], [x + dx, y - dy], [x + w + dx, y - dy], [x + w, y]], top);
      d.rect(x, y, w, h, front);
    },
    // Satteldach über einem Quader
    gable(x, y, w, dep, rise, t = "roof", t2 = "roof2") {
      const dx = dep * .7, dy = dep * .45;
      d.poly([[x + w, y], [x + w + dx, y - dy], [x + w / 2 + dx, y - rise - dy], [x + w / 2, y - rise]], t2);
      d.poly([[x, y], [x + w / 2, y - rise], [x + w, y]], t);
    },
    windows(x, y, w, h, cols, rows, t = "glass") {
      const gw = w / cols, gh = h / rows;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { ctx.beginPath(); ctx.rect(x + c * gw + gw * .25, y + r * gh + gh * .2, gw * .5, gh * .55); ctx.fillStyle = fillOf(t); ctx.fill(); }
    },
    cyl(cx, y, rx, h, t = "wall", t2 = "wall2") { // stehender Zylinder, Oberkante bei y
      const ry = rx * .35;
      ctx.beginPath(); ctx.moveTo(cx - rx, y); ctx.lineTo(cx - rx, y + h); ctx.ellipse(cx, y + h, rx, ry, 0, Math.PI, 0, true); ctx.lineTo(cx + rx, y); ctx.closePath(); finish(t);
      ctx.beginPath(); ctx.moveTo(cx + rx * .35, y + ry * .9); ctx.lineTo(cx + rx * .35, y + h + ry * .9); ctx.ellipse(cx, y + h, rx, ry, 0, Math.PI * .38, 0, true); ctx.lineTo(cx + rx, y); ctx.closePath(); finish(t2, true, true);
      d.ell(cx, y, rx, ry, t);
    },
    cone(cx, y, rx, h, t = "roof", t2 = "roof2") {
      d.poly([[cx - rx, y], [cx, y - h], [cx + rx, y]], t);
      d.poly([[cx + rx * .2, y + .5], [cx, y - h], [cx + rx, y]], t2, true);
      d.line([[cx - rx, y], [cx, y - h], [cx + rx, y]]);
    },
    dome(cx, y, rx, ry, t = "copper") { d.ell(cx, y, rx, ry, t, Math.PI, Math.PI * 2); },
    tree(x, y, r = 5) { d.line([[x, y], [x, y - r]], "wood", 1.4); d.ell(x, y - r - r * .6, r, r * .9, "tree"); },
    smoke(x, y) { d.ell(x + 2, y - 4, 4, 3, "smoke"); d.ell(x + 6, y - 10, 5, 3.5, "smoke"); d.ell(x + 11, y - 15, 5.5, 4, "smoke"); },
    ground(rx = 24, t = "green") { d.ell(32, 57, rx, 5, t); },
    flag(x, y, colors) {
      d.line([[x, y], [x, y - 16]], "dark", 1);
      const h = 7 / colors.length;
      colors.forEach((c, i) => { ctx.beginPath(); ctx.rect(x, y - 16 + i * h, 10, h); ctx.fillStyle = civ ? c : hexA(accent, .3 + i * .2); ctx.fill(); });
      ctx.beginPath(); ctx.rect(x, y - 16, 10, 7); ctx.strokeStyle = strokeOf("dark"); ctx.lineWidth = lw; ctx.stroke();
    },
    star(cx, cy, r, t = "gold") {
      const pts = []; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * .45 : r; pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
      d.poly(pts, t);
    },
  };
  return d;
}
function hexA(hex, a) {
  const n = parseInt(hex.replace("#", "").slice(0, 6), 16);
  return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`;
}

// ── Motive ────────────────────────────────────────────
export const ART = {
  tvtower(d) {
    d.ground(14);
    d.poly([[27, 57], [37, 57], [33.6, 18], [30.4, 18]], "metal");
    d.poly([[32, 57], [37, 57], [33.6, 18], [32, 18]], "metal2", true);
    d.rect(25.5, 13, 13, 6, "wall"); d.rect(25.5, 15, 13, 2.2, "glass2");
    d.rect(28, 9, 8, 4, "metal");
    d.line([[32, 9], [32, 1]], "red", 1.4); d.line([[32, 4], [32, 2]], "light", 1.6);
  },
  palace(d) {
    d.ground(30, "green");
    d.box(5, 36, 54, 18, 6, "wall", "wall2", "slate");
    d.poly([[5, 36], [8, 31], [56, 31], [59, 36]], "slate");
    d.box(23, 28, 18, 26, 6, "wall", "wall2", "slate");
    d.poly([[23, 28], [32, 20], [41, 28]], "wall");
    d.ell(32, 25, 2, 2, "gold");
    d.windows(6, 39, 16, 12, 4, 2); d.windows(42, 39, 16, 12, 4, 2); d.windows(24, 31, 16, 20, 3, 3);
    d.rect(29, 46, 6, 8, "dark");
  },
  oldcastle(d) {
    d.ground(26, "stone");
    d.box(14, 30, 36, 25, 7, "wall", "wall2");
    d.gable(14, 30, 36, 7, 10);
    d.cyl(12, 26, 6, 29); d.cone(12, 26, 7, 12);
    d.cyl(50, 24, 6, 31); d.cone(50, 24, 7, 12);
    d.windows(18, 36, 28, 14, 5, 2);
    d.poly([[29, 55], [29, 47], [32, 44], [35, 47], [35, 55]], "dark");
  },
  castle(d) {
    d.poly([[2, 58], [14, 44], [24, 40], [42, 40], [52, 46], [62, 58]], "green");
    d.poly([[34, 58], [42, 40], [52, 46], [62, 58]], "green2", true);
    d.rect(16, 30, 34, 13, "stone");
    for (let x = 16; x < 50; x += 5) d.rect(x, 27, 3, 3, "stone");
    d.rect(36, 12, 10, 31, "stone"); d.poly([[46, 12], [49, 10], [49, 41], [46, 43]], "stone2");
    for (let x = 36; x < 46; x += 4) d.rect(x, 9, 2.5, 3, "stone");
    d.rect(39, 18, 3, 5, "dark"); d.rect(22, 34, 3, 4, "dark");
  },
  mountain(d) {
    d.poly([[2, 58], [22, 22], [30, 30], [38, 18], [62, 58]], "green");
    d.poly([[38, 18], [62, 58], [34, 58], [36, 40]], "green2", true);
    d.poly([[33, 25], [38, 18], [43, 26], [38, 24]], "stone");
    d.rect(35, 13, 5, 6, "stone"); d.rect(34, 12, 2, 2, "stone"); d.rect(38, 12, 2, 2, "stone");
    d.tree(12, 54, 4); d.tree(52, 55, 4); d.tree(18, 50, 3.5);
  },
  chapel(d) {
    d.poly([[4, 58], [20, 46], [44, 46], [60, 58]], "green");
    d.cyl(32, 30, 14, 18, "wall", "wall2");
    d.dome(32, 30, 14, 12, "copper");
    d.rect(29.5, 14, 5, 5, "wall"); d.dome(32, 14, 2.5, 3, "copper");
    d.poly([[22, 50], [32, 41], [42, 50]], "wall");
    for (const x of [23, 27, 31, 35, 39]) d.rect(x, 50, 2, 10, "wall");
  },
  church(d) {
    d.ground(24, "stone");
    d.box(8, 34, 30, 21, 8, "wall", "wall2"); d.gable(8, 34, 30, 8, 12);
    d.windows(10, 38, 26, 12, 4, 1);
    d.box(38, 22, 12, 33, 5, "stone", "stone2");
    d.poly([[37, 22], [44, 1], [51, 22]], "slate"); d.poly([[44, 1], [51, 22], [54, 19]], "slate2");
    d.rect(42, 27, 4, 6, "dark"); d.ell(44, 38, 2.5, 2.5, "gold");
  },
  fort(d) {
    d.ground(28, "green");
    d.poly([[6, 50], [22, 40], [58, 40], [42, 50]], "stone2");
    d.rect(6, 44, 36, 10, "stone"); d.poly([[42, 44], [58, 34], [58, 44], [42, 54]], "stone2");
    for (let x = 6; x < 42; x += 5) d.rect(x, 41, 3, 3, "stone");
    d.rect(18, 34, 10, 20, "wood"); d.poly([[16, 34], [23, 27], [30, 34]], "roof");
    d.rect(21, 46, 4, 8, "dark");
  },
  station(d) {
    d.ground(28, "stone");
    d.box(4, 38, 40, 17, 7, "stone", "stone2");
    d.windows(6, 41, 36, 10, 6, 1, "glass2");
    d.box(42, 12, 12, 43, 5, "stone", "stone2");
    d.windows(44, 18, 8, 30, 1, 4, "glass2");
    d.ell(48, 6, 4.5, 4.5, "metal"); d.star(48, 6, 3.5, "gold");
  },
  modernist(d) {
    d.ground(28, "green");
    d.box(6, 38, 22, 16, 6, "light", "wall", "light"); d.rect(8, 42, 18, 3, "dark"); d.rect(8, 48, 18, 3, "glass2");
    d.box(30, 30, 24, 24, 6, "light", "wall", "light"); d.rect(32, 34, 20, 3, "dark"); d.rect(32, 42, 20, 3, "dark");
    d.rect(36, 48, 5, 6, "accent");
    d.tree(58, 56, 3.5);
  },
  carmuseum(d) {
    d.ground(26, "stone");
    for (let i = 0; i < 4; i++) { const y = 52 - i * 9, rx = 22 - i * 1.5; d.ell(32, y, rx, 5, "metal"); d.rect(32 - rx, y - 5, rx * 2, 5, i % 2 ? "glass2" : "metal"); d.ell(32, y - 5, rx, 5, "metal"); }
    d.ell(32, 14, 5, 5, "metal"); d.star(32, 14, 4, "light");
  },
  porschemuseum(d) {
    d.ground(28, "stone");
    d.poly([[16, 56], [20, 40], [24, 56]], "metal2"); d.poly([[40, 56], [44, 40], [48, 56]], "metal2");
    d.poly([[4, 38], [52, 38], [60, 24], [12, 24]], "light");
    d.poly([[4, 38], [12, 24], [12, 30], [4, 44]], "wall");
    d.poly([[4, 44], [52, 44], [52, 38], [4, 38]], "light"); d.poly([[52, 44], [60, 30], [60, 24], [52, 38]], "wall");
    d.rect(14, 40, 30, 2, "glass2");
  },
  museum(d) {
    d.ground(28, "stone");
    d.rect(6, 52, 52, 4, "stone"); d.rect(9, 49, 46, 3, "stone");
    d.box(12, 30, 40, 19, 5, "wall", "wall2");
    for (const x of [14, 21, 28, 35, 42, 48]) d.rect(x, 32, 3, 17, "light");
    d.poly([[9, 30], [32, 16], [55, 30]], "wall"); d.poly([[55, 30], [32, 16], [36, 13], [59, 27]], "wall2");
    d.ell(32, 25, 2.2, 2.2, "accent");
  },
  zoo(d) {
    d.ground(28, "green");
    d.rect(8, 44, 48, 11, "wall"); for (const x of [12, 22, 32, 42]) d.poly([[x, 55], [x, 48], [x + 4, 44], [x + 8, 48], [x + 8, 55]], "glass2");
    d.ell(32, 44, 18, 18, "glass", Math.PI, Math.PI * 2);
    for (const a of [.25, .5, .75]) d.line([[32 - 18 + 36 * a, 44], [32, 26]], "metal2", .6);
    d.line([[50, 56], [52, 34]], "wood", 1.6);
    for (const [a, b] of [[44, 30], [60, 30], [46, 38], [58, 38]]) d.poly([[52, 34], [a, b], [(a + 52) / 2, (b + 34) / 2 - 2]], "tree");
  },
  garden(d) {
    d.ell(32, 50, 28, 9, "green");
    for (const [x, y] of [[12, 49], [52, 49], [32, 57], [32, 43]]) d.ell(x, y, 6, 2.6, "green2");
    d.ell(32, 50, 6, 2.5, "water"); d.line([[32, 50], [32, 41]], "water", 1.4);
    d.tree(8, 46, 4); d.tree(56, 46, 4); d.tree(20, 42, 3.5); d.tree(44, 42, 3.5);
    d.rect(28, 28, 8, 8, "wall"); d.dome(32, 28, 4, 4, "copper");
  },
  fair(d) {
    d.ground(28, "stone");
    d.ell(22, 30, 16, 16, "light"); d.ell(22, 30, 12, 12, "metal");
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; d.line([[22, 30], [22 + Math.cos(a) * 15, 30 + Math.sin(a) * 15]], "metal2", .7); d.ell(22 + Math.cos(a) * 16, 30 + Math.sin(a) * 16, 2, 2, k % 2 ? "red" : "gold"); }
    d.poly([[16, 56], [22, 30], [28, 56]], "metal2");
    d.poly([[36, 55], [36, 44], [48, 34], [60, 44], [60, 55]], "light");
    d.poly([[36, 44], [48, 34], [42, 44]], "red"); d.poly([[48, 34], [54, 44], [60, 44]], "red");
    d.rect(45, 48, 6, 7, "dark"); d.line([[48, 34], [48, 29]], "dark"); d.poly([[48, 29], [53, 31], [48, 33]], "accent");
  },
  stadium(d) {
    d.ell(32, 44, 29, 13, "metal2"); d.ell(32, 40, 29, 13, "light"); d.ell(32, 41, 21, 8.5, "metal");
    d.ell(32, 42, 15, 5.5, "green"); d.line([[32, 37], [32, 47]], "light", .6);
    for (const x of [8, 56]) d.line([[x, 38], [x, 22]], "metal2", 1.2);
    d.rect(5, 20, 6, 3, "light"); d.rect(53, 20, 6, 3, "light");
  },
  spa(d) {
    d.ground(28, "stone");
    d.box(6, 40, 30, 15, 6, "wall", "wall2");
    d.dome(21, 40, 12, 9, "glass");
    d.poly([[30, 56], [38, 48], [62, 48], [56, 56]], "water");
    d.line([[44, 44], [42, 38], [45, 33]], "smoke", 1); d.line([[52, 44], [50, 38], [53, 33]], "smoke", 1);
    d.rect(10, 44, 4, 6, "glass2"); d.rect(18, 44, 4, 6, "glass2"); d.rect(26, 44, 4, 6, "glass2");
  },
  expo(d) {
    d.ground(29, "stone");
    for (let i = 0; i < 3; i++) { const x = 4 + i * 19; d.rect(x, 40, 18, 15, "glass2"); d.ell(x + 9, 40, 9, 7, "light", Math.PI, Math.PI * 2); }
    d.rect(4, 48, 56, 7, "wall");
    d.line([[56, 56], [56, 22]], "metal2", 1.2); d.poly([[56, 22], [62, 25], [56, 28]], "accent");
  },
  university(d) {
    d.ground(28, "green");
    d.box(6, 34, 22, 21, 6, "wall", "wall2"); d.windows(7, 37, 20, 15, 3, 3);
    d.box(30, 26, 26, 29, 6, "wall", "wall2"); d.windows(31, 30, 24, 22, 4, 4);
    d.rect(18, 26, 12, 8, "wall"); d.dome(24, 26, 6, 6, "copper");
    d.flag(56, 24, ["#3a6db0", "#efe6cf"]);
  },
  lab(d) {
    d.ground(28, "stone");
    d.box(6, 36, 34, 19, 7, "light", "wall", "light"); d.rect(8, 41, 30, 4, "glass2"); d.rect(8, 48, 30, 3, "glass2");
    d.line([[50, 55], [50, 36]], "metal2", 1.4);
    d.ell(50, 30, 9, 6, "metal", Math.PI * .1, Math.PI * 1.1); d.line([[50, 30], [57, 22]], "metal2", .8); d.ell(57, 22, 1.5, 1.5, "accent");
    d.poly([[18, 28], [22, 28], [22, 22], [26, 30], [26, 36], [14, 36], [14, 30], [18, 22]], "glass");
  },
  hq(d) {
    d.ground(26, "stone");
    d.box(8, 34, 18, 21, 6, "glass2", "glass", "metal");
    d.box(26, 8, 18, 47, 8, "glass", "glass2", "metal");
    for (let y = 12; y < 54; y += 5) d.line([[26, y], [44, y]], "metal2", .5);
    d.rect(31, 13, 8, 5, "accent");
  },
  factory(d) {
    d.ground(29, "stone");
    d.rect(4, 38, 46, 17, "wall"); d.poly([[50, 38], [58, 33], [58, 50], [50, 55]], "wall2");
    for (let i = 0; i < 4; i++) d.poly([[4 + i * 11.5, 38], [4 + i * 11.5, 28], [15.5 + i * 11.5, 38]], i % 2 ? "roof" : "roof2");
    d.windows(6, 42, 42, 9, 6, 1, "glass2");
    d.rect(50, 14, 5, 22, "stone2"); d.rect(50, 14, 5, 2, "red"); d.smoke(52, 13);
    d.rect(10, 46, 6, 9, "accent");
  },
  powerplant(d) {
    d.ground(29, "stone");
    d.poly([[8, 56], [12, 40], [10, 22], [30, 22], [28, 40], [32, 56]], "metal"); d.ell(20, 22, 10, 3, "metal2");
    d.box(34, 40, 22, 15, 5, "wall", "wall2"); d.windows(35, 43, 20, 8, 4, 1, "glass2");
    d.rect(48, 10, 5, 30, "stone2"); d.rect(48, 13, 5, 2, "red"); d.rect(48, 18, 5, 2, "light");
    d.smoke(17, 17); d.smoke(50, 8);
  },
  hydro(d) {
    d.poly([[2, 40], [62, 40], [62, 58], [2, 58]], "water");
    d.poly([[4, 34], [60, 34], [56, 48], [8, 48]], "stone"); d.rect(8, 48, 48, 4, "stone2");
    for (const x of [16, 28, 40]) d.rect(x, 48, 6, 8, "water");
    d.box(22, 22, 20, 12, 5, "wall", "wall2"); d.gable(22, 22, 20, 5, 6);
  },
  solar(d) {
    d.ground(30, "green");
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { const x = 6 + c * 18 - r * 3, y = 32 + r * 9; d.poly([[x, y + 6], [x + 4, y], [x + 18, y], [x + 14, y + 6]], "glass2"); d.line([[x + 7, y + 3], [x + 15, y + 3]], "light", .4); }
    d.ell(54, 12, 6, 6, "gold");
  },
  wind(d) {
    d.ground(12, "green");
    d.poly([[30.5, 57], [33.5, 57], [32.6, 20], [31.4, 20]], "light");
    d.rect(29, 17, 7, 4, "light");
    for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + k * 2 * Math.PI / 3 + .3, x = 30 + Math.cos(a) * 18, y = 19 + Math.sin(a) * 18, nx = Math.cos(a + 1.57) * 1.8, ny = Math.sin(a + 1.57) * 1.8; d.poly([[30 + nx, 19 + ny], [x, y], [30 - nx, 19 - ny]], "light"); }
    d.ell(30, 19, 2, 2, "metal2");
  },
  quarry(d) {
    d.poly([[2, 58], [8, 30], [56, 30], [62, 58]], "stone");
    for (let i = 0; i < 4; i++) { const y = 34 + i * 6; d.poly([[10 + i * 4, y], [54 - i * 4, y], [52 - i * 4, y + 4], [12 + i * 4, y + 4]], i % 2 ? "stone2" : "wall2"); }
    d.box(40, 48, 10, 5, 3, "gold", "accent"); d.ell(42, 54, 1.6, 1.6, "dark"); d.ell(49, 54, 1.6, 1.6, "dark");
    d.tree(6, 32, 3.5); d.tree(58, 32, 3.5);
  },
  spring(d) {
    d.ground(26, "stone");
    d.ell(32, 50, 20, 6, "stone2"); d.ell(32, 48, 18, 5, "water");
    d.rect(29, 30, 6, 18, "stone"); d.ell(32, 30, 7, 2.5, "stone");
    d.line([[32, 30], [30, 22], [26, 30], [22, 44]], "water", 1.4); d.line([[32, 30], [34, 22], [38, 30], [42, 44]], "water", 1.4);
  },
  vineyard(d) {
    d.poly([[2, 58], [10, 30], [54, 22], [62, 58]], "green");
    for (let i = 0; i < 6; i++) d.line([[6 + i * 4, 56], [14 + i * 8, 28 - i * 1.2]], "green2", 1.4);
    d.box(42, 28, 12, 10, 4, "wall", "wall2"); d.gable(42, 28, 12, 4, 6);
    for (const [x, y] of [[24, 48], [27, 48], [25.5, 51], [28.5, 51], [27, 54], [25.5, 45]]) d.ell(x, y, 2, 2, "accent");
  },
  orchard(d) {
    d.ground(28, "green");
    for (const [x, y, r] of [[14, 52, 7], [32, 46, 8], [50, 53, 7]]) { d.line([[x, y + 4], [x, y - 2]], "wood", 1.8); d.ell(x, y - 7, r, r * .85, "tree"); for (let k = 0; k < 3; k++) d.ell(x - 3 + k * 3, y - 8 + (k % 2) * 3, 1.3, 1.3, "red"); }
  },
  biogas(d) {
    d.ground(28, "green");
    d.cyl(20, 40, 12, 14, "metal", "metal2"); d.dome(20, 40, 12, 9, "accent");
    d.cyl(44, 44, 10, 10, "metal", "metal2"); d.dome(44, 44, 10, 7, "accent");
    d.line([[30, 50], [36, 50]], "metal2", 1.6);
  },
  battery(d) {
    d.ground(28, "stone");
    d.box(6, 40, 22, 14, 6, "light", "wall"); d.box(32, 40, 22, 14, 6, "light", "wall");
    d.poly([[19, 42], [14, 49], [18, 49], [15, 54], [22, 46], [18, 46]], "gold");
    d.poly([[45, 42], [40, 49], [44, 49], [41, 54], [48, 46], [44, 46]], "gold");
  },
  incubator(d) {
    d.ground(26, "green");
    d.box(12, 28, 30, 27, 9, "glass", "glass2", "metal");
    d.ell(27, 40, 6, 6, "gold"); d.rect(25, 46, 4, 3, "metal2");
    for (const a of [0, 1, 2, 3, 4]) { const ang = Math.PI + a * Math.PI / 4; d.line([[27 + Math.cos(ang) * 8, 40 + Math.sin(ang) * 8], [27 + Math.cos(ang) * 11, 40 + Math.sin(ang) * 11]], "gold", 1); }
  },
  office(d) {
    d.ground(26, "stone");
    d.box(10, 28, 34, 27, 7, "wall", "wall2"); d.windows(11, 31, 32, 21, 4, 4);
    d.rect(10, 24, 34, 4, "accent");
    d.tree(54, 56, 4);
  },
  maker(d) {
    d.ground(26, "stone");
    d.box(8, 34, 30, 21, 7, "wall", "wall2"); d.gable(8, 34, 30, 7, 9, "slate", "slate2");
    d.rect(14, 42, 12, 13, "metal2");
    const cx = 48, cy = 26; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; d.rect(cx + Math.cos(a) * 8 - 2, cy + Math.sin(a) * 8 - 2, 4, 4, "accent"); }
    d.ell(cx, cy, 7, 7, "accent"); d.ell(cx, cy, 3, 3, "light");
  },
  barracks(d, o) {
    d.ground(29, "green2");
    d.box(4, 42, 26, 12, 6, "stone", "stone2"); d.gable(4, 42, 26, 6, 6, "slate", "slate2");
    d.box(32, 40, 22, 14, 6, "stone", "stone2"); d.gable(32, 40, 22, 6, 6, "slate", "slate2");
    d.windows(5, 45, 24, 6, 5, 1); d.windows(33, 44, 20, 6, 4, 1);
    d.flag(40, 26, { us: ["#b22234", "#ffffff", "#3c3b6e"], de: ["#1a1a1a", "#dd0000", "#ffce00"] }[o?.flag] ?? ["#8f9499", "#b9bdc1", "#8f9499"]);
  },
  aerospace(d) {
    d.ground(26, "stone");
    d.box(6, 38, 26, 17, 6, "light", "wall", "light"); d.rect(8, 42, 22, 3, "glass2"); d.rect(8, 48, 22, 3, "glass2");
    d.poly([[44, 52], [44, 22], [47, 12], [50, 22], [50, 52]], "light");
    d.poly([[47, 12], [50, 22], [50, 52], [47, 52]], "wall", true);
    d.poly([[44, 44], [39, 54], [44, 52]], "accent"); d.poly([[50, 44], [55, 54], [50, 52]], "accent");
    d.ell(47, 28, 1.8, 1.8, "glass2"); d.rect(44, 36, 6, 2, "red");
    d.line([[16, 38], [16, 28]], "metal2", 1); d.ell(16, 26, 6, 4, "metal", Math.PI * .1, Math.PI * 1.1);
  },
  datacenter(d) {
    d.ground(28, "stone");
    d.box(8, 26, 40, 29, 9, "slate2", "slate", "metal");
    for (let i = 0; i < 4; i++) { d.rect(11 + i * 9, 30, 7, 22, "dark"); for (let k = 0; k < 6; k++) d.rect(12.5 + i * 9, 32 + k * 3.4, 4, 1.4, k % 2 ? "glass" : "accent"); }
    d.line([[52, 22], [56, 14], [60, 22]], "metal2", 1);
  },
  champion(d) {
    d.ground(28, "stone");
    d.rect(4, 38, 40, 17, "wall"); d.poly([[44, 38], [52, 33], [52, 50], [44, 55]], "wall2");
    for (let i = 0; i < 3; i++) d.poly([[4 + i * 13.3, 38], [4 + i * 13.3, 29], [17.3 + i * 13.3, 38]], i % 2 ? "roof" : "roof2");
    d.windows(6, 42, 36, 9, 5, 1, "glass2");
    d.rect(4, 35, 40, 3.5, "gold");
    d.line([[50, 33], [50, 25]], "metal2", 1.4); d.poly([[45, 26], [55, 26], [53, 24], [47, 24]], "gold");
    d.ell(50, 14, 9.5, 9.5, "water");
    d.poly([[43, 11], [47, 7], [52, 9], [51, 13], [47, 16], [44, 15]], "green");
    d.poly([[52, 17], [57, 14], [59, 18], [55, 22], [52, 21]], "green");
    d.star(57, 6, 3.2, "gold");
  },
  airport(d) {
    d.poly([[0, 52], [64, 40], [64, 48], [0, 60]], "slate2");
    d.box(6, 38, 34, 12, 7, "glass", "glass2", "light");
    d.rect(44, 18, 5, 30, "light"); d.box(41, 12, 11, 6, 3, "glass2", "glass", "metal");
    d.poly([[14, 22], [36, 18], [38, 20], [16, 24]], "light"); d.poly([[22, 21], [26, 12], [29, 13], [27, 20]], "light"); d.poly([[16, 23], [13, 16], [15, 16], [19, 22]], "accent");
  },
  port(d) {
    d.poly([[0, 46], [64, 46], [64, 60], [0, 60]], "water");
    d.poly([[8, 46], [12, 54], [44, 54], [48, 46]], "red"); d.rect(14, 38, 10, 8, "accent"); d.rect(25, 40, 10, 6, "gold"); d.rect(36, 41, 8, 5, "metal");
    d.line([[54, 46], [54, 10]], "accent", 2); d.line([[30, 12], [62, 12]], "accent", 2); d.line([[54, 10], [36, 12]], "dark", .6);
    d.line([[38, 12], [38, 30]], "dark", .6); d.rect(35.5, 30, 5, 4, "metal2");
  },
};

// ── Zuordnung Signatur → Motiv ─────────────────────────
const BY_SHORT = {
  "Fernsehturm": "tvtower", "Residenzschloss": "palace", "Neues Schloss": "palace", "Solitude": "palace", "Monrepos": "palace", "Naturkundemuseum": "palace",
  "Altes Schloss": "oldcastle", "Esslinger Burg": "oldcastle", "Burg Teck": "castle", "Hohenneuffen": "castle", "Hohenstaufen": "mountain",
  "Grabkapelle": "chapel", "Stiftskirche": "church", "Limes Welzheim": "fort", "Hauptbahnhof": "station", "Weissenhofsiedlung": "modernist",
  "Mercedes-Benz Museum": "carmuseum", "Porsche Museum": "porschemuseum", "Wilhelma": "zoo", "Blühendes Barock": "garden", "Killesberg": "garden",
  "Cannstatter Wasen": "fair", "MHPArena": "stadium", "Porsche-Arena": "stadium", "Mineralbad Leuze": "spa", "Messe Stuttgart": "expo",
  "MPI Intelligente Systeme": "lab", "MPI Festkörperforschung": "lab", "Fraunhofer IPA": "lab",
  "Bosch": "hq", "Mercedes-Benz": "hq", "Porsche": "hq", "Daimler Truck": "hq", "LBBW": "hq", "W&W": "hq", "Breuninger": "hq", "Vector": "hq",
};
const BY_KIND = { landmark: "palace", museum: "museum", leisure: "garden", natural: "mountain", science: "university", company: "factory" };
const BY_RES = { thermal: "powerplant", hydro: "hydro", solar: "solar", mastr_solar: "solar", quarry: "quarry", mineral: "spring", wine: "vineyard",
  orchard: "orchard", mastr_wind: "wind", mastr_bio: "biogas", mastr_storage: "battery" };
const BY_STARTUP = { incubator: "incubator", innovation: "incubator", coworking: "office", maker: "maker" };

export function motifOf(kind, it) {
  if (kind === "wonder") return BY_SHORT[it.short] || BY_KIND[it.kind] || "museum";
  if (kind === "resource") return BY_RES[it.type] || "factory";
  if (kind === "startup") return BY_STARTUP[it.kind] || "office";
  if (kind === "site") return ART[it.sprite] ? it.sprite : "museum";   // Orte aus Erweiterungen
  if (kind === "airport") return "airport";
  if (kind === "champion") return "champion";
  if (kind === "institute") return it.kind === "dlr" ? "aerospace" : it.kind === "hpc" ? "datacenter" : /WINSENT/.test(it.short) ? "wind" : it.kind === "industry" ? "hq" : "lab";
  if (kind === "port") return "port";
  return "museum";
}

// ── Rendern mit Zwischenspeicher ───────────────────────
const cache = new Map();
export function sprite(motif, style, size, accent = "#e8b923", opts) {
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  const px = Math.round(size), key = `${motif}|${style}|${px}|${accent}|${dpr}|${opts?.flag ?? ""}`;
  let c = cache.get(key);
  if (c) return c;
  const pad = style === "scifi" ? 6 : 2, full = Math.ceil((px + pad * 2) * dpr);
  c = document.createElement("canvas"); c.width = c.height = full;
  const ctx = c.getContext("2d");
  const s = px / 64 * dpr;
  ctx.setTransform(s, 0, 0, s, pad * dpr, pad * dpr);
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  const draw = ART[motif] || ART.museum;
  if (style === "scifi") {
    ctx.shadowColor = accent; ctx.shadowBlur = 6 * dpr;
    draw(pen(ctx, style, accent, 64 / px), opts);
    ctx.shadowBlur = 0;
  } else draw(pen(ctx, style, accent, 64 / px), opts);
  c.pad = pad; c.size = px;
  if (cache.size > 600) cache.clear();
  cache.set(key, c);
  return c;
}

// Zeichnet ein Sprite so, dass (x, y) der Bodenpunkt ist (Bildschirmkoordinaten)
export function drawSprite(ctx, img, x, y) {
  const s = img.size, p = img.pad;
  ctx.drawImage(img, x - s / 2 - p, y - s * (58 / 64) - p, s + p * 2, s + p * 2);
}

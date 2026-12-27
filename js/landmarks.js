// The famous places, built piece by piece to match photographs of the real ones. Every front faces +z and stands on y = 0.
import * as THREE from 'three';
import { ball, box, join, rod, tube } from './models.js';
import { weathered } from './textures.js';
import { BRIDGE, GATE } from './world.js';

// A hipped roof whose corners sweep upwards, as on temples and communal houses.
function sweptRoof(w, d, h, colour = '#8f4a34') {
  const g = new THREE.PlaneGeometry(2, 2, 12, 12).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i), v = p.getZ(i), edge = Math.max(Math.abs(u), Math.abs(v));
    p.setXYZ(i, (u * w) / 2, h * (1 - edge) ** 1.3 + 0.16 * h + 0.45 * h * (u * v) ** 6, (v * d) / 2);
  }
  g.computeVertexNormals();
  const under = g.clone().index.array.slice().reverse(); // the same surface seen from below
  const both = new THREE.BufferGeometry().setAttribute('position', p.clone());
  both.setIndex([...g.index.array, ...under]);
  const flat = both.toNonIndexed();
  flat.computeVertexNormals();
  flat.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: flat.attributes.position.count }, () => new THREE.Color(colour).toArray()).flat(), 3));
  return flat;
}
const arch = (w, h, d) => {
  const s = new THREE.Shape().moveTo(-w / 2, 0).lineTo(w / 2, 0).lineTo(w / 2, h - w / 2).absarc(0, h - w / 2, w / 2, 0, Math.PI, false);
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -d / 2);
};

const V = (x, y) => new THREE.Vector2(x, y), HALF = Math.PI / 2;
// The outline of an opening: `w` wide, `h` high to its top, standing at (x, y). Kinds: 'pointed' as in a church, 'round', 'flat'.
function opening(kind, x, y, w, h) {
  const r = w / 2, p = new THREE.Path().moveTo(x - r, y).lineTo(x + r, y);
  if (kind === 'flat') p.lineTo(x + r, y + h).lineTo(x - r, y + h);
  else if (kind === 'round') p.lineTo(x + r, y + h - r).absarc(x, y + h - r, r, 0, Math.PI, false);
  else { const up = y + h - w * 0.866; p.lineTo(x + r, up).absarc(x - r, up, w, 0, Math.PI / 3, false).absarc(x + r, up, w, (Math.PI * 2) / 3, Math.PI, false); }
  return p;
}
const circle = (x, y, r) => new THREE.Path().absarc(x, y, r, 0, Math.PI * 2, false);
// A wall with real holes in it. `outline` is a list of points, the front is at z = 0 and the wall goes `d` back.
function pierced(outline, holes, d) {
  const s = new THREE.Shape(outline.map(([x, y]) => V(x, y)));
  s.holes = holes;
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 9 }).translate(0, 0, -d);
}
const slab = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
// A raised rim round an opening.
function rim(kind, x, y, w, h, t, d) {
  const s = new THREE.Shape(opening(kind, x, y - 0.001, w + t * 2, h + t).getPoints(9));
  s.holes = [opening(kind, x, y, w, h)];
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 9 });
}
// Turn a group of parts about the upright axis and move it, so one wall can serve all four sides.
function turned(parts, angle, [x, y, z] = [0, 0, 0]) {
  return [[join(parts).rotateY(angle).translate(x, y, z), '#fff']];
}
// Balusters between two points, with a rail above and below.
function balustrade(x0, x1, y, z, h, colour, step = 0.42) {
  const parts = [[box(x1 - x0, 0.14, 0.3), colour, [(x0 + x1) / 2, y + h - 0.07, z]], [box(x1 - x0, 0.14, 0.3), colour, [(x0 + x1) / 2, y + 0.07, z]]];
  for (let x = x0 + step / 2; x < x1; x += step) parts.push([new THREE.CylinderGeometry(0.06, 0.1, h - 0.26, 5), colour, [x, y + h / 2, z]]);
  return parts;
}
// A roof of clay tiles with its ridge along x: rows of round tiles, a plastered ridge and curled ends.
function tiled(w, d, h, colour = '#8a4b35', ends = true) {
  const parts = [], slope = Math.atan2(h, d / 2), long = Math.hypot(h, d / 2), ridge = '#a39c8d';
  for (const s of [-1, 1]) {
    parts.push([box(w, 0.12, long), colour, [0, h / 2, (s * d) / 4], [s * slope, 0, 0]]);
    for (let x = -w / 2 + 0.15; x < w / 2; x += 0.34) parts.push([new THREE.CylinderGeometry(0.085, 0.085, long + 0.06, 5, 1, true).rotateX(HALF), x % 0.68 > 0.3 ? '#7c4030' : '#935440', [x, h / 2 + 0.08, (s * d) / 4], [s * slope, 0, 0]]);
    if (ends) parts.push([box(0.34, 0.26, long), ridge, [(w / 2 - 0.1) * 1, h / 2 + 0.12, (s * d) / 4], [s * slope, 0, 0]], [box(0.34, 0.26, long), ridge, [-(w / 2 - 0.1), h / 2 + 0.12, (s * d) / 4], [s * slope, 0, 0]]);
  }
  parts.push([box(w, 0.42, 0.34), ridge, [0, h + 0.2, 0]]);
  if (ends) for (const s of [-1, 1]) parts.push([new THREE.TorusGeometry(0.28, 0.12, 5, 12, 4.4), '#8c877b', [s * (w / 2 - 0.35), h + 0.55, 0], [0, s > 0 ? 0 : Math.PI, -0.6]]);
  return parts;
}
// The pearl in flames that sits on the middle of a temple roof.
const pearl = (y, z = 0, s = 1) => [[ball(0.3 * s, 10), '#a8a08e', [0, y + 0.35 * s, z]], ...[-2, -1, 0, 1, 2].map((i) => [new THREE.ConeGeometry(0.11 * s, 0.75 * s, 5), '#8c877b', [i * 0.2 * s, y + (0.95 - Math.abs(i) * 0.16) * s, z], [0, 0, -i * 0.32]])];

// Tháp Rùa: three storeys, each smaller, all pointed arches below and one round window on top. 6.3 by 4.5 metres at the foot.
function turtleTower() {
  const wall = '#bdb298', trim = '#a39a82', dark = '#25251f', parts = [[box(6.4, 0.5, 8.2), '#8f8b7c', [0, 0.15, 0]], [box(5.4, 0.35, 7.2), trim, [0, 0.55, 0]]];
  const storey = (w, d, y, h, long, short, aw) => {
    parts.push([box(w - 0.9, h, d - 0.9), dark, [0, y + h / 2, 0]]);
    for (const [len, off, n, angle] of [[d, w / 2, long, HALF], [d, w / 2, long, -HALF], [w, d / 2, short, 0], [w, d / 2, short, Math.PI]]) {
      const at = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * (len / (n + 0.12))), face = [[pierced(slab(-len / 2, len / 2, 0, h), at.map((x) => opening('pointed', x, 0.12, aw, h * 0.76)), 0.4), wall]];
      for (const x of at) face.push([rim('pointed', x, 0.12, aw, h * 0.76, 0.12, 0.07), trim]);
      parts.push(...turned(face, angle, [Math.sin(angle) * off, y, Math.cos(angle) * off]));
    }
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) parts.push([box(0.42, h, 0.42), trim, [(sx * (w - 0.3)) / 2, y + h / 2, (sz * (d - 0.3)) / 2]], [new THREE.ConeGeometry(0.17, 0.7, 5), trim, [(sx * (w + 0.35)) / 2, y + h + 0.5, (sz * (d + 0.35)) / 2], [sz * 0.3, 0, -sx * 0.3]]);
    parts.push([box(w + 0.5, 0.16, d + 0.5), trim, [0, y + h, 0]], [box(w + 0.8, 0.14, d + 0.8), wall, [0, y + h + 0.15, 0]], [box(w + 0.1, 0.24, d + 0.1), trim, [0, y + h + 0.32, 0]]);
  };
  storey(4.5, 6.3, 0.7, 2.55, 3, 2, 1.05); storey(3.6, 4.9, 3.55, 2.05, 3, 2, 0.82);
  parts.push([box(1.6, 1.9, 2.1), dark, [0, 6.9, 0]]);
  for (const [len, off, angle, hole] of [[2.9, 1.2, HALF, circle(0, 1, 0.45)], [2.9, 1.2, -HALF, circle(0, 1, 0.45)], [2.4, 1.45, 0, opening('pointed', 0, 0.1, 0.8, 1.45)], [2.4, 1.45, Math.PI, opening('pointed', 0, 0.1, 0.8, 1.45)]])
    parts.push(...turned([[pierced(slab(-len / 2, len / 2, 0, 1.9), [hole], 0.35), wall], ...(off < 1.3 ? [[new THREE.TorusGeometry(0.52, 0.07, 5, 20), trim, [0, 1, 0.04]]] : [])], angle, [Math.sin(angle) * off, 5.95, Math.cos(angle) * off]));
  parts.push([sweptRoof(4, 4.6, 1.15, '#8b8672'), '#fff', [0, 7.8, 0]], [box(0.5, 0.45, 1.6), trim, [0, 9.15, 0]], [ball(0.24, 8), trim, [0, 9.6, 0]]);
  for (const s of [-1, 1]) parts.push([new THREE.ConeGeometry(0.16, 0.8, 5), trim, [0, 9.5, s * 0.75], [s * 0.6, 0, 0]]);
  return join(parts);
}

// Cầu Thê Húc: red posts, crossed rails and legs that lean outwards. Runs along z from the shore at z = 0.
function redBridge(length) {
  const red = '#c4241a', deep = '#9d1a14', parts = [], n = 20, y = (t) => Math.sin(Math.PI * t) * 1.5;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, z0 = t0 * length, z1 = t1 * length, y0 = y(t0), y1 = y(t1), slope = -Math.atan2(y1 - y0, z1 - z0), mid = [(y0 + y1) / 2, (z0 + z1) / 2], long = (z1 - z0) * 1.02;
    for (let k = 0; k < 8; k++) parts.push([box(3.5, 0.1, long / 8 - 0.02), ['#a59a86', '#978b77', '#b0a591'][(i * 3 + k * 2) % 3], [0, y0 + ((y1 - y0) * (k + 0.5)) / 8 - 0.05, z0 + ((z1 - z0) * (k + 0.5)) / 8], [slope, 0, 0]]);
    for (const s of [-1.78, 1.78]) {
      const o = Math.sign(s);
      parts.push([box(0.2, 0.42, long), red, [s + o * 0.06, mid[0] - 0.26, mid[1]], [slope, 0, 0]]);
      for (const [h, r] of [[0.16, 0.05], [0.72, 0.045], [1.02, 0.062]]) parts.push(rod([s, y0 + h, z0], [s, y1 + h, z1], r, red, 6));
      parts.push(rod([s, y0 + 0.16, z0], [s, y1 + 0.72, z1], 0.035, red, 5), rod([s, y0 + 0.72, z0], [s, y1 + 0.16, z1], 0.035, red, 5));
      parts.push([box(0.15, 1.35, 0.15), red, [s, y0 + 0.5, z0]], [box(0.2, 0.07, 0.2), deep, [s, y0 + 1.18, z0]], [new THREE.SphereGeometry(0.105, 8, 6).scale(1, 1.25, 1), red, [s, y0 + 1.31, z0]]);
      if (i) parts.push(rod([s * 0.78, y0 - 0.35, z0], [s * 1.12, -1.2, z0], 0.15, red, 9), rod([s * 0.35, y0 - 0.35, z0], [s * 0.42, -1.2, z0], 0.13, deep, 8));
      if (i === 9) for (const k of [0, 1, 2]) parts.push([box(0.03, 0.26, 0.24), '#f0c23c', [s + o * 0.18, y(0.475) - 0.26, z0 + 0.6 + k * 0.6]]); // its name in gold
    }
    if (i) parts.push([box(4.3, 0.26, 0.26), deep, [0, y0 - 0.48, z0]]);
  }
  return join(parts);
}

// Đắc Nguyệt Lâu: the gate where the bridge meets the island, with a round moon window upstairs.
function moonGate() {
  const stone = '#a8a294', dark = '#5d594f', blue = '#5f9fc4', parts = [];
  parts.push([pierced(slab(-2.9, 2.9, 0, 3.6), [opening('round', 0, 0, 2.7, 3)], 1.5), stone, [0, 0, 0.75]], [box(6.2, 0.22, 1.9), dark, [0, 3.7, 0]]);
  for (const f of [0, Math.PI]) {
    parts.push(...turned([[rim('round', 0, 0, 2.7, 3, 0.16, 0.08), dark, [0, 0, 0.75]], ...[-2.35, 2.35].flatMap((x) => [[box(0.75, 3.3, 0.2), '#c9c3b2', [x, 1.75, 0.8]], [box(0.45, 2.7, 0.05), '#a32a20', [x, 1.75, 0.92]]]),
      [pierced(slab(-1.8, 1.8, 0, 2.3), [circle(0, 1.15, 0.62)], 0.3), blue, [0, 3.8, 0.75]], [new THREE.TorusGeometry(0.66, 0.08, 6, 24), '#f0ead6', [0, 4.95, 0.78]], ...[-1.35, 1.35].map((x) => [box(0.4, 1.9, 0.06), '#e9e3cf', [x, 4.95, 0.78]])], f));
  }
  for (const s of [-1, 1]) parts.push([box(0.3, 2.3, 1.5), stone, [1.8 * s, 4.95, 0]], [box(0.9, 4.6, 0.9), stone, [3.6 * s, 2.3, 0]], [box(1.15, 0.2, 1.15), dark, [3.6 * s, 4.6, 0]], [new THREE.SphereGeometry(0.42, 9, 7).scale(1, 1.35, 1), '#a4392c', [3.6 * s, 5.2, 0]]);
  parts.push([sweptRoof(5.4, 3.2, 0.7, '#7d4a38'), '#fff', [0, 6.05, 0]], [box(3, 0.7, 1.1), stone, [0, 6.8, 0]], [sweptRoof(4.4, 2.5, 0.95, '#7d4a38'), '#fff', [0, 7.1, 0]], [box(2, 0.25, 0.25), dark, [0, 8.25, 0]], ...pearl(8.2, 0, 0.7));
  return join(parts);
}

// Red wooden folding doors between red columns, as on the front of a temple.
function doors(w, h, bays) {
  const parts = [[box(w, h, 0.12), '#5a1712', [0, h / 2, -0.6]]], wide = w / bays;
  for (let i = 0; i <= bays; i++) { const x = -w / 2 + i * wide; parts.push([tube(0.17, 0.19, h, 12), '#9c2219', [x, h / 2, 0]], [tube(0.27, 0.3, 0.2, 12), '#b5ae9e', [x, 0.1, 0]]); }
  for (let i = 0; i < bays; i++) for (let k = 0; k < 4; k++) {
    const x = -w / 2 + (i + (k + 0.5) / 4) * wide, open = Math.abs(i - (bays - 1) / 2) < 1 && (k === 1 || k === 2);
    if (open) { parts.push([box(wide / 4, h * 0.8, 0.05), '#120b08', [x, h * 0.42, -0.5]]); continue; }
    parts.push([box(wide / 4 - 0.05, h * 0.8, 0.08), '#8e1f17', [x, h * 0.42, -0.48]], [box(wide / 4 - 0.22, h * 0.26, 0.1), '#6d1611', [x, h * 0.2, -0.46]]);
    for (let j = 0; j < 4; j++) parts.push([box(0.035, h * 0.36, 0.1), '#c98f35', [x - 0.15 + j * 0.1, h * 0.6, -0.45]]);
  }
  parts.push([box(w + 0.3, 0.32, 0.34), '#8e1f17', [0, h, 0]], [box(w, 0.36, 0.14), '#b98a2f', [0, h * 0.89, -0.45]]);
  return parts;
}
// Đền Ngọc Sơn: three halls behind each other, the front one with a double roof.
function temple() {
  const parts = [[box(17.4, 0.6, 21), '#8f887b', [0, 0.3, -7]], [box(9, 0.4, 1.2), '#9d9687', [0, 0.2, 3.9]], [box(9, 0.2, 2.2), '#a59e8f', [0, 0.1, 4.2]], ...doors(14.5, 3.1, 5).map(([g, c, at = [0, 0, 0], r]) => [g, c, [at[0], at[1] + 0.6, at[2] + 2.6], r])];
  for (const s of [-1, 1]) parts.push([box(0.45, 4.7, 7), '#cfc8b6', [s * 7.6, 2.9, -0.6]], [box(0.9, 4.6, 0.9), '#d8d2c1', [s * 8.2, 2.9, 2.9]], [box(0.5, 3.4, 0.06), '#24221e', [s * 8.2, 3, 3.38]], [new THREE.ConeGeometry(0.5, 1, 4), '#a39c8d', [s * 8.2, 5.7, 2.9]]);
  parts.push([box(15, 3.6, 0.3), '#cfae66', [0, 2.4, -4]], ...[[16.8, 3.3, 3.8, 2.4, 1.2]].flatMap(([w, d, y, z, h]) => [[box(w, 0.12, d), '#8a4b35', [0, y + h / 2, z], [0.36, 0, 0]], ...Array.from({ length: 48 }, (_, i) => [new THREE.CylinderGeometry(0.085, 0.085, d, 5, 1, true).rotateX(HALF), i % 2 ? '#7c4030' : '#935440', [-w / 2 + 0.3 + i * 0.345, y + h / 2 + 0.09, z], [0.36, 0, 0]])]));
  parts.push([box(14.4, 1.1, 0.3), '#7e1d16', [0, 5.35, 0.9]], ...[-5.4, -1.8, 1.8, 5.4].map((x) => [box(3.1, 0.75, 0.08), '#2f6b4f', [x, 5.35, 1.08]]), ...[-5.4, -1.8, 1.8, 5.4].flatMap((x) => [-1, 0, 1].map((k) => [new THREE.TorusGeometry(0.22, 0.05, 4, 10), '#d8b25a', [x + k * 0.9, 5.35, 1.13]])));
  for (const [z, w, d, y, h] of [[-0.9, 16.2, 5.6, 5.7, 2.3], [-7.4, 14.6, 7, 4.2, 2.6], [-14, 14.6, 7, 4.2, 2.6]]) parts.push(...tiled(w, d, h).map(([g, c, at, r]) => [g, c, [at[0], at[1] + y, at[2] + z], r]));
  parts.push(...pearl(8.3, -0.9), [box(13.8, 4, 13), '#cfae66', [0, 2.5, -10.8]]);
  for (const z of [-7.4, -14]) for (const s of [-1, 1]) parts.push([new THREE.ExtrudeGeometry(new THREE.Shape([V(-3.4, 0), V(3.4, 0), V(0, 2.5)]), { depth: 0.3, bevelEnabled: false }).rotateY(HALF), '#cfc8b6', [s * 7 - 0.15, 4.3, z]]);
  // the great bronze burner in the yard
  parts.push([tube(0.75, 0.5, 0.8, 16), '#8a6a2c', [0, 1.35, 6]], [new THREE.TorusGeometry(0.76, 0.07, 6, 20).rotateX(HALF), '#a88338', [0, 1.75, 6]], ...[0, 2.1, 4.2].map((a) => rod([Math.cos(a) * 0.45, 1, 6 + Math.sin(a) * 0.45], [Math.cos(a) * 0.62, 0.3, 6 + Math.sin(a) * 0.62], 0.09, '#8a6a2c')), ...[-0.2, 0, 0.2].map((x) => rod([x, 1.7, 6], [x * 1.8, 2.7, 6], 0.03, '#c0392b')));
  return join(parts);
}
// Đình Trấn Ba: an open pavilion at the water's edge, eight columns under a double roof.
function pavilion() {
  const parts = [[box(9, 0.7, 9), '#a39c8d', [0, 0.35, 0]]], r = 3.1;
  for (const [x, z] of [[r, r], [r, -r], [-r, r], [-r, -r]]) parts.push([tube(0.26, 0.28, 3.6, 10), '#b9b2a1', [x, 2.5, z]]);
  for (const [x, z] of [[1.6, 1.6], [1.6, -1.6], [-1.6, 1.6], [-1.6, -1.6]]) parts.push([tube(0.17, 0.18, 5, 10), '#8e2219', [x, 3.2, z]]);
  parts.push([box(6.8, 0.35, 6.8), '#7e1d16', [0, 4.35, 0]], [sweptRoof(9, 9, 1.3, '#84493a'), '#fff', [0, 4.45, 0]], [box(3.9, 1, 3.9), '#8e2219', [0, 5.9, 0]], [sweptRoof(5.8, 5.8, 1.6, '#84493a'), '#fff', [0, 6.3, 0]], ...pearl(8.1, 0, 0.8));
  for (const a of [0, HALF, Math.PI, -HALF]) parts.push(...turned([...balustrade(-4.4, -1.1, 0.7, 4.35, 0.85, '#cfc9ba'), ...balustrade(1.1, 4.4, 0.7, 4.35, 0.85, '#cfc9ba')], a));
  return join(parts);
}
// Tháp Bút: a stone tower like a writing brush, on a mound of rocks.
function penTower() {
  const stone = '#9b968a', parts = [];
  for (let i = 0; i < 46; i++) { const a = i * 2.4, r = 4.9 * Math.sqrt((i + 0.5) / 46), s = 0.8 + ((i * 7) % 5) * 0.16; parts.push([new THREE.DodecahedronGeometry(s, 0), ['#7b7668', '#8d8878', '#6d6a5b'][i % 3], [Math.cos(a) * r, 2.9 * (1 - (r / 5.4) ** 2), Math.sin(a) * r], [i, i * 2, 0]]); }
  for (let k = 0, y = 2.9; k < 5; k++) {
    const w = 1.75 - k * 0.2, h = 2.3 - k * 0.18;
    parts.push([box(w, h, w), stone, [0, y + h / 2, 0]], [box(w + 0.4, 0.16, w + 0.4), '#857f71', [0, y + h, 0]], [box(w + 0.62, 0.1, w + 0.62), stone, [0, y + h + 0.12, 0]]);
    for (const a of [0, HALF, Math.PI, -HALF]) parts.push([box(w * 0.42, h * 0.72, 0.05), k > 1 ? '#a8362a' : '#6f6a5e', [Math.sin(a) * (w / 2 + 0.01), y + h * 0.48, Math.cos(a) * (w / 2 + 0.01)], [0, a, 0]]);
    y += h + 0.15;
    if (k === 4) parts.push([tube(0.42, 0.3, 0.5, 10), stone, [0, y + 0.25, 0]], [new THREE.LatheGeometry([V(0, 0), V(0.34, 0.1), V(0.42, 0.5), V(0.3, 1), V(0.1, 1.6), V(0, 1.95)], 12), '#8d8778', [0, y + 0.45, 0]]);
  }
  return join(parts);
}
// Tháp Hòa Phong: all that is left of a pagoda, brick with an arch on every side.
function hoaPhong() {
  const parts = [], wall = '#b7ab93', trim = '#8f866f';
  for (const [w, y, h, hole] of [[4.4, 0, 3.6, opening('round', 0, 0, 2, 2.9)], [3.3, 3.9, 2.4, circle(0, 1.2, 0.6)], [2.3, 6.6, 1.8, circle(0, 0.9, 0.42)]]) {
    if (y) parts.push([box(w - 0.6, h, w - 0.6), '#2b2a25', [0, y + h / 2, 0]]);
    for (const a of [0, HALF, Math.PI, -HALF]) parts.push(...turned([[pierced(slab(-w / 2, w / 2, 0, h), [hole], 0.35), wall], ...(y ? [] : [[rim('round', 0, 0, 2, 2.9, 0.16, 0.08), trim]]), ...[-1, 1].map((s) => [box(0.34, h, 0.12), trim, [s * (w / 2 - 0.17), h / 2, 0.03]])], a, [(Math.sin(a) * w) / 2, y, (Math.cos(a) * w) / 2]));
    parts.push([box(w + 0.5, 0.2, w + 0.5), trim, [0, y + h, 0]], [box(w + 0.8, 0.12, w + 0.8), wall, [0, y + h + 0.16, 0]]);
  }
  parts.push([sweptRoof(3.2, 3.2, 1.2, '#7d776a'), '#fff', [0, 8.55, 0]], [ball(0.25), trim, [0, 10, 0]]);
  return join(parts);
}
// Đền Bạch Mã: a low hall open to the street, clay roof, red columns, lanterns and a red fence. 16 metres wide.
function whiteHorse() {
  const parts = [[box(16, 0.45, 9), '#97907f', [0, 0.22, -4.6]], ...doors(9.6, 3.2, 3).map(([g, c, at = [0, 0, 0], r]) => [g, c, [at[0], at[1] + 0.45, at[2] - 1.4], r])];
  parts.push(...tiled(11.4, 8.4, 2.9).map(([g, c, at, r]) => [g, c, [at[0], at[1] + 3.75, at[2] - 4], r]), ...pearl(7.2, -4), ...tiled(11, 9, 3).map(([g, c, at, r]) => [g, c, [at[0], at[1] + 4.4, at[2] - 13], r]), ...tiled(11, 9, 3).map(([g, c, at, r]) => [g, c, [at[0], at[1] + 4.4, at[2] - 23], r]));
  for (const s of [-1, 1]) { // grey stone side walls with a small gate and a pierced panel
    parts.push([new THREE.ExtrudeGeometry(new THREE.Shape([V(-4.1, 0), V(4.1, 0), V(0, 2.75)]), { depth: 0.3, bevelEnabled: false }).rotateY(HALF), '#b9b2a1', [s * 5.45 - 0.15, 3.7, -4]]);
    parts.push([pierced([[-1.5, 0], [1.5, 0], [1.5, 4.6], [0, 5.5], [-1.5, 4.6]], [opening('round', 0, 0, 1.15, 2.2)], 0.5), '#8f8b80', [s * 6.4, 0, 0.1]], [rim('round', 0, 0, 1.15, 2.2, 0.14, 0.08), '#b8b1a0', [s * 6.4, 0, 0.1]], [box(1.15, 2.2, 0.1), '#7e1d16', [s * 6.4, 1.1, -0.25]], [box(1.7, 0.9, 0.08), '#c9c2b0', [s * 6.4, 3.55, 0.13]], [box(1.2, 0.35, 0.1), '#a32a20', [s * 6.4, 2.72, 0.13]]);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) parts.push([box(0.16, 0.16, 0.1), '#55524a', [s * 6.4 - 0.65 + i * 0.26, 3.28 + j * 0.27, 0.16]]);
    parts.push([box(0.7, 5.4, 0.7), '#a29c8d', [s * 7.75, 2.7, 0]], [box(0.95, 0.2, 0.95), '#85806f', [s * 7.75, 5.4, 0]], [ball(0.34), '#a29c8d', [s * 7.75, 5.9, 0]], [box(0.4, 4, 9), '#8f8b80', [s * 5.3, 2, -4.6]]);
  }
  for (let i = 0; i < 7; i++) parts.push([new THREE.SphereGeometry(0.24, 10, 8).scale(1, 1.15, 1), '#cf1f17', [-4.2 + i * 1.4, 3.15, -0.6]], [tube(0.09, 0.09, 0.06), '#e6b63c', [-4.2 + i * 1.4, 3.45, -0.6]], [tube(0.015, 0.05, 0.3, 5), '#e6b63c', [-4.2 + i * 1.4, 2.75, -0.6]]);
  for (let x = -4.8; x < 4.9; x += 0.24) if (Math.abs(x) > 1.1) parts.push([box(0.13, 0.95, 0.05), '#8b2a22', [x, 0.5, 0.5]], [new THREE.ConeGeometry(0.09, 0.14, 4), '#8b2a22', [x, 1.04, 0.5]]);
  for (const s of [-1, 1]) parts.push([box(3.7, 0.08, 0.08), '#7a231c', [s * 2.95, 0.7, 0.45]], [tube(0.32, 0.24, 0.5, 10), '#4f7d95', [s * 1.6, 0.7, -0.4]], [ball(0.5, 8), '#3f6b2c', [s * 1.6, 1.35, -0.4]], ...[0, 1, 2, 3, 4, 5].map((i) => [ball(0.09, 5), '#e79a22', [s * 1.6 + Math.cos(i) * 0.45, 1.4 + Math.sin(i * 2) * 0.3, -0.4 + Math.sin(i) * 0.45]]));
  return join(parts);
}
// The water puppet theatre: red columns, a dark sign, a blue sloping screen and a mosaic of puppets. 28 metres wide.
function puppetFront() {
  const wall = '#d9b98a', parts = [[box(28, 0.3, 4.2), '#a5402f', [0, 0.15, 1.6]], [box(27.6, 4, 0.2), '#241d1a', [0, 2.1, -0.2]], [box(28.2, 1.3, 3), '#23313c', [0, 4.6, 1.2]]];
  for (let i = 0; i < 7; i++) parts.push([tube(0.42, 0.42, 3.9, 16), '#8d2f25', [-12.6 + i * 4.2, 2.1, 2.2]]);
  for (let i = 0; i < 6; i++) parts.push([box(3, 3.3, 0.12), i % 2 ? '#5b2018' : '#d9c79a', [-10.5 + i * 4.2, 1.95, -0.05]], [box(2.6, 2.9, 0.14), i % 2 ? '#2e1410' : '#5a3a26', [-10.5 + i * 4.2, 1.9, -0.03]]);
  parts.push([box(12, 3.4, 0.3), '#33457f', [-7.5, 7, 1.7], [-0.32, 0, 0]], [tube(1.15, 1.15, 0.2, 24), '#c9c6bd', [-11.4, 7.1, 2], [HALF - 0.32, 0, 0]], [tube(0.85, 0.85, 0.24, 24), '#8d2f25', [-11.4, 7.1, 2], [HALF - 0.32, 0, 0]]);
  for (let i = 0; i < 26; i++) for (let j = 0; j < 4; j++) parts.push([box(0.48, 0.42, 0.08), ['#2f7f8d', '#d9a63a', '#b5402f', '#e8dcc0', '#4f8f5a', '#7db0c4'][(i * 5 + j * 3 + ((i * j) % 4)) % 6], [1.1 + i * 0.5, 5.7 + j * 0.44 + Math.sin(i * 0.7) * 0.12, 0.7]]);
  parts.push([box(13.4, 2, 0.6), '#e2cfa6', [7.4, 6.4, 0.34]], [box(28, 0.5, 0.9), '#efe4c6', [0, 14.2, 0.2]]);
  for (const x of [-13.7, -4.6, 4.6, 13.7]) parts.push([box(0.6, 9, 0.4), wall, [x, 9.6, 0.15]]);
  parts.push([box(27.8, 14.4, 3.4), wall, [0, 7.2, -1.95]]); // it stands out from the wall behind
  for (const x of [-11.2, -7, -2.2, 2.2, 7, 11.2]) for (const y of [9.7, 12.2]) parts.push([box(2.5, 1.7, 0.16), '#efe4c6', [x, y, -0.2]], [box(2.2, 1.4, 0.2), '#26333b', [x, y, -0.2]], [box(0.08, 1.4, 0.26), '#efe4c6', [x, y, -0.2]], [box(2.8, 0.14, 0.4), '#efe4c6', [x, y - 0.9, -0.1]]);
  return join(parts);
}

// Ô Quan Chưởng: brick below, grey stone above, a small open pavilion on top. The way through runs along z.
function oldGate() {
  const wall = new THREE.Shape([[-8.7, 0], [8.7, 0], [8.7, 4.7], [-8.7, 4.7]].map((q) => new THREE.Vector2(...q)));
  const opening = (x, w, h) => { const r = w / 2; wall.holes.push(new THREE.Path().moveTo(x - r, 0).lineTo(x + r, 0).lineTo(x + r, h - r).absarc(x, h - r, r, 0, Math.PI, false)); };
  opening(0, 4, 4.1); opening(-5.4, 3, 3.2); opening(5.4, 3, 3.2);
  const bricks = join([[new THREE.ExtrudeGeometry(wall, { depth: 7, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -3.5), '#94674d']]);
  const grey = '#8f8a7f', pale = '#a8a294', parts = [], fence = (x0, x1, y, z) => {
    parts.push([box(x1 - x0, 0.16, 0.36), pale, [(x0 + x1) / 2, y + 0.92, z]], [box(x1 - x0, 0.2, 0.34), grey, [(x0 + x1) / 2, y + 0.1, z]]);
    for (let x = x0 + 0.2; x < x1; x += 0.42) parts.push([box(0.15, 0.7, 0.2), pale, [x, y + 0.5, z]]);
    for (const x of [x0, x1]) parts.push([box(0.45, 1.2, 0.45), grey, [x, y + 0.6, z]]);
  };
  parts.push([box(17.8, 0.3, 7.5), grey, [0, 4.85, 0]], [box(6.6, 1.5, 7.3), grey, [0, 5.6, 0]], [box(7.1, 0.25, 7.7), pale, [0, 6.45, 0]]);
  for (const s of [-1, 1]) {
    fence(-8.6, -3.6, 5, 3.5 * s); fence(3.6, 8.6, 5, 3.5 * s); fence(-3.3, 3.3, 6.55, 3.55 * s);
    parts.push([box(3, 3.2, 0.3), '#3d2a20', [5.4 * s, 1.6, 0]], [box(2.6, 0.8, 0.12), pale, [0, 5.6, 3.68 * s]], [box(2.3, 0.55, 0.14), '#5d574c', [0, 5.6, 3.69 * s]]);
    for (const z of [-1, 1]) parts.push([box(0.8, 2.5, 0.8), grey, [1.5 * s, 7.8, 1.2 * z]]);
    for (const x of [-8.2, -3.9, 3.9, 8.2]) parts.push(rod([x, 6.1, 3.5 * s], [x, 7.9, 3.5 * s], 0.03, '#6b5a40'), [box(0.05, 0.9, 0.55), '#d3201a', [x, 7.35, 3.5 * s + 0.3], [0.12, 0, 0]]);
  }
  parts.push([box(4, 0.45, 3.4), grey, [0, 9.1, 0]], [sweptRoof(5.6, 4.8, 1.3, '#5f5c55'), '#fff', [0, 9.25, 0]]);
  return [bricks, join(parts)];
}

// Nhà thờ Lớn: grey plaster streaked black by a century of rain. Twin towers with three narrow windows on every floor.
function cathedralFront() {
  const stone = '#b9b5aa', trim = '#a7a398', dark = '#23262a', slat = '#3c3f43', parts = [], H = 30.4;
  const floors = [[6.6, 4.2], [12.4, 4], [18.6, 4.2], [24.8, 4.4]]; // the foot and height of each row of three
  const face = (door) => {
    const holes = floors.flatMap(([y, h]) => [-1.5, 0, 1.5].map((x) => opening('pointed', x, y, 0.95, h))), p = [];
    if (door) holes.push(opening('pointed', 0, 0, 2.1, 4.9)); else holes.push(opening('pointed', 0, 1.6, 1, 3.2));
    p.push([pierced(slab(-3.1, 3.1, 0, H), holes, 0.55), stone]);
    for (const [y, h] of floors) {
      for (const x of [-1.5, 0, 1.5]) { p.push([rim('pointed', x, y, 0.95, h, 0.13, 0.1), trim]); for (let k = 0; k < 8; k++) p.push([box(0.95, 0.07, 0.3), slat, [x, y + 0.3 + k * 0.42, -0.35], [0.6, 0, 0]]); }
      p.push([box(5.6, 0.16, 0.24), trim, [0, y - 0.1, 0.08]], [box(6.5, 0.3, 0.36), trim, [0, y + h + 0.72, 0.1]], [box(6.7, 0.12, 0.5), stone, [0, y + h + 0.92, 0.1]]);
    }
    if (door) p.push([rim('pointed', 0, 0, 2.1, 4.9, 0.28, 0.22), trim], [box(2, 3.4, 0.1), '#4a3021', [0, 1.7, -0.4]], [box(0.06, 3.4, 0.14), '#23160f', [0, 1.7, -0.38]], ...[0.7, 1.7, 2.7].map((y) => [box(1.9, 0.07, 0.14), '#2f1e15', [0, y, -0.37]]));
    return p;
  };
  for (const s of [-1, 1]) {
    const cx = 7.1 * s;
    parts.push([box(5.2, H, 5.2), dark, [cx, H / 2, -3.3]]);
    for (const a of [0, HALF, -HALF, Math.PI]) parts.push(...turned(face(a === 0), a, [cx + Math.sin(a) * 3.1, 0, -3.3 + Math.cos(a) * 3.1]));
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { // stepped buttresses with little gables and spikes
      const x = cx + sx * 3.05, z = -3.3 + sz * 3.05;
      for (const [y, h, w] of [[0, 6.2, 1.3], [6.2, 6.2, 1.1], [12.4, 6.2, 0.95], [18.6, 11.8, 0.8]]) parts.push([box(w, h, w), stone, [x, y + h / 2, z]], [new THREE.ConeGeometry(w * 0.62, 1.1, 4).rotateY(Math.PI / 4), trim, [x + sx * 0.12, y + h + 0.3, z + sz * 0.12]], [box(w * 0.4, h * 0.42, 0.08), '#6b6860', [x, y + h * 0.55, z + (w / 2 + 0.01) * sz]]);
      parts.push([box(0.7, 2.3, 0.7), trim, [x, H + 1.1, z]], [new THREE.ConeGeometry(0.42, 1.2, 4).rotateY(Math.PI / 4), trim, [x, H + 2.8, z]]);
    }
    parts.push([box(6.9, 0.45, 6.9), trim, [cx, H, -3.3]]);
    for (const a of [0, HALF, -HALF, Math.PI]) { const p = [[box(5.6, 0.2, 0.26), trim, [0, 1.75, 0]]]; for (let k = 0; k < 9; k++) p.push([box(0.2, 1.5, 0.2), stone, [-2.4 + k * 0.6, 0.95, 0]], [new THREE.ConeGeometry(0.2, 0.3, 4), stone, [-2.1 + k * 0.6, 1.5, 0], [Math.PI, 0, 0]]); parts.push(...turned(p, a, [cx + Math.sin(a) * 3.05, H + 0.2, -3.3 + Math.cos(a) * 3.05])); }
  }
  // the middle: portal, small arcade, rose window, saint, clock and cross
  const pair = (y, h, xs, w = 0.62) => xs.map((x) => opening('pointed', x, y, w, h)), holes = [opening('pointed', 0, 0, 3.5, 6.6), ...pair(8, 2.2, [-2.4, -1.6, -0.8, 0, 0.8, 1.6, 2.4], 0.5), circle(0, 12.9, 1.55), opening('pointed', 0, 16.3, 1.35, 3.6), ...pair(16.6, 2.4, [-2.3, -1.5, 1.5, 2.3], 0.55), ...pair(10.8, 3.2, [-3.1, 3.1], 0.6)];
  parts.push([pierced([[-3.9, 0], [3.9, 0], [3.9, 19.6], [0, 24.4], [-3.9, 19.6]], holes, 0.7), stone, [0, 0, 0.1]], [box(7.6, 19, 0.3), dark, [0, 9.5, -0.9]], [rim('pointed', 0, 0, 3.5, 6.6, 0.45, 0.35), trim, [0, 0, 0.1]], [rim('pointed', 0, 0, 4.4, 7.05, 0.2, 0.2), stone, [0, 0, 0.1]],
    [box(3.4, 4, 0.14), '#4a3021', [0, 2, -0.45]], ...[-0.85, 0, 0.85].map((x) => [box(0.07, 4, 0.18), '#22150e', [x, 2, -0.42]]), ...[1, 2, 3, 4].map((y) => [box(3.4, 0.08, 0.18), '#2f1e15', [0, y, -0.42]]), [tube(0.75, 0.75, 0.1, 16), '#7d6a3c', [0, 5, -0.4], [HALF, 0, 0]],
    [new THREE.TorusGeometry(1.62, 0.17, 6, 28), trim, [0, 12.9, 0.12]], [new THREE.TorusGeometry(2.05, 0.1, 5, 28), stone, [0, 12.9, 0.12]], [tube(1.55, 1.55, 0.05, 24), '#31465c', [0, 12.9, -0.3], [HALF, 0, 0]], [tube(0.4, 0.4, 0.12, 14), trim, [0, 12.9, -0.15], [HALF, 0, 0]], [new THREE.TorusGeometry(0.95, 0.06, 5, 20), trim, [0, 12.9, -0.15]],
    ...Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6; return rod([Math.cos(a) * 0.35, 12.9 + Math.sin(a) * 0.35, -0.15], [Math.cos(a) * 1.55, 12.9 + Math.sin(a) * 1.55, -0.15], 0.05, trim, 4); }),
    [tube(0.24, 0.4, 2.1, 9), '#e9e5d8', [0, 17.5, -0.25]], [ball(0.24), '#e9e5d8', [0, 18.7, -0.25]], [rim('pointed', 0, 16.3, 1.35, 3.6, 0.2, 0.16), trim, [0, 0, 0.1]],
    [tube(0.95, 0.95, 0.16, 24), '#f0ede2', [0, 21.3, 0.16], [HALF, 0, 0]], [new THREE.TorusGeometry(0.98, 0.11, 5, 24), trim, [0, 21.3, 0.2]], rod([0, 21.3, 0.28], [0, 22, 0.28], 0.04, '#1c1c1c', 4), rod([0, 21.3, 0.28], [-0.5, 21.6, 0.28], 0.05, '#1c1c1c', 4), ...Array.from({ length: 12 }, (_, i) => [box(0.05, 0.16, 0.04), '#1c1c1c', [Math.sin((i * Math.PI) / 6) * 0.8, 21.3 + Math.cos((i * Math.PI) / 6) * 0.8, 0.26], [0, 0, (-i * Math.PI) / 6]]),
    [box(0.45, 3.3, 0.45), trim, [0, 26, -0.2]], [box(2.1, 0.45, 0.45), trim, [0, 26.5, -0.2]], [box(0.9, 0.7, 0.8), stone, [0, 24.5, -0.2]]);
  for (const s of [-1, 1]) parts.push([box(6.2, 0.34, 0.9), trim, [s * 1.98, 22.2, 0], [0, 0, -s * 0.888]], [box(0.8, 20.6, 0.9), stone, [s * 3.7, 10.3, 0.1]], [new THREE.ConeGeometry(0.55, 2, 4).rotateY(Math.PI / 4), trim, [s * 3.7, 21.6, 0.1]], ...[7.4, 10.5, 15.4].map((y) => [box(3.8, 0.26, 0.32), trim, [s * 1.9, y, 0.2]]));
  parts.push(...[[13, 5.4, 0.2], [12.4, 4.8, 0.4], [11.8, 4.2, 0.6]].map(([w, d, y]) => [box(w, 0.2, d), '#8d8a80', [0, y - 0.1, 0.6]]), [new THREE.ExtrudeGeometry(new THREE.Shape([V(-8.4, 0), V(8.4, 0), V(0, 7)]), { depth: 48, bevelEnabled: false }).translate(0, 0, -48), '#6d5348', [0, 14.2, -6]]);
  return join(parts);
}

// Nhà hát Lớn: a cream and ochre palace. Arches below, tall paired columns above, a slate dome on each corner.
function operaFront() {
  const cream = '#f4e7c4', ochre = '#e3b04b', trim = '#e9d8ab', slate = '#5c6670', dark = '#2e2620', parts = [];
  for (let k = 0; k < 7; k++) parts.push([box(24 - k * 0.5, 0.2, 5.6 - k * 0.5), '#b9b19e', [0, 0.1 + k * 0.2, 2.6 - k * 0.25]]);
  const bays = [-9, -6, -3, 0, 3, 6, 9];
  // centre: seven arches, a balcony, seven tall windows
  parts.push([pierced(slab(-10.8, 10.8, 0, 5.6), bays.map((x) => opening('round', x, 1.4, 1.9, 3.6)), 0.8), ochre], [box(21.4, 5.4, 0.2), dark, [0, 2.8, -1.4]], [pierced(slab(-10.8, 10.8, 5.6, 14.4), [...bays.map((x) => opening('flat', x, 6.5, 1.7, 3.9)), ...bays.map((x) => opening('flat', x, 11.3, 1.3, 1.5))], 0.6), ochre, [0, 0, -1.5]], [box(21.4, 8.6, 0.2), dark, [0, 10, -2.4]]);
  for (const x of bays) {
    parts.push([rim('round', x, 1.4, 1.9, 3.6, 0.22, 0.14), cream], [box(0.5, 0.6, 0.3), cream, [x, 5.05, 0.12]], [box(1.7, 2.9, 0.1), '#6a4a2c', [x, 2.85, -0.9]], [box(1.6, 3.8, 0.1), '#7a5a35', [x, 8.4, -2]], [rim('flat', x, 6.5, 1.7, 3.9, 0.18, 0.12), cream, [0, 0, -1.5]], [box(2.4, 0.25, 0.5), cream, [x, 10.65, -1.3]], [rim('flat', x, 11.3, 1.3, 1.5, 0.14, 0.1), cream, [0, 0, -1.5]]);
    for (const k of [-0.45, 0, 0.45]) parts.push([box(0.06, 3.8, 0.14), '#4a3420', [x + k, 8.4, -1.96]]);
    parts.push(...balustrade(x - 1, x + 1, 5.75, 0.15, 0.95, cream, 0.3));
  }
  for (const x of [-10.5, -7.5, -4.5, -1.5, 1.5, 4.5, 7.5, 10.5]) { // the great columns
    parts.push([box(1.15, 5.7, 0.9), cream, [x, 2.85, 0.2]], [box(1.3, 0.3, 1.1), trim, [x, 5.7, 0.25]], [box(1.1, 1, 1.05), cream, [x, 6.2, 0.2]], [tube(0.41, 0.47, 6.6, 18), cream, [x, 10, 0.2]], [tube(0.55, 0.42, 0.3, 14), trim, [x, 13.35, 0.2]], [box(1.12, 0.26, 1.05), cream, [x, 13.6, 0.2]], ...[-0.42, 0.42].map((k) => [tube(0.19, 0.19, 0.9, 10).rotateX(HALF), trim, [x + k, 13.35, 0.2]]));
    for (const y of [1.6, 2.7, 3.8, 4.9]) parts.push([box(1.2, 0.07, 0.95), '#d9c28a', [x, y, 0.2]]);
  }
  const cornice = (x, w, z, d) => [[box(w, 0.9, d), cream, [x, 14.2, z]], [box(w + 0.3, 0.2, d + 0.3), trim, [x, 14.75, z]], [box(w, 0.7, d), ochre, [x, 15.15, z]], [box(w + 0.9, 0.35, d + 0.9), cream, [x, 15.65, z]], [box(w + 0.4, 0.2, d + 0.4), trim, [x, 15.9, z]], ...Array.from({ length: Math.floor(w / 0.6) }, (_, i) => [box(0.26, 0.22, 0.3), cream, [x - w / 2 + 0.3 + i * 0.6, 15.4, z + d / 2 + 0.2]])];
  parts.push(...cornice(0, 22, -0.4, 2.2), ...balustrade(-10.8, 10.8, 16, 0.5, 1.1, cream, 0.36));
  for (const x of [-10.5, -7.5, -4.5, -1.5, 1.5, 4.5, 7.5, 10.5]) parts.push([box(0.7, 1.3, 0.7), cream, [x, 16.65, 0.5]], [new THREE.SphereGeometry(0.32, 8, 7).scale(1, 1.3, 1), trim, [x, 17.7, 0.5]]);
  // corner pavilions
  for (const s of [-1, 1]) {
    const cx = 13.9 * s, W = 6.4;
    parts.push([pierced(slab(-W / 2, W / 2, 0, 5.6), [opening('flat', 0, 1.6, 1.6, 3)], 0.7), ochre, [cx, 0, 1]], [pierced(slab(-W / 2, W / 2, 5.6, 14.4), [opening('flat', 0, 6.9, 1.7, 3.9), circle(0, 12.7, 0.62)], 0.6), cream, [cx, 0, 1]], [box(W, 14.4, 6), ochre, [cx, 7.2, -2.7]], [box(1.6, 2.9, 0.1), '#6a4a2c', [cx, 3.1, 0.45]], [box(1.7, 3.9, 0.1), '#8a3a2a', [cx, 8.85, 0.5]], [tube(0.62, 0.62, 0.1, 16), dark, [cx, 12.7, 0.5], [HALF, 0, 0]], [new THREE.TorusGeometry(0.68, 0.11, 5, 20), trim, [cx, 12.7, 1.04]],
      [rim('flat', cx, 6.9, 1.7, 3.9, 0.22, 0.2), trim, [0, 0, 1]], [new THREE.ExtrudeGeometry(new THREE.Shape([V(-1.5, 0), V(1.5, 0), V(0, 0.85)]), { depth: 0.45, bevelEnabled: false }), cream, [cx, 11.1, 1]], ...balustrade(cx - 1.1, cx + 1.1, 5.75, 1.35, 0.95, cream, 0.3), [box(2.6, 0.25, 0.8), trim, [cx, 5.7, 1.35]]);
    for (const k of [-2.75, -1.75, 1.75, 2.75]) parts.push([box(0.7, 5.6, 0.45), cream, [cx + k, 2.8, 1.15]], [box(0.62, 0.9, 0.62), cream, [cx + k, 6.1, 1.25]], [tube(0.3, 0.34, 6.6, 14), cream, [cx + k, 9.9, 1.25]], [box(0.8, 0.35, 0.8), trim, [cx + k, 13.4, 1.25]]);
    parts.push(...cornice(cx, W + 0.2, -0.9, 4.6), ...balustrade(cx - 3, cx + 3, 16, 1.2, 1, cream, 0.36), [box(5.4, 1.6, 4.6), cream, [cx, 16.8, -1.6]]);
    const dome = new THREE.LatheGeometry([V(2.75, 0), V(2.6, 0.9), V(2.2, 1.9), V(1.5, 2.9), V(0.75, 3.5), V(0.5, 3.7)], 4).rotateY(Math.PI / 4).scale(1.32, 1, 1.12).toNonIndexed(); dome.computeVertexNormals();
    parts.push([dome, slate, [cx, 17.5, -1.6]], [box(5.8, 0.3, 5), trim, [cx, 17.6, -1.6]], [tube(0.62, 0.62, 0.7, 16), cream, [cx, 18.9, 1], [HALF, 0, 0]], [tube(0.42, 0.42, 0.74, 16), dark, [cx, 18.9, 1.03], [HALF, 0, 0]], [new THREE.ConeGeometry(0.95, 0.7, 4).rotateY(Math.PI / 4), cream, [cx, 19.8, 0.9]], [tube(0.5, 0.7, 0.7, 8), cream, [cx, 21.4, -1.6]], [new THREE.ConeGeometry(0.42, 1.1, 8), slate, [cx, 22.3, -1.6]], [tube(0.03, 0.05, 2), '#777', [cx, 23.6, -1.6]]);
  }
  parts.push([box(20, 5, 14), ochre, [0, 17.4, -12]], [new THREE.CylinderGeometry(8, 14, 4.6, 4, 1).rotateY(Math.PI / 4), slate, [0, 22.2, -13]], [tube(0.05, 0.07, 7), '#d8d8d2', [0, 19.6, -0.4]], [box(2.7, 1.7, 0.05), '#d3201a', [1.4, 22.2, -0.4], [0, 0.25, 0.05]]);
  const star = new THREE.Shape(Array.from({ length: 10 }, (_, i) => { const a = HALF + (i * Math.PI) / 5, r = i % 2 ? 0.19 : 0.48; return V(Math.cos(a) * r, Math.sin(a) * r); }));
  parts.push([new THREE.ExtrudeGeometry(star, { depth: 0.14, bevelEnabled: false }), '#ffde00', [1.35, 22.2, -0.47], [0, 0.25, 0.05]]);
  return join(parts);
}

function marketFront() { // two wide, low arches filled with lattice, with an open hall below; z = 0 is the front wall
  const cream = '#ecdcb8', trim = '#d9c69c', dark = '#2f2d28', gap = '#7d745f', parts = [];
  const top = (a) => 5.2 + 4.6 * Math.sqrt(Math.max(0, 1 - (a / 12.6) ** 2)); // the curve of an arch, `a` metres from its middle
  for (const x of [-14.3, 14.3]) {
    const wall = new THREE.Shape([[-14, 0], [14, 0], [14, 6.4], [3.6, 11.6], [3.6, 12.6], [-3.6, 12.6], [-3.6, 11.6], [-14, 6.4]].map((q) => new THREE.Vector2(...q)));
    const lattice = new THREE.Shape(Array.from({ length: 33 }, (_, i) => { const a = 12.4 * Math.cos((i / 32) * Math.PI); return new THREE.Vector2(a, top(a) - 0.5); }));
    parts.push([new THREE.ExtrudeGeometry(wall, { depth: 0.8, bevelEnabled: false }), cream, [x, 0, 0]], [new THREE.ExtrudeGeometry(lattice, { depth: 0.1, bevelEnabled: false }), gap, [x, 0, 0.8]]);
    for (let i = 0; i < 24; i++) { // the raised rim, piece by piece
      const a = -12.6 + i * 1.05, b = a + 1.05;
      parts.push([box(Math.hypot(b - a, top(b) - top(a)) + 0.1, 0.5, 0.5), trim, [x + (a + b) / 2, (top(a) + top(b)) / 2, 1], [0, 0, Math.atan2(top(b) - top(a), b - a)]]);
    }
    for (let a = -12; a <= 12; a += 0.42) if (top(a) > 5.9) parts.push([box(0.12, top(a) - 5.2, 0.1), cream, [x + a, 4.7 + (top(a) - 4.7) / 2 - 0.2, 0.95]]);
    for (let y = 5.2; y < 9.3; y += 0.42) { const a = 12.4 * Math.sqrt(1 - ((y + 0.5 - 5.2) / 4.6) ** 2 || 0); if (a > 0) parts.push([box(2 * a, 0.12, 0.12), cream, [x, y, 0.95]]); }
    for (const a of [-10, -6.8, -3.6, 3.6, 6.8, 10]) parts.push([box(0.55, top(a) - 4.6, 0.5), cream, [x + a, 4.6 + (top(a) - 4.6) / 2, 1]]);
    for (const a of [-3.6, 3.6]) parts.push([box(0.9, 8.4, 0.6), trim, [x + a, 8.6, 0.9]], [box(1.1, 0.8, 1), trim, [x + a, 12.9, 0.6]]);
    parts.push([box(7.8, 0.35, 1.3), trim, [x, 12.6, 0.5]], [box(4.6, 1.5, 0.3), trim, [x, 11.3, 0.8]], [box(4, 1, 0.34), cream, [x, 11.3, 0.8]], [box(27, 0.3, 2.6), trim, [x, 4.5, 1.2]], [box(24.6, 4, 0.3), dark, [x, 2.1, 0.75]]);
    for (let a = -12; a <= 12; a += 3) parts.push([box(0.6, 4.4, 0.6), cream, [x + a, 2.2, 2.1]]);
    for (let i = 0; i < 8; i++) { // traders in the open hall: cloth and boxes on shelves under a sign, here and there a closed shutter
      const cx = x - 10.5 + i * 3, k = i + (x > 0 ? 3 : 0), goods = ['#d8344a', '#e8b92c', '#3a8a6a', '#f2efe4', '#23406b', '#e58aa8', '#e2702a', '#7b4fa0', '#8fb7d8'];
      if (k % 5 === 1) { parts.push([box(2.5, 3.3, 0.1), '#7f8b8f', [cx, 1.65, 0.95]]); for (let y = 0.2; y < 3.3; y += 0.24) parts.push([box(2.5, 0.05, 0.06), '#667276', [cx, y, 1.02]]); continue; }
      parts.push([box(2.5, 0.5, 0.08), goods[(k * 4) % 9], [cx, 3.55, 1]], [box(1.9, 0.16, 0.1), '#f7f1de', [cx, 3.55, 1.01]], [box(2.4, 0.8, 0.8), '#8a6a48', [cx, 0.4, 1.35]]);
      for (let y = 0; y < 5; y++) for (let j = 0; j < 8; j++) { const c = goods[(j * 5 + y * 3 + k) % 9]; parts.push(y < 4 ? [box(0.27, 0.36, 0.2), c, [cx - 1.05 + j * 0.3, 1.15 + y * 0.5, 1]] : [box(0.27, 0.16, 0.5), c, [cx - 1.05 + j * 0.3, 0.88, 1.4]]); }
      for (let y = 0; y < 4; y++) parts.push([box(2.45, 0.05, 0.28), '#b59a72', [cx, 0.95 + y * 0.5, 1]]);
    }
    for (let a = -12; a <= 12; a += 2.4) parts.push(rod([x + a, 4.6, 2.4], [x + a, 6.3, 2.8], 0.03, '#6b5a40'), [box(0.5, 0.75, 0.04), '#d3201a', [x + a + 0.27, 5.9, 2.72], [0, 0, 0.1]]);
  }
  for (const x of [-28.4, 0, 28.4]) parts.push([box(1.6, 7.4, 1.6), cream, [x, 3.7, 0.6]], [box(2, 0.4, 2), trim, [x, 7.5, 0.6]], [box(1.2, 1, 1.2), cream, [x, 8.1, 0.6]]);
  return join(parts);
}
function nameBoard(text, w, h, colour = '#b3201c') {
  const c = Object.assign(document.createElement('canvas'), { width: 1024, height: Math.round((1024 * h) / w) }), g = c.getContext('2d');
  g.fillStyle = colour; g.font = `800 ${c.height * 0.66}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 512, c.height * 0.54, 980);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide }));
}


// Where the king stands: a dark stone block on steps, an urn for incense and a low white wall behind. The king himself comes from Blender.
function plinth() {
  const block = '#4b3a2c', green = '#4d5c50', white = '#dcd8cc', parts = [[box(9, 0.3, 9), green, [0, 0.15, 0]], [box(7.4, 0.35, 7.4), block, [0, 0.45, 0]], [box(6, 0.4, 6), '#554233', [0, 0.8, 0]], [box(3.5, 3.1, 3.5), block, [0, 2.5, 0]], [box(3.9, 0.22, 3.9), '#5d4938', [0, 4.1, 0]]];
  for (let i = 0; i < 9; i++) if (i !== 4) parts.push([box(0.15, 0.34, 0.05), '#d9b04a', [-0.98 + i * 0.245, 3.4, 1.77]]);
  parts.push([tube(0.62, 0.36, 0.55, 16), '#3a342c', [0, 0.95, 4.2]], [tube(0.3, 0.42, 0.5, 12), '#3a342c', [0, 0.5, 4.2]], [new THREE.TorusGeometry(0.62, 0.06, 5, 18).rotateX(HALF), '#4d463b', [0, 1.22, 4.2]]);
  for (const x of [-3.4, -2.5, 2.5, 3.4]) { parts.push([tube(0.36, 0.26, 0.5, 10), '#6b4a36', [x, 0.85, 3.2]]); for (let k = 0; k < 7; k++) parts.push([ball(0.15, 5), ['#e8b92c', '#d8344a', '#f2efe4'][(k + Math.round(x * 2 + 8)) % 3], [x + Math.cos(k) * 0.26, 1.25 + (k % 3) * 0.12, 3.2 + Math.sin(k) * 0.26]]); }
  for (let i = -8; i <= 8; i++) { const a = i * 0.115, x = Math.sin(a) * 13, z = 5 - Math.cos(a) * 13; parts.push([box(1.42, 0.16, 0.24), white, [x, 0.95, z], [0, -a, 0]], [box(1.42, 0.7, 0.1), white, [x, 0.45, z], [0, -a, 0]], [box(0.26, 1.2, 0.26), white, [Math.sin(a + 0.057) * 13, 0.6, 5 - Math.cos(a + 0.057) * 13], [0, -a, 0]]); }
  return join(parts);
}

export function landmarks(world) {
  const stone = weathered(''), brick = weathered('BRICKS'), rain = weathered('RAIN');
  const place = (shape, x, z, angle, material = stone, y = 0) => {
    const m = new THREE.Mesh(shape, material);
    m.position.set(x, y, z);
    m.rotation.y = angle;
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  const group = new THREE.Group(), market = place(marketFront(), -204.4, -748.8, Math.atan2(-0.917, 0.4)), board = nameBoard('CHỢ ĐỒNG XUÂN', 24, 2.4), way = Math.atan2(world.bridge.dir[0], world.bridge.dir[1]);
  board.position.set(0, 13.9, -3.5); // red letters standing on the roof behind
  market.add(board);
  const theatre = place(puppetFront().scale(0.69, 0.9, 1), 238.1, -52.15, Math.atan2(-0.969, 0.247)), sign = nameBoard('NHÀ HÁT MÚA RỐI THĂNG LONG', 12, 0.9, '#e8c877');
  sign.position.set(0, 4.14, 2.75);
  theatre.add(sign);
  group.add(
    market, theatre,
    place(turtleTower(), 134.3, 370.3, 0, rain),
    place(redBridge(world.bridge.length), BRIDGE.ax, BRIDGE.az, way),
    place(moonGate(), BRIDGE.bx + world.bridge.dir[0] * 2.6, BRIDGE.bz + world.bridge.dir[1] * 2.6, way),
    place(temple(), 144, 53.5, 0.14), place(pavilion(), 148.3, 79, 0.15), place(penTower(), 248.1, 63.6, 0), place(hoaPhong(), 240.3, 541.4, -0.14), place(whiteHorse(), 4.65, -501.4, Math.atan2(0.23, 0.97)),
    ...oldGate().map((shape, i) => place(shape, GATE.x, GATE.z, GATE.angle, i ? stone : brick)),
    place(cathedralFront(), -196.1, 268.3, Math.atan2(0.861, -0.507), rain), place(operaFront(), 672.1, 770.5, Math.atan2(-0.963, -0.27)),
    place(plinth(), 363.8, 413.2, -HALF),
  );
  return group;
}

// Things built from simple shapes: the bicycle, motorbikes, trees, food stalls and landmarks.
// Every model faces +z, stands on y = 0 and is measured in metres.
import * as THREE from 'three';
import { treePicture, weathered } from './textures.js';
import { BRIDGE, GATE, hash } from './world.js';

export const paint = new THREE.MeshLambertMaterial({ vertexColors: true });

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const tube = (r1, r2, h, n = 8) => new THREE.CylinderGeometry(r1, r2, h, n);
const ball = (r, n = 8) => new THREE.SphereGeometry(r, n, Math.max(4, n - 2));
const ring = (r, t, n = 18) => new THREE.TorusGeometry(r, t, n > 12 ? 6 : 4, n).rotateY(Math.PI / 2); // a wheel, rolling along z

// Join coloured parts into one shape. A part is [shape, colour, position, rotation?].
export function join(parts) {
  const pos = [], nor = [], col = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  for (const [shape, colour, at = [0, 0, 0], turn = [0, 0, 0]] of parts) {
    const g = shape.index ? shape.toNonIndexed() : shape.clone();
    g.applyMatrix4(m.compose(new THREE.Vector3(...at), q.setFromEuler(new THREE.Euler(...turn)), one));
    const c = new THREE.Color(colour), own = g.attributes.color;
    for (let i = 0; i < g.attributes.position.count; i++) own ? col.push(own.getX(i), own.getY(i), own.getZ(i)) : col.push(c.r, c.g, c.b);
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}
// A straight rod between two points, as a part for join().
function rod(a, b, r, colour, n = 6) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
  const g = tube(r, r, len, n).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return [g, colour, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]];
}

const stool = (x, z, c) => [[box(0.28, 0.05, 0.28), c, [x, 0.28, z]], [tube(0.11, 0.16, 0.27, 4), c, [x, 0.135, z], [0, Math.PI / 4, 0]]];
// Pavement café: a low plastic table and plastic stools. The people are added by js/people.js.
export const cafe = () => join([
  [box(0.6, 0.04, 0.6), '#2f6fc4', [0, 0.46, 0]], [tube(0.05, 0.2, 0.44, 4), '#2f6fc4', [0, 0.22, 0], [0, Math.PI / 4, 0]],
  [tube(0.09, 0.05, 0.08), '#f2efe6', [0.12, 0.52, 0.1]], [tube(0.09, 0.05, 0.08), '#f2efe6', [-0.14, 0.52, -0.08]], [tube(0.03, 0.03, 0.15), '#c8842c', [0.1, 0.55, -0.14]],
  ...stool(0.72, 0, '#d8281e'), ...stool(-0.72, 0, '#d8281e'), ...stool(0, 0.72, '#2f6fc4'), ...stool(0.55, -0.62, '#d8281e'),
]);
// What a street seller carries: two baskets on a shoulder pole.
export const baskets = () => join([
  rod([0.14, 1.27, -0.95], [0.14, 1.27, 0.95], 0.02, '#8b6a3c'),
  ...[-0.9, 0.9].flatMap((z) => [rod([0.14, 1.27, z], [0.36, 0.45, z], 0.007, '#6d5432', 3), rod([0.14, 1.27, z], [-0.08, 0.45, z], 0.007, '#6d5432', 3),
    [tube(0.32, 0.2, 0.2, 14), '#a9824a', [0.14, 0.36, z]], ...Array.from({ length: 13 }, (_, i) => [ball(0.075, 7), z > 0 ? ['#e0a12c', '#e8b63c', '#d98a24'][i % 3] : ['#7fa83a', '#93b84a', '#c33d2c'][i % 3], [0.14 + Math.cos(i * 2.4) * 0.07 * Math.sqrt(i), 0.55 - i * 0.008, z + Math.sin(i * 2.4) * 0.07 * Math.sqrt(i)]])]),
]);

// A tree is a trunk with bark plus a crown made of small pictures of real leaves. Far away a simpler one does.
export function tree(kind, rich) {
  const h = 3.7, rnd = (i) => hash(i, kind * 7.3 + 1), pos = [], nor = [], col = [], uv = [], v = new THREE.Vector3();
  const branch = (a, b, r0, r1, n) => {
    const d = v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).clone(), len = d.length(), g = new THREE.CylinderGeometry(r1, r0, len, n, 1, true).translate(0, len / 2, 0).toNonIndexed();
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...a);
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.uv.count; i++) { uv.push(0.51 + g.attributes.uv.getX(i) * 0.48, g.attributes.uv.getY(i) * len * 0.6); col.push(1, 0.96, 0.9); }
  };
  const sides = rich ? 10 : 6;
  branch([0, 0, 0], [0.02, 0.5, 0.01], 0.32, 0.22, sides);
  branch([0.02, 0.5, 0.01], [0.15, h, 0.1], 0.22, 0.16, sides);
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + kind, y = h - 1 + i * 0.2; branch([0.12, y, 0.08], [Math.cos(a) * 1.8, y + 1.6 + rnd(i) * 1.2, Math.sin(a) * 1.8], 0.1, 0.03, rich ? 6 : 4); }
  const dark = new THREE.Color('#3c5f22'), light = new THREE.Color(['#a3c653', '#8fbb58', '#b4c95f'][kind]), c = new THREE.Color(), o = new THREE.Object3D(), many = rich ? 150 : 46;
  for (let i = 0; i < many; i++) {
    const up = 1 - (2 * (i + 0.5)) / many, a = i * 2.39996, R = 0.55 + rnd(i) * 0.5, flat = Math.sqrt(1 - up * up);
    const bump = 1 + 0.24 * Math.sin(a * 3 + kind) * flat, out = [Math.cos(a) * flat * bump, up, Math.sin(a) * flat * bump];
    o.position.set(out[0] * 2.8 * R, h + 1.7 + out[1] * 1.8 * R, out[2] * 2.8 * R);
    o.rotation.set(rnd(i + 90) * 6.3, rnd(i + 180) * 6.3, rnd(i + 270) * 6.3);
    o.scale.setScalar((rich ? 0.66 : 1.05) + rnd(i + 360) * 0.4);
    o.updateMatrix();
    c.lerpColors(dark, light, Math.max(0, Math.min(1, 0.45 + out[1] * R * 0.5))).multiplyScalar((0.55 + 0.6 * R) * (0.9 + rnd(i + 450) * 0.25)); // darker deep inside
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      v.set(x, y, 0).applyMatrix4(o.matrix);
      pos.push(v.x, v.y, v.z);
      v.set(out[0], out[1] + 0.35, out[2]).normalize(); // shade the crown as one round shape
      nor.push(v.x, v.y, v.z);
      col.push(c.r, c.g, c.b);
      uv.push(0.25 + x * 0.24, 0.5 + y * 0.485); // stay clear of the picture's edges
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, data, size] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['uv', uv, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
  return g;
}
let leaves;
export function leafy() {
  if (leaves) return leaves;
  leaves = new THREE.MeshLambertMaterial({ vertexColors: true, map: treePicture(), alphaTest: 0.4, side: THREE.DoubleSide });
  leaves.onBeforeCompile = (s) => { // light both sides of a leaf the same, let some light through, and hide leaves seen from their thin edge
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
      .replace('#include <emissivemap_fragment>', 'if (vMapUv.x < .5) { if (abs(dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), normalize(vViewPosition))) < .3) discard; totalEmissiveRadiance += diffuseColor.rgb * vec3(.2, .22, .06); }');
  };
  return leaves;
}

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
const gable = (w, d, h) => { // a plain pitched roof with its ridge along z
  const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
};
const arch = (w, h, d) => {
  const s = new THREE.Shape().moveTo(-w / 2, 0).lineTo(w / 2, 0).lineTo(w / 2, h - w / 2).absarc(0, h - w / 2, w / 2, 0, Math.PI, false);
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -d / 2);
};

function turtleTower() {
  const c = '#c2b697', dark = '#3a3a34', parts = [[box(8, 0.8, 9.5), '#8c8a78', [0, 0.2, 0]]];
  for (const [w, d, y, h, n] of [[5.2, 6.8, 0.6, 3, 3], [4.2, 5.4, 3.6, 2.5, 3], [2.9, 3.4, 6.1, 1.9, 1]]) {
    parts.push([box(w, h, d), c, [0, y + h / 2, 0]], [box(w + 0.5, 0.22, d + 0.5), '#a59a7d', [0, y + h, 0]]);
    for (let i = 0; i < n; i++) {
      const z = (i - (n - 1) / 2) * 1.75;
      parts.push([arch(1, h * 0.72, w + 0.06), dark, [0, y + 0.1, z], [0, Math.PI / 2, 0]]);
      if (i < Math.max(1, n - 1)) parts.push([arch(1, h * 0.72, d + 0.06), dark, [n > 1 ? (i - 0.5) * 1.8 : 0, y + 0.1, 0]]);
    }
  }
  parts.push([sweptRoof(3.9, 4.4, 1.7, '#7a7867'), c, [0, 7.8, 0]], [ball(0.22), '#a59a7d', [0, 9.9, 0]]);
  return join(parts);
}

function redBridge(length) { // runs along z, from the shore at z = 0
  const red = '#c9281c', parts = [], n = 22, y = (t) => Math.sin(Math.PI * t) * 1.5;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, z0 = t0 * length, z1 = t1 * length, slope = -Math.atan2(y(t1) - y(t0), z1 - z0);
    parts.push([box(3.6, 0.14, (z1 - z0) * 1.03), i % 2 ? '#a8483a' : '#b04e3e', [0, (y(t0) + y(t1)) / 2 - 0.07, (z0 + z1) / 2], [slope, 0, 0]]);
    for (const s of [-1.8, 1.8]) {
      parts.push(rod([s, y(t0) - 0.1, z0], [s, y(t0) + 1.15, z0], 0.07, red), [ball(0.1, 6), '#e8b23a', [s, y(t0) + 1.2, z0]]);
      for (const h of [0.4, 0.95]) parts.push(rod([s, y(t0) + h, z0], [s, y(t1) + h, z1], 0.045, red, 5));
      if (i % 2 === 0) parts.push(rod([s * 0.8, -1, z0], [s * 0.8, y(t0), z0], 0.12, '#8f2018'));
    }
  }
  return join(parts);
}

const temple = () => join([
  [box(15, 0.5, 9), '#8f887b', [0, 0.25, 0]], [box(12.6, 3.2, 6.4), '#d9b566', [0, 2, 0]], [sweptRoof(16.5, 10.5, 3.2), '#fff', [0, 3.5, 0]],
  [box(6, 1.5, 3), '#c99f52', [0, 5.6, 0]], [sweptRoof(8.4, 5, 2), '#fff', [0, 6.2, 0]],
  ...[-6, -3.6, -1.2, 1.2, 3.6, 6].flatMap((x) => [-3.7, 3.7].map((z) => [tube(0.17, 0.17, 3.2), '#9c2219', [x, 2, z]])),
  ...[-4.8, -2.4, 0, 2.4, 4.8].map((x) => [box(1.5, 2.4, 6.5), '#6b2016', [x, 1.75, 0]]),
]);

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

function cathedralFront() { // the west front with its twin towers; z = 0 is the front wall
  const stone = '#8b877d', trim = '#a9a496', dark = '#24282d', parts = [];
  for (const s of [-1, 1]) {
    parts.push([box(6, 31, 6), stone, [7.2 * s, 15.5, -3]], [box(6.6, 0.5, 6.6), trim, [7.2 * s, 31, -3]]);
    for (const x of [-2.75, 2.75]) for (const z of [-5.75, -0.25]) parts.push([box(0.9, 29, 0.9), trim, [7.2 * s + x, 14.5, z]]); // buttresses
    for (let y = 1.2; y < 30; y += 1.2) parts.push([box(6.06, 0.05, 6.06), '#6f6b62', [7.2 * s, y, -3]]); // courses of stone
    for (const y of [9.5, 16.5, 23.5]) parts.push([box(6.4, 0.45, 6.4), trim, [7.2 * s, y, -3]]);
    for (const [y, h] of [[1.5, 5.5], [11, 4], [17.8, 4.4], [24.6, 5]]) {
      parts.push([arch(2.2, h, 6.1), dark, [7.2 * s, y, -3]], [arch(2.2, h, 6.1), dark, [7.2 * s, y, -3], [0, Math.PI / 2, 0]]);
    }
    for (const x of [-2.6, 2.6]) for (const z of [-5.6, -0.4]) parts.push([new THREE.ConeGeometry(0.5, 1.6, 4), trim, [7.2 * s + x, 32, z]]);
  }
  for (const x of [-2.9, 2.9]) parts.push([arch(1.1, 4.4, 5.1), dark, [x, 10, -3]], [box(0.35, 17, 5.4), trim, [x * 1.38, 8.5, -3]]);
  for (const [w, h] of [[4.6, 7], [4, 6.5]]) parts.push([arch(w, h, 5.2 + (4.6 - w) * 0.3), w > 4.2 ? trim : dark, [0, 0, -3]]);
  parts.push([box(8.6, 17, 5), stone, [0, 8.5, -3]], [gable(8.6, 5, 4), stone, [0, 17, -3]], [arch(3.4, 6, 5.5), '#4a3526', [0, 0, -3]],
    [tube(2.1, 2.1, 5.2, 20), trim, [0, 11.8, -3], [Math.PI / 2, 0, 0]], [tube(1.75, 1.75, 5.3, 20), '#38506b', [0, 11.8, -3], [Math.PI / 2, 0, 0]],
    [box(0.3, 2.6, 0.3), trim, [0, 22, -3]], [box(1.5, 0.3, 0.3), trim, [0, 22.5, -3]], [gable(17, 50, 7), '#6d5348', [0, 14, -31]]);
  return join(parts);
}

function operaFront() { // z = 0 is the front wall
  const cream = '#f3e3b8', wall = '#e6bd62', slate = '#59656e', parts = [];
  for (let i = 0; i < 8; i++) {
    const x = -10.5 + i * 3;
    parts.push([tube(0.42, 0.48, 7.6, 10), cream, [x, 6.8, 1.6]], [box(1.2, 3, 1.4), cream, [x, 1.5, 1.6]]);
  }
  parts.push([box(24, 0.6, 3.4), cream, [0, 3, 1.2]], [box(24.5, 1.5, 3.6), cream, [0, 11.2, 1.1]], [box(26, 0.3, 5), '#cbbf9e', [0, 0.15, 2.5]], [box(27, 0.15, 7), '#cbbf9e', [0, 0.07, 3]],
    [new THREE.CylinderGeometry(8, 14, 6, 4, 1).rotateY(Math.PI / 4), slate, [0, 17, -14]], [box(16, 3, 14), wall, [0, 15.2, -34]],
    [new THREE.CylinderGeometry(10, 17, 7, 4, 1).rotateY(Math.PI / 4), slate, [0, 19, -38]]);
  for (const s of [-1, 1]) parts.push([box(6, 3.4, 6), wall, [14 * s, 15.2, -3]], [new THREE.SphereGeometry(3.4, 14, 7, 0, 7, 0, Math.PI / 2), slate, [14 * s, 16.8, -3]], [tube(0.08, 0.2, 2.6), cream, [14 * s, 21, -3]]);
  return join(parts);
}

function marketFront() { // five gables with arched lattice windows and capped pillars; z = 0 is the front wall
  const cream = '#efe3c4', trim = '#d8c9a4', dark = '#33332f', parts = [], r = 4.3, low = 6.7, rise = 1.1; // the arch: radius, foot, straight part
  for (let i = -2; i <= 2; i++) {
    const x = i * 11.4;
    parts.push([box(11.2, 11, 0.8), cream, [x, 5.5, 0.4]], [gable(11.4, 0.8, 5.5), cream, [x, 11, 0.4]], [box(11.2, 0.25, 1.9), trim, [x, 4.35, 0.9]],
      [arch(2 * r + 0.9, r + rise + 0.45, 1), trim, [x, low, 0.4]], [arch(2 * r, r + rise, 1.1), dark, [x, low, 0.4]]);
    for (let a = -3.9; a < 4; a += 0.65) parts.push([box(0.1, rise + Math.sqrt(r * r - a * a), 1.2), cream, [x + a, low + (rise + Math.sqrt(r * r - a * a)) / 2, 0.4]]);
    for (let h = 0.65; h < r + rise; h += 0.65) parts.push([box(2 * Math.sqrt(r * r - Math.max(0, h - rise) ** 2), 0.1, 1.18), cream, [x, low + h, 0.4]]);
    for (const a of [-1, 0, 1]) parts.push([box(2.9, 3.8, 1), dark, [x + a * 3.4, 2.1, 0.4]]);
  }
  for (let i = -3; i < 3; i++) {
    const x = i * 11.4 + 5.7;
    parts.push([box(1.3, 12.4, 1.5), cream, [x, 6.2, 0.5]], [box(1.7, 0.35, 1.9), trim, [x, 12.4, 0.5]], [box(1.1, 1, 1.3), cream, [x, 13, 0.5]], [new THREE.ConeGeometry(1, 0.9, 4).rotateY(Math.PI / 4), trim, [x, 13.9, 0.5]], [box(1.6, 1, 1.8), trim, [x, 0.5, 0.5]]);
  }
  return join(parts);
}
function nameBoard(text, w, h) {
  const c = Object.assign(document.createElement('canvas'), { width: 1024, height: Math.round((1024 * h) / w) }), g = c.getContext('2d');
  g.fillStyle = '#a81d16'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#ffe28a'; g.font = `800 ${c.height * 0.66}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 512, c.height * 0.54, 980);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map }));
}

const statue = () => join([
  [tube(3.8, 4, 0.5, 8), '#b3aa9b', [0, 0.25, 0]], [box(3.2, 3.4, 3.2), '#a79c8a', [0, 2.2, 0]], [box(3.7, 0.3, 3.7), '#c2b8a6', [0, 4, 0]],
  [tube(0.75, 1.25, 4.2, 12), '#5d5a3d', [0, 6.2, 0]], [tube(0.62, 0.8, 1.2, 12), '#686543', [0, 8.6, 0]], [ball(0.46, 10), '#686543', [0, 9.6, 0]], [box(0.8, 0.5, 0.7), '#4f4c33', [0, 10.1, 0]],
  rod([0.7, 8.8, 0], [1.1, 7.4, 0.6], 0.22, '#5d5a3d'), rod([-0.7, 8.8, 0], [-0.9, 7.2, 0.7], 0.22, '#5d5a3d'),
]);

export function landmarks(world) {
  const stone = weathered(false), brick = weathered(true);
  const place = (shape, x, z, angle, material = stone) => {
    const m = new THREE.Mesh(shape, material);
    m.position.set(x, 0, z);
    m.rotation.y = angle;
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  const group = new THREE.Group(), market = place(marketFront(), -204.4, -748.8, Math.atan2(-0.917, 0.4)), board = nameBoard('CHỢ ĐỒNG XUÂN', 17, 1.9);
  board.position.set(0, 5.6, 1.35);
  market.add(board);
  group.add(
    market,
    place(turtleTower(), 134.3, 370.3, 0),
    place(redBridge(world.bridge.length), BRIDGE.ax, BRIDGE.az, Math.atan2(world.bridge.dir[0], world.bridge.dir[1])),
    place(temple(), 144, 53.5, -0.15), ...oldGate().map((shape, i) => place(shape, GATE.x, GATE.z, GATE.angle, i ? stone : brick)),
    place(cathedralFront(), -196.1, 268.3, Math.atan2(0.861, -0.507)), place(operaFront(), 672.1, 770.5, Math.atan2(-0.963, -0.27)),
    place(statue(), 363.8, 413.2, -Math.PI / 2),
  );
  return group;
}

// The player's bicycle: a plain city bike with a basket. The rider is added by js/people.js.
export function bicycle() {
  const mesh = (parts) => { const m = new THREE.Mesh(join(parts), paint); m.castShadow = true; return m; };
  const wheel = () => mesh([[ring(0.33, 0.022, 26), '#1b1b1b'], [ring(0.305, 0.012, 26), '#c9ced1'], [tube(0.03, 0.03, 0.09), '#c9ced1', [0, 0, 0], [0, 0, Math.PI / 2]],
    ...Array.from({ length: 6 }, (_, i) => { const a = (i * Math.PI) / 6, y = Math.cos(a) * 0.3, z = Math.sin(a) * 0.3; return rod([0, -y, -z], [0, y, z], 0.004, '#c9ced1', 3); })]);
  const C = '#1f7f74', METAL = '#c9ced1';
  const bike = new THREE.Group(), front = new THREE.Group();
  const seat = [0, 0.86, -0.22], crank = [0, 0.3, 0], head = [0, 0.8, 0.42];
  bike.add(mesh([
    rod(crank, seat, 0.018, C), rod(crank, head, 0.02, C), rod([0, 0.42, 0.03], [0, 0.92, 0.4], 0.016, C),
    ...[-0.05, 0.05].flatMap((x) => [rod([x, 0.33, -0.5], [0, 0.72, -0.16], 0.011, C), rod([x, 0.33, -0.5], [x / 2, 0.3, 0], 0.011, C), rod([x * 1.6, 0.33, -0.5], [x * 2, 0.74, -0.62], 0.008, METAL)]),
    [box(0.17, 0.06, 0.27), '#4a2d1c', [0, 0.9, -0.24]], ...[-0.07, -0.025, 0.025, 0.07].map((x) => rod([x, 0.755, -0.36], [x, 0.755, -0.76], 0.006, '#5d6468')), ...[-0.38, -0.56, -0.74].map((z) => rod([-0.075, 0.75, z], [0.075, 0.75, z], 0.007, '#5d6468')), [box(0.08, 0.05, 0.03), '#d3271b', [0, 0.68, -0.83]],
    [new THREE.TorusGeometry(0.37, 0.014, 4, 12, 2.4).rotateY(-Math.PI / 2), C, [0, 0.33, -0.5]], [box(0.02, 0.07, 0.42), C, [-0.06, 0.32, -0.24]],
  ]));
  const back = wheel(), fore = wheel();
  back.position.set(0, 0.33, -0.5);
  front.position.set(0, 0, 0.44);
  fore.position.set(0, 0.33, 0.13);
  front.add(fore, mesh([
    ...[-0.05, 0.05].map((x) => rod([x, 0.33, 0.13], [x * 0.7, 0.8, 0], 0.012, C)), rod([0, 0.76, 0], [0, 1.06, -0.06], 0.014, METAL),
    rod([-0.1, 1.06, -0.05], [0.1, 1.06, -0.05], 0.012, METAL), ...[-1, 1].flatMap((s) => [rod([0.1 * s, 1.06, -0.05], [0.27 * s, 1.03, -0.2], 0.012, METAL), rod([0.26 * s, 1.03, -0.17], [0.285 * s, 1.02, -0.29], 0.019, '#2a2a2a')]),
    [box(0.34, 0.02, 0.26), '#a9824a', [0, 0.74, 0.22]], ...[[0, 0.35], [0, 0.09]].map(([x, z]) => [box(0.36, 0.2, 0.02), '#b98f53', [x, 0.84, z]]), ...[-0.17, 0.17].map((x) => [box(0.02, 0.2, 0.26), '#b98f53', [x, 0.84, 0.22]]),
    [ball(0.09, 7), '#e2557c', [-0.07, 0.96, 0.24]], [ball(0.1, 7), '#f0c541', [0.06, 0.97, 0.2]], [ball(0.08, 7), '#f4f0e6', [0.02, 0.98, 0.29]], [ball(0.12, 6), '#4c7434', [0, 0.88, 0.22]], // flowers for the lake
    [ball(0.035, 6), '#d9dee0', [0.14, 1.09, -0.08]],
  ]));
  const pedals = mesh([[tube(0.085, 0.085, 0.015, 14), METAL, [-0.06, 0, 0], [0, 0, Math.PI / 2]], rod([-0.09, 0, 0], [-0.09, 0.165, 0], 0.012, METAL), rod([0.09, 0, 0], [0.09, -0.165, 0], 0.012, METAL)]);
  pedals.position.set(...crank);
  bike.add(back, front, pedals);

  bike.pose = (rolled, turned, steer) => { // metres rolled, pedal angle, handlebar angle
    back.rotation.x = fore.rotation.x = rolled / 0.35;
    pedals.rotation.x = turned;
    front.rotation.y = steer;
  };
  bike.pose(0, 0, 0);
  return bike;
}

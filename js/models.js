// Things built from simple shapes: the bicycle, motorbikes, trees, food stalls and landmarks.
// Every model faces +z, stands on y = 0 and is measured in metres.
import * as THREE from 'three';
import { foliage } from './textures.js';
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

const SKIN = '#c98f64', STRAW = '#e6cf94';
const conicalHat = (at) => [new THREE.ConeGeometry(0.27, 0.19, 14), STRAW, at];

export const motorbike = (colour, rider) => join([
  [ring(0.27, 0.05, 12), '#1c1c1e', [0, 0.3, 0.62]], [ring(0.27, 0.05, 12), '#1c1c1e', [0, 0.3, -0.6]],
  [tube(0.08, 0.08, 0.1), '#b9bec2', [0, 0.3, 0.62], [0, 0, Math.PI / 2]], [tube(0.09, 0.09, 0.12), '#b9bec2', [0, 0.3, -0.6], [0, 0, Math.PI / 2]],
  [box(0.2, 0.26, 0.5), '#5a5f63', [0, 0.38, 0]], [box(0.26, 0.24, 0.72), colour, [0, 0.66, -0.42], [0.1, 0, 0]],
  [box(0.15, 0.14, 0.6), colour, [0, 0.55, 0.12], [-0.35, 0, 0]], [box(0.4, 0.56, 0.07), colour, [0, 0.66, 0.4], [-0.3, 0, 0]],
  [box(0.25, 0.09, 0.74), '#151515', [0, 0.82, -0.36]], [box(0.13, 0.05, 0.42), colour, [0, 0.6, 0.64]],
  rod([0, 0.3, 0.62], [0, 1.02, 0.36], 0.035, '#8d9498'), rod([-0.33, 1.05, 0.3], [0.33, 1.05, 0.3], 0.025, '#222'),
  [box(0.2, 0.15, 0.14), colour, [0, 1.02, 0.4]], [ball(0.07, 6), '#fff6d8', [0, 1.0, 0.47]], [box(0.16, 0.07, 0.05), '#d02318', [0, 0.76, -0.82]],
  rod([-0.25, 1.05, 0.3], [-0.33, 1.25, 0.32], 0.01, '#222'), rod([0.25, 1.05, 0.3], [0.33, 1.25, 0.32], 0.01, '#222'),
  rod([0.14, 0.32, 0.05], [0.16, 0.4, -0.72], 0.045, '#a5abaf'),
  ...(rider ? person(rider) : []),
]);
const person = ({ shirt, trousers, hat }) => [ // sitting on a motorbike
  [tube(0.17, 0.15, 0.56), shirt, [0, 1.14, -0.24], [0.1, 0, 0]], [ball(0.12), SKIN, [0, 1.55, -0.2]],
  hat ? conicalHat([0, 1.69, -0.2]) : [ball(0.155), hash(shirt.length, trousers.charCodeAt(2)) < 0.5 ? '#e9e9e6' : '#2a3a55', [0, 1.59, -0.21]],
  ...[-1, 1].flatMap((s) => [
    rod([0.17 * s, 1.36, -0.2], [0.27 * s, 1.1, 0.02], 0.05, shirt), rod([0.27 * s, 1.1, 0.02], [0.3 * s, 1.06, 0.28], 0.04, SKIN),
    rod([0.1 * s, 0.92, -0.25], [0.19 * s, 0.82, 0.16], 0.08, trousers), rod([0.19 * s, 0.82, 0.16], [0.17 * s, 0.36, 0.08], 0.06, trousers),
  ]),
];

const stool = (x, z, c) => [[box(0.28, 0.05, 0.28), c, [x, 0.28, z]], [tube(0.11, 0.16, 0.27, 4), c, [x, 0.135, z], [0, Math.PI / 4, 0]]];
const sitter = (x, z, turn, shirt, hat) => {
  const s = Math.sin(turn), c = Math.cos(turn), at = (f, y, side = 0) => [x + s * f + c * side, y, z + c * f - s * side];
  return [
    [tube(0.17, 0.15, 0.5), shirt, at(0, 0.56)], [ball(0.12), SKIN, at(0.02, 0.94)], hat ? conicalHat(at(0.02, 1.07)) : [ball(0.125), '#1d1713', at(-0.02, 0.98)],
    ...[-1, 1].flatMap((d) => [rod(at(0, 0.35, 0.1 * d), at(0.36, 0.42, 0.12 * d), 0.07, '#39414d'), rod(at(0.36, 0.42, 0.12 * d), at(0.36, 0.03, 0.12 * d), 0.05, '#39414d'),
      rod(at(0.02, 0.76, 0.18 * d), at(0.32, 0.56, 0.1 * d), 0.04, SKIN)]),
  ];
};
// Pavement café: a low plastic table, plastic stools and people having something to eat.
export const cafe = () => join([
  [box(0.6, 0.04, 0.6), '#2f6fc4', [0, 0.46, 0]], [tube(0.05, 0.2, 0.44, 4), '#2f6fc4', [0, 0.22, 0], [0, Math.PI / 4, 0]],
  [tube(0.09, 0.05, 0.08), '#f2efe6', [0.12, 0.52, 0.1]], [tube(0.09, 0.05, 0.08), '#f2efe6', [-0.14, 0.52, -0.08]], [tube(0.03, 0.03, 0.15), '#c8842c', [0.1, 0.55, -0.14]],
  ...stool(0.72, 0, '#d8281e'), ...stool(-0.72, 0, '#d8281e'), ...stool(0, 0.72, '#2f6fc4'), ...stool(0.55, -0.62, '#d8281e'),
  ...sitter(0.72, 0, -Math.PI / 2, '#d9dfe2'), ...sitter(-0.72, 0, Math.PI / 2, '#5e7f63'), ...sitter(0, 0.72, Math.PI, '#b85c4a', true),
]);
// Street seller with two baskets on a shoulder pole.
export const seller = () => join([
  [tube(0.17, 0.2, 0.6), '#8a5a83', [0, 1.13, 0]], [tube(0.19, 0.13, 0.35), '#23252b', [0, 0.72, 0]], [ball(0.12), SKIN, [0, 1.56, 0]], conicalHat([0, 1.69, 0]),
  rod([0.08, 0.7, 0], [0.09, 0.02, 0.1], 0.065, '#23252b'), rod([-0.08, 0.7, 0], [-0.09, 0.02, -0.1], 0.065, '#23252b'),
  rod([0.19, 1.45, -0.95], [0.19, 1.45, 0.95], 0.02, '#8b6a3c'), rod([0.17, 1.35, 0], [0.19, 1.45, 0.3], 0.04, SKIN),
  ...[-0.9, 0.9].flatMap((z) => [rod([0.19, 1.45, z], [0.38, 0.5, z], 0.007, '#6d5432', 3), rod([0.19, 1.45, z], [0, 0.5, z], 0.007, '#6d5432', 3),
    [tube(0.32, 0.2, 0.2, 12), '#a9824a', [0.19, 0.42, z]], [ball(0.24, 7), z > 0 ? '#e0a12c' : '#7fa83a', [0.19, 0.47, z]]]),
]);

// A tree is a trunk plus about seventy small pictures of leaves, spread through a rounded crown.
export function tree(kind) {
  const h = 3.7, bark = '#77624d', rnd = (i) => hash(i, kind * 7.3 + 1);
  const wood = join([rod([0, 0, 0], [0.15, h, 0.1], 0.21, bark, 7), ...[0, 1, 2, 3, 4].map((i) => rod([0.12, h - 1.1 + i * 0.22, 0.08], [Math.cos(i * 1.3 + kind) * 1.7, h + 1.1 + rnd(i) * 1.2, Math.sin(i * 1.3 + kind) * 1.7], 0.075, bark, 4))]);
  const pos = [...wood.attributes.position.array], nor = [...wood.attributes.normal.array], col = [...wood.attributes.color.array], uv = Array(pos.length / 3).fill([0.02, 0.02]).flat();
  const dark = new THREE.Color('#33591f'), light = new THREE.Color(['#8fb04a', '#7fa84e', '#9db552'][kind]), c = new THREE.Color(), o = new THREE.Object3D(), v = new THREE.Vector3();
  for (let i = 0; i < 72; i++) {
    const up = 1 - (2 * (i + 0.5)) / 72, a = i * 2.39996, R = 0.62 + rnd(i) * 0.42, flat = Math.sqrt(1 - up * up);
    const bump = 1 + 0.22 * Math.sin(a * 3 + kind) * flat, out = [Math.cos(a) * flat * bump, up, Math.sin(a) * flat * bump];
    o.position.set(out[0] * 2.7 * R, h + 1.6 + out[1] * 1.75 * R, out[2] * 2.7 * R);
    o.rotation.set(rnd(i + 90) * 6.3, rnd(i + 180) * 6.3, rnd(i + 270) * 6.3);
    o.scale.setScalar(0.85 + rnd(i + 360) * 0.45);
    o.updateMatrix();
    c.lerpColors(dark, light, Math.max(0, Math.min(1, 0.5 + out[1] * R * 0.5))).multiplyScalar(0.85 + rnd(i + 450) * 0.3);
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      v.set(x, y, 0).applyMatrix4(o.matrix);
      pos.push(v.x, v.y, v.z);
      v.set(out[0], out[1] + 0.35, out[2]).normalize(); // shade the crown as one round shape
      nor.push(v.x, v.y, v.z);
      col.push(c.r, c.g, c.b);
      uv.push((x + 1) / 2, (y + 1) / 2);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, data, size] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['uv', uv, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
  return g;
}
let leaves;
export function leafy() {
  if (leaves) return leaves;
  leaves = new THREE.MeshLambertMaterial({ vertexColors: true, map: foliage(), alphaTest: 0.45, side: THREE.DoubleSide });
  leaves.onBeforeCompile = (s) => { // light both sides of a leaf the same
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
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

const oldGate = () => join([ // the way through runs along z
  ...[-1, 1].map((s) => [box(6.4, 5.4, 7), '#a5785a', [5.2 * s, 2.7, 0]]),
  ...[-1, 1].map((s) => [arch(1.5, 2.7, 7.1), '#4a2f22', [5.2 * s, 0, 0]]),
  [box(4, 1.7, 7), '#a5785a', [0, 4.55, 0]], [box(17.4, 0.35, 7.6), '#8a6048', [0, 5.55, 0]],
  ...[-1, 1].flatMap((z) => [[box(17.2, 0.8, 0.3), '#b0866a', [0, 6.1, 3.5 * z]], [box(3.4, 0.7, 0.1), '#e2d3b0', [0, 4.7, 3.54 * z]]]),
  [box(6.4, 2.4, 4), '#caa679', [0, 6.9, 0]], [arch(1.3, 1.9, 4.1), '#3c2a20', [0, 5.8, 0]], [sweptRoof(9, 6, 2.1, '#7d4433'), '#fff', [0, 7.9, 0]],
]);

function cathedralFront() { // the west front with its twin towers; z = 0 is the front wall
  const stone = '#9a958a', trim = '#b8b2a4', dark = '#2f3338', parts = [];
  for (const s of [-1, 1]) {
    parts.push([box(6, 31, 6), stone, [7.2 * s, 15.5, -3]], [box(6.6, 0.5, 6.6), trim, [7.2 * s, 31, -3]]);
    for (const y of [9.5, 16.5, 23.5]) parts.push([box(6.4, 0.45, 6.4), trim, [7.2 * s, y, -3]]);
    for (const [y, h] of [[1.5, 5.5], [11, 4], [17.8, 4.4], [24.6, 5]]) {
      parts.push([arch(2.2, h, 6.1), dark, [7.2 * s, y, -3]], [arch(2.2, h, 6.1), dark, [7.2 * s, y, -3], [0, Math.PI / 2, 0]]);
    }
    for (const x of [-2.6, 2.6]) for (const z of [-5.6, -0.4]) parts.push([new THREE.ConeGeometry(0.5, 1.6, 4), trim, [7.2 * s + x, 32, z]]);
  }
  parts.push([box(8.6, 17, 5), stone, [0, 8.5, -3]], [gable(8.6, 5, 4), stone, [0, 17, -3]], [arch(3.4, 6, 5.2), '#4a3526', [0, 0, -3]],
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

function marketFront() { // five pointed gables and a name board; z = 0 is the front wall
  const cream = '#efe3c4', trim = '#c9b88f', dark = '#3b3a35', parts = [];
  for (let i = -2; i <= 2; i++) {
    const x = i * 11.4;
    parts.push([box(11.2, 11, 0.8), cream, [x, 5.5, 0.4]], [gable(11.4, 0.8, 5.5), cream, [x, 11, 0.4]], [gable(6.4, 1, 3), dark, [x, 11.9, 0.4]], [box(0.6, 11.4, 1.3), trim, [x - 5.7, 5.7, 0.5]]);
    for (const s of [-1, 0, 1]) parts.push([box(2.6, 3.6, 1), dark, [x + s * 3.3, 2, 0.4]], [box(2.6, 2.6, 1), '#5d6f6b', [x + s * 3.3, 8.6, 0.4]], [box(0.25, 2.6, 1.1), cream, [x + s * 3.3, 8.6, 0.4]]);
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
  const place = (shape, x, z, angle) => {
    const m = new THREE.Mesh(shape, paint);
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
    place(temple(), 144, 53.5, -0.15), place(oldGate(), GATE.x, GATE.z, GATE.angle),
    place(cathedralFront(), -196.9, 268.8, Math.atan2(0.861, -0.507)), place(operaFront(), 672.1, 770.5, Math.atan2(-0.963, -0.27)),
    place(statue(), 363.8, 413.2, -Math.PI / 2),
  );
  return group;
}

// A rounded body part: an outline of [radius, height] turned round, then flattened front to back.
const body = (outline, flat) => new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)), 16).scale(1, 1, flat);

// The player's bicycle: a plain city bike with a basket, and a rider in a conical hat.
export function bicycle() {
  const mesh = (parts) => { const m = new THREE.Mesh(join(parts), paint); m.castShadow = true; return m; };
  const wheel = () => mesh([[ring(0.33, 0.022, 26), '#1b1b1b'], [ring(0.305, 0.012, 26), '#c9ced1'], [tube(0.03, 0.03, 0.09), '#c9ced1', [0, 0, 0], [0, 0, Math.PI / 2]],
    ...Array.from({ length: 6 }, (_, i) => { const a = (i * Math.PI) / 6, y = Math.cos(a) * 0.3, z = Math.sin(a) * 0.3; return rod([0, -y, -z], [0, y, z], 0.004, '#c9ced1', 3); })]);
  const C = '#1f7f74', METAL = '#c9ced1';
  const bike = new THREE.Group(), front = new THREE.Group(), rider = new THREE.Group();
  const seat = [0, 0.86, -0.22], crank = [0, 0.3, 0], head = [0, 0.8, 0.42];
  bike.add(mesh([
    rod(crank, seat, 0.018, C), rod(crank, head, 0.02, C), rod([0, 0.42, 0.03], [0, 0.92, 0.4], 0.016, C),
    ...[-0.05, 0.05].flatMap((x) => [rod([x, 0.33, -0.5], [0, 0.72, -0.16], 0.011, C), rod([x, 0.33, -0.5], [x / 2, 0.3, 0], 0.011, C), rod([x * 1.6, 0.33, -0.5], [x * 2, 0.74, -0.62], 0.008, METAL)]),
    [box(0.17, 0.06, 0.27), '#4a2d1c', [0, 0.9, -0.24]], [box(0.17, 0.02, 0.4), METAL, [0, 0.75, -0.56]], [box(0.08, 0.05, 0.03), '#d3271b', [0, 0.68, -0.83]],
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
  const SHIRT = '#f3f0e8', TROUSERS = '#2c3547';
  rider.add(mesh([
    [body([[0.02, -0.04], [0.15, 0], [0.155, 0.1], [0.15, 0.2], [0.17, 0.34], [0.19, 0.43], [0.165, 0.5], [0.07, 0.55], [0, 0.555]], 0.68), SHIRT, [0, 0.98, -0.21], [0.24, 0, 0]],
    [body([[0, -0.12], [0.12, -0.1], [0.165, 0], [0.15, 0.08], [0, 0.1]], 0.85), TROUSERS, [0, 0.95, -0.22]], [body([[0.153, 0], [0.156, 0.035]], 0.72), '#6b4327', [0, 1.0, -0.21], [0.24, 0, 0]],
    [ball(0.062, 10), SHIRT, [-0.165, 1.385, -0.085]], [ball(0.062, 10), SHIRT, [0.165, 1.385, -0.085]], [tube(0.062, 0.07, 0.05, 12), '#dcd6c8', [0, 1.5, -0.055], [0.2, 0, 0]],
    [box(0.26, 0.3, 0.1), '#a8552f', [0, 1.24, -0.32], [0.22, 0, 0]], [box(0.2, 0.13, 0.04), '#8f4424', [0, 1.19, -0.385], [0.22, 0, 0]], rod([-0.1, 1.44, -0.2], [-0.12, 1.42, 0.02], 0.016, '#7a3a1e'), rod([0.1, 1.44, -0.2], [0.12, 1.42, 0.02], 0.016, '#7a3a1e'), // a small backpack
    [ball(0.112, 14), SKIN, [0, 1.63, 0.01]], [ball(0.119, 14), '#19130f', [0, 1.65, -0.02]], [tube(0.05, 0.06, 0.1), SKIN, [0, 1.52, -0.03]],
    [new THREE.ConeGeometry(0.31, 0.2, 28, 5), STRAW, [0, 1.79, 0], [0.08, 0, 0]], ...[0.1, 0.2, 0.3].map((r) => [new THREE.TorusGeometry(r, 0.004, 4, 28).rotateX(Math.PI / 2), '#b99a55', [0, 1.892 - r * 0.645, 0], [0.08, 0, 0]]), [new THREE.TorusGeometry(0.115, 0.01, 4, 14, Math.PI).rotateZ(Math.PI), '#c0392b', [0, 1.67, 0.02]],
  ]));
  bike.add(back, front, pedals, rider);

  const UP = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
  const limb = (r, c) => { const m = new THREE.Mesh(join([[tube(r, r * 0.85, 1, 8), c]]), paint); m.castShadow = true; bike.add(m); return m; };
  const stretch = (m, a, b) => {
    d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    m.scale.set(1, d.length(), 1);
    m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    m.quaternion.setFromUnitVectors(UP, d.normalize());
  };
  // Where a two-part limb bends: `sign` picks which side the knee or elbow goes.
  const bend = (a, b, l1, l2, sign) => {
    const dy = b[1] - a[1], dz = b[2] - a[2], len = Math.min(Math.hypot(dy, dz), l1 + l2 - 0.001);
    const along = (l1 * l1 - l2 * l2 + len * len) / (2 * len), out = Math.sqrt(Math.max(0, l1 * l1 - along * along)) * sign;
    return [(a[0] + b[0]) / 2, a[1] + (dy * along - dz * out) / len, a[2] + (dz * along + dy * out) / len];
  };
  const sides = [-1, 1].map((s) => ({ s, thigh: limb(0.075, TROUSERS), shin: limb(0.055, TROUSERS), foot: mesh([[box(0.09, 0.05, 0.24), '#7a4a2b', [0, 0.02, 0.04]]]), upper: limb(0.056, SHIRT), lower: limb(0.038, SKIN), hand: mesh([[ball(0.045, 8), SKIN]]), knee: mesh([[ball(0.066, 8), TROUSERS]]) }));
  for (const side of sides) bike.add(side.foot, side.hand, side.knee);

  bike.pose = (rolled, turned, steer) => { // metres rolled, pedal angle, handlebar angle
    back.rotation.x = fore.rotation.x = rolled / 0.35;
    pedals.rotation.x = turned;
    front.rotation.y = steer;
    for (const { s, thigh, shin, foot, upper, lower, hand, knee: cap } of sides) {
      const a = turned + (s > 0 ? Math.PI : 0), hip = [0.09 * s, 0.95, -0.2], sole = [0.12 * s, 0.3 + Math.cos(a) * 0.165, Math.sin(a) * 0.165], ankle = [sole[0], sole[1] + 0.09, sole[2] - 0.05];
      const knee = bend(hip, ankle, 0.42, 0.42, -1);
      stretch(thigh, hip, knee);
      stretch(shin, knee, ankle);
      foot.position.set(...sole);
      cap.position.set(...knee);
      const gx = 0.28 * s, gz = -0.25, grip = [gx * Math.cos(steer) + gz * Math.sin(steer), 1.05, 0.44 - gx * Math.sin(steer) + gz * Math.cos(steer)];
      const shoulder = [0.18 * s, 1.4, -0.08], elbow = [(shoulder[0] + grip[0]) / 2 + 0.05 * s, (shoulder[1] + grip[1]) / 2 - 0.06, (shoulder[2] + grip[2]) / 2 - 0.02];
      stretch(upper, shoulder, elbow);
      stretch(lower, elbow, grip);
      hand.position.set(...grip);
    }
  };
  bike.pose(0, 0, 0);
  return bike;
}

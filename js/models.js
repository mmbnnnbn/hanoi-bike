// Things built from simple shapes: the bicycle, motorbikes, trees, food stalls and landmarks.
// Every model faces +z, stands on y = 0 and is measured in metres.
import * as THREE from 'three';
import { treePicture } from './textures.js';
import { hash } from './world.js';

export const paint = new THREE.MeshLambertMaterial({ vertexColors: true });

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const tube = (r1, r2, h, n = 8) => new THREE.CylinderGeometry(r1, r2, h, n);
export const ball = (r, n = 8) => new THREE.SphereGeometry(r, n, Math.max(4, n - 2));
export const ring = (r, t, n = 18) => new THREE.TorusGeometry(r, t, n > 12 ? 6 : 4, n).rotateY(Math.PI / 2); // a wheel, rolling along z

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
export function rod(a, b, r, colour, n = 6) {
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
  leaves.wind = { value: 0 };
  leaves.onBeforeCompile = (s) => { s.uniforms.wind = leaves.wind; // the crown moves in the wind; light both sides of a leaf the same, let some light through, and hide leaves seen from their thin edge
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float wind;').replace('#include <begin_vertex>', `#include <begin_vertex>
      if (uv.x < .5) { vec3 root = instanceMatrix[3].xyz; float gust = .6 + .4 * sin(wind * .5 + root.x * .03); transformed += gust * vec3(sin(wind * 1.7 + root.z + position.y * 1.3), .5 * sin(wind * 2.3 + root.x + position.x * 2.1), cos(wind * 1.5 + root.x + position.z * 1.7)) * .11; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
      .replace('#include <emissivemap_fragment>', 'if (vMapUv.x < .5) { if (abs(dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), normalize(vViewPosition))) < .3) discard; totalEmissiveRadiance += diffuseColor.rgb * vec3(.2, .22, .06); }');
  };
  return leaves;
}

// A lakeside bench, facing +z.
export const bench = () => join([[box(1.7, 0.07, 0.42), '#8d8a82', [0, 0.36, 0]], [box(1.7, 0.42, 0.06), '#97948b', [0, 0.68, -0.22], [-0.16, 0, 0]], ...[-0.68, 0.68].flatMap((x) => [[box(0.12, 0.34, 0.38), '#7d7a72', [x, 0.17, 0]], [box(0.08, 0.5, 0.07), '#7d7a72', [x, 0.56, -0.24]]])]);
// Balloons on strings for the children by the lake, and a bicycle loaded with flowers.
export const balloons = () => join(Array.from({ length: 22 }, (_, i) => { const a = i * 2.4, r = 0.17 * Math.sqrt(i), x = Math.cos(a) * r, z = Math.sin(a) * r, y = 2.75 - r * r * 0.5 + (i % 3) * 0.12; return [[new THREE.SphereGeometry(0.17, 7, 6).scale(1, 1.15, 1), ['#e23b4e', '#f3c331', '#3f8fd8', '#ef7fb2', '#63b558', '#f4f2ea', '#8b5cc0'][i % 7], [x, y, z]], rod([x, y - 0.16, z], [0, 1.15, 0], 0.004, '#d8d6cf', 3)]; }).flat());
export function flowerBike() {
  const steel = '#3a4148', parts = [-0.55, 0.55].flatMap((z) => [[ring(0.33, 0.02, 20), '#1b1b1b', [0, 0.33, z]], rod([0, 0.33, z], [0, 0.86, z * 0.75], 0.016, steel)]);
  parts.push(rod([0, 0.86, -0.41], [0, 0.34, 0], 0.016, steel), rod([0, 0.86, 0.41], [0, 0.34, 0], 0.016, steel), rod([-0.28, 1.02, 0.34], [0.28, 1.02, 0.34], 0.013, steel), [box(0.18, 0.06, 0.26), '#33241b', [0, 0.92, -0.2]]);
  for (const [x, y, z] of [[-0.36, 0.72, -0.62], [0.36, 0.72, -0.62], [0, 1.0, -0.66]]) {
    parts.push([tube(0.27, 0.2, 0.42, 9), '#b98f53', [x, y - 0.25, z]]);
    for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.07 * Math.sqrt(i); parts.push([ball(0.075, 5), [['#e2557c', '#f4f0e6'], ['#f0c541', '#ef8a2c'], ['#d22f3d', '#f3a9c0']][(x > 0) + 2 * (x === 0)][i % 2], [x + Math.cos(a) * r, y + 0.13 - r * r, z + Math.sin(a) * r]]); }
    parts.push([ball(0.24, 7), '#4c7434', [x, y - 0.04, z]]);
  }
  return join(parts);
}
// The soup pot of a street kitchen, on its coal stove.
export const pot = () => join([[tube(0.2, 0.17, 0.3, 10), '#8a5a3e', [0, 0.15, 0]], [tube(0.25, 0.23, 0.42, 14), '#b9bec1', [0, 0.5, 0]], [tube(0.23, 0.23, 0.02, 14), '#8f5a2e', [0, 0.71, 0]], [new THREE.TorusGeometry(0.25, 0.014, 4, 14).rotateX(Math.PI / 2), '#d5d9dc', [0, 0.72, 0]], rod([0.1, 0.7, 0], [0.32, 0.98, 0.05], 0.012, '#d5d9dc')]);

export const streetLamp = () => { // green iron, two lanterns
  const iron = '#1f3d33', arm = (s) => [rod([0, 4.2, 0], [0.55 * s, 4.45, 0], 0.03, iron), [tube(0.17, 0.09, 0.42, 6), '#fff4d8', [0.55 * s, 4.2, 0]], [new THREE.ConeGeometry(0.22, 0.2, 6), iron, [0.55 * s, 4.52, 0]]];
  return join([[tube(0.16, 0.24, 0.8), iron, [0, 0.4, 0]], [tube(0.05, 0.08, 3.7), iron, [0, 2.6, 0]], [ball(0.09, 6), iron, [0, 4.5, 0]], ...arm(1), ...arm(-1)]);
};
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

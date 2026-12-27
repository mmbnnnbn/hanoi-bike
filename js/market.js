// The weekend night market of Hàng Đào and Đồng Xuân, the everyday food market of Gia Ngư and Hàng Bè, and food carts all over the Old Quarter.
import * as THREE from 'three';
import { ball, box, join, rod, tube } from './models.js';
import { night } from './textures.js';
import { hash } from './world.js';

export const NIGHT_STREETS = /^Phố (Hàng Đào|Hàng Ngang|Hàng Đường|Đồng Xuân)$/;
const FOOD_STREETS = /^(Phố (Gia Ngư|Hàng Bè|Cầu Đông|Thanh Hà|Cao Thắng|Nguyễn Thiện Thuật)|Ngõ Đồng Xuân)$/;

// Things under a bulb: they glow at night as if the lamp above them lit them. Pure white is the bulb itself.
const lit = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
lit.onBeforeCompile = (s) => {
  s.uniforms.night = night;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float high;').replace('#include <begin_vertex>', '#include <begin_vertex>\nhigh = position.y;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float night; varying float high;')
    .replace('#include <emissivemap_fragment>', 'float bulb = step(2.94, vColor.r + vColor.g + vColor.b);\ntotalEmissiveRadiance += night * (diffuseColor.rgb * vec3(1., .8, .56) * (.06 + .3 * smoothstep(0., 1.6, high)) + bulb * vec3(3., 2.5, 1.7));');
};

const CLOTH = ['#d8344a', '#f2efe4', '#23406b', '#e8b92c', '#3a8a6a', '#e58aa8', '#1d1f22', '#7b4fa0', '#e2702a', '#8fb7d8'];
const heap = (x, y, z, r, colour, colour2, n = 11, size = 0.07) => [[tube(r, r * 0.72, 0.16, 10), '#b58a4c', [x, y + 0.08, z]], [ball(r * 0.9, 8), colour, [x, y - r * 0.42 + 0.1, z]], ...Array.from({ length: n }, (_, i) => { const a = i * 2.4, q = r * 0.8 * Math.sqrt(i / n); return [ball(size, 5), i % 3 ? colour : colour2, [x + Math.cos(a) * q, y + 0.17 + (r - q) * 0.28, z + Math.sin(a) * q]]; })];
const table = (w, d, h, colour) => [[box(w, 0.06, d), colour, [0, h, 0]], [box(w + 0.02, h * 0.75, 0.02), colour, [0, h * 0.62, d / 2]], [box(w + 0.02, h * 0.75, 0.02), colour, [0, h * 0.62, -d / 2]]];

// Far away the small things on a table cannot be seen, so that version leaves them out.
let far = false;
const pack = (parts) => join(far ? parts.filter(([shape]) => { shape.computeBoundingSphere(); return shape.boundingSphere.radius > 0.125; }) : parts);
// A market tent open on both sides (±z). `x` runs along the street.
function tent(canopy, edge, goods) {
  const parts = [], W = 1.3, D = 0.98;
  for (const [x, z] of [[-W, -D], [W, -D], [-W, D], [W, D]]) parts.push([tube(0.025, 0.025, 2.35, 5), '#aeb4b6', [x, 1.17, z]]);
  const top = new THREE.ConeGeometry(1, 0.62, 4, 1, true).rotateY(Math.PI / 4).scale((W + 0.12) * Math.SQRT2, 1, (D + 0.14) * Math.SQRT2);
  parts.push([top, canopy, [0, 2.66, 0]]);
  for (const s of [-1, 1]) parts.push([box(W * 2 + 0.24, 0.24, 0.02), edge, [0, 2.26, s * (D + 0.13)]], [box(0.02, 0.24, D * 2 + 0.26), edge, [s * (W + 0.12), 2.26, 0]], ...[-0.65, 0.65].flatMap((x) => [rod([x, 2.36, s * 0.55], [x, 2.12, s * 0.55], 0.008, '#222', 3), [ball(0.055, 7), '#ffffff', [x, 2.07, s * 0.55]]]));
  return pack([...parts, ...goods]);
}
// A shirt on a hanger, seen from the end of the rail: sloping shoulders, sleeves that hang, a hem that flares.
const cut = new THREE.Shape([[-0.07, 0.3], [-0.2, 0.24], [-0.34, 0.02], [-0.25, -0.04], [-0.18, 0.08], [-0.2, -0.36], [0.2, -0.36], [0.18, 0.08], [0.25, -0.04], [0.34, 0.02], [0.2, 0.24], [0.07, 0.3], [0, 0.25]].map(([x, y]) => new THREE.Vector2(x, y)));
const cloth = new THREE.ExtrudeGeometry(cut, { depth: 0.03, bevelEnabled: false }).rotateY(Math.PI / 2);
const shirt = (x, y, z, c) => [[cloth.clone(), c, [x, y, z], [0, (x * 7) % 0.5, 0]], rod([x, y + 0.27, z], [x, y + 0.42, z], 0.008, '#8b8f92', 3)];
const STALLS = [
  () => tent('#e2702a', '#f0a03a', [...table(2.4, 1.1, 0.8, '#c9342c'), ...[-1, 1].flatMap((s) => [rod([-1.2, 1.95, s * 0.82], [1.2, 1.95, s * 0.82], 0.015, '#c8ccd0', 5), ...Array.from({ length: 12 }, (_, i) => shirt(-1.1 + i * 0.2, 1.52, s * 0.82, CLOTH[(i * 3 + (s > 0 ? 4 : 0)) % 10])).flat()]), ...Array.from({ length: 14 }, (_, i) => [box(0.3, 0.07 + (i % 4) * 0.04, 0.26), CLOTH[(i * 7) % 10], [-1 + (i % 7) * 0.33, 0.88, i < 7 ? 0.3 : -0.3]])]),
  () => tent('#c3272b', '#e8b92c', [...table(2.4, 1.3, 0.78, '#2f6fa8'), ...Array.from({ length: 24 }, (_, i) => [new THREE.SphereGeometry(0.13, 7, 6).scale(1, 1.1, 0.9), CLOTH[(i * 3) % 10], [-1.05 + (i % 8) * 0.3, 0.93, -0.42 + Math.floor(i / 8) * 0.42]]), ...Array.from({ length: 24 }, (_, i) => [ball(0.06, 5), CLOTH[(i * 3) % 10], [-1.05 + (i % 8) * 0.3 + (i % 2 ? 0.07 : -0.07), 1.08, -0.42 + Math.floor(i / 8) * 0.42]]), ...Array.from({ length: 10 }, (_, i) => [ball(0.15, 7), CLOTH[(i * 7 + 2) % 10], [-1.1 + i * 0.245, 1.8 - (i % 3) * 0.16, i % 2 ? 0.85 : -0.85]])]), // soft toys
  () => tent('#e2702a', '#c9342c', [...table(2.4, 1.2, 0.82, '#d9d9d4'), ...[-1, 1].flatMap((s) => [[box(1.05, 0.12, 0.42), '#33302c', [-0.6, 0.93, s * 0.3]], [box(0.95, 0.03, 0.34), '#d8481a', [-0.6, 1.0, s * 0.3]], ...Array.from({ length: 9 }, (_, i) => rod([-1.02 + i * 0.105, 1.04, s * 0.08], [-1.02 + i * 0.105, 1.07, s * 0.58], 0.026, ['#a8542a', '#d9892b', '#7c3a1c'][i % 3], 5)), ...Array.from({ length: 8 }, (_, i) => rod([0.2 + i * 0.12, 0.88, s * 0.35], [0.2 + i * 0.12, 1.22, s * 0.3], 0.035, ['#e8b13c', '#d8344a', '#e58a3a'][i % 3], 5))]), [box(2.2, 0.42, 0.04), '#c9342c', [0, 1.78, 0.9]], [box(2, 0.2, 0.05), '#ffe28a', [0, 1.78, 0.905]], [box(2.2, 0.42, 0.04), '#c9342c', [0, 1.78, -0.9]], [box(2, 0.2, 0.05), '#ffe28a', [0, 1.78, -0.905]]]), // grilled skewers
  () => tent('#2f6fa8', '#f2efe4', [...table(2.4, 1.3, 0.76, '#7b1f4b'), ...Array.from({ length: 12 }, (_, i) => [box(0.3, 0.34, 0.12), ['#8a5a34', '#c98f4a', '#1d1f22', '#b5402f', '#3a8a6a', '#e5c98a'][i % 6], [-1 + (i % 6) * 0.4, 1, i < 6 ? 0.35 : -0.35]]), ...Array.from({ length: 12 }, (_, i) => [new THREE.TorusGeometry(0.1, 0.012, 3, 8, Math.PI), '#3a2a1c', [-1 + (i % 6) * 0.4, 1.17, i < 6 ? 0.35 : -0.35]]), ...Array.from({ length: 10 }, (_, i) => [box(0.28, 0.36, 0.1), CLOTH[(i * 3 + 1) % 10], [-1.05 + (i % 5) * 0.52, 1.7, i < 5 ? 0.9 : -0.9]])]), // bags
  () => tent('#e8b92c', '#c9342c', [...table(2.4, 1.2, 0.78, '#8f1d1d'), ...Array.from({ length: 12 }, (_, i) => [new THREE.SphereGeometry(0.17, 9, 7).scale(1, i % 3 ? 0.85 : 1.3, 1), ['#d3201a', '#e8b92c', '#e2557c', '#3f8fd8', '#4f9f58'][i % 5], [-1.1 + (i % 6) * 0.44, 1.82 - (i % 2) * 0.2, i < 6 ? 0.8 : -0.8]]), ...Array.from({ length: 16 }, (_, i) => [box(0.2, 0.16 + (i % 3) * 0.08, 0.2), CLOTH[(i * 3 + 5) % 10], [-1.05 + (i % 8) * 0.3, 0.92, i < 8 ? 0.32 : -0.32]])]), // lanterns
  () => tent('#3a8a6a', '#f2efe4', [...table(2.4, 1.3, 0.72, '#d8d4c8'), ...[[-0.85, 0.34, '#e2702a', '#f0a03a'], [-0.28, 0.34, '#7cae3c', '#a5cc58'], [0.3, 0.34, '#d8344a', '#f07a5a'], [0.87, 0.34, '#f2d14a', '#e8b92c'], [-0.85, -0.34, '#a8325a', '#d8344a'], [-0.28, -0.34, '#f0a03a', '#f2d14a'], [0.3, -0.34, '#5f8f34', '#7cae3c'], [0.87, -0.34, '#d8344a', '#a82030']].flatMap(([x, z, a, b]) => heap(x, 0.75, z, 0.26, a, b))]), // fruit
  () => tent('#c3272b', '#f2efe4', [...table(2.4, 1.3, 0.62, '#23406b'), ...Array.from({ length: 36 }, (_, i) => [box(0.09, 0.08, 0.24), ['#f2efe4', '#1d1f22', '#8a5a34', '#d8344a'][(i >> 1) % 4], [-1.08 + (i % 18) * 0.127, 0.7, i < 18 ? 0.36 : -0.36]]), ...Array.from({ length: 6 }, (_, i) => [new THREE.ConeGeometry(0.27, 0.16, 14), '#e6cf94', [-1 + (i % 3) * 1, 1.78, i < 3 ? 0.9 : -0.9], [i < 3 ? 1.2 : -1.2, 0, 0]])]), // shoes and conical hats
];
// The day market: food laid out on the ground or on a low table under a parasol.
const parasol = (x, z, c) => [[tube(0.022, 0.022, 2.3, 5), '#c8ccd0', [x, 1.15, z]], [new THREE.ConeGeometry(1.15, 0.42, 8, 1, true), c, [x, 2.4, z]], rod([x, 2.2, z], [x, 2.02, z], 0.008, '#222', 3), [ball(0.05, 7), '#ffffff', [x, 1.98, z]]];
const GROUND = {
  greens: () => pack([[-0.7, 0.1, '#4f8f34', '#7cae3c'], [-0.15, 0.2, '#e2702a', '#f0a03a'], [0.42, 0.08, '#d8344a', '#a82030'], [0.95, 0.2, '#e9efd8', '#a5cc58'], [-0.45, -0.45, '#6d3f7a', '#8d5a9a'], [0.15, -0.42, '#5f8f34', '#3f6b2c'], [0.75, -0.45, '#f2d14a', '#e8b92c']].flatMap(([x, z, a, b]) => heap(x, 0, z, 0.27, a, b, 12, 0.085))),
  fruit: () => pack([...table(2, 0.95, 0.62, '#3f7fb0'), ...[[-0.7, 0.2, '#e2702a', '#f0a03a'], [-0.05, 0.2, '#d8344a', '#f07a5a'], [0.62, 0.2, '#a5cc58', '#7cae3c'], [-0.4, -0.27, '#f2d14a', '#e8b92c'], [0.3, -0.27, '#a8325a', '#d8344a']].flatMap(([x, z, a, b]) => heap(x, 0.64, z, 0.27, a, b)), ...parasol(-0.9, -0.55, '#c9342c')]),
  cooked: () => pack([...table(2.1, 1, 0.76, '#d9d9d4'), ...Array.from({ length: 8 }, (_, i) => { const x = -0.75 + (i % 4) * 0.5, z = i < 4 ? 0.25 : -0.25; return [[tube(0.21, 0.15, 0.11, 12), '#c8ccd0', [x, 0.84, z]], [tube(0.19, 0.19, 0.03, 12), ['#a8481c', '#d98a2b', '#6d2a14', '#5f8f34'][(i * 3) % 4], [x, 0.89, z]], ...[0, 1, 2, 3].map((k) => [ball(0.05, 5), ['#7c3a1c', '#f0c23c', '#c8371f', '#8fb75a'][(i * 3) % 4], [x + Math.cos(k * 1.6) * 0.09, 0.92, z + Math.sin(k * 1.6) * 0.09]])]; }).flat(), [box(2.1, 0.5, 0.03), '#f0c21c', [0, 0.45, 0.52]], [box(1.8, 0.2, 0.035), '#b3201c', [0, 0.47, 0.525]], ...parasol(0.9, -0.6, '#2f6fa8')]),
  sacks: () => pack([...Array.from({ length: 6 }, (_, i) => { const x = -0.8 + (i % 3) * 0.55, z = i < 3 ? 0.2 : -0.3; return [[tube(0.24, 0.26, 0.5, 10), ['#d9cda8', '#c9b98a', '#e4dcc0'][i % 3], [x, 0.25, z]], [new THREE.TorusGeometry(0.23, 0.05, 5, 12).rotateX(Math.PI / 2), '#efe6cc', [x, 0.5, z]], [tube(0.21, 0.21, 0.03, 10), ['#8a4a20', '#d8b25a', '#7a2018', '#e9e2cc', '#3f3226', '#b86a2a'][i], [x, 0.51, z]]]; }).flat(), ...Array.from({ length: 5 }, (_, i) => [new THREE.CapsuleGeometry(0.12, 0.3, 3, 8).rotateZ(1.57), '#dcd3c0', [0.95, 0.12 + (i % 3) * 0.2, -0.3 + (i % 2) * 0.32]])]),
};
// A pushcart with a glass box: bánh mì, xôi or roast duck.
const cart = () => pack([[box(1.25, 0.62, 0.62), '#c9d0d3', [0, 0.72, 0]], [box(1.32, 0.05, 0.7), '#e4e8ea', [0, 1.05, 0]], [box(1.1, 0.34, 0.02), '#c9342c', [0, 0.74, 0.32]], [box(0.9, 0.14, 0.03), '#ffe28a', [0, 0.74, 0.325]], ...[[-0.55, 0.28], [0.55, 0.28], [-0.55, -0.28], [0.55, -0.28]].map(([x, z]) => [box(0.03, 0.62, 0.03), '#aeb6b8', [x, 1.38, z]]), [box(1.2, 0.04, 0.64), '#aeb6b8', [0, 1.7, 0]], [box(1.1, 0.02, 0.56), '#dfe5e6', [0, 1.36, 0]],
  ...Array.from({ length: 16 }, (_, i) => [new THREE.CapsuleGeometry(0.045, 0.15, 3, 7).rotateX(1.57), i % 2 ? '#d99a4a' : '#c98432', [-0.46 + (i % 8) * 0.13, i < 8 ? 1.12 : 1.42, i < 8 ? 0.1 : 0.05]]), [ball(0.045, 7), '#ffffff', [0, 1.63, 0]], ...[-0.45, 0.45].flatMap((x) => [[new THREE.TorusGeometry(0.2, 0.025, 5, 14).rotateY(Math.PI / 2), '#1b1b1b', [x * 1.4, 0.22, 0]]]), [new THREE.ConeGeometry(1.05, 0.36, 8, 1, true), '#e2702a', [0, 2.35, 0]], rod([0.5, 1.7, 0], [0, 2.4, 0], 0.02, '#aeb6b8')]);

function copies(shape, spots) {
  const m = new THREE.InstancedMesh(shape, lit, spots.length), o = new THREE.Object3D();
  spots.forEach(([x, z, angle], i) => { o.position.set(x, 0, z); o.rotation.y = angle; o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.castShadow = m.receiveShadow = true;
  m.computeBoundingSphere();
  return m;
}
const byBlock = (spots) => Object.values(Object.groupBy(spots, ([x, z]) => `${Math.floor(x / 45)},${Math.floor(z / 45)}`));

// Returns what to draw, who stands there and where the bulbs hang. `along` walks down a street in equal steps.
export function markets(world, along, carts) {
  const always = new THREE.Group(), evening = new THREE.Group(), folk = [], bulbs = [], stalls = STALLS.map(() => []), ground = Object.fromEntries(Object.keys(GROUND).map((k) => [k, []])), kinds = Object.keys(GROUND);
  let n = 0;
  for (const road of world.roads) {
    if (road.kind > 2) continue;
    if (NIGHT_STREETS.test(road.name)) {
      road.market = true;
      for (const [x, z, dx, dz] of along(road.line, 3.1, 2.6)) {
        if (world.roads.some((q) => q.kind < 2 && !NIGHT_STREETS.test(q.name) && q.line.some((p) => Math.hypot(p[0] - x, p[1] - z) < 7))) continue; // gaps where other streets cross
        const i = n++, turn = Math.atan2(dx, dz) + Math.PI / 2, nx = -dz, nz = dx;
        stalls[(i * 3 + (i >> 2)) % STALLS.length].push([x, z, turn]);
        world.addNightWall(x - dx * 1.1, z - dz * 1.1, x + dx * 1.1, z + dz * 1.1, 1);
        bulbs.push([x, 2.1, z]);
        const side = i % 2 ? 1 : -1;
        folk.push([x + nx * 0.3 * side + dx * 1.42, z + nz * 0.3 * side + dz * 1.42, Math.atan2(nx * side, nz * side), 'talk', [2, 0, 6, 3][i % 4], 'night', true]);
        for (const [s, k] of [[1, 0], [-1, 1], [1, 2]]) if (hash(i, k + 3) < 0.55) folk.push([x + nx * 1.4 * s + dx * (hash(k, i) - 0.5) * 1.7, z + nz * 1.4 * s + dz * (hash(k, i) - 0.5) * 1.7, Math.atan2(-nx * s, -nz * s) + (hash(i, k) - 0.5), hash(i, k + 9) < 0.15 ? 'photo' : 'talk', Math.floor(hash(k + 1, i) * 8), 'night']);
      }
    } else if (FOOD_STREETS.test(road.name) || (road.name === 'Phố Đinh Liệt' && road.line[0][1] > -262)) {
      for (const [x, z, dx, dz] of along(road.line, 3, 5)) for (const s of [-1, 1]) {
        const h = hash(x * s, z);
        if (h > 0.72) continue;
        const o = (road.width / 2 + (road.kind < 2 ? 0.55 : -0.65)) * s, p = [x - dz * o, z + dx * o], face = Math.atan2(dz * s, -dx * s);
        if (world.collide({ x: p[0], z: p[1] }, 0.75)) continue;
        const kind = kinds[Math.floor(h * 97) % kinds.length], back = 0.85;
        ground[kind].push([...p, face]);
        world.addPost(...p, 0.85);
        bulbs.push([p[0], 1.98, p[1]]);
        folk.push([p[0] - Math.sin(face) * back, p[1] - Math.cos(face) * back, face, kind === 'greens' || kind === 'sacks' ? 'sit' : 'talk', 2, undefined, true]);
        if (hash(z, x * s) < 0.6 && road.kind < 2) folk.push([p[0] + Math.sin(face) * 1.05, p[1] + Math.cos(face) * 1.05, face + Math.PI, 'talk', Math.floor(hash(z + 2, x) * 8)]);
      }
    }
  }
  const details = []; // every block twice: all the goods close by, only tables and roofs further off
  function place(make, all, group) {
    far = false; const fine = make();
    far = true; const rough = make();
    for (const spots of byBlock(all)) for (const [shape, reach, from] of [[fine, 60, -1], [rough, 190, 60]]) {
      const mesh = copies(shape, spots), at = (i) => (Math.floor(spots[0][i] / 45) + 0.5) * 45;
      mesh.castShadow = from < 0;
      details.push({ mesh, reach, from, x: at(0), z: at(1), spots, look: details.length });
      group.add(mesh);
    }
  }
  STALLS.forEach((make, i) => place(make, stalls[i], evening));
  for (const k of kinds) place(GROUND[k], ground[k], always);
  place(cart, carts, always);
  for (const [x, z] of carts) bulbs.push([x, 1.65, z]);

  // The lit gate at the lake end of Hàng Đào.
  const c = Object.assign(document.createElement('canvas'), { width: 1024, height: 256 }), g = c.getContext('2d');
  g.fillStyle = '#5c0d0d'; g.fillRect(0, 0, 1024, 256); g.strokeStyle = '#ffcf4a'; g.lineWidth = 12; g.strokeRect(10, 10, 1004, 236); g.fillStyle = '#ff5a48'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '800 92px Arial'; g.fillText('CHỢ ĐÊM', 512, 78, 960); g.fillStyle = '#ffd76a'; g.font = '800 84px Arial'; g.fillText('HÀNG ĐÀO – ĐỒNG XUÂN', 512, 180, 960);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const arch = new THREE.Group(), first = world.nearestRoad(26, -168, 1), glow = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide });
  arch.add(Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.6), glow)), new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.6).rotateY(Math.PI), glow));
  arch.children[0].position.set(0, 5.3, 0.06); arch.children[1].position.set(0, 5.3, -0.06);
  arch.add(new THREE.Mesh(join([-4.4, 4.4].flatMap((x) => [[box(0.35, 6.2, 0.35), '#8f1d1d', [x, 3.1, 0]], ...Array.from({ length: 8 }, (_, i) => [ball(0.06, 5), '#ffffff', [x, 0.8 + i * 0.7, 0.2]])]).concat([[box(9.2, 0.18, 0.12), '#d9a93a', [0, 6.2, 0]], [box(9.2, 0.18, 0.12), '#d9a93a', [0, 4.4, 0]]])), lit));
  arch.position.set(first.x, 0, first.z);
  arch.rotation.y = Math.atan2(first.dx, first.dz);
  evening.add(arch);
  return { always, evening, folk, bulbs, details };
}

// Strings of silk lanterns from house to house across the narrow streets of the Old Quarter.
const silk = new THREE.MeshLambertMaterial({ vertexColors: true });
silk.onBeforeCompile = (s) => {
  s.uniforms.night = night;
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float night;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * (.12 + night * vec3(1.7, 1.25, .9));');
};
export function lanterns(world, along, details, glow) {
  const group = new THREE.Group(), lines = [], colours = [['#e0301e', [0.5, 0.12, 0.05]], ['#f2a51f', [0.5, 0.27, 0.07]], ['#f4cf62', [0.48, 0.34, 0.13]], ['#e8622a', [0.5, 0.18, 0.05]]], spots = colours.map(() => []);
  let n = 0;
  for (const road of world.roads) {
    if (road.kind !== 1 || road.width > 8.5 || !road.name) continue;
    for (const [x, z, dx, dz] of along(road.line, 19)) {
      if (x < -430 || x > 330 || z < -880 || z > -70) continue;
      const half = road.width / 2 + 3.2, i = n++, end = (s) => [x - dz * half * s, z + dx * half * s];
      if (![-1, 1].every((s) => { const [X, Z] = end(s * 2.2); return world.blocked(x, z, X, Z); })) continue; // only where houses stand on both sides
      for (let k = 0, last; k <= 8; k++) {
        const t = k / 4 - 1, y = 6.1 - 0.75 * (1 - t * t), q = [x - dz * half * t, y, z + dx * half * t];
        if (last) lines.push(...last, ...q);
        last = q;
        if (k === 0 || k === 8) continue;
        const c = (i + k) % 4;
        spots[c].push([q[0], q[2], i + k, y - 0.32]);
        glow.add1(q[0], y - 0.32, q[2], 0.85, ...colours[c][1]);
      }
      glow.add1(x, 0.06, z, 5.5, 0.09, 0.042, 0.014, true);
    }
  }
  colours.forEach(([colour], c) => {
    const shape = join([[new THREE.SphereGeometry(0.21, 9, 7).scale(1, 0.92, 1), colour, [0, 0, 0]], [tube(0.09, 0.09, 0.05, 7), '#c9952e', [0, 0.2, 0]], [tube(0.09, 0.09, 0.05, 7), '#c9952e', [0, -0.2, 0]], [tube(0.012, 0.045, 0.24, 5), '#d8a33a', [0, -0.34, 0]]]);
    for (const some of byBlock(spots[c])) {
      const m = new THREE.InstancedMesh(shape, silk, some.length), o = new THREE.Object3D();
      some.forEach(([x, z, turn, y], i) => { o.position.set(x, y, z); o.rotation.y = turn; o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
      m.computeBoundingSphere();
      details.push({ mesh: m, reach: 170, from: -1, x: some[0][0], z: some[0][1] });
      group.add(m);
    }
  });
  group.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3)), new THREE.LineBasicMaterial({ color: '#3a2a20' })));
  return group;
}

// Light you can see but that lights nothing: a soft pool on the ground and a halo round every lamp. One draw call for all of them.
export function makeGlow(count) {
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2)), at = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4), tint = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  g.setAttribute('at', at); g.setAttribute('tint', tint); g.instanceCount = 0;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { night, reach: { value: 230 } },
    vertexShader: `attribute vec4 at, tint; uniform float night, reach; varying vec2 v; varying vec3 c;
      void main() { v = position.xy; vec4 e; if (tint.w > .5) e = viewMatrix * vec4(at.xyz + vec3(position.x, 0., -position.y) * at.w, 1.); else { e = viewMatrix * vec4(at.xyz, 1.); e.xy += position.xy * at.w; e.xyz *= .985; }
        c = tint.rgb * night * (1. - smoothstep(reach * .5, reach, -e.z)); gl_Position = night < .01 || e.z > 12. || -e.z > reach ? vec4(2., 2., 2., 1.) : projectionMatrix * e; }`,
    fragmentShader: `varying vec2 v; varying vec3 c; void main() { float d = 1. - length(v); if (d <= 0.) discard; gl_FragColor = vec4(c * d * d, 1.);
      #ifdef TONE_MAPPING // drawn straight to the screen, where faint light looks brighter: fade it out sooner so no edge shows
        gl_FragColor.rgb = c * .85 * pow(d, 3.4);
      #endif
      #include <colorspace_fragment>
    }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 6;
  m.add1 = (x, y, z, size, r, gr, b, flat) => { const i = g.instanceCount; if (i >= count) return; at.setXYZW(i, x, y, z, size); tint.setXYZW(i, r, gr, b, flat ? 1 : 0); g.instanceCount++; at.needsUpdate = tint.needsUpdate = true; };
  m.clear = () => { g.instanceCount = 0; };
  return m;
}

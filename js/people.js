// People and motorbikes. The shapes come from Blender (tools/art). Every pose of a person is stored as plain points in a
// texture, so one draw call shows many people, each in the middle of a different step.
import * as THREE from 'three';
import { file, image } from './files.js';

const WIDE = 2048, REACH = 2.2; // texture width; points are stored as whole numbers up to 2.2 m
const unzip = async (name) => new Response((await file(`${name}.bin.gz`)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
const picture = async (name) => { const t = new THREE.Texture(await image(name)); t.needsUpdate = true; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

export let info; // sizes, pose numbers and head positions

function personShape(raw, { vertices, frames }) {
  const poses = new Int16Array(WIDE * Math.ceil((vertices * frames) / WIDE) * 4);
  poses.set(new Int16Array(raw, 0, vertices * frames * 4));
  const texture = new THREE.DataTexture(poses, WIDE, poses.length / 4 / WIDE, THREE.RGBAIntegerFormat, THREE.ShortType);
  texture.internalFormat = 'RGBA16I';
  texture.needsUpdate = true;
  const g = new THREE.BufferGeometry(), at = vertices * frames * 8;
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: vertices * 3 }, (_, i) => (poses[Math.floor(i / 3) * 4 + (i % 3)] * REACH) / 32767), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(raw, at, vertices * 2), 2, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(raw, at + vertices * 4), 1));
  return { g, poses: texture, vertices };
}
// The vertex program looks up two poses and mixes them. `pose` = first pose, second pose, how much of the second. The player's
// rider also mixes in the same two poses with the handlebar turned further, `pose.w` of them.
function posed(material, shape) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { poses: { value: shape.poses }, points: { value: shape.vertices } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      uniform highp isampler2D poses; uniform int points; attribute vec4 pose; attribute vec3 cloth; varying vec3 vCloth; vec3 spot, side;
      ivec4 look(float f) { int i = int(f + .5) * points + gl_VertexID; return texelFetch(poses, ivec2(i % ${WIDE}, i / ${WIDE}), 0); }
      vec3 unpack(int w) { int u = w + 32768; vec2 o = vec2(u >> 8, u & 255) / 255. * 2. - 1.; vec3 n = vec3(o, 1. - abs(o.x) - abs(o.y)); if (n.z < 0.) n.xy = (1. - abs(n.yx)) * vec2(n.x < 0. ? -1. : 1., n.y < 0. ? -1. : 1.); return normalize(n); }
      void blend(float a, float b) {
        ivec4 A = look(a), B = look(b); spot = mix(vec3(A.xyz), vec3(B.xyz), pose.z); side = mix(unpack(A.w), unpack(B.w), pose.z);
        if (pose.w > 0.) { A = look(a + 12.); B = look(b + 12.); spot = mix(spot, mix(vec3(A.xyz), vec3(B.xyz), pose.z), pose.w); side = mix(side, mix(unpack(A.w), unpack(B.w), pose.z), pose.w); }
      }`)
      .replace('void main() {', 'void main() { vCloth = cloth; blend(pose.x, pose.y);')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = side;')
      .replace('#include <begin_vertex>', `vec3 transformed = spot * ${REACH / 32767};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCloth;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nif (vMapUv.x < .5 && vMapUv.y < .5) diffuseColor.rgb *= vCloth;'); // each person's clothes get their own shade
  };
  return material;
}
function personMesh(shape, map, count) {
  const g = shape.g.clone(), m = new THREE.InstancedMesh(g, posed(new THREE.MeshLambertMaterial({ map, alphaTest: 0.35, side: THREE.DoubleSide }), shape), count);
  g.setAttribute('pose', new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('cloth', new THREE.InstancedBufferAttribute(new Float32Array(count * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage));
  m.customDepthMaterial = posed(new THREE.MeshDepthMaterial(), shape);
  return ready(m);
}
const ready = (m) => { m.count = 0; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m; };

function bikeShape(raw, { vertices }) {
  const pos = new Int16Array(raw, 0, vertices * 4), nor = new Int8Array(raw, vertices * 8, vertices * 4), col = new Uint8Array(raw, vertices * 12, vertices * 4), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: vertices * 3 }, (_, i) => (pos[Math.floor(i / 3) * 4 + (i % 3)] * 1.3) / 32767), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('finish', new THREE.BufferAttribute(col, 4, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(raw, vertices * 16), 1));
  return g;
}
// Glossy paint and chrome: a cheap mirror of a bright sky above and a dark street below.
const enamel = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
enamel.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 finish; varying vec4 vFinish;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vFinish;')
    .replace('#include <color_fragment>', 'float kind = floor(vFinish.a * 255. / 80. + .5); vec3 own = vFinish.rgb * vFinish.rgb; diffuseColor.rgb = kind == 1. ? vColor.rgb : own * (kind == 2. ? .45 : 1.);')
    .replace('#include <emissivemap_fragment>', `
      vec3 toEye = normalize(vViewPosition), bounce = inverseTransformDirection(reflect(-toEye, normal), viewMatrix);
      vec3 mirror = mix(vec3(.12, .11, .1), vec3(.62, .74, .9), smoothstep(-.15, .45, bounce.y)); float slant = pow(1. - abs(dot(normal, toEye)), 3.);
      if (kind == 1.) totalEmissiveRadiance += mirror * (.05 + .5 * slant); else if (kind == 2.) totalEmissiveRadiance += mirror * own * (.55 + .4 * slant); else if (kind == 3.) totalEmissiveRadiance += own * .35;`);
};
const PAINTS = ['#a01620', '#1f3f86', '#e8e8e4', '#26282c', '#7b1420', '#8d949a', '#151617', '#2f6d78', '#d8d2c0', '#3b4a33'].map((c) => new THREE.Color(c));
const CLOTHS = ['#ffffff', '#ffffff', '#f2d6c4', '#c9dcf0', '#d8ecd0', '#f5e2a8', '#c4b4ae', '#e8c0c8'].map((c) => new THREE.Color(c));

const BIKES = ['scooter', 'stepthrough'], LEVELS = ['', 'far', 'tiny']; // simpler shapes further away
export async function loadPeople() {
  info = await (await file('people.json')).json();
  const kinds = info.people.length;
  const shapes = (size) => Promise.all(info.people.slice(0, size ? kinds - 1 : kinds).map(async (p, i) => personShape(await unzip(`person${i}${size}`), p[size] ?? p)));
  const [near, far, tiny, maps, bikes] = await Promise.all([
    ...LEVELS.map(shapes),
    Promise.all(info.people.map((_, i) => picture(`person${i}`))),
    Promise.all(Object.entries(info.bikes).map(async ([name, size]) => [name, bikeShape(await unzip(name), size)])),
  ]);
  return { near, far, tiny, maps, bikes: Object.fromEntries(bikes) };
}

// Draws whatever list of people and bikes it is given.
export function makeCast({ near, far, tiny, maps, bikes }, scene) {
  const add = (m) => { scene.add(m); return m; }, o = new THREE.Object3D(), up = new THREE.Vector3();
  o.rotation.order = 'YXZ';
  const people = far.map((_, i) => [near, far, tiny].map((level) => add(personMesh(level[i], maps[i], 40))));
  const herd = (count) => BIKES.map((b) => LEVELS.map((f) => { const m = add(ready(new THREE.InstancedMesh(bikes[b + f], enamel, f === 'tiny' ? count : 160))); m.setColorAt(0, PAINTS[0]); return m; }));
  const parked = herd(1400), moving = herd(70), helmets = add(ready(new THREE.InstancedMesh(bikes.helmet, enamel, 70)));
  helmets.setColorAt(0, PAINTS[0]);
  const put = (m, colour, x, y, z, angle, lean = 0) => {
    if (m.count >= m.instanceMatrix.count) return -1;
    o.position.set(x, y, z); o.rotation.set(0, angle, lean); o.updateMatrix(); m.setMatrixAt(m.count, o.matrix);
    if (colour) m.setColorAt(m.count, colour);
    return m.count++;
  };
  const level = (list, d, range) => { let i = d < range ? 0 : d < range * 1.7 ? 1 : 2; while (i < 2 && list[i].count >= list[i].instanceMatrix.count) i++; return list[i]; };
  const start = (list) => { for (const m of list) m.count = 0; };
  const finish = (list) => { for (const m of list) { m.visible = m.count > 0; for (const a of [m.instanceMatrix, m.instanceColor, m.geometry.attributes.pose, m.geometry.attributes.cloth]) if (a?.isInstancedBufferAttribute) { a.clearUpdateRanges(); a.addUpdateRange(0, m.count * a.itemSize); a.needsUpdate = true; } } };
  const actor = (a, d, range) => {
    const m = level(people[a.who], d, range), i = put(m, null, a.x, a.y ?? 0, a.z, a.angle, a.lean);
    if (i < 0) return;
    const [first, count] = info.clips[a.clip], f = (a.phase % 1) * count, c = CLOTHS[a.shade ?? 0];
    m.geometry.attributes.pose.setXYZ(i, first + Math.floor(f), first + ((Math.floor(f) + 1) % count), f % 1);
    m.geometry.attributes.cloth.setXYZ(i, c.r, c.g, c.b);
  };
  return {
    // `folk`: people on foot or seated. `riders`: motorbikes with someone on them. `detail` shrinks how near the finely made ones are shown.
    draw(folk, riders, eye, detail) {
      const meshes = [...people.flat(), ...moving.flat(), helmets], range = 26 * detail;
      start(meshes);
      for (const a of folk) actor(a, Math.hypot(a.x - eye.x, a.z - eye.z), range);
      for (const r of riders) {
        const d = Math.hypot(r.x - eye.x, r.z - eye.z), [hx, hy, hz] = info.people[r.who].head;
        put(level(moving[r.n % 2], d, range), PAINTS[r.n % PAINTS.length], r.x, 0, r.z, r.angle, r.lean);
        actor({ ...r, clip: 'moto', phase: 0 }, d, range * 0.7);
        if (d < 90 && r.who !== 2) { up.set(hx, hy + 0.1, hz + 0.02).applyEuler(o.rotation.set(0, r.angle, r.lean)); put(helmets, PAINTS[(r.n * 3) % PAINTS.length], r.x + up.x, up.y, r.z + up.z, r.angle, r.lean); }
      }
      finish(meshes);
    },
    // Parked bikes stand still, so their list is only made again once you have moved on.
    park(list, eye, detail) {
      const meshes = parked.flat();
      start(meshes);
      for (const [x, z, angle, seed] of list) put(level(parked[seed % 2], Math.hypot(x - eye.x, z - eye.z), 22 * detail), PAINTS[(seed >> 1) % PAINTS.length], x, 0, z, angle, 0.09);
      finish(meshes);
    },
    shadows(on) { for (const m of parked.flat()) m.castShadow = on; for (const [, ...far] of [...people, ...moving]) for (const m of far) m.castShadow = on; },
  };
}

// The player's rider: 12 pedal positions for each of 3 handlebar positions.
export function makeRider({ near, maps }) {
  const who = near.length - 1, m = personMesh(near[who], maps[who], 1);
  m.count = 1;
  m.setMatrixAt(0, new THREE.Matrix4());
  m.pose = (pedal, steer) => {
    const f = (((pedal / (Math.PI * 2)) % 1) + 1) % 1 * info.pedal, s = Math.max(0, Math.min(info.steer - 1, steer / 0.5 + 1)), row = Math.min(info.steer - 2, Math.floor(s));
    m.geometry.attributes.pose.setXYZW(0, row * info.pedal + Math.floor(f), row * info.pedal + ((Math.floor(f) + 1) % info.pedal), f % 1, s - row);
    m.geometry.attributes.pose.needsUpdate = true;
  };
  return m;
}

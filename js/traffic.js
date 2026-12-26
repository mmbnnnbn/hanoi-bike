// Motorbikes that follow the real streets around you and swerve past, as they do in Hanoi.
import * as THREE from 'three';
import { motorbike, paint } from './models.js';

const NEAR = 60, FAR = 170;
const LOOKS = [
  motorbike('#b3202a', { shirt: '#dfe3e6', trousers: '#2b3240' }),
  motorbike('#2a4d8f', { shirt: '#c9563f', trousers: '#3b3530' }),
  motorbike('#e4e4e0', { shirt: '#4f7f6a', trousers: '#22262e', hat: true }),
  motorbike('#2c2e33', { shirt: '#e3b94f', trousers: '#33404f' }),
];

export function makeTraffic(world, scene, count) {
  const streets = world.roads.filter((r) => r.kind < 2 && r.width >= 4);
  const ends = new Map(), id = ([x, z]) => `${x},${z}`; // which streets start or pass through each junction
  for (const road of streets) road.line.forEach((p, i) => { if (!ends.has(id(p))) ends.set(id(p), []); ends.get(id(p)).push([road, i]); });

  const meshes = LOOKS.map((shape) => {
    const m = new THREE.InstancedMesh(shape, paint, Math.ceil(count / LOOKS.length));
    m.castShadow = true;
    m.frustumCulled = false;
    scene.add(m);
    return m;
  });
  const riders = Array.from({ length: count }, () => ({ x: 1e6, z: 1e6, angle: 0, v: 0, cruise: 5 + Math.random() * 4, lean: 0, swerve: 0 }));

  function spawn(r, px, pz, near) {
    for (let tries = 0; tries < 40; tries++) {
      const road = streets[Math.floor(Math.random() * streets.length)], i = Math.floor(Math.random() * (road.line.length - 1));
      const [a, b] = [road.line[i], road.line[i + 1]], t = Math.random(), x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, d = Math.hypot(x - px, z - pz);
      if (d < near || d > FAR) continue;
      const step = road.oneway || Math.random() < 0.5 ? 1 : -1;
      Object.assign(r, { road, step, next: step > 0 ? i + 1 : i, x, z, v: r.cruise, swerve: 0 });
      r.angle = Math.atan2((b[0] - a[0]) * step, (b[1] - a[1]) * step);
      return;
    }
  }
  function choose(r) { // at the end of a street, carry on along another one
    const here = r.road.line[r.next];
    const ways = ends.get(id(here)).flatMap(([road, i]) => [[road, i, 1], [road, i, -1]])
      .filter(([road, i, s]) => road.line[i + s] && !(road.oneway && s < 0) && !(road === r.road && s === -r.step));
    if (!ways.length) return false;
    const [road, i, step] = ways[Math.floor(Math.random() * ways.length)];
    Object.assign(r, { road, step, next: i + step });
    return true;
  }

  const o = new THREE.Object3D();
  o.rotation.order = 'YXZ';
  // Returns the rider touching the player, if any.
  return function update(dt, player) {
    let bump = null;
    riders.forEach((r, n) => {
      if (Math.hypot(r.x - player.x, r.z - player.z) > FAR + 15) spawn(r, player.x, player.z, r.road ? NEAR : 12);
      if (!r.road) return;
      let target = r.road.line[r.next];
      if (Math.hypot(target[0] - r.x, target[1] - r.z) < 4.5) {
        if (r.road.line[r.next + r.step]) r.next += r.step;
        else if (!choose(r)) { r.x = 1e6; return; }
        target = r.road.line[r.next];
      }
      const from = r.road.line[r.next - r.step] ?? [r.x, r.z], len = Math.hypot(target[0] - from[0], target[1] - from[1]) || 1;
      const dir = [(target[0] - from[0]) / len, (target[1] - from[1]) / len];
      const s = Math.sin(r.angle), c = Math.cos(r.angle), px = player.x - r.x, pz = player.z - r.z, ahead = px * s + pz * c, side = -px * c + pz * s; // side > 0: player on the right
      const blocked = ahead > -0.5 && ahead < 9 && Math.abs(side) < 1.5;
      r.swerve += ((blocked ? (side > 0 ? -1.6 : 1.6) : 0) - r.swerve) * Math.min(1, dt * 3);
      const lane = r.road.width * (r.road.oneway ? 0.12 + (n % 3 - 1) * 0.2 : 0.24) + r.swerve; // keep right
      const reach = Math.max(0, Math.min(len, (r.x - from[0]) * dir[0] + (r.z - from[1]) * dir[1] + 5));
      const want = Math.atan2(from[0] + dir[0] * reach - dir[1] * lane - r.x, from[1] + dir[1] * reach + dir[0] * lane - r.z);
      const turn = Math.atan2(Math.sin(want - r.angle), Math.cos(want - r.angle)), step = Math.max(-2.6 * dt, Math.min(2.6 * dt, turn));
      r.angle += step;
      r.v += ((blocked && ahead < 5 ? 1.5 : r.cruise * (Math.abs(turn) > 0.5 ? 0.45 : 1)) - r.v) * Math.min(1, dt * 2.5);
      r.lean += ((-step / (dt || 1)) * r.v * 0.06 - r.lean) * Math.min(1, dt * 6);
      r.x += Math.sin(r.angle) * r.v * dt;
      r.z += Math.cos(r.angle) * r.v * dt;
      if (Math.hypot(px, pz) < 0.95) bump = r;
      o.position.set(r.x, 0, r.z);
      o.rotation.set(0, r.angle, r.lean);
      o.updateMatrix();
      meshes[n % meshes.length].setMatrixAt(Math.floor(n / meshes.length), o.matrix);
    });
    for (const m of meshes) m.instanceMatrix.needsUpdate = true;
    return bump;
  };
}

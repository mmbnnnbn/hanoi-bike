// Motorbikes that follow the real streets around you and swerve past, as they do in Hanoi, and people walking along the kerb.
import { hash } from './world.js';

const FAR = 170;
// `lane(r)` says how far right of the middle of the street someone keeps. `near` is how close to you they may appear.
export function makeFlow(world, { count, near = 60, far = FAR, streets, speed, turn, corner, lane, dodge = 1.6, radius = 0.95 }) {
  const roads = world.roads.filter(streets);
  const ends = new Map(), id = ([x, z]) => `${x},${z}`; // which streets start or pass through each junction
  for (const road of roads) road.line.forEach((p, i) => { if (!ends.has(id(p))) ends.set(id(p), []); ends.get(id(p)).push([road, i]); });
  const all = Array.from({ length: count }, (_, n) => ({ n, x: 1e6, z: 1e6, angle: 0, v: 0, cruise: speed[0] + Math.random() * (speed[1] - speed[0]), lean: 0, swerve: 0, off: 0, phase: Math.random(), shade: Math.floor(hash(n, 3) * 8), who: Math.floor(hash(n, 7) * 8) }));

  function spawn(r, px, pz, nearest) {
    for (let tries = 0; tries < 60; tries++) {
      const road = roads[Math.floor(Math.random() * roads.length)], i = Math.floor(Math.random() * (road.line.length - 1));
      const [a, b] = [road.line[i], road.line[i + 1]], t = Math.random(), x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, d = Math.hypot(x - px, z - pz);
      if (d < nearest || d > far) continue;
      const step = (road.oneway && speed[0] > 2) || Math.random() < 0.5 ? 1 : -1;
      Object.assign(r, { road, step, next: step > 0 ? i + 1 : i, v: r.cruise, swerve: 0, angle: Math.atan2((b[0] - a[0]) * step, (b[1] - a[1]) * step) });
      const o = lane(r);
      Object.assign(r, { x: x - Math.cos(r.angle) * o, z: z + Math.sin(r.angle) * o });
      return;
    }
  }
  function choose(r) { // at the end of a street, carry on along another one
    const ways = ends.get(id(r.road.line[r.next])).flatMap(([road, i]) => [[road, i, 1], [road, i, -1]])
      .filter(([road, i, s]) => road.line[i + s] && !(road.oneway && s < 0 && speed[0] > 2) && !(road === r.road && s === -r.step));
    if (!ways.length) return false;
    const [road, i, step] = ways[Math.floor(Math.random() * ways.length)];
    Object.assign(r, { road, step, next: i + step });
    return true;
  }
  // Moves everyone and returns whoever is touching the player, if any.
  const update = (dt, player) => {
    let bump = null;
    for (const r of all) {
      if (Math.hypot(r.x - player.x, r.z - player.z) > far + 15) spawn(r, player.x, player.z, r.road ? near : 12);
      if (!r.road) continue;
      let target = r.road.line[r.next];
      if (Math.hypot(target[0] - r.x, target[1] - r.z) < corner + Math.abs(lane(r))) {
        if (r.road.line[r.next + r.step]) r.next += r.step;
        else if (!choose(r)) { r.x = 1e6; continue; }
        target = r.road.line[r.next];
      }
      const from = r.road.line[r.next - r.step] ?? [r.x, r.z], len = Math.hypot(target[0] - from[0], target[1] - from[1]) || 1;
      const dir = [(target[0] - from[0]) / len, (target[1] - from[1]) / len];
      const s = Math.sin(r.angle), c = Math.cos(r.angle), px = player.x - r.x, pz = player.z - r.z, ahead = px * s + pz * c, side = -px * c + pz * s; // side > 0: player on the right
      const blocked = ahead > -0.5 && ahead < 5 + r.cruise * 0.6 && Math.abs(side) < radius + 0.55;
      r.swerve += ((blocked ? (side > 0 ? -dodge : dodge) : 0) - r.swerve) * Math.min(1, dt * 3);
      const o = lane(r) + r.swerve, reach = Math.max(0, Math.min(len, (r.x - from[0]) * dir[0] + (r.z - from[1]) * dir[1] + corner));
      const want = Math.atan2(from[0] + dir[0] * reach - dir[1] * o - r.x, from[1] + dir[1] * reach + dir[0] * o - r.z);
      const bend = Math.atan2(Math.sin(want - r.angle), Math.cos(want - r.angle)), step = Math.max(-turn * dt, Math.min(turn * dt, bend));
      r.angle += step;
      r.v += ((blocked && ahead < 1 + r.cruise * 0.5 ? r.cruise * 0.2 : r.cruise * (Math.abs(bend) > 0.5 ? 0.45 : 1)) - r.v) * Math.min(1, dt * 2.5);
      r.lean += ((-step / (dt || 1)) * r.v * 0.06 - r.lean) * Math.min(1, dt * 6);
      r.x += Math.sin(r.angle) * r.v * dt;
      r.z += Math.cos(r.angle) * r.v * dt;
      if (Math.hypot(px, pz) < radius) bump = r;
    }
    return bump;
  };
  return { all, update };
}

export const makeTraffic = (world, count) => makeFlow(world, {
  count, streets: (r) => r.kind < 2 && r.width >= 4, speed: [5, 9], turn: 2.6, corner: 4.5,
  lane: (r) => r.road.width * (r.road.oneway ? 0.12 + (r.n % 3 - 1) * 0.2 : 0.24), // keep right
});

// On foot: on the pavement where it is free, or along the edge of the street where parked bikes fill it.
export function makeWalkers(world, count) {
  const flow = makeFlow(world, {
    count, near: 45, far: 85, streets: (r) => r.kind < 3 && r.name, speed: [0.95, 1.45], turn: 3.2, corner: 1.6, dodge: 0.7, radius: 0.55,
    lane: (r) => (r.n % 2 ? 1 : -1) * (r.road.width / 2 + r.off),
  });
  let turnOf = 0;
  return {
    all: flow.all,
    update(dt, player) {
      for (let k = 0; k < Math.ceil(count / 12); k++) { // a few people each frame look whether the pavement ahead is free
        const r = flow.all[turnOf++ % count];
        if (!r.road) continue;
        const s = Math.sin(r.angle), c = Math.cos(r.angle), base = (r.n % 2 ? 1 : -1), free = (o) => [0.4, 1.4, 2.4].every((f) => !world.collide({ x: r.x + s * f - c * base * (o - r.off), z: r.z + c * f + s * base * (o - r.off) }, 0.32));
        r.goal = r.road.kind < 2 && free(1.05) ? 1.05 : -0.55;
      }
      for (const r of flow.all) { r.off += Math.max(-dt, Math.min(dt, (r.goal ?? -0.55) - r.off)); r.phase += (r.v * dt) / 1.35; r.clip = 'walk'; }
      const bump = flow.update(dt, player);
      for (const r of flow.all) r.lean = 0;
      return bump;
    },
  };
}

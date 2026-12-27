// Motorbikes, cars and cyclos that follow the real streets around you and weave past each other, as they do in Hanoi, and people on foot.
import { hash } from './world.js';

// Half the width and half the length of: scooter, step-through, car, people carrier, cyclo, someone on foot.
const SIZES = [[0.38, 0.95], [0.38, 0.95], [0.85, 1.9], [0.95, 2.3], [0.55, 1.35], [0.25, 0.15]];
// `lane(r)` says how far right of the middle of the street someone keeps. `near` is how close to you they may appear.
// `kind(n)` picks a size from the list above, `busy(road)` says how crowded a street is.
export function makeFlow(world, { count, near = 95, far = 150, streets, speed, turn, corner, lane, dodge = 1.6, kind, busy = () => 1 }) {
  const roads = world.roads.filter(streets);
  const ends = new Map(), id = ([x, z]) => `${x},${z}`; // which streets start or pass through each junction
  for (const road of roads) road.line.forEach((p, i) => { if (!ends.has(id(p))) ends.set(id(p), []); ends.get(id(p)).push([road, i]); });
  const all = Array.from({ length: count }, (_, n) => {
    const k = kind(n), [slow, fast] = speed(k), [wide, long] = SIZES[k];
    return { n, kind: k, wide, long, x: 1e6, z: 1e6, angle: 0, v: 0, cruise: slow + Math.random() * (fast - slow), lean: 0, swerve: 0, off: 0, phase: Math.random(), shade: Math.floor(hash(n, 3) * 8), who: Math.floor(hash(n, 7) * 8) };
  });
  const parts = roads.flatMap((road) => road.line.slice(1).map((b, i) => { const a = road.line[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]); return { road, i, a, b, len, share: len * busy(road) }; }));
  let around = { x: 1e9, z: 0, parts: [], total: 0 }; // the pieces of street near you
  const fits = (r, road) => (r.wide < 0.7 || road.width >= 6) && !(r.kind < 5 && road.market && world.hours.night); // the night market is for walking

  function spawn(r, player, nearest) {
    if (Math.hypot(around.x - player.x, around.z - player.z) > 25) {
      const close = parts.filter(({ a, b, len }) => { const t = Math.max(0, Math.min(1, ((player.x - a[0]) * (b[0] - a[0]) + (player.z - a[1]) * (b[1] - a[1])) / (len * len || 1))); return Math.hypot(a[0] + (b[0] - a[0]) * t - player.x, a[1] + (b[1] - a[1]) * t - player.z) < far; });
      around = { x: player.x, z: player.z, parts: close, total: close.reduce((sum, q) => sum + q.share, 0) };
    }
    for (let tries = 0; tries < 30; tries++) {
      let left = Math.random() * around.total;
      const piece = around.parts.find((q) => (left -= q.share) < 0);
      if (!piece) return;
      const { road, i, a, b } = piece, t = Math.random(), x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, d = Math.hypot(x - player.x, z - player.z);
      const behind = (x - player.x) * Math.sin(player.angle) + (z - player.z) * Math.cos(player.angle) < -8; // you cannot see someone appear there
      if (d < (behind ? nearest * 0.4 : nearest) || d > far || !fits(r, road)) continue;
      const step = (road.oneway && r.kind < 5) || Math.random() < 0.5 ? 1 : -1;
      Object.assign(r, { road, step, next: step > 0 ? i + 1 : i, v: r.cruise, swerve: 0, angle: Math.atan2((b[0] - a[0]) * step, (b[1] - a[1]) * step) });
      const o = lane(r);
      Object.assign(r, { x: x - Math.cos(r.angle) * o, z: z + Math.sin(r.angle) * o });
      return;
    }
  }
  function choose(r) { // at the end of a street, carry on along another one
    const ways = ends.get(id(r.road.line[r.next])).flatMap(([road, i]) => [[road, i, 1], [road, i, -1]])
      .filter(([road, i, s]) => road.line[i + s] && !(road.oneway && s < 0 && r.kind < 5) && !(road === r.road && s === -r.step) && fits(r, road));
    if (!ways.length) return false;
    const [road, i, step] = ways[Math.floor(Math.random() * ways.length)];
    Object.assign(r, { road, step, next: i + step });
    return true;
  }
  // Moves everyone and returns whoever is touching the player, if any.
  const update = (dt, player) => {
    let bump = null;
    for (const r of all) {
      if (r.mate) continue; // walks beside someone else
      if (Math.hypot(r.x - player.x, r.z - player.z) > far + 15) spawn(r, player, r.road && Math.hypot(r.x - player.x, r.z - player.z) < far + 60 ? near : 10); // after a jump the streets fill up at once
      if (!r.road) continue;
      let target = r.road.line[r.next];
      if (Math.hypot(target[0] - r.x, target[1] - r.z) < corner + Math.abs(lane(r))) {
        if (r.road.line[r.next + r.step]) r.next += r.step;
        else if (!choose(r)) { r.x += far + 20; continue; }
        target = r.road.line[r.next];
      }
      const from = r.road.line[r.next - r.step] ?? [r.x, r.z], len = Math.hypot(target[0] - from[0], target[1] - from[1]) || 1;
      const dir = [(target[0] - from[0]) / len, (target[1] - from[1]) / len];
      const s = Math.sin(r.angle), c = Math.cos(r.angle), px = player.x - r.x, pz = player.z - r.z, ahead = px * s + pz * c, side = -px * c + pz * s; // side > 0: player on the right
      const blocked = ahead > -0.5 && ahead < 5 + r.long + r.cruise * 0.6 && Math.abs(side) < r.wide + 0.95;
      let aside = blocked ? (side > 0 ? -dodge : dodge) : 0, most = blocked && ahead < 1 + r.long + r.cruise * 0.5 ? r.cruise * 0.2 : r.cruise;
      if (r.kind < 5) for (const q of all) { // keep off whoever is in front: slip past if there is room, else slow down
        const dx = q.x - r.x, dz = q.z - r.z;
        if (q === r || Math.abs(dx) > 14 || Math.abs(dz) > 14) continue;
        const on = dx * s + dz * c, off = -dx * c + dz * s, along = Math.cos(q.angle - r.angle), gap = on - r.long - (Math.abs(along) > 0.6 ? q.long : q.wide + 0.5);
        if (on <= 0 || gap > 1.2 + r.v * 0.8 || Math.abs(off) > r.wide + (Math.abs(along) > 0.6 ? q.wide : q.long) + 0.2) continue;
        if (along > 0.6) { most = Math.min(most, Math.max(0.3, q.v + (gap - 0.8) * 0.8)); if (r.wide < 0.5 && q.v < r.cruise - 1) aside ||= off > 0 ? -1.5 : 1.5; }
        else if (along < -0.6) aside ||= off > 0 ? -1.1 : 1.1;
        else if (r.n > q.n) most = Math.min(most, r.cruise * 0.15); // crossing: one of the two lets the other go
      }
      r.swerve += (aside - r.swerve) * Math.min(1, dt * 3);
      const room = r.kind < 5 ? Math.max(0.3, r.road.width / 2 - r.wide - (r.road.parked ? 2.1 : 0.3)) : 99, o = Math.max(-room, Math.min(room, lane(r) + r.swerve)), reach = Math.max(0, Math.min(len, (r.x - from[0]) * dir[0] + (r.z - from[1]) * dir[1] + corner));
      const want = Math.atan2(from[0] + dir[0] * reach - dir[1] * o - r.x, from[1] + dir[1] * reach + dir[0] * o - r.z);
      const bend = Math.atan2(Math.sin(want - r.angle), Math.cos(want - r.angle)), step = Math.max(-turn * dt, Math.min(turn * dt, bend));
      r.angle += step;
      r.v += (Math.min(most, r.cruise * (Math.abs(bend) > 0.5 ? 0.45 : 1)) - r.v) * Math.min(1, dt * (most < r.v ? 5 : 2.5));
      r.lean += ((-step / (dt || 1)) * r.v * 0.06 - r.lean) * Math.min(1, dt * 6);
      r.x += Math.sin(r.angle) * r.v * dt;
      r.z += Math.cos(r.angle) * r.v * dt;
      if (Math.abs(ahead) < r.long + 0.35 && Math.abs(side) < r.wide + 0.3) bump = r;
    }
    return bump;
  };
  // Empties the streets; they fill up again around you.
  const refill = () => { around.x = 1e9; for (const p of parts) p.share = p.len * busy(p.road); for (const r of all) Object.assign(r, { x: 1e6, road: null }); };
  return { all, update, refill };
}

export const makeTraffic = (world, count, cars, cyclos) => makeFlow(world, {
  count: count + cars + cyclos, streets: (r) => r.kind < 2 && r.width >= 4, turn: 2.6, corner: 4.5,
  kind: (n) => (n < cars ? 2 + (n % 3 === 0) : n < cars + cyclos ? 4 : n % 2), speed: (k) => [[5, 9], [5, 9], [4.5, 7.5], [4.5, 7.5], [2.2, 3]][k],
  busy: (r) => (r.width >= 9 ? 2.2 : r.width >= 6.5 ? 1.2 : 0.6),
  lane: (r) => { // keep right; motorbikes spread out over their half of the street
    const w = Math.min(r.road.width, 14), spread = (r.n * 0.618) % 1;
    return r.kind < 2 ? w * (r.road.oneway ? spread * 0.6 - 0.25 : 0.1 + spread * (r.road.parked ? 0.16 : 0.25)) : r.road.oneway ? w * 0.08 : Math.max(w * 0.2, r.wide + 0.2);
  },
});

// On foot: on the pavement where it is free, along the edge of the street where parked bikes fill it, and on the paths around the lake.
export function makeWalkers(world, count) {
  const lake = world.roads.filter((r) => r.kind > 1 && r.line.some(([x, z]) => x > -10 && x < 300 && z > -60 && z < 620)), byLake = new Set(lake);
  const flow = makeFlow(world, {
    count, near: 55, far: 85, streets: (r) => (r.kind < 3 && r.name) || byLake.has(r), speed: () => [0.95, 1.45], turn: 3.2, corner: 1.6, dodge: 0.7, kind: () => 5, busy: (r) => (byLake.has(r) ? 1.6 : r.market && world.hours.night ? 9 : 1),
    lane: (r) => (r.n % 2 ? 1 : -1) * (r.road.market && world.hours.night ? 2 + ((r.n * 0.618) % 1) * 2.2 : r.road.kind > 1 ? r.road.width * 0.28 : r.road.width / 2 + r.off),
  });
  for (const r of flow.all) if (r.n % 5 === 4) r.mate = flow.all[r.n - 1]; // friends walking side by side
  let turnOf = 0;
  return {
    all: flow.all, refill: flow.refill,
    update(dt, player) {
      for (let k = 0; k < Math.ceil(count / 12); k++) { // a few people each frame look whether the pavement ahead is free
        const r = flow.all[turnOf++ % count];
        if (!r.road || r.mate) continue;
        const s = Math.sin(r.angle), c = Math.cos(r.angle), base = (r.n % 2 ? 1 : -1), free = (o) => [0.4, 1.4, 2.4].every((f) => !world.collide({ x: r.x + s * f - c * base * (o - r.off), z: r.z + c * f + s * base * (o - r.off) }, 0.32));
        r.goal = r.road.kind < 2 && free(1.05) ? 1.05 : -0.55;
      }
      for (const r of flow.all) { r.off += Math.max(-dt, Math.min(dt, (r.goal ?? -0.55) - r.off)); r.phase += (r.v * dt) / 1.35; r.clip = 'walk'; }
      const bump = flow.update(dt, player);
      for (const r of flow.all) {
        const m = r.mate;
        if (m) Object.assign(r, { x: m.x + Math.cos(m.angle) * 0.62, z: m.z - Math.sin(m.angle) * 0.62, angle: m.angle, v: m.v });
        r.lean = 0;
        r.y = world.groundY(r.x, r.z);
      }
      return bump;
    },
  };
}

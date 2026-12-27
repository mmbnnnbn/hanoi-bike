// The city as plain numbers: where the walls, roads and landmarks are, and what you bump into.
// No graphics in here, so tests/check.mjs can run it without a browser. Units are metres; x is east, z is south.

export const BRIDGE = { ax: 208.2, az: 50.2, bx: 162.3, bz: 45.7, half: 1.7 }; // Thê Húc, from the shore to the island
export const GATE = { x: 124.4, z: -682.5, angle: Math.atan2(-0.977, 0.2) }; // Ô Quan Chưởng; angle is the way through
export const START = { x: -8, z: -170 }; // on Hàng Đào, a short roll from the lake

// `r` is how close you must ride, in metres, to collect the place. `short` is the name on the small map.
export const PLACES = [
  { name: 'Tháp Rùa', note: 'Turtle Tower, on its islet in Hoàn Kiếm Lake', x: 134.3, z: 370.3, r: 118 },
  { name: 'Cầu Thê Húc & Đền Ngọc Sơn', short: 'Cầu Thê Húc', note: 'The red bridge and the island temple', x: 157, z: 52, r: 11 },
  { name: 'Tượng Lý Thái Tổ', note: 'The king who made Hanoi the capital in 1010', x: 363.8, z: 413.2, r: 20 },
  { name: 'Nhà hát Lớn', note: 'Hanoi Opera House, opened in 1911', x: 660, z: 767, r: 28 },
  { name: 'Nhà thờ Lớn', note: "St Joseph's Cathedral, from 1886", x: -182, z: 260, r: 26 },
  { name: 'Phố Tạ Hiện', note: 'Beer street: plastic stools and bia hơi', x: 109, z: -426, r: 16 },
  { name: 'Ô Quan Chưởng', note: 'The last old city gate. Ride through it!', x: 124.4, z: -682.5, r: 9 },
  { name: 'Chợ Đồng Xuân', note: 'The biggest market in the Old Quarter', x: -207, z: -745, r: 18 },
  { name: 'Vòm cầu Phùng Hưng', short: 'Phùng Hưng', note: 'Murals in the arches under the railway', x: -531, z: -475, r: 20 },
  { name: 'Phố Hàng Mã', note: 'Lanterns, paper toys and festival decorations', x: -290, z: -612, r: 14 },
  { name: 'Phố Lãn Ông', note: 'Traditional medicine: you smell it before you see it', x: -166, z: -458, r: 14 },
  { name: 'Phố Hàng Gai', note: 'Silk street', x: -121, z: -63, r: 14 },
  { name: 'Đền Bạch Mã', note: 'The White Horse temple, guarding the city since the 9th century', x: -0.6, z: -531.9, r: 24 },
  { name: 'Nhà hát Múa rối nước Thăng Long', short: 'Múa rối nước', note: 'Water puppet theatre by the lake', x: 247.8, z: -55.6, r: 26 },
  { name: 'Kem Tràng Tiền', note: 'Ice cream people have queued for since 1958', x: 389.5, z: 696.6, r: 22 },
  { name: 'Chợ đêm Hàng Đào', short: 'Chợ đêm', note: 'The night market: a whole street of stalls, open after dark', night: true, x: 8, z: -228, r: 16 },
  { name: 'Chợ Gia Ngư', note: 'The Old Quarter’s own food market', x: 150, z: -207, r: 16 },
  { name: 'Phố Sách Hà Nội', short: 'Phố Sách', note: 'A lane with nothing but bookshops', x: -322.4, z: 682.9, r: 14 },
];

const CELL = 8;
const key = (cx, cz) => cx * 4096 + cz;
const points = (flat) => {
  const out = [];
  for (let i = 0; i < flat.length; i += 2) out.push([flat[i] / 10, flat[i + 1] / 10]);
  return out;
};
// Fixed "random" number from 0 to 1, so the city looks the same on every visit.
export const hash = (a, b = 0) => {
  const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

// Nearest point to (x, z) on the line from a to b.
function nearestOnLine(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return [ax + dx * t, az + dz * t];
}

export function makeWorld(map) {
  const walls = [], wallCells = new Map(); // [ax, az, bx, bz, radius, low]; a post is a wall of zero length with a radius
  const roadCells = new Map();

  function index(cells, item, ax, az, bx, bz, pad) {
    for (let cx = Math.floor((Math.min(ax, bx) - pad) / CELL); cx <= Math.floor((Math.max(ax, bx) + pad) / CELL); cx++)
      for (let cz = Math.floor((Math.min(az, bz) - pad) / CELL); cz <= Math.floor((Math.max(az, bz) + pad) / CELL); cz++) {
        const k = key(cx, cz);
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(item);
      }
  }
  const hours = { night: false };
  function addWall(ax, az, bx, bz, r = 0, low = false, evening = false) { // you can see over a low wall; market stalls are only there in the evening
    const wall = [ax, az, bx, bz, r, low, evening];
    walls.push(wall);
    index(wallCells, wall, ax, az, bx, bz, r ? r + 0.9 : 2); // reach must cover the largest circle ever tested
  }
  const addPost = (x, z, r) => addWall(x, z, x, z, r), addNightWall = (ax, az, bx, bz, r) => addWall(ax, az, bx, bz, r, false, true);
  const addRing = (ring) => ring.forEach((p, i) => addWall(...p, ...ring[(i + 1) % ring.length]));
  // A turned rectangle: `angle` is the direction its depth `d` points.
  function addBox(x, z, w, d, angle) {
    const s = Math.sin(angle), c = Math.cos(angle);
    addRing([[-w, -d], [w, -d], [w, d], [-w, d]].map(([u, v]) => [x + (u * c + v * s) / 2, z + (-u * s + v * c) / 2]));
  }

  const buildings = map.buildings.map(([levels, open, flags, flat]) => ({ levels, open, flags, ring: points(flat) }));
  const houseCells = new Map(), addHouse = (ring) => ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; index(houseCells, [...p, ...q], ...p, ...q, 0); });
  for (const b of buildings) if (!b.open) { addRing(b.ring); addHouse(b.ring); }

  const roads = map.roads.map(([kind, width, name, oneway, flat]) => ({ kind, width, name: map.names[name] ?? '', oneway, line: points(flat) }));
  for (const road of roads) {
    if (road.kind > 2) continue;
    for (let i = 1; i < road.line.length; i++) {
      const [a, b] = [road.line[i - 1], road.line[i]];
      index(roadCells, { road, ax: a[0], az: a[1], bx: b[0], bz: b[1] }, ...a, ...b, 22);
    }
  }
  function nearestRoad(x, z, maxKind = 2, named = false) {
    let best = null, bestD = Infinity;
    for (const s of roadCells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) {
      if (s.road.kind > maxKind || (named && !s.road.name)) continue;
      const [px, pz] = nearestOnLine(x, z, s.ax, s.az, s.bx, s.bz);
      const d = Math.hypot(x - px, z - pz);
      if (d < bestD) {
        bestD = d;
        const len = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1;
        best = { road: s.road, x: px, z: pz, dx: (s.bx - s.ax) / len, dz: (s.bz - s.az) / len, distance: d };
      }
    }
    return best;
  }

  // Lakes: the bank is a wall, except where the red bridge crosses it.
  const water = map.water.map(points), islands = map.islands.map(points);
  const bl = Math.hypot(BRIDGE.bx - BRIDGE.ax, BRIDGE.bz - BRIDGE.az);
  const bd = [(BRIDGE.bx - BRIDGE.ax) / bl, (BRIDGE.bz - BRIDGE.az) / bl];
  function onBridge(x, z) { // how far along the bridge, 0 to 1, or -1 when off it
    const u = (x - BRIDGE.ax) * bd[0] + (z - BRIDGE.az) * bd[1], v = (x - BRIDGE.ax) * -bd[1] + (z - BRIDGE.az) * bd[0];
    return Math.abs(v) <= BRIDGE.half + 0.1 && u >= -4 && u <= bl + 4 ? Math.max(0, Math.min(1, u / bl)) : -1;
  }
  for (const ring of [...water, ...islands])
    ring.forEach(([ax, az], i) => {
      const [bx, bz] = ring[(i + 1) % ring.length];
      const steps = Math.hypot(ax - BRIDGE.ax, az - BRIDGE.az) < 120 ? Math.ceil(Math.hypot(bx - ax, bz - az) / 0.4) : 1;
      for (let s = 0; s < steps; s++) {
        const p = [ax + ((bx - ax) * s) / steps, az + ((bz - az) * s) / steps];
        const q = [ax + ((bx - ax) * (s + 1)) / steps, az + ((bz - az) * (s + 1)) / steps];
        if (steps === 1 || onBridge((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) < 0) addWall(...p, ...q, 0, true);
      }
    });
  for (const side of [-1, 1]) {
    const ox = -bd[1] * BRIDGE.half * side, oz = bd[0] * BRIDGE.half * side;
    addWall(BRIDGE.ax - bd[0] * 2 + ox, BRIDGE.az - bd[1] * 2 + oz, BRIDGE.bx + bd[0] * 2 + ox, BRIDGE.bz + bd[1] * 2 + oz, 0, true);
  }
  const groundY = (x, z) => { const t = onBridge(x, z); return t < 0 ? 0 : Math.sin(Math.PI * t) * 1.5; };

  // The railway climbs from street level in the south onto a stone viaduct. Arches stay open where streets cross.
  const rail = [];
  for (const line of map.rails.map(points))
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], [bx, bz] = line[i];
      const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 5));
      for (let k = 0; k < n; k++) {
        const x = ax + ((bx - ax) * (k + 0.5)) / n, z = az + ((bz - az) * (k + 0.5)) / n;
        const height = 5 * Math.max(0, Math.min(1, (-60 - z) / 300));
        const near = nearestRoad(x, z);
        const crossing = near !== null && near.distance < near.road.width / 2 + 4.5;
        const piece = { x, z, angle: Math.atan2(bx - ax, bz - az), length: len / n, height, solid: height > 0.4 && !(crossing && height > 2) };
        rail.push(piece);
        if (piece.solid) addBox(x, z, 7, piece.length, piece.angle);
      }
    }

  const landmarks = Object.fromEntries(Object.entries(map.landmarks).map(([k, flat]) => [k, points(flat)]));
  for (const name of ['cathedral', 'opera', 'puppet', 'whiteHorse', 'penTower', 'hoaPhong']) addRing(landmarks[name]);
  for (const name of ['cathedral', 'opera', 'puppet']) addHouse(landmarks[name]);
  addBox(146.5, 47, 17, 21, 0.14); // the temple halls
  addBox(148.3, 79, 9, 9, 0.15);
  addBox(239.6, -52.5, 19.4, 6.6, Math.atan2(-0.969, 0.247)); // the front of the puppet theatre
  for (const side of [-1, 1]) addPost(BRIDGE.bx + bd[0] * 2.6 - bd[1] * 2.5 * side, BRIDGE.bz + bd[1] * 2.6 + bd[0] * 2.5 * side, 1); // the gate at the end of the bridge
  addPost(363.8, 413.2, 4);
  for (const side of [-1, 1]) // the gate's two solid halves, with the arch between them
    addBox(GATE.x + Math.cos(GATE.angle) * 5.2 * side, GATE.z - Math.sin(GATE.angle) * 5.2 * side, 6.4, 7, GATE.angle);

  // Garden walls and the metal fences round building sites, left open where a street or path goes through.
  // Guessed trees and walls stay out of the views everybody comes for: [from, to, half the width].
  const views = [[672, 770, 596, 748, 26], [364, 413, 290, 403, 9], [-196, 268, -150, 243, 13], [144, 55, 149, 90, 9], [124, -682, 60, -668, 6], [124, -682, 165, -692, 6], [240, 541, 262, 545, 8], [165, 46, 215, 51, 7], [248, 63, 240, 90, 7], [239, -52, 224, -47, 11]];
  const inView = ([x, z]) => views.some(([ax, az, bx, bz, r]) => { const [px, pz] = nearestOnLine(x, z, ax, az, bx, bz); return Math.hypot(x - px, z - pz) < r; });
  const fences = [];
  for (const [site, flat] of map.fences) {
    const line = points(flat);
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], [bx, bz] = line[i], len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 2.5));
      for (let k = 0; k < n; k++) {
        const x = ax + ((bx - ax) * (k + 0.5)) / n, z = az + ((bz - az) * (k + 0.5)) / n, near = nearestRoad(x, z);
        if (near && near.distance < near.road.width / 2 + 1.4 || Math.hypot(x - 625, z - 757) < 24) continue; // no wall round the flower bed before the opera
        const angle = Math.atan2(bx - ax, bz - az);
        fences.push({ x, z, angle, length: len / n, site: Boolean(site) });
        addBox(x, z, 0.3, len / n, angle);
      }
    }
  }

  const trees = [...points(map.trees), ...points(map.guessedTrees).filter((q) => !inView(q))].filter(([x, z]) => {
    const near = nearestRoad(x, z, 1);
    return !near || near.distance > near.road.width / 2;
  });
  for (const [x, z] of trees) addPost(x, z, 0.3);

  const [x0, z0, x1, z1] = map.bounds.map((v) => v / 10);

  // Push a circle out of every wall it overlaps. Changes `p`; returns the last push direction, or null.
  function collide(p, r, posts = true) {
    let hit = null;
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      for (const w of wallCells.get(key(Math.floor(p.x / CELL), Math.floor(p.z / CELL))) ?? []) {
        if (((w[4] || w[5]) && !posts) || (w[6] && !hours.night)) continue;
        const [px, pz] = nearestOnLine(p.x, p.z, w[0], w[1], w[2], w[3]);
        const dx = p.x - px, dz = p.z - pz, d = Math.hypot(dx, dz), min = r + w[4];
        if (d >= min || d === 0) continue;
        p.x = px + (dx / d) * min;
        p.z = pz + (dz / d) * min;
        hit = [dx / d, dz / d];
        moved = true;
      }
      if (!moved) break;
    }
    p.x = Math.max(x0 + 3, Math.min(x1 - 3, p.x));
    p.z = Math.max(z0 + 3, Math.min(z1 - 3, p.z));
    return hit;
  }

  // How far you can get from a to b before a wall is in the way, 0 to 1. `over` looks over low walls.
  function sight(ax, az, bx, bz, over = false) {
    let best = 1;
    const dx = bx - ax, dz = bz - az;
    const seen = new Set();
    for (let s = 0; s <= 4; s++)
      for (const w of wallCells.get(key(Math.floor((ax + (dx * s) / 4) / CELL), Math.floor((az + (dz * s) / 4) / CELL))) ?? []) {
        if (w[4] || (over && w[5]) || seen.has(w)) continue;
        seen.add(w);
        const ex = w[2] - w[0], ez = w[3] - w[1], det = dx * ez - dz * ex;
        if (!det) continue;
        const t = ((w[0] - ax) * ez - (w[1] - az) * ex) / det, u = ((w[0] - ax) * dz - (w[1] - az) * dx) / det;
        if (t > 0 && t < best && u >= 0 && u <= 1) best = t;
      }
    return best;
  }

  // Does a house stand between a and b? Fences, trees and market stalls do not count.
  function blocked(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, steps = Math.ceil(Math.hypot(dx, dz) / 3);
    for (let s = 0, last = -1; s <= steps; s++) {
      const k = key(Math.floor((ax + (dx * s) / steps) / CELL), Math.floor((az + (dz * s) / steps) / CELL));
      if (k === last) continue;
      last = k;
      for (const [x0, z0, x1, z1] of houseCells.get(k) ?? []) {
        const ex = x1 - x0, ez = z1 - z0, det = dx * ez - dz * ex;
        if (!det) continue;
        const t = ((x0 - ax) * ez - (z0 - az) * ex) / det, u = ((x0 - ax) * dz - (z0 - az) * dx) / det;
        if (t > 0 && t < 1 && u >= 0 && u <= 1) return true;
      }
    }
    return false;
  }
  // Is something `wide` metres across at b completely behind houses, seen from a?
  function hidden(ax, az, bx, bz, wide) {
    const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz);
    if (d < wide + 6) return false;
    const ox = (-dz / d) * wide * 0.5, oz = (dx / d) * wide * 0.5;
    return blocked(ax, az, bx + ox, bz + oz) && blocked(ax, az, bx - ox, bz - oz) && blocked(ax, az, bx, bz);
  }

  // Take one step, sliding along walls. A step that would cross a wall or end up wedged in a gap is undone.
  function move(p, dx, dz, r) {
    const { x, z } = p;
    p.x += dx;
    p.z += dz;
    const hit = collide(p, r);
    if (!hit) return null;
    const check = { x: p.x, z: p.z };
    collide(check, r);
    if (Math.hypot(check.x - p.x, check.z - p.z) > 0.02 || sight(x, z, p.x, p.z) < 1) { p.x = x; p.z = z; }
    return hit;
  }

  // Shortest way along streets and lanes to a place. Works outwards from the place once; from() then only follows it back.
  function wayTo(x, z, close = 0) { // `close`: how near counts as being there
    const nodes = new Map(), node = (q) => { const k = `${q[0]},${q[1]}`; if (!nodes.has(k)) nodes.set(k, { q, next: null, cost: Infinity, ways: [] }); return nodes.get(k); };
    for (const { kind, line } of roads) if (kind < 4) for (let i = 1; i < line.length; i++) {
      const a = node(line[i - 1]), b = node(line[i]), d = Math.hypot(a.q[0] - b.q[0], a.q[1] - b.q[1]);
      a.ways.push([b, d]); b.ways.push([a, d]);
    }
    const all = [...nodes.values()], nearest = (list, X, Z) => list.reduce((m, n) => { const d = (n.q[0] - X) ** 2 + (n.q[1] - Z) ** 2; return d < m[0] ? [d, n] : m; }, [Infinity, null])[1];
    // Some footpaths are not joined to anything: only use the network the start of the ride belongs to.
    const joined = new Set([nearest(all.filter((n) => n.ways.length > 2), START.x, START.z)]);
    for (const n of joined) for (const [m] of n.ways) joined.add(m);
    let best = [Infinity];
    for (const n of joined) for (const [m] of n.ways) { const q = nearestOnLine(x, z, ...n.q, ...m.q), d = Math.hypot(q[0] - x, q[1] - z); if (d < best[0]) best = [d, q, n, m]; }
    const [gap, q, a, b] = best, end = { q, next: null, cost: 0, ways: [a, b].map((n) => [n, Math.hypot(n.q[0] - q[0], n.q[1] - q[1])]) };
    if (gap > close) end.next = { q: [x, z], next: null };
    const usable = [...joined, end], queue = [end];
    for (const n of queue) for (const [m, d] of n.ways) if (n.cost + d < m.cost - 1e-6) { m.cost = n.cost + d; m.next = n; queue.push(m); }
    return { from(X, Z) {
      const near = usable.filter((n) => Math.abs(n.q[0] - X) < 90 && Math.abs(n.q[1] - Z) < 90), line = [];
      let n = (near.length ? near : usable).reduce((m, k) => { const c = k.cost + 1.6 * Math.hypot(k.q[0] - X, k.q[1] - Z); return c < m[0] ? [c, k] : m; }, [Infinity, null])[1];
      for (; n; n = n.next) line.push(n.q);
      return line;
    } };
  }

  const shops = [];
  for (let i = 0; i < map.shops.length; i += 3) shops.push([map.shops[i] / 10, map.shops[i + 1] / 10, map.shops[i + 2]]);
  const beyond = { houses: map.farHouses.map(([levels, flat]) => ({ levels, open: 0, flags: '1111', ring: points(flat) })), roads: map.farRoads.map(([width, flat]) => ({ width, line: points(flat) })), woods: map.woods.map(points) };
  return { shops, wayTo, beyond, fences, buildings, roads, water, islands, grass: map.grass.map(points), rail, trees, landmarks, names: map.names,
    bounds: [x0, z0, x1, z1], bridge: { ...BRIDGE, length: bl, dir: bd }, hours, addNightWall, addPost, collide, move, nearestRoad, sight, blocked, hidden, groundY };
}

// Can you ride from the start to every place, without passing through a wall?   node tests/check.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stamped } from '../tools/stamp.mjs';
import { makeWorld, PLACES, START } from '../js/world.js';

const world = makeWorld(JSON.parse(readFileSync(new URL('../data/hanoi.json', import.meta.url), 'utf8')));
const R = 0.45, STEP = 0.8;

// Flood outwards from the start in small steps; a step counts only if the bike fits there.
const start = world.nearestRoad(START.x, START.z);
assert.equal(start.road.name, 'Phố Hàng Đào');
const id = (i, j) => i * 100000 + j;
const seen = new Set([id(0, 0)]), queue = [[0, 0]], left = new Set(PLACES);
for (let n = 0; n < queue.length && left.size; n++) {
  const [i, j] = queue[n];
  const x = start.x + i * STEP, z = start.z + j * STEP;
  for (const p of left) if (Math.hypot(p.x - x, p.z - z) < p.r) left.delete(p);
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const k = id(i + di, j + dj);
    if (seen.has(k)) continue;
    seen.add(k);
    const p = { x: x + di * STEP, z: z + dj * STEP };
    const want = { ...p };
    world.collide(p, R);
    if (Math.hypot(p.x - want.x, p.z - want.z) < 0.01) queue.push([i + di, j + dj]);
  }
}
assert.deepEqual([...left].map((p) => p.name), [], 'these places cannot be reached');

// Riding flat out into a wall must never put you on the other side.
let through = 0, tried = 0;
for (const b of world.buildings.filter((b) => !b.open)) {
  const [a, c] = b.ring, len = Math.hypot(c[0] - a[0], c[1] - a[1]);
  if (len < 3) continue;
  const n = [(c[1] - a[1]) / len, -(c[0] - a[0]) / len], mid = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
  const p = { x: mid[0] + n[0] * 0.5, z: mid[1] + n[1] * 0.5 };
  if (world.collide({ ...p }, R)) continue; // the bike would not fit in front of this wall anyway
  tried++;
  for (let s = 0; s < 40; s++) world.move(p, -n[0] * 0.2, -n[1] * 0.2, R); // 0.2 m a step is faster than the bike goes
  if ((p.x - mid[0]) * n[0] + (p.z - mid[1]) * n[1] < -0.3 && Math.abs((p.x - mid[0]) * n[1] - (p.z - mid[1]) * n[0]) < len / 2) through++;
}
assert.ok(tried > 1000);
assert.equal(through, 0, `${through} walls let the bike through`);
// Houses hide what is behind them, and only that: the next street is hidden, the far end of your own street is not.
assert.equal(world.hidden(36, -138, 30, -153, 5), false);
assert.equal(world.hidden(291, -190, 290, -130, 5), false);
assert.equal(world.hidden(291, -160, 95, -160, 5), true);
assert.equal(stamped(), readFileSync(new URL('../index.html', import.meta.url), 'utf8').replaceAll('\r', ''), 'files changed: run node tools/stamp.mjs before publishing');
console.log(`ok: all ${PLACES.length} places reachable, none of ${tried} walls leak (${queue.length} spots explored)`);

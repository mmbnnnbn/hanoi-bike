// Turns the plain map into 3D shapes. The city is cut into square blocks so far-away blocks can be skipped.
import * as THREE from 'three';
import { BLADE_COUNT, SHOP_COUNT, SIGN_GRID, TILE, asphalt, cityMaterial, lawn, paving, signSheet } from './textures.js';
import { cafe, landmarks, leafy, motorbike, paint, seller, tree } from './models.js';
import { hash } from './world.js';

const BLOCK = 150, FLOOR = 3.4, BAY = 3.6;
const HOUSES = ['#e9c46a', '#f0d9a0', '#e3b75c', '#d9e2c5', '#b9d6c9', '#f2e8d5', '#e8b89a', '#c9d8e4', '#dfc7a5', '#f5efe0', '#e6cf8f', '#cfdcc0'].map((c) => new THREE.Color(c));
const ROOFS = ['#a4553b', '#b4623f', '#97503a'].map((c) => new THREE.Color(c));
const SHEETS = ['#b9bdb9', '#a9b8c4', '#b98d78', '#9db3a3'].map((c) => new THREE.Color(c));
const AWNINGS = ['#2f7a52', '#2b62a8', '#c0392b', '#d08a22', '#5a6a72'].map((c) => new THREE.Color(c));
const WHITE = new THREE.Color('#ffffff'), pick = (list, r) => list[Math.floor(r * list.length)];

// A list of numbers in a fixed small format that grows as needed. Ordinary lists would take ten times the memory here.
class Numbers {
  length = 0;
  constructor(Type) { this.data = new Type(1024); }
  push(...values) {
    if (this.length + values.length > this.data.length) { const old = this.data; this.data = new old.constructor(old.length * 2); this.data.set(old); }
    for (const v of values) this.data[this.length++] = v;
  }
  attribute(size, normalized = false) { return new THREE.BufferAttribute(this.data.slice(0, this.length), size, normalized); }
}

// Collects flat four-sided pieces and turns them into one shape.
class Pieces {
  pos = new Numbers(Float32Array); nor = new Numbers(Int8Array); col = new Numbers(Uint8Array);
  bay = new Numbers(Float32Array); dat = new Numbers(Uint8Array); index = new Numbers(Uint32Array);
  point(x, y, z, n, c, up, ground) {
    this.pos.push(x, y, z);
    this.nor.push(Math.round(n[0] * 127), Math.round(n[1] * 127), Math.round(n[2] * 127), 0);
    this.col.push(Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255), 255);
    this.dat.push(up, ground, 0, 0);
  }
  // corners: bottom-left, bottom-right, top-right, top-left as seen from the front; (u, v) counts tiles
  quad(p, n, c, u0, v0, u1, v1, up, ground = up) {
    const i = this.pos.length / 3, [A, B, , D] = p;
    for (const q of p) this.point(q[0], q[1], q[2], n, c, up, ground);
    this.bay.push(u0, v0, u1, v0, u1, v1, u0, v1);
    const x = B[0] - A[0], y = B[1] - A[1], z = B[2] - A[2], X = D[0] - A[0], Y = D[1] - A[1], Z = D[2] - A[2];
    const facing = (y * Z - z * Y) * n[0] + (z * X - x * Z) * n[1] + (x * Y - y * X) * n[2] >= 0; // the corner order must agree with n
    if (facing) this.index.push(i, i + 1, i + 2, i, i + 2, i + 3); else this.index.push(i, i + 2, i + 1, i, i + 3, i + 2);
  }
  // A box on a wall. `f` is the wall: f.at(s, o, y) is the point s metres along it, o metres out, y metres up.
  // `faces` says which sides to build: l(eft) r(ight) t(op) b(ottom); the front is always built.
  box(f, s0, s1, o0, o1, y0, y1, c, tile = TILE.concrete, uv = [0, 0, 1, 1], faces = 'lrtb', side = TILE.concrete) {
    const { at, n, a } = f, d = side < 2 ? (o1 - o0) / 1.4 : 1;
    this.quad([at(s0, o1, y0), at(s1, o1, y0), at(s1, o1, y1), at(s0, o1, y1)], [n[0], 0, n[1]], c, ...uv, tile);
    if (faces.includes('l')) this.quad([at(s0, o0, y0), at(s0, o1, y0), at(s0, o1, y1), at(s0, o0, y1)], [-a[0], 0, -a[1]], c, 0, 0, d, 1, side);
    if (faces.includes('r')) this.quad([at(s1, o1, y0), at(s1, o0, y0), at(s1, o0, y1), at(s1, o1, y1)], [a[0], 0, a[1]], c, 0, 0, d, 1, side);
    if (faces.includes('t')) this.quad([at(s0, o1, y1), at(s1, o1, y1), at(s1, o0, y1), at(s0, o0, y1)], [0, 1, 0], c, 0, 0, 1, 1, TILE.concrete);
    if (faces.includes('b')) this.quad([at(s0, o0, y0), at(s1, o0, y0), at(s1, o1, y0), at(s0, o1, y0)], [0, -1, 0], c, 0, 0, 1, 1, TILE.concrete);
  }
  mesh(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.pos.attribute(3));
    g.setAttribute('normal', this.nor.attribute(4, true));
    g.setAttribute('color', this.col.attribute(4, true));
    g.setAttribute('bay', this.bay.attribute(2));
    g.setAttribute('dat', this.dat.attribute(4));
    g.setIndex(this.index.attribute(1));
    const m = new THREE.Mesh(g, material);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}

function roof(out, ring, y, c, tile) {
  const flat = ring.map(([x, z]) => new THREE.Vector2(x, z));
  const i = out.pos.length / 3;
  for (const [x, z] of ring) { out.point(x, y, z, [0, 1, 0], c, tile, tile); out.bay.push(x / BAY, z / BAY); }
  for (const [p, q, r] of THREE.ShapeUtils.triangulateShape(flat, [])) {
    const up = (flat[q].x - flat[p].x) * (flat[r].y - flat[p].y) - (flat[q].y - flat[p].y) * (flat[r].x - flat[p].x) < 0;
    out.index.push(i + p, i + (up ? q : r), i + (up ? r : q));
  }
}

const TRIM = new THREE.Color('#f4eee0'), STEEL = new THREE.Color('#aeb6b8'), GLOOM = new THREE.Color('#8a7660'), FLOOR_TILES = new THREE.Color('#a8917a'), PLANT = new THREE.Color('#5f9440');

// One shop, built as a real room behind the wall. Numbers in 256ths match the picture of the shop front.
function shopRoom(walls, trim, f, s0, w, colour, r) {
  const X = (px) => s0 + (px / 256) * w, tile = TILE.shop0 + Math.floor(r(1) * SHOP_COUNT), top = FLOOR * 0.711, deep = 1.35, L = X(14), R = X(242), out = [f.n[0], 0, f.n[1]], at = f.at;
  const wall = (a, b, y0, y1, u0, u1, v0, v1) => walls.quad([at(a, 0, y0), at(b, 0, y0), at(b, 0, y1), at(a, 0, y1)], out, colour, u0, v0, u1, v1, tile);
  wall(s0, L, 0, top, 0, 14 / 256, 0, 0.711);
  wall(R, s0 + w, 0, top, 242 / 256, 1, 0, 0.711);
  wall(s0, s0 + w, top, FLOOR, 0, 1, 0.711, 1);
  walls.quad([at(L, -deep, 0), at(R, -deep, 0), at(R, -deep, top), at(L, -deep, top)], out, WHITE, 14 / 256, 0, 242 / 256, 0.711, tile); // the back of the shop
  walls.quad([at(L, 0, 0), at(L, -deep, 0), at(L, -deep, top), at(L, 0, top)], [f.a[0], 0, f.a[1]], WHITE, 0.08, 0, 0.42, 0.67, tile);
  walls.quad([at(R, -deep, 0), at(R, 0, 0), at(R, 0, top), at(R, -deep, top)], [-f.a[0], 0, -f.a[1]], WHITE, 0.55, 0, 0.9, 0.67, tile);
  walls.quad([at(L, 0, 0.04), at(R, 0, 0.04), at(R, -deep, 0.04), at(L, -deep, 0.04)], [0, 1, 0], FLOOR_TILES, 0, 0, 2, 1, TILE.tiles);
  walls.quad([at(L, -deep, top), at(R, -deep, top), at(R, 0, top), at(L, 0, top)], [0, -1, 0], GLOOM, 0, 0, 1, 1, TILE.concrete);
  trim.box(f, X(4), X(252), 0, 0.2, FLOOR * (1 - 70 / 256), FLOOR * (1 - 12 / 256), WHITE, tile, [4 / 256, 1 - 70 / 256, 252 / 256, 1 - 12 / 256]); // the sign is a real board
  if (r(2) < 0.22) { trim.box(f, L, L + (R - L) * (r(3) < 0.4 ? 1 : 0.48), -0.1, -0.04, 0, top, STEEL, TILE.metal, [0, 0, 1, 1], 'lr'); return; } // roller shutter, half or fully closed
  const goods = [0.1, 0.05, 0.9, 0.3], c = pick(AWNINGS, r(4)), side = r(5) < 0.5;
  const p = side ? L + 0.1 : R - 0.1 - (R - L) * 0.42;
  trim.box(f, p, p + (R - L) * 0.42, -0.8, -0.3, 0.04, 0.95, WHITE, tile, goods, 'lrt'); // counter
  if (r(6) < 0.6) { // stock put out on the pavement, on two steps
    const q = side ? R - 0.95 : L + 0.1;
    trim.box(f, q, q + 0.85, 0, 0.55, 0, 0.42, c, TILE.shop0 + 4, goods, 'lrt');
    trim.box(f, q, q + 0.85, 0, 0.28, 0.42, 0.85, c, TILE.shop0 + 9, goods, 'lrt');
  }
}

// One window upstairs, with everything that sticks out from it.
function windowParts(trim, f, s0, w, y, kind, r, frame) {
  const X = (px) => s0 + (px / 256) * w, Y = (px) => y + FLOOR * (1 - px / 256);
  const surround = (x0, x1, y0, y1) => {
    trim.box(f, X(x0) - 0.1, X(x1) + 0.1, 0, 0.13, Y(y0), Y(y0) + 0.13, frame, TILE.concrete, undefined, 'lrb');
    trim.box(f, X(x0) - 0.1, X(x0), 0, 0.1, Y(y1), Y(y0), frame, TILE.concrete, undefined, 'lr');
    trim.box(f, X(x1), X(x1) + 0.1, 0, 0.1, Y(y1), Y(y0), frame, TILE.concrete, undefined, 'lr');
  };
  const sill = (x0, x1, yy, out = 0.24) => trim.box(f, X(x0) - 0.16, X(x1) + 0.16, 0, out, Y(yy) - 0.1, Y(yy), frame);
  const leaf = (hinge, dir, wide, y0, y1, u0, u1, tile) => { // a shutter swung open
    const swing = 0.5 + r(7) * 0.9, e = hinge + dir * Math.cos(swing) * wide, o = 0.07 + Math.sin(swing) * wide, n = [f.n[0] * Math.cos(swing) - f.a[0] * dir * Math.sin(swing), 0, f.n[1] * Math.cos(swing) - f.a[1] * dir * Math.sin(swing)];
    trim.quad([f.at(hinge, 0.07, Y(y1)), f.at(e, o, Y(y1)), f.at(e, o, Y(y0)), f.at(hinge, 0.07, Y(y0))], n, WHITE, u0 / 256, 1 - y1 / 256, u1 / 256, 1 - y0 / 256, tile);
  };
  if (kind === TILE.casement) {
    surround(72, 184, 58, 192);
    sill(72, 184, 192);
    leaf(X(72), -1, (X(184) - X(72)) / 2, 58, 192, 72, 108, TILE.shutters);
    leaf(X(184), 1, (X(184) - X(72)) / 2, 58, 192, 148, 184, TILE.shutters);
  } else if (kind === TILE.balconyDoors) surround(62, 194, 42, 240);
  else if (kind === TILE.modern) {
    if (r(8) < 0.45) { // the steel "tiger cage" many Hanoi windows have
      trim.box(f, X(34), X(172), 0, 0.6, Y(184), Y(48), pick([STEEL, WHITE, AWNINGS[0]], r(9)), TILE.cage, [0, 0, 1, 1], 'lr', TILE.cage);
      trim.box(f, X(32), X(174), 0, 0.66, Y(48), Y(48) + 0.07, STEEL);
      trim.box(f, X(34), X(172), 0, 0.6, Y(184) - 0.05, Y(184), STEEL);
      if (r(10) < 0.6) plant(trim, f, X(70 + r(11) * 60), 0.34, Y(184), 0.5);
    } else { surround(40, 166, 56, 178); sill(40, 166, 178, 0.2); }
    trim.box(f, X(184), X(242), 0.06, 0.4, Y(192), Y(148), TRIM, TILE.modern, [184 / 256, 1 - 192 / 256, 242 / 256, 1 - 148 / 256]); // air conditioner
  } else if (kind === TILE.oldWood) {
    trim.box(f, X(18), X(238), 0, 0.6, Y(60), Y(60) + 0.08, pick(ROOFS, r(9)), TILE.tiles);
    sill(28, 228, 216, 0.16);
  }
}
function plant(trim, f, s, o, y, size) { // three crossed pictures of leaves in a pot
  for (const t of [0, 1.05, 2.1]) {
    const c = Math.cos(t) * size, d = Math.sin(t) * size, P = (e, h) => f.at(s + c * e, o + d * e * 0.6, y + h);
    trim.quad([P(-1, 0.02), P(1, 0.02), P(1, size * 1.9), P(-1, size * 1.9)], [f.n[0] * 0.6, 0.8, f.n[1] * 0.6], PLANT, 0, 0, 1, 1, TILE.leaves);
  }
  trim.box(f, s - 0.14, s + 0.14, o - 0.14, o + 0.14, y, y + 0.26, ROOFS[0]);
}

function house(b, seed, walls, trim, rich) {
  const { ring, flags, levels, open } = b;
  const r = (i) => hash(seed, i), size = Math.abs(THREE.ShapeUtils.area(ring.map(([x, z]) => new THREE.Vector2(x, z))));
  const colour = pick(HOUSES, r(1)), top = levels * FLOOR, big = size > 500, frame = r(7) < 0.7 ? TRIM : colour;
  const upstairs = big && levels > 5 ? TILE.office : pick([TILE.shutters, TILE.balconyDoors, TILE.modern, TILE.modern, levels < 4 ? TILE.oldWood : TILE.shutters], r(2));
  const y0 = open ? FLOOR : 0;

  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length], len = Math.hypot(bx - ax, bz - az), flag = flags[i];
    const n = [(bz - az) / len, -(bx - ax) / len], bays = Math.max(1, Math.round(len / BAY)), wide = len / bays;
    const front = flag > '1' && len >= 2, bare = flag === '0' || len < 1.4, shops = front && !big && !open;
    const kind = front && upstairs === TILE.shutters && rich ? TILE.casement : upstairs, base = shops ? FLOOR : y0;
    if (top > base) walls.quad([[bx, base, bz], [ax, base, az], [ax, top, az], [bx, top, bz]], [n[0], 0, n[1]], colour, 0, base / FLOOR, bays, levels, bare ? TILE.plain : kind, bare ? TILE.plain : kind);
    if (!front) return;

    const a = [(ax - bx) / len, (az - bz) / len], k = (j) => hash(seed * 1.7 + j, i);
    const f = { a, n, at: (s, o, y) => [bx + a[0] * s + n[0] * o, y, bz + a[1] * s + n[1] * o] };
    if (shops) for (let j = 0; j < bays; j++) shopRoom(walls, trim, f, j * wide, wide, colour, (q) => hash(seed * 3.1 + j * 17, i * 5 + q));

    // Edges that make each house stand apart from the next: corner strips, floor ledges, a cornice.
    trim.box(f, 0, len, 0, 0.34, top - 0.12, top + 0.2, frame);
    trim.box(f, 0, len, 0, 0.12, top + 0.2, top + 0.75, colour);
    if (!big) for (const s of [0, len - 0.2]) trim.box(f, s, s + 0.2, 0, 0.13, FLOOR, top, frame, TILE.concrete, undefined, 'lr');
    const balcony = !big && (upstairs === TILE.balconyDoors || k(4) < 0.3), partly = k(12) < 0.5 && bays > 1;
    for (let l = 1; l < levels; l++) {
      const y = l * FLOOR;
      if (balcony) {
        const s0 = partly ? wide * 0.15 : 0.12, s1 = partly ? len - wide * 0.15 : len - 0.12, d = 0.85 + k(13) * 0.35;
        trim.box(f, s0, s1, 0, d, y - 0.16, y, TRIM);
        trim.box(f, s0 + 0.04, s1 - 0.04, 0, d - 0.05, y, y + 0.95, k(14) < 0.5 ? TRIM : STEEL, TILE.railing, [0, 0, (s1 - s0) / 1.4, 1], 'lr', TILE.railing);
        trim.box(f, s0, s1, d - 0.1, d, y + 0.93, y + 1.0, TRIM);
        for (let s = s0 + 0.5; rich && s < s1 - 0.4; s += 1.1) if (hash(s + l, seed) < 0.4) plant(trim, f, s, d - 0.3, y, 0.35 + hash(s, seed + l) * 0.35);
      } else trim.box(f, 0, len, 0, 0.12, y - 0.08, y + 0.08, frame, TILE.concrete, undefined, 'tb');
      if (rich && upstairs !== TILE.office) for (let j = 0; j < bays; j++) windowParts(trim, f, j * wide, wide, y, kind, (q) => hash(seed * 2.3 + j * 13 + l * 31, i * 5 + q), frame);
    }

    if (shops && k(1) < 0.7) {
      const c = pick(AWNINGS, k(2)), d = 1.1 + k(3) * 0.6, e0 = len * 0.03, e1 = len * 0.97, hi = 2.58, lo = 2.12;
      trim.quad([f.at(e0, d, lo), f.at(e1, d, lo), f.at(e1, 0.05, hi), f.at(e0, 0.05, hi)], [n[0] * 0.35, 0.94, n[1] * 0.35], c, 0, 0, len / 1.6, 1, TILE.awning);
      trim.quad([f.at(e0, d, lo - 0.22), f.at(e1, d, lo - 0.22), f.at(e1, d, lo), f.at(e0, d, lo)], [n[0], 0, n[1]], c, 0, 0, len / 1.6, 1, TILE.awning);
      for (const s of [e0, e1]) trim.quad([f.at(s, 0.05, hi), f.at(s, d, lo), f.at(s, d, lo + 0.03), f.at(s, 0.05, hi + 0.03)], [a[0], 0, a[1]], STEEL, 0, 0, 1, 1, TILE.concrete);
    }
    if (!big && k(5) < 0.4) { // a sign box sticking out into the street
      const s = len * (k(6) < 0.5 ? 0.1 : 0.9), y = 3.6 + k(7) * 0.7, tile = TILE.blade0 + Math.floor(k(8) * BLADE_COUNT);
      for (const [e, m] of [[-0.09, -1], [0.09, 1]]) trim.quad([f.at(s + e, m < 0 ? 0.25 : 1.2, y), f.at(s + e, m < 0 ? 1.2 : 0.25, y), f.at(s + e, m < 0 ? 1.2 : 0.25, y + 1.9), f.at(s + e, m < 0 ? 0.25 : 1.2, y + 1.9)], [a[0] * m, 0, a[1] * m], WHITE, 0, 0, 1, 1, tile);
      trim.box(f, s - 0.09, s + 0.09, 0.25, 1.2, y, y + 1.9, STEEL, TILE.concrete, undefined, 'tb');
      for (const h of [0.3, 1.6]) trim.box(f, s - 0.03, s + 0.03, 0, 0.25, y + h, y + h + 0.06, STEEL, TILE.concrete, undefined, 'lrt');
    }
    if (k(9) < 0.13) { // the national flag on a pole
      const s = len * 0.75, q = (o, h, e = 0) => f.at(s + e, o, h);
      trim.quad([q(0.35, 4.0), q(1.45, 4.35, 0.12), q(1.45, 5.1, 0.12), q(0.35, 4.75)], [a[0], 0, a[1]], WHITE, 0, 0, 1, 1, TILE.flag);
      trim.quad([q(0, 3.9), q(1.5, 5.2), q(1.5, 5.25), q(0, 3.95)], [a[0], 0, a[1]], AWNINGS[4], 0, 0, 1, 1, TILE.concrete);
    }
  });

  if (!big && size > 40 && levels > 3 && r(8) < 0.5) { // a stair room and a steel water tank on the roof
    const j = [...flags].findIndex((x) => x > '1'), [ax, az] = ring[Math.max(0, j)], [bx, bz] = ring[(Math.max(0, j) + 1) % ring.length], len = Math.hypot(bx - ax, bz - az);
    if (j >= 0 && len > 3) {
      const a = [(ax - bx) / len, (az - bz) / len], n = [-a[1], a[0]], s = Math.sign(n[0] * (bz - az) - n[1] * (bx - ax)) || 1, f = { a, n: [n[0] * s, n[1] * s], at: (q, o, y) => [bx + a[0] * q + n[0] * s * o, y, bz + a[1] * q + n[1] * s * o] };
      trim.box(f, len * 0.15, len * 0.7, -5, -2, top, top + 2.6, colour, TILE.plain);
      trim.box(f, len * 0.1, len * 0.75, -5, -1.6, top + 2.6, top + 2.75, ROOFS[1]);
      trim.box(f, len * 0.3, len * 0.3 + 1, -4, -3, top + 2.75, top + 4, STEEL, TILE.metal);
    }
  }

  if (ring.length === 4 && levels <= 3 && r(3) < 0.65) { // an old house with a tiled roof, its ridge along the street
    const f = Math.max(0, [...flags].findIndex((x) => x > '1')), p = (i) => ring[(f + i) % 4], h = Math.min(2.6, Math.hypot(p(1)[0] - p(2)[0], p(1)[1] - p(2)[1]) * 0.28);
    const m = (s, t) => [(s[0] + t[0]) / 2, top + h, (s[1] + t[1]) / 2], up = (s) => [s[0], top, s[1]], c = pick(ROOFS, r(4));
    const R0 = m(p(0), p(3)), R1 = m(p(1), p(2)), e = Math.hypot(p(0)[0] - p(1)[0], p(0)[1] - p(1)[1]) / 3;
    const slope = (q) => { const v = new THREE.Vector3(...q[1]).sub(new THREE.Vector3(...q[0])).cross(new THREE.Vector3(...q[3]).sub(new THREE.Vector3(...q[0]))).normalize(); return (v.y < 0 ? v.negate() : v).toArray(); };
    for (const q of [[up(p(1)), up(p(0)), R0, R1], [up(p(3)), up(p(2)), R1, R0]]) walls.quad(q, slope(q), c, 0, 0, e, 1.2, TILE.tiles);
    for (const [q0, q1, R] of [[p(0), p(3), R0], [p(2), p(1), R1]]) walls.quad([up(q0), up(q1), R, R], [0, 0, 1], colour, 0, 0, 1, 1, TILE.plain);
    return;
  }
  roof(walls, ring, top, r(4) < 0.35 ? pick(SHEETS, r(6)) : WHITE, r(4) < 0.35 ? TILE.metal : TILE.concrete);
}

// Flat ground layers are painted one over another like paint on paper, so they never flicker against each other.
function flatMesh(tris, material, order, keep = false) {
  if (!keep) for (let i = 0; i < tris.length; i += 6) { // make every triangle face up, or it is lit from below
    const [ax, az, bx, bz, cx, cz] = tris.slice(i, i + 6);
    if ((bx - ax) * (cz - az) - (bz - az) * (cx - ax) > 0) { tris[i + 2] = cx; tris[i + 3] = cz; tris[i + 4] = bx; tris[i + 5] = bz; }
  }
  const g = new THREE.BufferGeometry(), n = tris.length / 2, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), nor = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = tris[i * 2]; pos[i * 3 + 2] = tris[i * 2 + 1];
    uv[i * 2] = tris[i * 2] / 5; uv[i * 2 + 1] = tris[i * 2 + 1] / 5;
    nor[i * 3 + 1] = 1;
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  Object.assign(material, { depthTest: false, depthWrite: false });
  const m = new THREE.Mesh(g, material);
  m.renderOrder = order;
  m.receiveShadow = true;
  return m;
}
const areas = (rings, holes = []) => {
  const out = [], V = (ring) => ring.map(([x, z]) => new THREE.Vector2(x, z));
  const inside = ([x, z], ring) => ring.reduce((odd, [ax, az], i) => { const [bx, bz] = ring[(i + 1) % ring.length]; return (az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax ? !odd : odd; }, false);
  for (const ring of rings) {
    const cut = holes.filter((h) => inside(h[0], ring)), all = [ring, ...cut].flat();
    for (const t of THREE.ShapeUtils.triangulateShape(V(ring), cut.map(V))) for (const i of t) out.push(...all[i]);
  }
  return out;
};
function ribbon(out, line, half) {
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], len = Math.hypot(bx - ax, bz - az) || 1, nx = (-(bz - az) / len) * half, nz = ((bx - ax) / len) * half;
    out.push(ax + nx, az + nz, bx + nx, bz + nz, bx - nx, bz - nz, ax + nx, az + nz, bx - nx, bz - nz, ax - nx, az - nz);
  }
  for (const [x, z] of line) for (let k = 0; k < 10; k++) { // round corners
    const a = (k * Math.PI) / 5, b = ((k + 1) * Math.PI) / 5;
    out.push(x, z, x + Math.cos(a) * half, z + Math.sin(a) * half, x + Math.cos(b) * half, z + Math.sin(b) * half);
  }
}
function* along(line, step, from = step / 2) {
  let next = from;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], len = Math.hypot(bx - ax, bz - az);
    for (; next < len; next += step) yield [ax + ((bx - ax) * next) / len, az + ((bz - az) * next) / len, (bx - ax) / len, (bz - az) / len];
    next -= len;
  }
}

function ground(world, sun, sky) {
  const lambert = (map, color = "#ffffff") => new THREE.MeshLambertMaterial({ map, color, bumpMap: map, bumpScale: 0.7 }), group = new THREE.Group(), [x0, z0, x1, z1] = world.bounds, far = 900;
  group.add(flatMesh([x0 - far, z0 - far, x1 + far, z0 - far, x1 + far, z1 + far, x0 - far, z0 - far, x1 + far, z1 + far, x0 - far, z1 + far], lambert(paving(), '#ddd6ca'), -10));
  group.add(flatMesh(areas(world.grass), lambert(lawn()), -9));

  const water = flatMesh(areas(world.water, world.islands), new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, sun: { value: sun }, sky: { value: sky }, near: { value: 60 }, far: { value: 600 } },
    vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float time, near, far; uniform vec3 sun, sky; varying vec3 p;
      float wave(vec2 q) { q *= 1.9; return sin(q.x * 1.3 + time) * .5 + sin(q.y * 1.7 - time * 1.2 + q.x * .6) * .5 + sin((q.x + q.y) * 3.1 + time * 1.9) * .25; }
      void main() {
        vec3 eye = cameraPosition - p; float d = length(eye); eye /= d;
        float e = .1, h = wave(p.xz), calm = 1. / (1. + d * d * .0012);
        vec3 n = normalize(vec3((h - wave(p.xz + vec2(e, 0.))) * .05 * calm / e, 1., (h - wave(p.xz + vec2(0., e))) * .05 * calm / e));
        float f = .04 + .5 * pow(1. - max(dot(n, eye), 0.), 3.);
        vec3 c = mix(vec3(.05, .17, .1), sky * vec3(.62, .8, .85), f) + vec3(1., .85, .6) * pow(max(dot(reflect(-eye, n), sun), 0.), 180.) * 1.4;
        gl_FragColor = vec4(mix(c, sky, smoothstep(near, far, d) * .55), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), -8);
  group.add(water);

  const lanes = [], paths = [], tar = [], lines = [];
  for (const { kind, width, oneway, line } of world.roads) {
    if (kind === 3) ribbon(paths, line, width / 2);
    else if (kind === 2) ribbon(lanes, line, width / 2);
    else if (kind < 2) ribbon(tar, line, width / 2);
    if (kind === 4) for (const [x, z, dx, dz] of along(line, 0.95)) {
      const near = world.nearestRoad(x, z, 1);
      if (near && near.distance < near.road.width / 2 - 0.3) ribbonBar(lines, x, z, -dz, dx, 2.8, 0.45);
    }
    if (kind === 0 && width >= 8) for (const [x, z, dx, dz] of along(line, 7)) ribbonBar(lines, x, z, dx, dz, 2.6, 0.13);
    if (kind === 1 && !oneway && width >= 7) for (const [x, z, dx, dz] of along(line, 7)) ribbonBar(lines, x, z, dx, dz, 2, 0.11);
  }
  // Soft shade on the ground beside every wall, where little sky light reaches.
  const shade = [], tone = [];
  for (const b of world.buildings) if (!b.open) b.ring.forEach(([ax, az], i) => {
    if (b.flags[i] === '0') return;
    const [bx, bz] = b.ring[(i + 1) % b.ring.length], len = Math.hypot(bx - ax, bz - az), n = [((bz - az) / len) * 1.5, (-(bx - ax) / len) * 1.5], A = [ax, az, 0.5], B = [bx, bz, 0.5], C = [bx + n[0], bz + n[1], 1], D = [ax + n[0], az + n[1], 1];
    for (const p of [A, C, B, A, D, C]) { shade.push(p[0], p[1]); tone.push(p[2], p[2], p[2]); }
  });
  const shadeMesh = flatMesh(shade, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.MultiplyBlending, premultipliedAlpha: true, toneMapped: false, fog: false, side: THREE.DoubleSide }), -2, true);
  shadeMesh.geometry.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3));
  group.add(shadeMesh);

  const road = asphalt();
  group.add(flatMesh(paths, lambert(paving(), '#f0e4d2'), -7), flatMesh(lanes, lambert(road, '#cfc8bd'), -6), flatMesh(tar, lambert(road, '#c4c4c6'), -4), flatMesh(lines, lambert(null, '#ece9df'), -3));
  return { group, water };
}
function ribbonBar(out, x, z, dx, dz, length, width) {
  const l = length / 2, w = width / 2, p = (s, t) => [x + dx * l * s - dz * w * t, z + dz * l * s + dx * w * t];
  out.push(...p(-1, -1), ...p(1, -1), ...p(1, 1), ...p(-1, -1), ...p(1, 1), ...p(-1, 1));
}

// Draw one shape many times. `spots` holds [x, z, angle, scale].
function copies(shape, spots, shadow = true, material = paint) {
  const m = new THREE.InstancedMesh(shape, material, spots.length), o = new THREE.Object3D();
  spots.forEach(([x, z, angle, scale = 1], i) => { o.position.set(x, 0, z); o.rotation.y = angle; o.scale.setScalar(scale); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.castShadow = shadow;
  m.receiveShadow = true;
  m.computeBoundingSphere();
  return m;
}

export function buildCity(world, sun, sky, rich) {
  const scene = new THREE.Group(), blocks = new Map(), material = cityMaterial();
  const block = (x, z) => {
    const k = `${Math.floor(x / BLOCK)},${Math.floor(z / BLOCK)}`;
    if (!blocks.has(k)) blocks.set(k, { x: (Math.floor(x / BLOCK) + 0.5) * BLOCK, z: (Math.floor(z / BLOCK) + 0.5) * BLOCK, walls: new Pieces(), trim: new Pieces(), props: {} });
    return blocks.get(k);
  };
  const put = (what, x, z, ...rest) => (block(x, z).props[what] ??= []).push([x, z, ...rest]);

  world.buildings.forEach((b, i) => {
    const at = block(...b.ring[0]);
    house(b, i + 1, at.walls, at.trim, rich);
    // Fill the wider pavements: rows of parked motorbikes, food stalls and street sellers.
    b.ring.forEach(([ax, az], j) => {
      if (b.flags[j] !== '3') return;
      const [bx, bz] = b.ring[(j + 1) % b.ring.length], len = Math.hypot(bx - ax, bz - az), n = [(bz - az) / len, -(bx - ax) / len], turn = Math.atan2(n[0], n[1]), r = hash(i, j + 50);
      const spot = (s, out) => [ax + ((bx - ax) * s) / len + n[0] * out, az + ((bz - az) * s) / len + n[1] * out];
      const free = (p, radius) => { const near = world.nearestRoad(...p); return !world.collide({ x: p[0], z: p[1] }, radius) && (!near || near.distance > near.road.width / 2 + radius); };
      if (len < 2.4) return;
      if (r < 0.5) for (let s = 0.6; s < Math.min(len - 0.5, 7); s += 0.72) {
        const p = spot(s, 1.15), h = hash(i + s, j);
        if (h < 0.85 && free(p, 0.35)) { put(`bike${Math.floor(h * 1000) % 4}`, ...p, turn + (h - 0.4) * 0.35); world.addPost(...p, 0.35); }
      }
      else if (r < 0.62) { const p = spot(len / 2, 1.3); if (free(p, 0.9)) { put('cafe', ...p, turn); world.addPost(...p, 0.9); } }
      else if (r < 0.65) { const p = spot(len / 2, 1.6); if (free(p, 0.6)) { put('seller', ...p, turn + Math.PI / 2); world.addPost(...p, 0.5); } }
    });
  });

  // The cathedral and the opera house: real outlines, taller walls. Their fronts are models.
  for (const [ring, c, floors] of [[world.landmarks.cathedral, '#a9a498', 3.6], [world.landmarks.opera, '#e6bd62', 3.6]]) {
    const { walls } = block(...ring[0]), colour = new THREE.Color(c), top = floors * 4;
    ring.forEach(([ax, az], i) => {
      const [bx, bz] = ring[(i + 1) % ring.length], len = Math.hypot(bx - ax, bz - az);
      walls.quad([[bx, 0, bz], [ax, 0, az], [ax, top, az], [bx, top, bz]], [(bz - az) / len, 0, -(bx - ax) / len], colour, 0, 0, Math.max(1, Math.round(len / 4)), 3, TILE.arched);
    });
    roof(walls, ring, top, new THREE.Color('#7b8084'), TILE.concrete);
  }

  // The railway: stone viaduct with painted arches, then rails and sleepers on top.
  for (const { x, z, angle, length, height, solid } of world.rail) {
    const { walls, trim } = block(x, z), d = [Math.sin(angle), Math.cos(angle)], n = [d[1], -d[0]], grey = new THREE.Color('#cfc6b4');
    const track = { a: d, n, at: (s, o, y) => [x + d[0] * s + n[0] * o, y, z + d[1] * s + n[1] * o] };
    for (const s of [-1, 1]) {
      const m = [x + n[0] * 3.5 * s, z + n[1] * 3.5 * s], a = [d[0] * length * 0.5 * s, d[1] * length * 0.5 * s], y0 = solid ? 0 : height - 0.9;
      const p = [[m[0] - a[0], m[1] - a[1]], [m[0] + a[0], m[1] + a[1]]];
      if (height > 0.4) walls.quad([[p[0][0], y0, p[0][1]], [p[1][0], y0, p[1][1]], [p[1][0], height, p[1][1]], [p[0][0], height, p[0][1]]], [n[0] * s, 0, n[1] * s], grey, 0, y0 / 5, 1, height / 5, TILE.mural);
      walls.quad([[-0.05, 0], [0.05, 0], [0.05, 0], [-0.05, 0]].map(([e], i) => { const f = i < 2 ? -1 : 1, o = 0.55 * s + e; return [x + n[0] * o + (d[0] * length * f) / 2, height + 0.16, z + n[1] * o + (d[1] * length * f) / 2]; }), [0, 1, 0], AWNINGS[4], 0, 0, 1, 1, TILE.concrete);
    }
    if (height > 0.4) trim.box(track, -length / 2, length / 2, -3.6, 3.6, height - 0.25, height, grey);
    for (let s = -length / 2 + 0.4; s < length / 2; s += 0.8) trim.box(track, s - 0.11, s + 0.11, -1, 1, height, height + 0.1, new THREE.Color('#6b5844'));
  }

  // Raised kerb stones, left out where another street joins.
  const stone = new THREE.Color('#d8d2c6');
  for (const road of world.roads) {
    if (road.kind > 1) continue;
    for (let i = 1; i < road.line.length; i++) {
      const [ax, az] = road.line[i - 1], [bx, bz] = road.line[i], len = Math.hypot(bx - ax, bz - az), parts = Math.max(1, Math.round(len / 3)), a = [(bx - ax) / len, (bz - az) / len];
      for (const side of [-1, 1]) {
        const n = [-a[1] * side, a[0] * side], o = road.width / 2, f = { a, n: [-n[0], -n[1]], at: (s, d, y) => [ax + a[0] * s + n[0] * (o + 0.3 - d), y, az + a[1] * s + n[1] * (o + 0.3 - d)] };
        for (let j = 0; j < parts; j++) {
          const s0 = (len * j) / parts, s1 = (len * (j + 1)) / parts;
          if ([s0, (s0 + s1) / 2, s1].some((s) => { const p = f.at(s, 0.15, 0), near = world.nearestRoad(p[0], p[2]); return near && near.distance < near.road.width / 2 + 0.1; })) continue;
          block(ax, az).walls.box(f, s0, s1, 0, 0.3, 0, 0.13, stone, TILE.concrete, undefined, 'lrt');
        }
      }
    }
  }

  for (const [x, z] of world.trees) put(`tree${Math.floor(hash(x, z) * 3)}`, x, z, hash(z, x) * 6.3, 0.85 + hash(x, z + 1) * 0.55);

  // Power poles along the streets, with the famous bundles of cable between them.
  const wires = [], poles = [];
  for (const { kind, width, line } of world.roads) {
    if (kind !== 1 || width < 5) continue;
    let last = null;
    for (const [x, z, dx, dz] of along(line, 32, 10)) {
      const o = width / 2 + 0.7, p = [x - dz * o, z + dx * o], near = world.nearestRoad(...p);
      if (world.collide({ x: p[0], z: p[1] }, 0.25) || near.distance < near.road.width / 2 + 0.2) { last = null; continue; }
      poles.push([...p, Math.atan2(dx, dz)]);
      world.addPost(...p, 0.16);
      if (last) for (let k = 0; k < 7; k++) {
        const y = 6.1 + (k % 4) * 0.24, sag = 0.35 + hash(k, x) * 0.7, e = (k - 3) * 0.07;
        for (let s = 0; s < 6; s++) for (const t of [s / 6, (s + 1) / 6]) wires.push(last[0] + (p[0] - last[0]) * t + e, y - sag * 4 * t * (1 - t), last[1] + (p[1] - last[1]) * t + e);
      }
      last = p;
    }
  }
  const wireShape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
  scene.add(new THREE.LineSegments(wireShape, new THREE.LineBasicMaterial({ color: '#25262a' })));

  // Blue street-name plates where named streets meet.
  const plates = { pos: [], uv: [], index: [] }, posts = [], placed = [];
  for (const { kind, width, name, line } of world.roads) {
    if (kind > 1 || !name) continue;
    for (const way of [line, [...line].reverse()]) {
      const [spot] = along(way, 1e9, 7), id = world.names.indexOf(name);
      if (!spot || id >= SIGN_GRID[0] * SIGN_GRID[1]) continue;
      const [x, z, dx, dz] = spot, o = width / 2 + 0.6, p = [x - dz * o, z + dx * o], near = world.nearestRoad(...p);
      if (placed.some((q) => q[2] === id && Math.hypot(q[0] - p[0], q[1] - p[1]) < 70) || world.collide({ x: p[0], z: p[1] }, 0.2) || near.distance < near.road.width / 2 + 0.2) continue;
      placed.push([...p, id]);
      posts.push([...p, 0]);
      world.addPost(...p, 0.1);
      const u = (id % 8) / 8, v = 1 - Math.floor(id / 8) / SIGN_GRID[1], i = plates.pos.length / 3;
      for (const s of [-1, 1]) for (const [e, y, uu, vv] of [[-1, 2.75, 0, 1], [1, 2.75, 1, 1], [1, 3.2, 1, 0], [-1, 3.2, 0, 0]]) { // one side reads each way
        plates.pos.push(p[0] + dx * 0.9 * e * s - dz * 0.03 * s, y, p[1] + dz * 0.9 * e * s + dx * 0.03 * s);
        plates.uv.push(u + uu / 8, v - vv / SIGN_GRID[1]);
      }
      plates.index.push(i, i + 1, i + 2, i, i + 2, i + 3, i + 4, i + 5, i + 6, i + 4, i + 6, i + 7);
    }
  }
  const plateShape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(plates.pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(plates.uv, 2));
  plateShape.setIndex(plates.index);
  scene.add(new THREE.Mesh(plateShape, new THREE.MeshBasicMaterial({ map: signSheet(world.names) })));
  const grey = new THREE.Color('#8f8f8c'), rodShape = (r, h) => {
    const g = new THREE.CylinderGeometry(r, r * 1.25, h, 6).translate(0, h / 2, 0);
    return g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => grey.toArray()).flat(), 3));
  };
  scene.add(copies(rodShape(0.12, 7.2), poles), copies(rodShape(0.035, 3.25), posts, false));

  const shapes = {
    tree0: tree(0), tree1: tree(1), tree2: tree(2), cafe: cafe(), seller: seller(),
    bike0: motorbike('#b3202a'), bike1: motorbike('#23407a'), bike2: motorbike('#e4e4e0'), bike3: motorbike('#2c2e33'),
  };
  // Small things are only drawn close by; `reach` is in metres from the middle of a block.
  const details = [];
  for (const b of blocks.values()) {
    if (b.walls.index.length) scene.add(b.walls.mesh(material));
    const trim = b.trim.index.length ? [[b.trim.mesh(material), 280]] : [];
    b.walls = b.trim = null; // built, so let the working copies go
    for (const [mesh, reach] of [...trim, ...Object.entries(b.props).map(([what, spots]) => [copies(shapes[what], spots, true, what.startsWith('tree') ? leafy() : paint), what.startsWith('tree') ? 420 : 170])]) {
      details.push({ mesh, reach, x: b.x, z: b.z, tree: mesh.material === leafy() });
      scene.add(mesh);
    }
  }
  const { group, water } = ground(world, sun, sky);
  scene.add(group, landmarks(world));

  return {
    scene,
    simplify() { for (const d of details) if (!d.tree) d.mesh.castShadow = false; }, // for slow graphics chips
    update(x, z, time, scale) {
      water.material.uniforms.time.value = time;
      for (const d of details) d.mesh.visible = Math.hypot(d.x - x, d.z - z) < d.reach * scale;
    },
  };
}

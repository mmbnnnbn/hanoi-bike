// Turns the plain map into 3D shapes. The city is cut into square blocks so far-away blocks can be skipped.
import * as THREE from 'three';
import { night, BLADE_COUNT, SIGN_GRID, TILE, cityMaterial, signSheet, skyPicture, surface } from './textures.js';
import { landmarks } from './landmarks.js';
import { lanterns, makeGlow, markets } from './market.js';
import { balloons, baskets, bench, cafe, flowerBike, leafy, paint, pot, streetLamp, tree } from './models.js';
import { hash } from './world.js';

const BLOCK = 150, FLOOR = 3.4, BAY = 3.6;
// Rendered roof tiles bring their own colour, so houses only shade them.
const HOUSES = ['#e9c46a', '#f0d9a0', '#e3b75c', '#d9e2c5', '#b9d6c9', '#f2e8d5', '#e8b89a', '#c9d8e4', '#dfc7a5', '#f5efe0', '#e6cf8f', '#cfdcc0'].map((c) => new THREE.Color(c));
const CLAY = ['#ffffff', '#e6dcd2', '#d2c4b8'].map((c) => new THREE.Color(c));
const ROOFS = ['#a4553b', '#b4623f', '#97503a'].map((c) => new THREE.Color(c));
const SHEETS = ['#b9bdb9', '#a9b8c4', '#b98d78', '#9db3a3'].map((c) => new THREE.Color(c));
const AWNINGS = ['#2f7a52', '#2b62a8', '#c0392b', '#d08a22', '#5a6a72'].map((c) => new THREE.Color(c));
// Many Old Quarter streets still sell one kind of thing. Numbers are shops in js/textures.js: these fill the gaps between the real shops on the map.
const TRADES = { 'Hàng Mã': [7, 7, 7, 16], 'Lãn Ông': [12], 'Thuốc Bắc': [12, 9, 9], 'Hàng Gai': [5, 5, 16], 'Hàng Bông': [5, 14, 16], 'Hàng Đào': [14, 14, 14, 14, 14, 10, 17], 'Hàng Ngang': [14, 14, 10], 'Hàng Bạc': [17, 17, 19, 16], 'Hàng Dầu': [10, 10, 10, 14],
  'Tạ Hiện': [3, 3, 3, 15], 'Lương Ngọc Quyến': [3, 3, 15, 1], 'Đinh Liệt': [3, 15, 14], 'Mã Mây': [19, 15, 1, 3], 'Hàng Buồm': [15, 11, 3], 'Hàng Đường': [11, 11, 14], 'Hàng Quạt': [13, 7], 'Tố Tịch': [13, 11], 'Hàng Thiếc': [9], 'Hàng Đồng': [9, 16], 'Hàng Hòm': [13, 9],
  'Đồng Xuân': [14, 4, 6], 'Hàng Chiếu': [14, 4], 'Hàng Khoai': [4, 4, 15], 'Hàng Trống': [16, 5], 'Hàng Khay': [16], 'Nhà Thờ': [1, 1, 16], 'Hàng Hành': [1, 1, 15], 'Triệu Việt Vương': [1], 'Hàng Bè': [15, 17], 'Gia Ngư': [15, 4, 0], 'Cầu Gỗ': [16, 15], 'Hàng Giầy': [11, 15, 3], 'Hàng Điếu': [4, 0, 15], 'Hàng Da': [10, 14], 'Hàng Nón': [9, 5], 'Hàng Lược': [7, 15, 16], 'Tràng Tiền': [16, 11] };
const COMMON = [0, 1, 1, 2, 3, 4, 4, 6, 8, 9, 14, 14, 15, 15, 16, 18, 19];
const WHITE = new THREE.Color('#ffffff'), pick = (list, r) => list[Math.floor(r * list.length)];

// A list of numbers in a fixed small format that grows as needed. Ordinary lists would take ten times the memory here.
class Numbers {
  length = 0;
  constructor(Type) { this.data = new Type(1024); }
  push(...values) {
    const n = values.length, at = this.length;
    if (at + n > this.data.length) { const old = this.data; this.data = new old.constructor(old.length * 2); this.data.set(old); }
    for (let i = 0; i < n; i++) this.data[at + i] = values[i];
    this.length = at + n;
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

const TRIM = new THREE.Color('#f4eee0'), STEEL = new THREE.Color('#aeb6b8'), GLOOM = new THREE.Color('#8a7660'), PLANT = new THREE.Color('#5f9440');

// One shop, built as a real room behind the wall. Numbers in 256ths match the picture of the shop front.
function shopRoom(walls, trim, f, s0, w, colour, r, kind) {
  const X = (px) => s0 + (px / 256) * w, tile = TILE.shop0 + kind, top = FLOOR * 0.711, deep = 1.35, L = X(14), R = X(242), out = [f.n[0], 0, f.n[1]], at = f.at;
  const wall = (a, b, y0, y1, u0, u1, v0, v1) => walls.quad([at(a, 0, y0), at(b, 0, y0), at(b, 0, y1), at(a, 0, y1)], out, colour, u0, v0, u1, v1, tile);
  wall(s0, L, 0, top, 0, 14 / 256, 0, 0.711);
  wall(R, s0 + w, 0, top, 242 / 256, 1, 0, 0.711);
  wall(s0, s0 + w, top, FLOOR, 0, 1, 0.711, 1);
  walls.quad([at(L, -deep, 0), at(R, -deep, 0), at(R, -deep, top), at(L, -deep, top)], out, WHITE, 14 / 256, 0, 242 / 256, 0.711, tile); // the back of the shop
  walls.quad([at(L, 0, 0), at(L, -deep, 0), at(L, -deep, top), at(L, 0, top)], [f.a[0], 0, f.a[1]], WHITE, 0.08, 0, 0.42, 0.67, tile);
  walls.quad([at(R, -deep, 0), at(R, 0, 0), at(R, 0, top), at(R, -deep, top)], [-f.a[0], 0, -f.a[1]], WHITE, 0.55, 0, 0.9, 0.67, tile);
  walls.quad([at(L, 0, 0.04), at(R, 0, 0.04), at(R, -deep, 0.04), at(L, -deep, 0.04)], [0, 1, 0], WHITE, 0, 0, 2, 0.8, TILE.floor);
  walls.quad([at(L, -deep, top), at(R, -deep, top), at(R, 0, top), at(L, 0, top)], [0, -1, 0], GLOOM, 0, 0, 1, 1, TILE.concrete);
  trim.box(f, X(4), X(252), 0, 0.2, FLOOR * (1 - 70 / 256), FLOOR * (1 - 12 / 256), WHITE, tile, [4 / 256, 1 - 70 / 256, 252 / 256, 1 - 12 / 256]); // the sign is a real board
  if (r(2) < 0.12) { trim.box(f, L, L + (R - L) * (r(3) < 0.4 ? 1 : 0.48), -0.1, -0.04, 0, top, WHITE, TILE.roller, [0, 0, 1, 1], 'lr'); return; } // roller shutter, half or fully closed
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
    trim.box(f, X(18), X(238), 0, 0.6, Y(60), Y(60) + 0.08, pick(CLAY, r(9)), TILE.tiles);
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

function house(b, seed, walls, trim, rich, trade, seen = () => false) {
  const { ring, flags, levels, open } = b;
  const r = (i) => hash(seed, i), size = Math.abs(THREE.ShapeUtils.area(ring.map(([x, z]) => new THREE.Vector2(x, z))));
  const colour = pick(HOUSES, r(1)), top = levels * FLOOR, big = size > 500, frame = r(7) < 0.7 ? TRIM : colour;
  const upstairs = big && levels > 5 ? TILE.office : pick([TILE.shutters, TILE.balconyDoors, TILE.modern, TILE.modern, levels < 4 ? TILE.oldWood : TILE.shutters], r(2));
  const y0 = open ? FLOOR : 0;

  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length], len = Math.hypot(bx - ax, bz - az), flag = flags[i];
    const n = [(bz - az) / len, -(bx - ax) / len], bays = Math.max(1, Math.round(len / BAY)), wide = len / bays;
    const front = flag > '1' && len >= 2, bare = len < 1.4 || (flag === '0' && !(big && levels > 3)), shops = front && !big && !open;
    const kind = (front || flag === '1') && upstairs === TILE.shutters && rich ? TILE.casement : upstairs, base = shops ? FLOOR : y0;
    if (top > base) walls.quad([[bx, base, bz], [ax, base, az], [ax, top, az], [bx, top, bz]], [n[0], 0, n[1]], colour, 0, base / FLOOR, bays, levels, bare ? TILE.plain : kind, bare ? TILE.plain : kind);
    const side = !front && !bare && len > 2.5 && seen((ax + bx) / 2, (az + bz) / 2); // not a shop front, but you can see it from a street
    if (!front && !side) return;

    const a = [(ax - bx) / len, (az - bz) / len], k = (j) => hash(seed * 1.7 + j, i);
    const f = { a, n, at: (s, o, y) => [bx + a[0] * s + n[0] * o, y, bz + a[1] * s + n[1] * o] };
    if (shops) for (let j = 0; j < bays; j++) shopRoom(walls, trim, f, j * wide, wide, colour, (q) => hash(seed * 3.1 + j * 17, i * 5 + q), trade(...f.at((j + 0.5) * wide, 1.5, 0), hash(seed * 3.1 + j * 17, i * 5 + 1)));

    // Edges that make each house stand apart from the next: corner strips, floor ledges, a cornice.
    trim.box(f, 0, len, 0, 0.34, top - 0.12, top + 0.2, frame);
    trim.box(f, 0, len, 0, 0.12, top + 0.2, top + 0.75, colour);
    if (!big) for (const s of [0, len - 0.2]) trim.box(f, s, s + 0.2, 0, 0.13, shops ? FLOOR : y0, top, frame, TILE.concrete, undefined, 'lr');
    else if (kind !== TILE.office) { // the long fronts of offices, schools and villas: a stone foot, flat pillars and a heavy cornice
      if (!open) trim.box(f, 0, len, 0, 0.16, 0, 0.7, GLOOM, TILE.concrete, undefined, 't');
      for (let j = 0; j <= bays; j += bays > 5 ? 2 : 1) { const s = Math.min(len - 0.38, Math.max(0, j * wide - 0.19)); trim.box(f, s, s + 0.38, 0, 0.17, y0, top, frame, TILE.concrete, undefined, 'lr'); }
      trim.box(f, 0, len, 0, 0.5, top + 0.08, top + 0.26, frame);
    }
    const balcony = front && !big && (upstairs === TILE.balconyDoors || k(4) < 0.3), partly = k(12) < 0.5 && bays > 1;
    for (let l = shops || open ? 1 : 0; l < levels; l++) {
      const y = l * FLOOR;
      if (balcony && l) {
        const s0 = partly ? wide * 0.15 : 0.12, s1 = partly ? len - wide * 0.15 : len - 0.12, d = 0.85 + k(13) * 0.35;
        trim.box(f, s0, s1, 0, d, y - 0.16, y, TRIM);
        trim.box(f, s0 + 0.04, s1 - 0.04, 0, d - 0.05, y, y + 0.95, k(14) < 0.5 ? TRIM : STEEL, TILE.railing, [0, 0, (s1 - s0) / 1.4, 1], 'lr', TILE.railing);
        trim.box(f, s0, s1, d - 0.1, d, y + 0.93, y + 1.0, TRIM);
        for (let s = s0 + 0.5; rich && s < s1 - 0.4; s += 1.1) if (hash(s + l, seed) < 0.4) plant(trim, f, s, d - 0.3, y, 0.35 + hash(s, seed + l) * 0.35);
      } else if (l) trim.box(f, 0, len, 0, big ? 0.2 : 0.12, y - 0.08, y + 0.08, frame, TILE.concrete, undefined, 'tb');
      if (rich && upstairs !== TILE.office) for (let j = 0; j < bays; j++) windowParts(trim, f, j * wide, wide, y, kind, (q) => hash(seed * 2.3 + j * 13 + l * 31, i * 5 + q), frame);
    }

    if (side) { const s = 0.35 + k(20) * 0.4; trim.box(f, s, s + 0.11, 0, 0.13, y0, top, STEEL, TILE.concrete, undefined, 'lr'); return; } // a drainpipe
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
    const m = (s, t) => [(s[0] + t[0]) / 2, top + h, (s[1] + t[1]) / 2], up = (s) => [s[0], top, s[1]], c = pick(CLAY, r(4));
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
const within = ([x, z], ring) => ring.reduce((odd, [ax, az], i) => { const [bx, bz] = ring[(i + 1) % ring.length]; return (az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax ? !odd : odd; }, false);
const areas = (rings, holes = []) => {
  const out = [], V = (ring) => ring.map(([x, z]) => new THREE.Vector2(x, z));
  for (const ring of rings) {
    const cut = holes.filter((h) => within(h[0], ring)), all = [ring, ...cut].flat();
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
  const group = new THREE.Group(), [x0, z0, x1, z1] = world.bounds, far = 900;
  group.add(flatMesh([x0 - far, z0 - far, x1 + far, z0 - far, x1 + far, z1 + far, x0 - far, z0 - far, x1 + far, z1 + far, x0 - far, z1 + far], surface('road', 6, '#e4dfd2', 0.8), -10)); // yards and back lots: plain worn concrete
  const pavements = [];
  for (const { kind, width, line } of world.roads) if (kind < 2) ribbon(pavements, line, width / 2 + 5); else if (kind === 3) ribbon(pavements, line, 4);
  group.add(flatMesh(pavements, surface('paving', 2.6, '#cfc8bd'), -9.5));
  group.add(flatMesh(areas([...world.beyond.woods, ...world.grass]), surface('grass', 4, '#b9c98f'), -9));

  const water = flatMesh(areas(world.water, world.islands), new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, photo: { value: skyPicture() }, turn: { value: sky.turn }, sun: { value: sun }, sky: { value: sky.haze }, near: { value: 60 }, far: { value: 600 }, night },
    vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float time, near, far, turn, night; uniform sampler2D photo; uniform vec3 sun, sky; varying vec3 p;
      float wave(vec2 q) { q *= 1.9; return sin(q.x * 1.3 + time) * .5 + sin(q.y * 1.7 - time * 1.2 + q.x * .6) * .5 + sin((q.x + q.y) * 3.1 + time * 1.9) * .25; }
      void main() {
        vec3 eye = cameraPosition - p; float d = length(eye); eye /= d;
        float e = .1, h = wave(p.xz), calm = 1. / (1. + d * d * .0012);
        vec3 n = normalize(vec3((h - wave(p.xz + vec2(e, 0.))) * .05 * calm / e, 1., (h - wave(p.xz + vec2(0., e))) * .05 * calm / e));
        float f = .04 + .5 * pow(1. - max(dot(n, eye), 0.), 3.);
        vec3 up = reflect(-eye, n); up.y = max(up.y, .02); vec3 seen = texture2D(photo, vec2(atan(up.z, up.x) / 6.28319 + turn, asin(up.y) / 1.5708)).rgb;
        vec3 c = mix(vec3(.045, .14, .085), mix(seen, sky, .35) * vec3(.72, .86, .84), f * 1.25) + vec3(1., .85, .6) * pow(max(dot(reflect(-eye, n), sun), 0.), 180.) * 1.4;
        if (night > 0.) { // black water with the lights of the tower, the bridge and the far bank standing in it
          vec3 r = reflect(-eye, n); vec2 way = r.xz / max(length(r.xz), .001); float rise = max(r.y, .001) / max(length(r.xz), .001);
          vec3 lights = vec3(0.); vec2 t = vec2(134.3, 370.3) - p.xz; float go = dot(t, way), off = abs(t.x * way.y - t.y * way.x);
          if (go > 0.) lights += vec3(1., .6, .2) * smoothstep(3.4, 1.2, off) * smoothstep(9.8, 7.5, go * rise) * .9;
          vec2 a = vec2(208.2, 50.2) - p.xz, b = vec2(-45.9, -4.5); float det = way.x * b.y - way.y * b.x, s = (a.x * b.y - a.y * b.x) / det, u = (a.x * way.y - a.y * way.x) / det;
          if (s > 0. && u > 0. && u < 1.) lights += vec3(1., .13, .06) * smoothstep(3.6, 1.5, s * rise) * .9;
          float spot = atan(way.y, way.x) * 46.; lights += mix(vec3(1., .7, .35), vec3(.9, .3, .25), step(.8, fract(sin(floor(spot) * 91.7) * 437.5))) * step(.45, fract(sin(floor(spot) * 12.9) * 437.5)) * smoothstep(.45, .1, abs(fract(spot) - .5)) * smoothstep(.1, .02, rise) * .5;
          c = mix(c, vec3(.006, .012, .02) + f * vec3(.03, .035, .06) + lights, night);
        }
        gl_FragColor = vec4(mix(c, sky, smoothstep(near, far, d) * .55), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), -8);
  group.add(water);

  const lanes = [], paths = [], tar = [], lines = [];
  for (const { width, line } of world.beyond.roads) ribbon(tar, line, width / 2);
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

  group.add(flatMesh(paths, surface('paving', 2.2, '#f0e4d2'), -7), flatMesh(lanes, surface('road', 4, '#d6cdbf', 1.2), -6), flatMesh(tar, surface('road', 5, '#cfcfd2', 1.2), -4), flatMesh(lines, new THREE.MeshLambertMaterial({ color: '#d9d6cc' }), -3));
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

export function buildCity(world, sun, sky, rich, lush) { // rich: everything that sticks out of a wall; lush: finer trees close by
  const scene = new THREE.Group(), blocks = new Map(), material = cityMaterial(sun);
  // What each shop front sells: the real shop standing there if the map has one, otherwise what the street is known for.
  const shops = new Map(), cell = (x, z) => `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
  for (const q of world.shops) { const k = cell(q[0], q[1]); if (!shops.has(k)) shops.set(k, []); shops.get(k).push(q); }
  const trade = (x, _, z, luck) => {
    let best = null, most = 6.5;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const q of shops.get(cell(x + i * 8, z + j * 8)) ?? []) { const d = Math.hypot(q[0] - x, q[1] - z); if (!q.used && d < most) { most = d; best = q; } }
    if (best) { best.used = true; return best[2]; }
    const street = world.nearestRoad(x, z, 2, true)?.road.name.replace(/^Phố /, ''), list = TRADES[street];
    return list && (luck * 7.77) % 1 < 0.75 ? pick(list, luck) : pick(COMMON, luck);
  };
  // People who stay in one place, as [x, z, angle, what they do, who (0 to 7)], and parked motorbikes, as [x, z, angle, seed].
  const folk = [], parked = [], pots = [], carts = [];
  const block = (x, z) => {
    const k = `${Math.floor(x / BLOCK)},${Math.floor(z / BLOCK)}`;
    if (!blocks.has(k)) blocks.set(k, { x: (Math.floor(x / BLOCK) + 0.5) * BLOCK, z: (Math.floor(z / BLOCK) + 0.5) * BLOCK, walls: new Pieces(), trim: new Pieces(), props: {} });
    return blocks.get(k);
  };
  const put = (what, x, z, ...rest) => (block(x, z).props[what] ??= []).push([x, z, ...rest]);

  const seen = (x, z) => { const near = rich && world.nearestRoad(x, z, 1); return near && near.distance < near.road.width / 2 + 13; };
  world.buildings.forEach((b, i) => {
    const at = block(...b.ring[0]);
    house(b, i + 1, at.walls, at.trim, rich, trade, seen);
    // Fill the wider pavements: rows of parked motorbikes, food stalls and street sellers.
    b.ring.forEach(([ax, az], j) => {
      if (b.flags[j] < '2') return;
      const [bx, bz] = b.ring[(j + 1) % b.ring.length], len = Math.hypot(bx - ax, bz - az), n = [(bz - az) / len, -(bx - ax) / len], turn = Math.atan2(n[0], n[1]), r = hash(i, j + 50);
      const spot = (s, out) => [ax + ((bx - ax) * s) / len + n[0] * out, az + ((bz - az) * s) / len + n[1] * out];
      const free = (p, radius, inRoad = 0) => { const near = world.nearestRoad(...p); return !world.collide({ x: p[0], z: p[1] }, radius) && (!near || near.distance > near.road.width / 2 + radius - inRoad); };
      if (len < 2.4) return;
      const beer = /Tạ Hiện|Lương Ngọc Quyến/.test(world.nearestRoad(...spot(len / 2, 1.5), 2, true)?.road.name), wide = b.flags[j] === '3', who = (k, s = 0) => Math.floor(hash(i + k * 7.1, j + 9 + s * 3.3) * 8);
      const chat = (s, out) => { // two people talking in front of a shop
        const p = spot(s, out), q = spot(s + 0.95, out + 0.1), d = Math.atan2(q[0] - p[0], q[1] - p[1]);
        if (free(p, 0.3) && free(q, 0.3)) { folk.push([...p, d + 0.25, 'talk', who(1)], [...q, d + Math.PI - 0.25, 'talk', (who(1) + 3) % 8]); world.addPost(...p, 0.22); world.addPost(...q, 0.22); }
      };
      const table = (p, nth = 0) => {
        put('cafe', ...p, turn); world.addPost(...p, 0.9);
        if (!beer && hash(i, j + 77) < 0.6) { const q = [p[0] + n[1] * 1.25, p[1] - n[0] * 1.25]; if (free(q, 0.3)) { put('pot', ...q, turn); pots.push(q); world.addPost(...q, 0.3); } }
        const s = Math.sin(turn), c = Math.cos(turn);
        for (const [k, [u, v, face]] of [[0.72, 0, -Math.PI / 2], [-0.72, 0, Math.PI / 2], [0, 0.72, Math.PI]].entries()) if (hash(i + k, j) < 0.85) folk.push([p[0] + u * c + v * s, p[1] - u * s + v * c, turn + face, 'sit', (who(3, nth) + k * 3) % 8, beer]);
      };
      if (beer && r < 0.8) for (let s = 1.2; s < len - 0.8; s += 2.2) { const p = spot(s, 1.05); if (free(p, 0.75, 0.9)) table(p, s); }
      else if (!wide) { if (r < 0.1) chat(len * 0.3, 0.55); }
      else if (r < 0.66) {
        const atMarket = Math.hypot(ax + 204.4, az + 748.8) < 40; // its pillars stand proud of the wall
        for (let s = 0.6; s < Math.min(len - 0.5, 9); s += 0.72) {
          const p = spot(s, atMarket ? 2 : 1.15), h = hash(i + s, j);
          if (h < 0.88 && free(p, 0.35)) { parked.push([...p, turn + (h - 0.4) * 0.35, Math.floor(h * 1e4)]); world.addPost(...p, 0.35); }
        }
      }
      else if (r < 0.8) { const p = spot(len / 2, 1.3); if (free(p, 0.9)) table(p); }
      else if (r < 0.86) { const p = spot(len / 2, 1.6); if (free(p, 0.7) && hash(j + 3, i) < 0.5) { carts.push([...p, turn]); world.addPost(...p, 0.65); folk.push([p[0] - n[0] * 0.75, p[1] - n[1] * 0.75, turn, 'talk', 2], [p[0] + n[0] * 1.1, p[1] + n[1] * 1.1, turn + Math.PI, 'talk', who(5)]); } else if (free(p, 0.6)) { put('baskets', ...p, turn + Math.PI / 2); folk.push([...p, turn + Math.PI / 2, 'talk', 2]); world.addPost(...p, 0.5); } }
      else chat(len * 0.4, 1.2);
    });
  });

  // The cathedral and the opera house: real outlines, taller walls. Their fronts are models.
  for (const [ring, c, floors, tile = TILE.arched] of [[world.landmarks.cathedral, '#a9a498', 3.6], [world.landmarks.opera, '#e6bd62', 3.6], [world.landmarks.puppet, '#dcb67a', 3.5, TILE.modern], [world.landmarks.whiteHorse, '#a39d8e', 1, TILE.plain]]) {
    const { walls } = block(...ring[0]), colour = new THREE.Color(c), top = floors * 4;
    ring.forEach(([ax, az], i) => {
      const [bx, bz] = ring[(i + 1) % ring.length], len = Math.hypot(bx - ax, bz - az);
      if (ring === world.landmarks.whiteHorse && i === 1) return; // open to the street: doors and columns stand there
      walls.quad([[bx, 0, bz], [ax, 0, az], [ax, top, az], [bx, top, bz]], [(bz - az) / len, 0, -(bx - ax) / len], colour, 0, 0, Math.max(1, Math.round(len / 4)), Math.max(1, Math.floor(floors)), tile, tile);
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
      if (height > 0.4) walls.quad([[p[0][0], y0, p[0][1]], [p[1][0], y0, p[1][1]], [p[1][0], height, p[1][1]], [p[0][0], height, p[0][1]]], [n[0] * s, 0, n[1] * s], grey, 0, y0 / 5, 1, height / 5, z > -545 && z < -395 ? TILE.mural : TILE.rubble); // the painted stretch of Phùng Hưng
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

  // The city beyond the edge of the ride: real outlines, plain walls.
  world.beyond.houses.forEach((b, i) => { const at = block(...b.ring[0]); house(b, i + 20001, at.walls, at.trim, false, trade); });

  // Garden walls, and the corrugated metal round building sites.
  for (const { x, z, angle, length, site } of world.fences) {
    const d = [Math.sin(angle), Math.cos(angle)], n = [d[1], -d[0]], f = { a: d, n, at: (s, o, y) => [x + d[0] * s + n[0] * o, y, z + d[1] * s + n[1] * o] }, l = length / 2, { walls } = block(x, z);
    walls.box(f, -l, l, -0.08, 0.08, 0, site ? 2.4 : 1.7, new THREE.Color(site ? '#5f86a8' : '#e3cf9a'), site ? TILE.metal : TILE.concrete);
    if (!site) walls.box(f, -l, -l + 0.4, -0.2, 0.2, 0, 2, new THREE.Color('#d9c48c'), TILE.concrete);
  }

  // Streets in the south, laid out by the French, have big old trees and iron lamps. The old quarter has smaller trees and cables.
  const south = (z) => z > 230;
  for (const [x, z] of world.trees) put(`tree${Math.floor(hash(x, z) * 3)}`, x, z, hash(z, x) * 6.3, 0.85 + hash(x, z + 1) * 0.55 + (south(z) && world.nearestRoad(x, z, 1)?.distance < 9 ? 0.45 : 0));
  for (const ring of world.beyond.woods) {
    const xs = ring.map((q) => q[0]), zs = ring.map((q) => q[1]), [[ax, , az, , bx, , bz], reach] = [world.bounds.flatMap((v) => [v, 0]), 280];
    for (let x = Math.max(ax - reach, Math.min(...xs)); x < Math.min(bx + reach, Math.max(...xs)); x += 11) for (let z = Math.max(az - reach, Math.min(...zs)); z < Math.min(bz + reach, Math.max(...zs)); z += 11) {
      const p = [x + hash(x, z) * 9, z + hash(z, x) * 9];
      if ((p[0] < ax || p[0] > bx || p[1] < az || p[1] > bz) && within(p, ring)) put(`tree${Math.floor(hash(x, z + 2) * 3)}`, ...p, hash(z, x + 3) * 6.3, 0.9 + hash(x, z + 1) * 0.7);
    }
  }

  // Power poles along the streets, with the famous bundles of cable between them.
  const wires = [], poles = [], lamps = [];
  for (const { kind, width, line } of world.roads) {
    if (kind !== 1 || width < 5) continue;
    let last = null;
    for (const [x, z, dx, dz] of along(line, 32, 10)) {
      const o = width / 2 + 0.7, p = [x - dz * o, z + dx * o], near = world.nearestRoad(...p);
      if (world.collide({ x: p[0], z: p[1] }, 0.25) || near.distance < near.road.width / 2 + 0.2) { last = null; continue; }
      (south(z) ? lamps : poles).push([...p, Math.atan2(dx, dz)]);
      world.addPost(...p, 0.16);
      if (south(z)) { last = null; continue; }
      if (last) for (let k = 0; k < 7; k++) {
        const y = 6.1 + (k % 4) * 0.24, sag = 0.35 + hash(k, x) * 0.7, e = (k - 3) * 0.07;
        for (let s = 0; s < 6; s++) for (const t of [s / 6, (s + 1) / 6]) wires.push(last[0] + (p[0] - last[0]) * t + e, y - sag * 4 * t * (1 - t), last[1] + (p[1] - last[1]) * t + e);
      }
      last = p;
    }
  }
  const wireShape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
  scene.add(new THREE.LineSegments(wireShape, new THREE.LineBasicMaterial({ color: '#25262a' })));

  // Cars parked along the widest streets.
  for (const road of world.roads) {
    if (road.kind > 1 || road.width < 10 || /Đinh Tiên Hoàng|Lê Thái Tổ|Hàng Khay|Quảng trường/.test(road.name)) continue; // kept clear beside the lake
    road.parked = true;
    for (const [x, z, dx, dz] of along(road.line, 6.4, 12)) for (const side of [-1, 1]) {
      const o = (road.width / 2 - 1.1) * side, p = [x - dz * o, z + dx * o], h = hash(x + side, z);
      if (h > 0.5 || [-5, 0, 5].some((s) => { const q = [p[0] + dx * s, p[1] + dz * s], near = world.nearestRoad(...q); return world.collide({ x: q[0], z: q[1] }, 0.9) || !near || near.road.name !== road.name || near.distance < road.width / 2 - 1.9; })) continue;
      parked.push([...p, Math.atan2(dx, dz) + (side < 0 && !road.oneway ? Math.PI : 0) + (h - 0.25) * 0.05, Math.floor(h * 1e4), h < 0.34 ? 2 : 3]);
      for (const s of [-1.1, 0, 1.1]) world.addPost(p[0] + dx * s, p[1] + dz * s, 0.85);
    }
  }

  // Life around the lake: benches, people taking pictures, flower and balloon sellers, and dancers in front of the king.
  const roomy = (p, r) => { const near = world.nearestRoad(...p, 1); return !world.collide({ x: p[0], z: p[1] }, r) && (!near || near.distance > near.road.width / 2 + r); };
  const gate = world.bridge, atBridge = (x, z) => { const X = x - gate.ax, Z = z - gate.az, on = X * gate.dir[0] + Z * gate.dir[1]; return on > -9 && on < gate.length + 7 && Math.abs(X * gate.dir[1] - Z * gate.dir[0]) < 2.4; };
  const someone = (x, z, angle, clip, who) => { if (atBridge(x, z)) return; folk.push([x, z, angle, clip, who]); if (clip !== 'sit') world.addPost(x, z, 0.22); };
  for (const road of world.roads) {
    if (road.kind < 2 || !road.line.some(([x, z]) => x > -10 && x < 300 && z > -60 && z < 620)) continue;
    for (const [x, z, dx, dz] of along(road.line, 13, 5)) {
      const h = hash(x, z), to = Math.atan2(134 - x, Math.max(100, Math.min(480, z)) - z), side = Math.sign(Math.cos(Math.atan2(-dz, dx) - to)) || 1, o = (road.width / 2 + 0.75) * side, p = [x - dz * o, z + dx * o];
      if (!roomy(p, 0.6) || world.groundY(x, z) > 0) continue;
      const c = Math.cos(to), s = Math.sin(to), who = Math.floor(hash(z, x) * 8);
      if (h < 0.55) {
        put('bench', ...p, to); world.addPost(...p, 0.7);
        for (const [k, u] of [[0, -0.4], [1, 0.4]]) if (hash(x + k, z + 5) < 0.72) someone(p[0] + c * u + s * 0.05, p[1] - s * u + c * 0.05, to + (0.5 - k) * 0.5, 'sit', (who + k * 3) % 8);
      } else if (h < 0.72) { someone(...p, to, 'photo', who); someone(p[0] + c * 0.8, p[1] - s * 0.8, to - 0.6, 'talk', (who + 1) % 8); }
      else if (h < 0.79) { put('balloons', ...p, 0); someone(p[0] + 0.3, p[1], to + Math.PI, 'talk', 3); }
      else if (h < 0.87) { put('flowerBike', ...p, to + 1.57); world.addPost(...p, 0.5); someone(p[0] + s * 0.75, p[1] + c * 0.75, to + Math.PI, 'talk', 2); }
    }
  }
  for (let i = 0; i < 6; i++) for (let j = 0; j < 7; j++) { const p = [334 + i * 2.5, 402 + j * 2.6]; if (Math.hypot(p[0] - 363.8, p[1] - 413.2) > 8 && roomy(p, 0.5) && !world.trees.some((t) => Math.hypot(t[0] - p[0], t[1] - p[1]) < 1)) someone(...p, Math.PI / 2, 'dance', (i * 3 + j * 5) % 8); }
  for (const [x, z, tx, tz] of [[-172, 254, -196, 268], [650, 764, 672, 770], [340, 413, 364, 413], [36, -680, 128, -683], [-224, -739, -204, -749], [214, 51, 185, 48], [6, -497, 4, -503], [231, -47, 239, -52]]) for (let i = 0; i < 9; i++) { // visitors in front of the sights
    const p = [x + (hash(i, x) - 0.5) * 13, z + (hash(z, i) - 0.5) * 13], to = Math.atan2(tx - p[0], tz - p[1]);
    if (roomy(p, 0.4)) someone(...p, to + (i % 3 === 1 ? 2.6 : 0), i % 3 ? 'talk' : 'photo', (i * 5 + 1) % 8);
  }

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
  const market = markets(world, along, carts), glow = makeGlow(12000);
  for (const [x, z, angle, clip, who, when, sells] of market.folk) folk.push([x, z, angle, clip, who, false, when, sells]);
  const lampArm = new THREE.BoxGeometry(0.12, 0.07, 1.5).translate(0, 6.3, 0.75).toNonIndexed(), armSpots = poles.map(([x, z, angle]) => { const near = world.nearestRoad(x, z, 1); return [x, z, near ? Math.atan2(near.x - x, near.z - z) : angle]; });
  lampArm.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(lampArm.attributes.position.count * 3).fill(0.4), 3));
  for (const [x, z, a] of armSpots) { const X = x + Math.sin(a) * 1.4, Z = z + Math.cos(a) * 1.4; glow.add1(X, 6.2, Z, 1.1, 1.1, 0.72, 0.36); glow.add1(X, 0.06, Z, 9, 0.34, 0.18, 0.07, true); }
  for (const [x, z, a] of lamps) { for (const s of [-1, 1]) glow.add1(x + Math.cos(a) * 0.55 * s, 4.2, z - Math.sin(a) * 0.55 * s, 0.8, 1, 0.74, 0.42); glow.add1(x, 0.06, z, 8, 0.32, 0.18, 0.07, true); }
  for (const [x, y, z] of market.bulbs) { glow.add1(x, y, z, 0.55, 0.42, 0.29, 0.15); glow.add1(x, 0.06, z, 3.4, 0.1, 0.058, 0.023, true); }
  scene.add(market.always, market.evening, lanterns(world, along, market.details, glow), glow);
  scene.add(copies(lampArm, armSpots), copies(streetLamp(), lamps), copies(rodShape(0.12, 7.2), poles), copies(rodShape(0.035, 3.25), posts, false));

  const shapes = {
    tree0: tree(0), tree1: tree(1), tree2: tree(2), cafe: cafe(), baskets: baskets(), bench: bench(), balloons: balloons(), flowerBike: flowerBike(), pot: pot(),
    ...(lush ? { fine0: tree(0, true), fine1: tree(1, true), fine2: tree(2, true) } : {}),
  };
  // Small things are only drawn close by; `reach` is in metres from the middle of a block.
  const details = market.details;
  for (const b of blocks.values()) {
    if (b.walls.index.length) scene.add(b.walls.mesh(material));
    const trim = b.trim.index.length ? [[b.trim.mesh(material), 280]] : [];
    b.walls = b.trim = null; // built, so let the working copies go
    const props = Object.entries(b.props).flatMap(([what, spots]) => {
      const kind = what.startsWith('tree') && what[4], make = (shape) => copies(shapes[shape], spots, true, kind ? leafy() : paint);
      return !kind ? [[make(what), 170]] : lush ? [[make(`fine${kind}`), 190], [make(what), 420, 190]] : [[make(what), 420]]; // close trees have more leaves
    });
    for (const [mesh, reach, from = -1] of [...trim, ...props]) {
      details.push({ mesh, reach, from, x: b.x, z: b.z, tree: mesh.material === leafy() });
      scene.add(mesh);
    }
  }
  const { group, water } = ground(world, sun, sky);
  scene.add(group, landmarks(world));

  return {
    scene, folk, parked, pots,
    evening(on) { night.value = on ? 1 : 0; market.evening.visible = on; glow.visible = on; world.hours.night = on; },
    simplify() { for (const d of details) if (!d.tree) d.mesh.castShadow = false; glow.material.uniforms.reach.value = 90; }, // for slow graphics chips
    update(x, z, time, scale, eyes) {
      water.material.uniforms.time.value = leafy().wind.value = time;
      for (const d of details) { const far = Math.hypot(d.x - x, d.z - z); d.mesh.visible = far < d.reach * scale && far >= d.from * scale;
        if (!d.mesh.visible || !d.spots || !eyes) continue; // stalls: also skip a group when houses hide every one of them
        if ((++d.look & 7) === 0 || d.away === undefined) d.away = d.spots.every((s) => world.hidden(eyes.x, eyes.z, s[0], s[1], 7));
        d.mesh.visible = !d.away;
      }
    },
  };
}

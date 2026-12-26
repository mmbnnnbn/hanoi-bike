// Every picture in the city is drawn here in code, so there are no image files and no image licences.
import * as THREE from 'three';

const SIZE = 256;
const FONT = '"Arial Black", "Segoe UI Black", Arial, sans-serif';

// One tile is one window bay wide (about 3.6 m) and one floor high (3.4 m).
// Pure greys are "paint": the shader tints them with the building's own colour. Anything else keeps its colour.
const GLASS = '#33434d', WOOD = '#6b452c', GREEN = '#3f6f5a';
const rect = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };

function plaster(g, base = 236) {
  rect(g, `rgb(${base},${base},${base})`, 0, 0, SIZE, SIZE);
  for (let i = 0; i < 26; i++) { // rain streaks
    const v = base - 10 - Math.random() * 22 | 0;
    g.globalAlpha = 0.35;
    rect(g, `rgb(${v},${v},${v})`, Math.random() * SIZE, Math.random() * 120, 1 + Math.random() * 7, 60 + Math.random() * 190);
  }
  g.globalAlpha = 1;
}
function floorBand(g) {
  rect(g, 'rgb(205,205,205)', 0, 244, SIZE, 12);
  rect(g, 'rgb(170,170,170)', 0, 240, SIZE, 4);
}
function louvres(g, c, x, y, w, h) {
  rect(g, c, x, y, w, h);
  g.fillStyle = 'rgba(0,0,0,.28)';
  for (let i = y + 6; i < y + h - 5; i += 8) g.fillRect(x + 5, i, w - 10, 3);
}
function bars(g, c, x, y, w, h, gap) {
  g.fillStyle = c;
  g.fillRect(x, y, w, 5);
  g.fillRect(x, y + h - 4, w, 4);
  for (let i = x; i < x + w; i += gap) g.fillRect(i, y, 3, h);
}
const any = (list) => list[Math.random() * list.length | 0];
// What you see through an open shop front. Each takes the box to fill and the shop's colour.
const INSIDE = {
  shelves(g, x, y, w, h, c) {
    rect(g, '#7d6650', x, y, w, h);
    const colours = [c, '#c9843a', '#e2cf9c', '#b5503c', '#5d93a3', '#efe8d6', '#8a9a52', '#d9a83f'], q = h / 4;
    for (let row = 0; row < 4; row++) {
      const floor = y + (row + 1) * q - 4, kind = (row + (Math.random() * 3 | 0)) % 3;
      rect(g, 'rgba(30,18,8,.35)', x, floor - q + 4, w, 9);
      rect(g, '#4b3524', x, floor, w, 4);
      for (let i = 3; i < w - 14;) {
        const col = any(colours);
        if (kind === 0) { // jars and bottles
          const s = 11 + Math.random() * 5, t = q * (0.5 + Math.random() * 0.2);
          g.fillStyle = col; g.beginPath(); g.roundRect(x + i, floor - t, s, t, 4); g.fill();
          rect(g, '#5a4632', x + i + 2, floor - t - 4, s - 4, 5); rect(g, 'rgba(255,255,240,.4)', x + i + 2, floor - t + 4, 2, t - 8); rect(g, '#f3ead2', x + i + 2, floor - t * 0.6, s - 4, t * 0.3);
          i += s + 3;
        } else if (kind === 1) { // boxes, some stacked
          const s = 18 + Math.random() * 16, t = q * (0.3 + Math.random() * 0.12), high = Math.random() < 0.6 ? 2 : 1;
          for (let k = 0; k < high; k++) { rect(g, k ? any(colours) : col, x + i, floor - t * (k + 1), s, t - 1); rect(g, 'rgba(255,250,235,.55)', x + i + 4, floor - t * (k + 0.7), s - 8, t * 0.3); }
          i += s + 3;
        } else { // baskets and sacks, heaped
          const s = 30 + Math.random() * 12;
          g.fillStyle = col; g.beginPath(); g.ellipse(x + i + s / 2, floor - q * 0.34, s / 2 - 2, q * 0.26, 0, 0, 7); g.fill();
          g.fillStyle = '#a98350'; g.beginPath(); g.moveTo(x + i, floor - q * 0.36); g.lineTo(x + i + s, floor - q * 0.36); g.lineTo(x + i + s - 5, floor); g.lineTo(x + i + 5, floor); g.fill();
          i += s + 3;
        }
      }
    }
  },
  food(g, x, y, w, h, c) {
    rect(g, '#d9c08a', x, y, w, h * 0.62); // a lit, tiled room
    g.fillStyle = 'rgba(120,85,40,.25)';
    for (let i = 0; i < w; i += 14) g.fillRect(x + i, y, 1, h * 0.62);
    for (let i = 0; i < 3; i++) rect(g, any(['#b5482f', '#f2ead2', '#5f7f6d']), x + 14 + i * w / 3, y + 12, w / 5, 30); // menus
    rect(g, '#aeb8b8', x + 8, y + h * 0.5, w * 0.55, h * 0.42); // glass food cabinet
    rect(g, '#f6dfa8', x + 13, y + h * 0.53, w * 0.55 - 10, h * 0.2);
    for (let i = 0; i < 6; i++) rect(g, any(['#c4682f', '#8fae4e', '#d9a441', '#a23b26']), x + 17 + i * w * 0.08, y + h * 0.63, w * 0.06, h * 0.09);
    for (const s of [0.66, 0.84]) { rect(g, '#d8281e', x + w * s, y + h * 0.78, w * 0.12, 6); rect(g, '#a81d16', x + w * s + 4, y + h * 0.78 + 6, w * 0.12 - 8, h * 0.17); }
  },
  hanging(g, x, y, w, h, c) {
    rect(g, '#8b9296', x, y + 6, w, 4);
    for (let i = 3; i < w - 16; i += 19) {
      const col = any([c, '#d7486b', '#e8b93f', '#3d7fa6', '#f1e8da', '#4f8f6a', '#8c4b9b']), t = h * (0.55 + Math.random() * 0.25);
      rect(g, col, x + i, y + 12, 16, t);
      rect(g, 'rgba(0,0,20,.2)', x + i + 11, y + 12, 5, t);
    }
  },
  lanterns(g, x, y, w, h) {
    for (let i = 0; i < 13; i++) {
      const a = x + 18 + (i * 37) % (w - 34), b = y + 18 + (i * 53) % (h - 44), r = 12 + (i % 3) * 4, col = any(['#e23a24', '#f2a53a', '#d9366e', '#ffd24a', '#3f9f8a']);
      rect(g, '#5a4a30', a, y, 1, b - y);
      g.fillStyle = col; g.beginPath(); g.ellipse(a, b, r, r * 0.85, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,240,190,.45)'; g.beginPath(); g.ellipse(a, b, r * 0.45, r * 0.7, 0, 0, 7); g.fill();
      rect(g, '#d9a53a', a - 2, b + r * 0.85, 4, 8);
    }
  },
};
const FITTINGS = ['food', 'food', 'food', 'food', 'shelves', 'hanging', 'food', 'lanterns', 'food', 'shelves', 'shelves', 'food', 'shelves', 'shelves']; // one per shop below

const SHOPS = [ // generic trades, not real businesses
  ['PHỞ BÒ', '#b3261e', '#ffe28a'], ['CÀ PHÊ', '#4a2c1a', '#f7e7c6'], ['BÚN CHẢ', '#d9a514', '#7c1410'],
  ['BIA HƠI', '#1f7a3d', '#fff3b0'], ['TẠP HÓA', '#1d5fa8', '#ffffff'], ['LỤA TƠ TẰM', '#7b1f4b', '#ffd9e6'],
  ['BÁNH MÌ', '#e07b1a', '#fff7dc'], ['ĐÈN LỒNG', '#a81616', '#ffd24a'], ['TRÀ ĐÁ', '#2c7f78', '#f1fff9'],
  ['SỬA XE', '#28323c', '#ffcf33'], ['GIÀY DÉP', '#5b3b8a', '#ffffff'], ['CHÈ & KEM', '#e2557c', '#fffbe8'],
  ['THUỐC BẮC', '#1c5a36', '#ffe9a8'], ['ĐỒ GỖ', '#6e4423', '#ffe2b0'],
];
const BLADES = [
  ['KHÁCH SẠN', '#0f4c9c', '#fff'], ['KARAOKE', '#8a1c8f', '#ffe45c'], ['PHỞ GÀ', '#c62a1c', '#fff2b8'], ['CAFE', '#3a2416', '#ffe6bd'],
  ['BÁNH CUỐN', '#e8b21c', '#7a160f'], ['NHÀ NGHỈ', '#0d7a62', '#fff'], ['CẮT TÓC', '#c01f3a', '#fff'], ['XÔI CHÈ', '#e26f1b', '#fffbe0'],
];

function fitText(g, text, x, y, w, size) {
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  do g.font = `${size}px ${FONT}`; while (g.measureText(text).width > w && --size > 8);
  g.fillText(text, x, y);
}

function shop([name, colour, ink], i) {
  return (g) => {
    plaster(g);
    rect(g, '#241d1a', 14, 74, 228, 182); // the open front
    INSIDE[FITTINGS[i]](g, 20, 78, 216, 172, colour);
    rect(g, 'rgba(20,14,10,.35)', 14, 74, 228, 14); // shade under the sign
    rect(g, colour, 4, 12, 248, 58);
    rect(g, 'rgba(255,255,255,.18)', 4, 12, 248, 5);
    g.fillStyle = ink;
    fitText(g, name, 128, 43, 226, 44);
  };
}
function blade([name, colour, ink]) {
  return (g) => {
    rect(g, colour, 0, 0, SIZE, SIZE);
    g.strokeStyle = ink;
    g.lineWidth = 8;
    g.strokeRect(8, 6, 240, 244);
    g.save();
    g.translate(128, 128);
    g.rotate(Math.PI / 2);
    g.scale(1, 2); // the sign is tall and narrow, so letters are stretched here and look right on the wall
    g.fillStyle = ink;
    fitText(g, name, 0, 3, 222, 62);
    g.restore();
  };
}

const TILES = {
  // The first CUT_OUTS tiles have holes: whatever is not drawn is see-through.
  railing: (g) => { rect(g, 'rgb(240,240,240)', 0, 0, SIZE, 34); rect(g, 'rgb(225,225,225)', 0, 222, SIZE, 34);
    for (let x = 6; x < SIZE; x += 32) { rect(g, 'rgb(232,232,232)', x, 0, 15, SIZE); rect(g, 'rgb(196,196,196)', x + 11, 0, 4, SIZE); } },
  cage: (g) => { for (let x = 0; x < SIZE; x += 32) rect(g, 'rgb(225,225,225)', x, 0, 8, SIZE); for (const y of [0, 120, 246]) rect(g, 'rgb(205,205,205)', 0, y, SIZE, 10); },
  leaves: (g) => { for (let i = 0; i < 150; i++) {
    const a = Math.random() * 7, d = Math.sqrt(Math.random()) * 104, v = 120 + Math.random() * 120 | 0;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.beginPath(); g.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 21, 9, Math.random() * 7, 0, 7); g.fill();
  } },
  casement: (g) => { // a window without its shutters, which are built separately
    plaster(g); floorBand(g);
    rect(g, '#5b4a3a', 72, 58, 112, 134);
    for (const x of [78, 131]) { rect(g, GLASS, x, 64, 47, 122); rect(g, '#5b4a3a', x, 104, 47, 4); }
  },
  plain: (g) => { plaster(g); floorBand(g); },
  shutters: (g) => {
    plaster(g); floorBand(g);
    rect(g, 'rgb(250,250,250)', 62, 48, 132, 150);
    rect(g, GLASS, 72, 58, 112, 134);
    louvres(g, GREEN, 72, 58, 36, 134);
    louvres(g, GREEN, 148, 58, 36, 134);
    rect(g, 'rgb(190,190,190)', 56, 198, 144, 9);
  },
  balconyDoors: (g) => {
    plaster(g); floorBand(g);
    rect(g, 'rgb(250,250,250)', 58, 34, 140, 208);
    louvres(g, '#7a5233', 68, 46, 58, 194);
    louvres(g, '#7a5233', 130, 46, 58, 194);
  },
  modern: (g) => {
    plaster(g); floorBand(g);
    rect(g, '#c9d3d8', 40, 56, 126, 122);
    rect(g, GLASS, 46, 62, 55, 110);
    rect(g, '#48606e', 105, 62, 55, 110);
    bars(g, '#dfe5e6', 40, 56, 126, 122, 21);
    rect(g, '#e4e6e0', 184, 148, 58, 44); // air conditioner
    g.fillStyle = '#7f8a8c';
    g.beginPath(); g.arc(205, 170, 16, 0, 7); g.fill();
    rect(g, 'rgb(180,180,180)', 206, 192, 3, 48);
  },
  oldWood: (g) => {
    plaster(g, 224); floorBand(g);
    rect(g, WOOD, 28, 70, 200, 126);
    for (let x = 34; x < 220; x += 33) { rect(g, '#7d5437', x, 76, 27, 58); rect(g, '#8a5f3f', x, 140, 27, 50); }
    bars(g, '#4b2f1d', 24, 176, 208, 40, 13);
  },
  office: (g) => {
    rect(g, 'rgb(215,215,215)', 0, 0, SIZE, SIZE);
    rect(g, '#41606f', 8, 34, 240, 178);
    g.fillStyle = 'rgba(190,225,240,.28)';
    g.beginPath(); g.moveTo(20, 212); g.lineTo(110, 34); g.lineTo(160, 34); g.lineTo(70, 212); g.fill();
    for (const x of [66, 126, 186]) rect(g, '#dce3e6', x, 34, 5, 178);
  },
  concrete: (g) => { plaster(g, 200); },
  tiles: (g) => {
    rect(g, 'rgb(225,225,225)', 0, 0, SIZE, SIZE);
    for (let y = 0; y < SIZE; y += 16) for (let x = 0; x < SIZE; x += 16) {
      const v = 175 + Math.random() * 65 | 0;
      rect(g, `rgb(${v},${v},${v})`, x + (y % 32 ? 8 : 0), y, 14, 13);
    }
  },
  metal: (g) => { for (let x = 0; x < SIZE; x += 16) { rect(g, 'rgb(232,232,232)', x, 0, 9, SIZE); rect(g, 'rgb(178,178,178)', x + 9, 0, 7, SIZE); } },
  awning: (g) => { for (let x = 0; x < SIZE; x += 64) { rect(g, 'rgb(238,238,238)', x, 0, 32, SIZE); rect(g, '#f4ecd8', x + 32, 0, 32, SIZE); } },
  flag: (g) => {
    rect(g, '#da251d', 0, 0, SIZE, SIZE);
    g.fillStyle = '#ffde00';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.382 : 1;
      g.lineTo(128 + Math.cos(a) * r * 58, 128 + Math.sin(a) * r * 87); // the flag is 3:2, so the star is drawn tall
    }
    g.fill();
  },
  arched: (g) => { // the cathedral and the opera house
    plaster(g, 228); floorBand(g);
    g.fillStyle = 'rgb(248,248,248)';
    g.beginPath(); g.arc(128, 100, 58, Math.PI, 0); g.lineTo(186, 222); g.lineTo(70, 222); g.fill();
    g.fillStyle = '#39444c';
    g.beginPath(); g.arc(128, 102, 46, Math.PI, 0); g.lineTo(174, 214); g.lineTo(82, 214); g.fill();
    rect(g, 'rgb(240,240,240)', 125, 58, 6, 156);
    rect(g, 'rgb(240,240,240)', 82, 134, 92, 5);
  },
  mural: (g) => { // a painted arch under the railway
    for (let y = 0; y < SIZE; y += 32) for (let x = -32; x < SIZE; x += 64) {
      const v = 150 + Math.random() * 45 | 0;
      rect(g, `rgb(${v},${v},${v})`, x + (y % 64 ? 32 : 0), y, 61, 29);
    }
    g.save();
    g.beginPath(); g.arc(128, 128, 92, Math.PI, 0); g.lineTo(220, 256); g.lineTo(36, 256); g.clip();
    const sky = g.createLinearGradient(0, 40, 0, 256);
    sky.addColorStop(0, '#f2b45e'); sky.addColorStop(1, '#e9d9a6');
    g.fillStyle = sky; g.fillRect(0, 0, SIZE, SIZE);
    rect(g, '#c05a3a', 48, 130, 40, 126); rect(g, '#e2b04a', 88, 108, 36, 148); rect(g, '#5e8f86', 124, 140, 42, 116); rect(g, '#b8443a', 166, 118, 50, 138);
    for (let x = 56; x < 210; x += 24) for (const y of [150, 185]) rect(g, '#3a3f44', x, y, 11, 17);
    g.restore();
  },
};
SHOPS.forEach((s, i) => { TILES[`shop${i}`] = shop(s, i); });
BLADES.forEach((s, i) => { TILES[`blade${i}`] = blade(s); });

export const TILE = Object.fromEntries(Object.keys(TILES).map((name, i) => [name, i]));
export const SHOP_COUNT = SHOPS.length;
const CUT_OUTS = 3;
export const BLADE_COUNT = BLADES.length;

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}

function tileArray() {
  const list = Object.values(TILES), bytes = SIZE * SIZE * 4;
  const data = new Uint8Array(bytes * list.length);
  const [, g] = canvas(SIZE);
  list.forEach((draw, layer) => {
    g.clearRect(0, 0, SIZE, SIZE);
    draw(g);
    const px = g.getImageData(0, 0, SIZE, SIZE).data;
    if (layer >= CUT_OUTS) for (let i = 0; i < bytes; i += 4) px[i + 3] = Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2]) < 3 ? 255 : 0;
    for (let y = 0; y < SIZE; y++) // canvases start at the top, textures at the bottom
      data.set(px.subarray(y * SIZE * 4, (y + 1) * SIZE * 4), layer * bytes + (SIZE - 1 - y) * SIZE * 4);
  });
  const t = new THREE.DataArrayTexture(data, SIZE, SIZE, list.length);
  t.format = THREE.RGBAFormat;
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

// One material for every building. Each wall carries `dat` = (tile upstairs, tile on the ground floor),
// so thousands of different houses can be drawn in one go instead of one at a time.
export function cityMaterial() {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const tiles = { value: tileArray() };
  material.onBeforeCompile = (s) => {
    s.uniforms.tiles = tiles;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 dat; attribute vec2 bay; varying vec2 vBay; flat varying vec2 vDat; varying float vHigh;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBay = bay; vDat = dat; vHigh = position.y;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform highp sampler2DArray tiles; varying vec2 vBay; flat varying vec2 vDat; varying float vHigh; float glass = 0.;`)
      .replace('#include <map_fragment>', `
        float tile = floor((vBay.y < 1. ? vDat.y : vDat.x) + .5);
        vec4 t = texture(tiles, vec3(vBay, tile));
        if (tile < ${CUT_OUTS}. - .5) { if (t.a < .4) discard; t = vec4(t.rgb / t.a, 1.); }
        else if (tile < ${TILE.shop0}. - .5) glass = (1. - t.a) * smoothstep(.01, .05, t.b - t.r);
        diffuseColor.rgb = mix(t.rgb, t.rgb * vColor.rgb, t.a) * mix(0.72, 1.0, smoothstep(0.0, 5.0, vHigh));`)
      .replace('#include <color_fragment>', '')
      .replace('#include <emissivemap_fragment>', `
        float edge = pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.); // panes mirror the sky, most at a slant
        totalEmissiveRadiance += glass * vec3(.55, .7, .85) * (.05 + .55 * edge);
        if (tile > ${TILE.shop0}. - .5 && tile < ${TILE.shop0 + SHOPS.length}. - .5 && vHigh < 2.4) totalEmissiveRadiance += diffuseColor.rgb * vec3(.34, .27, .17); // lamps inside the shops`);
  };
  return material;
}

function repeating(size, draw) {
  const [c, g] = canvas(size);
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const speckle = (g, n, size, dark, light) => {
  for (let i = 0; i < n; i++) {
    g.fillStyle = Math.random() < 0.5 ? dark : light;
    g.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }
};

export const asphalt = () => repeating(256, (g, s) => {
  rect(g, '#74726f', 0, 0, s, s);
  speckle(g, 5000, s, 'rgba(30,30,30,.25)', 'rgba(255,255,255,.12)');
  for (let i = 0; i < 6; i++) rect(g, 'rgba(40,40,42,.13)', Math.random() * s, Math.random() * s, 30 + Math.random() * 60, 20 + Math.random() * 40); // patched repairs
});
export const paving = () => repeating(256, (g, s) => {
  rect(g, '#a59a8b', 0, 0, s, s);
  for (let y = 0; y < s; y += 32) for (let x = 0; x < s; x += 32) {
    const v = Math.random() * 26 - 13;
    rect(g, `rgb(${180 + v},${167 + v},${150 + v})`, x + 1, y + 1, 30, 30);
  }
  speckle(g, 1800, s, 'rgba(60,40,30,.14)', 'rgba(255,255,255,.12)');
});
// A clump of leaves for the trees. The bottom-left corner is solid white and is used for the trunk.
export const foliage = () => {
  const [c, g] = canvas(SIZE);
  TILES.leaves(g);
  rect(g, '#fff', 0, SIZE - 12, 12, 12);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
export const lawn = () => repeating(256, (g, s) => { rect(g, '#6d8c45', 0, 0, s, s); speckle(g, 9000, s, 'rgba(30,60,20,.3)', 'rgba(190,210,110,.22)'); });

// All street names on one sheet: blue plates with white letters, as in Hanoi.
export const SIGN_GRID = [8, 40];
export function signSheet(names) {
  const [c, g] = canvas(2048, 40 * 64);
  names.slice(0, SIGN_GRID[0] * SIGN_GRID[1]).forEach((name, i) => {
    const x = (i % 8) * 256, y = Math.floor(i / 8) * 64;
    rect(g, '#1648a0', x, y, 256, 64);
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    g.strokeRect(x + 5, y + 5, 246, 54);
    g.fillStyle = '#fff';
    const [, kind, rest] = name.match(/^(Phố|Ngõ|Đường|Ngách)\s+(.*)$/) ?? [, '', name];
    if (kind) { g.font = '700 14px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(kind.toUpperCase(), x + 128, y + 18); }
    g.font = '700 26px Arial';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(rest.toUpperCase(), x + 128, y + (kind ? 40 : 33), 226);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

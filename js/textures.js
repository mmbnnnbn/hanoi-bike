// The pictures of the city. Windows, doors and shops were built and rendered in Blender (tools/art); signs, flags and murals are drawn here.
import * as THREE from 'three';
import { file, image } from './files.js';

const SIZE = 256; // the unit the drawings below use; the real pictures are `sharp` pixels wide
let sharp = 512, files = {};
const FONT = '"Arial Black", "Segoe UI Black", Arial, sans-serif';

// One tile is one window bay wide (about 3.6 m) and one floor high (3.4 m).
// Rendered tiles come with a mask of what is house paint, which the shader tints with the building's own colour. In drawn tiles, pure grey is paint.
const rect = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };

const SHOPS = [ // generic trades, not real businesses. A number at the end borrows the inside of another shop. tools/build_map.py uses this order.
  ['PHỞ BÒ', '#b3261e', '#ffe28a'], ['CÀ PHÊ', '#4a2c1a', '#f7e7c6'], ['BÚN CHẢ', '#d9a514', '#7c1410'],
  ['BIA HƠI', '#1f7a3d', '#fff3b0'], ['TẠP HÓA', '#1d5fa8', '#ffffff'], ['LỤA TƠ TẰM', '#7b1f4b', '#ffd9e6'],
  ['BÁNH MÌ', '#e07b1a', '#fff7dc'], ['ĐÈN LỒNG', '#a81616', '#ffd24a'], ['TRÀ ĐÁ', '#2c7f78', '#f1fff9'],
  ['SỬA XE', '#28323c', '#ffcf33'], ['GIÀY DÉP', '#5b3b8a', '#ffffff'], ['CHÈ & KEM', '#e2557c', '#fffbe8'],
  ['THUỐC BẮC', '#1c5a36', '#ffe9a8'], ['ĐỒ GỖ', '#6e4423', '#ffe2b0'], ['QUẦN ÁO', '#20262e', '#ffffff', 5], ['CƠM - PHỞ', '#c8371f', '#fff3c4', 2],
  ['QUÀ LƯU NIỆM', '#0f6a6e', '#ffffff', 4], ['VÀNG BẠC', '#8f1d1d', '#ffd76a', 14], ['SPA - CẮT TÓC', '#b76a86', '#ffffff', 1], ['DU LỊCH', '#1767a3', '#ffffff', 1],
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

function shop([name, colour, ink, inside], i) {
  const picture = photo(`shop${inside ?? i}`);
  return (g) => {
    picture(g);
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

// A tile rendered in Blender, cut from the big sheet.
function photo(name) {
  const draw = (g, sheet = files.tiles) => { const i = files.names.indexOf(name); g.drawImage(sheet, (i % 6) * 512, Math.floor(i / 6) * 512, 512, 512, 0, 0, SIZE, SIZE); };
  return Object.assign((g) => draw(g), { mask: (g) => draw(g, files.mask) });
}
export async function loadPictures(small) {
  sharp = small ? 256 : 512;
  const names = ['tiles', 'tiles-mask', 'tree', 'road', 'road-bump', 'paving', 'paving-bump', 'grass', 'grass-bump', 'stains', small ? 'sky-small' : 'sky'];
  const [list, ...all] = await Promise.all([file('tiles.json').then((r) => r.json()), ...names.map(image)]);
  files = Object.fromEntries(names.map((n, i) => [n.replace('-small', ''), all[i]]));
  Object.assign(files, { names: list, mask: files['tiles-mask'] });
}

const TILES = {
  // The first CUT_OUTS tiles have holes: whatever is not drawn is see-through.
  railing: (g) => { rect(g, 'rgb(240,240,240)', 0, 0, SIZE, 34); rect(g, 'rgb(225,225,225)', 0, 222, SIZE, 34);
    for (let x = 6; x < SIZE; x += 32) { rect(g, 'rgb(232,232,232)', x, 0, 15, SIZE); rect(g, 'rgb(196,196,196)', x + 11, 0, 4, SIZE); } },
  cage: (g) => { for (let x = 0; x < SIZE; x += 32) rect(g, 'rgb(225,225,225)', x, 0, 8, SIZE); for (const y of [0, 120, 246]) rect(g, 'rgb(205,205,205)', 0, y, SIZE, 10); },
  leaves: (g) => g.drawImage(files.tree, 0, 0, 512, 512, 0, 0, SIZE, SIZE),
  ...Object.fromEntries(['casement', 'shutters', 'balconyDoors', 'modern', 'oldWood', 'arched'].map((n) => [n, photo(n)])),
  office: (g) => {
    rect(g, 'rgb(215,215,215)', 0, 0, SIZE, SIZE);
    rect(g, '#41606f', 8, 34, 240, 178);
    g.fillStyle = 'rgba(190,225,240,.28)';
    g.beginPath(); g.moveTo(20, 212); g.lineTo(110, 34); g.lineTo(160, 34); g.lineTo(70, 212); g.fill();
    for (const x of [66, 126, 186]) rect(g, '#dce3e6', x, 34, 5, 178);
  },
  ...Object.fromEntries(['plain', 'concrete', 'tiles', 'metal', 'roller', 'floor'].map((n) => [n, photo(n)])),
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
  mural: (g) => viaduct(g, () => { // a painted arch under the railway
    const sky = g.createLinearGradient(0, 40, 0, 256);
    sky.addColorStop(0, '#f2b45e'); sky.addColorStop(1, '#e9d9a6');
    g.fillStyle = sky; g.fillRect(0, 0, SIZE, SIZE);
    rect(g, '#c05a3a', 48, 130, 40, 126); rect(g, '#e2b04a', 88, 108, 36, 148); rect(g, '#5e8f86', 124, 140, 42, 116); rect(g, '#b8443a', 166, 118, 50, 138);
    for (let x = 56; x < 210; x += 24) for (const y of [150, 185]) rect(g, '#3a3f44', x, y, 11, 17);
  }),
  rubble: (g) => viaduct(g, () => { // most arches are simply filled with rough stones
    rect(g, '#6d675c', 0, 0, SIZE, SIZE);
    for (let i = 0; i < 420; i++) {
      const v = 105 + Math.random() * 70 | 0;
      g.fillStyle = `rgb(${v},${v - 5},${v - 16})`; g.beginPath(); g.ellipse(Math.random() * SIZE, 30 + Math.random() * 230, 7 + Math.random() * 7, 5 + Math.random() * 5, Math.random() * 3, 0, 7); g.fill(); g.strokeStyle = 'rgba(52,46,38,.85)'; g.lineWidth = 1.6; g.stroke();
    }
  }),
};
// Cut stone with one arch in it, a pale rim round the arch, and whatever `fill` paints inside.
function viaduct(g, fill) {
  for (let y = 0; y < SIZE; y += 32) for (let x = -32; x < SIZE; x += 64) {
    const v = 150 + Math.random() * 45 | 0;
    rect(g, `rgb(${v},${v},${v})`, x + (y % 64 ? 32 : 0), y, 61, 29);
  }
  const arch = (r) => { g.beginPath(); g.arc(128, 128, r, Math.PI, 0); g.lineTo(128 + r, 256); g.lineTo(128 - r, 256); g.closePath(); };
  g.fillStyle = '#e2dccb'; arch(110); g.fill();
  g.strokeStyle = 'rgba(90,82,68,.7)'; g.lineWidth = 2;
  for (let a = 0; a <= 12; a++) { const t = Math.PI + (a * Math.PI) / 12; g.beginPath(); g.moveTo(128 + Math.cos(t) * 92, 128 + Math.sin(t) * 92); g.lineTo(128 + Math.cos(t) * 110, 128 + Math.sin(t) * 110); g.stroke(); }
  g.save(); arch(92); g.clip(); fill(); g.restore();
  g.strokeStyle = 'rgba(30,26,20,.75)'; g.lineWidth = 6; arch(91); g.stroke(); // the shadow of the rim
}
SHOPS.forEach((s, i) => { TILES[`shop${i}`] = Object.assign(shop(s, i), { mask: (g) => { photo(`shop${s[3] ?? i}`).mask(g); rect(g, '#000', 4, 12, 248, 58); } }); });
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
  const list = Object.values(TILES), bytes = sharp * sharp * 4, data = new Uint8Array(bytes * list.length), [, g] = canvas(sharp);
  g.scale(sharp / SIZE, sharp / SIZE);
  const pixels = (draw) => { g.clearRect(0, 0, SIZE, SIZE); draw(g); return g.getImageData(0, 0, sharp, sharp).data; };
  list.forEach((draw, layer) => {
    const px = pixels(draw), mask = draw.mask && pixels(draw.mask);
    if (layer >= CUT_OUTS) for (let i = 0; i < bytes; i += 4) px[i + 3] = mask ? mask[i] : Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2]) < 3 ? 255 : 0;
    for (let y = 0; y < sharp; y++) // canvases start at the top, textures at the bottom
      data.set(px.subarray(y * sharp * 4, (y + 1) * sharp * 4), layer * bytes + (sharp - 1 - y) * sharp * 4);
  });
  const t = new THREE.DataArrayTexture(data, sharp, sharp, list.length);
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
export const night = { value: 0 }; // 0 by day, 1 at night; every material looks at the same number
// Windows are set back into the wall: the shader follows your line of sight 18 cm further in, and finds the glass, the edge of the opening or its shadow.
const OPENINGS = { arched: [82, 174, 54, 214], balconyDoors: [67, 189, 46, 246], casement: [72, 184, 58, 192], shutters: [72, 184, 58, 192], modern: [40, 166, 56, 178], oldWood: [28, 228, 70, 174] }; // left, right, top, bottom in 256ths
export function cityMaterial(sun) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const tiles = { value: tileArray() }, stains = { value: repeating('stains', false) };
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tiles, stains, sun: { value: sun }, night });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 dat; attribute vec2 bay; varying vec2 vBay; flat varying vec2 vDat; varying vec3 vAt, vOut;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBay = bay; vDat = dat; vAt = position; vOut = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 sun; uniform float night; uniform highp sampler2DArray tiles; uniform sampler2D stains; varying vec2 vBay; flat varying vec2 vDat; varying vec3 vAt, vOut; float glass = 0.;
        vec4 opening(float k) { ${Object.entries(OPENINGS).map(([name, [l, r, t, b]]) => `if (abs(k - ${TILE[name]}.) < .5) return vec4(${l}., ${256 - b}., ${r}., ${256 - t}.) / 256.;`).join(' ')} return vec4(0.); }
        bool within(vec2 p, vec4 o, float k) {
          if (p.x < o.x || p.x > o.z || p.y < o.y || p.y > o.w) return false;
          return abs(k - ${TILE.arched}.) > .5 || p.y < .61 || length(p - vec2(.5, .61)) < .18;
        }`)
      .replace('#include <map_fragment>', `
        float tile = floor((vBay.y < 1. ? vDat.y : vDat.x) + .5);
        vec4 t = texture(tiles, vec3(vBay, tile)), hole = opening(tile); float inner = 1.;
        if (hole.z > 0. && abs(vOut.y) < .5 && within(fract(vBay), hole, tile)) {
          vec3 sight = normalize(vAt - cameraPosition), along = vec3(vOut.z, 0., -vOut.x); const vec2 deep = .18 / vec2(3.6, 3.4);
          vec2 at = fract(vBay) + vec2(dot(sight, along), sight.y) / max(-dot(sight, vOut), .12) * deep;
          if (within(at, hole, tile)) {
            t = textureGrad(tiles, vec3(floor(vBay) + at, tile), dFdx(vBay), dFdy(vBay));
            float facing = dot(sun, vOut); vec2 lit = at + vec2(dot(sun, along), sun.y) / max(facing, .1) * deep;
            inner = facing > 0. && !within(lit, hole, tile) ? .5 : .88;
          } else { t = vec4(.93, .92, .9, 1.); inner = at.y > hole.w ? .42 : at.y < hole.y ? 1.05 : .68; }
        }
        if (tile < ${CUT_OUTS}. - .5) { if (t.a < .4) discard; t = vec4(t.rgb / t.a, 1.); }
        else if (tile < ${TILE.plain}. - .5) glass = (1. - t.a) * smoothstep(.01, .05, t.b - t.r);
        vec2 wall = abs(vOut.y) > .5 ? vAt.xz : vec2(dot(vAt.xz, vec2(vOut.z, -vOut.x)), vAt.y);
        float fine = texture2D(stains, wall * .21).r, wide = texture2D(stains, wall * vec2(.047, .031) + .37).r;
        float dirt = mix(1., clamp(.42 + .62 * fine + .52 * wide, .4, 1.12), .35 + .5 * t.a);
        diffuseColor.rgb = mix(t.rgb, t.rgb * vColor.rgb, t.a) * dirt * mix(vec3(.66, .63, .58), vec3(1.), smoothstep(0., 3.6, vAt.y + wide * 2. - 1.)) * inner;`)
      .replace('#include <color_fragment>', '')
      .replace('#include <emissivemap_fragment>', `
        float edge = pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.); // panes mirror the sky, most at a slant
        totalEmissiveRadiance += glass * vec3(.55, .7, .85) * (.05 + .55 * edge);
        if (tile > ${TILE.shop0}. - .5 && tile < ${TILE.shop0 + SHOPS.length}. - .5 && vAt.y < 2.4) totalEmissiveRadiance += diffuseColor.rgb * vec3(.34, .27, .17) * (1. + 2.6 * night); // lamps inside the shops
        if (night > 0.) { // lit windows, bright shop signs, and lamplight that fades towards the roofs
          float who = fract(sin(dot(floor(vBay) + vec2(tile, vColor.r * 40.), vec2(12.99, 78.23)) + floor(dot(vOut.xz, vec2(9., 5.)))) * 43758.5);
          if (hole.z > 0. && abs(vOut.y) < .5) totalEmissiveRadiance += night * step(.36, who) * (glass * mix(vec3(1., .6, .24), vec3(1., .8, .55), step(.8, who)) * 1.1 + (1. - t.a) * t.rgb * vec3(.5, .3, .12));
          else if (tile > ${TILE.office}. - .5 && tile < ${TILE.office}. + .5) totalEmissiveRadiance += night * step(.7, who) * glass * vec3(.75, .8, .7);
          if (tile > ${TILE.shop0}. - .5 && tile < ${TILE.blade0 + BLADES.length}. - .5 && vAt.y > 2.4) totalEmissiveRadiance += night * (1. - t.a) * t.rgb * 1.1;
          totalEmissiveRadiance += night * diffuseColor.rgb * vec3(1., .57, .25) * .5 * exp(-max(vAt.y - 1., 0.) * .17);
        }`);
  };
  return material;
}

function repeating(name, colour = true) {
  const t = new THREE.Texture(files[name]);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
// Photographed ground. `metres` is how much street one picture covers. Slow, wide stains hide that it repeats.
export function surface(name, metres, color, bump = 1) {
  const map = repeating(name), normalMap = repeating(`${name}-bump`, false), stains = { value: repeating('stains', false) };
  for (const t of [map, normalMap]) t.repeat.setScalar(5 / metres); // ground shapes count in fives of metres
  const m = new THREE.MeshLambertMaterial({ map, normalMap, normalScale: new THREE.Vector2(bump, bump), color });
  m.onBeforeCompile = (s) => {
    s.uniforms.stains = stains;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D stains;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nvec2 q = vMapUv * .13; diffuseColor.rgb *= .5 + .5 * texture2D(stains, q).r + .5 * texture2D(stains, q.yx * .23 + .4).r;');
  };
  return m;
}
// Weathered stone, plaster or old brick for the landmarks: stains follow the shape, bricks are drawn by the shader.
export function weathered(kind) { // '', 'BRICKS' or 'RAIN' (black streaks running down pale plaster)
  const m = new THREE.MeshLambertMaterial({ vertexColors: true }), stains = { value: repeating('stains', false) };
  m.defines = kind ? { [kind]: 1 } : {};
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { stains, night });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt, vOut;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vOut = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D stains; uniform float night; varying vec3 vAt, vOut;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += night * diffuseColor.rgb * vec3(1., .57, .24) * (.18 + .5 * exp(-max(vAt.y, 0.) * .1)); // floodlights').replace('#include <color_fragment>', `#include <color_fragment>
      vec3 o = abs(vOut); vec2 wall = o.y > .7 ? vAt.xz : o.x > o.z ? vAt.zy : vAt.xy;
      #ifdef BRICKS
        vec2 b = wall * vec2(3.6, 11.); b.x += .5 * mod(floor(b.y), 2.); vec2 f = fract(b), w = fwidth(b); float own = fract(sin(dot(floor(b), vec2(12.99, 78.23))) * 43758.5);
        vec2 e = smoothstep(vec2(.03, .1) - w, vec2(.03, .1) + w, f) ; float joint = mix(1., e.x * e.y, clamp(1.4 - max(w.x, w.y) * 1.6, 0., 1.));
        diffuseColor.rgb = mix(vec3(.42, .38, .32), diffuseColor.rgb * (.72 + .55 * own), joint);
      #endif
      #ifdef RAIN
        float run = texture2D(stains, wall * vec2(.55, .035)).r * .6 + texture2D(stains, wall * vec2(1.7, .11) + .4).r * .4; diffuseColor.rgb *= mix(.34, 1.12, smoothstep(.36, .62, run + .1 * o.y));
      #endif
      diffuseColor.rgb *= clamp(.25 + .85 * texture2D(stains, wall * .16).r + .6 * texture2D(stains, wall * .041 + .3).r, .4, 1.25);`);
  };
  return m;
}
export const treePicture = () => repeating('tree'); // leaves on the left half, bark on the right
export const skyPicture = () => { const t = repeating('sky'); t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; };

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

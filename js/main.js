// The ride: keys and touch in, bicycle and camera out, sixty times a second.
import * as THREE from 'three';
import { buildCity } from './city.js';
import { bicycle } from './models.js';
import { makeTraffic } from './traffic.js';
import { PLACES, START, makeWorld } from './world.js';

const $ = (id) => document.getElementById(id);
const touch = matchMedia('(pointer: coarse)').matches;
const SUN = new THREE.Vector3(-0.5, 0.8, 0.42).normalize(), HAZE = new THREE.Color('#dfe0d6');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
} catch (error) {
  $('loading').textContent = 'This browser cannot show 3D graphics (WebGL 2 is off or missing).';
  throw error;
}
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.2, 1600);
scene.fog = new THREE.Fog(HAZE, 200, 1500); // clear air for the opening view, thicker once you ride
const sunlight = new THREE.DirectionalLight('#ffe2b4', 3.3);
sunlight.castShadow = true;
sunlight.shadow.mapSize.setScalar(touch ? 1024 : 2048);
Object.assign(sunlight.shadow.camera, { left: -65, right: 65, top: 65, bottom: -65, near: 1, far: 260 });
sunlight.shadow.normalBias = 0.12;
// Skylight from the other side, so walls facing different ways are never the same shade.
const skylight = new THREE.DirectionalLight('#bcd6f2', 0.95);
skylight.position.set(0.8, 0.35, -0.5);
scene.add(sunlight, sunlight.target, skylight, new THREE.HemisphereLight('#cfe2f2', '#a08a6c', 1.3));

const dome = new THREE.Mesh(new THREE.SphereGeometry(1400, 24, 12), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { sun: { value: SUN }, haze: { value: HAZE } },
  vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec3 d; uniform vec3 sun, haze;
    float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
    void main() {
      vec3 v = normalize(d); float up = max(v.y, 0.);
      vec3 c = mix(haze, vec3(.13, .36, .72), smoothstep(0., .42, up));
      vec2 q = v.xz / (up + .12) * 1.5;
      float cloud = n(q) * .5 + n(q * 2.1) * .28 + n(q * 4.3) * .15 + n(q * 8.7) * .07;
      c = mix(c, vec3(1., .97, .92), smoothstep(.52, .82, cloud) * smoothstep(.02, .25, up) * .8);
      float s = max(dot(v, sun), 0.);
      gl_FragColor = vec4(c + vec3(1., .75, .4) * (pow(s, 9.) * .22 + pow(s, 700.) * 3.), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}));
dome.renderOrder = -20;
scene.add(dome);

const map = await fetch('data/hanoi.json').then((r) => { if (!r.ok) throw new Error(`map file: ${r.status}`); return r.json(); })
  .catch((error) => { $('loading').textContent = 'The map could not be loaded. Is the page running from a web server? See the README.'; throw error; });
const world = makeWorld(map), city = buildCity(world, SUN, HAZE, !touch);
scene.add(city.scene);
const moveTraffic = makeTraffic(world, scene, touch ? 28 : 48);
const bike = bicycle(), lean = new THREE.Group();
lean.add(bike);
scene.add(lean);
lean.rotation.order = 'YXZ';

// ---- Input ----
const KEYS = { KeyW: 'go', ArrowUp: 'go', KeyS: 'stop', ArrowDown: 'stop', Space: 'stop', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'fast', ShiftRight: 'fast' };
const held = new Set(); // every key or finger that is down right now, as "source:action"
const on = (action) => ['key', 'touch'].some((s) => [...held].some((h) => h.startsWith(s) && h.endsWith(`:${action}`)));
let riding = false;
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (!riding) return;
  if (KEYS[e.code]) { held.add(`key-${e.code}:${KEYS[e.code]}`); e.preventDefault(); }
  if (e.repeat) return;
  if (e.code === 'KeyB') bell();
  if (e.code === 'KeyR') toRoad();
});
addEventListener('keyup', (e) => held.delete(`key-${e.code}:${KEYS[e.code]}`));
addEventListener('blur', () => held.clear());
for (const button of document.querySelectorAll('[data-hold]')) {
  const id = (e) => `touch-${e.pointerId}:${button.dataset.hold}`;
  button.addEventListener('pointerdown', (e) => { e.preventDefault(); button.setPointerCapture(e.pointerId); held.add(id(e)); });
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(end, (e) => held.delete(id(e)));
  button.addEventListener('contextmenu', (e) => e.preventDefault());
}
$('bell').addEventListener('click', bell);
$('reset').addEventListener('click', toRoad);

// ---- Sound, made from plain tones ----
let audio;
function tone(type, freqs, volume, length, delay = 0) {
  if (!audio) return;
  const t = audio.currentTime + delay, gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  gain.connect(audio.destination);
  for (const f of freqs) { const o = audio.createOscillator(); o.type = type; o.frequency.value = f; o.connect(gain); o.start(t); o.stop(t + length); }
}
function bell() { for (const d of [0, 0.13]) tone('sine', [2093, 3520, 5240], 0.09, 0.7, d); }
const horn = () => { for (const d of [0, 0.2]) tone('square', [415, 523], 0.025, 0.14, d); };

// ---- The bicycle ----
const p = { x: 0, z: 0, angle: 0, v: 0, steer: 0, lean: 0, rolled: 0, pedal: 0, y: 0 };
let slow = false, skip = false;
const eye = new THREE.Vector3(), look = new THREE.Vector3();
function placeOn(road, flip = false) {
  Object.assign(p, { x: road.x, z: road.z, angle: Math.atan2(road.dx, road.dz) + (flip ? Math.PI : 0), v: 0, steer: 0 });
  eye.set(p.x - Math.sin(p.angle) * 9, 4, p.z - Math.cos(p.angle) * 9);
}
function toRoad() { // back to the nearest street that has room
  for (let r = 0; r < 90; r += 4) for (let a = 0; a < 6.28; a += 0.5) {
    const road = world.nearestRoad(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, 1);
    if (road && !world.collide({ x: road.x, z: road.z }, 0.6)) return placeOn(road);
  }
}
const first = world.nearestRoad(START.x, START.z, 1);
placeOn(first, first.dz < 0); // facing south, towards the lake

function ride(dt) {
  const go = on('go'), stop = on('stop'), fast = on('fast'), top = fast ? 10.5 : 7;
  if (go && !stop) p.v += Math.max(0, 1 - p.v / top) * (p.v < 0 ? 8 : fast ? 5 : 4) * dt;
  if (stop) p.v = p.v > 0.1 ? Math.max(0, p.v - 9 * dt) : Math.max(-1.6, p.v - 2 * dt);
  if (!go || p.v > top) p.v -= p.v * (stop ? 0 : 0.22) * dt;
  if (!go && !stop && Math.abs(p.v) < 0.15) p.v = 0;

  const most = Math.min(0.62, Math.atan(5.2 / Math.max(1, p.v * p.v))); // the faster you go, the less the bars turn
  p.steer += ((on('right') - on('left')) * most - p.steer) * Math.min(1, dt * 7);
  const spin = (-p.v * Math.tan(p.steer)) / 1.05;
  p.angle += spin * dt;
  p.lean += (Math.atan((-spin * p.v) / 9.8) * 0.85 - p.lean) * Math.min(1, dt * 8);

  const steps = Math.ceil(Math.abs(p.v * dt) / 0.2) || 1;
  for (let i = 0; i < steps; i++) {
    const dx = Math.sin(p.angle), dz = Math.cos(p.angle), hit = world.move(p, (dx * p.v * dt) / steps, (dz * p.v * dt) / steps, 0.42);
    if (!hit) continue;
    const into = -(hit[0] * dx + hit[1] * dz) * Math.sign(p.v); // 1 is head-on, 0 is a scrape
    if (into > 0.05) p.v *= 1 - Math.min(0.9, into * into) * Math.min(1, 14 * dt);
    if (into > 0.05 && into < 0.93 && p.v > 0.5) p.angle += Math.sign(hit[0] * dz - hit[1] * dx) * dt * 1.6 * (1 - into * 0.5); // the wall turns you along it
  }
  p.y += (world.groundY(p.x, p.z) - p.y) * Math.min(1, dt * 14);
  p.rolled += p.v * dt;
  if (go && p.v > 0) p.pedal += (p.v / 0.35) * 0.42 * dt;
}

function draw(dt, time) {
  lean.position.set(p.x, p.y, p.z);
  lean.rotation.set(0, p.angle, p.lean);
  bike.pose(p.rolled, p.pedal, -p.steer);

  if (riding) {
    const back = 4.1 + Math.max(0, p.v) * 0.13, up = 2.05, s = Math.sin(p.angle), c = Math.cos(p.angle);
    const clear = Math.max(0.3, world.sight(p.x, p.z, p.x - s * (back + 0.4), p.z - c * (back + 0.4), true)) * back; // come closer when a wall is behind you
    const spot = { x: p.x - s * clear, z: p.z - c * clear }, roomy = { ...spot };
    world.collide(roomy, 1.9, false); // stay out from under the shop awnings, if there is space
    if (world.sight(p.x, p.z, roomy.x, roomy.z, true) === 1) Object.assign(spot, roomy);
    const follow = 1 - Math.exp(-dt * 5.5);
    eye.lerp(look.set(spot.x, p.y + up + (back - clear) * 0.25, spot.z), follow);
    const open = world.sight(p.x, p.z, eye.x, eye.z, true);
    camera.position.copy(eye);
    if (open < 1) { camera.position.x = p.x + (eye.x - p.x) * open * 0.92; camera.position.z = p.z + (eye.z - p.z) * open * 0.92; }
    camera.lookAt(p.x + s * 3, p.y + 1.35, p.z + c * 3);
  } else { // the opening view: drifting around the lake
    const a = time * 0.05 + 2.4;
    camera.position.set(134 + Math.sin(a) * 190, 46, 270 + Math.cos(a) * 270);
    camera.lookAt(134, 12, 270);
  }
  if (slow) renderer.shadowMap.needsUpdate = (skip = !skip); // refresh shadows every other frame
  dome.position.copy(camera.position);
  const at = riding ? p : { x: 134, z: 270 };
  sunlight.target.position.set(Math.round((at.x + Math.sin(p.angle) * 25 * riding) / 4) * 4, 0, Math.round((at.z + Math.cos(p.angle) * 25 * riding) / 4) * 4);
  sunlight.position.copy(sunlight.target.position).addScaledVector(SUN, 120);
  city.update(riding ? p.x : camera.position.x, riding ? p.z : camera.position.z, time, riding ? detail : 2);
  renderer.render(scene, camera);
}

// ---- The screen on top: street name, speed, small map, places found ----
const found = new Set();
try { for (const n of JSON.parse(localStorage.getItem('hanoi-bike-found') ?? '[]')) if (PLACES.some((q) => q.name === n)) found.add(n); } catch { /* private browsing: start fresh */ }
function listPlaces() {
  $('count').textContent = `${found.size} / ${PLACES.length}`;
  $('list').replaceChildren(...PLACES.map((q) => {
    const li = document.createElement('li'), b = document.createElement('b');
    b.textContent = q.name;
    li.className = found.has(q.name) ? 'done' : '';
    li.append(b, ` ${q.note}`);
    return li;
  }));
}
let hideToast;
function toast(title, text) {
  $('toast').replaceChildren(Object.assign(document.createElement('b'), { textContent: title }), Object.assign(document.createElement('span'), { textContent: text }));
  $('toast').classList.add('show');
  clearTimeout(hideToast);
  hideToast = setTimeout(() => $('toast').classList.remove('show'), 4500);
}
function lookAround() {
  const road = world.nearestRoad(p.x, p.z, 2, true);
  if (road && road.distance < 22) $('street').textContent = road.road.name;
  else if (p.x > 0 && p.x < 290 && p.z > -60 && p.z < 600) $('street').textContent = 'Hồ Hoàn Kiếm';
  $('speed').textContent = Math.round(Math.abs(p.v) * 3.6);
  for (const q of PLACES) {
    if (found.has(q.name) || Math.hypot(q.x - p.x, q.z - p.z) > q.r) continue;
    found.add(q.name);
    try { localStorage.setItem('hanoi-bike-found', JSON.stringify([...found])); } catch { /* not saved, still counts today */ }
    listPlaces();
    toast(q.name, found.size === PLACES.length ? `${q.note}. That was the last one: you have seen them all!` : q.note);
    for (const [i, f] of [659, 784, 988].entries()) tone('triangle', [f], 0.08, 0.5, i * 0.12);
  }
}

const mapSize = 150, [x0, z0, x1, z1] = world.bounds;
const sheet = Object.assign(document.createElement('canvas'), { width: Math.ceil(x1 - x0), height: Math.ceil(z1 - z0) }); // one pixel per metre
{
  const g = sheet.getContext('2d');
  const shape = (ring) => { g.beginPath(); for (const [x, z] of ring) g.lineTo(x - x0, z - z0); };
  g.fillStyle = '#3b4148'; g.fillRect(0, 0, sheet.width, sheet.height);
  g.fillStyle = '#4f6b46'; for (const r of world.grass) { shape(r); g.fill(); }
  g.fillStyle = '#4b9aa8'; for (const r of world.water) { shape(r); g.fill(); }
  g.fillStyle = '#4f6b46'; for (const r of world.islands) { shape(r); g.fill(); }
  g.lineCap = g.lineJoin = 'round';
  for (const kind of [2, 1, 0]) for (const r of world.roads) if (r.kind === kind) { shape(r.line); g.strokeStyle = ['#ffe9b8', '#e6e3da', '#8b9096'][kind]; g.lineWidth = Math.max(3, r.width); g.stroke(); }
  $('map').width = $('map').height = mapSize * 2;
}
function drawMap() {
  const g = $('map').getContext('2d'), R = mapSize, zoom = 1.15;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#23282d';
  g.fillRect(0, 0, R * 2, R * 2);
  g.translate(R, R * 1.25);
  g.rotate(p.angle + Math.PI); // the way you face is up
  g.scale(zoom, zoom);
  g.drawImage(sheet, x0 - p.x, z0 - p.z);
  g.setTransform(1, 0, 0, 1, R, R * 1.25);
  const s = Math.sin(p.angle), c = Math.cos(p.angle);
  for (const q of PLACES) { // gold dots; ones off the map sit at the edge to show the way
    if (found.has(q.name)) continue;
    const dx = q.x - p.x, dz = q.z - p.z;
    let mx = (-dx * c + dz * s) * zoom, my = -(dx * s + dz * c) * zoom + R * 0.25;
    const d = Math.hypot(mx, my), most = R - 14;
    if (d > most) { mx *= most / d; my *= most / d; }
    g.beginPath(); g.arc(mx, my - R * 0.25, d > most ? 7 : 11, 0, 7);
    g.fillStyle = '#ffcf33'; g.fill();
    g.lineWidth = 3; g.strokeStyle = '#7a1b14'; g.stroke();
  }
  g.beginPath(); g.moveTo(0, -15); g.lineTo(11, 13); g.lineTo(0, 7); g.lineTo(-11, 13); g.closePath();
  g.fillStyle = '#e02b20'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke();
}

// ---- Size, sharpness and the main loop ----
let sharpness = Math.min(devicePixelRatio, 1.5), detail = touch ? 0.75 : 1;
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.fov = innerWidth < innerHeight ? 76 : 65;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(sharpness);
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);
resize();

$('start').addEventListener('click', () => {
  document.body.classList.add('riding');
  riding = true;
  Object.assign(scene.fog, { near: 70, far: touch ? 480 : 640 });
  held.clear();
  $('start').blur();
  try { audio ??= new AudioContext(); } catch { /* no sound on this device */ }
});
$('share').addEventListener('click', async () => { // phones open their own share menu; computers copy the link
  const url = location.origin + location.pathname;
  try {
    if (touch && navigator.share) await navigator.share({ title: document.title, url });
    else { await navigator.clipboard.writeText(url); $('share').textContent = 'Link copied ✓'; }
  } catch (error) {
    if (error.name !== 'AbortError') prompt('Copy this link:', url); // closing the share menu is not a problem
  }
});
listPlaces();

const timer = new THREE.Timer();
timer.connect(document);
let strikes = 0, frames = 0, clock = 0, slowest = 0, sinceLook = 0, lastHorn = -9;
const game = (window.game = { p, found, world, renderer, fps: 0, slowest: 0, get level() { return { slow, sharpness, detail }; } }); // for tests and curious people
renderer.setAnimationLoop(() => {
  timer.update();
  const raw = Math.max(0, timer.getDelta()), dt = Math.min(raw, 0.05), time = timer.getElapsed();
  if (riding) {
    ride(dt);
    const bump = moveTraffic(dt, p);
    if (bump && time - lastHorn > 1.2) { lastHorn = time; p.v *= 0.4; horn(); }
    if ((sinceLook += dt) > 0.1) { sinceLook = 0; lookAround(); drawMap(); }
  }
  draw(dt, time);
  frames++;
  clock += raw;
  slowest = Math.max(slowest, raw);
  if (clock >= 1) {
    Object.assign(game, { fps: frames / clock, slowest: slowest * 1000 });
    // On a slow machine: simpler shadows first, then a softer picture, then small things only close by.
    if (riding && game.fps < 45 && !document.hidden && ++strikes > 1) { // the first slow second may just be start-up
      if (!slow) { slow = true; renderer.shadowMap.autoUpdate = false; city.simplify(); }
      else if (sharpness > 0.7) { sharpness = Math.max(0.7, sharpness - 0.15); resize(); }
      else detail = Math.max(0.55, detail - 0.15);
    }
    frames = clock = slowest = 0;
  }
});
// Draw everything once behind the title, so no block of the city has to be sent to the graphics card mid-ride.
moveTraffic(0, p);
const culled = [];
scene.traverse((o) => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
city.update(0, 0, 0, 1e6);
renderer.render(scene, camera);
for (const o of culled) o.frustumCulled = true;
$('loading').remove();
$('start').hidden = $('share').hidden = false;
$('start').focus();

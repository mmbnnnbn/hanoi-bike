// The ride: keys and touch in, bicycle and camera out, sixty times a second.
import * as THREE from 'three';
import { buildCity } from './city.js';
import { file } from './files.js';
import { makeLife } from './life.js';
import { makeMap } from './map.js';
import { makeGlow } from './market.js';
import { bicycle } from './models.js';
import { loadPeople, makeCast, makeKing, makeRider } from './people.js';
import { makeShade } from './shade.js';
import { makeSound } from './sound.js';
import { loadPictures, night, skyPicture } from './textures.js';
import { makeTraffic, makeWalkers } from './traffic.js';
import { PLACES, START, makeWorld } from './world.js';

const $ = (id) => document.getElementById(id);
const touch = matchMedia('(pointer: coarse)').matches;
const SUN = new THREE.Vector3(-0.5, 0.72, 0.42).normalize(), HAZE = new THREE.Color('#dfe0d6'); // the sun stands where it does in the sky photo

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
} catch (error) {
  $('loading').textContent = 'This browser cannot show 3D graphics (WebGL 2 is off or missing).';
  throw error;
}
// Phones and graphics chips built into the processor get smaller pictures and no soft shade from the start.
const gl = renderer.getContext(), chip = gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
const modest = touch || (/Intel|SwiftShader|Basic Render|llvmpipe/i.test(chip) && !/Arc/.test(chip));
// The last step for every pixel: film-like contrast, then warmer whites, amber instead of grey shadows, and slightly richer colours.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
  color = ACESFilmicToneMapping( color ); float l = dot( color, vec3( .3, .59, .11 ) );
  return saturate( mix( vec3( l ), color, 1.1 ) * vec3( 1.04, 1., .92 ) + vec3( .02, .011, .003 ) * ( 1. - l ) );
}`);
renderer.toneMapping = THREE.CustomToneMapping;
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
sunlight.shadow.bias = -0.0012;
// Skylight from the other side, so walls facing different ways are never the same shade.
const skylight = new THREE.DirectionalLight('#bcd6f2', 0.95);
skylight.position.set(0.8, 0.35, -0.5);
const ambient = new THREE.HemisphereLight('#cfe2f2', '#a08a6c', 1.3), lantern = modest ? null : new THREE.PointLight('#ffb96e', 0, 26, 1.5); // the lantern: light around you at night
scene.add(sunlight, sunlight.target, skylight, ambient);
if (lantern) scene.add(lantern);

const oops = (text) => (error) => { $('loading').textContent = text; throw error; };
const [map, parts] = await Promise.all([
  file('hanoi.json', 'data').then((r) => r.json()),
  loadPeople(), loadPictures(modest),
]).catch(oops('Part of the city could not be loaded. Please reload the page. (Running your own copy? It needs a web server, see the README.)'));
const sky = { haze: HAZE, turn: 0.595 - Math.atan2(SUN.z, SUN.x) / (Math.PI * 2) };

const dome = new THREE.Mesh(new THREE.SphereGeometry(1400, 24, 12), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { photo: { value: skyPicture() }, turn: { value: sky.turn }, haze: { value: HAZE }, night },
  vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec3 d; uniform sampler2D photo; uniform float turn, night; uniform vec3 haze;
    void main() {
      vec3 v = normalize(d); float up = max(v.y, 0.);
      vec3 c = texture2D(photo, vec2(atan(v.z, v.x) / 6.28319 + turn, asin(up) / 1.5708)).rgb;
      c = mix(haze, c * (1.25 + 1.6 * c) * mix(vec3(1.16, .98, .8), vec3(1.), smoothstep(.05, .7, up)), smoothstep(-.02, .36, up) * .9); // golden low down, blue above
      if (night > 0.) { vec3 star = floor(v * 190.); float s = fract(sin(dot(star, vec3(12.99, 78.23, 37.7))) * 43758.5); c = mix(c, vec3(.014, .016, .036) + c * vec3(.05, .042, .056) + vec3(.2, .1, .05) * pow(1. - up, 6.) + step(.9988, s) * up * .5, night); } // the glow of the city on the clouds
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}));
dome.renderOrder = -20;
scene.add(dome);

const world = makeWorld(map), city = buildCity(world, SUN, sky, !touch, !modest);
scene.add(city.scene, makeKing(parts));
const [bikes, cars, cyclos, onFoot] = touch ? [44, 7, 3, 45] : modest ? [70, 12, 4, 80] : [110, 20, 6, 140];
const traffic = makeTraffic(world, bikes, cars, cyclos), walkers = makeWalkers(world, onFoot), cast = makeCast(parts, scene), rider = makeRider(parts), sound = makeSound();
const life = makeLife(scene, { steam: city.pots, leaves: touch ? 70 : 150, birds: [
  [134, 340, 14, 24], [40, -300, 10, 27], [-160, 250, 8, 38], [640, 740, 10, 26], [-230, -650, 8, 27], [420, 330, 9, 25], // circling: lake, Old Quarter, cathedral, opera, market, park
  [336, 420, 16, 0], [-172, 254, 12, 0], [648, 764, 14, 0], [240, 90, 12, 0], [235, 330, 12, 0], [36, 420, 12, 0], [225, 560, 10, 0], [124, -705, 8, 0], // pecking on the squares and beside the lake
] });
const bike = bicycle(), lean = new THREE.Group();
lean.add(bike, rider);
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
  if (e.code === 'KeyM') openMap();
  if (e.code === 'KeyN') mute();
  if (e.code === 'KeyT') evening(!night.value);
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

// ---- Sound ----
const near = { folk: [], parked: [] }; // people and parked bikes close enough to draw
let clockNow = 0;
function bell() {
  for (const d of [0, 0.13]) sound.tone('sine', [2093, 3520, 5240], 0.09, 0.7, d);
  speak(['hello']); // somebody may greet you back
}
const horn = () => { for (const d of [0, 0.2]) sound.tone('square', [415, 523], 0.025, 0.14, d); };
function mute() {
  const off = !sound.muted;
  sound.mute(off);
  $('mute').textContent = off ? '🔇' : '🔊';
  $('mute').setAttribute('aria-pressed', off);
}
$('mute').addEventListener('click', mute);
const beams = makeGlow(420);
scene.add(beams);
let daylight = 240; // seconds of riding until it gets dark, and then until it is light again
function evening(on) {
  city.evening(on);
  HAZE.set(on ? '#271b1e' : '#f0dcba');
  scene.fog.color.copy(HAZE);
  sunlight.color.set(on ? '#a9b2dc' : '#ffc67e'); sunlight.intensity = on ? 0.3 : 4; // by day the gold of late afternoon
  skylight.color.set(on ? '#bcd6f2' : '#e6dcd2'); skylight.intensity = on ? 0.1 : 1.25;
  ambient.color.set(on ? '#75688c' : '#f0e6da'); ambient.groundColor.set(on ? '#b06c34' : '#d3a06a'); ambient.intensity = on ? 0.8 : 1.95;
  if (lantern) lantern.intensity = on ? 26 : 0;
  beams.visible = on;
  daylight = 240;
  if (riding) {
    traffic.refill(); walkers.refill();
    if (world.collide({ x: p.x, z: p.z }, 0.42)) toRoad(); // the stalls have just been put up here
    $('view').animate([{ opacity: 0 }, { opacity: 1 }], 1200);
    toast(on ? 'The night market is open' : 'Good morning, Hanoi', on ? 'Chợ đêm Hàng Đào. Look for the ! on the map' : 'The night market has closed for the day');
    atlas.drawSmall();
  }
  parkedAt = null;
  $('night').textContent = on ? '☀️' : '🌙';
  $('night').setAttribute('aria-label', on ? 'Ride by day' : 'Ride at night');
}
$('night').addEventListener('click', () => evening(!night.value));
let speaker = null, speechEnds = 0;
const above = new THREE.Vector3();
function speak(kinds, folk = [...near.folk, ...walkers.all]) {
  const said = sound.talk(p, folk, clockNow, kinds);
  if (!said) return;
  speaker = said[0];
  speechEnds = clockNow + Math.max(2.6, said[2] + 0.8);
  $('speech').replaceChildren(Object.assign(document.createElement('b'), { textContent: said[1].vi, lang: 'vi' }), Object.assign(document.createElement('span'), { textContent: said[1].en }));
}
function placeSpeech() { // keeps the words above the head of whoever is talking
  if (speaker && clockNow > speechEnds) speaker = null;
  const seen = speaker && above.set(speaker.x, speaker.clip === 'sit' ? 1.35 : 1.95, speaker.z).project(camera).z < 1;
  $('speech').classList.toggle('show', Boolean(seen));
  if (!seen) return;
  const w = $('speech').offsetWidth / 2 + 8;
  $('speech').style.transform = `translate(-50%, -100%) translate(${Math.max(w, Math.min(innerWidth - w, (above.x + 1) * innerWidth / 2))}px, ${Math.max(150, Math.min(innerHeight * 0.42, (1 - above.y) * innerHeight / 2))}px)`;
}

// ---- The bicycle ----
const p = { x: 0, z: 0, angle: 0, v: 0, steer: 0, lean: 0, rolled: 0, pedal: 0, y: 0 };
let slow = false, skip = false, shade = modest ? null : makeShade(renderer, scene, camera);
const eye = new THREE.Vector3(), look = new THREE.Vector3();
// The middle of the road, or beside it when market stalls stand there.
const roomOn = (road) => [0, 2.9, -2.9].map((o) => ({ x: road.x - road.dz * o, z: road.z + road.dx * o })).find((s) => !world.collide({ ...s }, 0.6));
function placeOn(road, flip = false) {
  Object.assign(p, roomOn(road) ?? { x: road.x, z: road.z }, { angle: Math.atan2(road.dx, road.dz) + (flip ? Math.PI : 0), v: 0, steer: 0 });
  eye.set(p.x - Math.sin(p.angle) * 9, 4, p.z - Math.cos(p.angle) * 9);
}
function toRoad() { // back to the nearest street that has room
  for (let r = 0; r < 90; r += 4) for (let a = 0; a < 6.28; a += 0.5) {
    const road = world.nearestRoad(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, 1);
    if (road && roomOn(road)) return placeOn(road, Math.sin(p.angle) * road.dx + Math.cos(p.angle) * road.dz < 0); // keep going the same way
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

let parkedAt = null;
const facing = new THREE.Vector3();
function drawPeople() {
  const eyes = camera.position, focus = riding ? p : eyes;
  camera.getWorldDirection(facing);
  const flat = Math.hypot(facing.x, facing.z), dx = facing.x / flat, dz = facing.z / flat;
  const wide = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect * 1.25;
  const ahead = (q, room) => { const x = q.x - eyes.x, z = q.z - eyes.z, on = x * dx + z * dz; return on > -room && Math.abs(x * dz - z * dx) < room + Math.max(0, on) * wide; }; // could it be on screen?
  // Not behind houses? Looked up again every eighth frame; `wide` leaves room to come round a corner without popping up.
  const inSight = (q, wide = 5) => { if (((q.look = (q.look ?? Math.floor(Math.random() * 8)) + 1) & 7) === 0 || q.away === undefined) q.away = world.hidden(eyes.x, eyes.z, q.x, q.z, wide); return !q.away; };
  if (!parkedAt || Math.hypot(parkedAt.x - focus.x, parkedAt.z - focus.z) > 4 || parkedAt.dx * dx + parkedAt.dz * dz < 0.97) {
    parkedAt = { x: focus.x, z: focus.z, dx, dz };
    const within = (list, reach) => list.filter((q) => Math.abs(q.x - focus.x) < reach && Math.abs(q.z - focus.z) < reach);
    near.folk = within(folk, 75 * detail).filter((f) => f.when !== 'night' || night.value);
    cast.park(within(parked, slow ? 65 : 150 * detail).filter((q) => ahead(q, 14) && !world.hidden(eyes.x, eyes.z, q.x, q.z, 10)).map((q) => q.is), focus, slow ? 0.45 : 1);
  }
  for (const f of near.folk) f.phase = clockNow * f.pace + f.start;
  cast.draw([...near.folk, ...walkers.all].filter((q) => ahead(q, 5) && inSight(q)), traffic.all.filter((q) => ahead(q, 6) && inSight(q)), eyes, slow ? 0.4 : 1);
}
const folk = city.folk.map(([x, z, angle, clip, who, beer, when, sells], i) => ({ x, z, angle, clip, who, beer, when, sells: sells || (who === 2 && clip === 'talk'), shade: i % 8, start: clip === 'dance' ? 0 : (i * 0.37) % 1, pace: { sit: 0.13, photo: 0, dance: 0.36 }[clip] ?? 0.3 }));
const parked = city.parked.map((is) => ({ x: is[0], z: is[1], is }));

const quiet = () => { const d = Math.hypot((p.x - 134) / 0.45, p.z - 270); return Math.max(0, Math.min(1, (430 - d) / 90)); }; // 1 beside the lake

function draw(dt, time) {
  lean.position.set(p.x, p.y, p.z);
  lean.rotation.set(0, p.angle, p.lean);
  bike.pose(p.rolled, p.pedal, -p.steer);
  rider.pose(p.pedal, -p.steer);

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
  drawPeople();
  life(p, camera.position, time, riding);
  if (night.value) { // headlights, tail lights and the lamp on your own bicycle
    beams.clear();
    if (lantern) lantern.position.set(at.x + Math.sin(p.angle) * 3, p.y + 3.4, at.z + Math.cos(p.angle) * 3);
    if (riding) beams.add1(p.x + Math.sin(p.angle) * 4.6, p.y + 0.07, p.z + Math.cos(p.angle) * 4.6, 3.6, 0.4, 0.27, 0.13, true);
    for (const r of traffic.all) if (r.kind < 4 && r.road) {
      const s = Math.sin(r.angle), c = Math.cos(r.angle), y = r.wide > 0.6 ? 0.72 : 0.88;
      for (const o of r.wide > 0.6 ? [-0.6, 0.6] : [0]) { beams.add1(r.x + s * r.long + c * o, y, r.z + c * r.long - s * o, 0.42, 1, 0.84, 0.56); beams.add1(r.x - s * r.long + c * o, y, r.z - c * r.long - s * o, 0.24, 0.9, 0.05, 0.03); }
      beams.add1(r.x + s * (r.long + 3.6), 0.07, r.z + c * (r.long + 3.6), 3.2, 0.26, 0.19, 0.1, true);
    }
  }
  city.update(riding ? p.x : camera.position.x, riding ? p.z : camera.position.z, time, riding ? detail : 2, riding ? camera.position : null);
  if (shade) shade.render(); else renderer.render(scene, camera);
}

// ---- The screen on top: street name, speed, small map, places found ----
const found = new Set();
try { for (const n of JSON.parse(localStorage.getItem('hanoi-bike-found') ?? '[]')) if (PLACES.some((q) => q.name === n)) found.add(n); } catch { /* private browsing: start fresh */ }
const count = () => { $('count').textContent = `${found.size} / ${PLACES.length}`; };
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
    if (found.has(q.name) || (q.night && !night.value) || Math.hypot(q.x - p.x, q.z - p.z) > q.r) continue;
    found.add(q.name);
    try { localStorage.setItem('hanoi-bike-found', JSON.stringify([...found])); } catch { /* not saved, still counts today */ }
    count();
    atlas.reached(q);
    toast(q.name, found.size === PLACES.length ? `${q.note}. That was the last one: you have seen them all!` : q.note);
    for (const [i, f] of [659, 784, 988].entries()) sound.tone('triangle', [f], 0.08, 0.5, i * 0.12);
  }
}

const atlas = makeMap(world, p, found, $('map'), $('atlas'));
function openMap() {
  held.clear();
  sound.pause(true);
  atlas.open();
}
for (const id of ['map', 'places']) $(id).addEventListener('click', openMap);
$('atlas').addEventListener('close', () => { sound.pause(false); $('view').focus(); atlas.drawSmall(); });
$('atlas').addEventListener('keydown', (e) => { if (e.code === 'KeyM') $('atlas').close(); e.stopPropagation(); });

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

function begin() {
  document.body.classList.add('riding');
  riding = true;
  traffic.refill(); walkers.refill();
  Object.assign(scene.fog, { near: 70, far: touch ? 480 : 640 });
  held.clear();
  document.activeElement.blur();
  sound.start().catch((error) => console.warn('No sound:', error)); // the ride works without it
}
$('start').addEventListener('click', begin);
$('share').addEventListener('click', async () => { // phones open their own share menu; computers copy the link
  const url = location.origin + location.pathname;
  try {
    if (touch && navigator.share) await navigator.share({ title: document.title, url });
    else { await navigator.clipboard.writeText(url); $('share').textContent = 'Link copied ✓'; }
  } catch (error) {
    if (error.name !== 'AbortError') prompt('Copy this link:', url); // closing the share menu is not a problem
  }
});
count();

const timer = new THREE.Timer();
timer.connect(document);
let strikes = 0, ticked = 0, frames = 0, clock = 0, slowest = 0, sinceLook = 0, lastHorn = -9, nextHorn = 4;
const game = (window.game = { p, found, world, renderer, sound, atlas, traffic, walkers, near, camera, scene, fps: 0, slowest: 0, get level() { return { shade: Boolean(shade), slow, sharpness, detail }; } }); // for tests and curious people
renderer.setAnimationLoop(() => {
  timer.update();
  const raw = Math.max(0, timer.getDelta()), dt = Math.min(raw, 0.05), time = timer.getElapsed();
  clockNow = time;
  if (riding && !$('atlas').open) {
    ride(dt);
    if ((daylight -= dt) < 0) evening(!night.value);
    const bump = traffic.update(dt, p), step = walkers.update(dt, p);
    if (bump && time - lastHorn > 1.2) { lastHorn = time; p.v *= 0.4; horn(); }
    if (step && p.v > 1 && time - lastHorn > 1.2) { lastHorn = time; p.v *= 0.4; speak(['bump'], [step]); }
    if (!on('go') && p.v > 1 && Math.floor(p.rolled / 0.22) !== ticked) { ticked = Math.floor(p.rolled / 0.22); sound.tone('square', [3100], 0.006, 0.012); } // the freewheel ticks when you coast
    if ((sinceLook += dt) > 0.1) {
      sinceLook = 0;
      lookAround();
      atlas.drawSmall();
      speak();
      sound.update(p, quiet(), traffic.all, time);
    }
    if (time > nextHorn) { // somebody somewhere is always hooting
      nextHorn = time + 2.5 + Math.random() * 7;
      const far = traffic.all.reduce((d, r) => Math.min(d, Math.hypot(r.x - p.x, r.z - p.z) + Math.random() * 40), 99), pitch = 380 + Math.random() * 90;
      if (far < 60) for (const d of Math.random() < 0.6 ? [0, 0.16] : [0]) sound.tone('square', [pitch, pitch * 1.26], 0.012 * (1 - far / 70), 0.12, d);
    }
  } else if (!riding) { const at = { x: camera.position.x, z: camera.position.z, angle: 0 }; walkers.update(dt, at); traffic.update(dt, at); }
  draw(dt, time);
  placeSpeech();
  frames++;
  clock += raw;
  slowest = Math.max(slowest, raw);
  if (clock >= 1) {
    Object.assign(game, { fps: frames / clock, slowest: slowest * 1000 });
    // On a slow machine: no soft shade first, then simpler shadows, then a softer picture, then small things only close by.
    if (riding && game.fps < 45 && !document.hidden && ++strikes > 1) { // the first slow second may just be start-up
      if (shade) { shade.dispose(); shade = null; }
      else if (!slow) { slow = true; renderer.shadowMap.autoUpdate = false; city.simplify(); cast.shadows(false); parkedAt = null; }
      else if (sharpness > 0.7) { sharpness = Math.max(0.7, sharpness - 0.15); resize(); }
      else detail = Math.max(0.55, detail - 0.15);
    }
    frames = clock = slowest = 0;
  }
});
// Draw everything once behind the title, so no block of the city has to be sent to the graphics card mid-ride.
traffic.update(0, p);
const culled = [];
scene.traverse((o) => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
city.update(0, 0, 0, 1e6);
await (shade ? shade.prepare() : renderer.compileAsync(scene, camera));
if (shade) shade.render(); else renderer.render(scene, camera);
for (const o of culled) o.frustumCulled = true;
evening(false);
$('loading').remove();
$('start').hidden = $('share').hidden = false;
$('start').focus();

// Small things that move by themselves: birds that fly up when you ride at them, falling leaves and steam from the soup pots.
import * as THREE from 'three';

const flying = (material, wide) => Object.assign(material, { side: THREE.DoubleSide, uniforms: { ...material.uniforms, time: { value: 0 }, haze: { value: new THREE.Color('#dfe0d6') } }, transparent: wide });
const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

// Groups of birds as [x, z, how many, height]. Height 0: they peck on the ground until you come close.
function makeBirds(groups) {
  const g = new THREE.BufferGeometry();
  // tail-beak body, then two wings of two parts each; `x` is sideways, `z` forward
  const body = [[0, 0.02, 0.17], [0.045, 0.03, 0], [-0.045, 0.03, 0], [0.045, 0.03, 0], [0.03, 0, -0.2], [-0.045, 0.03, 0], [0.03, 0, -0.2], [-0.03, 0, -0.2], [-0.045, 0.03, 0], [0, -0.05, 0.02], [0, 0.02, 0.17], [0, 0.02, -0.16]];
  const wing = [-1, 1].flatMap((s) => [[0.03 * s, 0.03, 0.07], [0.03 * s, 0.03, -0.07], [0.17 * s, 0.03, 0.06], [0.17 * s, 0.03, 0.06], [0.03 * s, 0.03, -0.07], [0.17 * s, 0.03, -0.07], [0.17 * s, 0.03, 0.06], [0.17 * s, 0.03, -0.07], [0.36 * s, 0.03, -0.09]]);
  g.setAttribute('position', new THREE.Float32BufferAttribute([...body, ...wing].flat(), 3));
  const birds = groups.flatMap(([x, z, n, high], j) => Array.from({ length: n }, (_, i) => ({ high, x: x + Math.sin(i * 2.4) * (high ? 0 : 0.6 * Math.sqrt(i)), z: z + Math.cos(i * 2.4) * (high ? 0 : 0.6 * Math.sqrt(i)), seed: i * 1.7 + j * 11, group: j, up: high ? 1 : 0, gone: -99 })));
  const m = new THREE.InstancedMesh(g, flying(new THREE.ShaderMaterial({
    vertexShader: `attribute vec2 beat; uniform float time; varying float shade;
      void main() { vec3 p = position; float out_ = max(0., abs(p.x) - .04); p.y += sin(time * 11. + beat.y) * out_ * 1.1 * beat.x; if (beat.x < .05) p.x = sign(p.x) * min(abs(p.x), .06);
        shade = .75 + .25 * step(.05, out_); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.); }`,
    fragmentShader: `varying float shade; void main() { gl_FragColor = vec4(vec3(.16, .17, .19) * shade, 1.); ${END} }`,
  })), birds.length), beat = new THREE.InstancedBufferAttribute(new Float32Array(birds.length * 2), 2), o = new THREE.Object3D();
  g.setAttribute('beat', beat);
  m.frustumCulled = false;
  m.update = (p, time, riding) => {
    m.material.uniforms.time.value = time;
    birds.forEach((b, i) => {
      if (b.high) {
        const a = time * 0.16 + b.seed * 0.09 + b.group, r = 38 + 9 * Math.sin(b.seed * 3) + 12 * Math.sin(time * 0.11 + b.group);
        o.position.set(b.x + Math.cos(a) * r, b.high + 2.5 * Math.sin(b.seed * 5 + time * 0.4), b.z + Math.sin(a) * r * 1.3);
        o.rotation.set(0, -a, -0.35, 'YXZ');
        beat.setXY(i, 0.35 + 0.65 * Math.max(0, Math.sin(time * 0.5 + b.seed)), b.seed);
      } else {
        const near = riding && Math.hypot(b.x - p.x, b.z - p.z) < 4.5 + (b.seed % 2);
        if (near && time - b.gone > 9) { b.gone = time; b.way = Math.atan2(b.x - p.x, b.z - p.z) + Math.sin(b.seed * 9) * 0.7; }
        const t = time - b.gone, away = t < 9 ? Math.sin((t / 9) * Math.PI) ** 0.75 : 0, step = Math.floor(time * 0.35 + b.seed), hop = Math.sin(step * 7.1 + b.seed) * 0.5;
        o.position.set(b.x + (away ? Math.sin(b.way) * away * 16 : hop), away * (5 + (b.seed % 3)), b.z + (away ? Math.cos(b.way) * away * 16 : Math.cos(step * 5.3 + b.seed) * 0.5));
        if (!away) o.position.y = 0.09;
        o.rotation.set(away ? -0.3 : 0.25 + 0.5 * Math.max(0, Math.sin(time * 6 + b.seed * 4)) * Math.max(0, Math.sin(time + b.seed)), away ? b.way + (t > 4.5 ? Math.PI : 0) : step * 2.1 + b.seed, 0, 'YXZ');
        beat.setXY(i, away ? 1 : 0, b.seed);
      }
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = beat.needsUpdate = true;
  };
  return m;
}

// Leaves drift down in a box that moves with you. They leave on one side and come back in on the other.
function makeLeaves(count) {
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(0.1, 0.06));
  g.instanceCount = count;
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 3 }, () => Math.random()), 3));
  const m = new THREE.Mesh(g, flying(new THREE.ShaderMaterial({
    uniforms: { eye: { value: new THREE.Vector3() } },
    vertexShader: `attribute vec3 seed; uniform float time; uniform vec3 eye; varying vec3 c;
      void main() { vec3 size = vec3(44., 9., 44.), q = seed * size + vec3(time * .5, -time * (.45 + .4 * seed.x), time * .25);
        q.xz = mod(q.xz - eye.xz, size.xz) - size.xz * .5 + eye.xz; q.y = mod(q.y, size.y); q.xz += vec2(sin(time * 1.3 + seed.x * 40.), cos(time * 1.1 + seed.z * 40.)) * .4;
        float a = time * 2.2 + seed.y * 50.; vec3 p = position; p.yz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.yz; p.xz = mat2(cos(a * .6), -sin(a * .6), sin(a * .6), cos(a * .6)) * p.xz;
        c = mix(vec3(.42, .36, .06), vec3(.16, .25, .05), seed.z); gl_Position = projectionMatrix * viewMatrix * vec4(p + q, 1.); }`,
    fragmentShader: `varying vec3 c; void main() { gl_FragColor = vec4(c, 1.); ${END} }`,
  })));
  m.frustumCulled = false;
  return m;
}

function makeSteam(spots) {
  const PUFFS = 7, MOST = 14, g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1)), at = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * MOST * 4), 4);
  g.setAttribute('at', at);
  const m = new THREE.Mesh(g, flying(new THREE.ShaderMaterial({
    depthWrite: false,
    vertexShader: `attribute vec4 at; uniform float time; varying vec2 v; varying float a;
      void main() { float t = fract(time * .28 + at.w); v = uv * 2. - 1.; a = smoothstep(0., .2, t) * (1. - t) * .4; vec3 q = at.xyz + vec3(sin(time * .9 + at.w * 9.) * .16 * t + t * .2, t * 1.25, cos(time * .7 + at.w * 7.) * .1 * t);
        vec4 e = viewMatrix * vec4(q, 1.); e.xy += position.xy * (.22 + t * .6); gl_Position = projectionMatrix * e; }`,
    fragmentShader: `varying vec2 v; varying float a; void main() { gl_FragColor = vec4(.93, .93, .92, a * pow(max(0., 1. - dot(v, v)), 1.6)); ${END} }`,
  }), true));
  m.frustumCulled = false;
  m.renderOrder = 5;
  m.near = (p) => {
    const close = spots.map((s) => [Math.hypot(s[0] - p.x, s[1] - p.z), s]).filter((s) => s[0] < 60).sort((a, b) => a[0] - b[0]).slice(0, MOST);
    close.forEach(([, [x, z]], i) => { for (let k = 0; k < PUFFS; k++) at.setXYZW(i * PUFFS + k, x, 0.85, z, k / PUFFS + ((i * 0.37) % 0.14)); });
    g.instanceCount = close.length * PUFFS;
    m.visible = close.length > 0;
    at.needsUpdate = true;
  };
  return m;
}

export function makeLife(scene, { birds, steam, leaves }) {
  const flock = makeBirds(birds), fall = makeLeaves(leaves), vapour = makeSteam(steam);
  scene.add(flock, fall, vapour);
  let from = { x: 1e9, z: 0 };
  return (p, eye, time, riding) => {
    flock.update(p, time, riding);
    fall.visible = riding;
    fall.material.uniforms.time.value = vapour.material.uniforms.time.value = time;
    fall.material.uniforms.eye.value.copy(eye);
    if (Math.hypot(p.x - from.x, p.z - from.z) > 5) { from = { x: p.x, z: p.z }; vapour.near(p); }
  };
}

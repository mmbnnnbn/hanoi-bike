// Soft shade where things meet: under parked bikes, awnings and stools, and in corners. Only used on fast computers.
// It draws the picture once, looks at how far away everything is, and darkens points that have a lot close around them.
import * as THREE from 'three';

const FLAT = 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }';
// The ground is painted without depth, so its place is worked out: it is the flat plane y = 0.
const PLACE = `uniform sampler2D depth; uniform mat4 back; uniform vec3 eye;
  vec3 place(vec2 q) { vec2 s = vec2(textureSize(depth, 0)); q = (floor(q * s) + .5) / s; /* the middle of a pixel, or flat walls get stripes */ vec4 w = back * vec4(vec3(q, textureLod(depth, q, 0.).r) * 2. - 1., 1.); vec3 p = w.xyz / w.w; return p.y < 0. ? eye + (p - eye) * eye.y / (eye.y - p.y) : p; }`;

export function makeShade(renderer, scene, camera) {
  const full = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
  const half = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false });
  const back = new THREE.Matrix4(), size = new THREE.Vector2(), shared = { depth: { value: full.depthTexture }, back: { value: back }, eye: { value: camera.position } };
  const look = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...shared, grow: { value: new THREE.Vector2() } }, vertexShader: FLAT, fragmentShader: `varying vec2 at; uniform vec2 grow; ${PLACE}
    void main() {
      vec3 p = place(at), n = normalize(cross(dFdx(p), dFdy(p))); float far = distance(p, eye), sum = 0.;
      if (far > 90.) { gl_FragColor = vec4(1., far, 0., 1.); return; }
      if (dot(n, eye - p) < 0.) n = -n;
      float spin = 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
      for (int i = 0; i < 14; i++) {
        float r = (float(i) + .5) / 14., a = spin + float(i) * 2.4; vec2 q = at + vec2(cos(a), sin(a)) * grow * r * 1.1 / max(far, 1.5);
        vec3 v = place(clamp(q, .001, .999)) - p; float d = dot(v, v);
        sum += max(0., dot(v, n) - .02 - far * .0015) / (d + .06) * smoothstep(1.7, .4, d);
      }
      gl_FragColor = vec4(mix(clamp(1. - sum * .27, .15, 1.), 1., smoothstep(45., 90., far)), far, 0., 1.);
    }` });
  const show = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { picture: { value: full.texture }, shade: { value: half.texture }, step1: { value: new THREE.Vector2() } }, vertexShader: FLAT, fragmentShader: `varying vec2 at; uniform sampler2D picture, shade; uniform vec2 step1;
    void main() {
      float mine = texture2D(shade, at).g, sum = 0., all = 0.;
      for (int i = -2; i < 2; i++) for (int j = -2; j < 2; j++) { vec2 s = texture2D(shade, at + (vec2(i, j) + .5) * step1).rg; float w = 1e-4 + max(0., 1. - abs(s.g - mine) / (.15 + mine * .03)); sum += s.r * w; all += w; }
      gl_FragColor = vec4(texture2D(picture, at).rgb * mix(vec3(.16, .13, .12), vec3(1.), sum / all), 1.);
      // Bright things glow softly. The graphics card already keeps smaller, blurrier copies of the picture; add what is bright in those.
      vec3 glow = vec3(0.);
      for (int l = 3; l < 7; l++) { vec2 t = 1.3 * exp2(float(l)) / vec2(textureSize(picture, 0)); for (int k = 0; k < 8; k++) { float a = float(k) * .785 + float(l); glow += max(textureLod(picture, at + vec2(cos(a), sin(a)) * t, float(l)).rgb - .55, 0.); } }
      gl_FragColor.rgb += min(glow / 32., 1.5) * vec3(1., .82, .58) * .55;
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), look), flat = new THREE.Scene(), still = new THREE.Camera();
  quad.frustumCulled = false;
  flat.add(quad);
  return {
    // Lets the graphics card get its programs ready side by side, which is much quicker than one after another.
    async prepare() { renderer.setRenderTarget(full); try { await renderer.compileAsync(scene, camera); } finally { renderer.setRenderTarget(null); } },
    render() {
      renderer.getDrawingBufferSize(size);
      if (full.width !== size.x || full.height !== size.y) { full.setSize(size.x, size.y); half.setSize(size.x >> 1, size.y >> 1); show.uniforms.step1.value.set(2 / size.x, 2 / size.y); }
      renderer.setRenderTarget(full);
      renderer.render(scene, camera);
      back.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      look.uniforms.grow.value.set(camera.projectionMatrix.elements[0] / 2, camera.projectionMatrix.elements[5] / 2);
      const shadows = renderer.shadowMap.needsUpdate, auto = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      for (const [material, target] of [[look, half], [show, null]]) { quad.material = material; renderer.setRenderTarget(target); renderer.render(flat, still); }
      Object.assign(renderer.shadowMap, { autoUpdate: auto, needsUpdate: shadows });
    },
    dispose() { full.dispose(); half.dispose(); },
  };
}

// 무대: 해와 하늘, 카메라, 후처리. 하루의 때에 따라 빛이 바뀐다
import { THREE, mix, SIZE, clamp } from "./gfx.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

// 때: [해의 방위, 높이, 해 빛깔, 세기, 하늘빛, 땅빛, 채움, 바탕 위, 바탕 아래, 물에 비치는 하늘]
const DEEP_Y = -1.35;
const DAY = [
  [0, -1.95, .5, 0xffd39a, 4.9, 0xb4d0fa, 0x7a6850, .82, 0xbfdbe6, 0xfff0d8, 0xc6dcea],
  [.45, -1.8, .74, 0xffecc6, 4.9, 0xbfdafc, 0x80735a, .84, 0x9fd0e6, 0xeef6ea, 0xa9d0ee],
  [.72, -1.9, .52, 0xffd08a, 4.9, 0xc2cdf0, 0x846c54, .84, 0xf0cda6, 0xffe6bc, 0xe8d2c0],
  [1, -2.0, .36, 0xff9a4e, 5.2, 0xb8a6e6, 0x86604e, .84, 0xf0b89a, 0xffdcae, 0xf4c49c],
  [1.4, -2.7, .5, 0x9db8ff, 1.5, 0x5a6fae, 0x2f3350, 1.25, 0x1f2b4e, 0x4a5a86, 0x5b74b8],
];
export function makeStage(holder, u, { small = false } = {}) {
  const r = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = .98; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; r.info.autoReset = false; r.domElement.tabIndex = 0; holder.append(r.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 1, 120), sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1.4), fill = new THREE.DirectionalLight(0xffffff, .7); fill.position.set(3, 3, 14); scene.add(sun, sun.target, hemi, fill);
  sun.castShadow = true; sun.shadow.mapSize.set(small ? 1536 : 2048, small ? 1536 : 2048); Object.assign(sun.shadow.camera, { left: -10.5, right: 10.5, top: 8.5, bottom: -8.5, near: 4, far: 40 }); sun.shadow.normalBias = .035; sun.shadow.bias = -.0005; sun.shadow.radius = 4;

  const back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...u, uTop: { value: new THREE.Color() }, uLow: { value: new THREE.Color() }, uAspect: { value: 1 }, uLean: { value: new THREE.Vector2() } }, vertexShader: "varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 1., 1.); }", fragmentShader: `varying vec2 v; uniform sampler2D uPat; uniform vec3 uTop, uLow; uniform float uAspect, uT, uCalm; uniform vec2 uLean;
    float crest(float x, float f, float o){ return textureLod(uPat, vec2(x * f + o, o * 3.7), 3.).r * .7 + textureLod(uPat, vec2(x * f * 3.1 + o, o * 1.9), 2.).r * .3; }
    void main(){ vec3 sky = mix(uLow, uTop, smoothstep(.25, 1.05, v.y)); sky = sky * (1. + sky * .9); vec3 mist = uLow * (1. + uLow * .95), far = mix(uTop * vec3(.36, .46, .52), uLow * .42, .22), c = sky; float x = (v.x - .5) * uAspect;
      // 먼 산은 옅고 가까운 산은 짙다. 아래로 갈수록 안개에 묻힌다
      for (int i = 0; i < 4; i++) { float k = float(i), h = .93 - k * .125 + (crest(x + uLean.x * (k + 1.) * .5, .07 + k * .012, .13 + k * .29) - .5) * (.34 - k * .03) + uLean.y * (k + 1.) * .3; float d = h - v.y; vec3 m = mix(mix(sky, far, .34 + k * .15), mist, smoothstep(.0, .24 + k * .02, d)); c = mix(c, m, smoothstep(0., .0035 + (3. - k) * .001, d)); }
      float drift = textureLod(uPat, vec2(x * .11 + uT * .0016 * (1. - uCalm), v.y * .5), 2.).r; c = mix(c, mist * 1.02, smoothstep(.45, .7, drift) * smoothstep(.95, .4, v.y) * .5); float r = length((v - vec2(.5, .42)) * vec2(1.1, 1.2)); c = mix(c * 1.03, c * .94, smoothstep(.25, .9, r)); gl_FragColor = vec4(c, 1.); }` })); back.frustumCulled = false; back.renderOrder = -10; scene.add(back);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(46, 40).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uDark: { value: new THREE.Color() }, uAmt: { value: .5 } }, vertexShader: "varying vec2 v; void main(){ v = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: `varying vec2 v; uniform vec3 uDark; uniform float uAmt; void main(){ vec2 d = max(abs(v - vec2(.9, .5)) - vec2(${(SIZE[0] / 2 - .6).toFixed(2)}, ${(SIZE[1] / 2 - .6).toFixed(2)}), 0.); float a = exp(-dot(d, d) * .55); gl_FragColor = vec4(uDark, a * uAmt); }` })); shade.position.y = -2.1; shade.renderOrder = -9; scene.add(shade);

  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), comp = new EffectComposer(r, rt); comp.addPass(new RenderPass(scene, camera)); const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .16, .5, .92); comp.addPass(bloom); comp.addPass(new OutputPass());
  const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uPx: { value: new THREE.Vector2() }, uTilt: { value: 1 } }, vertexShader: "varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uPx; uniform float uTilt; varying vec2 v; void main(){ vec3 c = texture2D(tDiffuse, v).rgb; float b = (smoothstep(.86, 1., v.y) * .6 ) * uTilt; if (b > .02) { vec3 s = c; for (int i = 0; i < 8; i++) { float a = float(i) * .785; s += texture2D(tDiffuse, v + vec2(cos(a), sin(a)) * uPx * b * (i % 2 == 0 ? 2.4 : 1.3)).rgb; } c = s / 9.; } float l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, 1.12); c = mix(c, c * c * (3. - 2. * c), .34); vec2 q = v - .5; c *= 1. - dot(q, q) * .22; c += (fract(sin(dot(v, vec2(12.9898, 78.233)) * 917.) * 43758.5453) - .5) * .008; gl_FragColor = vec4(c, 1.); }` }); comp.addPass(grade);

  const A = new THREE.Color(), B = new THREE.Color(), tint = (o, a, b, k) => o.copy(A.setHex(a)).lerp(B.setHex(b), k); let hour = -1, dull = 0;
  const day = (t, gloom = 0) => { if (Math.abs(t - hour) < .0005 && Math.abs(gloom - dull) < .004) return false; dull += (gloom - dull) * (hour < 0 ? 1 : .05); hour = t; let i = 0; while (i < DAY.length - 2 && t > DAY[i + 1][0]) i++; const p = DAY[i], q = DAY[i + 1], k = clamp((t - p[0]) / (q[0] - p[0])), az = mix(p[1], q[1], k), el = mix(p[2], q[2], k);
    sun.position.set(Math.sin(az) * Math.cos(el) * 20, Math.sin(el) * 20, Math.cos(az) * Math.cos(el) * 20); tint(sun.color, p[3], q[3], k); sun.intensity = mix(p[4], q[4], k); tint(hemi.color, p[5], q[5], k); tint(hemi.groundColor, p[6], q[6], k); hemi.intensity = mix(p[7], q[7], k); fill.color.copy(hemi.color).lerp(sun.color, .4); fill.intensity = hemi.intensity * .8; tint(back.material.uniforms.uTop.value, p[8], q[8], k); tint(back.material.uniforms.uLow.value, p[9], q[9], k); tint(u.uSky.value, p[10], q[10], k); u.uHaze.value.copy(back.material.uniforms.uLow.value); u.uLight.value.copy(sun.color).multiplyScalar(sun.intensity * .2).add(A.copy(hemi.color).multiplyScalar(hemi.intensity * .32)); shade.material.uniforms.uDark.value.copy(back.material.uniforms.uLow.value).multiplyScalar(.3); sun.intensity *= 1 - dull * .75; for (const c of [back.material.uniforms.uTop.value, back.material.uniforms.uLow.value, u.uSky.value]) c.lerp(A.setHex(0x8fa0a8), dull); r.shadowMap.needsUpdate = true; return true; };

  // ---------- 카메라: 땅덩어리가 화면에 꼭 차게 거리를 맞춘다 ----------
  const view = { yaw: .0, pitch: .92, zoom: 1, panX: 0, panZ: 0, lift: 0, back: 3 }, eye = new THREE.Vector3(), mid = new THREE.Vector3(0, .35, .15); let far = 30, pr = Math.min(devicePixelRatio || 1, small ? 1.75 : 2), box = { l: 0, r: 0, t: 0, b: 0 }, shiftY = 0, shiftX = 0;
  const place = (d, x, y) => { eye.set(Math.sin(x) * Math.cos(y), Math.sin(y), Math.cos(x) * Math.cos(y)).multiplyScalar(d); camera.position.copy(mid).add(eye); camera.lookAt(mid); camera.updateMatrixWorld(); };
  const P = new THREE.Vector3(), corners = []; for (const x of [-1, 1]) for (const z of [-1, 1]) corners.push([x, DEEP_Y, z], [x, z < 0 ? -1 : 1.2, z]);
  const fit = () => { const w = holder.clientWidth, h = holder.clientHeight; if (!w || !h) return; const a = w / h; camera.aspect = a; back.material.uniforms.uAspect.value = a; camera.clearViewOffset(); view.pitch = a < .75 ? 1.1 : a < 1.2 ? .96 : .72; camera.updateProjectionMatrix(); const sw = (w - box.l - box.r) / w, sh = (h - box.t - box.b) / h; let lo = 8, hi = 100, y0 = 0, y1 = 0; for (let k = 0; k < 24; k++) { far = (lo + hi) / 2; place(far, 0, view.pitch); let mx = 0; y0 = 9; y1 = -9; for (const [x, y, z] of corners) { P.set(x * SIZE[0] / 2 * (y < 0 && y > -1.1 ? .8 : 1), y === -1 ? view.back : y, z * SIZE[1] / 2).project(camera); mx = Math.max(mx, Math.abs(P.x)); y0 = Math.min(y0, P.y); y1 = Math.max(y1, P.y); } if (mx <= sw * .985 && (y1 - y0) / 2 <= sh * .985) hi = far; else lo = far; } shiftY = ((y0 + y1) / 2 * h / 2 + (box.b - box.t) / -2 * 1) ; shiftX = (box.l - box.r) / -2; camera.setViewOffset(w, h, shiftX, -((y0 + y1) / 2) * h / 2 + (box.b - box.t) / 2, w, h); camera.updateProjectionMatrix(); };
  const size = (b) => { if (b) box = b; const w = holder.clientWidth, h = holder.clientHeight; if (!w || !h) return; r.setPixelRatio(pr); r.setSize(w, h, false); comp.setPixelRatio(pr); comp.setSize(w, h); grade.uniforms.uPx.value.set(1 / w, 1 / h); fit(); };
  let n = 0, spent = 0; const fixed = /[?&]q=high/.test(location.search);
  return { r, scene, camera, comp, sun, hemi, bloom, grade, back, shade, view, day, size, fit, get hour() { return hour; }, get ratio() { return pr; },
    look(dx = 0, dy = 0) { back.material.uniforms.uLean.value.set(dx, dy); mid.set(view.panX, .35, .15 + view.panZ); place(far / view.zoom * (1 - view.lift * .06), view.yaw + dx, view.pitch + dy - view.lift * .1); },
    draw() { r.info.reset(); comp.render(); },
    /** 느린 기기에서는 해상도를 스스로 낮춘다 */
    watch(dt) { if (fixed) return; spent += dt; if (++n < 60) return; const a = spent / n; n = spent = 0; if (a > .022 && pr > .7) { pr = Math.max(.7, pr * .84); size(); } },
    dispose() { for (const p of comp.passes) p.dispose?.(); comp.dispose(); r.dispose(); },
  };
}


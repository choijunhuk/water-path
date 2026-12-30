// 흙 알갱이, 물보라, 비, 나비, 백로
import { THREE, rng, wx, wz } from "./gfx.js";
import { egretGeometry, propMaterial } from "./props.js";
export function makeFx(scene, u) {
  const MAX = 500, pos = new Float32Array(MAX * 3), dat = new Float32Array(MAX * 4), list = [], g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("k", new THREE.BufferAttribute(dat, 4));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uScale: { value: 1 }, uLight: u.uLight }, vertexShader: "attribute vec4 k; varying vec4 c; uniform float uScale; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); c = vec4(k.x > .5 ? vec3(.42, .29, .19) : vec3(.95, .98, 1.), k.y); gl_PointSize = max(1., k.z * uScale / -p.z); gl_Position = projectionMatrix * p; }", fragmentShader: "varying vec4 c; uniform vec3 uLight; void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = c.r < .6 ? step(d, .85) : 1. - smoothstep(.1, 1., d); if (a < .02) discard; gl_FragColor = vec4(c.rgb * uLight, a * c.a); }" });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 4; scene.add(pts);
  // 비: 한 번에 그리는 짧은 선
  const n = 700, r = rng(5), rp = new Float32Array(n * 6), rs = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const x = (r() - .5) * 16, z = (r() - .5) * 12.8, y = r(); for (let e = 0; e < 2; e++) { rp.set([x, y, z], i * 6 + e * 3); rs[i * 2 + e] = e; } }
  const rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.BufferAttribute(rp, 3)); rg.setAttribute("e", new THREE.BufferAttribute(rs, 1)); const rm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: u.uT, uA: { value: 0 } }, vertexShader: "attribute float e; uniform float uT; varying float a; void main(){ float y = fract(position.y - uT * 1.5) * 6.; a = 1. - e; vec4 p = vec4(position.x + e * .03 + y * .06, y + e * .34, position.z, 1.); gl_Position = projectionMatrix * modelViewMatrix * p; }", fragmentShader: "varying float a; uniform float uA; void main(){ gl_FragColor = vec4(.85, .92, 1., (.15 + a * .35) * uA); }" }), rain = new THREE.LineSegments(rg, rm); rain.frustumCulled = false; rain.renderOrder = 5; rain.visible = false; scene.add(rain);
  // 나비
  const wing = new THREE.BufferGeometry(); wing.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -.03, .075, 0, -.055, .06, 0, .03, 0, 0, .03, 0, 0, -.03, .06, 0, .03, 0, 0, -.03, -.06, 0, .03, -.075, 0, -.055, 0, 0, .03, -.06, 0, .03, 0, 0, -.03], 3)); wing.computeVertexNormals(); const bm = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .8 }), NB = 10; bm.onBeforeCompile = (s) => { s.uniforms.uT = u.uT; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT;").replace("#include <begin_vertex>", "vec3 transformed = position; float f = sin(uT * 15. + float(gl_InstanceID) * 2.) * .9 + .3; float w = abs(position.x); transformed.x = sign(position.x) * w * cos(f); transformed.y = w * sin(f);"); };
  const flies = new THREE.InstancedMesh(wing, bm, NB), c = new THREE.Color(); flies.frustumCulled = false; for (let i = 0; i < NB; i++) flies.setColorAt(i, c.setHex([0xfff6dc, 0xffd76a, 0xf3a8b8, 0xb9c8ff][i % 4])); flies.count = 0; scene.add(flies);
  const egret = new THREE.Mesh(egretGeometry(), propMaterial()); egret.castShadow = true; egret.visible = false; scene.add(egret); let land = null, spots = [];
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), O = new THREE.Vector3(1.25, 1.25, 1.25);
  const add = (p) => { if (list.length >= MAX) list.shift(); list.push(p); };
  return {
    clear() { list.length = 0; egret.visible = false; land = null; spots = []; flies.count = 0; },
    soil(x, y, h, amount, pile) { const k = Math.min(5, 1 + amount * 260); for (let i = 0; i < k; i++) { const a = Math.random() * 6.28, v = .3 + Math.random() * .7; add({ x: wx(x) + Math.cos(a) * .2, y: h + .06, z: wz(y) + Math.sin(a) * .2, vx: Math.cos(a) * v * (pile ? .4 : 1), vy: pile ? .4 : 1.3 + Math.random() * 1.1, vz: Math.sin(a) * v * (pile ? .4 : 1), life: .6, age: 0, soil: 1, s: .035 + Math.random() * .05, floor: h }); } },
    spray(x, y, z, k) { add({ x: x + (Math.random() - .5) * .2, y, z: z + (Math.random() - .5) * .2, vx: (Math.random() - .5) * .5, vy: .3 + Math.random() * .6 * k, vz: (Math.random() - .5) * .5, life: .7, age: 0, soil: 0, s: .06 + Math.random() * .12, floor: -9 }); },
    /** 꽃이 핀 자리마다 나비가 난다 */
    flutter(places) { spots = places; },
    perch(at) { if (egret.visible || !at) return; land = { ...at, t: 0 }; egret.visible = true; },
    rain(k) { rm.uniforms.uA.value += (k - rm.uniforms.uA.value) * .06; rain.visible = rm.uniforms.uA.value > .02; },
    run(dt, t, scale, calm) {
      m.uniforms.uScale.value = scale; let i = 0; for (let j = list.length - 1; j >= 0; j--) { const p = list[j]; p.age += dt; if (p.age > p.life) { list.splice(j, 1); continue; } p.vy -= (p.soil ? 7 : 1.8) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < p.floor) { p.y = p.floor; p.vx *= .5; p.vz *= .5; p.vy = 0; } }
      for (const p of list) { const a = p.age / p.life; pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; dat[i * 4] = p.soil; dat[i * 4 + 1] = p.soil ? 1 - a * a : (1 - a) * .5; dat[i * 4 + 2] = p.s * (p.soil ? 1 : 1 + a); i++; } g.setDrawRange(0, i); g.attributes.position.needsUpdate = g.attributes.k.needsUpdate = true;
      const busy = !!land && land.t < 1; if (busy) { land.t = Math.min(1, land.t + dt / 2.2); const k = 1 - (1 - land.t) ** 3; egret.position.set(land.x - (1 - k) * 5, land.y + (1 - k) * 3.2, land.z - (1 - k) * 2.5); egret.rotation.set((1 - k) * -.25, 1.1, 0); egret.scale.setScalar(1.7); }
      flies.count = calm ? 0 : Math.min(NB, spots.length * 3); for (let k = 0; k < flies.count; k++) { const s = spots[k % spots.length], a = t * (.35 + k * .03) + k * 2.1; P.set(s[0] + Math.cos(a) * (.7 + (k % 3) * .35) + Math.sin(a * 2.3) * .25, s[1] + .55 + Math.sin(t * 1.9 + k) * .16, s[2] + Math.sin(a * 1.2) * (.6 + (k % 2) * .3)); M.compose(P, Q.setFromEuler(E.set(0, -a, 0)), O); flies.setMatrixAt(k, M); } if (flies.count) flies.instanceMatrix.needsUpdate = true;
      return busy;
    },
  };
}

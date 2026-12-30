// 그리기의 밑바탕: 무늬 그림, 땅과 물의 값을 담는 텍스처, 도형 합치기. 그림 파일은 쓰지 않는다
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { W, H, N, L } from "./flow.js";
export { THREE };
export const SIZE = [W * L, H * L], wx = (x) => (x - W / 2 + .5) * L, wz = (y) => (y - H / 2 + .5) * L, cx = (x) => x / L + W / 2 - .5, cy = (z) => z / L + H / 2 - .5;
export const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rng = (seed) => { let a = seed | 0 || 1; return () => { a = Math.imul(a ^ (a >>> 15), 2246822519) + 0x9e3779b9 | 0; return ((a ^ (a >>> 13)) >>> 0) / 4294967296; }; };

/** 이어 붙여도 티가 나지 않는 무늬. R 큰 얼룩, G 잔 알갱이, B 돌과 돌 사이, A 물비늘 */
export function patternTexture(S = 512) {
  const r = rng(77), grid = (n) => { const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = r(); return (x, y) => { const X = Math.floor(x), Y = Math.floor(y); let a = x - X, b = y - Y; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const q = (i, j) => g[((Y + j) % n + n) % n * n + ((X + i) % n + n) % n]; return mix(mix(q(0, 0), q(1, 0), a), mix(q(0, 1), q(1, 1), a), b); }; };
  const oct = [4, 8, 16, 32, 64, 128].map((n) => [n, grid(n)]), fbm = (u, v, from, to) => { let s = 0, k = .5, w = 0; for (let i = from; i < to; i++) { const [n, f] = oct[i]; s += f(u * n, v * n) * k; w += k; k *= .5; } return s / w; };
  const C = 14, pts = []; for (let i = 0; i < C * C; i++) pts.push([(i % C + .15 + r() * .7) / C, ((i / C | 0) + .15 + r() * .7) / C]);
  const d = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, i = (y * S + x) * 4; d[i] = clamp((fbm(u, v, 0, 5) - .5) * 1.7 + .5) * 255; d[i + 1] = clamp((fbm(u, v, 3, 6) - .5) * 1.6 + .5) * 255;
    let a = 9, b = 9; const X = Math.floor(u * C), Y = Math.floor(v * C); for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const [px, py] = pts[((Y + q + C) % C) * C + (X + p + C) % C]; let dx = Math.abs(px - u), dy = Math.abs(py - v); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy); const e = Math.hypot(dx, dy) * C; if (e < a) { b = a; a = e; } else if (e < b) b = e; } d[i + 2] = clamp((b - a) * 1.5) * 255;
    const k = 1 - Math.abs(fbm(u, v, 1, 4) * 2 - 1); d[i + 3] = clamp((k - .45) * 1.7) * 255;
  }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
/** 칸마다 네 값을 담는 텍스처. 화면은 이것만 보고 그리므로 판정과 같은 물이 보인다 */
export const field = (w = W, h = H) => { const a = new Float32Array(w * h * 4), t = new THREE.DataTexture(a, w, h, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return { a, t }; };

export const V3 = (x, y, z) => new THREE.Vector3(x, y, z), col = new THREE.Color();
/** 꼭짓점에 색을 칠한다. f(x, y, z, 색)이 색을 바꿀 수 있다 */
export const paint = (g, hex, f) => { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, o = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { col.setHex(hex); f?.(p.getX(i), p.getY(i), p.getZ(i), col, i); o[i * 3] = col.r; o[i * 3 + 1] = col.g; o[i * 3 + 2] = col.b; } g.setAttribute("color", new THREE.BufferAttribute(o, 3)); g.deleteAttribute("uv"); return g; };
export const at = (g, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) => g.applyMatrix4(new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")), Array.isArray(s) ? V3(...s) : V3(s, s, s)));
export const merge = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));
/** 점을 흔들어 손으로 빚은 느낌을 낸다 */
export const rough = (g, amount, scale = 3, seed = 0) => { const p = g.attributes.position, f = (x, y, z) => Math.sin(x * scale + seed) * Math.cos(y * scale * 1.3 + seed * 2) + Math.sin(z * scale * 1.1 + x * 2 + seed * 3) * .6; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), l = Math.hypot(x, y, z) || 1, k = 1 + f(x, y, z) * amount / l; p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); return g; };
export const GLSL_GRID = `
uniform sampler2D uLand, uWater; const vec2 GRID = vec2(${W}., ${H}.); const float CELL = ${L.toFixed(3)};
ivec2 cellOf(vec2 p){ return ivec2(clamp(p, vec2(0.), GRID - 1.)); }
vec4 landAt(vec2 c){ return texelFetch(uLand, cellOf(c), 0); }
vec4 landMix(vec2 c){ vec2 f = fract(c), i = floor(c); return mix(mix(landAt(i), landAt(i + vec2(1, 0)), f.x), mix(landAt(i + vec2(0, 1)), landAt(i + 1.), f.x), f.y); }
vec4 waterAt(vec2 c){ return texelFetch(uWater, cellOf(c), 0); }
vec2 gridOf(vec2 xz){ return xz / CELL + GRID * .5 - .5; }`;
export { N, W, H, L };

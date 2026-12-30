// 물이 갈 길 짐작하기. 지금 땅에서 가장 낮은 곳부터 넘어가며 가장자리나 목표에 닿을 때까지 따라간다
import { W, H, N } from "./flow.js";
const from = new Int32Array(N), seen = new Int32Array(N); let turn = 0; const heap = new Int32Array(N * 2), key = new Float32Array(N * 2);
export function route(h, d, start, stop, limit = 7000, block) {
  turn++; let size = 0; const push = (i, k) => { let c = size++; while (c > 0) { const p = (c - 1) >> 1; if (key[p] <= k) break; heap[c] = heap[p]; key[c] = key[p]; c = p; } heap[c] = i; key[c] = k; };
  const pop = () => { const i = heap[0], k = key[--size], v = heap[size]; let c = 0; for (;;) { let q = c * 2 + 1; if (q >= size) break; if (q + 1 < size && key[q + 1] < key[q]) q++; if (key[q] >= k) break; heap[c] = heap[q]; key[c] = key[q]; c = q; } heap[c] = v; key[c] = k; return i; };
  seen[start] = turn; from[start] = -1; push(start, h[start] + d[start]); let end = start, n = 0;
  while (size && n++ < limit) {
    const top = key[0], i = pop(), x = i % W, y = (i / W) | 0; end = i; if (stop(i) || x === 0 || y === 0 || x === W - 1 || y === H - 1) break;
    for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const j = i + b * W + a; if (seen[j] === turn || block?.(j)) continue; seen[j] = turn; from[j] = i; const z = h[j] + d[j]; push(j, z > top - .0005 ? z : top - .0005 + (z - top) * .5); }
  }
  const out = []; for (let i = end; i >= 0; i = from[i]) out.push(i); out.reverse(); return out;
}
/** 짐작한 길을 부드럽게 고르고 일정한 간격의 점으로 나눈다 */
export function smoothRoute(cells, gap = 2.2) {
  const P = cells.map((i) => [i % W, (i / W) | 0]), Q = P.map((p, i) => { let x = 0, y = 0, n = 0; for (let k = -4; k <= 4; k++) { const q = P[i + k]; if (q) { x += q[0]; y += q[1]; n++; } } return [x / n, y / n]; }), out = []; let left = 0;
  for (let i = 1; i < Q.length; i++) { const dx = Q[i][0] - Q[i - 1][0], dy = Q[i][1] - Q[i - 1][1], l = Math.sqrt(dx * dx + dy * dy); left += l; if (left >= gap) { out.push(Q[i]); left = 0; } } return out;
}
const WET = .02, cell = (x, y) => Math.min(H - 2, Math.max(1, Math.round(y))) * W + Math.min(W - 2, Math.max(1, Math.round(x)));
/** 방금 그은 획 때문에 물이 새로 갈 길. 이미 물이 흐르는 곳은 빼고, 물보다 높은 턱을 만나면 거기서 끊는다 */
export function guess(h, d, stroke, dug, aimed) {
  let head = -1, src = -1, at = 0; stroke.forEach(([x, y], k) => { for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) { const i = cell(x + a, y + b); if (d[i] > WET && h[i] + d[i] > head + .01) { head = h[i] + d[i]; src = i; at = k; } } });
  let start = src >= 0 ? src : cell(...stroke[0]), near = null;
  if (dug && src >= 0) { let best = 1e9; stroke.forEach(([x, y], k) => { const i = cell(x, y); if (d[i] <= WET && Math.abs(k - at) < best) { best = Math.abs(k - at); start = i; } }); if (best < 1e9) { const sx = start % W, sy = (start / W) | 0; near = (i) => { const x = i % W - sx, y = ((i / W) | 0) - sy; return x * x + y * y < 260; }; } }
  const wet = (i) => d[i] > WET && !aimed(i); let path = route(h, d, start, (i) => aimed(i) || (near && wet(i) && !near(i)), 9000, near ? (i) => wet(i) && near(i) : undefined); const end = path.at(-1);
  if (src >= 0) { const stop = path.findIndex((i) => h[i] > head + .012); if (stop >= 0) path = path.slice(0, stop); } return { path: path.filter((i) => d[i] <= WET || aimed(i)), end: path.at(-1) === end ? end : -1 };
}

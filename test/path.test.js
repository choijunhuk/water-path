import test from "node:test"; import assert from "node:assert/strict";
import { route, smoothRoute, guess } from "../src/path.js"; import { makeGame, W, H, N } from "../src/rules.js"; import { WILD } from "../src/levels.js";
test("짐작한 길은 내려가고, 구덩이는 가장 낮은 턱으로 넘는다", () => {
  const h = new Float32Array(N), d = new Float32Array(N); for (let i = 0; i < N; i++) h[i] = 3 - ((i / W) | 0) * .02; for (let i = 0; i < N; i++) if (i % W < 10 || i % W > 150) h[i] = 9; const p = route(h, d, 20 * W + 80, () => false, 1e6); assert.equal((p.at(-1) / W) | 0, H - 1); for (let k = 1; k < p.length; k++) assert.ok(h[p[k]] <= h[p[k - 1]] + 1e-6);
  for (let i = 0; i < N; i++) { const x = i % W, y = (i / W) | 0; if (y === 60 && x >= 10 && x <= 150) h[i] = x === 30 ? 2.2 : 3; } const q = route(h, d, 20 * W + 80, () => false, 1e6); assert.ok(q.includes(60 * W + 30), "가장 낮은 턱을 지나야 한다"); assert.ok(smoothRoute(q).length > 10);
});
const strokes = (def, list) => { const s = makeGame(def); while (s.step < 0) s.tick(); for (const [, tool, ...P] of list) { s.begin(tool, ...P[0]); for (const p of P.slice(1)) s.drag(...p); s.end(); } return s; }, dense = (P) => P.flatMap((p, i) => (i ? [1, 2, 3, 4].map((k) => [P[i - 1][0] + (p[0] - P[i - 1][0]) * k / 4, P[i - 1][1] + (p[1] - P[i - 1][1]) * k / 4]) : [p]));
test("한 획을 그으면 짐작한 길과 진짜 물이 같은 논에 닿는다", () => {
  const s = strokes(WILD, WILD.lead), paddy = new Set(s.goals[0].cells), P = dense(WILD.lead[0].slice(2)); for (const line of [P, [...P].reverse()]) { const { path, end } = guess(s.flow.h, s.flow.d, line, true, (i) => paddy.has(i)); assert.ok(paddy.has(end), "점선이 논에 닿아야 한다"); assert.ok(path.length > 30 && path.length < 120, `점선 길이 ${path.length}`); }
  for (let i = 0; i < 60 * 25; i++) s.tick(); assert.ok(s.goals[0].p > .012, `물이 논에 닿아야 한다 ${s.goals[0].p}`);
});
test("물보다 높은 턱이 있으면 점선도 거기서 끊긴다", () => {
  const h = new Float32Array(N), d = new Float32Array(N); for (let i = 0; i < N; i++) { const x = i % W, y = (i / W) | 0; h[i] = 1; if (y < 40) d[i] = .1; else if (y > 70 && y < 74) h[i] = 1.5; else if (y < 74 && (x < 70 || x > 90)) h[i] = 3; } const { path, end } = guess(h, d, dense([[80, 36], [80, 66]]), true, () => false); assert.equal(end, -1); assert.ok(path.length > 10 && path.every((i) => h[i] <= 1.12));
});
test("첫 화면의 땅은 이기거나 지지 않는다", () => { const s = makeGame({ ...WILD, warm: 0 }); for (const i of s.homes[0].cells) s.flow.d[i] = .3; for (let i = 0; i < 900; i++) { s.homes[0].damp = 1; s.tick(); } assert.equal(s.state, "play"); });

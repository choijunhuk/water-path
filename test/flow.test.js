import test from "node:test"; import assert from "node:assert/strict";
import { makeFlow, W, H, N, L } from "../src/flow.js";
const run = (f, n, each) => { for (let i = 0; i < n; i++) { each?.(i); f.step(); } };
const bumpy = (f, s = 1) => { for (let i = 0; i < N; i++) { const x = i % W, y = (i / W) | 0; f.h[i] = 1.6 - y * .012 + s * (.25 * Math.sin(x * .11) * Math.cos(y * .09) + .06 * Math.sin(x * .47 + y * .31)); } };

test("물의 양이 맞는다: 준 물 = 남은 물 + 땅이 마신 물 + 밖으로 떨어진 물", () => {
  const f = makeFlow(); bumpy(f); run(f, 6000, () => { f.pour(20 * W + 80, .0015); f.pour(30 * W + 30, .0008); });
  const kept = f.volume() + f.drunk + f.gone; assert.ok(f.gone > 0 && f.drunk > 0, "밖으로도 땅으로도 나가야 뜻있는 시험이다");
  assert.ok(Math.abs(kept - f.given) / f.given < 1e-4, `${kept} != ${f.given}`); assert.ok(f.d.every((v) => v >= 0 && Number.isFinite(v)));
});
test("그릇에 부은 물은 가라앉아 수평이 된다", () => {
  const f = makeFlow(); f.wild = false; f.soak.fill(0); for (let i = 0; i < N; i++) { const x = i % W - 80, y = ((i / W) | 0) - 64; f.h[i] = Math.min(3, (x * x + y * y) * .0006); }
  run(f, 7000, (i) => i < 1200 && f.pour(64 * W + 60, .004)); let lo = 9, hi = 0, wet = 0, fast = 0; for (let i = 0; i < N; i++) if (f.d[i] > .02) { const z = f.h[i] + f.d[i]; lo = Math.min(lo, z); hi = Math.max(hi, z); wet++; fast = Math.max(fast, Math.abs(f.qx[i]) / f.d[i]); }
  assert.ok(wet > 800); assert.ok(hi - lo < .004, `수면 차이 ${hi - lo}`); assert.ok(fast < .05, `아직 출렁임 ${fast}`); assert.ok(Math.abs(f.volume() - f.given) < 1e-3);
});
test("물은 위로 흐르지 않고 둑을 넘지 않는다", () => {
  const f = makeFlow(); for (let i = 0; i < N; i++) { const x = i % W; f.h[i] = x === 100 ? 2 : 1 + x * .002; } run(f, 3000, () => f.pour(64 * W + 50, .002)); for (let i = 0; i < N; i++) if (i % W > 100) assert.equal(f.d[i], 0);
});
test("가파른 골짜기에서도 터지지 않는다", () => {
  const f = makeFlow(); for (let i = 0; i < N; i++) { const x = i % W, y = (i / W) | 0; f.h[i] = Math.max(0, 6 - y * .06) + Math.abs(x - 80) * .08 + (y > 50 && y < 54 ? .5 : 0); } let top = 0; run(f, 4000, () => { f.pour(8 * W + 80, .003); }); for (let i = 0; i < N; i++) top = Math.max(top, f.d[i]); assert.ok(top < 1.2 && Number.isFinite(top), `깊이 ${top}`);
});
test("같은 입력이면 비트까지 같은 결과", () => {
  const go = () => { const f = makeFlow(); bumpy(f); run(f, 1500, () => f.pour(20 * W + 80, .0015, .4)); return f; }, a = go(), b = go(); assert.deepEqual(a.d, b.d); assert.deepEqual(a.m, b.m);
});
test("흙의 양이 맞는다: 깎인 흙은 실려 가거나 쌓이거나 밖으로 나간다", () => {
  const f = makeFlow(); for (let i = 0; i < N; i++) { const x = i % W, y = (i / W) | 0; f.h[i] = 3.4 - y * .02 + Math.abs(x - 80) * .01; } const land = () => { let s = 0; for (let i = 0; i < N; i++) s += f.h[i] + f.m[i]; return s * L * L; }, a = land(), h0 = f.h.slice();
  run(f, 3000, () => f.pour(8 * W + 80, .0016)); assert.ok(Math.abs(land() + f.lost + f.silt - a) < a * 1e-5, `${land() + f.lost + f.silt} ${a}`); let deep = 0, high = 0; for (let i = 0; i < N; i++) { deep = Math.max(deep, h0[i] - f.h[i]); high = Math.max(high, f.h[i] - h0[i]); } assert.ok(deep > .04, `깎인 깊이 ${deep}`); assert.ok(deep < 1.2 && high < .8, `${deep} ${high}`);
});
test("돌은 깎이지 않고, 잔잔한 물은 흙을 깎지 않는다", () => {
  const f = makeFlow(); f.soft.fill(0); bumpy(f, .3); const a = f.h.slice(); run(f, 1500, () => f.pour(8 * W + 80, .003)); assert.deepEqual(f.h, a); const g = makeFlow(); for (let i = 0; i < N; i++) g.h[i] = 1.2 - ((i / W) | 0) * .0004; const b = g.h.slice(); run(g, 1500, () => g.pour(40 * W + 80, .0006)); let c = 0; for (let i = 0; i < N; i++) if (Math.abs(i % W - 80) > 6) c = Math.max(c, Math.abs(g.h[i] - b[i])); assert.ok(c < .01, `${c}`);
});
test("흙탕은 고인 물에서 가라앉고 늘어나지 않는다", () => {
  const f = makeFlow(); f.soak.fill(0); for (let i = 0; i < N; i++) { const x = i % W, y = (i / W) | 0; f.h[i] = x > 60 && x < 100 && y > 40 && y < 80 ? 1 : 2; } run(f, 200, () => f.pour(60 * W + 80, .004, 1)); const sum = () => f.m.reduce((s, v) => s + v, 0) * L * L, a = sum(); assert.ok(a <= f.given); run(f, 1200); assert.ok(sum() < a * .1, `${a} ${sum()}`);
});

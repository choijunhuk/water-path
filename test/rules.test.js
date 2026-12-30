import test from "node:test"; import assert from "node:assert/strict";
import { makeGame, replay, W, H, N, SPADE } from "../src/rules.js"; import { LEVELS, WILD } from "../src/levels.js"; import { random } from "../src/land.js";
for (const def of LEVELS) test(`${def.name}`, () => {
  const s = replay(def, def.solve, 120); assert.equal(s.state, "won", `풀이로 풀리지 않는다: ${s.goals.map((g) => `${g.t} ${g.p.toFixed(2)}`)}`); assert.ok(s.spades() > 0);
  assert.notEqual(replay(def, [], 100).state, "won", "가만히 있어도 풀린다");
  if (def.trap) assert.notEqual(replay(def, def.trap, 100).state, "won", "빤한 답으로 풀린다");
});
test("손이 한 칸쯤 어긋나도 풀이가 통한다", () => { const bad = []; for (const def of LEVELS) { let ok = 0; for (let k = 0; k < 3; k++) if (replay(def, def.solve, 120, { slip: 1, rnd: random(k + 3) }).state === "won") ok++; if (ok < 2) bad.push(`${def.name} ${ok}/3`); } assert.deepEqual(bad, []); });
test("되돌리면 비트까지 그때로 돌아가고, 이어지는 물도 같다", () => {
  const go = (s, n) => { for (let i = 0; i < n; i++) s.tick(); }, a = makeGame(WILD), b = makeGame(WILD); go(a, 900); go(b, 900); a.begin("dig", 58, 38); for (const p of [[70, 50], [82, 58], [90, 80]]) a.drag(...p); a.end(); go(a, 700); assert.notDeepEqual(a.flow.h, b.flow.h); assert.ok(a.undo());
  assert.equal(a.step, b.step); assert.equal(a.moved, 0); assert.equal(a.bag, 0); go(a, 600); go(b, 600); for (const k of ["h", "d", "m"]) assert.deepEqual(a.flow[k], b.flow[k]); assert.deepEqual(a.boulders.map((o) => [o.x, o.y]), b.boulders.map((o) => [o.x, o.y]));
});
test("파낸 만큼만 쌓을 수 있다", () => { const s = makeGame(WILD); s.begin("pile", 100, 100); s.drag(120, 100); s.end(); assert.equal(s.version, 1); s.begin("dig", 100, 100); s.drag(110, 100); s.end(); const got = s.bag; assert.ok(got > 0); s.begin("pile", 60, 100); for (let i = 0; i < 12; i++) s.drag(i % 2 ? 60 : 90, 100); s.end(); assert.ok(s.bag < 1e-6 && s.bag >= 0); const sum = s.mine.reduce((a, v) => a + v, 0) * .01; assert.ok(Math.abs(sum) < 1e-3, `${sum}`); });
test("붓은 빠르기와 상관없이 그은 길이만큼 판다", () => { const dig = (n) => { const s = makeGame(LEVELS[0]); s.begin("dig", 20, 90); for (let i = 1; i <= n; i++) s.drag(20 + 40 * i / n, 90); s.end(); return s.moved; }, a = dig(1), b = dig(160); assert.ok(Math.abs(a - b) / a < .03, `${a} ${b}`); });
test("못 파는 곳은 그대로다", () => { const s = makeGame(LEVELS.find((d) => d.id === "boulder")), h = s.flow.h.slice(); s.begin("dig", 20, 59); s.drag(140, 59); s.end(); for (let i = 0; i < N; i++) if (s.land.lock[i] || s.land.kind[i] === 1) assert.equal(s.flow.h[i], h[i]); });

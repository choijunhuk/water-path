import test from "node:test"; import assert from "node:assert/strict";
import { replay } from "../src/rules.js"; import { LEVELS } from "../src/levels.js"; import { random } from "../src/land.js";
// 판이 정말 풀리는지, 거저 풀리지는 않는지
for (const def of LEVELS) test(`${def.name}`, () => {
  const s = replay(def, def.solve, 120); assert.equal(s.state, "won", `풀이로 풀리지 않는다: ${s.goals.map((g) => `${g.t} ${g.p.toFixed(2)}`)}`); assert.ok(s.spades() > 0);
  assert.notEqual(replay(def, [], 80).state, "won", "가만히 있어도 풀린다");
  if (def.trap) assert.notEqual(replay(def, def.trap, 80).state, "won", "빤한 답으로 풀린다");
});
test("손이 한 칸쯤 어긋나도 풀이가 통한다", () => { const bad = []; for (const def of LEVELS) { let ok = 0; for (let k = 0; k < 2; k++) if (replay(def, def.solve, 120, { slip: 1, rnd: random(k + 3) }).state === "won") ok++; if (ok < 1) bad.push(`${def.name} ${ok}/2`); } assert.deepEqual(bad, []); });

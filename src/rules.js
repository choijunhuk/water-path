// 규칙. 붓질, 흙자루, 목표, 되돌리기. 화면을 모른다
import { makeFlow, W, H, N, L, DT } from "./flow.js";
import { build, YARD } from "./land.js";
export { W, H, N, L, DT };
export const SPADE = .005, BRUSH = 3.6, BITE = .19, HOLD = 90; // 한 삽의 부피, 붓의 크기(칸), 한 번 그은 깊이, 이기려면 버틸 시간
const SPAN = Math.ceil(BRUSH), STAMP = []; for (let y = -SPAN - 1; y <= SPAN + 1; y++) for (let x = -SPAN - 1; x <= SPAN + 1; x++) STAMP.push([x, y]);

export function makeGame(def) {
  const land = build(def), flow = makeFlow(), first = land.h.slice(); flow.h.set(land.h); flow.soak.set(land.soak); flow.soft.set(land.soft); flow.floor.set(land.floor); if (def.settle) flow.settle = def.settle; const mine = new Float32Array(N); // 내가 손으로 바꾼 높이
  const s = {
    def, land, flow, first, ice: land.ice.slice(), step: 0, bag: (def.bag ?? 0) * SPADE, moved: 0, state: "play", hold: 0, version: 1, log: [],
    goals: land.goals.map((g) => ({ ...g, p: 0, raw: 0, clean: 1, ok: false })), homes: land.homes.map((o) => ({ ...o, damp: 0 })), gates: land.gates.map((g) => ({ ...g })), raining: false,
  };
  const { h, d, m, qx, qy } = flow, past = []; let tool = null, px = 0, py = 0, still = 0;

  // ---------- 물살에 밀리는 바위 ----------
  const dome = (b, x, y) => { const u = (x - b.x) / b.r, v = (y - b.y) / b.r, k = 1 - u * u - v * v; return k <= 0 ? 0 : b.high * Math.sqrt(k); }, under = new Int8Array(N);
  const around = (b, far, fn) => { const n = Math.ceil(far); for (let y = Math.max(0, b.y - n); y <= Math.min(H - 1, b.y + n); y++) for (let x = Math.max(0, b.x - n); x <= Math.min(W - 1, b.x + n); x++) fn(y * W + x, x, y); };
  const set = (b, on) => around(b, b.r, (i, x, y) => { const k = dome(b, x, y); if (!k) return; h[i] += on * k; under[i] += on; flow.soft[i] = under[i] ? 0 : land.soft[i]; });
  s.boulders = (def.boulders ?? []).map((b) => ({ r: 4, high: .34, weight: 1, go: 0, dx: 0, dy: 0, rolled: 0, ...b })); for (const b of s.boulders) set(b, 1);
  const ground = (b, x, y) => { x = Math.min(W - 1, Math.max(0, x)); y = Math.min(H - 1, Math.max(0, y)); return h[y * W + x] - dome(b, x, y); };
  /** 둘레를 지나는 물의 힘과 비탈을 더해, 무게를 이기면 한 칸씩 구른다 */
  const roll = (b) => {
    let fx = 0, fy = 0; around(b, b.r + 2.5, (i, x, y) => { const a = d[i]; if (a < .015) return; const u = (qx[i] + (x ? qx[i - 1] : 0)) * .5, v = (qy[i] + (y ? qy[i - W] : 0)) * .5, k = Math.sqrt(u * u + v * v) / a; const ox = x - b.x, oy = y - b.y, far = Math.sqrt(ox * ox + oy * oy); if (far > b.r) { const w = a * a * 2.4 / far; fx -= ox * w; fy -= oy * w; } fx += u * k; fy += v * k; }); // 물살이 미는 힘과 고인 물의 무게
    const wet = fx * fx + fy * fy > .02 ? 1 : 0, n = Math.round(b.r) + 1; fx += (ground(b, b.x - n, b.y) - ground(b, b.x + n, b.y)) * 2.2 * wet; fy += (ground(b, b.x, b.y - n) - ground(b, b.x, b.y + n)) * 2.2 * wet; b.push = Math.sqrt(fx * fx + fy * fy) / b.weight;
    if (b.push < 1) { b.go = 0; return; } b.go += Math.min(.9, (b.push - .8) * .5); if (b.go < 1) return; b.go = 0;
    const l = Math.sqrt(fx * fx + fy * fy), sx = Math.abs(fx) > l * .4 ? Math.sign(fx) : 0, sy = Math.abs(fy) > l * .4 ? Math.sign(fy) : 0, tx = b.x + sx, ty = b.y + sy; if (tx < 5 || ty < 5 || tx > W - 6 || ty > H - 6) return; const here = ground(b, b.x, b.y);
    if (ground(b, tx + sx * 2, ty + sy * 2) - here > .09 || land.lock[(ty + sy * 3) * W + tx + sx * 3]) return; set(b, -1); b.x = tx; b.y = ty; b.dx = sx; b.dy = sy; b.rolled++; set(b, 1); s.version++;
  };

  // ---------- 붓 ----------
  /** 한 자리를 살짝 파거나 쌓는다. 파낸 만큼만 쌓을 수 있다 */
  const stamp = (cx, cy, force) => {
    const ax = Math.round(cx), ay = Math.round(cy); let sum = 0; const hit = [];
    for (const [ox, oy] of STAMP) { const x = ax + ox, y = ay + oy; if (x < 0 || y < 0 || x >= W || y >= H) continue; const u = (x - cx) / BRUSH, v = (y - cy) / BRUSH, r = u * u + v * v; if (r >= 1) continue; const i = y * W + x; if (land.lock[i] || under[i] || s.ice[i] > 0) continue;
      const k = (1 - r) * (1 - r) * force; let a = tool === "dig" ? Math.min(k, h[i] - land.floor[i]) : Math.min(k, 3.9 - h[i]); if (a > 0) { hit.push(i, a); sum += a; } }
    if (!sum) return 0; let share = 1; if (tool === "pile") { const have = s.bag / (L * L); if (have <= 1e-5) return 0; share = Math.min(1, have / sum); }
    let real = 0; for (let j = 0; j < hit.length; j += 2) { const i = hit[j], old = h[i], a = hit[j + 1] * share, low = Math.max(0, -mine[i]); h[i] = tool === "dig" ? old - a : old + a; real += Math.abs(h[i] - old); mine[i] += h[i] - old; s.moved += (Math.max(0, -mine[i]) - low) * L * L; }
    s.bag += (tool === "dig" ? real : -real) * L * L; if (s.bag < 1e-9) s.bag = 0; s.version++; return real * L * L;
  };
  s.begin = (kind, x, y) => { if (s.state !== "play") return 0; s.keep(); tool = kind; px = x; py = y; still = 0; s.log.push([s.step, kind, x, y]); return stamp(x, y, BITE * .5); };
  /** 붓을 옮긴다. 빠르기와 상관없이 그은 길이만큼만 판다 */
  s.drag = (x, y) => { if (!tool || s.state !== "play") return 0; s.log.push([s.step, "to", x, y]); const dx = x - px, dy = y - py, far = Math.sqrt(dx * dx + dy * dy); let left = far, sum = 0; while (left >= 1) { px += dx / far; py += dy / far; left--; sum += stamp(px, py, BITE * .94 / BRUSH); } if (far >= 1) still = 0; return sum; };
  /** 누른 채 가만히 있으면 그 자리를 더 판다 */
  s.rest = () => { if (!tool || s.state !== "play") return 0; if (++still < 24 || still % 6) return 0; s.log.push([s.step, "rest"]); return stamp(px, py, .018); };
  s.end = () => { tool = null; };
  s.toggle = (n) => { const g = s.gates[n]; if (!g || g.by !== undefined || s.state !== "play") return; s.keep(); s.log.push([s.step, "gate", n]); g.open = !g.open; };
  s.mine = mine; Object.defineProperty(s, "tool", { get: () => tool });

  // ---------- 되돌리기 ----------
  const F = ["h", "d", "qx", "qy", "m", "fall"], C = ["given", "drunk", "gone", "muddy", "silt", "lost", "brought"], S = ["step", "bag", "moved", "state", "hold", "raining"];
  s.save = () => { const o = { ice: s.ice.slice(), mine: mine.slice(), beat: flow.beat(), log: s.log.length }; for (const k of F) o[k] = flow[k].slice(); for (const k of C) o[k] = flow[k]; for (const k of S) o[k] = s[k]; o.goals = s.goals.map((g) => ({ p: g.p, raw: g.raw, clean: g.clean, ok: g.ok })); o.homes = s.homes.map((q) => q.damp); o.boulders = s.boulders.map((b) => ({ ...b })); o.gates = s.gates.map((g) => [g.open, g.now]); return o; };
  s.load = (o) => { tool = null; for (const b of s.boulders) set(b, -1); s.boulders.forEach((b, i) => Object.assign(b, o.boulders[i])); for (const b of s.boulders) set(b, 1); s.ice.set(o.ice); for (let i = 0; i < N; i++) flow.soft[i] = under[i] ? 0 : land.ice[i] > 0 && !s.ice[i] && !land.lock[i] ? 1 : land.soft[i]; mine.set(o.mine); flow.beat(o.beat); s.log.length = o.log; for (const k of F) flow[k].set(o[k]); for (const k of C) flow[k] = o[k]; for (const k of S) s[k] = o[k]; s.goals.forEach((g, i) => Object.assign(g, o.goals[i])); s.homes.forEach((q, i) => { q.damp = o.homes[i]; }); s.gates.forEach((g, i) => { [g.open, g.now] = o.gates[i]; }); s.version++; };
  s.keep = () => { past.push(s.save()); if (past.length > 40) past.shift(); };
  s.undo = () => { const o = past.pop(); if (!o) return false; s.load(o); return true; };
  Object.defineProperty(s, "canUndo", { get: () => past.length > 0 });

  // ---------- 한 걸음 (1/60초) ----------
  s.tick = () => {
    if (s.state !== "play" && s.state !== "won") return; s.step++;
    for (const g of s.gates) { if (g.by !== undefined) { const o = s.goals[g.by]; g.open = o.p >= 1 || (g.open && o.p > .6); } const to = g.open ? 0 : 1; if (g.now === to) continue; g.now = to > g.now ? Math.min(1, g.now + .04) : Math.max(0, g.now - .04); const z = g.low + (g.high - g.low) * g.now; for (const i of g.cells) h[i] = z; s.version++; }
    for (const q of def.springs ?? []) { const v = q.rate * DT / 5, i = q.y * W + q.x; for (const j of [i, i - 1, i + 1, i - W, i + W]) flow.pour(j, v, q.mud ?? 0); }
    if (def.rain) { const r = def.rain, at = (Math.max(0, s.step) * DT) % (r.on + r.off); s.raining = s.step >= 0 && at >= r.off; if (s.raining) { const v = r.rate * DT; let n = 0; for (let i = 0; i < N; i++) if (land.kind[i] !== YARD) { d[i] += v; n++; } flow.given += v * n * L * L; } }
    flow.step();
    if (s.step % 6 === 0) { melt(); for (const b of s.boulders) roll(b); judge(); }
  };
  const melt = () => { let any = false; const { ice } = s; for (let i = 0; i < N; i++) { if (ice[i] <= 0) continue; const x = i % W; if (d[i] > .02 || (x > 3 && (d[i - 1] > .03 || d[i - 4] > .03)) || (x < W - 4 && (d[i + 1] > .03 || d[i + 4] > .03)) || (i >= W * 4 && (d[i - W] > .03 || d[i - W * 4] > .03)) || (i < N - W * 4 && (d[i + W] > .03 || d[i + W * 4] > .03))) { ice[i] = Math.max(0, ice[i] - .045); if (!ice[i]) flow.soft[i] = land.lock[i] ? 0 : 1; any = true; } } if (any) s.version++; };
  const judge = () => {
    let all = s.goals.length > 0;
    for (const g of s.goals) {
      if (g.t === "bridge") { let v = 0, n = 0; for (const i of g.cells) if (d[i] > .01) { v += h[i] + d[i]; n++; } g.raw += ((n > 3 ? v / n - g.deck : -1) - g.raw) * .15; g.p = g.raw < 0 ? 1 : 0; }
      else if (g.t === "mill") { let q = 0; const [ux, uy] = g.dir, f = ux ? qx : qy; for (const i of g.cells) q += f[i] * (ux + uy); q = Math.max(0, q) * L; g.raw += (q - g.raw) * .12; g.p = Math.min(1, g.raw / g.need); }
      else { let v = 0, wet = 0, dirt = 0; for (const i of g.cells) { v += Math.min(d[i], g.need); wet += d[i]; dirt += m[i]; } g.p = Math.min(1, v / g.need / g.cells.length / .85); g.clean = wet > .5 ? 1 - Math.min(1, dirt / wet / .22) : 1; if (g.clear) g.p *= Math.min(1, g.clean / .45); }
      g.ok = g.p >= .999; if (!g.ok) all = false;
    }
    if (s.step >= 0) for (const o of s.homes) { let wet = 0; for (const i of o.cells) if (d[i] > .022) wet++; const on = wet > o.cells.length * .06; o.damp = Math.min(1, Math.max(0, o.damp + (on ? .035 : -.02))); if (o.damp >= 1 && !def.free && s.state === "play") { s.state = "lost"; tool = null; } }
    if (s.state !== "play") return; s.hold = all && !def.free && s.step >= 0 ? s.hold + 6 : 0; if (s.hold >= HOLD) { s.state = "won"; tool = null; }
  };
  s.spades = () => Math.round(s.moved / SPADE);
  s.step = -(def.warm ?? 0) * 60; // 물이 자리를 잡는 동안은 음수
  return s;
}

/** 풀이(붓질 기록)를 그대로 되풀이한다. [때(초), 도구, [x, y], [x, y]...] 또는 [때, "gate", 번호] */
export function replay(def, moves = [], seconds, { slip = 0, rnd = () => .5, each } = {}) {
  const s = makeGame(def), wait = moves.map(([t, ...a]) => [Math.round(t * 60), a]); const j = () => (rnd() - .5) * 2 * slip;
  while (s.step < seconds * 60 && s.state === "play") {
    while (wait.length && wait[0][0] <= s.step) { const [, [tool, ...P]] = wait.shift(); if (tool === "gate") { s.toggle(P[0]); continue; } const a = j(), b = j(); s.begin(tool, P[0][0] + a, P[0][1] + b); for (const p of P.slice(1)) s.drag(p[0] + a, p[1] + b); s.end(); }
    s.tick(); each?.(s);
  }
  return s;
}

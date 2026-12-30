// 땅을 빚는다. 판의 설명을 받아 높이밭과 못 파는 곳, 흙의 종류를 만든다. 정수 해시만 써서 늘 같은 땅이 나온다
import { W, H, N } from "./flow.js";
export const SOIL = 0, ROCK = 1, SAND = 2, FIELD = 3, YARD = 4, STONE = 5, POND = 6;

const hash = (x, y, s) => { let a = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177) | 0; a = Math.imul(a ^ (a >>> 13), 1103515245); a = Math.imul(a ^ (a >>> 15), 1911520717); return ((a ^ (a >>> 16)) >>> 0) / 4294967296; };
export const random = (s) => { let i = 0; return () => hash(i++, 77, s); };
export const noise = (x, y, s = 0) => { const X = Math.floor(x), Y = Math.floor(y); let a = x - X, b = y - Y; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const p = hash(X, Y, s), q = hash(X + 1, Y, s), u = hash(X, Y + 1, s), v = hash(X + 1, Y + 1, s); return p + (q - p) * a + (u + (v - u) * a - p - (q - p) * a) * b; };
const soft = (a, b, x) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }, bell = (r) => { const k = 1 - r * r; return r < 1 ? k * k : 0; };
/** 꺾은선까지의 거리와, 선을 따라 얼마나 왔는지(0에서 1) */
const near = (P, x, y) => { let best = 1e9, at = 0; if (P.length === 1) return [Math.sqrt((x - P[0][0]) ** 2 + (y - P[0][1]) ** 2), 0]; for (let i = 0; i < P.length - 1; i++) { const [ax, ay] = P[i], bx = P[i + 1][0] - ax, by = P[i + 1][1] - ay; let t = ((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by || 1); t = t < 0 ? 0 : t > 1 ? 1 : t; const u = x - ax - bx * t, v = y - ay - by * t, d = Math.sqrt(u * u + v * v); if (d < best) { best = d; at = (i + t) / (P.length - 1); } } return [best, at]; };
/** 모서리가 둥근 네모. 안쪽은 음수, 바깥은 칸 단위 거리 */
export const oval = (o, x, y, seed = 0) => { const u = (x - o.x) / o.rx, v = (y - o.y) / o.ry, k = u * u, l = v * v; return (Math.sqrt(Math.sqrt(k * k + l * l)) - 1) * Math.min(o.rx, o.ry) + (noise(x * .13, y * .13, seed + 9) - .5) * (o.wave ?? 2.4); };

export function build(def) {
  const seed = def.seed ?? 1, h = new Float32Array(N), floor = new Float32Array(N), lock = new Uint8Array(N), kind = new Uint8Array(N), soak = new Float32Array(N).fill(def.soak ?? .001), ice = new Float32Array(N);
  const [back, front, side = 0] = def.base ?? [2.1, .9]; const each = (fn) => { for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) fn(i, x, y); };
  const rough = def.rough ?? 1; each((i, x, y) => { h[i] = back + (front - back) * y / (H - 1) + side * (x / (W - 1) - .5) + rough * ((noise(x * .035, y * .035, seed) - .5) * .3 + (noise(x * .1, y * .1, seed + 1) - .5) * .07); });
  const F = {
    ridge: (P, high, wide) => each((i, x, y) => { const [d] = near(P, x, y); if (d < wide) h[i] += high * bell(d / wide); }),
    valley: (P, deep, wide) => each((i, x, y) => { const [d] = near(P, x, y); if (d < wide) h[i] -= deep * bell(d / wide); }),
    /** 위가 평평한 못. 물이 고이는 자리 */
    basin: (x0, y0, rx, ry, z, edge = 7) => each((i, x, y) => { const d = oval({ x: x0, y: y0, rx, ry }, x, y, seed); if (d < edge) h[i] = Math.min(h[i], z + (h[i] - z) * soft(-2, edge, d)); }),
    /** 벽으로 쓰는 등성이. 꼭대기 높이가 고르다 */
    wall: (P, z, wide) => each((i, x, y) => { const [d] = near(P, x, y); if (d < wide) h[i] = Math.max(h[i], z - (z - h[i]) * soft(wide * .35, wide, d)); }),
    /** 바닥 높이가 정해진 골. 처음 높이에서 끝 높이로 고르게 내려간다 */
    ditch: (P, from, to, wide) => each((i, x, y) => { const [d, t] = near(P, x, y); if (d < wide) { const z = from + (to - from) * t, k = bell(d / wide), q = k > .56 ? 1 : k / .56; h[i] = Math.min(h[i], z + (h[i] - z) * (1 - q)); } }),
    hill: (x0, y0, r, high) => each((i, x, y) => { const d = Math.sqrt((x - x0) ** 2 + (y - y0) ** 2); if (d < r) h[i] += high * bell(d / r); }),
    flat: (x0, y0, rx, ry, z, edge = 10) => each((i, x, y) => { const d = oval({ x: x0, y: y0, rx, ry }, x, y, seed); if (d < edge) h[i] += (z - h[i]) * (1 - soft(0, edge, d)); }),
    /** 한쪽이 뚝 떨어지는 벼랑. 선의 앞쪽(y가 큰 쪽)을 낮춘다 */
    cliff: (P, drop, edge = 3) => each((i, x, y) => { let k = 0; for (; k < P.length - 2 && x > P[k + 1][0]; k++); const [ax, ay] = P[k], [bx, by] = P[k + 1]; let t = (x - ax) / (bx - ax); t = t < 0 ? 0 : t > 1 ? 1 : t; const line = ay + (by - ay) * t + (noise(x * .15, 3, seed + 4) - .5) * 5; h[i] -= drop * soft(line - edge, line + edge, y); }),
    rock: (P, high, wide) => each((i, x, y) => { const [d] = near(P, x, y), r = d + (noise(x * .22, y * .22, seed + 6) - .5) * 3; if (r < wide) { h[i] += high * soft(wide, wide * .35, r) * (.86 + noise(x * .3, y * .3, seed + 7) * .28); kind[i] = ROCK; } }),
    sand: (x0, y0, rx, ry, drink = .02) => each((i, x, y) => { if (oval({ x: x0, y: y0, rx, ry, wave: 7 }, x, y, seed) < 0) { kind[i] = SAND; soak[i] = drink; } }),
    ice: (x0, y0, rx, ry) => each((i, x, y) => { if (oval({ x: x0, y: y0, rx, ry, wave: 5 }, x, y, seed) < 0) ice[i] = 1; }),
  };
  for (const [op, ...a] of def.land ?? []) F[op](...a);

  const cells = (o, grow = 0) => { const list = []; each((i, x, y) => { if (oval(o, x, y, seed) < grow) list.push(i); }); return list; };
  const goals = [];
  for (const g of def.goals ?? []) {
    if (g.t === "paddy") {
      const z = g.z, bund = g.bund ?? .13; each((i, x, y) => { const d = oval(g, x, y, seed); if (d >= 9) return; const rim = z + bund; if (d < 0) { h[i] = z; lock[i] = 1; kind[i] = FIELD; soak[i] = g.drink ?? .0012; } else if (d < 2.6) h[i] = z + bund * soft(0, 1, d); else { const t = soft(2.6, 9, d); h[i] = rim + (h[i] - rim) * t; } });
      goals.push({ ...g, need: g.need ?? .05, cells: cells(g) });
    } else if (g.t === "pond") {
      const z = g.z, deep = g.deep ?? .3; each((i, x, y) => { const d = oval(g, x, y, seed), R = Math.min(g.rx, g.ry); if (d < 0) { const k = Math.min(1, -d / R * 1.8); h[i] = z - deep * k * (2 - k); lock[i] = 1; kind[i] = POND; soak[i] = g.drink ?? 0; } else if (d < 9) { const t = soft(0, 9, d); h[i] = z + (h[i] - z) * t; } });
      goals.push({ ...g, need: g.need ?? .8, cells: cells(g, -1) });
    } else if (g.t === "well") { // 우물: 물이 늘 새어 나가므로 끊기면 마른다
      const list = []; const z = g.z ?? h[g.y * W + g.x]; each((i, x, y) => { const d = Math.sqrt((x - g.x) ** 2 + (y - g.y) ** 2); if (d > 9) return; if (d < 3.2) { h[i] = z - .16; lock[i] = 1; kind[i] = STONE; soak[i] = g.drink ?? .014; list.push(i); } else if (d < 4.6) { h[i] = z; lock[i] = 1; kind[i] = STONE; } else h[i] = z + (h[i] - z) * soft(4.6, 9, d); });
      goals.push({ ...g, z, need: .13, cells: list });
    } else if (g.t === "bridge") { // 다리: 물이 이보다 깊으면 잠긴다
      const list = [], n = g.len ?? 9; each((i, x, y) => { const a = g.side ? y - g.y : x - g.x, b = g.side ? x - g.x : y - g.y; if (Math.abs(a) <= n * .4 && Math.abs(b) <= 2) list.push(i); }); goals.push({ ...g, len: n, deck: h[g.y * W + g.x] + (g.limit ?? .12), cells: list });
    } else { // 물레방아: 돌로 짠 물길. 물은 위쪽 어귀로 들어와 바퀴를 돌리고 아래로 나간다
      const len = g.len ?? 12, half = 3, cross = [], [ux, uy] = g.dir ?? [0, 1], z = g.z ?? h[(g.y - uy * (len + 3)) * W + g.x - ux * (len + 3)] - .07;
      each((i, x, y) => { const px = x - g.x, py = y - g.y, a = px * ux + py * uy, b = Math.abs(px * uy - py * ux); if (Math.abs(a) > len + 7 || b > half + 8) return; const over = Math.max(0, Math.abs(a) - len), bed = z - .012 * (a + len) - (a > -2 ? .05 : 0), out = Math.max(over, b - half - 2);
        if (out <= 0) { h[i] = b <= half ? bed : bed + .17; lock[i] = 1; kind[i] = STONE; soak[i] = 0; } else if (b <= half + 2) { const t = soft(0, 7, out), y0 = b <= half ? bed : bed + .06; h[i] = y0 + (h[i] - y0) * t; } else { const t = soft(0, 6, out); h[i] = bed + .1 + (h[i] - bed - .1) * t; } });
      for (let b = -half; b <= half; b++) cross.push((g.y - ux * b) * W + g.x + uy * b); goals.push({ ...g, z, dir: [ux, uy], len, half, need: g.need ?? .03, cells: cross });
    }
  }
  const homes = (def.homes ?? []).map((o) => {
    const r = o.r ?? 8, q = { x: o.x, y: o.y, rx: r, ry: r * .8, wave: 0 }; let z = o.z; if (z === undefined) z = h[o.y * W + o.x] + (o.up ?? 0); each((i, x, y) => { const d = oval(q, x, y, seed); if (d < 6) { h[i] += (z - h[i]) * (1 - soft(1, 6, d)); if (d < 1) { lock[i] = 1; kind[i] = YARD; } } }); return { ...o, r, z, cells: cells(q) };
  });
  const gates = (def.gates ?? []).map((g) => { const c = []; for (let b = -g.half; b <= g.half; b++) for (let a = 0; a < 2; a++) { const x = g.side ? g.x + a : g.x + b, y = g.side ? g.y + b : g.y + a, i = y * W + x; c.push(i); } const list = new Set(c); each((i, x, y) => { const a = g.side ? x - g.x : y - g.y, b = g.side ? y - g.y : x - g.x; if (a < -2 || a > 3 || Math.abs(b) > g.half + 3) return; if (list.has(i)) { h[i] = g.open ? g.low : g.high; } else h[i] = Math.abs(b) <= g.half ? g.low : Math.max(h[i], g.high + .04); lock[i] = 1; kind[i] = STONE; }); return { ...g, open: !!g.open, now: g.open ? 0 : 1, cells: c }; });
  each((i) => { if (h[i] < .3) h[i] = .3; floor[i] = kind[i] === ROCK || lock[i] ? h[i] : Math.max(.12, h[i] - (def.deep ?? .85)); });
  const tough = new Float32Array(N); each((i) => { tough[i] = lock[i] || kind[i] === ROCK || ice[i] > 0 ? 0 : kind[i] === SAND ? 2.4 : def.soft ?? 1; });
  return { h, floor, soft: tough, lock, kind, soak, ice, goals, homes, gates, seed };
}

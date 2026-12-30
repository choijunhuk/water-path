// 판 하나의 풍경을 차린다: 집, 방앗간, 나무, 돌을 놓고, 물과 땅이 바뀌면 따라 움직인다
import { THREE, rng, wx, wz, W, H, N, L, mix, clamp, smooth, col } from "./gfx.js";
import * as P from "./props.js";
import { ROCK } from "./land.js";

export function makeScenery(scene, small) {
  const mat = P.propMaterial(), leaf = P.propMaterial(THREE.DoubleSide), live = [], cache = {}, geo = (k, f) => (cache[k] ??= f()); let S = null, trees = [], stones = [], wheels = [], boards = [], birds = [], folk = [], balls = [];
  const put = (g, x, y, z, turn = 0, s = 1, m = mat) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = turn; o.scale.setScalar(s); o.castShadow = o.receiveShadow = true; scene.add(o); live.push(o); return o; };
  const many = (g, m, list, shadow) => { const o = P.scatter(scene, g, m, list, shadow); live.push(o); return o; };
  return {
    get wheels() { return wheels; }, get balls() { return balls; },
    dress(s) {
      for (const o of live) { scene.remove(o); o.dispose?.(); } live.length = 0; trees = []; stones = []; wheels = []; boards = []; birds = []; folk = []; S = s;
      const { def, land } = s, h = s.flow.h, r = rng(land.seed * 131 + 7), Y = (x, y) => h[clamp(Math.round(y), 0, H - 1) * W + clamp(Math.round(x), 0, W - 1)], busy = [];
      for (const g of s.goals) busy.push([g.x, g.y, (g.rx ?? 9) + 5, (g.ry ?? 16) + 5]); for (const o of s.homes) busy.push([o.x, o.y, o.r + 7, o.r + 5]); for (const q of def.springs ?? []) busy.push([q.x, q.y, 11, 9]); for (const b of s.boulders) busy.push([b.x, b.y, 8, 8]); for (const g of s.gates) busy.push([g.x, g.y, g.half + 6, 9]); for (const c of def.clear ?? []) busy.push(c);
      const path = (def.solve ?? []).flatMap(([, k, ...p]) => (k === "gate" ? [] : p)), free = (x, y, pad = 0) => busy.every(([a, b, u, v]) => Math.abs(x - a) > u + pad || Math.abs(y - b) > v + pad) && path.every(([a, b]) => Math.hypot(x - a, y - b) > 9 + pad) && land.kind[Math.round(y) * W + Math.round(x)] < 1 && s.flow.d[Math.round(y) * W + Math.round(x)] < .004;
      // 나무는 무리 지어 선다. 무리마다 주된 나무가 다르고, 가운데가 크고 가장자리가 작다
      const KIND = [["pine0", () => P.pineGeometry(1)], ["pine1", () => P.pineGeometry(2)], ["pine2", () => P.pineGeometry(5)], ["fir", () => P.firGeometry(1)], ["oak0", () => P.oakGeometry(1)], ["oak1", () => P.oakGeometry(4)], ["snag", P.snagGeometry]], T = KIND.map(() => []), all = [], want = (def.trees ?? 38) * (small ? .5 : 1), MIX = [[0, 1, 0, 2, 1], [2, 0, 1, 2, 5], [3, 3, 3, 0, 3], [4, 5, 4, 4, 5], [3, 3, 1, 3, 6]];
      for (let c = 0; c < 60 && all.length < want; c++) { const side = r(), gx = side < .55 ? 6 + r() * (W - 12) : side < .78 ? 5 + r() * 16 : W - 21 + r() * 16, gy = side < .55 ? 4 + r() * 26 : 12 + r() * (H - 36), m = MIX[Math.floor(r() * MIX.length)], n = 2 + Math.floor(r() * 6);
        for (let q = 0; q < n && all.length < want; q++) { const a = r() * 6.28, d = q ? 5 + r() * 9 : 0, x = gx + Math.cos(a) * d, y = gy + Math.sin(a) * d * .8; if (x < 3 || y < 2 || x > W - 4 || y > H - 5 || !free(x, y) || all.some((o) => Math.hypot(o.x - x, o.y - y) < 4.6)) continue; const kind = m[Math.floor(r() * m.length)], o = { x, y, s: (1.18 - d * .034 + r() * .28) * (kind === 3 ? 1.05 : kind > 3 ? 1.12 : 1), turn: r() * 6.28 }; all.push(o); T[kind].push(o); } }
      trees = T.map((l, i) => many(geo(...KIND[i]), leaf, l));
      const B = [[], []]; for (let k = 0; k < 400 && B[0].length + B[1].length < (small ? 16 : 30); k++) { const x = 3 + r() * (W - 6), y = 3 + r() * (H - 6); if (free(x, y, -2)) B[k % 2].push({ x, y, s: .7 + r() * .7, turn: r() * 6.28 }); } trees.push(...B.map((l, i) => many(geo("bush" + i, () => P.bushGeometry(i + 1)), leaf, l, !small))); trees.slice(-2).forEach((m) => { m.userData.low = true; });
      const K = [[], []]; for (let k = 0; k < 500 && K[0].length + K[1].length < (small ? 18 : 36); k++) { const x = 2 + r() * (W - 4), y = 2 + r() * (H - 4); if (!free(x, y, -3)) continue; const z = .03 + r() ** 3 * .17; K[k % 2].push({ x, y, s: [z * (1 + r() * .5), z, z], turn: r() * 6.28, up: z * .1 }); }
      const crag = []; for (let i = 0; i < N; i++) if (land.kind[i] === ROCK) crag.push(i); for (let k = 0; k < crag.length / 26; k++) { const i = crag[Math.floor(r() * crag.length)], z = .09 + r() * .2; K[k % 2].push({ x: i % W, y: (i / W) | 0, s: [z * (1 + r() * .4), z * (.8 + r() * .6), z], turn: r() * 6.28, up: 0 }); }
      for (const q of def.springs ?? []) for (let k = 0; k < 11; k++) { const a = k / 11 * 6.283 + r() * .3; if (Math.sin(a) > .55) continue; const z = .13 + r() * .13; K[k % 2].push({ x: clamp(q.x + Math.cos(a) * 5.5, 1, W - 2), y: clamp(q.y + Math.sin(a) * 4.4, 1, H - 2), s: [z * 1.2, z, z], turn: r() * 6.28, up: .02 }); }
      stones = K.map((l, i) => many(geo("rock" + i, () => P.rockGeometry(i + 2, small || i)), mat, l));
      s.homes.forEach((o, i) => { const t = o.turn ?? (r() - .5) * .5; o.mesh = put(geo("house" + i % 2, () => P.houseGeometry(i % 2 + 1)), wx(o.x), o.z - .01, wz(o.y), t, o.r / 8); const j = o.x > W / 2 ? 1 : -1; const jx = o.x + j * (o.r + 3.5), jy = o.y + 2; if (jx > 3 && jx < W - 3) put(geo("jars", P.jarsGeometry), wx(jx), Y(jx, jy), wz(jy), r() * 3, .85); });
      s.goals.forEach((g, i) => {
        if (g.t === "mill") { const R = .6, bed = land.h[g.y * W + g.x], turn = g.dir[0] ? (g.dir[0] > 0 ? Math.PI / 2 : -Math.PI / 2) : g.dir[1] > 0 ? 0 : Math.PI; const base = put(geo("mill", P.millGeometry), wx(g.x), bed + .02, wz(g.y), turn); if (g.left) base.scale.x = 1; const w = put(geo("wheel", P.wheelGeometry), wx(g.x), bed + .02 + R, wz(g.y), turn); w.rotation.order = "YXZ"; wheels.push({ g, w, a: 0, v: 0 }); }
        if (g.t === "well") put(geo("well", P.wellGeometry), wx(g.x), g.z - .02, wz(g.y), .3);
        if (g.t === "bridge") put(geo("bridge" + g.len, () => P.bridgeGeometry((g.len + 5) * L)), wx(g.x), g.deck - .3, wz(g.y), g.side ? Math.PI / 2 : 0);
        if (g.t === "paddy") { const x = g.x + g.rx * .45, y = g.y - g.ry * .2; if (i % 2 === 0) put(geo("scare", P.scarecrowGeometry), wx(x), g.z - .02, wz(y), -.3 + r() * .6, 1.05); }
      });
      (def.props ?? []).forEach(([kind, x, y, turn = 0, s0 = 1]) => { if (kind === "bridge") put(geo("bridge", P.bridgeGeometry), wx(x), Y(x, y) - .02, wz(y), turn, s0); if (kind === "cairn") put(geo("cairn", P.cairnGeometry), wx(x), Y(x, y) - .02, wz(y), turn, s0 * 1.2); if (kind === "farmer") folk.push(put(geo("farmer", P.farmerGeometry), wx(x), Y(x, y), wz(y), turn, s0 * 1.15)); if (kind === "fence") put(geo("fence" + s0, () => P.fenceGeometry(s0)), wx(x), Y(x, y), wz(y), turn, 1); });
      s.gates.forEach((g) => { const t = g.side ? Math.PI / 2 : 0, x = wx(g.x) + (g.side ? L / 2 : 0), z = wz(g.y) + (g.side ? 0 : L / 2); put(geo("gate" + g.half, () => P.gateGeometry(g.half)), x, g.high - .18, z, t); boards.push({ g, o: put(geo("board" + g.half, () => P.boardGeometry(g.half)), x, g.high, z, t) }); });
      balls = s.boulders.map((b) => { const o = put(geo("ball", () => P.rockGeometry(7)), 0, 0, 0, 0, b.r * L * 1.06); o.userData = { b, x: b.x, y: b.y }; return o; }); this.settle();
    },
    /** 땅이 바뀌면 나무와 돌도 땅을 따라 앉는다 */
    settle() { for (const m of [...trees, ...stones]) P.settle(m, S.flow.h, m.userData.low ? S.flow.d : null); },
    /** 나무는 물이 가까우면 푸르러진다 */
    revive(life, all) { for (const m of trees) { m.userData.list.forEach((o, i) => { const k = clamp(Math.max(life[Math.round(o.y) * W + Math.round(o.x)], all)); m.setColorAt(i, col.setRGB(mix(1.12, 1, k), mix(.92, 1.08, k), mix(.66, 1, k))); }); if (m.instanceColor) m.instanceColor.needsUpdate = true; } },
    run(dt) { let moved = false; for (const o of balls) { const { b } = o.userData, k = Math.min(1, dt * 9), px = o.userData.x, py = o.userData.y; o.userData.x += (b.x - px) * k; o.userData.y += (b.y - py) * k; const dx = (o.userData.x - px) * L, dy = (o.userData.y - py) * L, y = S.flow.h[b.y * W + b.x] - b.high * .42; o.position.set(wx(o.userData.x), o.position.y ? o.position.y + (y - o.position.y) * k : y, wz(o.userData.y)); const d = Math.hypot(dx, dy); if (d > 1e-4) { o.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(dy / d, 0, -dx / d), d / (b.r * L))); moved = true; } } for (const o of wheels) { const v = Math.min(3.2, o.g.raw * 26); o.v += (v - o.v) * Math.min(1, dt * 2); if (o.v > .01) { o.a -= o.v * dt; o.w.rotation.x = -o.a; moved = true; } } for (const { g, o } of boards) { const y = g.high - .2 + (1 - g.now) * .42; if (Math.abs(o.position.y - y) > .001) { o.position.y = y; moved = true; } } return moved; },
    folk: () => folk, birds: () => birds,
  };
}

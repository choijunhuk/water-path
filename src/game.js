// 판의 흐름: 규칙을 돌리고, 결과를 화면과 소리로 보여 준다
import { THREE, wx, wz, W, H, N, L, clamp, mix } from "./gfx.js";
import { makeGame, BRUSH } from "./rules.js";
import { build, ROCK, SAND, FIELD, YARD, STONE, POND } from "./land.js";
import { LEVELS, WILD } from "./levels.js";
import { makeUniforms, makeMisty } from "./uniforms.js";
import { makeAround } from "./around.js";
import { makeFolk } from "./folk.js";
import { guess, smoothRoute } from "./path.js";
import { makeGround } from "./ground.js";
import { makeStage } from "./stage.js";
import { makePlants } from "./plants.js";
import { makeScenery } from "./scenery.js";
import { makeFx } from "./fx.js";
import { makeInput } from "./input.js";
import { kit, el, ICON, touch } from "./kit.js";
import { bird } from "./music.js";

export async function start(root) {
  let trail = null; // 길잡이 선
  const k = kit(root), u = makeUniforms(), small = Math.min(innerWidth, innerHeight) < 560 && !/[?&]q=high/.test(location.search), stage = makeStage(k.board, u, { small }), misty = makeMisty(u), ground = makeGround(stage.scene, u, misty), around = makeAround(stage.scene, u, ground.soil, misty, small), folk = makeFolk(stage.scene, u), plants = makePlants(stage.scene, u, small), scenery = makeScenery(stage.scene, small), fx = makeFx(stage.scene, u);
  const canvas = stage.r.domElement; canvas.setAttribute("aria-label", "산골 땅. 화살표로 붓을 옮기고 스페이스로 팝니다"); canvas.setAttribute("role", "application");
  const saved = k.read("save") ?? {}, best = saved.best && typeof saved.best === "object" ? saved.best : {}; let s = null, def = null, at = 0, tool = "dig", fast = false, marks = [], t = 0, warm = 0, hour = 0, wantHour = 0, revive = 0, touched = false, idle = 0, heard = 0, digs = 0, budget = 6, stepMs = 1, dirty = true, birdAt = 2, scan = 0, energy = 0, drop = 0, told = "";
  const save = () => k.write("save", { best, at: def.id }), done = (d) => best[d.id] !== undefined, open = (i) => i <= LEVELS.filter(done).length + 1 || done(LEVELS[i]);

  // ---------- 단추 ----------
  const bDig = k.button(".tools", "tool", "dig", "파기", () => pick("dig"), "파기"), bPile = k.button(".tools", "tool", "pile", "쌓기", () => pick("pile"), "쌓기"), gap = el("i", "gap", k.q(".tools")), bUndo = k.button(".tools", "small", "undo", "되돌리기 (Z)", () => api.undo()), bAgain = k.button(".tools", "small", "again", "처음부터 (R)", () => api.again()), bFast = k.button(".tools", "small", "fast", "4배속 (F)", () => api.fast());
  const bMute = k.button(".corner", "small", k.sound.set.mute ? "off" : "on", "소리", () => { k.sound.change("mute", !k.sound.set.mute); paintMute(); }), bMenu = k.button(".corner", "small", "menu", "메뉴 (Esc)", () => menu()), bagText = el("em", "", bPile, "0"), bGo = el("button", "enter", k.q(".hud")); bGo.type = "button"; bGo.onclick = () => { const n = LEVELS.findIndex((d) => !done(d)); load(n < 0 ? 0 : n); k.focus(); };
  const paintMute = () => { bMute.innerHTML = k.sound.set.mute ? ICON.off : ICON.on; bMute.setAttribute("aria-label", k.sound.set.mute ? "소리 켜기" : "소리 끄기"); }, pick = (v) => { tool = v; bDig.setAttribute("aria-pressed", v === "dig"); bPile.setAttribute("aria-pressed", v === "pile"); }; pick("dig"); paintMute(); bFast.setAttribute("aria-pressed", "false");
  const chime = (list, gapT = .11, vol = .12) => k.sound.fx((v, a, to) => list.forEach((f, i) => { v.pluck(f, a + i * gapT, vol, 1.3, 2200, to); v.bell(f * 2, a + i * gapT, vol * .18, 1.2, to); }));

  // ---------- 손 ----------
  const api = {
    height: (x, y) => s.flow.h[y * W + x],
    begin(kind, x, y) { if (s.state !== "play") return; const g = gateNear(x, y, 5); if (g >= 0) { api.gate(g); return; } touched = true; idle = 0; showTrail(null); if (!k.q(".title").hidden) { k.q(".title").hidden = true; k.q(".name").hidden = false; } const v = s.begin(kind ?? tool, x, y); stroke = [[x, y]]; dug = (kind ?? tool) === "dig"; routeFor = 3; work(v, x, y); if ((kind ?? tool) === "pile" && s.bag <= 1e-6) { bPile.classList.remove("shake"); void bPile.offsetWidth; bPile.classList.add("shake"); k.tip("파낸 흙이 있어야 쌓을 수 있습니다", 2200); } },
    drag(x, y) { const l = stroke.at(-1); if (!l || Math.hypot(l[0] - x, l[1] - y) > 1.5) stroke.push([x, y]); routeFor = 3; work(s.drag(x, y), x, y); }, rest() { work(s.rest(), input.at.x, input.at.y); }, end() { s.end(); rush = 1; if (touch && k.root.clientWidth < 640 && !k.read("pinch")) { k.write("pinch", 1); k.tip("두 손가락으로 벌리면 가까이 봅니다", 4500); } }, cancel() { s.undo(); dirty = true; },
    undo() { if (s.undo()) { dirty = true; hush(); k.sound.fx((v, a, to) => v.whoosh(a, .05, 900, 300, .16, 1, to)); } }, again() { load(at, false); }, fast() { fast = !fast; bFast.setAttribute("aria-pressed", fast); }, swap() { pick(tool === "dig" ? "pile" : "dig"); }, menu() { menu(); },
    nearGate(p) { const g = gateNear(p.x, p.y, 40); if (g >= 0) api.gate(g); }, gate(n) { s.toggle(n); touched = true; k.sound.fx((v, a, to) => { v.wood(190, a, .16, to); v.whoosh(a + .03, .07, 300, 900, .4, 1, to); }); },
  };
  const gateNear = (x, y, r) => { let b = -1, best = r; s.gates.forEach((g, i) => { if (g.by !== undefined) return; const q = Math.hypot(g.x - x, g.y - y) - g.half; if (q < best) { best = q; b = i; } }); return b; };
  const work = (v, x, y) => { if (!v) return; dirty = true; digs += v; fx.soil(x, y, s.flow.h[Math.round(y) * W + Math.round(x)], v, s.tool === "pile"); if (t - heard > .1) { heard = t; const w = clamp(digs * 60, .3, 1); digs = 0; k.sound.fx((q, a, to) => { s.tool === "pile" ? q.whoosh(a, .06 * w, 500, 180, .14, .7, to) : q.whoosh(a, .075 * w, 1500 + Math.random() * 700, 420, .11, .8, to); q.drum(70 + Math.random() * 20, a, .05 * w, .1, to); }); } };
  const input = makeInput(k, stage, api);

  // ---------- 물이 갈 길 ----------
  let stroke = [], dug = true, routeFor = 0, routeAt = 0, met = [], rush = 0;
  const aimed = new Uint8Array(N); function foresee() {
    const { h, d } = s.flow; aimed.fill(0); for (const g of s.goals) if (g.t !== "bridge") for (const i of g.cells) aimed[i] = 1; for (const o of s.homes) for (const i of o.cells) aimed[i] = 2;
    const { path, end } = guess(h, d, stroke, dug, (i) => aimed[i] > 0), dots = smoothRoute(path).map(([x, y]) => { const i = Math.round(y) * W + Math.round(x); return [x, y, h[i] + d[i]]; }); fx.route(dots.length > 1 ? dots : null, end >= 0 && aimed[end] === 2);
  }
  // ---------- 물이 처음 닿는 순간 ----------
  const pulse = (x, z) => u.uPulse.value.set(x, z, 0, k.calm ? .5 : 1), gush = (big) => k.sound.fx((v, a, to) => { v.drum(big ? 58 : 74, a, big ? .3 : .2, .5, to); v.whoosh(a, big ? .3 : .2, 420, 2600, .55, .7, to); v.whoosh(a + .12, big ? .22 : .13, 3200, 700, 1.1, .5, to); const S = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]; for (let i = 0; i < (big ? 10 : 6); i++) v.pluck(294 * 2 ** (S[i] / 12), a + .1 + i * .055, .085, 1.1, 2600, to); });
  function meet(g, i) { let c = g.cells[0], top = 0; for (const j of g.cells) if (s.flow.d[j] > top) { top = s.flow.d[j]; c = j; } const x = wx(c % W), z = wz((c / W) | 0), y = s.flow.h[c] + .08; pulse(x, z); fx.burst(x, y, z, 44, 1); gush(false); punch = 1; met[i].wet = true; }
  function settleGoal(g, i) { met[i].ok = true; const x = wx(g.x), z = wz(g.y), y = s.flow.h[Math.round(g.y) * W + Math.round(g.x)] + .1; pulse(x, z); fx.burst(x, y, z, 60, 1.3); gush(true); punch = 1; if (def.free && (g.t === "paddy" || g.t === "pond")) fx.perch({ x: x - g.rx * .05, y: g.z + .05, z: z + g.ry * .03 }); }
  let punch = 0;

  // ---------- 판 ----------
  function load(i, fresh = true) {
    at = i; def = i < 0 ? WILD : LEVELS[i]; s = makeGame(def); if (fresh) save(); warm = -s.step; hush(); showTrail(null); ground.dress(s); around.dress(s); folk.dress(s); met = s.goals.map(() => ({ wet: false, ok: false })); rush = 0; stroke = []; routeFor = 0; u.uPulse.value.w = 0; plants.plant(s); scenery.dress(s); fx.clear(); revive = 0; idle = 0; touched = false; told = ""; wantHour = def.hour ?? .2; if (fresh) { hour = wantHour; stage.view.zoom = 1; stage.view.panX = stage.view.panZ = 0; } stage.view.lift = 0; pick("dig"); if (fast) api.fast();
    k.q(".name").innerHTML = i < 0 ? `<b>${def.name}</b>` : `<small>${i + 1}</small><b>${def.name}</b>`; const fresher = i < 0 && !LEVELS.some(done); k.q(".name").hidden = fresher; k.q(".title").hidden = !fresher; bGo.hidden = i >= 0; bGo.textContent = LEVELS.some(done) ? "산골로 돌아가기" : "첫 산골로"; k.marks.innerHTML = "";
    marks = [...s.goals.map((g) => ({ g, kind: g.t, x: g.x, y: g.y, up: g.t === "mill" ? 2.15 : g.t === "well" ? 1.25 : g.t === "bridge" ? .75 : .75 })), ...s.homes.map((o) => ({ o, kind: "home", x: o.x, y: o.y, up: 1.35 })), ...s.gates.map((q, n) => ({ q, n, kind: "gate", x: q.x, y: q.y, up: 1.05 }))].map((m) => { const e = m.kind === "gate" && m.q.by === undefined ? el("button", "mark gate", k.marks, ICON.gate) : el("div", "mark hide " + m.kind, k.marks, `<svg class="ring" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19.5"/><circle class="v" cx="22" cy="22" r="19.5" pathLength="100"/></svg>${ICON[m.kind]}`); if (e.tagName === "BUTTON") { e.type = "button"; e.onclick = (ev) => { api.gate(m.n); if (ev.detail) k.focus(); }; } return { ...m, e, last: "" }; });
    if (def.say) k.tip(def.say, at < 2 && !done(def) ? 40000 : 9000); else k.tip(""); let top = 0; for (let x = 0; x < W; x += 4) top = Math.max(top, s.flow.h[x + W * 4]); stage.view.back = top + 1.15; dirty = true; layout(); canvas.setAttribute("aria-describedby", "");
  }
  const hush = () => { k.note(""); };
  const NAME = { paddy: "논", pond: "연못", mill: "물레방아", well: "우물", bridge: "다리", home: "집", gate: "수문" };
  function finish() {
    const n = s.spades(), old = best[def.id], better = old === undefined || n < old; if (better) best[def.id] = n; save(); wantHour = Math.min(1, (def.hour ?? .2) + .45); chime([392, 494, 587, 784, 988], .13); const g = s.goals.find((q) => q.t === "paddy" || q.t === "pond") ?? s.goals[0]; if (g?.rx) fx.perch({ x: wx(g.x - (g.rx ?? 6) * .1), y: (g.z ?? 1) + .05, z: wz(g.y - (g.ry ?? 6) * .15) });
    const last = at === LEVELS.length - 1; k.tip(""); setTimeout(() => { if (s.state !== "won") return; k.note(`<div><b>${def.done ?? "물이 다 닿았습니다"}</b><p>옮긴 흙 <strong>${n}</strong>삽${old === undefined ? "" : better && n < old ? `, 가장 적게 옮겼습니다` : `, 가장 적을 때 ${old}삽`}</p></div><button class="btn" data-a="next">${last ? "마을에서 놀기" : "다음 산골"}</button><button data-a="again">다시</button>`, { next: () => load(last ? -1 : at + 1), again: () => load(at, false) }); }, k.calm ? 100 : 1300);
  }
  function lost() { chime([330, 262, 196], .16, .09); k.note(`<div><b>집이 젖었습니다</b><p>방금 한 일을 되돌릴 수 있습니다</p></div><button class="btn" data-a="undo">되돌리기</button><button data-a="again">처음부터</button>`, { undo: () => { api.undo(); }, again: () => load(at, false) }); }

  // ---------- 창 ----------
  const thumb = (d) => { const c = document.createElement("canvas"), S = 2; c.width = W / S; c.height = H / S; const g = c.getContext("2d"), im = g.createImageData(c.width, c.height), b = build(d), h = b.h, tint = { 0: [186, 160, 112], [ROCK]: [150, 148, 144], [SAND]: [226, 204, 152], [FIELD]: [120, 158, 92], [YARD]: [196, 128, 78], [STONE]: [170, 168, 162], [POND]: [96, 160, 176] }; for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const i = y * S * W + x * S, z = clamp(1 + ((h[i] - h[Math.min(N - 1, i + 2)]) * -2.4 + (h[Math.max(0, i - W * 2)] - h[i]) * -1.8), .5, 1.4), o = (y * c.width + x) * 4, q = b.ice[i] > 0 ? [205, 226, 240] : tint[b.kind[i]]; for (let e = 0; e < 3; e++) im.data[o + e] = q[e] * z * (.8 + h[i] * .16); im.data[o + 3] = 255; } g.putImageData(im, 0, 0); g.fillStyle = "#4aa3c8"; for (const q of d.springs ?? []) { g.beginPath(); g.arc(q.x / S, q.y / S, 2.6, 0, 7); g.fill(); } return c; };
  function menu() {
    if (k.paused) return; const set = k.sound.set, row = (key, name) => `<label class="row"><span>${name}</span><input type="range" min="0" max="100" step="5" value="${Math.round(set[key] * 100)}" data-v="${key}"></label>`;
    const o = k.open(`<div class="sheet"><h2>메뉴</h2><div class="stack"><button class="btn" data-first data-a="back">계속하기</button><button data-a="list">산골 고르기</button><button data-a="wild">마을에서 놀기</button>${def.solve ? '<button data-a="hint">실마리 보기</button>' : ""}</div>${row("music", "음악")}${row("sfx", "물과 삽 소리")}<label class="row"><span>움직임 줄이기</span><input type="checkbox" ${k.calm ? "checked" : ""} data-calm></label><p class="keys"><kbd>스페이스</kbd> 파기 <kbd>X</kbd> 쌓기 <kbd>Z</kbd> 되돌리기 <kbd>R</kbd> 처음부터 <kbd>F</kbd> 빨리 <kbd>E</kbd> 수문</p><a href="https://github.com/choijunhuk/water-path">소스 코드</a></div>`);
    o.querySelectorAll("button").forEach((b) => { b.type = "button"; b.onclick = () => ({ back: () => k.close(), list, wild: () => { k.close(); load(-1); }, hint: () => { k.close(); showTrail(def.solve); setTimeout(() => showTrail(null), 9000); } })[b.dataset.a](); }); o.querySelectorAll("[data-v]").forEach((r) => { r.oninput = () => { k.sound.change(r.dataset.v, r.value / 100); if (set.mute) { k.sound.change("mute", false); paintMute(); } }; }); o.querySelector("[data-calm]").onchange = (e) => { k.calm = e.target.checked; k.write("calm", k.calm); u.uCalm.value = k.calm ? 1 : 0; };
  }
  function list() {
    const o = k.open(`<div class="sheet wide"><h2>산골 고르기</h2><div class="grid">${LEVELS.map((d, i) => `<button data-i="${i}" ${open(i) ? "" : "disabled"} ${i === at ? 'data-first aria-current="true"' : ""}><span class="pic">${open(i) ? "" : ICON.lock}</span><span class="cap">${i + 1}. ${d.name}</span><small>${done(d) ? `${best[d.id]}삽` : open(i) ? "아직" : "잠김"}</small></button>`).join("")}</div><div class="stack side"><button data-i="-1">마을에서 놀기</button><button class="btn" data-a="back">닫기</button></div></div>`, { cls: "list" });
    o.querySelectorAll("[data-i]").forEach((b) => { b.type = "button"; b.onclick = () => { k.close(); load(+b.dataset.i); }; const i = +b.dataset.i; if (i >= 0 && open(i)) setTimeout(() => b.isConnected && b.querySelector(".pic").append(thumb(LEVELS[i])), 30 + i * 25); }); o.querySelector("[data-a]").onclick = () => k.close();
  }

  // ---------- 길잡이 선: 처음 온 사람에게만, 또는 실마리를 볼 때 ----------
  const showTrail = (moves) => { trail = moves?.filter((m) => m[1] !== "gate") ?? null; k.trail.innerHTML = trail ? trail.map((m) => `<path class="${m[1]}"/>`).join("") + `<g class="hand"><circle r="13"/><circle r="5"/></g>` : ""; };
  const P = new THREE.Vector3(), project = (x, y, up) => { P.set(wx(x), s.flow.h[clamp(Math.round(y), 0, H - 1) * W + clamp(Math.round(x), 0, W - 1)] + up, wz(y)).project(stage.camera); return [(P.x * .5 + .5) * k.board.clientWidth, (-P.y * .5 + .5) * k.board.clientHeight]; };
  const drawTrail = () => { if (!trail) return; const paths = k.trail.querySelectorAll("path"); let first = null; trail.forEach((m, i) => { const pts = []; const L0 = m.slice(2); for (let j = 0; j < L0.length - 1; j++) for (let e = 0; e < 8; e++) pts.push(project(mix(L0[j][0], L0[j + 1][0], e / 8), mix(L0[j][1], L0[j + 1][1], e / 8), .03)); pts.push(project(...L0.at(-1), .03)); paths[i]?.setAttribute("d", "M" + pts.map((p) => p[0].toFixed(1) + " " + p[1].toFixed(1)).join("L")); first ??= pts; }); const a = (t * .45) % 1.35, q = Math.min(1, a) * (first.length - 1), i = Math.floor(q), p = first[i], n = first[Math.min(first.length - 1, i + 1)], hand = k.trail.querySelector(".hand"); hand.setAttribute("transform", `translate(${mix(p[0], n[0], q - i)} ${mix(p[1], n[1], q - i)})`); hand.style.opacity = a > 1.1 ? 0 : 1; };

  const layout = () => { const w = k.root.clientWidth, h = k.root.clientHeight, low = h < 480, thin = w < 640; stage.size(low ? { l: 64, r: 50, t: 34, b: 0 } : { l: thin ? 0 : 10, r: thin ? 0 : 10, t: thin ? h * .2 : h * .13, b: thin ? 110 : 78 }); k.trail.setAttribute("viewBox", `0 0 ${w} ${h}`); };
  k.listen(window, "resize", layout); new ResizeObserver(layout).observe(k.root);

  // ---------- 매 장면 ----------
  function advance(dt) {
    if (s.state === "lost") return; let n = 0; const a = performance.now(), limit = warm > 0 && s.step < 0 ? 9 : fast ? 9 : budget, pace = def.pace ?? 1.6;
    const want = s.step < 0 && !input.drawing ? 14 : fast ? pace * 4 : pace * (1 + (def.pace ? 0 : 1.3) * rush); owed = Math.min(owed + dt * 60 * want, Math.max(3, want * 2.2)); while (owed >= 1 && n < 16) { const was = s.state; s.tick(); owed--; n++; if (was === "play" && s.state === "won") finish(); if (s.state === "lost") { lost(); break; } if (performance.now() - a > limit) { owed = 0; break; } } if (n) { stepMs += ((performance.now() - a) / n - stepMs) * .05; dirty = true; }
    rush = ground.news > 2 ? Math.max(rush - dt * .06, 0) : Math.max(0, rush - dt * .3); ground.grow(s, Math.min(H, 5 + n * 3), .16);
  }
  let owed = 0, beat = 0, front = 0, lastV = -1; const spots = [];
  function look() { // 물소리와 물보라는 물의 빠르기를 훑어서 정한다
    const { d, qx, qy, h, fall } = s.flow; for (let c = 0; c < 900; c++) { scan = (scan + 23) % N; const D = d[scan]; if (D > .008) energy += Math.min(.5, Math.abs(qx[scan]) + Math.abs(qy[scan])); drop += fall[scan] * 2; const x = scan % W; if (D > .015 && x > 1 && x < W - 2 && scan > W * 2 && scan < N - W * 2) { const v = Math.abs(qx[scan]) + Math.abs(qy[scan]), dz = Math.max(Math.abs(h[scan] - h[scan + 2]), Math.abs(h[scan] - h[scan + W * 2])); if (dz > .22 && v / D > 1.2 && Math.random() < .5 && !k.calm) { const e = h[scan + W * 2] < h[scan] ? scan + W * 3 : scan + 3; if (e < N) fx.spray(wx(e % W), h[e] + d[e] + .04, wz((e / W) | 0), Math.min(1.6, dz * 3)); } } }
  }
  function meadow() { spots.length = 0; let sum = 0; for (let i = 0; i < N; i += 37) sum += ground.life[i]; revive = clamp(sum / (N / 37) * 1.6); for (let q = 0; q < 60 && spots.length < 4; q++) { const i = Math.floor(Math.random() * N); if (i % W > 14 && i % W < W - 14 && i > W * 12 && i < N - W * 14 && ground.life[i] > .85 && s.flow.d[i] < .004 && spots.every((p) => Math.hypot(p[0] - wx(i % W), p[2] - wz((i / W) | 0)) > 2)) spots.push([wx(i % W), s.flow.h[i], wz((i / W) | 0)]); } fx.flutter(spots.map((p) => [...p])); scenery.revive(ground.life, s.state === "won" ? .8 : 0); if (at < 0 && revive > .3) { let b = -1, z = .1; for (let i = W * 20; i < N - W * 8; i += 11) { const x = i % W; if (x > 10 && x < W - 10 && s.land.kind[i] !== STONE && s.flow.d[i] > z && s.flow.d[i] < .26 && Math.abs(s.flow.qx[i]) + Math.abs(s.flow.qy[i]) < .02 && s.flow.d[i + W * 3] > .05 && s.flow.d[i - W * 3] > .05) { z = s.flow.d[i]; b = i; } } if (b >= 0) fx.perch({ x: wx(b % W), y: s.flow.h[b] + .06, z: wz((b / W) | 0) }); } }

  function frame(dt) {
    t += dt; if (!k.paused) { input.run(dt); advance(dt); idle += dt; } u.uT.value = t % 600; const goal = s.goals.length ? s.goals.filter((g) => g.ok).length / s.goals.length : revive;
    const press = input.drawing; u.uLine.value += ((press || (input.at.on && !touch) ? (press ? 1 : .28) : 0) - u.uLine.value) * Math.min(1, dt * 7); u.uBrush.value.set(wx(input.at.x), wz(input.at.y), input.at.on && s.state === "play" ? 1 : 0);
    s.goals.forEach((g, i) => { if (g.t === "paddy") u.uRice.value[i] += ((g.ok ? 1 : g.p * .5) - u.uRice.value[i]) * Math.min(1, dt * .8); });
    beat++; let shade = false; if (dirty) { shade = ground.sync(s, false); if (shade || beat % 24 === 0) scenery.settle(); dirty = false; front += ground.news; if (!k.calm && s.step > 0) for (const i of ground.fresh.slice(0, 5)) if (Math.random() < .55) { const x = i % W, y = (i / W) | 0; fx.spray(wx(x), s.flow.h[i] + .05, wz(y), 1.1); } } const cheer = folk.run(k.paused ? 0 : dt, t);
    s.goals.forEach((g, i) => { if (s.step < 0) return; if (!met[i].wet && g.t !== "bridge" && g.t !== "well" && (g.t === "mill" ? g.raw > g.need * .15 : g.p > .012)) meet(g, i); if (g.ok && !met[i].ok) { if (g.t === "bridge" || (g.t === "well" && s.step < 90)) met[i].ok = true; else settleGoal(g, i); } });
    if (routeFor > 0) { if (!input.drawing) routeFor -= dt; if (t > routeAt && stroke.length) { routeAt = t + (input.drawing ? .12 : .45); foresee(); } if (routeFor <= 0) fx.route(null); } u.uPulse.value.z += dt; u.uPulse.value.w = Math.max(0, u.uPulse.value.w - dt * .55); punch = Math.max(0, punch - dt * 1.1);
    const moved = scenery.run(k.paused ? 0 : dt), perched = fx.run(dt, t, k.board.clientHeight * stage.ratio * 2.35, k.calm); if (shade || perched || (cheer && beat % 2) || (moved && beat % 2 === 0) || beat % 30 === 0) stage.r.shadowMap.needsUpdate = true;
    fx.rain(s.raining ? 1 : 0); hour += (wantHour - hour) * Math.min(1, dt * .45); if (stage.day(hour, s.raining || def.rain ? .55 : 0)) stage.r.shadowMap.needsUpdate = true; stage.view.lift += ((s.state === "won" ? 1 : 0) - stage.view.lift) * Math.min(1, dt * .8);
    if (!press && !k.calm) { sway[0] += (input.at.sx * -.05 + Math.sin(t * .13) * .012 - sway[0]) * Math.min(1, dt * 2); sway[1] += (input.at.sy * .03 - sway[1]) * Math.min(1, dt * 2); } stage.look(sway[0], sway[1], k.calm ? 0 : Math.sin(punch * Math.PI) * .035);
    for (const o of scenery.wheels) { if (o.v > .4 && !k.calm && Math.random() < o.v * .3) { const { g } = o, y = s.flow.h[g.y * W + g.x]; fx.spray(wx(g.x) + g.dir[0] * .25, y + .12 + Math.random() * .3, wz(g.y) + g.dir[1] * .25, 1.7); } if (o.hits) { o.hits = 0; k.sound.fx((v, a, to) => { v.wood(150, a, .1, to); v.drum(90, a, .05, .12, to); }); } }
    if (!k.paused) look(); if (beat % 90 === 30) meadow();
    for (const m of marks) { const [x, y] = project(m.x, m.y, m.up); m.e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`; const st = m.g ? (m.g.t === "bridge" ? (m.g.ok ? "hide" : "bad") : m.g.ok ? "ok" : m.g.clear && m.g.clean < .35 ? "murky" : "go") + Math.round(m.g.p * 50) : m.o ? (m.o.damp > .04 ? "bad" + Math.round(m.o.damp * 50) : "hide") : (m.q.by !== undefined ? "linked " : "") + (m.q.open ? "open" : "shut"); if (st !== m.last) { const was = m.last; m.last = st; m.e.className = "mark " + m.kind + " " + st.replace(/\d+$/, ""); const v = m.g ? m.g.p : m.o ? m.o.damp : 0; m.e.style.setProperty("--v", Math.round(v * 100)); const label = m.q ? `수문 ${m.q.open ? "닫기" : "열기"}` : `${NAME[m.kind]} ${m.o ? "젖는 중" : m.g.ok ? "됨" : Math.round(v * 100) + "%"}`; m.e.setAttribute(m.q ? "aria-label" : "title", label); } }
    if (beat % 6 === 0) { const b = Math.round(s.bag / .005); if (b !== told) { told = b; bagText.textContent = `흙 ${b}`; bPile.classList.toggle("none", !b); } bUndo.disabled = !s.canUndo; k.q(".tools").classList.toggle("over-now", s.state !== "play"); if (!trail && at < 1 && !LEVELS.some(done) && s.state === "play" && s.step > 30 && idle > (touched ? 25 : .2) && !(def.free && touched) && !input.drawing) showTrail((def.lead ?? def.solve).slice(0, 1)); }
    drawTrail(); energy *= .8; drop *= .8; k.sound.bed("stream", clamp(Math.sqrt(energy) * .045, 0, .11), 900 + energy * 50, .45); k.sound.bed("low", clamp(energy * .006, 0, .07), 260, .5); front *= .75; k.sound.bed("front", clamp(front * .0035, 0, .12), 1700 + front * 30, .4); k.sound.bed("fall", clamp(Math.sqrt(drop) * .03, 0, .07), 2400, .35); if (s.raining) k.sound.bed("rain", .05, 5200, .3); else k.sound.bed("rain", 0, 5200, .3); k.sound.danger(goal); if (t > birdAt && !k.paused) { birdAt = t + 5 + Math.random() * 11 - revive * 4; if (!s.raining) k.sound.fx((v, a, to) => bird(v, a, to, .6 + Math.random() * .8)); }
    stage.draw();
  }
  const sway = [0, 0]; u.uCalm.value = k.calm ? 1 : 0; const from = LEVELS.findIndex((d) => d.id === saved.at); load(from >= 0 && open(from) ? from : -1);
  let last = performance.now(), byHand = false, alive = true; const go = (now) => { if (!alive) return; requestAnimationFrame(go); const real = clamp((now - last) / 1000, 0, .4); last = now; if (document.hidden || byHand) return; frame(Math.min(real, .05)); stage.watch(real); }; requestAnimationFrame(go);
  return { k, stage, around, folk, load, api, input, fx, ground, scenery, LEVELS, get s() { return s; }, get stepMs() { return stepMs; }, u, set hour(v) { hour = wantHour = v; }, /** 녹화와 시험용: 손으로 한 장면씩 넘긴다 */ hand(dt = 1 / 30, skip = false) { byHand = true; if (skip) { const d = stage.draw; stage.draw = () => {}; frame(dt); stage.draw = d; } else frame(dt); }, info: () => ({ calls: stage.r.info.render.calls, tris: stage.r.info.render.triangles }), stop() { alive = false; stage.dispose(); k.stop(); } };
}

// 마우스, 손가락, 자판을 붓질로 바꾼다. 두 손가락은 화면을 옮기고 키운다
import { THREE, cx, cy, W, H, SIZE, clamp } from "./gfx.js";
export function makeInput(k, stage, api) {
  const canvas = stage.r.domElement, ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), at = { x: W / 2, y: H / 2, on: false, sx: 0, sy: 0 }, ptr = new Map(), keys = new Set(); let drawing = null, pinch = null, keyTool = null, began = 0;
  /** 화면의 한 점이 가리키는 땅의 칸 */
  const pick = (px, py) => {
    const b = canvas.getBoundingClientRect(); v2.set((px - b.left) / b.width * 2 - 1, -(py - b.top) / b.height * 2 + 1); ray.setFromCamera(v2, stage.camera); const { origin: o, direction: d } = ray.ray; if (d.y >= -.01) return null;
    const f = (t) => { const x = cx(o.x + d.x * t), y = cy(o.z + d.z * t); return x < -.5 || y < -.5 || x > W - .5 || y > H - .5 ? null : o.y + d.y * t - api.height(Math.round(clamp(x, 0, W - 1)), Math.round(clamp(y, 0, H - 1))); };
    const t0 = (4.2 - o.y) / d.y, t1 = (.05 - o.y) / d.y; let last = t0;
    for (let i = 0; i <= 140; i++) { const t = t0 + (t1 - t0) * i / 140, z = f(t); if (z !== null && z <= 0) { let a = last, c = t; for (let j = 0; j < 8; j++) { const m = (a + c) / 2, w = f(m); if (w !== null && w <= 0) c = m; else a = m; } return { x: clamp(cx(o.x + d.x * c), 0, W - 1), y: clamp(cy(o.z + d.z * c), 0, H - 1) }; } last = t; }
    return null;
  };
  const stop = () => { if (drawing !== null) { drawing = null; api.end(); } };
  const pan = (dx, dy) => { const s = SIZE[0] / canvas.clientWidth * 1.25 / stage.view.zoom, m = Math.min(1, stage.view.zoom - 1), lx = m * SIZE[0] * .42, lz = m * SIZE[1] * .42; stage.view.panX = clamp(stage.view.panX - dx * s, -lx, lx); stage.view.panZ = clamp(stage.view.panZ - dy * s * 1.35, -lz, lz); };
  k.listen(canvas, "contextmenu", (e) => e.preventDefault());
  k.listen(canvas, "pointerdown", (e) => {
    try { canvas.setPointerCapture(e.pointerId); } catch {} ptr.set(e.pointerId, [e.clientX, e.clientY]); canvas.focus({ preventScroll: true });
    if (ptr.size === 2 && e.pointerType === "touch") { if (drawing !== null) { const quick = performance.now() - began < 260; stop(); if (quick) api.cancel(); } const [a, b] = [...ptr.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: stage.view.zoom }; return; }
    if (pinch || ptr.size > 1 || drawing !== null) return; if (e.button === 1) { pinch = { mid: true, x: e.clientX, y: e.clientY }; return; }
    const p = pick(e.clientX, e.clientY); if (!p) return; Object.assign(at, p, { on: true }); began = performance.now(); drawing = e.pointerId; api.begin(e.button === 2 || e.shiftKey ? "pile" : null, p.x, p.y);
  });
  k.listen(canvas, "pointermove", (e) => {
    if (ptr.has(e.pointerId)) ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch) { const l = [...ptr.values()]; if (!pinch.mid && l.length < 2) return; const x = pinch.mid ? e.clientX : (l[0][0] + l[1][0]) / 2, y = pinch.mid ? e.clientY : (l[0][1] + l[1][1]) / 2; if (!pinch.mid) stage.view.zoom = clamp(pinch.z * Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]) / pinch.d, 1, 3); pan(x - pinch.x, y - pinch.y); pinch.x = x; pinch.y = y; return; }
    const mine = drawing === e.pointerId; for (const q of (mine && e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e])) { const p = pick(q.clientX, q.clientY); if (!p) { if (!mine) at.on = false; continue; } Object.assign(at, p, { on: true }); if (mine) api.drag(p.x, p.y); }
    const b = canvas.getBoundingClientRect(); at.sx = (e.clientX - b.left) / b.width - .5; at.sy = (e.clientY - b.top) / b.height - .5;
  });
  const up = (e) => { ptr.delete(e.pointerId); if (drawing === e.pointerId) stop(); if (!ptr.size) pinch = null; if (e.pointerType === "touch") at.on = false; };
  k.listen(canvas, "pointerup", up); k.listen(canvas, "pointercancel", up); k.listen(canvas, "pointerleave", (e) => { if (drawing === null && e.pointerType !== "touch") at.on = false; });
  k.listen(canvas, "wheel", (e) => { e.preventDefault(); stage.view.zoom = clamp(stage.view.zoom * Math.exp(-e.deltaY * .0012), 1, 3); pan(0, 0); }, { passive: false });

  const TOOL = { Space: null, KeyJ: "dig", KeyX: "pile", KeyK: "pile" }, MOVE = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
  k.listen(window, "keydown", (e) => {
    if (e.key === "Escape") { k.paused ? k.esc() : api.menu(); return; } if (k.paused || e.metaKey || e.altKey || (e.ctrlKey && e.code !== "KeyZ")) return; const inUI = document.activeElement?.closest?.("button, input, a"); if (inUI && (e.code === "Space" || e.key === "Enter")) return;
    if (e.code in MOVE) { e.preventDefault(); keys.add(e.code); at.on = true; return; }
    if (e.code in TOOL) { e.preventDefault(); if (e.repeat || drawing !== null) return; at.on = true; keyTool = e.code; drawing = "key"; api.begin(TOOL[e.code], at.x, at.y); return; }
    if (e.repeat && e.code !== "KeyZ") return; ({ KeyZ: api.undo, KeyR: api.again, KeyF: api.fast, KeyQ: api.swap, KeyE: () => api.nearGate(at) })[e.code]?.();
  });
  k.listen(window, "keyup", (e) => { keys.delete(e.code); if (e.code === keyTool) { keyTool = null; stop(); } }); k.listen(window, "blur", () => { keys.clear(); keyTool = null; stop(); ptr.clear(); pinch = null; });
  return { at, pick, get drawing() { return drawing !== null; }, stop, pan,
    run(dt) { let x = 0, y = 0; for (const c of keys) { x += MOVE[c][0]; y += MOVE[c][1]; } if (x || y) { const l = Math.hypot(x, y), v = 34 * dt / l; at.x = clamp(at.x + x * v, 1, W - 2); at.y = clamp(at.y + y * v, 1, H - 2); if (drawing === "key") api.drag(at.x, at.y); } if (drawing !== null) api.rest(); } };
}

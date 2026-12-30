// 화면의 틀: 층, 창, 단추, 저장, 소리 설정
import { makeSound } from "./sound.js";
import { track } from "./music.js";
export const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, touch = matchMedia("(hover: none)").matches;
export const el = (tag, cls, parent, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; parent?.append(e); return e; };
const I = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const ICON = {
  dig: I('<path d="M14.5 9.5 21 3M18.8 3H21v2.2M14.5 9.5l-2-2-7 7c-1.4 1.4-2 4.6-1.8 6.3 1.7.2 4.9-.4 6.3-1.8l7-7z"/>'), pile: I('<path d="M3 19h18M5 19c1.8-1 3.2-8 7-8s5.2 7 7 8M12 3v5m-2.4-2.2L12 8.200l2.4-2.4"/>'),
  undo: I('<path d="M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-3"/>'), again: I('<path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5M19.8 3v4.2h-4.2"/>'), fast: I('<path d="m5 6 7 6-7 6zM13 6l7 6-7 6z"/>'), menu: I('<path d="M5 7h14M5 12h14M5 17h14"/>'),
  on: I('<path d="M4 9.5v5h3.5L12 18V6L7.5 9.5zM15.5 9a4.3 4.3 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>'), off: I('<path d="M4 9.5v5h3.5L12 18V6L7.5 9.5zM16 9.5l5 5m0-5-5 5"/>'), lock: I('<path d="M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z"/>'),
  paddy: I('<path d="M12 21v-9M12 14C9.5 14 7 12 6.5 8c3 0 5.2 1.8 5.5 5M12 12c.2-3.5 2.2-6 5.5-7 .3 4-1.8 6.8-5.5 7M4 21h16"/>'), mill: I('<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="1.6"/><path d="M12 2.5v7.8M12 13.700v7.8M2.5 12h7.8M13.7 12h7.8M5.3 5.3l5.5 5.5M13.2 13.2l5.5 5.5M18.7 5.3l-5.5 5.5M10.8 13.2l-5.5 5.5"/>'), pond: I('<path d="M3 10c2.2 0 2.2 1.5 4.5 1.5S9.7 10 12 10s2.2 1.5 4.5 1.5S18.7 10 21 10M5 15c1.8 0 1.8 1.5 3.5 1.5S10.3 15 12 15s1.8 1.5 3.5 1.5S17.3 15 19 15"/>'), home: I('<path d="M3 12c3-1.5 5-6 9-6s6 4.5 9 6M6 12v7h12v-7M10.5 19v-4h3v4"/>'), check: I('<path d="m5.5 12.5 4.3 4.3 8.7-9.3" stroke-width="2.6"/>'), gate: I('<path d="M5 21V5M19 21V5M3 5h18M8 9h8v7H8zM12 5v4"/>'),
  well: I('<path d="M5 12h14v8H5zM6.5 12V5M17.5 12V5M4 6l8-3 8 3M12 5.5V10M10.5 10h3v2h-3z"/>'), bridge: I('<path d="M3 12c5-5 13-5 18 0M3 12v3c5-4 13-4 18 0v-3M4 19c1.5 0 1.5 1 3 1s1.5-1 3-1 1.5 1 3 1 1.5-1 3-1 1.5 1 3 1"/>'),
};
const read = (k) => { try { return JSON.parse(localStorage.getItem("water-path-" + k)); } catch { return null; } }, write = (k, v) => { try { localStorage.setItem("water-path-" + k, JSON.stringify(v)); } catch {} };

export function kit(root) {
  root.innerHTML = `<h1 class="sr">물길</h1><div class="board"></div><div class="marks"></div><svg class="trail" aria-hidden="true"></svg><div class="hud"><div class="title" hidden><b>물길</b></div><div class="name"></div></div><div class="corner"></div><p class="tip" role="status"></p><div class="tools" role="group" aria-label="도구"></div><div class="note" hidden></div><div class="over" hidden></div>`;
  const q = (s) => root.querySelector(s), sound = makeSound(track), off = [], BACK = [".board", ".marks", ".tools", ".corner", ".note", ".hud"]; let panel = null, from = null, tipT = 0;
  const k = {
    root, q, sound, board: q(".board"), marks: q(".marks"), trail: q(".trail"), read, write, calm: read("calm") ?? calm,
    listen(t, type, fn, o) { t.addEventListener(type, fn, o); off.push(() => t.removeEventListener(type, fn, o)); },
    button(where, cls, icon, label, fn, text = "") { const b = el("button", cls, q(where), (icon ? ICON[icon] : "") + (text ? `<span>${text}</span>` : "")); b.type = "button"; b.setAttribute("aria-label", label); b.title = label; b.addEventListener("click", (e) => { fn(b); if (e.detail && !panel) k.focus(); }); return b; },
    focus() { q("canvas")?.focus({ preventScroll: true }); },
    tip(t, ms = 0) { const e = q(".tip"); clearTimeout(tipT); if (t) e.textContent = t; e.classList.toggle("on", !!t); if (t && ms) tipT = setTimeout(() => e.classList.remove("on"), ms); },
    /** 뒤를 가리지 않는 아래쪽 쪽지 */
    note(html, act) { const n = q(".note"); root.classList.toggle("noted", !!html); n.hidden = !html; n.innerHTML = html || ""; if (!html) return; n.querySelectorAll("button").forEach((b) => { b.type = "button"; b.onclick = (e) => { act[b.dataset.a](); if (e.detail && !panel) k.focus(); }; }); n.querySelector(".btn")?.focus({ preventScroll: true }); },
    open(html, { cls = "", esc = () => k.close() } = {}) { if (!panel) from = document.activeElement; panel = { esc }; const o = q(".over"); o.className = "over " + cls; o.innerHTML = html; o.hidden = false; const box = o.firstElementChild; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", box.querySelector("h2")?.textContent ?? "메뉴"); for (const s of BACK) q(s).inert = true; sound.muffle(true); (o.querySelector("[data-first]") ?? o.querySelector("button"))?.focus({ preventScroll: true }); return o; },
    close() { if (!panel) return; panel = null; const o = q(".over"); o.hidden = true; o.innerHTML = ""; for (const s of BACK) q(s).inert = false; sound.muffle(false); from?.isConnected && from !== document.body ? from.focus({ preventScroll: true }) : k.focus(); },
    get paused() { return !!panel; }, esc() { panel?.esc(); },
    stop() { off.forEach((f) => f()); sound.stop(); root.replaceChildren(); },
  };
  for (const t of ["pointerdown", "keydown"]) k.listen(window, t, () => sound.wake(), { capture: true }); k.listen(document, "visibilitychange", () => sound.rest(document.hidden)); return k;
}

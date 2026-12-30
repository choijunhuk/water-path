// 소리: 녹음 파일 없이 WebAudio로 그 자리에서 만든다. 음악, 효과음, 배경음이 따로 조절된다
const KEY = "water-path-sound";
export function makeSound(track) {
  const set = { music: .6, sfx: .8, mute: false }; try { Object.assign(set, JSON.parse(localStorage.getItem(KEY)) ?? {}); } catch {}
  let ac, out, music, sfx, wetM, wetS, hush, noiseBuf, timer = 0, step = 0, at = 0, level = 0, want = 0, scene = "title"; const beds = {};
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch {} };
  const mix = () => { if (!ac) return; const t = ac.currentTime; out.gain.setTargetAtTime(set.mute ? 0 : .9, t, .04); const m = set.music ** 1.6, s = set.sfx ** 1.6; music.gain.setTargetAtTime(m * .9, t, .05); wetM.gain.setTargetAtTime(m, t, .05); sfx.gain.setTargetAtTime(s * 1.3, t, .05); wetS.gain.setTargetAtTime(s, t, .05); // 울림도 같은 손잡이를 따른다
    };

  function wake() { // 브라우저는 사람이 누른 뒤에만 소리를 허락한다
    if (ac) { if (ac.state === "suspended" && !document.hidden) ac.resume(); return; }
    try {
      ac = new AudioContext(); const press = ac.createDynamicsCompressor(); press.threshold.value = -16; press.ratio.value = 5; press.connect(ac.destination);
      out = ac.createGain(); out.gain.value = 0; out.connect(press); hush = ac.createBiquadFilter(); hush.type = "lowpass"; hush.frequency.value = 16000; hush.connect(out);
      music = ac.createGain(); music.connect(hush); sfx = ac.createGain(); sfx.connect(out);
      const n = ac.sampleRate * 2; noiseBuf = ac.createBuffer(1, n, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const ir = ac.createBuffer(2, ac.sampleRate * 2.4, ac.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); let low = 0; for (let i = 0; i < q.length; i++) { const k = i / q.length; low += ((Math.random() * 2 - 1) - low) * (.7 - k * .55); q[i] = low * (1 - k) ** 3.2; } }
      const wet = ac.createConvolver(); wet.buffer = ir; wetM = ac.createGain(); wetM.connect(wet); wetS = ac.createGain(); wetS.connect(wet); const back = ac.createGain(); back.gain.value = .55; wet.connect(back).connect(hush);
      mix(); at = ac.currentTime + .1; timer = setInterval(pump, 60);
    } catch { ac = null; }
  }
  function pump() { // 조금 앞의 박자까지 미리 예약한다
    if (!ac || ac.state !== "running") return; if (at < ac.currentTime - .5) at = ac.currentTime + .05;
    while (at < ac.currentTime + .22) { level += (want - level) * .12; const long = track.length(scene, level); if (!set.mute && set.music > 0) track.play(voice, step, at, level, scene); step++; at += long; }
  }
  /** 음 하나의 껍데기: 빨리 커졌다가 천천히 사라진다 */
  const env = (t, vol, attack, long, to, send = 0) => { const g = ac.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.0002, vol), t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + attack + long); g.connect(to); if (send) { const w = ac.createGain(); w.gain.value = send; g.connect(w).connect(to === sfx ? wetS : wetM); } return g; };
  const osc = (type, f, t, long, to, slide) => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(18, f * slide), t + long); o.connect(to); o.start(t); o.stop(t + long + .1); return o; };
  const filter = (type, f, q, to, t, end, long) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.setValueAtTime(f, t); if (end) b.frequency.exponentialRampToValueAtTime(end, t + long); b.Q.value = q; b.connect(to); return b; };
  const hiss = (t, long, to) => { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.connect(to); s.start(t, Math.random()); s.stop(t + long + .1); };

  // 악기. to를 비우면 음악 쪽으로 나간다
  const voice = {
    pluck(f, t, vol, long = .4, bright = 1800, to = music) { const g = env(t, vol, .006, long, to, .35), b = filter("lowpass", bright, 2, g, t, bright * .25, long); osc("sawtooth", f, t, long, b); osc("triangle", f * 2.003, t, long, b); },
    bass(f, t, vol, long = .3, to = music) { const g = env(t, vol, .01, long, to), b = filter("lowpass", 520, 4, g, t, 110, long); osc("sawtooth", f, t, long, b); osc("square", f * .5, t, long, b); },
    pad(list, t, vol, long, bright = 700, to = music) { const g = ac.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + long * .35); g.gain.linearRampToValueAtTime(.0001, t + long * 1.25); g.connect(to); const w = ac.createGain(); w.gain.value = .5; g.connect(w).connect(to === sfx ? wetS : wetM); const b = filter("lowpass", bright, .7, g, t, bright * 1.5, long); for (const f of list) for (const d of [.996, 1.004]) osc("sawtooth", f * d, t, long * 1.25, b); },
    bell(f, t, vol, long = 1.6, to = music) { const g = env(t, vol, .004, long, to, .6), m = ac.createOscillator(), k = ac.createGain(), o = osc("sine", f, t, long, g); m.frequency.value = f * 3.01; k.gain.setValueAtTime(f * 1.1, t); k.gain.exponentialRampToValueAtTime(1, t + long * .5); m.connect(k).connect(o.frequency); m.start(t); m.stop(t + long); },
    drum(f, t, vol, long = .3, to = music) { osc("sine", f * 2.4, t, long, env(t, vol, .003, long, to, .2), .4); const g = env(t, vol * .35, .002, .05, to); hiss(t, .06, filter("lowpass", 1400, 1, g, t)); },
    tick(t, vol, f = 6500, long = .04, to = music) { hiss(t, long, filter("bandpass", f, 1.2, env(t, vol, .001, long, to), t)); },
    wood(f, t, vol, to = music) { osc("sine", f, t, .06, env(t, vol, .001, .06, to, .3), .8); },
    /** 휙, 쾅, 철썩처럼 음정 없는 소리 */
    whoosh(t, vol, from, end, long = .25, q = 1, to = music) { hiss(t, long, filter("bandpass", from, q, env(t, vol, long * .25, long * .8, to, .25), t, end, long)); },
    tone(f, t, vol, long, type = "sine", slide = 1, to = music) { osc(type, f, t, long, env(t, vol, .005, long, to, .25), slide); },
  };
  return {
    set, wake, change(k, v) { set[k] = v; save(); wake(); mix(); },
    /** 효과음: fx((v, t, to) => v.bell(660, t, .2, 1, to)) */
    fx(fn) { if (!ac || set.mute || !set.sfx || ac.state !== "running") return; try { fn(voice, ac.currentTime + .005, sfx); } catch {} },
    danger(v) { want = Math.max(0, Math.min(1, v)); }, scene(n) { if (n !== scene) { scene = n; step = 0; } },
    muffle(on) { if (ac) hush.frequency.setTargetAtTime(on ? 480 : 16000, ac.currentTime, .2); },
    /** 바람, 비, 파도처럼 계속 깔리는 소리 */
    bed(name, vol, f = 500, q = .5) { if (!ac || ac.state !== "running") return; let b = beds[name]; if (b && ac.currentTime - b.at < .12) return; // 매 장면 부르지만 예약은 가끔만 한다
      if (!b) { if (!vol) return; const g = ac.createGain(), k = ac.createBiquadFilter(), s = ac.createBufferSource(); g.gain.value = 0; k.type = "bandpass"; s.buffer = noiseBuf; s.loop = true; s.playbackRate.value = .5 + Math.random() * .4; s.connect(k).connect(g).connect(sfx); s.start(); b = beds[name] = { g, k }; } b.at = ac.currentTime; b.g.gain.setTargetAtTime(vol, ac.currentTime, .4); b.k.frequency.setTargetAtTime(f, ac.currentTime, .4); b.k.Q.value = q; },
    rest(off) { if (ac) off ? ac.suspend() : ac.resume(); },
    stop() { clearInterval(timer); ac?.close(); ac = null; },
  };
}

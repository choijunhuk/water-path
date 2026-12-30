// 음악과 산골의 소리. 가야금 비슷한 줄 소리가 드문드문, 되살아날수록 조금 더 자주 울린다
const S = [0, 2, 4, 7, 9], hz = (n, base = 196) => base * 2 ** ((Math.floor(n / 5) * 12 + S[((n % 5) + 5) % 5]) / 12);
const LINE = [[0, 4, 7, -1, 5, 4, 2, -1], [2, 4, 5, 7, -1, 9, 7, -1], [5, 4, 2, -1, 0, 2, -1, -1], [7, 9, 7, 5, 4, -1, 2, -1]];
export const track = {
  length: () => .62,
  play(v, step, t, level) {
    const bar = Math.floor(step / 8), beat = step % 8, line = LINE[(bar * 7 + (bar >> 2)) % 4], n = line[beat], rest = bar % 4 === 3;
    if (beat === 0 && bar % 2 === 0) v.pad([hz(bar % 4 ? 2 : 0, 98), hz(bar % 4 ? 5 : 3, 98), hz(7, 98)], t, .011 + level * .006, 4.6, 520);
    if (n < 0 || (rest && beat > 2)) return; if ((step * 13 + bar * 5) % 10 > 4 + level * 5) return;
    v.pluck(hz(n), t + ((step * 7) % 5) * .006, .05, 1.5, 1500); if (beat === 0) v.pluck(hz(n - 5), t, .035, 2, 700);
  },
};
export const bird = (v, t, to, far = 1) => { const f = 2100 + Math.random() * 1500, n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) v.tone(f * (1 + (i % 2) * .16), t + i * .13 + Math.random() * .02, .018 * far, .09, "sine", 1.25 - (i % 2) * .4, to); };

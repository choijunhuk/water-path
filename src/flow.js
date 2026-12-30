// 물. 높이밭 위의 얕은 물 방정식(국소 관성식)을 칸마다 푼다. 화면도 규칙도 모른다.
// 센 물살은 흙을 깎아 싣고 가다가 느려지면 내려놓는다. 흙의 양도 물처럼 맞는다.
// 칸 사이의 면마다 흐름을 하나씩 두고, 흐른 만큼만 옮기므로 물의 양은 저절로 맞는다.
// 곱셈, 나눗셈, 제곱근만 써서 어느 기계에서나 같은 결과가 나온다.
export const W = 160, H = 128, N = W * H, L = .1, DT = 1 / 60;
const G = 10, ROUGH = .0019, FILM = .005, FAST = 3.2;
const CALM = .8, LOAD = .045, BITE = 1.5, DROP = .6, LEAN = .125; // 깎기 시작하는 빠르기, 실을 수 있는 양, 깎는 빠르기, 내려놓는 빠르기, 버티는 비탈

export function makeFlow() {
  const f = {
    h: new Float32Array(N), // 땅 높이
    d: new Float32Array(N), // 물 깊이
    qx: new Float32Array(N), // 오른쪽 면을 지나는 흐름
    qy: new Float32Array(N), // 앞쪽 면을 지나는 흐름
    m: new Float32Array(N), // 물에 섞인 흙
    soak: new Float32Array(N).fill(.001), // 땅이 1초에 마시는 깊이
    fall: new Float32Array(N), // 가장자리에서 떨어지는 양 (그림용)
    soft: new Float32Array(N).fill(1), // 얼마나 잘 깎이나. 0이면 돌
    floor: new Float32Array(N).fill(-9), // 이보다 깊이는 못 깎는다
    given: 0, drunk: 0, gone: 0, silt: 0, lost: 0, brought: 0, muddy: false, wild: true, settle: DROP,
  };
  const { h, d, qx, qy, m, soak, fall, soft, floor } = f, out = new Float32Array(N), dm = new Float32Array(N), k = G * DT, r = DT / L;

  f.pour = (i, volume, mud = 0) => { d[i] += volume / (L * L); f.given += volume; if (mud) { m[i] += mud * volume / (L * L); f.brought += mud * volume; f.muddy = true; } };

  const face = (q, a, b, before, after) => {
    const da = d[a], db = d[b]; if (da <= 0 && db <= 0) return 0;
    const ha = h[a], hb = h[b], za = ha + da, zb = hb + db, hf = (za > zb ? za : zb) - (ha > hb ? ha : hb); if (hf <= FILM) return 0;
    const smooth = .84 * q + .08 * (before + after), aq = smooth < 0 ? -smooth : smooth;
    let v = (smooth - k * hf * (zb - za) / L) / (1 + k * ROUGH * aq / (hf * hf * Math.sqrt(hf))); const top = hf * FAST;
    if (v > top) v = top; else if (v < -top) v = -top;
    return (v > 0 && da <= 0) || (v < 0 && db <= 0) ? 0 : v;
  };

  f.step = () => {
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      if (x < W - 1) { if (d[i] > 0 || d[i + 1] > 0) qx[i] = face(qx[i], i, i + 1, x ? qx[i - 1] : 0, qx[i + 1]); else qx[i] = 0; }
      if (y < H - 1) { if (d[i] > 0 || d[i + W] > 0) qy[i] = face(qy[i], i, i + W, y ? qy[i - W] : 0, qy[i + W]); else qy[i] = 0; }
    }
    // 가진 것보다 많이 내보내지 않도록 줄인다
    for (let i = 0; i < N; i++) {
      if (d[i] <= 0) { out[i] = 0; continue; } const x = i % W; let o = 0;
      if (qx[i] > 0) o += qx[i]; if (qy[i] > 0) o += qy[i]; if (x && qx[i - 1] < 0) o -= qx[i - 1]; if (i >= W && qy[i - W] < 0) o -= qy[i - W];
      o *= r; out[i] = o > d[i] ? d[i] / o : 1;
    }
    const dirty = f.muddy; if (dirty) for (let i = 0; i < N; i++) dm[i] = d[i] > 1e-6 ? m[i] / d[i] : 0;
    for (let i = 0; i < N; i++) {
      let q = qx[i]; if (q !== 0) { q *= q > 0 ? out[i] : out[i + 1]; qx[i] = q; q *= r; d[i] -= q; d[i + 1] += q; if (dirty) { const c = q * (q > 0 ? dm[i] : dm[i + 1]); m[i] -= c; m[i + 1] += c; } }
      q = qy[i]; if (q !== 0) { q *= q > 0 ? out[i] : out[i + W]; qy[i] = q; q *= r; d[i] -= q; d[i + W] += q; if (dirty) { const c = q * (q > 0 ? dm[i] : dm[i + W]); m[i] -= c; m[i + W] += c; } }
    }
    // 땅이 마시고, 물살이 깎고 내려놓는다
    let drunk = 0, silt = 0; const wild = f.wild;
    for (let i = 0; i < N; i++) {
      const a = d[i]; if (a <= 0) { d[i] = 0; if (m[i] > 0) { if (soft[i] > 0) h[i] += m[i]; else silt += m[i]; m[i] = 0; } continue; }
      let s = soak[i] * DT; if (s > a) s = a; drunk += s; d[i] = a - s; if (!wild) continue;
      const x = i % W, u = (qx[i] + (x ? qx[i - 1] : 0)) * .5, v = (qy[i] + (i >= W ? qy[i - W] : 0)) * .5, fast = Math.sqrt(u * u + v * v) / (a + .01) - CALM, hold = fast > 0 && a > .012 ? LOAD * fast * (a > .2 ? .2 : a) : 0, e = hold - m[i];
      if (e > 0) { let k = e * BITE * soft[i] * DT; const left = h[i] - floor[i]; if (k > left) k = left > 0 ? left : 0; if (k > 0) { h[i] -= k; m[i] += k; f.muddy = true; } }
      else if (e < 0) { const k = -e * f.settle * DT; m[i] -= k; if (soft[i] > 0) h[i] += k; else silt += k; }
    }
    f.silt += silt * L * L; if (wild && ++beat % 5 === 0) slump();
    f.drunk += drunk * L * L;
    let gone = 0, lost = 0; const edge = (i) => { const a = d[i]; if (a <= FILM) { fall[i] *= .9; return; } let o = r * .62 * a * Math.sqrt(G * a) * 1.6; if (o > a * .7) o = a * .7; if (m[i] > 0) { const c = m[i] * o / a; m[i] -= c; lost += c; } d[i] = a - o; gone += o; fall[i] += (o / r - fall[i]) * .15; };
    for (let x = 0; x < W; x++) { edge(x); edge(N - W + x); } for (let y = 1; y < H - 1; y++) { edge(y * W); edge(y * W + W - 1); }
    f.gone += gone * L * L; f.lost += lost * L * L;
  };
  // 물에 젖은 가파른 둑은 무너져 내린다
  let beat = 0; const slip = (a, b) => { if (d[a] <= .004 && d[b] <= .004) return; const g = h[a] - h[b], up = g > 0 ? a : b, over = (g > 0 ? g : -g) - LEAN; if (over <= 0 || soft[a] <= 0 || soft[b] <= 0 || h[up] - over * .2 < floor[up]) return; const k = over * .2; if (g > 0) { h[a] -= k; h[b] += k; } else { h[b] -= k; h[a] += k; } };
  const slump = () => { for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) { if (x < W - 1) slip(i, i + 1); if (y < H - 1) slip(i, i + W); } };
  f.beat = (v) => { if (v !== undefined) beat = v; return beat; };
  f.volume = () => { let s = 0; for (let i = 0; i < N; i++) s += d[i]; return s * L * L; };
  return f;
}

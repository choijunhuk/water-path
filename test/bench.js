// 물 한 번 계산에 드는 시간. 땅의 절반쯤이 젖은 나쁜 경우를 잰다
import { makeFlow, W, N } from "../src/flow.js";
const f = makeFlow(); for (let i = 0; i < N; i++) f.h[i] = 1.4 - ((i / W) | 0) * .006 + .1 * Math.sin(i % W * .13) * Math.cos(((i / W) | 0) * .1);
const go = (n) => { for (let i = 0; i < n; i++) { for (let x = 10; x < 150; x += 20) f.pour(12 * W + x, .002); f.step(); } };
go(4000); const T = []; for (let i = 0; i < 400; i++) { const a = performance.now(); go(1); T.push(performance.now() - a); } T.sort((a, b) => a - b);
console.log(`젖은 칸 ${(f.d.filter((v) => v > .003).length / N * 100).toFixed(0)}%  가운데값 ${T[200].toFixed(2)}ms  95번째 ${T[380].toFixed(2)}ms`);

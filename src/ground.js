// 땅, 물, 단면, 가장자리 폭포. 규칙의 높이와 물을 텍스처로 받아 그린다
import { THREE, field, patternTexture, GLSL_GRID, W, H, N, L, wx, wz, SIZE, clamp } from "./gfx.js";
import { ROCK, SAND, FIELD, YARD, STONE, POND } from "./land.js";
export const DEEP = -1.35; // 땅덩어리의 밑면

const grid = () => { const g = new THREE.BufferGeometry(), p = new Float32Array(N * 3), I = new Uint32Array((W - 1) * (H - 1) * 6); for (let i = 0; i < N; i++) { p[i * 3] = wx(i % W); p[i * 3 + 2] = wz((i / W) | 0); } let k = 0; for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) { const a = y * W + x; if ((x + y) & 1) I.set([a, a + W, a + 1, a + 1, a + W, a + W + 1], k); else I.set([a, a + W, a + W + 1, a, a + W + 1, a + 1], k); k += 6; } g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 14); return g; };

export function makeGround(scene, u) {
  const land = field(), water = field(), more = field(); u.uLand.value = land.t; u.uWater.value = water.t; u.uMore.value = more.t; u.uPat.value = patternTexture();
  const g = grid(), kindA = new THREE.BufferAttribute(new Float32Array(N * 4), 4), kindB = new THREE.BufferAttribute(new Float32Array(N * 4), 4); g.setAttribute("kindA", kindA); g.setAttribute("kindB", kindB);
  const VERT = `#include <common>\n${GLSL_GRID}\nuniform sampler2D uMore; attribute vec4 kindA, kindB; varying vec4 vA, vB, vL, vM, vQ; varying vec3 vW, vN;`;
  const heightVertex = `vec2 cell = gridOf(position.xz); vec4 lnd = landAt(cell); float hx0 = landAt(cell - vec2(1, 0)).x, hx1 = landAt(cell + vec2(1, 0)).x, hy0 = landAt(cell - vec2(0, 1)).x, hy1 = landAt(cell + vec2(0, 1)).x; vec3 objectNormal = normalize(vec3(hx0 - hx1, 2. * CELL, hy0 - hy1));`;

  // ---------- 땅 ----------
  const soil = new THREE.MeshStandardMaterial({ roughness: .95 });
  soil.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", VERT).replace("#include <beginnormal_vertex>", heightVertex)
      .replace("#include <begin_vertex>", "vec3 transformed = vec3(position.x, lnd.x, position.z); vA = kindA; vB = kindB; vL = lnd; vM = texelFetch(uMore, cellOf(cell), 0); vQ = waterAt(cell); vW = transformed; vN = objectNormal; vL.x = (hx0 + hx1 + hy0 + hy1) * .25 - lnd.x;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      uniform sampler2D uPat; uniform float uT, uLine, uCalm; uniform vec3 uBrush, uGrassA, uGrassB, uEarthA, uEarthB; varying vec4 vA, vB, vL, vM, vQ; varying vec3 vW, vN; float gRough, gStone; vec3 gBump;`)
      .replace("#include <map_fragment>", `
        vec4 big = texture2D(uPat, vW.xz * .11), mid = texture2D(uPat, vW.zx * .37 + .3); vec2 side = abs(vN.x) > abs(vN.z) ? vW.zy : vW.xy, skin = vN.y < .8 ? side : vW.xz; vec4 fine = texture2D(uPat, skin * 1.3); vec4 wall = texture2D(uPat, side * vec2(.42, .95));
        float steep = (1. - vN.y) * 1.5, life = vL.y, dug = vM.x, ice = vL.w, depth = vQ.x - vW.y; float wet = max(vL.z, smoothstep(-.02, .02, depth));
        // 마른 흙: 갈라지고 바랜 흙빛
        vec3 dry = mix(uEarthA, uEarthB, clamp(big.r * .7 + fine.g * .5 - .1, 0., 1.)); float crack = smoothstep(.0, .16, mid.b); dry = mix(dry, mix(vec3(.30, .29, .13), vec3(.50, .46, .22), fine.g), smoothstep(.42, .68, big.r * .7 + mid.g * .3) * .6); dry *= mix(1., .74 + crack * .26, (1. - life) * smoothstep(.2, .05, steep) * smoothstep(.45, .7, big.a + .2));
        // 마른 땅의 결: 오솔길, 자갈밭, 마른 풀밭, 낙엽
        vec4 wide = texture2D(uPat, vW.xz * .043 + .21), grit = texture2D(uPat, vW.xz * .95 + .6); float flat_ = 1. - smoothstep(.12, .3, steep);
        dry = mix(dry, dry * vec3(.70, .66, .62), smoothstep(.44, .7, wide.g * .35 + mid.r * .65) * .65);
        float straw = smoothstep(.5, .62, wide.r * .6 + big.g * .4 + (fine.g - .5) * .3) * flat_; vec3 strawC = mix(vec3(.33, .30, .13), vec3(.62, .55, .27), fine.g * .75 + mid.g * .3); dry = mix(dry, strawC, straw * .8);
        float stony = smoothstep(.6, .74, texture2D(uPat, vW.xz * .071 + .55).r + (mid.g - .5) * .2) * flat_; vec3 pebbleD = mix(vec3(.36, .33, .29), vec3(.72, .67, .58), texture2D(uPat, vW.xz * .7 + .15).g) * (.7 + .3 * smoothstep(.05, .3, grit.b)); dry = mix(dry, pebbleD, stony * smoothstep(.1, .28, grit.b + (fine.g - .5) * .3) * .62);
        float trail = 1. - smoothstep(.012, .034, abs(texture2D(uPat, vW.xz * .027 + .13).r - .5) + (fine.g - .5) * .012); dry = mix(dry, mix(vec3(.62, .50, .34), vec3(.78, .66, .47), fine.g), trail * flat_ * .75);
        vec4 fleck = texture2D(uPat, vW.xz * 2.1 + .37); float litter = smoothstep(.5, .68, texture2D(uPat, vW.xz * .09 + .8).r) * step(.72, fleck.b) * flat_; dry = mix(dry, mix(vec3(.45, .22, .10), vec3(.70, .42, .16), fleck.r), litter * .8 * (1. - trail));
        // 풀: 물이 닿은 곳부터 얼룩얼룩 번진다
        float grow = smoothstep(.0, .34, life * 1.35 - (mid.r * .55 + fine.g * .45) * .62); vec3 grass = mix(uGrassA, uGrassB, clamp(big.g * .45 + mid.r * .5 + fine.g * .45 - .22, 0., 1.));
        vec3 c = mix(dry, grass, grow * smoothstep(.62, .3, steep + (fine.g - .5) * .16));
        // 비탈은 흙벽, 더 가파르면 돌
        vec4 broad = texture2D(uPat, side * vec2(.13, .21) + .17), rub = texture2D(uPat, side * vec2(.55, .8) + broad.rg * .22); float bed0 = smoothstep(.35, .65, texture2D(uPat, vec2(side.x * .035 + .1, side.y * .42 + broad.r * .16)).r); vec3 bank = mix(mix(vec3(.27, .19, .12), vec3(.43, .315, .20), broad.r), mix(vec3(.40, .33, .25), vec3(.56, .47, .35), rub.r), bed0) * (.9 + .16 * rub.g); bank = mix(bank, bank * vec3(.8, .86, .8) + vec3(.02, .03, .0), smoothstep(.55, .75, broad.g + .1)); c = mix(c, bank, smoothstep(.16, .42, steep + (mid.g - .5) * .18) * (1. - grow * .45));
        // 갓 파낸 자리와 갓 쌓은 흙
        float cut = smoothstep(.015, .09, dug), heap = smoothstep(.015, .09, -dug); vec3 fresh = mix(vec3(.30, .195, .125), vec3(.44, .30, .195), fine.g); c = mix(c, fresh, cut * (1. - grow * .5)); c = mix(c, mix(vec3(.47, .33, .21), vec3(.66, .49, .32), fine.g), heap * (1. - grow * .7));
        // 바위, 모래, 논바닥, 마당, 다듬은 돌, 연못 바닥
        vec3 stone = mix(vec3(.36, .37, .39), vec3(.64, .63, .61), clamp(wall.r * .6 + fine.g * .55 - .08, 0., 1.)) * (.82 + .18 * smoothstep(.0, .12, texture2D(uPat, side * .16 + vW.xz * .1).b)); stone = mix(stone, uGrassA * 1.1, smoothstep(.5, .72, big.r + life * .3 - steep * .5) * .75); gStone = smoothstep(.25, .6, vA.x); c = mix(c, stone, gStone);
        float ripple = .5 + .5 * sin(vW.x * 17. + vW.z * 9. + mid.r * 9.); vec3 sand = mix(vec3(.80, .67, .45), vec3(.93, .82, .60), fine.g * .6 + ripple * .3); c = mix(c, sand, smoothstep(.2, .8, vA.y + (mid.g - .5) * .5) * (1. - gStone) * (1. - grow * .5));
        vec3 mudC = mix(vec3(.25, .18, .125), vec3(.36, .265, .18), fine.g) * (.8 + .2 * crack); c = mix(c, mudC, smoothstep(.4, .7, vA.z));
        vec3 yard = mix(vec3(.50, .395, .27), vec3(.63, .51, .36), fine.g); c = mix(c, yard, smoothstep(.3, .8, vA.w + (mid.g - .5) * .3) * .9);
        vec2 br = vW.xz * vec2(3.4, 5.2); br.x += step(.5, fract(br.y * .5)) * .5; vec2 bf = abs(fract(br) - .5); float joint = smoothstep(.5, .42, max(bf.x, bf.y)); vec3 slab = mix(vec3(.44, .44, .45), vec3(.66, .65, .62), texture2D(uPat, floor(br) * .173).r * .8 + fine.g * .3) * (.45 + joint * .55); c = mix(c, slab, smoothstep(.4, .7, vB.x));
        vec3 pebble = mix(vec3(.38, .36, .31), vec3(.62, .58, .5), texture2D(uPat, vW.xz * .8).b) * .9; c = mix(c, pebble, smoothstep(.4, .7, vB.y));
        vec3 snow = mix(vec3(.62, .77, .88), vec3(.93, .97, 1.), clamp(mid.r * .8 + fine.g * .3, 0., 1.)) * (.8 + .2 * smoothstep(0., .12, texture2D(uPat, vW.xz * .45).b)); float icy = smoothstep(.05, .5, ice + (mid.g - .5) * .3 * step(.01, ice)); c = mix(c, snow, icy);
        // 젖으면 어둡고, 물 밑에는 빛무늬가 어른거린다
        c *= mix(1., .58, wet * (1. - icy)); float under = smoothstep(.004, .03, depth); vec3 silt = mix(vec3(.30, .27, .20), vec3(.52, .47, .36), clamp(fine.g * .6 + mid.r * .5, 0., 1.)); c = mix(c, silt, under * .82 * (1. - max(gStone, max(smoothstep(.4, .7, vB.x), icy)))); vec2 cu = vW.xz * .62; float ca = texture2D(uPat, cu + vec2(uT * .018, uT * .011)).a * texture2D(uPat, cu * 1.27 - vec2(uT * .014, -uT * .016)).a; c *= 1. + under * ca * .9 * smoothstep(.03, .16, depth) * exp(-depth * 2.);
        // 붓을 대고 있을 때만 높이가 같은 곳을 잇는 선이 보인다
        float lv = vW.y * 10., lw = fwidth(lv), line = 1. - smoothstep(lw * .6, lw * 1.6, abs(fract(lv - .5) - .5)); float heavy = 1. - smoothstep(lw * .8, lw * 2., abs(fract(lv * .2 - .5) - .5) * 5.); c = mix(c, vec3(1., .97, .88), line * uLine * (.2 + heavy * .28) * (1. - under * .5));
        float rd = length(vW.xz - uBrush.xy), rw = fwidth(rd); c = mix(c, vec3(1., .98, .9), uBrush.z * (1. - smoothstep(rw * .8, rw * 2.2, abs(rd - .34))) * .85); c *= 1. - uBrush.z * .12 * smoothstep(.36, .3, rd);
        c *= clamp(1. - vL.x * 0. - smoothstep(0., .05, vL.x) * .28, .5, 1.); // 움푹한 곳의 그늘
        diffuseColor.rgb = c; gRough = mix(mix(.96, .62, wet), .35, icy); gBump = vec3(fine.g - .5, 0., mid.g - .5);`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = gRough;")
      .replace("#include <normal_fragment_maps>", `{ float e = .012; float a0 = fine.g, a1 = texture2D(uPat, (skin + vec2(e, 0.)) * 1.3).g, a2 = texture2D(uPat, (skin + vec2(0., e)) * 1.3).g; vec3 gr = vec3(a1 - a0, 0., a2 - a0) / e * .013 * (1. - .8 * smoothstep(.12, .4, 1. - vN.y)); float b0 = wall.b, b1 = texture2D(uPat, (side + vec2(e, 0.)) * .62).b, b2 = texture2D(uPat, (side + vec2(0., e)) * .62).b; gr += vec3(b1 - b0, b2 - b0, b1 - b0) / e * .008 * gStone; normal = normalize(normal - (viewMatrix * vec4(gr, 0.)).xyz); }`);
  };
  const ground = new THREE.Mesh(g, soil); ground.receiveShadow = true; ground.frustumCulled = false; scene.add(ground);
  const deep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); deep.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + GLSL_GRID).replace("#include <begin_vertex>", "vec3 transformed = vec3(position.x, landAt(gridOf(position.xz)).x, position.z);"); }; // 그림자는 성긴 그물로 드리운다. 눈에 띄는 차이 없이 삼각형을 크게 아낀다
  const lite = new THREE.BufferGeometry(), I = []; for (let y = 0; y < H - 1; y += 2) for (let x = 0; x < W - 1; x += 2) { const a = y * W + x, r = Math.min(2, W - 1 - x), b = Math.min(2, H - 1 - y) * W; I.push(a, a + b, a + r, a + r, a + b, a + b + r); } lite.setAttribute("position", g.attributes.position); lite.setIndex(I);
  const caster = new THREE.Mesh(lite, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); caster.castShadow = true; caster.frustumCulled = false; caster.customDepthMaterial = deep; scene.add(caster);

  // ---------- 물 ----------
  const wetM = new THREE.MeshStandardMaterial({ transparent: true, roughness: .12, metalness: 0, depthWrite: false });
  wetM.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", VERT).replace("#include <beginnormal_vertex>", `vec2 cell = gridOf(position.xz); vec4 q = waterAt(cell), lnd = landAt(cell); float hx0 = waterAt(cell - vec2(1, 0)).x, hx1 = waterAt(cell + vec2(1, 0)).x, hy0 = waterAt(cell - vec2(0, 1)).x, hy1 = waterAt(cell + vec2(0, 1)).x; vec3 objectNormal = normalize(vec3(hx0 - hx1, 2. * CELL, hy0 - hy1));`)
      .replace("#include <begin_vertex>", "vec3 transformed = vec3(position.x, q.x, position.z); vQ = vec4(q.x - lnd.x, q.yzw); vM = texelFetch(uMore, cellOf(cell), 0); vW = transformed; vN = objectNormal;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      uniform sampler2D uPat; uniform float uT, uCalm; uniform vec3 uSky, uHaze, uShallow, uDeepC; varying vec4 vQ, vM; varying vec3 vW, vN; vec3 gWave; float gFoam, gFres;
      float flowing(vec2 p, vec2 v, float s, int ch){ float ph = uT * .55; float a = fract(ph), b = fract(ph + .5); vec4 A = texture2D(uPat, (p - v * (a - .5) * 1.8) * s), B = texture2D(uPat, (p - v * (b - .5) * 1.8) * s + .37); float w = abs(1. - 2. * a); return ch == 0 ? mix(A.a, B.a, w) : mix(A.g, B.g, w); }`)
      .replace("#include <map_fragment>", `
        float dep = vQ.x; if (dep < .0015) discard; vec2 v = vQ.zw; float sp = length(v); vec2 dir = v / max(sp, .001); float fall = smoothstep(.16, .5, 1. - vN.y + sp * .03); vec2 vv = dir * min(sp, 2.2);
        float e = .03; float w0 = flowing(vW.xz, vv, .5, 0), w1 = flowing(vW.xz + vec2(e, 0.), vv, .5, 0), w2 = flowing(vW.xz + vec2(0., e), vv, .5, 0); float r0 = flowing(vW.xz, vv, 1.35, 1), r1 = flowing(vW.xz + vec2(e, 0.), vv, 1.35, 1), r2 = flowing(vW.xz + vec2(0., e), vv, 1.35, 1);
        float still = mix(.03, 1., smoothstep(.04, .8, sp)); gWave = (vec3(w1 - w0, 0., w2 - w0) * .045 + vec3(r1 - r0, 0., r2 - r0) * .05) / e * still;
        // 여울과 낙차의 흰 거품, 물가의 얇은 테
        vec2 ax = abs(vN.xz) / max(abs(vN.x) + abs(vN.z), .001); ax = ax * ax / dot(ax, ax); float down = vW.y * .34 + uT * .62; float s1 = texture2D(uPat, vec2(vW.x * 1.15, down)).g * ax.y + texture2D(uPat, vec2(vW.z * 1.15 + .4, down)).g * ax.x, s2 = texture2D(uPat, vec2(vW.x * 2.7, down * 1.7)).r * ax.y + texture2D(uPat, vec2(vW.z * 2.7 + .2, down * 1.7)).r * ax.x; float veil = smoothstep(.3, .72, s1 * .62 + s2 * .38 + .06);
        float churn = smoothstep(1.05, 2.6, sp) * smoothstep(.26, .05, dep) * (1. - fall); float foam = smoothstep(.6, .26, r0 * .5 + w0 * .34 + .38 - churn * .55) * smoothstep(.12, .5, churn); float edge = fwidth(dep) + .0008; float rim = smoothstep(edge * 3.2 + .007, edge + .004, dep) * .62 * (1. - fall); gFoam = clamp(max(foam, fall * (.12 + veil * .85)) + rim, 0., .95);
        float mud = clamp(vM.y * 2.6, 0., 1.); vec3 body = mix(uShallow, uDeepC, 1. - exp(-dep * 5.2)); body = mix(body, mix(vec3(.60, .43, .25), vec3(.40, .27, .15), 1. - exp(-dep * 5.)), mud);
        float a = 1. - exp(-dep * mix(9.5, 26., mud)); a = mix(a, 1., .36) * smoothstep(.001, .026, dep);
        diffuseColor = vec4(mix(body, vec3(.96, .985, 1.), gFoam), max(a, gFoam * smoothstep(.0015, .012, dep)));`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(.16, .8, gFoam);")
      .replace("#include <normal_fragment_maps>", "normal = normalize(normal - (viewMatrix * vec4(gWave, 0.)).xyz * (1. - gFoam * .6));")
      .replace("#include <opaque_fragment>", `gFres = (pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.) * .8 + .07) * (1. - gFoam); vec3 rn = reflect(-normalize(vViewPosition), normal); outgoingLight += mix(uHaze, uSky, clamp(rn.y * .9 + .1, 0., 1.)) * gFres; diffuseColor.a = max(diffuseColor.a, gFres * smoothstep(.002, .02, vQ.x));\n#include <opaque_fragment>`);
  };
  const sea = new THREE.Mesh(g, wetM); sea.receiveShadow = true; sea.frustumCulled = false; sea.renderOrder = 2; scene.add(sea);

  // ---------- 단면과 가장자리 폭포 ----------
  const ring = []; for (let x = 0; x < W; x++) ring.push([x, H - 1, 0, 1]); for (let y = H - 1; y >= 0; y--) ring.push([W - 1, y, 1, 0]); for (let x = W - 1; x >= 0; x--) ring.push([x, 0, 0, -1]); for (let y = 0; y < H; y++) ring.push([0, y, -1, 0]);
  const strip = (rows) => { const P = [], C = [], O = [], I = [], n = ring.length; ring.forEach(([x, y, a, b]) => { for (let r = 0; r <= rows; r++) { P.push(wx(x), r / rows, wz(y)); C.push(x, y); O.push(a, b); } }); for (let i = 0; i < n - 1; i++) { if (ring[i][2] !== ring[i + 1][2]) continue; for (let r = 0; r < rows; r++) { const a = i * (rows + 1) + r, b = a + rows + 1; I.push(a, a + 1, b, b, a + 1, b + 1); } } const s = new THREE.BufferGeometry(); s.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); s.setAttribute("cell", new THREE.Float32BufferAttribute(C, 2)); s.setAttribute("face", new THREE.Float32BufferAttribute(O, 2)); s.setIndex(I); return s; };
  const cutM = new THREE.MeshStandardMaterial({ roughness: .95 });
  cutM.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${GLSL_GRID}\nattribute vec2 cell, face; varying vec3 vW; varying float vTop, vLife; varying vec2 vS;`).replace("#include <beginnormal_vertex>", "vec4 lnd = landAt(cell); vec3 objectNormal = vec3(face.x, 0., face.y);").replace("#include <begin_vertex>", `vec3 transformed = vec3(position.x, mix(lnd.x, ${DEEP.toFixed(2)}, position.y), position.z); vW = transformed; vTop = lnd.x; vLife = lnd.y; vS = vec2(abs(face.x) > .5 ? position.z + 31. : position.x, transformed.y);`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uPat; uniform vec3 uGrassA, uGrassB; varying vec3 vW; varying float vTop, vLife; varying vec2 vS; float gH;")
      .replace("#include <map_fragment>", `
        vec4 big = texture2D(uPat, vS * .12), mid = texture2D(uPat, vS * .5 + .2), fine = texture2D(uPat, vS * 1.7); float down = vTop - vW.y, y = vW.y + (big.r - .5) * .34;
        vec3 top = mix(vec3(.12, .075, .05), vec3(.23, .15, .095), fine.g), soilC = mix(vec3(.33, .19, .10), vec3(.47, .29, .16), fine.g * .6 + mid.r * .4), clay = mix(vec3(.46, .29, .17), vec3(.60, .41, .25), fine.g * .4 + mid.r * .5), base = mix(vec3(.20, .205, .23), vec3(.36, .355, .36), mid.r * .6 + fine.g * .5);
        float l1 = smoothstep(.26, .33, down + (mid.r - .5) * .22); vec3 c = mix(top, soilC, l1);
        float st = smoothstep(.10, .24, texture2D(uPat, vS * vec2(.52, .62)).b) * smoothstep(.45, .62, texture2D(uPat, floor(vS * vec2(7.3, 8.7) * 1.) * .0137).r + .1 * mid.g); float sb = smoothstep(.62, .5, y) * smoothstep(.02, .16, y); vec3 rockC = mix(vec3(.36, .34, .32), vec3(.62, .58, .52), mid.r) * (.75 + .25 * fine.g); 
        c = mix(c, clay, smoothstep(.42, .36, y)); c = mix(c, rockC, st * sb * l1); float seam = smoothstep(.05, .0, abs(y - .4)) * .25; c *= 1. - seam;
        float bed = smoothstep(-.3, -.36, y); vec3 slab = base * (.6 + .4 * smoothstep(.02, .14, texture2D(uPat, vS * vec2(.22, .5)).b)); c = mix(c, slab, bed);
        // 뿌리: 위에서 가늘게 내려온다
        float rx = vS.x * 2.6 + (texture2D(uPat, vec2(vS.x * .2, vS.y * .35)).r - .5) * 2.4 * down * 2.; float id = floor(rx); float len = .15 + texture2D(uPat, vec2(id * .137, .4)).r * .75; float root = smoothstep(.085, .03, abs(fract(rx) - .5) * (1. + down * 1.2)) * smoothstep(len, len * .55, down); c = mix(c, vec3(.60, .46, .31), root * .55);
        float turf = smoothstep(.10, .06, down + (texture2D(uPat, vec2(vS.x * 2.2, .3)).g - .5) * .13); c = mix(c, mix(mix(vec3(.50, .40, .24), vec3(.62, .52, .32), fine.g), mix(uGrassA, uGrassB, fine.g), smoothstep(.12, .4, vLife)), turf);
        c *= mix(1., .7, smoothstep(.0, -1., vW.y)); gH = mid.b; diffuseColor.rgb = c;`)
      .replace("#include <normal_fragment_maps>", "{ float e = .012; vec2 k = vS * .52; float a0 = texture2D(uPat, k).b, a1 = texture2D(uPat, k + vec2(e, 0.)).b, a2 = texture2D(uPat, k + vec2(0., e)).b, f0 = texture2D(uPat, vS * 1.7).g, f1 = texture2D(uPat, vS * 1.7 + vec2(e * 2., 0.)).g, f2 = texture2D(uPat, vS * 1.7 + vec2(0., e * 2.)).g; vec2 q = -vec2(a1 - a0, a2 - a0) * .5 - vec2(f1 - f0, f2 - f0) * .8; normal = normalize(normal - vec3(q.x, q.y, 0.) * .32); }");
  };
  const cut = new THREE.Mesh(strip(12), cutM); cut.receiveShadow = true; cut.frustumCulled = false; scene.add(cut);

  const fall = field(W, H), fallM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...u, uFall: { value: fall.t } },
    vertexShader: `${GLSL_GRID} uniform sampler2D uFall; attribute vec2 cell, face; varying float vA, vR, vMud; varying vec2 vS; void main(){ vec4 f = texelFetch(uFall, ivec2(cell), 0); float t = position.y * 1.05; vec3 p = vec3(position.x, f.y + .012 - t * t * 1.9 - t * .1, position.z); p.xz += face * (.02 + t * (.18 + min(f.x, .5) * .9)); vA = f.x; vMud = f.z; vR = position.y; vS = vec2(dot(position.xz, vec2(face.y, face.x)) , p.y); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: `uniform sampler2D uPat; uniform float uT; uniform vec3 uLight, uShallow; varying float vA, vR, vMud; varying vec2 vS; void main(){ float a = smoothstep(.002, .05, vA); if (a < .01) discard; float s = texture2D(uPat, vec2(vS.x * 1.1, vS.y * .16 + uT * .42)).g, s2 = texture2D(uPat, vec2(vS.x * 2.3, vS.y * .3 + uT * .7)).g; float k = smoothstep(.35, .7, s * .6 + s2 * .4 + vA * .5 - vR * .18); vec3 c = mix(uShallow * 1.2, vec3(.93, .97, 1.), .35 + k * .6); c = mix(c, vec3(.62, .46, .28), clamp(vMud * 2., 0., .8)); gl_FragColor = vec4(c * uLight, a * (.32 + k * .6) * smoothstep(1., .35, vR)); #include <colorspace_fragment>\n }`.replace("; #include", ";\n#include") });
  const falls = new THREE.Mesh(strip(10), fallM); falls.frustumCulled = false; falls.renderOrder = 3; scene.add(falls);

  // ---------- 규칙의 값을 옮겨 담기 ----------
  let seen = -1; const life = new Float32Array(N), damp = new Float32Array(N); let row = 0;
  return {
    life, ground, sea, land, water,
    /** 새 판: 흙의 종류를 부드럽게 번지게 해서 꼭짓점에 싣는다 */
    dress(s) { seen = -1; life.fill(0); damp.fill(0); const K = s.land.kind, A = kindA.array, B = kindB.array, near = (i, k) => { const x = i % W, y = (i / W) | 0; let n = 0, c = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const p = x + a, q = y + b; if (p < 0 || q < 0 || p >= W || q >= H) continue; c++; if (K[q * W + p] === k) n++; } return n / c; }; for (let i = 0; i < N; i++) { A[i * 4] = near(i, ROCK); A[i * 4 + 1] = near(i, SAND); A[i * 4 + 2] = near(i, FIELD); A[i * 4 + 3] = near(i, YARD); B[i * 4] = near(i, STONE); B[i * 4 + 1] = near(i, POND); } kindA.needsUpdate = kindB.needsUpdate = true; },
    /** 물이 닿은 땅에서 풀이 번진다. 한 번에 몇 줄씩만 셈한다 */
    grow(s, rows, rate) { const { d } = s.flow, K = s.land.kind; for (let n = 0; n < rows; n++) { const y = row; row = (row + 1) % H; for (let x = 0; x < W; x++) { const i = y * W + x, l = x ? damp[i - 1] : 0, r = x < W - 1 ? damp[i + 1] : 0, a = y ? damp[i - W] : 0, b = y < H - 1 ? damp[i + W] : 0; damp[i] = d[i] > .006 ? 1 : Math.max(damp[i] * .985, Math.max(l, r, a, b) - .085); const to = clamp(damp[i] * 1.5) * (K[i] === YARD || K[i] === STONE || K[i] === FIELD ? .3 : K[i] === SAND ? .7 : 1); life[i] += to > life[i] ? (to - life[i]) * rate : (to - life[i]) * rate * .02; } } },
    /** 화면에 쓸 물과 땅을 싣는다. 마른 칸에도 이웃 수면을 이어 두어야 물가가 매끈하다 */
    sync(s, force) {
      const { h, d, qx, qy, m, fall: F } = s.flow, A = water.a, M = more.a, G = land.a, first = s.first, muddy = s.flow.muddy;
      for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
        const a = i * 4, D = d[i], z = h[i];
        if (D > .004) { A[a] = z + D; const k = 1 / Math.max(D, .012); A[a + 2] = ((x ? qx[i - 1] : qx[i]) + qx[i]) * .5 * k; A[a + 3] = ((y ? qy[i - W] : qy[i]) + qy[i]) * .5 * k; }
        else { let n = 0, sum = 0, u1 = 0, v1 = 0; for (let b = y ? -1 : 0; b <= (y < H - 1 ? 1 : 0); b++) for (let c = x ? -1 : 0; c <= (x < W - 1 ? 1 : 0); c++) { const j = i + b * W + c; if (d[j] > .004) { n++; sum += h[j] + d[j]; u1 += A[j * 4 + 2]; v1 += A[j * 4 + 3]; } } if (n) { A[a] = Math.min(sum / n, z - .004); A[a + 2] = u1 / n; A[a + 3] = v1 / n; } else { A[a] = z - .06; A[a + 2] = A[a + 3] = 0; } }
        A[a + 1] = D; G[a] = z; G[a + 1] = life[i]; G[a + 2] += ((D > .004 ? 1 : 0) - G[a + 2]) * (D > .004 ? .3 : .012); G[a + 3] = s.ice[i]; M[a] = first[i] - z; M[a + 1] = muddy && D > .001 ? m[i] / D : 0;
      }
      water.t.needsUpdate = land.t.needsUpdate = more.t.needsUpdate = true;
      const Q = fall.a; for (const [x, y] of ring) { const i = y * W + x, a = i * 4; Q[a] = F[i]; Q[a + 1] = h[i] + d[i]; Q[a + 2] = M[a + 1]; } fall.t.needsUpdate = true;
      if (seen !== s.version || force) { seen = s.version; return true; } return false;
    },
  };
}

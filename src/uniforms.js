import { THREE } from "./gfx.js";
const c = (h) => ({ value: new THREE.Color(h) });
/** 땅, 물, 풀이 함께 쓰는 값 */
export const makeUniforms = () => ({ uLand: { value: null }, uWater: { value: null }, uMore: { value: null }, uPat: { value: null }, uT: { value: 0 }, uCalm: { value: 0 }, uLine: { value: 0 }, uBrush: { value: new THREE.Vector3(0, 0, 0) }, uSky: c(0xa9d0ee), uHaze: c(0xe9f0ea), uLight: c(0xffffff), uShallow: c(0x58b4cc), uDeepC: c(0x0b4a72), uGrassA: c(0x3a6a24), uGrassB: c(0x86a744), uEarthA: c(0x8f7650), uEarthB: c(0xc9ad7c) });

// Loads scanned CC0 materials into texture arrays and builds tileable noise.
import * as THREE from 'three';
import { Rng } from '../core/util';
import { TEX_LAYERS } from '../world/mesher';
import { get } from '../core/net';
export const ASSET = (p: string) => new URL('./assets/' + p, document.baseURI).href;
export async function bitmap(url: string, w?: number, h?: number) { const r = await get(url); return createImageBitmap(await r.blob(), w ? { resizeWidth: w, resizeHeight: h ?? w, resizeQuality: 'high' } : undefined); }
export async function arrayTex(urls: string[], w: number, h: number, srgb: boolean, aniso = 8): Promise<THREE.DataArrayTexture> {
  const data = new Uint8Array(w * h * 4 * urls.length), cv = new OffscreenCanvas(w, h), x = cv.getContext('2d', { willReadFrequently: true })!; const bm = await Promise.all(urls.map(u => bitmap(u, w, h).catch(() => null)));
  bm.forEach((b, i) => { if (!b) { data.fill(200, i * w * h * 4, (i + 1) * w * h * 4); return; } x.clearRect(0, 0, w, h); x.drawImage(b, 0, 0, w, h); b.close(); data.set(x.getImageData(0, 0, w, h).data, i * w * h * 4); });
  const t = new THREE.DataArrayTexture(data, w, h, urls.length); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; t.onUpdate = () => { (t.image as any).data = null; t.onUpdate = null; }; return t;
}
export function noiseTex(N = 256) { // four independent tileable fractal channels, the same on every start so that paving and stains stay where they are
  const r = new Rng(31525), d = new Uint8Array(N * N * 4); for (let c = 0; c < 4; c++) { const o = c === 3 ? [64] : [4, 8, 16, 32, 64], f = new Float32Array(N * N); let amp = 1, tot = 0; for (const p of o) { const g = new Float32Array(p * p); for (let i = 0; i < g.length; i++) g[i] = r.next(); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = (x / N) * p, v = (y / N) * p, i = u | 0, j = v | 0, a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), i1 = (i + 1) % p, j1 = (j + 1) % p; f[y * N + x] += amp * ((g[j * p + i] * (1 - s) + g[j * p + i1] * s) * (1 - t) + (g[j1 * p + i] * (1 - s) + g[j1 * p + i1] * s) * t); } tot += amp; amp *= .55; } let lo = 1e9, hi = -1e9; for (const v of f) { lo = Math.min(lo, v); hi = Math.max(hi, v); } for (let i = 0; i < f.length; i++) d[i * 4 + c] = ((f[i] - lo) / (hi - lo)) * 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
export interface Tex { a: THREE.DataArrayTexture; n: THREE.DataArrayTexture; ga: THREE.DataArrayTexture; gn: THREE.DataArrayTexture; gain: Float32Array; ggain: Float32Array }
export const GROUND = ['asphalt', 'asphaltold', 'dirt', 'soil', 'grass', 'grassdry', 'gravel', 'concrete', 'paversq', 'tuffgrey'];
/** mean albedo (sRGB) measured when the scans were packed; paintable layers are normalised by it */
const MEAN: Record<string, number[]> = { plaster: [176, 168, 156], oldplaster: [127, 115, 97], brokenplaster: [148, 130, 113], concrete: [141, 133, 112], shutter: [128, 131, 134], corrugated: [89, 88, 81], tile: [205, 198, 182], fabric: [78, 113, 142], wood: [83, 74, 63], sandstone: [146, 133, 104], floorconc: [86, 86, 84], stone: [177, 157, 122], marble: [172, 173, 182], tuffred: [79, 59, 50], tuffgrey: [111, 103, 93], paversq: [114, 96, 80], brickfloor: [94, 79, 67], chequer: [136, 125, 110], granite: [78, 78, 79], rawbrick: [172, 116, 83], mughalbrick: [130, 99, 80], redbrick: [142, 103, 80], peeled: [153, 126, 89], woodfine: [62, 25, 10], asphalt: [134, 129, 126], grass: [68, 92, 40], dirt: [182, 140, 100] };
const PAINTED: Record<string, number> = { plaster: .92, oldplaster: .86, brokenplaster: .86, concrete: .82, shutter: .8, corrugated: .75, tile: .92, fabric: .85, wood: .7, floorconc: .5 }, BOOST: Record<string, number> = { tuffred: 1.75, tuffgrey: 1.25, paversq: 1.25, brickfloor: 1.5, mughalbrick: 1.12, redbrick: 1.1, woodfine: 1.6, asphalt: .5, granite: 1.3 };
const lin = (v: number) => Math.pow(v / 255, 2.2);
export async function loadTextures(res = 512, gres = 1024): Promise<Tex> {
  const T = (n: string, k: string, r = res) => ASSET(`tex/${r > 512 ? '' : 'half/'}${n}_${k}.webp`), [a, n, ga, gn] = await Promise.all([arrayTex(TEX_LAYERS.map(l => T(l, 'a')), res, res, true), arrayTex(TEX_LAYERS.map(l => T(l, 'n')), res, res, false), arrayTex(GROUND.map(l => T(l, 'a', gres)), gres, gres, true, 16), arrayTex(GROUND.map(l => T(l, 'n', gres)), gres, gres, false, 16)]);
  const gain = new Float32Array(32 * 3).fill(1); TEX_LAYERS.forEach((l, i) => { for (let c = 0; c < 3; c++) gain[i * 3 + c] = PAINTED[l] ? PAINTED[l] / lin(MEAN[l][c]) : BOOST[l] ?? 1; }); return { a, n, ga, gn, gain, ggain: new Float32Array(1) };
}
/** decode through WebGL so colour under transparent pixels survives */
export function arrayFromBitmaps(b: ImageBitmap[], N: number, M = N) {
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { premultipliedAlpha: false })!; cv.width = cv.height = 1; const data = new Uint8Array(N * M * 4 * b.length), tx = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, tx); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  b.forEach((m, i) => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, m); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tx, 0); gl.readPixels(0, 0, N, M, gl.RGBA, gl.UNSIGNED_BYTE, data.subarray(i * N * M * 4, (i + 1) * N * M * 4)); m.close(); }); gl.getExtension('WEBGL_lose_context')?.loseContext();
  const t = new THREE.DataArrayTexture(data, N, M, b.length); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; t.onUpdate = () => { (t.image as any).data = null; t.onUpdate = null; }; return t;
}

// Parsed 1024 m data chunk: real building footprints, land use, trees. Used inside workers and for collision queries.
import { CHUNK, DATA, NX, NZ, X0, Z0 } from './geo';
import { inPoly } from './mesher';
import { loadPack, type Pack } from '../core/util';
import { CLEAR, MARKS } from './marks/list';
import { Rails } from './rails';
import { get } from '../core/net';

export const enum A { Lawn = 1, Flower, Farm, Wood, Cemetery, Bare, Plaza, Parking, Water, Pitch, Rail, Runway, Cut, Park = 16, Drain }
interface Ground { r: number[]; b: [number, number, number, number]; tree: boolean; all?: boolean }
let ground: Promise<{ g: Ground[]; rails: Rails }> | null = null;
/** land that belongs to landmarks and railways: ordinary buildings and trees on it are dropped as a chunk is read */
export function keepClear() {
  const add = (o: Ground[], r: number[], tree: boolean, all = false) => { const b: Ground['b'] = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < r.length; i += 2) { b[0] = Math.min(b[0], r[i]); b[2] = Math.max(b[2], r[i]); b[1] = Math.min(b[1], r[i + 1]); b[3] = Math.max(b[3], r[i + 1]); } o.push({ r, b, tree, all }); };
  return (ground ??= Promise.all([get(DATA + 'landmarks.json').then(r => r.json()), Rails.load()]).then(([d, rails]) => { const g: Ground[] = []; for (const [id, v] of Object.entries<any>(d.plans)) if (MARKS[id]) add(g, typeof v.ring[0] === 'number' ? v.ring : v.ring.flat(), true); for (const [x, z, hw, hd, yaw, tree, all] of CLEAR) { const c = Math.cos(yaw), s = Math.sin(yaw), r: number[] = []; for (const [a, b] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]) r.push(x + a * c + b * s, z - a * s + b * c); add(g, r, tree, all); } return { g, rails }; }));
}
function strip(p: Pack, K: { g: Ground[]; rails: Rails }) {
  const ox = p.meta.ox, oz = p.meta.oz, G = K.g.filter(q => q.b[0] < ox + 560 && q.b[2] > ox - 560 && q.b[1] < oz + 560 && q.b[3] > oz - 560); let rail = false; K.rails.each(ox - 520, oz - 520, ox + 520, oz + 520, () => { rail = true; }); if (!G.length && !rail) return;
  const at = (x: number, z: number, tree: boolean) => G.some(q => (!tree || q.tree) && x > q.b[0] && x < q.b[2] && z > q.b[1] && z < q.b[3] && inPoly(q.r, x, z)), bn: Uint8Array = p.bn, bv: Int16Array = p.bv, S = G.filter(q => q.all), touch = (o: number, m: number) => { const ring: number[] = []; for (let k = 0; k < m; k++) ring.push(bv[2 * (o + k)] / 20 + ox, bv[2 * (o + k) + 1] / 20 + oz); return S.some(q => { for (let k = 0; k < m; k++) if (inPoly(q.r, ring[2 * k], ring[2 * k + 1])) return true; const r = q.r; for (let a = 0; a <= 8; a++) for (let b = 0; b <= 5; b++) { const u = a / 8, v = b / 5, x = r[0] + (r[2] - r[0]) * u + (r[6] - r[0]) * v, z = r[1] + (r[3] - r[1]) * u + (r[7] - r[1]) * v; if (inPoly(ring, x, z)) return true; } return false; }); }, nb: number[] = [], nv: number[] = [], nh: number[] = [], ns: number[] = [], nm: Record<string, string> = {}, old = p.meta.names ?? {}; let o = 0;
  for (let i = 0; i < bn.length; i++) { const m = bn[i]; let sx = 0, sz = 0, hit = 0; for (let k = 0; k < m; k++) { const x = bv[2 * (o + k)] / 20 + ox, z = bv[2 * (o + k) + 1] / 20 + oz; sx += x / m; sz += z / m; if (at(x, z, false) || (rail && K.rails.blocks(x, z))) hit++; } let bad = hit * 2 >= m || (S.length > 0 && touch(o, m)) || at(sx, sz, false) || (rail && K.rails.blocks(sx, sz)); if (!bad && rail) for (let k = 0; k < m && !bad; k++) { const j = (k + 1) % m, ax = bv[2 * (o + k)] / 20 + ox, az = bv[2 * (o + k) + 1] / 20 + oz, bx = bv[2 * (o + j)] / 20 + ox, bz = bv[2 * (o + j) + 1] / 20 + oz, l = Math.hypot(bx - ax, bz - az); for (let s = 4; s < l && !bad; s += 4) bad = K.rails.nearest(ax + (bx - ax) * s / l, az + (bz - az) * s / l, 2.2).t >= 0; } if (!bad) { if (old[i]) nm[nb.length] = old[i]; nb.push(m); nh.push(p.bh[i]); ns.push(p.bs[i]); for (let k = 0; k < m * 2; k++) nv.push(bv[2 * o + k]); } o += m; }
  p.bn = new Uint8Array(nb); p.bv = new Int16Array(nv); p.bh = new Uint8Array(nh); p.bs = new Uint8Array(ns); p.meta.names = nm;
  const tv: number[] = [], tk: number[] = []; for (let i = 0; i < p.tk.length; i++) { const x = p.tv[2 * i] / 20 + ox, z = p.tv[2 * i + 1] / 20 + oz; if (at(x, z, true) || (rail && K.rails.blocks(x, z, true))) continue; tv.push(p.tv[2 * i], p.tv[2 * i + 1]); tk.push(p.tk[i]); } p.tv = new Int16Array(tv); p.tk = new Uint8Array(tk);
}
export class ChunkData {
  cx: number; cz: number; ox: number; oz: number; n: number; vo: Uint32Array; bv: Int16Array; bh: Uint8Array; bs: Uint8Array; names: Record<string, string>;
  c: Float32Array; area: Float32Array; rad: Float32Array; private go: Uint32Array; private gi: Uint32Array;
  ap: { type: number; ring: Float32Array; holes: Float32Array[]; b: [number, number, number, number] }[] = [];
  tv: Int16Array; tk: Uint8Array; edges: Uint32Array;
  constructor(p: Pack) {
    this.cx = p.meta.cx; this.cz = p.meta.cz; this.ox = p.meta.ox; this.oz = p.meta.oz; this.names = p.meta.names ?? {}; this.bv = p.bv; this.bh = p.bh; this.bs = p.bs; this.tv = p.tv; this.tk = p.tk; this.edges = p.e;
    const bn: Uint8Array = p.bn, n = (this.n = bn.length); this.vo = new Uint32Array(n + 1); for (let i = 0; i < n; i++) this.vo[i + 1] = this.vo[i] + bn[i];
    this.c = new Float32Array(n * 2); this.area = new Float32Array(n); this.rad = new Float32Array(n);
    const G = 32, W = CHUNK / G, cnt = new Uint32Array(W * W + 1), cells: number[][] = [];
    for (let i = 0; i < n; i++) {
      let sx = 0, sz = 0, a = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const s = this.vo[i], e = this.vo[i + 1], m = e - s;
      for (let k = s, j = e - 1; k < e; j = k++) { const x = this.bv[2 * k] / 20, z = this.bv[2 * k + 1] / 20, px = this.bv[2 * j] / 20, pz = this.bv[2 * j + 1] / 20, q = px * z - x * pz; a += q; sx += x; sz += z; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      this.area[i] = Math.abs(a) / 2; this.c[2 * i] = sx / m; this.c[2 * i + 1] = sz / m; this.rad[i] = Math.hypot(x1 - x0, z1 - z0) / 2;
      const l: number[] = []; const gx0 = Math.max(0, Math.floor((x0 + 512) / G)), gx1 = Math.min(W - 1, Math.floor((x1 + 512) / G)), gz0 = Math.max(0, Math.floor((z0 + 512) / G)), gz1 = Math.min(W - 1, Math.floor((z1 + 512) / G));
      for (let g = gz0; g <= gz1; g++) for (let f = gx0; f <= gx1; f++) { const q = g * W + f; cnt[q + 1]++; l.push(q); } cells.push(l);
    }
    for (let i = 0; i < W * W; i++) cnt[i + 1] += cnt[i]; this.go = cnt; const w = cnt.slice(); this.gi = new Uint32Array(cnt[W * W]); cells.forEach((l, i) => l.forEach(q => (this.gi[w[q]++] = i)));
    const an: Uint16Array = p.an, at: Uint8Array = p.at, av: Int16Array = p.av; let o = 0;
    for (let i = 0; i < an.length; i++) { const r = new Float32Array(an[i] * 2); for (let k = 0; k < r.length; k++) r[k] = av[o + k] / 20; o += r.length; if (at[i] & 128) this.ap[this.ap.length - 1]?.holes.push(r); else { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let k = 0; k < r.length; k += 2) { a = Math.min(a, r[k]); c = Math.max(c, r[k]); b = Math.min(b, r[k + 1]); d = Math.max(d, r[k + 1]); } this.ap.push({ type: at[i], ring: r, holes: [], b: [a, b, c, d] }); } }
  }
  ring(i: number): number[] { const r: number[] = []; for (let k = this.vo[i]; k < this.vo[i + 1]; k++) r.push(this.bv[2 * k] / 20, this.bv[2 * k + 1] / 20); return r; }
  /** building at chunk-local point, or -1 */
  bldg(x: number, z: number, skip = -1) {
    const f = Math.floor((x + 512) / 32), g = Math.floor((z + 512) / 32); if (f < 0 || g < 0 || f > 31 || g > 31) return -1; const q = g * 32 + f;
    for (let k = this.go[q]; k < this.go[q + 1]; k++) { const i = this.gi[k]; if (i === skip || Math.hypot(x - this.c[2 * i], z - this.c[2 * i + 1]) > this.rad[i] * 1.5) continue; let c = false; for (let a = this.vo[i], b = this.vo[i + 1] - 1; a < this.vo[i + 1]; b = a++) { const xi = this.bv[2 * a] / 20, zi = this.bv[2 * a + 1] / 20, xj = this.bv[2 * b] / 20, zj = this.bv[2 * b + 1] / 20; if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } if (c) return i; }
    return -1;
  }
  areaAt(x: number, z: number, type: number) { for (const a of this.ap) if (a.type === type && x >= a.b[0] && x <= a.b[2] && z >= a.b[1] && z <= a.b[3] && inPoly(a.ring, x, z) && !a.holes.some(h => inPoly(h, x, z))) return true; return false; }
  areas(x: number, z: number) { const r: number[] = []; for (const a of this.ap) if (x >= a.b[0] && x <= a.b[2] && z >= a.b[1] && z <= a.b[3] && inPoly(a.ring, x, z) && !a.holes.some(h => inPoly(h, x, z))) r.push(a.type); return r; }
}
export class ChunkStore {
  private m = new Map<number, Promise<ChunkData | null>>(); ready = new Map<number, ChunkData | null>();
  get(cx: number, cz: number): Promise<ChunkData | null> {
    if (cx < 0 || cz < 0 || cx >= NX || cz >= NZ) return Promise.resolve(null); const k = cz * NX + cx; let p = this.m.get(k);
    if (!p) { p = Promise.all([loadPack(`${DATA}chunks/${cx}_${cz}.bin`), keepClear()]).then(([q, K]) => { strip(q, K); return new ChunkData(q); }).catch(() => null); this.m.set(k, p); p.then(c => { this.ready.set(k, c); if (!c) this.m.delete(k); /* ask again next time */ }); } return p;
  }
  at(x: number, z: number) { return this.ready.get(Math.floor((z - Z0) / CHUNK) * NX + Math.floor((x - X0) / CHUNK)) ?? null; }
  /** any generic building at a world position (loaded chunks only) */
  blocked(x: number, z: number) { const c = this.at(x, z); return !!c && c.bldg(x - c.ox, z - c.oz) >= 0; }
  around(x0: number, z0: number, x1: number, z1: number) { const l: Promise<ChunkData | null>[] = []; for (let j = Math.floor((z0 - Z0) / CHUNK); j <= Math.floor((z1 - Z0) / CHUNK); j++) for (let i = Math.floor((x0 - X0) / CHUNK); i <= Math.floor((x1 - X0) / CHUNK); i++) l.push(this.get(i, j)); return Promise.all(l); }
}

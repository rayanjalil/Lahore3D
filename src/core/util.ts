// Shared math, hashing, RNG, events and the binary "pack" loader used by every data file.
export const TAU = Math.PI * 2;
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export const sat = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt);
export const wrapPi = (a: number) => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };
export const dampAngle = (a: number, b: number, k: number, dt: number) => a + wrapPi(b - a) * (1 - Math.exp(-k * dt));
export const hypot = (x: number, y: number) => Math.sqrt(x * x + y * y);

/** integer hash -> [0,1) */
export function hash(a: number, b = 0, c = 0): number {
  let h = (a | 0) * 374761393 + (b | 0) * 668265263 + (c | 0) * 2147483647;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; h = Math.imul(h, 2246822519); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
export class Rng {
  s: number;
  constructor(seed: number) { this.s = seed | 0 || 1; }
  next() { let t = (this.s += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(a: number, b: number) { return Math.floor(this.range(a, b + 1)); }
  chance(p: number) { return this.next() < p; }
  pick<T>(a: readonly T[]): T { return a[Math.floor(this.next() * a.length)]; }
  gauss() { return Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(TAU * this.next()); }
}

const TY: Record<string, any> = { u1: Uint8Array, i1: Int8Array, u2: Uint16Array, i2: Int16Array, u4: Uint32Array, i4: Int32Array, f4: Float32Array };
export type Pack = { meta: any } & Record<string, any>;
export function parsePack(buf: ArrayBuffer): Pack {
  const n = new DataView(buf).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n, out: Pack = { meta };
  for (const [k, [t, off, len]] of Object.entries(meta._ as Record<string, [string, number, number]>)) out[k] = new TY[t](buf, base + off, len);
  return out;
}
export async function loadPack(url: string): Promise<Pack> {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return parsePack(await r.arrayBuffer());
}

type Fn = (...a: any[]) => void;
export class Bus {
  private m = new Map<string, Fn[]>();
  on(k: string, f: Fn) { (this.m.get(k) ?? this.m.set(k, []).get(k)!).push(f); return () => this.off(k, f); }
  off(k: string, f: Fn) { const l = this.m.get(k); if (l) l.splice(l.indexOf(f) >>> 0, 1); }
  emit(k: string, ...a: any[]) { this.m.get(k)?.slice().forEach(f => f(...a)); }
}
export const rupees = (n: number) => 'Rs ' + Math.round(n).toLocaleString('en-PK');

/** growable typed buffers for mesh building */
export class F32 { a: Float32Array; n = 0; constructor(c = 4096) { this.a = new Float32Array(c); } need(k: number) { if (this.n + k > this.a.length) { const b = new Float32Array(Math.max(this.a.length * 2, this.n + k)); b.set(this.a); this.a = b; } } done() { return this.a.slice(0, this.n); } }
export class U32 { a: Uint32Array; n = 0; constructor(c = 4096) { this.a = new Uint32Array(c); } need(k: number) { if (this.n + k > this.a.length) { const b = new Uint32Array(Math.max(this.a.length * 2, this.n + k)); b.set(this.a); this.a = b; } } done() { return this.a.slice(0, this.n); } }
export class U8 { a: Uint8Array; n = 0; constructor(c = 4096) { this.a = new Uint8Array(c); } need(k: number) { if (this.n + k > this.a.length) { const b = new Uint8Array(Math.max(this.a.length * 2, this.n + k)); b.set(this.a); this.a = b; } } done() { return this.a.slice(0, this.n); } }

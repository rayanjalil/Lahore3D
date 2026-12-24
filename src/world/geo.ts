// Geography: projection, terrain and the real road graph. Workers and the main thread share this module,
// so the map, navigation, traffic and 3D world always agree on where things are.
import { clamp, hypot, loadPack, type Pack } from '../core/util';

export const LAT0 = 31.525, LON0 = 74.345, M_LAT = 110878.54321098051, M_LON = 94977.00174940124;
export const toWorld = (lat: number, lon: number): [number, number] => [(lon - LON0) * M_LON, -(lat - LAT0) * M_LAT];
export const toGeo = (x: number, z: number): [number, number] => [LAT0 - z / M_LAT, LON0 + x / M_LON];
export const CHUNK = 1024, X0 = -12288, Z0 = -11264, NX = 24, NZ = 22, TILE = 256;
export const BOUNDS = { x0: -11872, z0: -10533, x1: 11872, z1: 10533 };
export const DATA = new URL('./data/', typeof document !== 'undefined' ? document.baseURI : self.name || location.origin + '/').href;

export const enum Cls { Motorway, Trunk, Primary, Secondary, Tertiary, Street, Lane, Service, Pedestrian, Foot, Steps, Track, Busway }
export const F = { LINK: 1, ONEWAY: 2, BRIDGE: 4, TUNNEL: 8, ROUND: 16, PASSAGE: 32, DECK: 64, ALLEY: 128 } as const;
export const SPEED = [27, 22, 17, 14, 12, 8, 4.5, 5, 0, 0, 0, 4, 14]; // m/s free flow

export class Graph {
  names: [string, string][]; n: number; nn: number;
  a: Uint32Array; b: Uint32Array; cls: Uint8Array; flags: Uint8Array; lanes: Uint8Array; layer: Int8Array; name: Uint16Array; width: Uint8Array; med: Uint8Array;
  vo: Uint32Array; xy: Int32Array; h: Int16Array; nodes: Int32Array; nh: Int16Array; sig: Uint8Array;
  len: Float32Array; adjO: Uint32Array; adj: Uint32Array;
  private dem: Int16Array; private D: { x0: number; z0: number; step: number; w: number; h: number };
  private gO!: Uint32Array; private gE!: Uint32Array; private G = 128; private gw = 0; private gh = 0;

  constructor(p: Pack) {
    this.names = p.meta.names; this.D = p.meta.dem; this.dem = p.dem;
    this.a = p.a; this.b = p.b; this.cls = p.cls; this.flags = p.flags; this.lanes = p.lanes; this.layer = p.layer; this.name = p.name; this.width = p.width; this.med = p.med;
    this.vo = p.vo; this.xy = p.xy; this.h = p.h; this.nodes = p.nodes; this.nh = p.nh; this.sig = p.sig;
    this.n = this.a.length; this.nn = this.nodes.length / 2;
    this.len = new Float32Array(this.n);
    for (let e = 0; e < this.n; e++) { let L = 0; for (let i = this.vo[e]; i < this.vo[e + 1] - 1; i++) L += hypot(this.xy[2 * i + 2] - this.xy[2 * i], this.xy[2 * i + 3] - this.xy[2 * i + 1]); this.len[e] = L / 50; }
    this.adjO = new Uint32Array(this.nn + 1);
    for (let e = 0; e < this.n; e++) { this.adjO[this.a[e] + 1]++; this.adjO[this.b[e] + 1]++; }
    for (let i = 0; i < this.nn; i++) this.adjO[i + 1] += this.adjO[i];
    const c = this.adjO.slice(); this.adj = new Uint32Array(this.n * 2);
    for (let e = 0; e < this.n; e++) { this.adj[c[this.a[e]]++] = e; this.adj[c[this.b[e]]++] = e; }
  }
  static async load() { return new Graph(await loadPack(DATA + 'graph.bin')); }

  /** smooth base terrain in metres (from SRTM/ASTER derived tiles) */
  terrain(x: number, z: number) {
    const d = this.D, fx = clamp((x - d.x0) / d.step, 0, d.w - 1.001), fz = clamp((z - d.z0) / d.step, 0, d.h - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * d.w + i, m = this.dem;
    return ((m[k] * (1 - u) + m[k + 1] * u) * (1 - v) + (m[k + d.w] * (1 - u) + m[k + d.w + 1] * u) * v) / 100;
  }
  hw(e: number) { return this.width[e] / 20; }
  nx(i: number) { return this.nodes[2 * i] / 50; }
  nz(i: number) { return this.nodes[2 * i + 1] / 50; }
  other(e: number, n: number) { return this.a[e] === n ? this.b[e] : this.a[e]; }
  oneway(e: number) { return (this.flags[e] & F.ONEWAY) !== 0; }

  /** point + tangent + road height offset at arc length s */
  at(e: number, s: number, o: { x: number; z: number; dx: number; dz: number; h: number }) {
    let i = this.vo[e]; const end = this.vo[e + 1] - 1, xy = this.xy; s = Math.max(0, s) * 50;
    for (; i < end; i++) {
      const ax = xy[2 * i], az = xy[2 * i + 1], dx = xy[2 * i + 2] - ax, dz = xy[2 * i + 3] - az, L = Math.sqrt(dx * dx + dz * dz) || 1e-3;
      if (s <= L || i === end - 1) { const t = Math.min(1, s / L); o.x = (ax + dx * t) / 50; o.z = (az + dz * t) / 50; o.dx = dx / L; o.dz = dz / L; o.h = (this.h[i] + (this.h[i + 1] - this.h[i]) * t) / 100; return o; }
      s -= L;
    }
    return o;
  }

  buildGrid() {
    const G = this.G; this.gw = Math.ceil((NX * CHUNK) / G); this.gh = Math.ceil((NZ * CHUNK) / G);
    const cnt = new Uint32Array(this.gw * this.gh + 1), visit = (cb: (c: number, e: number) => void) => {
      for (let e = 0; e < this.n; e++) {
        let last = -1;
        for (let i = this.vo[e]; i < this.vo[e + 1] - 1; i++) {
          const ax = this.xy[2 * i] / 50, az = this.xy[2 * i + 1] / 50, bx = this.xy[2 * i + 2] / 50, bz = this.xy[2 * i + 3] / 50, n = Math.ceil(hypot(bx - ax, bz - az) / 60) || 1;
          for (let k = 0; k <= n; k++) { const c = this.cell(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n); if (c >= 0 && c !== last) { cb(c, e); last = c; } }
        }
      }
    };
    visit(c => cnt[c + 1]++); for (let i = 0; i < cnt.length - 1; i++) cnt[i + 1] += cnt[i];
    this.gO = cnt; const w = cnt.slice(); this.gE = new Uint32Array(cnt[cnt.length - 1]); visit((c, e) => { this.gE[w[c]++] = e; });
  }
  private cell(x: number, z: number) { const i = Math.floor((x - X0) / this.G), j = Math.floor((z - Z0) / this.G); return i < 0 || j < 0 || i >= this.gw || j >= this.gh ? -1 : j * this.gw + i; }
  /** unique edges whose polyline passes within r of a point (coarse) */
  near(x: number, z: number, r: number, out: Set<number> = new Set()) {
    if (!this.gO) this.buildGrid();
    for (let j = Math.floor((z - r - Z0) / this.G); j <= Math.floor((z + r - Z0) / this.G); j++) for (let i = Math.floor((x - r - X0) / this.G); i <= Math.floor((x + r - X0) / this.G); i++) {
      if (i < 0 || j < 0 || i >= this.gw || j >= this.gh) continue; const c = j * this.gw + i;
      for (let k = this.gO[c]; k < this.gO[c + 1]; k++) out.add(this.gE[k]);
    }
    return out;
  }
  /** nearest edge to a point; returns arc length, distance and side */
  nearest(x: number, z: number, r = 200, ok: (e: number) => boolean = () => true) {
    let best = { e: -1, s: 0, d: 1e9, x: 0, z: 0, side: 1 };
    for (const e of this.near(x, z, r)) {
      if (!ok(e)) continue; let s = 0;
      for (let i = this.vo[e]; i < this.vo[e + 1] - 1; i++) {
        const ax = this.xy[2 * i] / 50, az = this.xy[2 * i + 1] / 50, dx = this.xy[2 * i + 2] / 50 - ax, dz = this.xy[2 * i + 3] / 50 - az, L2 = dx * dx + dz * dz || 1e-6, L = Math.sqrt(L2), t = clamp(((x - ax) * dx + (z - az) * dz) / L2, 0, 1), px = ax + dx * t, pz = az + dz * t, d = hypot(x - px, z - pz);
        if (d < best.d) best = { e, s: s + t * L, d, x: px, z: pz, side: dx * (z - pz) - dz * (x - px) > 0 ? 1 : -1 };
        s += L;
      }
    }
    return best;
  }
}

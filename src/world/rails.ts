// Railways: the broad-gauge main line on ballast, and the elevated Orange Line on its piers. Workers build the geometry, the main thread runs the trains.
import { DATA } from './geo';
import { L, type Mesher } from './mesher';
import type { F32 } from '../core/util';
import { get } from '../core/net';

/** Orange Line rail level above the street, metres */
export const DECK = 10.6;
export interface Track { k: number; tn: number; n: number; x: Float32Array; z: Float32Array; h: Float32Array; nx: Float32Array; nz: Float32Array; s: Float32Array }
export interface Station { x: number; z: number; en: string; ur: string; k: 'orange' | 'bus' | 'rail'; under: boolean }
const C = 64, key = (x: number, z: number) => Math.floor(x / C + 5000) * 10000 + Math.floor(z / C + 5000);
export class Rails {
  tracks: Track[] = []; stations: Station[] = []; private g = new Map<number, number[]>();
  constructor(j: any[], st: any[]) {
    this.stations = st.map(q => ({ x: q[0], z: q[1], en: q[2], ur: q[3], k: q[4], under: !!q[5] }));
    const ends = new Map<string, number>(), id = (p: number[]) => Math.round(p[0]) + ',' + Math.round(p[1]); for (const q of j) if (q.k === 1) for (const p of [q.pts[0], q.pts[q.pts.length - 1]]) ends.set(id(p), (ends.get(id(p)) ?? 0) | (q.tn ? 4 : q.br ? 1 : 2));
    const eh = (p: number[]) => { const m = ends.get(id(p)) ?? 0; return m & 1 ? DECK : m & 4 ? -5 : 0; };
    for (const q of j) {
      const P: number[][] = [q.pts[0]], step = q.k ? 14 : 18; for (let i = 1; i < q.pts.length; i++) { const a = q.pts[i - 1], b = q.pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .05) continue; const m = Math.ceil(l / step); for (let k = 1; k <= m; k++) P.push([a[0] + (b[0] - a[0]) * k / m, a[1] + (b[1] - a[1]) * k / m]); }
      const n = P.length; if (n < 2) continue; const t: Track = { k: q.k, tn: q.tn, n, x: new Float32Array(n), z: new Float32Array(n), h: new Float32Array(n), nx: new Float32Array(n), nz: new Float32Array(n), s: new Float32Array(n) }; for (let i = 0; i < n; i++) { t.x[i] = P[i][0]; t.z[i] = P[i][1]; if (i) t.s[i] = t.s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); }
      const ha = eh(P[0]), hb = eh(P[n - 1]); for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = t.x[b] - t.x[a], dz = t.z[b] - t.z[a], l = Math.hypot(dx, dz) || 1; t.nx[i] = dz / l; t.nz[i] = -dx / l; t.h[i] = !q.k ? 0 : q.tn ? -7 : q.br ? DECK : ha + (hb - ha) * t.s[i] / t.s[n - 1]; }
      const ti = this.tracks.push(t) - 1; for (let i = 0; i < n - 1; i++) { const k = key((t.x[i] + t.x[i + 1]) / 2, (t.z[i] + t.z[i + 1]) / 2); (this.g.get(k) ?? this.g.set(k, []).get(k)!).push(ti, i); }
    }
  }
  private static p: Promise<Rails> | null = null;
  static load() { const j = (f: string) => get(DATA + f).then(r => r.json()); return (Rails.p ??= Promise.all([j('rail.json'), j('stations.json')]).then(([a, b]) => new Rails(a, b))); }
  /** visit track pieces whose middle lies within a box */
  each(x0: number, z0: number, x1: number, z1: number, f: (t: Track, i: number, ti: number) => void) { for (let x = Math.floor(x0 / C) * C; x < x1 + C; x += C) for (let z = Math.floor(z0 / C) * C; z < z1 + C; z += C) { const l = this.g.get(key(x + .5, z + .5)); if (l) for (let q = 0; q < l.length; q += 2) { const t = this.tracks[l[q]], i = l[q + 1], mx = (t.x[i] + t.x[i + 1]) / 2, mz = (t.z[i] + t.z[i + 1]) / 2; if (mx >= x0 && mx < x1 && mz >= z0 && mz < z1) f(t, i, l[q]); } } }
  /** closest track point: distance, tangent and height; k filters by kind */
  nearest(x: number, z: number, r: number, k = -1, skip = -1) { let best = { d: r, x: 0, z: 0, dx: 0, dz: 1, h: 0, t: -1 }; this.each(x - r - 10, z - r - 10, x + r + 10, z + r + 10, (t, i, ti) => { if ((k >= 0 && t.k !== k) || ti === skip) return; const ax = t.x[i], az = t.z[i], dx = t.x[i + 1] - ax, dz = t.z[i + 1] - az, L2 = dx * dx + dz * dz || 1e-6, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)), px = ax + dx * u, pz = az + dz * u, d = Math.hypot(px - x, pz - z), l = Math.sqrt(L2); if (d < best.d) best = { d, x: px, z: pz, dx: dx / l, dz: dz / l, h: t.h[i] + (t.h[i + 1] - t.h[i]) * u, t: ti }; }); return best; }
  /** ground a building or tree must keep off */
  blocks(x: number, z: number, tree = false) { const q = this.nearest(x, z, 7); return q.t >= 0 && (q.h > 3 ? q.d < 6 : q.h > -3 && q.d < (tree ? 3.2 : 3.6)); }

  /** one tile of track. T: ground height in tile coordinates, road: distance to the nearest street edge (negative = on the street) */
  build(M: Mesher, col: F32, lod: number, cx: number, cz: number, H: number, T: (x: number, z: number) => number, road: (x: number, z: number) => number) {
    const solid = (...v: number[]) => { if (lod) return; col.need(v.length); for (const q of v) col.a[col.n++] = q; };
    this.each(cx - H, cz - H, cx + H, cz + H, (t, i, ti) => {
      const j = i + 1, ax = t.x[i] - cx, az = t.z[i] - cz, bx = t.x[j] - cx, bz = t.z[j] - cz, ha = t.h[i], hb = t.h[j], l = t.s[j] - t.s[i], ya = T(ax, az) + ha, yb = T(bx, bz) + hb; if (t.tn || Math.max(ha, hb) < -3.5) return;
      const P = (e: number, o: number, y: number) => (e ? [bx + t.nx[j] * o, yb + y, bz + t.nz[j] * o] : [ax + t.nx[i] * o, ya + y, az + t.nz[i] * o]);
      const run = (p: number[], q = p) => { for (let k = 0; k < p.length - 2; k += 2) M.quad([...P(0, p[k], p[k + 1]), ...P(1, q[k], q[k + 1]), ...P(1, q[k + 2], q[k + 3]), ...P(0, p[k + 2], p[k + 3])], t.s[i], k); };
      const rails = (g: number, y0: number, y1: number, y2 = y0, y3 = y1) => { M.mat(L.Metal, [128, 112, 100]); for (const s of [-g, g]) { if (lod) run([s - .05, y1, s + .05, y1], [s - .05, y3, s + .05, y3]); else run([s - .036, y0, s - .036, y1, s + .036, y1, s + .036, y0], [s - .036, y2, s - .036, y3, s + .036, y3, s + .036, y2]); } };
      if (!t.k) {
        const ra = road(ax, az) < .8, rb = road(bx, bz) < .8, rm = road((ax + bx) / 2, (az + bz) / 2) < .5; if (!rm) { M.mat(L.Soil, [150, 140, 130]); run([-2.4, -.12, -1.7, .24, 1.7, .24, 2.4, -.12]); }
        rails(.838, ra ? .02 : .3, ra ? .14 : .47, rb ? .02 : .3, rb ? .14 : .47); if (!lod && !rm) { const yaw = Math.atan2(bx - ax, bz - az); M.mat(L.Concrete, [176, 168, 158]); for (let s = Math.ceil(t.s[i] / .66) * .66; s < t.s[j]; s += .66) { const u = (s - t.s[i]) / l; M.box(ax + (bx - ax) * u, ya + (yb - ya) * u + .22, az + (bz - az) * u, 2.6, .13, .27, yaw, 28); } } return;
      }
      const lo = Math.min(ha, hb) < 4.2, ba = lo ? -ha - .5 : -1.3, bb = lo ? -hb - .5 : -1.3, ea = lo ? ba : -.55, eb = lo ? bb : -.55; M.mat(L.Concrete, [214, 210, 202]);
      const prof = (b: number, e: number) => [lo ? -2.35 : -1.5, b, -2.35, e, -2.4, 1.05, -2.08, 1.05, -1.96, -.2, 1.96, -.2, 2.08, 1.05, 2.4, 1.05, 2.35, e, lo ? 2.35 : 1.5, b]; run(prof(ba, ea), prof(bb, eb)); if (!lo) run([1.5, -1.3, -1.5, -1.3]); rails(.7175, -.2, 0);
      if (lo) for (const o of [-2.4, 2.4]) { const a = P(0, o, ba), b = P(1, o, bb), c = P(1, o, 1.05), d = P(0, o, 1.05); solid(...a, ...b, ...c, ...a, ...c, ...d); }
      // piers every 27 m, one for both tracks where they run side by side
      if (lo) return; for (let s = Math.ceil(t.s[i] / 27) * 27; s < t.s[j]; s += 27) {
        const u = (s - t.s[i]) / l; let px = ax + (bx - ax) * u, pz = az + (bz - az) * u; const m = this.nearest(px + cx, pz + cz, 8.5, 1, ti); let gap = 0; if (m.t >= 0 && m.d > 2 && m.h > 4) { if (m.t < ti) continue; gap = m.d; px = (px + m.x - cx) / 2; pz = (pz + m.z - cz) / 2; }
        const dx = (bx - ax) / l, dz = (bz - az) / l; for (const o of [0, 2.5, -2.5, 5, -5]) if (road(px + dx * o, pz + dz * o) > .7) { px += dx * o; pz += dz * o; break; } const y = T(px, pz), top = DECK - 1.3; M.mat(L.Concrete, [206, 201, 192]); M.cyl(px, y - .5, pz, .98, top - 1.1, lod ? 8 : 14, false); const w = gap / 2 + 1.9; M.at(px, y + top - 1.75, pz, Math.atan2(dx, dz)); for (const f of [1, -1]) M.quad(f > 0 ? [-1.1, 0, 1, 1.1, 0, 1, w, 1.75, 1.1, -w, 1.75, 1.1] : [1.1, 0, -1, -1.1, 0, -1, -w, 1.75, -1.1, w, 1.75, -1.1]); M.quad([1.1, 0, 1, 1.1, 0, -1, w, 1.75, -1.1, w, 1.75, 1.1]); M.quad([-1.1, 0, -1, -1.1, 0, 1, -w, 1.75, 1.1, -w, 1.75, -1.1]); M.quad([-w, 1.75, 1.1, w, 1.75, 1.1, w, 1.75, -1.1, -w, 1.75, -1.1]); M.reset();
        if (!lod) for (let q = 0; q < 6; q++) { const a = q / 6 * 6.28319, b = (q + 1) / 6 * 6.28319, x0 = px + Math.sin(a), z0 = pz + Math.cos(a), x1 = px + Math.sin(b), z1 = pz + Math.cos(b); solid(x0, y - 1, z0, x1, y - 1, z1, x1, y + 6, z1, x0, y - 1, z0, x1, y + 6, z1, x0, y + 6, z0); }
      }
    });
  }
}

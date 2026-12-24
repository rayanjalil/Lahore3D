// Traffic lights: neighbouring lights of one junction share a cycle, opposite approaches go together.
import type { Graph } from '../world/geo';
import { signalled, type RoadGeo } from '../world/roads';
import { hash } from '../core/util';
const T = 64;
export class Signals {
  time = 0; private c = new Map<number, { ref: number; off: number } | null>(); private g: Graph;
  constructor(private rg: RoadGeo) { this.g = rg.g; }
  private info(n: number) {
    let r = this.c.get(n); if (r !== undefined) return r; if (!signalled(this.rg, n)) { this.c.set(n, null); return null; }
    const g = this.g, x = g.nx(n), z = g.nz(n), seen = new Set<number>([n]); let lead = n; for (const e of g.near(x, z, 75)) for (const m of [g.a[e], g.b[e]]) if (!seen.has(m)) { seen.add(m); if (m < lead && Math.hypot(g.nx(m) - x, g.nz(m) - z) < 75 && signalled(this.rg, m)) lead = m; }
    let w = 0, ref = 0; const q = this.rg.node(lead); q.edges.forEach((e, i) => { const v = g.hw(e) + (4 - g.cls[e]); if (v > w) { w = v; ref = q.dir[i]; } }); r = { ref, off: hash(lead, 77) * T }; this.c.set(n, r); return r;
  }
  has(n: number) { return this.info(n) !== null; }
  /** 0 green, 1 amber, 2 red for traffic arriving at node n along edge e */
  state(n: number, e: number): 0 | 1 | 2 {
    const i = this.info(n); if (!i) return 0; const q = this.rg.node(n), k = q.edges.indexOf(e); if (k < 0) return 0; let a = Math.abs(q.dir[k] - i.ref) % Math.PI; if (a > Math.PI / 2) a = Math.PI - a; const t = (this.time + i.off + (a > Math.PI / 4 ? T / 2 : 0)) % T; return t < 27 ? 0 : t < 30 ? 1 : 2;
  }
}

// Turns the road graph into street geometry: carriageways, junctions, kerbs, footpaths, medians, flyovers, underpasses.
import { Cls, F, type Graph } from './geo';
import { L, type Mesher, type RGB } from './mesher';
import { clamp, F32, U32, U8, hash, smooth } from '../core/util';

export class RoadMesh { // separate vertex format consumed by the road material
  pos = new F32(1 << 14); uv = new F32(1 << 13); a = new F32(1 << 13); m = new U8(1 << 13); idx = new U32(1 << 14);
  v(x: number, y: number, z: number, across: number, along: number, toA: number, toB: number, hw: number, cls: number, flags: number, lanes: number) {
    const i = this.pos.n / 3; this.pos.need(3); this.pos.a[this.pos.n++] = x; this.pos.a[this.pos.n++] = y; this.pos.a[this.pos.n++] = z; this.uv.need(2); this.uv.a[this.uv.n++] = across; this.uv.a[this.uv.n++] = along;
    this.a.need(2); this.a.a[this.a.n++] = toA; this.a.a[this.a.n++] = toB; this.m.need(4); this.m.a[this.m.n++] = Math.round(hw * 10); this.m.a[this.m.n++] = cls; this.m.a[this.m.n++] = flags; this.m.a[this.m.n++] = lanes; return i;
  }
  tri(a: number, b: number, c: number) { this.idx.need(3); this.idx.a[this.idx.n++] = a; this.idx.a[this.idx.n++] = b; this.idx.a[this.idx.n++] = c; }
  done() { return { pos: this.pos.done(), uv: this.uv.done(), a: this.a.done(), m: this.m.done(), idx: this.idx.done() }; }
}
export interface NodeGeo { edges: number[]; dir: number[]; trim: number[]; corner: [number, number, boolean][] }
const walk = (c: number) => c === Cls.Foot || c === Cls.Steps;

/** cached junction shapes */
export class RoadGeo {
  private cache = new Map<number, NodeGeo>();
  constructor(public g: Graph) { }
  dirAt(e: number, n: number): [number, number] {
    const g = this.g, fw = g.a[e] === n, i0 = g.vo[e], i1 = g.vo[e + 1] - 1; let i = fw ? i0 : i1; const x = g.xy[2 * i], z = g.xy[2 * i + 1]; let dx = 0, dz = 0;
    for (; fw ? i < i1 : i > i0;) { i += fw ? 1 : -1; dx = g.xy[2 * i] - x; dz = g.xy[2 * i + 1] - z; if (dx * dx + dz * dz > 40000) break; }
    const l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l];
  }
  node(n: number): NodeGeo {
    let r = this.cache.get(n); if (r) return r; const g = this.g, E: { e: number; a: number; d: [number, number]; w: number }[] = [];
    for (let k = g.adjO[n]; k < g.adjO[n + 1]; k++) { const e = g.adj[k]; if (walk(g.cls[e]) || E.some(q => q.e === e)) continue; const d = this.dirAt(e, n); E.push({ e, a: Math.atan2(d[1], d[0]), d, w: g.hw(e) }); }
    E.sort((p, q) => p.a - q.a); const k = E.length, x = g.nx(n), z = g.nz(n), trim = new Array(k).fill(0), corner: [number, number, boolean][] = [];
    for (let i = 0; i < k; i++) { // gap between edge i and the next one (increasing angle = clockwise seen from above)
      const p = E[i], q = E[(i + 1) % k]; let th = q.a - p.a; if (th <= 0) th += Math.PI * 2; if (k === 1) { corner.push([x, z, false]); break; }
      const pn = [-p.d[1], p.d[0]], qn = [q.d[1], -q.d[0]]; // side facing the gap
      const s = Math.sin(th);
      if (th > 3.0 || Math.abs(s) < .06) { const mx = pn[0] * p.w + qn[0] * q.w, mz = pn[1] * p.w + qn[1] * q.w; corner.push([x + mx / 2, z + mz / 2, false]); continue; }
      // intersection of the two kerb lines
      const wx = qn[0] * q.w - pn[0] * p.w, wz = qn[1] * q.w - pn[1] * p.w, den = p.d[0] * q.d[1] - p.d[1] * q.d[0]; let t = (wx * q.d[1] - wz * q.d[0]) / den, u = (wx * p.d[1] - wz * p.d[0]) / den;
      const mt = 26; t = clamp(t, 0, mt); u = clamp(u, 0, mt); corner.push([x + pn[0] * p.w + p.d[0] * t, z + pn[1] * p.w + p.d[1] * t, th < 2.6]);
      const rad = th < 2.6 ? clamp(Math.min(p.w, q.w) * .75, .5, 4.5) : 0; trim[i] = Math.max(trim[i], t + rad); trim[(i + 1) % k] = Math.max(trim[(i + 1) % k], u + rad);
    }
    for (let i = 0; i < k; i++) trim[i] = Math.min(trim[i], g.len[E[i].e] * (g.a[E[i].e] === g.b[E[i].e] ? .3 : .46));
    r = { edges: E.map(q => q.e), dir: E.map(q => q.a), trim, corner }; if (this.cache.size > 60000) this.cache.clear(); this.cache.set(n, r); return r;
  }
  trim(e: number, n: number) { const q = this.node(n), i = q.edges.indexOf(e); return i < 0 ? 0 : q.trim[i]; }
}

/** junctions controlled by traffic lights: mapped ones plus every meeting of three or more main roads */
export function signalled(rg: RoadGeo, n: number) { const g = rg.g; if (g.sig[n]) return true; if (g.nh[n] / 100 >= .5) return false; const q = rg.node(n); if (q.edges.length < 3) return false; let m = 0; for (const e of q.edges) { if (g.flags[e] & F.ROUND) return false; if (g.cls[e] <= 3 && !(g.flags[e] & F.LINK)) m++; } return m >= 3; }
export const ROAD_LIFT = [.075, .075, .07, .065, .06, .05, .045, .04, .05, .03, .03, .03, .07];
const KERB_Y: RGB = [236, 190, 60], KERB_K: RGB = [58, 56, 54], KERB_W: RGB = [225, 222, 212], CONC: RGB = [196, 190, 180];
export interface RoadOut { road: RoadMesh; col: F32; lamps: number[]; poles: number[]; signals: number[]; pillars: number[]; furniture: number[] }

/** builds every edge piece / junction whose reference point lies in the tile. Coordinates are relative to (cx,cz) */
export function buildRoads(rg: RoadGeo, edges: Iterable<number>, x0: number, z0: number, x1: number, z1: number, cx: number, cz: number, M: Mesher, out: RoadOut, blocked: (x: number, z: number) => boolean) {
  const g = rg.g, R = out.road, inT = (x: number, z: number) => x >= x0 && x < x1 && z >= z0 && z < z1, nodes = new Set<number>();
  const T = (x: number, z: number) => g.terrain(x + cx, z + cz); // local coords
  const col = (...v: number[]) => { out.col.need(v.length); for (const q of v) out.col.a[out.col.n++] = q; };
  const colQ = (a: number[], b: number[], c: number[], d: number[]) => col(...a, ...b, ...c, ...a, ...c, ...d);
  const LIFT = ROAD_LIFT;
  for (const e of edges) {
    const c = g.cls[e]; nodes.add(g.a[e]); nodes.add(g.b[e]); const Len = g.len[e], tA = walk(c) ? 0 : rg.trim(e, g.a[e]), tB = walk(c) ? 0 : rg.trim(e, g.b[e]), s0 = tA, s1 = Len - tB; if (s1 - s0 < .15) continue;
    // resample: original vertices + pieces of at most 12 m so the strip follows the terrain
    const P: { x: number; z: number; h: number; s: number }[] = []; let s = 0; const add = (x: number, z: number, h: number, q: number) => P.push({ x: x - cx, z: z - cz, h, s: q });
    for (let i = g.vo[e]; i < g.vo[e + 1] - 1; i++) {
      const ax = g.xy[2 * i] / 50, az = g.xy[2 * i + 1] / 50, bx = g.xy[2 * i + 2] / 50, bz = g.xy[2 * i + 3] / 50, l = Math.hypot(bx - ax, bz - az), h0 = g.h[i] / 100, h1 = g.h[i + 1] / 100, n = Math.max(1, Math.ceil(l / 12));
      for (let k = 0; k <= n; k++) { const t = k / n, q = s + l * t; if (k === 0 && P.length && i > g.vo[e]) continue; if (q <= s0 && (s + l * Math.min(1, (k + 1) / n)) > s0 && l > 0) { const tt = (s0 - s) / l; add(ax + (bx - ax) * tt, az + (bz - az) * tt, h0 + (h1 - h0) * tt, s0); } else if (q > s0 && q < s1) add(ax + (bx - ax) * t, az + (bz - az) * t, h0 + (h1 - h0) * t, q); else if (q >= s1) { const tt = l > 0 ? (s1 - s) / l : 0; if (!P.length || P[P.length - 1].s < s1) add(ax + (bx - ax) * tt, az + (bz - az) * tt, h0 + (h1 - h0) * tt, s1); break; } }
      s += l; if (s >= s1) break;
    }
    if (P.length < 2) continue;
    const w = g.hw(e), fl = g.flags[e], ow = (fl & F.ONEWAY) !== 0, lanes = c <= 4 ? Math.max(1, Math.round((ow ? 2 * w : w) / 3.4)) : 0, lift = LIFT[c] + (fl & F.LINK ? -.008 : 0) + (e % 7) * .0012, med = g.med[e] / 5;
    // normals
    const N = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; }); // right-hand normal
    const Y = P.map(p => T(p.x, p.z) + p.h + lift);
    const major = c <= 4, elevated = (i: number) => P[i].h > .3, sunk = (i: number) => P[i].h < -.3, bridge = (fl & F.BRIDGE) !== 0, tunnel = (fl & F.TUNNEL) !== 0;
    const real = (n: number, t: number) => { const q = rg.node(n); return t > .9 && q.edges.length >= 3 && !(fl & (F.LINK | F.BRIDGE | F.TUNNEL)); }, ofA = real(g.a[e], tA) ? 0 : 500, ofB = real(g.b[e], tB) ? 0 : 500;
    const merge = !walk(c) && P.some(p => Math.abs(p.h) > .3) ? rivals(rg, e, cx, cz) : [], onRival = (x: number, z: number, h: number) => merge.some(r => inside(r, x, z, h));
    const seed = hash(e, 3), walkW = c === 5 ? 0 : c <= 2 ? 2.6 : c === 3 ? 2.2 : 1.8, kerbs = major && !(fl & F.ROUND && false);
    let prev = -1;
    for (let i = 0; i < P.length; i++) {
      const p = P[i], n = N[i], Lx = p.x - n[0] * w, Lz = p.z - n[1] * w, Rx = p.x + n[0] * w, Rz = p.z + n[1] * w, y = Y[i], cr = walk(c) ? 0 : .035 * w * .3;
      const a = R.v(Lx, y, Lz, -w, p.s, p.s - s0 + ofA, s1 - p.s + ofB, w, c, fl, lanes), b = R.v(p.x, y + cr, p.z, 0, p.s, p.s - s0 + ofA, s1 - p.s + ofB, w, c, fl, lanes); R.v(Rx, y, Rz, w, p.s, p.s - s0 + ofA, s1 - p.s + ofB, w, c, fl, lanes);
      if (i) {
        const q = P[i - 1], mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2;
        if (inT(mx, mz)) {
          R.tri(prev, prev + 1, b); R.tri(prev, b, a); R.tri(prev + 1, prev + 2, b + 1); R.tri(prev + 1, b + 1, b);
          const m = N[i - 1], yq = Y[i - 1], LL = [q.x - m[0] * w, yq, q.z - m[1] * w], RR = [q.x + m[0] * w, yq, q.z + m[1] * w], l2 = [Lx, y, Lz], r2 = [Rx, y, Rz];
          if (Math.abs(p.h) > .12 || Math.abs(q.h) > .12) colQ(LL, RR, r2, l2);
          const up = elevated(i) || elevated(i - 1), dn = sunk(i) || sunk(i - 1);
          if ((up || dn) && !walk(c)) { const h = (p.h + q.h) / 2, nx = (m[0] + n[0]) / 2 * w, nz = (m[1] + n[1]) / 2 * w; structure(M, q, p, m, n, w, yq, y, up, bridge && Math.min(q.h, p.h) > 3.2, tunnel && dn, T, colQ, dn, merge.length > 0 && onRival(mx - nx, mz - nz, h), merge.length > 0 && onRival(mx + nx, mz + nz, h)); }
          else if (kerbs) {
            for (const side of [-1, 1]) {
              const isMed = side === 1 && ow && med > 0; const W = isMed ? clamp(med / 2, .25, 3.2) : walkW; if (fl & F.LINK && side === 1 && !isMed) { }
              kerb(M, q, p, m, n, w, side, W, T, colQ, isMed, med, seed, blocked);
            }
          }
        }
      }
      prev = a;
    }
    // ---- street furniture along the piece
    const every = (step: number, off: number, cb: (x: number, z: number, nx: number, nz: number, h: number, k: number) => void) => {
      for (let q = s0 + off, k = 0; q < s1 - 3; q += step, k++) { let i = 1; while (i < P.length - 1 && P[i].s < q) i++; const a = P[i - 1], b = P[i], t = clamp((q - a.s) / (b.s - a.s || 1), 0, 1), x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; if (inT(x, z)) cb(x, z, N[i][0], N[i][1], a.h + (b.h - a.h) * t, k); }
    };
    if (major && !(fl & (F.LINK | F.TUNNEL))) every(c <= 2 ? 32 : 36, 9 + seed * 8, (x, z, nx, nz, h) => {
      const dual = ow && med > .8, o = dual ? w + Math.min(med / 2, 1.2) : -(w + .5); if (dual && hash(Math.round((x + cx) / 9), Math.round((z + cz) / 9)) < 0) return;
      if (!dual && blocked(x + nx * o, z + nz * o)) return; out.lamps.push(x + nx * o, T(x, z) + Math.max(0, h) + (h > .3 ? .9 : .15), z + nz * o, Math.atan2(-nx * Math.sign(o), -nz * Math.sign(o)), dual ? 1 : 0);
    });
    if ((c === 4 || c === 5 || c === 6) && !(fl & (F.LINK | F.TUNNEL | F.BRIDGE)) && Len > 14) every(c === 6 ? 27 : 33, 5 + seed * 6, (x, z, nx, nz, h, k) => {
      const o = -(w + (c === 4 ? .8 : .35)); if (Math.abs(h) > .3) return; out.poles.push(x + nx * o, T(x, z), z + nz * o, Math.atan2(nx, nz), hash(e, k, 5) < .13 ? 1 : 0, e, k);
    });
    if (bridge) every(24, 12, (x, z, nx, nz, h) => { if (h > 3.4) out.pillars.push(x, T(x, z) + h - 1.1, z, Math.atan2(nx, nz), w, h - 1.1); });
  }
  // ---- junction surfaces
  for (const n of nodes) {
    const x = g.nx(n) - cx, z = g.nz(n) - cz; if (!inT(x, z)) continue; const q = rg.node(n), k = q.edges.length; if (!k) continue; const h = g.nh[n] / 100;
    if (k === 1) { const e = q.edges[0]; if (g.cls[e] > 7) continue; }
    let cm = 12, fl = 0, wmax = 0; for (const e of q.edges) { if (g.cls[e] < cm) cm = g.cls[e]; fl |= g.flags[e] & F.ROUND; wmax = Math.max(wmax, g.hw(e)); }
    const ring: number[] = [], rh: number[] = [], mouth = new Set<number>(); // rh: every street arrives at its own height
    for (let i = 0; i < k; i++) {
      const e = q.edges[i], w = g.hw(e), t = q.trim[i], o = { x: 0, z: 0, dx: 0, dz: 0, h: 0 }; g.at(e, g.a[e] === n ? t : g.len[e] - t, o); const sg = g.a[e] === n ? 1 : -1, dx = o.dx * sg, dz = o.dz * sg, px = o.x - cx, pz = o.z - cz;
      const l = [px + dz * w, pz - dx * w], r = [px - dz * w, pz + dx * w]; mouth.add(ring.length / 2); ring.push(l[0], l[1], r[0], r[1]); rh.push(o.h, o.h);
      if (k > 1) { const c = q.corner[i], j = (i + 1) % k, e2 = q.edges[j], w2 = g.hw(e2), o2 = { x: 0, z: 0, dx: 0, dz: 0, h: 0 }; g.at(e2, g.a[e2] === n ? q.trim[j] : g.len[e2] - q.trim[j], o2); const s2 = g.a[e2] === n ? 1 : -1, bx = o2.x - cx + o2.dz * s2 * w2, bz = o2.z - cz - o2.dx * s2 * w2, qx = c[0] - cx, qz = c[1] - cz;
        for (const u of c[2] ? [.2, .4, .6, .8] : [.5]) rh.push(o.h + (o2.h - o.h) * u), ring.push((1 - u) ** 2 * r[0] + 2 * u * (1 - u) * qx + u * u * bx, (1 - u) ** 2 * r[1] + 2 * u * (1 - u) * qz + u * u * bz); }
    }
    const y0 = T(x, z) + h + LIFT[cm] + .004, b = R.v(x, y0 + (k > 1 ? .02 : 0), z, 0, 0, 99, 99, wmax, cm, 0, 0); const m = ring.length / 2;
    const ry = rh.map((v, i) => T(ring[2 * i], ring[2 * i + 1]) + v + LIFT[cm] + .003); for (let i = 0; i < m; i++) R.v(ring[2 * i], ry[i], ring[2 * i + 1], 0, 0, 99, 99, wmax, cm, 0, 0);
    for (let i = 0; i < m; i++) R.tri(b, b + 1 + ((i + 1) % m), b + 1 + i);
    if (Math.abs(h) > .12 || rh.some(v => Math.abs(v) > .12)) for (let i = 0; i < m; i++) { const j = (i + 1) % m; col(x, y0, z, ring[2 * j], ry[j], ring[2 * j + 1], ring[2 * i], ry[i], ring[2 * i + 1]); }
    // where flyovers meet: an underside, walls between the mouths of the streets, and a pillar. Lower ones stand on a solid bank
    if (h > 1 && k > 1) {
      const deck = h > 3.2 && q.edges.some(e => g.flags[e] & F.BRIDGE), lo = ry.map((v, i) => deck ? v - 1.15 : T(ring[2 * i], ring[2 * i + 1]) - .3), inLane = (dx: number, dz: number) => q.edges.some(e => { const d = rg.dirAt(e, n); return dx * d[0] + dz * d[1] > .5 && Math.abs(dx * d[1] - dz * d[0]) < g.hw(e) - .9; });
      if (deck) { M.mat(L.Concrete, [176, 170, 160]); for (let i = 0; i < m; i++) { const j = (i + 1) % m, a = [ring[2 * i], ring[2 * i + 1]], c = [ring[2 * j], ring[2 * j + 1]]; M.quad([x, y0 - 1.15, z, a[0], lo[i], a[1], c[0], lo[j], c[1], c[0], lo[j], c[1]]); } if (h > 3.4) out.pillars.push(x, T(x, z) + h - 1.1, z, 0, Math.min(wmax, 5), h - 1.1); }
      M.mat(L.Concrete, [214, 208, 198]); for (let i = 0; i < m; i++) { if (mouth.has(i)) continue; const j = (i + 1) % m, a = [ring[2 * i], ring[2 * i + 1]], c = [ring[2 * j], ring[2 * j + 1]], ya = ry[i], yc = ry[j]; if (Math.hypot(a[0] - c[0], a[1] - c[1]) < .05 || rh[i] < .3 && rh[j] < .3 || inLane((a[0] + c[0]) / 2 - x, (a[1] + c[1]) / 2 - z)) continue; M.quad([a[0], ya - .05, a[1], c[0], yc - .05, c[1], c[0], yc + .95, c[1], a[0], ya + .95, a[1]]); M.quad([c[0], lo[j], c[1], a[0], lo[i], a[1], a[0], ya + .95, a[1], c[0], yc + .95, c[1]]); colQ([a[0], ya - .1, a[1]], [c[0], yc - .1, c[1]], [c[0], yc + .95, c[1]], [a[0], ya + .95, a[1]]); }
    }
    if (signalled(rg, n)) for (let i = 0; i < k; i++) { const e = q.edges[i]; if (g.cls[e] > 4) continue; const incoming = !g.oneway(e) || g.b[e] === n; if (!incoming) continue; const o = { x: 0, z: 0, dx: 0, dz: 0, h: 0 }; g.at(e, g.a[e] === n ? q.trim[i] + 1 : g.len[e] - q.trim[i] - 1, o); const sg = g.a[e] === n ? 1 : -1, w = g.hw(e) + .7; out.signals.push(o.x - cx - o.dz * sg * w, T(o.x - cx, o.z - cz) + .15, o.z - cz + o.dx * sg * w, Math.atan2(o.dx * sg, o.dz * sg), n, e); }
  }
}

type Pt = { x: number; z: number; h: number; s: number };
type CQ = (a: number[], b: number[], c: number[], d: number[]) => void;
function kerb(M: Mesher, q: Pt, p: Pt, m: number[], n: number[], w: number, side: number, W: number, T: (x: number, z: number) => number, colQ: CQ, isMed: boolean, med: number, seed: number, blocked: (x: number, z: number) => boolean) {
  const f = (P: Pt, N: number[], o: number) => [P.x + N[0] * side * o, P.z + N[1] * side * o], H = isMed ? .24 : .16;
  const a = f(q, m, w), b = f(p, n, w), c = f(p, n, w + .2), d = f(q, m, w + .2), c2 = f(p, n, w + W), d2 = f(q, m, w + W), ya = T(q.x, q.z) + H, yb = T(p.x, p.z) + H;
  // painted kerb stones, alternating
  const L0 = Math.hypot(p.x - q.x, p.z - q.z), k = Math.max(1, Math.round(L0 / 1.2));
  for (let i = 0; i < k; i++) {
    const t0 = i / k, t1 = (i + 1) / k, l = (A: number[], B: number[], t: number) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t], A = l(a, b, t0), B = l(a, b, t1), D = l(d, c, t0), C = l(d, c, t1), y0 = ya + (yb - ya) * t0, y1 = ya + (yb - ya) * t1;
    M.mat(L.Concrete, Math.floor((q.s + L0 * t0) / 1.2) % 2 ? KERB_K : isMed || seed < .55 ? KERB_Y : KERB_W, 150);
    if (side > 0) { M.quad([B[0], y1 - H - .02, B[1], A[0], y0 - H - .02, A[1], A[0], y0, A[1], B[0], y1, B[1]]); M.quad([A[0], y0, A[1], D[0], y0, D[1], C[0], y1, C[1], B[0], y1, B[1]].slice(0, 12)); }
    else { M.quad([A[0], y0 - H - .02, A[1], B[0], y1 - H - .02, B[1], B[0], y1, B[1], A[0], y0, A[1]]); M.quad([A[0], y0, A[1], B[0], y1, B[1], C[0], y1, C[1], D[0], y0, D[1]]); }
  }
  // footpath / median top
  if (W > .3) {
    const green = isMed && med > 1.7; if (green) M.mat(L.Grass, [255, 255, 255]); else M.mat(isMed ? L.Concrete : seed < .3 ? L.TuffRed : seed < .55 ? L.TuffGrey : seed < .8 ? L.Chequer : L.PaverSq, isMed ? CONC : [255, 255, 255]);
    const P4 = side > 0 ? [d[0], ya, d[1], d2[0], ya, d2[1], c2[0], yb, c2[1], c[0], yb, c[1]] : [d[0], ya, d[1], c[0], yb, c[1], c2[0], yb, c2[1], d2[0], ya, d2[1]];
    const i0 = M.quad(P4); for (let i = 0; i < 4; i++) { M.uv.a[(i0 + i) * 2] = M.pos.a[(i0 + i) * 3]; M.uv.a[(i0 + i) * 2 + 1] = M.pos.a[(i0 + i) * 3 + 2]; }
    if (!isMed) { M.mat(L.Concrete, CONC); side > 0 ? M.quad([d2[0], ya - .5, d2[1], c2[0], yb - .5, c2[1], c2[0], yb, c2[1], d2[0], ya, d2[1]]) : M.quad([c2[0], yb - .5, c2[1], d2[0], ya - .5, d2[1], d2[0], ya, d2[1], c2[0], yb, c2[1]]); }
  }
  colQ([a[0], ya, a[1]], [d2[0], ya, d2[1]], [c2[0], yb, c2[1]], [b[0], yb, b[1]]);
}
/** centre lines of the streets that run into this one within 120 m: half width, then x, z and height of each point */
function rivals(rg: RoadGeo, e: number, cx: number, cz: number) {
  const g = rg.g, out: number[][] = [], seen = new Set([e]), todo: [number, number][] = [[g.a[e], 0], [g.b[e], 0]];
  while (todo.length) { const [n, d] = todo.pop()!; for (const f of rg.node(n).edges) { if (seen.has(f)) continue; seen.add(f); const r = [g.hw(f)], fw = g.a[f] === n, i0 = g.vo[f], i1 = g.vo[f + 1] - 1; let l = d; for (let i = fw ? i0 : i1; fw ? i <= i1 : i >= i0; i += fw ? 1 : -1) { const x = g.xy[2 * i] / 50 - cx, z = g.xy[2 * i + 1] / 50 - cz, k = r.length; if (k > 1) l += Math.hypot(x - r[k - 3], z - r[k - 2]); r.push(x, z, g.h[i] / 100); if (l > 220) break; } out.push(r); if (d + g.len[f] < 120) todo.push([fw ? g.b[f] : g.a[f], d + g.len[f]]); } }
  return out;
}
/** whether a point lies on that street, at about its height */
function inside(r: number[], x: number, z: number, h: number) {
  const w = r[0] - .4; for (let i = 1; i + 5 < r.length; i += 3) { const ax = r[i], az = r[i + 1], bx = r[i + 3] - ax, bz = r[i + 4] - az, t = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1), 0, 1), dx = x - ax - bx * t, dz = z - az - bz * t; if (dx * dx + dz * dz < w * w && Math.abs(r[i + 2] + (r[i + 5] - r[i + 2]) * t - h) < 1.3) return true; } return false;
}

/** ramps, decks, parapets, retaining walls and tunnels */
function structure(M: Mesher, q: Pt, p: Pt, m: number[], n: number[], w: number, yq: number, yp: number, up: boolean, deck: boolean, tunnel: boolean, T: (x: number, z: number) => number, colQ: CQ, dn: boolean, openL: boolean, openR: boolean) {
  for (const side of [-1, 1]) {
    if (side < 0 ? openL : openR) continue;
    const f = (P: Pt, N: number[], o: number) => [P.x + N[0] * side * o, P.z + N[1] * side * o], a = f(q, m, w), b = f(p, n, w), a2 = f(q, m, w + .28), b2 = f(p, n, w + .28), ga = T(q.x, q.z), gb = T(p.x, p.z);
    const face = (A: number[], B: number[], ya0: number, yb0: number, ya1: number, yb1: number, out: boolean) => { const o = out === side > 0; if (o) M.quad([A[0], ya0, A[1], B[0], yb0, B[1], B[0], yb1, B[1], A[0], ya1, A[1]]); else M.quad([B[0], yb0, B[1], A[0], ya0, A[1], A[0], ya1, A[1], B[0], yb1, B[1]]); };
    M.mat(L.Concrete, [214, 208, 198]);
    if (up) { // parapet + side wall / deck fascia
      const H = .95, lo = deck ? 1.15 : 99, ba = Math.max(ga - .3, yq - lo), bb = Math.max(gb - .3, yp - lo);
      face(a, b, yq - .05, yp - .05, yq + H, yp + H, false); face(a2, b2, ba, bb, yq + H, yp + H, true);
      const T4 = side > 0 ? [a[0], yq + H, a[1], a2[0], yq + H, a2[1], b2[0], yp + H, b2[1], b[0], yp + H, b[1]] : [a[0], yq + H, a[1], b[0], yp + H, b[1], b2[0], yp + H, b2[1], a2[0], yq + H, a2[1]]; M.quad(T4);
      colQ([a[0], yq - .1, a[1]], [b[0], yp - .1, b[1]], [b[0], yp + H, b[1]], [a[0], yq + H, a[1]]); colQ([a2[0], ba, a2[1]], [b2[0], bb, b2[1]], [b2[0], yp + H, b2[1]], [a2[0], yq + H, a2[1]]);
    } else if (dn) { // retaining wall up to street level, topped by a painted parapet (or a tunnel wall)
      const ta = tunnel ? yq + 4.9 : Math.max(ga, yq) + .85, tb = tunnel ? yp + 4.9 : Math.max(gb, yp) + .85; M.mat(L.Tile, tunnel ? [226, 222, 210] : [214, 200, 178]); face(a, b, yq - .3, yp - .3, ta, tb, false);
      if (!tunnel) { M.mat(L.Concrete, [220, 214, 200]); face(a2, b2, Math.min(ga, yq) - .2, Math.min(gb, yp) - .2, ta, tb, true); const T4 = side > 0 ? [a[0], ta, a[1], a2[0], ta, a2[1], b2[0], tb, b2[1], b[0], tb, b[1]] : [a[0], ta, a[1], b[0], tb, b[1], b2[0], tb, b2[1], a2[0], ta, a2[1]]; M.quad(T4); }
      colQ([a[0], yq - .3, a[1]], [b[0], yp - .3, b[1]], [b[0], tb, b[1]], [a[0], ta, a[1]]);
    }
  }
  const A = [q.x - m[0] * (w + .28), q.z - m[1] * (w + .28)], B = [q.x + m[0] * (w + .28), q.z + m[1] * (w + .28)], C = [p.x + n[0] * (w + .28), p.z + n[1] * (w + .28)], D = [p.x - n[0] * (w + .28), p.z - n[1] * (w + .28)];
  if (up && deck) { M.mat(L.Concrete, [176, 170, 160]); M.quad([A[0], yq - 1.15, A[1], D[0], yp - 1.15, D[1], C[0], yp - 1.15, C[1], B[0], yq - 1.15, B[1]].slice(0, 12)); }
  if (tunnel) { M.mat(L.Concrete, [200, 194, 184]); M.quad([A[0], yq + 4.9, A[1], D[0], yp + 4.9, D[1], C[0], yp + 4.9, C[1], B[0], yq + 4.9, B[1]]); M.mat(L.Glow, [255, 236, 200]); const k = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], j = [(C[0] + D[0]) / 2, (C[1] + D[1]) / 2]; for (const o of [-w * .55, w * .55]) M.quad([k[0] + m[0] * (o - .12), yq + 4.86, k[1] + m[1] * (o - .12), j[0] + n[0] * (o - .12), yp + 4.86, j[1] + n[1] * (o - .12), j[0] + n[0] * (o + .12), yp + 4.86, j[1] + n[1] * (o + .12), k[0] + m[0] * (o + .12), yq + 4.86, k[1] + m[1] * (o + .12)]); colQ([A[0], yq + 4.9, A[1]], [B[0], yq + 4.9, B[1]], [C[0], yp + 4.9, C[1]], [D[0], yp + 4.9, D[1]]); }
}
export function buildPillars(M: Mesher, P: number[], blockedRoad: (x: number, z: number) => boolean, col: F32) {
  for (let i = 0; i < P.length; i += 6) { const [x, y, z, yaw, w, h] = P.slice(i, i + 6); if (blockedRoad(x, z)) continue; M.mat(L.Concrete, [204, 198, 188]); M.cyl(x, y - h, z, Math.min(1.1, .5 + w * .07), h - .7, 14, false); M.box(x, y - 1, z, w * 1.5, 1, 1.9, yaw + Math.PI / 2, 63);
    const s = .8; for (const [a, b, c, d] of [[-s, -s, s, -s], [s, -s, s, s], [s, s, -s, s], [-s, s, -s, -s]]) { col.need(18); for (const v of [x + a, y - h, z + b, x + c, y - h, z + d, x + c, y, z + d, x + a, y - h, z + b, x + c, y, z + d, x + a, y, z + b]) col.a[col.n++] = v; } }
}

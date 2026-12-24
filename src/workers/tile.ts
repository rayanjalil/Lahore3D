// Builds one 256 m tile of real Lahore: roads, buildings, shops, street furniture and collision. Runs in a worker.
import { A, type ChunkData, type ChunkStore } from '../world/chunk';
import { building, I, type BCtx, type RoadHit, type ShopInfo } from '../world/buildings';
import { F, TILE, X0, Z0, type Graph } from '../world/geo';
import { gridTris, K, L, Mesher, type RGB } from '../world/mesher';
import { buildPillars, buildRoads, RoadGeo, RoadMesh, type RoadOut } from '../world/roads';
import { shopWeights, zoneAt } from '../world/zones';
import type { Rails } from '../world/rails';
import { clamp, F32, hash } from '../core/util';

/** nearest road lookup inside a padded tile */
export class RoadIndex {
  private seg: number[] = []; private g = new Map<number, number[]>(); private S = 12;
  constructor(g: Graph, edges: Iterable<number>, cx: number, cz: number, R: number) {
    for (const e of edges) { const c = g.cls[e]; if (c === 10 || (g.flags[e] & F.TUNNEL)) continue; const hw = g.hw(e); for (let i = g.vo[e]; i < g.vo[e + 1] - 1; i++) { const ax = g.xy[2 * i] / 50 - cx, az = g.xy[2 * i + 1] / 50 - cz, bx = g.xy[2 * i + 2] / 50 - cx, bz = g.xy[2 * i + 3] / 50 - cz; if (Math.max(ax, bx) < -R || Math.min(ax, bx) > R || Math.max(az, bz) < -R || Math.min(az, bz) > R) continue; const k = this.seg.length, l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / 8) || 1; this.seg.push(ax, az, bx, bz, hw, c, e, Math.max(g.h[i], g.h[i + 1]) / 100); const seen = new Set<number>(); for (let q = 0; q <= n; q++) { const x = ax + ((bx - ax) * q) / n, z = az + ((bz - az) * q) / n; const c2 = this.key(x, z); if (!seen.has(c2)) { seen.add(c2); (this.g.get(c2) ?? this.g.set(c2, []).get(c2)!).push(k); } } } }
  }
  private key(x: number, z: number) { return (Math.floor(x / this.S) + 500) * 1000 + Math.floor(z / this.S) + 500; }
  hit(x: number, z: number, r: number, foot = false): RoadHit | null {
    let b: RoadHit | null = null; const i0 = Math.floor(x / this.S), j0 = Math.floor(z / this.S), w = Math.ceil((r + 9) / this.S); let bd = r;
    for (let i = i0 - w; i <= i0 + w; i++) for (let j = j0 - w; j <= j0 + w; j++) { const l = this.g.get((i + 500) * 1000 + j + 500); if (l) for (const k of l) { const s = this.seg, c = s[k + 5]; if (c === 9 && !foot) continue; const ax = s[k], az = s[k + 1], dx = s[k + 2] - ax, dz = s[k + 3] - az, L2 = dx * dx + dz * dz || 1e-6, t = clamp(((x - ax) * dx + (z - az) * dz) / L2, 0, 1), px = ax + dx * t - x, pz = az + dz * t - z, D = Math.hypot(px, pz), d = D - s[k + 4]; if (d < bd) { bd = d; b = { d, cls: c, nx: px / (D || 1), nz: pz / (D || 1), e: s[k + 6] }; } } }
    return b;
  }
}
export const seedOf = (x: number, z: number) => Math.floor(hash(Math.round(x * 2), Math.round(z * 2)) * 1e6);

export function buildTile(g: Graph, rg: RoadGeo, store: ChunkStore, tx: number, tz: number, lod: number, rails?: Rails, lite = false) {
  const x0 = X0 + tx * TILE, z0 = Z0 + tz * TILE, cx = x0 + TILE / 2, cz = z0 + TILE / 2, H = TILE / 2, M = new Mesher(), col = new F32(1 << 14), R = new RoadMesh(), T = (x: number, z: number) => g.terrain(x + cx, z + cz), chunk = store.at(cx, cz);
  const inst: number[][] = Array.from({ length: I.N }, () => []), shops: ShopInfo[] = [], glow: number[] = [], doors: number[] = [], wires: number[] = [], parked: number[] = [], near = g.near(cx, cz, H + 40), idx = new RoadIndex(g, near, cx, cz, H + 45), blocked = (x: number, z: number) => store.blocked(x + cx, z + cz), zone = zoneAt(cx, cz);
  const ro: RoadOut = { road: R, col, lamps: [], poles: [], signals: [], pillars: [], furniture: [] };
  buildRoads(rg, near, -H, -H, H, H, cx, cz, M, ro, blocked); buildPillars(M, ro.pillars, (x, z) => { const h = idx.hit(x, z, 1); return !!h && h.d < -.5 && (g.flags[h.e] & F.BRIDGE) === 0; }, col); rails?.build(M, col, lod, cx, cz, H, T, (x, z) => { const h = idx.hit(x, z, 1.5, true); return h && !(g.flags[h.e] & (F.BRIDGE | F.TUNNEL)) ? h.d : 99; });
  const names: [number, string, number, number][] = [];
  if (chunk) {
    const B: BCtx = { M, col, lod, lite, id: -1, road: (x, z, r) => idx.hit(x, z, r), blocked: (x, z, skip) => { const c = store.at(x + cx, z + cz); return !!c && c.bldg(x + cx - c.ox, z + cz - c.oz, c === chunk ? skip : -1) >= 0; }, weights: [], upscale: 0, bazaar: false, inst, shops, glow, doors, T };
    const dx = chunk.ox - cx, dz = chunk.oz - cz;
    for (let i = 0; i < chunk.n; i++) {
      const bx = chunk.c[2 * i] + dx, bz = chunk.c[2 * i + 1] + dz; if (bx < -H || bz < -H || bx >= H || bz >= H) continue; const r = clean(chunk.ring(i)); for (let k = 0; k < r.length; k += 2) { r[k] += dx; r[k + 1] += dz; } if (r.length < 6) continue;
      const wx = bx + cx, wz = bz + cz, z = zoneAt(wx, wz), seed = seedOf(wx, wz), y = T(bx, bz) + .02; B.id = i; B.weights = shopWeights(wx, wz); B.upscale = z?.upscale ?? .35; B.bazaar = z?.amb === 'bazaar'; let st = chunk.bs[i]; if (z?.id === 'foodstreet' && Math.hypot(wx + 3165, wz + 6888) < 72 && st !== 9) st = 1; if (B.bazaar && (st === 0 || st === 7) && chunk.area[i] < 400) st = 2;
      building(B, r, chunk.bh[i] / 2, st, seed, y); if (st === 3) compound(B, r, seed, y, idx, z?.upscale ?? .5); const nm = chunk.names[i]; if (nm) names.push([i, nm, bx, bz]);
    }
    trees(chunk, dx, dz, H, T, idx, lod); if (lod === 0) furnish(chunk, dx, dz); parkland(chunk);
  }
  function trees(_c: ChunkData, _dx: number, _dz: number, _h: number, _T: any, _i: RoadIndex, _l: number) { }
  // poles and wires
  const P = ro.poles, seen = new Map<number, number[]>();
  for (let i = 0; i < P.length; i += 7) { const [x, y, z, yaw, tr, e, k] = P.slice(i, i + 7); inst[I.Transformer].push(x, y, z, yaw, tr); const l = seen.get(e) ?? seen.set(e, []).get(e)!; l.push(k, x, y, z, yaw); }
  for (const [e, l] of seen) { const q: number[][] = []; for (let i = 0; i < l.length; i += 5) q.push(l.slice(i, i + 5)); q.sort((a, b) => a[0] - b[0]); for (let i = 0; i < q.length - 1; i++) { const a = q[i], b = q[i + 1]; if (b[0] !== a[0] + 1) continue; const n = lod ? 2 : g.cls[e] === 6 ? 5 : 4; for (let k = 0; k < n; k++) { const o = (k - (n - 1) / 2) * .34, hh = 7.7 - (k % 2) * .28 - (k > 2 ? .9 : 0); wire(a[1] + Math.cos(a[4]) * 0 + Math.sin(a[4]) * o, a[2] + hh, a[3] + Math.cos(a[4]) * o, b[1] + Math.sin(b[4]) * o, b[2] + hh, b[3] + Math.cos(b[4]) * o, .35 + hash(e, i, k) * .5); } if (lod === 0) for (let k = 0; k < 3; k++) { const an = a[4] + (hash(e, i, k + 20) - .5) * 2.4 + (hash(e, i, k + 30) < .5 ? Math.PI : 0); for (let d = 2; d < 15; d += .7) { const px = a[1] + Math.sin(an) * d, pz = a[3] + Math.cos(an) * d; if (blocked(px, pz)) { wire(a[1], a[2] + 6.9 - k * .2, a[3], px, a[2] + 3.6 + hash(e, i, k + 40) * 1.6, pz, .3 + hash(e, k, i) * .5); break; } } } } }
  function wire(ax: number, ay: number, az: number, bx: number, by: number, bz: number, sag: number) { const n = lod ? 4 : 7; for (let i = 0; i < n; i++) { const t = i / n, u = (i + 1) / n; wires.push(ax + (bx - ax) * t, ay + (by - ay) * t - sag * 4 * t * (1 - t), az + (bz - az) * t, ax + (bx - ax) * u, ay + (by - ay) * u - sag * 4 * u * (1 - u), az + (bz - az) * u); } }
  // lamps and benches along the paths of parks
  function parkland(c: ChunkData) {
    const box = (r: Float32Array) => { let a = 1e9, b = 1e9, u = -1e9, v = -1e9; for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); u = Math.max(u, r[i]); b = Math.min(b, r[i + 1]); v = Math.max(v, r[i + 1]); } return [a, b, u, v]; }, sets = [A.Park, A.Water].map(t => c.ap.filter(a => a.type === t).map(a => ({ r: a.ring, b: box(a.ring) })).filter(q => q.b[2] > cx - H - c.ox && q.b[0] < cx + H - c.ox && q.b[3] > cz - H - c.oz && q.b[1] < cz + H - c.oz)), inn = (l: { r: Float32Array; b: number[] }[], x: number, z: number) => l.some(({ r, b }) => { if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) return false; let k = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) k = !k; return k; }); if (!sets[0].length && zone?.amb !== 'park') return;
    const o = { x: 0, z: 0, dx: 0, dz: 0, h: 0 }, put = (e: number, s: number, side: number, off: number): [number, number, number] | null => { g.at(e, s, o); const w = (g.hw(e) + off) * side, x = o.x - cx - o.dz * w, z = o.z - cz + o.dx * w, lx = x + cx - c.ox, lz = z + cz - c.oz; if (Math.abs(x) > H || Math.abs(z) > H || Math.abs(o.h) > .3 || !(inn(sets[0], lx, lz) || zone?.id === 'minar' || zone?.id === 'iqbalpark') || inn(sets[1], lx, lz) || blocked(x, z) || idx.hit(x, z, .25, true)) return null; return [x, z, Math.atan2(o.dz * side, -o.dx * side)]; };
    for (const e of near) { const cl = g.cls[e], len = g.len[e]; if ((cl !== 8 && cl !== 9) || len < 9 || g.flags[e] & (F.BRIDGE | F.TUNNEL | F.PASSAGE)) continue; let sd = hash(e, 3) < .5 ? 1 : -1; for (let s = 4 + hash(e, 1) * 9; s < len - 2; s += 23, sd = -sd) { const p = put(e, s, sd, .45); if (p) ro.lamps.push(p[0], T(p[0], p[1]), p[1], p[2], 2); if (lod) continue; const q = put(e, Math.min(len - 1, s + 9 + hash(e, s | 0) * 4), -sd, .6); if (q && hash(e, s | 0, 4) < .7) { inst[I.ParkBench].push(q[0], T(q[0], q[1]) + .02, q[1], q[2], 1); if (hash(e, s | 0, 5) < .3) inst[I.Bin].push(q[0] + Math.cos(q[2]) * 1.35, T(q[0], q[1]) + .02, q[1] - Math.sin(q[2]) * 1.35, q[2], 1); } } }
  }
  // parked vehicles, rubbish, stalls on streets
  function furnish(c: ChunkData, dx: number, dz: number) {
    const o = { x: 0, z: 0, dx: 0, dz: 0, h: 0 }, free = (x: number, z: number, m: number) => !blocked(x + m, z) && !blocked(x - m, z) && !blocked(x, z + m) && !blocked(x, z - m) && Math.abs(x) < H && Math.abs(z) < H;
    for (const e of near) {
      const c0 = g.cls[e], len = g.len[e], fl = g.flags[e]; if (c0 < 3 || c0 > 8 || len < 14 || fl & (F.BRIDGE | F.TUNNEL | F.LINK | F.PASSAGE | F.ALLEY)) continue; const hw = g.hw(e), bz = zone?.amb === 'bazaar' ? 1 : zone?.amb === 'quiet' ? .25 : .45;
      for (let s = 7 + hash(e, 1) * 6, k = 0; s < len - 7; k++) {
        g.at(e, s, o); if (Math.abs(o.h) > .2) { s += 9; continue; } const r = hash(e, k, 9), sd = hash(e, k, 8) < .5 ? 1 : -1, wide = c0 <= 4, off = (wide ? hw + .9 : hw - .45) * sd, x = o.x - cx - o.dz * off, z = o.z - cz + o.dx * off, y = T(x, z) + (wide ? .16 : .05), yaw = Math.atan2(o.dx, o.dz);
        if (r < bz * .62 && c0 !== 8 && (hw > 1.7 || wide)) { const n = 1 + Math.floor(hash(e, k, 7) * (bz > .8 ? 6 : 3)); for (let m = 0; m < n; m++) { const mx = x + o.dx * m * .82, mz = z + o.dz * m * .82; if (free(mx, mz, .5)) parked.push(mx, y, mz, yaw + Math.PI / 2 * sd + (hash(e, k, m) - .5) * .25, 0); } s += n * .82 + 4; }
        else if (r < bz * .62 + (c0 >= 5 && hw > 2.6 ? .3 : wide ? .1 : 0) && c0 !== 8) { const q = (c0 >= 5 ? hw - .85 : hw + 1.2) * sd, px = o.x - cx - o.dz * q, pz = o.z - cz + o.dx * q; if (free(px, pz, 1.1)) parked.push(px, y, pz, yaw + (sd > 0 ? 0 : Math.PI), 1); s += 7; }
        else if (hash(e, k, 11) < (zone?.amb === 'bazaar' ? .42 : zone?.amb === 'park' || zone?.amb === 'station' || zone?.amb === 'mosque' ? .3 : zone?.amb === 'quiet' ? .02 : .1) && c0 <= 6 && hw > 2.1) { // vendors with carts, now and then a kiosk
            const q = (wide ? hw + 1.5 : hw - .3) * sd, px = o.x - cx - o.dz * q, pz = o.z - cz + o.dx * q, kiosk = hash(e, k, 12) < .16 && wide; if (free(px, pz, .95) && !blocked(px - o.dz * sd * .9, pz + o.dx * sd * .9)) { inst[kiosk ? I.Kiosk : I.Cart].push(px, T(px, pz) + (wide ? .16 : .05), pz, Math.atan2(o.dz * sd, -o.dx * sd), kiosk ? 1 : Math.floor(hash(e, k, 13) * 100)); s += 4; } }
        else if (r > .9 && free(x, z, .5)) inst[r > .965 ? I.Trash : r > .945 ? I.Bin : r > .92 ? I.PowerBox : I.Tyre].push(x, y, z, yaw, 1); s += 6 + hash(e, k, 6) * 13;
      }
    }
    void c; void dx; void dz;
  }
  const m = M.done(), r = R.done(), used = col.done();
  return { tx, tz, lod, lite: lite && lod === 0, cx, cz, mesh: m, road: r, col: lod === 0 ? gridTris(used, -H - 40, -H - 40, H + 40, H + 40) : null, inst: inst.map(a => new Float32Array(a)), shops, glow: new Float32Array(glow), doors: new Float32Array(doors), wires: new Float32Array(wires), lamps: new Float32Array(ro.lamps), signals: new Float32Array(ro.signals), parked: new Float32Array(parked), names };
}
export type TileMsg = ReturnType<typeof buildTile>;

/** drop duplicate and collinear vertices of surveyed footprints */
export function clean(r: number[]) { const o: number[] = [], n = r.length / 2; for (let i = 0; i < n; i++) { const a = (i + n - 1) % n, b = (i + 1) % n, x = r[2 * i], z = r[2 * i + 1], ux = x - r[2 * a], uz = z - r[2 * a + 1], vx = r[2 * b] - x, vz = r[2 * b + 1] - z, l = Math.hypot(ux, uz), k = Math.hypot(vx, vz); if (l < .12) continue; if (k > .12 && Math.abs(ux * vz - uz * vx) / (l * k) < .035 && ux * vx + uz * vz > 0) continue; o.push(x, z); } return o; }

/** boundary wall, gate and garden for villas set back from the street */
function compound(C: BCtx, ring: number[], seed: number, y: number, idx: RoadIndex, up: number) {
  const n = ring.length / 2, M = C.M, s = (k: number) => hash(seed, k, 55); let b: { x: number; z: number; ex: number; ez: number; l: number; d: number } | null = null, bs = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, l = Math.hypot(ring[2 * j] - ring[2 * i], ring[2 * j + 1] - ring[2 * i + 1]); if (l < 2.5) continue; const ex = (ring[2 * j] - ring[2 * i]) / l, ez = (ring[2 * j + 1] - ring[2 * i + 1]) / l, h = idx.hit(ring[2 * i] + ex * l / 2 + ez * .5, ring[2 * i + 1] + ez * l / 2 - ex * .5, 14); if (!h || h.d < 2 || h.nx * ez - h.nz * ex < .8) continue; const q = l * (16 - h.d); if (q > bs) { bs = q; b = { x: ring[2 * i], z: ring[2 * i + 1], ex, ez, l, d: h.d }; } }
  if (!b) return; const { x, z, ex, ez } = b, nx = ez, nz = -ex; let t0 = 1e9, t1 = -1e9, back = 0; for (let i = 0; i < n; i++) { const t = (ring[2 * i] - x) * ex + (ring[2 * i + 1] - z) * ez, d = -((ring[2 * i] - x) * nx + (ring[2 * i + 1] - z) * nz); t0 = Math.min(t0, t); t1 = Math.max(t1, t); back = Math.max(back, d); }
  const D = b.d - .55, P = (t: number, d: number): [number, number] => [x + ex * t + nx * d, z + ez * t + nz * d], ok = (t: number, d: number) => { const p = P(t, d), h = idx.hit(p[0], p[1], 2); return !C.blocked(p[0], p[1], C.id) && !(h && h.d < .15); }; let a = t0 - 1.1, c = t1 + 1.1; while (a < t0 && !ok(a, D)) a += .35; while (c > t1 && !ok(c, D)) c -= .35; for (let t = a; t <= c; t += 1.2) if (!ok(t, D)) return;
  const H = 1.9 + s(1) * .7, m: [number, RGB] = s(2) < .7 ? [L.Plaster, [[236, 228, 210], [228, 222, 208], [214, 200, 178], [196, 188, 176]][Math.floor(s(3) * 4)] as unknown as RGB] : s(2) < .85 ? [L.RawBrick, [250, 244, 236]] : [L.Stone, [250, 240, 226]], near = C.lod === 0;
  const slab = (p: [number, number], q: [number, number], h: number) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ox = ((q[1] - p[1]) / l) * .1, oz = (-(q[0] - p[0]) / l) * .1; M.mat(m[0], m[1]); M.wall(p[0] + ox, p[1] + oz, q[0] + ox, q[1] + oz, y - .5, y + h); M.wall(q[0] - ox, q[1] - oz, p[0] - ox, p[1] - oz, y - .5, y + h); if (near) { M.mat(L.Concrete, [210, 202, 190]); const o = 1.5; M.quad([q[0] + ox * o, y + h, q[1] + oz * o, p[0] + ox * o, y + h, p[1] + oz * o, p[0] - ox * o, y + h, p[1] - oz * o, q[0] - ox * o, y + h, q[1] - oz * o]); C.col.need(18); for (const v of [p[0], y - 1, p[1], q[0], y - 1, q[1], q[0], y + h, q[1], p[0], y - 1, p[1], q[0], y + h, q[1], p[0], y + h, p[1]]) C.col.a[C.col.n++] = v; } };
  const gw = Math.min(3.8, (c - a) * .55), g0 = s(4) < .5 ? a + .5 : c - .5 - gw, g1 = g0 + gw; slab(P(a, D), P(g0, D), H); slab(P(g1, D), P(c, D), H); const sb = Math.min(back * .3, 3); if (ok(a, D * .5)) slab(P(a, -sb), P(a, D), H); if (ok(c, D * .5)) slab(P(c, D), P(c, -sb), H);
  for (const t of [g0, g1]) { const p = P(t, D); M.mat(m[0], m[1]); M.box(p[0], y - .3, p[1], .42, H + .75, .42, Math.atan2(-ez, ex)); if (near) { M.mat(L.Concrete, [226, 220, 208]); M.box(p[0], y + H + .45, p[1], .56, .1, .56, Math.atan2(-ez, ex)); if (s(5) < .5) { M.mat(L.Glow, [255, 226, 170]); M.box(p[0], y + H + .55, p[1], .2, .22, .2, Math.atan2(-ez, ex)); } } }
  const gc: RGB = [[52, 44, 38], [34, 36, 38], [70, 84, 80], [96, 62, 44], [150, 146, 138]][Math.floor(s(6) * 5)] as unknown as RGB, p = P(g0 + .2, D), q = P(g1 - .2, D); M.mat(L.Paint, gc).win(K.Gate, gw - .4, H, 1); M.wall(p[0], p[1], q[0], q[1], y + .03, y + H, 0, gw - .4, 0, H); M.wall(q[0], q[1], p[0], p[1], y + .03, y + H, 0, gw - .4, 0, H); if (near) { C.col.need(18); for (const v of [p[0], y - 1, p[1], q[0], y - 1, q[1], q[0], y + H, q[1], p[0], y - 1, p[1], q[0], y + H, q[1], p[0], y + H, p[1]]) C.col.a[C.col.n++] = v; C.doors.push(...P((g0 + g1) / 2, D + .7), y, Math.atan2(nx, nz)); }
  // forecourt paving + lawn
  M.mat(s(7) < .5 ? L.TuffRed : L.TuffGrey); { const A = P(a, 0), B = P(c, 0), E = P(c, D), G = P(a, D); M.poly([...A, ...G, ...E, ...B], y + .05); const o = M.pos.n - 12; if ((B[0] - A[0]) * (E[1] - A[1]) - (B[1] - A[1]) * (E[0] - A[0]) > 0) { /* orientation handled by triangulate */ } void o; }
  if (near) { for (let k = 0; k < 3; k++) { const t = s(4) < .5 ? c - .8 - k * 1.1 : a + .8 + k * 1.1, r = P(t, D - .55); if (t > a && t < c) C.inst[s(9) < .5 ? I.Pot : I.Shrub].push(r[0], y + .05, r[1], s(10 + k) * 6, .8 + s(20 + k) * .5); } if (up > .3 && s(8) < .5 && D > 5) { const r = P((g0 + g1) / 2, D * .45); C.inst[I.Car].push(r[0], y + .05, r[1], Math.atan2(nx, nz), 1); } }
}

// Modelling kit for the hand-built landmarks: arches, domes, minarets, stairs, battlements, lattice and collision, in nested local frames.
import { gridTris, L, Mesher, type MeshData, type RGB, type Tris } from '../mesher';
import { hash } from '../../core/util';

export interface Plan { id: string; name: string; x: number; z: number; ang: number; len: number; wid: number; ring: number[] }
export interface MarkProp { id: string; x: number; y: number; z: number; yaw: number; s: number; tint: number }
export interface MarkSpot { x: number; y: number; z: number; yaw: number; clips: string[]; role: string; p: number; h: number; who?: string; sit?: boolean; open?: [number, number] }
export interface MarkArea { id: string; x: number; z: number; r: number; n: number; y?: number; act: Record<string, number>; focus?: { x: number; z: number }; women?: number; kids?: number; poly?: number[]; hours?: string }
export interface MarkAct { id: string; label: string; x: number; y: number; z: number; r: number; to?: [number, number, number, number]; say?: string; /** what happens, for things the game itself put there */ run?: () => void; /** ready-made second line of the prompt */ sub?: string }
export interface MarkShop { x: number; y: number; z: number; yaw: number; w: number; d: number; type: number; cell: number; open: boolean; up: number; kx: number; kz: number; h: number }
export interface MarkMsg { rooms: number[]; shops: MarkShop[]; id: string; x: number; z: number; y: number; r: number; top: number; lod: number; mesh: MeshData; col: Tris | null; props: MarkProp[]; stalls: { kind: string; x: number; y: number; z: number; yaw: number }[]; spots: MarkSpot[]; areas: MarkArea[]; acts: MarkAct[]; pools: number[]; glows: number[] }
export const LAT = 47 as L, ORN = 62 as L; // extra surface layers: see-through lattice, ornament sheet
export const C = { white: [255, 252, 244] as RGB, marble: [244, 240, 230] as RGB, red: [160, 88, 68] as RGB, redDark: [138, 74, 58] as RGB, redLight: [184, 114, 92] as RGB, brick: [255, 226, 212] as RGB, cream: [236, 224, 198] as RGB, gold: [226, 176, 72] as RGB, steel: [190, 196, 200] as RGB, dark: [58, 54, 50] as RGB, grey: [176, 172, 164] as RGB, green: [40, 112, 82] as RGB };
export type ArchKind = 'm' | 'c' | 'r' | 'g' | 's';
/** arch curve from the left springing to the right one; x in -w/2..w/2, y above the opening's foot */
export function curve(kind: ArchKind, w: number, sp: number, h: number, n: number): [number, number][] {
  const p: [number, number][] = []; if (kind === 's') return [[-w / 2, sp], [-w / 4, sp + (h - sp) * .75], [0, h], [w / 4, sp + (h - sp) * .75], [w / 2, sp]]; if (kind === 'c') n = Math.max(n, 36);
  for (let i = 0; i <= n; i++) { const t = Math.PI * i / n, c = -Math.cos(t), s = Math.sin(t); let y = kind === 'r' ? s : kind === 'g' ? Math.sqrt(Math.max(0, 1 - ((Math.abs(c) + .6) / 1.6) ** 2)) / Math.sqrt(1 - .140625) : .84 * s + .16 * (1 - Math.abs(c)), k = 1; if (kind === 'c') k = 1 - .1 * (1 - Math.abs(Math.cos(9 * (t - Math.PI / 2)))) * (i && i < n ? 1 : 0); p.push([c * w / 2 * k, sp + (h - sp) * Math.min(1, y) * k]); }
  p[0] = [-w / 2, sp]; p[n] = [w / 2, sp]; return p;
}
type V3 = readonly number[]; const ROWS = 6;
export class Kit {
  M = new Mesher(); private C: number[] = []; private S: number[][] = []; x = 0; y = 0; z = 0; yaw = 0; cs = 1; sn = 0; flood = 0; top = 0;
  props: MarkProp[] = []; stalls: MarkMsg['stalls'] = []; spots: MarkSpot[] = []; areas: MarkArea[] = []; acts: MarkAct[] = []; shops: MarkShop[] = []; pools: number[] = []; glows: number[] = []; rooms: number[] = [];
  constructor(public P: Plan, public lod: number, private T: (x: number, z: number) => number) { }
  get hi() { return this.lod === 0; }
  /** near : far */
  n(a: number, b: number) { return this.lod ? b : a; }
  ground(x = 0, z = 0) { const p = this.pt(x, z); return this.T(p[0] + this.P.x, p[1] + this.P.z); }
  pt(x: number, z: number): [number, number] { return [this.x + x * this.cs + z * this.sn, this.z - x * this.sn + z * this.cs]; }
  world(x: number, z: number): [number, number] { const p = this.pt(x, z); return [p[0] + this.P.x, p[1] + this.P.z]; }
  /** world position -> current frame */
  inv(wx: number, wz: number): [number, number] { const a = wx - this.P.x - this.x, b = wz - this.P.z - this.z; return [a * this.cs - b * this.sn, a * this.sn + b * this.cs]; }
  push(x: number, y: number, z: number, yaw = 0) { this.S.push([this.x, this.y, this.z, this.yaw]); const p = this.pt(x, z); this.x = p[0]; this.z = p[1]; this.y += y; this.yaw += yaw; this.sync(); return this; }
  pop() { [this.x, this.y, this.z, this.yaw] = this.S.pop()!; this.sync(); return this; }
  in(x: number, y: number, z: number, yaw: number, f: () => void) { this.push(x, y, z, yaw); f(); this.pop(); return this; }
  private sync() { this.cs = Math.cos(this.yaw); this.sn = Math.sin(this.yaw); this.M.at(this.x, this.y, this.z, this.yaw); }
  mat(l: number, c: RGB = C.white, a = 255) { this.M.mat(l, c, a); this.M.flags = this.flood; return this; }
  // ---- drawing
  /** convex polygon, counter-clockwise from the front; uv in metres unless given */
  poly(p: V3[], uv?: number[][], normals?: V3[]) {
    const [a, b] = p, c = p[p.length - 1]; let ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2], bx = c[0] - a[0], by = c[1] - a[1], bz = c[2] - a[2]; if (Math.hypot(ax, ay, az) < 1e-5 && p.length > 3) { ax = p[2][0] - a[0]; ay = p[2][1] - a[1]; az = p[2][2] - a[2]; } if (Math.hypot(bx, by, bz) < 1e-5 && p.length > 3) { bx = p[2][0] - b[0]; by = p[2][1] - b[1]; bz = p[2][2] - b[2]; }
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return -1; nx /= l; ny /= l; nz /= l; const f = Math.abs(ny) > .72, hl = Math.hypot(nx, nz) || 1, tx = nz / hl, tz = -nx / hl, M = this.M; const o = M.verts;
    for (let i = 0; i < p.length; i++) { const q = p[i], N = normals?.[i]; const u = uv ? uv[i] : f ? [q[0], q[2]] : [q[0] * tx + q[2] * tz, q[1] + this.y * .0]; M.v(q[0], q[1], q[2], N ? N[0] : nx, N ? N[1] : ny, N ? N[2] : nz, u[0], u[1]); }
    for (let i = 1; i < p.length - 1; i++) M.tri(o, o + i, o + i + 1); return o;
  }
  /** upright rectangle facing +z */
  rect(x0: number, y0: number, x1: number, y1: number, z = 0) { this.poly([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]); return this; }
  /** upright rectangle facing -z */
  back(x0: number, y0: number, x1: number, y1: number, z = 0) { this.poly([[x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z]]); return this; }
  slab(x0: number, z0: number, x1: number, z1: number, y: number, solid = true) { this.poly([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]]); if (solid) this.sFloor([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y); return this; }
  ceil(x0: number, z0: number, x1: number, z1: number, y: number) { this.poly([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]); return this; }
  /** box with its foot at y; solid adds collision */
  box(x: number, y: number, z: number, w: number, h: number, d: number, solid = false, faces = 31, yaw = 0) { this.M.box(x, y, z, w, h, d, yaw, faces); if (solid) this.sBox(x, y, z, w, h, d, yaw); return this; }
  uvc(cell: number, u: number, v: number) { const e = .003; return [((cell % 4) + e + u * (1 - 2 * e)) / 4, ((cell >> 2) + e + v * (1 - 2 * e)) / ROWS]; }
  /** ornament laid flat, facing up or down, repeated in tiles of about s metres */
  ornFlat(cell: number, x0: number, z0: number, x1: number, z1: number, y: number, s = 3, up = true, tint: RGB = C.white, part = [0, 0, 1, 1]) { const nx = Math.max(1, Math.round((x1 - x0) / s)), nz = Math.max(1, Math.round((z1 - z0) / (s * (part[3] - part[1]) / (part[2] - part[0])))), w = (x1 - x0) / nx, d = (z1 - z0) / nz; this.mat(ORN, tint); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = x0 + i * w, b = z0 + j * d, q = (u: number, v: number) => this.uvc(cell, part[u * 2], part[v * 2 + 1]), P = [[a, y, b + d], [a + w, y, b + d], [a + w, y, b], [a, y, b]], T = [q(0, 1), q(1, 1), q(1, 0), q(0, 0)]; up ? this.poly(P, T) : this.poly(P.reverse(), T.reverse()); } return this; }
  /** name board number i from the sheet, w metres wide, centred at x */
  name(i: number, x: number, y: number, z: number, w: number, tint?: RGB) { const f = this.flood; this.flood = Math.max(f, 7 + 8); this.orn(16 + (i >> 2), x - w / 2, y - w / 8, x + w / 2, y + w / 8, z, [0, (i & 3) / 4, 1, ((i & 3) + 1) / 4], tint); this.flood = f; return this; }
  /** ornament from the sheet: 4x4 cells, s = part of the cell [u0,v0,u1,v1] with v downwards */
  orn(cell: number, x0: number, y0: number, x1: number, y1: number, z = .02, s: number[] = [0, 0, 1, 1], tint: RGB = C.white) {
    this.mat(ORN, tint); const q = (u: number, v: number) => this.uvc(cell, u, v); this.poly([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [q(s[0], s[3]), q(s[2], s[3]), q(s[2], s[1]), q(s[0], s[1])]); return this;
  }
  /** ornament repeated along x to keep its shape */
  row(cell: number, x0: number, y0: number, x1: number, y1: number, z = .02, s: number[] = [0, 0, 1, 1], tint?: RGB) { const a = (s[2] - s[0]) / (s[3] - s[1]), n = Math.max(1, Math.round((x1 - x0) / ((y1 - y0) * a))), w = (x1 - x0) / n; for (let i = 0; i < n; i++) this.orn(cell, x0 + i * w, y0, x0 + (i + 1) * w, y1, z, s, tint); return this; }
  grid(cell: number, x0: number, y0: number, x1: number, y1: number, nx: number, ny: number, z = .02, g = .12, s?: number[], tint?: RGB) { const w = (x1 - x0) / nx, h = (y1 - y0) / ny; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) this.orn(cell, x0 + i * w + g, y0 + j * h + g, x0 + (i + 1) * w - g, y0 + (j + 1) * h - g, z, s, tint); return this; }
  /** ornament filling the space between an arch and the rectangle above it, mirrored about the middle */
  spandrel(cx: number, y0: number, o: { w: number; h: number; sp: number; k?: ArchKind }, hw: number, y1: number, z = .03, cell = 1, tint: RGB = C.white, over = .16) {
    const P = curve(o.k ?? 'm', o.w + over * 2, o.sp, o.h + over, this.n(24, 10)), yb = o.sp; this.mat(ORN, tint); const q = (a: number[], b: number[], c: number[], d: number[]) => { const p = [a, b, c, d]; this.poly(p.map(v => [cx + v[0], y0 + v[1], z]), p.map(v => this.uvc(cell, 1 - Math.abs(v[0]) / hw, 1 - (v[1] - yb) / (y1 - yb)))); };
    q([-hw, yb], [P[0][0], yb], [P[0][0], y1], [-hw, y1]); q([P[P.length - 1][0], yb], [hw, yb], [hw, y1], [P[P.length - 1][0], y1]); for (let i = 0; i < P.length - 1; i++) if (P[i + 1][0] - P[i][0] > 1e-4) q(P[i], P[i + 1], [P[i + 1][0], y1], [P[i][0], y1]); return this;
  }
  /** raised border lines around a rectangle */
  frame(x0: number, y0: number, x1: number, y1: number, z = 0, t = .08, c: RGB = C.marble, layer: number = L.Marble, foot = true) { this.mat(layer, c); const q = z + .03; this.rect(x0, y0, x0 + t, y1, q); this.rect(x1 - t, y0, x1, y1, q); this.rect(x0 + t, y1 - t, x1 - t, y1, q); if (foot) this.rect(x0 + t, y0, x1 - t, y0 + t, q); return this; }
  /** wall with an arched opening; the current material is used for wall and soffit */
  arch(x0: number, x1: number, y0: number, y1: number, z: number, o: { w: number; h: number; sp: number; cx?: number; k?: ArchKind; d?: number; n?: number; solid?: boolean; both?: boolean; trim?: number }) {
    const cx = o.cx ?? (x0 + x1) / 2, d = o.d ?? .6, l = cx - o.w / 2, r = cx + o.w / 2, P = curve(o.k ?? 'm', o.w, o.sp, o.h, o.n ?? this.n(18, 8)).map(p => [p[0] + cx, p[1] + y0]), zs = o.both ? [z, z - d] : [z], M = this.M, keep = [M.layer, M.r, M.g, M.b, M.flags] as const;
    zs.forEach((q, b) => { const R = b ? this.back.bind(this) : this.rect.bind(this); if (l > x0 + .001) R(x0, y0, l, y1, q); if (x1 > r + .001) R(r, y0, x1, y1, q); for (let i = 0; i < P.length - 1; i++) { const A = P[i], B = P[i + 1]; if (B[0] - A[0] < 1e-4) continue; const f = [[A[0], A[1], q], [B[0], B[1], q], [B[0], y1, q], [A[0], y1, q]]; this.poly(b ? f.reverse() : f); } });
    for (let i = 0; i < P.length - 1; i++) { const A = P[i], B = P[i + 1]; this.poly([[A[0], A[1], z], [A[0], A[1], z - d], [B[0], B[1], z - d], [B[0], B[1], z]]); } this.poly([[l, y0, z], [l, y0, z - d], [l, y0 + o.sp, z - d], [l, y0 + o.sp, z]]); this.poly([[r, y0, z - d], [r, y0, z], [r, y0 + o.sp, z], [r, y0 + o.sp, z - d]]);
    if (o.solid !== false) { if (l > x0 + .02) this.sBox((x0 + l) / 2, y0, z - d / 2, l - x0, y1 - y0, d); if (x1 > r + .02) this.sBox((x1 + r) / 2, y0, z - d / 2, x1 - r, y1 - y0, d); }
    if (o.trim && this.hi) { this.mat(L.Marble, C.marble); const t = o.trim, q = z + .035; for (let i = 0; i < P.length - 1; i++) { const A = P[i], B = P[i + 1], n = (p: number[]) => { const dx = p[0] - cx, dy = p[1] - (y0 + o.sp) + .25, e = Math.hypot(dx, dy) || 1; return [p[0] + dx / e * t, p[1] + dy / e * t]; }, a = n(A), b = n(B); this.poly([[A[0], A[1], q], [B[0], B[1], q], [b[0], b[1], q], [a[0], a[1], q]]); } this.rect(l - t, y0, l, y0 + o.sp, q); this.rect(r, y0, r + t, y0 + o.sp, q); M.layer = keep[0]; M.r = keep[1]; M.g = keep[2]; M.b = keep[3]; M.flags = keep[4]; }
    return this;
  }
  /** blind arched niche: dark-shaded recess panel */
  niche(cx: number, y0: number, w: number, h: number, sp: number, z: number, o: { k?: ArchKind; d?: number; back?: () => void } = {}) { const P = curve(o.k ?? 'm', w, sp, h, this.n(16, 6)), d = o.d ?? .5; this.poly([[cx - w / 2, y0, z - d], [cx + w / 2, y0, z - d], ...P.slice().reverse().map(p => [cx + p[0], y0 + p[1], z - d])]); return this; }
  /** free surface f(u,v) with smooth normals; u,v in 0..1, facing side: counter-clockwise in (u right, v up) */
  surf(nu: number, nv: number, f: (u: number, v: number) => V3, su = 1, sv = 1, two = false) {
    const M = this.M, e = 1e-3, o = M.verts; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = f(u, v), a = f(Math.min(1, u + e), v), b = f(Math.max(0, u - e), v), c = f(u, Math.min(1, v + e)), d = f(u, Math.max(0, v - e)), A = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], B = [c[0] - d[0], c[1] - d[1], c[2] - d[2]]; let nx = A[1] * B[2] - A[2] * B[1], ny = A[2] * B[0] - A[0] * B[2], nz = A[0] * B[1] - A[1] * B[0]; const l = Math.hypot(nx, ny, nz); if (l > 1e-12) { nx /= l; ny /= l; nz /= l; } else { nx = 0; ny = 1; nz = 0; } M.v(p[0], p[1], p[2], nx, ny, nz, u * su, v * sv); }
    const W = nu + 1; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = o + j * W + i; M.quadI(k, k + 1, k + W + 1, k + W); } if (two) this.surf(nu, nv, (u, v) => f(1 - u, v), su, sv); return this;
  }
  lathe(x: number, y: number, z: number, prof: number[], seg = 24, sy = 1) { this.M.lathe(x, y, z, sy === 1 ? prof : prof.map((v, i) => i % 2 ? v * sy : v), seg); return this; }
  /** flat-sided tapering tower stage */
  ngon(x: number, y: number, z: number, n: number, r0: number, r1: number, h: number, rot = Math.PI / n, cap = true, solid = false) {
    let u = 0; for (let i = 0; i < n; i++) { const a = rot + i / n * 6.28319, b = rot + (i + 1) / n * 6.28319, A = [Math.sin(a), Math.cos(a)], B = [Math.sin(b), Math.cos(b)], w = 2 * r0 * Math.sin(Math.PI / n), m = (r0 - r1) * Math.sin(Math.PI / n); this.poly([[x + A[0] * r0, y, z + A[1] * r0], [x + B[0] * r0, y, z + B[1] * r0], [x + B[0] * r1, y + h, z + B[1] * r1], [x + A[0] * r1, y + h, z + A[1] * r1]], [[u, 0], [u + w, 0], [u + w - m, h], [u + m, h]]); u += w; }
    if (cap) this.poly(Array.from({ length: n }, (_, i) => { const a = rot + i / n * 6.28319; return [x + Math.sin(a) * r1, y + h, z + Math.cos(a) * r1]; })); if (solid) this.sCyl(x, y, z, Math.max(r0, r1), h, n, rot); return this;
  }
  /** run f on every side of an n-gon: frame origin mid-side, +z outward, x along the side; gives the side width */
  sides(x: number, y: number, z: number, n: number, r: number, f: (i: number, w: number) => void, rot = Math.PI / n) { const w = 2 * r * Math.sin(Math.PI / n), ap = r * Math.cos(Math.PI / n); for (let i = 0; i < n; i++) { const a = rot + (i + .5) / n * 6.28319; this.in(x + Math.sin(a) * ap, y, z + Math.cos(a) * ap, a, () => f(i, w)); } return this; }
  /** Mughal bulbous dome with lotus finial */
  dome(x: number, y: number, z: number, r: number, h: number, o: { l?: number; c?: RGB; seg?: number; rib?: number; amp?: number; fin?: RGB | null; bulge?: number; solid?: boolean; lotus?: boolean; onion?: boolean } = {}) {
    const seg = o.seg ?? this.n(40, 16), B = o.bulge ?? 1, P = o.onion === false ? [[1, 0], [.985, .17], [.94, .34], [.86, .5], [.74, .66], [.58, .8], [.38, .91], [.18, .975], [.02, 1]] : [[.93, 0], [.985, .07], [1, .16], [.995, .26], [.955, .38], [.875, .5], [.755, .62], [.6, .73], [.43, .82], [.27, .89], [.145, .94], [.065, .975], [.03, 1]]; this.mat(o.l ?? L.Marble, o.c ?? C.marble); const prof = P.flatMap(([a, b], i) => [r * (i && i < 6 ? 1 + (a - 1) * B + (B - 1) * .05 : a), h * b]);
    if (o.rib) { const n = o.rib, amp = o.amp ?? .06; this.surf(n * this.n(6, 2), this.n(18, 8), (u, v) => { const k = v * (P.length - 1), i = Math.min(P.length - 2, Math.floor(k)), t = k - i, a = P[i][0] + (P[i + 1][0] - P[i][0]) * t, b = P[i][1] + (P[i + 1][1] - P[i][1]) * t, q = u * 6.28319, R = r * a * (1 - amp + amp * Math.abs(Math.sin(q * n / 2)) * 1.4); return [x + Math.sin(q) * R, y + h * b, z + Math.cos(q) * R]; }, 6 * r, h); } else this.lathe(x, y, z, prof, seg);
    if (o.lotus !== false && this.hi) { const s = r * .3; this.lathe(x, y + h * .915, z, [r * .23, 0, r * .3, .06 * s, r * .16, .25 * s, r * .07, .42 * s, r * .03, .5 * s], 20); } if (o.fin !== null) { const f = r * .17; this.mat(L.Metal, o.fin ?? C.gold); this.lathe(x, y + h * .985, z, [f * .25, 0, f * .3, f * .6, f * .85, f * 1.1, f * .85, f * 1.7, f * .25, f * 2.3, f * .5, f * 2.8, f * .5, f * 3.2, f * .16, f * 3.7, f * .1, f * 4.6, .004, f * 5.8], this.n(12, 6)); }
    if (o.solid) this.sCyl(x, y, z, r * .97, h * .6, 12); this.top = Math.max(this.top, this.y + y + h); return this;
  }
  /** domed kiosk on columns */
  chhatri(x: number, y: number, z: number, r: number, o: { n?: number; h?: number; l?: number; c?: RGB; dl?: number; dc?: RGB; solid?: boolean; rot?: number; dh?: number; fin?: RGB } = {}) {
    const n = o.n ?? 8, h = o.h ?? r * 1.5, l = o.l ?? L.Plaster, c = o.c ?? C.red, rot = o.rot ?? Math.PI / n, t = r * .1; this.mat(l, c); this.ngon(x, y, z, n, r * 1.12, r * 1.12, r * .1, rot); for (let i = 0; i < n; i++) { const a = rot + i / n * 6.28319, px = x + Math.sin(a) * r * .94, pz = z + Math.cos(a) * r * .94; this.hi ? this.lathe(px, y + r * .1, pz, [t * 1.5, 0, t * 1.5, h * .08, t, h * .12, t * .85, h * .78, t * 1.6, h * .9, t * 1.7, h], 8) : this.box(px, y + r * .1, pz, t * 1.7, h, t * 1.7, false, 15); if (o.solid) this.sBox(px, y, pz, t * 2, h, t * 2); }
    if (this.hi) this.sides(x, y + r * .1, z, n, r * .94, (_i, w) => { this.mat(l, c); this.arch(-w / 2, w / 2, h * .45, h * 1.02, t * .5, { w: w - t * 2, h: h * .46, sp: h * .16, k: 'c', d: t, solid: false, both: true, n: 24 }); }, rot);
    this.mat(l, c); const e = y + r * .1 + h; this.lathe(x, e, z, [r * .8, -.02 * r, r * 1.5, -.2 * r, r * 1.52, -.14 * r, r * 1.02, .1 * r, r * 1.02, .3 * r, r * .98, .34 * r], n); this.dome(x, e + r * .32, z, r * .94, o.dh ?? r * 1.25, { l: o.dl ?? L.Marble, c: o.dc ?? C.marble, seg: this.n(24, 10), fin: o.fin }); return this;
  }
  /** row of pointed merlons along a line, outward = left-hand side of the walk when seen from above looking along +x with +z outward */
  merlons(x0: number, z0: number, x1: number, z1: number, y: number, o: { h?: number; w?: number; t?: number; gap?: number; k?: 'lotus' | 'step' } = {}) {
    const l = Math.hypot(x1 - x0, z1 - z0); if (l < .3) return this; const h = o.h ?? 1, w0 = o.w ?? .8, t = o.t ?? .28, a = Math.atan2(-(z1 - z0), x1 - x0); if (this.lod) { this.in(x0, y, z0, a, () => { this.box(l / 2, 0, -t / 2, l, h * .62, t, false, 29); }); return this; }
    const n = Math.max(1, Math.round(l / w0)), w = l / n, g = o.gap ?? .1, S = o.k === 'step' ? [[.5, 0], [.5, .55], [.32, .55], [.32, .8], [.14, .8], [.14, 1]] : [[.5, 0], [.5, .34], [.44, .56], [.27, .76], [.1, .9], [0, 1]];
    this.in(x0, y, z0, a, () => { for (let i = 0; i < n; i++) { const c = (i + .5) * w, W = w * (1 - g), R = S.map(p => [c + p[0] * W, p[1] * h]), A = S.slice().reverse().map(p => [c - p[0] * W, p[1] * h]), F = [...R, ...(S[5][0] ? A : A.slice(1))]; if (o.k === 'step') { for (const [q, y0, y1] of [[.5, 0, .55], [.32, .55, .8], [.14, .8, 1]]) this.box(c, y0 * h, -t / 2, q * 2 * W, (y1 - y0) * h, t, false, 31); continue; } this.poly(F.map(p => [p[0], p[1], 0])); this.poly(F.map(p => [p[0], p[1], -t]).reverse()); for (let k = 0; k < F.length - 1; k++) this.poly([[F[k][0], F[k][1], 0], [F[k][0], F[k][1], -t], [F[k + 1][0], F[k + 1][1], -t], [F[k + 1][0], F[k + 1][1], 0]]); } }); return this;
  }
  /** flight rising from z0 (front, y0) back to z1 (y1) */
  stairs(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, o: { rise?: number; side?: boolean } = {}) {
    const n = this.hi ? Math.max(1, Math.round((y1 - y0) / (o.rise ?? .17))) : Math.max(1, Math.round((y1 - y0) / .9)), d = (z1 - z0) / n, h = (y1 - y0) / n; for (let i = 0; i < n; i++) { const z = z0 + i * d, y = y0 + i * h; this.rect(x0, y, x1, y + h, z); this.poly([[x0, y + h, z], [x1, y + h, z], [x1, y + h, z + d], [x0, y + h, z + d]]); if (o.side !== false) { this.poly([[x1, y0, z], [x1, y0, z + d], [x1, y + h, z + d], [x1, y + h, z]]); this.poly([[x0, y0, z + d], [x0, y0, z], [x0, y + h, z], [x0, y + h, z + d]]); } }
    this.sRamp(x0, x1, z0, z1, y0, y1); return this;
  }
  /** steps around a full rectangle or n-gon plinth */
  ringSteps(x: number, y: number, z: number, n: number, r0: number, r1: number, h: number, rot = Math.PI / n, solid = true) { const k = this.hi ? Math.max(1, Math.round(h / .17)) : 1, dr = (r0 - r1) / k, dh = h / k; for (let i = 0; i < k; i++) { const a = r0 - i * dr, b = r0 - (i + 1) * dr; for (let q = 0; q < n; q++) { const s = rot + q / n * 6.28319, e = rot + (q + 1) / n * 6.28319, A = [Math.sin(s), Math.cos(s)], B = [Math.sin(e), Math.cos(e)], Y = y + i * dh; this.poly([[x + A[0] * a, Y, z + A[1] * a], [x + B[0] * a, Y, z + B[1] * a], [x + B[0] * a, Y + dh, z + B[1] * a], [x + A[0] * a, Y + dh, z + A[1] * a]]); this.poly([[x + A[0] * a, Y + dh, z + A[1] * a], [x + B[0] * a, Y + dh, z + B[1] * a], [x + B[0] * b, Y + dh, z + B[1] * b], [x + A[0] * b, Y + dh, z + A[1] * b]]); } } if (solid) for (let q = 0; q < n; q++) { const s = rot + q / n * 6.28319, e = rot + (q + 1) / n * 6.28319, P = (g: number, r: number, Y: number) => [x + Math.sin(g) * r, Y, z + Math.cos(g) * r]; this.sQuad(P(s, r0, y), P(e, r0, y), P(e, r1, y + h), P(s, r1, y + h)); } return this; }
  rail(pts: number[][], y: number, h = 1.05, o: { c?: RGB; l?: number; r?: number; step?: number; solid?: boolean; mid?: number } = {}) { for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / (o.step ?? 1.4))), r = o.r ?? .025; this.mat(o.l ?? L.Metal, o.c ?? C.steel); if (this.hi) { for (let k = 0; k <= (o.mid ?? 2); k++) this.M.bar(a[0], y + h * (1 - k * .34), a[1], b[0], y + h * (1 - k * .34), b[1], k ? r * .6 : r, 6); for (let k = 0; k <= n; k++) { const t = k / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; this.M.bar(x, y, z, x, y + h, z, r, 5); } } if (o.solid !== false) this.sWall(a[0], a[1], b[0], b[1], y, y + Math.max(h, 1.15)); } return this; }
  /** pierced stone or concrete screen */
  lattice(x0: number, y0: number, x1: number, y1: number, z: number, cw = .3, ch = .3, o: { c?: RGB; style?: number; solid?: boolean; both?: boolean } = {}) { const M = this.M; this.mat(LAT, o.c ?? C.marble); M.bay = Math.round(cw * 50); M.fh = Math.round(ch * 50); M.kind = 0; M.extra = o.style ?? 0; this.rect(x0, y0, x1, y1, z); if (o.both !== false) this.back(x0, y0, x1, y1, z - .001); if (o.solid) this.sWall(x0, z, x1, z, y0, y1); return this; }
  water(x0: number, z0: number, x1: number, z1: number, y: number) { this.mat(45 as L); this.mat(48 as L, [70, 110, 112]); this.poly([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]]); return this; }
  /** a shop unit you can walk into: front centre at x, facing +z; stock comes from the shelf art of its trade */
  shop(x: number, y: number, z: number, w: number, d: number, h: number, type: number, nm: number, o: { board?: boolean; wall?: RGB } = {}) {
    const p = this.world(x, z), ks = this.world(x + w / 2 - .75, z - d + 1.15), sl = (64 + type) as L; this.shops.push({ x: p[0], y: y + this.y - .14, z: p[1], yaw: this.yaw, w, d, type, cell: 1000 + nm, open: true, up: 1, kx: ks[0], kz: ks[1], h }); const sh = h - .45, art = (x0: number, x1: number, f: (a: number, b: number) => V3[], v1: number) => { const n = Math.max(1, Math.round((x1 - x0) / 4.2)), e = (x1 - x0) / n; for (let i = 0; i < n; i++) { this.mat(sl); this.poly(f(x0 + i * e, x0 + (i + 1) * e), [[0, 0], [1, 0], [1, v1], [0, v1]]); } }, hh = Math.min(sh, 2.75);
    this.in(x, y, z, 0, () => { const W = w / 2; this.mat(L.Marble, [240, 236, 228]); this.slab(-W, -d, W, 0, .015); art(-W + .02, W - .02, (a, b) => [[a, 0, -d], [b, 0, -d], [b, hh, -d], [a, hh, -d]], 1); art(-d, -.5, (a, b) => [[-W, 0, -a - d - .5], [-W, 0, -b - d - .5], [-W, hh, -b - d - .5], [-W, hh, -a - d - .5]], 1); art(-d, -.5, (a, b) => [[W, 0, a], [W, 0, b], [W, hh, b], [W, hh, a]], 1); this.mat(L.Plaster, o.wall ?? [244, 240, 230]); this.poly([[W, 0, 0], [W, 0, -d], [W, h, -d], [W, h, 0]].map(q => [q[0] + .012, q[1], q[2]]).reverse()); if (h > hh) { this.rect(-W, hh, W, h, -d); this.poly([[-W, hh, -d], [-W, hh, 0], [-W, h, 0], [-W, h, -d]].reverse()); } this.ceil(-W, -d, W, 0, h - .02); this.mat(L.Glow, [255, 246, 226]); for (let i = 0; i < Math.max(1, Math.floor(w / 3)); i++) this.box(-W + (i + .5) * w / Math.max(1, Math.floor(w / 3)), h - .1, -d * .5, 1.3, .06, .3, false, 47); if (this.hi) { this.mat(L.WoodFine, [176, 132, 96]); this.box(W - 1.2, 0, -d + 1.9, 2, 1, .55, true); this.mat(L.Marble, [250, 248, 242]); this.box(W - 1.2, 1, -d + 1.9, 2.1, .05, .65); this.prop('register', W - .8, 1.05, -d + 1.9, 0); } this.sWall(-W, -d + .1, W, -d + .1, 0, h); this.sWall(-W + .06, -d, -W + .06, 0, 0, h); this.sWall(W - .06, -d, W - .06, 0, 0, h); if (o.board !== false) this.name(nm, 0, h + .42, .1, Math.min(w * .82, 5.2)); }); this.pool(x, z - d / 2, Math.max(w, d) * .9, 2.6, 1, .8); return this;
  }
  // ---- collision, in the current frame
  private sp(p: V3) { const q = this.pt(p[0], p[2]); this.C.push(q[0], p[1] + this.y, q[1]); }
  sTri(a: V3, b: V3, c: V3) { if (this.lod) return; this.sp(a); this.sp(b); this.sp(c); }
  sQuad(a: V3, b: V3, c: V3, d: V3) { this.sTri(a, b, c); this.sTri(a, c, d); return this; }
  sWall(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number) { return this.sQuad([x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]); }
  sBox(x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) { if (this.lod) return this; const c = Math.cos(yaw), s = Math.sin(yaw), P = (a: number, b: number) => [x + a * c + b * s, z - a * s + b * c], q = [P(-w / 2, d / 2), P(w / 2, d / 2), P(w / 2, -d / 2), P(-w / 2, -d / 2)]; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; this.sWall(a[0], a[1], b[0], b[1], y, y + h); } return this.sQuad([q[0][0], y + h, q[0][1]], [q[1][0], y + h, q[1][1]], [q[2][0], y + h, q[2][1]], [q[3][0], y + h, q[3][1]]); }
  sCyl(x: number, y: number, z: number, r: number, h: number, n = 8, rot = 0) { for (let i = 0; i < n; i++) { const a = rot + i / n * 6.28319, b = rot + (i + 1) / n * 6.28319; this.sWall(x + Math.sin(a) * r, z + Math.cos(a) * r, x + Math.sin(b) * r, z + Math.cos(b) * r, y, y + h); this.sTri([x, y + h, z], [x + Math.sin(a) * r, y + h, z + Math.cos(a) * r], [x + Math.sin(b) * r, y + h, z + Math.cos(b) * r]); } return this; }
  sFloor(p: number[][], y: number) { for (let i = 1; i < p.length - 1; i++) this.sTri([p[0][0], y, p[0][1]], [p[i][0], y, p[i][1]], [p[i + 1][0], y, p[i + 1][1]]); return this; }
  sRamp(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number) { return this.sQuad([x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1]); }
  // ---- life
  prop(id: string, x: number, y: number, z: number, yaw = 0, s = 1, tint = 0xffffff) { const p = this.world(x, z); this.props.push({ id, x: p[0], y: y + this.y, z: p[1], yaw: yaw + this.yaw, s, tint }); return this; }
  stall(kind: string, x: number, y: number, z: number, yaw = 0) { const p = this.world(x, z); this.stalls.push({ kind, x: p[0], y: y + this.y, z: p[1], yaw: yaw + this.yaw }); return this; }
  spot(x: number, y: number, z: number, yaw: number, clips: string[], p = .6, o: Partial<MarkSpot> = {}) { const q = this.world(x, z); this.spots.push({ x: q[0], y: y + this.y, z: q[1], yaw: yaw + this.yaw, clips, role: 'idle', p, h: hash(Math.round(q[0] * 9), Math.round(q[1] * 9), 7), who: 'any', ...o }); return this; }
  area(id: string, x: number, z: number, r: number, n: number, act: Record<string, number>, o: Partial<MarkArea> & { local?: number[] } = {}) { const p = this.world(x, z), { local, ...e } = o, a: MarkArea = { id: this.P.id + ':' + id, x: p[0], z: p[1], r, n, act, ...e }; if (a.y !== undefined) a.y += this.y; if (local) { a.poly = []; for (let i = 0; i < local.length; i += 2) a.poly.push(...this.world(local[i], local[i + 1])); } if (e.focus) { const f = this.world(e.focus.x, e.focus.z); a.focus = { x: f[0], z: f[1] }; } this.areas.push(a); return this; }
  act(id: string, label: string, x: number, y: number, z: number, r = 2, to?: [number, number, number, number], say?: string) { const p = this.world(x, z); const a: MarkAct = { id: this.P.id + ':' + id, label, x: p[0], y: y + this.y, z: p[1], r, say }; if (to) { const q = this.world(to[0], to[2]); a.to = [q[0], to[1] + this.y, q[1], to[3] + this.yaw]; } this.acts.push(a); return this; }
  /** light on the ground (radius, lamp height, colour index, strength) and optional visible lamp */
  pool(x: number, z: number, r: number, h: number, c: number, k: number) { const p = this.world(x, z); this.pools.push(p[0], p[1], r, h, c, k); return this; }
  /** a lit indoor volume */
  room(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number) { const p = this.world((x0 + x1) / 2, (z0 + z1) / 2); this.rooms.push(p[0], p[1], (x1 - x0) / 2, (z1 - z0) / 2, this.cs, this.sn, y0 + this.y, y1 + this.y); return this; }
  glow(x: number, y: number, z: number, size: number, c: number, k: number) { const p = this.world(x, z); this.glows.push(p[0], y + this.y, p[1], size, c, k); return this; }
  done(): MarkMsg {
    const mesh = this.M.done(), P = this.P; let r = 4, top = this.top, y = 1e9; for (let i = 0; i < mesh.pos.length; i += 3) { r = Math.max(r, Math.hypot(mesh.pos[i], mesh.pos[i + 2])); top = Math.max(top, mesh.pos[i + 1]); y = Math.min(y, mesh.pos[i + 1]); }
    let col: Tris | null = null; if (this.C.length) { const a = new Float32Array(this.C); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < a.length; i += 3) { x0 = Math.min(x0, a[i]); x1 = Math.max(x1, a[i]); z0 = Math.min(z0, a[i + 2]); z1 = Math.max(z1, a[i + 2]); } col = gridTris(a, x0 - 1, z0 - 1, x1 + 1, z1 + 1); r = Math.max(r, x1, z1, -x0, -z0); }
    return { rooms: this.rooms, shops: this.shops, id: P.id, x: P.x, z: P.z, y, r, top, lod: this.lod, mesh, col, props: this.props, stalls: this.stalls, spots: this.spots, areas: this.areas, acts: this.acts, pools: this.pools, glows: this.glows };
  }
}

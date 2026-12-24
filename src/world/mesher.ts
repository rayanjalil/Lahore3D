// Growable mesh writer for all static masonry (buildings, kerbs, landmarks). One vertex format -> one material -> few draw calls.
import { F32, U32, U8 } from '../core/util';
import { classOf } from './split';

/** texture-array layers, must match render/materials.ts */
export const enum L { Plaster, OldPlaster, BrokenPlaster, RawBrick, MughalBrick, RedBrick, Concrete, Stone, Shutter, Corrugated, Tile, Peeled, Granite, Marble, Wood, WoodFine, Fabric, Sandstone, FloorConc, BrickFloor, TuffRed, TuffGrey, PaverSq, Chequer, Asphalt, Grass, Soil, Metal = 40, Paint, Glow, Glass, Inlay, Grill, Solar, Sign = 60, Ad, Shop = 64 }
export const TEX_LAYERS = ['plaster', 'oldplaster', 'brokenplaster', 'rawbrick', 'mughalbrick', 'redbrick', 'concrete', 'stone', 'shutter', 'corrugated', 'tile', 'peeled', 'granite', 'marble', 'wood', 'woodfine', 'fabric', 'sandstone', 'floorconc', 'brickfloor', 'tuffred', 'tuffgrey', 'paversq', 'chequer', 'asphalt', 'grass', 'dirt'];
/** window layouts evaluated in the facade shader */
export const enum K { None, House, HouseWide, OldCity, Villa, Curtain, Institute, Shed, Colonial, Mosque, Showroom, Flats, Vent, Door, Gate, Muqarnas }
/** [probability, max fraction of bay, width, +width*rand, height, +height*rand, sill, min clearance above, arched, recess depth]; the GLSL facade code is generated from this same table */
export const WIN: number[][] = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [.86, .62, 1.0, .5, 1.15, .35, .95, .5, 0, .16], [.92, .74, 1.6, 1.0, 1.4, .5, .75, .5, 0, .18], [.93, .66, .75, .35, 1.6, .45, .5, .45, 1, .2],
  [.95, .84, 1.8, 1.4, 1.7, .8, .4, .45, 0, .2], [1, 1, 9, 0, 9, 0, 0, 0, 0, .06], [1, .66, 1.9, .5, 1.45, .2, .95, .5, 0, .2],
  [.8, .5, 1.2, .6, .6, .25, 2.2, .4, 0, .12], [1, .52, 1.0, .3, 2.1, .3, .6, .6, 1, .3], [1, .66, 1.6, .8, 2.6, .5, .25, .5, 1, .22],
  [1, .95, 6, 0, 4, 0, .12, .5, 0, .1], [1, .6, 1.5, .5, 2.05, .1, .12, .5, 0, .5], [.3, .3, .55, .1, .42, .1, 1.95, .4, 0, .12]];
export type RGB = readonly [number, number, number];
export interface MeshData { pos: Float32Array; nor: Int8Array; uv: Float32Array; m: Uint8Array; n: Uint8Array; c: Uint8Array; idx: Uint32Array; /** per triangle: thickness class + 1, or 0 to work it out */ tag: Uint8Array; /** see split.ts */ parts?: Float32Array }

export class Mesher {
  pos = new F32(1 << 15); uv = new F32(1 << 14); nor = new U8(1 << 14); m = new U8(1 << 14); nn = new U8(1 << 14); c = new U8(1 << 14); idx = new U32(1 << 15);
  layer = 0; kind = 0; seed = 0; flags = 0; bay = 0; fh = 0; floors = 0; extra = 0; r = 255; g = 255; b = 255; a = 255;
  ox = 0; oy = 0; oz = 0; // transform: translation + yaw applied to every vertex
  cs = 1; sn = 0;
  get verts() { return this.pos.n / 3; }
  mat(layer: number, col: RGB = [255, 255, 255], a = 255) { this.layer = layer; this.r = col[0]; this.g = col[1]; this.b = col[2]; this.a = a; this.kind = 0; this.flags = 0; this.bay = 0; this.fh = 0; this.floors = 0; this.extra = 0; return this; }
  win(kind: number, bay: number, fh: number, floors: number, flags = 0, extra = 0) { this.kind = kind; this.bay = Math.min(255, Math.round(bay * 20)); this.fh = Math.min(255, Math.round(fh * 50)); this.floors = floors; this.flags = flags; this.extra = extra; return this; }
  at(x: number, y: number, z: number, yaw = 0) { this.ox = x; this.oy = y; this.oz = z; this.cs = Math.cos(yaw); this.sn = Math.sin(yaw); return this; }
  reset() { this.ox = this.oy = this.oz = 0; this.cs = 1; this.sn = 0; return this; }
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, w: number) {
    const p = this.pos, i = p.n / 3; p.need(3); p.a[p.n++] = this.ox + x * this.cs + z * this.sn; p.a[p.n++] = this.oy + y; p.a[p.n++] = this.oz - x * this.sn + z * this.cs;
    const q = this.nor; q.need(4); q.a[q.n++] = Math.round((nx * this.cs + nz * this.sn) * 127) & 255; q.a[q.n++] = Math.round(ny * 127) & 255; q.a[q.n++] = Math.round((-nx * this.sn + nz * this.cs) * 127) & 255; q.a[q.n++] = 0;
    const t = this.uv; t.need(2); t.a[t.n++] = u; t.a[t.n++] = w;
    const m = this.m; m.need(4); m.a[m.n++] = this.layer; m.a[m.n++] = this.kind; m.a[m.n++] = this.seed; m.a[m.n++] = this.flags;
    const n = this.nn; n.need(4); n.a[n.n++] = this.bay; n.a[n.n++] = this.fh; n.a[n.n++] = this.floors; n.a[n.n++] = this.extra;
    const c = this.c; c.need(4); c.a[c.n++] = this.r; c.a[c.n++] = this.g; c.a[c.n++] = this.b; c.a[c.n++] = this.a;
    return i;
  }
  /** how thick the thing being built looks from the street, in metres; 0 when its shape tells */ thick = 0; private tag = new U8(1 << 14);
  tri(a: number, b: number, c: number) { const t = this.idx; t.need(3); t.a[t.n++] = a; t.a[t.n++] = b; t.a[t.n++] = c; const g = this.tag; g.need(1); g.a[g.n++] = this.thick ? classOf(this.thick) + 1 : 0; }
  quadI(a: number, b: number, c: number, d: number) { this.tri(a, b, c); this.tri(a, c, d); }
  /** planar quad p0..p3 counter-clockwise from the front; uv in metres by default */
  quad(p: readonly number[], u0 = 0, v0 = 0, u1?: number, v1?: number) {
    const ax = p[3] - p[0], ay = p[4] - p[1], az = p[5] - p[2], bx = p[9] - p[0], by = p[10] - p[1], bz = p[11] - p[2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const U = u1 ?? u0 + Math.hypot(ax, ay, az), V = v1 ?? v0 + Math.hypot(bx, by, bz);
    const i = this.v(p[0], p[1], p[2], nx, ny, nz, u0, v0); this.v(p[3], p[4], p[5], nx, ny, nz, U, v0); this.v(p[6], p[7], p[8], nx, ny, nz, U, V); this.v(p[9], p[10], p[11], nx, ny, nz, u0, V);
    this.quadI(i, i + 1, i + 2, i + 3); return i;
  }
  /** vertical wall from (x0,z0) to (x1,z1); front faces the right-hand side when walking 0->1 with y up (outward for our footprints) */
  wall(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, u0 = 0, u1?: number, v0 = y0, v1 = y1) {
    const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1e-6, nx = dz / l, nz = -dx / l; u1 ??= u0 + l;
    const i = this.v(x1, y0, z1, nx, 0, nz, u1, v0); this.v(x0, y0, z0, nx, 0, nz, u0, v0); this.v(x0, y1, z0, nx, 0, nz, u0, v1); this.v(x1, y1, z1, nx, 0, nz, u1, v1);
    this.quadI(i, i + 1, i + 2, i + 3); return i;
  }
  /** outward panel on an edge, pushed out by off; uv runs left to right as seen by a viewer in front (for signs, shelves, adverts) */
  face(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, off = 0, uL = 0, vB = 0, uR = 1, vT = 1) {
    const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1e-6, nx = dz / l, nz = -dx / l, ox = nx * off, oz = nz * off;
    const i = this.v(x1 + ox, y0, z1 + oz, nx, 0, nz, uL, vB); this.v(x0 + ox, y0, z0 + oz, nx, 0, nz, uR, vB); this.v(x0 + ox, y1, z0 + oz, nx, 0, nz, uR, vT); this.v(x1 + ox, y1, z1 + oz, nx, 0, nz, uL, vT);
    this.quadI(i, i + 1, i + 2, i + 3); return i;
  }
  /** oriented box, centre-bottom origin. faces bitmask: 1 +x 2 -x 4 +z 8 -z 16 top 32 bottom */
  box(cx: number, y: number, cz: number, w: number, h: number, d: number, yaw = 0, faces = 31) {
    const s = Math.sin(yaw), c = Math.cos(yaw), hx = w / 2, hz = d / 2, P = (x: number, yy: number, z: number) => [cx + x * c + z * s, y + yy, cz - x * s + z * c];
    const A = P(-hx, 0, hz), B = P(hx, 0, hz), C = P(hx, 0, -hz), D = P(-hx, 0, -hz), E = P(-hx, h, hz), G = P(hx, h, hz), H = P(hx, h, -hz), I = P(-hx, h, -hz);
    if (faces & 4) this.quad([...A, ...B, ...G, ...E]); if (faces & 1) this.quad([...B, ...C, ...H, ...G]); if (faces & 8) this.quad([...C, ...D, ...I, ...H]); if (faces & 2) this.quad([...D, ...A, ...E, ...I]);
    if (faces & 16) this.quad([...E, ...G, ...H, ...I]); if (faces & 32) this.quad([...D, ...C, ...B, ...A]);
  }
  /** lathe around a vertical axis. prof = [r,y, r,y ...] bottom to top */
  lathe(cx: number, y: number, cz: number, prof: readonly number[], seg = 16, u = 1, a0 = 0, a1 = Math.PI * 2, sx = 1, sz = 1) {
    const n = prof.length / 2; let vv = 0; const base: number[] = [];
    for (let j = 0; j < n; j++) {
      const r = prof[2 * j], yy = prof[2 * j + 1]; if (j) vv += Math.hypot(r - prof[2 * j - 2], yy - prof[2 * j - 1]);
      const p = Math.max(0, j - 1), q = Math.min(n - 1, j + 1); let nr = prof[2 * q + 1] - prof[2 * p + 1], ny = -(prof[2 * q] - prof[2 * p]); const l = Math.hypot(nr, ny) || 1; nr /= l; ny /= l;
      base.push(this.verts); const rr = Math.max(r, .001);
      for (let i = 0; i <= seg; i++) { const a = a0 + ((a1 - a0) * i) / seg, sa = Math.sin(a), ca = Math.cos(a); this.v(cx + sa * rr * sx, y + yy, cz + ca * rr * sz, sa * nr, ny, ca * nr, ((a - a0) / (a1 - a0)) * u * Math.max(1, Math.round(rr * 6.28 / 3)), vv); }
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = base[j] + i, b = base[j + 1] + i; this.quadI(a, a + 1, b + 1, b); }
  }
  cyl(cx: number, y: number, cz: number, r: number, h: number, seg = 10, cap = true, r2 = r) {
    const b = this.verts; for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), u = (i / seg) * Math.max(1, Math.round(r * 6.28)); this.v(cx + s * r, y, cz + c * r, s, 0, c, u, 0); this.v(cx + s * r2, y + h, cz + c * r2, s, 0, c, u, h); }
    for (let i = 0; i < seg; i++) { const k = b + i * 2; this.quadI(k, k + 2, k + 3, k + 1); }
    if (cap) { const o = this.v(cx, y + h, cz, 0, 1, 0, 0, 0), f = this.verts; for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; this.v(cx + Math.sin(a) * r2, y + h, cz + Math.cos(a) * r2, 0, 1, 0, Math.sin(a) * r2, Math.cos(a) * r2); } for (let i = 0; i < seg; i++) this.tri(o, f + i, f + i + 1); }
  }
  /** thin tube between two points (railings, wires, poles) */
  bar(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, seg = 4) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1e-6, ux = dx / l, uy = dy / l, uz = dz / l; let px = uz, py = 0, pz = -ux; const pl = Math.hypot(px, pz); if (pl < .01) { px = 1; pz = 0; } else { px /= pl; pz /= pl; }
    const qx = uy * pz - uz * py, qy = uz * px - ux * pz, qz = ux * py - uy * px, b = this.verts;
    for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), nx = px * c + qx * s, ny = py * c + qy * s, nz = pz * c + qz * s; this.v(ax + nx * r, ay + ny * r, az + nz * r, nx, ny, nz, i / seg, 0); this.v(bx + nx * r, by + ny * r, bz + nz * r, nx, ny, nz, i / seg, l); }
    const was = this.thick; this.thick = r * 2; for (let i = 0; i < seg; i++) { const k = b + i * 2; this.quadI(k, k + 1, k + 3, k + 2); } this.thick = was;
  }
  /** horizontal polygon; pts [x,z,...] in footprint order (positive xz area) */
  poly(pts: ArrayLike<number>, y: number | ((x: number, z: number) => number), up = true) {
    const n = pts.length / 2, b = this.verts, Y = typeof y === 'number' ? () => y : y;
    for (let i = 0; i < n; i++) this.v(pts[2 * i], Y(pts[2 * i], pts[2 * i + 1]), pts[2 * i + 1], 0, up ? 1 : -1, 0, pts[2 * i], pts[2 * i + 1]);
    const t = triangulate(pts); for (let i = 0; i < t.length; i += 3) up ? this.tri(b + t[i], b + t[i + 2], b + t[i + 1]) : this.tri(b + t[i], b + t[i + 1], b + t[i + 2]);
  }
  /** extruded prism with flat top */
  prism(pts: ArrayLike<number>, y0: number, y1: number, cap = true) { const n = pts.length / 2; let u = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n, l = Math.hypot(pts[2 * j] - pts[2 * i], pts[2 * j + 1] - pts[2 * i + 1]); this.wall(pts[2 * i], pts[2 * i + 1], pts[2 * j], pts[2 * j + 1], y0, y1, u, u + l); u += l; } if (cap) this.poly(pts, y1); }
  done(): MeshData { return { pos: this.pos.done(), nor: new Int8Array(this.nor.done().buffer), uv: this.uv.done(), m: this.m.done(), n: this.nn.done(), c: this.c.done(), idx: this.idx.done(), tag: this.tag.done() }; }
}

export function area2(p: ArrayLike<number>) { let s = 0; const n = p.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) s += p[2 * j] * p[2 * i + 1] - p[2 * i] * p[2 * j + 1]; return s; }
/** ear clipping; returns indices with positive xz orientation */
export function triangulate(p: ArrayLike<number>): number[] {
  const n = p.length / 2, out: number[] = []; if (n < 3) return out; if (n === 4 && convex(p)) return area2(p) > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
  const V: number[] = []; if (area2(p) > 0) for (let i = 0; i < n; i++) V.push(i); else for (let i = n - 1; i >= 0; i--) V.push(i);
  let guard = 2 * n;
  for (let m = V.length, i = m - 1; m > 2;) {
    if (guard-- <= 0) break; let u = i; if (m <= u) u = 0; i = u + 1; if (m <= i) i = 0; let w = i + 1; if (m <= w) w = 0;
    const a = V[u], b = V[i], c = V[w], ax = p[2 * a], ay = p[2 * a + 1], bx = p[2 * b], by = p[2 * b + 1], cx = p[2 * c], cy = p[2 * c + 1];
    if ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax) < 1e-9) continue; let ear = true;
    for (let k = 0; k < m && ear; k++) { if (k === u || k === i || k === w) continue; const q = V[k], x = p[2 * q], y = p[2 * q + 1]; if ((cx - bx) * (y - by) - (cy - by) * (x - bx) >= 0 && (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0 && (ax - cx) * (y - cy) - (ay - cy) * (x - cx) >= 0) ear = false; }
    if (ear) { out.push(a, b, c); V.splice(i, 1); m--; guard = 2 * m; }
  }
  return out;
}
function convex(p: ArrayLike<number>) { let s = 0; for (let i = 0; i < 4; i++) { const a = i * 2, b = ((i + 1) % 4) * 2, c = ((i + 2) % 4) * 2, z = (p[b] - p[a]) * (p[c + 1] - p[b + 1]) - (p[b + 1] - p[a + 1]) * (p[c] - p[b]); if (z > 0) s++; else if (z < 0) s--; } return Math.abs(s) >= 3; }
export function inPoly(p: ArrayLike<number>, x: number, z: number, o = 0, n = p.length / 2) { let c = false; for (let i = 0, j = n - 1; i < n; j = i++) { const xi = p[o + 2 * i], zi = p[o + 2 * i + 1], xj = p[o + 2 * j], zj = p[o + 2 * j + 1]; if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; }
/** inward offset (positive d) for footprints with positive area */
export function inset(p: ArrayLike<number>, d: number): number[] {
  const n = p.length / 2, o: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i + n - 1) % n, b = (i + 1) % n; let x1 = p[2 * i] - p[2 * a], z1 = p[2 * i + 1] - p[2 * a + 1], x2 = p[2 * b] - p[2 * i], z2 = p[2 * b + 1] - p[2 * i + 1]; const l1 = Math.hypot(x1, z1) || 1, l2 = Math.hypot(x2, z2) || 1; x1 /= l1; z1 /= l1; x2 /= l2; z2 /= l2;
    let nx = -z1 - z2, nz = x1 + x2; const k = Math.max(.35, 1 + (z1 * z2 + x1 * x2)); nx /= k; nz /= k; o.push(p[2 * i] + nx * d, p[2 * i + 1] + nz * d);
  }
  return o;
}
/** collision triangles in a 4 m uniform grid */
export interface Tris { p: Float32Array; o: Uint32Array; i: Uint32Array; x0: number; z0: number; w: number; h: number }
export const CELL = 4;
export function gridTris(p: Float32Array, x0: number, z0: number, x1: number, z1: number): Tris {
  const w = Math.max(1, Math.ceil((x1 - x0) / CELL)), h = Math.max(1, Math.ceil((z1 - z0) / CELL)), n = p.length / 9, o = new Uint32Array(w * h + 1);
  const each = (cb: (c: number, t: number) => void) => { for (let t = 0; t < n; t++) { const k = t * 9, ax = Math.min(p[k], p[k + 3], p[k + 6]), bx = Math.max(p[k], p[k + 3], p[k + 6]), az = Math.min(p[k + 2], p[k + 5], p[k + 8]), bz = Math.max(p[k + 2], p[k + 5], p[k + 8]); const i0 = Math.max(0, Math.floor((ax - x0) / CELL)), i1 = Math.min(w - 1, Math.floor((bx - x0) / CELL)), j0 = Math.max(0, Math.floor((az - z0) / CELL)), j1 = Math.min(h - 1, Math.floor((bz - z0) / CELL)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cb(j * w + i, t); } };
  each(c => o[c + 1]++); for (let i = 0; i < w * h; i++) o[i + 1] += o[i]; const c2 = o.slice(), idx = new Uint32Array(o[w * h]); each((c, t) => { idx[c2[c]++] = t; });
  return { p, o, i: idx, x0, z0, w, h };
}

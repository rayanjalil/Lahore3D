// Collision queries against the streamed city: walkable ground, capsule vs walls, rays, and simple moving bodies.
import type { World } from '../world/world';
import { CELL, type Tris } from '../world/mesher';
import { TILE, X0, Z0, Cls } from '../world/geo';
import { ROAD_LIFT as LIFT } from '../world/roads';
import { clamp } from '../core/util';
export interface Solid { x: number; z: number; r: number; t: Tris }
export interface Ground { y: number; nx: number; ny: number; nz: number; solid: boolean }
/** an upright box or cylinder that things bump into (box when l > 0) */
export interface Body { x: number; z: number; y: number; h: number; r: number; l?: number; w?: number; yaw?: number; ref?: any }
export class Physics {
  solids: Solid[] = []; bodies: ((x: number, z: number, r: number, cb: (b: Body) => void) => void)[] = []; private m = [0, 0, 0, 9]; private rl = { x: 1e9, z: 1e9, v: 0 };
  constructor(public W: World) { }
  /** every collision set touching a circle */
  private each(x: number, z: number, r: number, cb: (t: Tris, lx: number, lz: number) => void) {
    const W = this.W, H = TILE / 2, tx = Math.floor((x - X0) / TILE), tz = Math.floor((z - Z0) / TILE);
    for (let j = tz - 1; j <= tz + 1; j++) for (let i = tx - 1; i <= tx + 1; i++) { const cx = X0 + i * TILE + H, cz = Z0 + j * TILE + H; if (Math.abs(x - cx) > H + 40 + r || Math.abs(z - cz) > H + 40 + r) continue; const t = W.tileAt(cx, cz); if (t?.col) cb(t.col, x - t.cx, z - t.cz); }
    for (const s of this.solids) if (Math.abs(x - s.x) < s.r + r && Math.abs(z - s.z) < s.r + r) cb(s.t, x - s.x, z - s.z);
  }
  /** raised surface of the road under a point, relative to the terrain (roads are laid a few centimetres proud) */
  roadLift(x: number, z: number) { const c = this.rl; if (Math.abs(x - c.x) + Math.abs(z - c.z) < .4) return c.v; const g = this.W.g, q = g.nearest(x, z, 24, e => g.cls[e] < 9 && Math.abs(g.h[g.vo[e]]) < 60); c.x = x; c.z = z; c.v = 0; if (q.e >= 0) { const w = g.hw(q.e), k = g.cls[q.e]; if (q.d < w + .3) c.v = LIFT[k] + .0105 * w * (1 - Math.min(1, q.d / Math.max(w, .05))); else if (k <= Cls.Tertiary && q.d < w + 2.2) c.v = .16; } return c.v; }
  bare(x: number, z: number) { const o = this.W.maskAt(x, z, this.m); return o[3] < .05 ? this.bed(x, z, -o[3]) : this.W.terrain(x, z); }
  /** the bottom of a pond, lake or canal: a bank you can walk down, then thigh- to waist-deep water */
  private bed(x: number, z: number, d: number) { const w = this.W.waterAt(x, z); if (w < -9e3) return -1e4; const T = this.W.terrain(x, z), k = this.W.wk; if (k === 1) return T - clamp(d / .6, 0, 1) * .9; if (k === 2) return T - clamp(d / .3, 0, 1) * (T - w + .5); return T - clamp((d + .7) / 2.2, 0, 1) * (T - w + .5) - clamp((d - 1.5) / 3, 0, 1) * .45; }
  /** water surface above this point, or a very low number */
  water(x: number, z: number) { return this.W.maskAt(x, z, this.m)[3] < .05 ? this.W.waterAt(x, z) : -1e9; }
  /** the nearest place that can be stood on */
  spot(x: number, z: number): [number, number] { for (let r = 0; r < 90; r += r < 12 ? 1.5 : 4) for (let k = 0, n = Math.max(1, Math.round(r * 1.6)); k < n; k++) { const a = (k / n) * 6.283, u = x + Math.cos(a) * r, v = z + Math.sin(a) * r; if (this.W.maskAt(u, v, this.m)[3] < .6) continue; const R = this.resolve(u, this.W.terrain(u, v) + .3, v, .3, 1.6, .5, false); if (Math.hypot(R.x - u, R.z - v) < .3) return [u, v]; } return [x, z]; }
  /** highest surface not above y + up */
  ground(x: number, y: number, z: number, up = .5, lift = true): Ground {
    const g: Ground = { y: this.bare(x, z), nx: 0, ny: 1, nz: 0, solid: false }; if (lift && g.y > -9e3) g.y += this.roadLift(x, z); if (g.y > y + up + 2.5 && y > -9e3) { /* under the terrain: only solids count */ const u = g.y; g.y = -1e4; if (u - y < 3) g.y = u; }
    this.each(x, z, 0, (t, lx, lz) => {
      const i = Math.floor((lx - t.x0) / CELL), j = Math.floor((lz - t.z0) / CELL); if (i < 0 || j < 0 || i >= t.w || j >= t.h) return; const c = j * t.w + i, p = t.p;
      for (let k = t.o[c]; k < t.o[c + 1]; k++) {
        const o = t.i[k] * 9, ax = p[o], az = p[o + 2], bx = p[o + 3] - ax, bz = p[o + 5] - az, cx = p[o + 6] - ax, cz = p[o + 8] - az, d = bx * cz - cx * bz; if (Math.abs(d) < 1e-6) continue; const qx = lx - ax, qz = lz - az, u = (qx * cz - cx * qz) / d, v = (bx * qz - qx * bz) / d; if (u < -.001 || v < -.001 || u + v > 1.001) continue;
        const by = p[o + 4] - p[o + 1], cy = p[o + 7] - p[o + 1], h = p[o + 1] + u * by + v * cy; if (h > y + up || h <= g.y) continue; let nx = by * cz - bz * cy, ny = bz * cx - bx * cz, nz = bx * cy - by * cx; const l = Math.hypot(nx, ny, nz) || 1; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; } if (ny / l < .5) continue; g.y = h; g.nx = nx / l; g.ny = ny / l; g.nz = nz / l; g.solid = true;
      }
    }); return g;
  }
  /** push a standing capsule out of walls and bodies; returns [dx,dz,hit] added to the position */
  private pr = { x: 0, z: 0, hit: 0, nx: 0, nz: 0, body: null as Body | null };
  resolve(x: number, y: number, z: number, r: number, h: number, step = .5, bodies = true, self?: any) {
    const R = this.pr; R.x = x; R.z = z; R.hit = 0; R.nx = R.nz = 0; R.body = null; const hs = h > 1.3 ? [step, h * .55, h - r * .6] : [step, h - r * .5];
    for (let it = 0; it < 3; it++) {
      let mx = 0, mz = 0, any = false;
      this.each(R.x, R.z, r, (t, lx, lz) => {
        const i0 = clamp(Math.floor((lx - r - t.x0) / CELL), 0, t.w - 1), i1 = clamp(Math.floor((lx + r - t.x0) / CELL), 0, t.w - 1), j0 = clamp(Math.floor((lz - r - t.z0) / CELL), 0, t.h - 1), j1 = clamp(Math.floor((lz + r - t.z0) / CELL), 0, t.h - 1), p = t.p;
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = j * t.w + i; for (let k = t.o[c]; k < t.o[c + 1]; k++) {
          const o = t.i[k] * 9, y0 = Math.min(p[o + 1], p[o + 4], p[o + 7]), y1 = Math.max(p[o + 1], p[o + 4], p[o + 7]); if (y1 < y + step - .05 || y0 > y + h) continue; if (Math.min(p[o], p[o + 3], p[o + 6]) > lx + r || Math.max(p[o], p[o + 3], p[o + 6]) < lx - r || Math.min(p[o + 2], p[o + 5], p[o + 8]) > lz + r || Math.max(p[o + 2], p[o + 5], p[o + 8]) < lz - r) continue;
          const e1x = p[o + 3] - p[o], e1y = p[o + 4] - p[o + 1], e1z = p[o + 5] - p[o + 2], e2x = p[o + 6] - p[o], e2y = p[o + 7] - p[o + 1], e2z = p[o + 8] - p[o + 2], nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x, nl = Math.hypot(nx, ny, nz) || 1; if (Math.abs(ny) / nl > .6) continue;
          for (const q of hs) { const cy = clamp(y + q, Math.min(y0 + .01, y1), y1); if (Math.abs(cy - (y + q)) > .3) continue; closest(p, o, lx, cy, lz, CP); const dx = lx - CP[0], dz = lz - CP[2], d = Math.hypot(dx, dz); if (d < r && Math.abs(cy - CP[1]) < .3) { let ux, uz; if (d > 1e-4) { ux = dx / d; uz = dz / d; } else { const hl = Math.hypot(nx, nz) || 1; ux = nx / hl; uz = nz / hl; } const m = r - d; if (m > Math.hypot(mx, mz) || (ux * mx + uz * mz) < .2 * m) { mx += ux * m * .75; mz += uz * m * .75; } any = true; R.nx = ux; R.nz = uz; } }
        } }
      });
      if (!any) break; const l = Math.hypot(mx, mz); if (l > r) { mx *= r / l; mz *= r / l; } R.x += mx; R.z += mz; R.hit = 1;
    }
    if (bodies) for (const f of this.bodies) f(R.x, R.z, r + 4, b => { if (b.ref === self && self) return; if (y > b.y + b.h - .05 || y + h < b.y) return; let dx = R.x - b.x, dz = R.z - b.z; if (b.l) { const c = Math.cos(b.yaw!), s = Math.sin(b.yaw!), lx = dx * c - dz * s, lz = dx * s + dz * c, qx = clamp(lx, -b.w! / 2, b.w! / 2), qz = clamp(lz, -b.l / 2, b.l / 2); let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez); if (d >= r) return; if (d < 1e-4) { const px = b.w! / 2 - Math.abs(lx), pz = b.l / 2 - Math.abs(lz); if (px < pz) { ex = Math.sign(lx) || 1; ez = 0; d = -px; } else { ez = Math.sign(lz) || 1; ex = 0; d = -pz; } } else { ex /= d; ez /= d; } const m = r - d; R.x += (ex * c + ez * s) * m; R.z += (-ex * s + ez * c) * m; } else { const d = Math.hypot(dx, dz), q = r + b.r; if (d >= q || d < 1e-4) return; R.x += (dx / d) * (q - d); R.z += (dz / d) * (q - d); } R.hit |= 2; R.body = b; });
    return R;
  }
  /** first hit distance along a ray (Infinity when clear) */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) {
    let best = Infinity; const g = this.W; for (let s = 1.5; s < max; s += 1.5) if (oy + dy * s < g.terrain(ox + dx * s, oz + dz * s) - .05 && oy + dy * s < this.bare(ox + dx * s, oz + dz * s) - .05) { best = Math.max(.2, s - 1.5); break; }
    const mx = ox + dx * max / 2, mz = oz + dz * max / 2;
    this.each(mx, mz, max / 2 + 1, (t, lx, lz) => {
      const sx = lx - dx * max / 2, sz = lz - dz * max / 2, seen = new Set<number>(), n = Math.ceil(max / 2) + 1, p = t.p; let last = -1;
      for (let q = 0; q <= n; q++) { const s = (q / n) * max; if (s - 3 > best) break; const i = Math.floor((sx + dx * s - t.x0) / CELL), j = Math.floor((sz + dz * s - t.z0) / CELL); if (i < 0 || j < 0 || i >= t.w || j >= t.h) continue; const c = j * t.w + i; if (c === last) continue; last = c;
        for (let k = t.o[c]; k < t.o[c + 1]; k++) { const ti = t.i[k]; if (seen.has(ti)) continue; seen.add(ti); const o = ti * 9, ax = p[o], ay = p[o + 1], az = p[o + 2], e1x = p[o + 3] - ax, e1y = p[o + 4] - ay, e1z = p[o + 5] - az, e2x = p[o + 6] - ax, e2y = p[o + 7] - ay, e2z = p[o + 8] - az, hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, a = e1x * hx + e1y * hy + e1z * hz; if (Math.abs(a) < 1e-9) continue; const f = 1 / a, tx = sx - ax, ty = oy - ay, tz = sz - az, u = f * (tx * hx + ty * hy + tz * hz); if (u < 0 || u > 1) continue; const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = f * (dx * qx + dy * qy + dz * qz); if (v < 0 || u + v > 1) continue; const d = f * (e2x * qx + e2y * qy + e2z * qz); if (d > .01 && d < best && d < max) best = d; } }
    }); return best;
  }
}
const CP = [0, 0, 0];
/** closest point on triangle p[o..o+8] to a point */
function closest(p: Float32Array, o: number, x: number, y: number, z: number, r: number[]) {
  const ax = p[o], ay = p[o + 1], az = p[o + 2], abx = p[o + 3] - ax, aby = p[o + 4] - ay, abz = p[o + 5] - az, acx = p[o + 6] - ax, acy = p[o + 7] - ay, acz = p[o + 8] - az, apx = x - ax, apy = y - ay, apz = z - az, d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz, S = (u: number, v: number) => { r[0] = ax + abx * u + acx * v; r[1] = ay + aby * u + acy * v; r[2] = az + abz * u + acz * v; };
  if (d1 <= 0 && d2 <= 0) return S(0, 0); const bpx = x - p[o + 3], bpy = y - p[o + 4], bpz = z - p[o + 5], d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz; if (d3 >= 0 && d4 <= d3) return S(1, 0); const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return S(d1 / (d1 - d3), 0);
  const cpx = x - p[o + 6], cpy = y - p[o + 7], cpz = z - p[o + 8], d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz; if (d6 >= 0 && d5 <= d6) return S(0, 1); const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return S(0, d2 / (d2 - d6)); const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); return S(1 - w, w); } const den = 1 / (va + vb + vc); S(vb * den, vc * den);
}
/** cheap visibility test against the camera cone */
export class Cull {
  private r = [1, 0, 0]; private u = [0, 1, 0]; f = [0, 0, -1]; x = 0; y = 0; z = 0; private th = 1; private tv = 1; private sh = 1; private sv = 1;
  set(cam: { position: { x: number; y: number; z: number }; matrixWorld: { elements: ArrayLike<number> }; fov: number; aspect: number }) { const e = cam.matrixWorld.elements, p = cam.position; this.x = p.x; this.y = p.y; this.z = p.z; for (let i = 0; i < 3; i++) { this.r[i] = e[i]; this.u[i] = e[4 + i]; this.f[i] = -e[8 + i]; } this.tv = Math.tan((cam.fov * Math.PI) / 360); this.th = this.tv * cam.aspect; this.sv = Math.hypot(1, this.tv); this.sh = Math.hypot(1, this.th); }
  see(x: number, y: number, z: number, r: number) { const a = x - this.x, b = y - this.y, c = z - this.z, F = this.f, d = a * F[0] + b * F[1] + c * F[2]; if (d < -r) return false; const s = a * this.r[0] + b * this.r[1] + c * this.r[2]; if (Math.abs(s) > d * this.th + r * this.sh) return false; const t = a * this.u[0] + b * this.u[1] + c * this.u[2]; return Math.abs(t) <= d * this.tv + r * this.sv; }
  dist(x: number, y: number, z: number) { return Math.hypot(x - this.x, y - this.y, z - this.z); }
}

// Third-person camera that never enters walls, with a shoulder offset, first-person mode and a chase mode for driving.
import type { PerspectiveCamera } from 'three';
import type { Physics } from './physics';
import { clamp, damp, dampAngle, smooth, wrapPi } from '../core/util';
/** a framed view that the camera eases into: used for talking, shopping and trying clothes on */
export interface Shot { yaw: number; pitch: number; dist: number; turn: number; drop?: number; side?: number }
export class Rig {
  trunks: () => Float32Array = () => new Float32Array(0); shot: Shot | null = null; private ls: Shot | null = null; private sk = 0;
  yaw = 0; pitch = -.12; dist = 3.1; private d = 3.1; first = false; fov = 58; private f = 58; private px = 0; private py = 0; private pz = 0; shake = 0; private idle = 0; private side = .42; snap = true; bob = true; private t = 0;
  constructor(public cam: PerspectiveCamera, private phys: Physics) { cam.rotation.order = 'YXZ'; }
  look(dx: number, dy: number, sens: number, invert: boolean) { if (dx || dy) this.idle = 0; this.yaw -= dx * .0022 * sens; this.pitch = clamp(this.pitch - dy * .0022 * sens * (invert ? -1 : 1), -1.35, 1.25); }
  /** forward on the ground for a camera yaw (0 looks along -Z, matching three.js) */
  dir(): [number, number] { return [-Math.sin(this.yaw), -Math.cos(this.yaw)]; }
  update(dt: number, o: { x: number; y: number; z: number; head: number; speed: number; yaw: number; drive: { l: number; h: number } | null; crouch: number; sprint: number; zoom: number; behind: boolean; eye?: number[] }) {
    this.idle += dt; this.t += dt; const D = o.drive; if (o.zoom) this.dist = clamp(this.dist * (o.zoom > 0 ? 1.13 : .885), 1.15, 9);
    if (D && this.idle > 1.1 && o.speed > 2) { this.yaw = dampAngle(this.yaw, o.yaw + Math.PI, 2.4 * smooth(2, 10, o.speed), dt); this.pitch = damp(this.pitch, -.14, 1.6, dt); }
    const hy = D ? D.h * .82 + .35 : o.head * (1 - .32 * o.crouch), k = this.snap ? 1 : 1 - Math.exp(-dt * (D ? 22 : 16)); this.px += (o.x - this.px) * (D || this.snap ? 1 : 1 - Math.exp(-dt * 26)); this.pz += (o.z - this.pz) * (D || this.snap ? 1 : 1 - Math.exp(-dt * 26)); this.py += (o.y + hy - this.py) * k; if (this.shot) this.ls = this.shot; this.sk = damp(this.sk, this.shot ? 1 : 0, this.shot ? 5 : 7, dt); if (this.sk < .004 && !this.shot) { this.sk = 0; this.ls = null; } const Q = this.ls, K = Q ? smooth(0, 1, this.sk) : 0, base = this.yaw + (o.behind ? Math.PI : 0), yaw = Q ? base + wrapPi(Q.yaw - base) * K : base, pt = Q ? this.pitch + (Q.pitch - this.pitch) * K : this.pitch, cp = Math.cos(pt), sp = Math.sin(pt), fx = -Math.sin(yaw) * cp, fz = -Math.cos(yaw) * cp, C = this.cam;
    this.f = damp(this.f, this.fov + (D ? clamp(o.speed * .42, 0, 15) : o.sprint * 7), 4, dt); if (Math.abs(C.fov - this.f) > .02) { C.fov = this.f; C.updateProjectionMatrix(); }
    if (this.first && (o.eye || D)) { const e = o.eye ?? [o.x, o.y + (D?.h ?? 1.6) * .72, o.z]; C.position.set(e[0], e[1], e[2]); C.rotation.set(this.pitch, yaw, 0); this.snap = false; return; }
    const want = D ? this.dist * 1.15 + D.l * .75 : Q ? this.dist + (Q.dist - this.dist) * K : this.dist, sd = D ? 0 : this.side * smooth(1.2, 2.4, this.dist) * (1 - .4 * smooth(3.5, 8, this.dist)) * (1 - K) + (Q?.side ?? 0) * K, rx = Math.cos(yaw), rz = -Math.sin(yaw); let ax = this.px, az = this.pz; const ay = this.py - (Q?.drop ?? 0) * K; if (Math.abs(sd) > .02) { const g = Math.sign(sd), s = g * Math.min(Math.abs(sd), this.phys.ray(ax, ay, az, rx * g, 0, rz * g, Math.abs(sd) + .25) - .22); if (s * g > 0) { ax += rx * s; az += rz * s; } }
    let lim = want; for (const [u, v] of [[0, 0], [.18, 0], [-.18, 0], [0, .16], [0, -.14]]) { const h = this.phys.ray(ax + rx * u, ay + v, az + rz * u, -fx, -sp, -fz, want + .3); if (h - .24 < lim) lim = Math.max(.35, h - .24); } { const T = this.trunks(), hl = Math.hypot(fx, fz) || 1, ux = -fx / hl, uz = -fz / hl; for (let i = 0; i < T.length; i += 4) { const dx = T[i] - ax, dz = T[i + 1] - az, al = dx * ux + dz * uz; if (al < .7 || al > lim * hl + .3 || ay > T[i + 2] + 5) continue; if (Math.abs(dx * uz - dz * ux) < T[i + 3] + .16) lim = Math.max(.6, Math.min(lim, (al - T[i + 3] - .12) / hl)); } } this.d = this.snap ? lim : lim < this.d ? lim : damp(this.d, lim, 5, dt); this.snap = false;
    let x = ax - fx * this.d, y = ay - sp * this.d, z = az - fz * this.d; const gy = this.phys.bare(x, z); if (gy > -9e3 && y < gy + .22 && y > gy - 2.2) y = gy + .22; const wy = this.phys.water(x, z); if (y < wy + .16 && y > wy - 3) y = wy + .16; const sh = this.shake; if (sh > .001) { x += Math.sin(this.t * 61) * sh; y += Math.sin(this.t * 77 + 1) * sh; this.shake = damp(sh, 0, 6, dt); } C.position.set(x, y, z); C.rotation.set(pt, yaw + (Q?.turn ?? 0) * K, 0);
  }
}

// The person you play: movement with weight, stairs, crouching, jumping, climbing, and the animation that goes with it.
import type { Look, People } from '../actors/people';
import { headless, seated } from '../actors/looks';
import { Puppet } from '../actors/puppet';
import { clamp, damp, dampAngle, smooth, wrapPi } from '../core/util';
import type { Physics } from './physics';
export interface Move { x: number; y: number; sprint: boolean; jump: boolean; crouch: boolean }
export class Player {
  x = 0; y = 0; z = 0; vis = 0; vx = 0; vz = 0; vy = 0; yaw = 0; speed = 0; grounded = true; crouch = false; run = false; mode: 'foot' | 'climb' | 'drive' | 'sit' | 'busy' | /** walking about inside a moving train */ 'ride' = 'foot'; pup: Puppet; air = 0; hidden = false; solid = false; private climb: { t: number; T: number; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; dy: number; dz: number } | null = null; private coyote = 0; events: string[] = []; row = 0; private turn = 0; carry = false; private fall = 0; sinceMove = 0; /** depth of water around the legs */ wade = 0; private safe = [0, -1e9, 0]; private safeT = 0; private idleN = 9; sprinting = 0; dist = 0;
  inside: Look; /** as seen through your own eyes, on foot or in a cabin */ own: Look; arms: Look; constructor(public P: People, public phys: Physics, public look: Look, public dye: Uint32Array) { this.pup = new Puppet(P, look); this.inside = seated(look); this.own = headless(look); this.arms = headless(this.inside); }
  setLook(l: Look, dye: Uint32Array) { const same = l.id === this.look.id && l.parts.join() === this.look.parts.join(); if (!same) { this.P.drop(this.look); for (const q of [this.inside, this.own, this.arms]) this.P.drop(q); this.look = l; this.pup.look = l; this.inside = seated(l); this.own = headless(l); this.arms = headless(this.inside); } this.dye = dye; }
  place(x: number, y: number, z: number, yaw = this.yaw) { this.x = x; this.z = z; this.y = this.vis = y; this.yaw = yaw; this.vx = this.vz = this.vy = 0; this.speed = 0; this.grounded = true; this.mode = 'foot'; this.climb = null; this.safe[1] = -1e9; this.pup.move(.05); }
  /** put the player on whatever can be stood on here */
  settle(up = 1.2) { const g = this.phys.ground(this.x, this.y, this.z, up); if (g.y > -9e3) this.y = this.vis = g.y; }
  get head() { return this.pup.body.height * .93; }
  update(dt: number, m: Move, camYaw: number) {
    this.events.length = 0; const p = this.pup, st = p.steps;
    if (this.mode === 'climb') this.climbStep(dt); else if (this.mode === 'foot') this.walk(dt, m, camYaw); else if (this.mode === 'ride') { this.vis = this.y; this.solid = true; this.turn = 0; } else { this.speed = 0; this.vis = this.mode === 'drive' ? this.y : damp(this.vis, this.y, 14, dt); }
    if (this.mode === 'foot' && this.speed < .1 && p.loco) { this.sinceMove += dt; if (this.sinceMove > this.idleN && !this.crouch && !this.carry) { this.idleN = 14 + Math.random() * 18; this.sinceMove = 0; p.play(['idle-shakeoff', 'idle-subtle', 'idle-foldarms'][Math.floor(Math.random() * 3)], { fade: .5, loop: false }); } } else if (this.speed > .1) this.sinceMove = 0;
    p.crouch = this.crouch ? 1 : 0; p.lean = clamp(-this.turn * this.speed * .018, -.16, .16); const up = this.mode === 'foot' || this.mode === 'ride'; p.update(dt, up ? this.speed : 0); if (p.steps !== st && this.grounded && up) this.events.push('step');
  }
  private walk(dt: number, m: Move, camYaw: number) {
    const mag = Math.min(1, Math.hypot(m.x, m.y)), p = this.pup, ph = this.phys, moving = mag > .1, busy = !p.loco && !!p.once && moving; if (busy && p.clip !== 'jump-land' && p.clip !== 'jump-start') p.move(.2); this.crouch = m.crouch && this.grounded; const sprint = m.sprint && moving && !this.crouch && !this.carry; /* nobody gets tired in this city */ this.sprinting = damp(this.sprinting, sprint ? 1 : 0, 3, dt);
    let want = !moving ? 0 : this.crouch ? 1.05 : sprint ? 3.4 + 2.1 * this.sprinting : (this.run ? 3.05 : 1.52) * (this.carry ? .8 : 1); if (!this.run && !sprint) want *= .45 + .55 * mag; this.wade = Math.max(0, ph.water(this.x, this.z) - this.y); if (this.wade > .12) want *= 1 - .62 * clamp(this.wade, 0, 1);
    if (moving) { const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), rx = Math.cos(camYaw), rz = -Math.sin(camYaw), dx = fx * m.y + rx * m.x, dz = fz * m.y + rz * m.x, ty = Math.atan2(dx, dz), df = wrapPi(ty - this.yaw), o = this.yaw; this.yaw = dampAngle(this.yaw, ty, this.grounded ? 11 - 4 * smooth(2, 5.5, this.speed) : 2.5, dt); this.turn = damp(this.turn, wrapPi(this.yaw - o) / Math.max(dt, .001), 9, dt); want *= clamp(1.15 - Math.abs(df) * .42, .18, 1); } else this.turn = damp(this.turn, 0, 9, dt);
    const land = !p.loco && p.clip === 'jump-land'; if (land && !moving) want = 0; this.speed = damp(this.speed, want, this.grounded ? (want > this.speed ? 5.5 : 8.5) : .5, dt); if (this.speed < .03) this.speed = 0; const sx = Math.sin(this.yaw) * this.speed, sz = Math.cos(this.yaw) * this.speed; this.vx = damp(this.vx, sx, this.grounded ? 16 : 1.6, dt); this.vz = damp(this.vz, sz, this.grounded ? 16 : 1.6, dt);
    this.coyote = this.grounded ? .12 : this.coyote - dt; if (m.jump && this.coyote > 0 && !this.crouch) { if (!this.carry && this.tryClimb()) return; this.vy = 4.55 + this.speed * .08; this.grounded = false; this.coyote = 0; this.air = 0; this.events.push('jump'); if (this.speed < 1.2) p.play('jump-start', { fade: .08, from: .55, rate: 1.9, loop: false, end: () => p.play('jump-air', { fade: .15 }) }); else p.play('jump-air', { fade: .16 }); }
    const n = Math.max(1, Math.ceil(dt / .017)), h = dt / n, H = this.crouch ? 1.15 : 1.72;
    for (let i = 0; i < n; i++) {
      const ox = this.x, oz = this.z; let nx = this.x + this.vx * h, nz = this.z + this.vz * h; const R = ph.resolve(nx, this.y, nz, .27, H, this.grounded ? .52 : .3); nx = R.x; nz = R.z; if (R.hit) { const mv = Math.hypot(nx - ox, nz - oz) / h, sp = Math.hypot(this.vx, this.vz); if (mv < sp * .8) { const k = mv / Math.max(sp, .01); this.speed *= .6 + .4 * k; if (R.hit & 2 && this.speed > 2) this.events.push('bump'); } this.vx = (nx - ox) / h; this.vz = (nz - oz) / h; const cap = Math.max(this.speed, 1); const q = Math.hypot(this.vx, this.vz); if (q > cap) { this.vx *= cap / q; this.vz *= cap / q; } }
      const g = ph.ground(nx, this.y, nz, this.grounded ? .52 : .12); this.x = nx; this.z = nz; this.dist += Math.hypot(nx - ox, nz - oz);
      if (this.grounded) { if (g.y > this.y - .42) { this.y = g.y; this.vy = 0; this.solid = g.solid; } else { this.grounded = false; this.vy = 0; this.air = 0; this.fall = this.y; } }
      else { this.vy -= 12.5 * h; this.y += this.vy * h; this.air += h; if (this.vy <= 0 && this.y <= g.y + .02) { const drop = -this.vy; this.y = g.y; this.vy = 0; this.grounded = true; this.solid = g.solid; this.events.push(drop > 6 ? 'landhard' : 'land'); if (!p.loco) { if (drop > 4.5) { p.play('jump-land', { fade: .07, from: .12, rate: drop > 8 ? 1.25 : 2.1, loop: false, end: () => p.move(.22) }); this.speed *= .35; } else p.move(.16); } } else if (this.air > .32 && p.loco) p.play('jump-air', { fade: .25 }); }
    }
    if (this.grounded && this.wade < .1 && (this.safeT -= dt) < 0) { this.safeT = .6; this.safe[0] = this.x; this.safe[1] = this.y; this.safe[2] = this.z; } if (this.y < ph.W.terrain(this.x, this.z) - 28) { if (this.safe[1] > -9e3) { this.x = this.safe[0]; this.z = this.safe[2]; this.y = this.safe[1] + .1; } else { const q = ph.spot(this.x, this.z); this.x = q[0]; this.z = q[1]; this.y = ph.W.terrain(this.x, this.z) + .4; } this.vis = this.y; this.vx = this.vz = this.vy = 0; } this.vis = this.grounded ? damp(this.vis, this.y, Math.abs(this.vis - this.y) > 1.2 ? 60 : 17, dt) : this.y;
  }
  /** a ledge between knee and just above head height, with room to stand on top */
  ledge(): { y: number; x: number; z: number; d: number } | null {
    const ph = this.phys, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); let d = Infinity; for (const h of [.45, .8, 1.2, 1.7]) d = Math.min(d, ph.ray(this.x, this.y + h, this.z, fx, 0, fz, 1.05)); if (d > .95) return null; for (const q of [.32, .5]) { const tx = this.x + fx * (d + q), tz = this.z + fz * (d + q), g = ph.ground(tx, this.y + 2.35, tz, 0), H = g.y - this.y; if (H < .5 || H > 2.32 || !g.solid) continue; const R = ph.resolve(tx, g.y + .02, tz, .2, 1.5, .3, false); if (Math.hypot(R.x - tx, R.z - tz) > .16) continue; if (ph.ray(this.x, this.y + 1.6, this.z, 0, 1, 0, H + .2) < H - .1) continue; return { y: g.y, x: R.x, z: R.z, d }; } return null;
  }
  private tryClimb() {
    const l = this.ledge(); if (!l) return false; const H = l.y - this.y, low = H < 1.45, c = low ? 'climbup-1m-rm' : 'ledge-climb-up', k = this.P.clips[c], q = new Float32Array(124), a = new Float32Array(3), b = new Float32Array(3); this.P.sample(k, 0, q, a); this.P.sample(k, k.dur, q, b); const hip = this.pup.body.hip, T = low ? .62 + H * .28 : 1.75, dy = (b[1] - a[1]) * hip, dz = (b[2] - a[2]) * hip;
    this.climb = { t: 0, T, x0: this.x, y0: this.y, z0: this.z, x1: l.x, y1: l.y, z1: l.z, dy, dz }; this.mode = 'climb'; this.speed = 0; this.vx = this.vz = 0; this.pup.play(c, { fade: .12, rate: k.dur / T, loop: false, end: () => { } }); this.events.push('climb'); return true;
  }
  private climbStep(dt: number) {
    const c = this.climb!; c.t += dt; const u = clamp(c.t / c.T, 0, 1), fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), ey = smooth(0, .8, u), ez = smooth(.25, 1, u); this.y = this.vis = c.y0 + (c.y1 - c.dy - c.y0) * ey; this.x = c.x0 + (c.x1 - fx * c.dz - c.x0) * ez; this.z = c.z0 + (c.z1 - fz * c.dz - c.z0) * ez;
    if (u >= 1) { this.x = c.x1; this.y = this.vis = c.y1; this.z = c.z1; this.climb = null; this.mode = 'foot'; this.grounded = true; this.pup.rebase(c.dy / this.pup.body.hip, c.dz / this.pup.body.hip); this.pup.move(.28); this.settle(.4); }
  }
  /** 0 for the finest model, 1 on phones */ lod = 0;
  draw() { this.pup.write(this.row); this.P.put(this.hidden ? this.own : this.look, this.lod, this.x, this.vis, this.z, this.yaw, this.row, this.row, 0, 1, this.dye); }
}

// Camera work without a player: slow views of Lahore behind the main menu, and the flight that opens a new game.
import * as THREE from 'three';
import { clamp, lerp, sat, smooth } from '../core/util';
import type { Game } from './game';
export interface Key { t: number; p: number[]; a: number[]; f: number }
/** smooth curve through timed keys: position, point looked at, and lens */
export class Path {
  constructor(private k: Key[]) { }
  get end() { return this.k[this.k.length - 1].t; }
  at(t: number) {
    const k = this.k; let i = 0; while (i < k.length - 2 && t > k[i + 1].t) i++; const a = k[Math.max(0, i - 1)], b = k[i], c = k[i + 1], d = k[Math.min(k.length - 1, i + 2)], h = c.t - b.t, u = sat((t - b.t) / h), u2 = u * u, u3 = u2 * u, A = 2 * u3 - 3 * u2 + 1, B = u3 - 2 * u2 + u, C = -2 * u3 + 3 * u2, D = u3 - u2;
    const w = (g: (q: Key) => number) => { const m0 = a === b ? (g(c) - g(b)) / h : (g(c) - g(a)) / (c.t - a.t), m1 = c === d ? (g(c) - g(b)) / h : (g(d) - g(b)) / (d.t - b.t); return A * g(b) + B * h * m0 + C * g(c) + D * h * m1; };
    return { p: [0, 1, 2].map(i => w(q => q.p[i])), a: [0, 1, 2].map(i => w(q => q.a[i])), f: w(q => q.f) };
  }
}
const E = new THREE.Euler(0, 0, 0, 'YXZ'), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), V = new THREE.Vector3();
export function aim(cam: THREE.PerspectiveCamera, p: number[], a: number[], f: number, turn = 0, roll = 0) { const dx = a[0] - p[0], dy = a[1] - p[1], dz = a[2] - p[2]; cam.position.set(p[0], p[1], p[2]); cam.rotation.set(Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(-dx, -dz) + turn, roll); if (Math.abs(cam.fov - f) > .01) { cam.fov = f; cam.updateProjectionMatrix(); } }
// ---------------------------------------------------------------- behind the main menu
interface View { hour: number; sky: string; p: number[][]; a: number[]; f: number; turn: number; stage: number[]; T: number }
const VIEWS: View[] = [
  { hour: 16.35, sky: 'sunny', p: [[-3506, 33, -7352], [-3462, 41, -7296]], a: [-3373, 33, -7485], f: 48, turn: .2, stage: [-3390, 0, -7440], T: 20 },
  { hour: 19.3, sky: 'sunny', p: [[-3243, 17, -7019], [-3251, 15, -6990]], a: [-3345, 22, -6998], f: 54, turn: .17, stage: [-3290, 0, -7000], T: 18 },
  { hour: 7.75, sky: 'fog', p: [[-3352, 2.2, -7389], [-3366, 2.6, -7393]], a: [-3373, 30, -7485], f: 56, turn: .22, stage: [-3368, 0, -7430], T: 18 },
  { hour: 16.75, sky: 'sunny', p: [[-2885, 74, -6860], [-2935, 66, -6905]], a: [-3310, 14, -7010], f: 40, turn: .1, stage: [-3150, 0, -7010], T: 20 },
];
export class Backdrop {
  private i = 0; private t = 0; private on = false; constructor(private G: Game) { }
  /** the world must finish loading here before the curtain goes up */
  async open(first = 0) { const G = this.G; G.mode = 'menu'; G.hero = false; this.i = first; this.t = 0; this.set(); G.rig.shot = null; G.T.reset(); G.C.reset(); G.E.cascadeDirty = true; const [x, , z] = VIEWS[first].stage; this.on = true; G.script = dt => this.run(dt); const t0 = performance.now(); await new Promise<void>(r => { const w = () => { G.marks.update(x, z); if ((G.W.settled(170) && G.marks.settled(x, z)) || performance.now() - t0 > 25000) r(); else setTimeout(w, 60); }; setTimeout(w, 80); }); G.T.reset(); G.C.reset(); }
  close() { this.on = false; this.G.script = undefined; this.G.E.post.fade = 0; this.G.stage = null; }
  private set() { const G = this.G, v = VIEWS[this.i]; G.hour = v.hour; G.setWeather(v.sky, true); G.stage = [v.stage[0], G.g.terrain(v.stage[0], v.stage[2]) + v.stage[1], v.stage[2]]; G.E.cascadeDirty = true; }
  private run(dt: number) {
    if (!this.on) return; const G = this.G; this.t += dt; let v = VIEWS[this.i]; if (this.t > v.T) { this.t = 0; this.i = (this.i + 1) % VIEWS.length; v = VIEWS[this.i]; this.set(); } G.hour = v.hour; const u = this.t / v.T, g = G.g.terrain(-3373, -7485), p = v.p[0].map((q, i) => lerp(q, v.p[1][i], u)); aim(G.E.cam, [p[0], p[1] + g, p[2]], [v.a[0], v.a[1] + g, v.a[2]], v.f, v.turn); G.E.post.fade = Math.max(1 - smooth(0, 1.6, this.t), smooth(v.T - 1.2, v.T, this.t));
  }
}
// ---------------------------------------------------------------- the opening flight
export const START = { x: -3369.5, z: -7407, yaw: Math.atan2(-3.5, -78), hour: 8.15 };
export class Film {
  t = 0; private path: Path; private g: number; done: (skipped: boolean) => void = () => { }; cue: (i: number) => void = () => { }; private said = -1; private staged = false;
  static CUES = [1.4, 7.2, 13.2, 19.6, 31.6, 36.6];
  constructor(private G: Game) {
    const g = (this.g = G.g.terrain(START.x, START.z)); void g; const H = 1.62;
    this.path = new Path([
      { t: 0, p: [-2040, 440, -4480], a: [-2930, 40, -6420], f: 46 }, { t: 7, p: [-2430, 300, -5420], a: [-3080, 20, -6900], f: 47 }, { t: 13, p: [-2790, 168, -6290], a: [-3270, 24, -7240], f: 49 }, { t: 18.5, p: [-3128, 92, -6985], a: [-3368, 38, -7480], f: 52 },
      { t: 23, p: [-3258, 54, -7330], a: [-3373, 34, -7484], f: 52 }, { t: 27, p: [-3302, 27, -7448], a: [-3368, 12, -7436], f: 48 }, { t: 30.6, p: [-3357, 6.5, -7432], a: [START.x, H + .1, START.z], f: 40 }, { t: 33, p: [START.x + 1.9, H + .05, START.z - 3.9], a: [START.x - .5, H, START.z], f: 34 }, { t: 36, p: [START.x + 1.3, H, START.z - 3.5], a: [START.x - .45, H, START.z], f: 34 },
    ]);
  }
  start() { const G = this.G; G.mode = 'intro'; G.hero = true; G.hour = START.hour; G.setWeather('sunny', true); G.stage = null; G.E.post.fade = 1; G.rig.shot = null; G.player.place(START.x, this.g + .3, START.z, START.yaw); G.player.settle(3); this.t = 0; this.pose(0); G.T.reset(); G.C.reset(); G.E.cascadeDirty = true; G.script = dt => this.run(dt); }
  private pose(t: number) { const k = this.path.at(t), g = this.g; aim(this.G.E.cam, [k.p[0], k.p[1] + g, k.p[2]], [k.a[0], k.a[1] + g, k.a[2]], k.f); }
  /** wait for the first view before raising the curtain */
  async ready() { const G = this.G, t0 = performance.now(); this.t = 0; this.wait = true; await new Promise<void>(r => { let calm = 0; const w = () => { calm = G.W.quiet ? calm + 1 : 0; if (calm > 4 || performance.now() - t0 > 16000) r(); else setTimeout(w, 60); }; setTimeout(w, 400); }); this.wait = false; }
  private wait = false;
  skip() { if (this.t < 36.5) { this.finish(true); } }
  private finish(sk: boolean) { const G = this.G; G.script = undefined; G.hero = false; G.stage = null; G.E.post.fade = 0; G.E.sky.clear = 1; G.mv[0] = G.mv[1] = 0; this.done(sk); }
  private run(dt: number) {
    const G = this.G, p = G.player, cam = G.E.cam; if (this.wait) { this.pose(0); return; } this.t += dt; const t = this.t, k = smooth(12, 21, t); while (this.said < Film.CUES.length - 1 && t > Film.CUES[this.said + 1]) this.cue(++this.said);
    G.E.sky.clear = lerp(.42, 1, smooth(15, 28, t)); G.E.post.fade = 1 - smooth(0, 1.8, t); if (t > 36 && t < 40.5) G.mv[1] = clamp((t - 36.6) * .8, 0, 1) * (t > 39.6 ? clamp((40.5 - t) / .9, 0, 1) : 1); else G.mv[1] = 0;
    if (t <= 36) this.pose(t); G.stage = [lerp(cam.position.x, p.x, k), lerp(cam.position.y - 40, p.y, smooth(12, 16, t)), lerp(cam.position.z, p.z, k)]; if (!this.staged && t > 21) { this.staged = true; G.C.reset(); G.T.reset(); } if (t > 28.4 && t < 28.9) for (const n of [...G.C.list]) if (Math.hypot(n.x - p.x, n.z - p.z) < 8.5) G.C.remove(n);
    if (t > 36) { // swing round the shoulder and hand over to the camera the player will use
      const rig = G.rig, u = smooth(36, 40.6, t), from = Math.atan2(1.3, -3.5), to = p.yaw + Math.PI, L = ((to - from) % 6.2832 + 9.4248) % 6.2832 - 3.1416, th = from + L * u, r = lerp(3.73, 3.1, u), H = lerp(1.62, 1.72, u), x = p.x + Math.sin(th) * r, z = p.z + Math.cos(th) * r, y = p.vis + H; const ax = p.x - .45 * (1 - u), az = p.z; aim(cam, [x, y, z], [ax, p.vis + 1.62 + .5 * u, az], lerp(34, 58, u)); const px = cam.position.x, py = cam.position.y, pz = cam.position.z; Q0.setFromEuler(E.copy(cam.rotation)); rig.yaw = p.yaw + Math.PI; rig.pitch = .13; rig.snap = t < 36.2; rig.first = false; p.hidden = false; rig.update(dt, { x: p.x, y: p.vis, z: p.z, head: p.head, speed: p.speed, yaw: p.yaw, drive: null, crouch: 0, sprint: 0, zoom: 0, behind: false }); const w = smooth(38, 41, t); cam.fov = lerp(lerp(34, 58, u), cam.fov, w); cam.updateProjectionMatrix(); Q1.setFromEuler(E.copy(cam.rotation)); V.copy(cam.position); cam.position.set(lerp(px, V.x, w), lerp(py, V.y, w), lerp(pz, V.z, w)); Q0.slerp(Q1, w); cam.rotation.setFromQuaternion(Q0, 'YXZ'); if (t >= 41) this.finish(false);
    }
  }
}

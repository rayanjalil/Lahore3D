// Two overs of street cricket. The ball is real enough to follow with the eye: press as it reaches you, early goes to leg, late to off.
import * as THREE from 'three';
import type { Npc } from '../actors/crowd';
import type { LookId } from '../actors/looks';
import { B } from '../actors/people';
import { clamp, Rng } from '../core/util';
import { bat, tapeball } from '../render/sparkle';
import { fill, h } from '../ui/dom';
import type { Quests } from './quests';
const PITCH = 13, G9 = 9.8, LEAD = .13;
const PRAISE: Record<number, string[]> = { 6: ['CHHAKKA!', 'Into the lake!', 'Somebody’s window!'], 4: ['CHAUKA!', 'Like a bullet!'], 2: ['Two runs'], 1: ['Quick single'], 0: ['Dot ball', 'So close!'] };
export class Cricket {
  runs = 0; ball = 0; wickets = 0; over = false; private t = 0; private phase: 'wait' | 'run' | 'fly' | 'hit' | 'gone' = 'wait'; private T = 1; private side = 0; private press: number | null = null; private p = new THREE.Vector3(); private v = new THREE.Vector3(); private got = 0; private out = ''; private bowler!: Npc; private men: Npc[] = []; private bat = bat(); private mesh = tapeball(); private hud: HTMLElement; private score: HTMLElement; private ring: HTMLElement; private cry: HTMLElement; private r = new Rng(Date.now() & 0xffff); private f: [number, number]; private s: [number, number]; private J = [0, 0, 0]; private K = [0, 0, 0]; private q = new THREE.Quaternion(); private up = new THREE.Vector3(0, 1, 0); private follow = 0;
  constructor(private Q: Quests, private x: number, private y: number, private z: number, private yaw: number, private target: number, private balls: number, private done: (runs: number) => void) {
    const { P } = Q, G = P.G, pl = G.player; this.f = [Math.sin(yaw), Math.cos(yaw)]; this.s = [-Math.cos(yaw), Math.sin(yaw)]; pl.place(x, y, z, yaw); pl.settle(1); this.y = pl.y; G.busy = true; G.crouch = false; Q.staged = G.plain = true; G.rig.first = false; G.rig.snap = true; this.view(0);
    this.bowler = this.man('sk1', 0, PITCH); for (const [a, b, l] of [[-9, 13, 'tee'], [10, 11, 'boy1'], [-15, 27, 'polo'], [14, 29, 'sk4'], [1, 38, 'shirt2'], [-1.4, -3.4, 'boy1']] as [number, number, LookId][]) this.men.push(this.man(l, a, b));
    G.E.scene.add(this.bat, this.mesh); this.mesh.visible = false; this.hud = h('div.cricket', null, (this.score = h('div.score')), (this.ring = h('div.timing', null, h('i'))), (this.cry = h('div.cry'))); P.ui.hudEl.append(this.hud); this.show(); this.stance();
  }
  private at(a: number, b: number): [number, number] { return [this.x + this.s[0] * a + this.f[0] * b, this.z + this.s[1] * a + this.f[1] * b]; }
  private man(look: LookId, a: number, b: number) { const C = this.Q.P.G.C, [x, z] = this.at(a, b), n = C.make(x, this.y, z, look, this.r); n.yaw = Math.atan2(this.x - x, this.z - z); n.clip = 'idle-a'; n.task = () => { n.st = 'pose'; n.vt = 0; n.dur = 1; n.face = Math.atan2(this.x - n.x, this.z - n.z); return true; }; C.list.push(n); return n; }
  private stance() { const p = this.Q.P.G.player; p.pup.play('two-handed-horizontal-swing', { fade: .2, from: .2, rate: .0001, loop: false }); }
  private view(turn: number) { const G = this.Q.P.G; G.facing = this.yaw; G.rig.shot = { yaw: this.yaw + Math.PI + turn, pitch: -.13, dist: 4.3, turn: 0, side: .95, drop: -.3 }; }
  private show() { fill(this.score, h('b', null, `${this.runs}/${this.wickets}`), h('span', null, this.runs >= this.target ? `Won with ${this.balls - this.ball} balls left` : `${this.target - this.runs} needed from ${this.balls - this.ball} balls`)); }
  private shout(t: string, big = false) { fill(this.cry, t); this.cry.className = 'cry'; void this.cry.offsetWidth; this.cry.classList.add('on'); if (big) this.cry.classList.add('big'); }
  private grade(d: number) { const a = Math.abs(d), q = this.r.next(); if (a < .055) return q < .72 ? 6 : 4; if (a < .1) return q < .2 ? 6 : 4; if (a < .15) return q < .6 ? 2 : 1; if (a < .2) return 1; return -1; }
  private strike(d: number) {
    const g = this.grade(d); if (g < 0) return false; const c = g >= 1 && g <= 2 && this.r.next() < .16, aim = clamp(d * 5, -1.1, 1.1) + this.r.range(-.18, .18), sp = [0, 9, 13, 0, 22, 0, 25][g], lift = g === 6 ? .72 : g === 4 ? .1 : c ? .6 : .16; this.got = c ? 0 : g; this.out = c ? 'Caught!' : ''; const dx = this.f[0] * Math.cos(aim) + this.s[0] * Math.sin(aim), dz = this.f[1] * Math.cos(aim) + this.s[1] * Math.sin(aim);
    this.v.set(dx * Math.cos(lift) * sp, Math.sin(lift) * sp + 1, dz * Math.cos(lift) * sp); this.phase = 'hit'; this.t = 0; this.follow = aim * -.35; this.Q.P.sound('bat'); if (g >= 4) { this.Q.P.G.rig.shake = .05; this.shout(this.r.pick(PRAISE[g]), g === 6); this.cheer(); } return true;
  }
  private cheer() { for (const n of [...this.men, this.bowler]) { const was = n.task; n.task = () => { n.st = 'pose'; n.vt = 0; n.clip = n === this.bowler ? 'confused' : 'cheer-two-arms'; n.dur = 1; return true; }; setTimeout(() => { if (!n.dead) { n.task = was; n.clip = 'idle-a'; n.t = 0; } }, 1900); } }
  private end() { this.phase = 'gone'; this.t = 0; this.ball++; if (this.out) { this.wickets++; this.shout(this.out); } else if (this.got < 4) this.shout(this.r.pick(PRAISE[this.got] ?? PRAISE[0])); this.runs += this.got; this.show(); this.over = this.runs >= this.target || this.ball >= this.balls || this.wickets >= 4; }
  update(dt: number) {
    const G = this.Q.P.G, I = G.input, p = G.player; this.t += dt; G.busy = true; if (this.bowler.dead) { this.done(-1); return; } this.view(this.phase === 'hit' ? (this.follow *= 1) : 0); const hit = !this.Q.P.ui.open && I.struck(); let near = 9;
    if (this.phase === 'wait') { this.mesh.visible = false; if (this.t > 1.1) { this.phase = 'run'; this.t = 0; this.stance(); const n = this.bowler; n.task = () => { n.st = 'pose'; n.vt = 0; n.dur = 1; n.face = this.yaw + Math.PI; if (n.clip !== 'overhandthrow') { n.clip = 'overhandthrow'; n.t = 0; } return true; }; } }
    else if (this.phase === 'run') { if (this.t > .62) { this.phase = 'fly'; this.t = 0; this.T = this.r.range(.82, 1.28); this.side = this.r.range(-.16, .2); this.press = null; this.mesh.visible = true; this.got = 0; this.out = ''; } }
    else if (this.phase === 'fly') {
      const u = this.t / this.T, b = PITCH * (1 - u), k = .7, y = u < k ? 1.95 * (1 - (u / k) ** 2) + .05 : .05 + Math.sin(((u - k) / (1 - k)) * 1.5) * .72, [x, z] = this.at(-.55 + this.side * u, b); this.p.set(x, this.y + Math.max(.05, y), z); near = this.T - this.t;
      if (hit && this.press === null) { this.press = this.t; p.pup.play('two-handed-horizontal-swing', { fade: .06, from: .32, rate: 1.7, loop: false }); this.Q.P.sound('swish'); }
      if (this.press !== null && this.t >= this.T && this.strike(this.press + LEAD - this.T)) return; if (this.t > this.T + .24) { if (this.press === null ? this.r.next() < .3 : this.r.next() < .45) { this.out = 'Bowled!'; this.Q.P.sound('door'); } this.end(); }
    } else if (this.phase === 'hit') { const v = this.v; v.y -= G9 * dt; this.p.addScaledVector(v, dt); if (this.p.y < this.y + .05) { this.p.y = this.y + .05; v.y = Math.abs(v.y) * .42; v.x *= .82; v.z *= .82; if (v.y < .5) v.y = 0; } if (this.t > (this.got === 6 ? 2.7 : 1.7)) this.end(); }
    else if (this.t > 1.25) { if (this.over) { this.done(this.runs); return; } this.phase = 'wait'; this.t = 0; const n = this.bowler; n.clip = 'idle-a'; n.task = () => { n.st = 'pose'; n.vt = 0; n.dur = 1; n.face = this.yaw + Math.PI; return true; }; }
    this.ring.classList.toggle('on', this.phase === 'fly' && near > -.1 && this.press === null); (this.ring.firstChild as HTMLElement).style.transform = `scale(${(1 + Math.max(0, near - LEAD) * 3.4).toFixed(3)})`; this.ring.classList.toggle('now', Math.abs(near - LEAD) < .09); this.mesh.position.copy(this.p);
  }
  /** the bat lies along the line from one fist to the other */
  draw() { const p = this.Q.P.G.player, L = p.pup.joint(B.handL, p.x, p.vis, p.z, p.yaw, this.J, 0, -.07, .02), R = p.pup.joint(B.handR, p.x, p.vis, p.z, p.yaw, this.K, 0, -.07, .02); const d = new THREE.Vector3(R[0] - L[0], R[1] - L[1], R[2] - L[2]); if (d.lengthSq() < 1e-4) d.set(0, -1, 0); d.normalize(); this.bat.position.set(R[0], R[1], R[2]); this.bat.quaternion.copy(this.q.setFromUnitVectors(this.up, d)); const y = this.y; for (const k of [-.24, .24]) { const [x, z] = this.at(k - .3, -1.05); this.Q.P.G.props.put('crate', 0, x, y, z, this.yaw, .9); this.Q.P.G.props.put('crate', 0, x, y + .24, z, this.yaw, .9); } }
  dispose() { const { P } = this.Q, G = P.G; this.bat.removeFromParent(); this.mesh.removeFromParent(); this.hud.remove(); G.busy = false; G.facing = null; G.rig.shot = null; this.Q.staged = G.plain = false; G.player.pup.move(.3); for (const n of [this.bowler, ...this.men]) this.Q.free(n, n.seed * 2); }
}

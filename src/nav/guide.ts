// Keeps you on course: follows the route, gives the next turn, draws the small map and the marks on the ground.
import * as THREE from 'three';
import { TOUCH } from '../core/device';
import { clamp, damp, hypot, wrapPi } from '../core/util';
import type { Game } from '../game/game';
import type { Place, State } from '../game/state';
import { U } from '../render/globals';
import { metres } from '../ui/dom';
import type { UI } from '../ui/ui';
import { zoneAt } from '../world/zones';
import { arrow, badge, glyph, HUE } from './glyphs';
import { FAMOUS, type Directory } from './places';
import { Router, type Mode, type Route } from './router';
import { MapData, NIGHT, Tiles } from './tiles';
const TYPE_ICON = ['shop', 'shop', 'shop', 'shop', 'food', 'food', 'food', 'shop', 'health', 'shop', 'shop', 'shop', 'school', 'shop', 'shop', 'food'], N = 30;
export class Guide {
  router: Router; data: MapData; tiles: Tiles; route: Route | null = null; prog = 0; mode: Mode = 'walk'; private off = 0; private t = 0; private f = 0; private s = .9; private marks: THREE.InstancedMesh; private beam: THREE.Mesh; private M = new THREE.Matrix4(); private again = 0; onArrive: (p: Place) => void = () => { }; onTurn: (i: number, far: number) => void = () => { }; private told = -1; private side = 1; left = 0;
  constructor(private G: Game, private S: State, private ui: UI, public dir: Directory) {
    this.router = new Router(G.g); this.data = new MapData(G.g); this.tiles = new Tiles(this.data, NIGHT, TOUCH ? 26 : 40); this.data.load();
    const sh = new THREE.Shape(); sh.moveTo(-.62, -.42); sh.lineTo(0, .2); sh.lineTo(.62, -.42); sh.lineTo(.62, .02); sh.lineTo(0, .64); sh.lineTo(-.62, .02); const g = new THREE.ShapeGeometry(sh); g.rotateX(Math.PI / 2); g.setAttribute('aK', new THREE.InstancedBufferAttribute(new Float32Array(N), 1)); const glow = (fs: string, vs: string, side = THREE.DoubleSide) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40, uniforms: { uExpose: U.uExpose, uK: { value: 1 } } as any, vertexShader: vs, fragmentShader: fs });
    this.marks = new THREE.InstancedMesh(g, glow(`uniform float uExpose; varying float vK; void main(){ gl_FragColor=vec4(vec3(1.0,.62,.1)*1.5/uExpose,vK); }`, `attribute float aK; varying float vK; void main(){ vK=aK; gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.0); }`), N); this.marks.frustumCulled = false; this.marks.renderOrder = 30; this.marks.visible = false;
    const c = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true); c.translate(0, .5, 0); this.beam = new THREE.Mesh(c, glow(`uniform float uExpose,uK; varying float vY; void main(){ gl_FragColor=vec4(vec3(1.0,.62,.12)*1.3/uExpose,.42*uK*pow(1.0-vY,2.2)); }`, `varying float vY; void main(){ vY=position.y; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.0); }`)); this.beam.frustumCulled = false; this.beam.renderOrder = 31; this.beam.visible = false; G.E.scene.add(this.marks, this.beam); G.bus.on('enter', () => { if (S.dest) this.plan('drive'); }); G.bus.on('exit', () => { if (S.dest) this.plan(this.left < 1500 ? 'walk' : this.mode); }); G.bus.on('arrive', () => { if (S.dest) this.plan(); });
  }
  /** quests and the like, shown on the small map */ more: () => Place[] = () => [];
  private auto(): Mode { const d = this.S.dest!, p = this.G.player; return this.G.drive || hypot(d.x - p.x, d.z - p.z) > 1300 ? 'drive' : 'walk'; }
  go(p: Place | null, mode?: Mode) { this.S.dest = p; if (!p) { this.clear(); return null; } this.plan(mode ?? this.auto()); return this.route; }
  plan(mode: Mode = this.mode) { const d = this.S.dest, p = this.G.player; if (!d) return; this.mode = mode; this.route = this.router.find(p.x, p.z, d.x, d.z, mode, this.G.drive ? this.G.drive.yaw : null); this.prog = 0; this.off = 0; this.told = -1; this.left = this.route?.len ?? hypot(d.x - p.x, d.z - p.z); }
  /** forget the drawing but keep the destination in the save */
  stop() { this.route = null; this.marks.visible = this.beam.visible = false; this.ui.direct('', '', ''); }
  clear() { this.route = null; this.S.dest = null; this.marks.visible = this.beam.visible = false; this.ui.direct('', '', ''); }
  update(dt: number) {
    const G = this.G, d = this.S.dest, p = G.player; this.again -= dt; if ((this.t -= dt) <= 0) { this.t = .12; if (d) this.follow(d, .12); } if (d) this.ground(d); else if (this.marks.visible) this.stop(); if ((this.f = (this.f + 1) % 2) === 0) this.small(); this.tiles.step(3); void p;
  }
  private follow(d: Place, dt: number) {
    const G = this.G, p = G.player, R = this.route, dd = hypot(d.x - p.x, d.z - p.z); if (dd < (G.drive ? 22 : 11)) { this.onArrive(d); this.clear(); return; } if (!R) { this.left = dd; this.ui.direct('straight', d.name, metres(dd)); return; }
    let q = this.router.project(R, p.x, p.z, this.prog); if (q.d > 60) { const w = this.router.project(R, p.x, p.z); if (w.d < q.d) q = w; } if (q.d < 40) this.prog = q.s; this.off = q.d > (R.mode === 'drive' ? 32 : 26) ? this.off + dt : 0; if (this.off > 1.6 && this.again <= 0) { this.again = 3; this.plan(); return; } this.left = Math.max(dd * .9, R.len - this.prog + q.d);
    const i = R.steps.findIndex(s => s.s > this.prog + 4), s = R.steps[i < 0 ? R.steps.length - 1 : i], far = Math.max(0, s.s - this.prog); if (i !== this.told && far < (R.mode === 'drive' ? 160 : 35)) { this.told = i; this.onTurn(i, far); } this.ui.direct(s.turn, s.turn === 'arrive' ? d.name : s.text, `${metres(far)}${s.turn === 'arrive' ? '' : ''}`);
  }
  /** chevrons laid along the road ahead, and a soft light at the destination */
  private ground(d: Place) {
    const G = this.G, R = this.route, p = G.player, m = this.marks, K = m.geometry.attributes.aK as THREE.InstancedBufferAttribute, k = K.array as Float32Array; let n = 0; if (R) { { const a = this.router.point(R.pts, R.cum, R.n, this.prog), b = this.router.point(R.pts, R.cum, R.n, this.prog + 3), c = (p.x - a[0]) * (b[1] - a[1]) - (p.z - a[1]) * (b[0] - a[0]); if (Math.abs(c) > 2.5) this.side = damp(this.side, Math.sign(c), 3, .016); } const ride = R.mode === 'drive', gap = ride ? 8 : 3.4; for (let i = 0; i < N; i++) { const s = Math.ceil((this.prog + (R.mode === 'drive' ? 9 : 3.5)) / gap) * gap + i * gap; if (s > R.len) break; const a = this.router.point(R.pts, R.cum, R.n, s), b = this.router.point(R.pts, R.cum, R.n, s + 2.5), dx = b[0] - a[0], dz = b[1] - a[1], l = hypot(dx, dz); if (l < .1) continue; const yaw = Math.atan2(dx, dz), w = R.hw[a[2]], sd = ride ? Math.min(3.4, w * .45) : w > 2.6 ? this.side * (w - .9) : 0, x = a[0] + (dz / l) * sd, z = a[1] - (dx / l) * sd, D = hypot(x - p.x, z - p.z); if (D > 170) break; const y = this.height(x, z, p.y), z0 = (ride ? 1.35 : .72) * (1 + D * .011), far = 1 - clamp((D - 60) / 110, 0, 1); this.M.makeRotationY(yaw); const e = this.M.elements; for (let q = 0; q < 12; q++) e[q] *= z0; e[12] = x; e[13] = y + .05 + D * .0012; e[14] = z; m.setMatrixAt(n, this.M); k[n] = .95 * far * clamp((D - 1.4) / 2, 0, 1) * (.72 + .28 * Math.sin(s * .55 - performance.now() * .004)); n++; } } m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; K.needsUpdate = true;
    const D = hypot(d.x - p.x, d.z - p.z), b = this.beam; b.visible = D < 900; if (b.visible) { b.position.set(d.x, this.height(d.x, d.z, D < 60 ? p.y : 1e3) - .5, d.z); const r = 1.1 + D * .004; b.scale.set(r, 9 + D * .06, r); (b.material as THREE.ShaderMaterial).uniforms.uK.value = clamp((D - 6) / 30, .18, 1); }
  }
  private height(x: number, z: number, y: number) { const G = this.G; if (y > 900) return G.g.terrain(x, z); const q = G.phys.ground(x, y, z, 1.6).y; return q > -9e3 ? q : G.g.terrain(x, z); }
  /** the round map in the corner */
  private small() {
    const G = this.G, S = this.S, p = G.player, cv = this.ui.mini, c = cv.getContext('2d')!, W = cv.width, H = W / 2, D = G.drive, yaw = G.rig.yaw, want = D ? clamp(.82 - Math.abs(D.v) * .016, .4, .82) : zoneAt(p.x, p.z)?.amb === 'bazaar' ? 1.5 : 1.15, s = (this.s = damp(this.s, want, 2, .033)), oy = D ? W * .16 : 0; if (!this.data.ready) return; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = NIGHT.land; c.fillRect(0, 0, W, W); c.translate(H, H + oy); c.rotate(yaw); this.tiles.draw(c, p.x, p.z, s, W * 1.5, W * 1.5);
    const P = (x: number, z: number): [number, number] => [(x - p.x) * s, (z - p.z) * s], flat = (x: number, y: number, f: () => void) => { c.save(); c.translate(x, y); c.rotate(-yaw); f(); c.restore(); }; if (this.route) { const R = this.route; c.beginPath(); let on = false; for (let i = 0; i < R.n; i++) { if (R.cum[i] < this.prog - 30) continue; const [x, y] = P(R.pts[2 * i], R.pts[2 * i + 1]); if (Math.abs(x) > W * 2 && Math.abs(y) > W * 2) { if (on) break; continue; } on ? c.lineTo(x, y) : c.moveTo(x, y); on = true; } c.lineJoin = c.lineCap = 'round'; c.lineWidth = 11; c.strokeStyle = '#0d1613'; c.stroke(); c.lineWidth = 6.5; c.strokeStyle = '#ffb42e'; c.stroke(); }
    const R0 = H - 15, put = (k: string, x: number, z: number, r: number, edge = false, hue?: string) => { let [a, b] = P(x, z); const cs = Math.cos(yaw), sn = Math.sin(yaw); let u = a * cs - b * sn, v = a * sn + b * cs + oy; const d = hypot(u, v); if (d > R0 - (edge ? 6 : -4)) { if (!edge) return; u *= (R0 - 8) / d; v *= (R0 - 8) / d; } c.save(); c.setTransform(1, 0, 0, 1, H, H); badge(c, k, u, v, r, '#0d1613', hue); c.restore(); };
    if (!D) for (const q of G.C.shopsNear(p.x, p.z, 78)) { const [a, b] = P(q.wx, q.wz); if (!G.C.isOpen({ open: q.hours })) continue; flat(a, b, () => { const f = .72; c.scale(f, f); c.translate(-8, -8); c.fillStyle = q.type >= 4 && q.type <= 6 ? '#f0b050' : '#c9b8d8'; c.fill(glyph(TYPE_ICON[q.type]), 'evenodd'); }); }
    for (const f of FAMOUS) if (Math.abs(f.x - p.x) * s < W && Math.abs(f.z - p.z) * s < W) put(f.kind ?? 'sight', f.x, f.z, 12); for (const q of S.pins) put('pin', q.x, q.z, 11, false, PIN_HUE[q.col % PIN_HUE.length]); for (const q of S.cars) if ((q.own || q.until > S.now()) && !(D && hypot(q.x - p.x, q.z - p.z) < 6)) put('car', q.x, q.z, 11, hypot(q.x - p.x, q.z - p.z) < 700); for (const b of S.stalls) put('stall', b.x, b.z, 12, hypot(b.x - p.x, b.z - p.z) < 1500); if (S.dest) put('flag', S.dest.x, S.dest.z, 14, true, '#e08a00'); for (const q of this.more()) put(q.kind ?? 'side', q.x, q.z, q.kind === 'story' ? 15 : 13, q.kind !== 'side' || hypot(q.x - p.x, q.z - p.z) < 900); c.setTransform(1, 0, 0, 1, 0, 0); arrow(c, H, H + oy, wrapPi(p.yaw - yaw), 14);
    const na = -Math.PI / 2 + yaw, nx = H + Math.cos(na) * (H - 14), ny = H + Math.sin(na) * (H - 14); c.beginPath(); c.arc(nx, ny, 13, 0, 6.2832); c.fillStyle = '#0d1613'; c.fill(); c.fillStyle = '#efe7d6'; c.font = '700 18px "Anek Latin", system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', nx, ny + 1.5);
  }
}
export const PIN_HUE = ['#d0603f', '#2a8fa3', '#7a4a9c', '#4d8a3a', '#c98500', '#b52a6a'];
void HUE;

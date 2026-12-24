// Owns every system and runs the frame: input, player, vehicles, crowd, traffic, streaming, sky and drawing.
import * as THREE from 'three';
import { Crowd } from '../actors/crowd';
import { dyes, LOOKS } from '../actors/looks';
import { People, type Look } from '../actors/people';
import { clamp, damp, dampAngle, Rng, Bus } from '../core/util';
import { Engine, QUALITY } from '../render/engine';
import { U } from '../render/globals';
import { adAtlas, ornTexture, shopArt, signAtlas } from '../render/signs';
import { Landmarks } from '../world/landmarks';
import { bitmap, loadTextures, noiseTex } from '../render/textures';
import { WEATHER } from '../render/sky';
import { Vegetation } from '../render/veg';
import { Fleet } from '../traffic/fleet';
import { SPECS } from '../traffic/specs';
import { Lights } from '../render/lights';
import { Rain } from '../render/rain';
import { Props } from '../render/props';
import { PropField } from '../world/field';
import { Traffic, type Obst, type Parked, type Rider } from '../traffic/traffic';
import { DATA, Graph } from '../world/geo';
import { RoadGeo } from '../world/roads';
import { World } from '../world/world';
import { Rig } from './camera';
import { Drive } from './drive';
import { Cabin } from '../traffic/cabin';
import { Input } from './input';
import { Cull, Physics } from './physics';
import { Player } from './player';
import { ahead } from '../core/net';

export type Mode = 'menu' | 'intro' | 'play' | 'pause' | 'debug';
export class Game {
  bus = new Bus(); mode: Mode = 'menu'; hour = 16.2; day = 1; timeScale = 30; weather = 'sunny'; private wt = 0; drive: Drive | null = null; private rider: Rider | null = null; obst: Obst = { x: 0, z: 0, vx: 0, vz: 0, hl: .3, hw: .3, hx: 0, hz: 1, veh: null, soft: false }; cull = new Cull(); time = 0; frames = 0; dt = .016; fps = 60; loading = false; focus = new THREE.Vector3(); fly = { yaw: 0, pitch: 0 }; systems: { update?(dt: number, g: Game): void; draw?(g: Game): void; late?(g: Game): void }[] = []; private last = performance.now(); script?: (dt: number) => void; ready = false; private dbg = { x: 0, y: 0, z: 0 }; frozen = false; /** during menus and cutscenes: where life gathers, and whether the player is on stage */ stage: [number, number, number] | null = null; hero = false; marks!: Landmarks; ms = { sim: 0, draw: 0 };
  constructor(public E: Engine, public W: World, public g: Graph, public V: Vegetation, public P: People, public F: Fleet, public T: Traffic, public C: Crowd, public phys: Physics, public rig: Rig, public input: Input, public player: Player, public props: Props, public lights: Lights, public field: PropField) { }
  static async create(canvas: HTMLCanvasElement, quality: string, progress: (f: number, t: string) => void = () => { }): Promise<Game> {
    const E = new Engine(canvas, QUALITY[quality] ?? QUALITY.high); let done = 0; ahead([...Vegetation.files(), DATA + 'landmarks.json', DATA + 'places.json', DATA + 'stations.json']); const N = 13, step = <T,>(p: Promise<T>, t: string) => p.then(v => { progress(++done / N, t); return v; });
    await Promise.all([document.fonts.load('700 40px "Noto Nastaliq Urdu"', 'لاہور'), document.fonts.load('800 40px "Anek Latin"', 'A'), document.fonts.load('400 40px "Lalezar"', 'لاہور')]).catch(() => 0); progress(.02, 'Unrolling the map of Lahore');
    const P = new People(), F = new Fleet(), PR = new Props(), [g, tex, satBmp, , , , shop, orn] = await Promise.all([step(Graph.load(), 'Laying 10,478 km of real streets'), step(loadTextures(E.q.tex, E.q.tex >= 512 ? 1024 : 512), 'Mixing brick, plaster and dust'), step(bitmap(DATA + 'sat.jpg'), 'Reading the satellite picture'), step(P.load(E.q.tex >= 512 ? 1024 : 512), 'Waking the city up'), step(F.load(E.q.tex >= 512 ? 1024 : 512), 'Starting the rickshaws'), step(PR.load(E.q.tex >= 512 ? 512 : 256), 'Setting out chairs, fruit and chai'), step(shopArt(E.q.tex >= 512 ? 1024 : 512), 'Stacking the shelves'), step(ornTexture(), 'Painting the old tiles')]);
    U.uNoise.value = noiseTex(); const sat = new THREE.Texture(satBmp as any); sat.colorSpace = THREE.SRGBColorSpace; sat.flipY = false; sat.generateMipmaps = true; sat.minFilter = THREE.LinearMipmapLinearFilter; sat.anisotropy = 8; sat.needsUpdate = true;
    const W = new World(g, tex, sat, { sign: signAtlas(), ad: adAtlas(), shop, orn }); E.scene.add(W.scene); Object.assign(W.view, { near: E.q.near, mid: E.q.mid, far: E.q.far }); const V = new Vegetation(W); await step(V.load(), 'Planting the trees'); E.scene.add(V.group, P.group, F.group);
    const phys = new Physics(W), T = new Traffic(W, new RoadGeo(g), F, P), C = new Crowd(W, T, P, phys), rig = new Rig(E.cam, phys), input = new Input(canvas), look: Look = { ...LOOKS.shirt1, id: 'player' }, player = new Player(P, phys, look, dyes('shirt1', new Rng(5), { top: 0xe8ecf0, bottom: 0x2b2d33, tone: 120 }));
    const L = new Lights(), field = new PropField(W, PR, L, T, C, F, phys); T.lights = L; E.scene.add(PR.group, field.shut, L.glow); const G = new Game(E, W, g, V, P, F, T, C, phys, rig, input, player, PR, L, field); G.marks = new Landmarks(W, field, C, phys, L); await step(G.marks.load(DATA + 'landmarks.json'), 'Raising the Minar'); G.rain = new Rain(E); G.applyQuality(); G.warm(); addEventListener('resize', () => E.resize());
    G.rig.trunks = () => V.trunks; phys.bodies.push((x, z, r, cb) => { for (const p of T.parkedNear(x, z, r + 3)) { if (G.drive && G.drive.p === p) continue; const m = F.models[p.kind]; cb({ x: p.x, z: p.z, y: p.y, h: m.h * .92, r: 0, l: m.l * .94, w: m.w * .82, yaw: p.yaw, ref: p }); } for (const v of T.near) { const cx = v.fx - v.hx * v.zf, cz = v.fz - v.hz * v.zf; if (Math.abs(cx - x) < r + 6 && Math.abs(cz - z) < r + 6) cb({ x: cx, z: cz, y: v.y, h: v.m.h * .92, r: 0, l: v.m.l * .94, w: v.m.w * .82, yaw: v.yaw, ref: v }); } const K = V.trunks; for (let i = 0; i < K.length; i += 4) if (Math.abs(K[i] - x) < r + 1 && Math.abs(K[i + 1] - z) < r + 1) cb({ x: K[i], z: K[i + 1], y: K[i + 2] - .5, h: 5, r: K[i + 3] }); });
    progress(1, 'Khush aamdeed'); return G;
  }
  /** draw one of everything once behind the loading screen, so no shader has to be compiled while somebody is playing */
  private warm() {
    // the first frame settles the sky light and the number of lamps, on which every shader depends
    this.E.sky.update(this.hour, 0); this.E.cascadeDirty = true; this.E.render(); this.P.warm(this.player.own); this.F.warm(); this.props.warm();
    const back: (() => void)[] = []; for (const root of [this.P.group, this.F.group, this.props.group, this.lights.glow, this.field.shut, this.rain.drops, this.rain.rings]) root.traverse(o => { const m = o as THREE.Mesh, g = m.geometry as THREE.InstancedBufferGeometry; if (!m.isMesh) return; const v = m.visible, f = m.frustumCulled, n = g.instanceCount, c = (m as THREE.InstancedMesh).count; m.visible = true; m.frustumCulled = false; if (n === 0) g.instanceCount = 1; if (c === 0) (m as THREE.InstancedMesh).count = 1; back.push(() => { m.visible = v; m.frustumCulled = f; g.instanceCount = n; if (c === 0) (m as THREE.InstancedMesh).count = 0; }); });
    this.E.cascadeDirty = true; this.E.render(); for (const f of back) f(); this.E.cascadeDirty = true; this.keep(); this.bus.on('arrive', () => this.keep());
  }
  /** hold on to compiled shaders even while nothing on screen uses them */
  private keep() { for (const p of this.E.r.info.programs ?? []) if ((p as any).usedTimes < 1e6) (p as any).usedTimes += 1e6; }
  applyQuality() { const q = this.E.q; Object.assign(this.W.view, { near: q.near, mid: q.mid, far: q.far }); this.T.max = Math.round(280 * q.traffic); this.C.max = Math.round(270 * q.crowd); this.C.density = q.crowd; /* people posed one by one cost processor time */ this.C.puppets = q.name === 'Phone' ? 12 : 34; if (this.V.grass) this.V.grass.density = q.grass; this.V.reach(...q.trees); this.W.fine = q.fine; this.W.lite = q.tex < 512; this.W.casting(q.cascades > 2); this.player.lod = q.name === 'Phone' ? 1 : 0; }
  // ---------------------------------------------------------------- moving about
  /** jump to a place; the world streams in before control returns */
  async teleport(x: number, z: number, yaw = 0, y?: number) { this.loading = true; const gy = y ?? this.g.terrain(x, z) + .3; if (this.drive) this.exit(true); this.player.place(x, gy, z, yaw); this.rig.yaw = yaw + Math.PI; this.rig.pitch = -.1; this.rig.snap = true; this.focus.set(x, gy, z); this.T.reset(); this.C.reset(); this.E.cascadeDirty = true; const t0 = performance.now(); await new Promise<void>(r => { const w = () => { this.marks.update(x, z); if ((this.W.settled(150) && this.marks.settled(x, z)) || performance.now() - t0 > 20000) r(); else setTimeout(w, 40); }; setTimeout(w, 60); }); if (y === undefined && this.phys.water(x, z) > -9e3) { [x, z] = this.phys.spot(x, z); } const R = this.phys.resolve(x, gy, z, .4, 1.7, .5, false); this.player.place(R.x, gy, R.z, yaw); this.player.settle(y === undefined ? 3 : 1.2); this.T.reset(); this.C.reset(); this.rig.snap = true; this.loading = false; this.bus.emit('arrive'); }
  enter(p: Parked) { if (this.drive || this.player.mode !== 'foot') return; this.drive = new Drive(p, this.F, this.phys, this.T); this.drive.fronts = (x, z) => { const l: any[] = []; for (const s of this.C.shopsNear(x, z, 12)) if (Math.abs(s.y - this.drive!.y) < 2) l.push({ x: s.wx, z: s.wz, nx: Math.sin(s.yaw), nz: Math.cos(s.yaw), w: s.w }); return l; }; p.gone = true; this.player.mode = 'drive'; this.player.crouch = false; const s = SPECS[p.kind].seats[0]; if (s) this.player.pup.play(s.clip, { fade: .2, loop: true }); this.rig.pitch = -.14; this.bus.emit('enter', p); }
  exit(force = false) { const d = this.drive; if (!d || (!force && Math.abs(d.v) > 3.2)) return false; const p = d.toParked(); if (![...this.T.loose].includes(p)) this.T.loose.push(p); if (this.T.loose.length > 60) this.T.loose.splice(0, this.T.loose.findIndex(q => !q.owned) + 1 || 1); this.drive = null; const dx = Math.sin(d.yaw), dz = Math.cos(d.yaw); let best: [number, number] = [d.x, d.z], bd = 1e9; for (const s of [-1, 1]) for (const l of [.4, -.8, 1.5]) { const w = s * (d.m.w / 2 + .5), x = d.x + dz * w + dx * l, z = d.z - dx * w + dz * l, R = this.phys.resolve(x, d.y, z, .3, 1.6, .5, true), q = Math.hypot(R.x - x, R.z - z) + (s > 0 ? .1 : 0) + Math.abs(l - .4) * .1; if (q < bd) { bd = q; best = [R.x, R.z]; } } this.player.place(best[0], d.y + .2, best[1], d.yaw - Math.PI / 2); this.player.settle(1); this.rig.snap = false; this.bus.emit('exit', p); return true; }
  /** closest car, bike or rickshaw that can be driven off */
  vehicleNear() { return this.T.closest(this.player.x, this.player.z, 1.9)?.p ?? null; }
  // ---------------------------------------------------------------- frame
  start() { const loop = () => { requestAnimationFrame(loop); this.step(); }; this.last = performance.now(); requestAnimationFrame(loop); }
  step() {
    const now = performance.now(), raw = (now - this.last) / 1000; this.last = now; const dt = Math.min(.066, raw); this.dt = dt; this.fps = damp(this.fps, 1 / Math.max(raw, .002), 1.5, dt); this.frames++; const run = this.mode !== 'pause' && !this.frozen, s = run ? dt : 0; this.time += s; U.uTime.value += s; const t0 = performance.now();
    if (run && this.mode !== 'debug') { this.hour += (s * this.timeScale) / 3600; if (this.hour >= 24) { this.hour -= 24; this.day++; this.bus.emit('day', this.day); } } this.weatherStep(s); this.input.poll(dt);
    const pl = this.player, rig = this.rig, I = this.input, cam = this.E.cam; this.script?.(s); let vx = 0, vz = 0;
    if (this.mode === 'play' && !this.loading) this.control(s);
    if (this.mode === 'debug') { const d = this.dbg, k = (I.down.has('ShiftLeft') ? 160 : 25) * dt, f = [-Math.sin(this.fly.yaw), -Math.cos(this.fly.yaw)]; const a = (c: string) => (I.down.has(c) ? 1 : 0), m = a('KeyW') - a('KeyS'), r = a('KeyD') - a('KeyA'); d.x += (f[0] * m - f[1] * r) * k; d.z += (f[1] * m + f[0] * r) * k; d.y += (a('KeyE') - a('KeyQ')) * k; cam.position.set(d.x, d.y, d.z); cam.rotation.set(this.fly.pitch, this.fly.yaw, 0); this.focus.copy(cam.position); }
    else if (this.mode === 'play' || (this.mode === 'pause' && this.ready)) { const D = this.drive; if (D) { pl.x = D.x; pl.y = D.y; pl.z = D.z; pl.yaw = D.yaw; vx = D.obst.vx; vz = D.obst.vz; } else { vx = pl.vx; vz = pl.vz; } this.focus.set(pl.x, pl.y, pl.z); }
    for (const q of this.systems) if (s || !run) q.update?.(s, this);
    const F = this.focus; if (s) { const X = this.T.ext; X.length = 0; for (const o of this.C.ext) X.push(o); if (this.drive) X.push(this.drive.obst); else if (this.mode === 'play') { const o = this.obst; o.x = pl.x; o.z = pl.z; o.vx = pl.vx; o.vz = pl.vz; o.hx = Math.sin(pl.yaw); o.hz = Math.cos(pl.yaw); X.push(o); } this.T.hour = this.C.hour = this.hour; this.T.night = U.uNight.value; this.C.rain = this.E.sky.w.rain; this.C.threats.length = 0; if (this.drive && Math.abs(this.drive.v) > 3) { const d = this.drive; this.C.threats.push({ x: d.x, z: d.z, r: d.m.w / 2, vx: d.obst.vx, vz: d.obst.vz }); } const c = this.frames > 3 ? this.cull : null; this.T.update(s, F.x, F.z, c); this.C.dt = s; this.C.update(s, F.x, this.mode === 'play' ? pl.y : this.stage ? this.stage[1] : F.y - 40, F.z, pl.speed, c); }
    if (this.facing !== null && pl.mode === 'foot') pl.yaw = dampAngle(pl.yaw, this.facing, 7, s); else if (rig.first && !this.drive && pl.mode === 'foot' && pl.speed < .4 && this.mode === 'play') pl.yaw = dampAngle(pl.yaw, rig.yaw + Math.PI, 12, s); if (this.mode === 'play') { if (!this.drive) pl.update(s, { x: this.mv[0], y: this.mv[1], sprint: this.mv[2] > 0, jump: this.mv[3] > 0, crouch: this.crouch }, rig.yaw); else pl.pup.update(s, 0); } else if (this.hero) pl.update(s, { x: this.mv[0], y: this.mv[1], sprint: false, jump: false, crouch: false }, rig.yaw);
    this.camera(dt); if (this.mode === 'menu' || this.mode === 'intro') { if (this.stage) this.focus.set(...this.stage); else this.focus.copy(cam.position); }
    this.W.setPixel((2 * Math.tan((cam.fov * Math.PI) / 360)) / this.E.post.h); this.W.update(F.x, this.mode === 'play' || this.mode === 'pause' ? F.y : cam.position.y, F.z, vx, vz); this.marks.update(F.x, F.z); this.V.update(cam.position.x, cam.position.y, cam.position.z); this.E.sky.update(this.hour, this.g.terrain(cam.position.x, cam.position.z)); this.ms.sim = damp(this.ms.sim, performance.now() - t0, 2, dt); this.draw(); I.flush();
  }
  /** a full-screen page covers the world, so there is no need to draw it */ veiled = false; mv = [0, 0, 0, 0]; crouch = false; busy = false; facing: number | null = null; grab?: () => void; private camera(dt: number) {
    if (this.mode !== 'play' && !(this.mode === 'pause' && this.ready)) return; const pl = this.player, D = this.drive, I = this.input; if (this.mode === 'play' && I.enabled) this.rig.look(I.mx, I.my, I.sens, I.invert); let eye: number[] | undefined; if (this.rig.first) { if (D) { if (D.shut) { const v = this.cabin(D).see(this.eyeV); eye = [v.x, v.y, v.z]; } else { const q = this.root(D); eye = pl.pup.joint(5, q[0], q[1], q[2], D.yaw, [0, 0, 0], 0, .1, .1); } } else { eye = pl.pup.joint(5, pl.x, pl.vis, pl.z, pl.yaw, [0, 0, 0], 0, .1, .13); } }
    pl.hidden = this.rig.first; this.rig.update(dt, { x: pl.x, y: D ? D.y : pl.vis, z: pl.z, head: pl.head, speed: D ? Math.abs(D.v) : pl.speed, yaw: pl.yaw, drive: D ? { l: D.m.l, h: D.m.h } : null, crouch: pl.crouch ? 1 : 0, sprint: pl.sprinting, zoom: I.enabled ? I.wheel : 0, behind: I.is('look'), eye });
  }
  /** turn key presses into movement; menus set input.enabled = false */
  private control(dt: number) {
    const I = this.input, pl = this.player; const [x, y] = this.busy ? [0, 0] : I.axis(); if (I.was('walk')) pl.run = !pl.run; if (I.was('crouch') && !this.drive) this.crouch = !this.crouch; if (I.was('camera')) this.rig.first = !this.rig.first; const sp = I.is('sprint'); if (sp && y > 0) this.crouch = false; this.mv[0] = x; this.mv[1] = y; this.mv[2] = sp ? 1 : 0; this.mv[3] = I.was('jump') && !this.busy ? 1 : 0; if (this.mv[3]) this.crouch = false;
    if (this.drive) { const d = this.drive; if (I.was('lights')) { d.lights = !d.lights; d.auto = false; } else if (d.auto) d.lights = this.E.sky.night > .2; d.horn = I.is('horn'); d.update(dt, y, x, I.is('handbrake')); if (d.crash > 3) { this.rig.shake = Math.min(.16, d.crash * .012); this.bus.emit('crash', d.crash); this.C.scare(d.x, d.z, 7); } }
    void clamp;
  }
  private weatherStep(dt: number) { const w = this.E.sky.w, t = WEATHER[this.weather] ?? WEATHER.sunny; for (const k of ['cloud', 'dens', 'haze', 'rain', 'dust', 'fog', 'dim', 'wind'] as const) (w as any)[k] = this.wt ? damp((w as any)[k], (t as any)[k], .12, dt) : (t as any)[k]; if (!this.wt) this.wetNow = true; this.wt = 1; this.rain.update(dt); if (this.wetNow) { this.wetNow = false; this.rain.soak(); } }
  rain!: Rain; private wetNow = false;
  setWeather(w: string, now = false) { this.weather = w; if (now) this.wt = 0; }
  private cab: Cabin | null = null; private eyeV = new THREE.Vector3();
  /** the cabin around the driver, made when it is first looked at */
  private cabin(D: Drive): Cabin { const k = D.p.kind + D.p.paint; if (this.cab?.key !== k) { this.cab?.dispose(); this.cab = new Cabin(D.spec, D.m, D.p.paint); this.E.scene.add(this.cab.group); } const f = Math.abs(D.v) / D.spec.vmax, N = [0, .15, .3, .5, .74, 1.3]; let g = 0; while (g < 4 && f > N[g + 1]) g++; this.cab.update(D.x, D.y, D.z, D.yaw, D.pitch, D.roll, D.steer, D.v, Math.min(.96, .1 + .1 * Math.max(0, D.thr) + .72 * (f - N[g] * .55) / (N[g + 1] - N[g] * .55))); return this.cab; }
  /** where the body sits, so that the hips rest on the seat */
  private root(D: Drive): [number, number, number] { const s = D.spec.seats[0] ?? { x: -.36, y: .5, z: .1 }, pl = this.player, c = Math.cos(D.yaw), n = Math.sin(D.yaw), sx = s.x + (D.two ? Math.sin(D.roll) * -s.y : 0); return [D.x + sx * c + s.z * n, D.y + s.y - pl.pup.p[1] * pl.pup.body.hip - Math.sin(D.pitch) * s.z, D.z - sx * n + s.z * c]; }
  private inCabin(D: Drive) { const cab = this.cabin(D), pl = this.player, s = D.spec.seats[0] ?? { x: -.4, y: .62, z: .5 }, y0 = s.y - pl.pup.p[1] * pl.pup.body.hip, q = this.root(D); pl.pup.write(pl.row); for (const k of [1, -1]) { const g = cab.grip(k, D.steer); pl.pup.reach(k, [g[0] - s.x, g[1] - y0, g[2] - s.z]); } pl.pup.write(pl.row); this.P.put(pl.arms, 0, q[0], q[1], q[2], D.yaw, pl.row, pl.row, 0, 1, pl.dye); }
  private see = (x: number, y: number, z: number, r: number) => this.cull.see(x, y, z, r);
  private draw() {
    if (this.veiled) return;
    const cam = this.E.cam, P = this.P, F = this.F, pl = this.player, t0 = performance.now(); cam.updateMatrixWorld(); this.cull.set(cam); this.W.detail(cam.position); this.V.draw(this.see); P.begin(cam.position.x, cam.position.z); F.begin(cam.position.x, cam.position.z); this.props.begin(cam.position.x, cam.position.z); this.lights.begin(this.focus.x + (cam.position.x - this.focus.x) * .5, this.focus.z + (cam.position.z - this.focus.z) * .5, this.g.terrain(this.focus.x, this.focus.z)); this.field.draw(this.cull, this.E.q.props); this.marks.draw(this.focus.x, this.focus.z); this.T.draw(this.cull, U.uTime.value, this.E.q.close); this.C.framed = !!this.rig.shot && !this.rig.first; this.C.ownEyes = this.rig.first; this.C.draw(this.cull, this.E.q.close);
    if (this.mode === 'play' || (this.mode === 'pause' && this.ready) || this.hero) { const D = this.drive; if (this.cab) this.cab.group.visible = !!D && D.shut && this.rig.first; if (D) { if (D.shut && this.rig.first) this.inCabin(D); else F.put(D.p.kind, 0, D.x, D.y, D.z, D.yaw, D.pitch, D.roll, D.spin, D.steer, D.p.paint, D.flags, D.p.dirt); if (D.flags & 3) this.T.lit(D.x, D.y, D.z, D.yaw, D.m, D.flags, 5, D.spec.cls); const s = D.spec.seats[0], fp = this.rig.first; if (s && !(fp && D.shut)) { pl.pup.write(pl.row); const q = this.root(D); P.put(fp ? pl.own : D.shut ? pl.inside : pl.look, 0, q[0], q[1], q[2], D.yaw, pl.row, pl.row, 0, 1, pl.dye); } } else pl.draw(); }
    for (const q of this.systems) q.draw?.(this); P.end(); F.end(); this.props.end(); for (const q of this.systems) q.late?.(this); this.lights.render(this.E.r, (2 * Math.tan((cam.fov * Math.PI) / 360)) / this.E.post.h); this.rain.survey(this.dt); this.E.render(); if (this.grab) { const f = this.grab; this.grab = undefined; f(); } this.ms.draw = damp(this.ms.draw, performance.now() - t0, 2, this.dt);
  }
  // ---------------------------------------------------------------- test helpers
  setView(x: number, y: number, z: number, yw: number, pt: number, t?: number, w?: string) { this.mode = 'debug'; this.dbg = { x, y: this.g.terrain(x, z) + y, z }; this.fly.yaw = (yw * Math.PI) / 180; this.fly.pitch = (pt * Math.PI) / 180; if (t !== undefined) this.hour = t; if (w) this.setWeather(w, true); this.E.cascadeDirty = true; this.T.reset(); this.C.reset(); this.frames = 0; }
  snap(x: number, y: number, z: number, cls: number, pt: number, t?: number, w?: string, side = 0, flip = 0) { const g = this.g, q = g.nearest(x, z, 400, e => g.cls[e] <= cls && g.len[e] > 40 && !(g.flags[e] & 12)), o = { x: 0, z: 0, dx: 0, dz: 0, h: 0 }; g.at(q.e, Math.min(Math.max(q.s, 6), g.len[q.e] - 6), o); const f = flip ? -1 : 1; this.setView(o.x + o.dz * side, y + o.h, o.z - o.dx * side, (Math.atan2(-o.dx * f, -o.dz * f) * 180) / Math.PI, pt, t, w); }
}

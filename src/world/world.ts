// Streams Lahore around the player: 1 km chunks to the horizon, 256 m tiles with full architecture close by.
import * as THREE from 'three';
import { CHUNK, Graph, NX, NZ, TILE, X0, Z0 } from './geo';
import type { MeshData, Tris } from './mesher';
import type { TileMsg } from '../workers/tile';
import type { ChunkMsg } from '../workers/chunkmesh';
import { masonryMaterial } from '../render/masonry';
import { baseMaterial, farMaterial, groundMaterial, roadMaterial, unitBox, waterMaterial, wireGeometry, wireMaterial } from '../render/surfaces';
import type { Tex } from '../render/textures';
import { Bus, clamp } from '../core/util';
import { TOUCH } from '../core/device';
import { keep, PART } from './split';

export interface Tile { key: number; tx: number; tz: number; cx: number; cz: number; lod: number; group: THREE.Group; data: TileMsg; col: Tris | null }
export interface Chunk { key: number; msg: ChunkMsg; group: THREE.Group; far: THREE.InstancedBufferGeometry | null; roadT: THREE.BufferAttribute | null; mask: Uint8Array; N: number; mat: THREE.Material; tex: THREE.Texture }
const TW = NX * 4, TH = NZ * 4;
type Job = { t: 'tile' | 'chunk'; key: number; lod: number; pri: number };

/** a piece of a static mesh: where it is, and how much of it to draw */
interface Part { g: THREE.BufferGeometry; P: Float32Array; p: number; x: number; y: number; z: number; r: number }
export class World {
  scene = new THREE.Group(); tiles = new Map<number, Tile>(); chunks = new Map<number, Chunk>(); bus = new Bus(); view = { near: 235, mid: 950, far: 5200 }; stats = { jobs: 0, tileMs: 0, chunkMs: 0 };
  private workers: { w: Worker; busy: number }[] = []; private pending = new Map<string, number>(); private ready: (() => void)[] = []; private m: { near: THREE.Material; mid: THREE.Material; road: THREE.Material; roadFar: THREE.Material; far: THREE.Material; water: THREE.Material; wire: THREE.ShaderMaterial }; private box = unitBox(); focus = new THREE.Vector3(); private id = 0;
  constructor(public g: Graph, private tex: Tex, private sat: THREE.Texture, art: { sign: THREE.Texture; ad: THREE.Texture; shop: THREE.Texture; orn: THREE.Texture }, n = TOUCH ? 2 : Math.min(4, Math.max(2, (navigator.hardwareConcurrency || 4) - 4))) {
    this.m = { near: masonryMaterial(tex, art, { lod: 0 }), mid: masonryMaterial(tex, art, { lod: 1 }), road: roadMaterial(tex), roadFar: roadMaterial(tex, true), far: farMaterial(), water: waterMaterial(), wire: wireMaterial() };
    for (let i = 0; i < n; i++) { const w = new Worker(new URL('../workers/world.worker.ts', import.meta.url), { type: 'module', name: document.baseURI }); const o = { w, busy: 0 }; w.onmessage = e => this.recv(o, e.data); w.onerror = e => console.error('worker', e.message, e.filename, e.lineno); this.workers.push(o); }
    // whole-region terrain under everything
    const st = TOUCH ? 256 : 128, W = Math.ceil(26000 / st), H = Math.ceil(24000 / st), g0 = new THREE.PlaneGeometry(W * st, H * st, W, H); g0.rotateX(-Math.PI / 2); const p = g0.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setY(i, g.terrain(p.getX(i), p.getZ(i)) - 11); g0.computeVertexNormals(); const base = new THREE.Mesh(g0, baseMaterial(sat)); base.renderOrder = 10; base.name = 'base'; this.scene.add(base);
  }
  get material() { return this.m; }
  setPixel(p: number) { this.m.wire.uniforms.uPix.value = this.pix = p; }
  /** ground elevation of the bare terrain */
  terrain(x: number, z: number) { return this.g.terrain(x, z); }
  tileAt(x: number, z: number) { return this.tiles.get(Math.floor((z - Z0) / TILE) * TW + Math.floor((x - X0) / TILE)); }
  chunkAt(x: number, z: number) { return this.chunks.get(Math.floor((z - Z0) / CHUNK) * NX + Math.floor((x - X0) / CHUNK)); }
  private wc = new Map<number, number>(); /** what the last waterAt found: 0 lake or canal, 1 garden pond, 2 drain */ wk = 0;
  /** height of the water surface here, or -1e9 on dry land */
  waterAt(x: number, z: number): number {
    const k = Math.round((x - X0) * 2) * 65536 + Math.round((z - Z0) * 2), o = this.wc.get(k); if (o !== undefined) { if (o < -9e3) return o; this.wk = Math.floor((o + 5e4) / 1e5); return o - this.wk * 1e5; } const c = this.chunkAt(x, z); if (!c) return -1e9; const { pos: p, idx: q, kind } = c.msg.water, a = x - c.msg.ox, b = z - c.msg.oz; let y = -1e9; for (let i = 0; i < q.length; i += 3) { const u = q[i] * 3, v = q[i + 1] * 3, w = q[i + 2] * 3, ax = p[u], az = p[u + 2], bx = p[v] - ax, bz = p[v + 2] - az, cx = p[w] - ax, cz = p[w + 2] - az, d = bx * cz - cx * bz; if (Math.abs(d) < 1e-9) continue; const s = ((a - ax) * cz - cx * (b - az)) / d, t = (bx * (b - az) - (a - ax) * bz) / d; if (s >= -.002 && t >= -.002 && s + t <= 1.002) { y = p[u + 1] + s * (p[v + 1] - p[u + 1]) + t * (p[w + 1] - p[u + 1]); this.wk = kind[q[i]]; break; } } if (this.wc.size > 9000) this.wc.clear(); this.wc.set(k, y < -9e3 ? y : y + this.wk * 1e5); return y;
  }
  /** land-use weights at a point: lawn, paved, soil, hole distance (m) */
  maskAt(x: number, z: number, o: number[] = [0, 0, 0, 9]) { const c = this.chunkAt(x, z); if (!c) { o[0] = o[1] = o[2] = 0; o[3] = 9; return o; } const N = c.N, u = clamp(Math.floor(((x - c.msg.ox) / CHUNK + .5) * N), 0, N - 1), v = clamp(Math.floor(((z - c.msg.oz) / CHUNK + .5) * N), 0, N - 1), i = (v * N + u) * 4, m = c.mask; o[0] = m[i] / 255; o[1] = m[i + 1] / 255; o[2] = m[i + 2] / 255; o[3] = (m[i + 3] - 128) / 15; return o; }
  private dist(x: number, z: number, x0: number, z0: number, s: number) { const dx = Math.max(x0 - x, 0, x - x0 - s), dz = Math.max(z0 - z, 0, z - z0 - s); return Math.hypot(dx, dz); }
  /** true when everything needed close to the focus point has arrived */
  settled(r = 200) { const f = this.focus; for (let j = Math.floor((f.z - r - Z0) / TILE); j <= Math.floor((f.z + r - Z0) / TILE); j++) for (let i = Math.floor((f.x - r - X0) / TILE); i <= Math.floor((f.x + r - X0) / TILE); i++) { if (i < 0 || j < 0 || i >= TW || j >= TH) continue; const t = this.tiles.get(j * TW + i); if (!t) return false; if (t.lod !== 0 && this.dist(f.x, f.z, X0 + i * TILE, Z0 + j * TILE, TILE) < Math.min(r, this.view.near * .8)) return false; } return !!this.chunkAt(f.x, f.z); }
  idle() { return this.pending.size === 0; }
  /** true when nothing at all is missing for the present viewpoint, however high up it is */
  get quiet() { return this.stats.jobs === 0 && this.pending.size === 0 && this.queue.length === 0; }

  update(x: number, y: number, z: number, vx = 0, vz = 0) {
    this.focus.set(x, y, z); const px = x + vx * 1.5, pz = z + vz * 1.5, V = this.view, jobs: Job[] = [], high = clamp((y - this.g.terrain(x, z)) / 400, 0, 1), mid = V.mid * (1 + high * .5);
    const wantT = new Set<number>(), ti = Math.floor((px - X0) / TILE), tj = Math.floor((pz - Z0) / TILE), R = Math.ceil(mid / TILE) + 1; for (let j = tj - R; j <= tj + R; j++) for (let i = ti - R; i <= ti + R; i++) { if (i < 0 || j < 0 || i >= TW || j >= TH) continue; const d = this.dist(px, pz, X0 + i * TILE, Z0 + j * TILE, TILE); if (d > mid) continue; const k = j * TW + i; wantT.add(k); const cur = this.tiles.get(k), l = d < V.near * (1 - high * .7) || (cur?.lod === 0 && d < V.near + 45) ? 0 : 1; if (!cur || cur.lod !== l || (!l && cur.data.lite !== this.lite)) jobs.push({ t: 'tile', key: k, lod: l, pri: d + (l ? 60 : 0) + (cur ? 25 : 0) }); }
    const wantC = new Set<number>(), ci = Math.floor((px - X0) / CHUNK), cj = Math.floor((pz - Z0) / CHUNK), Q = Math.ceil(V.far / CHUNK) + 1; for (let j = cj - Q; j <= cj + Q; j++) for (let i = ci - Q; i <= ci + Q; i++) { if (i < 0 || j < 0 || i >= NX || j >= NZ) continue; const d = this.dist(px, pz, X0 + i * CHUNK, Z0 + j * CHUNK, CHUNK); if (d > V.far) continue; const k = j * NX + i, c = this.chunks.get(k), n = d < 420 ? 1024 : 256; wantC.add(k); if (!c || (c.N < n) || (c.N > n && d > 900)) jobs.push({ t: 'chunk', key: k, lod: n, pri: d < 1 ? -500 : d * .32 + (c ? 40 : 0) }); }
    for (const [k, t] of this.tiles) if (!wantT.has(k) && this.dist(px, pz, X0 + t.tx * TILE, Z0 + t.tz * TILE, TILE) > mid + 120) this.dropTile(k); for (const [k, c] of this.chunks) if (!wantC.has(k) && this.dist(px, pz, c.msg.ox - 512, c.msg.oz - 512, CHUNK) > V.far + 300) this.dropChunk(k);
    jobs.sort((a, b) => a.pri - b.pri); for (const j of jobs) { const w = this.workers.reduce((a, b) => (b.busy < a.busy ? b : a)); if (w.busy >= 2) break; const id = j.t + j.key; if (this.pending.has(id)) continue; this.pending.set(id, j.lod); w.busy++; this.id++; if (j.t === 'tile') w.w.postMessage({ t: 'tile', id, tx: j.key % TW, tz: Math.floor(j.key / TW), lod: j.lod, lite: this.lite }); else w.w.postMessage({ t: 'chunk', id, cx: j.key % NX, cz: Math.floor(j.key / NX), N: j.lod, step: j.lod > 512 ? 16 : 64 }); }
    this.stats.jobs = jobs.length; this.flush();
  }
  onMark?: (m: any) => void;
  /** ask a worker for a landmark; false when all are busy */
  askMark(P: any, lod: number, d: number) { const w = this.workers.reduce((a, b) => (b.busy < a.busy ? b : a)); if (w.busy >= (d < 700 ? 3 : 1)) return false; const id = 'mark' + P.id; if (this.pending.has(id)) return false; this.pending.set(id, lod); w.busy++; w.w.postMessage({ t: 'mark', id, P, lod }); return true; }
  private queue: { t: string; r: any }[] = [];
  private recv(o: { busy: number }, m: any) { if (m.t === 'ready') return; o.busy--; this.pending.delete(m.id); if (m.t === 'fail') { console.error('world job failed', m.id, m.err); return; } if (m.t === 'mark') { if (m.r) this.queue.push(m); return; } if (m.t === 'tile') this.stats.tileMs = m.ms; else this.stats.chunkMs = m.ms; if (m.r) this.queue.push(m); }
  private flush() { const t0 = performance.now(); while (this.queue.length && performance.now() - t0 < 5) { const m = this.queue.shift()!; m.t === 'tile' ? this.addTile(m.r) : m.t === 'mark' ? this.onMark?.(m.r) : this.addChunk(m.r); } }
  masonryGeo(d: MeshData, r: number, y: number) { const g = new THREE.BufferGeometry(), A = (n: string, a: any, s: number, norm = false) => { const b = new THREE.BufferAttribute(a, s, norm); b.onUpload(function (this: any) { this.array = null; }); g.setAttribute(n, b); }; A('position', d.pos, 3); A('normal', d.nor, 4, true); A('aUv', d.uv, 2); A('aM', d.m, 4); A('aN', d.n, 4); A('aC', d.c, 4, true); const ix = new THREE.BufferAttribute(d.idx, 1); (ix as any).count = d.idx.length; g.setIndex(ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, y, 0), r); g.boundingBox = new THREE.Box3(new THREE.Vector3(-r, y - r, -r), new THREE.Vector3(r, y + r, r)); return g; }
  /** a static mesh in parts that share their vertices, each drawn only as finely as its distance deserves */
  masonry(G: THREE.Object3D, d: MeshData, m: THREE.Material, x: number, z: number, cast = true) {
    const whole = this.masonryGeo(d, 1, 0), P = d.parts!, L: Part[] = []; for (let p = 0; p < P.length; p += PART) { const g = new THREE.BufferGeometry(); for (const k in whole.attributes) g.setAttribute(k, whole.attributes[k]); g.setIndex(whole.index); const c = p + PART - 4; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(P[c], P[c + 1], P[c + 2]), P[c + 3]); g.drawRange.start = P[p]; g.drawRange.count = P[c - 1]; const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; G.add(o); L.push({ g, P, p, x: x + P[c], y: P[c + 1], z: z + P[c + 2], r: P[c + 3] }); } this.parts.set(G, L);
  }
  private cast = true;
  /** the short shadows of the light levels end before the simpler blocks begin */
  casting(on: boolean) { this.cast = on; for (const t of this.tiles.values()) if (t.lod) for (const o of t.group.children) if ((o as THREE.Mesh).material === this.m.mid) o.castShadow = on; }
  private parts = new Map<THREE.Object3D, Part[]>(); /** what may be left out, in pixels */ fine = .5; /** houses from fewer pieces */ lite = false; private pix = .001;
  /** leave out what would be thinner than a pixel from here */
  detail(cam: THREE.Vector3) { const k = this.pix * this.fine; for (const L of this.parts.values()) for (const q of L) { const n = keep(q.P, q.p, Math.max(0, Math.hypot(q.x - cam.x, q.y - cam.y, q.z - cam.z) - q.r) * k); if (n !== q.g.drawRange.count) q.g.drawRange.count = n; } }
  private roadGeo(d: any, r: number, y: number, far = false) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3)); g.setAttribute('aUv', new THREE.BufferAttribute(d.uv, 2)); g.setAttribute('aE', new THREE.BufferAttribute(d.a, 2)); g.setAttribute('aM', new THREE.BufferAttribute(d.m, 4)); const n = new Int8Array(d.pos.length / 3 * 4); for (let i = 1; i < n.length; i += 4) n[i] = 127; g.setAttribute('normal', new THREE.BufferAttribute(n, 4, true)); if (far) g.setAttribute('aT', new THREE.BufferAttribute(d.t, 4)); g.setIndex(new THREE.BufferAttribute(d.idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, y, 0), r); return g; }
  private addTile(d: TileMsg) {
    const k = d.tz * TW + d.tx, old = this.tiles.get(k), y = this.g.terrain(d.cx, d.cz), G = new THREE.Group(); G.position.set(d.cx, 0, d.cz); const add = (g: THREE.BufferGeometry, m: THREE.Material, cast: boolean) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; G.add(o); return o; };
    if (d.mesh.idx.length) this.masonry(G, d.mesh, d.lod ? this.m.mid : this.m.near, d.cx, d.cz, !d.lod || this.cast); if (d.road.idx.length) add(this.roadGeo(d.road, 200, y), this.m.road, false).renderOrder = 1; if (d.wires.length) { const w = add(wireGeometry(d.wires), this.m.wire, false); w.renderOrder = 60; w.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, y + 6, 0), 200); w.receiveShadow = false; }
    G.updateMatrixWorld(true); G.traverse(o => { o.matrixAutoUpdate = false; }); if (old) this.dispose(old.group); const t: Tile = { key: k, tx: d.tx, tz: d.tz, cx: d.cx, cz: d.cz, lod: d.lod, group: G, data: d, col: d.col }; (d as any).mesh = null; (d as any).road = null; (d as any).wires = null; this.scene.add(G); this.tiles.set(k, t); this.hide(k, true); if (old) this.bus.emit('tile-', old); this.bus.emit('tile+', t);
  }
  dispose(g: THREE.Object3D) { this.parts.delete(g); g.parent?.remove(g); g.traverse(o => { const m = o as THREE.Mesh; if (m.geometry && m.geometry !== this.box) m.geometry.dispose(); }); }
  private dropTile(k: number) { const t = this.tiles.get(k); if (!t) return; this.dispose(t.group); this.tiles.delete(k); this.hide(k, false); this.bus.emit('tile-', t); }
  private hide(tk: number, on: boolean) { const tx = tk % TW, tz = Math.floor(tk / TW), c = this.chunks.get((tz >> 2) * NX + (tx >> 2)); if (!c) return; this.hideIn(c, (tz & 3) * 4 + (tx & 3), on); }
  private hideIn(c: Chunk, q: number, on: boolean) { const o = c.msg.far.o; if (c.far) { const h = c.far.attributes.iH as THREE.InstancedBufferAttribute; (h.array as Uint8Array).fill(on ? 1 : 0, o[q], o[q + 1]); h.needsUpdate = true; } if (c.roadT) { const a = c.roadT.array as Uint8Array; for (let i = 0; i < a.length; i += 4) if (a[i] === q) a[i + 1] = on ? 1 : 0; c.roadT.needsUpdate = true; } }
  private addChunk(d: ChunkMsg) {
    const k = d.cz * NX + d.cx, old = this.chunks.get(k), y = this.g.terrain(d.ox, d.oz), G = new THREE.Group(); G.position.set(d.ox, 0, d.oz); const N = d.N, mt = new THREE.DataTexture(d.mask, N, N); mt.minFilter = THREE.LinearFilter; mt.magFilter = THREE.LinearFilter; mt.needsUpdate = true; const gm = groundMaterial(this.tex, this.sat, mt, d.ox, d.oz, N);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(d.ground.pos, 3)); const nr = new Int8Array(d.ground.pos.length / 3 * 4); for (let i = 1; i < nr.length; i += 4) nr[i] = 127; g.setAttribute('normal', new THREE.BufferAttribute(nr, 4, true)); g.setIndex(new THREE.BufferAttribute(d.ground.idx, 1)); g.computeBoundingSphere(); const gr = new THREE.Mesh(g, gm); gr.receiveShadow = true; gr.renderOrder = 5; G.add(gr);
    let far: THREE.InstancedBufferGeometry | null = null; const n = d.far.p.length / 4; if (n) { far = new THREE.InstancedBufferGeometry(); far.setAttribute('position', this.box.attributes.position); far.setAttribute('normal', this.box.attributes.normal); far.setIndex(this.box.index); far.instanceCount = n; far.setAttribute('iP', new THREE.InstancedBufferAttribute(d.far.p, 4)); far.setAttribute('iS', new THREE.InstancedBufferAttribute(d.far.s, 4)); far.setAttribute('iA', new THREE.InstancedBufferAttribute(new Uint8Array(d.far.c.length / 2), 4, true)); far.setAttribute('iB', new THREE.InstancedBufferAttribute(new Uint8Array(d.far.c.length / 2), 4, true)); const a = far.attributes.iA.array as Uint8Array, b = far.attributes.iB.array as Uint8Array, c = d.far.c; for (let i = 0; i < n; i++) for (let q = 0; q < 4; q++) { a[i * 4 + q] = c[i * 8 + q]; b[i * 4 + q] = c[i * 8 + 4 + q]; } far.setAttribute('iH', new THREE.InstancedBufferAttribute(new Uint8Array(n), 1)); far.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, y + 10, 0), 740); const m = new THREE.Mesh(far, this.m.far); m.receiveShadow = false; m.renderOrder = 2; G.add(m); }
    if (d.water.idx.length) { const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.BufferAttribute(d.water.pos, 3)); const q = new Int8Array(d.water.pos.length / 3 * 4); for (let i = 1; i < q.length; i += 4) q[i] = 127; w.setAttribute('normal', new THREE.BufferAttribute(q, 4, true)); w.setIndex(new THREE.BufferAttribute(d.water.idx, 1)); w.computeBoundingSphere(); const m = new THREE.Mesh(w, this.m.water); m.receiveShadow = true; m.renderOrder = 6; G.add(m); const b = new THREE.Mesh(this.masonryGeo(d.banks, 740, y), this.m.mid); b.receiveShadow = true; b.renderOrder = 4; G.add(b); }
    let rt: THREE.BufferAttribute | null = null; if (d.roads.idx.length) { const rg = this.roadGeo(d.roads, 760, y, true); rt = rg.attributes.aT as THREE.BufferAttribute; const m = new THREE.Mesh(rg, this.m.roadFar); m.receiveShadow = false; m.renderOrder = 3; G.add(m); }
    G.updateMatrixWorld(true); G.traverse(o => { o.matrixAutoUpdate = false; }); if (old) { this.dispose(old.group); old.tex.dispose(); old.mat.dispose(); } const c: Chunk = { key: k, msg: d, group: G, far, roadT: rt, mask: d.mask, N, mat: gm, tex: mt }; this.scene.add(G); this.chunks.set(k, c); for (let q = 0; q < 16; q++) if (this.tiles.has((d.cz * 4 + (q >> 2)) * TW + d.cx * 4 + (q & 3))) this.hideIn(c, q, true); this.bus.emit('chunk+', c);
  }
  private dropChunk(k: number) { const c = this.chunks.get(k); if (!c) return; this.dispose(c.group); c.tex.dispose(); c.mat.dispose(); this.chunks.delete(k); this.bus.emit('chunk-', c); }
}

// Streams the hand-modelled landmarks: light version from anywhere in view, full version with collision, people, vendors and lights when close.
import * as THREE from 'three';
import type { World } from './world';
import { inPoly } from './mesher';
import type { MarkAct, MarkArea, MarkMsg, Plan } from './marks/kit';
import { MARKS } from './marks/list';
import { Rails } from './rails';
import type { PropField } from './field';
import type { Lights } from '../render/lights';
import type { Crowd } from '../actors/crowd';
import type { Physics } from '../game/physics';
import { U } from '../render/globals';
import { get } from '../core/net';

interface Mark { P: Plan; lod: number; busy: number; near: number; mesh: THREE.Group | null; msg: MarkMsg | null; undo: (() => void)[] }
/** [hour, value, …] pairs (hours may run past 24) to one value per hour */
const perHour = (p: number[]) => Array.from({ length: 24 }, (_, i) => { const h = i < p[0] ? i + 24 : i; if (h >= p[p.length - 2]) return p[p.length - 1]; for (let j = 0; j < p.length - 2; j += 2) if (h <= p[j + 2]) { const t = (h - p[j]) / (p[j + 2] - p[j]); return Math.max(0, p[j + 1] + (p[j + 3] - p[j + 1]) * t); } return 0; });
const MALL = perHour([9.5, 0, 11, .5, 17, .9, 20, 1, 23, .7, 23.8, 0]), COL = [[1, .72, .4], [.9, .95, 1], [.35, 1, .5], [.45, .6, 1]], EVE: Record<string, number[]> = { night: perHour([11, .12, 17, .25, 19, 1, 23, 1, 25.5, .1, 27, 0]) };
export class Landmarks {
  marks = new Map<string, Mark>(); acts: MarkAct[] = []; loading = 0;
  constructor(private W: World, private D: PropField, private C: Crowd, private phys: Physics, private L: Lights) { W.onMark = m => this.arrive(m); }
  async load(url: string) { const d = await (await get(url)).json(); const flat = (r: any) => (typeof r[0] === 'number' ? r : r.flat()); for (const [id, v] of Object.entries<any>(d.plans)) if (MARKS[id]) this.marks.set(id, { P: { id, name: v.name, x: v.c[0], z: v.c[1], ang: v.ang, len: v.len, wid: v.wid, ring: flat(v.ring).map((q: number, i: number) => q - v.c[i & 1]) }, lod: -1, busy: -1, near: MARKS[id].near ?? 380, mesh: null, msg: null, undo: [] }); for (const [id, m] of Object.entries(MARKS)) if (m.at) this.marks.set(id, { P: { id, name: m.name ?? id, x: m.at[0], z: m.at[1], ang: 0, len: 0, wid: 0, ring: m.walls ? d.walls.filter((w: any) => { const p = flat(w.pts); return Math.hypot(p[0] - m.at![0], p[1] - m.at![1]) < 760; }).flatMap((w: any) => { const p = flat(w.pts); return [1e9, (/picture/i.test(w.name ?? '') ? 10 : 0) + (({ castle_wall: 1, city_wall: 2 } as any)[w.kind] ?? 3), p.length / 2, ...p.map((q: number, i: number) => q - m.at![i & 1])]; }) : m.street ? this.streets(m.at[0], m.at[1], m.street) : [] }, lod: -1, busy: -1, near: m.near ?? 380, mesh: null, msg: null, undo: [] });
    const R = (this.rails = await Rails.load()); for (const s of R.stations) { if (s.k !== 'orange' || s.under) continue; const a = R.nearest(s.x, s.z, 60, 1); if (a.t < 0 || a.h < 6) continue; const b = R.nearest(a.x, a.z, 9, 1, a.t), two = b.t >= 0 && b.d > 2.4, x = two ? (a.x + b.x) / 2 : a.x, z = two ? (a.z + b.z) / 2 : a.z, id = 'ol:' + s.en; this.marks.set(id, { P: { id, name: s.en, x, z, ang: Math.atan2(a.dx, a.dz), len: 0, wid: 0, ring: [two ? b.d : 0] }, lod: -1, busy: -1, near: 300, mesh: null, msg: null, undo: [] }); } }
  rails!: Rails;
  /** wide pedestrian lanes near a site, relative to it: [mark, half width dm, count, x, z, ...] */
  private streets(x: number, z: number, r: number) { const g = this.W.g, o: number[] = []; for (const e of g.near(x, z, r)) { if (g.cls[e] !== 8 || g.hw(e) < 1.5 || g.len[e] < 8) continue; const h = Math.floor((g.vo[e] + g.vo[e + 1]) / 2); if (Math.hypot(g.xy[2 * h] / 50 - x, g.xy[2 * h + 1] / 50 - z) > r) continue; o.push(1e9, g.hw(e) * 10, g.vo[e + 1] - g.vo[e]); for (let i = g.vo[e]; i < g.vo[e + 1]; i++) o.push(g.xy[2 * i] / 50 - x, g.xy[2 * i + 1] / 50 - z); } return o; }
  update(x: number, z: number) { let n = 0; for (const m of this.marks.values()) { const d = Math.hypot(m.P.x - x, m.P.z - z), want = d < m.near || (m.lod === 0 && d < m.near + 70) ? 0 : d < 9000 ? 1 : -1; if (m.busy >= 0) n++; if (want === m.lod || m.busy === want) continue; if (want < 0) { this.clear(m); continue; } if (this.W.askMark(m.P, want, d)) m.busy = want; } this.loading = n; }
  settled(x: number, z: number, r = 300) { for (const m of this.marks.values()) if (m.lod !== 0 && Math.hypot(m.P.x - x, m.P.z - z) < Math.min(r, m.near)) return false; return true; }
  private clear(m: Mark) { if (m.mesh) this.W.dispose(m.mesh); for (const f of m.undo) f(); m.undo = []; m.mesh = null; m.msg = null; m.lod = -1; }
  private arrive(q: MarkMsg) {
    const m = this.marks.get(q.id); if (!m) return; const old = m.mesh; for (const f of m.undo) f(); m.undo = []; const o = new THREE.Group(); o.position.set(q.x, 0, q.z); this.W.masonry(o, q.mesh, q.lod ? this.W.material.mid : this.W.material.near, q.x, q.z); o.updateMatrixWorld(true); o.traverse(c => { c.matrixAutoUpdate = false; }); o.name = 'mark:' + q.id; this.W.scene.add(o); if (old) this.W.dispose(old); m.mesh = o; m.msg = q; m.lod = q.lod; m.busy = -1; (q as any).mesh = null;
    if (q.lod) return; const { D, C, phys } = this; if (q.col) { const s = { x: q.x, z: q.z, r: q.r + 1, t: q.col }; phys.solids.push(s); m.undo.push(() => { const i = phys.solids.indexOf(s); if (i >= 0) phys.solids.splice(i, 1); }); }
    const it = q.props.map(p => D.place(p.id, p.x, p.y, p.z, p.yaw, p.s, p.tint)); m.undo.push(() => it.forEach(i => D.unplace(i)));
    const st = q.stalls.map((s, i) => D.stall(s.kind as any, s.x, s.y, s.z, s.yaw, i * 977 + Math.round(Math.abs(s.x)), -1)); D.stalls.push(...st); const sp: any[] = [...q.spots.map(s => ({ ...s })), ...st.flatMap(s => D.crew(s))]; C.extraSpots.push(...sp); m.undo.push(() => { D.stalls = D.stalls.filter(s => !st.includes(s)); C.extraSpots = C.extraSpots.filter(s => !sp.includes(s)); });
    const ar = q.areas.map((a: MarkArea) => C.area({ ...a, act: a.act as any, hours: a.hours === 'mall' ? MALL : a.hours ? EVE[a.hours] : undefined, ok: a.poly ? (x: number, z: number) => inPoly(a.poly!, x, z) : undefined } as any)); m.undo.push(() => { C.areas = C.areas.filter(a => !ar.includes(a)); }); if (q.shops.length) { const key = -5000 - [...this.marks.keys()].indexOf(q.id); C.addShops(key, q.id, q.shops as any, 1.1); m.undo.push(() => { C.spots.delete(key); C.shops.delete(key); }); } this.acts.push(...q.acts); m.undo.push(() => { this.acts = this.acts.filter(a => !q.acts.includes(a)); });
  }
  draw(x: number, z: number) { const n = U.uNight.value, A = U.uRoomA.value, B = U.uRoomB.value; let bd = 260; A.z = 0; for (const m of this.marks.values()) { const q = m.msg; if (!q || q.lod) continue; for (let i = 0; i < q.rooms.length; i += 8) { const R = q.rooms, d = Math.hypot(R[i] - x, R[i + 1] - z); if (d < bd) { bd = d; A.set(R[i], R[i + 1], R[i + 2], R[i + 3]); B.set(R[i + 4], R[i + 5], R[i + 6], R[i + 7]); const k = 1.75 / U.uExpose.value; U.uRoomC.value.setRGB(k, k * .94, k * .85); } } } if (n < .05) return; for (const m of this.marks.values()) { const q = m.msg; if (!q || Math.hypot(m.P.x - x, m.P.z - z) > q.r + 420) continue; for (let i = 0; i < q.pools.length; i += 6) { const p = q.pools; this.L.pool(p[i], p[i + 1], p[i + 2], p[i + 3], COL[p[i + 4]], p[i + 5] * n); } for (let i = 0; i < q.glows.length; i += 6) { const p = q.glows; this.L.spot(p[i], p[i + 1], p[i + 2], p[i + 3], COL[p[i + 4]], p[i + 5] * n, 1.5, 1); } } }
}

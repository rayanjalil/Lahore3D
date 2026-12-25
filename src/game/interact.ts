// Finds the one thing the player most likely means: a lift, a shopkeeper, a vendor, a passer-by, a vehicle or a seat.
import type { Npc, ShopRef } from '../actors/crowd';
import { SPECS } from '../traffic/specs';
import type { Parked } from '../traffic/traffic';
import type { Stall } from '../world/field';
import type { MarkAct } from '../world/marks/kit';
import { wrapPi } from '../core/util';
import type { Game } from './game';
import type { State } from './state';
export type Target = { label: string; sub?: string; ur?: string; score: number } & ({ kind: 'act'; act: MarkAct } | { kind: 'shop'; shop: ShopRef; npc: Npc | null; closed: boolean } | { kind: 'stall'; stall: Stall; npc: Npc | null } | { kind: 'own'; stall: Stall } | { kind: 'npc'; npc: Npc } | { kind: 'car'; car: Parked; cost: number } | { kind: 'seat'; seat: Seat } | { kind: 'out' } | { kind: 'stand' });
export interface Seat { x: number; y: number; z: number; yaw: number }
export const hireCost = (kind: string) => { const s = SPECS[kind]; return s.cls === 'cycle' ? 60 : s.cls === 'bike' ? 250 : s.cls === 'rickshaw' ? 400 : s.cls === 'cart' ? 300 : s.cls === 'bus' || s.cls === 'truck' ? 4500 : Math.max(600, Math.min(5000, Math.round(s.price * .0006 / 50) * 50)); };
const STALL_NAME: Record<string, [string, string]> = { fruit: ['Fruit cart', 'پھل'], clothes: ['Clothes cart', 'کپڑے'], mobile: ['Phone accessories', 'موبائل'], toys: ['Toy cart', 'کھلونے'], books: ['Bookstall', 'کتابیں'], shoes: ['Shoe cart', 'جوتے'], chai: ['Chai stall', 'چائے'], burger: ['Bun kebab cart', 'بن کباب'], grill: ['Tikka grill', 'تکہ کباب'], ice: ['Kulfi cart', 'قلفی'], balloons: ['Balloon seller', 'غبارے'], candy: ['Candyfloss seller', 'لچھا'] };
export const stallName = (k: string) => STALL_NAME[k] ?? [k, ''];
export class Interact {
  best: Target | null = null; private t = 0; keeperName: (id: string) => string = () => ''; shopName: (s: ShopRef) => [string, string] = () => ['Shop', ''];
  /** things that move or come and go: trains, friends, party guests */ extra: (() => Target | null)[] = [];
  constructor(private G: Game, private S: State) { }
  update(dt: number) { if ((this.t -= dt) > 0) return this.best; this.t = .1; return (this.best = this.find()); }
  /** the person standing behind a counter or cart */
  keeper(ref: ShopRef): Npc | null { for (const n of this.G.C.list) if (n.spot && n.spot.shop === ref && (n.spot.role === 'keeper' || n.spot.role === 'vendor')) return n; return null; }
  owned(p: Parked) { const now = this.S.now(); return this.S.cars.find(c => c.kind === p.kind && Math.hypot(c.x - p.x, c.z - p.z) < 1.5 && (c.own || c.until > now)); }
  private find(): Target | null {
    const G = this.G, p = G.player, D = G.drive; if (p.mode === 'ride') { for (const f of this.extra) { const t = f(); if (t) return t; } return null; } if (p.mode === 'sit') return { kind: 'stand', label: 'Stand up', score: 0 }; if (D) return Math.abs(D.v) < 3 ? { kind: 'out', label: `Get out`, score: 0 } : null; if (p.mode !== 'foot' || G.busy) return null; const L: Target[] = [], cy = G.rig.yaw, fx = -Math.sin(cy), fz = -Math.cos(cy), rate = (x: number, z: number, k = 1.2) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || .01, a = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / d))), b = Math.abs(wrapPi(Math.atan2(dx, dz) - p.yaw)); return d + Math.min(a, b + .4) * k; };
    for (const a of G.marks.acts) { const d = Math.hypot(a.x - p.x, a.z - p.z); if (d < a.r && Math.abs(a.y - p.y) < 2.6) L.push({ kind: 'act', act: a, label: a.label, score: rate(a.x, a.z) - 1.2 }); }
    for (const f of this.extra) { const t = f(); if (t) L.push(t); }
    for (const s of G.field.stallsNear(p.x, p.z, 3.4)) { const d = Math.hypot(s.x - p.x, s.z - p.z); if (d > 2.7 || Math.abs(s.y - p.y) > 2) continue; if (s.own) { L.push({ kind: 'own', stall: s, label: 'Manage your stall', score: rate(s.x, s.z) - .9 }); continue; } if (!G.C.isOpen({ open: s.ref.hours })) continue; const n = stallName(s.kind); L.push({ kind: 'stall', stall: s, npc: this.keeper(s.ref), label: n[0], ur: n[1], score: rate(s.x, s.z) - .8 }); }
    for (const s of G.C.shopsNear(p.x, p.z, 9)) { if (Math.abs(s.y - p.y) > 2) continue; const nx = Math.sin(s.yaw), nz = Math.cos(s.yaw), dx = p.x - s.wx, dz = p.z - s.wz, f = dx * nx + dz * nz, o = dx * nz - dz * nx; if (f > 1.5 || f < -s.d - .3 || Math.abs(o) > s.w / 2 + .1) continue; const closed = !G.C.isOpen({ open: s.hours }), kx = s.kx + s.wx - s.x, kz = s.kz + s.wz - s.z, nm = this.shopName(s); L.push({ kind: 'shop', shop: s, npc: closed ? null : this.keeper(s), closed, label: closed ? `${nm[0]} is closed` : nm[0], sub: closed ? `Opens at ${s.hours![0] % 1 ? Math.floor(s.hours![0]) + ':30' : s.hours![0]} am` : '', ur: closed ? '' : nm[1], score: (f < 0 ? .7 : 1.1 + f * .5) + Math.max(0, rate(kx, kz, 1) - Math.hypot(kx - p.x, kz - p.z)) * .7 }); }
    const n = G.C.facing(p.x, p.z, p.yaw, 2.3); if (n && !(n.spot && (n.spot.role === 'keeper' || n.spot.role === 'vendor')) && !n.task) L.push({ kind: 'npc', npc: n, label: `Talk to ${n.name.split(' ')[0]}`, score: rate(n.x, n.z) });
    const car = G.vehicleNear(); if (car) { const mine = this.owned(car), c = hireCost(car.kind), nm = SPECS[car.kind].name; L.push({ kind: 'car', car, cost: mine ? 0 : c, label: mine ? `${SPECS[car.kind].cls === 'bike' || SPECS[car.kind].cls === 'cycle' ? 'Ride' : 'Drive'} the ${nm}` : `Hire the ${nm}`, sub: mine ? '' : `Rs ${c.toLocaleString('en-PK')} until tomorrow`, score: rate(car.x, car.z) - .3 }); }
    const s = this.seat(p.x, p.z); if (s) L.push({ kind: 'seat', seat: s, label: 'Sit down', score: rate(s.x, s.z) + .5 });
    let b: Target | null = null; for (const q of L) if (!b || q.score < b.score) b = q; return b && b.score < 3.2 ? b : null;
  }
  private seat(x: number, z: number): Seat | null { const G = this.G; let b: Seat | null = null, bd = 1.25; for (const s of G.field.seats(x, z, 2)) { const d = Math.hypot(s.x - x, s.z - z); if (d >= bd || Math.abs(s.y - G.player.y) > 1) continue; let taken = false; for (const n of G.C.list) if (n.dist < 4 && Math.hypot(n.x - s.x, n.z - s.z) < .45) { taken = true; break; } if (!taken) { bd = d; b = s; } } return b; }
}

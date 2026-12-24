// The player's own trade: carts and kiosks on the real pavement, stocked from real shops, sold to the people walking past.
import type { Crowd, Npc, Spot } from '../actors/crowd';
import { LAST, MALE } from '../actors/names';
import { clamp, hash } from '../core/util';
import type { Game } from '../game/game';
import type { State } from '../game/state';
import { Cls } from '../world/geo';
import type { Stall, StallKind } from '../world/field';
import { zoneAt } from '../world/zones';
import { good } from './goods';
import { ITEMS } from './items';
import { market, roundPrice } from './shops';
import { limit, mood, wants, worth } from './taste';
import { WEARS } from './wardrobe';
export interface DayBook { day: number; sales: number; cost: number; wages: number; fees: number; n: number; lost: number }
export interface Biz { id: number; kind: StallKind; x: number; y: number; z: number; yaw: number; level: number; stock: Record<string, number>; price: Record<string, number>; cost: Record<string, number>; made: Record<string, number>; till: number; open: boolean; helper: string; rep: number; books: DayBook[]; since: number; acc: number }
export interface Trade { kind: StallKind; name: string; ur: string; type: number; text: string; start: string[]; from: string }
export const TRADES: Trade[] = [
  { kind: 'chai', name: 'Chai stall', ur: 'چائے کا سٹال', type: 5, text: 'Brew it from tea, milk and sugar. Cheap to start, busiest when it is cold.', start: ['tea', 'milk', 'sugar'], from: 'any grocery' },
  { kind: 'fruit', name: 'Fruit cart', ur: 'پھلوں کی ریڑھی', type: 15, text: 'Steady trade near homes and mosques. Unsold fruit keeps for a few days.', start: ['kinnow', 'banana', 'guava'], from: 'fruit shops' },
  { kind: 'burger', name: 'Bun kebab cart', ur: 'بن کباب', type: 4, text: 'Lunch and late evening. The best margin on the street if you cook it yourself.', start: ['eggs', 'daal', 'ghee'], from: 'any grocery' },
  { kind: 'mobile', name: 'Phone accessories', ur: 'موبائل کا سامان', type: 3, text: 'Covers, cables and glass. Small, light, and everyone has a phone.', start: ['cover', 'protector', 'cable'], from: 'Hall Road, Hafeez Centre' },
  { kind: 'toys', name: 'Toys and gifts', ur: 'کھلونے', type: 7, text: 'Families buy without thinking. Parks and landmarks are the place.', start: ['toycar', 'ball', 'minar'], from: 'Shah Alam Market' },
  { kind: 'books', name: 'Bookstall', ur: 'کتابیں', type: 12, text: 'Slow but honest. Try the Mall, colleges and Anarkali.', start: ['novel', 'iqbal', 'stories'], from: 'Urdu Bazaar' },
  { kind: 'clothes', name: 'Clothes cart', ur: 'کپڑے', type: 0, text: 'Bigger prices and harder bargaining. Bazaars after five in the evening.', start: ['tee', 'kurta'], from: 'clothing shops, in packs' },
  { kind: 'shoes', name: 'Shoe cart', ur: 'جوتے', type: 9, text: 'Everyone tries, one in three buys.', start: ['chappal', 'sandal'], from: 'shoe shops, in packs' },
];
export const LEVELS = [
  { name: 'Handcart', kinds: 3, cap: 80, cost: 12000, draw: 1, width: 1.95, text: 'One cart and an umbrella. Room for three kinds of goods.' },
  { name: 'Double cart', kinds: 6, cap: 220, cost: 18000, draw: 1.4, width: 4, text: 'Two carts side by side. Six kinds of goods, and people see you from further off.' },
  { name: 'Kiosk', kinds: 10, cap: 500, cost: 65000, draw: 2, width: 4, text: 'A painted kiosk with a cart beside it. Ten kinds of goods and twice the custom of a handcart.' },
];
/** cooked or brewed at the stall from groceries; good only for the day */
export const RECIPES: Record<string, { id: string; makes: number; from: Record<string, number>; verb: string }[]> = {
  chai: [{ id: 'chai', makes: 90, from: { tea: 1, milk: 6, sugar: 3 }, verb: 'Brew' }, { id: 'kashmiri', makes: 40, from: { tea: 1, milk: 5, sugar: 2, pista: 1 }, verb: 'Brew' }, { id: 'samosa', makes: 50, from: { potato: 3, flour: 1, ghee: 1, masala: 1 }, verb: 'Fry' }],
  burger: [{ id: 'bunkebab', makes: 30, from: { eggs: 2, daal: 1, ghee: 1, flour: 1 }, verb: 'Cook' }, { id: 'samosa', makes: 50, from: { potato: 3, flour: 1, ghee: 1, masala: 1 }, verb: 'Fry' }],
  fruit: [{ id: 'juice', makes: 14, from: { kinnow: 3 }, verb: 'Squeeze' }, { id: 'chaat', makes: 16, from: { apple: 1, banana: 1, guava: 1, masala: 1 }, verb: 'Cut' }],
};
const EXTRA: Record<string, string[]> = { chai: ['biscuits', 'rusk', 'samosa', 'water'], burger: ['cola', 'water', 'chips'], fruit: ['juice', 'chaat', 'corn'], toys: ['bat', 'umbrella', 'mask'], mobile: ['bulb', 'torch'], books: ['notebook', 'pen'], clothes: ['lawn', 'cotton', 'khaddar'] };
/** may this be sold from that kind of stall? */
export function allowed(kind: StallKind, id: string) { const t = TRADES.find(q => q.kind === kind)!.type, w = WEARS[id], i = ITEMS[id]; if (EXTRA[kind]?.includes(id)) return true; if (w) return kind === 'shoes' ? w.slot === 'feet' : kind === 'clothes' && w.slot !== 'feet'; if (!i || kind === 'clothes' || kind === 'shoes') return false; return i.shops.includes(t) && !(kind === 'chai' && !['cup', 'packet', 'box', 'samosa'].includes(i.art)); }
/** how well a trade suits a district, 0.6 to 1.6 */
export function suits(kind: StallKind, x: number, z: number) { const q = zoneAt(x, z), t = TRADES.find(k => k.kind === kind)!.type, a = q?.amb ?? 'street', base = .9 + Math.min(.4, (q?.shops[t] ?? 1) * .035); const T: Partial<Record<string, Partial<Record<StallKind, number>>>> = { park: { toys: .5, chai: .25, burger: .3, fruit: .15, books: -.1, mobile: -.15, clothes: -.15 }, bazaar: { clothes: .3, shoes: .3, mobile: .15, toys: .15, chai: .15 }, mosque: { books: .25, fruit: .25, chai: .15, toys: .1 }, station: { chai: .45, burger: .35, books: .2, mobile: .25, fruit: .1 }, mall: { mobile: .1, toys: .2, burger: .15 }, food: { chai: .35, toys: .2, fruit: .1 } }; return clamp(base + (T[a]?.[kind] ?? 0), .6, 1.7); }
const DAY = [.05, .03, .02, .02, .05, .2, .42, .55, .62, .7, .8, .88, .92, .92, .88, .86, .92, 1, 1, .98, .92, .78, .5, .2], EVE = [.5, .25, .1, .04, .04, .08, .18, .22, .25, .3, .38, .5, .68, .66, .5, .48, .6, .8, .96, 1, 1, 1, .95, .8], PARK = [.04, .02, .02, .04, .15, .45, .6, .5, .42, .45, .5, .5, .48, .5, .62, .82, 1, 1, .95, .8, .6, .35, .15, .06];
const at = (c: number[], h: number) => { const i = Math.floor(h) % 24, f = h - Math.floor(h); return c[i] * (1 - f) + c[(i + 1) % 24] * f; };
/** people an hour who would glance at a handcart standing here */
export function footfall(x: number, z: number, h: number) { const q = zoneAt(x, z), c = q?.crowd ?? .22, k = q?.id === 'foodstreet' || q?.id === 'gawalmandi' || q?.id === 'mmalam' ? EVE : q?.amb === 'park' ? PARK : DAY; return 160 * c * at(k, h); }
export const dailyFee = (x: number, z: number) => Math.round((120 + 640 * (zoneAt(x, z)?.upscale ?? .3)) / 10) * 10;
export const WAGE = 1300; export const MAX_STALLS = 3;
interface Customer { n: Npc; b: Biz; slot: number; x: number; z: number; ph: 'go' | 'look' | 'wait' | 'haggle' | 'pay' | 'off'; t: number; id: string; q: number; bid: number; lim: number; tries: number }
export interface Card { c: Customer; ask: number; mid: number; t: number; T: number }
const rnd = Math.random, pick = <T,>(l: T[]) => l[Math.floor(rnd() * l.length)];
export class Business {
  cust: Customer[] = []; live = new Map<number, Stall>(); private spot = new Map<number, Spot>(); private wait = 3; private done = new WeakSet<Npc>(); private loud = 0; card: Card | null = null; onCard: (c: Card | null) => void = () => { }; say: (n: Npc, en: string, ur?: string) => void = () => { }; toast: (t: string, bad?: boolean) => void = () => { }; sound: (id: string) => void = () => { }; hand: () => void = () => { }; private simT = 0; changed: () => void = () => { };
  constructor(private G: Game, private S: State) { G.bus.on('day', () => this.midnight()); }
  get C(): Crowd { return this.G.C; }
  get list() { return this.S.stalls; }
  day() { return { hour: this.G.hour, rain: this.G.E.sky.w.rain, dusty: this.G.weather === 'dusty', fog: this.G.weather === 'fog' }; }
  book(b: Biz) { const d = this.G.day; let k = b.books[b.books.length - 1]; if (!k || k.day !== d) { k = { day: d, sales: 0, cost: 0, wages: 0, fees: 0, n: 0, lost: 0 }; b.books.push(k); if (b.books.length > 14) b.books.shift(); } return k; }
  kinds(b: Biz) { return Object.keys(b.stock).filter(k => b.stock[k] > 0); }
  pieces(b: Biz) { let n = 0; for (const k in b.stock) n += b.stock[k]; return n; }
  typical(b: Biz, id: string) { return roundPrice(worth(id) * market(b.x, b.z, TRADES.find(t => t.kind === b.kind)!.type).rate); }
  nearest(r = 4.2) { const p = this.G.player; let v: Biz | null = null, d = r; for (const b of this.list) { const q = Math.hypot(b.x - p.x, b.z - p.z) - (b.level ? 1 : 0); if (q < d && Math.abs(b.y - p.y) < 2.5) { d = q; v = b; } } return v; }
  serving(b: Biz) { const p = this.G.player; return !this.G.drive && p.mode !== 'climb' && Math.hypot(b.x - p.x, b.z - p.z) < (b.level ? 4.4 : 3.4); }
  // ---------------------------------------------------------------- setting up and packing away
  /** checks the ground in front of the player */
  site(level = 0): { ok: boolean; why: string; x: number; y: number; z: number; yaw: number } {
    const G = this.G, p = G.player, yaw = p.yaw, f = [Math.sin(yaw), Math.cos(yaw)], x = p.x + f[0] * 1.02, z = p.z + f[1] * 1.02, W = LEVELS[level].width / 2 - .15, no = (why: string) => ({ ok: false, why, x, y: p.y, z, yaw }), P = G.phys, ys: number[] = []; if (p.mode !== 'foot' || G.drive) return no('Stand on the pavement first.');
    for (let i = -2; i <= 2; i++) for (const d of [-.4, .4]) { const o = (i / 2) * W, qx = x + f[1] * o + f[0] * d, qz = z - f[0] * o + f[1] * d; ys.push(P.ground(qx, p.y, qz, .6).y); const R = P.resolve(qx, p.y, qz, .22, 1.5, .4, true, this); if (Math.hypot(R.x - qx, R.z - qz) > .03 && !(R.body as any)?.npc) return no('Not enough room here. Find a clear bit of pavement.'); }
    const lo = Math.min(...ys), hi = Math.max(...ys); if (hi - lo > .3 || Math.abs(p.y - (lo + hi) / 2) > .5) return no('The ground is too uneven here.'); const e = G.g.nearest(x, z, 14, k => G.g.cls[k] <= Cls.Tertiary); if (e.e >= 0 && e.d < G.g.hw(e.e) - .4) return no('You would be blocking the road. Move to the side.'); for (const s of G.field.stallsNear(x, z, 4.4)) if (Math.hypot(s.x - x, s.z - z) < W + 1.5) return no('Too close to the next cart.'); for (const s of G.C.shopsNear(x, z, 12)) { const nx = Math.sin(s.yaw), nz = Math.cos(s.yaw), dx = x - s.wx, dz = z - s.wz, a = dx * nx + dz * nz, o = dx * nz - dz * nx; if (Math.abs(s.y - p.y) < 2 && a > -s.d && a < 1.5 && Math.abs(o) < s.w / 2 + W) return no('That would block somebody’s shop.'); } const q = zoneAt(x, z); if (P.ground(x, p.y, z, .5).solid && (q?.amb === 'mosque' || q?.amb === 'mall' || q?.id === 'fort')) return no('Hawkers are not allowed in here. Try the street outside.');
    return { ok: true, why: '', x, y: lo, z, yaw };
  }
  /** what setting up costs now: carts you already own are free to put down */
  setupCost(level = 0) { return this.S.carts.includes(level) ? 0 : LEVELS[level].cost; }
  open(kind: StallKind, level = 0): Biz | string {
    const S = this.S, q = this.site(level); if (!q.ok) return q.why; if (this.list.length >= MAX_STALLS) return `You already run ${MAX_STALLS} stalls.`; const c = this.setupCost(level); if (c && !S.pay(c, LEVELS[level].name)) return 'You cannot afford the cart yet.'; const i = S.carts.indexOf(level); if (i >= 0) S.carts.splice(i, 1);
    const b: Biz = { id: (S.stalls.reduce((a, s) => Math.max(a, s.id), 0) || 0) + 1, kind, x: q.x, y: q.y, z: q.z, yaw: q.yaw, level, stock: {}, price: {}, cost: {}, made: {}, till: 0, open: true, helper: '', rep: .5, books: [], since: S.now(), acc: 0 }; S.stalls.push(b); this.build(b); this.wait = 6; S.bus.emit('stalls'); return b;
  }
  pack(b: Biz) { this.collect(b); for (const k in b.stock) if (b.stock[k] > 0) this.S.add(k, b.stock[k], b.cost[k]); b.stock = {}; this.unbuild(b); const i = this.S.stalls.indexOf(b); if (i >= 0) this.S.stalls.splice(i, 1); this.S.carts.push(b.level); this.S.bus.emit('stalls'); }
  upgrade(b: Biz) { const l = b.level + 1, L = LEVELS[l]; if (!L || !this.S.pay(L.cost, L.name)) return false; b.level = l; this.unbuild(b); this.build(b); this.S.bus.emit('stalls'); return true; }
  build(b: Biz) { const s = this.G.field.stall(b.kind, b.x, b.y, b.z, b.yaw, b.id); s.own = true; s.level = b.level; s.empty = !this.kinds(b).length; s.ref.id = 'own:' + b.id; this.G.field.stalls.push(s); this.live.set(b.id, s); this.staff(b); }
  unbuild(b: Biz) { const s = this.live.get(b.id); if (s) { const i = this.G.field.stalls.indexOf(s); if (i >= 0) this.G.field.stalls.splice(i, 1); this.live.delete(b.id); } this.dismissSpot(b); for (const c of this.cust) if (c.b === b) c.ph = 'off'; }
  /** rebuild everything standing in the street, after loading a game */
  restore() { for (const s of [...this.live.values()]) { const i = this.G.field.stalls.indexOf(s); if (i >= 0) this.G.field.stalls.splice(i, 1); } this.live.clear(); for (const s of this.spot.values()) { const i = this.C.extraSpots.indexOf(s); if (i >= 0) this.C.extraSpots.splice(i, 1); } this.spot.clear(); this.cust.length = 0; this.setCard(null); for (const b of this.list) this.build(b); }
  private fresh(b: Biz) { const s = this.live.get(b.id); if (s) s.empty = !this.kinds(b).length; this.changed(); }
  // ---------------------------------------------------------------- goods
  putOut(b: Biz, id: string, n: number) { n = Math.min(n, this.S.count(id), LEVELS[b.level].cap - this.pieces(b)); if (n <= 0) return 'The stall is full.'; if (!b.stock[id] && this.kinds(b).length >= LEVELS[b.level].kinds) return `Room for only ${LEVELS[b.level].kinds} kinds of goods.`; const paid = this.S.cost[id] ?? 0, have = b.stock[id] ?? 0; if (!this.S.take(id, n)) return ''; b.cost[id] = (have * (b.cost[id] ?? 0) + n * paid) / (have + n); b.stock[id] = have + n; b.price[id] ??= this.typical(b, id); this.fresh(b); return ''; }
  takeBack(b: Biz, id: string, n = 1e9) { n = Math.min(n, b.stock[id] ?? 0); if (n <= 0 || b.made[id]) return; b.stock[id] -= n; if (!b.stock[id]) delete b.stock[id]; this.S.add(id, n, b.cost[id]); this.fresh(b); }
  canMake(r: { from: Record<string, number> }) { return Object.entries(r.from).every(([k, n]) => this.S.count(k) >= n); }
  make(b: Biz, id: string) { const r = RECIPES[b.kind]?.find(q => q.id === id); if (!r || !this.canMake(r)) return 'You are missing something for this.'; if (!b.stock[id] && this.kinds(b).length >= LEVELS[b.level].kinds) return `Room for only ${LEVELS[b.level].kinds} kinds of goods.`; let c = 0; for (const [k, n] of Object.entries(r.from)) { c += n * (this.S.cost[k] ?? good(k).price); this.S.take(k, n); } const have = b.stock[id] ?? 0; b.cost[id] = (have * (b.cost[id] ?? 0) + c) / (have + r.makes); b.stock[id] = have + r.makes; b.made[id] = 1; b.price[id] ??= this.typical(b, id); this.fresh(b); return ''; }
  // ---------------------------------------------------------------- staff
  hire(b: Biz) { if (b.helper || !this.S.pay(WAGE, 'Helper, first day')) return false; const k = Math.floor(rnd() * 9999); b.helper = MALE[k % MALE.length] + ' ' + LAST[(k * 7) % LAST.length]; this.book(b).wages += WAGE; this.staff(b); return true; }
  dismiss(b: Biz) { b.helper = ''; this.dismissSpot(b); }
  private staff(b: Biz) { this.dismissSpot(b); if (!b.helper) return; const s = this.live.get(b.id)!, v = this.G.field.crew(s)[0]; const o = b.level ? 1.02 : -.3; v.x = b.x - Math.sin(b.yaw) * .95 + Math.cos(b.yaw) * o; v.z = b.z - Math.cos(b.yaw) * .95 - Math.sin(b.yaw) * o; v.p = 1; v.h = .3; v.open = [8, 23.5]; this.spot.set(b.id, v); this.C.extraSpots.push(v); }
  private dismissSpot(b: Biz) { const s = this.spot.get(b.id); if (!s) return; this.spot.delete(b.id); const i = this.C.extraSpots.indexOf(s); if (i >= 0) this.C.extraSpots.splice(i, 1); const n = this.C.list.find(q => q.spot === s); if (n) this.C.remove(n); }
  collect(b: Biz) { if (b.till <= 0) return 0; const v = b.till; b.till = 0; this.S.earn(v, 'Collected from the ' + TRADES.find(t => t.kind === b.kind)!.name.toLowerCase()); return v; }
  // ---------------------------------------------------------------- trade
  /** customers an hour, before looking at prices */
  flow(b: Biz, h = this.G.hour) { const w = this.G.E.sky.w.rain, v = Math.min(1.35, .7 + this.kinds(b).length * .11); return footfall(b.x, b.z, h) * .095 * suits(b.kind, b.x, b.z) * LEVELS[b.level].draw * (.55 + b.rep * .9) * v * (1 - w * .55); }
  private sell(b: Biz, id: string, q: number, each: number, by: 'me' | 'helper') { q = Math.min(q, b.stock[id] ?? 0); if (q <= 0) return; b.stock[id] -= q; if (b.stock[id] <= 0) { delete b.stock[id]; delete b.made[id]; if (!this.kinds(b).length) this.toast(`Your ${TRADES.find(t => t.kind === b.kind)!.name.toLowerCase()} is sold out. Time to restock.`); } const v = each * q, k = this.book(b); k.sales += v; k.cost += (b.cost[id] ?? 0) * q; k.n++; this.S.stats.sold += q; const fair = each / Math.max(1, this.typical(b, id)); b.rep = clamp(b.rep + (fair < .9 ? .012 : fair < 1.1 ? .008 : fair < 1.3 ? .001 : -.006), .05, 1); if (by === 'me') this.S.earn(v, 'Stall sales'); else b.till += v; this.fresh(b); }
  private lose(b: Biz, bad: number) { this.book(b).lost++; b.rep = clamp(b.rep - bad, .05, 1); }
  /** call out to the street: more people look over for a while */
  shout() { const b = this.nearest(); if (!b || this.loud > 14) return null; this.loud = 22; this.wait = Math.min(this.wait, 1.2); return b; }
  private choose(b: Biz, n: Npc) { const d = this.day(); let best = '', v = -1; for (const id of this.kinds(b)) { const s = wants(n, id, d) * (.75 + rnd() * .5) * (this.typical(b, id) / Math.max(1, b.price[id]) > .6 ? 1 : .6); if (s > v) { v = s; best = id; } } return v > .22 ? best : ''; }
  update(dt: number) {
    if (this.loud > 0) this.loud -= dt; const G = this.G, H = G.hour, dh = (dt * G.timeScale) / 3600; let near: Biz | null = null, nd = 60; for (const b of this.list) { const d = Math.hypot(b.x - G.player.x, b.z - G.player.z); if (d < nd) { nd = d; near = b; } }
    if ((this.simT += dh) > .05) { for (const b of this.list) if (b !== near) this.away(b, this.simT, H); this.simT = 0; }
    for (let i = this.cust.length - 1; i >= 0; i--) if (this.cust[i].ph === 'off' || this.cust[i].n.dead || this.cust[i].n.task === null) { const c = this.cust[i]; if (this.card?.c === c) this.setCard(null); this.cust.splice(i, 1); }
    if (this.card) { this.card.t -= dt; if (this.card.t <= 0) this.answer(3, true); }
    if (!near || !near.open || !this.kinds(near).length) return; if ((this.wait -= dt) > 0) return; const f = this.flow(near) * (this.loud > 0 ? 1.8 : 1); this.wait = clamp(((3600 / G.timeScale) / Math.max(.4, f)) * (.5 + rnd()), 2.2, 90); const mine = this.cust.filter(c => c.b === near && c.ph !== 'off'); if (mine.length >= (near.level ? 5 : 3)) return; this.attract(near, mine);
  }
  private slots(b: Biz) { return b.level ? [-1.5, -.5, .5, 1.5] : [-.55, .55, 0]; }
  private attract(b: Biz, mine: Customer[]) {
    const f = [Math.sin(b.yaw), Math.cos(b.yaw)], S = this.slots(b), slot = S.findIndex((_, i) => !mine.some(c => c.slot === i)); if (slot < 0) return; const o = S[slot], d = !b.level && slot === 2 ? 1.75 : 1.02, x = b.x + f[0] * d + f[1] * o, z = b.z + f[1] * d - f[0] * o; let best: Npc | null = null, bs = 1e9; const reach = this.loud > 0 ? 34 : 26;
    for (const n of this.C.list) { if (n.spot || n.lead || n.task || n.hold || n.st === 'flee' || this.done.has(n) || Math.abs(n.y - b.y) > 2) continue; const q = Math.hypot(n.x - x, n.z - z); if (q > reach || (n.kid && !['toys', 'burger', 'fruit'].includes(b.kind))) continue; const s = q + n.interest * 14; if (s < bs && this.G.phys.ray(n.x, n.y + 1, n.z, (x - n.x) / q, 0, (z - n.z) / q, Math.max(.1, q - .3)) > q - .4) { bs = s; best = n; } } if (!best) return;
    const n = best, c: Customer = { n, b, slot, x, z, ph: 'go', t: 0, id: '', q: 1, bid: 0, lim: 0, tries: 0 }; this.done.add(n); this.cust.push(c); n.task = dt => this.step(c, dt); n.st = 'walk'; n.tx = x; n.tz = z; n.vt = n.pace; n.clip = n.walk; n.face = null; n.road = true;
  }
  private step(c: Customer, dt: number): boolean {
    const n = c.n, b = c.b, C = this.C, face = b.yaw + Math.PI; c.t += dt; if (c.ph === 'off' || !this.list.includes(b)) return false; const leave = (en = '', ur = '') => { if (en) this.say(n, en, ur); c.ph = 'off'; n.road = false; return false; };
    if (c.ph === 'go') { n.st = 'walk'; n.tx = c.x; n.tz = c.z; n.vt = n.pace; n.clip = n.walk; if (Math.hypot(n.x - c.x, n.z - c.z) < .38) { c.ph = 'look'; c.t = 0; n.road = false; C.pose(n, 'idle-listening', 5, face); if (rnd() < .4) this.say(n, pick(['Salaam! How much is this?', 'Let me have a look.', 'What’s good today?', 'Fresh?']), pick(['یہ کتنے کا ہے؟', 'ذرا دکھائیں'])); } else if (c.t > 30) return leave(); return true; }
    if (c.ph === 'look') { if (c.t < 1.6 + n.interest * 2) return true; c.id = this.choose(b, n); if (!c.id) { this.lose(b, 0); return leave(pick(['Nothing for me today.', 'Just looking, thank you.'])); } const p = b.price[c.id], d = this.day(), rate = market(b.x, b.z, TRADES.find(t => t.kind === b.kind)!.type).rate; c.lim = Math.max(5, limit(n, c.id, rate, d) * (.9 + b.rep * .25)); c.q = p < 160 && rnd() < .45 ? 2 + (rnd() < .3 ? 1 : 0) : 1; c.q = Math.min(c.q, b.stock[c.id] ?? 1); if (p > c.lim * 1.75) { this.lose(b, .012); return leave(pick([`${p}? For that?`, 'Too expensive, brother.', 'I will find it cheaper inside.']), pick(['بہت مہنگا ہے', 'اتنا مہنگا؟'])); } c.ph = 'wait'; c.t = 0; C.pose(n, 'interact', 2.4, face); return true; }
    if (c.ph === 'wait') { const me = this.serving(b), help = !!b.helper && C.isOpen({ open: [8, 23.5] }), p = b.price[c.id]; if (!b.stock[c.id]) return leave('Sold out? Next time then.'); if (!me && !help) { if (c.t > 4 && c.t - dt <= 4) this.say(n, 'Hello? Anyone here?', 'کوئی ہے؟'); if (c.t > 13) { this.lose(b, .015); return leave('Forget it.'); } return true; } if (c.t < 1.1) return true;
      if (p <= c.lim) { this.sell(b, c.id, c.q, p, me ? 'me' : 'helper'); if (me) this.hand(); this.say(n, c.q > 1 ? pick([`Give me ${c.q} of these.`, `${c.q}, please.`]) : pick(['I will take this one.', 'This one, please.', 'Good price. Pack it.']), pick(['یہ دے دیں', 'پیک کر دیں'])); c.ph = 'pay'; c.t = 0; C.pose(n, good(c.id).edible ? 'consume' : 'interact', 2.2, face); return true; }
      if (help && !me) { const v = roundPrice(c.lim * .97); if (v >= p * .84 && v > (b.cost[c.id] ?? 0)) { this.sell(b, c.id, 1, v, 'helper'); c.ph = 'pay'; c.t = 0; return true; } this.lose(b, .002); return leave(pick(['A bit too much for me.', 'Maybe tomorrow.'])); }
      if (this.card || (this.G.busy && this.G.mode === 'play')) return c.t < 14 ? true : (this.lose(b, .004), leave('I will come back later.')); c.bid = roundPrice(Math.max(5, c.lim * (.72 + n.seed * .16))); c.q = 1; c.ph = 'haggle'; c.t = 0; C.pose(n, 'idle-talking', 14, face); this.say(n, pick([`${p}? I will give you ${c.bid}.`, `Make it ${c.bid} and I will take it.`, `${c.bid}. Final.`]), 'کچھ کم کریں'); this.setCard({ c, ask: p, mid: roundPrice((p + c.bid) / 2), t: 13, T: 13 }); return true; }
    if (c.ph === 'haggle') { if (this.card?.c !== c && c.t > 1.5) return leave(); if (!this.serving(b)) { this.setCard(null); return leave('Where did you go?'); } return true; }
    if (c.ph === 'pay') { if (c.t > 2) return leave(rnd() < .35 ? pick(['Shukriya!', 'God bless your trade.', 'I will tell my friends.']) : ''); return true; } return false;
  }
  private setCard(k: Card | null) { this.card = k; this.onCard(k); }
  /** 1 take the offer, 2 meet halfway, 3 refuse */
  answer(i: number, timeout = false): boolean {
    const k = this.card; if (!k) return false; const c = k.c, b = c.b, n = c.n; const buy = (v: number, l: string) => { this.sell(b, c.id, 1, v, 'me'); this.hand(); this.say(n, l); c.ph = 'pay'; c.t = 0; this.C.pose(n, good(c.id).edible ? 'consume' : 'interact', 2.2, b.yaw + Math.PI); this.setCard(null); }; if (i === 1) { buy(c.bid, pick(['Done.', 'Good. Pack it.', 'You are a fair man.'].slice(0, 2))); return true; }
    if (i === 2) { if (k.mid <= c.lim) { buy(k.mid, pick(['Fine, fine.', 'All right, you win.'])); return true; } c.tries++; if (c.tries > 1) { this.setCard(null); this.lose(b, .003); this.say(n, 'No. Too much.', 'نہیں بھائی'); c.ph = 'off'; return true; } const nb = roundPrice(Math.min(c.lim, c.bid + (c.lim - c.bid) * .8)); if (nb > c.bid) c.bid = nb; this.say(n, `${c.bid}. Not a rupee more.`, 'اس سے زیادہ نہیں'); this.setCard({ c, ask: k.ask, mid: roundPrice((k.ask + c.bid) / 2), t: 10, T: 10 }); return true; }
    if (i === 3) { if (!timeout && k.ask <= c.lim * 1.12 && rnd() < .5) { buy(k.ask, 'Oh all right. Take your money.'); return true; } this.setCard(null); this.lose(b, timeout ? .008 : .003); this.say(n, timeout ? 'You are not listening. Khuda hafiz.' : pick(['As you like.', 'Then keep it.'])); c.ph = 'off'; return true; } return false;
  }
  /** a hired helper keeps selling while you are elsewhere: worked out from the same footfall, tastes and prices */
  away(b: Biz, dh: number, H: number) { if (!b.helper || !b.open || H < 8 || H > 23.5 || !this.kinds(b).length) return; b.acc += this.flow(b, H) * dh * .86; const d = { ...this.day(), hour: H }, rate = market(b.x, b.z, TRADES.find(t => t.kind === b.kind)!.type).rate; while (b.acc >= 1) { b.acc--; const L = this.kinds(b); if (!L.length) return; const id = pick(L), t = .25 + rnd() * .75; if (rnd() > .82 * mood(id, d)) continue; const lim = worth(id) * rate * (.55 + t * .72) * (.8 + .2 * mood(id, d)) * (.9 + b.rep * .25), p = b.price[id]; if (p <= lim) this.sell(b, id, p < 160 && rnd() < .45 ? 2 : 1, p, 'helper'); else if (lim >= p * .84 && lim > (b.cost[id] ?? 0)) this.sell(b, id, 1, roundPrice(lim), 'helper'); else this.lose(b, p > lim * 1.6 ? .006 : .001); } }
  /** time jumps, such as a rickshaw ride across town or a night's sleep */
  skip(from: number, hours: number) { for (let h = 0; h < hours; h += .25) for (const b of this.list) this.away(b, .25, (from + h) % 24); }
  private midnight() { for (const b of this.list) { const k = b.books[b.books.length - 1]; let gone = 0; for (const id in b.made) if (b.stock[id]) { gone += b.stock[id] * (b.cost[id] ?? 0); delete b.stock[id]; } b.made = {}; const fee = dailyFee(b.x, b.z), nm = TRADES.find(t => t.kind === b.kind)!.name; if (k) { k.fees += fee; k.cost += gone; } this.charge(b, fee, 'Market fee, ' + nm.toLowerCase()); const profit = k ? k.sales - k.cost - k.wages - k.fees : -fee; if (k?.n) this.toast(`${nm}: ${k.n} sales yesterday, ${profit >= 0 ? 'profit' : 'loss'} Rs ${Math.abs(Math.round(profit)).toLocaleString('en-PK')}${gone > 1 ? '. Unsold food was thrown away' : ''}.`, profit < 0); const n = this.book(b); if (b.helper) { n.wages += WAGE; if (!this.charge(b, WAGE, 'Helper’s wage')) { this.toast(`${b.helper} left because he was not paid.`, true); this.dismiss(b); } } this.fresh(b); } }
  /** paid from the till first, then your pocket */
  private charge(b: Biz, n: number, what: string) { const t = Math.min(b.till, n); if (n - t > this.S.money) return false; b.till -= t; if (n - t > 0) this.S.pay(n - t, what); return true; }
  hue(b: Biz) { return hash(b.id, 5, 9); }
}

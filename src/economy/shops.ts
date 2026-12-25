// What each shop has on its shelves today, what it charges, and how far the owner will come down.
import type { ShopRef } from '../actors/crowd';
import { FEMALE, LAST, MALE } from '../actors/names';
import { hash } from '../core/util';
import { signNames } from '../render/signs';
import { SHOP_NAMES, zoneAt } from '../world/zones';
import { ALL, CAFE_GOODS, ITEMS, STALL_GOODS, type Item } from './items';
import { garment, wearsFor, type Garment, type Wear } from './wardrobe';
export interface Offer { item?: Item; wear?: Wear; id: string; price: number; left: number; colours?: Garment[] }
const seed = (id: string) => { let v = 2166136261; for (let i = 0; i < id.length; i++) v = Math.imul(v ^ id.charCodeAt(i), 16777619); return v >>> 0; };
const rnd = (id: string, k: number) => hash(seed(id) & 0xffff, (seed(id) >>> 16) & 0xffff, k);
// mall units carry one of twelve painted name boards; everywhere else the name is the one painted on the shop's own sign
import { CAFES } from '../world/marks/dha';
const BOARDS: Record<number, [string, string]> = { ...Object.fromEntries(Object.entries(CAFES).map(([k, c]) => [k, [c.en, c.ur]])) as Record<number, [string, string]>, 20: ['Noor', 'نور'], 21: ['Zayn & Co', 'زین'], 22: ['Saffron', 'زعفران'], 23: ['Khaab', 'خواب'], 24: ['Chai Khana', 'چائے خانہ'], 25: ['Tandoor', 'تندور'], 26: ['Libaas', 'لباس'], 27: ['Rangrez', 'رنگریز'], 28: ['Kitab Ghar', 'کتاب گھر'], 29: ['Sitara', 'ستارہ'], 30: ['Moti Mahal', 'موتی محل'], 31: ['Dastak', 'دستک'] };
export function shopTitle(s: ShopRef): [string, string] { if (s.cell >= 1000 && BOARDS[s.cell - 1000]) return BOARDS[s.cell - 1000]; const w = signNames[s.cell]; return w ? [w.en, w.ur] : [SHOP_NAMES[s.type] ?? 'Shop', '']; }
export function keeperOf(id: string, female = false): string { const p = female ? FEMALE : MALE, h = rnd(id, 3); return (!female && h < .18 ? 'Haji ' : !female && h > .86 ? 'Ustad ' : '') + p[Math.floor(rnd(id, 4) * p.length)] + ' ' + LAST[Math.floor(rnd(id, 5) * LAST.length)]; }
/** how prices run in a district: old bazaars are cheap and bargain, malls are dear and do not */
export function market(x: number, z: number, type: number) { const q = zoneAt(x, z), up = q?.upscale ?? .35, mall = q?.amb === 'mall', bazaar = q?.amb === 'bazaar', home = (q?.shops[type] ?? 2) >= 9; return { rate: .94 + up * .42 - (home && !mall ? .07 : 0), fixed: mall || type === 8, give: mall || type === 8 ? 0 : bazaar ? .24 : .13, bulk: home && !mall ? .66 : .76, zone: q?.name ?? 'Lahore' }; }
const round = (v: number) => (v < 60 ? Math.round(v / 5) * 5 : v < 1000 ? Math.round(v / 10) * 10 : v < 20000 ? Math.round(v / 50) * 50 : Math.round(v / 500) * 500);
export const isCafe = (s: ShopRef) => !!CAFES[s.cell - 1000];
export function stock(s: ShopRef, day: number): Offer[] {
  if (isCafe(s)) return CAFE_GOODS.map((id, i) => ({ item: ITEMS[id], id, price: round(ITEMS[id].price * (.97 + rnd(s.id, i + 9) * .06)), left: 40 }));
  const m = market(s.wx, s.wz, s.type), out: Offer[] = [], j = (k: number) => .95 + rnd(s.id, k) * .1; if (s.stall && STALL_GOODS[s.stall]?.length) return STALL_GOODS[s.stall].map((id, i) => ({ item: ITEMS[id], id, price: round(ITEMS[id].price * m.rate * j(i + 20) * .96), left: 8 + Math.floor(rnd(s.id + day, i) * 30) }));
  const wears = wearsFor(s.type); wears.forEach((w, i) => { if (rnd(s.id, 40 + i) > (s.stall ? .55 : .86) && wears.length > 5) return; if (s.stall && w.price > 6500) return; const n = 3 + Math.floor(rnd(s.id, 60 + i) * 4), pick = (l: number[] | undefined, k: number) => l ? l[Math.floor(rnd(s.id + day, k) * l.length)] : undefined, cs: Garment[] = [], used = new Set<string>(); for (let c = 0; c < n; c++) { const g = garment(w.id, w.top?.[c % w.top.length] ?? undefined, pick(w.bottom, i * 31 + c), w.top ? pick(w.extra, i * 37 + c) : w.extra?.[c % w.extra.length]), key = [g.top, g.extra].join(); if (used.has(key)) continue; used.add(key); cs.push(g); if (!w.top && !w.extra) break; } out.push({ wear: w, id: w.id, price: round(w.price * m.rate * j(i)), left: 4, colours: cs }); });
  const pool = ALL.filter(i => i.shops.includes(s.type)), food = s.type >= 4 && s.type <= 6; pool.forEach((it, i) => { if (pool.length > 9 && rnd(s.id, 80 + i) > (food ? .8 : .86)) return; out.push({ item: it, id: it.id, price: round(it.price * m.rate * j(i + 100)), left: food ? 40 : 5 + Math.floor(rnd(s.id + day, 140 + i) * 28) }); }); return out;
}
/** what a dealer pays you for goods, new and boxed */
export const buyBack = (s: ShopRef, it: Item) => (it.shops.includes(s.type) ? round(it.price * market(s.wx, s.wz, s.type).rate * .58) : 0);
export { round as roundPrice };

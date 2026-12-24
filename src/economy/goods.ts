// One view over everything that fits in a bag: catalogue items and boxed clothes bought for resale.
import { art } from '../ui/icons';
import { ITEMS } from './items';
import { hex, WEARS, type Garment } from './wardrobe';
export interface Good { id: string; name: string; ur: string; price: number; note: string; shops: number[]; edible: boolean; energy: number; pic: string }
const memo = new Map<string, Good>();
export function good(id: string): Good {
  let g = memo.get(id); if (g) return g; const i = ITEMS[id], w = WEARS[id]; if (i) g = { id, name: i.name, ur: i.ur, price: i.price, note: i.note, shops: i.shops, edible: i.kind === 'food' || i.kind === 'drink', energy: i.energy, pic: art(i.art, i.col) }; else if (w) g = { id, name: w.name, ur: w.ur, price: w.price, note: w.note, shops: [w.slot === 'feet' ? 9 : 0], edible: false, energy: 0, pic: art(w.art, hex(w.top?.[5] ?? w.extra?.[1] ?? 0x8a5b34)) }; else g = { id, name: id, ur: '', price: 0, note: '', shops: [], edible: false, energy: 0, pic: art('box') }; memo.set(id, g); return g;
}
export const known = (id: string) => !!ITEMS[id] || !!WEARS[id];
export const garmentPic = (g: Garment) => art(WEARS[g.g].art, hex(WEARS[g.g].top ? g.top : WEARS[g.g].extra ? g.extra : 0x8a5b34));

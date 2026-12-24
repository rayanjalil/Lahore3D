// What a passer-by wants and what it is worth to them. Shared by street selling, stalls and haggling.
import type { Npc } from '../actors/crowd';
import { hash } from '../core/util';
import { ITEMS } from './items';
import { WEARS } from './wardrobe';
export interface Day { hour: number; rain: number; dusty: boolean; fog: boolean }
const code = (id: string) => { let v = 7; for (let i = 0; i < id.length; i++) v = (v * 31 + id.charCodeAt(i)) % 9973; return v; };
/** retail value of anything sellable, item or garment */
export const worth = (id: string) => ITEMS[id]?.price ?? WEARS[id]?.price ?? 0;
export const nameOf = (id: string) => ITEMS[id]?.name ?? WEARS[id]?.name ?? id;
/** how much the time and weather help an item, about .5 to 1.7 */
export function mood(id: string, d: Day) {
  const it = ITEMS[id], h = d.hour; if (!it) return 1; if (id === 'umbrella') return d.rain > .25 ? 1.7 : .7; if (id === 'mask') return d.fog || d.dusty ? 1.6 : .7; const cold = h < 9 || h > 18 || d.fog || d.rain > .2;
  if (it.art === 'cup') return cold ? 1.35 : .85; if (it.art === 'glass' || it.art === 'bottle' || id === 'kulfi' || id === 'icecream') return h > 11 && h < 18 && d.rain < .2 ? 1.35 : .7; if (id === 'halwapuri') return h > 6 && h < 11.5 ? 1.6 : .6; if (it.kind === 'food') return (h > 12 && h < 15) || h > 18.5 ? 1.3 : .95; if (id === 'torch' || id === 'bulb' || id === 'powerbank') return h > 18 || h < 6 ? 1.2 : .95; return 1;
}
/** 0 not interested … 1 has been looking for exactly this */
export function taste(n: Npc, id: string) { const it = ITEMS[id]; let v = hash(Math.floor(n.seed * 65535), code(id), 3); if (n.kid) v = it && (['toycar', 'doll', 'ball', 'balloon', 'floss', 'kulfi', 'icecream', 'chips', 'stories'].includes(id)) ? .55 + v * .45 : v * .25; return v; }
/** the most this person would pay for one, in rupees */
export function limit(n: Npc, id: string, rate: number, d: Day) { const t = taste(n, id), v = worth(id) * rate * (.55 + t * .72) * (.8 + .2 * mood(id, d)); return Math.min(v, n.kid ? 400 : n.money); }
export const wants = (n: Npc, id: string, d: Day) => taste(n, id) * mood(id, d);

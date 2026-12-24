// Real districts of Lahore with world coordinates taken from the place data. They bias shop types, crowds, traffic and ambience.
export const enum Shop { Clothing, Grocery, Electronics, Mobile, Restaurant, Cafe, Sweets, General, Pharmacy, Shoes, Jewellery, Fabric, Books, Hardware, Spices, Fruit }
export const SHOP_NAMES = ['Clothing', 'Grocery', 'Electronics', 'Mobile accessories', 'Restaurant', 'Tea and coffee', 'Sweets and bakery', 'General store', 'Pharmacy', 'Shoes', 'Jewellery', 'Fabric', 'Books and stationery', 'Hardware', 'Spices and dry fruit', 'Fruit and vegetables'];
const D: number[] = [3, 5, 1, 3, 3, 2, 2.4, 4, 2, 1.2, .5, 1.2, 1, 1.6, .8, 1.6];
const only = (o: Record<number, number>, rest = .12) => D.map((v, i) => (o[i] !== undefined ? o[i] * 3 : v * rest));
export interface Zone { id: string; name: string; x: number; z: number; r: number; crowd: number; traffic: number; shops: number[]; amb: 'bazaar' | 'park' | 'street' | 'mosque' | 'mall' | 'quiet' | 'station'; upscale: number }
export const ZONES: Zone[] = [
  { id: 'minar', name: 'Minar-e-Pakistan', x: -3373, z: -7486, r: 260, crowd: 1, traffic: .9, shops: only({ 5: 3, 6: 3, 7: 2 }), amb: 'park', upscale: .3 },
  { id: 'iqbalpark', name: 'Greater Iqbal Park', x: -3190, z: -7560, r: 520, crowd: .8, traffic: .8, shops: only({ 5: 3, 6: 3 }), amb: 'park', upscale: .3 },
  { id: 'badshahi', name: 'Badshahi Mosque', x: -3260, z: -7000, r: 210, crowd: .85, traffic: .6, shops: only({ 4: 3, 5: 2 }), amb: 'mosque', upscale: .3 },
  { id: 'fort', name: 'Lahore Fort', x: -2900, z: -7140, r: 260, crowd: .7, traffic: .6, shops: only({ 7: 3, 5: 2 }), amb: 'park', upscale: .3 },
  { id: 'foodstreet', name: 'Fort Road Food Street', x: -3190, z: -6878, r: 150, crowd: 1, traffic: .4, shops: only({ 4: 9, 5: 3, 6: 2 }, 0), amb: 'bazaar', upscale: .6 },
  { id: 'gawalmandi', name: 'Gawalmandi Food Street', x: -2487, z: -5222, r: 160, crowd: .9, traffic: .7, shops: only({ 4: 7, 6: 4, 5: 2 }, .05), amb: 'bazaar', upscale: .2 },
  { id: 'anarkali', name: 'Anarkali Bazaar', x: -3300, z: -4960, r: 420, crowd: 1, traffic: .8, shops: only({ 0: 8, 9: 4, 10: 3, 11: 4, 7: 2, 6: 1, 3: 1 }), amb: 'bazaar', upscale: .2 },
  { id: 'walled', name: 'Walled City', x: -2500, z: -6500, r: 760, crowd: .95, traffic: .7, shops: only({ 1: 4, 7: 4, 14: 3, 11: 4, 10: 2, 0: 3, 4: 2, 6: 2 }), amb: 'bazaar', upscale: .05 },
  { id: 'shahalam', name: 'Shah Alam Market', x: -2560, z: -5880, r: 230, crowd: 1, traffic: 1, shops: only({ 7: 7, 10: 2, 0: 2, 12: 1 }), amb: 'bazaar', upscale: .1 },
  { id: 'azam', name: 'Azam Cloth Market', x: -2300, z: -6620, r: 230, crowd: 1, traffic: .7, shops: only({ 11: 10, 0: 3 }, .02), amb: 'bazaar', upscale: .1 },
  { id: 'akbarimandi', name: 'Akbari Mandi', x: -1902, z: -6184, r: 170, crowd: .9, traffic: .8, shops: only({ 14: 10, 1: 4 }, .03), amb: 'bazaar', upscale: .05 },
  { id: 'urdubazar', name: 'Urdu Bazaar', x: -3380, z: -5520, r: 240, crowd: .9, traffic: .9, shops: only({ 12: 10, 5: 1 }, .05), amb: 'bazaar', upscale: .1 },
  { id: 'hallroad', name: 'Hall Road', x: -2430, z: -4250, r: 240, crowd: .9, traffic: 1, shops: only({ 2: 9, 3: 5 }, .05), amb: 'bazaar', upscale: .2 },
  { id: 'landa', name: 'Landa Bazaar', x: -1300, z: -6050, r: 260, crowd: .9, traffic: .9, shops: only({ 0: 8, 9: 5, 7: 2 }), amb: 'bazaar', upscale: .02 },
  { id: 'station', name: 'Lahore Railway Station', x: -839, z: -5700, r: 330, crowd: 1, traffic: 1, shops: only({ 5: 3, 4: 4, 7: 3, 6: 2 }), amb: 'station', upscale: .1 },
  { id: 'data', name: 'Data Darbar', x: -3841, z: -5979, r: 230, crowd: 1, traffic: 1, shops: only({ 4: 4, 6: 4, 7: 3, 14: 1 }), amb: 'mosque', upscale: .1 },
  { id: 'mallroad', name: 'Mall Road', x: -2300, z: -4080, r: 1000, crowd: .7, traffic: 1, shops: only({ 0: 3, 9: 3, 12: 2, 5: 2, 4: 2, 2: 1 }, .3), amb: 'street', upscale: .5 },
  { id: 'liberty', name: 'Liberty Market', x: 60, z: 1610, r: 330, crowd: 1, traffic: .95, shops: only({ 0: 8, 9: 4, 10: 3, 11: 2, 4: 2, 3: 1, 5: 1 }, .1), amb: 'bazaar', upscale: .8 },
  { id: 'mmalam', name: 'MM Alam Road', x: 480, z: 1500, r: 620, crowd: .7, traffic: .9, shops: only({ 4: 7, 5: 5, 0: 4, 10: 1, 9: 1 }, .05), amb: 'street', upscale: 1 },
  { id: 'hafeez', name: 'Hafeez Centre', x: -195, z: 1000, r: 200, crowd: .9, traffic: 1, shops: only({ 2: 7, 3: 9 }, .05), amb: 'bazaar', upscale: .6 },
  { id: 'mainmarket', name: 'Main Market Gulberg', x: 105, z: 85, r: 240, crowd: .7, traffic: .8, shops: only({ 13: 2, 4: 4, 1: 2, 6: 3 }, .3), amb: 'street', upscale: .7 },
  { id: 'gulberg', name: 'Gulberg', x: 250, z: 900, r: 1700, crowd: .45, traffic: .85, shops: only({ 0: 4, 4: 4, 5: 4, 2: 1, 9: 2 }, .5), amb: 'street', upscale: .85 },
  { id: 'packages', name: 'Packages Mall', x: 1038, z: 5960, r: 330, crowd: .8, traffic: .9, shops: only({ 0: 6, 9: 3, 5: 2 }), amb: 'mall', upscale: 1 },
  { id: 'emporium', name: 'Emporium Mall', x: -7511, z: 6432, r: 330, crowd: .8, traffic: .9, shops: only({ 0: 6, 9: 3, 5: 2 }), amb: 'mall', upscale: 1 },
  { id: 'ichhra', name: 'Ichhra Bazaar', x: -2290, z: -840, r: 330, crowd: .95, traffic: .9, shops: only({ 0: 7, 11: 6, 9: 3, 10: 2 }), amb: 'bazaar', upscale: .15 },
  { id: 'barkat', name: 'Barkat Market', x: -2271, z: 2775, r: 300, crowd: .75, traffic: .85, shops: only({ 4: 4, 1: 3, 5: 3, 8: 2, 3: 2 }, .4), amb: 'bazaar', upscale: .5 },
  { id: 'g1', name: 'G1 Market', x: -6100, z: 5456, r: 330, crowd: .75, traffic: .8, shops: only({ 0: 4, 4: 4, 1: 3, 5: 2, 9: 2 }, .4), amb: 'bazaar', upscale: .5 },
  { id: 'fortress', name: 'Fortress Stadium', x: 1880, z: -820, r: 360, crowd: .75, traffic: .8, shops: only({ 0: 5, 9: 3, 4: 3, 5: 2 }, .2), amb: 'street', upscale: .8 },
  { id: 'dha', name: 'DHA', x: 3100, z: 4700, r: 2500, crowd: .22, traffic: .6, shops: only({ 4: 3, 5: 3, 0: 3, 1: 3, 8: 2 }, .5), amb: 'quiet', upscale: 1 },
  { id: 'modeltown', name: 'Model Town', x: -1350, z: 4400, r: 1500, crowd: .25, traffic: .55, shops: only({ 1: 4, 4: 3, 8: 2, 6: 2 }, .6), amb: 'quiet', upscale: .85 },
  { id: 'johar', name: 'Johar Town', x: -6700, z: 5700, r: 2200, crowd: .42, traffic: .8, shops: only({ 1: 4, 4: 4, 0: 3, 3: 2, 8: 2 }, .7), amb: 'street', upscale: .55 },
];
const EMPTY = D.map(v => v);
export function zoneAt(x: number, z: number): Zone | null { let b: Zone | null = null, bs = 1; for (const q of ZONES) { const d = Math.hypot(x - q.x, z - q.z) / q.r; if (d < bs && (!b || q.r < b.r)) { b = q; bs = 1; } } return b; }
export const shopWeights = (x: number, z: number) => zoneAt(x, z)?.shops ?? EMPTY;
export function pickWeighted(w: number[], r: number) { let s = 0; for (const v of w) s += v; r *= s; for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return i; } return w.length - 1; }

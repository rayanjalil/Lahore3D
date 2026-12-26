// Clothes the player can buy, own and wear, and how a face plus a set of clothes becomes a character.
import type { BodyId, Look } from '../actors/people';
export type SlotId = 'outfit' | 'over' | 'head' | 'face' | 'feet';
export interface Wear { id: string; name: string; ur: string; price: number; slot: SlotId; sex: 'm' | 'f' | 'u'; parts: string[]; bare?: boolean; toes?: boolean; top?: number[]; bottom?: number[]; extra?: number[]; match?: boolean; art: string; note: string }
/** one piece of clothing you own */
export interface Garment { g: string; top: number; bottom: number; extra: number }
const PLAIN = [0xf1efe8, 0xe3dac4, 0xb9bcc0, 0x5b6067, 0x1d1f23, 0x27344f, 0x6f87a3, 0x7c7a5c, 0x6a4a34, 0xb7c4b1], SHIRT = [0xe8ecf0, 0x9db4cf, 0x4d6a93, 0x2a3446, 0xb9aa8d, 0x8a3b3b, 0x5e7f6c, 0x1f2329], TROU = [0x2b2d33, 0x4a4438, 0x6d6554, 0x23304a], JEAN = [0x2c3f5e, 0x4b658a, 0x1f2836, 0x6b7f98], LAWN = [0xb8325a, 0x1f8a8c, 0xd99a2b, 0x7a3b8f, 0x2f5fa8, 0xd0453b, 0x3f7f5a, 0xf0dfe0, 0x222a3a, 0xe56f9a], COAT = [0x1d1e21, 0x33363b, 0x26324a, 0x4a3a2c, 0x3f4a3c, 0x6a2430], HOOD = [0x16181b, 0x8d9298, 0x5a1a22, 0x1f2c47, 0x4a5238, 0xd9a441, 0xe9e0cc, 0x2f6f6a], HIDE = [0x141212, 0x3a2417, 0x4a1518, 0x6b4a2e], BOMB = [0x454b32, 0x17181a, 0x5a1a22, 0x1f2c47, 0xb7a27c], TEAM = [0x1d2b4d, 0x651a24, 0x1d4233, 0x17181a, 0xc9791f], NIGHT = [0x121316, 0x2a1c3d, 0x3c0f19, 0x0f2b2c, 0x1d2742], LINEN = [0xefe9da, 0xc9d2c0, 0xd9c7a8, 0xa9bccb, 0xe7d3cf], CAPS = [0x16181b, 0xe9e6dc, 0x9c1f2a, 0x1f2c47, 0x4a5238, 0xd9a441], SCARF = [0xf4f1ea, 0x1f2329, 0xb8325a, 0x1f8a8c, 0xd99a2b, 0x7a3b8f, 0x6a5a50];
const W = (id: string, name: string, ur: string, price: number, slot: SlotId, sex: Wear['sex'], parts: string, art: string, note: string, o: Partial<Wear> = {}): Wear => ({ id, name, ur, price, slot, sex, parts: parts ? parts.split(' ') : [], art, note, ...o });
export const WEARS: Record<string, Wear> = Object.fromEntries([
  W('suit_sk', 'Shalwar kameez', 'شلوار قمیض', 5800, 'outfit', 'm', 'kameez shalwar', 'kameez', 'Wash-and-wear, stitched and ready.', { top: PLAIN, match: true }),
  W('kurta', 'Kurta with jeans', 'کرتا', 4900, 'outfit', 'm', 'kurta denim', 'kurta', 'Light cotton, side pockets.', { top: PLAIN, bottom: JEAN }),
  W('shirt', 'Shirt and trousers', 'شرٹ پینٹ', 5400, 'outfit', 'm', 'shirt trouser', 'shirt', 'For the office on Mall Road.', { top: SHIRT, bottom: TROU }),
  W('polo', 'Polo and jeans', 'پولو شرٹ', 4600, 'outfit', 'm', 'polo denim', 'tee', 'Pique cotton.', { bare: true, top: SHIRT, bottom: JEAN }),
  W('tee', 'T-shirt and jeans', 'ٹی شرٹ', 3600, 'outfit', 'm', 'tee', 'tee', 'Easy fit.', { bare: true, top: SHIRT, bottom: JEAN }),
  W('stripes', 'Striped shirt', 'دھاری دار شرٹ', 3900, 'outfit', 'm', 'stripes', 'shirt', 'Worn open at the collar.', { top: [0x7a3038, 0x4d6a93, 0x2a3446, 0x5e7f6c, 0xb9aa8d], bottom: JEAN }),
  W('jacket', 'Winter jacket', 'جیکٹ', 8900, 'outfit', 'm', 'jacket', 'jacket', 'Lahore gets foggy in January.', { top: COAT, bottom: JEAN, extra: [0x7a3038, 0xf1efe8, 0x17181a] }),
  W('suit', 'Two-piece suit', 'کوٹ پینٹ', 24500, 'outfit', 'm', 'suit', 'suit', 'Tailored on MM Alam Road.', { top: [0x26282c, 0x1f2c47, 0x101114, 0x4a1822, 0xcfc4ab, 0x5b6067], bottom: TROU }),
  W('hoodie', 'Hoodie and jeans', 'ہوڈی', 6400, 'outfit', 'm', 'hoodie denim', 'jacket', 'Heavy fleece with a big front pocket.', { top: HOOD, bottom: JEAN }),
  W('leather', 'Leather jacket', 'لیدر جیکٹ', 18500, 'outfit', 'm', 'leather', 'jacket', 'Real hide from Kasur. It gets better with age.', { top: HIDE, bottom: [0x1f2836, 0x2c3f5e, 0x23262b], extra: [0xf1efe8, 0x17181a, 0x8d9298] }),
  W('bomber', 'Bomber jacket', 'بمبر جیکٹ', 11900, 'outfit', 'm', 'bomber', 'jacket', 'Padded, for late drives with the windows down.', { top: BOMB, bottom: JEAN, extra: [0x17181a, 0xf1efe8, 0x8d9298] }),
  W('varsity', 'Varsity jacket', 'ورسٹی جیکٹ', 13500, 'outfit', 'm', 'varsity', 'jacket', 'Wool body, pale sleeves. Everyone will ask which campus.', { top: TEAM, bottom: JEAN, extra: [0xeae4d4, 0xc9ccd0, 0xd9a441] }),
  W('denim', 'Denim jacket', 'ڈینم جیکٹ', 9800, 'outfit', 'm', 'jacket', 'jacket', 'Denim on denim, worn with confidence.', { top: [0x4f6d94, 0x31476a, 0x23262b, 0x8fa6bf], bottom: [0x23262b, 0x2c3f5e, 0x4b658a], extra: [0xf1efe8, 0x17181a, 0x8d9298] }),
  W('blackkurta', 'Kurta with white shalwar', 'کالا کرتا', 8600, 'outfit', 'm', 'kurta shalwar', 'kurta', 'Dark kurta, white shalwar. Made for evenings.', { top: NIGHT, bottom: [0xf1efe8, 0xf1efe8, 0x17181a] }),
  W('linen', 'Linen shirt and trousers', 'لینن سوٹ', 7800, 'outfit', 'm', 'shirt trouser', 'shirt', 'Creases, but on purpose.', { top: LINEN, bottom: [0xd9cdb4, 0xefe9da, 0x4a4438] }),
  W('tracks', 'Track suit', 'ٹریک سوٹ', 8900, 'outfit', 'm', 'hoodie trouser', 'jacket', 'Same colour from neck to ankle.', { top: HOOD, match: true }),
  W('cap', 'Baseball cap', 'کیپ', 1900, 'head', 'u', 'cap', 'topi', 'Curved brim, one size.', { extra: CAPS }),
  W('shades', 'Sunglasses', 'کالا چشمہ', 2900, 'face', 'u', 'shades', 'shades', 'Black frame, black glass, even at night.'),
  W('kicks', 'White sneakers', 'سفید سنیکر', 12500, 'feet', 'u', 'kicks', 'sneaker', 'Clean for exactly one day.'), W('kicksred', 'Red sneakers', 'سرخ سنیکر', 13900, 'feet', 'u', 'kicksred', 'sneaker', 'You will be seen.'),
  W('waistcoat', 'Waistcoat', 'واسکٹ', 4700, 'over', 'm', 'waistcoat', 'waistcoat', 'Goes over a kameez.', { extra: COAT }),
  W('topi', 'Topi', 'ٹوپی', 650, 'head', 'm', 'topi', 'topi', 'A round embroidered cap.', { extra: [0xf4f1ea, 0x8a2f34, 0x23304a, 0x1d1e21, 0x3f7f5a] }),
  W('lawnsuit', 'Lawn suit with dupatta', 'لان سوٹ', 6900, 'outfit', 'f', 'kameez dupatta shalwar', 'kameez', 'Block printed.', { top: LAWN, bottom: SCARF, extra: LAWN }),
  W('printsuit', 'Printed suit', 'پرنٹڈ سوٹ', 6200, 'outfit', 'f', 'kameez2 scarf shalwar', 'kameez', 'With a light scarf.', { top: LAWN, bottom: SCARF, extra: SCARF }),
  W('kurti', 'Kurti and jeans', 'کرتی', 4700, 'outfit', 'f', 'kurti jeans', 'kurta', 'Short and airy.', { top: LAWN, bottom: JEAN }),
  W('abaya', 'Abaya', 'عبایا', 7400, 'outfit', 'f', 'abaya', 'abaya', 'Soft crepe with a clean fall.', { top: [0x15161a, 0x26324a, 0x3a3440, 0x4a3a2c] }),
  W('veil', 'Headscarf', 'دوپٹہ', 900, 'head', 'f', 'veil', 'scarf', 'Viscose, two metres.', { extra: SCARF }),
  W('chappal', 'Rubber chappal', 'ہوائی چپل', 450, 'feet', 'm', 'chappal', 'flipflop', 'Every house has a pair by the door.', { toes: true }),
  W('brogue', 'Leather brogues', 'بروگ', 9800, 'feet', 'm', 'brogue', 'shoe', 'Tan, resoleable.'),
  W('oxford', 'Oxford shoes', 'جوتے', 8600, 'feet', 'm', 'oxford', 'shoe', 'For weddings and interviews.'),
  W('sneaker', 'Trainers', 'سنیکر', 6900, 'feet', 'u', 'sneaker', 'sneaker', 'Made for walking the city.'),
  W('sandal', 'Sandals', 'سینڈل', 3200, 'feet', 'f', 'sandal', 'chappal', 'Flat, with a soft strap.', { toes: true }),
].map(w => [w.id, w]));
export const wearsFor = (shop: number) => Object.values(WEARS).filter(w => (shop === 9 ? w.slot === 'feet' : shop === 0 ? w.slot !== 'feet' : false));
export interface Face { sex: 'm' | 'f'; body: BodyId; head: string; hair: string; tone: number; hairCol: number }
export const FACES: { sex: 'm' | 'f'; body: BodyId; head: string; skin: string; name: string }[] = [
  { sex: 'm', body: 'm', head: 'head_a', skin: 'skin_m1', name: 'Face 1' }, { sex: 'm', body: 'm', head: 'head_b', skin: 'skin_m2', name: 'Face 2' }, { sex: 'm', body: 'm', head: 'head_c', skin: 'skin_m3', name: 'Face 3' },
  { sex: 'f', body: 'f', head: 'head_a', skin: 'skin_f1', name: 'Face 4' }, { sex: 'f', body: 'f', head: 'head_b', skin: 'skin_f2', name: 'Face 5' },
  { sex: 'm', body: 'm', head: 'head_d', skin: 'skin_m4', name: 'Face 6' }, { sex: 'm', body: 'm', head: 'head_e', skin: 'skin_m4', name: 'Face 7' }, { sex: 'm', body: 'm', head: 'head_f', skin: 'skin_m5', name: 'Face 8' }, { sex: 'm', body: 'm', head: 'head_g', skin: 'skin_m5', name: 'Face 9' }, { sex: 'm', body: 'm', head: 'head_h', skin: 'skin_m4', name: 'Face 10' },
  { sex: 'f', body: 'f', head: 'head_d', skin: 'skin_f3', name: 'Face 11' }, { sex: 'f', body: 'f', head: 'head_e', skin: 'skin_f4', name: 'Face 12' }, { sex: 'f', body: 'f', head: 'head_f', skin: 'skin_f3', name: 'Face 13' }, { sex: 'f', body: 'f', head: 'head_g', skin: 'skin_f4', name: 'Face 14' }, { sex: 'f', body: 'f', head: 'head_h', skin: 'skin_f3', name: 'Face 15' },
];
/** hairstyles by name; a buzz cut is the painted scalp by itself */
export const HAIR: Record<'m' | 'f', [string, string][]> = {
  m: [['hair_curls', 'Fluffy curls'], ['hair_curtains', 'Curtains'], ['hair_crop', 'Textured crop'], ['hair_mullet', 'Mullet'], ['hair_none', 'Buzz cut'], ['hair_slick', 'Side sweep'], ['hair_quiff', 'Spiky quiff'], ['hair_waves', 'Waves'], ['hair_wolf', 'Long layers'], ['hair_bun', 'Man bun'], ['hair_messy', 'Messy'], ['hair_short1', 'Side part'], ['hair_short2', 'Short'], ['hair_short3', 'Classic'], ['hair_short4', 'Neat']],
  f: [['hair_layers', 'Curtain layers'], ['hair_wolf', 'Wolf cut'], ['hair_cloud', 'Cloud curls'], ['hair_fringe', 'Full fringe'], ['hair_blowout', 'Blowout'], ['hair_swoop', 'Swept waves'], ['hair_lob', 'Lob'], ['hair_bob', 'Bob with bangs'], ['hair_shag', 'Shag'], ['hair_bun', 'Messy bun'], ['hair_afro', 'Space buns'], ['hair_long1', 'Long'], ['hair_ponytail1', 'Ponytail'], ['hair_braid1', 'Braid']],
};
export const HAIR_COLOURS = [0x14100e, 0x241a15, 0x3a2418, 0x5a3420, 0x8a8a86, /* dyed */ 0xd9c08a, 0xb8b4ae, 0x9a3f16, 0x6a1020, 0xc65a8e, 0x5a3a96, 0x24509e, 0x1f7a62];
export interface Worn { outfit: Garment; over: Garment | null; head: Garment | null; face?: Garment | null; feet: Garment }
/** build the renderable character and its packed dyes from a face and clothes */
export function compose(f: Face, w: Worn): { look: Look; dye: Uint32Array } {
  const o = WEARS[w.outfit.g], ft = WEARS[w.feet.g], hd = w.head && (WEARS[w.head.g].sex === f.sex || WEARS[w.head.g].sex === 'u') ? w.head : null, cap = hd?.g === 'cap', ov = w.over && o.parts.includes('kameez') && f.sex === 'm' ? w.over : null;
  const parts = [f.head, hd ? WEARS[hd.g].parts[0] : f.hair, o.bare ? 'arms' : 'hands', ...o.parts, ...(ov ? WEARS[ov.g].parts : []), ...(w.face ? WEARS[w.face.g].parts : []), ...(ft.toes ? ['feet'] : []), ...ft.parts].filter(p => p !== 'hair_none'), skin = FACES.find(q => q.sex === f.sex && q.head === f.head)?.skin ?? 'skin_m1';
  const top = w.outfit.top, bottom = o.match ? top : w.outfit.bottom, extra = ov ? ov.extra : hd && !cap ? hd.extra : w.outfit.extra, p = [0xf5efe2, 0xe2b23a, 0xffffff, 0xd8436a][(top >> 4) & 3];
  return { look: { id: 'player', body: f.body, skin, parts }, dye: new Uint32Array([(((f.tone & 255) << 24) | top) >>> 0, ((((p >> 16) & 255) << 24) | bottom) >>> 0, ((((p >> 8) & 255) << 24) | extra) >>> 0, (((p & 255) << 24) | (cap ? hd!.extra : f.hairCol)) >>> 0]) };
}
/** a garment in given colours; missing ones fall back to the first of its palette */
export function garment(id: string, top?: number, bottom?: number, extra?: number): Garment { const w = WEARS[id]; return { g: id, top: top ?? w.top?.[0] ?? 0xf1efe8, bottom: bottom ?? w.bottom?.[0] ?? 0x2b2d33, extra: extra ?? w.extra?.[0] ?? 0xf1efe8 }; }
export const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

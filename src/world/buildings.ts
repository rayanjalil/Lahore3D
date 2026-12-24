// Procedural architecture on real footprints. Every building in the city is generated from its surveyed outline, height and style class.
import { K, L, Mesher, WIN, inPoly, inset, type RGB } from './mesher';
import { clamp, F32, hash } from '../core/util';
import { pickWeighted, Shop } from './zones';

export const enum I { AC, Tank, TankBox, Dish, Crate, Sacks, Chair, Table, Stool, Bin, Bike, Moto, Car, Pot, Shrub, LPG, Bench, Barrel, Cart, Clothes, Fruit, Fan, Trash, PowerBox, Transformer, Tyre, Pots, TeaSet, Umbrella, Charpai, Kiosk, ParkBench, N }
export interface ShopInfo { x: number; y: number; z: number; yaw: number; w: number; d: number; type: number; cell: number; open: boolean; up: number; kx: number; kz: number; h: number }
export interface RoadHit { d: number; cls: number; nx: number; nz: number; e: number }
export interface BCtx {
  M: Mesher; col: F32; lod: number; /** for phones and weak laptops: the same houses from fewer pieces */ lite: boolean; road(x: number, z: number, r: number): RoadHit | null; blocked(x: number, z: number, skip: number): boolean; id: number;
  weights: number[]; upscale: number; bazaar: boolean; inst: number[][]; shops: ShopInfo[]; glow: number[]; doors: number[]; T(x: number, z: number): number;
}
const PAINT: RGB[] = [[236, 224, 200], [231, 227, 216], [232, 210, 166], [222, 188, 156], [210, 172, 158], [196, 204, 176], [182, 198, 204], [188, 186, 180], [212, 192, 160], [240, 238, 232], [214, 200, 178], [198, 168, 132], [170, 184, 176], [226, 204, 190], [205, 160, 110], [150, 176, 190]];
const TRIM: RGB[] = [[240, 236, 226], [150, 96, 66], [96, 104, 104], [168, 62, 48], [72, 104, 88], [226, 196, 120], [70, 86, 118]];
const DOORC: RGB[] = [[70, 58, 46], [52, 74, 66], [120, 50, 40], [60, 66, 78], [30, 32, 34], [128, 104, 70], [44, 74, 104], [150, 146, 138]];
const TANKC: RGB[] = [[54, 104, 160], [34, 36, 38], [222, 214, 190], [70, 128, 172]];
const shade = (c: RGB, k: number): RGB => [clamp(c[0] * k, 0, 255), clamp(c[1] * k, 0, 255), clamp(c[2] * k, 0, 255)];
export const sh = (x: number, a: number, b: number) => hash(x, a, b);
/** same formula as the shader: rectangle of window (i,j) inside its bay, or null */
export function winRect(kind: number, seed: number, bay: number, fh: number, i: number, j: number): [number, number, number, number] | null {
  const w = WIN[kind]; if (!w || hash(seed * 7 + 3, i, j) >= w[0]) return null; const s1 = hash(seed, 11), s2 = hash(seed, 12), W = Math.min(bay * w[1], w[2] + w[3] * s1), H = Math.min(fh - w[6] - w[7], w[4] + w[5] * s2); if (H < .3) return null; return [bay / 2 - W / 2, w[6], bay / 2 + W / 2, w[6] + H];
}
interface Look { front: [number, RGB]; side: [number, RGB]; trim: RGB; kF: number; kS: number; bay: number; fh: number; par: number; roof: [number, RGB]; shops: number; balc: number; gate: boolean }
function look(style: number, s: (k: number) => number, up: number): Look {
  const paint = shade(PAINT[Math.floor(s(1) * PAINT.length)], .9 + s(2) * .16), grey: RGB = shade([176, 170, 160], .85 + s(3) * .3), brick: RGB = shade([255, 250, 244], .82 + s(4) * .26), trim = TRIM[Math.floor(s(5) * TRIM.length)];
  const plaster = s(6) < .55 ? L.Plaster : s(6) < .8 ? L.OldPlaster : L.Concrete, conc: [number, RGB] = [L.Concrete, shade([200, 192, 178], .8 + s(7) * .3)], rb: [number, RGB] = [L.RawBrick, brick];
  const roof: [number, RGB] = s(8) < .5 ? [L.Concrete, shade([190, 178, 158], .85 + s(9) * .25)] : [L.BrickFloor, shade([236, 214, 190], .85 + s(9) * .3)];
  const base: Look = { front: [plaster, paint], side: rb, trim, kF: K.House, kS: K.Vent, bay: 2.9 + s(10), fh: 3.25, par: .95 + s(11) * .35, roof, shops: 0, balc: .3, gate: true };
  switch (style) {
    case 1: return { ...base, front: up > .5 ? [L.Plaster, shade([[196, 92, 70], [226, 178, 92], [92, 150, 148], [214, 200, 176], [170, 84, 88], [118, 150, 108], [232, 206, 150], [96, 126, 166]][Math.floor(s(1) * 8)] as unknown as RGB, .95 + s(2) * .12)] : s(12) < .5 ? [L.MughalBrick, shade([255, 246, 236], .85 + s(4) * .3)] : s(12) < .8 ? [L.BrokenPlaster, paint] : [L.Peeled, shade([255, 250, 240], 1)], side: [L.MughalBrick, brick], kF: K.OldCity, bay: 1.9 + s(10) * .6, fh: 3.4, shops: .62, balc: .6, par: 1.1 + s(11) * .5, gate: false };
    case 2: return { ...base, front: s(12) < .3 ? conc : [s(6) < .4 ? L.OldPlaster : s(6) < .6 ? L.BrokenPlaster : L.Plaster, paint], kF: s(13) < .5 ? K.House : K.HouseWide, shops: .97, balc: .38, bay: 2.7 + s(10) };
    case 3: return { ...base, front: s(12) < .72 ? [L.Plaster, shade(PAINT[[0, 1, 9, 1, 8, 10, 9, 7][Math.floor(s(1) * 8)]], .94 + s(2) * .1)] : s(12) < .88 ? [L.RedBrick, brick] : [L.Stone, shade([255, 246, 230], 1)], side: s(14) < .75 ? [L.Plaster, shade(PAINT[[0, 1, 9, 1, 8, 10, 9, 7][Math.floor(s(1) * 8)]], .94 + s(2) * .1)] : rb, kF: K.Villa, kS: K.House, bay: 3.4 + s(10) * 1.2, fh: 3.4, balc: .55, trim: s(15) < .5 ? [70, 66, 62] : trim };
    case 4: return { ...base, front: s(12) < .55 ? [L.Paint, shade([[120, 132, 140], [70, 78, 84], [190, 186, 178], [150, 84, 60], [60, 86, 110]][Math.floor(s(1) * 5)] as unknown as RGB, 1)] : [L.Tile, shade([214, 206, 190], .9 + s(2) * .15)], side: s(14) < .6 ? conc : rb, kF: s(13) < .6 ? K.Curtain : K.HouseWide, kS: K.House, bay: 1.5 + s(10) * .6, fh: 3.5, shops: .85, balc: 0, gate: false };
    case 5: return { ...base, front: s(12) < .6 ? rb : conc, kF: K.Shed, kS: K.Shed, bay: 4.5, fh: 5, balc: 0, par: .3, roof: [L.Corrugated, shade([190, 196, 200], .8 + s(9) * .4)] };
    case 6: return { ...base, front: s(12) < .5 ? [L.RedBrick, brick] : [L.Plaster, shade([226, 216, 190], .95)], side: s(12) < .5 ? [L.RedBrick, brick] : [L.Plaster, shade([226, 216, 190], .95)], kF: K.Institute, kS: K.Institute, bay: 3.3, fh: 3.7, balc: 0 };
    case 7: return { ...base, front: s(12) < .5 ? rb : s(12) < .78 ? [L.Concrete, grey] : [s(6) < .5 ? L.Plaster : L.BrokenPlaster, paint], shops: .1, balc: .34, roof: s(8) < .6 ? [L.BrickFloor, shade([240, 214, 190], .85 + s(9) * .3)] : roof };
    case 8: return { ...base, front: [L.RedBrick, shade([255, 236, 224], .95)], side: [L.RedBrick, shade([255, 236, 224], .95)], trim: [238, 230, 212], kF: K.Colonial, kS: K.Colonial, bay: 3.4, fh: 4.6, balc: 0, par: 1.3, gate: false };
    case 9: return { ...base, front: [L.Plaster, s(12) < .6 ? [240, 238, 230] : [226, 214, 184]], side: [L.Plaster, [232, 228, 216]], trim: s(5) < .5 ? [44, 116, 84] : [228, 222, 206], kF: K.Mosque, kS: K.House, bay: 3, fh: 4.4, balc: 0, par: 1, gate: false };
    case 10: return { ...base, front: [L.Plaster, shade([232, 220, 196], .9 + s(2) * .15)], side: [L.Plaster, shade([226, 214, 190], .92)], kF: K.Flats, kS: K.House, bay: 3.6, fh: 3.1, balc: 1 };
    case 11: return { ...base, front: s(12) < .7 ? rb : [L.BrokenPlaster, paint], kF: K.Vent, balc: 0, par: .35, gate: s(16) < .4 };
    case 12: return { ...base, front: [L.MughalBrick, [255, 236, 222]], side: [L.MughalBrick, [255, 236, 222]], trim: [186, 110, 84], kF: K.Mosque, kS: K.Mosque, bay: 3.2, fh: 4.2, balc: 0, par: 1, roof: [L.BrickFloor, [255, 236, 220]], gate: false };
  }
  if (up > .7) base.side = [L.Plaster, paint]; return { ...base, shops: .3 };
}

/** big blocks get proper elevations on every side */
function grand(l: Look, s: (k: number) => number, style: number) { const p = shade(PAINT[[0, 1, 9, 8, 7, 1, 9, 2][Math.floor(s(1) * 8)]], .92 + s(2) * .12), r = s(30), w: [number, RGB] = r < .55 ? [L.Plaster, p] : r < .72 ? [L.Concrete, shade([206, 200, 190], .9 + s(3) * .15)] : r < .9 ? [L.RedBrick, shade([255, 246, 238], .85 + s(4) * .15)] : [L.OldPlaster, p]; if (style !== 4) l.front = w; l.side = r < .55 && s(31) < .3 ? [L.Plaster, shade(p, .94)] : w; l.kS = s(32) < .5 ? K.Institute : s(32) < .8 ? K.House : K.HouseWide; if (style === 7 || style === 11 || style === 0) l.kF = l.kS; l.bay = Math.max(style === 4 ? 1.5 : 3, l.bay); if (s(33) < .55) l.roof = [L.FloorConc, shade([206, 198, 186], .9 + s(9) * .15)]; }
export function building(C: BCtx, ring: number[], h: number, style: number, seed: number, y: number) {
  const M = C.M, n = ring.length / 2, s = (k: number) => hash(seed, k, 77), near = C.lod === 0; if (n < 3) return; let ar = 0; for (let i = 0, j = n - 1; i < n; j = i++) ar += ring[2 * j] * ring[2 * i + 1] - ring[2 * i] * ring[2 * j + 1]; const big = Math.abs(ar) / 2 > 330 && [0, 2, 4, 7, 10, 11].includes(style), lk = look(style, s, C.upscale); if (big) grand(lk, s, style); const u8 = Math.floor(s(20) * 256);
  let cx = 0, cz = 0; for (let i = 0; i < n; i++) { cx += ring[2 * i] / n; cz += ring[2 * i + 1] / n; }
  h = Math.max(2.8, h); if (style === 5) return shed(C, ring, h, lk, u8, y, cx, cz);
  const col = (...v: number[]) => { if (!near) return; C.col.need(v.length); for (const q of v) C.col.a[C.col.n++] = q; };
  const colW = (ax: number, az: number, bx: number, bz: number, y0: number, y1: number) => col(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az);
  const mat = (m: [number, RGB]) => { M.mat(m[0], m[1]); M.seed = u8; return M; };
  // classify edges
  const E: { x: number; z: number; ex: number; ez: number; l: number; street: RoadHit | null; party: boolean; shop: boolean }[] = []; let best = -1, bestS = 0, anyShop = false;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, x = ring[2 * i], z = ring[2 * i + 1], l = Math.hypot(ring[2 * j] - x, ring[2 * j + 1] - z); if (l < .05) continue; const ex = (ring[2 * j] - x) / l, ez = (ring[2 * j + 1] - z) / l, nx = ez, nz = -ex; let hit = 0;
    for (const t of l > 5 ? [.2, .5, .8] : [.5]) if (C.blocked(x + ex * l * t + nx * .8, z + ez * l * t + nz * .8, C.id)) hit++;
    const party = hit * 2 > (l > 5 ? 3 : 1), r = party || l < 1.6 ? null : C.road(x + ex * l * .5 + nx * .6, z + ez * l * .5 + nz * .6, 11), street = r && r.nx * nx + r.nz * nz > .45 ? r : null;
    const shop = !!street && l > 2.7 && h > 2.75 && street.d < 6 && (hash(seed, 40) < lk.shops * (street.cls <= 4 || C.bazaar ? 1 : street.cls <= 6 ? .55 : .3) || (C.bazaar && (style === 7 || style === 0) && hash(seed, 41) < .7)); anyShop ||= shop;
    E.push({ x, z, ex, ez, l, street, party, shop }); const sc = street ? l * (12 - street.d) : 0; if (sc > bestS) { bestS = sc; best = E.length - 1; }
  }
  const gf = anyShop ? clamp(3.5 + s(21) * .5, 3, Math.max(3, h * .72)) : 0, body = h - gf, floors = Math.max(anyShop && h - gf < 1.6 ? 0 : 1, Math.round(body / lk.fh)), fh = floors ? body / floors : 0, top = h + lk.par, B = .6;
  E.forEach((e, ei) => {
    const { x, z, ex, ez, l } = e, nx = ez, nz = -ex, P = (t: number, d = 0): [number, number] => [x + ex * t - nx * d, z + ez * t - nz * d], x1 = x + ex * l, z1 = z + ez * l, front = !!e.street, m = front ? lk.front : lk.side, nb = Math.max(1, Math.round(l / (front ? lk.bay : lk.bay * 1.15))), bay = l / nb;
    const kind = e.party || l < 1.4 ? K.None : front ? lk.kF : style === 3 || style === 6 || style >= 8 ? lk.kS : l > 3 ? lk.kS : K.None;
    if (e.party && near) { mat(lk.side).wall(x, z, x1, z1, y - B, y + top, 0, l, -B, top); colW(x, z, x1, z1, y - B, y + top); return; }
    let base = 0;
    if (gf) { if (e.shop) { base = gf; shopRow(C, e, l, gf, seed + ei * 131, y, m, u8, ring, lk, floors); } else { base = gf; mat(m).win(K.None, 0, 0, 0); M.wall(x, z, x1, z1, y - B, y + gf, 0, l, -B, gf); colW(x, z, x1, z1, y - B, y + gf); if (front && l > 2 && near) door(C, P, l * .5, 1.1, 2.2, y, DOORC[u8 % 8], nx, nz, false); } }
    let gb = -1;
    if (!gf && front && ei === best && l > 1.8 && !(style === 3 && e.street!.d > 2.2)) { // gate or door in the ground floor
      gb = Math.floor(hash(seed, 50) * nb); const gate = lk.gate && bay > 2.5, gw = gate ? Math.min(bay - .3, 3.2) : Math.min(1.15, bay - .3), gh = gate ? 2.35 : 2.2, g0 = (gb + .5) * bay - gw / 2, g1 = g0 + gw, gt = gh;
      const W = (a: number, b: number, lo: number, hi: number) => { mat(m).win(kind, bay, fh, floors, 0, gb + 1); const [ax, az] = P(a), [bx, bz] = P(b); M.wall(ax, az, bx, bz, y + lo, y + hi, a, b, lo, hi); };
      W(0, g0, -B, h); W(g1, l, -B, h); W(g0, g1, gt, h); colW(x, z, x1, z1, y - B, y + top); door(C, P, (g0 + g1) / 2, gw, gh, y, DOORC[Math.floor(hash(seed, 51) * 8)], nx, nz, gate); if (near && gate) C.doors.push(...P((g0 + g1) / 2, -.6), y, Math.atan2(nx, nz));
    } else if (floors) { mat(m).win(kind, bay, fh, floors); M.wall(x, z, x1, z1, y + base - (base ? 0 : B), y + h, 0, l, base ? 0 : -B, body); colW(x, z, x1, z1, y + base - (base ? 0 : B), y + top); }
    // parapet front, with coloured band
    mat(front && s(22) < .35 ? [L.Plaster, lk.trim] : m).win(K.None, 0, 0, 0); M.wall(x, z, x1, z1, y + h, y + top, 0, l, h, top);
    if (!near) return;
    if (big && !e.party && l > 9 && h > 6 && s(34) < .7) { mat([L.Concrete, shade(lk.trim[0] > 150 ? lk.trim : [206, 198, 184], 1)]); const st = Math.max(1, Math.round(6.5 / bay)); for (let k = 0; k <= nb; k += st) { const p = P(Math.min(l - .2, Math.max(.2, k * bay)), -.09); M.box(p[0], y + base, p[1], .36, h - base, .2, Math.atan2(nx, nz), 7); } }
    if (floors && !e.party) { mat([L.Concrete, shade(m[1], .86)]); for (let j = front ? 1 : floors; j <= floors; j++) if (style !== 4 && (style === 7 || s(23) < .5 || j === floors)) ledge(M, P, 0, l, y + base + j * fh - .09, .16, front ? .09 : .04, nx, nz, ex, ez, C.lite); }
    if (!front || !floors) return;
    const j0 = base ? 0 : 1, isOld = style === 1, tc = lk.trim, wk = kind;
    if (wk === K.Curtain) { mat([L.Metal, [120, 124, 126]]); return; }
    const bal = hash(seed, 60) < lk.balc && l > 2.4, bA = bal ? Math.floor(hash(seed, 61) * Math.max(1, nb - 1)) : -1, bB = bal ? (hash(seed, 62) < .5 ? nb - 1 : Math.min(nb - 1, bA + 1)) : -2, bd = Math.min(1.25, .8 + s(24) * .5, Math.max(.45, e.street!.d - .3)), bars = s(25) < .6;
    for (let j = 0; j < floors; j++) for (let i = 0; i < nb; i++) {
      const yb = y + base + j * fh, inB = bal && j >= j0 && i >= bA && i <= bB && style !== 6 && style !== 9; if (j < j0 && i === gb) continue; const r = winRect(wk, u8, bay, fh, i, j); const c0 = i * bay;
      if (r && !inB && style !== 9 && style !== 12) { const jh = isOld && hash(seed, i, j + 70) < .3 && j >= j0; if (jh) jharoka(C, P, c0 + r[0] - .12, c0 + r[2] + .12, yb + .25, Math.min(fh - .3, r[3] + .35), .55, nx, nz, ex, ez, hash(seed, 71)); else if (style !== 8 || s(26) < .3) { mat([L.Concrete, shade(tc, .95)]); ledge(M, P, c0 + r[0] - .18, c0 + r[2] + .18, yb + r[3] + .14, .07, style === 3 ? .3 : .45, nx, nz, ex, ez, C.lite); } else { mat([L.Plaster, tc]); ledge(M, P, c0 + r[0] - .15, c0 + r[2] + .15, yb + r[1] - .16, .12, .12, nx, nz, ex, ez, C.lite); } }
      if (inB && i === bA) balcony(C, P, bA * bay + .1, (bB + 1) * bay - .1, yb, bd, bars, m, tc, nx, nz, ex, ez, u8, isOld);
      if (style !== 9 && style !== 12 && hash(seed, i, j + 90) < (style === 4 ? .5 : style === 2 ? .3 : .16) && (j || base)) { const [ax, az] = P(c0 + bay - .45, -.36); C.inst[I.AC].push(ax, yb + .35 + hash(i, j, seed) * .4, az, Math.atan2(nx, nz), 1); }
    }
    if (s(27) < .5 && l > 3) { const [px, pz] = P(.18, -.09); mat([L.Paint, [200, 196, 186]]); M.bar(px, y + .1, pz, px, y + h, pz, .055, 5); }
    if (style === 4 && ei === best && l > 8 && s(28) < .8 && h > 7) billboard(C, P, l, y + top + .4, Math.min(l * .8, 11), nx, nz, Math.floor(hash(seed, 63) * 16));
  });
  // roof + parapet inside
  mat(lk.roof); M.poly(ring, y + h); if (near) { const b = M.idx.n; for (let k = b - (n - 2) * 3; k < b; k += 3) { if (k < 0) continue; const I0 = M.idx.a, p = M.pos.a; for (const v of [I0[k], I0[k + 1], I0[k + 2]]) col(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); } }
  if (lk.par > .2) { const q = inset(ring, .16), good = q.every(v => isFinite(v)); if (good) for (let i = 0; i < n; i++) { const j = (i + 1) % n; mat([lk.side[0], shade(lk.side[1], .92)]); M.wall(q[2 * j], q[2 * j + 1], q[2 * i], q[2 * i + 1], y + h, y + top); if (near || lk.par > .8) { mat([L.Concrete, shade([206, 198, 184], .95)]); const k = M.v(ring[2 * i], y + top, ring[2 * i + 1], 0, 1, 0, 0, 0); M.v(ring[2 * j], y + top, ring[2 * j + 1], 0, 1, 0, 2, 0); M.v(q[2 * j], y + top, q[2 * j + 1], 0, 1, 0, 2, .2); M.v(q[2 * i], y + top, q[2 * i + 1], 0, 1, 0, 0, .2); M.quadI(k, k + 3, k + 2, k + 1); } } }
  if (style === 9) mosque(C, ring, E, best, y, h, top, seed, lk); else if (style !== 12) roofStuff(C, ring, E, best, y, h, seed, style, lk, cx, cz);
}

type PF = (t: number, d?: number) => [number, number];
/** thin horizontal slab hugging a wall */
function ledge(M: Mesher, P: PF, a: number, b: number, y: number, t: number, d: number, nx: number, nz: number, ex: number, ez: number, lite = false) {
  const A = P(a), B = P(b), C = P(b, -d), D = P(a, -d), q = (...v: number[]) => M.quad(v);
  const was = M.thick; if (b - a < 40 && d < .7) M.thick = Math.max(t, d * .3); q(C[0], y, C[1], D[0], y, D[1], D[0], y + t, D[1], C[0], y + t, C[1]); if (!lite || d > .5) q(C[0], y + t, C[1], D[0], y + t, D[1], A[0], y + t, A[1], B[0], y + t, B[1]); if (!lite || d > .1) q(B[0], y, B[1], A[0], y, A[1], D[0], y, D[1], C[0], y, C[1]);
  if (d > .15 && !lite) { q(D[0], y, D[1], A[0], y, A[1], A[0], y + t, A[1], D[0], y + t, D[1]); q(B[0], y, B[1], C[0], y, C[1], C[0], y + t, C[1], B[0], y + t, B[1]); } M.thick = was;
}
function door(C: BCtx, P: PF, t: number, w: number, h: number, y: number, c: RGB, nx: number, nz: number, gate: boolean) {
  const M = C.M, a = t - w / 2, b = t + w / 2, [ax, az] = P(a, .02), [bx, bz] = P(b, .02); if (C.lod) { M.mat(L.Paint, c).win(gate ? K.Gate : K.Door, w, h, 1); const p = P(a, -.03), q = P(b, -.03); M.wall(p[0], p[1], q[0], q[1], y - .05, y + h, 0, w, 0, h); return; }
  const p = P(a, .24), q = P(b, .24), o0 = P(a), o1 = P(b); M.mat(L.Paint, c).win(gate ? K.Gate : K.Door, w, h, 1); M.wall(p[0], p[1], q[0], q[1], y - .1, y + h, 0, w, 0, h);
  M.mat(L.Concrete, [190, 182, 170]); M.wall(o0[0], o0[1], p[0], p[1], y - .1, y + h); M.wall(q[0], q[1], o1[0], o1[1], y - .1, y + h); M.quad([p[0], y + h, p[1], q[0], y + h, q[1], o1[0], y + h, o1[1], o0[0], y + h, o0[1]]);
  if (gate) { const k = P(a, -.7), k2 = P(b, -.7); M.mat(L.Concrete, [180, 172, 160]); M.quad([k2[0], y - .02, k2[1], k[0], y - .02, k[1], o0[0], y + .14, o0[1], o1[0], y + .14, o1[1]]); }
}
function balcony(C: BCtx, P: PF, a: number, b: number, y: number, d: number, bars: boolean, m: [number, RGB], tc: RGB, nx: number, nz: number, ex: number, ez: number, seed: number, old: boolean) {
  const M = C.M; M.mat(L.Concrete, shade(tc, .92)); ledge(M, P, a, b, y - .12, .14, d, nx, nz, ex, ez, C.lite); const A = P(a, 0), B = P(b, 0), O = P(b, -d), D = P(a, -d), h = 1;
  const seg = (p: [number, number], q: [number, number]) => { if (bars) { M.mat(L.Grill, old ? [96, 66, 40] : tc).win(0, 0, 0, 0, old ? 1 : 0); const l = Math.hypot(q[0] - p[0], q[1] - p[1]); M.wall(p[0], p[1], q[0], q[1], y + .02, y + h, 0, l, 0, h); if (C.lite) return; M.wall(q[0], q[1], p[0], p[1], y + .02, y + h, 0, l, 0, h); M.mat(old ? L.Wood : L.Metal, old ? [150, 100, 70] : [90, 90, 92]); M.bar(p[0], y + h, p[1], q[0], y + h, q[1], .035, 4); } else { M.mat(m[0], m[1]); M.wall(p[0], p[1], q[0], q[1], y, y + h); if (!C.lite) M.wall(q[0], q[1], p[0], p[1], y, y + h); } };
  // outer faces run in footprint order so normals point away from the building
  seg(A, D); seg(D, O); seg(O, B);
  if (hash(seed, 5) < .4) { M.mat(L.Fabric, [[190, 60, 50], [230, 220, 200], [60, 110, 150], [220, 170, 60]][seed % 4] as unknown as RGB); const p = P(a + .3, -d - .03), q = P(Math.min(b - .2, a + 1.3), -d - .03); M.wall(p[0], p[1], q[0], q[1], y + .35, y + h + .02); }
}
function jharoka(C: BCtx, P: PF, a: number, b: number, y: number, h: number, d: number, nx: number, nz: number, ex: number, ez: number, r: number) {
  const M = C.M, w: RGB = shade([[190, 130, 88], [110, 150, 120], [170, 110, 90], [120, 140, 160]][Math.floor(r * 4)] as unknown as RGB, 1), A = P(a), B = P(b), O = P(b, -d), D = P(a, -d);
  M.mat(L.Wood, w).win(K.OldCity, Math.max(.7, (b - a) / Math.max(1, Math.round((b - a) / .8))), h, 1); const l = b - a; M.wall(D[0], D[1], O[0], O[1], y, y + h, 0, l, 0, h); M.mat(L.Wood, w); M.wall(A[0], A[1], D[0], D[1], y, y + h); M.wall(O[0], O[1], B[0], B[1], y, y + h);
  M.mat(L.Wood, shade(w, .8)); ledge(M, P, a - .12, b + .12, y + h, .08, d + .22, nx, nz, ex, ez, C.lite); ledge(M, P, a, b, y - .1, .1, d, nx, nz, ex, ez, C.lite); if (!C.lite) for (const t of [a + .08, b - .08]) { const p = P(t, .02), q = P(t, -d + .05); M.bar(p[0], y - .7, p[1], q[0], y - .08, q[1], .05, 4); }
}
export function billboard(C: BCtx, P: PF, l: number, y: number, w: number, nx: number, nz: number, ad: number) {
  const M = C.M, h = w * .5, a = P(l / 2 - w / 2, .35), b = P(l / 2 + w / 2, .35), u = (ad % 4) / 4, v = Math.floor(ad / 4) / 4; M.mat(L.Ad, [255, 255, 255]).flags = 1; M.face(a[0], a[1], b[0], b[1], y, y + h, .1, u, v, u + .25, v + .25); M.mat(L.Metal, [92, 90, 86]); M.wall(b[0], b[1], a[0], a[1], y, y + h);
  for (let k = 0; k <= 3; k++) { const p = P(l / 2 - w / 2 + (w * k) / 3, .45), q = P(l / 2 - w / 2 + (w * k) / 3, 1.6); M.bar(p[0], y - 1.4, p[1], p[0], y + h, p[1], .06, 4); M.bar(q[0], y - 1.4, q[1], p[0], y + h * .8, p[1], .045, 4); }
}

/** open, walk-in shops along a street edge */
function shopRow(C: BCtx, e: { x: number; z: number; ex: number; ez: number; l: number; street: RoadHit | null }, l: number, gf: number, seed: number, y: number, m: [number, RGB], u8: number, ring: number[], lk: Look, floors: number) {
  const M = C.M, near = C.lod === 0, { x, z, ex, ez } = e, nx = ez, nz = -ex, P: PF = (t, d = 0) => [x + ex * t - nx * d, z + ez * t - nz * d], n = Math.max(1, Math.floor((l - .3) / (3 + hash(seed, 1) * 1.3))), w = l / n, yawIn = Math.atan2(-ez, ex), out = Math.atan2(nx, nz), H = Math.min(2.72, gf - .75), S = Math.min(1.05, gf - H - .08), fl = .16;
  const q = (...v: number[]) => M.quad(v), col = (ax: number, az: number, bx: number, bz: number, a: number, b: number) => { if (!near) return; C.col.need(18); for (const v of [ax, a, az, bx, a, bz, bx, b, bz, ax, a, az, bx, b, bz, ax, b, az]) C.col.a[C.col.n++] = v; };
  for (let k = 0; k < n; k++) {
    const s = (a: number) => hash(seed, k, a), t0 = k * w + .14, t1 = (k + 1) * w - .14, type = pickWeighted(C.weights, s(1)), cell = type * 16 + Math.floor(s(2) * 16); let open = s(3) < .86, D = 0;
    if (open) { for (const d of [6.2, 4.8, 3.6, 2.6]) if ([t0, (t0 + t1) / 2, t1].every(t => { const p = P(t, d + .25); return inPoly(ring, p[0], p[1]); })) { D = d; break; } if (!D) open = false; }
    const mm = () => { M.mat(m[0], m[1]); M.seed = u8; }; mm();
    for (const [a, b] of [[k * w, t0], [t1, (k + 1) * w]]) { const p = P(a), r = P(b); M.wall(p[0], p[1], r[0], r[1], y - .6, y + gf, a, b, -.6, gf); }
    const a = P(t0), b = P(t1); M.wall(a[0], a[1], b[0], b[1], y + H, y + gf, t0, t1, H, gf);
    // sign
    const u = (cell % 8) / 8, v = 1 - (Math.floor(cell / 8) + 1) / 32; const sA = P(t0 - .05), sB = P(t1 + .05), so = .14 + s(4) * .14; M.mat(L.Sign, [255, 255, 255]).flags = s(5) < .75 ? 1 : 0; M.face(sA[0], sA[1], sB[0], sB[1], y + H + .06, y + H + .06 + S, so, u + .001, v + .0006, u + .124, v + .0307);
    if (near) { M.mat(L.Metal, [110, 108, 104]); const p = P(t0 - .05, -so), r = P(t1 + .05, -so), y0 = y + H + .06, y1 = y0 + S; q(r[0], y1, r[1], p[0], y1, p[1], sA[0], y1, sA[1], sB[0], y1, sB[1]); q(sB[0], y0, sB[1], sA[0], y0, sA[1], p[0], y0, p[1], r[0], y0, r[1]); q(p[0], y0, p[1], sA[0], y0, sA[1], sA[0], y1, sA[1], p[0], y1, p[1]); q(sB[0], y0, sB[1], r[0], y0, r[1], r[0], y1, r[1], sB[0], y1, sB[1]); }
    if (!open) { M.mat(L.Shutter, [[170, 176, 180], [120, 150, 170], [150, 120, 100], [120, 140, 120]][Math.floor(s(6) * 4)] as unknown as RGB); const p = P(t0, near ? .12 : 0), r = P(t1, near ? .12 : 0); M.wall(p[0], p[1], r[0], r[1], y - .05, y + H, 0, t1 - t0, 0, H); col(p[0], p[1], r[0], r[1], y - 1, y + gf); if (near) { M.mat(L.Concrete, [170, 164, 154]); M.wall(a[0], a[1], p[0], p[1], y, y + H); M.wall(r[0], r[1], b[0], b[1], y, y + H); } continue; }
    const info: ShopInfo = { x: P((t0 + t1) / 2)[0], z: P((t0 + t1) / 2)[1], y, yaw: out, w: t1 - t0, d: D, type, cell, open: true, up: C.upscale, kx: 0, kz: 0, h: H }; const W = t1 - t0; C.glow.push(P((t0 + t1) / 2, -1.2)[0], P((t0 + t1) / 2, -1.2)[1], y, 1 + s(7) * .6);
    if (!near) { M.mat(L.Shop + type, [120, 116, 110]).flags = 2; M.face(a[0], a[1], b[0], b[1], y, y + H, 0, 0, 0, Math.min(1, W / 4.2), 1); continue; }
    // interior
    const yf = y + fl, yc = y + H + .12, i0 = P(t0, 0), i1 = P(t1, 0), b0 = P(t0, D), b1 = P(t1, D), floorL = [L.Tile, L.Marble, L.FloorConc, L.Chequer, L.Granite][Math.floor(s(8) * (C.upscale > .5 ? 2 : 5))];
    M.mat(floorL, [226, 220, 210]); M.poly([...i0, ...i1, ...b1, ...b0], yf); C.col.need(18); for (const v of [i0[0], yf, i0[1], i1[0], yf, i1[1], b1[0], yf, b1[1], i0[0], yf, i0[1], b1[0], yf, b1[1], b0[0], yf, b0[1]]) C.col.a[C.col.n++] = v;
    M.mat(L.Plaster, [232, 226, 214]); M.poly([...i0, ...i1, ...b1, ...b0], yc, false);
    const st = Math.max(0, .35), s0 = P(t0, -st), s1 = P(t1, -st); M.mat(L.Marble, [214, 208, 198]); q(s1[0], y - .3, s1[1], s0[0], y - .3, s0[1], s0[0], yf, s0[1], s1[0], yf, s1[1]); q(s1[0], yf, s1[1], s0[0], yf, s0[1], i0[0], yf, i0[1], i1[0], yf, i1[1]); C.col.need(36); for (const v of [s0[0], yf, s0[1], s1[0], yf, s1[1], i1[0], yf, i1[1], s0[0], yf, s0[1], i1[0], yf, i1[1], i0[0], yf, i0[1]]) C.col.a[C.col.n++] = v;
    const shelf = (p: [number, number], r: [number, number], len: number) => { M.mat(L.Shop + type, [255, 255, 255]).flags = 2; M.face(p[0], p[1], r[0], r[1], yf, yc, 0, s(9) * .3, 0, s(9) * .3 + Math.min(1.6, len / 4.2), 1); };
    const plain = (p: [number, number], r: [number, number]) => { M.mat(type === Shop.Restaurant || type === Shop.Cafe ? L.Tile : L.Plaster, [230, 224, 212]); M.wall(p[0], p[1], r[0], r[1], yf, yc); };
    shelf(b0, b1, W); const both = type !== Shop.Restaurant && type !== Shop.Cafe; both ? shelf(i0, b0, D) : plain(i0, b0); both ? shelf(b1, i1, D) : plain(b1, i1);
    col(b0[0], b0[1], b1[0], b1[1], y, yc); col(i0[0], i0[1], b0[0], b0[1], y, yc); col(b1[0], b1[1], i1[0], i1[1], y, yc); col(a[0], a[1], b[0], b[1], y + H, y + gf); for (const [p0, p1] of [[k * w, t0], [t1, (k + 1) * w]]) { const p = P(p0), r = P(p1); col(p[0], p[1], r[0], r[1], y - 1, y + gf); }
    // counter
    const cd = .55, side = s(10) < .5, food = !both, cw = side ? Math.min(1.8, D * .45) : Math.max(1, W - 1.15), ct = side ? (s(11) < .5 ? t0 + .42 : t1 - .42) : s(11) < .5 ? t0 + cw / 2 : t1 - cw / 2, cs2 = side ? D - cw / 2 - .9 : D - 1.25, [kx, kz] = P(ct, cs2), cy = yawIn + (side ? Math.PI / 2 : 0); [info.kx, info.kz] = P(ct, side ? cs2 + cw / 2 + .42 : cs2 + .62); M.mat(s(12) < .5 ? L.WoodFine : L.Tile, s(12) < .5 ? [255, 240, 230] : [210, 214, 216]); M.box(kx, yf, kz, cw, .92, cd, cy); M.mat(L.Marble, [230, 226, 220]); M.box(kx, yf + .92, kz, cw + .06, .05, cd + .08, cy);
    { const c = Math.cos(cy), sn = Math.sin(cy), hw = cw / 2, hd = cd / 2, R = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([a, b]) => [kx + a * c + b * sn, kz - a * sn + b * c]); for (let i = 0; i < 4; i++) col(R[i][0], R[i][1], R[(i + 1) % 4][0], R[(i + 1) % 4][1], y, yf + 1); }
    M.mat(L.Glow, s(13) < .6 ? [236, 244, 255] : [255, 222, 170]); for (let g = 0; g < 2; g++) { const [lx, lz] = P((t0 + t1) / 2, D * (.28 + g * .42)); M.box(lx, yc - .09, lz, Math.min(1.3, W * .5), .05, .1, yawIn, C.lite ? 36 : 47); }
    M.mat(L.Shutter, [160, 164, 168]); { const [px, pz] = P((t0 + t1) / 2, .16); M.box(px, y + H - .16, pz, W, .3, .28, yawIn, C.lite ? 44 : 63); }
    // awning
    if (s(14) < (C.upscale > .6 ? .12 : .42)) { const d = 1 + s(15) * .8, c: RGB = [[196, 60, 48], [60, 110, 84], [70, 96, 140], [214, 190, 140], [222, 160, 60]][Math.floor(s(16) * 5)] as unknown as RGB, p = P(t0 - .1, -d), r = P(t1 + .1, -d), yh = y + H + .03, yl = y + H - .38; M.mat(s(17) < .6 ? L.Fabric : L.Corrugated, c); q(r[0], yl, r[1], p[0], yl, p[1], a[0], yh, a[1], b[0], yh, b[1]); q(p[0], yl, p[1], r[0], yl, r[1], b[0], yh - .02, b[1], a[0], yh - .02, a[1]); q(r[0], yl - .16, r[1], p[0], yl - .16, p[1], p[0], yl, p[1], r[0], yl, r[1]); }
    // goods outside and inside
    const put = (id: number, t: number, d: number, yy: number, rot = 0, sc = 1) => { const [px, pz] = P(t, d); C.inst[id].push(px, yy, pz, out + rot, sc); }, side2 = s(18) < .5 ? t0 + .45 : t1 - .45, room = e.street!.d > .9;
    if (type === Shop.Fruit || type === Shop.Grocery) { for (let g = 0; g < (type === Shop.Fruit ? 4 : 2); g++) put(type === Shop.Fruit ? I.Fruit : I.Crate, t0 + .4 + g * .72, .35, yf, 0, 1); if (type === Shop.Grocery) put(I.Sacks, side2, .5, yf); }
    if (type === Shop.Spices || type === Shop.Hardware) put(type === Shop.Spices ? I.Sacks : I.Barrel, side2, .5, yf, s(19));
    if (type === Shop.Clothing || type === Shop.Fabric) put(I.Clothes, side2, .55, yf, 0); if (type === Shop.Sweets) put(I.Pots, side2, .5, yf); if (type === Shop.General) put(I.Crate, side2, .5, yf, .2);
    if (food) { put(I.LPG, t0 + .35, D * .55, yf); put(I.Pots, side2, .5, yf); for (let g = 0; g < Math.floor((D - 1.6) / 1.5); g++) { const td = .9 + g * 1.5, tt = s(20) < .5 ? t0 + W * .3 : t0 + W * .68; put(I.Table, tt, td, yf); put(I.Chair, tt - .55, td, yf, Math.PI / 2 * -1); put(I.Chair, tt + .55, td, yf, Math.PI / 2); } if (room && s(21) < .7) { put(I.Table, (t0 + t1) / 2, -1.5, y + .02); put(I.Chair, (t0 + t1) / 2 - .6, -1.5, y + .02, -Math.PI / 2); put(I.Chair, (t0 + t1) / 2 + .6, -1.5, y + .02, Math.PI / 2); } }
    put(I.Fan, (t0 + t1) / 2, D * .5, yc); info.y = y; C.shops.push(info);
  }
}

function roofStuff(C: BCtx, ring: number[], E: any[], best: number, y: number, h: number, seed: number, style: number, lk: Look, cx: number, cz: number) {
  const M = C.M, s = (k: number) => hash(seed, k, 99), e = E[best] ?? E.reduce((a, b) => (b.l > a.l ? b : a), E[0]); if (!e || !inPoly(ring, cx, cz)) return; const yaw = Math.atan2(-e.ez, e.ex), near = C.lod === 0, r = (k: number, w: number) => { const px = cx + (s(k) - .5) * w * e.ex - (s(k + 1) - .5) * w * e.ez, pz = cz + (s(k) - .5) * w * e.ez + (s(k + 1) - .5) * w * e.ex; return [px, pz]; };
  let far = 0; for (let i = 0; i < ring.length; i += 2) far = Math.max(far, Math.hypot(ring[i] - cx, ring[i + 1] - cz)); if (far < 2.6) return; const ok = (x: number, z: number, m: number) => [[-m, -m], [m, -m], [m, m], [-m, m]].every(([a, b]) => inPoly(ring, x + a, z + b));
  if (s(1) < (style === 11 ? .1 : .62)) { const [x, z] = r(2, far * .7); if (ok(x, z, 1.5)) { M.mat(lk.side[0], lk.side[1]).win(near ? K.Vent : 0, 2.6, 2.5, 1); M.box(x, y + h, z, 2.5, 2.45, 3, yaw, 15); M.mat(lk.roof[0], lk.roof[1]); M.box(x, y + h + 2.45, z, 2.8, .12, 3.3, yaw, near ? 63 : 31); if (s(9) < .5 && near) { M.mat(L.Paint, TANKC[Math.floor(s(8) * 4)]); tank(M, x, y + h + 2.57, z, .55, C.lite ? 7 : 11); } } }
  if (s(4) < .7) { const [x, z] = r(5, far * .9); if (ok(x, z, .8)) { if (s(7) < .72) { M.mat(L.Paint, TANKC[Math.floor(s(8) * 4)]); if (near) { M.mat(L.Concrete, [190, 182, 170]); M.box(x, y + h, z, 1.3, .7, 1.3, yaw); M.mat(L.Paint, TANKC[Math.floor(s(8) * 4)]); } tank(M, x, y + h + (near ? .7 : 0), z, .6, near && !C.lite ? 11 : 7); } else { M.mat(L.Concrete, shade([196, 188, 174], .9)); M.box(x, y + h, z, 1.8, 1.5, 1.8, yaw); } } }
  if (s(10) < (style === 3 ? .3 : style === 4 || style === 6 ? .25 : .1) && far > 5) { const nn = 2 + Math.floor(s(11) * 3); for (let k = 0; k < nn; k++) { const x = cx + (k - (nn - 1) / 2) * 2.3, z = cz - 1; if (!ok(x, z, 1.2)) continue; M.mat(L.Solar, [255, 255, 255]); M.quad([x - 1.05, y + h + .5, z + 1.6, x + 1.05, y + h + .5, z + 1.6, x + 1.05, y + h + 1.5, z - 1.3, x - 1.05, y + h + 1.5, z - 1.3]); if (near) { M.mat(L.Metal, [150, 152, 154]); M.quad([x + 1.05, y + h + .48, z + 1.6, x - 1.05, y + h + .48, z + 1.6, x - 1.05, y + h + 1.48, z - 1.3, x + 1.05, y + h + 1.48, z - 1.3]); for (const a of [-1, 1]) { M.bar(x + a, y + h, z + 1.5, x + a, y + h + .5, z + 1.5, .03); M.bar(x + a, y + h, z - 1.2, x + a, y + h + 1.45, z - 1.2, .03); } } } }
  if (near && s(12) < .3) { const [x, z] = r(13, far * .9); if (ok(x, z, .5)) C.inst[I.Dish].push(x, y + h, z, .7 + (s(14) - .5) * .5, 1); } if (near && s(15) < .22 && style !== 4) { const [x, z] = r(16, far * .9); if (ok(x, z, 1.1)) C.inst[I.Charpai].push(x, y + h, z, yaw, 1); }
  if (near && s(17) < .25 && far > 3) { const [x, z] = r(18, far * .5), a = [x - e.ex * 1.7, z - e.ez * 1.7], b = [x + e.ex * 1.7, z + e.ez * 1.7]; if (ok(a[0], a[1], .2) && ok(b[0], b[1], .2)) { M.mat(L.Metal, [130, 120, 110]); M.bar(a[0], y + h, a[1], a[0], y + h + 1.8, a[1], .025); M.bar(b[0], y + h, b[1], b[0], y + h + 1.8, b[1], .025); M.bar(a[0], y + h + 1.75, a[1], b[0], y + h + 1.75, b[1], .006, 3); for (let k = 0; k < 4; k++) { const c: RGB = [[200, 70, 60], [236, 230, 218], [70, 120, 160], [222, 180, 80], [120, 160, 110], [160, 90, 140]][Math.floor(hash(seed, k, 3) * 6)] as unknown as RGB, t0 = -1.5 + k * .78, t1 = t0 + .62, ln = .6 + hash(seed, k, 4) * .7, p = [x + e.ex * t0, z + e.ez * t0], q = [x + e.ex * t1, z + e.ez * t1]; M.mat(L.Fabric, c); M.wall(p[0], p[1], q[0], q[1], y + h + 1.75 - ln, y + h + 1.75); M.wall(q[0], q[1], p[0], p[1], y + h + 1.75 - ln, y + h + 1.75); } } }
}
function tank(M: Mesher, x: number, y: number, z: number, r: number, seg = 11) { M.lathe(x, y, z, seg < 9 ? [r, 0, r, 1.02, r * .32, 1.32, .01, 1.42] : [r * .96, 0, r, .1, r, .42, r * 1.03, .46, r, .5, r, 1.02, r * .9, 1.2, r * .32, 1.32, .01, 1.42], seg); }

function shed(C: BCtx, ring: number[], h: number, lk: Look, u8: number, y: number, cx: number, cz: number) {
  const M = C.M, n = ring.length / 2; let bi = 0, bl = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n, l = Math.hypot(ring[2 * j] - ring[2 * i], ring[2 * j + 1] - ring[2 * i + 1]); if (l > bl) { bl = l; bi = i; } } const j = (bi + 1) % n, ex = (ring[2 * j] - ring[2 * bi]) / bl, ez = (ring[2 * j + 1] - ring[2 * bi + 1]) / bl;
  let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let i = 0; i < n; i++) { const a = ring[2 * i] * ex + ring[2 * i + 1] * ez, b = -ring[2 * i] * ez + ring[2 * i + 1] * ex; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
  for (let i = 0; i < n; i++) { const k = (i + 1) % n, x = ring[2 * i], z = ring[2 * i + 1], x1 = ring[2 * k], z1 = ring[2 * k + 1], l = Math.hypot(x1 - x, z1 - z); if (l < .1) continue; M.mat(lk.front[0], lk.front[1]).win(K.Shed, l / Math.max(1, Math.round(l / 4.5)), h, 1); M.seed = u8; M.wall(x, z, x1, z1, y - .6, y + h, 0, l, -.6, h); if (!C.lod) { C.col.need(18); for (const v of [x, y - 1, z, x1, y - 1, z1, x1, y + h, z1, x, y - 1, z, x1, y + h, z1, x, y + h, z]) C.col.a[C.col.n++] = v; } }
  let ar = 0; for (let i = 0, q = n - 1; i < n; q = i++) ar += ring[2 * q] * ring[2 * i + 1] - ring[2 * i] * ring[2 * q + 1]; const boxy = Math.abs(ar) / 2 / ((a1 - a0) * (b1 - b0)) > .8; M.mat(lk.roof[0], lk.roof[1]); M.seed = u8;
  if (!boxy) { M.poly(ring, y + h); return; } const W = b1 - b0, bays = Math.max(1, Math.round(W / 16)), bw = W / bays, rise = Math.min(3.2, bw * .16), P = (a: number, b: number): [number, number] => [a * ex - b * ez, a * ez + b * ex], o = .4;
  for (let k = 0; k < bays; k++) { const p0 = b0 + k * bw - (k ? 0 : o), p1 = b0 + (k + 1) * bw + (k === bays - 1 ? o : 0), pm = (p0 + p1) / 2, A = P(a0 - o, p0), B = P(a1 + o, p0), Cc = P(a1 + o, pm), D = P(a0 - o, pm), E = P(a1 + o, p1), F = P(a0 - o, p1), yh = y + h, yr = yh + rise; M.quad([D[0], yr, D[1], Cc[0], yr, Cc[1], B[0], yh, B[1], A[0], yh, A[1]]); M.quad([F[0], yh, F[1], E[0], yh, E[1], Cc[0], yr, Cc[1], D[0], yr, D[1]]);
    M.mat(lk.front[0], lk.front[1]); for (const [q, w, s] of [[P(a0, p0 + (k ? 0 : o)), P(a0, p1 - (k === bays - 1 ? o : 0)), 1], [P(a1, p1 - (k === bays - 1 ? o : 0)), P(a1, p0 + (k ? 0 : o)), 1]] as [number[], number[], number][]) { const i = M.v(w[0], yh, w[1], -ex * s, 0, -ez * s, 0, 0), mx = (q[0] + w[0]) / 2, mz = (q[1] + w[1]) / 2; M.v(q[0], yh, q[1], -ex * s, 0, -ez * s, bw, 0); M.v(mx, yr, mz, -ex * s, 0, -ez * s, bw / 2, rise); M.tri(i, i + 1, i + 2); M.tri(i, i + 2, i + 1); } M.mat(lk.roof[0], lk.roof[1]); }
}

function mosque(C: BCtx, ring: number[], E: any[], best: number, y: number, h: number, top: number, seed: number, lk: Look) {
  const M = C.M, s = (k: number) => hash(seed, k, 31), e = E[best] ?? E.reduce((a: any, b: any) => (b.l > a.l ? b : a), E[0]); let cx = 0, cz = 0, r = 1e9; const n = ring.length / 2; for (let i = 0; i < n; i++) { cx += ring[2 * i] / n; cz += ring[2 * i + 1] / n; }
  for (const q of E) { const d = Math.abs((cx - q.x) * q.ez - (cz - q.z) * q.ex); r = Math.min(r, d); } r = clamp(r, 1.5, 11); const g: RGB = s(1) < .45 ? [52, 128, 92] : s(1) < .7 ? [236, 232, 220] : [214, 178, 96], seg = C.lod ? 12 : 24, R = r * .56;
  M.mat(L.Plaster, [238, 234, 224]).win(K.Mosque, Math.max(1.2, R * .785), Math.max(1.4, R * .55), 1); M.cyl(cx, y + h, cz, R * 1.04, R * .55, seg, false); M.mat(s(1) < .45 ? L.Tile : L.Plaster, g); dome(M, cx, y + h + R * .55, cz, R, seg);
  if (r > 5) for (const k of [-1, 1]) { const x = cx + e.ex * r * 1.35 * k, z = cz + e.ez * r * 1.35 * k; if (!inPoly(ring, x, z)) continue; M.mat(L.Plaster, [238, 234, 224]); M.cyl(x, y + h, z, R * .55, R * .4, seg, false); M.mat(s(1) < .45 ? L.Tile : L.Plaster, g); dome(M, x, y + h + R * .4, z, R * .52, seg); }
  const mh = h * .9 + 7 + s(2) * 9, mr = clamp(.7 + r * .07, .8, 1.5), two = e.l > 9 && s(3) < .7; for (const t of two ? [mr, e.l - mr] : [mr]) { const x = e.x + e.ex * t - e.ez * mr * 1.02, z = e.z + e.ez * t + e.ex * mr * 1.02; minaret(M, x, y, z, mr, mh + h, lk.front[1], lk.trim, C.lod); if (!C.lod) { const a: number[] = []; for (let i = 0; i < 6; i++) { const p = (i / 6) * 6.283, q = ((i + 1) / 6) * 6.283; a.push(x + Math.sin(p) * mr, y - 1, z + Math.cos(p) * mr, x + Math.sin(q) * mr, y - 1, z + Math.cos(q) * mr, x + Math.sin(q) * mr, y + mh + h, z + Math.cos(q) * mr, x + Math.sin(p) * mr, y - 1, z + Math.cos(p) * mr, x + Math.sin(q) * mr, y + mh + h, z + Math.cos(q) * mr, x + Math.sin(p) * mr, y + mh + h, z + Math.cos(p) * mr); } C.col.need(a.length); for (const v of a) C.col.a[C.col.n++] = v; } }
}
/** bulbous Mughal dome with lotus finial */
export function dome(M: Mesher, x: number, y: number, z: number, r: number, seg = 24, finial = true, hk = 1) {
  const p: number[] = [r * .96, 0]; for (let i = 0; i <= 14; i++) { const t = i / 14, a = t * Math.PI * .5, bul = 1 + .1 * Math.sin(Math.min(1, t * 1.9) * Math.PI), rr = r * Math.pow(Math.cos(a), .82) * bul; p.push(Math.max(.02 * r, rr), hk * r * (.06 + 1.18 * Math.sin(a) + .16 * t * t * t)); } M.lathe(x, y, z, p, seg);
  if (finial) { const Y = y + hk * r * 1.36; M.mat(L.Metal, [226, 180, 82]); M.lathe(x, Y, z, [r * .16, 0, r * .05, r * .06, r * .09, r * .13, r * .02, r * .2, r * .055, r * .26, r * .012, r * .34, .005, r * .52], 8); }
}
export function minaret(M: Mesher, x: number, y: number, z: number, r: number, H: number, c: RGB, t: RGB, lod: number) {
  const seg = lod ? 8 : 14; M.mat(L.Plaster, c); M.lathe(x, y, z, [r, 0, r, H * .3, r * .92, H * .3, r * .84, H * .62, r * .8, H * .84], seg); M.mat(L.Plaster, t);
  for (const k of [.3, .62, .84]) M.lathe(x, y + H * k - .25, z, [r * .9, 0, r * 1.28, .3, r * 1.32, .42, r * 1.32, .55, r * .8, .56], seg); M.mat(L.Plaster, c); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; M.cyl(x + Math.sin(a) * r * .68, y + H * .84 + .3, z + Math.cos(a) * r * .68, r * .1, H * .09, 5, false); } M.lathe(x, y + H * .93, z, [r * 1.05, 0, r * 1.05, .14, r * .7, .2], seg); M.mat(L.Plaster, t); dome(M, x, y + H * .93 + .2, z, r * .72, seg);
}

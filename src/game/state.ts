// The player's life so far: money, bag, clothes, places, favourites and records. Everything here goes into a save.
import { Bus } from '../core/util';
import { FIRST, type Friend, type Night } from './friends';
import { FRESH, type Log } from './story';
import type { Biz } from '../economy/business';
import { good, known } from '../economy/goods';
import { compose, garment, WEARS, type Face, type Garment, type SlotId } from '../economy/wardrobe';
export interface Place { name: string; ur?: string; x: number; z: number; kind?: string }
export interface Pin extends Place { id: number; col: number }
export interface Entry { t: number; what: string; n: number }
export interface Car { kind: string; x: number; y: number; z: number; yaw: number; paint: number; dirt: number; until: number; own: boolean }
export interface Stats { walked: number; driven: number; bought: number; sold: number; earned: number; spent: number; talked: number; photos: number; rides: number }
export class State {
  bus = new Bus(); name = 'Bilal'; face: Face = { sex: 'm', body: 'm', head: 'head_a', hair: 'hair_short3', tone: 120, hairCol: 0x14100e }; closet: Garment[] = [garment('suit_sk', 0xe3dac4), garment('shirt', 0x9db4cf, 0x2b2d33), garment('sneaker'), garment('chappal')]; worn: Record<SlotId, number> = { outfit: 0, over: -1, head: -1, face: -1, feet: 2 };
  bag: Record<string, number> = {}; cost: Record<string, number> = {}; money = 25000; log: Entry[] = []; visited: string[] = []; favs: Place[] = []; pins: Pin[] = []; regular: Record<string, number> = {}; deals: Record<string, [number, number]> = {}; cars: Car[] = []; stats: Stats = { walked: 0, driven: 0, bought: 0, sold: 0, earned: 0, spent: 0, talked: 0, photos: 0, rides: 0 }; tips: string[] = []; dest: Place | null = null; /** a paid ride on the Orange Line */ token: { from: string; to: string } | null = null; /** the people in your phone */ friends: Friend[] = FIRST(); party: Night = {}; /** story, side quests, kites and fame */ quest: Log = FRESH(); stalls: Biz[] = []; carts: number[] = []; now = () => 0; played = 0;
  // ---------------------------------------------------------------- money
  pay(n: number, what: string) { n = Math.round(n); if (this.money < n) return false; this.money -= n; this.stats.spent += n; this.note(what, -n); return true; }
  earn(n: number, what: string) { n = Math.round(n); this.money += n; this.stats.earned += n; this.note(what, n); }
  private note(what: string, n: number) { const l = this.log[0]; if (l && l.what === what && this.now() - l.t < .02 && Math.sign(l.n) === Math.sign(n)) { l.n += n; } else { this.log.unshift({ t: this.now(), what, n }); this.log.length = Math.min(this.log.length, 60); } this.bus.emit('money', n, what); }
  // ---------------------------------------------------------------- bag
  count(id: string) { return this.bag[id] ?? 0; }
  add(id: string, n = 1, paid = good(id).price) { const have = this.count(id); this.cost[id] = have > 0 ? (this.cost[id] * have + paid * n) / (have + n) : paid; this.bag[id] = have + n; this.bus.emit('bag', id, n); }
  take(id: string, n = 1) { const h = this.count(id); if (h < n) return false; if (h === n) delete this.bag[id]; else this.bag[id] = h - n; this.bus.emit('bag', id, -n); return true; }
  get pieces() { let n = 0; for (const k in this.bag) n += this.bag[k]; return n; }
  // ---------------------------------------------------------------- clothes
  own(g: Garment) { this.closet.push(g); this.bus.emit('closet'); return this.closet.length - 1; }
  wear(i: number) { const g = this.closet[i]; if (!g) return; const w = WEARS[g.g], s = w.slot; if (w.sex !== 'u' && w.sex !== this.face.sex) return; this.worn[s] = this.worn[s] === i && (s === 'over' || s === 'head' || s === 'face') ? -1 : i; this.bus.emit('wear'); }
  drop(i: number) { this.closet.splice(i, 1); for (const s of Object.keys(this.worn) as SlotId[]) if (this.worn[s] > i) this.worn[s]--; this.bus.emit('closet'); }
  isWorn(i: number) { return (Object.values(this.worn) as number[]).includes(i); }
  /** the character as currently dressed; `swap` previews garments without buying them */
  dressed(swap: Partial<Record<SlotId, Garment | null>> = {}, face = this.face) {
    const f = face.sex, fits = (g: Garment | undefined) => g && (WEARS[g.g].sex === 'u' || WEARS[g.g].sex === f) ? g : null, at = (s: SlotId) => swap[s] !== undefined ? fits(swap[s] ?? undefined) : fits(this.closet[this.worn[s]]);
    return compose(face, { outfit: at('outfit') ?? fits(this.closet.find(g => WEARS[g.g].slot === 'outfit' && fits(g))) ?? garment(f === 'm' ? 'suit_sk' : 'lawnsuit'), over: at('over'), head: at('head'), face: at('face'), feet: at('feet') ?? garment(f === 'm' ? 'chappal' : 'sandal') });
  }
  seen(id: string) { if (this.visited.includes(id)) return false; this.visited.push(id); return true; }
  tip(id: string) { if (this.tips.includes(id)) return false; this.tips.push(id); return true; }
  // ---------------------------------------------------------------- saving
  static KEYS = ['name', 'face', 'closet', 'worn', 'bag', 'cost', 'money', 'log', 'visited', 'favs', 'pins', 'regular', 'deals', 'cars', 'stats', 'tips', 'dest', 'token', 'friends', 'party', 'quest', 'stalls', 'carts', 'played'] as const;
  toJSON() { const o: any = {}; for (const k of State.KEYS) o[k] = (this as any)[k]; return JSON.parse(JSON.stringify(o)); }
  load(o: any) { for (const k of State.KEYS) if (o && o[k] !== undefined) (this as any)[k] = JSON.parse(JSON.stringify(o[k])); if (!o?.friends) this.friends = FIRST(); if (!o?.party) this.party = {}; if (!o?.quest) this.quest = FRESH(); this.worn.face ??= -1; for (const k in this.bag) if (!known(k)) delete this.bag[k]; this.closet = this.closet.filter(g => WEARS[g.g]); this.bus.emit('money', 0, ''); this.bus.emit('wear'); this.bus.emit('bag', '', 0); }
}

// Saved games live in this browser. Photos go to IndexedDB because they are large.
import type { Game } from './game';
import type { Play } from './play';
import { SPECS } from '../traffic/specs';
export interface Slot { id: string; when: number; place: string; name: string; money: number; day: number; hour: number; played: number; thumb: string; data: any }
export const SLOTS = ['1', '2', '3', '4', '5', '6'], KEY = (id: string) => 'lahore.save.' + id;
export class Saves {
  private thumb = ''; private t = 0; constructor(private G: Game, private P: Play) { }
  read(id: string): Slot | null { try { const s = JSON.parse(localStorage.getItem(KEY(id)) ?? 'null'); return s && s.data?.v === 1 ? s : null; } catch { return null; } }
  all(): Slot[] { return ['auto', ...SLOTS].map(i => this.read(i)).filter((s): s is Slot => !!s); }
  latest(): Slot | null { return this.all().sort((a, b) => b.when - a.when)[0] ?? null; }
  remove(id: string) { localStorage.removeItem(KEY(id)); }
  /** a small picture of the next drawn frame */
  snap(): Promise<string> { return new Promise(done => { const G = this.G; let over = false; const end = (s: string) => { if (!over) { over = true; if (s) this.thumb = s; done(this.thumb); } }; G.grab = () => { const s = G.E.r.domElement, c = document.createElement('canvas'), k = 320 / 180, w = Math.min(s.width, s.height * k), h = w / k; c.width = 320; c.height = 180; c.getContext('2d')!.drawImage(s, (s.width - w) / 2, (s.height - h) / 2, w, h, 0, 0, 320, 180); end(c.toDataURL('image/jpeg', .72)); }; setTimeout(() => end(''), 700); }); }
  private pack(id: string, thumb: string): Slot {
    const G = this.G, P = this.P, S = P.S, p = G.player, D = G.drive; P.keepCar(); const at = D ? [D.x + Math.cos(D.yaw) * (D.m.w / 2 + .7), D.y, D.z - Math.sin(D.yaw) * (D.m.w / 2 + .7)] : [p.x, p.y, p.z];
    return { id, when: Date.now(), place: P.whereName(), name: S.name, money: S.money, day: G.day, hour: G.hour, played: S.played, thumb, data: { v: 1, state: S.toJSON(), pos: [...at.map(v => +v.toFixed(2)), +p.yaw.toFixed(3)], cam: [+G.rig.yaw.toFixed(3), +G.rig.pitch.toFixed(3)], hour: G.hour, day: G.day, weather: G.weather, energy: p.energy } };
  }
  private store(s: Slot) { try { localStorage.setItem(KEY(s.id), JSON.stringify(s)); return true; } catch { try { localStorage.setItem(KEY(s.id), JSON.stringify({ ...s, thumb: '' })); return true; } catch { return false; } } }
  async write(id: string) { const thumb = await this.snap(); return this.store(this.pack(id, thumb)); }
  /** when the page is closing there is no time for a new picture */
  now(id = 'auto') { if (this.P.live) this.store(this.pack(id, this.thumb)); }
  update(dt: number) { if (!this.P.live || this.G.mode !== 'play' || this.P.lock) return; this.t += dt; if (this.t > 150) { this.t = 0; this.write('auto'); } }
  touch() { this.t = 0; }
  async load(s: Slot) {
    const G = this.G, P = this.P, S = P.S, d = s.data; if (G.drive) G.exit(true); S.load(d.state); G.hour = d.hour; G.day = d.day; G.setWeather(d.weather ?? 'sunny', true); G.T.loose = S.cars.filter(c => (c.own || c.until > S.now()) && SPECS[c.kind]).map(c => ({ kind: c.kind, x: c.x, y: c.y, z: c.z, yaw: c.yaw, paint: c.paint, dirt: c.dirt, owned: true, steer: 0, lean: 0 })); P.dress(null); P.biz.restore(); P.fresh(); await G.teleport(d.pos[0], d.pos[2], d.pos[3], d.pos[1]); G.rig.yaw = d.cam[0]; G.rig.pitch = d.cam[1]; G.rig.snap = true; G.player.energy = d.energy ?? 100; if (S.dest) P.guide.go(S.dest); this.thumb = s.thumb; this.t = 0;
  }
}
// ---------------------------------------------------------------- photo album
export interface Photo { id?: number; blob: Blob; place: string; when: number; day: number; hour: number }
const open = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('lahore', 1); r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id', autoIncrement: true }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const run = async <T,>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => { const db = await open(); return new Promise<T>((ok, no) => { const q = f(db.transaction('photos', mode).objectStore('photos')); q.onsuccess = () => { ok(q.result); db.close(); }; q.onerror = () => { no(q.error); db.close(); }; }); };
export const photos = { add: (p: Photo) => run('readwrite', s => s.add(p)), all: () => run<Photo[]>('readonly', s => s.getAll() as IDBRequest<Photo[]>).then(l => l.reverse()).catch(() => [] as Photo[]), remove: (id: number) => run('readwrite', s => s.delete(id)) };

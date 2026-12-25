// People speak: recorded Urdu lines, played from the mouth of whoever says them. The script is tools/voices/lines.txt.
import { get } from '../core/net';
import { clamp, hash } from '../core/util';
/** the recorded voices: o and p are men, a and b women, k a child, l the loudspeaker at a station */
export type Tone = 'o' | 'p' | 'a' | 'b' | 'k' | 'l';
/** where a recording starts in its pack, how many bytes it has, and its length in seconds */
type Take = [number, number, number];
type Line = { u: string; /** Urdu as a woman says it, when that differs */ w?: string } & Partial<Record<Tone, Take>>;
export interface Speaker { x: number; y: number; z: number; female?: boolean; kid?: boolean; seed?: number; look?: string; tone?: Tone; scale?: number; dead?: boolean; spot?: { role: string; sit?: boolean } | null }
interface Now { who: object; s: AudioBufferSourceNode; g: GainNode; p: PannerNode | null; end: number }
const DIR = import.meta.env.BASE_URL + 'assets/audio/', KEEP = 28, /** the silence an AAC encoder puts in front of everything */ LEAD = .086, LOUD: Record<string, number> = { o: 1.12, p: 1.12, a: 1, b: 1, k: .95, l: 1.05 };
let book: Record<string, Line> = {}; let opened: Promise<void> | null = null;
/** the Urdu text of a line, empty when it was never recorded */
export const urduOf = (key: string, female = false) => { const l = book[key]; return l ? (female && l.w) || l.u : ''; };
export const openBook = () => (opened ??= get(DIR + 'voices.json').then(r => r.json()).then(j => { book = j; }).catch(() => { opened = null; }));
/** which recorded voice someone has: shopkeepers sound different from passers-by, and it never changes for the same person */
export const toneOf = (w: Speaker): Tone => w.tone ?? (w.kid ? 'k' : w.female ? 'a' : w.spot && (w.spot.role === 'keeper' || w.spot.role === 'vendor' || w.spot.role === 'guard') ? 'p' : 'o');
export class Voices {
  private packs = new Map<Tone, Promise<ArrayBuffer>>(); private cache = new Map<string, AudioBuffer>(); private now: Now[] = []; private ticket = new WeakMap<object, number>(); private n = 0; private mic: BiquadFilterNode; private call: BiquadFilterNode; private horn: BiquadFilterNode; /** seconds of speech played so far, for tests */ said: string[] = [];
  constructor(private c: AudioContext, private out: AudioNode) {
    // a telephone passes only the middle of a voice, and a station loudspeaker is not much better
    const band = (lo: number, hi: number, gain: number) => { const a = c.createBiquadFilter(), b = c.createBiquadFilter(), g = c.createGain(); a.type = 'highpass'; a.frequency.value = lo; a.Q.value = .9; b.type = 'lowpass'; b.frequency.value = hi; b.Q.value = 1.1; g.gain.value = gain; a.connect(b).connect(g).connect(out); return { a, g }; };
    this.call = band(420, 3300, .95).a; const h = band(380, 4300, .8); this.horn = h.a; const d = c.createDelay(1), f = c.createGain(); d.delayTime.value = .17; f.gain.value = .3; h.g.connect(d).connect(f).connect(out); this.mic = this.call; void openBook();
  }
  private pack(t: Tone) { let p = this.packs.get(t); if (!p) { p = get(`${DIR}voice-${t}.bin`).then(r => r.arrayBuffer()); p.catch(() => this.packs.delete(t)); this.packs.set(t, p); } return p; }
  /** fetch the voices people nearby will need, before the first word */
  ready(l: Tone[]) { void openBook(); for (const t of l) this.pack(t).catch(() => 0); }
  /** the take for a line: this voice, or another of the same kind */
  private find(key: string, t: Tone): [Tone, Take] | null { const l = book[key]; if (!l) return null; for (const q of (t === 'o' ? 'op' : t === 'p' ? 'po' : t === 'a' ? 'ab' : t === 'b' ? 'ba' : t === 'k' ? 'kb' : 'l') as unknown as Tone[]) if (l[q]) return [q, l[q]!]; return null; }
  private async clip(key: string, t: Tone): Promise<AudioBuffer | null> {
    const f = this.find(key, t); if (!f) return null; const id = f[0] + key, have = this.cache.get(id); if (have) { this.cache.delete(id); this.cache.set(id, have); return have; }
    const b = await this.pack(f[0]), a = await this.c.decodeAudioData(b.slice(f[1][0], f[1][0] + f[1][1])); this.cache.set(id, a); if (this.cache.size > KEEP) this.cache.delete(this.cache.keys().next().value!); return a;
  }
  /** higher or lower for each person, so that a few recorded voices make a whole street */
  private pitch(w: Speaker) { const s = w.seed ?? .5; return (w.look === 'baba' || w.look === 'baba2' || w.look === 'dadi' ? .86 : w.look?.startsWith('uncle') || w.look?.startsWith('aunty') ? .94 : 1) * (.955 + hash(Math.floor(s * 65535), 7, 3) * .1); }
  /** how long a line will take, in seconds */
  length(keys: string | string[], w: Speaker) { let t = 0; for (const k of [keys].flat()) { const f = this.find(k, toneOf(w)); if (f) t += f[1][2] / this.pitch(w) + .12; } return t; }
  /** one or more lines in a row. Whoever speaks stops what they were saying. */
  say(w: Speaker, keys: string | string[], o: { phone?: boolean; horn?: boolean; vol?: number; wait?: number; ref?: number } = {}) {
    const l = [keys].flat().filter(k => this.find(k, toneOf(w))); if (!l.length) return 0; const id = ++this.n; this.hush(w); this.ticket.set(w, id); const len = this.length(l, w); void this.run(w, l, o, id); return len;
  }
  private async run(w: Speaker, l: string[], o: { phone?: boolean; horn?: boolean; vol?: number; wait?: number; ref?: number }, id: number) {
    const c = this.c, t = toneOf(w), rate = this.pitch(w); try {
      const B = await Promise.all(l.map(k => this.clip(k, t))); if (this.ticket.get(w) !== id || c.state !== 'running') return; let at = c.currentTime + (o.wait ?? 0) + .02; const g = c.createGain(); g.gain.value = (o.vol ?? 1) * LOUD[t]; const flat = o.phone || o.horn, p = flat ? null : new PannerNode(c, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: o.ref ?? 2.4, rolloffFactor: 1.15, maxDistance: 400, positionX: w.x, positionY: w.y + 1.5, positionZ: w.z }); g.connect(p ?? (o.horn ? this.horn : this.call)); p?.connect(this.out);
      let last: AudioBufferSourceNode | null = null; for (let i = 0; i < B.length; i++) { const b = B[i]; if (!b) continue; const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; s.connect(g); const dur = (b.duration - LEAD) / rate; s.start(at, LEAD); this.said.push(l[i]); this.now.push({ who: w, s, g, p, end: at + dur }); at += dur + .12; last = s; } if (last) last.onended = () => { g.disconnect(); p?.disconnect(); };
    } catch { /* no recording, no voice: the words are on the screen */ }
  }
  /** is this person speaking at the moment */
  busy(w: object) { const t = this.c.currentTime; return this.now.some(n => n.who === w && n.end > t); }
  hush(w?: object) { const t = this.c.currentTime; for (const n of this.now) if (!w || n.who === w) { n.g.gain.setTargetAtTime(0, t, .025); try { n.s.stop(t + .12); } catch { /* already over */ } n.end = 0; } if (w) this.ticket.set(w, ++this.n); this.now = this.now.filter(n => n.end > t); }
  /** voices follow the people they belong to */
  tick() { if (!this.now.length) return; const t = this.c.currentTime; this.now = this.now.filter(n => n.end > t); for (const n of this.now) { const w = n.who as Speaker; if (n.p && Number.isFinite(w.x + w.y + w.z)) { n.p.positionX.setTargetAtTime(w.x, t, .05); n.p.positionY.setTargetAtTime(w.y + clamp((w.scale ?? 1) * 1.5, .9, 1.7) - (w.spot?.sit ? .4 : 0), t, .05); n.p.positionZ.setTargetAtTime(w.z, t, .05); } } }
}

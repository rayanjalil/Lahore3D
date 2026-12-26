// Runs the story, the side quests, golden kites, your name in the city, and your mother.
import * as THREE from 'three';
import type { Npc } from '../actors/crowd';
import { LOOKS } from '../actors/looks';
import { clamp, hash, Rng, wrapPi } from '../core/util';
import { good } from '../economy/goods';
import { ITEMS } from '../economy/items';
import { FAMOUS } from '../nav/places';
import { Fireworks, GOLD, gateway, marker, patang, slipper, TEAL } from '../render/sparkle';
import { SPECS } from '../traffic/specs';
import { fill, h, icon, metres, rs, ur } from '../ui/dom';
import { UI_ICON } from '../ui/icons';
import { Cricket } from './cricket';
import { contact, type Friend } from './friends';
import type { Target } from './interact';
import type { Play } from './play';
import type { Choice } from './talk';
import type { Place } from './state';
import { CAST, ERRANDS, questOf, QUESTS, RANKS, rankOf, STORY, type Cast, type Quest, type Step, type Who } from './story';
type Of<K extends Step['k']> = Extract<Step, { k: K }>;
/** what is going on right now: one step of the quest you follow */
interface Run { q: Quest; s: Step; /** seconds left, when it is against the clock */ left?: number; aim: Place | null; marks: Place[]; note: string; tick(dt: number): void; end(): void }
type P3 = [number, number, number];
const clock = (t: number) => { const s = Math.max(0, Math.ceil(t)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const thing = (id: string) => ITEMS[id].name.split(',')[0].toLowerCase();
export const AMMI: Friend = { ...contact('ammi', 'Ammi', 'f', 'aunty1', .19, 'friend', 'Your mother'), tone: 'b' };
const SETTLE = 95, KITE_CASH = 500;
export class Quests {
  /** a scene holds the camera */ staged = false; private run: Run | null = null; private people = new Map<string, { n: Npc; m: THREE.Mesh; q: Quest; who: Who; x: number; z: number }>(); private spots = new Map<string, P3>(); private t = 0; private el: HTMLElement; private seen = ''; private kite: { id: string; o: THREE.Mesh; p: P3 } | null = null; private slip: { o: THREE.Group; t: number; from: P3; hit: boolean } | null = null; /** something your mother wants bought */ errand: { id: string; left: number; had: number } | null = null; private ammiT = 260; private booms: Fireworks | null = null; private timers: number[] = [];
  constructor(public P: Play) {
    this.el = h('div.quest.shade.hide', { onclick: () => P.openQuests() }); P.ui.hudEl.append(this.el); P.inter.extra.push(() => this.target()); P.guide.more = () => this.places(); P.map.more = () => this.places(true); P.map.blurb = p => this.blurb(p);
    P.G.bus.on('arrive', () => { this.t = 0; });
  }
  /** what the button does during a scene */ get cue() { return this.run?.s.k === 'cricket' ? 'Swing the bat' : ''; }
  get L() { return this.P.S.quest; }
  get G() { return this.P.G; }
  /** nothing else should start while a quest needs your full attention */
  get busy() { const k = this.run?.s.k; return this.staged || k === 'race' || k === 'chase' || k === 'grab' || k === 'cricket' || k === 'finale'; }
  // ---------------------------------------------------------------- what is open to you
  /** the chapter you have reached; undefined when the story is over */
  get chapter() { return STORY.find(q => !(q.id in this.L.done)); }
  open(q: Quest) { return STORY.includes(q) ? q === this.chapter : q.again || !(q.id in this.L.done); }
  stepOf(q: Quest): Step { return q.steps[Math.min(this.L.at[q.id] ?? 0, q.steps.length - 1)]; }
  /** where a quest waits for you, for the map */
  where(q: Quest): [number, number] { const s = this.stepOf(q); if (s.k === 'talk' && s.at) return s.at; if (s.k === 'grab') return s.c; if (s.k === 'escort') return s.to; if (s.k === 'photo') { const f = FAMOUS.find(f => f.id === s.of.find(i => !(this.L.shots ?? []).includes(i))); if (f) return [f.x, f.z]; } return q.at; }
  place(q: Quest): Place { const w = this.where(q), sp = this.spots.get(this.key(q)); return { name: q.name, ur: q.ur, x: sp?.[0] ?? w[0], z: sp?.[2] ?? w[1], kind: STORY.includes(q) ? 'story' : 'side' }; }
  /** marks for the maps */
  places(all = false): Place[] {
    const p = this.G.player, R = this.run, L: Place[] = R ? [...R.marks] : []; if (this.errand && this.shop) L.push(this.shop); if (this.kite) L.push({ name: 'Golden kite', x: this.kite.p[0], z: this.kite.p[2], kind: 'kite' });
    if (R && this.busy) return L; for (const q of QUESTS) if (this.open(q) && !(R?.q === q && R.marks.length)) { const w = this.place(q); if (all || Math.hypot(w.x - p.x, w.z - p.z) < 1500 || q.id === this.L.on) L.push(w); } return L;
  }
  blurb(p: Place) { const q = QUESTS.find(q => q.name === p.name); return q ? `${this.L.at[q.id] ? this.stepOf(q).text + '.' : q.blurb} ${this.pay(q)}` : p.kind === 'kite' ? `Somewhere near here. Worth ${rs(KITE_CASH)}.` : ''; }
  pay(q: Quest) { return `Pays ${rs(q.cash)} and ${q.fame} fame.`; }
  // ---------------------------------------------------------------- following a quest
  /** make this the quest you follow, and draw the way to it */
  follow(q: Quest, way = true) { if (this.L.on !== q.id || !this.run) { this.stop(); this.L.on = q.id; this.begin(); } if (way) this.lead(this.run?.aim ?? this.place(q)); }
  private lead(p: Place | null) { if (p) this.P.guide.go({ ...p }); }
  private stop() { const r = this.run; this.run = null; r?.end(); }
  private begin() { const q = this.L.on ? questOf(this.L.on) : undefined; if (!q || !this.open(q)) { this.L.on = null; return; } this.run = this.make(q, this.stepOf(q)); this.t = 0; }
  private next(q: Quest) { this.stop(); const i = (this.L.at[q.id] ?? 0) + 1; if (i >= q.steps.length) { this.finish(q); return; } this.L.at[q.id] = i; this.L.on = q.id; this.begin(); const s = this.stepOf(q); if (this.run?.aim && s.k !== 'race') this.lead(this.run.aim); }
  /** back to whoever sent you */
  private fail(why: string) { const q = this.run?.q; if (!q) return; this.stop(); let i = this.L.at[q.id] ?? 0; while (i > 0 && q.steps[i].k !== 'talk') i--; this.L.at[q.id] = i; this.P.sound('deny'); this.P.ui.toast([why, ' Talk to them to try again.'], { bad: true, time: 6500 }); this.begin(); this.P.guide.clear(); this.lead(this.run?.aim ?? null); }
  private finish(q: Quest, score = 1) {
    const { P, L } = this, best = L.done[q.id], again = q.id in L.done, story = STORY.includes(q), cash = again ? Math.round(q.cash / 3 / 50) * 50 : q.cash; L.done[q.id] = Math.max(best ?? 0, score); delete L.at[q.id]; L.on = null; P.S.earn(cash, q.name); this.banner(story ? 'Chapter complete' : 'Quest complete', q.name, q.ur, `${rs(cash)} and ${again ? 3 : q.fame} fame`); this.fame(again ? 3 : q.fame); P.sound('arrive');
    const n = this.chapter; if (n && (story || !L.on)) { L.on = n.id; this.begin(); if (story) this.later(3800, () => { if (L.on === n.id) this.lead(this.run?.aim ?? this.place(n)); P.ui.toast(['Next: ', h('b', null, n.name), '. ', n.blurb], { time: 7500 }); }); } else if (story) this.later(4500, () => P.ui.toast(['The story is complete. ', h('b', null, 'Lahore is yours.'), ' There are still side quests and golden kites.'], { time: 9000 }));
  }
  private later(ms: number, f: () => void) { this.timers.push(window.setTimeout(() => { if (this.P.live) f(); }, ms)); }
  private banner(top: string, name: string, urdu: string, sub: string) { const e = h('div.feat', null, h('span', null, top), h('b', null, name), ur(urdu), h('p', null, sub)); this.P.ui.hudEl.querySelector('.feat')?.remove(); this.P.ui.hudEl.append(e); setTimeout(() => e.remove(), 5200); }
  /** your name gets around */
  fame(n: number) { const L = this.L, a = rankOf(L.fame); L.fame = Math.max(0, L.fame + n); const b = rankOf(L.fame); if (b > a) this.later(5400, () => { this.banner('People now call you', RANKS[b][1], RANKS[b][2], `${L.fame} fame`); this.P.sound('arrive'); }); }
  // ---------------------------------------------------------------- finding a place to stand
  private key(q: Quest) { return q.id + (this.L.at[q.id] ?? 0); }
  private clear(x: number, z: number): P3 | null { const G = this.G, g = G.g, y = g.terrain(x, z) + .5; if (G.phys.water(x, z) > -9e3) return null; const R = G.phys.resolve(x, y, z, .55, 1.7, .5, false); if (Math.hypot(R.x - x, R.z - z) > .06) return null; const f = G.phys.ground(x, y, z, 1).y; if (Math.abs(f - y) > 1.6) return null; const e = g.nearest(x, z, 14, k => g.cls[k] <= 6); if (e.e >= 0 && e.d < g.hw(e.e) + .5) return null; /* a place you can walk away from */ let open = 0; for (let i = 0; i < 8; i++) { const a = i * .785; if (G.phys.ray(x, f + .9, z, Math.sin(a), 0, Math.cos(a), 4) > 3.8) open++; } return open >= 4 ? [x, f, z] : null; }
  private stand(x: number, z: number): P3 | null { for (let r = 0; r < 46; r += r < 10 ? 1.4 : 3) for (let k = 0, n = Math.max(1, Math.round(r * 1.5)); k < n; k++) { const a = (k / n) * 6.283, s = this.clear(x + Math.cos(a) * r, z + Math.sin(a) * r); if (s) return s; } return null; }
  /** points on the lanes round a place, spread out */
  private scatter(c: [number, number], R: number, n: number, seed: number): P3[] {
    const g = this.G.g, r = new Rng(seed), o = { x: 0, z: 0, dx: 0, dz: 1, h: 0 }, all: P3[] = []; for (const e of g.near(c[0], c[1], R)) { if (g.flags[e] & 12 || g.len[e] < 5 || g.cls[e] < 4) continue; for (let s = 3; s < g.len[e] - 2; s += 7) { g.at(e, s, o); if (Math.hypot(o.x - c[0], o.z - c[1]) < R) all.push([o.x, g.terrain(o.x, o.z) + o.h, o.z]); } }
    const out: P3[] = []; for (let gap = R * .75; out.length < n && gap > 4; gap *= .85) for (let i = 0; i < 40 && out.length < n && all.length; i++) { const q = all[Math.floor(r.next() * all.length)]; if (out.every(k => Math.hypot(k[0] - q[0], k[2] - q[2]) > gap) && Math.hypot(q[0] - c[0], q[2] - c[1]) > 14) out.push(q); } return out;
  }
  private road(x: number, z: number): P3 { const g = this.G.g, e = g.nearest(x, z, 300, k => this.P.guide.router.ok(k, 'drive') && g.cls[k] <= 6), o = { x: 0, z: 0, dx: 0, dz: 1, h: 0 }; if (e.e < 0) return [x, g.terrain(x, z), z]; g.at(e.e, e.s, o); return [o.x, g.terrain(o.x, o.z) + o.h, o.z]; }
  // ---------------------------------------------------------------- the people who wait for you
  private cast(who: Who, x: number, y: number, z: number): Npc { const c: Cast = CAST[who], C = this.G.C, n = C.make(x, y, z, c.look, new Rng(Math.floor(c.seed * 1e6) + 11)); n.name = c.name; n.seed = c.seed; n.tone = c.tone; n.mode = 2; n.female = LOOKS[c.look].body[0] === 'f'; const p = this.G.player; n.yaw = Math.atan2(p.x - x, p.z - z); n.task = this.waits(n); C.list.push(n); return n; }
  private waits(n: Npc) { return (dt: number) => { const p = this.G.player; n.st = 'pose'; n.vt = 0; n.face = Math.atan2(p.x - n.x, p.z - n.z); if ((n.dur -= dt) <= 0) { n.dur = 3 + n.seed * 3; n.t = 0; n.clip = n.dist < 14 && n.clip !== 'greeting' ? 'greeting' : 'idle-a'; } return true; }; }
  private rid(n: Npc) { if (!n.dead && this.G.C.list.includes(n)) this.G.C.remove(n); }
  /** bring the people of nearby quests onto the street, and send the others home */
  private crowd() {
    const G = this.G, p = G.player, keep = new Set<string>(); if (!G.loading && !this.staged && (!this.busy || this.run?.s.k === 'race')) for (const q of QUESTS) {
      if (!this.open(q)) continue; const s = this.stepOf(q), who = s.k === 'talk' ? s.who : s.k === 'bring' ? (q.steps[0] as Of<'talk'>).who : null; if (!who || (this.run?.q === q && s.k !== 'talk' && s.k !== 'bring')) continue; const w = this.where(q), key = this.key(q); if (Math.hypot(w[0] - p.x, w[1] - p.z) > SETTLE) continue;
      let sp = this.spots.get(key); if (!sp) { if (!G.marks.settled(w[0], w[1], 60) || !G.W.settled(90)) continue; const f = this.stand(w[0], w[1]) ?? this.road(w[0], w[1]); this.spots.set(key, (sp = f)); if (this.run?.q === q) { this.stop(); this.begin(); if (G.mode === 'play' && this.P.S.dest?.name === q.name) this.lead(this.run!.aim); } }
      keep.add(key); const old = this.people.get(key); if (old && !old.n.dead && G.C.list.includes(old.n)) continue; if (old) { old.m.removeFromParent(); } const n = this.cast(who, sp[0], sp[1], sp[2]), m = marker(STORY.includes(q) ? GOLD : TEAL); G.E.scene.add(m); this.people.set(key, { n, m, q, who, x: sp[0], z: sp[2] });
    }
    for (const [k, v] of this.people) if (!keep.has(k)) { v.m.removeFromParent(); this.rid(v.n); this.people.delete(k); }
  }
  /** after a jump: a few steps in front of the person, looking at them */
  land(p: Place) { const G = this.G, pl = G.player; const q = QUESTS.find(q => q.name === p.name), w = this.stand(p.x, p.z) ?? this.road(p.x, p.z); if (q) this.spots.set(this.key(q), w); let b: P3 = w, yaw = pl.yaw; for (let i = 0; i < 16; i++) { const a = i * .3927, x = w[0] + Math.sin(a) * 5, z = w[2] + Math.cos(a) * 5, s = this.clear(x, z); if (s && G.phys.ray(w[0], w[1] + 1, w[2], Math.sin(a), 0, Math.cos(a), 5) > 4.8) { b = s; yaw = a + Math.PI; break; } } pl.place(b[0], b[1], b[2], yaw); pl.settle(2); G.rig.yaw = yaw + Math.PI; G.rig.pitch = -.08; G.rig.snap = true; this.t = 0; }
  private target(): Target | null {
    const p = this.G.player; if (p.mode !== 'foot' || this.staged) return null; let b: Target | null = null; for (const v of this.people.values()) { const d = Math.hypot(v.n.x - p.x, v.n.z - p.z), s = this.stepOf(v.q); if (d > 2.9 || v.n.dead || Math.abs(v.n.y - p.y) > 2.5) continue; const a = Math.abs(wrapPi(Math.atan2(v.n.x - p.x, v.n.z - p.z) - p.yaw)); if (b && b.score < -2 + a * .3) continue; b = { kind: 'act', label: `Talk to ${CAST[v.who].name}`, sub: v.q.name, score: -2 + a * .3, act: { id: 'quest', label: '', x: v.n.x, y: p.y, z: v.n.z, r: 3, run: () => (s.k === 'talk' ? this.speak(v.q, s, v.n) : this.remind(v.q, v.n)) } }; } return b;
  }
  private remind(q: Quest, n: Npc) { const say = (q.steps[0] as Of<'talk'>).say, l = say[say.length - 1]; this.follow(q, false); this.P.frame(n); this.P.talk.scene(n, CAST[(q.steps[0] as Of<'talk'>).who].role, t => { t.say(l.t); t.offer([{ t: 'I have not forgotten', go: () => t.close() }], true); }); }
  // ---------------------------------------------------------------- talking
  private speak(q: Quest, s: Of<'talk'>, n: Npc) {
    const { P } = this, S = P.S; if (this.L.on !== q.id || !this.run) this.follow(q, false); if (s.take && s.take.some(i => !S.count(i))) { const i = (this.L.at[q.id] ?? 1) - 1; this.stop(); this.L.at[q.id] = i; this.begin(); P.ui.toast('Something from the list is missing.', { bad: true }); return; }
    P.guide.clear(); const offer = !(this.L.at[q.id] ?? 0) && !STORY.includes(q); P.frame(n); let over = false;
    P.talk.scene(n, CAST[s.who].role, t => {
      let i = 0; const done = () => { over = true; t.close(); }, line = () => {
        const b = s.say[i], last = i === s.say.length - 1; t.say(b.t); n.clip = 'idle-talking';
        if (last && s.fork) { t.offer([{ t: s.fork[0], go: () => { this.L.sold = false; done(); } }, { t: s.fork[1], go: () => { this.L.sold = true; done(); } }], true); return; }
        const right: Choice = { t: b.a, em: last && offer ? `${rs(q.cash)}` : undefined, go: () => { if (last) done(); else { i++; line(); } } }; if (!b.ask) { t.offer([right, ...(last && offer ? [{ t: 'Not now', go: () => t.close() }] : [])], true); return; }
        const L = [right, ...b.ask.map(a => ({ t: a, go: () => { t.say('Your Dada just turned over in his grave. Try again!'); P.sound('deny'); t.offer([{ t: 'Sorry, Dada', go: line }], true); } }))]; for (let k = L.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [L[k], L[j]] = [L[j], L[k]]; } t.offer(L, true);
      }; line();
    }, () => { if (!over) return; for (const id of s.take ?? []) S.take(id); if (s.take) this.G.player.pup.play('interact', { fade: .2, loop: false, end: () => this.G.player.pup.move(.25) }); if (s.clue) { P.sound('chime'); P.ui.toast([h('b', null, 'A piece of the recipe'), h('small', { style: 'display:block;color:var(--sage)' }, s.clue)], { time: 8000 }); } if (s.fork && this.L.sold) this.betray(); const gone = this.people.get(this.key(q)); this.next(q); if (gone) this.walkOff(gone); });
  }
  /** they stay a moment, then go about their day */
  private walkOff(v: { n: Npc; m: THREE.Mesh; q: Quest; who: Who; x: number; z: number }) { const s = this.stepOf(v.q), w = this.where(v.q), who = !this.open(v.q) || !(v.q.id in this.L.at) ? null : s.k === 'talk' ? s.who : s.k === 'bring' ? (v.q.steps[0] as Of<'talk'>).who : null; if (who === v.who && Math.hypot(w[0] - v.x, w[1] - v.z) < 60) { for (const [k, q] of this.people) if (q.n === v.n) this.people.delete(k); this.people.set(this.key(v.q), v); this.spots.set(this.key(v.q), [v.x, v.n.y, v.z]); return; } v.m.removeFromParent(); for (const [k, q] of this.people) if (q.n === v.n) this.people.delete(k); if (this.busy || this.run?.s.k === 'escort') this.rid(v.n); else this.free(v.n); }
  /** walk away, and leave the world once nobody is looking */
  free(n: Npc, wait = 2.5) { if (n.dead) return; const G = this.G, a = n.yaw + 2.2 + n.seed * 1.8; let t = 0; n.task = dt => { t += dt; n.face = null; n.st = 'walk'; n.tx = n.x + Math.sin(a) * 5; n.tz = n.z + Math.cos(a) * 5; n.vt = t < wait ? 0 : n.pace; n.clip = t < wait ? 'yes' : n.walk; const c = G.E.cam.position, off = Math.abs(wrapPi(Math.atan2(n.x - c.x, n.z - c.z) - G.rig.yaw - Math.PI)); if (t > 8 && (off > 1.2 || n.dist > 60 || t > 60)) setTimeout(() => this.rid(n), 0); return true; }; }
  private betray() { this.P.S.earn(300000, 'Sold Dada’s recipe'); this.later(2600, () => { this.P.ui.toast([h('b', null, 'Ammi found out.')], { bad: true, time: 5000 }); this.chappal(); }); this.later(6500, () => this.P.ui.toast('He bought the paper. The recipe is still in your head. Make the chai anyway.', { time: 8000 })); this.fame(-20); }
  // ---------------------------------------------------------------- the steps
  private make(q: Quest, s: Step): Run {
    const { P, G } = this, p = G.player, base = { q, s, aim: null as Place | null, marks: [] as Place[], note: s.text, tick: (_: number) => { }, end: () => { } }, spot = (x: number, z: number, name = q.name, kind = 'pin'): Place => ({ name, x, z, kind });
    switch (s.k) {
      case 'talk': { const w = this.place(q); return { ...base, aim: w, marks: [w] }; }
      case 'bring': return this.bring(q, s, base, spot);
      case 'photo': { const L = this.L, left = () => s.of.filter(i => !(L.shots ??= []).includes(i)), R: Run = { ...base, tick: () => { const k = left(); if (!k.length) { L.shots = []; this.next(q); return; } R.note = `Go to ${FAMOUS.find(f => f.id === k[0])!.name} and take a photo`; }, end: () => { } }, set = () => { R.marks = left().map(i => { const f = FAMOUS.find(f => f.id === i)!; return spot(f.x, f.z, f.name, 'photo'); }); R.aim = R.marks[0] ?? null; }; this.snap = () => { const c = G.E.cam.position, k = left().find(i => { const f = FAMOUS.find(f => f.id === i)!, d = Math.hypot(f.x - c.x, f.z - c.z), a = Math.abs(wrapPi(Math.atan2(f.x - c.x, f.z - c.z) - (G.rig.yaw + Math.PI))); return d < f.r + 150 && (a < .62 || d < f.r * .5); }); if (!k) { P.ui.toast('Nice, but not what was asked for. Get closer and face the place.', { bad: true }); return; } L.shots!.push(k); this.P.sound('chime'); P.ui.toast([h('b', null, FAMOUS.find(f => f.id === k)!.name), ' is in the bag.']); set(); this.lead(R.aim); }; set(); R.end = () => { this.snap = undefined; }; return R; }
      case 'grab': {
        const L = this.scatter(s.c, s.r, s.n, 7 + (P.G.day * 31) % 997), all = L.map((w, i) => { const o = patang([0xe0483a, 0x2b9d6b, 0xd64a8a, 0x2c6fb8, 0xf07f2a, 0x6a4bb0][i % 6], 0xf3b52a); o.position.set(w[0], w[1] + 1.5, w[2]); o.scale.setScalar(.75); G.E.scene.add(o); return { o, w }; }); let got = 0; const R: Run = { ...base, left: s.time, marks: L.map(w => spot(w[0], w[2], 'Kite', 'kite')), tick: dt => {
          R.left! -= dt; for (const k of all) { if (!k.o.visible) continue; k.o.rotation.y += dt * 1.8; k.o.rotation.z = Math.sin(this.time * 2 + k.w[0]) * .25; k.o.position.y = k.w[1] + 1.5 + Math.sin(this.time * 2.2 + k.w[2]) * .16; if (Math.hypot(p.x - k.w[0], p.z - k.w[2]) < 2.1 && Math.abs(p.y - k.w[1]) < 3.5) { k.o.visible = false; got++; P.sound('chime'); p.pup.overlay('interact', 1, 1.4, true); R.marks = all.filter(k => k.o.visible).map(k => spot(k.w[0], k.w[2], 'Kite', 'kite')); } }
          R.note = `${s.text}. ${got} of ${all.length}`; if (got >= all.length) this.next(q); else if (R.left! <= 0) this.fail('The boys found the rest of the kites.'); }, end: () => all.forEach(k => k.o.removeFromParent()) }; return R; }
      case 'race': return this.race(q, s, base);
      case 'chase': return this.chase(q, s, base);
      case 'escort': {
        let n: Npc | null = null; const goal = this.road(...s.to), R: Run = { ...base, aim: spot(goal[0], goal[2], q.name), marks: [spot(goal[0], goal[2], q.name, 'side')], tick: () => {
          if (!n || n.dead || !G.C.list.includes(n)) { if (G.loading) return; n = this.cast(s.who, p.x - Math.sin(p.yaw) * 1.3, p.y, p.z - Math.cos(p.yaw) * 1.3); const me = n; n.task = () => { const d = Math.hypot(p.x - me.x, p.z - me.z); me.face = null; if (d > 26) { me.x = p.x - Math.sin(p.yaw) * 1.4; me.z = p.z - Math.cos(p.yaw) * 1.4; me.y = me.ty = p.y; } if (d > 1.7) { me.st = 'walk'; me.tx = p.x; me.tz = p.z; me.vt = clamp(p.speed + (d - 1.7) * .8, .7, 6); me.clip = me.vt > 2.4 ? 'jog' : me.walk; } else { me.st = 'pose'; me.vt = 0; me.face = Math.atan2(p.x - me.x, p.z - me.z); me.clip = 'idle-a'; me.dur = 1; } return true; }; }
          if (G.drive) R.note = 'Munna does not get into cars. Walk with him'; else R.note = s.text; if (!G.drive && Math.hypot(p.x - goal[0], p.z - goal[2]) < 24) this.next(q); }, end: () => { if (n) this.rid(n); } }; return R; }
      case 'cricket': {
        let C: Cricket | null = null, wait = false; const R: Run = { ...base, tick: dt => { if (C) { C.update(dt); return; } if (wait) return; wait = true; void P.fade(() => { if (this.run !== R) return; const f = this.lawn(); if (!f) { this.fail('There is no room to play here.'); return; } for (const v of this.people.values()) this.rid(v.n); C = new Cricket(this, f[0], f[1], f[2], f[3], s.target, s.balls, runs => { if (runs < 0) { this.fail('The match was called off.'); return; } if (runs >= s.target) { this.stop(); this.finish(q, runs); } else { this.L.done[q.id] !== undefined && (this.L.done[q.id] = Math.max(this.L.done[q.id], runs)); this.fail(`${runs} runs. ${s.target - runs} short.`); } }); }); }, end: () => { C?.dispose(); C = null; } }; (R as any).draw = () => C?.draw(); return R; }
      case 'finale': return this.finale(q, base);
    }
  }
  /** an open piece of ground for a match, near the player: [x, y, z, direction of the bowler] */
  private lawn(): [number, number, number, number] | null {
    const G = this.G, p = G.player; let b: [number, number, number, number] | null = null, top = 0; for (let r = 0; r < 82; r += 9) for (let k = 0, n = Math.max(1, Math.round(r / 4)); k < n; k++) { const a = (k / n) * 6.283, s = this.clear(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r); if (!s) continue; for (let i = 0; i < 12; i++) { const t = i * .5236, fx = Math.sin(t), fz = Math.cos(t); let v = 0; for (const [o, m] of [[0, 44], [.5, 30], [-.5, 30], [Math.PI, 5]]) v += Math.min(m, G.phys.ray(s[0], s[1] + .8, s[2], Math.sin(t + o), 0, Math.cos(t + o), m)) / m; let flat = 0; for (const d of [6, 12, 18, 26]) { const x = s[0] + fx * d, z = s[2] + fz * d; flat += Math.abs(G.g.terrain(x, z) - G.g.terrain(s[0], s[2])) * .6 + (G.phys.water(x, z) > -9e3 ? 2 : 0); const e = G.g.nearest(x, z, 12, q => G.g.cls[q] <= 6); if (e.e >= 0 && e.d < 9) flat += .8; } const T = G.rig.trunks(); for (let q = 0; q < T.length; q += 4) { const dx = T[q] - s[0], dz = T[q + 1] - s[2], al = dx * fx + dz * fz, si = Math.abs(dx * fz - dz * fx); if (al > -6 && al < 16 && si < 2) flat += 1; else if (al > 0 && al < 34 && si < 3 + al * .3) flat += .16; } v -= flat + r / 90; if (v > top) { top = v; b = [s[0], s[1], s[2], t]; } } } return top > .9 ? b : null;
  }
  private bring(q: Quest, s: Of<'bring'>, base: Run, spot: (x: number, z: number, n?: string, k?: string) => Place): Run {
    const { P, G } = this, S = P.S; let t = 0; const R: Run = { ...base, tick: dt => {
      const left = s.ids.filter(i => !S.count(i)); if (!left.length) { P.sound('chime'); this.next(q); return; } R.note = 'Buy ' + left.map(i => thing(i)).join(' and '); if ((t -= dt) > 0) return; t = 1.5; R.marks = this.sellers(left).map(w => spot(w.x, w.z, w.name, 'shop')); if (!R.marks.length) R.marks = [this.place(q)]; const a = R.aim; R.aim = R.marks[0]; if (!P.S.dest && a?.name !== R.aim.name && !G.drive) this.lead(R.aim); } }; return R;
  }
  /** the nearest open shop for each thing on the list */
  private sellers(ids: string[]): Place[] { const G = this.G, p = G.player, out: Place[] = []; for (const id of ids) { let b: Place | null = null, bd = 1e9; for (const k of G.C.shopsNear(p.x, p.z, 420)) { if (!ITEMS[id].shops.includes(k.type) || !G.C.isOpen({ open: k.hours }) || !this.stocks(k, id)) continue; const d = Math.hypot(k.wx - p.x, k.wz - p.z); if (d < bd) { bd = d; b = { name: good(id).name, x: k.wx, z: k.wz, kind: 'shop' }; } } if (b) out.push(b); } return out; }
  /** set by the game: does this shop have it today */ stocks: (s: any, id: string) => boolean = () => true;
  private race(q: Quest, s: Of<'race'>, base: Run): Run {
    const { P, G } = this, p = G.player, S = P.S; let i = 0, on = false, need = 0, car: { x: number; z: number } | null = null; const V = s.via.map(w => this.road(...w)), gates = V.map((w, k) => { const g = gateway(k === V.length - 1 ? TEAL : GOLD); g.position.set(w[0], w[1], w[2]); g.visible = false; G.E.scene.add(g); return g; });
    const old = S.cars.find(c => c.kind === s.car && !c.own && c.until > S.now() && Math.hypot(c.x - p.x, c.z - p.z) < 70); car = old ?? P.work.park(s.car, s.paint, { days: .3 }); if (car) P.guide.go({ name: SPECS[s.car].name, x: car.x, z: car.z, kind: 'pin' });
    const R: Run = { ...base, note: `Get on. Your ${SPECS[s.car].name} is waiting`, marks: car ? [{ name: SPECS[s.car].name, x: car.x, z: car.z, kind: 'race' }] : [], tick: dt => {
      if (!car) { this.fail('There is no room on this street for the vehicle.'); return; } const D = G.drive; if (!on) { if (!D) return; on = true; let len = 0, a: P3 = [D.x, 0, D.z]; for (const w of V) { len += P.guide.router.find(a[0], a[2], w[0], w[2], 'drive')?.len ?? Math.hypot(w[0] - a[0], w[2] - a[2]) * 1.4; a = w; } R.left = need = len / s.pace + 12; P.sound('pop'); this.gate(R, V, gates, i); P.ui.toast([h('b', null, 'Go!'), ` ${V.length} gates, ${metres(len)}, ${clock(need)}.`]); return; }
      R.left! -= dt; const w = V[i]; gates[i].rotation.y += dt * .4; if (D && Math.hypot(D.x - w[0], D.z - w[2]) < 11) { P.sound('chime'); gates[i].visible = false; i++; if (i >= V.length) { P.guide.clear(); const spare = R.left!; P.ui.toast([h('b', null, `${clock(spare)} to spare. `), 'What a ride!']); if (i >= V.length && q.steps[q.steps.length - 1] === s) { this.stop(); this.finish(q, Math.max(1, Math.round(spare))); } else this.next(q); return; } this.gate(R, V, gates, i); }
      R.note = D ? `Gate ${i + 1} of ${V.length}` : 'Get back in!'; if (R.left! <= 0) this.fail('Out of time.'); }, end: () => { gates.forEach(g => g.removeFromParent()); } }; return R;
  }
  private gate(R: Run, V: P3[], g: THREE.Group[], i: number) { g[i].visible = true; const w = V[i], pl: Place = { name: i === V.length - 1 ? 'The finish' : 'Gate ' + (i + 1), x: w[0], z: w[2], kind: 'race' }; R.marks = V.slice(i).map((k, j) => ({ name: j === V.length - 1 - i ? 'The finish' : 'Gate ' + (i + j + 1), x: k[0], z: k[2], kind: 'race' })); R.aim = pl; this.P.guide.go({ ...pl }, 'drive'); }
  private chase(q: Quest, s: Of<'chase'>, base: Run): Run {
    const { P, G } = this, p = G.player, g = G.g; let n: Npc | null = null, m: THREE.Mesh | null = null, along = 0, lost = 0, t0 = 0, route = null as ReturnType<typeof P.guide.router.find>;
    // the longest way out through the lanes
    for (let k = 0; k < 10; k++) { const a = G.rig.yaw + Math.PI + k * .63 * (k % 2 ? 1 : -1), r = P.guide.router.find(p.x, p.z, p.x + Math.sin(a) * s.far, p.z + Math.cos(a) * s.far, 'walk'); if (r && r.len > (route?.len ?? 0) && r.len < s.far * 2.2) { route = r; if (r.len > s.far * .9 && k > 3) break; } } void g;
    const R: Run = { ...base, tick: dt => {
      if (!route) { this.fail('He got away.'); return; } const r = route; if (!n) { along = Math.min(13, r.len * .2); const w = P.guide.router.point(r.pts, r.cum, r.n, along); n = this.cast(s.who, w[0], g.terrain(w[0], w[1]) + .1, w[1]); m = marker(0xff5a3c); m.scale.setScalar(1.4); G.E.scene.add(m); P.sound('pop'); const me = n; n.task = d => { const near = Math.hypot(me.x - p.x, me.z - p.z), run = along >= r.len - 1; const sp = run ? 0 : near < 7 ? 4.7 : near > 34 ? 2.4 : near > 20 ? 3.5 : 4.2, w = P.guide.router.point(r.pts, r.cum, r.n, along + 2.2); if (Math.hypot(w[0] - me.x, w[1] - me.z) < 5) along += sp * d; me.st = run ? 'pose' : 'walk'; me.dur = 1; me.tx = w[0]; me.tz = w[1]; me.vt = sp; me.face = null; me.clip = run ? 'kneel' : sp > 3 ? 'sprint' : 'jog'; me.road = false; return true; }; }
      t0 += dt; if (n.dead) { this.fail('He got away.'); return; } const d = Math.hypot(n.x - p.x, n.z - p.z); m!.position.set(n.x, n.y + 2.3, n.z); m!.rotation.y += dt * 4; R.marks = [{ name: CAST[s.who].name, x: n.x, z: n.z, kind: 'thief' }]; R.note = `${s.text}. ${metres(d)}`; lost = d > 75 ? lost + dt : 0; if (lost > 4) { this.fail('He got away.'); return; }
      if (d < 2.3 && t0 > 1.5 && !G.drive) { P.sound('bump'); p.pup.play('interact', { fade: .1, loop: false, end: () => p.pup.move(.2) }); const x = n.x, z = n.z, y = n.y; this.next(q); const nx = this.stepOf(q); if (this.L.on === q.id && nx.k === 'talk' && nx.who === s.who) { this.spots.set(this.key(q), [x, y, z]); (nx as Of<'talk'>).at = [x, z]; this.stop(); this.begin(); this.t = 0; P.guide.clear(); } } }, end: () => { m?.removeFromParent(); if (n) this.rid(n); } }; return R;
  }
  /** everybody you met, a cup of tea, and the sky on fire */
  private finale(q: Quest, base: Run): Run {
    const { P, G } = this, p = G.player; let t = -1, begun = false; const men: Npc[] = [], cards = h('div.credits-end'); const R: Run = { ...base, tick: dt => {
      if (!begun) { begun = true; this.staged = G.plain = true; void P.fade(() => { if (this.run !== R) return; G.hour = 18.75; G.setWeather('sunny', true); const sp = this.stand(p.x, p.z) ?? [p.x, p.y, p.z], yaw = Math.atan2(-3373 - sp[0], -7440 - sp[2]); p.place(sp[0], sp[1], sp[2], yaw + Math.PI); G.facing = yaw + Math.PI; G.E.cascadeDirty = true; const L: Who[] = ['bashir', 'karim', 'nazir', 'bano', 'billu', 'pappu', 'mithu']; L.forEach((w, i) => { const a = yaw + (i - 3) * .36 + .02, d = 2.1 + (i % 2) * .55, n = this.cast(w, sp[0] + Math.sin(a) * d * (i === 3 ? 1.25 : 1), sp[1], sp[2] + Math.cos(a) * d); n.task = dt2 => { n.st = 'pose'; n.vt = 0; n.face = Math.atan2(p.x - n.x + Math.sin(yaw + Math.PI) * 5, p.z - n.z + Math.cos(yaw + Math.PI) * 5); if ((n.dur -= dt2) <= 0) { n.dur = 2.5 + n.seed * 3; n.t = 0; n.clip = w === 'mithu' ? 'confused' : ['clapping', 'cheer-one-arms', 'idle-talking', 'cheer-two-arms'][Math.floor(Math.random() * 4)]; } return true; }; men.push(n); }); this.booms = new Fireworks(-3373, G.g.terrain(-3373, -7440), -7440); G.E.scene.add(this.booms.mesh); P.eat(['chai']); P.ui.hudEl.parentElement!.append(cards); fill(cards, ur('دادا جان کی چائے'), h('b', null, 'Dada Jaan’s Chai'), h('p', null, this.L.sold ? 'The paper was sold. The taste was not for sale.' : 'The stall by the Minar is open again.')); P.ui.quiet = true; P.ui.refresh(); P.lock = false; G.busy = true; t = 0; }); return; }
      if (t < 0) return; t += dt; G.busy = true; cards.classList.toggle('on', t > 2.5 && t < 14); const yaw = Math.atan2(-3373 - p.x, -7440 - p.z); G.facing = yaw + Math.PI; G.rig.shot = { yaw: yaw + Math.PI + .34 - t * .035, pitch: .1 + Math.min(.13, t * .012), dist: 4.6 + t * .16, turn: 0, drop: .1 }; if (Math.floor(t * 1.2) !== Math.floor((t - dt) * 1.2) && Math.random() < .3) P.sound('chime'); if (t > 16) { this.stop(); P.S.carts.push(0, 1); this.finish(q); P.ui.toast([h('b', null, 'Dada’s stall is yours.'), ' Press ', P.ui.key('stall'), ' on a pavement to set up a cart, free of charge.'], { time: 9000 }); } }, end: () => { this.staged = G.plain = false; G.busy = false; G.facing = null; G.rig.shot = null; cards.remove(); P.ui.quiet = false; P.ui.refresh(); const b = this.booms; this.later(12000, () => { b?.dispose(); if (this.booms === b) this.booms = null; }); for (const n of men) this.free(n, 1 + n.seed * 3); } }; return R;
  }
  /** a photograph was taken */ snap?: () => void;
  // ---------------------------------------------------------------- golden kites
  /** one hides near every famous place */
  private hunt() {
    const G = this.G, p = G.player; if (this.kite) { if (Math.hypot(this.kite.p[0] - p.x, this.kite.p[2] - p.z) > 220 || this.L.kites.includes(this.kite.id)) { this.kite.o.removeFromParent(); this.kite = null; } else return; } if (G.loading) return;
    const f = FAMOUS.filter(f => !this.L.kites.includes(f.id) && Math.hypot(f.x - p.x, f.z - p.z) < 130).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; if (!f || !G.W.settled(90) || !G.marks.settled(f.x, f.z, 60)) return; const s = hash(f.x | 0, f.z | 0, 5) * 6.283; for (let i = 0; i < 40; i++) { const a = s + i * 2.4, d = Math.min(f.r * .55, 62) + (i % 7) * 4, w = this.clear(f.x + Math.sin(a) * d, f.z + Math.cos(a) * d); if (!w) continue; const o = patang(0xffc21a, 0xfff0a8); o.position.set(w[0], w[1] + 1.7, w[2]); G.E.scene.add(o); this.kite = { id: f.id, o, p: w }; return; }
  }
  private take() { const k = this.kite!, { P } = this; k.o.removeFromParent(); this.kite = null; this.L.kites.push(k.id); const n = this.L.kites.length; P.sound('chime'); P.S.earn(KITE_CASH, 'A golden kite'); this.fame(3); P.ui.toast([h('b', null, 'Golden kite!'), ` ${n} of ${FAMOUS.length}. ${n === 1 ? 'One hides near every famous place.' : ''}`], { time: 5000 }); if (n === FAMOUS.length) { P.S.earn(100000, 'Every golden kite in Lahore'); this.banner('Every golden kite found', 'Patang Baaz', 'پتنگ باز', rs(100000)); this.fame(60); } }
  // ---------------------------------------------------------------- your mother
  private mother(dt: number) {
    const { P } = this, S = P.S, e = this.errand; if (e) { const now = S.count(e.id); if (now > e.had) { S.take(e.id); this.errand = null; const c = good(e.id).price + 250; S.earn(c, 'From Ammi'); this.fame(5); P.sound('chime'); P.ui.toast([`A boy on a bicycle takes the ${thing(e.id)} home. `, h('b', null, 'Ammi is happy.'), ' For now.'], { time: 6000 }); this.ammiT = 420; return; } e.had = now; if ((e.left -= dt) <= 0) { this.errand = null; this.ammiT = 420; this.fame(-3); P.ui.toast([h('b', null, 'You forgot.'), ' Ammi did not.'], { bad: true }); this.chappal(); } return; }
    if (this.busy || P.social.ring || P.ui.open || P.lock || this.G.player.mode !== 'foot' || (this.ammiT -= dt) > 0 || !('s1' in this.L.done) || this.G.hour < 8.5 || this.G.hour > 21) return; this.ammiT = 420; P.social.ring = { f: AMMI, t: 15, next: 0, about: 'ammi' };
  }
  missed() { this.fame(-2); this.later(1600, () => { this.P.ui.toast(['You did not answer ', h('b', null, 'Ammi.')], { bad: true }); this.chappal(); }); }
  /** the call itself, inside the phone page */
  ring(say: (key: string, more?: Choice[]) => void, end: (key?: string) => void) { const [id, line] = ERRANDS[Math.floor(Math.random() * ERRANDS.length)]; say(line, [{ t: 'Yes, Ammi. Right away', em: '6 minutes', go: () => { this.errand = { id, left: 360, had: this.P.S.count(id) }; end('Good. And eat something, you sound thin.'); } }, { t: 'Ammi, I am busy', go: () => { end('Busy? I will show you busy!'); this.fame(-2); this.later(4200, () => this.chappal()); } }]); }
  /** it never misses */
  chappal() { if (this.slip) return; const G = this.G, p = G.player, a = G.rig.yaw + (Math.random() < .5 ? .5 : -.5), o = slipper(), from: P3 = [p.x - Math.sin(a) * 24, p.y + 7, p.z - Math.cos(a) * 24]; G.E.scene.add(o); this.slip = { o, t: 0, from, hit: false }; this.P.sound('swish'); }
  private fly(dt: number) {
    const s = this.slip!, G = this.G, p = G.player, T = 1.25, px = G.drive ? G.drive.x : p.x, py = (G.drive ? G.drive.y + G.drive.m.h : p.y + p.head) - .05, pz = G.drive ? G.drive.z : p.z; s.t += dt; if (!s.hit) { const u = Math.min(1, s.t / T); s.o.position.set(s.from[0] + (px - s.from[0]) * u, s.from[1] + (py - s.from[1]) * u + Math.sin(u * Math.PI) * 2.4, s.from[2] + (pz - s.from[2]) * u); s.o.rotation.set(s.t * 13, s.t * 5, s.t * 9); if (u >= 1) { s.hit = true; s.from = [px, py, pz]; s.t = 0; G.rig.shake = .13; this.P.sound('slap'); if (p.mode === 'foot' && !this.staged) p.pup.play('confused', { fade: .1, loop: false, end: () => p.pup.move(.25) }); this.P.ui.toast('Ammi’s chappal never misses.', { time: 4500 }); } }
    else { const g = G.phys.ground(s.from[0], s.from[1], s.from[2], .3).y, y = s.from[1] + 2.2 * s.t - 4.9 * s.t * s.t; s.o.position.set(s.from[0] + Math.min(s.t, .75) * .9, Math.max(g + .03, y), s.from[2]); if (y > g + .03) s.o.rotation.x += dt * 9; else s.o.rotation.set(-Math.PI / 2, 0, 1); if (s.t > 7) { s.o.removeFromParent(); this.slip = null; } }
  }
  // ---------------------------------------------------------------- every frame
  private time = 0; private shop: Place | null = null;
  reset() { this.stop(); for (const t of this.timers) clearTimeout(t); this.timers = []; for (const v of this.people.values()) { v.m.removeFromParent(); this.rid(v.n); } this.people.clear(); this.spots.clear(); this.kite?.o.removeFromParent(); this.kite = null; this.slip?.o.removeFromParent(); this.slip = null; this.booms?.dispose(); this.booms = null; this.errand = null; this.ammiT = 260; this.seen = ''; this.staged = this.G.plain = false; }
  update(dt: number) {
    const G = this.G, P = this.P; if (!dt || G.mode !== 'play' || !P.live) return; this.time += dt; if (G.loading) return; if (this.slip) this.fly(dt); if (this.booms?.update(dt)) P.sound('boom'); if (!this.run && this.L.on) this.begin(); else if (!this.run && this.chapter) { this.L.on = this.chapter.id; this.begin(); }
    if (!P.lock || this.staged) this.run?.tick(dt); if ((this.t -= dt) <= 0) { this.t = .6; this.crowd(); this.hunt(); this.shop = this.errand ? this.sellers([this.errand.id])[0] ?? null : null; } this.mother(dt); const k = this.kite, p = G.player; if (k) { k.o.rotation.y += dt * 1.6; k.o.position.y = k.p[1] + 1.7 + Math.sin(this.time * 2) * .14; if (Math.hypot(k.p[0] - p.x, k.p[2] - p.z) < 2 && Math.abs(k.p[1] - p.y) < 3 && !G.drive) this.take(); }
    for (const v of this.people.values()) { v.m.position.set(v.n.x, v.n.y + 2.15 * v.n.scale + Math.sin(this.time * 3) * .05, v.n.z); v.m.rotation.y = this.time * 2; const s = clamp(v.n.dist / 16, 1, 4); v.m.scale.setScalar(s); } this.tracker();
  }
  /** the reminder on the screen */
  private tracker() {
    const R = this.run, e = this.errand, p = this.G.player, far = R?.aim && !this.busy ? Math.hypot(R.aim.x - p.x, R.aim.z - p.z) : 0, key = [R?.q.id, R?.note, far > 25 ? metres(far) : '', R?.left === undefined ? '' : Math.ceil(R.left), e ? e.id + Math.ceil(e.left) : '', this.staged].join('|'); if (key === this.seen) return; this.seen = key; this.el.classList.toggle('hide', (!R && !e) || this.staged);
    fill(this.el, R && h('div.now' + (STORY.includes(R.q) ? '' : '.side'), null, icon(UI_ICON.quest), h('div', null, h('b', null, R.q.name), h('span', null, R.note, far > 25 ? ` · ${metres(far)}` : '')), R.left !== undefined && h('em' + (R.left < 15 ? '.low' : ''), null, clock(R.left))), e && h('div.now.ammi', null, icon(UI_ICON.phone), h('div', null, h('b', null, 'Ammi needs ' + thing(e.id)), h('span', null, 'Buy it from a shop')), h('em' + (e.left < 60 ? '.low' : ''), null, clock(e.left))));
  }
  draw() { (this.run as any)?.draw?.(); }
}

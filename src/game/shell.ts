// From the loading curtain to the menu, the opening flight, play, and back again.
import { Menus } from '../ui/menu';
import { fill, h, ur } from '../ui/dom';
import type { Game } from './game';
import { Backdrop, Film, START } from './film';
import type { Play } from './play';
import { photos, Saves, type Slot } from './save';
import { State } from './state';
import type { Settings } from './settings';
import { garment } from '../economy/wardrobe';
import { TOUCH } from '../core/device';
import { Touch } from '../ui/touch';
/** where the character is made: morning sun on the face, the Minar behind */
const MIRROR = [-3318, -7411, .72];
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
export class Shell {
  menus: Menus; saves: Saves; private back: Backdrop; private film: Film | null = null; private bars: HTMLElement; private words: HTMLElement; private hint: HTMLElement; private busy = false;
  constructor(public G: Game, public P: Play, public set: Settings) {
    this.saves = new Saves(G, P); this.menus = new Menus(P, set, this.saves); this.back = new Backdrop(G); const root = P.ui.root; root.append((this.bars = h('div.bars', null, h('i'), h('i'))), (this.words = h('div.words')), (this.hint = TOUCH ? h('div.skip', null, 'Tap to skip') : h('div.skip', null, h('span.key', null, 'Space'), 'Skip'))); if (TOUCH) new Touch(P); set.onEase = n => P.ui.toast(`Graphics set to ${n} to keep the game smooth. You can change this in Settings.`, { time: 6000 });
    this.menus.flow = { begin: () => this.begin(), resume: () => { const s = this.saves.latest(); if (s) this.load(s); }, load: s => this.load(s), make: () => this.make(), home: () => this.home(), quit: () => this.home(), exit: () => this.exit() }; P.openPause = () => this.menus.pause(); P.openProfile = () => this.menus.profile(); P.onPhoto = b => { photos.add({ blob: b, place: P.whereName(), when: Date.now(), day: G.day, hour: G.hour }).catch(() => P.ui.toast('The browser would not store the photo.', { bad: true })); };
    G.input.onLock = on => { if (!on && P.live && G.mode === 'play' && !P.ui.open && !P.lock && !G.loading && document.hasFocus()) this.menus.pause(); }; window.addEventListener('blur', () => { if (P.live && G.mode === 'play' && !P.ui.open && !P.lock && !G.loading) this.menus.pause(); }); window.addEventListener('beforeunload', () => this.saves.now()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.saves.now(); }); G.E.r.domElement.addEventListener('webglcontextlost', () => this.lost());
    const skip = (e: Event) => { if (G.mode === 'intro' && this.film && (e.type === 'pointerdown' || ['Space', 'Enter', 'Escape', 'KeyE'].includes((e as KeyboardEvent).code))) { e.preventDefault(); this.film.skip(); } }; window.addEventListener('keydown', skip); G.E.r.domElement.addEventListener('pointerdown', skip); set.onChange = p => { P.ui.mini.parentElement!.classList.toggle('hide', !p.mini); }; set.onChange(set.p); G.systems.push({ update: dt => { this.saves.update(dt); this.climate(dt); this.set.pace(Math.max(dt, G.dt)); } });
  }
  /** phones take the graphics away when another app needs the memory: save, open the page again and carry on from the same spot */
  private lost() {
    const P = this.P, K = 'lahore.lost', often = Date.now() - +(sessionStorage.getItem(K) ?? 0) < 120e3, again = () => location.reload(); this.saves.now(); sessionStorage.setItem(K, String(Date.now())); if (P.live) sessionStorage.setItem('lahore.back', '1');
    if (often) { fill(P.veil, h('div.voyage', null, h('b', null, 'Out of graphics memory'), h('span', null, 'Your game is saved. Close other apps and tabs, then try again.'), h('button.btn.go', { onclick: again }, 'Try again'))); P.veil.style.opacity = '1'; P.veil.style.pointerEvents = 'auto'; } else if (document.hidden) document.addEventListener('visibilitychange', again, { once: true }); else again();
  }
  /** Lahore in December: foggy mornings, mostly clear afternoons, now and then dust or rain */
  private spell = 420; private climate(dt: number) {
    const G = this.G, w = this.set.p.sky; if (!this.P.live || G.mode !== 'play') return; if (w !== 'auto') { if (G.weather !== w) G.setWeather(w); this.spell = 60; return; } if ((this.spell -= dt * (G.timeScale / 30)) > 0) return; this.spell = 260 + Math.random() * 420;
    const early = G.hour > 3 && G.hour < 9.5, late = G.hour > 20 || G.hour <= 3, L: [string, number][] = early ? [['fog', .36], ['sunny', .38], ['cloudy', .16], ['dusty', .1]] : late ? [['sunny', .5], ['fog', .2], ['cloudy', .2], ['rain', .1]] : [['sunny', .54], ['cloudy', .21], ['dusty', .13], ['rain', .12]]; let r = Math.random(); for (const [n, p] of L) if ((r -= p) <= 0) { G.setWeather(n); break; }
  }
  /** black out, do something slow, and come back */
  private async curtain(f: () => Promise<void> | void, title = '', sub = '') { const P = this.P, v = P.veil; this.busy = true; if (title) fill(v, h('div.voyage', null, h('b', null, title), sub && h('span', null, sub), h('i', null, h('div.ribbon')))); v.style.opacity = '1'; await wait(420); try { await f(); } finally { await wait(160); v.style.opacity = '0'; this.busy = false; setTimeout(() => { if (!this.busy) fill(v); }, 420); } }
  // ---------------------------------------------------------------- the menu
  async home(first = false) { if (this.busy) return; const P = this.P, G = this.G; const go = async () => { if (P.live) await this.saves.write('auto'); P.live = false; P.ui.closeAll(); P.ui.quiet = true; G.ready = false; G.input.enabled = false; G.input.unlock(); P.clean(); await this.back.open(0); this.menus.home(); P.ui.refresh(); }; if (first) { G.veiled = true; try { await go(); await G.E.prepare(); } finally { G.veiled = false; } } else await this.curtain(go, 'Lahore', 'Saving your game'); }
  private exit() { this.saves.now(); window.close(); setTimeout(() => this.menus.bye(), 160); }
  // ---------------------------------------------------------------- a new life
  private make() {
    if (this.busy) return; const P = this.P, G = this.G, S = P.S; this.curtain(async () => {
      this.back.close(); P.ui.closeAll(); S.load(new State().toJSON()); P.reset(); G.day = 1; G.hour = START.hour; G.setWeather('sunny', true); G.mode = 'play'; G.ready = false; P.ui.quiet = true; P.lock = true; await G.teleport(MIRROR[0], MIRROR[1], MIRROR[2]); G.input.enabled = false; let turn = .1, close = false; const p = G.player, yaw = p.yaw, frame = () => { G.rig.shot = close ? { yaw: yaw + turn, pitch: .02, dist: 1.05, turn: -.3, drop: .05 } : { yaw: yaw + turn, pitch: .03, dist: 3.1, turn: -.31, drop: .68 }; }; frame(); G.facing = yaw;
      this.menus.maker({ look: c => { close = c; frame(); }, turn: d => { turn += d; frame(); }, back: () => { G.rig.shot = null; G.facing = null; P.lock = false; this.home(true); }, go: () => this.begin() }); P.ui.refresh();
    });
  }
  private async begin() {
    if (this.busy) return; const P = this.P, G = this.G, S = P.S; await this.curtain(async () => { G.rig.shot = null; G.facing = null; P.lock = false; P.ui.closeAll(); P.ui.quiet = true; P.ui.refresh(); this.film = new Film(G); this.film.cue = i => this.say(i, S.name); this.film.done = () => this.land(); this.film.start(); await this.film.ready(); this.bars.classList.add('on'); this.hint.classList.add('on'); });
  }
  private say(i: number, name: string) { const w = this.words, L: (() => Node)[] = [() => h('p', null, 'Thirteen million people live here.'), () => h('p', null, 'This morning, one more got off the train.'), () => h('div.big', null, ur('لاہور'), h('b', null, 'LAHORE')), () => document.createTextNode(''), () => h('div.name', null, h('b', null, name), h('span', null, 'Rs 25,000 in hand. No plan yet.')), () => document.createTextNode('')]; w.classList.remove('on'); setTimeout(() => { if (!this.film) return; fill(w, L[i]()); requestAnimationFrame(() => { if (this.film) w.classList.add('on'); }); }, i ? 500 : 0); }
  private land() {
    const P = this.P, G = this.G, S = P.S, sk = this.film?.t ?? 0; this.film = null; this.bars.classList.remove('on'); this.hint.classList.remove('on'); this.words.classList.remove('on'); const go = () => { G.mode = 'play'; G.ready = true; G.input.enabled = true; P.live = true; P.lock = false; P.ui.quiet = false; P.fresh(); this.saves.touch(); P.ui.refresh(); G.input.lock(); P.welcome(); void S; };
    if (sk >= 40) go(); else this.curtain(async () => { G.hour = Math.max(G.hour, 8.5); G.mode = 'play'; await G.teleport(START.x, START.z, START.yaw); G.rig.pitch = .13; go(); });
  }
  // ---------------------------------------------------------------- an old one
  async load(s: Slot) { if (this.busy) return; const P = this.P, G = this.G; await this.curtain(async () => { this.back.close(); P.ui.closeAll(); P.reset(); G.hero = false; G.mode = 'play'; G.ready = false; await this.saves.load(s); G.ready = true; P.live = true; P.lock = false; P.ui.quiet = false; G.input.enabled = true; P.ui.refresh(); G.input.lock(); }, s.place, `${s.name}, day ${s.day}`); }
}
void garment;

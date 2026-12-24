// What the player can tune. Kept apart from saves, so one set of preferences covers every game.
import { damp } from '../core/util';
import { QUALITY } from '../render/engine';
import type { Game } from './game';
import { DEFAULT_KEYS, type Action } from './input';
import { suggested, TOUCH } from '../core/device';
export interface Prefs { preset: string; scale: number; auto: boolean; crowd: number; traffic: number; fov: number; sens: number; invert: boolean; keys: Record<Action, string>; master: number; city: number; effects: number; voices: number; music: number; day: number; sky: string; mini: boolean; seen: boolean; /** the player chose the graphics level, so leave it alone */ picked: boolean }
export const BASE: Prefs = { preset: 'high', scale: 1, auto: true, crowd: 1, traffic: 1, fov: 58, sens: 1, invert: false, keys: { ...DEFAULT_KEYS }, master: .8, city: .8, effects: .8, voices: .8, music: .7, day: 48, sky: 'auto', mini: true, seen: false, picked: false };
const KEY = 'lahore.settings', STEPS = [1, .9, .8, .7, .6, .5], LADDER = ['ultra', 'high', 'medium', 'low', 'phone'], /** frames per second worth fighting for */ GOAL = TOUCH ? 29 : 53;
/** what the player reads */
export const levelName = (k: string) => (k === 'phone' && !TOUCH ? 'Lightest' : QUALITY[k].name);
export class Settings {
  p: Prefs; private g: Game | null = null; private made = ''; private slow = 0; private quick = 0; private level = 0; private bar = 1 / 60; private hold = 3; private worst = 0; private was = 0; private duds = 0; onChange: (p: Prefs) => void = () => { };
  constructor() { let o: any = {}; try { o = JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { /* a damaged entry falls back to the defaults */ } this.p = { ...BASE, ...o, keys: { ...DEFAULT_KEYS, ...(o.keys ?? {}) } }; this.p.picked = o.picked ?? (!!o.preset && o.preset !== 'high'); if (!this.p.picked && !o.preset) this.p.preset = suggested(); if (!QUALITY[this.p.preset]) this.p.preset = 'high'; }
  /** told when the game picks a lighter level by itself */ onEase?: (name: string) => void;
  /** drawing less sharply did not help: take the next lighter level, unless the player chose this one */
  private ease() { const n = LADDER[LADDER.indexOf(this.p.preset) + 1]; if (this.p.picked || !n || (n === 'phone' && !TOUCH && this.bar < 1 / 22)) return false; this.p.preset = n; this.duds = this.was = this.slow = this.quick = 0; this.apply(); this.save(); this.hold = 5; this.onEase?.(levelName(n)); return true; }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.p)); } catch { /* private windows may refuse storage */ } }
  set<K extends keyof Prefs>(k: K, v: Prefs[K]) { this.p[k] = v; this.apply(); this.save(); }
  attach(g: Game) { this.g = g; this.apply(); }
  apply() {
    const g = this.g, p = this.p; this.onChange(p); if (!g) return; const b = QUALITY[p.preset], q = { ...b, scale: b.scale * p.scale, crowd: b.crowd * p.crowd, traffic: b.traffic * p.traffic }, id = [p.preset, p.scale].join(); if (id !== this.made) { this.made = id; this.level = 0; g.E.dyn = 1; g.E.setQuality(q); } else g.E.q = q; g.applyQuality(); if (!p.auto && g.E.dyn !== 1) { this.level = 0; g.E.dyn = 1; g.E.applyScale(); }
    g.rig.fov = p.fov; g.input.sens = p.sens; g.input.invert = p.invert; g.input.keys = p.keys; g.timeScale = 1440 / p.day;
  }
  /** lower the drawing resolution in steps when frames run late, and raise it again once there is room */
  pace(dt: number) {
    const g = this.g; if (!g || !this.p.auto || g.loading || document.hidden) return; if (dt > .4) { if (++this.stuck < 4) return; dt = .4; } else this.stuck = 0; this.bar = damp(this.bar, dt, 1.2, dt); this.hold -= dt; const late = this.bar > 1 / GOAL, easy = this.bar < 1 / (GOAL * 1.1); this.slow = late ? this.slow + dt : 0; this.quick = easy ? this.quick + dt : 0; if (this.hold > 0) return;
    // a coarser picture that did not make frames any quicker is not worth having: the processor is the limit, so go back and leave it for a while
    if (this.was) { const gain = this.was / this.bar; this.was = 0; this.duds = gain < 1.07 ? this.duds + 1 : 0; if (late && this.duds >= 2) { if (this.bar > 1 / (GOAL * .85) && this.ease()) return; this.level = Math.max(0, this.level - this.duds); this.duds = 0; this.to(); this.hold = 45; return; } }
    // far too slow: a lighter level first, a blurrier picture later
    if (this.slow > 1.6 && this.bar > 1 / (GOAL * .66) && this.ease()) return;
    if (this.slow > 3 && this.level === STEPS.length - 1 && this.bar > 1 / (GOAL * .85) && this.ease()) return;
    if (this.slow > 1.4 && this.level < STEPS.length - 1) { this.was = this.bar; this.level++; this.worst = this.level; this.to(); } else if (this.quick > (this.level === this.worst ? 24 : 9) && this.level > 0) { this.level--; this.to(); }
  }
  /** frames in a row that took nearly half a second or longer */ private stuck = 0;
  private to() { const g = this.g!; g.E.dyn = STEPS[this.level]; g.E.applyScale(); this.hold = 2.5; this.slow = this.quick = 0; }
}

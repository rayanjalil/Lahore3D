// The interface shell: on-screen display, speech bubbles, notices, and one panel at a time over the running world.
import './ui.css';
import './small.css';
import type { Npc } from '../actors/crowd';
import type { Game } from '../game/game';
import { keyName, type Action } from '../game/input';
import type { State } from '../game/state';
import { clamp, damp } from '../core/util';
import { clockText, fill, h, icon, rs, ur, type Child } from './dom';
import { UI_ICON } from './icons';
import { TOUCH } from '../core/device';
import { urduOf, type Speaker } from '../audio/voices';
export interface Panel { id: string; el: HTMLElement; pause?: boolean; hud?: boolean; keep?: boolean; onKey?(a: Action, e: KeyboardEvent): boolean | void; onRaw?(e: KeyboardEvent): boolean | void; onClose?(): void; tick?(dt: number): void; toggle?: Action }
const SKY: Record<string, [string, string]> = { sunny: ['sun', 'Clear'], cloudy: ['cloud', 'Cloudy'], rain: ['rain', 'Rain'], fog: ['fog', 'Fog'], dusty: ['dust', 'Dust'] };
interface Bubble { el: HTMLElement; t: number; w: number; h: number; /** pixels raised to clear a nearer one */ up: number }
export class UI {
  root = h('div'); stack: Panel[] = []; hudEl: HTMLElement; mini = document.createElement('canvas'); private purse: HTMLElement; private money: HTMLElement; private clock: HTMLElement; private prompt: HTMLElement; private where: HTMLElement; private areaEl: HTMLElement; private toasts: HTMLElement; private guide: HTMLElement; private speed: HTMLElement; private cross: HTMLElement; private grab: HTMLElement; private grabT = 0; private act: Action = 'interact'; private lastPrompt = ''; private lastClock = ''; private lastGuide = ''; private lastSpeed = ''; private bubbles = new Map<Npc, Bubble>(); private whereT = 0; quiet = false; shown = 0; /** number keys while walking, used by the haggle card */ quick: ((i: number) => boolean) | null = null; onPanel?: (open: boolean) => void;
  constructor(public G: Game, public S: State) {
    this.root.id = 'ui'; document.body.append(this.root); this.mini.width = this.mini.height = 392;
    this.hudEl = h('div.hud.off', null,
      this.purse = h('div.purse.shade', null, this.money = h('b'), this.clock = h('span')), this.prompt = h('div.prompt'), this.where = h('div.where.shade'), h('div.mini', null, this.mini, this.areaEl = h('div.area.shade')), this.guide = h('div.guide.hide'), this.speed = h('div.speed.shade.hide'), this.toasts = h('div.toasts'), this.cross = h('div.cross.hide'), this.grab = h('div.grab', null, icon(UI_ICON.mouse), 'Click the picture to look around'));
    this.root.append(this.hudEl); this.prompt.onclick = () => G.input.tap(this.act); this.coins(); S.bus.on('money', (n: number) => { this.coins(); if (n) { this.purse.querySelector('.delta')?.remove(); const d = h('div.delta.' + (n > 0 ? 'up' : 'dn'), null, (n > 0 ? '+ ' : '− ') + rs(Math.abs(n))); this.purse.append(d); setTimeout(() => d.remove(), 1950); } });
    G.input.onPress = (a, e) => this.press(a, e); window.addEventListener('keydown', e => { const p = this.top, m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code); if (!p && m && this.quick && this.G.mode === 'play' && !(e.target instanceof HTMLInputElement) && this.quick(+m[1])) { e.preventDefault(); e.stopImmediatePropagation(); return; } if (p?.onRaw && !(e.target instanceof HTMLInputElement) && p.onRaw(e)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    window.addEventListener('keydown', e => { if (e.target instanceof HTMLInputElement && e.code === 'Escape') { (e.target as HTMLElement).blur(); e.stopPropagation(); if (this.top && !this.top.keep) this.close(); } }, true);
  }
  private coins() { this.money.textContent = rs(this.S.money); }
  get top(): Panel | undefined { return this.stack[this.stack.length - 1]; }
  get open() { return this.stack.length > 0; }
  key(a: Action) { return TOUCH ? h('span.key', null, icon(UI_ICON.hand)) : h('span.key', null, keyName(this.G.input.keys[a])); }
  // ---------------------------------------------------------------- panels
  show(p: Panel) { const t = this.top; if (t?.id === p.id) this.close(true); this.stack.push(p); this.root.append(p.el); this.G.input.enabled = false; this.G.input.down.clear(); this.G.input.unlock(); this.onPanel?.(true); this.sync(); setTimeout(() => (p.el.querySelector('[autofocus]') as HTMLElement | null)?.focus(), 30); return p; }
  close(silent = false) { const p = this.stack.pop(); if (!p) return; p.el.remove(); p.onClose?.(); if (!this.stack.length && !silent) { if (this.G.mode === 'play' || (p.pause && this.G.ready)) { this.G.input.enabled = true; this.G.input.lock(); } this.onPanel?.(false); } this.sync(); }
  closeAll() { while (this.stack.length > 1) this.close(true); this.close(); }
  replace(p: Panel) { this.close(true); return this.show(p); }
  private sync() { if ((this.G.mode === 'play' || this.G.mode === 'pause') && this.G.ready) this.G.mode = this.stack.some(p => p.pause) ? 'pause' : 'play'; const m = this.G.mode, on = m === 'play' && !this.quiet && (!this.open || !!this.top?.hud); this.hudEl.classList.toggle('off', !on); }
  refresh() { this.sync(); }
  /** extra shortcuts supplied by the game while no panel is open */
  keys: (a: Action) => boolean = () => false;
  private press(a: Action, e: KeyboardEvent): boolean {
    const p = this.top; if (p) { if (p.onKey?.(a, e)) return true; if (p.keep) return false; if (a === 'pause' || (p.toggle === a && a !== undefined)) { this.close(); return true; } return true; } return this.G.mode === 'play' ? this.keys(a) : false;
  }
  /** a side panel with the standard heading */
  side(id: string, title: string, o: { sub?: string; ur?: string; wide?: boolean; toggle?: Action; onClose?(): void } = {}) { const body = h('div.body'), tabs = h('div.tabs.hide'), foot = h('footer.hide'), sub = h('small', null, o.sub ?? ''), el = h('section.panel' + (o.wide ? '.wide' : ''), { role: 'dialog', 'aria-label': title }, h('div.ribbon'), h('header', null, h('h2', null, title, sub), o.ur && ur(o.ur), h('button.btn.sq.sm', { title: 'Close', 'aria-label': 'Close', onclick: () => this.close() }, icon(UI_ICON.close))), tabs, body, foot); return { panel: { id, el, toggle: o.toggle, onClose: o.onClose } as Panel, body, tabs, foot, sub }; }
  tabbar(el: HTMLElement, names: string[], on: string, pick: (n: string) => void) { el.classList.toggle('hide', names.length < 2); fill(el, names.map(n => h('button.tab' + (n === on ? '.on' : ''), { onclick: () => pick(n) }, n))); }
  // ---------------------------------------------------------------- notices
  toast(t: Child, o: { bad?: boolean; pic?: string; time?: number } = {}) { const e = h('div.toast' + (o.bad ? '.bad' : ''), null, o.pic && h('div.pic', { html: o.pic }), h('div', null, t)); this.toasts.append(e); while (this.toasts.children.length > 4) this.toasts.firstChild!.remove(); setTimeout(() => { e.classList.add('out'); setTimeout(() => e.remove(), 520); }, o.time ?? 3600); }
  /** the name of a place as you arrive */
  arrive(name: string, urdu = '') { fill(this.where, h('b', null, name), urdu && ur(urdu)); this.where.classList.add('on'); this.whereT = 5.2; }
  area(name: string, road: string) { fill(this.areaEl, name, road && h('small', null, road)); }
  /** set by the sound engine: speaks recorded lines and answers how many seconds they take */ voice: (w: Speaker, keys: string | string[], o?: { phone?: boolean; horn?: boolean; vol?: number; wait?: number; ref?: number }) => number = () => 0; hush: (w?: object) => void = () => { };
  /** a speech bubble, spoken aloud when the line was recorded; `key` names the recording if the words on screen differ from it */
  say(n: Npc, text: string, urdu = '', time = 3.4, key = text) { urdu ||= urduOf(key, n.female); const len = this.voice(n, key); if (len) time = Math.max(time, len + .7); const o = this.bubbles.get(n); o?.el.remove(); if (this.bubbles.size > 7) return; const el = h('div.bubble', null, urdu && ur(urdu), text); this.hudEl.append(el); this.bubbles.set(n, { el, t: time, w: el.offsetWidth, h: el.offsetHeight, up: -1 }); }
  ask(label: string, sub = '', urdu = '', k: Action = 'interact') { const id = label + sub; if (id === this.lastPrompt) return; this.lastPrompt = id; this.act = k; if (label) fill(this.prompt, this.key(k), h('span', null, label), sub && h('small', null, sub), urdu && ur(urdu)); this.prompt.classList.toggle('on', !!label); }
  direct(turn: string, text: string, far: string) { const id = turn + text + far; if (id === this.lastGuide) return; this.lastGuide = id; this.guide.classList.toggle('hide', !text); if (text) fill(this.guide, icon(UI_ICON[turn] ?? UI_ICON.straight, 'turn'), h('div', null, h('b', null, far), h('span', null, text))); }
  /** a strip at the top of the screen, for trains and other things under way */
  private bandEl = h('div.band.shade.hide'); band(parts: Child[]) { if (!this.bandEl.isConnected) this.hudEl.append(this.bandEl); this.bandEl.classList.toggle('hide', !parts.length); fill(this.bandEl, parts); }
  // ---------------------------------------------------------------- every frame
  update(dt: number) {
    const G = this.G, t = clockText(G.hour) + G.weather; if (t !== this.lastClock) { this.lastClock = t; const w = SKY[G.weather] ?? SKY.sunny, night = G.hour < 6 || G.hour > 18.4; fill(this.clock, icon(UI_ICON[night && w[0] === 'sun' ? 'moon' : w[0]]), clockText(G.hour)); }
    if (this.whereT > 0 && (this.whereT -= dt) <= 0) this.where.classList.remove('on'); const D = G.drive;
    const sp = D ? String(Math.round(Math.abs(D.v) * 3.6)) : ''; if (sp !== this.lastSpeed) { this.lastSpeed = sp; this.speed.classList.toggle('hide', !D); if (D) fill(this.speed, h('b', null, sp), h('span', null, 'km/h')); } this.cross.classList.toggle('hide', !(G.rig.first && !D)); this.grabT = G.input.loose && !this.open ? this.grabT + dt : 0; this.grab.classList.toggle('on', this.grabT > .9);
    const cam = G.E.cam, W = innerWidth, H = innerHeight, B: { b: Bubble; X: number; Y: number; k: number; d: number }[] = []; for (const [n, b] of this.bubbles) { b.t -= dt; const m = cam.matrixWorldInverse.elements, p = cam.projectionMatrix.elements, x = n.x, y = n.y + (n.spot?.sit ? 1.5 : 1.98) * n.scale, z = n.z, vx = m[0] * x + m[4] * y + m[8] * z + m[12], vy = m[1] * x + m[5] * y + m[9] * z + m[13], vz = m[2] * x + m[6] * y + m[10] * z + m[14]; if (b.t <= 0 || n.dead) { b.el.remove(); this.bubbles.delete(n); continue; } const w = -vz, sx = (p[0] * vx) / w, sy = (p[5] * vy) / w, on = w > .4 && w < 26 && Math.abs(sx) < 1.1 && Math.abs(sy) < 1.1; b.el.style.opacity = on ? String(clamp(b.t * 3, 0, 1)) : '0'; if (on) B.push({ b, X: (sx * .5 + .5) * W, Y: (.5 - sy * .5) * H, k: clamp(5.5 / w, .72, 1), d: w }); }
    // the nearest speaker keeps their place; bubbles behind move up until they are clear
    B.sort((a, b) => a.d - b.d); B.forEach((q, i) => { const hw = (q.b.w * q.k) / 2, hh = q.b.h * q.k; let y = q.Y; for (let go = true, n = 0; go && n < 6; n++) { go = false; for (let j = 0; j < i; j++) { const o = B[j], oh = o.b.h * o.k, oy = o.Y - o.b.up; if (Math.abs(o.X - q.X) < hw + (o.b.w * o.k) / 2 + 6 && y > oy - oh - 8 && y - hh < oy + 8) { y = oy - oh - 9; go = true; } } } q.b.up = q.b.up < 0 ? q.Y - y : damp(q.b.up, q.Y - y, 14, dt); q.b.el.style.transform = `translate(${q.X.toFixed(1)}px,${(q.Y - q.b.up).toFixed(1)}px) translate(-50%,-100%) scale(${q.k.toFixed(3)})`; });
    this.top?.tick?.(dt);
  }
}

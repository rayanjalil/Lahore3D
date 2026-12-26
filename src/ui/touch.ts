// Fingers instead of keys: a stick wherever the left thumb lands, looking around with the right one, and a few buttons.
import type { Action } from '../game/input';
import type { Play } from '../game/play';
import { fill, h, icon } from './dom';
import { UI_ICON } from './icons';
/** how far the stick travels, in pixels */ const R = 52;
interface Finger { id: number; x: number; y: number }
export class Touch {
  private base: HTMLElement; private knob: HTMLElement; private right: HTMLElement; private walk: Finger | null = null; private view: Finger | null = null; private driving: boolean | null = null;
  constructor(private P: Play) {
    const G = P.G, I = G.input, cv = G.E.r.domElement; I.touch = true; document.documentElement.classList.add('touch');
    P.ui.hudEl.append(h('div.pads', null, (this.base = h('div.stick', null, (this.knob = h('i')))), (this.right = h('div.thumbs')), h('div.tools', null, this.open('map', 'map', 'City map'), this.open('inventory', 'bag', 'Your bag'), this.open('phone', 'phone', 'Your phone'), this.open('quests', 'quest', 'Quests'), this.open('stall', 'stall', 'Your stall'), this.open('player', 'person', 'Your page'), this.open('pause', 'menu', 'Pause')), h('div.rotate', null, icon(UI_ICON.rotate), 'Turn your phone sideways')));
    cv.addEventListener('pointerdown', e => {
      if (!I.enabled || G.mode !== 'play') return; const f = { id: e.pointerId, x: e.clientX, y: e.clientY };
      if (e.clientX < innerWidth * .44 && !this.walk) { this.walk = f; Object.assign(this.base.style, { left: f.x - 62 + 'px', top: f.y - 62 + 'px', bottom: 'auto' }); this.base.classList.add('on'); } else if (!this.view) this.view = f; else return; try { cv.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ }
    });
    cv.addEventListener('pointermove', e => { const w = this.walk, v = this.view; if (w?.id === e.pointerId) this.steer(e.clientX - w.x, e.clientY - w.y); else if (v?.id === e.pointerId) { I.mx += (e.clientX - v.x) * 2.4; I.my += (e.clientY - v.y) * 2; v.x = e.clientX; v.y = e.clientY; } });
    const up = (e: PointerEvent) => { if (this.walk?.id === e.pointerId) this.rest(); if (this.view?.id === e.pointerId) this.view = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    addEventListener('gesturestart', e => e.preventDefault()); // Safari would zoom the page itself
    this.second(); P.ui.mini.parentElement!.addEventListener('click', () => { if (G.mode === 'play' && !P.ui.open) I.tap('map'); });
    // full screen, held sideways, from the first tap in the menu. iPhones do not offer this and simply stay as they are.
    P.ui.root.addEventListener('click', e => { if (G.mode !== 'play' && (e.target as Element).closest?.('.item,.btn.go')) this.wide(); }); G.systems.push({ update: () => this.update() });
  }
  /** Phones send no click for a finger that taps while another one is down, for example a thumb on the stick. Such a tap is turned into a click here, so every button works with either hand */
  private second() {
    const D = new Map<number, { b: HTMLElement | null; x: number; y: number; t: number; more: boolean }>(); let own = 0;
    window.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; for (const q of D.values()) q.more = true; D.set(e.pointerId, { b: (e.target as Element).closest?.('button,.prompt,.mini,.deal .acts>div') as HTMLElement | null, x: e.clientX, y: e.clientY, t: performance.now(), more: D.size > 0 }); }, true);
    window.addEventListener('pointerup', e => { const q = D.get(e.pointerId); D.delete(e.pointerId); if (!q?.b?.isConnected || !q.more || performance.now() - q.t > 700 || Math.hypot(e.clientX - q.x, e.clientY - q.y) > 24) return; own = performance.now(); q.b.click(); }, true);
    window.addEventListener('pointercancel', e => { D.delete(e.pointerId); }, true);
    // should a browser send its own click after all, once is enough
    window.addEventListener('click', e => { if (e.isTrusted && performance.now() - own < 350) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  }
  private wide() { const d = document.documentElement; if (document.fullscreenElement || !d.requestFullscreen) return; d.requestFullscreen({ navigationUI: 'hide' }).then(() => (screen.orientation as any)?.lock?.('landscape')).catch(() => { /* allowed to say no */ }); }
  private steer(dx: number, dy: number) { const I = this.P.G.input, l = Math.hypot(dx, dy), k = l > R ? R / l : 1, y = (dy * k) / R, far = l > R * 1.6 && !this.driving; I.pad.x = (dx * k) / R; I.pad.y = this.driving && Math.abs(y) < .5 ? 0 : y; this.knob.style.transform = `translate(${dx * k}px,${dy * k}px)`; if (far) I.held.add('sprint'); else I.held.delete('sprint'); this.base.classList.toggle('run', far); }
  private rest() { const I = this.P.G.input; this.walk = null; I.pad.x = I.pad.y = 0; I.held.delete('sprint'); this.knob.style.transform = ''; this.base.removeAttribute('style'); this.base.classList.remove('on', 'run'); }
  /** a button that opens a page. It waits for the finger to lift, or the lift would press something on the new page */
  private open(a: Action, pic: string, label: string) { return h('button.tap', { title: label, 'aria-label': label, onclick: () => this.P.G.input.tap(a) }, icon(UI_ICON[pic])); }
  /** a button that works while it is held */
  private hold(a: Action, pic: string, label: string, big = false) {
    const I = this.P.G.input, b = h('button.tap' + (big ? '.big' : ''), { title: label, 'aria-label': label }, icon(UI_ICON[pic])), up = () => { b.classList.remove('on'); I.held.delete(a); };
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch { /* gone */ } I.held.add(a); I.tap(a); }); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); return b;
  }
  private update() {
    const G = this.P.G, I = G.input, d = !!G.drive; if (!I.enabled && (this.walk || this.view || I.held.size)) { this.rest(); this.view = null; I.held.clear(); }
    if (d === this.driving) return; this.driving = d; this.rest(); I.held.clear();
    fill(this.right, h('div', null, ...(d ? [this.hold('camera', 'camera', 'Change camera'), this.hold('lights', 'light', 'Headlights'), this.hold('horn', 'horn', 'Horn')] : [this.hold('camera', 'camera', 'Change camera'), this.hold('crouch', 'crouch', 'Crouch')])), h('div', null, ...(d ? [this.hold('back', 'brake', 'Brake and reverse', true), this.hold('forward', 'gas', 'Accelerate', true)] : [this.hold('jump', 'jump', 'Jump and climb', true)])));
  }
}

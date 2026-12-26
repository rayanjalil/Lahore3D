// The telephone in your pocket: the people you know, calling them, and adding your own friends.
import { LOOKS, type LookId } from '../actors/looks';
import type { Speaker } from '../audio/voices';
import { urduOf } from '../audio/voices';
import type { Friend } from '../game/friends';
import type { Social } from '../game/social';
import type { Choice } from '../game/talk';
import { clockText, fill, h, icon, ur } from './dom';
import { UI_ICON } from './icons';
const HUES = ['#1f8a8c', '#c2553a', '#b98a1e', '#6d5aa8', '#3f7d4e', '#a8486f', '#2f6f9f'], STYLE: Record<'m' | 'f', [LookId, string][]> = { m: [['c1', 'Hoodie'], ['c2', 'Leather jacket'], ['c3', 'Varsity jacket'], ['c4', 'Bomber'], ['c5', 'Black kurta'], ['c6', 'Linen shirt'], ['sk1', 'Shalwar kameez'], ['suit', 'Suit']], f: [['g1', 'Kurti and jeans'], ['g2', 'Printed suit'], ['g3', 'Long kurti'], ['f1', 'Lawn suit'], ['f4', 'With dupatta']] };
export class PhoneUI {
  private raw: Choice[] = []; private live = 0;
  constructor(private C: Social) { }
  private face(q: Friend, big = false) { return h('span.face' + (big ? '.big' : ''), { style: `background:${HUES[Math.floor(q.seed * 991) % HUES.length]}` }, q.name[0]?.toUpperCase() ?? '?'); }
  /** the list, or straight into a call that came in */
  open(q?: Friend, about = '') {
    const { P } = this.C, G = P.G, ui = P.ui; if (G.metro?.ride && !q) { /* the train has reception */ } if (G.drive && Math.abs(G.drive.v) > 2) { ui.toast('Stop first. The phone can wait.', { bad: true }); return; }
    const Q = ui.side('phone', 'Phone', { sub: clockText(G.hour), toggle: 'phone', onClose: () => { this.live++; this.raw = []; ui.hush(); G.rig.shot = null; if (G.player.mode === 'foot') G.player.pup.move(.25); } }); Q.panel.onRaw = e => { const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code), c = m && this.raw[+m[1] - 1]; if (!c) return false; c.go(); return true; };
    ui.show(Q.panel); if (G.player.mode === 'foot') { G.player.pup.play('scroll', { fade: .3, loop: true }); G.rig.shot = { yaw: G.player.yaw + .3, pitch: -.04, dist: 2.3, turn: -.34, drop: .5 }; } if (q) this.call(Q.body, Q.foot, q, about); else this.list(Q.body, Q.foot);
  }
  private list(body: HTMLElement, foot: HTMLElement) {
    this.raw = []; const { S } = this.C, L = [...S.friends].sort((a, b) => Number(!!b.plan) - Number(!!a.plan) || (a.kind === 'date' ? 0 : 1) - (b.kind === 'date' ? 0 : 1) || a.name.localeCompare(b.name)), hearts = (n: number) => h('span.hearts', { 'aria-label': `closeness ${Math.round(n)} of 100` }, [0, 1, 2, 3, 4].map(i => { const s = icon(UI_ICON.heart); if (n < i * 20 + 10) s.classList.add('dim'); return s; }));
    fill(body, h('p.hint', null, 'Ring a friend to go out together, borrow a car or hear about a party.'), L.map(q => h('button.pickrow.who', { onclick: () => this.call(body, foot, q) }, this.face(q), h('div', null, h('b', null, q.name), h('p', null, q.plan ? 'Meeting you at ' + this.C.when(q) : q.met + (q.knows?.length ? '. ' + q.knows.join('. ') : ''))), q.kind === 'date' ? hearts(q.near) : icon(UI_ICON.call, 'ring')))); foot.classList.remove('hide'); fill(foot, h('button.btn', { onclick: () => this.add(body, foot) }, icon(UI_ICON.person), ' Add a friend'), h('span', { style: 'flex:1' }), h('button.btn', { onclick: () => this.C.P.work.market(body, foot, () => this.list(body, foot)) }, icon(UI_ICON.car), ' Buy a car'));
  }
  private add(body: HTMLElement, foot: HTMLElement) {
    let sex: 'm' | 'f' = 'm', look: LookId = 'c1'; const inp = h('input.name', { maxLength: 16, placeholder: 'Name', 'aria-label': 'Name of your friend', spellcheck: false, autocomplete: 'off' }) as HTMLInputElement, box = h('div'), b = (on: boolean, t: string, go: () => void) => h('button' + (on ? '.on' : ''), { 'aria-pressed': on, onclick: go }, t);
    const draw = () => fill(box, h('div.seg', { role: 'group', 'aria-label': 'Body' }, b(sex === 'm', 'Man', () => { sex = 'm'; look = 'c1'; draw(); }), b(sex === 'f', 'Woman', () => { sex = 'f'; look = 'g1'; draw(); })), h('div.h3', null, 'Usually wears'), h('div.seg.wrap', { role: 'group', 'aria-label': 'Clothes' }, STYLE[sex].filter(q => LOOKS[q[0]]).map(([id, n]) => b(look === id, n, () => { look = id; draw(); })))); draw();
    fill(body, h('p.hint', null, 'Put your real friends into the city. You can call them, and they come along.'), h('div.h3', null, 'Name'), h('div.namerow', null, inp), box); fill(foot, h('button.btn', { onclick: () => this.list(body, foot) }, 'Back'), h('span', { style: 'flex:1' }), h('button.btn.go', { onclick: () => { const n = inp.value.trim(); if (!n) { inp.focus(); return; } const q = this.C.add(n[0].toUpperCase() + n.slice(1), sex, look); this.C.P.sound('beep'); this.call(body, foot, q); } }, 'Save and call')); setTimeout(() => inp.focus(), 60);
  }
  private call(body: HTMLElement, foot: HTMLElement, q: Friend, about = '') {
    const { C } = this, P = C.P, id = ++this.live, G = P.G, line = h('div.line'), opts = h('div.opts.one'), note = h('small', null, about ? 'On the line' : 'Ringing'), on = () => id === this.live && P.ui.top?.id === 'phone', who = (): Speaker => ({ x: G.player.x, y: G.player.y, z: G.player.z, seed: q.seed, tone: q.tone, look: q.look });
    foot.classList.remove('hide'); fill(body, h('div.callcard', null, this.face(q, true), h('b', null, q.name), note), line, opts); if (G.player.mode === 'foot') G.player.pup.play('idle-talkingphone', { fade: .3, loop: true });
    const hang = () => { if (!on()) return; P.sound('pop'); P.ui.close(); }, show = (l: Choice[]) => { this.raw = l; fill(opts, l.map((c, i) => h('button.opt', { onclick: c.go }, h('span.key', null, i + 1), c.t, c.em && h('em', null, c.em)))); };
    const say = (key: string, more?: Choice[]) => { if (!on()) return; const u = urduOf(key, q.sex === 'f'); fill(line, u && ur(u), key); P.ui.hush(); P.ui.voice(who(), key, { phone: true }); if (more) show(more); }, end = (key?: string) => { if (key) { say(key); show([]); fill(opts); setTimeout(hang, 2300); } else hang(); };
    fill(foot, h('button.btn', { onclick: hang }, 'Hang up')); const talk = () => { if (!on()) return; note.textContent = 'On the line'; G.player.mode === 'foot' && void 0; if (about === 'ammi') C.P.quests.ring(say, end); else if (about === 'party') { C.S.party.list = C.night; say('There is a party in DHA tonight! I put your name on the list.', C.topics(q, say, end)); } else say(C.hello(q), C.topics(q, say, end)); };
    if (about) talk(); else { P.sound('ring'); setTimeout(() => { if (on() && Math.random() < .5) P.sound('ring'); }, 1300); setTimeout(talk, 1500 + Math.random() * 1200); }
  }
}

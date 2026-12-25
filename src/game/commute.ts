// Travelling by Orange Line: the ticket desk, the gates, boarding, what is announced on the way, and getting off.
import type { Metro, Stop } from '../world/metro';
import { DECK } from '../world/rails';
import type { MarkAct } from '../world/marks/kit';
import { fill, h, icon, metres, rs, ur } from '../ui/dom';
import { UI_ICON } from '../ui/icons';
import type { Target } from './interact';
import type { Play } from './play';
/** one price for any distance, as when the line opened */
export const FARE = 40;
const PA = { x: 0, y: 0, z: 0, tone: 'l' as const, seed: .5 }, clock = (t: number) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;
export class Commute {
  private t = 0; private warned = -1; private shown = '';
  constructor(private P: Play, private M: Metro) {
    const D = P.deeds; D.ticket = a => this.desk(this.place(a)); D.gate = a => this.gate(a); P.inter.extra.push(() => this.target());
    M.on = (what, s) => { const v = (k: string, wait = 0) => P.ui.voice(PA, k, { horn: true, wait, vol: .8 }); if (what === 'next' && s) { P.sound('hiss'); P.sound('chime'); v('#next:' + s.name, 1.3); } if (what === 'last') { P.sound('chime'); v('Last station. Please leave the train.', 1); P.ui.toast('Last station. Everybody leaves the train here.'); } };
  }
  private place(a: MarkAct) { return a.id.split(':')[1]; }
  /** the station the player is standing in, if any */
  private here(): { stop: string; d: number; i: number } | null { const p = this.P.G.player, M = this.M; for (const m of this.P.G.marks.marks.values()) { if (!m.P.id.startsWith('ol:') || Math.hypot(m.P.x - p.x, m.P.z - p.z) > 58) continue; if (Math.abs(p.y - this.P.G.g.terrain(m.P.x, m.P.z) - DECK - .95) > 2) return null; let best: any = null; for (let d = 0; d < 2; d++) { const L = M.lines[d], i = L.stops.findIndex(q => q.mark === m.P.id); if (i < 0) continue; const q = L.stops[i], a = M.at(L, q.s), x = (p.x - a[0]) * Math.cos(a[3]) - (p.z - a[2]) * Math.sin(a[3]); if (x * q.side > 0 && (!best || Math.abs(x) < best.x)) best = { stop: q.name, d, i, x: Math.abs(x) }; } return best; } return null; }
  // ---------------------------------------------------------------- the desk
  desk(from: string) {
    const { P, M } = this, S = P.S, L = M.lines[0], at = L.stops.findIndex(q => q.name === from), me = L.stops[at], q = P.ui.side('ticket', 'Orange Line', { sub: from + (S.token ? `, token to ${S.token.to} in your pocket` : ''), ur: me?.ur }); P.ui.voice({ x: P.G.player.x + 1, y: P.G.player.y, z: P.G.player.z, tone: 'p', seed: .31 }, 'Where to?');
    const row = (s: Stop, i: number) => { const d = i > at ? 0 : 1; return h('button.pickrow', { onclick: () => this.buy(from, s.name) }, h('div.pic', { html: UI_ICON.train }), h('div', null, h('b', null, s.name, ' ', ur(s.ur)), h('p', null, `Platform ${d + 1}, towards ${M.lines[d].to}, ${Math.max(1, Math.round(M.time(from, s.name) / 60))} min`)), h('b', null, rs(FARE))); };
    const near = [...L.stops.keys()].filter(i => i !== at).sort((a, b) => Math.abs(a - at) - Math.abs(b - at)); q.body.append(h('p.hint', null, 'One token takes you anywhere on the line. Where do you want to go?'), ...near.map(i => row(L.stops[i], i))); P.ui.show(q.panel);
  }
  private buy(from: string, to: string) {
    const { P, M } = this, S = P.S; if (!S.pay(FARE, `Orange Line to ${to}`)) { P.ui.toast(`A token costs ${rs(FARE)}.`, { bad: true }); return; } S.token = { from, to }; P.ui.close(); P.sound('beep'); const d = M.way(from, to), H = this.here(); P.ui.voice({ x: P.G.player.x + 1, y: P.G.player.y, z: P.G.player.z, tone: 'p', seed: .31 }, 'Here is your token. The platform is upstairs.', { wait: .4 });
    P.ui.toast(['Token to ', h('b', null, to), '. Trains towards ', h('b', null, M.lines[d].to), ' stop ', H && H.d === d ? 'on this side.' : H ? 'on the other side.' : `at platform ${d + 1}.`], { time: 7500 });
  }
  private gate(a: MarkAct) { const { P } = this, p = P.G.player, inn = !a.id.includes('gateout'); if (inn && !P.S.token) { P.sound('deny'); P.ui.toast(['No ticket, no train. Buy a token at the machine for ', h('b', null, rs(FARE)), '.'], { bad: true }); P.ui.voice({ x: a.x, y: a.y, z: a.z, tone: 'p', seed: .31 }, 'No ticket, no train.'); return; } P.sound('beep'); const t = a.to!; void P.fade(() => { p.place(t[0], t[1], t[2], t[3]); p.settle(1); P.G.rig.yaw = t[3] + Math.PI; P.G.rig.snap = true; }, 60); }
  // ---------------------------------------------------------------- on and off
  private target(): Target | null {
    const { P, M } = this, G = P.G, p = G.player, S = P.S, act = (id: string, label: string, run: () => void, sub = ''): Target => ({ kind: 'act', label, sub, score: -1, act: { id, label, x: p.x, y: p.y, z: p.z, r: 2, run } });
    if (M.ride) { const st = M.state!, L = M.lines[M.ride.d]; if (st.at >= 0) return st.left > .7 && G.marks.settled(p.x, p.z, 120) ? act('off', `Get off at ${L.stops[st.at].name}`, () => this.off()) : null; const to = L.stops.findIndex(q => q.name === M.ride!.to), j = to >= st.next && st.next >= 0 ? to : st.next; if (j < 0) return null; const left = L.arr[j] - (this.M.clock - M.ride.k * 95); return left > 12 ? act('skip', `Skip ahead to ${L.stops[j].name}`, () => this.skip(j), `arrives in ${clock(left)}`) : null; }
    const q = p.mode === 'foot' ? M.door(p.x, p.y, p.z) : null; if (!q || q.far > 2.6) return null; const to = M.lines[q.d].to; if (!S.token) return act('nope', `The train to ${to}`, () => { P.sound('deny'); P.ui.toast(['No ticket, no train. The machine is by the stairs.'], { bad: true }); }, 'buy a token first'); return act('board', `Board the train to ${to}`, () => this.on(), `leaves in ${clock(q.left)}`);
  }
  private on() { const { P, M } = this, p = P.G.player, q = M.door(p.x, p.y, p.z), S = P.S; if (!q || !S.token) return; const to = S.token.to; S.token = null; S.stats.rides++; P.sound('beep'); void P.fade(() => { const r = M.door(p.x, p.y, p.z) ?? q; M.board(r, to); if (M.way(r.stop.name, to) !== r.d) P.ui.toast([`This train goes the other way, towards ${M.lines[r.d].to}. `, 'Get off at the next stop and change platforms.'], { bad: true, time: 8000 }); else if (S.tip('train')) P.ui.toast('Walk about inside the train and look out of the windows. Get off when the doors open.', { time: 8000 }); }, 80); }
  private off() { const { P, M } = this, at = M.state ? M.lines[M.ride!.d].stops[M.state.at] : null; void P.fade(() => { if (M.leave() && at) P.ui.arrive(at.name + ' Station', at.ur); else P.ui.toast('The doors have just shut.'); }, 60); }
  /** doze until the chosen stop: the clock moves on, and you wake on its platform */
  private async skip(j: number) {
    const { P, M } = this, G = P.G, r = M.ride; if (!r) return; const L = M.lines[r.d], q = L.stops[j], more = L.arr[j] + 3 - (M.clock - r.k * 95); fill(P.veil, h('div.voyage', null, h('b', null, q.name), h('span', null, 'By Orange Line'), h('i', null, h('div.ribbon')))); await P.fade(async () => { const was = G.hour, hrs = more * G.timeScale / 3600; M.clock += more; G.hour += hrs; if (G.hour >= 24) { G.hour -= 24; G.day++; G.bus.emit('day', G.day); } P.biz.skip(was, hrs); const a = M.at(L, q.s), side = q.side, k = Math.cos(a[3]), s = Math.sin(a[3]), x = a[0] + 2.6 * side * k, z = a[2] - 2.6 * side * s; M.leave(true); await G.teleport(x, z, a[3], a[1] + 1.02); G.player.yaw = M.along(q, a[3], x, z); G.rig.yaw = G.player.yaw + Math.PI; G.rig.snap = true; }, 500); fill(P.veil); P.ui.arrive(q.name + ' Station', q.ur);
  }
  // ---------------------------------------------------------------- the strip at the top
  update(dt: number) {
    if ((this.t -= dt) > 0) return; this.t = .25; const { P, M } = this, ui = P.ui; let key = '', parts: any[] = []; if (M.ride) { const st = M.state!, L = M.lines[M.ride.d], q = L.stops[st.at >= 0 ? st.at : st.next]; if (q) { parts = [icon(UI_ICON.train, 'turn'), h('div', null, h('b', null, st.at >= 0 ? q.name : `Next: ${q.name}`), h('span', null, st.at >= 0 ? `Doors open, ${clock(st.left)}` : `${clock(st.left)}  ·  you are going to ${M.ride.to}`)), ur(q.ur)]; key = q.name + st.at + Math.floor(st.left); } }
    else if (P.G.player.mode === 'foot') { const H = this.here(); if (H) { const D = M.due(H.d, H.i), to = M.lines[H.d]; parts = [icon(UI_ICON.train, 'turn'), h('div', null, h('b', null, `Towards ${to.to}`), h('span', null, D.here ? `At the platform, leaves in ${clock(D.t)}` : `Next train in ${clock(D.t)}`)), ur(to.toUr)]; key = 'p' + H.d + D.here + Math.floor(D.t); if (!D.here && D.t < 11 && this.warned !== D.k) { this.warned = D.k; P.sound('chime'); ui.voice(PA, 'Please stay behind the yellow line.', { horn: true, wait: .9, vol: .6 }); } } }
    if (key === this.shown) return; this.shown = key; ui.band(parts);
  }
}
void metres;

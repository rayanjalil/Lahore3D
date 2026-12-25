// Your bag and your clothes. Clothes change on the character as you click them.
import { good, garmentPic } from '../economy/goods';
import { hex, WEARS, type SlotId } from '../economy/wardrobe';
import type { Game } from '../game/game';
import type { State } from '../game/state';
import { fill, h, rs, ur } from './dom';
import type { UI } from './ui';
import { TOUCH } from '../core/device';
const SLOTS: [SlotId, string][] = [['outfit', 'Outfits'], ['over', 'Over the top'], ['head', 'Head'], ['face', 'Glasses'], ['feet', 'Shoes']];
export class BagUI {
  frame: (on: boolean) => void = () => { }; eat: (ids: string[]) => void = () => { }; private tab = 'Bag'; private sel = '';
  constructor(private G: Game, private S: State, private ui: UI) { }
  open(tab = this.tab) {
    const S = this.S, P = this.ui.side('bag', 'Your things', { ur: 'سامان', sub: '', toggle: 'inventory', onClose: () => this.frame(false) }); this.tab = tab;
    const draw = () => { this.ui.tabbar(P.tabs, ['Bag', 'Clothes'], this.tab, t => { this.tab = t; draw(); }); P.sub.textContent = this.tab === 'Bag' ? `${S.pieces} ${S.pieces === 1 ? 'thing' : 'things'}, ${rs(S.money)} in your pocket` : 'Click to put on or take off'; this.tab === 'Bag' ? bag() : clothes(); };
    const bag = () => {
      const ids = Object.keys(S.bag); if (!S.bag[this.sel]) this.sel = ids[0] ?? ''; if (!ids.length) { fill(P.body, h('p.lead', null, 'Your bag is empty. Walk up to any shop or cart and ', ...(TOUCH ? ['tap the button that appears.'] : ['press ', this.ui.key('interact'), '.']))); P.foot.classList.add('hide'); return; }
      fill(P.body, h('div.grid', null, ids.map(id => { const g = good(id); return h('button.cell' + (id === this.sel ? '.on' : ''), { onclick: () => { this.sel = id; draw(); } }, h('div.pic', { html: g.pic }), g.name, S.bag[id] > 1 && h('span.n', null, S.bag[id])); }))); const g = good(this.sel), w = WEARS[this.sel]; P.foot.classList.remove('hide');
      fill(P.foot, h('div.sum', null, h('b', { style: 'font-size:18px' }, g.name, ' ', ur(g.ur)), `${g.note} Worth about ${rs(g.price)}.`), g.edible && h('button.btn.go', { onclick: () => { if (S.take(g.id)) { this.ui.close(); this.eat([g.id]); } } }, g.energy && ['chai', 'water', 'lassi'].includes(g.id) ? 'Drink' : 'Eat'), w && h('button.btn.go', { onclick: () => { if (S.take(g.id)) { const i = S.own({ g: w.id, top: w.top?.[0] ?? 0xf1efe8, bottom: w.bottom?.[0] ?? 0x2b2d33, extra: w.extra?.[0] ?? 0xf1efe8 }); S.wear(i); this.tab = 'Clothes'; draw(); } } }, 'Open and wear'));
    };
    const clothes = () => { P.foot.classList.add('hide'); const L: (Node | false)[] = []; for (const [s, t] of SLOTS) { const G = S.closet.map((g, i) => ({ g, i })).filter(q => WEARS[q.g.g].slot === s && (WEARS[q.g.g].sex === 'u' || WEARS[q.g.g].sex === S.face.sex)); if (!G.length) continue; L.push(h('div.h3', null, t), h('div.grid', { style: 'padding-top:2px' }, G.map(({ g, i }) => { const w = WEARS[g.g]; return h('button.cell' + (S.worn[s] === i ? '.on' : ''), { 'aria-pressed': S.worn[s] === i, onclick: () => { S.wear(i); draw(); } }, h('div.pic', { html: garmentPic(g) }), w.name, h('span', { style: `display:block;height:4px;border-radius:2px;margin:6px 14px 0;background:${hex(w.top ? g.top : g.extra)}` })); }))); } fill(P.body, L, h('p.lead', null, 'Clothes and shoe shops sell more. Try before you buy.')); };
    draw(); this.ui.show(P.panel); this.frame(true);
  }
}

// Your quests on one page: the story so far, what people need, golden kites, and what the city calls you.
import type { Play } from '../game/play';
import { QUESTS, RANKS, rankOf, SIDE, STORY, type Quest, type Step } from '../game/story';
import { FAMOUS } from '../nav/places';
import { fill, h, icon, metres, ur, type Child } from './dom';
import { UI_ICON } from './icons';
export class Journal {
  constructor(private P: Play) { }
  open() {
    const { P } = this, Q = P.quests, L = Q.L, ui = P.ui, p = P.G.player, W = ui.side('quests', 'Quests', { wide: true, toggle: 'quests', sub: 'What you follow is drawn on both maps', ur: 'کہانی' }), r = rankOf(L.fame), up = RANKS[r + 1], base = RANKS[r][0];
    const far = (q: Quest) => { const w = Q.place(q); return Math.hypot(w.x - p.x, w.z - p.z); }, acts = (q: Quest) => h('div.acts', null, h('button.btn.sm' + (L.on === q.id ? '.go' : ''), { onclick: () => { ui.close(); Q.follow(q); } }, icon(UI_ICON.route), 'Show the way'), h('button.btn.sm', { disabled: far(q) < 60 || Q.busy, onclick: () => { ui.close(); Q.follow(q, false); void P.jump(Q.place(q)); } }, icon(UI_ICON.locate), 'Go there now'));
    const best = (q: Quest) => { const b = L.done[q.id]; return b === undefined ? '' : q.id === 'cricket' ? `Best: ${b} runs` : q.again ? `Best: ${b} seconds to spare` : 'Done'; };
    const card = (q: Quest, n?: number): Child => { const done = q.id in L.done, open = Q.open(q); return h('div.mission' + (done ? '.done' : '') + (L.on === q.id ? '.on' : '') + (open || done ? '' : '.shut'), null, h('div.top', null, h('i', null, done && !q.again ? icon(UI_ICON.tick) : n ?? icon(UI_ICON.quest)), h('b', null, open || done ? q.name : 'Not yet known'), (open || done) && ur(q.ur), h('small', null, open ? metres(far(q)) : '')), open && h('p', null, L.at[q.id] ? Q.stepOf(q).text + '.' : q.blurb, ' ', h('span', null, Q.pay(q)), best(q) && ` ${best(q)}.`), open && acts(q)); };
    const clues = STORY.filter(q => q.id in L.done).flatMap(q => q.steps.map((s: Step) => (s.k === 'talk' ? s.clue : undefined))).filter(Boolean) as string[], left = FAMOUS.filter(f => !L.kites.includes(f.id)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    fill(W.body, h('div.rank', null, h('div', null, h('span', null, 'Lahore calls you'), h('b', null, RANKS[r][1]), ur(RANKS[r][2])), h('div.meter', null, h('i', { style: `width:${up ? Math.round(((L.fame - base) / (up[0] - base)) * 100) : 100}%` })), h('small', null, up ? `${L.fame} fame. ${up[0] - L.fame} more until “${up[1]}”` : `${L.fame} fame. There is nothing higher.`)),
      h('div.h3', null, 'Dada Jaan’s Chai'), STORY.map((q, i) => card(q, i + 1)), clues.length > 0 && h('div.recipe', null, h('span', null, 'The recipe so far'), clues.map(c => h('p', null, c))), h('div.h3', null, 'Side quests'), [...SIDE].sort((a, b) => +(!Q.open(a)) - +(!Q.open(b)) || far(a) - far(b)).map(q => card(q)),
      h('div.h3', null, `Golden kites, ${L.kites.length} of ${FAMOUS.length}`), h('p.lead', null, 'One hides near every famous place. It shows on the small map when you are close.'), left.slice(0, 5).map(f => h('button.pickrow.tight', { onclick: () => { ui.close(true); P.map.open(f); } }, h('span.seen'), h('b', null, f.name), h('small', null, metres(Math.hypot(f.x - p.x, f.z - p.z))))), h('p.hint', null, 'Now and then Ammi calls. Pick up.')); W.panel.pause = true; ui.show(W.panel); void QUESTS;
  }
}

// Ties the player's life together: prompts, keys, shops, talking, eating, sitting, hiring vehicles, photos and arriving at places.
import { B } from '../actors/people';
import type { Npc, ShopRef } from '../actors/crowd';
import { BUMP, SCARE } from '../actors/names';
import { clamp, damp, wrapPi } from '../core/util';
import { good } from '../economy/goods';
import { WEARS, type Garment } from '../economy/wardrobe';
import { Directory, FAMOUS } from '../nav/places';
import { SPECS } from '../traffic/specs';
import type { Parked } from '../traffic/traffic';
import { Business, type Biz } from '../economy/business';
import { Guide } from '../nav/guide';
import { MapUI } from '../ui/map';
import { BagUI } from '../ui/bag';
import { StallUI } from '../ui/stall';
import { clockText, fill, h, icon } from '../ui/dom';
import { ShopUI } from '../ui/shop';
import { UI } from '../ui/ui';
import { isCafe, shopTitle } from '../economy/shops';
import type { Game } from './game';
import type { Action } from './input';
import { Interact, type Seat, type Target } from './interact';
import { State, type Car, type Place } from './state';
import { Talk } from './talk';
import { TOUCH } from '../core/device';
import type { MarkAct } from '../world/marks/kit';
import { Commute } from './commute';
import { Social } from './social';
import { Work } from './work';
import { Quests } from './quests';
import { Journal } from '../ui/journal';
import { stock } from '../economy/shops';
const pick = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)];
export class Play {
  commute: Commute; social: Social; work!: Work; quests!: Quests; private journal = new Journal(this); openQuests = () => { if (!this.lock && !this.ui.open) this.journal.open(); }; S = new State(); ui: UI; inter: Interact; dir: Directory; talk: Talk; shop: ShopUI; bag: BagUI; biz: Business; stallUI: StallUI; guide: Guide; map: MapUI; private t = 0; private near = ''; private hold: { id: string; t: number; hand: number } | null = null; private bagT = 0; private callT = 4; private car: Car | null = null; private lx = 0; private lz = 0; veil: HTMLElement; private hj = [0, 0, 0]; openMap: () => void = () => this.map.open(); openProfile: () => void = () => { }; openPause: () => void = () => { }; stall() { const b = this.biz.nearest(); b ? this.stallUI.manage(b) : this.stallUI.setup(); } private frameStall(b: Biz | null) { const G = this.G; if (!b) { G.rig.shot = null; G.facing = null; return; } G.facing = b.yaw; G.rig.shot = { yaw: b.yaw + .42, pitch: -.17, dist: b.level ? 4.4 : 3.6, turn: -.36, drop: .35 }; } onPhoto: (b: Blob) => void = () => { }; sound: (id: string, x?: number, z?: number) => void = () => { }; private seatT = 0;
  constructor(public G: Game) {
    const S = this.S; S.now = () => G.day + G.hour / 24; this.ui = new UI(G, S); this.dir = new Directory(G.g); this.inter = new Interact(G, S); this.inter.shopName = shopTitle; this.talk = new Talk(G, S, this.ui, this.dir); this.shop = new ShopUI(G, S, this.ui); this.bag = new BagUI(G, S, this.ui); this.biz = new Business(G, S); this.stallUI = new StallUI(G, S, this.ui, this.biz); this.stallUI.frame = b => this.frameStall(b); this.biz.say = (n, t, u, k) => this.ui.say(n, t, u, 3.4, k ?? t); this.biz.toast = (t, bad) => this.ui.toast(t, { bad, time: 5500 }); this.biz.hand = () => G.player.pup.play('interact', { fade: .2, loop: false, end: () => G.player.pup.move(.25) }); this.guide = new Guide(G, S, this.ui, this.dir); this.map = new MapUI(G, S, this.ui, this.guide, this.dir); this.map.onRide = (p, f, m, x, z) => this.ride(p, f, m, x, z); this.map.onJump = p => this.jump(p); this.talk.setDest = p => { this.guide.go({ name: p.name, ur: p.ur, x: p.x, z: p.z, kind: p.kind }); this.ui.toast(['Route set to ', h('b', null, p.name)]); }; this.guide.onArrive = p => { const quest = ['story', 'side', 'race', 'photo'].includes(p.kind ?? ''); if (!quest) this.ui.toast(['You have arrived at ', h('b', null, p.name)], { time: 5000 }); this.sound('arrive'); }; this.veil = h('div', { style: 'position:absolute;inset:0;background:#070b09;opacity:0;transition:opacity .4s;pointer-events:none;z-index:40' }); this.ui.root.append(this.veil);
    this.ui.keys = a => this.keys(a); this.talk.openShop = s => { this.shop.open(s); const n = isCafe(s) && this.inter.keeper(s); if (n) this.ui.say(n, 'The Spanish latte is our best.'); }; this.talk.openBulk = s => this.shop.bulk(s); this.talk.openSell = s => this.shop.sell(s); this.talk.onSelfie = n => this.selfie(n); this.shop.frame = (s, body) => this.frameShop(s, body); this.shop.preview = g => this.dress(g); this.shop.eat = this.bag.eat = ids => this.eat(ids); this.shop.thanks = (s, big) => { const n = this.inter.keeper(s); if (n && isCafe(s)) { this.ui.say(n, 'What name for the cup?'); setTimeout(() => { if (Math.hypot(n.x - G.player.x, n.z - G.player.z) < 14) this.ui.say(n, 'Your order is ready!'); }, 4200); } else if (n) this.ui.say(n, big ? 'May God give you more. Come again!' : 'Shukriya!'); }; this.shop.carry = () => { this.bagT = 90; }; this.bag.frame = on => { G.rig.shot = on ? { yaw: G.player.yaw + .12, pitch: -.02, dist: 2.75, turn: -.36, drop: .62 } : null; };
    S.bus.on('wear', () => this.dress(null)); G.bus.on('exit', (p: Parked) => { if (this.car) { Object.assign(this.car, { x: p.x, y: p.y, z: p.z, yaw: p.yaw }); this.car = null; } }); G.bus.on('crash', (v: number) => { if (v > 5) { this.sound('crash'); const n = G.C.list.find(q => q.dist < 9 && !q.kid); if (n) { const l = SCARE[Math.floor(Math.random() * SCARE.length)]; this.ui.say(n, l[0]); } } }); this.commute = new Commute(this, G.metro); G.systems.push(this); this.social = new Social(this); G.systems.push(this.social); this.work = new Work(this); G.systems.push(this.work); this.quests = new Quests(this); this.quests.stocks = (s, id) => stock(s, G.day).some(o => o.id === id); G.systems.push(this.quests); this.talk.deliver = s => this.work.deliver(s, shopTitle(s)[0]); this.talk.known = (t, n) => this.social.chat(t, n); this.talk.could = n => this.social.could(n); this.talk.ask = (t, n, k) => this.social.ask(t, n, k); this.dress(null);
  }
  // ---------------------------------------------------------------- looks
  dress(g: Garment | null) { const d = this.S.dressed(g ? { [WEARS[g.g].slot]: g } : {}); this.G.player.setLook(d.look, d.dye); const p = this.G.player.pup; p.female = this.S.face.sex === 'f'; p.gaits = p.female ? { idle: 'idle-subtle', walk: 'walk-female', run: 'run-female', sprint: 'run-female' } : { idle: 'idle-a', walk: 'walk', run: 'jog', sprint: 'sprint' }; }
  private frameShop(s: ShopRef | null, body = false) { const G = this.G, p = G.player; if (!s) { G.rig.shot = null; G.facing = null; const n = this.keeper; if (n && !n.dead) G.C.attend(n, false); this.keeper = null; return; } const n = this.inter.keeper(s); if (n && n !== this.keeper) { G.C.attend(n, true); this.keeper = n; } G.subject = body ? null : n; const kx = n?.x ?? s.wx, kz = n?.z ?? s.wz, a = Math.atan2(kx - p.x, kz - p.z); G.facing = a; G.rig.shot = body ? { yaw: a + .5, pitch: -.02, dist: 2.7, turn: -.34, drop: .6 } : { yaw: a + Math.PI + .5, pitch: -.05, dist: 1.9, turn: -.22, drop: .12, side: -.2 }; }
  private keeper: Npc | null = null;
  // ---------------------------------------------------------------- keys
  private keys(a: Action): boolean {
    const G = this.G; if (G.loading || this.lock) return true; switch (a) {
      case 'interact': { const t = this.inter.best; if (t) this.use(t); return true; } case 'inventory': if (!G.drive && !this.quests.staged) this.bag.open(); return true; case 'map': this.openMap(); return true; case 'player': this.openProfile(); return true; case 'pause': this.openPause(); return true; case 'photo': this.photo(); this.quests.snap?.(); return true; case 'quests': this.openQuests(); return true; case 'phone': if (this.social.ring) this.social.answer(); else this.social.phone.open(); return true; case 'stall': if (!G.drive && !this.quests.staged) this.stall(); return true; case 'horn': if (G.drive) return false; if (this.biz.shout()) { const b = this.biz.nearest()!, c = Talk.CALLS[b.kind]; G.player.pup.overlay('vendor-call', 1, 1, true); this.shoutLine(c[0], c[1]); } return true;
    } return false;
  }
  use(t: Target) {
    const G = this.G, S = this.S, p = G.player; this.inter.best = null; switch (t.kind) {
      case 'shop': if (t.closed) { this.ui.toast(t.label + '.', { bad: true }); return; } if (t.npc) this.talkTo(t.npc, t.shop); else this.shop.open(t.shop); return; case 'stall': if (t.npc) this.talkTo(t.npc, t.stall.ref); else this.shop.open(t.stall.ref); return; case 'npc': this.talkTo(t.npc); return; case 'own': this.stall(); return; case 'seat': this.sit(t.seat); return; case 'stand': this.stand(); return; case 'out': if (!G.exit()) this.ui.toast('Slow down first.', { bad: true }); return;
      case 'act': { const d = this.deeds[/([a-z]+)[^:]*$/.exec(t.act.id)?.[1] ?? '']; if (t.act.run) { t.act.run(); return; } if (d && !t.act.say) { d(t.act); return; } } if (t.act.to) { const q = t.act.to; this.sound('lift'); this.fade(() => { p.place(q[0], q[1], q[2], q[3]); p.settle(1); G.rig.yaw = q[3] + Math.PI; G.rig.snap = true; }); } else if (t.act.say) this.note(t.act.label, t.act.say); return;
      case 'car': { let c = this.inter.owned(t.car); if (!c) { if (!S.pay(t.cost, `Hired a ${SPECS[t.car.kind].name}`)) { this.ui.toast(`You need Rs ${t.cost.toLocaleString('en-PK')} to hire this.`, { bad: true }); return; } c = { kind: t.car.kind, x: t.car.x, y: t.car.y, z: t.car.z, yaw: t.car.yaw, paint: t.car.paint, dirt: t.car.dirt, until: S.now() + 1, own: false }; S.cars = S.cars.filter(q => q.own || q.until > S.now()); S.cars.push(c); S.stats.rides++; } this.car = c; t.car.owned = true; G.enter(t.car); this.sound('door'); if (S.tip('drive')) this.ui.toast(TOUCH ? 'Left thumb steers. The two big buttons brake and accelerate.' : h('span', null, this.ui.key('forward'), ' ', this.ui.key('back'), ' drive, ', this.ui.key('handbrake'), ' handbrake, ', this.ui.key('horn'), ' horn, ', this.ui.key('interact'), ' get out'), { time: 9000 }); return; }
    }
  }
  /** the camera looks over your shoulder at whoever you talk to */
  frame(n: Npc) { this.G.subject = n; const p = this.G.player, a = Math.atan2(n.x - p.x, n.z - p.z); const low = /^(sit|driving|mount)/.test(n.clip) ? .3 : 0; this.G.rig.shot = { yaw: a + Math.PI + .5, pitch: -.03 - low * .25, dist: 2.05, turn: -.03, side: .32, drop: .42 + low }; }
  private talkTo(n: Npc, shop: ShopRef | null = null) { this.frame(n); this.talk.start(n, shop); }
  note(title: string, text: string) { const P = { id: 'note', el: h('section.talk', { role: 'dialog' }, h('div.ribbon'), h('div.in', null, h('div.who', null, title), h('div.line', null, text), h('div.opts.one', null, h('button.opt', { autofocus: true, onclick: () => this.ui.close() }, this.ui.key('interact'), 'Close')))), onKey: (a: Action) => { if (a === 'interact' || a === 'pause') { this.ui.close(); return true; } return false; } }; this.ui.show(P); }
  // ---------------------------------------------------------------- doing things
  /** what the doors, desks and gates of hand-built places do, by the last word of their name */ deeds: Record<string, (a: MarkAct) => void> = {};
  lock = false; async fade(f: () => void | Promise<void>, hold = 260) { this.lock = true; this.G.busy = true; this.veil.style.opacity = '1'; await new Promise(r => setTimeout(r, 430)); await f(); await new Promise(r => setTimeout(r, hold)); this.veil.style.opacity = '0'; this.lock = false; this.G.busy = false; }
  /** hire a rickshaw across town: the fare is paid, the clock moves on, and your stalls keep trading meanwhile */
  /** set down near a place, on the liveliest bit of pavement close by, looking along the street or at the sight itself */
  async arrive(p: Place, x: number, z: number) { const G = this.G; await G.teleport(x, z, Math.atan2(p.x - x, p.z - z)); const v = this.vantage(p, x, z); if (v) { const pl = G.player; pl.place(v[0], v[1], v[2], v[3]); pl.settle(2); G.rig.yaw = v[3] + Math.PI; G.rig.pitch = -.08; G.rig.snap = true; G.T.reset(); G.C.reset(); } }
  private vantage(p: Place, x: number, z: number): [number, number, number, number] | null {
    const G = this.G, F = G.phys, g = G.g, o = { x: 0, z: 0, dx: 0, dz: 1, h: 0 }, see = ['sight', 'worship', 'park', 'transit'].includes(p.kind ?? ''), shops = [...G.C.shopsNear(x, z, 140)], C: [number, number, number][] = [[x, z, 0]], N = 16;
    for (const e of g.near(x, z, 85)) { if (g.cls[e] > 8 || g.flags[e] & 12) continue; for (let s = 7; s < g.len[e] - 5; s += 12) { g.at(e, s, o); const d = Math.hypot(o.x - x, o.z - z); if (d < 85) for (const k of [1, -1]) { const w = g.hw(e) + 1; C.push([o.x + o.dz * w * k, o.z - o.dx * w * k, d]); } } }
    C.sort((a, b) => a[2] - b[2]); const step = Math.max(1, C.length / 48); let best: [number, number, number, number] | null = null, top = -1e9;
    for (let q = 0; q < C.length; q += step) {
      const [a, b, far] = C[Math.floor(q)], y = g.terrain(a, b) + .4; if (F.water(a, b) > -9e3) continue; const R = F.resolve(a, y, b, .4, 1.7, .5, false); if (Math.hypot(R.x - a, R.z - b) > .3) continue; const h = F.ground(a, y, b, 1.4).y; if (Math.abs(h - y) > 3) continue;
      const open = Array.from({ length: N }, (_, i) => { const t = (i / N) * Math.PI * 2; return Math.min(48, F.ray(a, h + 1.6, b, Math.sin(t), 0, Math.cos(t), 48)); }), near = shops.map(s => ({ d: Math.hypot(s.wx - a, s.wz - b), t: Math.atan2(s.wx - a, s.wz - b) })).filter(s => s.d > 5 && s.d < 44), to = Math.atan2(p.x - a, p.z - b), D = Math.hypot(p.x - a, p.z - b);
      for (let i = 0; i < N; i++) { const t = (i / N) * Math.PI * 2, off = (k: number) => Math.abs(Math.atan2(Math.sin(k - t), Math.cos(k - t))), back = open[(i + N / 2) % N]; let v = open[i] / 16 + (open[(i + 1) % N] + open[(i + N - 1) % N]) / 90 - Math.max(0, 3.6 - back) * 1.4 - (open[i] < 9 ? 5 : 0) - far / 60; let c = 0; for (const s of near) if (off(s.t) < .62) c += .3; v += Math.min(4.2, c); if (see && D > 14) v += Math.cos(off(to)) * 3.4 * Math.min(1, open[i] / Math.min(40, D)); if (v > top) { top = v; best = [a, h, b, t]; } }
    }
    return best;
  }
  /** the kerb of the nearest street, on the side of the place */
  private kerb(p: Place, x = p.x, z = p.z): [number, number] { const g = this.G.g, e = g.nearest(x, z, 200, k => this.guide.router.ok(k, 'drive')), o = { x: 0, z: 0, dx: 0, dz: 1, h: 0 }; if (e.e < 0) return [x, z]; g.at(e.e, e.s, o); const w = g.hw(e.e) + 1.1, s = (p.x - o.x) * o.dz - (p.z - o.z) * o.dx > 0 ? 1 : -1; return [o.x + o.dz * w * s, o.z - o.dx * w * s]; }
  /** straight to a place picked on the map: free, no time passes, and whatever you are driving comes along */
  async jump(p: Place) {
    const G = this.G, S = this.S, own = this.car, car = G.drive?.p ?? null; if (this.lock) return; if (G.metro.ride) G.metro.leave(true); if (car) G.exit(true); if (G.player.mode === 'sit') this.stand(); fill(this.veil, h('div.voyage', null, h('b', null, p.name), h('i', null, h('div.ribbon')))); this.sound('ride');
    await this.fade(async () => {
      if (S.dest && Math.hypot(S.dest.x - p.x, S.dest.z - p.z) < 25) this.guide.clear(); if (p.kind === 'story' || p.kind === 'side') { await G.teleport(p.x, p.z, G.player.yaw); this.quests.land(p); } else if ((p.kind ?? 'pin') === 'pin' && !(await this.guide.data.built(p.x, p.z))) await G.teleport(p.x, p.z, G.player.yaw); else await this.arrive(p, ...this.kerb(p)); if (!car) return;
      const pl = G.player, e = G.g.nearest(pl.x, pl.z, 260, k => this.guide.router.ok(k, 'drive')); if (e.e < 0) return; const o = G.T.edge(e.e, 1, e.s, G.T.lane(e.e, 0, 1.8), { x: 0, y: 0, z: 0, dx: 0, dz: 1, h: 0 }), at = { x: o.x, y: G.g.terrain(o.x, o.z) + o.h, z: o.z, yaw: Math.atan2(o.dx, o.dz) }; Object.assign(car, at); if (own) { Object.assign(own, at); this.car = own; } pl.place(at.x, at.y, at.z, at.yaw); G.enter(car); G.rig.yaw = at.yaw + Math.PI; G.rig.snap = true;
    }, 420); fill(this.veil); this.near = '';
  }
  async ride(p: Place, fare: number, minutes: number, x: number, z: number) {
    const G = this.G, S = this.S; if (!S.pay(fare, `Rickshaw to ${p.name}`)) { this.ui.toast('You cannot afford the fare.', { bad: true }); return; } if (G.drive) G.exit(true); if (G.player.mode === 'sit') this.stand(); fill(this.veil, h('div.voyage', null, h('b', null, p.name), h('span', null, `By rickshaw, ${minutes} minutes`), h('i', null, h('div.ribbon')))); S.stats.rides++; this.sound('ride');
    await this.fade(async () => { const from = G.hour; G.hour += minutes / 60; if (G.hour >= 24) { G.hour -= 24; G.day++; G.bus.emit('day', G.day); } this.biz.skip(from, minutes / 60); if (S.dest && Math.hypot(S.dest.x - p.x, S.dest.z - p.z) < 5) this.guide.clear(); await this.arrive(p, ...this.kerb(p, x, z)); }, 900); fill(this.veil); this.near = '';
  }
  // ---------------------------------------------------------------- starting, saving and resting
  /** a game is under way, so it may be saved and paused */ live = false;
  whereName() { const p = this.G.player, f = FAMOUS.filter(q => Math.hypot(q.x - p.x, q.z - p.z) < q.r).sort((a, b) => a.r - b.r)[0]; return f?.name ?? (this.dir.hood(p.x, p.z) || 'Lahore'); }
  keepCar() { const D = this.G.drive; if (D && this.car) Object.assign(this.car, { x: D.x, y: D.y, z: D.z, yaw: D.yaw }); }
  fresh() { this.near = ''; this.callT = 4; this.lx = this.G.player.x; this.lz = this.G.player.z; }
  /** take everything of the last game out of the world */
  clean() { const G = this.G; if (G.metro.ride) G.metro.leave(true); if (G.drive) G.exit(true); this.guide.stop(); this.hold = null; this.bagT = 0; this.car = null; G.rig.shot = null; G.facing = null; G.rig.first = false; G.player.hidden = false; }
  reset() { this.social.reset(); this.work?.reset(); this.quests?.reset(); this.clean(); this.G.T.loose = []; this.biz.restore(); this.dress(null); }
  welcome() { const k = (a: Action) => this.ui.key(a), T: [string, any[], number][] = TOUCH ? [['move', ['Left thumb to walk, right thumb to look. Pull the stick far out to run.'], 1500], ['talk', ['When a button appears at the bottom, tap it to talk, buy, sit or ride.'], 9500], ['map', ['The buttons at the top open the map, your bag and your stall.'], 18000]] : [['move', [k('forward'), ' ', k('left'), ' ', k('back'), ' ', k('right'), ' to walk, ', k('sprint'), ' to run'], 1500], ['talk', [k('interact'), ' to talk, buy, sit, ride'], 9000], ['map', [k('map'), ' for the city map, ', k('inventory'), ' for your things'], 17000], ['stall', [k('stall'), ' on a busy pavement sets up your own stall'], 27000]]; for (const [id, t, ms] of T) setTimeout(() => { if (this.live && this.S.tip(id)) this.ui.toast(h('span', null, t), { time: 7500 }); }, ms); }
  /** sit out the hours until a time of day */
  async rest(hour: number) { const G = this.G; if (G.drive) { this.ui.toast('Get out first.', { bad: true }); return; } const d = (((hour - G.hour) % 24) + 24) % 24 || 24; fill(this.veil, h('div.voyage', null, h('b', null, clockText(hour)), h('span', null, `${Math.max(1, Math.round(d))} ${Math.round(d) > 1 ? 'hours' : 'hour'} later`), h('i', null, h('div.ribbon')))); await this.fade(async () => { this.biz.skip(G.hour, d); G.hour += d; if (G.hour >= 24) { G.hour -= 24; G.day++; G.bus.emit('day', G.day); } G.T.reset(); G.C.reset(); G.E.cascadeDirty = true; }, 1300); fill(this.veil); }
  eat(ids: string[]) { const G = this.G, p = G.player; const g = good(ids[0]), a = ids[0]; this.hold = { id: ['chai', 'kashmiri', 'coffee', 'flatwhite', 'spanish', 'iced', 'coldcoffee'].includes(a) ? 'h_cup' : ['water', 'cola', 'juice', 'cane', 'lassi', 'milk'].includes(a) ? 'h_bottle' : 'h_plate', t: 3.4, hand: B.handR }; p.pup.overlay('consume', 1, .8, true); this.sound(this.hold.id === 'h_plate' ? 'eat' : 'sip'); this.ui.toast([g.name, ids.length > 1 ? ` and ${ids.length - 1} more` : '', h('small', { style: 'color:var(--sage);display:block' }, this.hold.id === 'h_plate' ? pick(['That hit the spot.', 'Mazay ka hai!', 'Worth every rupee.', 'You could eat another.']) : pick(['Just what you needed.', 'That is better.', 'Ahh.']))], { pic: g.pic }); }
  sit(s: Seat) { const p = this.G.player; p.mode = 'sit'; p.x = s.x; p.z = s.z; p.y = s.y; p.yaw = s.yaw; p.speed = p.vx = p.vz = 0; p.pup.play('sitting-idle', { fade: .45, loop: true }); this.seatT = .5; }
  stand() { const p = this.G.player; if (p.mode !== 'sit') return; p.mode = 'foot'; p.pup.play('sitting-exit', { fade: .2, loop: false, rate: 1.3, end: () => p.pup.move(.25) }); p.settle(.7); }
  photo(cb?: () => void) { const G = this.G; this.sound('shutter'); G.grab = () => { const c = G.E.r.domElement; c.toBlob(b => { if (b) { this.onPhoto(b); } cb?.(); }, 'image/jpeg', .9); }; this.S.stats.photos++; this.ui.toast(['Photo saved to your album.'], { pic: '' }); const f = h('div', { style: 'position:absolute;inset:0;background:#fff;opacity:.75;transition:opacity .5s;pointer-events:none' }); this.ui.root.append(f); requestAnimationFrame(() => requestAnimationFrame(() => { f.style.opacity = '0'; })); setTimeout(() => f.remove(), 600); }
  selfieWith(n: Npc) { void this.selfie(n); }
  private async selfie(n: Npc) {
    const G = this.G, p = G.player, was = n.mate ? n.task : null, wait = (t: number) => new Promise(r => setTimeout(r, t)); G.busy = this.lock = true; const a = Math.atan2(p.x - n.x, p.z - n.z), yaw = a + 1.2, sx = Math.cos(yaw), sz = -Math.sin(yaw); n.hold = true; n.face = null; n.tx = p.x - sx * .62; n.tz = p.z - sz * .62; n.x = n.tx; n.z = n.tz; n.yaw = yaw; n.clip = 'greeting'; n.hold = false; n.task = () => { n.yaw = yaw; n.v = n.vt = 0; return true; }; G.facing = yaw; p.pup.play('selfie', { fade: .3, loop: true }); G.rig.shot = { yaw: yaw + .1, pitch: .02, dist: 1.55, turn: .04, side: .3, drop: .08 }; this.ui.quiet = true; this.ui.refresh(); await wait(1500); this.photo(); await wait(700); n.task = null; G.C.attend(n, false); n.task = was; G.rig.shot = null; G.facing = null; p.pup.move(.3); this.ui.quiet = false; this.ui.refresh(); G.busy = this.lock = false; this.ui.say(n, 'Send it to me!');
  }
  // ---------------------------------------------------------------- every frame
  update(dt: number) {
    const G = this.G, p = G.player, S = this.S, ui = this.ui; if (G.mode !== 'play') { ui.update(G.dt); return; } S.played += dt; if (p.mode === 'sit') { this.seatT -= dt; if (this.seatT < 0 && !ui.open && (Math.abs(G.input.axis()[0]) + Math.abs(G.input.axis()[1]) > .2 || G.input.was('jump'))) this.stand(); }
    const talking = ui.top?.id === 'talk' || ui.top?.id === 'note' || ui.top?.id === 'shop' || ui.top?.id === 'bulk' || ui.top?.id === 'sell'; if (!talking && !this.lock && !this.quests.staged && ui.top?.id !== 'bag' && ui.top?.id !== 'phone' && G.rig.shot && ui.top?.id !== 'stall') { G.rig.shot = null; G.facing = null; } if (!talking) G.subject = null; const b = ui.open || this.lock ? null : this.inter.update(dt); if (this.quests.staged) ui.ask(this.quests.cue); else ui.ask(b?.label ?? '', b?.sub ?? '', b?.ur ?? ''); if (this.hold && (this.hold.t -= dt) <= 0) this.hold = null; if (this.bagT > 0) this.bagT -= dt;
    const d = Math.hypot(p.x - this.lx, p.z - this.lz); if (d < 40) { if (G.drive) S.stats.driven += d; else S.stats.walked += d; } this.lx = p.x; this.lz = p.z; if ((this.t -= dt) <= 0) { this.t = .5; this.place(); } this.voices(dt); for (const e of p.events) { this.sound(e); if (e === 'bump') this.bumped(); } this.biz.update(dt); this.stallUI.tick(); this.guide.update(dt); this.commute.update(dt); ui.update(dt); void wrapPi; void damp;
  }
  private shoutLine(t: string, u: string) { const p = this.G.player; this.ui.say({ x: p.x, get y() { return p.vis; }, z: p.z, scale: 1, spot: null, dead: false, female: this.S.face.sex === 'f', tone: this.S.face.sex === 'f' ? 'a' : 'p', seed: .5 } as any, t, u, 2.6); }
  private bumped() { const p = this.G.player, n = this.G.C.facing(p.x, p.z, p.yaw, 1.1); if (n && !n.say && n.cd <= 0) { n.cd = 6; const l = BUMP[Math.floor(Math.random() * BUMP.length)]; this.ui.say(n, l[0]); } }
  /** vendors call out, and people greet you now and then */
  private voices(dt: number) { if ((this.callT -= dt) > 0 || this.ui.open) return; this.callT = 5 + Math.random() * 7; const G = this.G, L = G.C.list.filter(n => n.dist < 12 && n.dist > 1.6 && !n.hold && !n.kid && n.spot && (n.spot.role === 'vendor' || n.spot.role === 'keeper')); const n = L[Math.floor(Math.random() * L.length)]; if (!n) return; const c = Talk.CALLS[n.spot!.shop?.stall ?? '']; if (c) { this.ui.say(n, c[0], c[1]); n.clip = 'vendor-call'; n.dur = 3; } }
  private place() {
    const G = this.G, p = G.player, S = this.S, f = FAMOUS.filter(q => Math.hypot(q.x - p.x, q.z - p.z) < q.r).sort((a, b) => a.r - b.r)[0]; if (f && f.id !== this.near) { this.near = f.id; const first = S.seen(f.id); if (first && S.visited.length > 1) this.quests.fame(2); this.ui.arrive(f.name, f.ur); if (first) { this.sound('arrive'); if (S.visited.length > 1) setTimeout(() => this.ui.toast([f.blurb], { time: 6500 }), 1500); } } else if (!f) this.near = '';
    const e = G.g.nearest(p.x, p.z, 40, k => G.g.name[k] > 0), q = e && G.g.names[G.g.name[e.e]]; this.ui.area(f?.name ?? this.dir.hood(p.x, p.z) ?? 'Lahore', q ? (Array.isArray(q) ? q[0] : q) : '');
  }
  draw(G: Game) {
    const p = G.player; if (G.mode !== 'play' && G.mode !== 'pause' && !G.hero) return; if (p.hidden || G.drive) return; const J = this.hj, at = (b: number, ox: number, oy: number, oz: number) => p.pup.joint(b, p.x, p.vis, p.z, p.yaw, J, ox, oy, oz); if (this.hold) { at(this.hold.hand, 0, -.06, .03); G.props.put(this.hold.id, 0, J[0], J[1] - .02, J[2], p.yaw, 1, 0xffffff, 0, 0); } if (this.bagT > 0 && p.mode === 'foot' && this.S.pieces) { at(B.handL, 0, -.08, .02); G.props.put('h_bag', 0, J[0], J[1] + .04, J[2], p.yaw + Math.PI / 2, 1, 0xffffff, 0, .3); }
  }
}
export { icon };

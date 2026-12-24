import { Game } from './game/game';
import { Play } from './game/play';
import { Settings } from './game/settings';
import { Shell } from './game/shell';
import { Sound } from './audio/sound';
import { net } from './core/net';
const q = new URLSearchParams(location.search), canvas = document.getElementById('c') as HTMLCanvasElement, cover = document.getElementById('cover')!, bar = cover.querySelector('i') as HTMLElement, line = cover.querySelector('p') as HTMLElement, note = cover.querySelector('small') as HTMLElement;
/** unpacked size of everything that loads before the menu */ const FIRST = 7.8e7; let steps = 0; const began = performance.now();
const show = setInterval(() => { const t = performance.now(); bar.style.width = Math.round(Math.max(steps, Math.min(.95, net.bytes / FIRST)) * 100) + '%'; if (t - began > 5000) note.textContent = net.open && t - Math.max(net.beat, began) > 6000 ? 'Your connection has gone quiet. Still trying.' : 'The first visit downloads about 50 MB. After that it opens much faster.'; }, 200);
const lift = () => { clearInterval(show); cover.classList.add('gone'); setTimeout(() => cover.remove(), 900); };
async function boot() {
  const set = new Settings(), G = await Game.create(canvas, q.get('q') ?? set.p.preset, (f, t) => { steps = f; line.textContent = t; }), W = window as any; W.game = G; W.net = net; if (q.get('t')) G.hour = +q.get('t')!; if (q.get('w')) G.setWeather(q.get('w')!, true); G.start(); if (!q.get('q')) set.attach(G);
  setInterval(() => { W.__ready = G.W.idle() && G.frames > 10 && G.W.stats.jobs === 0 && !G.loading && G.marks.settled(G.focus.x, G.focus.z, 500); }, 60);
  if (q.has('cam')) { G.ready = true; const c = q.get('cam')!.split(',').map(Number); G.setView(c[0], c[1], c[2], c[3], c[4] ?? 0); lift(); return; } // free camera
  const P = (W.play = new Play(G)); await P.dir.load(); const S = (W.shell = new Shell(G, P, set)); try { const snd = (W.snd = new Sound(P, set.p)), f = set.onChange; set.onChange = p => { f(p); snd.volumes(p); }; } catch (e) { console.warn('no sound', e); }
  if (q.has('play')) { // straight into the street: ?play&at=x,z,yaw
    const a = (q.get('at') ?? '-3208,-6882,60').split(',').map(Number); G.mode = 'play'; await G.teleport(a[0], a[1], ((a[2] ?? 0) * Math.PI) / 180); G.input.enabled = true; G.ready = true; P.live = !q.has('nosave'); P.ui.refresh(); lift();
  } else { const last = sessionStorage.getItem('lahore.back') && S.saves.latest(); sessionStorage.removeItem('lahore.back'); if (last) await S.load(last); else await S.home(true); lift(); }
}
boot().catch(e => { console.error(e?.stack ?? e); clearInterval(show); note.textContent = ''; cover.classList.remove('gone'); line.textContent = /fetch|network|abort/i.test(String(e)) ? 'The download was cut off. Check your internet connection and reload the page.' : /WebGL|context/i.test(String(e)) ? 'This browser could not start 3D graphics. Try Chrome or Safari with hardware acceleration switched on.' : 'Something went wrong while loading. Reload the page to try again.'; });

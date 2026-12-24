// Films the running game: node tools/clip.mjs <frames dir> "<url query>" <seconds> [step …]
// Steps before "@" run first, the ones after it run while filming: eval:js | wait:ms | tap:Key | hold:KeyW+KeyA:ms | ready
// Frames land as 0001.jpg … with their times in times.json; tools/clip.py turns them into one animated picture.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
const [dir, query, secs, ...steps] = process.argv.slice(2), W = +(process.env.W ?? 960), H = +(process.env.H ?? 540), cut = steps.indexOf('@'), before = cut < 0 ? steps : steps.slice(0, cut), during = cut < 0 ? [] : steps.slice(cut + 1), wait = ms => new Promise(r => setTimeout(r, ms));
mkdirSync(dir, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, defaultViewport: { width: W, height: H }, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); p.on('pageerror', e => console.log('[pageerror]', e.message));
const run = async s => { const i = s.indexOf(':'), k = i < 0 ? s : s.slice(0, i), a = i < 0 ? '' : s.slice(i + 1); if (k === 'ready') await p.waitForFunction('window.__ready===true', { timeout: 60000 }); else if (k === 'wait') await wait(+a); else if (k === 'eval') { const r = await p.evaluate(a); if (r !== undefined && r !== 0) console.log(String(r).slice(0, 300)); } else if (k === 'tap') await p.keyboard.press(a); else if (k === 'hold') { const j = a.lastIndexOf(':'), keys = a.slice(0, j).split('+'); for (const q of keys) await p.keyboard.down(q); await wait(+a.slice(j + 1)); for (const q of keys) await p.keyboard.up(q); } };
await p.goto((process.env.BASE ?? 'http://localhost:5173/') + query, { waitUntil: 'domcontentloaded' }); for (const s of before) await run(s);
const cdp = await p.createCDPSession(), T = []; let n = 0, t0 = 0;
cdp.on('Page.screencastFrame', f => { cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => { }); const t = f.metadata.timestamp; t0 ||= t; T.push(+(t - t0).toFixed(4)); writeFileSync(join(dir, String(++n).padStart(4, '0') + '.jpg'), Buffer.from(f.data, 'base64')); });
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: W, maxHeight: H, everyNthFrame: +(process.env.NTH ?? 3) });
const live = (async () => { for (const s of during) await run(s); })(); await wait(+secs * 1000); await cdp.send('Page.stopScreencast'); await Promise.race([live, wait(500)]);
writeFileSync(join(dir, 'times.json'), JSON.stringify(T)); console.log(`${n} frames in ${(T.at(-1) ?? 0).toFixed(1)} s`); await b.close(); process.exit(0);

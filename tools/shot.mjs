// Headless Chrome on the real GPU.  node tools/shot.mjs <url> <out.jpg> [--w 1600 --h 900 --wait ms --eval "js" --until "js expr" --timeout ms]
import puppeteer from 'puppeteer-core';
const a = process.argv.slice(2), url = a[0], out = a[1];
const opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
const w = +opt('w', 1600), h = +opt('h', 900);
const b = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', `--window-size=${w},${h}`, '--js-flags=--max-old-space-size=6000'],
});
const p = await b.newPage(); await p.setViewport({ width: w, height: h, deviceScaleFactor: +opt('dpr', 1) });
const seen = new Map();
let fail; const failed = new Promise((_, j) => { fail = j; }); failed.catch(() => 0);
const say = s => { const n = (seen.get(s) || 0) + 1; seen.set(s, n); if (n <= 3) console.log(s); };
p.on('console', m => { const t = m.text(); if (m.type() === 'error' && /Error|failed to compile|not valid/i.test(t)) setTimeout(() => fail(new Error('stopped early: page error')), 1200); if (m.type() === 'error' || m.type() === 'warn' && !/preload|DevTools/.test(t) || t.startsWith('#')) say(`[${m.type()}] ${t.slice(0, 1800)}`); });
p.on('pageerror', e => { setTimeout(() => fail(new Error('stopped early: page error')), 1200); say('[pageerror] ' + (e.stack || e.message).slice(0, 1200)); });
p.on('requestfailed', r => say('[reqfail] ' + r.url().slice(0, 160)));
const T = +opt('timeout', 45000);
try {
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: T });
  const until = opt('until', ''); if (until) await Promise.race([p.waitForFunction(until, { timeout: T, polling: 200 }), failed]);
  await new Promise(r => setTimeout(r, +opt('wait', 500)));
  const ev = opt('eval', ''); if (ev) { const r = await p.evaluate(ev); if (r !== undefined) console.log('=>', typeof r === 'string' ? r : JSON.stringify(r)); }
  const w2 = +opt('wait2', 0); if (w2) await new Promise(r => setTimeout(r, w2));
} catch (e) { console.log('[harness]', e.message.slice(0, 300)); }
if (out !== '-') await p.screenshot({ path: out, type: 'jpeg', quality: +opt('q', 86) });
await b.close();

process.exit(0);

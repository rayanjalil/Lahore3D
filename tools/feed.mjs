// Updates the live build feed shown on /studio.html
//   node tools/feed.mjs now "What is being built"
//   node tools/feed.mjs set "System name" done|doing|todo
//   node tools/feed.mjs add "Title" "Text" [image.webp]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const F = new URL('../public/studio/feed.json', import.meta.url);
const d = existsSync(F) ? JSON.parse(readFileSync(F)) : { now: '', systems: [], items: [] };
const a = process.argv.slice(2);
for (let i = 0; i < a.length;) {
  const op = a[i++];
  if (op === 'now') d.now = a[i++];
  else if (op === 'set') { const n = a[i++], s = a[i++]; const e = d.systems.find(x => x.name === n); e ? e.state = s : d.systems.push({ name: n, state: s }); }
  else if (op === 'add') { const it = { at: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), title: a[i++], text: a[i++] ?? '' }; if (a[i] && /\.(webp|jpg|png)$/.test(a[i])) it.img = a[i++]; d.items.push(it); }
}
writeFileSync(F, JSON.stringify(d));

// CORS static file server for raw (temporary) assets: node serve.mjs <root> <port>.  PUT writes converted files into the output folder.
import { createServer } from 'node:http'; import { createReadStream, statSync, writeFileSync, mkdirSync } from 'node:fs'; import { join, normalize, dirname } from 'node:path';
const [, , root, port, outRoot] = process.argv;
createServer((q, s) => {
  s.setHeader('access-control-allow-origin', '*'); s.setHeader('access-control-allow-methods', '*'); s.setHeader('access-control-allow-headers', '*');
  if (q.method === 'OPTIONS') return s.end();
  const f = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  if (q.method === 'PUT' && outRoot) { const c = []; q.on('data', d => c.push(d)); q.on('end', () => { const o = join(outRoot, f); mkdirSync(dirname(o), { recursive: true }); writeFileSync(o, Buffer.concat(c)); s.end('ok'); }); return; }
  try { const p = join(root, f); if (!statSync(p).isFile()) throw 0; createReadStream(p).on('error', () => s.destroy()).pipe(s); } catch { s.statusCode = 404; s.end(); }
}).listen(+port, 'localhost', () => console.log('serving', root, port));

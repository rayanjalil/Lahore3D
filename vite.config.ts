import { createHash } from 'node:crypto';
import { createReadStream, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const TYPES: Record<string, string> = { '.bin': 'application/octet-stream', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.m4a': 'audio/mp4', '.woff2': 'font/woff2' };
/** Vite lists public/ once at start-up, so files baked later came back as the HTML page. Game data is served straight from disk instead. */
const liveData = (): Plugin => ({
  name: 'live-data',
  configureServer(s) {
    s.middlewares.use((q, r, next) => {
      const u = decodeURIComponent((q.url ?? '').split('?')[0]), m = /^\/(data|assets|studio)\//.exec(u); if (!m || !['GET', 'HEAD'].includes(q.method ?? '')) return next();
      const root = join(s.config.root, 'public'), f = normalize(join(root, u)); if (!f.startsWith(join(root, m[1]))) { r.statusCode = 403; return r.end(); }
      try { const t = statSync(f); if (!t.isFile()) throw 0; const tag = `"${t.size}-${Math.floor(t.mtimeMs)}"`; r.setHeader('etag', tag); r.setHeader('cache-control', 'no-cache'); if (q.headers['if-none-match'] === tag) { r.statusCode = 304; return r.end(); } r.setHeader('content-type', TYPES[extname(f)] ?? 'application/octet-stream'); r.setHeader('content-length', t.size); if (q.method === 'HEAD') return r.end(); createReadStream(f).on('error', () => r.destroy()).pipe(r); } catch { r.statusCode = 404; r.end('not found'); }
    });
  },
});

/** A fingerprint for every data folder. The game adds it to the addresses, so a browser drops the files it kept as soon as one of them changes. */
const prints = () => {
  const out: Record<string, string> = {}, feed = (h: ReturnType<typeof createHash>, f: string) => { if (statSync(f).isDirectory()) for (const n of readdirSync(f).sort()) feed(h.update(n), join(f, n)); else h.update(readFileSync(f)); };
  for (const d of ['assets', 'data']) for (const n of readdirSync(join('public', d))) { const f = join('public', d, n), h = createHash('sha1'); feed(h, f); out[`${d}/${n}${statSync(f).isDirectory() ? '/' : ''}`] = h.digest('hex').slice(0, 8); }
  return out;
};

export default defineConfig(({ command }) => ({
  base: './',
  define: { __PRINTS__: JSON.stringify(command === 'build' ? prints() : {}) },
  plugins: [liveData()],
  server: { port: 5173, strictPort: true, host: 'localhost', hmr: { overlay: true }, watch: { ignored: ['**/public/**', '**/tools/geodata/**', '**/tools/people/**', '**/*.html', '**/*.md'] } },
  preview: { port: 4173, host: 'localhost' },
  worker: { format: 'es' },
  build: {
    target: 'es2022', chunkSizeWarningLimit: 3000, assetsInlineLimit: 2048,
    rollupOptions: { input: { main: 'index.html', studio: 'studio.html' } },
  },
}));

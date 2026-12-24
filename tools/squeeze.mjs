// Packs the binary files of a finished build with Brotli, in place: node tools/squeeze.mjs dist
// The host must send them with "Content-Encoding: br" (see vercel.json), and browsers unpack them by themselves.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants as C } from 'node:zlib';
import { availableParallelism } from 'node:os';
const pack = promisify(brotliCompress), dir = process.argv[2] ?? 'dist', files = (await readdir(dir, { recursive: true })).filter(f => f.endsWith('.bin')).map(f => join(dir, f));
let a = 0, b = 0, next = 0; const t0 = Date.now();
await Promise.all(Array.from({ length: Math.max(2, availableParallelism()) }, async () => {
  while (next < files.length) { const f = files[next++], raw = await readFile(f), q = raw.length > 4e6 ? 9 : 10, z = await pack(raw, { params: { [C.BROTLI_PARAM_QUALITY]: q, [C.BROTLI_PARAM_LGWIN]: 22, [C.BROTLI_PARAM_SIZE_HINT]: raw.length } }); a += raw.length; b += z.length; await writeFile(f, z); }
}));
console.log(`${files.length} files, ${(a / 1e6).toFixed(1)} MB packed into ${(b / 1e6).toFixed(1)} MB in ${((Date.now() - t0) / 1000).toFixed(0)} s`);

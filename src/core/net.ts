// Downloads that survive a poor connection. Every file the game loads comes through here: a request that fails is made again,
// and when nothing at all has arrived for a while, the stuck requests are started over instead of waiting for ever.
const QUIET = 12000, TRIES = 6, early = new Map<string, Promise<ArrayBuffer>>(), now = () => performance.now(), pause = (ms: number) => new Promise(r => setTimeout(r, ms));
/** what has arrived so far, for the loading screen */
export const net = { /** bytes after unpacking */ bytes: 0, /** when something last arrived */ beat: 0, /** requests made again */ again: 0, /** requests under way */ open: 0 };
/** the server answered, and the answer is no: asking again would not help */
class Refused extends Error { }

declare const __PRINTS__: Record<string, string>;
/** the address with the fingerprint of its folder (vite.config.ts), so that nobody plays with files kept from an older version */
const fresh = (url: string) => { const m = /\/((?:assets|data)\/[^/?]+\/?)/.exec(url), v = m && __PRINTS__[m[1]]; return v ? `${url}?v=${v}` : url; };

async function once(url: string): Promise<ArrayBuffer> {
  const stop = new AbortController(), t0 = now(), watch = setInterval(() => { if (now() - Math.max(net.beat, t0) > QUIET) stop.abort(); }, 1000);
  net.open++; try {
    const r = await fetch(fresh(url), { signal: stop.signal }); net.beat = now(); if (!r.ok) throw r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429 ? new Refused(`${url}: ${r.status}`) : new Error(`${url}: ${r.status}`);
    const read = r.body!.getReader(), parts: Uint8Array[] = []; let n = 0; for (;;) { const { done, value } = await read.read(); net.beat = now(); if (done) break; parts.push(value); n += value.length; net.bytes += value.length; }
    const all = new Uint8Array(n); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; } return all.buffer;
  } finally { clearInterval(watch); net.open--; }
}
/** a whole file, asked for up to six times */
export async function bytes(url: string): Promise<ArrayBuffer> {
  const e = early.get(url); if (e) { early.delete(url); return e; }
  for (let i = 1; ; i++) try { return await once(url); } catch (x) { if (x instanceof Refused || i >= TRIES) throw x; net.again++; await pause(Math.min(8000, 250 * 2 ** i)); }
}
/** like `fetch`, for whole files */
export const get = async (url: string) => new Response(await bytes(url));
/** start downloading files that will be needed a little later */
export function ahead(urls: string[]) { for (const u of urls) if (!early.has(u)) { const p = bytes(u); p.catch(() => 0); early.set(u, p); } }

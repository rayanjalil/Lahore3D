import { ChunkStore } from '../world/chunk';
import { CHUNK, Graph, NX, TILE, X0, Z0 } from '../world/geo';
import { RoadGeo } from '../world/roads';
import { buildTile } from './tile';
import { buildChunk } from './chunkmesh';
import { Rails } from '../world/rails';
import { split } from '../world/split';

const store = new ChunkStore(); let g: Graph, rg: RoadGeo, rails: Rails; const ready = Promise.all([Graph.load(), Rails.load()]).then(([x, r]) => { g = x; rails = r; rg = new RoadGeo(g); g.near(0, 0, 1); postMessage({ t: 'ready' }); });
const bufs = (o: any, s = new Set<ArrayBuffer>()) => { if (!o || typeof o !== 'object') return s; if (ArrayBuffer.isView(o)) { if (o.byteLength) s.add(o.buffer as ArrayBuffer); return s; } for (const v of Object.values(o)) bufs(v, s); return s; };
onmessage = async (e: MessageEvent) => {
  const m = e.data; await ready; const t0 = performance.now();
  try {
    if (m.t === 'tile') { const x = X0 + m.tx * TILE, z = Z0 + m.tz * TILE; await store.around(x - 50, z - 50, x + TILE + 50, z + TILE + 50); const r = buildTile(g, rg, store, m.tx, m.tz, m.lod, rails, m.lite); r.mesh.parts = split(r.mesh, m.lod ? 128 : 64); (postMessage as any)({ t: 'tile', id: m.id, r, ms: performance.now() - t0 }, [...bufs(r)]); }
    else if (m.t === 'mark') { const { buildMark } = await import('../world/marks/index'); const r = buildMark(m.P, m.lod, (x, z) => g.terrain(x, z)); if (r) r.mesh.parts = split(r.mesh, m.lod ? 1e6 : 64); (postMessage as any)({ t: 'mark', id: m.id, r, ms: performance.now() - t0 }, r ? [...bufs(r)] : []); }
    else if (m.t === 'chunk') { const c = await store.get(m.cx, m.cz); const r = c ? buildChunk(g, c, m.N, m.step) : null; (postMessage as any)({ t: 'chunk', id: m.id, r, ms: performance.now() - t0 }, r ? [...bufs(r)] : []); }
  } catch (err: any) { postMessage({ t: 'fail', id: m.id, err: String(err?.stack ?? err) }); }
};
void CHUNK; void NX;

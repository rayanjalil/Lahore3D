// Sorts the triangles of a static mesh into square cells, and inside each cell by how thick the thing is that they belong to.
// Cells let the camera and every shadow layer skip what they cannot see; the order lets a far cell leave out whatever would be thinner than a pixel.
import type { MeshData } from './mesher';
/** class c holds things at least THICK[c] metres thick; the first class is always drawn */
export const THICK = [1.6, .8, .4, .25, .16, .1, .06, 0];
const C = THICK.length;
export const classOf = (s: number) => { let c = 0; while (c < C - 1 && s < THICK[c]) c++; return c; };
/** numbers per part: first index, how many indices up to and including each class, centre x y z, radius */
export const PART = C + 5;

/** reorders `d.idx` and returns the parts. `cell` is the side of a cell in metres; small meshes stay in one piece */
export function split(d: MeshData, cell: number): Float32Array {
  const { pos, idx } = d, V = pos.length / 3, T = idx.length / 3; if (!T) return new Float32Array(0);
  // what shares a corner belongs together: a window bar is thin, but a dome made of the same small pieces is not
  const up = new Int32Array(V); for (let i = 0; i < V; i++) up[i] = i; const find = (a: number) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }, join = (a: number, b: number) => { a = find(a); b = find(b); if (a !== b) up[b] = a; };
  let size = 16; while (size < V * 2) size <<= 1; const table = new Int32Array(size).fill(-1), mask = size - 1, q = new Int32Array(V * 3); for (let i = 0; i < V * 3; i++) q[i] = Math.round(pos[i] * 100);
  for (let i = 0; i < V; i++) { const x = q[i * 3], y = q[i * 3 + 1], z = q[i * 3 + 2]; let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = (h ^ (h >>> 13)) & mask; for (;;) { const j = table[h]; if (j < 0) { table[h] = i; break; } if (q[j * 3] === x && q[j * 3 + 1] === y && q[j * 3 + 2] === z) { join(j, i); break; } h = (h + 1) & mask; } }
  for (let t = 0; t < T; t++) { join(idx[t * 3], idx[t * 3 + 1]); join(idx[t * 3], idx[t * 3 + 2]); }
  // thickness of a thing: its surface over its length
  const area = new Float32Array(V), many = new Int32Array(V), box = new Float32Array(V * 6); for (let i = 0; i < V; i++) for (let k = 0; k < 3; k++) { box[i * 6 + k] = 1e9; box[i * 6 + 3 + k] = -1e9; }
  for (let i = 0; i < V; i++) { const r = find(i) * 6; for (let k = 0; k < 3; k++) { const v = pos[i * 3 + k]; if (v < box[r + k]) box[r + k] = v; if (v > box[r + 3 + k]) box[r + 3 + k] = v; } }
  for (let t = 0; t < T; t++) { const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], r = find(a / 3); area[r] += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; many[r]++; }
  const kind = new Uint8Array(V); for (let i = 0; i < V; i++) { if (up[i] !== i) continue; const b = i * 6, L = Math.hypot(box[b + 3] - box[b], box[b + 4] - box[b + 1], box[b + 5] - box[b + 2]) || 1, s = area[i] / L / (many[i] > 2 ? 2.5 : 1); kind[i] = classOf(s); }
  // the grid: fewer cells for light meshes, since every part is a draw call
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < V; i++) { const x = pos[i * 3], z = pos[i * 3 + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const w = Math.max(cell, T < 8000 ? 1e6 : T < 30000 ? cell * 2 : cell), nx = Math.max(1, Math.round((x1 - x0) / w)), nz = Math.max(1, Math.round((z1 - z0) / w)), n = nx * nz, key = new Uint32Array(T), o = new Uint32Array(n * C + 1), b = new Float32Array(n * 6); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { b[i * 6 + k] = 1e9; b[i * 6 + 3 + k] = -1e9; }
  for (let t = 0; t < T; t++) { const i = idx[t * 3], j = idx[t * 3 + 1], k = idx[t * 3 + 2], cx = (pos[i * 3] + pos[j * 3] + pos[k * 3]) / 3, cz = (pos[i * 3 + 2] + pos[j * 3 + 2] + pos[k * 3 + 2]) / 3, g = Math.min(nz - 1, Math.max(0, Math.floor((cz - z0) / w))) * nx + Math.min(nx - 1, Math.max(0, Math.floor((cx - x0) / w))); key[t] = g * C + (d.tag[t] ? d.tag[t] - 1 : kind[find(i)]); o[key[t] + 1]++; for (const v of [i, j, k]) for (let e = 0; e < 3; e++) { const p = pos[v * 3 + e]; if (p < b[g * 6 + e]) b[g * 6 + e] = p; if (p > b[g * 6 + 3 + e]) b[g * 6 + 3 + e] = p; } }
  for (let i = 0; i < n * C; i++) o[i + 1] += o[i]; const at = o.slice(), out = new Uint32Array(T * 3); for (let t = 0; t < T; t++) { const s = at[key[t]]++ * 3; out[s] = idx[t * 3]; out[s + 1] = idx[t * 3 + 1]; out[s + 2] = idx[t * 3 + 2]; } d.idx = out; d.tag = new Uint8Array(0);
  const P: number[] = []; for (let g = 0; g < n; g++) { const s = o[g * C], e = o[g * C + C]; if (s === e) continue; P.push(s * 3); for (let c = 0; c < C; c++) P.push((o[g * C + c + 1] - s) * 3); const m = g * 6; P.push((b[m] + b[m + 3]) / 2, (b[m + 1] + b[m + 4]) / 2, (b[m + 2] + b[m + 5]) / 2, Math.hypot(b[m + 3] - b[m], b[m + 4] - b[m + 1], b[m + 5] - b[m + 2]) / 2); }
  return new Float32Array(P);
}
/** how many indices of part `p` to draw when things thinner than `s` metres may go */
export function keep(P: Float32Array, p: number, s: number) { let c = C - 1; while (c > 0 && THICK[c - 1] <= s) c--; return P[p + 1 + c]; }

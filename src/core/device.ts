// What kind of machine is this? It decides the controls and the first graphics level.
const q = typeof document === 'undefined' ? null : new URLSearchParams(location.search);
/** phones and tablets: fingers and no mouse. `?touch` pretends, for testing on a computer */
export const TOUCH = !!q && (q.has('touch') || (navigator.maxTouchPoints > 0 && matchMedia('(hover: none) and (pointer: coarse)').matches));
/** the name of the graphics chip, as far as the browser tells */
function chip(): string { try { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return ''; const d = g.getExtension('WEBGL_debug_renderer_info'), n = String(g.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); return n; } catch { return ''; } }
let memo = '';
/** a fair graphics level to start with; the game steps down by itself if this turns out too heavy */
export const suggested = () => (memo ||= guess(chip()));
export function guess(name: string): string {
  if (TOUCH) return 'phone'; const n = name.toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(n)) return 'low';
  if (/nvidia|geforce|quadro|rtx/.test(n)) return /\b(gt|mx) ?\d|\b[5-9]\d\dm?x?\b/.test(n) ? 'medium' : 'high';
  if (/apple/.test(n)) return /\bm[12]\b(?! (pro|max|ultra))/.test(n) ? 'medium' : 'high';
  if (/radeon (rx|pro)|\barc\b/.test(n)) return 'high'; if (/intel/.test(n)) return /iris|xe\b/.test(n) ? 'medium' : 'low';
  return 'medium';
}

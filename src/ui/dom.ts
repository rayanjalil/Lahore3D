// Tiny helper for building interface elements without a framework.
export type Child = Node | string | number | false | null | undefined | Child[];
type Props = Record<string, any>;
/** h('div.a.b', { onclick, title, html, style }, ...children) */
export function h(sel: string, props?: Props | Child, ...kids: Child[]): HTMLElement {
  const [tag, ...cls] = sel.split('.'), e = document.createElement(tag || 'div'); if (cls.length) e.className = cls.join(' ');
  if (props !== null && props !== undefined && typeof props === 'object' && !(props instanceof Node) && !Array.isArray(props)) for (const [k, v] of Object.entries(props as Props)) { if (v === undefined || v === null || v === false) continue; if (k === 'html') e.innerHTML = v; else if (k === 'style') typeof v === 'string' ? (e.style.cssText = v) : Object.assign(e.style, v); else if (k.startsWith('on')) (e as any)[k] = v; else if (k in e && k !== 'list' && !k.startsWith('aria')) (e as any)[k] = v; else e.setAttribute(k, v === true ? '' : String(v)); } else if (props !== undefined) kids.unshift(props as Child);
  put(e, kids); return e;
}
export function put(e: Element, kids: Child[]) { for (const k of kids) { if (Array.isArray(k)) put(e, k); else if (k !== null && k !== undefined && k !== false) e.append(k instanceof Node ? k : String(k)); } return e; }
export function fill(e: Element, ...kids: Child[]) { e.replaceChildren(); return put(e, kids); }
export const icon = (svg: string, cls = 'ic') => { const s = document.createElement('span'); s.className = cls; s.innerHTML = svg; return s; };
export const ur = (t: string, cls = '') => h('span.ur' + (cls ? '.' + cls : ''), { lang: 'ur', dir: 'rtl' }, t);
export const rs = (n: number) => 'Rs\u00a0' + Math.round(n).toLocaleString('en-PK');
export const clockText = (hr: number) => { const m = Math.floor(((hr % 24) + 24) % 24 * 60), H = Math.floor(m / 60), M = m % 60; return `${((H + 11) % 12) + 1}:${String(M).padStart(2, '0')} ${H < 12 ? 'am' : 'pm'}`; };
export const metres = (d: number) => d < 950 ? `${Math.max(5, Math.round(d / (d < 200 ? 5 : 10)) * (d < 200 ? 5 : 10))} m` : `${(d / 1000).toFixed(d < 9950 ? 1 : 0)} km`;
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

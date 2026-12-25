// Name boards and neon with their own words, drawn on a canvas when a place comes into view.
import * as THREE from 'three';
import { inc, patch } from '../render/globals';
import type { MarkSign } from './marks/kit';
const LATIN = '"Anek Latin",sans-serif', URDU = '"Noto Nastaliq Urdu",serif';
/** daylight falls on a board like on any wall; after dark it shines by itself */
const glow = { f: [[inc('emissivemap_fragment'), `${inc('emissivemap_fragment')}\n totalEmissiveRadiance*=.12+uNight*1.15;`]] as [string, string][] };
export function board(s: MarkSign): THREE.Mesh {
  const W = 1024, H = Math.max(64, Math.round(W * s.h / s.w)), c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = W; c.height = H; const cut = !s.bg, pad = H * .16, max = W - pad * 2; if (s.bg) { x.fillStyle = s.bg; x.fillRect(0, 0, W, H); if (s.edge) { x.fillStyle = s.edge; x.fillRect(0, H * .93, W, H * .07); } }
  const fit = (t: string, px: number, w: number, f: (n: number) => string) => { let n = px; x.font = f(n); const m = x.measureText(t).width; if (m > w) { n = Math.floor(n * w / m); x.font = f(n); } return n; }, u = s.ur ? .36 : 0, cy = H * (s.sub ? .4 : .52); x.textBaseline = 'middle'; x.fillStyle = s.fg; if (cut) { x.shadowColor = s.edge ?? s.fg; x.shadowBlur = H * .1; }
  x.textAlign = s.ur ? 'left' : 'center'; fit(s.en, H * (s.sub ? .5 : .66), max * (1 - u) - (u ? pad : 0), n => `700 ${n}px ${LATIN}`); x.fillText(s.en, s.ur ? pad : W / 2, cy); if (s.sub) { x.globalAlpha = .82; fit(s.sub, H * .17, max * (1 - u), n => `560 ${n}px ${LATIN}`); (x as any).letterSpacing = `${Math.round(H * .03)}px`; x.fillText(s.sub, s.ur ? pad + 3 : W / 2, H * .77); (x as any).letterSpacing = '0px'; x.globalAlpha = 1; }
  if (s.ur) { x.direction = 'rtl'; x.textAlign = 'right'; fit(s.ur, H * .46, max * u, n => `600 ${n}px ${URDU}`); x.fillText(s.ur, W - pad, H * .47); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = patch(new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: s.lit, roughness: .55, alphaTest: cut ? .3 : 0, side: cut ? THREE.DoubleSide : THREE.FrontSide }), glow, cut ? 'neon' : 'board'), q = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), m); q.position.set(s.x, s.y, s.z); q.rotation.y = s.yaw; q.castShadow = !cut; return q;
}
export function scrap(o: THREE.Object3D) { const q = o as THREE.Mesh, m = q.material as THREE.MeshStandardMaterial; q.geometry?.dispose(); m?.map?.dispose(); m?.dispose(); }
/** one of each kind, so that their shaders are ready before the first real one appears */
export const samples = () => { const s = { x: 0, y: -60, z: 0, yaw: 0, w: .2, h: .1, en: 'L', fg: '#fff', lit: 1 }; return [board({ ...s, bg: '#000' }), board({ ...s, bg: '' })]; };

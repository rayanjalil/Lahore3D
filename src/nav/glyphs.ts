// Small filled symbols for map markers, drawn in a 16 x 16 box.
export const GLYPH: Record<string, string> = {
  worship: 'M8 1.2c.5 1 1 1.5 1 2.3 2.6 1 4.2 2.9 4.2 5.3V14H2.8V8.8C2.8 6.4 4.4 4.5 7 3.5c0-.8.5-1.3 1-2.3zM6.5 14V10.8a1.5 1.5 0 0 1 3 0V14z',
  food: 'M4 1.5v4.2c0 .9.6 1.6 1.3 1.8V14.5h1.4V7.5C7.4 7.3 8 6.6 8 5.7V1.5H7v3.7h-.6V1.5h-.8v3.7H5V1.5zM11.2 1.5c-1.3.6-2 2.3-2 4.3v3h1.3v5.7h1.5V1.5z',
  shop: 'M3.2 5h9.6l.8 9.3H2.4zM5.3 5a2.7 2.7 0 0 1 5.4 0H9.5a1.5 1.5 0 0 0-3 0z',
  park: 'M8 1.2c2.4 0 4.3 1.9 4.3 4.2 0 .4 0 .7-.1 1a3 3 0 0 1-1.9 5.3H8.7v3H7.3v-3H5.7a3 3 0 0 1-1.9-5.3 4 4 0 0 1-.1-1C3.7 3.1 5.6 1.2 8 1.2z',
  transit: 'M4.5 1.8h7c1.1 0 1.8.8 1.8 1.8v6.6c0 1-.8 1.8-1.8 1.8l1.5 2.2h-1.6L10 12H6l-1.4 2.2H3L4.5 12c-1 0-1.8-.8-1.8-1.8V3.6c0-1 .7-1.8 1.8-1.8zM4.3 3.8v3.4h7.4V3.8zM5.3 8.6a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm5.4 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2z',
  sight: 'M7.3 1h1.4l.3 2.6h1l.4 5.4h1.2l.9 5.5h-9L4.4 9h1.2L6 3.6h1z',
  health: 'M6.3 2h3.4v4.3H14v3.4H9.7V14H6.3V9.7H2V6.3h4.3z',
  school: 'M8 2.5l7 3.3-7 3.3-7-3.3zM4 8.3l4 1.9 4-1.9v3c-1 1.1-2.5 1.7-4 1.7s-3-.6-4-1.7z',
  fuel: 'M3 2h6.5v5h1c.8 0 1.4.6 1.4 1.4v2.8c0 .8 1 .8 1 0V6.3L11.3 4.7l.8-.8 2 2v5.3c0 2.2-3.3 2.2-3.3 0V8.4H9.5V14H3zM4.4 3.5V7H8V3.5z',
  stay: 'M1.5 3.5H3V9h10V7.5c0-1-.8-1.8-1.8-1.8H7.5v2.5H4.5a1.4 1.4 0 1 1 .8-2.6h6c1.8 0 3.2 1.4 3.2 3.2v4H13v-2H3v2H1.5z',
  bank: 'M8 1.5l6.5 3.5v1.3h-13V5zM3 7.3h1.8v4H3zm4 0h2v4H7zm4.2 0H13v4h-1.8zM1.5 12.3h13v1.9h-13z',
  office: 'M3.5 1.5h9v13H9.3v-3H6.7v3H3.5zM5.3 3.3v1.4h1.5V3.3zm3.9 0v1.4h1.5V3.3zM5.3 6.2v1.4h1.5V6.2zm3.9 0v1.4h1.5V6.2z',
  road: 'M6.7 1.5h2.6l3 13H9l-.3-2.5H7.3L7 14.5H3.7zM7.5 4l-.1 2h1.2l-.1-2zm-.2 3.5l-.1 2.5h1.6l-.1-2.5z',
  hood: 'M8 2l6.5 5.5h-1.7V14H9.5v-3.5h-3V14H3.2V7.5H1.5z',
  pin: 'M8 1.2a4.8 4.8 0 0 1 4.8 4.8c0 2.5-2 5-4.8 8.8C5.2 11 3.2 8.5 3.2 6A4.8 4.8 0 0 1 8 1.2zm0 3a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z',
  star: 'M8 1.3l2 4.3 4.7.6-3.5 3.2.9 4.7L8 11.8l-4.1 2.3.9-4.7L1.3 6.2 6 5.6z',
  stall: 'M8 1.2c3.8 0 6.3 2 6.8 4.8H8.7v3.5H13v2H3v-2h4.3V6H1.2C1.7 3.2 4.2 1.2 8 1.2zM5 12.3a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4zm6 0a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4z',
  car: 'M4 3.5h8l1.6 4 .9.8v4h-1.8v1.2h-1.9v-1.2H5.2v1.2H3.3v-1.2H1.5v-4l.9-.8zM5 5l-.9 2.5h7.8L11 5zM3.7 9.2a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8zm8.6 0a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8z',
  story: 'M6.7 1.5h2.6l-.5 8.3H7.2zM8 11.3a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2z',
  side: 'M6.7 1.5h2.6l-.5 8.3H7.2zM8 11.3a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2z',
  kite: 'M8 1l5 6-5 5.200L3 7zM6.600 12.800h2.800L8 15.500z',
  race: 'M3 1.500h1.500v13H3zM5 2h2.700v2.700H5zM10.400 2H13v2.700h-2.600zM7.700 4.700h2.700v2.700H7.700zM5 7.400h2.700v2.600H5zM10.400 7.400H13v2.600h-2.600z',
  thief: 'M8 1.500a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM2.500 14.500c0-3.700 2.500-6 5.500-6s5.500 2.300 5.500 6z',
  photo: 'M5.500 3l1-1.500h3l1 1.500H14v10H2V3zM8 5.200a2.800 2.800 0 1 0 0 5.600 2.800 2.800 0 0 0 0-5.600z',
  flag: 'M3.5 1.3H5v1h8.3l-1.8 3.2 1.8 3.2H5v5.8H3.5z',
};
export const HUE: Record<string, string> = { worship: '#1f7a74', food: '#c9760b', shop: '#7a4a9c', park: '#4d8a3a', transit: '#2f5fa8', sight: '#b5432a', health: '#b52a4a', school: '#5a6b2f', fuel: '#5b5b5b', stay: '#8a5a24', bank: '#2f6b57', office: '#66707a', road: '#66583f', hood: '#66583f', pin: '#d0603f', star: '#c98500', stall: '#c2553a', car: '#1f6f8c', flag: '#c2351c', story: '#d98a00', side: '#14877f', kite: '#c98500', race: '#b5302f', thief: '#c2351c', photo: '#7a4a9c' };
const paths = new Map<string, Path2D>(); export const glyph = (k: string) => { let p = paths.get(k); if (!p) paths.set(k, (p = new Path2D(GLYPH[k] ?? GLYPH.pin))); return p; };
/** a round marker with its symbol */
export function badge(c: CanvasRenderingContext2D, k: string, x: number, y: number, r: number, ring = '#fffdf7', hue = HUE[k] ?? HUE.pin) { c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fillStyle = hue; c.fill(); c.lineWidth = Math.max(1, r * .16); c.strokeStyle = ring; c.stroke(); c.save(); const f = (r * 1.24) / 16; c.translate(x - 8 * f, y - 8 * f); c.scale(f, f); c.fillStyle = '#fffdf7'; c.fill(glyph(k), 'evenodd'); c.restore(); }
/** the player: an arrow pointing where they face (canvas y down = south) */
export function arrow(c: CanvasRenderingContext2D, x: number, y: number, yaw: number, r: number) { c.save(); c.translate(x, y); c.rotate(Math.PI - yaw); c.beginPath(); c.moveTo(0, -r); c.lineTo(r * .72, r * .78); c.lineTo(0, r * .42); c.lineTo(-r * .72, r * .78); c.closePath(); c.lineJoin = 'round'; c.lineWidth = r * .34; c.strokeStyle = '#0d1613'; c.stroke(); c.fillStyle = '#ffd05a'; c.fill(); c.restore(); }

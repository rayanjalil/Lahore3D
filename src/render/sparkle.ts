// Things that glow over the real world for quests: markers, gates, kites to collect, fireworks, and one flying slipper.
import * as THREE from 'three';
import { patch, U } from './globals';
/** an ordinary painted thing, lit and shaded like the rest of the city */
const paint = (color: number, roughness = .7) => patch(new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide }), {}, 'thing');
const VS = 'varying vec3 vP; varying vec3 vN; void main(){ vP=position; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.0); }';
/** a flat glowing colour that keeps its brightness whatever the exposure */
const glow = (fs: string, col: number, o: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `uniform float uExpose,uK; uniform vec3 uC; varying vec3 vP; varying vec3 vN; void main(){ ${fs} }`, uniforms: { uExpose: U.uExpose, uK: { value: 1 }, uC: { value: new THREE.Color(col) } } as any, side: THREE.DoubleSide, ...o });
export const GOLD = 0xffb02a, TEAL = 0x35d0c0;
const gem = new THREE.OctahedronGeometry(.17), gate = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true), ring = new THREE.TorusGeometry(1, .035, 6, 48);
gem.scale(1, 1.5, 1); gate.translate(0, .5, 0); ring.rotateX(Math.PI / 2);
const paper = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.6, 0, 0, 0, -.75, 0, 0, .75, 0, .6, 0, 0, 0, .75, 0, 0, -.75, 0, 0, -.7, 0, -.2, -1.05, 0, .2, -1.05, 0], 3)); g.computeVertexNormals(); return g; })();
/** a gold mark that turns over somebody's head */
export const marker = (col = GOLD) => new THREE.Mesh(gem, glow('float l=.62+.38*abs(vN.y*.6+vN.x*.7); gl_FragColor=vec4(uC*uC*l*1.25/uExpose,1.0);', col));
/** a wide curtain of light across a road */
export function gateway(col = GOLD) { const g = new THREE.Group(), m = new THREE.Mesh(gate, glow('gl_FragColor=vec4(uC*uC*1.2/uExpose,uK*.6*pow(1.0-vP.y,1.8));', col, { transparent: true, depthWrite: false })), r = new THREE.Mesh(ring, glow('gl_FragColor=vec4(uC*uC*1.5/uExpose,1.0);', col)); m.scale.set(6, 6, 6); r.scale.set(6, 6, 6); r.position.y = .12; m.renderOrder = 31; g.add(m, r); return g; }
/** a paper kite to run after */
export const patang = (a: number, b: number) => new THREE.Mesh(paper, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'uniform float uExpose; uniform vec3 uA,uB; varying vec3 vP; void main(){ vec3 c=vP.y<-.75?uB:vP.x*vP.y>0.0?uA:uB; if(length(vP.xy-vec2(0.0,.1))<.15) c=uA*.4+.5; if(abs(vP.x)<.012) c*=.4; gl_FragColor=vec4(c*c*1.15/uExpose,1.0); }', uniforms: { uExpose: U.uExpose, uA: { value: new THREE.Color(a) }, uB: { value: new THREE.Color(b) } } as any, side: THREE.DoubleSide }));
/** Ammi's slipper, sole and two straps */
export function slipper() {
  const s = new THREE.Shape(); s.moveTo(-.05, -.15); s.bezierCurveTo(-.06, -.2, .05, -.2, .045, -.15); s.bezierCurveTo(.04, -.05, .07, .02, .06, .1); s.bezierCurveTo(.05, .18, -.06, .18, -.065, .08); s.bezierCurveTo(-.07, 0, -.04, -.05, -.05, -.15);
  const g = new THREE.Group(), sole = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .022, bevelEnabled: true, bevelSize: .006, bevelThickness: .006, bevelSegments: 2 }), paint(0x9a6a3c)), strap = paint(0x2c5fa8); g.add(sole);
  for (const k of [-1, 1]) { const c = new THREE.CatmullRomCurve3([new THREE.Vector3(0, .1, .025), new THREE.Vector3(k * .035, .05, .065), new THREE.Vector3(k * .056, -.02, .02)]), t = new THREE.Mesh(new THREE.TubeGeometry(c, 10, .009, 6), strap); t.receiveShadow = true; g.add(t); } sole.receiveShadow = true; g.scale.setScalar(1.7); return g;
}
/** a cricket bat; the origin is in the hands and the blade points along +Y */
export function bat() { const g = new THREE.Group(), w = paint(0xd9b274), b = new THREE.Mesh(new THREE.BoxGeometry(.11, .56, .045), w), h = new THREE.Mesh(new THREE.CylinderGeometry(.017, .017, .34, 8), paint(0x9c2b2b)); b.position.y = .46; h.position.y = .02; for (const m of [b, h]) m.castShadow = m.receiveShadow = true; g.add(b, h); return g; }
/** a tape ball that can be seen against any lawn */
export const tapeball = () => new THREE.Mesh(new THREE.SphereGeometry(.052, 14, 10), glow('float l=.6+.4*vN.y; gl_FragColor=vec4(vec3(1.0,.98,.86)*l*1.1/uExpose,1.0);', 0xffffff));
const SHELLS = 14, SPARKS = 90;
/** fireworks: every spark follows its own arc in the shader, so they cost next to nothing */
export class Fireworks {
  mesh: THREE.Points; private t = 0; private u: any;
  constructor(x: number, y: number, z: number) {
    const n = SHELLS * SPARKS, P = new Float32Array(n * 3), V = new Float32Array(n * 4), C = new Float32Array(n * 3), HUES = [0xffc34a, 0xff5a4a, 0x4ae0c0, 0xff7ad0, 0xfff2c8, 0x7ab0ff], c = new THREE.Color();
    for (let s = 0; s < SHELLS; s++) { const a = Math.random() * 6.283, r = 25 + Math.random() * 45, hx = x + Math.sin(a) * r, hy = y + 48 + Math.random() * 34, hz = z + Math.cos(a) * r, at = s * .62 + Math.random() * .4, k = 15 + Math.random() * 9; c.setHex(HUES[s % HUES.length]); for (let i = 0; i < SPARKS; i++) { const o = s * SPARKS + i, u = 2 * ((i + .5) / SPARKS) - 1, w = i * 2.39996, q = Math.sqrt(1 - u * u), v = k * (.85 + Math.random() * .2); P.set([hx, hy, hz], o * 3); V.set([Math.cos(w) * q * v, u * v, Math.sin(w) * q * v, at], o * 4); C.set([c.r, c.g, c.b], o * 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aV', new THREE.BufferAttribute(V, 4)); g.setAttribute('aC', new THREE.BufferAttribute(C, 3)); this.u = { uExpose: U.uExpose, uT: { value: 0 } };
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `uniform float uT; attribute vec4 aV; attribute vec3 aC; varying vec4 vC; void main(){ float t=mod(uT-aV.w,${(SHELLS * .62 + 1).toFixed(2)}); float on=step(aV.w,uT); vec3 p=position+aV.xyz*(1.0-exp(-1.5*t))/1.5-vec3(0.0,1.6*t*t,0.0); vC=vec4(aC,on*clamp(1.0-t/2.6,0.0,1.0)); vec4 q=viewMatrix*vec4(p,1.0); gl_Position=projectionMatrix*q; gl_PointSize=clamp(420.0/-q.z,2.0,9.0)*(.5+.5*vC.a); }`, fragmentShader: 'uniform float uExpose; varying vec4 vC; void main(){ float d=length(gl_PointCoord-.5)*2.0; if(d>1.0||vC.a<.01) discard; gl_FragColor=vec4(vC.rgb*2.2/uExpose,vC.a*(1.0-d*d)); }' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 40;
  }
  /** true when a shell bursts in this step, so that it can be heard */
  update(dt: number) { const o = Math.floor(this.t / .62); this.t += dt; this.u.uT.value = this.t; return Math.floor(this.t / .62) !== o; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

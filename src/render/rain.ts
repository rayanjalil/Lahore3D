// Falling rain, splashes and wet ground. A small overhead depth picture keeps the inside of shops and arcades dry.
import * as THREE from 'three';
import { clamp, damp } from '../core/util';
import type { Engine } from './engine';
import { U } from './globals';
const BOX = 30, TALL = 15, N = 9500, S = 900;
const HEAD = /* glsl */`uniform float uTime,uAmt,uTopY,uTopF; uniform vec3 uWind; uniform vec2 uTopC; uniform highp sampler2D uTop; float hh(float n){ return fract(sin(n)*43758.5453); }
float roof(vec2 p){ vec2 u=(p-uTopC)/${(BOX + 6).toFixed(1)}+.5; if(any(lessThan(u,vec2(0.0)))||any(greaterThan(u,vec2(1.0)))) return -1e4; float d=texture2D(uTop,vec2(u.x,1.0-u.y)).r;
#ifdef REV
 d=1.0-d;
#endif
 return uTopY-.1-d*(uTopF-.1); }`;
export class Rain {
  private top: THREE.WebGLRenderTarget; private cam: THREE.OrthographicCamera; private drops: THREE.Mesh; private rings: THREE.Mesh; private t = 0; private u: any; private lx = 1e9; private lz = 0; on = false;
  constructor(private E: Engine) {
    const dt = new THREE.DepthTexture(160, 160, THREE.FloatType); dt.minFilter = dt.magFilter = THREE.NearestFilter; this.top = new THREE.WebGLRenderTarget(160, 160, { depthTexture: dt, depthBuffer: true }); const h = (BOX + 6) / 2; this.cam = new THREE.OrthographicCamera(-h, h, h, -h, .1, 70); this.cam.up.set(0, 0, -1);
    this.u = { uTime: U.uTime, uWind: U.uWind, uAmt: { value: 0 }, uTop: { value: dt }, uTopC: { value: new THREE.Vector2() }, uTopY: { value: 0 }, uTopF: { value: 70 }, uExpose: U.uExpose, uAmb: { value: new THREE.Color() }, uNight: U.uNight, uLamp: U.uLamp, uLampC: U.uLampC };
    const D = E.reversed ? { REV: 1 } : {}, inst = (n: number) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n; return g; };
    const mat = (vs: string, fs: string) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u, defines: D, vertexShader: HEAD + vs, fragmentShader: fs });
    this.drops = new THREE.Mesh(inst(N), mat(/* glsl */`attribute vec4 aR; varying float vA,vS,vF; varying vec3 vW;
void main(){ float sp=8.0+aR.w*3.0; vec3 b=vec3(aR.x*${BOX.toFixed(1)},aR.y*${TALL.toFixed(1)},aR.z*${BOX.toFixed(1)}),w=vec3(uWind.x*1.1,0.0,uWind.z*1.1); b+=vec3(w.x,-sp,w.z)*uTime; vec3 B=vec3(${BOX.toFixed(1)},${TALL.toFixed(1)},${BOX.toFixed(1)}),p=mod(b-cameraPosition,B)-B*.5+cameraPosition; p.y+=${(TALL * .22).toFixed(1)};
 vec3 v=normalize(vec3(w.x,-sp,w.z)),e=normalize(cameraPosition-p),s=normalize(cross(v,e)+1e-5); float d=distance(p,cameraPosition),L=.3+.34*aR.w; float dry=step(roof(p.xz)+.1,p.y); vA=dry*step(aR.y*.999,uAmt)*smoothstep(.5,1.6,d)*(1.0-smoothstep(9.0,15.0,d)); vS=position.x; float W=max(.0024,.00095*d); vF=clamp(.0024/W,.22,1.0); vec3 q=p-v*position.y*L+s*position.x*W; vW=q; gl_Position=vA<=0.0?vec4(2.0,2.0,2.0,1.0):projectionMatrix*viewMatrix*vec4(q,1.0); }`, /* glsl */`uniform float uExpose,uNight; uniform vec3 uAmb; uniform sampler2D uLamp; uniform vec4 uLampC; varying float vA,vS,vF; varying vec3 vW; void main(){ vec2 u=(vW.xz-uLampC.xy)*uLampC.z+.5; vec3 l=uNight>.02?texture2D(uLamp,clamp(u,0.0,1.0)).rgb*exp(-max(vW.y-uLampC.w-1.0,0.0)*.14):vec3(0.0); gl_FragColor=vec4(uAmb*2.3+l*.3,vA*vF*(1.0-abs(vS)*.6)*.3); }`));
    this.rings = new THREE.Mesh(inst(S), mat(/* glsl */`attribute vec4 aR; varying vec2 vQ; varying float vA,vL;
void main(){ float r=1.6+aR.w*1.4,k=uTime*r+aR.z*7.0,c=floor(k); vL=fract(k); float n=c*13.7+aR.x*917.0; vec2 o=vec2(hh(n),hh(n+3.3))*22.0; vec2 p=mod(o-cameraPosition.xz,22.0)-11.0+cameraPosition.xz; float y=roof(p); float d=distance(vec3(p.x,y,p.y),cameraPosition); vA=step(aR.y*.999,uAmt)*step(-9e3,y)*(1.0-smoothstep(7.0,11.0,d))*step(1.0,d); vQ=vec2(position.x,position.y*2.0-1.0); float R=.018+.075*vL; gl_Position=vA<=0.0?vec4(2.0,2.0,2.0,1.0):projectionMatrix*viewMatrix*vec4(p.x+vQ.x*R,y+.018,p.y+vQ.y*R,1.0); }`, /* glsl */`uniform vec3 uAmb; varying vec2 vQ; varying float vA,vL; void main(){ float r=length(vQ),a=smoothstep(.62,.86,r)*(1.0-smoothstep(.88,1.0,r)); gl_FragColor=vec4(uAmb*2.2,a*vA*(1.0-vL)*.5); }`)); for (const m of [this.drops, this.rings]) { m.frustumCulled = false; m.renderOrder = 40; m.visible = false; E.scene.add(m); }
  }
  /** ground dries slowly after the rain has passed */
  update(dt: number) {
    const w = this.E.sky.w, amt = clamp(w.rain, 0, 1); U.uRain.value = amt; U.uWet.value = amt > .25 ? damp(U.uWet.value, 1, .06, dt) : damp(U.uWet.value, 0, .006, dt); if (U.uWet.value < .004) U.uWet.value = 0; this.on = amt > .06; this.drops.visible = this.rings.visible = this.on; if (!this.on) return; this.u.uAmt.value = amt; this.u.uAmb.value.copy(this.E.sky.ambient); (this.drops.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.round(N * clamp(this.E.q.props, .5, 1.2));
  }
  soak() { U.uWet.value = this.E.sky.w.rain > .25 ? 1 : 0; }
  /** look straight down now and then to learn where roofs are */
  survey(dt: number) {
    if (!this.on) return; const E = this.E, c = E.cam.position; this.t -= dt; if (this.t > 0 && Math.hypot(c.x - this.lx, c.z - this.lz) < 2.4) return; this.t = 1.2; this.lx = c.x; this.lz = c.z; const T = (BOX + 6) / 160, x = Math.round(c.x / T) * T, z = Math.round(c.z / T) * T, y = c.y + 34; this.cam.position.set(x, y, z); this.cam.lookAt(x, y - 10, z); this.cam.updateMatrixWorld(); this.u.uTopC.value.set(x, z); this.u.uTopY.value = y; this.u.uTopF.value = 70; const r = E.r, v = [this.drops.visible, this.rings.visible, E.sky.dome.visible]; this.drops.visible = this.rings.visible = E.sky.dome.visible = false; r.setRenderTarget(this.top); r.clear(); r.render(E.scene, this.cam); r.setRenderTarget(null); this.drops.visible = v[0]; this.rings.visible = v[1]; E.sky.dome.visible = v[2];
  }
}

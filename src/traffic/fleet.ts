// Vehicle renderer: one instanced draw per model and detail level, with wheels, paint, dust, glass and lights done in the shader.
import * as THREE from 'three';
import { loadPack, type Pack } from '../core/util';
import { ASSET, arrayFromBitmaps } from '../render/textures';
import { inc, patch } from '../render/globals';
import { truckArt } from '../render/truckart';
import { KINDS } from './specs';
export const FL = { head: 1, brake: 2, left: 4, right: 8, beacon: 16 } as const;
export interface Model { id: string; w: number; h: number; l: number; wheels: number[][]; tris: number[] }
const VP = /* glsl */`
attribute vec4 aC; attribute vec4 aM; attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; uniform vec4 uWh[6];
varying vec4 vC; varying vec4 vK; varying vec3 vPt; varying vec3 vOb; varying float vFl;
void veh(inout vec3 p, inout vec3 n){ int w=int(aM.y+.5); if(w>0){ vec4 h=uWh[w-1]; p-=h.xyz; float a=iB.z/h.w,c=cos(a),s=sin(a); p.yz=vec2(p.y*c-p.z*s,p.y*s+p.z*c); n.yz=vec2(n.y*c-n.z*s,n.y*s+n.z*c); if(h.z>0.0){ c=cos(iB.w); s=sin(iB.w); p.xz=vec2(p.x*c+p.z*s,-p.x*s+p.z*c); n.xz=vec2(n.x*c+n.z*s,-n.x*s+n.z*c); } p+=h.xyz; }
 float c=cos(iB.y),s=sin(iB.y); p.xy=vec2(p.x*c-p.y*s,p.x*s+p.y*c); n.xy=vec2(n.x*c-n.y*s,n.x*s+n.y*c); c=cos(iB.x); s=sin(iB.x); p.yz=vec2(p.y*c-p.z*s,p.y*s+p.z*c); n.yz=vec2(n.y*c-n.z*s,n.y*s+n.z*c); c=cos(iA.w); s=sin(iA.w); p.xz=vec2(p.x*c+p.z*s,-p.x*s+p.z*c); n.xz=vec2(n.x*c+n.z*s,-n.x*s+n.z*c); p+=iA.xyz; }
`;
/** the look of a shell: its picture holds colours, and in the alpha what takes the paint (low) and what is a lamp (high) */
const SKIN = /* glsl */`int K=int(vK.z+.5); int fl=int(floor(vFl)); float seed=fract(vFl); bool sideL=vOb.x>0.0; vec4 t=texture(tV,vec3(vK.xy,uLay)); float un=vC.a,q=(t.a*3.3117-2.3117)*(1.0-un),mk=clamp(-q,0.0,1.0),lamp=clamp(q,0.0,1.0); vec3 c=mix(t.rgb,vC.rgb*vC.rgb*(vC.rgb*.305+.695),un); gR=K==4?.92:.55; gM=0.0; gE=vec3(0.0); gA=1.0; float dustK=1.0;
 if(un<.5&&mk<.5&&t.b>t.r*1.3&&t.b<.06){ gR=.07; dustK=.35; } c=mix(c,vPt*min(t.rgb*1.15,vec3(1.0)),mk); gR=mix(gR,.24,mk);
 if(lamp>.04){ gR=mix(gR,.12,lamp); dustK*=1.0-lamp*.5; bool red=t.r>t.g*3.5; gE=lamp*(red?vec3(1.0,.03,.015)*(fb(fl,2)?5.0:fb(fl,1)?1.1:0.0):t.b>t.r*.5&&fb(fl,1)?vec3(1.0,.93,.78)*(3.0+9.0*uNight):vec3(0.0)); if(fract(uTime*1.5+seed)<.55&&((sideL&&fb(fl,4))||(!sideL&&fb(fl,8)))) gE+=vec3(1.0,.38,.02)*6.0*lamp; }`;
export class Fleet {
  group = new THREE.Group(); models: Record<string, Model> = {}; private packs: Record<string, Pack> = {}; tex!: THREE.DataArrayTexture; /** pictures for the shells that stand in for vehicles at a distance (tools/vehicles/shell.html) */ skin!: THREE.DataArrayTexture; private buckets = new Map<string, VB>(); private live: VB[] = []; private anchor = new THREE.Vector3(); private col = new THREE.Color();
  async load(res = 1024) {
    const packs = await Promise.all(KINDS.map(k => loadPack(ASSET(`veh/${k}.bin`)))); const im = await Promise.all(packs.map(p => createImageBitmap(new Blob([p.img]), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: res, resizeHeight: res, resizeQuality: 'high' }))); im.push(truckArt(res).transferToImageBitmap()); this.tex = arrayFromBitmaps(im, res); const N = res < 1024 ? 256 : 512; this.skin = arrayFromBitmaps(await Promise.all(packs.map(p => createImageBitmap(p.fimg ? new Blob([p.fimg]) : new ImageData(N, N), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: N, resizeHeight: N, resizeQuality: 'high' }))), N);
    KINDS.forEach((k, i) => { const p = packs[i], m = p.meta; this.packs[k] = p; this.models[k] = { id: k, w: m.size[0], h: m.size[1], l: m.size[2], wheels: m.wheels, tris: m.tris }; });
  }
  /** make every kind of material exist (see Game.warm) */
  warm() { for (const k of ['mehran', 'cd70']) for (let l = 0; this.packs[k]['i' + l]; l++) this.bucket(k, l); }
  private bucket(k: string, lod: number): VB {
    const id = k + lod; let b = this.buckets.get(id); if (b) return b; const p = this.packs[k], g = new THREE.InstancedBufferGeometry(), sh = this.buckets.get(k + 'g')?.g, layer = KINDS.indexOf(k);
    if (sh) for (const n of ['position', 'normal', 'uv', 'aC', 'aM']) g.setAttribute(n, sh.getAttribute(n)); else { g.setAttribute('position', new THREE.BufferAttribute(p.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.n, 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(p.u, 2, true)); g.setAttribute('aC', new THREE.BufferAttribute(p.c, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(p.m, 4)); this.buckets.set(k + 'g', { g } as any); }
    g.setIndex(new THREE.BufferAttribute(p['i' + lod], 1)); g.instanceCount = 0; const wh = Array.from({ length: 6 }, (_, i) => new THREE.Vector4(...((this.models[k].wheels[i] ?? [0, 0, 0, 1]) as [number, number, number, number]))); b = new VB(g, this.material(layer, wh, lod, lod >= (p.meta.far ?? 9)), this.depth(wh), lod); this.buckets.set(id, b); this.group.add(b.mesh); return b;
  }
  private material(layer: number, wh: THREE.Vector4[], lod: number, shell: boolean) {
    const near = lod < 1, m = new THREE.MeshStandardMaterial({ roughness: .6, side: lod < 2 ? THREE.DoubleSide : THREE.FrontSide, alphaToCoverage: near });
    return patch(m, { uniforms: { tV: { value: shell ? this.skin : this.tex }, uWh: { value: wh }, uLay: { value: layer }, uArt: { value: KINDS.length } }, vp: VP, v: [[inc('beginnormal_vertex'), 'vec3 vpos=position; vec3 objectNormal=normal; vOb=position; veh(vpos,objectNormal);'], [inc('begin_vertex'), 'vec3 transformed=vpos; vC=aC; vK=vec4(uv,aM.x,aM.z); vPt=iC.rgb; vFl=iC.w;']],
      fp: 'precision highp sampler2DArray; uniform sampler2DArray tV; uniform float uLay,uArt; varying vec4 vC; varying vec4 vK; varying vec3 vPt; varying vec3 vOb; varying float vFl; float gR,gM,gA; vec3 gE; bool fb(int f,int b){ return (f&b)!=0; }',
      f: [[inc('map_fragment'), (shell ? SKIN : /* glsl */`int K=int(vK.z+.5); int fl=int(floor(vFl)); float seed=fract(vFl); bool fr=vOb.z>0.0; vec4 t=texture(tV,vec3(vK.xy,K==9?uArt:uLay)); float un=vC.a; vec3 base=vC.rgb*vC.rgb*(vC.rgb*.305+.695); vec3 c=mix(t.rgb*(vC.rgb),base,un); float mk=vK.w*clamp((1.0-t.a)*2.0,0.0,1.0)*(1.0-un); gR=.55; gM=0.0; gE=vec3(0.0); gA=1.0; float dustK=1.0;
        if(K==0&&un<.5&&t.b>t.r*1.3&&t.b<.06){ gR=.07; dustK=.35; } if(K==1){ c=un>.5?vPt:vPt*min(t.rgb*1.25,vec3(1.0)); gR=.2; gM=.12; } else if(K==2){ c=vec3(.012,.016,.016); gR=.04; dustK=.35; ${near ? 'gA=.502;' : ''} } else if(K==3){ c=mix(t.rgb,max(base,vec3(.45)),un); gR=.22; gM=.95; dustK=.5; } else if(K==4){ c=mix(t.rgb*.55,vec3(.018),un); gR=.92; }
        else if(K==5){ c=mix(t.rgb,vec3(.75,.77,.78),un*.9); gR=.08; dustK=.4; if(fb(fl,1)) gE=vec3(1.0,.93,.78)*(3.0+9.0*uNight); } else if(K==6){ c=mix(t.rgb*vec3(1.0,.5,.5),vec3(.42,.015,.015),un*.9); gR=.15; dustK=.5; gE=vec3(1.0,.03,.015)*(fb(fl,2)?5.0:fb(fl,1)?1.1:0.0); } else if(K==7){ c=mix(t.rgb,vec3(.75,.24,.02),un*.9); gR=.15; } else if(K==8){ c=mix(t.rgb,vec3(.01),un); gR=1.0; } else if(K==9){ c=t.rgb; gR=.42; }
        c=mix(c,vPt*min(t.rgb*1.15,vec3(1.0)),mk); gR=mix(gR,.24,mk); bool sideL=vOb.x>0.0; if((K==7||K==5||K==6)&&fract(uTime*1.5+seed)<.55&&((sideL&&fb(fl,4))||(!sideL&&fb(fl,8)))) gE+=vec3(1.0,.38,.02)*6.0;`) + /* glsl */`
        ${lod < 2 ? `float nz=texture2D(uNoise,vOb.zy*.31+seed*7.0).r*.6+texture2D(uNoise,vOb.xz*.9+vOb.y*.7+seed*3.0).g*.4; float d=seed*(1.0-uWet*.8)*dustK*clamp(smoothstep(1.15,.15,vOb.y)*.75+(nz-.42)*.9+.18,0.0,1.0); if(K==5||K==6) d*=.4; c=mix(c,vec3(.29,.225,.155),d*.72); gR=mix(gR,.88,d); gM*=1.0-d;` : /* the same dust without its pattern, so that nothing changes colour on the way out */ 'float d=seed*(1.0-uWet*.8)*dustK*clamp(smoothstep(1.15,.15,vOb.y)*.75+.25,0.0,1.0); c=mix(c,vec3(.29,.225,.155),d*.72); gR=max(mix(gR,.88,d),.25); gM*=1.0-d;'} gR=mix(gR,gR*.5,uWet*.7); diffuseColor=vec4(c,gA);`],
      [inc('roughnessmap_fragment'), 'float roughnessFactor=gR;'], [inc('metalnessmap_fragment'), 'float metalnessFactor=gM;'], [inc('emissivemap_fragment'), 'totalEmissiveRadiance+=gE;'], [inc('opaque_fragment'), `${near ? 'if(K==2) outgoingLight/=gA;' : ''}\n${inc('opaque_fragment')}`]] }, 'veh' + Math.min(lod, 2) + (shell ? 's' : ''));
  }
  private depth(wh: THREE.Vector4[]) { const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = (s: any) => { s.uniforms.uWh = { value: wh }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VP).replace(inc('begin_vertex'), 'vec3 vpos=position,vn=vec3(0.0,1.0,0.0); veh(vpos,vn); vec3 transformed=vpos;'); }; m.customProgramCacheKey = () => 'vehD'; return m; }
  begin(x: number, z: number) { this.anchor.set(Math.round(x), 0, Math.round(z)); for (const b of this.live) b.n = 0; }
  /** queue one vehicle; paint is an sRGB hex, dirt 0..1, flags from FL */
  put(k: string, lod: number, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, spin: number, steer: number, paint: number, flags: number, dirt: number) { const b = this.bucket(k, lod); if (!b.on) { b.on = true; b.n = 0; this.live.push(b); } const c = this.col.setHex(paint); b.push(x - this.anchor.x, y, z - this.anchor.z, yaw, pitch, roll, spin, steer, c.r, c.g, c.b, flags + Math.min(.99, dirt)); }
  end() { for (const b of this.live) b.flush(this.anchor); }
  stats() { let n = 0, t = 0, d = 0; for (const b of this.live) if (b.n) { n += b.n; d++; t += (b.n * b.mesh.geometry.index!.count) / 3; } return { vehicles: n, tris: Math.round(t), draws: d }; }
}
class VB {
  mesh: THREE.Mesh; n = 0; on = false; private A!: THREE.InstancedInterleavedBuffer; private cap = 0;
  constructor(public g: THREE.InstancedBufferGeometry, m: THREE.Material, d: THREE.Material, lod: number) { this.grow(4); this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.castShadow = lod < 3; this.mesh.receiveShadow = true; this.mesh.customDepthMaterial = d; }
  private grow(c: number) { const a = new THREE.InstancedInterleavedBuffer(new Float32Array(c * 12), 12); if (this.A) (a.array as Float32Array).set(this.A.array); a.setUsage(THREE.DynamicDrawUsage); this.A = a; this.cap = c; delete (this.g as any)._maxInstanceCount; ['iA', 'iB', 'iC'].forEach((n, i) => this.g.setAttribute(n, new THREE.InterleavedBufferAttribute(a, 4, i * 4))); }
  push(...v: number[]) { if (this.n >= this.cap) this.grow(this.cap * 2); (this.A.array as Float32Array).set(v, this.n++ * 12); }
  flush(o: THREE.Vector3) { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.mesh.position.copy(o); this.A.clearUpdateRanges(); this.A.addUpdateRange(0, this.n * 12); this.A.needsUpdate = true; } }
}

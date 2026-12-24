// Street props: chairs, crates, lamp posts, power poles, signals, carts and goods. One instanced draw per prop and detail level.
import * as THREE from 'three';
import { loadPack, type Pack } from '../core/util';
import { ASSET, arrayFromBitmaps } from './textures';
import { inc, patch } from './globals';
export interface PropModel { id: string; R: number; lo: number[]; hi: number[]; tris: number[]; slots: number[]; cut: boolean }
/** vertex kinds, same numbers as tools/props/kit.js: 0 solid 1 cut-out 2 instance colour 3 lamp 4 red 5 amber 6 green 7 spinning 8 swaying 9 swaying cut-out */
const VP = /* glsl */`
attribute vec4 aC; attribute vec4 aM; attribute vec4 iA; attribute vec4 iB; uniform float uR; varying vec4 vC; varying vec4 vK; varying vec2 vU; varying vec3 vTint; varying vec3 vOb; varying vec2 vPS;
void prop(inout vec3 p,inout vec3 n){ int k=int(aM.x*255.0+.5); p*=uR; if(k==7){ float a=uTime*5.6+iB.w*6.28,c=cos(a),s=sin(a); p.xz=vec2(p.x*c+p.z*s,-p.x*s+p.z*c); n.xz=vec2(n.x*c+n.z*s,-n.x*s+n.z*c); } p*=iB.x; float c=cos(iA.w),s=sin(iA.w); p.xz=vec2(p.x*c+p.z*s,-p.x*s+p.z*c); n.xz=vec2(n.x*c+n.z*s,-n.x*s+n.z*c); if(k>=8){ float w=sin(uTime*1.7+iB.w*30.0+p.x*1.3)*.5+sin(uTime*2.9+iB.w*11.0+p.y)*.3; p.xz+=uWind.xz*w*.03*clamp(k==8?p.y*.8:1.0,0.0,1.6); } p+=iA.xyz; }
`, VU = 'uniform float uTime; uniform vec3 uWind;\n';
export class Props {
  group = new THREE.Group(); models: Record<string, PropModel> = {}; private pk!: Pack; tex!: THREE.DataArrayTexture; private buckets = new Map<string, PB>(); private live: PB[] = []; private anchor = new THREE.Vector3();
  async load(res = 512) {
    const p = (this.pk = await loadPack(ASSET('props.bin'))), im = await Promise.all((p.meta.imgs as string[]).map((_, i) => createImageBitmap(new Blob([p['img' + i]]), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: res, resizeHeight: res, resizeQuality: 'high' }))); this.tex = arrayFromBitmaps(im, res);
    for (const m of p.meta.models) { const q = p[m.id + '.m'] as Uint8Array; let cut = false; for (let i = 0; i < q.length; i += 4) if (q[i] === 1 || q[i] === 9) { cut = true; break; } this.models[m.id] = { ...m, cut }; }
  }
  /** make every kind of material exist (see Game.warm) */
  warm() { for (const cut of [true, false]) { const m = Object.keys(this.models).find(k => this.models[k].cut === cut); if (m) for (let l = 0; this.pk[`${m}.i${l}`]; l++) this.bucket(m, l); } }
  private bucket(id: string, lod: number): PB {
    const key = id + lod; let b = this.buckets.get(key); if (b) return b; const p = this.pk, m = this.models[id], g = new THREE.InstancedBufferGeometry(), sh = this.buckets.get(id + 'g')?.g;
    if (sh) for (const n of ['position', 'normal', 'uv', 'aC', 'aM']) g.setAttribute(n, sh.getAttribute(n)); else { g.setAttribute('position', new THREE.BufferAttribute(p[id + '.p'], 4, true)); g.setAttribute('normal', new THREE.BufferAttribute(p[id + '.n'], 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(p[id + '.u'], 2, true)); g.setAttribute('aC', new THREE.BufferAttribute(p[id + '.c'], 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(p[id + '.m'], 4, true)); this.buckets.set(id + 'g', { g } as any); }
    g.setIndex(new THREE.BufferAttribute(p[`${id}.i${lod}`], 1)); g.instanceCount = 0; const u = { uR: { value: m.R }, uSl: { value: new THREE.Vector4(m.slots[0] ?? 0, m.slots[1] ?? 0, m.slots[2] ?? 0, m.slots[3] ?? 0) }, tP: { value: this.tex } }; b = new PB(g, this.material(u, lod, m.cut), this.depth(u, m.cut), lod); this.buckets.set(key, b); this.group.add(b.mesh); return b;
  }
  private material(u: any, lod: number, cut: boolean) {
    const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, alphaToCoverage: cut && lod < 2 });
    return patch(m, { uniforms: u, vp: VU + VP, v: [[inc('beginnormal_vertex'), 'vec3 vpos=position.xyz; vec3 objectNormal=normal.xyz; vOb=vpos*uR; prop(vpos,objectNormal);'], [inc('begin_vertex'), 'vec3 transformed=vpos; vC=aC; vK=vec4(aM.x*255.0,aM.yz,aM.w*255.0); vU=uv; float tq=iB.y; vTint=pow(vec3(floor(tq/65536.0),mod(floor(tq/256.0),256.0),mod(tq,256.0))/255.0,vec3(2.2)); vPS=iB.zw;']],
      fp: 'precision highp sampler2DArray; uniform sampler2DArray tP; uniform vec4 uSl; varying vec4 vC; varying vec4 vK; varying vec2 vU; varying vec3 vTint; varying vec3 vOb; varying vec2 vPS; float gR,gM,gA; vec3 gE;',
      f: [[inc('map_fragment'), /* glsl */`int K=int(vK.x+.5),S=int(vK.w+.5); float un=step(.5,vC.a); vec3 c=pow(vC.rgb,vec3(2.2)); gR=vK.y; gM=vK.z; gA=1.0; gE=vec3(0.0); bool cu=K==1||K==9; if(un<.5){ vec4 t=texture(tP,vec3(vU,uSl[S])); c*=t.rgb; if(cu){ gA=clamp((t.a-.45)/max(fwidth(t.a),.02)+.5,0.0,1.0); ${lod < 2 ? 'if(gA<.04) discard;' : 'if(t.a<.45) discard; gA=1.0;'} } else gR*=mix(.5,1.0,t.a); }
        if(K==2) c*=vTint; if(K==3) gE=mix(vec3(1.0,.86,.66),vec3(.86,.93,1.0),step(.5,vPS.y))*uNight*14.0; if(K>=4&&K<=6){ int on=vPS.x<.5?6:vPS.x<1.5?5:4; if(K==on) gE=(K==4?vec3(1.0,.05,.03):K==5?vec3(1.0,.5,.04):vec3(.05,1.0,.45))*(4.0+4.0*uNight); }
        ${lod < 2 ? 'if(K<3||K>=8){ float nz=texture2D(uNoise,vOb.xz*.7+vOb.y*.45+vPS.y*5.0).r; float d=(1.0-uWet*.7)*clamp((nz-.38)*.8+smoothstep(.5,.0,vOb.y)*.25,0.0,.6); c=mix(c,vec3(.3,.235,.165),d*.55); gR=mix(gR,.92,d*.8); gM*=1.0-d*.8; }' : ''} gR=mix(gR,gR*.55,uWet*.6); diffuseColor=vec4(c,gA);`],
      [inc('roughnessmap_fragment'), 'float roughnessFactor=clamp(gR,.05,1.0);'], [inc('metalnessmap_fragment'), 'float metalnessFactor=gM;'], [inc('emissivemap_fragment'), 'totalEmissiveRadiance+=gE;']] }, 'prop' + Math.min(lod, 2) + (cut ? 'c' : ''));
  }
  private depth(u: any, cut: boolean) { const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = (s: any) => { Object.assign(s.uniforms, u, { uTime: TIME, uWind: WIND }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VU + VP).replace(inc('begin_vertex'), 'vec3 vpos=position.xyz,vn=vec3(0.0,1.0,0.0); prop(vpos,vn); vec3 transformed=vpos; vU=uv; vK=vec4(aM.x*255.0,aM.yz,aM.w*255.0); vC=aC;'); if (cut) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray tP; uniform vec4 uSl; varying vec4 vC; varying vec4 vK; varying vec2 vU;').replace('void main() {', 'void main() { { int K=int(vK.x+.5); if((K==1||K==9)&&vC.a<.5&&texture(tP,vec3(vU,uSl[int(vK.w+.5)])).a<.45) discard; }'); }; m.customProgramCacheKey = () => 'propD' + (cut ? 'c' : ''); return m; }
  begin(x: number, z: number) { this.anchor.set(Math.round(x), 0, Math.round(z)); for (const b of this.live) b.n = 0; }
  /** queue one prop; tint is an sRGB hex, state picks the lit signal lamp */
  put(id: string, lod: number, x: number, y: number, z: number, yaw: number, scale = 1, tint = 0xffffff, state = 0, seed = 0) { const b = this.bucket(id, lod); if (!b.on) { b.on = true; b.n = 0; this.live.push(b); } b.push(x - this.anchor.x, y, z - this.anchor.z, yaw, scale, tint, state, seed); }
  end() { for (const b of this.live) b.flush(this.anchor); }
  stats() { let n = 0, t = 0, d = 0; for (const b of this.live) if (b.n) { n += b.n; d++; t += (b.n * b.g.index!.count) / 3; } return { props: n, tris: Math.round(t), draws: d }; }
}
import { U } from './globals';
const TIME = U.uTime, WIND = U.uWind;
class PB {
  mesh: THREE.Mesh; n = 0; on = false; private A!: THREE.InstancedInterleavedBuffer; private cap = 0;
  constructor(public g: THREE.InstancedBufferGeometry, m: THREE.Material, d: THREE.Material, lod: number) { this.grow(8); this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.castShadow = lod < 2; this.mesh.receiveShadow = true; this.mesh.customDepthMaterial = d; }
  private grow(c: number) { const a = new THREE.InstancedInterleavedBuffer(new Float32Array(c * 8), 8); if (this.A) (a.array as Float32Array).set(this.A.array); a.setUsage(THREE.DynamicDrawUsage); this.A = a; this.cap = c; delete (this.g as any)._maxInstanceCount; this.g.setAttribute('iA', new THREE.InterleavedBufferAttribute(a, 4, 0)); this.g.setAttribute('iB', new THREE.InterleavedBufferAttribute(a, 4, 4)); }
  push(a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) { if (this.n >= this.cap) this.grow(this.cap * 2); const A = this.A.array as Float32Array, o = this.n++ * 8; A[o] = a; A[o + 1] = b; A[o + 2] = c; A[o + 3] = d; A[o + 4] = e; A[o + 5] = f; A[o + 6] = g; A[o + 7] = h; }
  flush(o: THREE.Vector3) { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.mesh.position.copy(o); this.A.clearUpdateRanges(); this.A.addUpdateRange(0, this.n * 8); this.A.needsUpdate = true; } }
}

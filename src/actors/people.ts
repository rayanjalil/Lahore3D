// People: outfits assembled from parts, one skeleton, GPU-skinned instances shared by the player and the crowd.
import * as THREE from 'three';
import { loadPack, clamp, type Pack } from '../core/util';
import { ASSET, arrayFromBitmaps } from '../render/textures';
import { inc, patch } from '../render/globals';
import { get } from '../core/net';
import { tailor } from './tailor';

export const NB = 31, TW = NB * 3, DYN = 96; // bones, texels per row, rows reserved for characters posed on the CPU
export const B = { pelvis: 0, spine1: 1, spine2: 2, spine3: 3, neck: 4, head: 5, jaw: 6, clavL: 7, armL: 8, foreL: 9, handL: 10, clavR: 15, armR: 16, foreR: 17, handR: 18, thighL: 23, calfL: 24, footL: 25, toeL: 26, thighR: 27, calfR: 28, footR: 29, toeR: 30 } as const;
export type BodyId = 'm' | 'mh' | 'mo' | 'f' | 'fh' | 'boy' | 'girl';
export interface Look { id: string; body: BodyId; parts: string[]; skin?: string }
export const enum Slot { None, Top, Bottom, Extra, Skin, Hair, PTop, PExtra, Eye }
const LAYERS = ['skin_m1', 'skin_m2', 'skin_m3', 'skin_mo', 'skin_f1', 'skin_f2', 'skin_fo', 'hair_a', 'hair_b', 'cloth_a', 'cloth_b', 'cloth_c', 'fab_plain', 'fab_buti', 'fab_floral', 'fab_ajrak', 'trims', /* style.py */ 'hair_c', 'hair_d', 'hair_e', 'hair_f', 'skin_m4', 'skin_m5', 'skin_f3', 'skin_f4'];
/** clips the instanced crowd may play; everything else is available to CPU-posed characters */
const CROWD = 'idle-a idle-subtle idle-foldarms idle-listening idle-talking idle-talkingphone idle-rail walk walk-female walk-formal walk-relaxed walk-carry walk-happy texting-walk jog run-female sitting-idle sitting-talking sit-ground-idle sit-eat wheel rickshaw bike pillion photo selfie scroll carry-idle vendor-call clapping cheer-two-arms greeting yes interact pray two-handed-horizontal-swing overhandthrow hammering fixing-kneeling mount-idle dance-simple head-nod cheer-one-arms'.split(' ');
export interface ClipInfo { o: number; n: number; loop: boolean; speed: number; dur: number }
export interface Body { J: Float32Array; hip: number; foot: number; height: number; parts: Record<string, { lo: number[]; sc: number; tris: number[] }> }

const VERT = /* glsl */`
attribute vec4 aBi; attribute vec4 aBw; attribute vec2 aLS; attribute vec4 iA; attribute vec4 iB; attribute uvec4 iC;
uniform highp sampler2D tBones; uniform highp sampler2D tDyn; varying vec3 vUL; varying vec3 vT1; varying vec3 vT2; varying float vS;
vec4 bt(int x,int r){ return r<${DYN}?texelFetch(tDyn,ivec2(x,r),0):texelFetch(tBones,ivec2(x+${TW}*((r-${DYN})>>12),(r-${DYN})&4095),0); }
vec3 rgb8(uint c){ vec3 v=vec3(float((c>>16)&255u),float((c>>8)&255u),float(c&255u))/255.0; return v*v*(v*.305306+.682171)+v*.012523; }
void skinM(out vec4 a,out vec4 b,out vec4 c){ a=b=c=vec4(0.0); int r0=int(iB.x+.5),r1=int(iB.y+.5); float f=iB.z;
 for(int k=0;k<INFL;k++){ float w=aBw[k]; if(w<=0.0) continue; int x=int(aBi[k]+.5)*3; vec4 p=bt(x,r0),q=bt(x+1,r0),s=bt(x+2,r0);
#if INFL>1
  if(f>.004){ p=mix(p,bt(x,r1),f); q=mix(q,bt(x+1,r1),f); s=mix(s,bt(x+2,r1),f); }
#endif
  a+=p*w; b+=q*w; c+=s*w; }
#if INFL<4
 float tw=0.0; for(int k=0;k<INFL;k++) tw+=aBw[k]; a/=tw; b/=tw; c/=tw;
#endif
}
`;
const POSE = /* glsl */`vec4 ma,mb,mc; skinM(ma,mb,mc); float cy=cos(iA.w),sy=sin(iA.w);`;
const PLACE = /* glsl */`vec4 lp=vec4(position,1.0); vec3 sp=vec3(dot(ma,lp),dot(mb,lp),dot(mc,lp))*mod(iB.w,4.0); vec3 transformed=vec3(sp.x*cy+sp.z*sy,sp.y,-sp.x*sy+sp.z*cy)+iA.xyz;`;

export class People {
  bodies = {} as Record<BodyId, Body>; clips: Record<string, ClipInfo> = {}; tex!: THREE.DataArrayTexture; group = new THREE.Group();
  private pack!: Pack; private an!: Pack; private bones!: THREE.DataTexture; private dyn!: THREE.DataTexture; dynData = new Float32Array(TW * 4 * DYN); private rows = new Map<string, number>(); private mats: THREE.Material[] = []; private depth: THREE.Material[] = []; private buckets = new Map<string, Bucket>(); private live: Bucket[] = []; private anchor = new THREE.Vector3(); fps = 30;
  async load(res = 1024) {
    const [p, st, a, imgs] = await Promise.all([loadPack(ASSET('people/people.bin')), loadPack(ASSET('people/style.bin')), loadPack(ASSET('people/anim.bin')), Promise.all(LAYERS.map(async l => createImageBitmap(await (await get(ASSET(`people/${l}.webp`))).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: res, resizeHeight: res, resizeQuality: 'high' })))]); { const { meta, ...more } = st; Object.assign(p, more); for (const b in meta.bodies) Object.assign(p.meta.bodies[b].parts, meta.bodies[b].parts); } tailor(p); this.pack = p; this.an = a; this.fps = a.meta.fps;
    // decode through WebGL so colour under transparent hair survives
    this.tex = arrayFromBitmaps(imgs, res); for (const [k, v] of Object.entries(a.meta.clips as Record<string, number[]>)) this.clips[k] = { o: v[0], n: v[1], loop: !!v[2], speed: v[3], dur: (v[1] - 1) / this.fps };
    for (const [k, v] of Object.entries(p.meta.bodies as Record<string, any>)) { const J = new Float32Array(v.J), foot = v.foot; for (let i = 0; i < NB; i++) J[i * 3 + 1] -= foot; this.bodies[k as BodyId] = { J, hip: J[1], foot, height: 0, parts: v.parts }; let top = 0; for (const q of Object.keys(v.parts)) if (q.startsWith('head')) { const m = v.parts[q], P = p[`${k}.${q}.p`] as Uint16Array; for (let i = 1; i < P.length; i += 3) top = Math.max(top, P[i] * m.sc + m.lo[1]); } this.bodies[k as BodyId].height = top - foot; }
    this.bake(); for (let l = 0; l < 4; l++) { this.mats.push(this.material(l)); this.depth.push(this.depthMaterial(l)); }
  }
  /** every crowd clip for every body, as ready-made bone matrices */
  private bake() {
    let n = 0; const ids = Object.keys(this.bodies) as BodyId[]; for (const c of CROWD) if (this.clips[c]) n += ids.length * (Math.ceil(this.clips[c].n / 2) + 1); const d = new Float32Array(n * TW * 4), q = new Float32Array(NB * 4), pos = new Float32Array(3); let r = 0;
    for (const b of ids) for (const c of CROWD) { const k = this.clips[c]; if (!k) { console.warn('people: missing clip', c); continue; } this.rows.set(b + c, r + DYN); const m = Math.ceil(k.n / 2) + 1; for (let i = 0; i < m; i++) { this.sample(k, Math.min(i * 2, k.n - 1) / this.fps, q, pos); this.matrices(this.bodies[b], q, pos, d, r++ * TW * 4); } }
    // folded into columns of 4096 rows: some browsers and older graphics chips take no picture taller than 8192
    const cols = Math.ceil(r / 4096), W = TW * cols, H = Math.min(r, 4096), F = cols > 1 ? new Float32Array(W * H * 4) : d; if (cols > 1) for (let j = 0; j < r; j++) F.set(d.subarray(j * TW * 4, (j + 1) * TW * 4), ((j & 4095) * W + (j >> 12) * TW) * 4);
    const t = (this.bones = new THREE.DataTexture(F, W, H, THREE.RGBAFormat, THREE.FloatType)); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; const y = (this.dyn = new THREE.DataTexture(this.dynData, TW, DYN, THREE.RGBAFormat, THREE.FloatType)); y.minFilter = y.magFilter = THREE.NearestFilter; y.needsUpdate = true;
  }
  /** local rotations and pelvis position (in hip heights) of a clip at time t */
  sample(c: ClipInfo, t: number, q: Float32Array, p: Float32Array) {
    let f = t * this.fps; if (c.loop) { f %= c.n - 1; if (f < 0) f += c.n - 1; } else f = clamp(f, 0, c.n - 1); const i = Math.floor(f), j = Math.min(i + 1, c.n - 1), w = f - i, Q = this.an.q as Int16Array, P = this.an.p as Float32Array, a = (c.o + i) * NB * 4, b = (c.o + j) * NB * 4;
    for (let k = 0; k < NB * 4; k += 4) { const x0 = Q[a + k], y0 = Q[a + k + 1], z0 = Q[a + k + 2], w0 = Q[a + k + 3]; let x1 = Q[b + k], y1 = Q[b + k + 1], z1 = Q[b + k + 2], w1 = Q[b + k + 3]; const s = x0 * x1 + y0 * y1 + z0 * z1 + w0 * w1 < 0 ? -w : w, u = 1 - w; const x = x0 * u + x1 * s, y = y0 * u + y1 * s, z = z0 * u + z1 * s, v = w0 * u + w1 * s, l = 1 / Math.sqrt(x * x + y * y + z * z + v * v); q[k] = x * l; q[k + 1] = y * l; q[k + 2] = z * l; q[k + 3] = v * l; }
    for (let k = 0; k < 3; k++) p[k] = P[(c.o + i) * 3 + k] * (1 - w) + P[(c.o + j) * 3 + k] * w;
  }
  /** forward kinematics into 3x4 skinning matrices; optional world joints for attachments */
  matrices(b: Body, q: Float32Array, p: Float32Array, out: Float32Array, o: number, joints?: Float32Array, rot?: Float32Array) {
    const J = b.J, G = rot ?? TMPG, X = joints ?? TMPX, par = this.an.meta.parent as number[];
    for (let i = 0; i < NB; i++) {
      const k = i * 4, l = i * 3, pa = par[i]; let x = q[k], y = q[k + 1], z = q[k + 2], w = q[k + 3];
      if (pa < 0) { X[0] = p[0] * b.hip; X[1] = p[1] * b.hip; X[2] = p[2] * b.hip; } else { const a = pa * 4, ax = G[a], ay = G[a + 1], az = G[a + 2], aw = G[a + 3], X0 = aw * x + ax * w + ay * z - az * y, Y0 = aw * y - ax * z + ay * w + az * x, Z0 = aw * z + ax * y - ay * x + az * w, W0 = aw * w - ax * x - ay * y - az * z; x = X0; y = Y0; z = Z0; w = W0; const c = pa * 3, dx = J[l] - J[c], dy = J[l + 1] - J[c + 1], dz = J[l + 2] - J[c + 2], tx = 2 * (ay * dz - az * dy), ty = 2 * (az * dx - ax * dz), tz = 2 * (ax * dy - ay * dx); X[l] = X[c] + dx + aw * tx + ay * tz - az * ty; X[l + 1] = X[c + 1] + dy + aw * ty + az * tx - ax * tz; X[l + 2] = X[c + 2] + dz + aw * tz + ax * ty - ay * tx; }
      G[k] = x; G[k + 1] = y; G[k + 2] = z; G[k + 3] = w; const m0 = 1 - 2 * (y * y + z * z), m1 = 2 * (x * y - z * w), m2 = 2 * (x * z + y * w), m3 = 2 * (x * y + z * w), m4 = 1 - 2 * (x * x + z * z), m5 = 2 * (y * z - x * w), m6 = 2 * (x * z - y * w), m7 = 2 * (y * z + x * w), m8 = 1 - 2 * (x * x + y * y), jx = J[l], jy = J[l + 1] + b.foot, jz = J[l + 2], h = o + i * 12;
      out[h] = m0; out[h + 1] = m1; out[h + 2] = m2; out[h + 3] = X[l] - m0 * jx - m1 * jy - m2 * jz; out[h + 4] = m3; out[h + 5] = m4; out[h + 6] = m5; out[h + 7] = X[l + 1] - m3 * jx - m4 * jy - m5 * jz; out[h + 8] = m6; out[h + 9] = m7; out[h + 10] = m8; out[h + 11] = X[l + 2] - m6 * jx - m7 * jy - m8 * jz;
    }
  }
  /** texture row for a crowd clip at time t: fills [rowA,rowB,blend] */
  frame(body: BodyId, clip: string, t: number, out: Float32Array | number[]) { const c = this.clips[clip], r = this.rows.get(body + clip); if (r === undefined || !c) { out[0] = out[1] = DYN; out[2] = 0; return; } let f = t * this.fps * .5; const m = (c.n - 1) / 2; if (c.loop) { f %= m; if (f < 0) f += m; } else f = clamp(f, 0, m); const i = Math.floor(f); out[0] = r + i; out[1] = r + i + 1; out[2] = f - i; }
  // ---------------------------------------------------------------- geometry
  geometry(L: Look, lod: number): THREE.InstancedBufferGeometry {
    const bd = this.bodies[L.body], P = this.pack; let nv = 0, ni = 0; const items: { k: string; m: any; ix: Uint16Array | Uint32Array; map: Int32Array; n: number }[] = [];
    for (const name of L.parts) { const m = bd.parts[name]; if (!m) { console.warn('people: no part', L.body, name); continue; } const k = `${L.body}.${name}`, ix = P[`${k}.${lod}`], c = P[k + '.p'].length / 3, map = new Int32Array(c).fill(-1); let n = 0; for (let i = 0; i < ix.length; i++) if (map[ix[i]] < 0) map[ix[i]] = n++; items.push({ k, m, ix, map, n }); nv += n; ni += ix.length; }
    const p = new Float32Array(nv * 3), nr = new Int8Array(nv * 4), uv = new Float32Array(nv * 2), bi = new Uint8Array(nv * 4), bw = new Uint8Array(nv * 4), ls = new Uint8Array(nv * 2), id = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni); let o = 0, q = 0; const skin = LAYERS.indexOf(L.skin ?? 'skin_m1');
    for (const it of items) {
      const A = P[it.k + '.p'] as Uint16Array, N = P[it.k + '.n'] as Int8Array, U = P[it.k + '.u'] as Float32Array, W = P[it.k + '.w'] as Uint8Array, Bo = P[it.k + '.b'] as Uint8Array, S = P[it.k + '.l'] as Uint8Array, { lo, sc } = it.m;
      it.map.forEach((v, i) => { if (v < 0) return; const d = o + v; p[d * 3] = A[i * 3] * sc + lo[0]; p[d * 3 + 1] = A[i * 3 + 1] * sc + lo[1]; p[d * 3 + 2] = A[i * 3 + 2] * sc + lo[2]; nr[d * 4] = N[i * 3]; nr[d * 4 + 1] = N[i * 3 + 1]; nr[d * 4 + 2] = N[i * 3 + 2]; uv[d * 2] = U[i * 2]; uv[d * 2 + 1] = U[i * 2 + 1]; for (let j = 0; j < 4; j++) { bi[d * 4 + j] = Bo[i * 4 + j]; bw[d * 4 + j] = W[i * 4 + j]; } ls[d * 2] = L.skin && S[i * 2] <= 6 && !it.k.includes('.head') ? skin : S[i * 2]; ls[d * 2 + 1] = S[i * 2 + 1]; }); for (let i = 0; i < it.ix.length; i++) id[q++] = o + it.map[it.ix[i]]; o += it.n;
    }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nr, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aBi', new THREE.BufferAttribute(bi, 4)); g.setAttribute('aBw', new THREE.BufferAttribute(bw, 4, true)); g.setAttribute('aLS', new THREE.BufferAttribute(ls, 2)); g.setIndex(new THREE.BufferAttribute(id, 1)); g.instanceCount = 0; return g;
  }
  private material(lod: number) {
    const m = new THREE.MeshStandardMaterial({ roughness: .85, alphaToCoverage: lod < 2, side: THREE.DoubleSide }); m.defines = { ...(m.defines ?? {}), INFL: lod < 2 ? 4 : lod === 2 ? 2 : 1 };
    return patch(m, { uniforms: { tBones: { value: this.bones }, tDyn: { value: this.dyn }, tP: { value: this.tex } }, vp: VERT, v: [[inc('beginnormal_vertex'), `${POSE} vec3 n0=vec3(dot(ma.xyz,normal.xyz),dot(mb.xyz,normal.xyz),dot(mc.xyz,normal.xyz)); vec3 objectNormal=vec3(n0.x*cy+n0.z*sy,n0.y,-n0.x*sy+n0.z*cy);`], [inc('begin_vertex'), `${PLACE} vUL=vec3(uv,aLS.x); vS=aLS.y+floor(iB.w*.25)*.026667; int sl=int(aLS.y+.5); vT1=sl==1||sl==6||sl==9?rgb8(iC.x):sl==2?rgb8(iC.y):sl==3||sl==7?rgb8(iC.z):sl==4?mix(vec3(.62,.56,.52),vec3(1.22,1.2,1.18),float(iC.x>>24)/255.0):sl==5||sl==11?rgb8(iC.w):vec3(1.0); vT2=sl==6||sl==7?rgb8(iC.w):vec3(0.0); if(sl==5||sl==6||sl==7) vT2=vec3(float((iC.y>>24)&255u),float((iC.z>>24)&255u),float((iC.w>>24)&255u))/255.0;`]],
      fp: `precision highp sampler2DArray; uniform sampler2DArray tP; varying vec3 vUL; varying vec3 vT1; varying vec3 vT2; varying float vS; float pRough; float pSkin; float cH(vec2 u){ return texture(tP,vec3(u,vUL.z)).r; }`,
      f: [[inc('map_fragment'), `int sl=int(vS+.5); { float veil=(vS-float(sl))*2.5; if(veil>.03&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))<veil) discard; } vec4 t=texture(tP,vec3(vUL.xy,floor(vUL.z+.5))); float al=1.0; pRough=.9; pSkin=0.0; vec3 c=t.rgb;
        if(sl==4){ c=t.rgb*vT1; pRough=.52; pSkin=1.0; } else if(sl==5){ al=t.a; c=vT1*(.22+t.r*1.15); pRough=.66; } else if(sl==6||sl==7){ vec3 p2=vT2*vT2; c=mix(vT1,p2,smoothstep(.25,.75,t.g)); c=mix(c,vT1.brg*.6+p2*.45,smoothstep(.25,.75,t.b)); c*=t.r*1.62; } else if(sl==1||sl==2||sl==3||sl==11){ c=vT1*t.r*1.62; } else if(sl==9){ c=vT1*t.r*1.45+.004; pRough=.3+.22*t.r; } else if(sl==10){ c=vec3(.011,.012,.015); pRough=.05; } else if(sl==12){ c=vec3(.72,.72,.70)*(.82+.3*t.r); pRough=.5; } else if(sl==13){ c=vec3(.44,.018,.026)*(.8+.4*t.r); pRough=.42; } else if(sl==8){ pRough=.08; } else { al=t.a; pRough=.7; }
        ${lod < 2 ? 'float fw=max(fwidth(al),1e-3); if(al<.12) discard; diffuseColor.a=clamp((al-.42)/fw*.5+.5,0.0,1.0);' : 'if(al<.4) discard;'} if(sl!=8&&sl!=4){ float mx=max(c.r,max(c.g,c.b)); c*=mx>.42?(.42+(1.0-exp(-(mx-.42)*1.5))*.34)/mx:1.0; } diffuseColor.rgb=c;`], [inc('roughnessmap_fragment'), `float roughnessFactor=mix(pRough,pRough*.6,uWet*(1.0-pSkin)*.6);`],
        [inc('normal_fragment_begin'), `float faceDirection=gl_FrontFacing?1.0:-1.0; vec3 normal=normalize(vNormal); if(int(vS+.5)!=5) normal*=faceDirection; vec3 nonPerturbedNormal=normal;${lod < 2 ? `
        if(pSkin<.5&&int(vS+.5)!=8){ vec2 u=vUL.xy; float h0=t.r; vec2 dH=vec2(cH(u+dFdx(u)),cH(u+dFdy(u)))-h0; float am=(int(vS+.5)==5?.004:.010)*(1.0-smoothstep(6.0,16.0,length(vWP))); vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal),r2=cross(normal,sx); float dt=dot(sx,r1); vec3 gr=sign(dt)*(dH.x*r1+dH.y*r2)*am; normal=normalize(abs(dt)*normal-gr); }` : ''}`],
        [inc('lights_fragment_end'), `${inc('lights_fragment_end')}\n if(pSkin>.5){ float nl=dot(normal,directionalLights[0].direction); reflectedLight.directDiffuse+=directLight.color*diffuseColor.rgb*vec3(.55,.16,.09)*max(0.0,clamp((nl+.4)/1.4,0.0,1.0)-max(nl,0.0))*.5; }`]] }, 'people' + lod);
  }
  private depthMaterial(lod: number) { const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.defines = { INFL: lod < 1 ? 4 : lod < 3 ? 2 : 1 } as any; m.onBeforeCompile = (s: any) => { Object.assign(s.uniforms, { tBones: { value: this.bones }, tDyn: { value: this.dyn } }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT).replace(inc('begin_vertex'), `${POSE} ${PLACE}`); }; m.customProgramCacheKey = () => 'peopleD' + lod; return m; }
  // ---------------------------------------------------------------- instances
  /** make every kind of material exist (see Game.warm) */
  warm(L: Look) { for (let l = 0; l < 4; l++) this.bucket(L, l); }
  bucket(L: Look, lod: number): Bucket { const k = L.id + lod; let b = this.buckets.get(k); if (!b) { b = new Bucket(this.geometry(L, lod), this.mats[lod], this.depth[lod], lod); this.buckets.set(k, b); this.group.add(b.mesh); } return b; }
  drop(L: Look) { for (let l = 0; l < 4; l++) { const b = this.buckets.get(L.id + l); if (b) { this.group.remove(b.mesh); b.mesh.geometry.dispose(); this.buckets.delete(L.id + l); this.live = this.live.filter(q => q !== b); } } }
  begin(x: number, z: number) { this.anchor.set(Math.round(x), 0, Math.round(z)); for (const b of this.live) b.n = 0; }
  /** queue one person for this frame; `scale` may carry a dissolve, see `veiled` */
  put(L: Look, lod: number, x: number, y: number, z: number, yaw: number, r0: number, r1: number, w: number, scale: number, dye: Uint32Array | number[]) { const b = this.bucket(L, lod); if (!b.on) { b.on = true; b.n = 0; this.live.push(b); } b.push(x - this.anchor.x, y, z - this.anchor.z, yaw, r0, r1, w, scale, dye); }
  end() { this.dyn.needsUpdate = true; for (const b of this.live) b.flush(this.anchor); }
  stats() { let n = 0, t = 0; for (const b of this.live) if (b.n) { n += b.n; t += (b.n * b.mesh.geometry.index!.count) / 3; } return { people: n, tris: Math.round(t), draws: this.live.filter(b => b.n).length }; }
}
class Bucket {
  mesh: THREE.Mesh; n = 0; on = false; private A!: THREE.InstancedInterleavedBuffer; private C!: THREE.InstancedBufferAttribute; private cap = 0; private g: THREE.InstancedBufferGeometry;
  constructor(g: THREE.InstancedBufferGeometry, m: THREE.Material, d: THREE.Material, public lod: number) { this.g = g; this.grow(4); this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.castShadow = lod < 3; this.mesh.receiveShadow = true; this.mesh.customDepthMaterial = d; }
  private grow(c: number) { const a = new THREE.InstancedInterleavedBuffer(new Float32Array(c * 8), 8), C = new THREE.InstancedBufferAttribute(new Uint32Array(c * 4), 4); if (this.A) { (a.array as Float32Array).set(this.A.array); (C.array as Uint32Array).set(this.C.array); } a.setUsage(THREE.DynamicDrawUsage); C.setUsage(THREE.DynamicDrawUsage); (C as any).gpuType = THREE.IntType; this.A = a; this.C = C; this.cap = c; delete (this.g as any)._maxInstanceCount; this.g.setAttribute('iA', new THREE.InterleavedBufferAttribute(a, 4, 0)); this.g.setAttribute('iB', new THREE.InterleavedBufferAttribute(a, 4, 4)); this.g.setAttribute('iC', C); }
  push(x: number, y: number, z: number, yaw: number, r0: number, r1: number, w: number, s: number, d: Uint32Array | number[]) { if (this.n >= this.cap) this.grow(this.cap * 2); const a = this.A.array as Float32Array, i = this.n * 8; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = yaw; a[i + 4] = r0; a[i + 5] = r1; a[i + 6] = w; a[i + 7] = s; (this.C.array as Uint32Array).set(d, this.n * 4); this.n++; }
  flush(o: THREE.Vector3) { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.mesh.position.copy(o); this.A.clearUpdateRanges(); this.A.addUpdateRange(0, this.n * 8); this.A.needsUpdate = true; this.C.clearUpdateRanges(); this.C.addUpdateRange(0, this.n * 4); this.C.needsUpdate = true; } }
}
/** a person's scale with a dissolve packed in: 0 = solid, 1 = invisible (the shadow stays) */
export const veiled = (scale: number, v: number) => scale + 4 * Math.round(clamp(v, 0, 1) * 15);
const TMPG = new Float32Array(NB * 4), TMPX = new Float32Array(NB * 3);

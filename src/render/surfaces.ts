// Ground, road, distant city, water and cable materials.
import * as THREE from 'three';
import { inc, NOISE_GLSL, patch, U } from './globals';
import type { Tex } from './textures';
import { BOUNDS } from '../world/geo';
const RND = `float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}`;

export function roadMaterial(t: Tex, far = false) {
  const m = new THREE.MeshStandardMaterial({ side: THREE.FrontSide });
  patch(m, {
    uniforms: { gA: { value: t.ga }, gN2: { value: t.gn } },
    vp: `attribute vec2 aUv; attribute vec2 aE; attribute vec4 aM; ${far ? 'attribute vec4 aT;' : ''} varying vec2 vT; varying vec2 vE; flat varying vec4 fM;`,
    v: [[inc('begin_vertex'), `#include <begin_vertex>\n vT=aUv; vE=aE; fM=aM; ${far ? 'if(aT.y>.5) transformed=vec3(0.0);' : ''}`]],
    fp: `precision highp sampler2DArray; uniform sampler2DArray gA,gN2; varying vec2 vT; varying vec2 vE; flat varying vec4 fM; vec3 gN; float gR,gPud=0.0; ${NOISE_GLSL}
float bandv(float x,float c,float w,float p){return smoothstep(w*.5+p,w*.5-p*.3,abs(x-c))*clamp(w/(p*1.4+1e-4),0.0,1.0);}`,
    f: [[inc('map_fragment'), /* glsl */`
float hw=fM.x/10.0; int cl=int(fM.y+.5),fl=int(fM.z+.5); float lanes=fM.w; vec3 wp=wPos; float x=vT.x,y=vT.y; vec2 fw=fwidth(vT); float px=max(fw.x,1e-4),py=max(fw.y,1e-4); bool ow=(fl&2)!=0,junc=vE.x>98.0&&vE.x<100.0; vec2 q=wp.xz; vec4 n1=texture2D(uNoise,q*.013),n2=texture2D(uNoise,q*.11),n3=texture2D(uNoise,q*.0031);
int L=cl<=3||cl==12?0:cl<=5?1:cl==6?(n3.r>.5?9:(n3.g>.5?7:8)):cl==7?7:cl==8||cl==9||cl==10?(n3.g>.45?9:8):2; float sc=L>=8?.42:.26; vec3 al=texture(gA,vec3(q*sc,float(L))).rgb; vec4 nn=texture(gN2,vec3(q*sc,float(L))); gN=vec3(nn.xy*2.0-1.0,0.0); gN.z=1.0; gR=nn.z;
if(L==0) al=mix(al*.34,vec3(.075,.073,.07),.45)*(.85+.35*n1.r); else if(L==1) al=mix(al*.62,vec3(.13,.122,.11),.35)*(.8+.45*n1.g); else if(L==2) al*=.8; else al*=1.15; float edge=hw-abs(x);
if(cl<=5){ // repairs, tar seams, wheel polish
  vec2 cell=floor(vec2(x*.38+37.0,y*.13)); float h=h3(int(cell.x),int(cell.y),cl+3); vec2 cf=fract(vec2(x*.38+37.0,y*.13)); float pm=step(.1,cf.x)*step(cf.x,.86)*step(.12,cf.y)*step(cf.y,.8); if(h>.9&&!junc) al=mix(al,vec3(.045,.044,.043),pm*.75); al*=1.0-.28*smoothstep(.62,.78,n2.b)*smoothstep(.4,.7,n1.b);
  float ln=lanes>0.5?2.0*hw/lanes:hw; float lx=mod(x+hw,ln)-ln*.5; al*=1.0-.13*smoothstep(.55,.0,abs(abs(lx)-.78))*step(1.0,lanes); al*=1.0-.12*smoothstep(.5,.0,abs(lx));
}
float mk=0.0; vec3 mc=vec3(.62,.61,.57); float wear=.35+.65*smoothstep(.22,.62,n2.r+.25*n1.g);
if(cl<=4&&lanes>.5&&!junc){
  float dA=vE.x,dB=vE.y; bool A=dA<300.0,B=dB<300.0; float ends=1.0; if(cl<=3){ float z=0.0; for(int k=0;k<2;k++){ float d=k==0?dA:dB; bool on=k==0?A:B; if(!on) continue; float st=abs(fract((x+hw)/1.0)-.5); z=max(z,smoothstep(.27,.24,st)*step(.9,d)*step(d,3.9)*step(.25,edge)); bool stop=(k==1)||!ow; if(stop&&(ow||(k==1?x<0.0:x>0.0))) z=max(z,bandv(d,5.0,.42,py)*step(.2,edge)); if(d<6.2) ends=0.0; } mk=max(mk,z); }
  float dash=smoothstep(.0,.05,.5-abs(fract(y/8.0)-.5)-.31); if(py>2.0) dash=.38; float ln=2.0*hw/lanes; if(ow){ float s=mod(x+hw+ln*.5,ln)-ln*.5; if(edge>ln*.5) mk=max(mk,bandv(s,0.0,.13,px)*dash*ends); float e1=bandv(x,-hw+.38,.13,px)*ends; mk=max(mk,e1*.8); float e2=bandv(x,hw-.32,.15,px)*ends; if(e2>mk){mk=e2;mc=vec3(.62,.42,.07);} }
  else { float e=max(bandv(x,-hw+.35,.12,px),bandv(x,hw-.35,.12,px))*ends*step(float(cl),3.0); mk=max(mk,e*.7); if(cl<=2){ float c=max(bandv(x,-.14,.11,px),bandv(x,.14,.11,px))*ends; if(c>mk){mk=c;mc=vec3(.62,.42,.07);} } else mk=max(mk,bandv(x,0.0,.13,px)*dash*ends); if(lanes>3.5){ float s=mod(x+hw+ln*.5,ln)-ln*.5; if(edge>ln*.5&&abs(x)>1.0) mk=max(mk,bandv(s,0.0,.12,px)*dash*ends); } }
}
al=mix(al,mc,mk*wear*.86); gR=mix(gR,.55,mk*.6);
float dust=(cl<=3?.35:.6)*smoothstep(cl<=4?.9:1.3,0.0,edge+n2.g*.7-.35)+.16*smoothstep(.5,.85,n1.a*.4+n1.g*.6); if(junc) dust=.14*smoothstep(.4,.8,n1.g); if(cl<=9) al=mix(al,vec3(.29,.235,.17)*(.75+.5*n2.r),dust*(1.0-mk*.6)*(1.0-uWet*.7));
if(uWet>.01){ float pud=smoothstep(.57,.66,n1.r*.6+n2.g*.25+n3.b*.25)*uWet; gPud=pud; al*=(1.0-.45*uWet)*(1.0-.5*pud); gR=mix(gR*mix(1.0,.42,uWet),.03,pud); gN=mix(gN,vec3(0.0,0.0,1.0),max(pud,uWet*.35)); if(uRain>.05&&pud>.1){ vec2 rq=q*3.0; vec2 c=floor(rq); vec2 f=fract(rq)-.5; float rr=h3(int(c.x)+9000,int(c.y)+9000,1),tt=fract(uTime*1.3+rr); float w=sin((length(f)-tt*.5)*38.0)*smoothstep(.12,.0,abs(length(f)-tt*.5))*(1.0-tt); gN.xy+=normalize(f+1e-4)*w*.35*uRain; } }
diffuseColor.rgb=al;`],
    [inc('roughnessmap_fragment'), 'float roughnessFactor=clamp(gR,.03,1.0);'], [inc('lights_fragment_end'), `#include <lights_fragment_end>\nreflectedLight.indirectSpecular*=1.0-.62*gPud;`],
    [inc('normal_fragment_maps'), `{ vec3 g=normalize(gN); vec3 wn=normalize(vec3(g.x*.8,g.z,g.y*.8)); normal=normalize(mat3(viewMatrix)*normalize(wn+(transpose(mat3(viewMatrix))*normal-vec3(0.0,1.0,0.0)))); }`], ...(far ? [[inc('emissivemap_fragment'), /* glsl */`
if(uNight>.02){ float W=fM.x/10.0; int C=int(fM.y+.5),G=int(fM.z+.5); if(C<=5){ float p=max(fwidth(vT.x),fwidth(vT.y)),s=max(.5,p*.75),cy=(fract(vT.y/34.0)-.5)*34.0,ex=W-abs(vT.x); vec3 lc=h3(int(floor(wPos.x/700.0))+40,int(floor(wPos.z/700.0))+40,3)<.6?vec3(.8,.9,1.0):vec3(1.0,.7,.36); float on=C<=4?1.0:.3;
  vec3 e=lc*on*(diffuseColor.rgb*.42*(.35+.65*exp(-cy*cy/110.0))+exp(-(cy*cy+ex*ex)/(s*s))*min(1.0,.4/(s*s))*4.0);
  if(C<=3){ vec2 a=dFdx(wPos.xz),b=dFdy(wPos.xz); float ya=dFdx(vT.y),yb=dFdy(vT.y); vec2 gr=vec2(ya*b.y-yb*a.y,yb*a.x-ya*b.x)*sign(a.x*b.y-a.y*b.x); bool ow=(G&2)!=0; float dr=ow||vT.x<0.0?1.0:-1.0,ln=floor((vT.x+W)/3.3),lx=(fract((vT.x+W)/3.3)-.5)*3.3,u=(vT.y*dr-uTime*(8.0+2.0*mod(ln,3.0)))/44.0; int ce=int(floor(u))&1023; if(h3(ce,int(ln)+7,C)>.52){ float al=(fract(u)-.5)*44.0; bool head=dot(gr*dr,-vWP.xz)>0.0; e+=(head?vec3(1.0,.93,.78)*5.0:vec3(1.0,.06,.03)*2.6)*exp(-(al*al+lx*lx)/(s*s))*min(1.0,.45/(s*s)); } }
  totalEmissiveRadiance+=e*uNight; } }`] as [string, string]] : [])],
  }, 'road' + far); if (far) { m.polygonOffset = true; m.polygonOffsetFactor = -1; } return m;
}

export function groundMaterial(t: Tex, sat: THREE.Texture, mask: THREE.Texture, ox: number, oz: number, N: number) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1 });
  patch(m, {
    uniforms: { gA: { value: t.ga }, gN2: { value: t.gn }, tSat: { value: sat }, tMask: { value: mask }, uO: { value: new THREE.Vector4(ox, oz, N, 0) } },
    fp: `precision highp sampler2DArray; uniform sampler2DArray gA,gN2; uniform sampler2D tSat,tMask; uniform vec4 uO; vec3 gN; float gR,gPud=0.0; ${SATG}`,
    f: [[inc('map_fragment'), /* glsl */`
vec3 wp=wPos; vec2 q=wp.xz; vec4 M=texture2D(tMask,(q-uO.xy)/1024.0+.5); if(M.a<.5019) discard; float D=length(vWP); vec3 sc=satC(q); vec4 n1=texture2D(uNoise,q*.017),n2=texture2D(uNoise,q*.13),n3=texture2D(uNoise,q*.0041); float near=1.0-smoothstep(160.0,700.0,D); float lum=dot(sc,vec3(.33)); vec3 al=sc; gN=vec3(0.0,0.0,1.0); gR=.95;
if(near>.0){
  float g=M.r,p=M.g,s=M.b; float ub=smoothstep(.06,.26,p)*(1.0-smoothstep(.3,.7,g)); float h=n2.r*.35-.17; g=smoothstep(.38,.62,g+h*.6); p=smoothstep(.35,.6,p); float u=clamp(1.0-g-p,0.0,1.0); vec3 c=vec3(0.0); vec2 n=vec2(0.0);
  #define SMP(L,S,W) { float w_=(W); if(w_>.01){ vec3 k=vec3(q*S,L); c+=texture(gA,k).rgb*w_*GG[int(L)]; vec4 nn=texture(gN2,k); n+=(nn.xy*2.0-1.0)*w_; } }
  float dry=smoothstep(.35,.7,n1.g*.6+n3.r*.5); SMP(4.0,.31,g*(1.0-dry*.8)) SMP(5.0,.37,g*dry*.8) float pk=step(.5,n3.g); SMP(9.0,.42,p*(1.0-pk)) SMP(8.0,.36,p*pk)
  float dt=clamp(smoothstep(.3,.62,n1.r)*(1.0-ub*.85)+s,0.0,1.0); SMP(2.0,.21,u*dt*(1.0-s*.5)) SMP(3.0,.23,u*s*.5) SMP(7.0,.27,u*(1.0-dt)*(.7-ub*.2)) SMP(6.0,.33,u*(1.0-dt)*.3*(1.0-ub*.7)) SMP(1.0,.2,u*(1.0-dt)*ub*.41)
  float ml=clamp(lum/.17,.55,1.5); c*=mix(1.0,ml,.55); c=mix(c,c*(.7+.6*n2.b),.6); al=mix(sc,c,near); gN=vec3(n*near,1.0);
}
if(uWet>.01){ float pud=smoothstep(.57,.68,n1.r*.6+n2.g*.4)*uWet*clamp(1.0-M.r*1.6,0.0,1.0)*near; gPud=pud; al*=(1.0-.4*uWet)*(1.0-.5*pud); gR=mix(mix(.95,.6,uWet),.05,pud); gN=mix(gN,vec3(0.0,0.0,1.0),pud); }
diffuseColor.rgb=al;`], [inc('roughnessmap_fragment'), 'float roughnessFactor=gR;'], [inc('lights_fragment_end'), `#include <lights_fragment_end>\nreflectedLight.indirectSpecular*=1.0-.62*gPud;`],
    [inc('normal_fragment_maps'), `{ vec3 g=normalize(vec3(gN.xy*.9,1.0)); normal=normalize(mat3(viewMatrix)*vec3(g.x,g.z,g.y)); }`]],
  }, 'ground'); return m;
}
const SATG = `const float GG[10]=float[10](1.0,1.0,.82,1.0,1.15,1.15,1.0,.62,1.2,1.05);
vec3 satC(vec2 q){ vec2 u=(q-vec2(${BOUNDS.x0.toFixed(1)},${BOUNDS.z0.toFixed(1)}))/vec2(${(BOUNDS.x1 - BOUNDS.x0).toFixed(1)},${(BOUNDS.z1 - BOUNDS.z0).toFixed(1)}); vec3 c=texture2D(tSat,u).rgb; float g=dot(c,vec3(.3,.6,.1)); c=mix(vec3(g),c,1.25)*.92; return c*(.82+.36*texture2D(uNoise,q*.009).r); }`;
/** region-wide base terrain seen from the air and at the horizon */
export function baseMaterial(sat: THREE.Texture) { const m = new THREE.MeshStandardMaterial({ roughness: 1 }); return patch(m, { uniforms: { tSat: { value: sat } }, fp: `uniform sampler2D tSat; ${SATG}`, f: [[inc('map_fragment'), `diffuseColor.rgb=satC(wPos.xz);`]] }, 'base'); }

export function farMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: .9 });
  patch(m, {
    vp: `attribute vec4 iP; attribute vec4 iS; attribute vec4 iA; attribute vec4 iB; attribute float iH; varying vec3 vCol; varying vec3 vRoof; varying vec4 vF; varying vec3 vL;`,
    v: [[inc('beginnormal_vertex'), `float cy=cos(iP.w),sy=sin(iP.w); vec3 toC=cameraPosition-(modelMatrix*vec4(iP.xyz,1.0)).xyz; float sd=normal.y>.5?1.0:normal.x!=0.0?(toC.x*cy-toC.z*sy<0.0?-1.0:1.0):(toC.x*sy+toC.z*cy<0.0?-1.0:1.0); vec3 nn=normal*vec3(sd,1.0,sd),pp=position*vec3(sd,1.0,sd); vec3 objectNormal=vec3(nn.x*cy+nn.z*sy,nn.y,-nn.x*sy+nn.z*cy);`],
    [inc('begin_vertex'), `vec3 lp=vec3(pp.x*iS.x,pp.y*iS.y,pp.z*iS.z); vec3 transformed=vec3(iP.x+lp.x*cy+lp.z*sy,iP.y+lp.y-.4,iP.z-lp.x*sy+lp.z*cy); if(iH>.5) transformed=vec3(0.0); vCol=pow(iA.rgb,vec3(2.2)); vRoof=pow(iB.rgb,vec3(2.2)); vF=vec4(normal.y,iS.w,iA.a*255.0,iS.y); vL=vec3(normal.x!=0.0?lp.z:lp.x,lp.y,0.0);`]],
    fp: `varying vec3 vCol; varying vec3 vRoof; varying vec4 vF; varying vec3 vL; ${NOISE_GLSL}`,
    f: [[inc('map_fragment'), /* glsl */`float up=step(.5,vF.x); vec4 n=texture2D(uNoise,wPos.xz*.03+vF.z*.13); vec3 c=mix(vCol*(.8+.4*n.r),vRoof*(.75+.5*n.g),up); float lit=0.0; vec3 wc=vec3(1.0,.74,.42); if(up<.5){ float px=max(fwidth(vL.x),fwidth(vL.y)); vec2 g=vL.xy/vec2(3.1,3.3); vec2 f=abs(fract(g)-.5); int st=int(vF.y+.5); float w=st==4?.42:st==5||st==11?.0:.2; float k=step(f.x,w)*step(f.y,.24)*step(vL.y,vF.w-1.2); k=mix(k,w*1.0,smoothstep(.5,1.6,px)); c=mix(c,vec3(.03,.035,.04),k*.85); float r=h3(int(g.x)+50,int(g.y),int(vF.z)); float cz=3.2*exp2(floor(log2(max(px*1.5,1.0)))); float farw=step(.86,h3(int(floor(vL.x/cz))+60,int(floor(vL.y/cz)),int(vF.z)+7))*2.2+.05; lit=k*mix(step(.68,r),farw,smoothstep(.5,1.6,px)); wc=mix(mix(vec3(1.0,.7,.38),vec3(.8,.92,1.0),step(.62,fract(r*37.0))),vec3(.95,.8,.6),smoothstep(.5,1.6,px)); } diffuseColor.rgb=c*(1.0-.5*uNight);`], [inc('emissivemap_fragment'), 'totalEmissiveRadiance+=wc*lit*uNight*.5;']],
  }, 'far'); return m;
}
/** unit box: x,z in [-.5,.5], y in [0,1], no bottom */
/** three sides of a box: the shader turns each one towards the viewer, and the other three would never be seen */
export function unitBox() { const g = new THREE.BoxGeometry(1, 1, 1), P: number[] = [], N: number[] = [], I: number[] = []; g.translate(0, .5, 0); for (const f of [0, 2, 4]) { const b = P.length / 3; for (let v = f * 4; v < f * 4 + 4; v++) for (const [o, a] of [[P, g.attributes.position], [N, g.attributes.normal]] as const) o.push(a.getX(v), a.getY(v), a.getZ(v)); for (let i = f * 6; i < f * 6 + 6; i++) I.push(g.index!.getX(i) - f * 4 + b); } const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); b.setIndex(I); return b; }

export function waterMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0x4b4a33, roughness: .08, metalness: 0, transparent: false });
  return patch(m, { fp: 'float wrg;', f: [[inc('map_fragment'), `vec2 q=wPos.xz; float D=length(vWP); vec4 a=texture2D(uNoise,q*.019+vec2(uTime*.003,uTime*.002)),b=texture2D(uNoise,q*.16-vec2(uTime*.019,-uTime*.012)),c=texture2D(uNoise,q*.57+vec2(-uTime*.031,uTime*.026)),e=texture2D(uNoise,q*1.63+vec2(uTime*.05,uTime*.034)); wrg=mix(.07,.24,smoothstep(8.0,160.0,D)); diffuseColor.rgb=mix(vec3(.088,.078,.044),vec3(.128,.112,.064),smoothstep(.3,.7,a.g*.7+b.r*.3));`], [inc('roughnessmap_fragment'), 'float roughnessFactor=wrg;'], [inc('normal_fragment_maps'), `{ float n=smoothstep(70.0,6.0,D); vec2 s=(b.rg-.5)*.055*mix(.35,1.0,n)+(c.gb-.5)*.075*n+(e.rg-.5)*.05*smoothstep(22.0,3.0,D)+(uRain>.05?(texture2D(uNoise,q*2.3+uTime*.7).rg-.5)*uRain*.16*n:vec2(0.0)); normal=normalize(mat3(viewMatrix)*normalize(vec3(s.x,1.0,s.y))); }`]] }, 'water');
}
/** cables: camera-facing ribbons at least ~1 px wide, thinner ones fade instead of aliasing */
export function wireMaterial() {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uPix: { value: .001 } }, vertexShader: `attribute vec3 aD; attribute float aS; uniform float uPix; varying float vA; varying vec3 vWP; void main(){ vec4 p=modelViewMatrix*vec4(position,1.0); vec3 d=normalize((modelViewMatrix*vec4(aD,0.0)).xyz); float z=max(-p.z,.1),w=.011,mn=uPix*z*.62; vA=clamp(w/mn,.16,1.0); vec3 s=normalize(cross(d,normalize(p.xyz)))*max(w,mn); p.xyz+=s*aS; vWP=transpose(mat3(viewMatrix))*p.xyz; gl_Position=projectionMatrix*p; }`, fragmentShader: `varying float vA; #include_fog\n void main(){ gl_FragColor=vec4(applyFog(vec3(.012)),vA*.9); }`.replace('#include_fog', '\n#include <fog_pars_fragment>'), fog: false }); return m;
}
export function wireGeometry(w: Float32Array) {
  const n = w.length / 6, p = new Float32Array(n * 12), d = new Float32Array(n * 12), s = new Int8Array(n * 4), ix = new Uint32Array(n * 6); for (let i = 0; i < n; i++) { const a = i * 6, dx = w[a + 3] - w[a], dy = w[a + 4] - w[a + 1], dz = w[a + 5] - w[a + 2]; for (let k = 0; k < 4; k++) { const e = k < 2 ? 0 : 3; p[i * 12 + k * 3] = w[a + e]; p[i * 12 + k * 3 + 1] = w[a + e + 1]; p[i * 12 + k * 3 + 2] = w[a + e + 2]; d[i * 12 + k * 3] = dx; d[i * 12 + k * 3 + 1] = dy; d[i * 12 + k * 3 + 2] = dz; s[i * 4 + k] = k % 2 ? 1 : -1; } ix.set([i * 4, i * 4 + 1, i * 4 + 3, i * 4, i * 4 + 3, i * 4 + 2], i * 6); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aD', new THREE.BufferAttribute(d, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g;
}
void RND;

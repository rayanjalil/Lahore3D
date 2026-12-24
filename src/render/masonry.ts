// The city's main surface material: scanned textures + procedural facades (recessed windows, grills, doors, curtain walls, lit rooms at night).
import * as THREE from 'three';
import { inc, NOISE_GLSL, patch } from './globals';
import type { Tex } from './textures';
import { TEX_LAYERS, WIN } from '../world/mesher';

const SCALE: Record<string, number> = { plaster: 3.2, oldplaster: 3.4, brokenplaster: 4.2, rawbrick: 1.7, mughalbrick: 2.1, redbrick: 2.2, concrete: 3.4, stone: 3, shutter: 2, corrugated: 2.4, tile: 1.4, peeled: 2.8, granite: 1.8, marble: 3.2, wood: 1.6, woodfine: 1.8, fabric: .7, sandstone: 3.2, floorconc: 3, brickfloor: 2, tuffred: 2, tuffgrey: 2, paversq: 2.4, chequer: 1.8, asphalt: 4, grass: 3, dirt: 4 };
const f = (n: number) => (Number.isInteger(n) ? n + '.0' : String(n));
export const FACADE_GLSL = NOISE_GLSL + /* glsl */`
const float WP[${WIN.length * 10}] = float[${WIN.length * 10}](${WIN.flat().map(f).join(',')});
float wp(int k,int i){return WP[k*10+i];}
float sdRect(vec2 p,vec4 r){return max(max(r.x-p.x,p.x-r.z),max(r.y-p.y,p.y-r.w));}
float sdArch(vec2 p,vec4 r){float c=(r.x+r.z)*.5,a=(r.z-r.x)*.5,ys=r.w-a*1.12; if(p.y<ys) return sdRect(p,r); return max(length(vec2(abs(p.x-c)+a*.45,(p.y-ys)*1.08))-a*1.45,-1.0);}
vec3 trimCol(int s){int k=s%7; return k==0?vec3(.72,.7,.64):k==1?vec3(.2,.1,.055):k==2?vec3(.09,.11,.11):k==3?vec3(.05,.13,.1):k==4?vec3(.32,.17,.09):k==5?vec3(.5,.5,.48):vec3(.09,.14,.22);}
struct Fac{vec3 alb;float rough;float metal;vec3 emi;float occ;float w;vec2 bump;};
/** evaluates window (or door) detail at wall position uv (metres). vt = view vector in wall space */
Fac facade(int kind,int seed,float bay,float fh,int floors,int extra,vec2 uv,vec3 vt,float px,vec3 wall,float night){
  Fac o; o.alb=wall;o.rough=1.0;o.metal=0.0;o.emi=vec3(0.0);o.occ=1.0;o.w=0.0;o.bump=vec2(0.0); float s1=h3(seed,11,0),s2=h3(seed,12,0);
  if(kind==13||kind==14){ // doors and gates
    float W=bay,H=fh; vec2 p=uv; float leaf=kind==14?W*.5:(W>1.3?W*.5:W); vec2 q=vec2(mod(p.x,leaf),p.y); float b=min(min(q.x,leaf-q.x),min(q.y,H-q.y)); vec3 c=wall; float dk=1.0;
    int st=seed%3; if(kind==14){ if(st==0){float r=abs(fract(q.x/.14)-.5); dk*=mix(1.0,.62,smoothstep(.36,.5,r)*step(.12,b));} else if(st==1){vec2 g=abs(fract(vec2(q.x/(leaf*.5),q.y/(H*.32)))-.5); float e=max(g.x,g.y); dk*=mix(1.0,.6,smoothstep(.4,.44,e)-smoothstep(.46,.5,e));} else {float r=abs(fract(q.y/.3)-.5); dk*=mix(1.0,.68,smoothstep(.42,.5,r)*step(.1,b));} if(q.y>H*.72&&st!=2){float g=step(.3,abs(fract(q.x/.12)-.5)*2.0); c=mix(vec3(.006),c,max(g,step(b,.08)));} }
    else {vec2 g=vec2(q.x/leaf,q.y/H); vec4 r1=vec4(.16,.07,.84,.42),r2=vec4(.16,.5,.84,.93); float e=min(sdRect(g,r1),sdRect(g,r2)); dk*=mix(1.0,.55,smoothstep(.03,.0,abs(e)));}
    dk*=mix(.35,1.0,smoothstep(0.0,.03,b)); o.alb=c*dk; o.rough=.48; o.metal=.25; o.w=1.0; if(kind==14&&abs(p.x-W*.5+.14)<.03&&abs(p.y-1.05)<.12){o.alb=vec3(.5);o.metal=1.0;o.rough=.3;} return o; }
  float vv=uv.y; int i=int(floor(uv.x/bay)),j=int(floor(vv/fh)); if(j<0||j>=floors) return o; vec2 p=vec2(uv.x-float(i)*bay,vv-float(j)*fh); float r0=h3(seed*7+3,i,j),rw=h3(seed+17,i*3+1,j*5+2);
  if(kind==5){ // curtain wall
    float mu=min(min(p.x,bay-p.x),min(p.y,fh-p.y)),sp=smoothstep(.95,.9,p.y); vec3 g=seed%3==0?vec3(.05,.1,.13):seed%3==1?vec3(.04,.09,.08):vec3(.11,.08,.05); float m=smoothstep(.035+px,.035-px*.5,mu); o.alb=mix(mix(g,wall*.55,sp*.8),vec3(.35),m*.8); o.rough=mix(mix(.06,.35,sp),.4,m); o.metal=mix(.55,.1,max(sp,m)); float lit=step(1.0-.45*night,rw)*night; o.emi=vec3(1.0,.86,.62)*lit*(1.0-max(sp,m))*(.35+.5*fract(rw*7.0)); o.bump=vec2(rw-.5,fract(rw*13.0)-.5)*.02; o.w=1.0; return o; }
  float W=min(bay*wp(kind,1),wp(kind,2)+wp(kind,3)*s1),H=min(fh-wp(kind,6)-wp(kind,7),wp(kind,4)+wp(kind,5)*s2); if(H<.3) return o; vec4 r=vec4(bay*.5-W*.5,wp(kind,6),bay*.5+W*.5,wp(kind,6)+H); bool arch=wp(kind,8)>.5&&(kind!=3||s1>.35); bool has=r0<wp(kind,0)&&!(extra>0&&j==0&&i==extra-1);
  // rain streaks below sills
  float cx=clamp((abs(p.x-bay*.5)-W*.42)*6.0,0.0,1.0); if(has&&p.y<r.y) o.alb*=1.0-.22*(1.0-cx)*smoothstep(r.y-1.0,r.y,p.y)*(.4+.6*texture2D(uNoise,vec2(uv.x*.9,uv.y*.05)).b);
  float cov=W*H/(bay*fh)*wp(kind,0),far=smoothstep(.1,.34,px/min(W,H)); vec3 frame=trimCol(seed);
  if(!has&&far<.999){ if(far>0.0) {o.alb=mix(o.alb,mix(o.alb,vec3(.03),cov*.75),far);} return o; }
  float d=arch?sdArch(p,r):sdRect(p,r); float a=smoothstep(px*.7,-px*.7,d); float dp=wp(kind,9)*(1.0-far); vec2 p2=p-vt.xy/max(vt.z,.12)*dp; float d2=arch?sdArch(p2,r):sdRect(p2,r);
  // surround
  if((kind==8||kind==9||kind==3)&&d>0.0){ float e=smoothstep(.17+px,.17,d); o.alb=mix(o.alb,kind==8?vec3(.72,.66,.54):mix(wall*1.12,frame*1.4,.35),e*(kind==3?.6:.9)*(1.0-far)); }
  if(kind==9){ vec2 q=(p-vec2(bay*.5,r.y))/vec2(W*.5,H); float e=arch?sdArch(p2,r):d2; vec3 c=wall*.8; float bnd=smoothstep(.03,.0,abs(abs(e)-.16)-.05); c=mix(c,frame*1.5,bnd*.55); o.alb=mix(o.alb,c*mix(.62,1.0,smoothstep(0.0,.3,-d2)),a); o.occ=mix(1.0,.75,a); o.w=a*.0; o.alb=mix(o.alb,wall*.8,far); return o; }
  vec3 c; float ro=.12,me=0.0; vec3 em=vec3(0.0); float rv=smoothstep(-px*.5,px*.5,d2); 
  if(kind==3){ // wooden shutters
    float hw=W*.5,x=p2.x-bay*.5; vec2 q=vec2(abs(x),p2.y-r.y); vec3 wd=seed%4==0?vec3(.19,.1,.05):seed%4==1?vec3(.08,.17,.13):seed%4==2?vec3(.1,.17,.24):vec3(.3,.2,.12); vec2 g=vec2(q.x/hw,fract(q.y/(H/3.0))); float e=max(abs(g.x-.52)-.36,abs(g.y-.5)-.36); c=wd*mix(.55,1.0,smoothstep(0.0,.05,abs(e)))*(.75+.5*texture2D(uNoise,p2*vec2(3.0,.4)).r); c*=smoothstep(0.0,.02,abs(x)); ro=.7; if(rw>.62){ c=mix(vec3(.012),c,step(hw*.82,q.x)); ro=.5; em=vec3(1.0,.72,.4)*step(1.0-.55*night,fract(rw*9.0))*night*.7; }
  } else {
    float n=max(1.0,floor(W/.75+.5)),pw=W/n; float x=p2.x-r.x; vec2 q=vec2(mod(x,pw),p2.y-r.y); float hs=kind==4||kind==10?1.0:H*.68; float fr=min(min(q.x,pw-q.x),min(q.y,H-q.y)); if(kind!=4&&kind!=10) fr=min(fr,abs(q.y-hs)+.012); float fw=kind==4||kind==10?.035:.05; float m=smoothstep(fw+px,fw-px*.4,fr);
    float cur=step(.45,fract(rw*5.3)); vec3 cc=fract(rw*3.7)<.5?vec3(.42,.36,.28):fract(rw*3.7)<.75?vec3(.3,.12,.1):vec3(.24,.3,.32); float fold=.75+.25*sin((x+rw*7.0)*46.0); vec3 inr=mix(vec3(.018,.02,.022),cc*.3*fold,cur*step(.12+.7*fract(rw*2.1)*step(.8,fract(rw*8.0)),abs(x/W-.5)*2.0+.12)); c=mix(inr,frame,m); ro=mix(.07,.5,m);
    float lit=step(1.0-.42*night,fract(rw*11.0+.37))*night; vec3 lc=fract(rw*23.0)<.6?vec3(1.0,.78,.48):vec3(.8,.92,1.0); { vec2 rq=vec2((p2.x-bay*.5)/W,(p2.y-r.y)/H); float wl=smoothstep(.62,.0,length(rq-vec2(fract(rw*41.0)-.5,1.05))); vec3 rm=mix(vec3(.5,.43,.33),vec3(.36,.46,.42),step(.6,fract(rw*17.0)))*(.42+1.1*wl); float fur=step(rq.y,.16+.3*step(.55,fract(rq.x*1.7+rw*3.0))*step(.4,fract(rw*13.7))); rm*=1.0-.6*fur; em=lc*lit*(1.0-m)*mix(rm*1.5,cc*1.9*fold*(.6+.5*rq.y),cur)*(.5+.6*fract(rw*31.0)); }
    int gs=seed%5; if(kind==1||kind==2||kind==12||(kind==6&&gs>2)){ vec2 gp=p-r.xy; float g=1.0; if(gs==1||gs==4) g=abs(fract(gp.x/.12)-.5)*.12; else if(gs==2) g=min(abs(fract((gp.x+gp.y)/.24)-.5),abs(fract((gp.x-gp.y)/.24)-.5))*.17; else if(gs==3) g=min(abs(fract(gp.x/.16)-.5)*.16,abs(fract(gp.y/.42)-.5)*.42); float gm=smoothstep(.009+px*.8,.009,g)*clamp(.03/max(px,1e-4),.0,1.0); c=mix(c,frame*.9+.02,gm); ro=mix(ro,.55,gm); em*=1.0-gm; }
  }
  // reveal between wall plane and glass
  vec3 rc=wall*(p2.y>r.w-.02?.32:p2.y<r.y+.02?.95:.58); c=mix(c,rc,rv); ro=mix(ro,.95,rv); em*=1.0-rv; if(kind==11&&p.y<1.0&&p.y>.1){ float g=abs(fract(p.x/.11)-.5)*.11; float gm=max(smoothstep(.01+px,.008,g),step(.94,p.y)); c=mix(c,frame*.7,gm*clamp(.05/max(px,1e-4),0.0,1.0)); em*=1.0-gm; }
  vec3 near=mix(o.alb,c,a); vec3 fc=mix(wall,vec3(.035,.04,.045),cov*.8); o.alb=mix(near,fc,far); o.rough=mix(mix(1.0,ro,a*(1.0-rv)),mix(.95,.5,cov),far); o.emi=mix(em*a,vec3(1.0,.8,.52)*cov*(.03+.5*step(.8,fract(rw*11.0+.37)))*night,far); o.occ=mix(1.0,.9,a*rv); o.w=a*(1.0-rv)*(1.0-far); o.bump=vec2(rw-.5,fract(rw*13.0)-.5)*.03*o.w; return o; }
`;

export function masonryMaterial(t: Tex, extra: { sign: THREE.Texture; ad: THREE.Texture; shop: THREE.Texture; orn: THREE.Texture }, opts: { lod: number }) {
  const m = new THREE.MeshStandardMaterial({ side: THREE.FrontSide }); m.defines = { ...(m.defines ?? {}), LODN: opts.lod };
  const sc = TEX_LAYERS.map(n => f(1 / SCALE[n]));
  patch(m, {
    uniforms: { tA: { value: t.a }, tN: { value: t.n }, uGain: { value: t.gain }, tSign: { value: extra.sign }, tAd: { value: extra.ad }, tShop: { value: extra.shop }, tOrn: { value: extra.orn } },
    vp: `attribute vec4 aM; attribute vec4 aN; attribute vec4 aC; attribute vec2 aUv; flat varying vec4 fM; flat varying vec4 fN; varying vec4 vC; varying vec2 vT; varying vec3 vNw;`,
    v: [[inc('begin_vertex'), `#include <begin_vertex>\n fM=aM; fN=aN; vC=vec4(pow(aC.rgb,vec3(2.2)),aC.a); vT=aUv; vNw=normal;`]],
    fp: `precision highp sampler2DArray; uniform sampler2DArray tA,tN,tShop; uniform sampler2D tSign,tAd,tOrn; uniform vec2 uShut; uniform vec3 uGain[32]; flat varying vec4 fM; flat varying vec4 fN; varying vec4 vC; varying vec2 vT; varying vec3 vNw; const float SC[${TEX_LAYERS.length}]=float[${TEX_LAYERS.length}](${sc.join(',')}); vec3 gN; float gRough,gMetal,gOcc; vec3 gEmi; vec2 gBump; float latD(vec2 p,vec2 cs,int st,float m){ if(st==1||st==2){ float s=cs.x; vec2 q=p/s,r=vec2(1.0,1.7320508),h=r*.5,a=mod(q,r)-h,b=mod(q-h,r)-h,g=dot(a,a)<dot(b,b)?a:b; g=abs(g); float d=max(g.x,dot(g,vec2(.5,.8660254))); if(st==2){ float e=length(g); d=max(d,.0)*.6+e*.4; } return (d-.5)*s+m; } vec2 q=abs(fract(p/cs)-.5)*cs; return max(q.x-(cs.x*.5-m),q.y-(cs.y*.5-m)); } mat3 frameAt(vec3 N,vec3 p,vec2 uv){vec3 q0=dFdx(p),q1=dFdy(p);vec2 s0=dFdx(uv),s1=dFdy(uv);vec3 a=cross(q1,N),b=cross(N,q0);vec3 T=a*s0.x+b*s1.x,B=a*s0.y+b*s1.y;float d=max(dot(T,T),dot(B,B));float s=d==0.0?0.0:inversesqrt(d);return mat3(T*s,B*s,N);}\n` + FACADE_GLSL,
    f: [
      [inc('map_fragment'), /* glsl */`
int L=int(fM.x+.5),K=int(fM.y+.5),SD=int(fM.z+.5),FL=int(fM.w+.5); vec3 N0=normalize(vNormal); mat3 TBN=frameAt(N0,-vViewPosition,vT); vec3 VV=normalize(vViewPosition),vt=vec3(dot(VV,TBN[0]),dot(VV,TBN[1]),dot(VV,N0)); vec2 fw=fwidth(vT); float px=max(fw.x,fw.y); gRough=.9;gMetal=0.0;gOcc=1.0;gEmi=vec3(0.0);gBump=vec2(0.0);gN=vec3(0.0,0.0,1.0); vec3 wp=wPos; vec3 al=vC.rgb; float up=max(vNw.y,0.0);
if(L<${TEX_LAYERS.length}){ vec2 q=vT*SC[L]; al=texture(tA,vec3(q,float(L))).rgb*uGain[L]*vC.rgb; vec4 n=texture(tN,vec3(q,float(L))); gN=vec3(n.xy*2.0-1.0,0.0); gN.z=sqrt(max(.05,1.0-dot(gN.xy,gN.xy))); gRough=n.z; vec4 mc=texture2D(uNoise,wp.xz*.021+wp.y*.017); vec4 md=texture2D(uNoise,vec2(vT.x*.13+float(SD)*.37,vT.y*.05)); al*=.8+.4*mc.r; if(up<.5){ float st=smoothstep(.45,.95,md.g)*smoothstep(-.2,3.0,vT.y); al*=1.0-.34*st*vC.a; float sp=smoothstep(1.3,0.0,vT.y+md.r*.9-.35); al=mix(al,al*vec3(.62,.54,.46)+vec3(.012,.008,.004),sp*.75*vC.a); } else al=mix(al,vec3(.33,.27,.2)*(.6+.5*mc.g),.28*smoothstep(.35,.8,mc.b)*vC.a); if(L==13||L==10||L==12) gRough*=.55; }
else if(L==40){ gMetal=.85;gRough=.42+.3*texture2D(uNoise,vT*.7).r; al*=.75; }
else if(L==41){ gRough=.42; al*=.88+.2*texture2D(uNoise,vT*.31+float(SD)).r; }
else if(L==42){ gEmi=vC.rgb*(.25+1.5*uNight+.7*step(wp.y,0.0)); gRough=.4; }
else if(L==43){ al=vC.rgb*.08; gRough=.05; gMetal=.35; }
else if(L==44){ vec2 q=vT*2.2,g=fract(q)-.5; float a=atan(g.y,g.x),r=length(g); float fl=smoothstep(.02,-.02,r-.26-.1*cos(a*8.0)),ln=smoothstep(.03,.0,abs(max(abs(g.x),abs(g.y))-.47)); vec3 c1=vec3(.05,.16,.32),c2=vec3(.55,.34,.08),c3=vec3(.05,.24,.16); float hh=h3(int(floor(q.x)),int(floor(q.y)),3); al=mix(vC.rgb,hh<.4?c1:hh<.7?c3:c2,fl*.8); al=mix(al,c1*.8,ln*.7); al=mix(al,vC.rgb*.75,smoothstep(.15,.5,px*2.2)); gRough=.32; }
else if(L==45){ vec2 q=vT; float bw=fM.w>.5?.17:.115,g=abs(fract(q.x/bw)-.5)*bw,h=min(abs(q.y-.06),min(abs(q.y-.5),abs(q.y-.94))); float k=min(g-.004,h-.008); if(fM.w>.5) k=min(k,abs(length(vec2((fract(q.x/bw)-.5)*bw,q.y-.72))-.06)-.008); float c=smoothstep(px*.6,-px*.6,k); c=max(c,smoothstep(.02,.06,px)*.35); if(c<.5&&c<fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))) discard; gRough=.5; gMetal=.4; al*=.7; }
else if(L==46){ vec2 g=abs(fract(vT*vec2(6.0,6.0))-.5); float l=smoothstep(.47,.5,max(g.x,g.y)); al=mix(vec3(.008,.014,.045),vec3(.3),l*.5*smoothstep(.2,.05,px*6.0)); gRough=.12; gMetal=.3; }
else if(L==47){ vec2 cs=vec2(fN.x,fN.y)/50.0; int st=int(fN.w+.5); float m=st==4?.15:st==5?.03:cs.x*.11,th=st==4?.2:cs.x*.28,mn=min(cs.x,cs.y),fr=smoothstep(.12,.4,px/mn); al*=.82+.36*texture2D(uNoise,vT*.21).g; gRough=.7; vec2 of=-vt.xy/max(vt.z,.12)*th; float d1=latD(vT,cs,st,m),d2=latD(vT+of,cs,st,m); float hf=clamp((1.0-2.0*m/cs.x)*(1.0-2.0*m/cs.y),0.0,1.0);
#if LODN == 0
 if(d1<0.0&&d2<0.0&&fr<.5) discard;
#endif
 vec3 nr=d1<0.0?(d2<0.0?vec3(.02,.022,.025):al*.42):al; al=mix(nr,mix(al,vec3(.02,.022,.025),hf*.8),fr); if(d1<0.0&&d2<0.0) gEmi=vec3(1.0,.74,.4)*uNight*.12; }
else if(L==48){ vec2 w=wp.xz; float t=uTime*.35; vec2 n1=texture2D(uNoise,w*.11+t*.13).rg+texture2D(uNoise,w*.27-t*.17).ba-1.0; gN=vec3(n1*.09,1.0); gRough=.05; al*=al.g>.6?1.0:.45; if(al.g>.6) gRough=.5; }
else if(L==62){ vec4 o=texture2D(tOrn,vT); al=o.rgb*vC.rgb; gRough=mix(.85,.14,o.a); gMetal=o.a>.96?.55:0.0; al*=.86+.28*texture2D(uNoise,wp.xz*.05+wp.y*.07).r; }
else if(L==60){ al=texture2D(tSign,vT).rgb; gRough=.42; if(FL==1) gEmi=al*uNight*.62; }
else if(L==61){ al=texture2D(tAd,vT).rgb; gRough=.5; if(FL==1) gEmi=al*uNight*.5; else al=mix(al,vec3(.5,.46,.4),.25*texture2D(uNoise,vT*4.0).g); }
else if(L>=64){ float ly=float(L-64); vec2 q=vec2(vT.x,1.0-vT.y);
#if LODN == 0
 float DD=length(vWP); if(DD<18.0){ int NS=int(mix(34.0,12.0,clamp(vt.z*1.3,0.0,1.0))); float iN=1.0/float(NS); vec2 st=vec2(-vt.x,vt.y)/max(vt.z,.26)*.145*iN*smoothstep(18.0,12.0,DD),u0=q; vec2 gx=dFdx(q),gy=dFdy(q); float pd=0.0,ps=0.0,t=0.0; for(int i=0;i<=NS;i++){ t=float(i)*iN; vec2 u=u0+st*float(i); u.y=clamp(u.y,.002,.998); float s=1.0-textureGrad(tShop,vec3(u,ly),gx,gy).a; if(t>=s){ float a=t-s,b=ps-pd; t-=a/max(a+b,1e-4)*iN; break; } pd=t; ps=s; } q=u0+st*t*float(NS); q.y=clamp(q.y,.002,.998); al=textureGrad(tShop,vec3(q,ly),gx,gy).rgb; } else
#endif
 al=texture(tShop,vec3(q,ly)).rgb; al*=vC.rgb; gRough=.6; gEmi=al*(.3+.42*uNight);
#if LODN == 1
 float cl=h3(SD,int(floor(wp.x*.21)),int(floor(wp.z*.21))); if(cl<(L==68||L==69?uShut.y:uShut.x)){ al=mix(vec3(.36,.4,.42),vec3(.3,.22,.15),fract(cl*7.0))*(.7+.3*abs(fract(vT.y*30.0)-.5)*2.0); gEmi=vec3(0.0); }
#endif
 }
if(K>0){ Fac q=facade(K,SD,fN.x/20.0,fN.y/50.0,int(fN.z+.5),int(fN.w+.5),vT,vt,px,al,uNight); al=q.alb; gRough=mix(min(gRough,q.rough),q.rough,q.w); gMetal=max(gMetal,q.metal); gEmi+=q.emi*.7; gOcc=q.occ; gN=mix(gN,vec3(q.bump,1.0),q.w); }
if(K==0&&FL>0&&(L<27||L==47||L==62)){ int cc=FL>>3; vec3 fc=cc==0?vec3(1.0,.8,.54):cc==1?vec3(.95,.97,1.0):cc==2?vec3(.3,1.0,.45):vec3(.5,.62,1.0); gEmi+=mix(al,vec3(dot(al,vec3(.35,.45,.2))),.34)*fc*uNight*float(FL&7)*.05*(.6+.8*texture2D(uNoise,wp.xz*.013+wp.y*.021).r)*(.55+.45*abs(vNw.x*.6+vNw.z*.8)); }
if(uWet>.01){ float w=uWet*(.35+.65*up); al*=1.0-.38*w; gRough=mix(gRough,.18+.35*(1.0-up),w*.75); }
diffuseColor.rgb=al;`],
      [inc('roughnessmap_fragment'), 'float roughnessFactor=clamp(gRough,.04,1.0);'], [inc('metalnessmap_fragment'), 'float metalnessFactor=gMetal;'],
      [inc('normal_fragment_maps'), 'normal=normalize(TBN*normalize(gN));'], [inc('emissivemap_fragment'), 'totalEmissiveRadiance+=gEmi;'],
      [inc('aomap_fragment'), '#include <aomap_fragment>\n reflectedLight.indirectDiffuse*=gOcc;'],
    ],
  }, 'masonry' + opts.lod); return m;
}

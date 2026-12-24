// Physically based sky: single-scattering atmosphere with Lahore's dust and haze, sun, moon, stars and clouds.
// The same scattering integral runs in GLSL (sky dome) and TypeScript (sunlight, ambient and fog colours) so everything matches.
import * as THREE from 'three';
import { U } from './globals';
import { clamp, lerp, smooth } from '../core/util';

const RG = 6360e3, RT = 6420e3, BR = [5.8e-6, 13.5e-6, 33.1e-6], HR = 8000, HM = 1300;
const ATM = /* glsl */`
uniform vec3 uS; uniform float uMie; uniform vec3 uMieT;
const float Rg=6360e3,Rt=6420e3; const vec3 bR=vec3(5.8e-6,13.5e-6,33.1e-6);
float rs(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;return h<0.0?-1.0:-b+sqrt(h);}
vec3 atmos(vec3 d,vec3 s,float I){ vec3 o=vec3(0.0,Rg+250.0,0.0); d.y=max(d.y,.002); d=normalize(d); float tm=rs(o,d,Rt),dt=tm/14.0; vec3 sr=vec3(0.0),sm=vec3(0.0); float or=0.0,om=0.0,mu=dot(d,s),pr=.0597*(1.0+mu*mu),g=.76,pm=.1194*((1.0-g*g)*(1.0+mu*mu))/((2.0+g*g)*pow(1.0+g*g-2.0*g*mu,1.5)); vec3 ms=vec3(0.0);
 for(int i=0;i<14;i++){ float a=(float(i)+.5)/14.0; vec3 p=o+d*(tm*a*a); float st=dt*2.0*a; float h=length(p)-Rg,hr=exp(-h/8000.0)*st,hm=exp(-h/1300.0)*st; or+=hr;om+=hm; float tl=rs(p,s,Rt),dl=tl/6.0,lr=0.0,lm=0.0; float grd=rs(p,s,Rg); float sh=1.0; { float b=dot(p,s),c=dot(p,p)-Rg*Rg; if(b<0.0&&b*b-c>0.0) sh=0.0; } for(int j=0;j<6;j++){ float hh=max(0.0,length(p+s*(float(j)+.5)*dl)-Rg); lr+=exp(-hh/8000.0)*dl; lm+=exp(-hh/1300.0)*dl; }
  vec3 t=exp(-(bR*(or+lr)+uMie*uMieT*1.1*(om+lm))); sr+=t*hr*sh; sm+=t*hm*sh; vec3 tv=exp(-(bR*or+uMie*uMieT*1.1*om)); ms+=tv*(hr*bR+hm*uMie)*smoothstep(-.18,.35,s.y); }
 return I*(sr*bR*pr*4.0*3.14159+sm*uMie*pm*4.0*3.14159*uMieT.zyx*0.0+sm*uMie*pm*12.566+ms*vec3(.055,.062,.07))*vec3(1.04,.95,1.015); } // the last factor stands in for ozone, which keeps a real horizon from turning green
`;
type V3 = [number, number, number];
const ray = (o: V3, d: V3, r: number) => { const b = o[0] * d[0] + o[1] * d[1] + o[2] * d[2], c = o[0] * o[0] + o[1] * o[1] + o[2] * o[2] - r * r, h = b * b - c; return h < 0 ? -1 : -b + Math.sqrt(h); };
function atmos(d: V3, s: V3, I: number, mie: number, mt: V3): V3 {
  const o: V3 = [0, RG + 250, 0]; d = [d[0], Math.max(d[1], .002), d[2]]; const dl0 = Math.hypot(...d); d = [d[0] / dl0, d[1] / dl0, d[2] / dl0]; const tm = ray(o, d, RT), dt = tm / 14, mu = d[0] * s[0] + d[1] * s[1] + d[2] * s[2], g = .76, pr = .0597 * (1 + mu * mu), pm = (.1194 * (1 - g * g) * (1 + mu * mu)) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * mu, 1.5)), out: V3 = [0, 0, 0]; let or = 0, om = 0;
  for (let i = 0; i < 14; i++) { const a = (i + .5) / 14, q = tm * a * a, p: V3 = [o[0] + d[0] * q, o[1] + d[1] * q, o[2] + d[2] * q], st = dt * 2 * a, h = Math.hypot(...p) - RG, hr = Math.exp(-h / HR) * st, hm = Math.exp(-h / HM) * st; or += hr; om += hm; const tl = ray(p, s, RT), dl = tl / 6, b = p[0] * s[0] + p[1] * s[1] + p[2] * s[2], c = p[0] ** 2 + p[1] ** 2 + p[2] ** 2 - RG * RG, sh = b < 0 && b * b - c > 0 ? 0 : 1; let lr = 0, lm = 0; for (let j = 0; j < 6; j++) { const k = (j + .5) * dl, hh = Math.max(0, Math.hypot(p[0] + s[0] * k, p[1] + s[1] * k, p[2] + s[2] * k) - RG); lr += Math.exp(-hh / HR) * dl; lm += Math.exp(-hh / HM) * dl; } for (let k = 0; k < 3; k++) { const t = Math.exp(-(BR[k] * (or + lr) + mie * mt[k] * 1.1 * (om + lm))), tv = Math.exp(-(BR[k] * or + mie * mt[k] * 1.1 * om)); out[k] += I * 12.566 * (t * hr * sh * BR[k] * pr + t * hm * sh * mie * pm) + I * tv * (hr * BR[k] + hm * mie) * smooth(-.18, .35, s[1]) * [.055, .062, .07][k]; } }
  out[0] *= 1.04; out[1] *= .95; out[2] *= 1.015; return out;
}
function trans(s: V3, mie: number, mt: V3): V3 { if (s[1] < -.03) return [0, 0, 0]; const o: V3 = [0, RG + 250, 0], q: V3 = [s[0], Math.max(s[1], .004), s[2]], tl = ray(o, q, RT), n = 24; let lr = 0, lm = 0; for (let j = 0; j < n; j++) { const a = (j + .5) / n, k = tl * a * a, st = (tl / n) * 2 * a, h = Math.max(0, Math.hypot(o[0] + q[0] * k, o[1] + q[1] * k, o[2] + q[2] * k) - RG); lr += Math.exp(-h / HR) * st; lm += Math.exp(-h / HM) * st; } return [0, 1, 2].map(k => Math.exp(-(BR[k] * lr + mie * mt[k] * 1.1 * lm))) as V3; }

export interface Weather { name: string; cloud: number; dens: number; haze: number; rain: number; dust: number; fog: number; dim: number; wind: number }
export const WEATHER: Record<string, Weather> = {
  sunny: { name: 'Sunny', cloud: .28, dens: .0, haze: 1, rain: 0, dust: .15, fog: 0, dim: 1, wind: .5 },
  cloudy: { name: 'Cloudy', cloud: .78, dens: .55, haze: 1.2, rain: 0, dust: .1, fog: 0, dim: .42, wind: .8 },
  rain: { name: 'Monsoon rain', cloud: 1, dens: 1, haze: 2.4, rain: 1, dust: 0, fog: .12, dim: .16, wind: 1.6 },
  fog: { name: 'Winter fog', cloud: .5, dens: .3, haze: 3.2, rain: 0, dust: .05, fog: 1, dim: .5, wind: .12 },
  dusty: { name: 'Dusty', cloud: .35, dens: .15, haze: 4.6, rain: 0, dust: 1, fog: 0, dim: .62, wind: 1.9 },
};
/** solar position for Lahore (31.5 N) in mid October by default */
export function sunDir(hour: number, decl = -9, out = new THREE.Vector3()) { const la = (31.525 * Math.PI) / 180, de = (decl * Math.PI) / 180, H = ((hour - 11.83) * 15 * Math.PI) / 180, alt = Math.asin(Math.sin(la) * Math.sin(de) + Math.cos(la) * Math.cos(de) * Math.cos(H)), e = -Math.cos(de) * Math.sin(H), n = Math.sin(de) * Math.cos(la) - Math.cos(de) * Math.sin(la) * Math.cos(H); return out.set(e, Math.sin(alt), -n).normalize(); }

export class Sky {
  dome: THREE.Mesh; mat: THREE.ShaderMaterial; envScene = new THREE.Scene(); envMat: THREE.ShaderMaterial; private pm: THREE.PMREMGenerator; private rt: THREE.WebGLRenderTarget | null = null;
  sun = new THREE.Vector3(); light = new THREE.Color(); lightDir = new THREE.Vector3(); ambient = new THREE.Color(); w: Weather = { ...WEATHER.sunny }; night = 0; sunI = 0; exposure = .15; private last = new THREE.Vector4(9, 9, 9, 9);
  constructor(private r: THREE.WebGLRenderer, private scene: THREE.Scene) {
    const uniforms = { ...U, uS: { value: this.sun }, uMie: { value: 2e-5 }, uMieT: { value: new THREE.Vector3(1, 1, 1) }, uI: { value: 20 }, uCov: { value: .3 }, uDen: { value: 0 }, uSunC: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uMoon: { value: new THREE.Vector3(-.4, .5, .3).normalize() }, uStar: { value: 0 }, uGrey: { value: 0 }, uGlow: { value: 0 }, uEnv: { value: 0 } };
    const vs = `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.0); gl_Position=p.xyww; #ifdef USE_REVERSED_DEPTH_BUFFER
      gl_Position.z=0.0;
      #endif
    }`.replace('; #ifdef', ';\n #ifdef');
    const fs = /* glsl */`varying vec3 vD; varying vec3 vWP; ${ATM} uniform float uI,uCov,uDen,uStar,uGrey,uGlow,uEnv,uTime; uniform vec3 uSunC,uAmb,uMoon,uFogA,uFogB,uFogC,uWind; uniform sampler2D uNoise;
float hs(vec3 p){p=fract(p*.3183099+.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float cl(vec2 p){ vec2 w=uWind.xz*uTime*.0011; return texture2D(uNoise,p*.21+w).r*.5+texture2D(uNoise,p*.53+w*1.7+.31).g*.27+texture2D(uNoise,p*1.37+w*2.3).b*.15+texture2D(uNoise,p*3.7+w*3.1).r*.08; }
void main(){ vec3 d=normalize(vD); vec3 c=atmos(d,uS,uI); float hy=max(d.y,0.0);
  float mu=max(dot(d,uS),0.0); vec3 lum=vec3(dot(c,vec3(.3,.5,.2)));
  if(d.y>-.02){ vec2 p=d.xz/(d.y+.09); float n=cl(p*.62); float th=mix(.72,.3,uCov); float a=smoothstep(th,th+.2,n)*smoothstep(.0,.16,d.y); float n2=cl(p*.62+uS.xz*.045); float dens=smoothstep(th,th+.42,n); float lit=clamp(.62+(n-n2)*5.0,.15,1.25)*mix(1.0,.45,uDen); vec3 cc=uSunC*(lit*.36+pow(mu,9.0)*(1.0-dens)*.9)+uAmb*(1.15-.4*dens); cc=mix(cc,cc*.55,dens*uDen); float hz=exp(-hy*7.0); a*=1.0-hz*.8; c=mix(c,cc,a*.92); c=mix(c,vec3(dot(c,vec3(.33)))*1.02,uGrey*.7); 
    if(uStar>.01){ vec3 q=floor(d*190.0); float h=hs(q); vec3 f=fract(d*190.0)-.5; float s=step(.9965,h)*smoothstep(.32,.0,length(f)); c+=vec3(.8,.88,1.0)*s*uStar*(1.0-a)*(.25+fract(h*991.0))*smoothstep(.05,.35,d.y)*.35; float mm=dot(d,uMoon); c+=vec3(.75,.82,.95)*(smoothstep(.99992,.99996,mm)*1.4*(1.0-a*.8)+pow(max(mm,0.0),900.0)*.11+pow(max(mm,0.0),60.0)*.012)*uStar; }
    if(uEnv<.5) c+=uSunC*(smoothstep(.99990,.999955,mu)*9.0*(1.0-a)+pow(mu,1600.0)*.7*(1.0-a*.7)+pow(mu,90.0)*.05); }
  c+=vec3(1.0,.7,.44)*uGlow*exp(-hy*6.5)*.017+vec3(.0016,.0022,.0042)*uGlow; vec2 h=normalize(d.xz+1e-5); float x=dot(h,normalize(uS.xz+1e-5)); float kx=max(x,0.0); vec3 fg=uFogA+uFogB*kx*kx*kx+uFogC*max(-x,0.0); c=mix(c,fg,smoothstep(.055,-.004,d.y)); if(uEnv>.5&&d.y<0.0) c=mix(fg,(uSunC*max(uS.y,0.0)*.28+uAmb)*vec3(.3,.26,.21),smoothstep(0.0,-.12,d.y)); gl_FragColor=vec4(c,1.0); }`;
    const mk = (env: number) => { const u: any = { ...uniforms, uEnv: { value: env } }; return new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: fs, side: THREE.BackSide, depthWrite: false, depthTest: !env, fog: false, toneMapped: false }); };
    this.mat = mk(0); this.envMat = mk(1); this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), this.mat); this.dome.frustumCulled = false; this.dome.renderOrder = 50; this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), this.envMat)); this.pm = new THREE.PMREMGenerator(r);
  }
  /** blend current weather toward a target */
  blend(t: Weather, k: number) { for (const f of ['cloud', 'dens', 'haze', 'rain', 'dust', 'fog', 'dim', 'wind'] as const) this.w[f] = lerp(this.w[f], t[f], k); this.w.name = t.name; }
  /** thins the haze for views from the air */ clear = 1;
  update(hour: number, groundY: number, force = false) {
    const w = this.w; sunDir(hour, -9, this.sun); const s = this.sun, day = smooth(-.1, .12, s.y); this.night = 1 - smooth(-.045, .085, s.y); const mie = 1.15e-5 * w.haze * (1 + .5 * (1 - smooth(0, .4, s.y))), mt: V3 = [lerp(1, .74, w.dust), lerp(1.04, 1.05, w.dust), lerp(1.12, 1.75, w.dust)], I = 21, u = this.mat.uniforms; u.uMie.value = mie; u.uMieT.value.set(...mt); u.uI.value = I;
    const S: V3 = [s.x, s.y, s.z], T = trans(S, mie, mt), vis = smooth(-.03, .03, s.y); this.sunI = vis; const L: V3 = [T[0] * 19 * w.dim * vis, T[1] * 18.4 * w.dim * vis, T[2] * 17.6 * w.dim * vis]; const moon = u.uMoon.value as THREE.Vector3; moon.copy(sunDir(hour + 11.2, 14)); const mk = this.night * smooth(0, .25, moon.y) * .042 * (1 - w.dens * .8); u.uSunC.value.setRGB(L[0] + .009, L[1] + .0095, L[2] + .013); this.lightDir.copy(s); if (mk > 0 && L[0] + L[1] < mk) { this.light.setRGB(mk * .62, mk * .78, mk); this.lightDir.copy(moon); } else this.light.setRGB(...L); if (this.lightDir.y < .06) { this.lightDir.y = .06; this.lightDir.normalize(); }
    // hemispherical average for ambient and three horizon samples for aerial perspective
    let A: V3 = [0, 0, 0], tot = 0; for (const el of [.18, .5, 1.05]) for (let k = 0; k < 4; k++) { const a = (k / 4) * 6.283 + el, d: V3 = [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)], c = atmos(d, S, I, mie, mt), wt = Math.sin(el); tot += wt; A = [A[0] + c[0] * wt, A[1] + c[1] * wt, A[2] + c[2] * wt]; } A = A.map(v => v / tot) as V3; const g = (A[0] + A[1] + A[2]) / 3, gy = clamp(w.dens * .8 + w.fog * .5, 0, 1); A = A.map(v => lerp(v, g * 1.05, gy)) as V3; const nb: V3 = [.029, .0272, .0325].map(v => v * this.night) as V3; this.ambient.setRGB(A[0] + nb[0], A[1] + nb[1], A[2] + nb[2]); u.uAmb.value.copy(this.ambient);
    const hz = Math.hypot(s.x, s.z) || 1, dirs: V3[] = [[s.x / hz, .035, s.z / hz], [-s.z / hz, .035, s.x / hz], [-s.x / hz, .035, -s.z / hz]], F = dirs.map(d => { const c = atmos(d, S, I, mie, mt), m = (c[0] + c[1] + c[2]) / 3; return c.map((v, i) => { v = lerp(v, m, gy) * lerp(1, w.dim * .5 + .5, w.dens); if (w.dust > .3) v *= [1.06, .96, .78][i] ** (w.dust * 1.2); return v + [.0135, .0108, .0098][i] * this.night * (1 + w.haze * .25); }) as V3; });
    for (let i = 0; i < 3; i++) F[0][i] = F[1][i] + (F[0][i] - F[1][i]) * .55; U.uFogA.value.setRGB(...F[1]); U.uFogB.value.setRGB(F[0][0] - F[1][0], F[0][1] - F[1][1], F[0][2] - F[1][2]); U.uFogC.value.setRGB(F[2][0] - F[1][0], F[2][1] - F[1][1], F[2][2] - F[1][2]);
    const morn = 1 + 1.1 * smooth(9.5, 6, hour) * smooth(4, 6, hour) + .5 * smooth(17, 19, hour); U.uFog.value.set(1.05e-4 * (.55 + .75 * w.haze) * morn * this.clear, 1 / 900, groundY, w.fog * .0135 + w.rain * .0011 + .0042 * w.dust * w.dust); U.uNight.value = smooth(.35, .95, this.night) + (1 - smooth(.35, .95, this.night)) * clamp(w.dens * .25 - .12 + w.fog * .1, 0, .3); U.uSunDir.value.copy(s); U.uCloud.value.w = w.dens > .5 ? 0 : clamp(w.cloud * .9 - .1, 0, .6) * vis;
    u.uCov.value = w.cloud; u.uDen.value = w.dens; u.uStar.value = smooth(.5, 1, this.night) * (1 - w.dens); u.uGrey.value = gy; u.uGlow.value = this.night * (1 + w.haze * .3); void day;
    { const li = this.light, sun = (li.r * .3 + li.g * .59 + li.b * .11) * Math.max(this.lightDir.y, .12), am = this.ambient.r * .3 + this.ambient.g * .59 + this.ambient.b * .11, e = .2 * sun + .24 * am + .012; this.exposure = clamp(.2 / Math.pow(e, .88), .02, 3.1); }
    const key = new THREE.Vector4(s.x, s.y, w.haze + w.dens * 3 + w.fog, w.cloud); if (force || key.clone().sub(this.last).length() > .02) { this.last.copy(key); const old = this.rt; this.rt = this.pm.fromScene(this.envScene, 0, .1, 10, { size: 128 } as any); this.scene.environment = this.rt.texture; old?.dispose(); return true; } return false;
  }
}

// Global shading model shared by every material: cascaded sun shadows, aerial perspective, street-lamp light field, wetness.
import * as THREE from 'three';
export const U = {
  uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(.4, .7, .3) }, uFogA: { value: new THREE.Color() }, uFogB: { value: new THREE.Color() }, uFogC: { value: new THREE.Color() },
  uFog: { value: new THREE.Vector4(1.2e-4, .012, 208, 0) }, // density, height falloff, reference height, ground haze
  uNight: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, uWind: { value: new THREE.Vector3(1, 0, .3) },
  uLamp: { value: null as THREE.Texture | null }, uLampC: { value: new THREE.Vector4(0, 0, 1 / 384, 0) }, uNoise: { value: null as THREE.Texture | null }, uCloud: { value: new THREE.Vector4(0, 0, 0, .3) },
  uCSM: { value: new THREE.Vector4(.004, .012, .05, 1) }, uCamXZ: { value: new THREE.Vector4() }, uExpose: { value: 1 }, uRoomA: { value: new THREE.Vector4() }, uRoomB: { value: new THREE.Vector4(1, 0, 0, 0) }, uRoomC: { value: new THREE.Color(1, .93, .82) }, uShut: { value: new THREE.Vector2(0, 0) }, // share of ordinary shops and eateries that are closed
};
const C = THREE.ShaderChunk as any;
export const NOISE_GLSL = /* glsl */`
float h3(int a,int b,int c){uint h=uint(a)*374761393u+uint(b)*668265263u+uint(c)*2147483647u;h=(h^(h>>13))*1274126177u;h^=h>>16;h*=2246822519u;h^=h>>13;return float(h)/4294967296.0;}
`;
const PARS = /* glsl */`
uniform float uTime,uNight,uWet,uRain; uniform vec3 uSunDir,uFogA,uFogB,uFogC,uWind; uniform vec4 uFog,uLampC,uCloud,uCSM,uCamXZ; uniform sampler2D uLamp,uNoise; uniform vec4 uRoomA,uRoomB; uniform vec3 uRoomC;
varying vec3 vWP;
#define wPos (vWP + cameraPosition)
vec3 fogColor(vec3 d){ vec2 h=normalize(d.xz+1e-5); float x=dot(h,normalize(uSunDir.xz+1e-5)); float k=max(x,0.0); return uFogA+uFogB*k*k*k+uFogC*max(-x,0.0); }
vec3 applyFog(vec3 c){
  float D=length(vWP); vec3 d=vWP/max(D,1e-3); float ky=uFog.y,h=cameraPosition.y-uFog.z,q=ky*d.y*D;
  float od=uFog.x*exp(-ky*max(h,-20.0))*D*(abs(q)>1e-3?(1.0-exp(-q))/q:1.0);
  od+=uFog.w*D*exp(-.09*max(h,0.0))*(abs(d.y*D)>.01?clamp((1.0-exp(-.09*d.y*D))/(.09*d.y*D),0.0,1.0):1.0);
  float f=1.0-exp(-od); return mix(c,fogColor(d),f);
}
// inside a large lit hall the sky no longer lights the surfaces, ceiling panels do
float room(vec3 w){ if(uRoomA.z<=0.0||w.y<uRoomB.z||w.y>uRoomB.w) return 0.0; vec2 d=w.xz-uRoomA.xy,e=uRoomA.zw-abs(vec2(d.x*uRoomB.x-d.y*uRoomB.y,d.x*uRoomB.y+d.y*uRoomB.x)); return clamp(min(e.x*2.0,e.y*.2),0.0,1.0); }
vec3 lampField(vec3 n){ if(uNight<.02) return vec3(0.0); vec3 w=wPos; vec2 uv=(w.xz-uLampC.xy)*uLampC.z+.5; if(any(lessThan(uv,vec2(.002)))||any(greaterThan(uv,vec2(.998)))) return vec3(0.0); vec4 l=texture2D(uLamp,uv); float hh=w.y-uLampC.w; float e=min(min(uv.x,1.0-uv.x),min(uv.y,1.0-uv.y)); return l.rgb*smoothstep(0.0,.06,e)*exp(-max(hh-1.0,0.0)*.16)*(.38+.62*max(n.y,0.0)); }
`;
C.fog_pars_vertex = `varying vec3 vWP;`;
C.fog_vertex = `vWP = transpose(mat3(viewMatrix)) * mvPosition.xyz;`;
C.fog_pars_fragment = PARS;
// interpolated values can overshoot on slivers of geometry; without this a single bad pixel turns into a black speck
C.fog_fragment = `gl_FragColor.rgb = applyFog(max(gl_FragColor.rgb,vec3(0.0))); if(any(equal(floatBitsToUint(gl_FragColor.rgb)&uvec3(0x7f800000u),uvec3(0x7f800000u)))) gl_FragColor.rgb=uFogA*.4;`;
// ---- one sun, several shadow cascades chosen per fragment
{
  const s: string = C.lights_fragment_begin, a = s.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), b = s.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )'); if (a < 0 || b < 0) throw new Error('three.js light chunk layout changed');
  C.lights_fragment_begin = s.slice(0, a) + /* glsl */`
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  getDirectionalLightInfo( directionalLights[ 0 ], directLight );
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    if ( receiveShadow ) directLight.color *= cascades();
  #endif
  { vec2 cu = wPos.xz * uCloud.z + uCloud.xy; directLight.color *= mix( 1.0, smoothstep( .28, .62, texture2D( uNoise, cu ).r * .65 + texture2D( uNoise, cu * 2.7 + .3 ).g * .35 ), uCloud.w ); }
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
` + s.slice(b).replace('vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );', 'vec3 irradiance = getAmbientLightIrradiance( ambientLightColor ) + lampField( transformNormalByInverseViewMatrix( geometryNormal, viewMatrix ) );');
  C.lights_fragment_maps = `#if defined( RE_IndirectDiffuse )
  { float rm = room( wPos ); if ( rm > 0.0 ) { vec3 rn = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix ); irradiance = mix( irradiance, uRoomC * ( .82 + .22 * rn.y + .1 * abs( rn.x ) ), rm ); } }
#endif
` + C.lights_fragment_maps + `
#if defined( RE_IndirectSpecular )
  { float rm = room( wPos ); if ( rm > 0.0 ) { radiance = mix( radiance, uRoomC * .3, rm ); } }
#endif
`;
  C.shadowmap_pars_fragment += /* glsl */`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
float pcf9( sampler2DShadow m, vec3 c, float N ) { // Castano 5x5 tent, 9 bilinear taps
  c.xy = c.xy * N; vec2 b = floor( c.xy + .5 ) , f = c.xy + .5 - b; b = ( b - .5 ) / N; float I = 1.0 / N; vec2 u0 = 4.0 - 3.0 * f, u1 = vec2( 7.0 ), u2 = 1.0 + 3.0 * f; vec2 o0 = ( 3.0 - 2.0 * f ) / u0 - 2.0, o1 = ( 3.0 + f ) / u1, o2 = f / u2 + 2.0; float z = c.z;
  #define SM(a,b1) texture( m, vec3( b + vec2( a, b1 ) * I, z ) )
  return ( u0.x*u0.y*SM(o0.x,o0.y)+u1.x*u0.y*SM(o1.x,o0.y)+u2.x*u0.y*SM(o2.x,o0.y)+u0.x*u1.y*SM(o0.x,o1.y)+u1.x*u1.y*SM(o1.x,o1.y)+u2.x*u1.y*SM(o2.x,o1.y)+u0.x*u2.y*SM(o0.x,o2.y)+u1.x*u2.y*SM(o1.x,o2.y)+u2.x*u2.y*SM(o2.x,o2.y) ) / 144.0;
}
bool inC( vec3 c, float m ) { return all( greaterThan( c, vec3( m, m, 0.0 ) ) ) && all( lessThan( c, vec3( 1.0 - m, 1.0 - m, 1.0 ) ) ); }
#ifdef USE_REVERSED_DEPTH_BUFFER
  #define SB(c,b) vec3( c.xy, c.z - b )
#else
  #define SB(c,b) vec3( c.xy, c.z + b )
#endif
float cascades() {
  vec3 a = vDirectionalShadowCoord[ 0 ].xyz; if ( inC( a, .01 ) ) return pcf9( directionalShadowMap[ 0 ], SB( a, directionalLightShadows[ 0 ].shadowBias ), directionalLightShadows[ 0 ].shadowMapSize.x );
  #if NUM_DIR_LIGHT_SHADOWS > 1
  vec3 b = vDirectionalShadowCoord[ 1 ].xyz; if ( inC( b, .01 ) ) return pcf9( directionalShadowMap[ 1 ], SB( b, directionalLightShadows[ 1 ].shadowBias ), directionalLightShadows[ 1 ].shadowMapSize.x );
  #endif
  #if NUM_DIR_LIGHT_SHADOWS > 2
  vec3 c = vDirectionalShadowCoord[ 2 ].xyz; if ( inC( c, .005 ) ) { vec2 e = abs( c.xy - .5 ) * 2.0; return mix( pcf9( directionalShadowMap[ 2 ], SB( c, directionalLightShadows[ 2 ].shadowBias ), directionalLightShadows[ 2 ].shadowMapSize.x ), 1.0, smoothstep( .8, .99, max( e.x, e.y ) ) ); }
  #endif
  return 1.0;
}
#endif
`;
}
/** attach shared uniforms and custom code to a three material */
export type Patch = { v?: [string, string][]; f?: [string, string][]; vp?: string; fp?: string; uniforms?: Record<string, { value: any }> };
export function patch<T extends THREE.Material>(m: T, p: Patch = {}, key = ''): T {
  m.onBeforeCompile = (s: any) => {
    Object.assign(s.uniforms, U, p.uniforms ?? {});
    if (p.vp) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + p.vp); if (p.fp) s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + p.fp);
    for (const [a, b] of p.v ?? []) { if (!s.vertexShader.includes(a)) console.warn('patch: vertex anchor missing', a, key); s.vertexShader = s.vertexShader.replace(a, b); }
    for (const [a, b] of p.f ?? []) { if (!s.fragmentShader.includes(a)) console.warn('patch: fragment anchor missing', a, key); s.fragmentShader = s.fragmentShader.replace(a, b); }
  };
  m.customProgramCacheKey = () => key + JSON.stringify([p.vp?.length, p.fp?.length]); return m;
}
export const inc = (n: string) => `#include <${n}>`;

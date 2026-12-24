import * as THREE from 'three';
import { COMMON, DEFS, SHADOW, shared, type Uniforms } from './common';

/**
 * Material benda: warna simpul (sudah termasuk AO), kelas bahan di alpha,
 * dan tekstur bahan yang diproyeksikan dari ruang model.
 */
const MAT = /* glsl */ `
uniform sampler2DArray tBahan;
uniform float uEmit, uTexK, uFlashHit, uRim, uDissolve; uniform vec3 uTint;
varying vec3 vP; varying vec3 vN; varying vec3 vL; varying vec3 vLN; varying vec4 vC; varying vec2 vS;
vec3 bahan(int k, vec3 p, vec3 n, out vec2 g){
  float layer = float(k - 1);
  float sc = k == 1 ? 0.50 : k == 2 ? 0.40 : k == 3 ? 0.42 : k == 4 ? 0.46 : k == 5 ? 1.05 : 0.95;
  sc *= uTexK;
  vec3 a = abs(n); vec2 uv;
  bool roof = k == 3 || k == 4;
  if (a.y > (roof ? 0.985 : 0.80)) uv = k == 1 ? p.zx : p.xz;
  else {
    float f = 1.0 / sqrt(max(0.05, 1.0 - n.y * n.y));
    uv = a.x > a.z ? vec2(p.z * sign(n.x), -p.y * f) : vec2(-p.x * sign(n.z), -p.y * f);
  }
  vec3 t = texture(tBahan, vec3(uv * sc, layer)).rgb;
  g = t.gb - 0.5;
  return t;
}
`;

const VERT = /* glsl */ `
#include <skinning_pars_vertex>
attribute vec4 color;
#ifdef INST
attribute vec4 iPos; attribute vec2 iVar;
#endif
uniform mat4 uRest;
varying vec3 vP; varying vec3 vN; varying vec3 vL; varying vec3 vLN; varying vec4 vC; varying vec2 vS;
#ifdef WAVE
uniform float uWaveAmp;
#endif
void main(){
  vC = color;
  #ifdef INST
  vC.rgb *= vC.rgb;
  #endif
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #ifdef WAVE
  float wt = uv.y; float wa = wt * uWaveAmp;
  transformed.y += sin(uTime * 7.0 - wt * 9.0 + position.x * 2.0) * wa * 0.34;
  transformed.x += sin(uTime * 5.3 - wt * 7.0 + position.x * 3.0) * wa * 0.30;
  #endif
  #ifdef FLAP
  #ifdef INST
  float fph = iVar.y;
  #else
  float fph = modelMatrix[3].x;
  #endif
  float fl = sin(uTime * FLAP + fph);
  transformed.y += abs(uv.x) * fl * FLAPAMP;
  transformed.x *= 1.0 - abs(uv.x) * fl * fl * 0.25;
  #endif
  #include <skinning_vertex>
  #ifdef USE_SKINNING
  vL = (uRest * vec4(position, 1.0)).xyz; vLN = normalize(mat3(uRest) * normal);
  #else
  vL = position; vLN = normal;
  #endif
  #ifdef INST
  float s = sin(iPos.w), c = cos(iPos.w); mat3 R = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
  vec3 q = transformed * iVar.x;
  if (abs(vC.a - 0.6) < 0.02) {
    float ph = iPos.x + iPos.z + transformed.y * 1.3;
    q += vec3(uWind.x, 0.0, uWind.y) * sin(uTime * 2.6 + ph) * 0.035 * uWind.z * smoothstep(1.4, 3.0, transformed.y);
  }
  vP = R * q + iPos.xyz; vN = R * objectNormal;
  vec2 at = iPos.xz;
  #else
  vec4 w = modelMatrix * vec4(transformed, 1.0);
  vP = w.xyz; vN = normalize(mat3(modelMatrix) * objectNormal);
  vec2 at = modelMatrix[3].xz;
  #endif
  #ifndef DEPTH
  vec4 lit = texture2D(tLight, worldUv(at));
  float lift = smoothstep(12.0, 60.0, vP.y - terrainH(at));
  vS = vec2(mix(mountainSun(lit), 1.0, lift) * cloudShade(at), mix(lit.b, 1.0, lift));
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;

const FRAG = /* glsl */ `
void main(){
  if (uDissolve > 0.0) {
    float n = texture2D(tNoise, vL.xy * 0.9 + vL.z * 0.4).r;
    if (n < uDissolve) discard;
  }
  #ifdef DEPTH
  gl_FragColor = vec4(1.0);
  #else
  vec3 V = normalize(cameraPosition - vP);
  vec3 N = normalize(vN);
  if (dot(N, V) < 0.0 && !gl_FrontFacing) N = -N;
  int k = int(vC.a * 10.0 + 0.5);
  vec3 alb = vC.rgb * uTint; vec2 g = vec2(0.0);
  float glow = 0.0, metal = 0.0;
  if (k == 7) glow = 1.0;
  else if (k == 8) metal = 1.0;
  else if (k >= 1 && k <= 6) {
    vec3 t = bahan(k, vL, normalize(vLN), g);
    alb *= 0.36 + t.r * 1.62;
    vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N) + 1e-4), B = cross(N, T);
    N = normalize(N + (T * g.x + B * g.y) * (k == 6 ? 0.4 : 1.35));
  }
  float wet = uWet * smoothstep(-0.2, 0.6, N.y) * 0.8;
  alb *= mix(1.0, 0.62, wet);
  #ifdef STATIC_MOSS
  if (k == 2) alb = mix(alb, vec3(0.075, 0.115, 0.032), smoothstep(0.55, 0.95, N.y) * smoothstep(0.48, 0.72, texture2D(tNoise, vP.xz * 0.11 + vP.y * 0.07).r) * 0.75);
  #endif
  float sun = vS.x;
  if (sun > 0.01) sun *= shadowAt(vP, normalize(vN), gl_FragCoord.xy);
  float ao = vS.y * 0.55 + 0.45;
  vec3 col = lightSurface(alb, N, V, vP, sun, ao, uRim > 0.0 ? 0.24 : 0.06, uRim > 0.0 ? 0.10 : 0.0);
  vec3 H = normalize(V + uSunDir);
  if (metal > 0.5) {
    vec3 R = reflect(-V, N);
    vec3 env = mix(uAmbGnd * 1.6, skyGrad(vec3(R.x, abs(R.y), R.z)), smoothstep(-0.25, 0.25, R.y));
    col = col * 0.55 + alb * env * 1.5 + alb * uSunCol * pow(sat(dot(N, H)), 48.0) * 3.4 * sun;
  } else if (wet > 0.02) {
    col += uSunCol * pow(sat(dot(N, H)), 60.0) * wet * 0.5 * sun + skyGrad(reflect(-V, N)) * wet * 0.10 * pow(1.0 - sat(dot(N, V)), 3.0);
  }
  if (uRim > 0.0) {
    float r = pow(1.0 - sat(dot(N, V)), 3.2);
    col += (uAmbSky * 0.55 + uSunCol * 0.22 * sun * sat(dot(N, uSunDir) + 0.6)) * r * uRim * (0.35 + alb);
  }
  if (glow > 0.5) {
    float f = 0.90 + 0.10 * sin(uTime * 7.0 + vP.x * 3.0) * sin(uTime * 11.3 + vP.z);
    col = mix(col, alb * f * 4.6, uEmit);
  }
  col = mix(col, vec3(2.3, 1.55, 0.95), uFlashHit * uFlashHit * 0.5);
  if (uDissolve > 0.0) col += vec3(5.0, 1.7, 0.35) * smoothstep(0.10, 0.0, texture2D(tNoise, vL.xy * 0.9 + vL.z * 0.4).r - uDissolve);
  gl_FragColor = vec4(applyFog(col, vP, cameraPosition), 1.0);
  #endif
}`;

export interface MatOptions {
  inst?: boolean;
  texK?: number;
  rim?: number;
  glow?: { value: number };
  side?: THREE.Side;
  wave?: number;
  /** [frekuensi, amplitudo] kepakan sayap. */
  flap?: [number, number];
  moss?: boolean;
  tint?: THREE.Color;
}

export const bahanTex: { value: THREE.Texture | null } = { value: null };

/** Sepasang material: utama dan kedalaman (untuk bayangan) dengan uniform bersama. */
export function makeMaterial(o: MatOptions): { main: THREE.ShaderMaterial; depth: THREE.ShaderMaterial; uniforms: Uniforms } {
  const uniforms = shared({
    tBahan: bahanTex,
    uEmit: o.glow ?? { value: 1 },
    uTexK: { value: o.texK ?? 1 },
    uRim: { value: o.rim ?? 0 },
    uTint: { value: o.tint ?? new THREE.Color(1, 1, 1) },
    uFlashHit: { value: 0 },
    uDissolve: { value: 0 },
    uRest: { value: new THREE.Matrix4() },
    uWaveAmp: { value: o.wave ?? 0 },
  });
  const defines: Record<string, string | number> = { ...DEFS };
  if (o.inst) defines.INST = 1;
  if (o.moss) defines.STATIC_MOSS = 1;
  if (o.wave) defines.WAVE = 1;
  if (o.flap) {
    defines.FLAP = o.flap[0].toFixed(1);
    defines.FLAPAMP = o.flap[1].toFixed(2);
  }
  const mk = (extra: Record<string, number>) =>
    new THREE.ShaderMaterial({ vertexShader: COMMON + VERT, fragmentShader: COMMON + SHADOW + MAT + FRAG, uniforms, defines: { ...defines, ...extra }, side: o.side ?? THREE.FrontSide });
  const depth = mk({ DEPTH: 1 });
  depth.side = THREE.DoubleSide;
  return { main: mk({}), depth, uniforms };
}

import * as THREE from 'three';

/** Uniform yang dipakai bersama oleh semua material dunia. */
export const U = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3) },
  uSunCol: { value: new THREE.Color(3, 2.8, 2.4) },
  uSunTrue: { value: new THREE.Vector3(0.4, 0.8, 0.3) },
  uSunAng: { value: 0.6 },
  uAmbSky: { value: new THREE.Color(0.5, 0.65, 0.9) },
  uAmbGnd: { value: new THREE.Color(0.25, 0.22, 0.18) },
  uZen: { value: new THREE.Color(0.1, 0.3, 0.7) },
  uHor: { value: new THREE.Color(0.6, 0.8, 0.9) },
  uGlow: { value: new THREE.Color(1, 0.8, 0.5) },
  uNight: { value: 0 },
  uFog: { value: new THREE.Vector4(0.00042, 0.006, 0, 0) },
  uWind: { value: new THREE.Vector4(0.8, 0.6, 1, 0) },
  uWet: { value: 0 },
  uSea: { value: 1 },
  uCloud: { value: new THREE.Vector4(0.45, 0, 0, 1) },
  uEclipse: { value: 0 },
  uFlash: { value: 0 },
  uPlayer: { value: new THREE.Vector3() },
  uLampPos: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -999, 0, 1)) },
  uLampCol: { value: Array.from({ length: 6 }, () => new THREE.Color(0, 0, 0)) },
  tHeight: { value: null as THREE.Texture | null },
  tNrm: { value: null as THREE.Texture | null },
  tReg: { value: null as THREE.Texture | null },
  tSurf: { value: null as THREE.Texture | null },
  tLight: { value: null as THREE.Texture | null },
  tNoise: { value: null as THREE.Texture | null },
  tClouds: { value: null as THREE.Texture | null },
  tDetail: { value: null as THREE.Texture | null },
  tWater: { value: null as THREE.Texture | null },
  tShadow0: { value: null as THREE.Texture | null },
  tShadow1: { value: null as THREE.Texture | null },
  uShadowM0: { value: new THREE.Matrix4() },
  uShadowM1: { value: new THREE.Matrix4() },
  uShadowOn: { value: 1 },
};
export type Uniforms = Record<string, { value: unknown }>;

/** Definisi preprocessor menurut kualitas; diisi sebelum material dibuat. */
export const DEFS: Record<string, string | number> = { CASCADES: 2, PCF: 5, LAMPS: 6 };

export const COMMON = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DArray;
precision highp sampler2DShadow;
#define PI 3.14159265
#define HALF 1536.0
#define SIZE 3072.0
#define CELL 1.5
#define ORIGIN (-1535.25)
uniform float uTime, uSunAng, uNight, uWet, uSea, uEclipse, uFlash;
uniform vec3 uSunDir, uSunCol, uSunTrue, uAmbSky, uAmbGnd, uZen, uHor, uGlow, uPlayer;
uniform vec4 uFog, uWind, uCloud;
uniform vec4 uLampPos[LAMPS];
uniform vec3 uLampCol[LAMPS];
uniform sampler2D tHeight, tNrm, tReg, tSurf, tLight, tNoise, tClouds;
float sat(float x){ return clamp(x, 0.0, 1.0); }
vec2 worldUv(vec2 p){ return (p + HALF) / SIZE; }
float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

/** Tinggi medan, sama persis dengan fisika di Rust. */
float terrainH(vec2 p){
  vec2 f = clamp((p - ORIGIN) / CELL, 0.0, 2046.998);
  ivec2 i = ivec2(f); vec2 u = f - vec2(i);
  float b = texelFetch(tHeight, i + ivec2(1,0), 0).r;
  float c = texelFetch(tHeight, i + ivec2(0,1), 0).r;
  if (u.x + u.y <= 1.0) { float a = texelFetch(tHeight, i, 0).r; return a + (b-a)*u.x + (c-a)*u.y; }
  float d = texelFetch(tHeight, i + ivec2(1,1), 0).r;
  return d + (c-d)*(1.0-u.x) + (b-d)*(1.0-u.y);
}
vec3 terrainN(vec2 uv){
  vec2 n = texture2D(tNrm, uv).rg * 2.0 - 1.0039;
  return normalize(vec3(n.x, sqrt(max(0.02, 1.0 - dot(n,n))), n.y));
}

/** Matahari terhalang gunung? Dipanggang untuk seluruh lintasan harian. */
float mountainSun(vec4 l){
  float r = smoothstep(l.r - 0.022, l.r + 0.030, uSunAng);
  float s = smoothstep(l.g - 0.022, l.g + 0.030, 2.0 - uSunAng);
  return r * s;
}
float cloudShade(vec2 p){
  vec2 uv = p * 0.00042 + uCloud.yz * 0.16;
  float c = texture2D(tClouds, uv).r * 0.75 + texture2D(tClouds, uv * 2.7 + 0.3).g * 0.25;
  return 1.0 - smoothstep(1.0 - uCloud.x, 1.16 - uCloud.x, c) * 0.62 * uCloud.w;
}

vec3 skyGrad(vec3 rd){
  float y = max(rd.y, 0.0);
  vec3 c = mix(uHor, uZen, 1.0 - exp(-y * 3.4));
  float sd = max(dot(rd, uSunTrue), 0.0);
  float low = exp(-y * 2.6);
  c += uGlow * (pow(sd, 5.0) * 0.30 * low + pow(sd, 48.0) * 0.42);
  return c;
}
vec3 fogColor(vec3 rd){
  vec3 d = normalize(vec3(rd.x, max(rd.y, 0.0) * 0.6 + 0.02, rd.z));
  return skyGrad(d) * 0.96;
}
vec4 fogAmount(vec3 P, vec3 cam){
  vec3 d = P - cam; float l = length(d); vec3 rd = d / max(l, 1e-4);
  float b = uFog.y; float k = rd.y * b * l;
  float h = abs(k) > 1e-4 ? (1.0 - exp(-k)) / k : 1.0;
  float f = uFog.x * l * exp(-max(cam.y, 0.0) * b) * h;
  // Kabut lali yang menggantung di Pulau Kabut.
  vec2 kc = vec2(1090.0, -720.0);
  float near = smoothstep(420.0, 150.0, distance(P.xz, kc));
  f += near * uFog.z * smoothstep(90.0, 0.0, P.y) * sat(l / 120.0);
  return vec4(rd, 1.0 - exp(-f));
}
vec3 applyFog(vec3 c, vec3 P, vec3 cam){
  vec4 f = fogAmount(P, cam);
  return mix(c, fogColor(f.xyz), f.w);
}
`;

export const SHADOW = /* glsl */ `
uniform sampler2DShadow tShadow0, tShadow1;
uniform mat4 uShadowM0, uShadowM1;
uniform float uShadowOn;
const vec2 POI[9] = vec2[9](vec2(0.0), vec2(-0.75,0.35), vec2(0.66,0.62), vec2(0.30,-0.80), vec2(-0.45,-0.62), vec2(0.95,-0.20), vec2(-0.15,0.95), vec2(-0.98,-0.25), vec2(0.10,0.45));
float shTap(sampler2DShadow t, vec3 s, float r, float a){
  float c = cos(a), n = sin(a); mat2 m = mat2(c, n, -n, c); float v = 0.0;
  for (int i = 0; i < PCF; i++) v += texture(t, vec3(s.xy + m * POI[i] * r, s.z));
  return v / float(PCF);
}
float shadowAt(vec3 P, vec3 N, vec2 px){
  if (uShadowOn < 0.5) return 1.0;
  float a = ign(px) * 6.283;
  vec3 s = (uShadowM0 * vec4(P + N * 0.045, 1.0)).xyz;
  vec2 e = abs(s.xy - 0.5);
  float m = max(e.x, e.y);
  if (m < 0.49 && s.z < 1.0) {
    float v = shTap(tShadow0, s, 0.0011, a);
    #if CASCADES > 1
    if (m > 0.42) {
      vec3 q = (uShadowM1 * vec4(P + N * 0.16, 1.0)).xyz;
      v = mix(v, shTap(tShadow1, q, 0.0010, a), (m - 0.42) / 0.07);
    }
    #else
    v = mix(v, 1.0, smoothstep(0.40, 0.49, m));
    #endif
    return v;
  }
  #if CASCADES > 1
  vec3 q = (uShadowM1 * vec4(P + N * 0.16, 1.0)).xyz;
  vec2 f = abs(q.xy - 0.5); float k = max(f.x, f.y);
  if (k < 0.5 && q.z < 1.0) return mix(shTap(tShadow1, q, 0.0010, a), 1.0, smoothstep(0.42, 0.5, k));
  #endif
  return 1.0;
}
vec3 lamps(vec3 P, vec3 N, float wrap){
  vec3 s = vec3(0.0);
  for (int i = 0; i < LAMPS; i++) {
    vec3 d = uLampPos[i].xyz - P; float l2 = dot(d, d); float r = uLampPos[i].w;
    if (l2 > r * r) continue;
    float l = sqrt(l2); float k = 1.0 - l / r;
    s += uLampCol[i] * k * k * sat((dot(N, d) / l + wrap) / (1.0 + wrap));
  }
  return s;
}
/** Pencahayaan utama: matahari lembut, langit, pantulan tanah, lampu. */
vec3 lightSurface(vec3 alb, vec3 N, vec3 V, vec3 P, float sun, float ao, float wrap, float trans){
  float nl = dot(N, uSunDir);
  float d = sat((nl + wrap) / (1.0 + wrap));
  d = d * d * (3.0 - 2.0 * d) * 0.35 + d * 0.65;
  vec3 c = uSunCol * (d * sun);
  c += uSunCol * trans * sun * (pow(sat(dot(-V, uSunDir)), 3.0) * 0.85 + sat(-nl) * 0.35);
  float up = N.y * 0.5 + 0.5;
  // Cahaya langit plus pantulan matahari dari tanah sekitar, supaya bayangan tetap terbaca.
  c += (mix(uAmbGnd, uAmbSky, up) * 1.55 + uSunCol * vec3(0.060, 0.058, 0.040) * (1.25 - up * 0.5)) * ao;
  c += lamps(P, N, wrap * 0.5 + 0.25) * (0.5 + 0.5 * ao);
  return alb * c;
}
`;

/** Warna dasar tanah; dipakai medan dan rumput supaya menyatu. */
export const GROUND = /* glsl */ `
const vec3 C_GRASS = vec3(0.150, 0.262, 0.042);
const vec3 C_GRASS2 = vec3(0.226, 0.316, 0.060);
const vec3 C_JUNGLE = vec3(0.076, 0.176, 0.036);
const vec3 C_DRY = vec3(0.520, 0.352, 0.106);
const vec3 C_HIGH = vec3(0.140, 0.236, 0.082);
const vec3 C_ASH = vec3(0.070, 0.062, 0.064);
const vec3 C_PADDY = vec3(0.205, 0.400, 0.034);
const vec3 C_GOLD = vec3(0.600, 0.400, 0.070);
vec3 grassColor(vec4 reg, vec3 n1, vec3 n2, float y){
  vec3 g = mix(C_GRASS, C_GRASS2, sat(n1.r * 1.35 - 0.22));
  g = mix(g, C_HIGH * (0.8 + 0.5 * n1.g), reg.a);
  g = mix(g, C_JUNGLE * (0.75 + 0.6 * n1.g), reg.r * 0.85);
  g = mix(g, mix(C_DRY, C_DRY * vec3(0.80, 0.92, 0.72), n1.g), reg.g * sat(0.72 + n2.r * 0.5));
  g = mix(g, C_ASH * (0.8 + 0.7 * n2.g), sat(reg.b * 1.25 - 0.1));
  return g * (0.84 + 0.32 * n2.r);
}
vec3 paddyColor(float kind, float n){
  if (kind < 0.33) return mix(C_PADDY, vec3(0.09, 0.075, 0.045), 0.62);
  return kind < 0.72 ? C_PADDY * (0.85 + 0.35 * n) : C_GOLD * (0.85 + 0.35 * n);
}
`;

export function shared(extra: Uniforms = {}): Uniforms {
  return { ...(U as unknown as Uniforms), ...extra };
}

/** Frustum menjadi 6 bidang (a, b, c, d) untuk Rust. */
const _m = new THREE.Matrix4();
const _f = new THREE.Frustum();
const _p = new Float32Array(24);
export function frustumPlanes(cam: THREE.Camera): Float32Array {
  _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  _f.setFromProjectionMatrix(_m);
  _f.planes.forEach((p, i) => {
    _p[i * 4] = p.normal.x;
    _p[i * 4 + 1] = p.normal.y;
    _p[i * 4 + 2] = p.normal.z;
    _p[i * 4 + 3] = p.constant;
  });
  return _p;
}

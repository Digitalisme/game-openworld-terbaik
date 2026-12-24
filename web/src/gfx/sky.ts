import * as THREE from 'three';
import { COMMON, DEFS, U, shared } from './common';

const VERT = /* glsl */ `
varying vec3 vD;
void main(){
  vD = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww;
}`;

const FRAG = /* glsl */ `
varying vec3 vD;
uniform vec3 uMoonDir;

#ifdef HALUS
/** Cuplikan B-spline kubik lewat empat cuplikan bilinear: awan yang diperbesar tetap mulus. */
float cloudR(vec2 uv){
  vec2 n = vec2(512.0), dx = dFdx(uv), dy = dFdy(uv);
  if (max(dot(dx, dx), dot(dy, dy)) * n.x * n.x > 0.6) return textureGrad(tClouds, uv, dx, dy).r;
  vec2 p = uv * n - 0.5, i = floor(p), f = p - i;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w3 = f * f * f / 6.0;
  vec2 w1 = 2.0 / 3.0 - 0.5 * f * f * (2.0 - f);
  vec2 g0 = w0 + w1, g1 = 1.0 - g0;
  vec2 h0 = (i - 0.5 + w1 / g0) / n, h1 = (i + 1.5 + w3 / g1) / n;
  return (textureLod(tClouds, h0, 0.0).r * g0.x + textureLod(tClouds, vec2(h1.x, h0.y), 0.0).r * g1.x) * g0.y
       + (textureLod(tClouds, vec2(h0.x, h1.y), 0.0).r * g0.x + textureLod(tClouds, h1, 0.0).r * g1.x) * g1.y;
}
#else
#define cloudR(p) texture2D(tClouds, p).r
#endif
/** Ketebalan awan; det = serpihan halus di tepinya. */
float cloudD(vec2 uv, float cover, out float det){
  float a = cloudR(uv);
  // Serpihan diputar agar tidak pernah sejajar dengan bentuk besarnya.
  vec2 q = mat2(0.80, 0.60, -0.60, 0.80) * uv;
  det = texture2D(tClouds, q * 3.7 + vec2(0.13, 0.41) + uCloud.yz * 0.5).g;
#ifdef HALUS
  det = det * 0.68 + texture2D(tClouds, q.yx * 10.3 - uCloud.zy * 0.8).g * 0.32;
#endif
  float b = a + (det - 0.52) * 0.36 * (1.0 - a * 0.75);
  return smoothstep(1.0 - cover, 1.26 - cover * 0.86, b);
}
float cloudS(vec2 uv, float cover){
  return smoothstep(1.0 - cover, 1.34 - cover * 0.86, texture2D(tClouds, uv).r);
}

void main(){
  vec3 rd = normalize(vD);
  vec3 c = skyGrad(rd);
  float y = max(rd.y, 0.0);

  // Bintang dan sabuk galaksi.
  if (uNight > 0.02 && rd.y > -0.02) {
    vec3 q = rd * 210.0; vec3 id = floor(q); vec3 f = fract(q) - 0.5;
    float h = hash12(id.xy + id.z * 17.31);
    float tw = 0.65 + 0.35 * sin(uTime * (1.5 + 4.0 * h) + h * 60.0);
    float star = step(0.9835, h) * smoothstep(0.34, 0.0, length(f)) * tw;
    float band = pow(sat(1.0 - abs(dot(rd, normalize(vec3(0.55, 0.35, -0.75)))) * 2.3), 2.0);
    float neb = texture2D(tClouds, rd.xz * 0.9 + rd.y * 0.35).r;
    float dense = step(0.952, h) * smoothstep(0.24, 0.0, length(f)) * band * 0.7;
    vec3 tint = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.82, 0.62), fract(h * 91.7));
    c += (tint * (star * 2.2 + dense) + vec3(0.055, 0.060, 0.105) * band * (0.35 + neb)) * uNight * smoothstep(0.0, 0.22, rd.y);
    // Bulan.
    float md = dot(rd, uMoonDir);
    float disc = smoothstep(0.99930, 0.99950, md);
    vec2 muv = (rd.xz - uMoonDir.xz) * 9.0;
    float crater = texture2D(tNoise, muv * 0.5 + 0.5).r;
    c += vec3(0.95, 0.97, 1.05) * disc * (1.25 + 0.9 * crater) * uNight * 1.9;
    c += vec3(0.30, 0.40, 0.62) * pow(sat(md), 380.0) * 0.55 * uNight + vec3(0.10, 0.15, 0.28) * pow(sat(md), 18.0) * 0.30 * uNight;
  }

  // Matahari; saat gerhana tertelan cakram gelap berkorona.
  float sd = dot(rd, uSunTrue);
  float day = smoothstep(-0.10, 0.02, uSunTrue.y);
  float disc = smoothstep(0.99955, 0.99975, sd);
  c += uSunCol * disc * 9.0 * day * (1.0 - uEclipse);
  if (uEclipse > 0.01) {
    float k = acos(min(sd, 1.0));
    float ang = atan(rd.y - uSunTrue.y, dot(rd - uSunTrue, normalize(cross(uSunTrue, vec3(0.0, 1.0, 0.0)))));
    float ray = 0.6 + 0.4 * texture2D(tNoise, vec2(ang * 0.32, uTime * 0.01)).r;
    c += vec3(1.0, 0.34, 0.12) * exp(-max(k - 0.052, 0.0) * 17.0 / ray) * 1.9 * uEclipse;
    c = mix(c, vec3(0.012, 0.004, 0.008), smoothstep(0.0545, 0.0515, k) * uEclipse);
  }

  // Awan: sirus tinggi lalu kumulus yang disinari dari arah matahari.
  if (rd.y > 0.012) {
    float inv = 1.0 / (rd.y + 0.055);
    float fade = smoothstep(0.012, 0.16, rd.y);
    vec2 cu = rd.xz * inv * 0.16 + uCloud.yz * 0.35;
    float ci = texture2D(tClouds, cu * vec2(0.6, 1.0)).b;
    ci = smoothstep(0.50, 1.0, ci) * 0.34 * fade;
    c = mix(c, uSunCol * 0.24 + uAmbSky * 0.70 + uGlow * pow(sat(sd), 5.0) * 0.4, ci);

    vec2 uv = rd.xz * inv * 0.047 + uCloud.yz;
    float det;
    float dn = cloudD(uv, uCloud.x, det);
    if (dn > 0.003) {
      // Bayangan diri: telusuri ketebalan ke arah matahari dalam empat langkah.
      vec2 ld = normalize(uSunDir.xz + 1e-4) * (0.007 + 0.016 * (1.0 - uSunDir.y));
      float od = cloudS(uv + ld * 0.5, uCloud.x) * 0.9 + cloudS(uv + ld * 1.2, uCloud.x) * 0.8 + cloudS(uv + ld * 2.3, uCloud.x) * 0.6 + cloudS(uv + ld * 4.0, uCloud.x) * 0.4;
      float lit = exp(-od * 0.95);
      float body = smoothstep(0.0, 0.85, dn);
      // Dasar awan lebih gelap bila dilihat dari bawah, puncaknya terang.
      float under = body * (0.35 + 0.65 * rd.y);
      vec3 sunc = uSunCol * (0.12 + 0.62 * lit) * (0.88 + 0.24 * det);
      vec3 shade = uAmbSky * 0.80 + uHor * 0.20;
      vec3 cc = shade * (0.96 - 0.44 * under) + sunc * (1.0 - 0.42 * under);
      cc += uSunCol * pow(sat(sd), 10.0) * (1.0 - body) * 0.95;
      cc = mix(cc, cc * vec3(0.40, 0.44, 0.52), sat(uCloud.x * 2.0 - 1.15));
      c = mix(c, cc + uFlash * 1.6, smoothstep(0.0, 0.55, dn) * fade * 0.98);
    }
  }
  // Garis cakrawala menyatu dengan kabut.
  c = mix(fogColor(rd), c, smoothstep(-0.015, 0.075, rd.y));
  c += uFlash * 0.22;
  gl_FragColor = vec4(c, 1.0);
}`;

export class Sky {
  readonly mesh: THREE.Mesh;
  readonly moon = new THREE.Vector3(0, 1, 0);

  constructor() {
    const g = new THREE.IcosahedronGeometry(1, 3);
    const m = new THREE.ShaderMaterial({
      vertexShader: COMMON + VERT,
      fragmentShader: COMMON + FRAG,
      uniforms: shared({ uMoonDir: { value: this.moon } }),
      defines: { ...DEFS, ...(DEFS.CASCADES === 2 ? { HALUS: 1 } : {}) },
      side: THREE.BackSide,
      depthWrite: false,
      depthFunc: THREE.LessEqualDepth,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }
}

type C3 = [number, number, number];
interface Key {
  e: number;
  sun: C3;
  zen: C3;
  hor: C3;
  glow: C3;
  amb: C3;
  gnd: C3;
}
/** Palet langit menurut tinggi matahari (sin elevasi). Warna linear. */
const KEYS: Key[] = [
  { e: -0.30, sun: [0.20, 0.29, 0.52], zen: [0.006, 0.012, 0.040], hor: [0.026, 0.050, 0.108], glow: [0.0, 0.0, 0.0], amb: [0.060, 0.098, 0.205], gnd: [0.020, 0.028, 0.050] },
  { e: -0.12, sun: [0.12, 0.15, 0.28], zen: [0.018, 0.030, 0.096], hor: [0.150, 0.110, 0.190], glow: [0.42, 0.15, 0.10], amb: [0.095, 0.120, 0.235], gnd: [0.035, 0.036, 0.060] },
  { e: 0.00, sun: [1.35, 0.42, 0.14], zen: [0.052, 0.092, 0.255], hor: [0.62, 0.29, 0.19], glow: [1.60, 0.58, 0.20], amb: [0.190, 0.200, 0.340], gnd: [0.100, 0.070, 0.070] },
  { e: 0.13, sun: [2.65, 1.32, 0.52], zen: [0.082, 0.185, 0.460], hor: [0.68, 0.47, 0.32], glow: [1.45, 0.78, 0.34], amb: [0.285, 0.330, 0.485], gnd: [0.170, 0.125, 0.092] },
  { e: 0.36, sun: [3.05, 2.30, 1.42], zen: [0.072, 0.232, 0.600], hor: [0.47, 0.62, 0.70], glow: [0.66, 0.52, 0.34], amb: [0.330, 0.450, 0.640], gnd: [0.200, 0.172, 0.120] },
  { e: 0.85, sun: [3.15, 2.80, 2.18], zen: [0.052, 0.205, 0.590], hor: [0.40, 0.62, 0.77], glow: [0.36, 0.34, 0.28], amb: [0.360, 0.500, 0.700], gnd: [0.215, 0.196, 0.140] },
];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Setel seluruh cahaya dunia.
 * @param hour jam permainan 0..24
 * @param storm 0 cerah .. 1 badai
 * @param eclipse 0..1 gerhana Buto Kala
 */
export function setSky(sky: Sky, hour: number, storm: number, eclipse: number): void {
  const TILT = 0.52;
  const a = ((hour - 6) / 12) * Math.PI;
  const dir = (ang: number, v: THREE.Vector3) => v.set(Math.cos(ang), Math.sin(ang) * Math.cos(TILT), Math.sin(ang) * Math.sin(TILT)).normalize();
  dir(a, U.uSunTrue.value);
  dir(a + Math.PI, sky.moon);
  if (eclipse > 0) {
    // Saat pertarungan terakhir matahari dipaku di atas kawah.
    const v = new THREE.Vector3(0.12, 0.62, -0.78).normalize();
    U.uSunTrue.value.lerp(v, eclipse).normalize();
  }
  const e = U.uSunTrue.value.y;
  let i = 0;
  while (i < KEYS.length - 2 && e > KEYS[i + 1].e) i++;
  const k0 = KEYS[i];
  const k1 = KEYS[i + 1];
  const t = Math.min(1, Math.max(0, (e - k0.e) / (k1.e - k0.e)));
  const night = Math.min(1, Math.max(0, (0.04 - e) / 0.2));
  const isMoon = e < -0.02;
  const g = storm * 0.72;
  const set = (u: { value: THREE.Color }, key: keyof Omit<Key, 'e'>, gray: number, dim: number) => {
    const p = k0[key];
    const q = k1[key];
    let r = mix(p[0], q[0], t);
    let gg = mix(p[1], q[1], t);
    let b = mix(p[2], q[2], t);
    const l = r * 0.3 + gg * 0.5 + b * 0.2;
    r = mix(r, l * 0.92, gray) * dim;
    gg = mix(gg, l * 0.98, gray) * dim;
    b = mix(b, l * 1.08, gray) * dim;
    // Gerhana: dunia merah tembaga gelap.
    if (eclipse > 0) {
      const m = r * 0.35 + gg * 0.4 + b * 0.25;
      const lift = key === 'zen' || key === 'hor' ? 0.55 : 1;
      r = mix(r, m * 1.05 * lift, eclipse);
      gg = mix(gg, m * 0.42 * lift, eclipse);
      b = mix(b, m * 0.36 * lift, eclipse);
    }
    u.value.setRGB(r, gg, b);
  };
  set(U.uSunCol, 'sun', g, 1 - storm * 0.88);
  set(U.uZen, 'zen', g, 1 - storm * 0.42);
  set(U.uHor, 'hor', g, 1 - storm * 0.38);
  set(U.uGlow, 'glow', g, 1 - storm * 0.9);
  set(U.uAmbSky, 'amb', g, 1 - storm * 0.18);
  set(U.uAmbGnd, 'gnd', g, 1 - storm * 0.30);
  // Senja: matahari sudah hilang dan bulan belum terang. Langit yang menyala menggantikan keduanya,
  // supaya peralihannya tidak lebih gelap daripada malam.
  const dusk = Math.exp(-(((e + 0.05) / 0.08) ** 2)) * (1 - eclipse);
  U.uAmbSky.value.multiplyScalar(1 + 0.85 * dusk);
  U.uAmbGnd.value.multiplyScalar(1 + 1.1 * dusk);
  U.uNight.value = Math.max(night * (1 - storm * 0.8), eclipse * 0.7);
  U.uEclipse.value = eclipse;
  // Cahaya kunci berpindah ke bulan saat malam, diredupkan di peralihan.
  const key = U.uSunDir.value;
  if (isMoon) {
    key.copy(sky.moon);
    U.uSunCol.value.multiplyScalar(Math.min(1, Math.max(0, (-0.02 - e) / 0.10)));
    U.uSunAng.value = (((hour + 6) % 24) / 12) * 2;
  } else {
    key.copy(U.uSunTrue.value);
    U.uSunCol.value.multiplyScalar(Math.min(1, Math.max(0, (e + 0.02) / 0.06)));
    U.uSunAng.value = eclipse > 0.3 ? 1.0 : ((hour - 6) / 12) * 2;
  }
  if (key.y < 0.06) {
    key.y = 0.06;
    key.normalize();
  }
}

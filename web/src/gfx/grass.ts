import * as THREE from 'three';
import { COMMON, DEFS, GROUND, SHADOW, shared } from './common';

/**
 * Rumput tanpa biaya CPU: tiap helai punya posisi tetap di dunia (modulo petak)
 * dan membaca tinggi, biome, serta cahaya langsung dari tekstur.
 */
const VERT = /* glsl */ `
attribute vec4 aSeed;
uniform float uR, uIn, uW;
uniform vec2 uC;
varying vec3 vC; varying vec3 vP; varying vec3 vN; varying float vT; varying vec2 vS;
void main(){
  float L = uR * 2.0;
  vec2 base = aSeed.xy * L;
  vec2 p = uC + mod(base - uC, L) - uR;
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  vec2 rel = p - uC;
  float d = length(rel);
  if (d > uR || d < uIn * 0.72) return;
  vec4 clip = projectionMatrix * viewMatrix * vec4(p.x, uPlayer.y, p.y, 1.0);
  if (d > 9.0 && (abs(clip.x) > clip.w * 1.25 + 3.0 || clip.w < -2.0)) return;
  vec2 uv = worldUv(p);
  vec4 surf = texture2D(tSurf, uv);
  vec4 reg = texture2D(tReg, uv);
  vec3 n1 = texture2D(tNoise, p * 0.0052).rgb;
  vec3 n2 = texture2D(tNoise, p * 0.037).rgb;
  vec3 Ng = terrainN(uv);
  vec4 lit = texture2D(tLight, uv);
  float paddy = smoothstep(0.45, 0.6, surf.a);
  float kind = lit.a;
  float dens = (1.0 - smoothstep(0.22, 0.5, surf.r)) * (1.0 - smoothstep(0.18, 0.42, surf.g)) * (1.0 - smoothstep(0.1, 0.35, surf.b));
  dens *= smoothstep(0.72, 0.84, Ng.y);
  dens *= 1.0 - smoothstep(0.25, 0.6, reg.b);
  dens *= mix(1.0, 0.35 + n2.g, reg.r * 0.7);
  dens *= smoothstep(0.10, 0.42, n2.r + 0.12 + reg.g * 0.3);
  dens = mix(dens, kind < 0.33 ? 0.16 : 1.0, paddy);
  float r = aSeed.z;
  if (r > dens) return;
  float y = terrainH(p);
  if (y < 0.55) return;

  float fade = smoothstep(uR, uR * 0.62, d) * smoothstep(uIn * 0.72, uIn + 0.01, d);
  float tall = mix(0.34 + 0.26 * n2.b, 0.60 + 0.34 * n2.b, reg.g);
  tall = mix(tall, 0.30, reg.r * 0.4);
  tall = mix(tall, kind < 0.33 ? 0.24 : (kind < 0.72 ? 0.58 : 0.72), paddy);
  float h = tall * (0.62 + 0.76 * aSeed.w) * fade;
  float t = position.y;
  float w = uW * mix(1.0, 0.8, reg.g) * (1.0 + 1.35 * smoothstep(uR * 0.2, uR, d)) * (1.0 - t * t * 0.92);

  // Bunga liar: tangkai tipis dengan kepala berbentuk layangan, tumbuh berkelompok.
  float lot = fract(r * 57.3 + aSeed.w * 13.1);
  float fl = step(0.998 - 0.048 * smoothstep(0.46, 0.68, n2.g), lot) * (1.0 - paddy) * (1.0 - reg.g) * step(d, 26.0);
  float head = fl * step(0.89, position.z);
  t = mix(t, position.z, fl);
  w = mix(w, position.z > 0.90 && position.z < 0.97 ? 0.027 : 0.005, fl);
  h *= 1.0 + 0.10 * fl;

  float a = aSeed.w * 6.283 + r * 40.0;
  vec2 side = vec2(cos(a), sin(a));
  // Angin: gulungan besar plus getar kecil.
  float gust = texture2D(tNoise, p * 0.011 - uWind.xy * uTime * 0.055).r;
  float sway = (gust - 0.32) * 1.5 * uWind.z + sin(uTime * 3.1 + p.x * 1.7 + p.y * 1.3 + a) * 0.09;
  vec2 bend = uWind.xy * sway + vec2(sin(a * 1.7), cos(a * 2.3)) * (0.30 - 0.16 * paddy);
  // Tersibak di sekitar pemain.
  vec2 away = p - uPlayer.xz; float ad = length(away);
  float push = smoothstep(1.15, 0.15, ad) * smoothstep(1.4, 0.0, abs(uPlayer.y - y));
  bend += away / max(ad, 0.05) * push * 1.5;
  h *= 1.0 - push * 0.42;
  // Rebahkan rumput tepat di depan lensa supaya pandangan tidak tertutup.
  h *= mix(0.12, 1.0, smoothstep(0.7, 3.0, distance(cameraPosition, vec3(p.x, y + 0.3, p.y))));
  float k = t * t;
  vec3 P = vec3(p.x, y - 0.03, p.y);
  P.xz += side * position.x * w + bend * k * h * 0.72;
  P.y += h * t * (1.0 - 0.26 * dot(bend, bend) * t);
  // Tebalkan helai yang menyamping dari kamera.
  vP = P; vT = t; vS = vec2(mountainSun(lit) * cloudShade(p), lit.b * (1.0 + 0.7 * reg.r));
  vN = normalize(mix(Ng, vec3(side.y * position.x * 0.7 + bend.x * 0.35, 1.0, -side.x * position.x * 0.7 + bend.y * 0.35), 0.45));
  vec3 c = grassColor(reg, n1, n2, y);
  c = mix(c, paddyColor(max(kind, 0.4), n2.r), paddy);
  vec3 tip = c * vec3(1.12, 1.22, 1.02) + vec3(0.004, 0.010, 0.0);
  c = mix(c * 0.56, tip, t * 0.94 + 0.06) * (0.76 + 0.40 * aSeed.w);
  // Tiap helai sedikit lebih kuning atau lebih biru daripada tetangganya.
  c *= mix(vec3(0.84, 1.00, 0.86), vec3(1.10, 1.02, 0.92), fract(aSeed.w * 7.7 + r * 3.1));
  // Satu kelompok hampir sewarna, seperti hamparan bunga sungguhan.
  float hue = fract(n1.r * 2.3 + n1.b * 1.7 + fract(r * 91.7) * 0.22);
  vec3 fc = hue < 0.30 ? vec3(0.78, 0.50, 0.08) : hue < 0.58 ? vec3(0.64, 0.60, 0.52) : hue < 0.82 ? vec3(0.62, 0.09, 0.12) : vec3(0.36, 0.19, 0.54);
  vC = mix(c, fc * (position.z > 0.97 ? 1.0 : 0.84), head);
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0);
}`;

const FRAG = /* glsl */ `
varying vec3 vC; varying vec3 vP; varying vec3 vN; varying float vT; varying vec2 vS;
void main(){
  vec3 V = normalize(cameraPosition - vP);
  float sun = vS.x;
  float d = distance(vP, cameraPosition);
  if (sun > 0.01) sun *= shadowAt(vP, vec3(0.0, 1.0, 0.0), gl_FragCoord.xy);
  vec3 col = lightSurface(vC, normalize(vN), V, vP, sun, vS.y * (0.42 + 0.58 * vT), 0.35, 0.75 * vT);
  gl_FragColor = vec4(applyFog(col, vP, cameraPosition), 1.0);
}`;

export class Grass {
  readonly mesh: THREE.Mesh;
  private c = { value: new THREE.Vector2() };
  private geo: THREE.InstancedBufferGeometry;

  constructor(count: number, inner: number, radius: number, width: number, segs: number) {
    const g = new THREE.InstancedBufferGeometry();
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i < segs; i++) {
      const t = i / segs;
      // Sumbu z menyimpan tinggi titik yang sama bila helai ini menjadi bunga.
      const f = i === 0 ? 0 : i === segs - 1 ? 0.92 : i === segs - 2 ? 0.84 : (i / (segs - 2)) * 0.84;
      pos.push(-1, t, f, 1, t, f);
      if (i < segs - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    pos.push(0, 1, 1);
    const l = (segs - 1) * 2;
    idx.push(l, l + 1, l + 2);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    // Kisi bergetar supaya rapat merata tanpa pola.
    const n = Math.floor(Math.sqrt(count));
    const s = new Float32Array(n * n * 4);
    let seed = 1234567;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) s.set([(i + rnd()) / n, (j + rnd()) / n, rnd(), rnd()], (j * n + i) * 4);
    // Acak urutannya: mengurangi jumlah helai lalu menipiskan padang secara merata, bukan memotong satu sisi.
    for (let i = n * n - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      for (let k = 0; k < 4; k++) [s[i * 4 + k], s[j * 4 + k]] = [s[j * 4 + k], s[i * 4 + k]];
    }
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 4));
    g.instanceCount = n * n;
    this.geo = g;
    const m = new THREE.ShaderMaterial({
      vertexShader: COMMON + GROUND + VERT,
      fragmentShader: COMMON + SHADOW + FRAG,
      uniforms: shared({ uR: { value: radius }, uIn: { value: inner }, uW: { value: width }, uC: this.c }),
      defines: { ...DEFS },
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
  }
  density(k: number): void {
    this.geo.instanceCount = Math.floor((this.geo.getAttribute('aSeed') as THREE.InstancedBufferAttribute).count * k);
  }
  get blades(): number {
    return this.geo.instanceCount;
  }
  update(x: number, z: number): void {
    this.c.value.set(x, z);
  }
}

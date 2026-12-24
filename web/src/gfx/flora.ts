import * as THREE from 'three';
import { Core } from '../core';
import { COMMON, DEFS, SHADOW, shared } from './common';
import type { Shadows } from './shadow';

/** Urutan harus sama dengan `enum K` di veg.rs. */
export const FLORA = ['kelapa', 'trembesi', 'meranti', 'pisang', 'bambu', 'cemara', 'lontar', 'kamboja', 'pohon_mati', 'semak', 'pakis', 'kembang', 'batu_besar', 'batu_kecil', 'batu_lava', 'karang', 'karang_kipas', 'lamun', 'teratai', 'kayu', 'jamur'];
/** (LOD0, LOD1, maksimum) dalam meter; sama dengan SPEC di veg.rs. */
const DIST: [number, number, number][] = [
  [55, 190, 1500], [60, 210, 1700], [60, 210, 1700], [45, 120, 420], [45, 150, 800], [55, 190, 1500], [55, 190, 1500], [45, 130, 600], [50, 160, 900],
  [34, 100, 260], [28, 75, 170], [30, 85, 200], [60, 200, 520], [30, 80, 190], [55, 180, 400], [26, 70, 130], [26, 70, 130], [24, 60, 100], [40, 90, 260], [35, 90, 220], [22, 50, 90],
];
const ROCK = new Set([12, 13, 14]);
const SEA = new Set([15, 16, 17]);

const VERT = /* glsl */ `
attribute vec4 iPos; attribute vec2 iVar; attribute vec4 color;
uniform vec4 uFade; uniform float uSway;
varying vec3 vP; varying vec3 vN; varying vec3 vC; varying vec2 vUv; varying vec3 vS; varying vec2 vF;
void main(){
  vUv = uv;
  float s = sin(iPos.w), c = cos(iPos.w);
  mat3 R = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
  vec3 P = R * (position * iVar.x);
  vec3 N = R * normal;
  float w = color.a;
  #ifndef ROCK
  // Ayunan besar mengikuti gulungan angin, getar kecil di ujung daun.
  float gust = texture2D(tNoise, iPos.xz * 0.004 - uWind.xy * uTime * 0.035).r;
  float ph = iPos.x * 0.37 + iPos.z * 0.29;
  float big = (gust - 0.25) * 0.9 * uWind.z + sin(uTime * 1.1 + ph) * 0.10;
  vec2 sw = uWind.xy * big * w * w * position.y * 0.055 * uSway;
  P.xz += sw * iVar.x;
  float fl = sin(uTime * 3.7 + ph * 5.0 + dot(position, vec3(2.3, 1.7, 2.9))) * 0.055 * w * (0.5 + uWind.z * 0.5) * uSway;
  P += vec3(fl, fl * 0.6, -fl);
  #endif
  #ifdef SEAFLOOR
  // Dari atas air pada sudut landai, yang terlihat hanya pantulan langit; karangnya menyusut ke dasar.
  if (cameraPosition.y > 0.0) P *= smoothstep(0.09, 0.26, cameraPosition.y / max(distance(cameraPosition.xz, iPos.xz), 0.1));
  #endif
  P += iPos.xyz;
  vP = P; vN = N;
  vec2 uvw = worldUv(iPos.xz);
  #ifdef DEPTH
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0);
  #else
  vec4 lit = texture2D(tLight, uvw), reg = texture2D(tReg, uvw);
  vS = vec3(mountainSun(lit) * cloudShade(iPos.xz), (lit.b * 0.7 + 0.3) * (1.0 + 0.4 * reg.r + 1.1 * reg.b), reg.b);
  vec3 col = color.rgb * color.rgb;
  #ifndef ROCK
  vec3 t = mix(vec3(0.80, 0.90, 0.78), vec3(1.22, 1.08, 0.86), iVar.y);
  t = mix(t, vec3(1.45, 1.10, 0.62), reg.g * 0.55);
  col *= mix(vec3(1.0), t, step(uv.y, 0.74));
  #else
  col *= 0.82 + 0.36 * iVar.y;
  col = mix(col, vec3(dot(col, vec3(0.4))) * vec3(0.50, 0.44, 0.45), smoothstep(0.35, 0.75, reg.b));
  #endif
  #ifdef KARANG
  // Empat warna karang; ujung cabangnya lebih muda daripada pangkalnya.
  vec3 kr = iVar.y < 0.30 ? vec3(2.70, 0.26, 0.46) : iVar.y < 0.55 ? vec3(2.80, 0.70, 0.10) : iVar.y < 0.78 ? vec3(1.90, 1.05, 0.14) : vec3(0.80, 0.30, 1.20);
  col = kr * mix(0.32, 1.0, sat(position.y * 1.1));
  #endif
  vC = col;
  float d = distance(cameraPosition, iPos.xyz);
  vF = vec2(smoothstep(uFade.x, uFade.y, d), smoothstep(uFade.z, uFade.w, d));
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0);
  #endif
}`;

const FRAG = /* glsl */ `
uniform sampler2D tLeaf; uniform sampler2DArray tDetail;
varying vec3 vP; varying vec3 vN; varying vec3 vC; varying vec2 vUv; varying vec3 vS; varying vec2 vF;
void main(){
  #ifdef ROCK
  float a = 1.0; vec3 tx = vec3(1.0);
  #else
  vec4 t = texture2D(tLeaf, vUv);
  vec2 dx = dFdx(vUv * 1024.0), dy = dFdy(vUv * 1024.0);
  float lvl = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
  float a = t.a * (1.0 + lvl * 0.28); vec3 tx = t.rgb * 1.18;
  #endif
  #ifdef DEPTH
  if (a < 0.42) discard;
  gl_FragColor = vec4(1.0);
  #else
  float dz = ign(gl_FragCoord.xy);
  if (dz >= vF.x || dz < vF.y) discard;
  // Batang dan daun di antara lensa dan tokoh menipis, supaya tokohnya tidak pernah tertutup.
  vec3 aim = uPlayer + vec3(0.0, 1.0, 0.0) - cameraPosition;
  float al = dot(aim, aim);
  if (al > 1.5 && al < 200.0) {
    vec3 fr = vP - cameraPosition;
    float s = dot(fr, aim) / al;
    vec3 off = fr - aim * s;
    // Yang jauh di bawah garis pandang, seperti batu di tanah, tidak menutupi apa-apa.
    float keep = smoothstep(0.30, mix(0.50, 1.15, sat(s)), length(off)) + smoothstep(0.82, 0.94, s) + smoothstep(-0.45, -0.75, off.y);
    // Yang menempel di lensa hilang seluruhnya, bukan menjadi titik-titik besar.
    if (s < 0.94 && dz > min(keep, smoothstep(0.7, 1.7, length(fr)))) discard;
  }
  #ifndef ROCK
  #ifdef A2C
  a = clamp((a - 0.45) / max(fwidth(a), 1e-4) + 0.5, 0.0, 1.0);
  if (a < 0.02) discard;
  #else
  if (a < 0.45) discard;
  #endif
  #endif
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
  vec3 alb = vC * tx; float leaf = 0.0;
  #ifdef ROCK
  vec3 w = pow(abs(N), vec3(4.0)); w /= w.x + w.y + w.z;
  vec3 r = texture(tDetail, vec3(vP.zy * 0.21, 3.0)).rgb * w.x + texture(tDetail, vec3(vP.xy * 0.21, 3.0)).rgb * w.z + texture(tDetail, vec3(vP.xz * 0.21, 3.0)).rgb * w.y;
  alb *= 0.42 + r.r * 1.35;
  N = normalize(N + vec3(r.g - 0.5, 0.0, r.b - 0.5) * 0.7);
  alb *= mix(1.0, 0.62, uWet * 0.7);
  #else
  leaf = vUv.y < 0.74 || vUv.x < 0.74 ? 1.0 : 0.0;
  #endif
  float sun = vS.x;
  if (sun > 0.01) sun *= shadowAt(vP, N * (1.0 - leaf * 0.5), gl_FragCoord.xy);
  vec3 col = lightSurface(alb, N, V, vP, sun, vS.y * (0.45 + 0.55 * sat(N.y * 0.5 + 0.6)), mix(0.08, 0.42, leaf), leaf * 0.62);
  #ifdef SEAFLOOR
  // Air menyerap warna hangat lebih dulu, lebih terasa bila dilihat dari permukaan.
  bool dry = cameraPosition.y > 0.0;
  col *= mix(vec3(1.0), dry ? vec3(0.20, 0.56, 0.60) : vec3(0.42, 0.80, 0.86), sat(-vP.y * (dry ? 0.36 : 0.16)));
  #endif
  gl_FragColor = vec4(applyFog(col, vP, cameraPosition), a);
  #endif
}`;

const CAP = 46000;

export class Flora {
  readonly group = new THREE.Group();
  private buf = new THREE.InstancedInterleavedBuffer(new Float32Array(CAP * 6), 6);
  private slots: { kind: number; lod: number; geo: THREE.InstancedBufferGeometry; mesh: THREE.Mesh }[] = [];
  private last = new THREE.Matrix4();
  private tick = 0;
  count = 0;
  /** Vektor pudar tiap ikatan, supaya jarak tampil bisa dipendekkan saat bermain. */
  private fades: { v: THREE.Vector4; base: number[] }[] = [];

  constructor(geos: Map<string, THREE.BufferGeometry>, leaf: THREE.Texture, private dist: number, private detail: number, private shadows: Shadows, a2c: boolean) {
    this.buf.setUsage(THREE.DynamicDrawUsage);
    FLORA.forEach((name, kind) => {
      for (let lod = 0; lod < 3; lod++) {
        const src = geos.get(`${name}_${lod}`);
        if (!src) continue;
        const geo = new THREE.InstancedBufferGeometry();
        for (const k of ['position', 'normal', 'uv', 'color']) geo.setAttribute(k, src.attributes[k]);
        geo.setIndex(src.index);
        const [d0, d1, dm] = DIST[kind];
        const [a, b, m] = [d0 * detail, d1 * detail, dm * dist];
        const fade = [
          [-2, -1, a * 0.88, a * 1.12],
          [a * 0.88, a * 1.12, b * 0.88, b * 1.12],
          [b * 0.88, b * 1.12, m * 0.84, m],
        ][lod];
        const v = new THREE.Vector4(...fade);
        this.fades.push({ v, base: fade });
        const uniforms = shared({ tLeaf: { value: leaf }, uFade: { value: v }, uSway: { value: SEA.has(kind) ? 3.2 : 1 } });
        const defines: Record<string, string | number> = { ...DEFS };
        if (ROCK.has(kind)) defines.ROCK = 1;
        if (SEA.has(kind)) defines.SEAFLOOR = 1;
        if (name === 'karang') defines.KARANG = 1;
        if (a2c && !ROCK.has(kind)) defines.A2C = 1;
        const mat = new THREE.ShaderMaterial({ vertexShader: COMMON + VERT, fragmentShader: COMMON + SHADOW + FRAG, uniforms, defines, side: ROCK.has(kind) ? THREE.FrontSide : THREE.DoubleSide });
        mat.alphaToCoverage = a2c && !ROCK.has(kind);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.renderOrder = lod;
        this.group.add(mesh);
        this.slots.push({ kind, lod, geo, mesh });
        if (lod < 2 && !SEA.has(kind) && kind !== 18) {
          const dm2 = new THREE.ShaderMaterial({ vertexShader: COMMON + VERT, fragmentShader: COMMON + SHADOW + FRAG, uniforms, defines: { ...defines, DEPTH: 1 }, side: THREE.DoubleSide });
          shadows.add(mesh, dm2);
        }
      }
    });
  }

  /** Pendekkan jarak tumbuhan menjadi k kali semula, serempak di pemilih Rust dan di shader. */
  reach(k: number): void {
    this.near = k;
    for (const f of this.fades) f.v.fromArray(f.base.map((x) => (x > 0 ? x * k : x)));
    this.last.identity();
  }
  private near = 1;

  private more: number[] = [];
  private extraKind = -1;
  /** Instans tambahan yang selalu ada (tajuk beringin). */
  extra(kind: number, ...rec: number[]): void {
    this.extraKind = kind;
    this.more.push(...rec);
  }
  sealExtra(): void {
    const s = this.slots.find((q) => q.kind === this.extraKind && q.lod === 0)!;
    const geo = new THREE.InstancedBufferGeometry();
    for (const k of ['position', 'normal', 'uv', 'color']) geo.setAttribute(k, s.geo.attributes[k]);
    geo.setIndex(s.geo.index);
    const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(this.more), 6);
    geo.setAttribute('iPos', new THREE.InterleavedBufferAttribute(buf, 4, 0));
    geo.setAttribute('iVar', new THREE.InterleavedBufferAttribute(buf, 2, 4));
    geo.instanceCount = this.more.length / 6;
    const src = s.mesh.material as THREE.ShaderMaterial;
    const mk = (d: Record<string, number>) => {
      const m = new THREE.ShaderMaterial({ vertexShader: src.vertexShader, fragmentShader: src.fragmentShader, uniforms: { ...src.uniforms, uFade: { value: new THREE.Vector4(-2, -1, 1300, 1500) } }, defines: { ...src.defines, ...d }, side: THREE.DoubleSide });
      m.alphaToCoverage = src.alphaToCoverage;
      return m;
    };
    const mesh = new THREE.Mesh(geo, mk({}));
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.shadows.add(mesh, mk({ DEPTH: 1 }));
  }

  update(core: Core, cam: THREE.PerspectiveCamera, planes: Float32Array): void {
    // Lewati bila kamera praktis diam.
    const m = cam.matrixWorld;
    let diff = 0;
    for (let i = 0; i < 16; i++) diff += Math.abs(m.elements[i] - this.last.elements[i]) * (i > 11 ? 0.2 : 1);
    if (diff < 0.004 && this.tick++ < 30) return;
    this.tick = 0;
    this.last.copy(m);
    const p = cam.position;
    const { data, ranges } = core.selectVeg(p.x, p.y, p.z, planes, this.dist * this.near, this.detail * this.near);
    const n = Math.min(CAP, data.length / 6);
    (this.buf.array as Float32Array).set(data.subarray(0, n * 6));
    this.buf.clearUpdateRanges();
    this.buf.addUpdateRange(0, n * 6);
    this.buf.needsUpdate = true;
    this.count = n;
    for (const s of this.slots) {
      const k = (s.kind * 3 + s.lod) * 2;
      const start = ranges[k];
      const c = Math.max(0, Math.min(ranges[k + 1], n - start));
      s.mesh.visible = c > 0;
      s.geo.instanceCount = c;
      if (c > 0) {
        // Atribut baru dengan offset berbeda di buffer yang sama: satu unggahan untuk semua jenis.
        s.geo.setAttribute('iPos', new THREE.InterleavedBufferAttribute(this.buf, 4, start * 6));
        s.geo.setAttribute('iVar', new THREE.InterleavedBufferAttribute(this.buf, 2, start * 6 + 4));
      }
    }
  }
}

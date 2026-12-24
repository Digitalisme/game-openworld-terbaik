import * as THREE from 'three';
import { COMMON, DEFS, SHADOW, U, shared } from './common';

export type Shape = 0 | 1 | 2 | 3 | 4; // lembut, percik, asap, daun, cincin
export interface Emit {
  p: THREE.Vector3;
  v?: [number, number, number];
  spread?: number;
  size?: number;
  grow?: number;
  life?: number;
  color?: [number, number, number];
  color2?: [number, number, number];
  add?: number;
  shape?: Shape;
  grav?: number;
  drag?: number;
  alpha?: number;
  jitter?: number;
}

const MAX = 1100;
const PV = /* glsl */ `
attribute vec4 aA; attribute vec4 aB; attribute vec4 aC;
varying vec2 vQ; varying vec4 vCol; varying vec2 vK; varying vec3 vP; varying float vG;
void main(){
  vec3 c = aA.xyz; float s = aA.w;
  vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float a = aB.x; vec2 q = position.xy; vec2 o = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a));
  vQ = q; vCol = aC; vK = aB.yz;
  if (aB.y > 0.5 && aB.y < 1.5) o *= vec2(0.22, 1.5);
  vP = c + (r * o.x + u * o.y) * s;
  // Jarak dari tanah dalam satuan ukuran partikel: bagian yang menyentuh tanah memudar, tidak terpotong lurus.
  vG = (vP.y - terrainH(c.xz)) / max(s * 0.7, 0.06);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;
const PF = /* glsl */ `
varying vec2 vQ; varying vec4 vCol; varying vec2 vK; varying vec3 vP; varying float vG;
void main(){
  float r = length(vQ); float m;
  int k = int(vK.x + 0.5);
  if (k == 2) { float n = texture2D(tNoise, vQ * 0.28 + vP.xz * 0.05).r; m = smoothstep(1.0, 0.25, r + (n - 0.5) * 0.9); m *= 0.8; }
  else if (k == 3) m = step(abs(vQ.x) * 1.8 + vQ.y * vQ.y, 0.72);
  else if (k == 4) m = smoothstep(0.16, 0.0, abs(r - 0.82));
  else m = pow(sat(1.0 - r), 1.6);
  float a = m * vCol.a * smoothstep(0.0, 1.0, vG) * smoothstep(0.35, 2.0, distance(vP, cameraPosition)); if (a < 0.004) discard;
  vec3 c = vCol.rgb;
  if (vK.y < 0.5) c *= uAmbSky * 1.5 + uSunCol * 0.32;
  vec4 f = fogAmount(vP, cameraPosition);
  c = mix(c, fogColor(f.xyz), f.w * (1.0 - vK.y));
  gl_FragColor = vec4(c * a * (1.0 - f.w * vK.y), a * (1.0 - vK.y));
}`;

interface P {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  s: number; g: number; t: number; l: number; r: number; w: number;
  c: [number, number, number]; d: [number, number, number];
  add: number; k: number; gr: number; dr: number; a: number;
}

export class Particles {
  readonly mesh: THREE.Mesh;
  private list: P[] = [];
  private a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private c = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private geo = new THREE.InstancedBufferGeometry();

  constructor(private budget: number) {
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [n, x] of [['aA', this.a], ['aB', this.b], ['aC', this.c]] as const) {
      x.setUsage(THREE.DynamicDrawUsage);
      this.geo.setAttribute(n, x);
    }
    const m = new THREE.ShaderMaterial({
      vertexShader: COMMON + PV, fragmentShader: COMMON + PF, uniforms: shared(), defines: { ...DEFS },
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(this.geo, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
  }

  emit(n: number, e: Emit): void {
    n = Math.max(1, Math.round(n * this.budget));
    for (let i = 0; i < n && this.list.length < MAX; i++) {
      const sp = e.spread ?? 0;
      const R = () => (Math.random() * 2 - 1) * sp;
      const j = e.jitter ?? 0;
      const J = () => (Math.random() * 2 - 1) * j;
      const v = e.v ?? [0, 0, 0];
      this.list.push({
        x: e.p.x + J(), y: e.p.y + J() * 0.6, z: e.p.z + J(), vx: v[0] + R(), vy: v[1] + R(), vz: v[2] + R(),
        s: (e.size ?? 0.2) * (0.7 + Math.random() * 0.6), g: e.grow ?? 0, t: 0, l: (e.life ?? 0.8) * (0.7 + Math.random() * 0.6), r: Math.random() * 6.28, w: (Math.random() - 0.5) * 4,
        c: e.color ?? [1, 1, 1], d: e.color2 ?? e.color ?? [1, 1, 1], add: e.add ?? 0, k: e.shape ?? 0, gr: e.grav ?? 0, dr: e.drag ?? 0, a: e.alpha ?? 1,
      });
    }
  }

  update(dt: number): void {
    const A = this.a.array as Float32Array;
    const B = this.b.array as Float32Array;
    const C = this.c.array as Float32Array;
    let n = 0;
    const out: P[] = [];
    for (const p of this.list) {
      p.t += dt;
      if (p.t >= p.l) continue;
      const k = Math.exp(-p.dr * dt);
      p.vx *= k;
      p.vz *= k;
      p.vy = p.vy * k - p.gr * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.s += p.g * dt;
      p.r += p.w * dt * (p.k === 3 ? 1.4 : 0.4);
      const t = p.t / p.l;
      const fade = Math.min(1, t * 8) * (1 - t) * (p.k === 2 ? 1 : 1.3);
      A.set([p.x, p.y, p.z, p.s], n * 4);
      B.set([p.k === 1 ? Math.atan2(-p.vx, p.vy) : p.r, p.k, p.add, 0], n * 4);
      C.set([p.c[0] + (p.d[0] - p.c[0]) * t, p.c[1] + (p.d[1] - p.c[1]) * t, p.c[2] + (p.d[2] - p.c[2]) * t, Math.min(1, fade) * p.a], n * 4);
      out.push(p);
      n++;
    }
    this.list = out;
    this.geo.instanceCount = n;
    this.mesh.visible = n > 0;
    for (const x of [this.a, this.b, this.c]) {
      x.clearUpdateRanges();
      x.addUpdateRange(0, n * 4);
      x.needsUpdate = true;
    }
  }
}

/** Hujan: garis-garis yang membungkus di sekitar kamera, sepenuhnya di GPU. */
export class Rain {
  readonly mesh: THREE.Mesh;
  private amt = { value: 0 };
  constructor(n: number) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const s = new Float32Array(n * 4);
    for (let i = 0; i < s.length; i++) s[i] = Math.random();
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4));
    g.instanceCount = n;
    const m = new THREE.ShaderMaterial({
      uniforms: shared({ uAmt: this.amt }), defines: { ...DEFS }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: COMMON + /* glsl */ `
        attribute vec4 aS; uniform float uAmt; varying float vA;
        void main(){
          vec3 L = vec3(24.0, 16.0, 24.0);
          vec3 q = aS.xyz * L; q.y -= uTime * (17.0 + 7.0 * aS.w); q.xz += uWind.xy * uTime * 2.6;
          vec3 c = cameraPosition; q = c + mod(q - c, L) - L * 0.5;
          vec3 d = normalize(vec3(uWind.x * 0.13, -1.0, uWind.y * 0.13));
          vec3 r = normalize(cross(d, c - q));
          float vis = step(aS.w, uAmt);
          float D = distance(c, q);
          vec3 P = q + r * position.x * (0.0022 + 0.0013 * D) - d * position.y * (0.50 + 0.55 * aS.w) * vis;
          vA = vis * smoothstep(13.0, 6.0, D) * smoothstep(0.8, 3.4, D) * (0.20 + 0.16 * aS.w) * (0.35 + 0.65 * position.y);
          gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0);
        }`,
      fragmentShader: COMMON + `varying float vA; void main(){ if (vA < 0.01) discard; gl_FragColor = vec4(uAmbSky * 2.6 + uSunCol * 0.2, vA); }`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 21;
    this.mesh.visible = false;
  }
  set(a: number): void {
    this.amt.value = a;
    this.mesh.visible = a > 0.02;
  }
}

/** Asap Gunung Kala dan tiang cahaya lentera. */
export class Plume {
  readonly mesh: THREE.Mesh;
  readonly amount = { value: 1 };
  constructor(x: number, y: number, z: number) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const n = 30;
    const s = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) s.set([i / n, Math.random()], i * 2);
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 2));
    g.instanceCount = n;
    const m = new THREE.ShaderMaterial({
      uniforms: shared({ uO: { value: new THREE.Vector3(x, y, z) }, uAmount: this.amount }), defines: { ...DEFS }, transparent: true, depthWrite: false,
      vertexShader: COMMON + /* glsl */ `
        attribute vec2 aS; uniform vec3 uO; varying vec2 vQ; varying float vT; varying float vH; varying vec3 vP;
        void main(){
          float t = fract(aS.x + uTime * 0.012); vT = t; vQ = position.xy; vH = aS.y;
          float s = 26.0 + 125.0 * pow(t, 0.8);
          vec3 c = uO + vec3(uWind.x, 0.0, uWind.y) * (t * t * 330.0) + vec3(sin(aS.y * 40.0) * 16.0 * t, t * 235.0, cos(aS.y * 31.0) * 16.0 * t);
          vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          float a = aS.y * 6.28 + t * 0.7; vec2 o = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy;
          vP = c + (r * o.x + u * o.y) * s; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
        }`,
      fragmentShader: COMMON + /* glsl */ `
        varying vec2 vQ; varying float vT; varying float vH; varying vec3 vP; uniform float uAmount; uniform vec3 uO;
        void main(){
          float n = texture2D(tClouds, vQ * 0.20 + vH + uTime * 0.002).r * 0.7 + texture2D(tClouds, vQ * 0.55 - vH).g * 0.3;
          float a = smoothstep(1.0, 0.15, length(vQ) + (0.5 - n) * 1.1) * smoothstep(0.0, 0.08, vT) * smoothstep(1.0, 0.45, vT) * 0.52 * uAmount * smoothstep(130.0, 420.0, distance(cameraPosition.xz, uO.xz));
          if (a < 0.004) discard;
          vec3 c = uAmbSky * 0.52 + uSunCol * 0.20 * (0.5 + n) + vec3(1.6, 0.36, 0.06) * smoothstep(0.16, 0.0, vT) * (0.5 + uNight);
          gl_FragColor = vec4(applyFog(c * vec3(0.92, 0.88, 0.88), vP, cameraPosition), a);
        }`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 12;
  }
}

/**
 * Layangan di langit kampung, seluruhnya di GPU: kain, ekor, dan benang ke penerbangnya.
 * `up` adalah bagian yang sudah naik (0..1); layangan berikutnya terangkat dari tanah saat nilainya bertambah.
 */
export class KiteSky {
  readonly mesh: THREE.Mesh;
  readonly up = { value: 0 };
  constructor(x: number, y: number, z: number, n: number) {
    const pos: number[] = [];
    const kind: number[] = [];
    const idx: number[] = [];
    // Kain: belah ketupat dengan tulang tengah sedikit terangkat.
    for (const [a, b, c] of [[0, 0.62, 0], [0.50, 0.16, -0.05], [0, -0.70, 0], [-0.50, 0.16, -0.05], [0, 0.16, 0.07]]) {
      pos.push(a, b, c);
      kind.push(0, 0);
    }
    idx.push(0, 4, 1, 1, 4, 2, 2, 4, 3, 3, 4, 0);
    // Ekor lalu benang: pita berpasangan, letaknya dihitung di shader.
    for (const [k, seg] of [[1, 9], [2, 10]]) {
      const o = pos.length / 3;
      for (let i = 0; i <= seg; i++) {
        pos.push(-1, 0, 0, 1, 0, 0);
        kind.push(k, i / seg, k, i / seg);
        if (i < seg) idx.push(o + i * 2, o + i * 2 + 1, o + i * 2 + 2, o + i * 2 + 1, o + i * 2 + 3, o + i * 2 + 2);
      }
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aK', new THREE.Float32BufferAttribute(kind, 2));
    g.setIndex(idx);
    const s = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) s.set([Math.random(), Math.random(), Math.random(), (i + 0.5) / n], i * 4);
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4));
    g.instanceCount = n;
    const m = new THREE.ShaderMaterial({
      uniforms: shared({ uO: { value: new THREE.Vector3(x, y, z) }, uUp: this.up }), defines: { ...DEFS }, side: THREE.DoubleSide,
      vertexShader: COMMON + /* glsl */ `
        attribute vec4 aS; attribute vec2 aK; uniform vec3 uO; uniform float uUp;
        varying vec3 vP; varying vec3 vN; varying vec2 vQ; varying float vK; varying float vH;
        void main(){
          float on = clamp((uUp - aS.w) * 22.0, 0.0, 1.0); on *= on * (3.0 - 2.0 * on);
          float a = aS.x * 6.2832, r = mix(14.0, 170.0, sqrt(aS.y));
          vec3 g = uO + vec3(cos(a) * r, 0.0, sin(a) * r); g.y = max(terrainH(g.xz), 0.0) + 1.3;
          float h = mix(26.0, 118.0, fract(aS.z * 7.13)) * on, sw = uTime * (0.32 + 0.3 * aS.z) + aS.x * 40.0;
          vec3 w = normalize(vec3(uWind.x, 0.0, uWind.y));
          vec3 c = g + w * h * 0.7 + vec3(0.0, h, 0.0) + vec3(sin(sw) * 3.4 + sin(sw * 2.3) * 1.3, sin(sw * 1.7) * 2.2, cos(sw * 0.8) * 3.4) * on;
          vec3 line = normalize(g - c + vec3(0.0, -0.01, 0.0));
          vec3 n = normalize(mix(line, -w, 0.4)), u = normalize(vec3(0.0, 1.0, 0.0) - n * n.y), t = cross(u, n);
          float ro = sin(sw * 1.4) * 0.28; vec3 u2 = u * cos(ro) + t * sin(ro); t = t * cos(ro) - u * sin(ro); u = u2;
          float s = mix(2.5, 4.9, aS.z) * step(0.004, on);
          vN = n; vQ = position.xy; vK = aK.x; vH = floor(fract(aS.z * 31.7 + aS.x) * 6.0);
          if (aK.x < 0.5) vP = c + (t * position.x + u * position.y + n * position.z) * s;
          else if (aK.x < 1.5) {
            float k = aK.y, wv = uTime * 4.6 + aS.x * 30.0;
            vP = c - u * s * (0.68 + k * 2.3) + w * k * k * s * 1.3 + t * (sin(k * 8.0 - wv) * 0.22 * k * s + position.x * s * 0.05 * (1.0 - 0.4 * k));
          } else {
            float k = aK.y; vec3 p = mix(c + n * 0.05, g, k); p.y -= sin(k * 3.1416) * h * 0.06;
            // Benang hanya tampak dari dekat; dari jauh ia memang tidak kelihatan.
            float d = distance(p, cameraPosition); vP = p + normalize(cross(p - cameraPosition, line)) * position.x * max(0.006, d * 0.0004) * smoothstep(70.0, 22.0, d) * step(0.004, on);
          }
          gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
        }`,
      fragmentShader: COMMON + /* glsl */ `
        varying vec3 vP; varying vec3 vN; varying vec2 vQ; varying float vK; varying float vH;
        void main(){
          // Enam padanan warna kertas minyak.
          vec3 a = vH < 0.5 ? vec3(0.62, 0.035, 0.022) : vH < 1.5 ? vec3(0.80, 0.46, 0.07) : vH < 2.5 ? vec3(0.035, 0.16, 0.42) : vH < 3.5 ? vec3(0.75, 0.62, 0.42) : vH < 4.5 ? vec3(0.05, 0.30, 0.12) : vec3(0.42, 0.05, 0.28);
          vec3 b = vH < 2.5 ? vec3(0.80, 0.70, 0.52) : vH < 3.5 ? vec3(0.60, 0.05, 0.03) : vec3(0.82, 0.50, 0.10);
          vec3 c = vK > 1.5 ? vec3(0.55, 0.52, 0.46) : vK > 0.5 ? mix(a, b, step(0.0, vQ.x)) : (vQ.y > 0.16 - abs(vQ.x) * 0.02 ? a : b);
          if (vK < 0.5 && (abs(vQ.x) < 0.018 || abs(vQ.y - 0.16) < 0.016)) c *= 0.35;
          // Kertas tipis: cahaya menembus dari belakang.
          float d = dot(normalize(vN), uSunDir);
          vec3 l = uAmbSky * 0.95 + uSunCol * (0.30 + 0.60 * abs(d));
          c = c * l + c * vec3(1.5, 1.0, 0.55) * uNight * (vK < 0.5 ? 0.55 : 0.08);
          gl_FragColor = vec4(applyFog(c, vP, cameraPosition), 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
  }
}

export class Beam {
  readonly mesh: THREE.Mesh;
  readonly k = { value: 0 };
  constructor(p: THREE.Vector3, color: THREE.Color, h = 420, w = 2.4) {
    const g = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const m = new THREE.ShaderMaterial({
      uniforms: shared({ uO: { value: p }, uK: this.k, uCol: { value: color }, uS: { value: new THREE.Vector2(w, h) } }), defines: { ...DEFS }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: COMMON + /* glsl */ `uniform vec3 uO; uniform vec2 uS; varying vec2 vQ; varying float vD;
        void main(){ vQ = vec2(position.x * 2.0, position.y); vec3 d = uO - cameraPosition; vD = length(d.xz); vec3 r = normalize(vec3(-d.z, 0.0, d.x));
          float w = uS.x * (1.0 + vD * 0.004); vec3 P = uO + r * position.x * w + vec3(0.0, position.y * uS.y, 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0); }`,
      fragmentShader: COMMON + /* glsl */ `uniform vec3 uCol; uniform float uK; varying vec2 vQ; varying float vD;
        void main(){ float a = pow(sat(1.0 - abs(vQ.x)), 2.4) * pow(1.0 - vQ.y, 1.6) * uK; a *= 0.75 + 0.25 * texture2D(tNoise, vec2(vQ.x * 0.2, vQ.y * 1.5 - uTime * 0.05)).r;
          a *= smoothstep(2.0, 16.0, vD) * mix(0.35, 1.0, max(uNight, uCloud.x - 0.4)); gl_FragColor = vec4(uCol * a, 1.0); }`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 18;
  }
}

/** Lengkung tebasan, cincin kejut, dan penanda bahaya di tanah. */
export class Flashes {
  readonly group = new THREE.Group();
  private pool: { m: THREE.Mesh; u: { uT: { value: number }; uCol: { value: THREE.Color }; uKind: { value: number } }; t: number; life: number; grow: number; hold: boolean }[] = [];
  private arc: THREE.BufferGeometry;
  private disc = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

  constructor() {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const n = 20;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const a = -1.35 + 2.7 * t;
      for (const [j, r] of [[0, 0.9], [1, 2.15]] as const) {
        pos.push(Math.sin(a) * r, 0, Math.cos(a) * r);
        uv.push(t, j);
      }
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    this.arc = new THREE.BufferGeometry();
    this.arc.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.arc.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    this.arc.setIndex(idx);
  }
  /** Contoh tersembunyi dari kedua bentuk, supaya shadernya ikut dikompilasi saat memuat. */
  prime(): void {
    for (const k of [0, 1] as const) this.add(k, new THREE.Vector3(), 0, 0, 1, 0, 0).m.visible = false;
  }

  /** kind: 0 tebasan, 1 cincin kejut, 2 penanda bahaya. */
  add(kind: 0 | 1 | 2, p: THREE.Vector3, yaw: number, tilt: number, scale: number, color: number, life: number, grow = 0): (typeof this.pool)[number] {
    let s = this.pool.find((q) => q.t >= q.life && (q.m.geometry === this.arc) === (kind === 0));
    if (!s) {
      const u = { uT: { value: 0 }, uCol: { value: new THREE.Color() }, uKind: { value: 0 } };
      const m = new THREE.Mesh(
        kind === 0 ? this.arc : this.disc,
        new THREE.ShaderMaterial({
          uniforms: shared(u), defines: { ...DEFS }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
          vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: COMMON + /* glsl */ `varying vec2 vUv; uniform float uT, uKind; uniform vec3 uCol;
            void main(){ float a;
              if (uKind < 0.5) { float h = smoothstep(0.0, 0.25, uT * 1.5 - vUv.x * 0.85 + 0.1); // Sabit tipis: tepi luar tajam, ekor ke dalam cepat menghilang.
                float e = vUv.y, b = smoothstep(0.45, 0.93, e) * smoothstep(1.0, 0.95, e);
                a = h * (b * b * 0.95 + 0.10 * e * e * smoothstep(1.0, 0.96, e)) * pow(1.0 - uT, 1.4) * smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.66, vUv.x);
                a *= 0.55 + 0.9 * texture2D(tNoise, vec2(vUv.x * 0.7, vUv.y * 0.3)).r; }
              else { vec2 q = vUv * 2.0 - 1.0; float r = length(q);
                if (uKind < 1.5) a = smoothstep(0.24, 0.0, abs(r - 0.84)) * (1.0 - uT) * step(r, 1.0);
                else { a = smoothstep(0.05, 0.0, abs(r - 0.95)) + step(r, 0.95) * 0.08 + smoothstep(0.08, 0.0, abs(r - uT * 0.95)) * 0.8; a *= 0.8 + 0.2 * sin(uTime * 22.0); } }
              gl_FragColor = vec4(uCol * a * (uKind < 0.5 ? 1.7 : 0.95), 1.0); }`,
        }),
      );
      m.frustumCulled = false;
      m.renderOrder = 19;
      this.group.add(m);
      s = { m, u, t: 0, life: 0, grow: 0, hold: false };
      this.pool.push(s);
    }
    s.t = 0;
    s.life = life;
    s.grow = grow;
    s.u.uKind.value = kind;
    s.u.uCol.value.setHex(color);
    s.m.position.copy(p);
    s.m.rotation.set(0, yaw, tilt, 'YXZ');
    s.m.scale.setScalar(scale);
    s.m.visible = true;
    return s;
  }
  update(dt: number): void {
    for (const s of this.pool) {
      if (s.t >= s.life) {
        s.m.visible = false;
        continue;
      }
      s.t += dt;
      s.u.uT.value = Math.min(1, s.t / s.life);
      if (s.grow) s.m.scale.setScalar(s.m.scale.x + s.grow * dt);
    }
  }
}

/** Kawanan yang digerakkan di CPU dengan jumlah kecil: burung, ikan, kupu-kupu. */
export class Flock {
  readonly mesh: THREE.Mesh;
  private buf: THREE.InstancedInterleavedBuffer;
  private geo: THREE.InstancedBufferGeometry;
  readonly items: { x: number; y: number; z: number; yaw: number; s: number; ph: number }[] = [];

  constructor(src: THREE.BufferGeometry, mat: THREE.Material, n: number) {
    this.geo = new THREE.InstancedBufferGeometry();
    for (const k of ['position', 'normal', 'color', 'uv']) this.geo.setAttribute(k, src.attributes[k]);
    this.geo.setIndex(src.index);
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(n * 6), 6);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('iPos', new THREE.InterleavedBufferAttribute(this.buf, 4, 0));
    this.geo.setAttribute('iVar', new THREE.InterleavedBufferAttribute(this.buf, 2, 4));
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < n; i++) this.items.push({ x: 0, y: -99, z: 0, yaw: 0, s: 1, ph: Math.random() * 100 });
  }
  commit(count = this.items.length): void {
    const a = this.buf.array as Float32Array;
    for (let i = 0; i < count; i++) {
      const b = this.items[i];
      a.set([b.x, b.y, b.z, b.yaw, b.s, b.ph], i * 6);
    }
    this.buf.needsUpdate = true;
    this.geo.instanceCount = count;
    this.mesh.visible = count > 0;
  }
}

export { SHADOW, U };

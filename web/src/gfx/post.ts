import * as THREE from 'three';
import { U } from './common';

const VS = /* glsl */ `varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const DOWN = /* glsl */ `
precision highp float; varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float first;
vec3 s(vec2 o){ return min(texture2D(t, vUv + o * px).rgb, vec3(24.0)); }
void main(){
  vec3 c = s(vec2(0.0)) * 4.0 + s(vec2(-1.0,-1.0)) + s(vec2(1.0,-1.0)) + s(vec2(-1.0,1.0)) + s(vec2(1.0,1.0));
  c /= 8.0;
  if (first > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(1.05, 3.2, l) * 0.85; c = min(c, vec3(6.0)); }
  gl_FragColor = vec4(c, 1.0);
}`;
const UP = /* glsl */ `
precision highp float; varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float w;
vec3 s(vec2 o){ return texture2D(t, vUv + o * px).rgb; }
void main(){
  vec3 c = s(vec2(-2.0,0.0)) + s(vec2(2.0,0.0)) + s(vec2(0.0,-2.0)) + s(vec2(0.0,2.0));
  c += 2.0 * (s(vec2(-1.0,1.0)) + s(vec2(1.0,1.0)) + s(vec2(-1.0,-1.0)) + s(vec2(1.0,-1.0)));
  gl_FragColor = vec4(c / 12.0 * w, 1.0);
}`;
const RAYS = /* glsl */ `
precision highp float; varying vec2 vUv; uniform sampler2D t; uniform vec3 sun;
void main(){
  vec2 d = (sun.xy - vUv) / 26.0; vec2 p = vUv; vec3 c = vec3(0.0); float w = 1.0, s = 0.0;
  p += d * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00583))));
  for (int i = 0; i < 24; i++) { p += d; vec3 q = texture2D(t, clamp(p, 0.0, 1.0)).rgb; c += min(q, vec3(4.0)) * w; s += w; w *= 0.955; }
  gl_FragColor = vec4(c / s * sun.z, 1.0);
}`;
const FINAL = /* glsl */ `
precision highp float; varying vec2 vUv;
uniform sampler2D tScene, tBloom, tRays; uniform float uBloom, uRays, uExposure, uSat, uVig, uUnder, uHurt, uFade, uTime, uDream; uniform vec2 uRes;
vec3 aces(vec3 x){
  // Kurva filmis Hill, menjaga warna jenuh saat terang.
  const mat3 A = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 B = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  x = A * x; x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081);
  return clamp(B * x, 0.0, 1.0);
}
void main(){
  vec2 uv = vUv;
  if (uUnder > 0.01) uv += vec2(sin(uv.y * 21.0 + uTime * 1.7), cos(uv.x * 17.0 + uTime * 1.3)) * 0.0022 * uUnder;
  vec3 c = texture2D(tScene, uv).rgb;
  #ifdef SHARPEN
  vec2 q = 1.0 / uRes;
  vec3 n = texture2D(tScene, uv + vec2(q.x, 0.0)).rgb + texture2D(tScene, uv - vec2(q.x, 0.0)).rgb + texture2D(tScene, uv + vec2(0.0, q.y)).rgb + texture2D(tScene, uv - vec2(0.0, q.y)).rgb;
  c = max(c + clamp(c - n * 0.25, -0.12, 0.12) * 0.55, 0.0);
  #endif
  c += texture2D(tBloom, uv).rgb * uBloom;
  c += texture2D(tRays, uv).rgb * uRays;
  c = mix(c, c * vec3(0.22, 0.66, 0.78) + vec3(0.004, 0.040, 0.058), uUnder);
  c = aces(c * uExposure);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat);
  // Gradasi halus: bayangan kebiruan, sorotan hangat.
  c += (vec3(-0.010, -0.001, 0.015) * (1.0 - l) * smoothstep(0.0, 0.10, l) + vec3(0.016, 0.006, -0.014) * l) * (1.0 - uUnder);
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  vec2 v = vUv - 0.5; float r = dot(v, v);
  c *= 1.0 - r * uVig;
  c = mix(c, vec3(0.62, 0.05, 0.04), smoothstep(0.16, 0.52, r) * uHurt);
  c = mix(c, c * 0.5 + vec3(l) * vec3(0.55, 0.50, 0.42), uDream * 0.55);
  c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00583)))) - 0.5) / 255.0;
  gl_FragColor = vec4(mix(c, vec3(0.018, 0.028, 0.040), uFade), 1.0);
}`;

export class Post {
  scene!: THREE.WebGLRenderTarget;
  private chain: THREE.WebGLRenderTarget[] = [];
  private rays!: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh;
  private qs = new THREE.Scene();
  private qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private down: THREE.ShaderMaterial;
  private up: THREE.ShaderMaterial;
  private ray: THREE.ShaderMaterial;
  final: THREE.ShaderMaterial;
  private w = 0;
  private h = 0;

  constructor(
    private samples: number,
    private levels: number,
    private useRays: boolean,
    sharpen: boolean,
    /** GPU yang tidak bisa melukis ke tekstur half float memakai 8 bit: cahaya terang terpotong, tapi gambarnya tetap ada. */
    private hdr = true,
  ) {
    const m = (f: string, u: Record<string, { value: unknown }>, blending: THREE.Blending = THREE.NoBlending, defines = {}) =>
      new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, blending, defines });
    this.down = m(DOWN, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = m(UP, { t: { value: null }, px: { value: new THREE.Vector2() }, w: { value: 1 } }, THREE.AdditiveBlending);
    this.ray = m(RAYS, { t: { value: null }, sun: { value: new THREE.Vector3() } });
    this.final = m(
      FINAL,
      {
        tScene: { value: null },
        tBloom: { value: null },
        tRays: { value: null },
        uBloom: { value: 0.42 },
        uRays: { value: 0 },
        uExposure: { value: 0.80 },
        uSat: { value: 1.12 },
        uVig: { value: 0.42 },
        uUnder: { value: 0 },
        uHurt: { value: 0 },
        uFade: { value: 0 },
        uDream: { value: 0 },
        uTime: U.uTime,
        uRes: { value: new THREE.Vector2() },
      },
      THREE.NoBlending,
      sharpen ? { SHARPEN: 1 } : {},
    );
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), this.final);
    this.quad.frustumCulled = false;
    this.qs.add(this.quad);
  }

  resize(w: number, h: number): void {
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.scene?.dispose();
    this.rays?.dispose();
    this.chain.forEach((c) => c.dispose());
    const o = { type: this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false } as const;
    this.scene = new THREE.WebGLRenderTarget(w, h, { ...o, samples: this.samples, depthBuffer: true });
    this.chain = [];
    let a = w;
    let b = h;
    for (let i = 0; i < this.levels; i++) {
      a = Math.max(2, a >> 1);
      b = Math.max(2, b >> 1);
      this.chain.push(new THREE.WebGLRenderTarget(a, b, { ...o, depthBuffer: false }));
    }
    this.rays = new THREE.WebGLRenderTarget(this.useRays ? Math.max(2, w >> 2) : 2, this.useRays ? Math.max(2, h >> 2) : 2, { ...o, depthBuffer: false });
    this.final.uniforms.uRes.value.set(w, h);
  }

  warm(r: THREE.WebGLRenderer): Promise<unknown>[] {
    return [this.down, this.up, this.ray, this.final].map((m) => {
      this.quad.material = m;
      return r.compileAsync(this.qs, this.qc);
    });
  }

  private pass(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget | null): void {
    this.quad.material = m;
    r.setRenderTarget(t);
    r.render(this.qs, this.qc);
  }

  render(r: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera): void {
    r.autoClear = false;
    let src = this.scene;
    const d = this.down.uniforms;
    this.chain.forEach((c, i) => {
      d.t.value = src.texture;
      d.px.value.set(1 / src.width, 1 / src.height);
      d.first.value = i === 0 ? 1 : 0;
      this.pass(r, this.down, c);
      src = c;
    });
    const f = this.final.uniforms;
    f.uRays.value = 0;
    if (this.useRays) {
      const v = U.uSunTrue.value.clone().multiplyScalar(1000).add(cam.position).project(cam);
      const facing = cam.getWorldDirection(new THREE.Vector3()).dot(U.uSunTrue.value);
      const edge = Math.max(Math.abs(v.x), Math.abs(v.y));
      const k = facing > 0.1 ? Math.max(0, 1 - Math.max(0, edge - 0.6) / 0.9) * Math.min(1, Math.max(0, U.uSunTrue.value.y * 8 + 0.4)) : 0;
      if (k > 0.01) {
        this.ray.uniforms.t.value = this.chain[0].texture;
        this.ray.uniforms.sun.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, k);
        this.pass(r, this.ray, this.rays);
        f.uRays.value = 0.36;
      }
    }
    const u = this.up.uniforms;
    for (let i = this.chain.length - 1; i > 0; i--) {
      u.t.value = this.chain[i].texture;
      u.px.value.set(0.5 / this.chain[i].width, 0.5 / this.chain[i].height);
      u.w.value = 0.85;
      this.pass(r, this.up, this.chain[i - 1]);
    }
    f.tScene.value = this.scene.texture;
    f.tBloom.value = this.chain[0].texture;
    f.tRays.value = this.rays.texture;
    this.pass(r, this.final, null);
    r.autoClear = true;
  }
}

import * as THREE from 'three';
import type { Layout } from '../core';
import { COMMON, DEFS, SHADOW, U, shared } from './common';

const WAVE = /* glsl */ `
// Sama dengan WAVES di phys.rs supaya perahu mengambang tepat di ombak.
const float WV[20] = float[20](0.8,0.6,0.1848,0.42,1.346, -0.35,0.937,0.2992,0.26,1.713, 0.966,-0.259,0.5027,0.13,2.22, -0.7,-0.714,0.8607,0.07,2.906);
vec3 waves(vec2 p, float k){
  float h = 0.0; vec2 g = vec2(0.0);
  for (int i = 0; i < 4; i++) {
    int j = i * 5; vec2 d = vec2(WV[j], WV[j+1]); float w = WV[j+2];
    float ph = dot(d, p) * w - uTime * WV[j+4];
    float e = exp(sin(ph) - 1.0);
    h += WV[j+3] * (e - 0.466) * 1.6;
    g += d * (WV[j+3] * 1.6 * e * cos(ph) * w);
  }
  return vec3(h, g) * k;
}`;

const SURF = /* glsl */ `
uniform sampler2D tWater;
vec3 ripple(vec2 p, float t, float s){
  vec3 a = texture2D(tWater, p * 0.071 + vec2(t * 0.020, t * 0.013)).rgb;
  vec3 b = texture2D(tWater, p * 0.137 - vec2(t * 0.017, -t * 0.024)).rgb;
  vec3 c = texture2D(tWater, p * 0.019 + vec2(-t * 0.004, t * 0.006)).rgb;
  vec2 n = (a.rg + b.rg - 1.0) * 0.55 + (c.rg - 0.5) * 0.8;
  return vec3(n * s, max(a.b * b.b * 2.2, a.b * 0.25));
}
vec4 shadeWater(vec3 P, vec3 N, float depth, float foam, float sun, float clear){
  vec3 V = normalize(cameraPosition - P);
  float nv = max(dot(N, V), 0.02);
  float F = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
  F *= 0.92;
  vec3 light = uAmbSky * 0.85 + uSunCol * 0.24 * sun;
  float view = depth / max(nv, 0.32);
  vec3 shallow = vec3(0.060, 0.560, 0.500), mid = vec3(0.010, 0.255, 0.330), deep = vec3(0.004, 0.068, 0.140);
  vec3 body = mix(shallow, mid, sat(1.0 - exp(-view * 0.16)));
  body = mix(body, deep, sat(1.0 - exp(-view * 0.045)));
  body *= light;
  // Cahaya menembus puncak ombak.
  body += vec3(0.02, 0.34, 0.27) * uSunCol * pow(sat(dot(-V, uSunDir)), 4.0) * sat(P.y * 0.55 + 0.25) * 0.38 * sun;
  vec3 R = reflect(-V, N); R.y = max(abs(R.y), 0.015); R = normalize(R);
  vec3 sky = skyGrad(R);
  float cl = texture2D(tClouds, R.xz / (R.y + 0.16) * 0.062 + uCloud.yz).r;
  sky = mix(sky, uSunCol * 0.30 + uAmbSky * 0.65, smoothstep(1.02 - uCloud.x, 1.30 - uCloud.x, cl) * 0.6 * smoothstep(0.0, 0.25, R.y));
  float sp = pow(sat(dot(R, uSunDir)), 520.0) * 14.0 + pow(sat(dot(R, uSunDir)), 60.0) * 0.22;
  vec3 col = mix(body, sky, F) + uSunCol * sp * sun;
  col += lamps(P, N, 0.3) * 0.10;
  float a = sat(1.0 - exp(-view * clear));
  a = max(a, F);
  vec3 fcol = (uAmbSky * 0.95 + uSunCol * 0.42 * sun) * 0.86;
  col = mix(col, fcol, foam);
  a = max(a, foam * 0.94);
  a *= smoothstep(0.0, 0.09, depth);
  return vec4(col, a);
}`;

const SEA_V = /* glsl */ `
varying vec3 vP; varying float vW;
uniform vec2 uCenter;
${WAVE}
void main(){
  vec2 p = position.xz + uCenter;
  float d = length(position.xz);
  float k = 0.0; float h = 0.0;
  if (d < 520.0) {
    float dep = -terrainH(p);
    k = clamp(dep / 7.0, 0.12, 1.0) * uSea * smoothstep(520.0, 180.0, d);
    h = waves(p, k).x;
  }
  vP = vec3(p.x, h, p.y); vW = k;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;
const SEA_F = /* glsl */ `
varying vec3 vP; varying float vW;
${WAVE}
void main(){
  float dist = distance(vP, cameraPosition);
  bool inside = max(abs(vP.x), abs(vP.z)) < 1530.0;
  float ground = inside ? terrainH(vP.xz) : -45.0;
  float depth = vP.y - ground;
  if (depth < 0.0) discard;
  float t = uTime;
  vec3 r = ripple(vP.xz, t, mix(1.0, 0.35, sat(dist / 900.0)));
  vec3 w = waves(vP.xz, vW);
  vec3 N = normalize(vec3(-w.y - r.x * 0.62, 1.0, -w.z - r.y * 0.62));
  N = normalize(mix(N, vec3(0.0, 1.0, 0.0), smoothstep(250.0, 2600.0, dist) * 0.80));
  vec4 lit = inside ? texture2D(tLight, worldUv(vP.xz)) : vec4(0.0, 0.0, 1.0, 0.0);
  float sun = mountainSun(lit) * cloudShade(vP.xz);
  if (dist < 90.0) sun *= mix(1.0, shadowAt(vP, vec3(0.0, 1.0, 0.0), gl_FragCoord.xy), 0.75);
  // Buih pantai: pita yang datang bergulung menurut kedalaman.
  float n = texture2D(tNoise, vP.xz * 0.045 + t * 0.012).r;
  float band = sin(depth * 2.6 + t * 0.95 + n * 5.0);
  float shore = smoothstep(2.3, 0.15, depth) * smoothstep(0.15, 0.85, band * 0.5 + 0.5 + r.z * 0.6 - 0.18);
  shore = max(shore, smoothstep(0.42, 0.10, depth) * (0.45 + r.z));
  float crest = smoothstep(0.50, 0.95, vP.y * 1.15 / max(uSea, 0.6)) * r.z * 1.25 * step(1.2, depth);
  float storm = smoothstep(1.2, 2.2, uSea) * smoothstep(0.25, 0.8, r.z) * 0.35;
  float foam = sat((shore + crest) * smoothstep(420.0, 60.0, dist) + storm);
  vec4 c = shadeWater(vP, N, depth, foam, sun, 0.24);
  gl_FragColor = vec4(applyFog(c.rgb, vP, cameraPosition), c.a);
}`;

const FLOW_V = /* glsl */ `
attribute vec2 aUv; attribute float aFall;
varying vec3 vP; varying vec2 vUv; varying float vFall;
void main(){
  vP = position; vUv = aUv; vFall = aFall;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;
const FLOW_F = /* glsl */ `
varying vec3 vP; varying vec2 vUv; varying float vFall;
void main(){
  float depth = vP.y - terrainH(vP.xz);
  if (depth < 0.0 && vFall < 0.3) discard;
  float sp = mix(1.1, 7.5, vFall);
  vec2 q = vec2(vUv.x, vUv.y - uTime * sp);
  vec3 a = texture2D(tWater, vec2(q.x * 0.10, q.y * 0.060)).rgb, b = texture2D(tWater, vec2(q.x * 0.17 + 0.3, q.y * 0.11 + uTime * 0.05)).rgb;
  vec2 r = (a.rg + b.rg - 1.0) * 0.5;
  vec3 N = normalize(vec3(-r.x, 1.0, -r.y));
  vec4 lit = texture2D(tLight, worldUv(vP.xz));
  float sun = mountainSun(lit) * cloudShade(vP.xz);
  if (distance(vP, cameraPosition) < 90.0) sun *= shadowAt(vP, vec3(0.0, 1.0, 0.0), gl_FragCoord.xy);
  float streak = texture2D(tNoise, vec2(vUv.x * 0.16, q.y * 0.022)).r * 0.75 + a.b * 0.45;
  float foam = max(smoothstep(0.42, 0.05, depth) * (0.25 + a.b * 0.8) * (1.0 - vFall), vFall * smoothstep(0.20, 0.62, streak + 0.14));
  vec4 c = shadeWater(vP, N, max(depth, vFall * 0.8), sat(foam), sun, 0.42);
  gl_FragColor = vec4(applyFog(c.rgb, vP, cameraPosition), c.a);
}`;

const LAVA_F = /* glsl */ `
varying vec3 vP;
void main(){
  vec2 p = vP.xz * 0.055;
  vec2 w = texture2D(tNoise, p * 0.6 + uTime * 0.006).rg - 0.5;
  float a = texture2D(tNoise, p + w * 0.35 - uTime * 0.008).r;
  float b = texture2D(tNoise, p * 2.3 - w * 0.5 + uTime * 0.012).g;
  float c = a * 0.65 + b * 0.35;
  float crust = smoothstep(0.42, 0.60, c);
  vec3 hot = mix(vec3(5.5, 2.3, 0.45), vec3(3.4, 0.55, 0.05), smoothstep(0.22, 0.45, c));
  vec3 col = mix(hot, vec3(0.10, 0.020, 0.012), crust);
  col += vec3(2.6, 0.35, 0.03) * smoothstep(0.10, 0.0, abs(c - 0.43)) * 0.7;
  gl_FragColor = vec4(applyFog(col, vP, cameraPosition), 1.0);
}`;

export class Water {
  readonly group = new THREE.Group();
  private sea: THREE.Mesh;
  private center = { value: new THREE.Vector2() };

  constructor(l: Layout, rings: number, segs: number) {
    const mat = (v: string, f: string, extra = {}) =>
      new THREE.ShaderMaterial({
        vertexShader: COMMON + v,
        fragmentShader: COMMON + SHADOW + SURF + f,
        uniforms: shared({ uCenter: this.center, ...extra }),
        defines: { ...DEFS },
        transparent: true,
        depthWrite: false,
      });
    // Laut: cincin konsentris yang makin jarang ke cakrawala.
    const pos: number[] = [0, 0, 0];
    const idx: number[] = [];
    for (let r = 0; r < rings; r++) {
      const t = r / (rings - 1);
      const rad = 0.9 + 60 * t + 9000 * Math.pow(t, 6.5);
      for (let s = 0; s < segs; s++) {
        const a = ((s + (r % 2) * 0.5) / segs) * Math.PI * 2;
        pos.push(Math.cos(a) * rad, 0, Math.sin(a) * rad);
      }
    }
    for (let s = 0; s < segs; s++) idx.push(0, 1 + ((s + 1) % segs), 1 + s);
    for (let r = 0; r < rings - 1; r++)
      for (let s = 0; s < segs; s++) {
        const a = 1 + r * segs + s;
        const b = 1 + r * segs + ((s + 1) % segs);
        const c = a + segs;
        const d = b + segs;
        if (r % 2) idx.push(a, d, c, a, b, d);
        else idx.push(a, b, c, b, d, c);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    this.sea = new THREE.Mesh(g, mat(SEA_V, SEA_F));
    this.sea.frustumCulled = false;
    this.sea.renderOrder = 10;
    (this.sea.material as THREE.Material).side = THREE.DoubleSide;
    this.group.add(this.sea);

    const flow = mat(FLOW_V, FLOW_F);
    this.group.add(this.river(l, flow), this.lake(l, flow), this.lava(l));
  }

  private river(l: Layout, m: THREE.Material): THREE.Mesh {
    const r = l.river;
    const n = r.length / 4;
    const pos: number[] = [];
    const uv: number[] = [];
    const fall: number[] = [];
    const idx: number[] = [];
    const W = 6;
    let dist = 0;
    const [lx, lz, lr, lh] = l.lake;
    let rows = 0;
    for (let i = 0; i < n; i++) {
      const x = r[i * 4];
      const z = r[i * 4 + 1];
      const y = r[i * 4 + 2];
      const a = Math.max(0, i - 1) * 4;
      const b = Math.min(n - 1, i + 1) * 4;
      const dx = r[b] - r[a];
      const dz = r[b + 1] - r[a + 1];
      const len = Math.hypot(dx, dz) || 1;
      if (i > 0) dist += Math.hypot(x - r[i * 4 - 4], z - r[i * 4 - 3], y - r[i * 4 - 2]);
      if (Math.hypot(x - lx, z - lz) < lr + 4 && y > lh - 0.2) continue;
      if (y < 0.05) continue;
      const slope = Math.abs(r[b + 2] - r[a + 2]) / len;
      const w = r[i * 4 + 3] + 3.2;
      for (let k = 0; k <= W; k++) {
        const s = (k / W) * 2 - 1;
        pos.push(x + (-dz / len) * s * w, y, z + (dx / len) * s * w);
        uv.push(s * w, dist);
        fall.push(Math.min(1, Math.max(0, (slope - 0.35) / 0.8)));
      }
      if (rows > 0)
        for (let k = 0; k < W; k++) {
          const q = (rows - 1) * (W + 1) + k;
          idx.push(q, q + W + 1, q + 1, q + 1, q + W + 1, q + W + 2);
        }
      rows++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aFall', new THREE.Float32BufferAttribute(fall, 1));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, m);
    m.side = THREE.DoubleSide;
    mesh.renderOrder = 11;
    return mesh;
  }

  private lake(l: Layout, m: THREE.Material): THREE.Mesh {
    const g = new THREE.CircleGeometry(l.lake[2] + 34, 48).rotateX(-Math.PI / 2).translate(l.lake[0], l.lake[3], l.lake[1]);
    const n = g.attributes.position.count;
    const uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      uv[i * 2] = g.attributes.position.getX(i);
      uv[i * 2 + 1] = g.attributes.position.getZ(i);
    }
    g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aFall', new THREE.BufferAttribute(new Float32Array(n), 1));
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = 11;
    return mesh;
  }

  private lava(l: Layout): THREE.Mesh {
    const g = new THREE.CircleGeometry(l.lava[2] + 6, 48).rotateX(-Math.PI / 2).translate(l.lava[0], l.lava[3], l.lava[1]);
    const m = new THREE.ShaderMaterial({
      vertexShader: COMMON + 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }',
      fragmentShader: COMMON + LAVA_F,
      uniforms: shared(),
      defines: { ...DEFS },
    });
    return new THREE.Mesh(g, m);
  }

  update(cam: THREE.Camera): void {
    const s = 2;
    this.center.value.set(Math.round(cam.position.x / s) * s, Math.round(cam.position.z / s) * s);
    void U;
  }
}

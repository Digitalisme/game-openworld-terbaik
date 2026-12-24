import * as THREE from 'three';
import { Core, HN, MN } from '../core';
import { COMMON, DEFS, GROUND, SHADOW, U, shared } from './common';

const VERT = /* glsl */ `
attribute vec4 aNode;
uniform float uGrid;
uniform float uR0;
uniform float uAgl;
varying vec3 vP;
varying float vDist;
void main(){
  vec2 g = position.xz;
  float lod = aNode.w;
  vec2 wp = aNode.xy + g * aNode.z;
  // Metrik yang sama dengan pemilih LOD di Rust, supaya sambungan antar tingkat selalu rapat.
  float d = length(vec3(wp - cameraPosition.xz, uAgl));
  float r1 = uR0 * exp2(lod);
  float m = sat((d - r1 * 0.74) / (r1 * 0.24));
  vec2 odd = fract(g * uGrid * 0.5) * 2.0 / uGrid;
  g -= odd * m;
  wp = aNode.xy + g * aNode.z;
  // position.y = 1 menandai rok: dinding pendek di tepi petak yang menutup beda tinggi
  // dengan petak tetangga yang kisinya dua kali lebih kasar.
  float h = terrainH(wp) - position.y * (aNode.z / uGrid * 3.0 + 0.5);
  vP = vec3(wp.x, h, wp.y);
  vDist = distance(cameraPosition, vP);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;

const FRAG = /* glsl */ `
uniform sampler2DArray tDetail;
uniform sampler2D tWater;
uniform vec4 uLush;
varying vec3 vP;
varying float vDist;

vec3 detail(vec2 uv, float layer){ return texture(tDetail, vec3(uv, layer)).rgb; }

void main(){
  vec2 uv = worldUv(vP.xz);
  vec3 N0 = terrainN(uv);
  vec4 reg = texture2D(tReg, uv), surf = texture2D(tSurf, uv), lit = texture2D(tLight, uv);
  vec3 n1 = texture2D(tNoise, vP.xz * 0.0052).rgb;
  vec3 n2 = texture2D(tNoise, vP.xz * 0.037).rgb;
  vec3 n3 = texture2D(tNoise, vP.xz * 0.19).rgb;
  float near = smoothstep(150.0, 20.0, vDist);
  float mid = smoothstep(700.0, 120.0, vDist);

  // Bobot lapisan, tepi dibuat bergerigi oleh noise.
  float edge = (n3.r - 0.5) * 0.7 + (n2.g - 0.5) * 0.4;
  float slope = N0.y + (n2.r - 0.5) * 0.16;
  float rock = smoothstep(0.80, 0.66, slope);
  float sand = smoothstep(0.35, 0.65, surf.r + edge * 0.5) * (1.0 - rock);
  float path = smoothstep(0.30, 0.62, surf.g + edge * 0.42);
  float plaza = smoothstep(0.35, 0.62, surf.b + edge * 0.18);
  float paddy = smoothstep(0.45, 0.60, surf.a);
  float ash = sat(reg.b * 1.25 - 0.1);

  // Warna dan normal detail: dua skala supaya ubin tidak terlihat berulang.
  vec3 dg = detail(vP.xz * 0.24, 0.0), dg2 = detail(vP.xz * 0.053, 0.0);
  vec3 c = grassColor(reg, n1, n2, vP.y) * mix(1.0, dg.r * 1.35 + 0.42, near * 0.85) * mix(1.0, dg2.r * 0.9 + 0.62, mid * 0.6);
  // Tanah di sela helai rumput lebih teduh daripada ujung helainya.
  float under = smoothstep(0.10, 0.42, n2.r + 0.12 + reg.g * 0.3) * smoothstep(0.72, 0.84, N0.y) * smoothstep(uLush.z, uLush.z * 0.35, distance(vP.xz, uLush.xy));
  c *= mix(vec3(1.0), vec3(0.62, 0.56, 0.60), under * uLush.w * (1.0 - 0.7 * reg.r));
  vec2 dn = (dg.gb - 0.5) * near * 0.9;
  if (ash > 0.01) {
    vec3 da = detail(vP.xz * 0.20, 4.0);
    vec3 cinder = mix(C_ASH, vec3(0.135, 0.092, 0.078), n1.b) * (0.55 + da.r * 1.2);
    c = mix(c, cinder, ash); dn = mix(dn, (da.gb - 0.5) * near * 1.5, ash);
  }
  if (sand > 0.01) {
    vec3 ds = detail(vP.xz * 0.17, 1.0);
    vec3 col = mix(vec3(0.62, 0.465, 0.275), vec3(0.70, 0.565, 0.375), n2.r) * (0.62 + ds.r * 0.82);
    col = mix(col, vec3(0.10, 0.092, 0.095) * (0.7 + ds.r), smoothstep(0.25, 0.7, reg.b));
    c = mix(c, col, sand); dn = mix(dn, (ds.gb - 0.5) * near * 0.9, sand);
  }
  if (path > 0.01) {
    vec3 dp = detail(vP.xz * 0.26, 2.0);
    vec3 col = mix(vec3(0.33, 0.205, 0.115), vec3(0.45, 0.30, 0.17), n2.g) * (0.45 + dp.r * 1.15);
    col = mix(col, col * vec3(0.62, 0.58, 0.60), ash);
    c = mix(c, col, path); dn = mix(dn, (dp.gb - 0.5) * near * 1.4, path);
  }
  if (rock > 0.01) {
    vec3 w = pow(abs(N0), vec3(4.0)); w /= w.x + w.y + w.z;
    vec3 rx = detail(vP.zy * vec2(0.085, 0.085), 3.0), rz = detail(vP.xy * vec2(0.085, 0.085), 3.0), ry = detail(vP.xz * 0.085, 3.0);
    vec3 rf = rx * w.x + rz * w.z + ry * w.y;
    float strata = texture2D(tNoise, vec2(vP.y * 0.021 + n1.r * 0.35, 0.37)).r;
    vec3 col = mix(vec3(0.235, 0.205, 0.180), vec3(0.355, 0.312, 0.262), strata);
    col = mix(col, vec3(0.36, 0.38, 0.355), smoothstep(700.0, 800.0, -vP.x) * smoothstep(-600.0, -650.0, vP.z));
    col = mix(col, vec3(0.092, 0.080, 0.082), ash * 0.92);
    col = mix(col, col * vec3(0.72, 0.92, 0.60), reg.r * 0.55 + reg.a * 0.25);
    col *= 0.42 + rf.r * 1.45;
    // Lumut di permukaan yang lebih datar.
    col = mix(col, c, smoothstep(0.62, 0.78, slope + (rf.r - 0.4) * 0.35) * (1.0 - ash));
    c = mix(c, col, rock); dn = mix(dn, (rf.gb - 0.5) * mix(0.35, 1.5, near), rock);
  }
  if (plaza > 0.01) {
    vec3 ds = detail(vP.xz * 0.135, 5.0);
    vec3 col = mix(vec3(0.225, 0.215, 0.205), vec3(0.31, 0.295, 0.27), n2.r) * (0.42 + ds.r * 1.45);
    col = mix(col, C_JUNGLE * 1.6, smoothstep(0.62, 0.86, n3.g + n2.b * 0.25) * 0.55);
    c = mix(c, col, plaza); dn = mix(dn, (ds.gb - 0.5) * near * 1.6, plaza);
  }

  float flooded = 0.0;
  if (paddy > 0.01) {
    float kind = lit.a;
    vec3 pc = paddyColor(kind, n2.r);
    // Barisan tanam padi.
    float rows = 0.72 + 0.28 * sin(vP.x * 4.2 + vP.z * 1.1);
    pc *= mix(1.0, rows, near * 0.6 * step(0.33, kind));
    c = mix(c, pc, paddy);
    flooded = paddy * (1.0 - smoothstep(0.30, 0.36, kind));
  }

  vec3 N = normalize(N0 + vec3(dn.x, 0.0, dn.y) * (1.0 - flooded));
  vec3 V = normalize(cameraPosition - vP);

  float sea = smoothstep(0.55, -0.25, vP.y);
  float wet = max(uWet * 0.75 * (1.0 - rock * 0.4), smoothstep(0.75, 0.10, vP.y + (n3.r - 0.5) * 0.3) * step(vP.y, 6.0));
  c *= mix(1.0, 0.56, wet);

  float sun = mountainSun(lit) * cloudShade(vP.xz);
  if (vDist < 170.0 && sun > 0.01) sun *= shadowAt(vP, N0, gl_FragCoord.xy);
  // Di rimba, cahaya yang lolos dari tajuk ikut menerangi lantainya; di kawah, pijar lavanya.
  float ao = (lit.b * lit.b * 0.75 + 0.25) * (1.0 + 0.7 * reg.r + 0.8 * ash);
  vec3 col = lightSurface(c, N, V, vP, sun, ao, 0.12, 0.0);

  // Kilap basah dan sawah tergenang memantulkan langit.
  float glossy = max(wet * 0.5 * (1.0 - sea), flooded);
  if (glossy > 0.01) {
    vec3 wn = N0;
    if (flooded > 0.01) {
      vec2 r = texture2D(tWater, vP.xz * 0.11 + uTime * 0.012).rg - 0.5;
      wn = normalize(vec3(r.x * 0.10, 1.0, r.y * 0.10));
    }
    float f = 0.03 + 0.97 * pow(1.0 - sat(dot(wn, V)), 5.0);
    vec3 R = reflect(-V, wn); R.y = abs(R.y);
    vec3 sky = skyGrad(R) + uSunCol * pow(sat(dot(R, uSunDir)), 420.0) * 3.0 * sun;
    col = mix(col, sky * mix(0.6, 1.0, flooded), sat(f * glossy + flooded * 0.42));
  }
  // Kaustik di dasar laut dangkal.
  if (vP.y < 0.4) {
    vec2 q = vP.xz * 0.085;
    float k = min(texture2D(tWater, q + uTime * 0.017).b, texture2D(tWater, q * 1.23 - uTime * 0.014).b);
    col += c * uSunCol * k * 1.25 * sun * smoothstep(0.3, -0.8, vP.y) * smoothstep(-13.0, -2.0, vP.y) * smoothstep(120.0, 40.0, vDist);
  }
  gl_FragColor = vec4(applyFog(col, vP, cameraPosition), 1.0);
}`;

export class Terrain {
  readonly mesh: THREE.Mesh;
  private geo: THREE.InstancedBufferGeometry;
  private nodes: THREE.InstancedBufferAttribute;
  private grid: number;
  private r0: number;
  tris = 0;
  /** Tinggi kamera di atas tanah, dihaluskan supaya detail tidak berdenyut saat terbang. */
  private agl = { value: 2 };
  private last = new THREE.Vector3(0, -999, 0);

  /** Tempat rumput tumbuh: pusat x dan z, jari-jari, dan kerapatannya. */
  readonly lush = { value: new THREE.Vector4(0, 0, 40, 1) };

  constructor(core: Core, grid: number, range: number, detail: THREE.Texture, water: THREE.Texture) {
    this.grid = grid;
    this.r0 = range;
    const t = (data: ArrayBufferView, n: number, fmt: THREE.PixelFormat, type: THREE.TextureDataType, linear: boolean) => {
      const x = new THREE.DataTexture(data as Float32Array<ArrayBuffer>, n, n, fmt, type);
      x.magFilter = linear ? THREE.LinearFilter : THREE.NearestFilter;
      x.minFilter = linear ? THREE.LinearMipmapLinearFilter : THREE.NearestFilter;
      x.generateMipmaps = linear;
      x.anisotropy = linear ? 4 : 1;
      x.unpackAlignment = 1;
      x.needsUpdate = true;
      return x;
    };
    const c = core.x;
    U.tHeight.value = t(core.f32(c.ptr_height(), HN * HN).slice(), HN, THREE.RedFormat, THREE.FloatType, false);
    U.tNrm.value = t(core.u8(c.ptr_normal(), HN * HN * 2).slice(), HN, THREE.RGFormat, THREE.UnsignedByteType, true);
    U.tReg.value = t(core.u8(c.ptr_map(0), MN * MN * 4).slice(), MN, THREE.RGBAFormat, THREE.UnsignedByteType, true);
    U.tSurf.value = t(core.u8(c.ptr_map(1), MN * MN * 4).slice(), MN, THREE.RGBAFormat, THREE.UnsignedByteType, true);
    U.tLight.value = t(core.u8(c.ptr_map(2), MN * MN * 4).slice(), MN, THREE.RGBAFormat, THREE.UnsignedByteType, true);
    U.tDetail.value = detail;
    U.tWater.value = water;

    const g = new THREE.InstancedBufferGeometry();
    const n = grid + 1;
    const pos: number[] = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pos.push(i / grid, 0, j / grid);
    const idx: number[] = [];
    for (let j = 0; j < grid; j++)
      for (let i = 0; i < grid; i++) {
        const a = j * n + i;
        idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
      }
    // Empat rok menghadap ke luar petak: [vertex awal, langkah, balik arah].
    for (const [start, step, flip] of [[0, 1, false], [grid * n, 1, true], [0, n, true], [grid, n, false]] as [number, number, boolean][]) {
      const b0 = pos.length / 3;
      for (let k = 0; k < n; k++) {
        const v = (start + k * step) * 3;
        pos.push(pos[v], 1, pos[v + 2]);
      }
      for (let k = 0; k < grid; k++) {
        const [t0, t1, b, c] = [start + k * step, start + (k + 1) * step, b0 + k, b0 + k + 1];
        if (flip) idx.push(t0, b, t1, t1, b, c);
        else idx.push(t0, t1, b, t1, c, b);
      }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    this.nodes = new THREE.InstancedBufferAttribute(new Float32Array(1400 * 4), 4);
    this.nodes.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aNode', this.nodes);
    this.geo = g;
    const m = new THREE.ShaderMaterial({
      vertexShader: COMMON + VERT,
      fragmentShader: COMMON + SHADOW + GROUND + FRAG,
      uniforms: shared({ uGrid: { value: grid }, uR0: { value: range }, uAgl: this.agl, uLush: this.lush }),
      defines: { ...DEFS },
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
  }

  update(core: Core, cam: THREE.PerspectiveCamera, planes: Float32Array, underwater: boolean): void {
    const p = cam.position;
    const want = Math.abs(p.y - Math.max(0, core.height(p.x, p.z)));
    this.agl.value = this.last.distanceTo(p) > 25 ? want : this.agl.value + (want - this.agl.value) * 0.06;
    this.last.copy(p);
    const s = core.selectTerrain(p.x, this.agl.value, p.z, planes, this.grid, this.r0, underwater ? -99 : -13);
    const n = Math.min(s.length / 4, 1400);
    (this.nodes.array as Float32Array).set(s.subarray(0, n * 4));
    this.nodes.clearUpdateRanges();
    this.nodes.addUpdateRange(0, n * 4);
    this.nodes.needsUpdate = true;
    this.geo.instanceCount = n;
    this.tris = n * (this.grid * this.grid + this.grid * 4) * 2;
  }
}

/** Pembungkus tipis untuk inti Rust yang dikompilasi ke WebAssembly. */
export const SIZE = 3072;
export const HALF = SIZE / 2;
export const HN = 2048;
export const MN = 1024;

export interface Layout {
  size: number;
  lake: [number, number, number, number];
  volcano: [number, number];
  village: [number, number];
  candi: [number, number];
  lava: [number, number, number, number];
  shrines: Record<string, [number, number, number]>;
  camps: [number, number, number, number, string][];
  towers: [number, number, number][];
  boats: [number, number, number][];
  river: number[];
  clear: number[];
  roads: number[][];
  items: [string, number, number, number, number, number][];
}

type Fn = (...a: number[]) => number;

export class Core {
  readonly x: Record<string, Fn>;
  private mem: WebAssembly.Memory;
  private planes: number;

  constructor(inst: WebAssembly.Instance) {
    this.x = inst.exports as unknown as Record<string, Fn>;
    this.mem = inst.exports.memory as WebAssembly.Memory;
    this.planes = this.x.alloc(96);
  }

  static async create(wasm: ArrayBuffer): Promise<Core> {
    const { instance } = await WebAssembly.instantiate(wasm, {});
    return new Core(instance);
  }

  f32(ptr: number, n: number): Float32Array {
    return new Float32Array(this.mem.buffer, ptr, n);
  }
  u32(ptr: number, n: number): Uint32Array {
    return new Uint32Array(this.mem.buffer, ptr, n);
  }
  u8(ptr: number, n: number): Uint8Array {
    return new Uint8Array(this.mem.buffer, ptr, n);
  }

  /** Salin data ke memori WASM, panggil `f(ptr, panjang)`, lalu bebaskan. */
  private withBytes<T>(src: Uint8Array, f: (p: number, n: number) => T): T {
    const p = this.x.alloc(src.byteLength);
    this.u8(p, src.byteLength).set(src);
    const r = f(p, src.byteLength);
    this.x.dealloc(p, src.byteLength);
    return r;
  }
  private withFloats<T>(src: ArrayLike<number>, f: (p: number, n: number) => T): T {
    const a = src instanceof Float32Array ? src : new Float32Array(src);
    return this.withBytes(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), (p, n) => f(p, n / 4));
  }

  loadWorld(data: ArrayBuffer, l: Layout): void {
    const ok = this.withBytes(new Uint8Array(data), (p, n) => this.x.load_world(p, n));
    if (!ok) throw new Error('Berkas dunia rusak atau versinya tidak cocok.');
    this.withFloats(l.lake, (lp) => this.withFloats(l.river, (rp, n) => this.x.set_water(lp, rp, n)));
    this.x.set_lava(...l.lava);
  }
  buildVeg(clear: number[]): number {
    return this.withFloats(clear, (p, n) => this.x.build_veg(p, n));
  }
  loadShapes(d: Float32Array): void {
    this.withFloats(d, (p, n) => this.x.load_shapes(p, n));
  }
  private setPlanes(pl: Float32Array): number {
    this.f32(this.planes, 24).set(pl);
    return this.planes;
  }
  selectTerrain(x: number, y: number, z: number, pl: Float32Array, grid: number, r0: number, minH: number): Float32Array {
    const n = this.x.select_terrain(x, y, z, this.setPlanes(pl), grid, r0, minH);
    return this.f32(this.x.ptr_terrain(), n * 4);
  }
  selectVeg(x: number, y: number, z: number, pl: Float32Array, dist: number, detail: number): { data: Float32Array; ranges: Uint32Array } {
    const n = this.x.select_veg(x, y, z, this.setPlanes(pl), dist, detail);
    return { data: this.f32(this.x.ptr_veg(), n * 6), ranges: this.u32(this.x.ptr_veg_ranges(), 21 * 6) };
  }
  height(x: number, z: number): number {
    return this.x.height(x, z);
  }
  water(x: number, z: number): number {
    return this.x.water(x, z);
  }
  /** Sinar; null bila tidak kena. */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number | null {
    return this.x.ray(ox, oy, oz, dx, dy, dz, max) ? this.f32(this.x.ptr_ray(), 1)[0] : null;
  }
  synth(id: number, freq: number): Float32Array<ArrayBuffer> {
    const n = this.x.synth(id, freq);
    return new Float32Array(this.f32(this.x.ptr_synth(), n));
  }
}

/** Tingkat kualitas grafis. */
export interface Quality {
  name: string;
  pixel: number;
  samples: number;
  shadow: number;
  cascades: number[];
  pcf: number;
  grid: number;
  range: number;
  /** [jumlah, radius dalam, radius luar, lebar helai, segmen] */
  grass: [number, number, number, number, number][];
  vegDist: number;
  vegDetail: number;
  bloom: number;
  rays: boolean;
  sharpen: boolean;
  sea: [number, number];
  minScale: number;
}

export const QUALITY: Record<string, Quality> = {
  hemat: { name: 'Hemat', pixel: 1, samples: 0, shadow: 1024, cascades: [34], pcf: 4, grid: 16, range: 58, grass: [[12000, 0, 17, 0.034, 2]], vegDist: 0.42, vegDetail: 0.42, bloom: 3, rays: false, sharpen: true, sea: [70, 72], minScale: 0.5 },
  sedang: { name: 'Sedang', pixel: 1.35, samples: 2, shadow: 1024, cascades: [24, 100], pcf: 4, grid: 16, range: 80, grass: [[18000, 0, 11, 0.024, 3], [20000, 11, 32, 0.048, 2]], vegDist: 0.62, vegDetail: 0.62, bloom: 4, rays: false, sharpen: true, sea: [90, 96], minScale: 0.55 },
  tinggi: { name: 'Tinggi', pixel: 1.75, samples: 4, shadow: 2048, cascades: [24, 120], pcf: 5, grid: 32, range: 140, grass: [[52000, 0, 14, 0.019, 4], [72000, 14, 48, 0.040, 3]], vegDist: 1, vegDetail: 0.9, bloom: 5, rays: true, sharpen: false, sea: [120, 128], minScale: 0.6 },
  ultra: { name: 'Ultra', pixel: 2, samples: 4, shadow: 4096, cascades: [28, 150], pcf: 9, grid: 32, range: 190, grass: [[90000, 0, 17, 0.017, 5], [150000, 17, 66, 0.036, 3]], vegDist: 1.25, vegDetail: 1.3, bloom: 6, rays: true, sharpen: false, sea: [150, 180], minScale: 0.7 },
};

/** Tebakan awal dari perangkat; penyesuaian halus dilakukan saat bermain. */
export function guessQuality(gl: WebGL2RenderingContext): string {
  const touch = matchMedia('(pointer: coarse)').matches;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  const mem = (navigator as { deviceMemory?: number }).deviceMemory ?? 4;
  if (/SwiftShader|llvmpipe|Software/i.test(gpu)) return 'hemat';
  if (touch) {
    if (/Apple GPU/i.test(gpu)) return 'sedang';
    const adreno = /Adreno.*?(\d{3})/i.exec(gpu);
    if (adreno) return +adreno[1] >= 640 ? 'sedang' : 'hemat';
    if (/Mali-G(7[1-9]|6[1-9]\d|7\d\d)|Immortalis|Xclipse/i.test(gpu)) return 'sedang';
    return mem >= 8 ? 'sedang' : 'hemat';
  }
  if (/RTX|RX [6-9]\d{3}|Apple M[1-9]|Arc/i.test(gpu)) return 'tinggi';
  if (/Intel.*(HD|UHD)|Mali|Adreno|GT 7|GT 6/i.test(gpu)) return 'sedang';
  return 'tinggi';
}

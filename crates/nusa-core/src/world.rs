//! Data dunia yang sudah di-decode, kueri medan, dan pemilihan LOD (CDLOD).
use crate::codec::decode_map;
use crate::math::*;

pub const N: usize = 2048;
pub const M: usize = 1024;
pub const SIZE: f32 = 3072.0;
pub const HALF: f32 = SIZE * 0.5;
pub const CELL: f32 = SIZE / N as f32;
pub const MCELL: f32 = SIZE / M as f32;
/// Posisi dunia sampel (0,0); simpul mesh jatuh tepat di sampel.
pub const ORIGIN: f32 = -HALF + CELL * 0.5;
const BASE: usize = 16;

pub struct World {
    pub h: Vec<f32>,
    pub nrm: Vec<u8>,
    /// hutan, sabana, abu, dataran tinggi
    pub reg: Vec<u8>,
    /// pasir, jalan, pelataran, sawah
    pub surf: Vec<u8>,
    /// terbit, terbenam, AO, jenis sawah
    pub light: Vec<u8>,
    pub wl: Vec<f32>,
    pub pyr: Vec<Vec<(f32, f32)>>,
    pub lods: Vec<f32>,
}

fn u32_at(b: &[u8], p: usize) -> u32 {
    u32::from_le_bytes([b[p], b[p + 1], b[p + 2], b[p + 3]])
}

impl World {
    pub fn load(b: &[u8]) -> Option<World> {
        if b.len() < 12 || &b[..8] != b"NUSA0001" {
            return None;
        }
        let mut p = 12;
        let mut h = vec![0f32; N * N];
        let mut maps: Vec<Vec<u8>> = vec![];
        for s in 0..u32_at(b, 8) {
            let (w, hh, planes) = (u32_at(b, p) as usize, u32_at(b, p + 4) as usize, u32_at(b, p + 8) as usize);
            p += 16;
            let mut m = if s == 0 { vec![] } else { vec![0u8; w * hh * planes] };
            for c in 0..planes {
                let len = u32_at(b, p) as usize;
                p += 4;
                let src = &b[p..p + len];
                p += len;
                if s == 0 {
                    decode_map(src, w, hh, |y, r| {
                        for (d, v) in h[y * w..(y + 1) * w].iter_mut().zip(r) {
                            *d = *v as f32 * 0.01 - 60.0;
                        }
                    });
                } else {
                    let mul = if s == 3 && c == 3 { 127 } else if s == 3 { 2 } else { 4 };
                    decode_map(src, w, hh, |y, r| {
                        for (x, v) in r.iter().enumerate() {
                            m[(y * w + x) * planes + c] = (*v * mul).clamp(0, 255) as u8;
                        }
                    });
                }
            }
            if s > 0 {
                maps.push(m);
            }
        }
        let light = maps.pop()?;
        let surf = maps.pop()?;
        let reg = maps.pop()?;
        let mut w = World { h, nrm: vec![], reg, surf, light, wl: vec![0.0; M * M], pyr: vec![], lods: vec![] };
        w.build_normals();
        w.build_pyramid();
        Some(w)
    }

    fn build_normals(&mut self) {
        let mut o = vec![0u8; N * N * 2];
        for j in 0..N {
            let (ju, jd) = (j.saturating_sub(1) * N, (j + 1).min(N - 1) * N);
            for i in 0..N {
                let (il, ir) = (i.saturating_sub(1), (i + 1).min(N - 1));
                let dx = self.h[j * N + il] - self.h[j * N + ir];
                let dz = self.h[ju + i] - self.h[jd + i];
                let y = 2.0 * CELL;
                let inv = 1.0 / (dx * dx + dz * dz + y * y).sqrt();
                let k = (j * N + i) * 2;
                o[k] = (dx * inv * 127.0 + 128.0) as u8;
                o[k + 1] = (dz * inv * 127.0 + 128.0) as u8;
            }
        }
        self.nrm = o;
    }

    fn build_pyramid(&mut self) {
        let n = N / BASE;
        let mut l0 = vec![(1e9f32, -1e9f32); n * n];
        for j in 0..n {
            for i in 0..n {
                let e = &mut l0[j * n + i];
                for y in j * BASE..=((j + 1) * BASE).min(N - 1) {
                    for x in i * BASE..=((i + 1) * BASE).min(N - 1) {
                        let v = self.h[y * N + x];
                        e.0 = e.0.min(v);
                        e.1 = e.1.max(v);
                    }
                }
            }
        }
        self.pyr = vec![l0];
        let mut n = n;
        while n > 1 {
            let prev = self.pyr.last().unwrap();
            let m = n / 2;
            let mut l = vec![(0f32, 0f32); m * m];
            for j in 0..m {
                for i in 0..m {
                    let q = [prev[j * 2 * n + i * 2], prev[j * 2 * n + i * 2 + 1], prev[(j * 2 + 1) * n + i * 2], prev[(j * 2 + 1) * n + i * 2 + 1]];
                    l[j * m + i] = q.iter().fold((1e9, -1e9), |a: (f32, f32), b| (a.0.min(b.0), a.1.max(b.1)));
                }
            }
            self.pyr.push(l);
            n = m;
        }
    }

    /// Tinggi medan persis seperti segitiga yang digambar GPU pada LOD 0.
    #[inline]
    pub fn height(&self, x: f32, z: f32) -> f32 {
        let fx = ((x - ORIGIN) / CELL).clamp(0.0, N as f32 - 1.001);
        let fz = ((z - ORIGIN) / CELL).clamp(0.0, N as f32 - 1.001);
        let (i, j) = (fx as usize, fz as usize);
        let (u, v) = (fx - i as f32, fz - j as f32);
        let k = j * N + i;
        let (b, c) = (self.h[k + 1], self.h[k + N]);
        if u + v <= 1.0 {
            let a = self.h[k];
            a + (b - a) * u + (c - a) * v
        } else {
            let d = self.h[k + N + 1];
            d + (c - d) * (1.0 - u) + (b - d) * (1.0 - v)
        }
    }

    /// Normal yang dihaluskan di sekitar titik, dipakai fisika.
    pub fn normal(&self, x: f32, z: f32) -> V3 {
        const E: f32 = 0.9;
        v3(
            self.height(x - E, z) - self.height(x + E, z),
            2.0 * E,
            self.height(x, z - E) - self.height(x, z + E),
        )
        .norm()
    }

    #[inline]
    fn mi(x: f32) -> usize {
        ((x + HALF) / MCELL).clamp(0.0, M as f32 - 1.0) as usize
    }
    #[inline]
    pub fn region(&self, x: f32, z: f32) -> [f32; 4] {
        let k = (Self::mi(z) * M + Self::mi(x)) * 4;
        std::array::from_fn(|c| self.reg[k + c] as f32 / 252.0)
    }
    #[inline]
    pub fn surface(&self, x: f32, z: f32) -> [f32; 4] {
        let k = (Self::mi(z) * M + Self::mi(x)) * 4;
        std::array::from_fn(|c| self.surf[k + c] as f32 / 252.0)
    }
    /// Muka air tenang di titik ini (laut = 0, danau dan sungai lebih tinggi).
    pub fn water_level(&self, x: f32, z: f32) -> f32 {
        let fx = ((x + HALF) / MCELL - 0.5).clamp(0.0, M as f32 - 1.001);
        let fz = ((z + HALF) / MCELL - 0.5).clamp(0.0, M as f32 - 1.001);
        let (i, j) = (fx as usize, fz as usize);
        let k = j * M + i;
        let q = [self.wl[k], self.wl[k + 1], self.wl[k + M], self.wl[k + M + 1]];
        let (u, v) = (fx - i as f32, fz - j as f32);
        lerp(lerp(q[0], q[1], u), lerp(q[2], q[3], u), v)
    }
    /// Isi peta muka air dari danau [x,z,r,level] dan titik sungai [x,z,level,lebar].
    pub fn set_water(&mut self, lake: &[f32], river: &[f32]) {
        let mut near = vec![1e9f32; M * M];
        for p in river.chunks_exact(4) {
            self.stamp(p[0], p[1], p[3] + 7.0, |w, k, d| {
                if d < near[k] {
                    near[k] = d;
                    w.wl[k] = p[2];
                }
            });
        }
        self.stamp(lake[0], lake[1], lake[2] + 34.0, |w, k, _| w.wl[k] = w.wl[k].max(lake[3]));
    }
    fn stamp(&mut self, x: f32, z: f32, r: f32, mut f: impl FnMut(&mut World, usize, f32)) {
        for j in Self::mi(z - r)..=Self::mi(z + r) {
            for i in Self::mi(x - r)..=Self::mi(x + r) {
                let dx = -HALF + (i as f32 + 0.5) * MCELL - x;
                let dz = -HALF + (j as f32 + 0.5) * MCELL - z;
                let d = (dx * dx + dz * dz).sqrt();
                if d <= r {
                    f(self, j * M + i, d);
                }
            }
        }
    }

    /// Pilih simpul medan. `grid` = 16 atau 32 sel per simpul.
    pub fn select(&mut self, cam: V3, planes: &[f32], grid: usize, r0: f32, min_h: f32) -> &[f32] {
        let mut out = std::mem::take(&mut self.lods);
        out.clear();
        let base = if grid == 32 { 1 } else { 0 };
        let top = self.pyr.len() - 1;
        let s = Sel { w: self, cam, planes, base, r0, min_h };
        s.go(top, 0, 0, &mut out);
        self.lods = out;
        &self.lods
    }
}

struct Sel<'a> {
    w: &'a World,
    cam: V3,
    planes: &'a [f32],
    base: usize,
    r0: f32,
    min_h: f32,
}
impl Sel<'_> {
    fn go(&self, lv: usize, i: usize, j: usize, out: &mut Vec<f32>) -> bool {
        let n = self.w.pyr[0].len().isqrt() >> lv;
        let (lo, hi) = self.w.pyr[lv][j * n + i];
        let size = (BASE << lv) as f32 * CELL;
        let (x, z) = (ORIGIN + i as f32 * size, ORIGIN + j as f32 * size);
        // Jarak mendatar ditambah tinggi kamera di atas tanah (cam.y), bukan jarak 3D. Selisih tinggi
        // di dalam satu petak tebing bisa membuat dua tingkat yang terpaut dua level bersebelahan
        // dan meninggalkan celah; metrik ini sama persis dengan yang dipakai shader medan.
        let (dx, dz) = (self.cam.x.clamp(x, x + size) - self.cam.x, self.cam.z.clamp(z, z + size) - self.cam.z);
        let d2 = dx * dx + dz * dz + self.cam.y * self.cam.y;
        let l = lv - self.base;
        let range = |l: usize| self.r0 * (1u32 << l) as f32;
        let top = lv == self.w.pyr.len() - 1;
        if !top && d2 > range(l) * range(l) {
            return false;
        }
        if hi < self.min_h || !self.visible(x, z, size, lo, hi) {
            return true;
        }
        if l == 0 || d2 > range(l - 1) * range(l - 1) {
            out.extend_from_slice(&[x, z, size, l as f32]);
            return true;
        }
        for (a, b) in [(0, 0), (1, 0), (0, 1), (1, 1)] {
            let (ci, cj) = (i * 2 + a, j * 2 + b);
            if !self.go(lv - 1, ci, cj, out) {
                let hs = size * 0.5;
                let (cx, cz) = (x + a as f32 * hs, z + b as f32 * hs);
                let (lo, hi) = self.w.pyr[lv - 1][cj * n * 2 + ci];
                if hi >= self.min_h && self.visible(cx, cz, hs, lo, hi) {
                    out.extend_from_slice(&[cx, cz, hs, (l - 1) as f32]);
                }
            }
        }
        true
    }
    fn visible(&self, x: f32, z: f32, s: f32, lo: f32, hi: f32) -> bool {
        box_visible(self.planes, v3(x, lo - 1.0, z), v3(x + s, hi + 1.0, z + s))
    }
}

pub fn box_visible(planes: &[f32], lo: V3, hi: V3) -> bool {
    for p in planes.chunks_exact(4) {
        let x = if p[0] > 0.0 { hi.x } else { lo.x };
        let y = if p[1] > 0.0 { hi.y } else { lo.y };
        let z = if p[2] > 0.0 { hi.z } else { lo.z };
        if p[0] * x + p[1] * y + p[2] * z + p[3] < 0.0 {
            return false;
        }
    }
    true
}
pub fn sphere_visible(planes: &[f32], c: V3, r: f32) -> bool {
    planes.chunks_exact(4).all(|p| p[0] * c.x + p[1] * c.y + p[2] * c.z + p[3] > -r)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Petak medan yang bersebelahan tidak boleh terpaut lebih dari satu tingkat detail,
    /// karena morf vertex hanya bisa menjembatani satu tingkat. Lebih dari itu berarti celah.
    #[test]
    fn neighbouring_nodes_differ_by_at_most_one_level() {
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../../web/public/world/world.bin");
        let mut w = World::load(&std::fs::read(path).expect("world.bin")).expect("format dunia");
        for (grid, r0) in [(16, 70.0), (16, 80.0), (32, 140.0), (32, 190.0)] {
            let cell = if grid == 32 { 48.0 } else { 24.0 };
            let n = (3072.0 / cell) as usize;
            for k in 0..240 {
                let a = k as f32 * 2.399;
                let r = 95.0 * (k as f32).sqrt();
                let cam = v3(a.cos() * r, [1.6, 12.0, 60.0, 240.0][k % 4], a.sin() * r);
                let mut map = vec![-1i32; n * n];
                for q in w.select(cam, &[], grid, r0, -999.0).chunks_exact(4) {
                    let (i, j) = (((q[0] - ORIGIN) / cell).round() as usize, ((q[1] - ORIGIN) / cell).round() as usize);
                    let m = (q[2] / cell).round() as usize;
                    for y in j..j + m {
                        for x in i..i + m {
                            assert_eq!(map[y * n + x], -1, "petak tumpang tindih");
                            map[y * n + x] = q[3] as i32;
                        }
                    }
                }
                for y in 0..n {
                    for x in 0..n {
                        let l = map[y * n + x];
                        assert!(l >= 0, "petak bolong di {x},{y}");
                        for (dx, dy) in [(1, 0), (0, 1)] {
                            if x + dx < n && y + dy < n {
                                let o = map[(y + dy) * n + x + dx];
                                assert!((l - o).abs() <= 1, "tingkat {l} bertemu {o}: kisi {grid}, r0 {r0}, kamera {:?}", (cam.x, cam.y, cam.z));
                            }
                        }
                    }
                }
            }
        }
    }
}

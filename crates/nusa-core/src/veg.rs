//! Sebaran tumbuhan dan batu yang deterministik, plus pemilihan LOD per frame.
use crate::math::*;
use crate::noise::*;
use crate::world::*;

/// Jenis tumbuhan. Urutannya sama dengan daftar `FLORA` di sisi TypeScript.
#[repr(u8)]
#[derive(Clone, Copy, PartialEq)]
pub enum K {
    Kelapa,
    Trembesi,
    Meranti,
    Pisang,
    Bambu,
    Cemara,
    Lontar,
    Kamboja,
    PohonMati,
    Semak,
    Pakis,
    Kembang,
    BatuBesar,
    BatuKecil,
    BatuLava,
    Karang,
    KarangKipas,
    Lamun,
    Teratai,
    Kayu,
    Jamur,
}
pub const KINDS: usize = 21;

/// (jarak LOD0, jarak LOD1, jarak maksimum, radius batang, tinggi tabrakan)
pub const SPEC: [(f32, f32, f32, f32, f32); KINDS] = [
    (55.0, 190.0, 1500.0, 0.28, 8.0),
    (60.0, 210.0, 1700.0, 0.55, 7.0),
    (60.0, 210.0, 1700.0, 0.50, 12.0),
    (45.0, 120.0, 420.0, 0.22, 3.0),
    (45.0, 150.0, 800.0, 0.80, 7.0),
    (55.0, 190.0, 1500.0, 0.34, 9.0),
    (55.0, 190.0, 1500.0, 0.32, 8.0),
    (45.0, 130.0, 600.0, 0.28, 2.5),
    (50.0, 160.0, 900.0, 0.30, 5.0),
    (34.0, 100.0, 260.0, 0.0, 0.0),
    (28.0, 75.0, 170.0, 0.0, 0.0),
    (30.0, 85.0, 200.0, 0.0, 0.0),
    (60.0, 200.0, 520.0, 0.0, 0.0),
    (30.0, 80.0, 190.0, 0.0, 0.0),
    (55.0, 180.0, 400.0, 0.0, 0.0),
    (26.0, 70.0, 130.0, 0.0, 0.0),
    (26.0, 70.0, 130.0, 0.0, 0.0),
    (24.0, 60.0, 100.0, 0.0, 0.0),
    (40.0, 90.0, 260.0, 0.0, 0.0),
    (35.0, 90.0, 220.0, 0.0, 0.0),
    (22.0, 50.0, 90.0, 0.0, 0.0),
];

#[derive(Clone, Copy)]
pub struct Inst {
    pub p: V3,
    pub yaw: f32,
    pub s: f32,
    pub tint: f32,
    pub kind: u8,
}

pub const CHUNK: f32 = 64.0;
pub const CN: usize = (SIZE / CHUNK) as usize;

pub struct Veg {
    pub list: Vec<Inst>,
    /// Awal tiap petak dalam `list`.
    pub start: Vec<u32>,
    pub bounds: Vec<(f32, f32)>,
    pub out: Vec<f32>,
    /// Untuk tiap jenis × LOD (0,1,2): (offset, jumlah).
    pub ranges: Vec<u32>,
    bins: Vec<Vec<f32>>,
}

fn cell_of(x: f32, z: f32) -> usize {
    let c = |v: f32| ((v + HALF) / CHUNK).clamp(0.0, CN as f32 - 1.0) as usize;
    c(z) * CN + c(x)
}

impl Veg {
    pub fn empty() -> Veg {
        Veg { list: vec![], start: vec![0; CN * CN + 1], bounds: vec![(0.0, 0.0); CN * CN], out: vec![], ranges: vec![0; KINDS * 6], bins: vec![vec![]; KINDS * 3] }
    }

    pub fn build(w: &World, clear: &[f32]) -> Veg {
        let mut ban = vec![false; M * M];
        for c in clear.chunks_exact(3) {
            let mi = |v: f32| ((v + HALF) / MCELL).clamp(0.0, M as f32 - 1.0) as usize;
            for j in mi(c[1] - c[2])..=mi(c[1] + c[2]) {
                for i in mi(c[0] - c[2])..=mi(c[0] + c[2]) {
                    let dx = -HALF + (i as f32 + 0.5) * MCELL - c[0];
                    let dz = -HALF + (j as f32 + 0.5) * MCELL - c[1];
                    if dx * dx + dz * dz < c[2] * c[2] {
                        ban[j * M + i] = true;
                    }
                }
            }
        }
        let banned = |x: f32, z: f32| {
            let mi = |v: f32| ((v + HALF) / MCELL).clamp(0.0, M as f32 - 1.0) as usize;
            ban[mi(z) * M + mi(x)]
        };
        let mut all: Vec<Inst> = Vec::with_capacity(70000);
        let mut add = |k: K, x: f32, y: f32, z: f32, s: f32, r: u32| {
            all.push(Inst {
                p: v3(x, y, z),
                yaw: (r & 1023) as f32 / 1023.0 * TAU,
                s,
                tint: ((r >> 10) & 255) as f32 / 255.0,
                kind: k as u8,
            })
        };

        // Pohon.
        const S: f32 = 5.2;
        let n = (SIZE / S) as i32;
        for j in 0..n {
            for i in 0..n {
                let r = hash2(i, j, 901);
                let r1 = hash01(i, j, 902);
                let r2 = hash01(i, j, 903);
                let x = -HALF + (i as f32 + 0.15 + 0.7 * hash01(i, j, 904)) * S;
                let z = -HALF + (j as f32 + 0.15 + 0.7 * hash01(i, j, 905)) * S;
                let h = w.height(x, z);
                if h < 0.7 || banned(x, z) {
                    continue;
                }
                let sf = w.surface(x, z);
                if sf[1] > 0.12 || sf[2] > 0.05 || sf[3] > 0.04 {
                    continue;
                }
                let ny = w.normal(x, z).y;
                if ny < 0.74 || h < w.water_level(x, z) + 0.5 {
                    continue;
                }
                let rg = w.region(x, z);
                let clump = fbm(x / 62.0, z / 62.0, 3, 906) * 0.5 + 0.5;
                let kabut = ((x - 1090.0).powi(2) + (z + 720.0).powi(2)).sqrt() < 330.0;
                let size = 0.8 + 0.45 * r2;
                let y = h - 0.12;
                if kabut {
                    if h > 3.0 && r1 < 0.20 * clump * 1.6 {
                        add(if r2 < 0.66 { K::PohonMati } else { K::Cemara }, x, y, z, size, r);
                    }
                    continue;
                }
                if rg[2] > 0.45 {
                    let up = sstep(210.0, 70.0, h);
                    if r1 < 0.05 * up {
                        add(if r2 < 0.5 { K::PohonMati } else { K::Cemara }, x, y, z, size * 0.9, r);
                    }
                    continue;
                }
                if sf[0] > 0.30 && h < 5.0 {
                    if r1 < 0.20 * sstep(0.30, 0.62, clump) + 0.02 {
                        add(K::Kelapa, x, y, z, 0.82 + 0.4 * r2, r);
                    }
                    continue;
                }
                if rg[3] > 0.4 {
                    if r1 < 0.42 * sstep(0.36, 0.68, clump) + 0.02 {
                        add(if r2 < 0.86 { K::Cemara } else { K::Trembesi }, x, y, z, size * 1.05, r);
                    }
                    continue;
                }
                if rg[1] > 0.4 {
                    if r1 < 0.035 * sstep(0.35, 0.7, clump) + 0.006 {
                        add(if r2 < 0.62 { K::Lontar } else { K::Trembesi }, x, y, z, size * 0.95, r);
                    }
                    continue;
                }
                if rg[0] > 0.35 {
                    if r1 < 0.46 * rg[0] * (0.5 + 0.7 * clump) {
                        let t = hash01(i, j, 907);
                        let k = if t < 0.36 { K::Meranti } else if t < 0.68 { K::Trembesi } else if t < 0.80 { K::Pisang } else if t < 0.93 { K::Bambu } else { K::Kelapa };
                        add(k, x, y, z, size * 1.12, r);
                    }
                    continue;
                }
                if r1 < 0.13 * sstep(0.46, 0.78, clump) + 0.006 {
                    let t = hash01(i, j, 908);
                    let k = if h < 9.0 && t < 0.42 { K::Kelapa } else if t < 0.56 { K::Trembesi } else if t < 0.70 { K::Pisang } else if t < 0.84 { K::Bambu } else { K::Kamboja };
                    add(k, x, y, z, size, r);
                }
            }
        }

        // Semak, pakis, bunga, batu, dan isi laut dangkal.
        const Q: f32 = 3.3;
        let n = (SIZE / Q) as i32;
        for j in 0..n {
            for i in 0..n {
                let r = hash2(i, j, 951);
                let r1 = hash01(i, j, 952);
                if r1 > 0.42 {
                    continue;
                }
                let r2 = hash01(i, j, 953);
                let t = hash01(i, j, 954);
                let x = -HALF + (i as f32 + hash01(i, j, 955)) * Q;
                let z = -HALF + (j as f32 + hash01(i, j, 956)) * Q;
                let h = w.height(x, z);
                if h < -13.0 || banned(x, z) {
                    continue;
                }
                let wl = w.water_level(x, z);
                let y = h - 0.05;
                if h < -1.1 {
                    // Karang tumbuh berumpun: satu induk besar dikelilingi anakan yang lebih kecil.
                    let reef = fbm(x / 30.0, z / 30.0, 3, 957) * 0.5 + 0.5;
                    let dens = sstep(0.42, 0.62, reef) * sstep(-13.0, -8.0, h);
                    if r1 < 0.40 * dens {
                        for c in 0..1 + (dens * (1.0 + 3.0 * t)) as i32 {
                            let q = hash2(i * 7 + c, j * 5 - c, 961);
                            let (qa, qb, qc) = ((q & 1023) as f32 / 1023.0, ((q >> 10) & 255) as f32 / 255.0, ((q >> 18) & 255) as f32 / 255.0);
                            let far = if c == 0 { 0.0 } else { 0.7 + 1.1 * qb };
                            let (px, pz) = (x + (qa * TAU).sin() * far, z + (qa * TAU).cos() * far);
                            let ph = w.height(px, pz);
                            if ph > -0.9 {
                                continue;
                            }
                            let k = if qc < 0.42 { K::Karang } else if qc < 0.72 { K::KarangKipas } else { K::Lamun };
                            add(k, px, ph - 0.05, pz, if c == 0 { 0.95 + 0.9 * r2 } else { 0.5 + 0.6 * qb }, q);
                        }
                    } else if r1 < 0.012 {
                        add(K::BatuBesar, x, y - 0.3, z, 0.4 + 0.6 * r2, r);
                    }
                    continue;
                }
                if h < wl - 0.2 {
                    if wl > 100.0 && h > wl - 2.6 && h < wl - 0.6 && r1 < 0.2 * sstep(0.5, 0.7, fbm(x / 24.0, z / 24.0, 2, 958) * 0.5 + 0.5) {
                        add(K::Teratai, x, wl + 0.02, z, 0.8 + 0.5 * r2, r);
                    } else if r1 < 0.03 {
                        add(K::BatuKecil, x, y, z, 0.8 + r2, r);
                    }
                    continue;
                }
                let sf = w.surface(x, z);
                if sf[1] > 0.15 || sf[2] > 0.05 || sf[3] > 0.04 || h < 0.3 {
                    continue;
                }
                let ny = w.normal(x, z).y;
                let rg = w.region(x, z);
                if ny < 0.80 {
                    if ny > 0.55 && r1 < 0.045 {
                        add(if rg[2] > 0.4 { K::BatuLava } else { K::BatuBesar }, x, y - 0.35, z, 0.55 + 1.1 * r2 * r2, r);
                    }
                    continue;
                }
                if rg[2] > 0.45 {
                    if r1 < 0.05 {
                        add(if t < 0.5 { K::BatuLava } else { K::BatuKecil }, x, y - 0.1, z, 0.5 + 1.0 * r2 * r2, r);
                    }
                    continue;
                }
                if sf[0] > 0.45 {
                    if r1 < 0.012 {
                        add(if t < 0.4 { K::BatuBesar } else if t < 0.7 { K::BatuKecil } else { K::Kayu }, x, y - 0.05, z, 0.5 + 0.7 * r2, r);
                    }
                    continue;
                }
                let clump = fbm(x / 26.0, z / 26.0, 3, 959) * 0.5 + 0.5;
                if rg[0] > 0.35 {
                    if r1 < 0.34 * sstep(0.32, 0.62, clump) {
                        let k = if t < 0.50 { K::Pakis } else if t < 0.78 { K::Semak } else if t < 0.90 { K::Kembang } else if t < 0.94 { K::Jamur } else if t < 0.96 { K::Kayu } else { K::BatuKecil };
                        add(k, x, y, z, 0.75 + 0.6 * r2, r);
                    }
                } else if rg[1] > 0.4 {
                    if r1 < 0.02 {
                        add(if t < 0.45 { K::Semak } else if t < 0.8 { K::BatuKecil } else { K::BatuBesar }, x, y, z, 0.5 + 0.7 * r2, r);
                    }
                } else if r1 < 0.13 * sstep(0.45, 0.72, clump) + 0.008 {
                    let k = if t < 0.42 { K::Semak } else if t < 0.66 { K::Kembang } else if t < 0.84 { K::Pakis } else if t < 0.93 { K::BatuKecil } else { K::BatuBesar };
                    add(k, x, y, z, 0.6 + 0.6 * r2, r);
                }
            }
        }

        // Urutkan menurut petak.
        let mut count = vec![0u32; CN * CN + 1];
        for i in &all {
            count[cell_of(i.p.x, i.p.z) + 1] += 1;
        }
        for i in 0..CN * CN {
            count[i + 1] += count[i];
        }
        let start = count.clone();
        let mut list = vec![Inst { p: V3::ZERO, yaw: 0.0, s: 0.0, tint: 0.0, kind: 0 }; all.len()];
        let mut bounds = vec![(1e9f32, -1e9f32); CN * CN];
        for i in all {
            let c = cell_of(i.p.x, i.p.z);
            list[count[c] as usize] = i;
            count[c] += 1;
            bounds[c].0 = bounds[c].0.min(i.p.y);
            bounds[c].1 = bounds[c].1.max(i.p.y);
        }
        Veg { list, start, bounds, out: vec![], ranges: vec![0; KINDS * 3 * 2], bins: vec![vec![]; KINDS * 3] }
    }

    /// Kumpulkan instans terlihat. Keluaran per instans: x, y, z, yaw, skala, tint.
    pub fn select(&mut self, cam: V3, planes: &[f32], dist_mul: f32, detail: f32) {
        for b in self.bins.iter_mut() {
            b.clear();
        }
        let max_d = 1700.0 * dist_mul;
        for cj in 0..CN {
            for ci in 0..CN {
                let c = cj * CN + ci;
                let (a, b) = (self.start[c] as usize, self.start[c + 1] as usize);
                if a == b {
                    continue;
                }
                let (x, z) = (-HALF + ci as f32 * CHUNK, -HALF + cj as f32 * CHUNK);
                let (lo, hi) = self.bounds[c];
                let q = v3(cam.x.clamp(x, x + CHUNK), cam.y.clamp(lo, hi + 12.0), cam.z.clamp(z, z + CHUNK));
                let near = (q - cam).len2();
                if near > max_d * max_d || near > 40.0 * 40.0 && !box_visible(planes, v3(x - 6.0, lo - 1.0, z - 6.0), v3(x + CHUNK + 6.0, hi + 24.0, z + CHUNK + 6.0)) {
                    continue;
                }
                for i in &self.list[a..b] {
                    let sp = &SPEC[i.kind as usize];
                    let d = (i.p - cam).len();
                    let far = sp.2 * dist_mul;
                    if d > far {
                        continue;
                    }
                    let (d0, d1) = (sp.0 * detail, sp.1 * detail);
                    let rec = [i.p.x, i.p.y, i.p.z, i.yaw, i.s, i.tint];
                    let k = i.kind as usize * 3;
                    // Pita tumpang tindih supaya LOD bisa saling memudar.
                    if d < d0 * 1.12 {
                        self.bins[k].extend_from_slice(&rec);
                    }
                    if d > d0 * 0.88 && d < d1 * 1.12 {
                        self.bins[k + 1].extend_from_slice(&rec);
                    }
                    if d > d1 * 0.88 {
                        self.bins[k + 2].extend_from_slice(&rec);
                    }
                }
            }
        }
        self.out.clear();
        for (i, b) in self.bins.iter().enumerate() {
            self.ranges[i * 2] = (self.out.len() / 6) as u32;
            self.ranges[i * 2 + 1] = (b.len() / 6) as u32;
            self.out.extend_from_slice(b);
        }
    }

    /// Instans di sekitar titik (3×3 petak) yang punya batang padat.
    pub fn near(&self, p: V3, r: f32, mut f: impl FnMut(&Inst, f32, f32)) {
        let c = |v: f32| ((v + HALF) / CHUNK).floor().clamp(0.0, CN as f32 - 1.0) as usize;
        for cj in c(p.z - r)..=c(p.z + r) {
            for ci in c(p.x - r)..=c(p.x + r) {
                let k = cj * CN + ci;
                for i in &self.list[self.start[k] as usize..self.start[k + 1] as usize] {
                    let sp = &SPEC[i.kind as usize];
                    if (i.p.x - p.x).abs() < r && (i.p.z - p.z).abs() < r {
                        f(i, sp.3 * i.s, sp.4 * i.s);
                    }
                }
            }
        }
    }
}

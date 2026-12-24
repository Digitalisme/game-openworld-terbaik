//! Cahaya medan yang dipanggang: kapan matahari muncul dan hilang di balik
//! gunung untuk setiap titik, plus keterbukaan langit (AO).
use crate::terrain::Terrain;
use crate::util::*;
use nusa_core::math::*;

/// Kemiringan bidang lintasan matahari ke arah selatan.
pub const TILT: f32 = 0.52;

pub struct Light {
    pub rise: Vec<f32>,
    pub set: Vec<f32>,
    pub ao: Vec<f32>,
    pub low: Vec<f32>,
}

/// Arah matahari untuk sudut lintasan 0 (timur) .. PI (barat).
pub fn sun_dir(a: f32) -> V3 {
    v3(a.cos(), a.sin() * TILT.cos(), a.sin() * TILT.sin())
}

pub fn bake(t: &Terrain) -> Light {
    let t0 = std::time::Instant::now();
    let mut low = vec![0f32; M * M];
    par_rows(&mut low, M, |j, row| {
        for (i, v) in row.iter_mut().enumerate() {
            let k = j * 2 * N + i * 2;
            *v = 0.25 * (t.h[k] + t.h[k + 1] + t.h[k + N] + t.h[k + N + 1]);
        }
    });
    let hmax = low.iter().cloned().fold(0.0, f32::max);
    let lit = |x: f32, y: f32, z: f32, a: f32| -> bool {
        let d = sun_dir(a);
        let mut s = 5.0;
        while s < 1900.0 {
            let (px, py, pz) = (x + d.x * s, y + d.y * s, z + d.z * s);
            if py > hmax || px.abs() > HALF || pz.abs() > HALF {
                return true;
            }
            if sample_n(&low, M, MCELL, px, pz) > py {
                return false;
            }
            s *= 1.075;
            s += 1.0;
        }
        true
    };
    let horizon = |west: bool| {
        let mut o = vec![0f32; M * M];
        par_rows(&mut o, M, |j, row| {
            for (i, v) in row.iter_mut().enumerate() {
                let (x, z) = (mpos(i), mpos(j));
                let y = low[j * M + i].max(0.0) + 0.7;
                let (mut a, mut b) = (0.0f32, PI * 0.5);
                for _ in 0..8 {
                    let m = 0.5 * (a + b);
                    if lit(x, y, z, if west { PI - m } else { m }) {
                        b = m;
                    } else {
                        a = m;
                    }
                }
                *v = b / (PI * 0.5);
            }
        });
        blur(&o, M, 1, 1)
    };
    let rise = horizon(false);
    let set = horizon(true);
    println!("horizon {:?}", t0.elapsed());
    let mut ao = vec![0f32; M * M];
    par_rows(&mut ao, M, |j, row| {
        for (i, v) in row.iter_mut().enumerate() {
            let (x, z) = (mpos(i), mpos(j));
            let y = low[j * M + i].max(0.0) + 0.4;
            let mut s = 0.0;
            for k in 0..14 {
                let (dz, dx) = (k as f32 / 14.0 * TAU).sin_cos();
                let mut m = 0.0f32;
                let mut r = 3.5;
                while r < 260.0 {
                    let hh = sample_n(&low, M, MCELL, x + dx * r, z + dz * r);
                    m = m.max((hh - y) / r);
                    r *= 1.4;
                }
                // Porsi langit yang terlihat pada arah ini.
                s += 1.0 - m / (1.0 + m * m).sqrt();
            }
            *v = s / 14.0;
        }
    });
    println!("ao {:?}", t0.elapsed());
    Light { rise, set, ao, low }
}

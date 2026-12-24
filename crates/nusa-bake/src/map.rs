//! Peta dalam game bergaya cat air di atas kertas.
use crate::light::Light;
use crate::terrain::*;
use crate::util::*;
use nusa_core::math::*;
use nusa_core::noise::*;

fn mix3(a: [f32; 3], b: [f32; 3], t: f32) -> [f32; 3] {
    [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
}

pub fn draw(t: &Terrain, l: &Light, path: &str) {
    let mut rgb = vec![0u8; M * M * 3];
    let at = |a: &[f32], i: usize, j: usize| {
        let k = j * 2 * N + i * 2;
        0.25 * (a[k] + a[k + 1] + a[k + N] + a[k + N + 1])
    };
    par_rows(&mut rgb, M * 3, |j, row| {
        for i in 0..M {
            let (x, z) = (mpos(i), mpos(j));
            let h = l.low[j * M + i];
            let hx = l.low[j * M + (i + 1).min(M - 1)] - l.low[j * M + i.saturating_sub(1)];
            let hz = l.low[(j + 1).min(M - 1) * M + i] - l.low[j.saturating_sub(1) * M + i];
            let grain = fbm(x / 9.0, z / 9.0, 3, 201) * 0.05 + fbm(x / 160.0, z / 160.0, 3, 202) * 0.05;
            let c = if h < 0.0 {
                let d = -h;
                let mut c = mix3([0.55, 0.80, 0.76], [0.20, 0.50, 0.57], sstep(0.0, 9.0, d));
                c = mix3(c, [0.11, 0.33, 0.43], sstep(8.0, 40.0, d));
                // Garis ombak di sekitar pantai.
                let e = -at(&t.coast, i, j);
                let ring = ((e / 13.0 + fbm(x / 60.0, z / 60.0, 2, 203) * 0.7).fract() - 0.5).abs();
                mix3(c, [0.80, 0.91, 0.86], sstep(0.44, 0.49, ring) * sstep(58.0, 8.0, e) * 0.55)
            } else {
                let r = regions(x, z);
                let mut c = mix3([0.55, 0.66, 0.36], [0.66, 0.70, 0.42], sstep(10.0, 60.0, h));
                c = mix3(c, [0.24, 0.45, 0.28], r[0] * 0.9);
                c = mix3(c, [0.83, 0.70, 0.38], r[1] * 0.85);
                c = mix3(c, [0.42, 0.56, 0.42], r[3] * 0.8);
                c = mix3(c, [0.36, 0.31, 0.32], r[2] * 0.85);
                c = mix3(c, [0.93, 0.84, 0.63], sstep(3.2, 1.6, h) * sstep(60.0, 26.0, at(&t.coast, i, j)));
                let slope = ((hx * hx + hz * hz).sqrt() / (2.0 * MCELL)).atan();
                c = mix3(c, [0.52, 0.47, 0.42], sstep(0.75, 1.05, slope) * 0.8);
                let p = at(&t.paddy, i, j);
                let kd = at(&t.paddy_kind, i, j);
                let pc = if kd < 0.3 { [0.52, 0.74, 0.72] } else if kd < 0.75 { [0.50, 0.74, 0.32] } else { [0.88, 0.76, 0.34] };
                c = mix3(c, pc, p * 0.85);
                c = mix3(c, [0.72, 0.68, 0.62], at(&t.plaza, i, j) * 0.8);
                c = mix3(c, [0.86, 0.75, 0.55], at(&t.path, i, j) * 0.9);
                let n = v3(-hx, 2.0 * MCELL, -hz).norm();
                let sh = n.dot(v3(-0.55, 0.62, -0.56).norm());
                let c2 = mix3(c, [0.20, 0.17, 0.26], sstep(0.62, 0.05, sh) * 0.62);
                mix3(c2, [1.0, 0.97, 0.86], sstep(0.66, 1.0, sh) * 0.28)
            };
            let river = at(&t.river_d, i, j);
            let lake = dist(x, z, (LAKE.0, LAKE.1)) < LAKE.2 + 30.0 && h < LAKE.3;
            let c = if lake || (h > 0.0 && river < 7.0) { mix3(c, [0.32, 0.62, 0.66], 0.9) } else { c };
            // Garis pantai bertinta.
            let ink = sstep(3.4, 0.6, at(&t.coast, i, j).abs());
            let c = mix3(c, [0.16, 0.20, 0.24], ink * 0.75);
            for k in 0..3 {
                row[i * 3 + k] = ((c[k] + grain).clamp(0.0, 1.0) * 255.0) as u8;
            }
        }
    });
    write_ppm(path, M, M, &rgb);
}

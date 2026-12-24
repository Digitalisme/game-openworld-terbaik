use nusa_core::math::*;
use std::thread;

pub const N: usize = 2048;
pub const SIZE: f32 = 3072.0;
pub const HALF: f32 = SIZE * 0.5;
pub const CELL: f32 = SIZE / N as f32;
/// Resolusi peta biome dan cahaya.
pub const M: usize = 1024;
pub const MCELL: f32 = SIZE / M as f32;

#[inline(always)]
pub fn wpos(i: usize) -> f32 {
    -HALF + (i as f32 + 0.5) * CELL
}
#[inline(always)]
pub fn mpos(i: usize) -> f32 {
    -HALF + (i as f32 + 0.5) * MCELL
}

/// Jalankan `f(y, baris)` paralel untuk setiap baris selebar `w`.
pub fn par_rows<T: Send>(data: &mut [T], w: usize, f: impl Fn(usize, &mut [T]) + Sync) {
    let h = data.len() / w;
    let threads = thread::available_parallelism().map(|n| n.get()).unwrap_or(4);
    let per = h.div_ceil(threads * 4);
    let next = std::sync::Mutex::new(data.chunks_mut(per * w).enumerate());
    thread::scope(|s| {
        for _ in 0..threads {
            s.spawn(|| loop {
                let job = next.lock().unwrap().next();
                let Some((ci, chunk)) = job else { break };
                for (k, row) in chunk.chunks_mut(w).enumerate() {
                    f(ci * per + k, row);
                }
            });
        }
    });
}

/// Contoh bilinear dari grid N×N dalam koordinat dunia.
pub fn sample(h: &[f32], x: f32, z: f32) -> f32 {
    sample_n(h, N, CELL, x, z)
}
pub fn sample_n(h: &[f32], n: usize, cell: f32, x: f32, z: f32) -> f32 {
    let fx = ((x + HALF) / cell - 0.5).clamp(0.0, n as f32 - 1.001);
    let fz = ((z + HALF) / cell - 0.5).clamp(0.0, n as f32 - 1.001);
    let (i, j) = (fx as usize, fz as usize);
    let (u, v) = (fx - i as f32, fz - j as f32);
    let k = j * n + i;
    lerp(lerp(h[k], h[k + 1], u), lerp(h[k + n], h[k + n + 1], u), v)
}

/// Transformasi jarak Euclid eksak (Felzenszwalb), hasil dalam sel.
pub fn edt(inside: &[bool], n: usize) -> Vec<f32> {
    const INF: f32 = 1e12;
    let mut g: Vec<f32> = inside.iter().map(|&b| if b { INF } else { 0.0 }).collect();
    let line = |src: &[f32], dst: &mut [f32]| {
        let n = src.len();
        let mut v = vec![0usize; n];
        let mut z = vec![0f32; n + 1];
        let mut k = 0usize;
        z[0] = -INF;
        z[1] = INF;
        for q in 1..n {
            loop {
                let p = v[k];
                let s = ((src[q] + (q * q) as f32) - (src[p] + (p * p) as f32)) / (2.0 * (q as f32 - p as f32));
                if s <= z[k] && k > 0 {
                    k -= 1;
                } else {
                    if s > z[k] {
                        k += 1;
                    }
                    v[k] = q;
                    z[k] = s.max(-INF);
                    z[k + 1] = INF;
                    break;
                }
            }
        }
        let mut k = 0;
        for (q, d) in dst.iter_mut().enumerate() {
            while z[k + 1] < q as f32 {
                k += 1;
            }
            let p = v[k];
            *d = (q as f32 - p as f32).powi(2) + src[p];
        }
    };
    let transpose = |a: &[f32]| {
        let mut t = vec![0f32; n * n];
        par_rows(&mut t, n, |y, row| {
            for (x, r) in row.iter_mut().enumerate() {
                *r = a[x * n + y];
            }
        });
        t
    };
    let mut o = vec![0f32; n * n];
    par_rows(&mut o, n, |y, row| line(&g[y * n..(y + 1) * n], row));
    let t = transpose(&o);
    par_rows(&mut o, n, |y, row| line(&t[y * n..(y + 1) * n], row));
    g = transpose(&o);
    par_rows(&mut g, n, |_, r| r.iter_mut().for_each(|v| *v = v.sqrt()));
    g
}

pub fn blur(a: &[f32], n: usize, r: usize, passes: usize) -> Vec<f32> {
    let mut src = a.to_vec();
    let w = 1.0 / (2 * r + 1) as f32;
    for _ in 0..passes {
        for _ in 0..2 {
            // Kabur horizontal lalu transpos, dua kali = kabur 2D.
            let mut out = vec![0f32; n * n];
            par_rows(&mut out, n, |y, row| {
                let s = &src[y * n..(y + 1) * n];
                let at = |i: isize| s[i.clamp(0, n as isize - 1) as usize];
                let mut acc: f32 = (-(r as isize)..=r as isize).map(at).sum();
                for (x, d) in row.iter_mut().enumerate() {
                    *d = acc * w;
                    acc += at(x as isize + r as isize + 1) - at(x as isize - r as isize);
                }
            });
            let o = &out;
            par_rows(&mut src, n, |y, row| {
                for (x, d) in row.iter_mut().enumerate() {
                    *d = o[x * n + y];
                }
            });
        }
    }
    src
}

/// Titik-titik Catmull-Rom berjarak kira-kira `step` meter.
pub fn spline(pts: &[(f32, f32, f32)], step: f32) -> Vec<(f32, f32, f32)> {
    let mut out = vec![];
    for i in 0..pts.len() - 1 {
        let p0 = pts[i.saturating_sub(1)];
        let (p1, p2) = (pts[i], pts[i + 1]);
        let p3 = pts[(i + 2).min(pts.len() - 1)];
        let len = ((p2.0 - p1.0).powi(2) + (p2.1 - p1.1).powi(2)).sqrt();
        let n = (len / step).ceil().max(1.0) as usize;
        for k in 0..n {
            let t = k as f32 / n as f32;
            let c = |a: f32, b: f32, c: f32, d: f32| {
                0.5 * (2.0 * b + (c - a) * t + (2.0 * a - 5.0 * b + 4.0 * c - d) * t * t + (3.0 * b - a - 3.0 * c + d) * t * t * t)
            };
            out.push((c(p0.0, p1.0, p2.0, p3.0), c(p0.1, p1.1, p2.1, p3.1), lerp(p1.2, p2.2, t)));
        }
    }
    out.push(*pts.last().unwrap());
    out
}

pub fn write_ppm(path: &str, w: usize, h: usize, rgb: &[u8]) {
    let mut o = format!("P6\n{w} {h}\n255\n").into_bytes();
    o.extend_from_slice(rgb);
    std::fs::write(path, o).unwrap();
}

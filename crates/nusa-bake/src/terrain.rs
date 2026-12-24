//! Bentuk kepulauan: garis pantai, gunung, erosi, sungai, terasering, jalan.
use crate::util::*;
use nusa_core::math::*;
use nusa_core::noise::*;

pub struct Flat {
    pub x: f32,
    pub z: f32,
    pub r: f32,
    pub blend: f32,
    pub h: f32,
    /// Permukaan batu (pelataran candi) alih-alih tanah.
    pub plaza: f32,
}

pub const VOLCANO: (f32, f32) = (110.0, -470.0);
pub const LAKE: (f32, f32, f32, f32) = (-470.0, -480.0, 125.0, 122.0);
pub const TERRACE: (f32, f32) = (-345.0, 150.0);
pub const JUNGLE: (f32, f32) = (570.0, 120.0);
pub const SAVANA: (f32, f32) = (-690.0, -40.0);
pub const KABUT: (f32, f32) = (1090.0, -720.0);
pub const NAGA: (f32, f32) = (-1060.0, 800.0);
pub const MERCU: (f32, f32) = (980.0, 830.0);

/// (x, z, rx, rz, rotasi derajat) dari gumpalan penyusun pulau.
const LAND: &[(f32, f32, f32, f32, f32)] = &[
    (110.0, -470.0, 560.0, 480.0, 0.0),
    (-480.0, -480.0, 420.0, 390.0, 20.0),
    (-650.0, -20.0, 360.0, 360.0, 0.0),
    (0.0, 40.0, 640.0, 470.0, 0.0),
    (-190.0, 430.0, 430.0, 250.0, -8.0),
    (570.0, 120.0, 390.0, 390.0, 0.0),
    (470.0, 520.0, 130.0, 260.0, 18.0),
    (980.0, 830.0, 190.0, 160.0, 25.0),
    (-1060.0, 800.0, 260.0, 200.0, -20.0),
    (1090.0, -720.0, 230.0, 250.0, 0.0),
    (330.0, 1020.0, 60.0, 45.0, 0.0),
    (700.0, 930.0, 40.0, 55.0, 0.0),
    (-520.0, 1010.0, 75.0, 50.0, 30.0),
    (-1250.0, 260.0, 60.0, 90.0, 0.0),
    (1230.0, 130.0, 75.0, 60.0, 0.0),
    (-330.0, -1200.0, 80.0, 55.0, 0.0),
    (640.0, -1230.0, 65.0, 65.0, 0.0),
];
/// Teluk yang digigit dari daratan.
const BAY: &[(f32, f32, f32, f32, f32)] = &[
    (180.0, 760.0, 235.0, 230.0, 0.0),
    (-960.0, -300.0, 170.0, 90.0, -20.0),
    (780.0, -260.0, 230.0, 130.0, 25.0),
    (-120.0, -960.0, 150.0, 130.0, 0.0),
];
/// Menara karst (x, z, radius, tinggi).
const KARST: &[(f32, f32, f32, f32)] = &[
    (-1090.0, -790.0, 58.0, 74.0),
    (-1000.0, -870.0, 40.0, 58.0),
    (-1190.0, -860.0, 46.0, 66.0),
    (-1120.0, -930.0, 34.0, 48.0),
    (-1240.0, -740.0, 30.0, 40.0),
    (-980.0, -740.0, 27.0, 36.0),
    (-1040.0, -980.0, 26.0, 44.0),
    (-1180.0, -690.0, 24.0, 30.0),
    (-920.0, -900.0, 22.0, 31.0),
    (-1290.0, -900.0, 28.0, 52.0),
    (-1130.0, -1050.0, 30.0, 38.0),
    (-930.0, -1010.0, 20.0, 27.0),
    (-1010.0, -650.0, 18.0, 22.0),
    (1180.0, 470.0, 26.0, 40.0),
    (1130.0, 540.0, 20.0, 26.0),
    (1240.0, 540.0, 17.0, 30.0),
    (-860.0, 1180.0, 24.0, 36.0),
    (-1240.0, 1060.0, 28.0, 44.0),
    (900.0, -1120.0, 24.0, 34.0),
    (300.0, -1330.0, 27.0, 42.0),
];

fn blob(x: f32, z: f32, b: &(f32, f32, f32, f32, f32)) -> f32 {
    let (s, c) = b.4.to_radians().sin_cos();
    let (dx, dz) = (x - b.0, z - b.1);
    let (u, v) = (c * dx + s * dz, -s * dx + c * dz);
    let k = ((u / b.2).powi(2) + (v / b.3).powi(2)).sqrt();
    (1.0 - k) * b.2.min(b.3)
}
fn smax(a: f32, b: f32, k: f32) -> f32 {
    let h = (0.5 + 0.5 * (a - b) / k).clamp(0.0, 1.0);
    lerp(b, a, h) + k * h * (1.0 - h)
}
pub fn dist(x: f32, z: f32, c: (f32, f32)) -> f32 {
    ((x - c.0).powi(2) + (z - c.1).powi(2)).sqrt()
}

fn coast(x: f32, z: f32) -> f32 {
    let wx = x + fbm(x / 420.0, z / 420.0, 3, 11) * 90.0 + fbm(x / 130.0, z / 130.0, 4, 12) * 42.0;
    let wz = z + fbm(x / 420.0, z / 420.0, 3, 13) * 90.0 + fbm(x / 130.0, z / 130.0, 4, 14) * 42.0;
    let mut d = -900.0f32;
    for b in LAND {
        d = smax(d, blob(wx, wz, b), 60.0);
    }
    for b in BAY {
        d = -smax(-d, blob(wx, wz, b), 45.0);
    }
    d
}

/// Bobot wilayah [hutan, sabana, abu, dataran tinggi].
pub fn regions(x: f32, z: f32) -> [f32; 4] {
    let n = fbm(x / 170.0, z / 170.0, 4, 31) * 80.0;
    let jungle = sstep(430.0, 260.0, dist(x, z, JUNGLE) + n)
        .max(sstep(330.0, 200.0, dist(x, z, (150.0, -40.0)) + n * 1.4) * 0.55)
        .max(sstep(250.0, 120.0, dist(x, z, (470.0, 540.0)) + n) * 0.8);
    let dry = sstep(430.0, 270.0, dist(x, z, SAVANA) + n).max(sstep(300.0, 210.0, dist(x, z, NAGA) + n * 0.5));
    let ash = sstep(560.0, 330.0, dist(x, z, VOLCANO) + n * 1.1);
    let high = sstep(430.0, 300.0, dist(x, z, (LAKE.0, LAKE.1)) + n * 0.8) * (1.0 - ash);
    [jungle * (1.0 - ash) * (1.0 - high), dry * (1.0 - high), ash, high]
}

fn cliffness(x: f32, z: f32) -> f32 {
    let a = sstep(330.0, 190.0, dist(x, z, (-960.0, 0.0)));
    let b = sstep(260.0, 130.0, dist(x, z, (560.0, -330.0)));
    let c = sstep(150.0, 80.0, dist(x, z, (1080.0, 900.0)));
    let d = sstep(300.0, 160.0, dist(x, z, (-560.0, -860.0)));
    a.max(b).max(c).max(d)
}

fn base_height(x: f32, z: f32, d: f32) -> f32 {
    if d <= 0.0 {
        let e = -d;
        let reef = fbm(x / 34.0, z / 34.0, 3, 77) * 1.1 * sstep(8.0, 40.0, e) * sstep(170.0, 90.0, e);
        return -(0.058 * e.min(62.0)) - 9.0 * sstep(55.0, 150.0, e) - 30.0 * sstep(130.0, 460.0, e) + reef - 0.02;
    }
    let cliff = cliffness(x, z);
    let shore = 0.095 * d.min(24.0) + 3.2 * sstep(20.0, 95.0, d) + 4.0 * sstep(90.0, 260.0, d);
    let wall = 36.0 * sstep(1.0, 26.0, d + fbm(x / 30.0, z / 30.0, 3, 41) * 9.0) + 5.0 * sstep(20.0, 160.0, d);
    let mut h = lerp(shore, wall, cliff);

    let inland = sstep(35.0, 230.0, d);
    let r = regions(x, z);
    h += (fbm(x / 230.0, z / 230.0, 4, 51) * 0.5 + 0.5) * 20.0 * inland;
    h += ridged(x / 210.0, z / 210.0, 4, 52) * 46.0 * inland * r[0];
    h += (fbm(x / 120.0, z / 120.0, 3, 53) * 0.5 + 0.5) * 17.0 * inland * r[1];

    // Pegunungan penghubung di sisi timur gunung api.
    let spine = sstep(260.0, 60.0, dist(x, z, (470.0, -230.0)) + fbm(x / 120.0, z / 120.0, 3, 61) * 60.0);
    h += spine * (40.0 + 85.0 * ridged(x / 190.0, z / 190.0, 4, 62)) * inland;

    // Dataran tinggi Wening.
    let dl = dist(x, z, (LAKE.0, LAKE.1)) + fbm(x / 140.0, z / 140.0, 4, 63) * 85.0;
    let plateau = 118.0 * sstep(420.0, 235.0, dl) + 34.0 * sstep(330.0, 180.0, dl) * ridged(x / 160.0, z / 160.0, 4, 64);
    h += plateau * sstep(10.0, 130.0, d);

    // Bukit sawah yang landai menuju pantai selatan.
    let ds = dist(x, z, TERRACE) + fbm(x / 150.0, z / 150.0, 3, 65) * 40.0;
    h += 46.0 * sstep(330.0, 60.0, ds) * sstep(420.0, -120.0, z);

    // Gunung Kala: kerucut cekung, alur radial, kawah.
    let (vx, vz) = (x - VOLCANO.0, z - VOLCANO.1);
    let warp = fbm(x / 130.0, z / 130.0, 3, 71) * 34.0;
    let rr = (vx * vx + vz * vz).sqrt();
    let vr = rr + warp * sstep(40.0, 200.0, rr);
    let t = (1.0 - vr / 590.0).clamp(0.0, 1.0);
    if t > 0.0 {
        let ang = vz.atan2(vx);
        let gully = ridged(ang.cos() * 2.6 + vr * 0.0016, ang.sin() * 2.6, 4, 72);
        let cone = 505.0 * t.powf(2.05);
        let cut = (1.0 - gully) * 60.0 * (t * (1.0 - t) * 4.0).powf(1.2);
        h = h * (1.0 - t * 0.7) + cone;
        h -= cut.min((h - 2.0).max(0.0) * 0.62);
        let rim = 74.0 + fbm(ang.cos() * 1.5, ang.sin() * 1.5, 2, 73) * 9.0;
        if vr < rim + 30.0 {
            let rim_h = 505.0 * (1.0 - rim / 590.0).powf(2.05) - 4.0 + 9.0 * fbm(ang.cos() * 3.0, ang.sin() * 3.0, 3, 74);
            let bowl = rim_h - 58.0 * sstep(rim, rim * 0.56, vr);
            h = lerp(bowl, h.min(rim_h + 2.0), sstep(rim - 2.0, rim + 22.0, vr));
        }
    }

    // Pulau Kabut dan Mercu punya punggung bukit sendiri.
    h += 44.0 * sstep(210.0, 40.0, dist(x, z, KABUT)) * (0.35 + 0.65 * ridged(x / 110.0, z / 110.0, 4, 81));
    h += 30.0 * sstep(150.0, 30.0, dist(x, z, (1040.0, 860.0)));
    h += 26.0 * sstep(210.0, 60.0, dist(x, z, NAGA)) * ridged(x / 95.0, z / 95.0, 4, 82);
    h
}

fn karst(x: f32, z: f32, h: f32) -> f32 {
    let mut o = h;
    for &(kx, kz, kr, kh) in KARST {
        let dd = dist(x, z, (kx, kz));
        if dd > kr * 2.6 {
            continue;
        }
        let e = dd + fbm(x / 22.0, z / 22.0, 4, 91) * kr * 0.42;
        let body = sstep(kr * 1.02, kr * 0.72, e);
        let top = kh * (0.82 + 0.3 * fbm(x / 26.0, z / 26.0, 3, 92) + 0.18 * sstep(kr * 0.8, 0.0, e));
        let shelf = lerp(h, h.max(-2.2 + fbm(x / 15.0, z / 15.0, 2, 93)), sstep(kr * 2.4, kr * 1.2, dd));
        o = o.max(lerp(shelf, top, body));
    }
    o
}

/// Erosi hidrolik berbasis tetesan air.
fn erode(h: &mut [f32], drops: usize, seed: u64) {
    const R: i32 = 3;
    let mut brush = vec![];
    let mut sum = 0.0;
    for j in -R..=R {
        for i in -R..=R {
            let d = ((i * i + j * j) as f32).sqrt();
            if d < R as f32 {
                let w = 1.0 - d / R as f32;
                brush.push((j as isize * N as isize + i as isize, w));
                sum += w;
            }
        }
    }
    brush.iter_mut().for_each(|b| b.1 /= sum);
    let mut rng = Rng::new(seed);
    let lim = (N - 6) as f32;
    let grad = |h: &[f32], x: f32, y: f32| {
        let (i, j) = (x as usize, y as usize);
        let (u, v) = (x - i as f32, y - j as f32);
        let k = j * N + i;
        let (a, b, c, d) = (h[k], h[k + 1], h[k + N], h[k + N + 1]);
        (
            (b - a) * (1.0 - v) + (d - c) * v,
            (c - a) * (1.0 - u) + (d - b) * u,
            a * (1.0 - u) * (1.0 - v) + b * u * (1.0 - v) + c * (1.0 - u) * v + d * u * v,
        )
    };
    for _ in 0..drops {
        let (mut x, mut y) = (rng.range(6.0, lim), rng.range(6.0, lim));
        if h[y as usize * N + x as usize] < 0.6 {
            continue;
        }
        let (mut dx, mut dy, mut speed, mut water, mut sed) = (0.0f32, 0.0f32, 1.0f32, 1.0f32, 0.0f32);
        for _ in 0..44 {
            let (gx, gy, ho) = grad(h, x, y);
            dx = dx * 0.06 - gx * 0.94;
            dy = dy * 0.06 - gy * 0.94;
            let l = (dx * dx + dy * dy).sqrt();
            if l < 1e-5 {
                break;
            }
            dx /= l;
            dy /= l;
            let (ox, oy) = (x, y);
            x += dx;
            y += dy;
            if x < 5.0 || y < 5.0 || x > lim || y > lim {
                break;
            }
            let (_, _, hn) = grad(h, x, y);
            let dh = hn - ho;
            let cap = (-dh).max(0.012) * speed * water * 3.6;
            let k = oy as usize * N + ox as usize;
            if sed > cap || dh > 0.0 {
                let dep = if dh > 0.0 { dh.min(sed) } else { (sed - cap) * 0.3 };
                sed -= dep;
                let (u, v) = (ox.fract(), oy.fract());
                h[k] += dep * (1.0 - u) * (1.0 - v);
                h[k + 1] += dep * u * (1.0 - v);
                h[k + N] += dep * (1.0 - u) * v;
                h[k + N + 1] += dep * u * v;
            } else {
                let er = ((cap - sed) * 0.3).min(-dh);
                for &(o, w) in &brush {
                    h[(k as isize + o) as usize] -= er * w;
                }
                sed += er;
            }
            speed = (speed * speed - dh * 3.0).max(0.0).sqrt().min(6.0);
            water *= 0.985;
            if hn < 0.2 {
                break;
            }
        }
    }
}

/// Sungai: (x, z, muka air). Segmen curam menjadi air terjun.
pub const RIVER: &[(f32, f32, f32)] = &[
    (-440.0, -430.0, 122.0),
    (-405.0, -352.0, 121.9),
    (-372.0, -300.0, 121.6),
    (-356.0, -276.0, 121.0),
    (-349.0, -264.0, 92.5),
    (-336.0, -238.0, 91.8),
    (-296.0, -196.0, 90.0),
    (-272.0, -146.0, 88.5),
    (-268.0, -133.0, 69.0),
    (-262.0, -104.0, 68.0),
    (-216.0, -40.0, 60.0),
    (-190.0, 50.0, 49.0),
    (-128.0, 120.0, 37.0),
    (-150.0, 210.0, 25.0),
    (-96.0, 290.0, 14.0),
    (-92.0, 384.0, 6.6),
    (-40.0, 450.0, 2.9),
    (-26.0, 540.0, 1.0),
    (14.0, 606.0, 0.15),
    (24.0, 660.0, 0.0),
];
pub fn river_width(level: f32) -> f32 {
    lerp(10.5, 6.0, clamp01(level / 90.0))
}

pub struct Terrain {
    pub h: Vec<f32>,
    pub coast: Vec<f32>,
    pub path: Vec<f32>,
    pub plaza: Vec<f32>,
    pub paddy: Vec<f32>,
    pub paddy_kind: Vec<f32>,
    pub river_d: Vec<f32>,
    pub river: Vec<(f32, f32, f32)>,
    pub roads: Vec<Vec<(f32, f32, f32)>>,
}

pub fn build(flats: &[Flat], roads: &[Vec<(f32, f32)>]) -> Terrain {
    let t0 = std::time::Instant::now();
    let mut mask = vec![0f32; N * N];
    par_rows(&mut mask, N, |j, row| {
        for (i, v) in row.iter_mut().enumerate() {
            *v = coast(wpos(i), wpos(j));
        }
    });
    let inside: Vec<bool> = mask.iter().map(|&v| v > 0.0).collect();
    let outside: Vec<bool> = inside.iter().map(|b| !b).collect();
    let (di, dout) = (edt(&inside, N), edt(&outside, N));
    let coast_d: Vec<f32> = (0..N * N).map(|k| if inside[k] { di[k] * CELL } else { -dout[k] * CELL }).collect();
    println!("pantai {:?}", t0.elapsed());

    let mut h = vec![0f32; N * N];
    par_rows(&mut h, N, |j, row| {
        for (i, v) in row.iter_mut().enumerate() {
            let (x, z) = (wpos(i), wpos(j));
            *v = karst(x, z, base_height(x, z, coast_d[j * N + i]));
        }
    });
    println!("dasar {:?}", t0.elapsed());
    let before = h.clone();
    // Erosi bekerja dalam satuan sel supaya kemiringan terukur benar.
    h.iter_mut().for_each(|v| *v /= CELL);
    erode(&mut h, 1_500_000, 7);
    h.iter_mut().for_each(|v| *v *= CELL);
    for k in 0..N * N {
        let c = coast_d[k];
        // Pantai dibiarkan mulus.
        let w = sstep(4.0, 60.0, c) * 0.92;
        h[k] = lerp(before[k], h[k], w);
    }
    println!("erosi {:?}", t0.elapsed());

    // Cekungan danau.
    par_rows(&mut h, N, |j, row| {
        let z = wpos(j);
        for (i, v) in row.iter_mut().enumerate() {
            let x = wpos(i);
            let d = dist(x, z, (LAKE.0, LAKE.1)) + fbm(x / 60.0, z / 60.0, 3, 101) * 22.0;
            if d < LAKE.2 + 70.0 {
                let bed = LAKE.3 - 11.0 * sstep(LAKE.2, LAKE.2 * 0.3, d) + 1.6 * sstep(LAKE.2 - 6.0, LAKE.2 + 12.0, d);
                *v = lerp(bed, *v, sstep(LAKE.2 + 6.0, LAKE.2 + 66.0, d));
            }
        }
    });

    // Sungai: simpan jarak dan muka air terdekat, lalu ukir.
    let river = spline(RIVER, 1.5);
    let mut river_d = vec![1e9f32; N * N];
    let mut river_l = vec![0f32; N * N];
    for &(x, z, l) in &river {
        stamp(x, z, 48.0, |k, d| {
            if d < river_d[k] {
                river_d[k] = d;
                river_l[k] = l;
            }
        });
    }
    for k in 0..N * N {
        let d = river_d[k];
        if d > 47.0 {
            continue;
        }
        let l = river_l[k];
        let (x, z) = (wpos(k % N), wpos(k / N));
        if dist(x, z, (LAKE.0, LAKE.1)) < LAKE.2 - 14.0 {
            continue;
        }
        let w = river_width(l) + fbm(x / 18.0, z / 18.0, 2, 103) * 1.6;
        let bed = l - 1.9 * (1.0 - (d / w).powi(2)).max(0.0) - 0.05;
        let bank = l + 0.75 * sstep(w, w + 3.5, d) + 0.02 * d;
        let near = if d < w { bed } else { bank };
        let wide = if l < 3.0 { 24.0 } else { 34.0 };
        let v = lerp(near, h[k], sstep(w + 1.5, w + wide, d));
        let sea = sstep(26.0, 6.0, coast_d[k]);
        h[k] = lerp(v, v.min(h[k]), sea);
    }
    println!("sungai {:?}", t0.elapsed());

    // Terasering sawah.
    let soft = blur(&h, N, 5, 2);
    let mut paddy = vec![0f32; N * N];
    let mut kind = vec![0f32; N * N];
    for k in 0..N * N {
        let (x, z) = (wpos(k % N), wpos(k / N));
        let d = dist(x, z, TERRACE) + fbm(x / 70.0, z / 70.0, 3, 111) * 46.0;
        let w = sstep(262.0, 232.0, d) * sstep(9.0, 16.0, river_d[k]) * sstep(8.0, 12.0, soft[k]);
        if w <= 0.0 {
            continue;
        }
        const S: f32 = 2.5;
        let hh = soft[k] + fbm(x / 60.0, z / 60.0, 2, 112) * 1.4;
        let q = hh / S;
        let (lv, f) = (q.floor(), q.fract());
        let (d1, d2, id) = worley(x / 46.0 + lv * 0.37, z / 46.0, 113);
        let dike = sstep(0.05, 0.02, d2 - d1);
        let step = lv * S + S * sstep(0.74, 1.0, f) + dike * 0.32 * (1.0 - sstep(0.7, 0.8, f)) + 0.35 * sstep(0.10, 0.0, f);
        h[k] = lerp(h[k], step, w);
        let flat = sstep(0.74, 0.68, f) * sstep(0.02, 0.10, f) * (1.0 - dike);
        paddy[k] = flat * sstep(0.85, 1.0, w);
        let r = ((id >> 5) ^ (lv as i32 as u32).wrapping_mul(2654435761)) % 100;
        kind[k] = if r < 44 { 0.0 } else if r < 82 { 0.5 } else { 1.0 };
    }

    // Pelataran datar untuk kampung, candi, dan sanggar.
    let mut plaza = vec![0f32; N * N];
    for f in flats {
        let target = if f.h.is_nan() {
            let (mut s, mut n) = (0.0, 0.0);
            stamp(f.x, f.z, f.r * 0.7, |k, _| {
                s += h[k];
                n += 1.0;
            });
            (s / n as f32).max(2.6)
        } else {
            f.h
        };
        stamp(f.x, f.z, f.r + f.blend, |k, d| {
            let w = sstep(f.r + f.blend, f.r, d);
            h[k] = lerp(h[k], target, w);
            paddy[k] *= 1.0 - w;
            if f.plaza > 0.0 {
                plaza[k] = plaza[k].max(sstep(f.plaza + 1.2, f.plaza - 1.2, d));
            }
        });
    }

    // Parit lahar mengelilingi arena kawah.
    stamp(VOLCANO.0, VOLCANO.1, 48.0, |k, d| {
        let (x, z) = (wpos(k % N), wpos(k / N));
        let e = d + fbm(x / 9.0, z / 9.0, 2, 141) * 2.2;
        h[k] = lerp(h[k], 310.0, sstep(28.5, 31.5, e) * sstep(47.0, 41.5, e));
    });

    // Jalan setapak mengikuti profil tanah yang sudah dihaluskan.
    let mut path = vec![0f32; N * N];
    let mut out_roads = vec![];
    for road in roads {
        let pts: Vec<(f32, f32, f32)> = road.iter().map(|p| (p.0, p.1, 0.0)).collect();
        let mut s = spline(&pts, 1.2);
        for p in s.iter_mut() {
            p.2 = sample(&h, p.0, p.1).max(0.7);
        }
        let n = s.len();
        for _ in 0..70 {
            let prev: Vec<f32> = s.iter().map(|p| p.2).collect();
            for i in 1..n - 1 {
                let (a, b) = (i.saturating_sub(5), (i + 5).min(n - 1));
                s[i].2 = lerp(prev[i], 0.5 * (prev[a] + prev[b]), 0.6);
            }
        }
        let mut best: std::collections::HashMap<usize, (f32, f32)> = Default::default();
        for p in &s {
            stamp(p.0, p.1, 9.0, |k, d| {
                let e = best.entry(k).or_insert((1e9, 0.0));
                if d < e.0 {
                    *e = (d, p.2);
                }
            });
        }
        for (k, (d, hh)) in best {
            let wet = sstep(river_width(river_l[k]) + 1.0, river_width(river_l[k]) + 5.0, river_d[k]);
            h[k] = lerp(h[k], hh, sstep(8.5, 2.6, d) * wet);
            let (x, z) = (wpos(k % N), wpos(k / N));
            let edge = d + fbm(x / 6.0, z / 6.0, 2, 121) * 1.0;
            path[k] = path[k].max(sstep(2.7, 1.3, edge) * wet);
            paddy[k] *= sstep(2.5, 5.0, d);
        }
        out_roads.push(s);
    }

    // Tekstur tanah halus di luar area yang diratakan.
    for k in 0..N * N {
        let (x, z) = (wpos(k % N), wpos(k / N));
        let calm = (1.0 - path[k]) * (1.0 - plaza[k]) * (1.0 - paddy[k]) * sstep(6.0, 40.0, coast_d[k].abs());
        let slope_noise = fbm(x / 13.0, z / 13.0, 3, 131) * 0.42 + perlin(x / 4.2, z / 4.2, 132) * 0.10;
        h[k] += slope_noise * calm;
    }
    println!("bentuk akhir {:?}", t0.elapsed());
    Terrain { h, coast: coast_d, path, plaza, paddy, paddy_kind: kind, river_d, river, roads: out_roads }
}

/// Panggil `f(indeks, jarak)` untuk semua sel dalam radius.
pub fn stamp(x: f32, z: f32, r: f32, mut f: impl FnMut(usize, f32)) {
    let c = |v: f32| (((v + HALF) / CELL - 0.5).floor().max(0.0) as usize).min(N - 1);
    let (i0, i1, j0, j1) = (c(x - r), c(x + r) + 1, c(z - r), c(z + r) + 1);
    for j in j0..j1.min(N) {
        let dz = wpos(j) - z;
        for i in i0..i1.min(N) {
            let dx = wpos(i) - x;
            let d = (dx * dx + dz * dz).sqrt();
            if d <= r {
                f(j * N + i, d);
            }
        }
    }
}

//! Isi dunia: pelataran, jalan, bangunan, kamp, dan benda koleksi.
use crate::terrain::{river_width, Flat, Terrain, LAKE, VOLCANO};
use crate::util::*;
use nusa_core::math::*;
use std::fmt::Write;

pub const VILLAGE: (f32, f32) = (-172.0, 590.0);
pub const CANDI: (f32, f32) = (250.0, 130.0);
pub const CRATER_FLOOR: f32 = 316.0;

/// Tujuh sanggar lentera: (id, x, z, tinggi atau NaN).
pub const SHRINES: &[(&str, f32, f32, f32)] = &[
    ("pesisir", 66.0, 462.0, f32::NAN),
    ("sabana", -928.0, 18.0, f32::NAN),
    ("rimba", 652.0, 176.0, f32::NAN),
    ("danau", LAKE.0, LAKE.1, 123.4),
    ("mercu", 930.0, 790.0, f32::NAN),
    ("kabut", 1092.0, -716.0, f32::NAN),
    ("kawah", VOLCANO.0, VOLCANO.1 - 18.5, CRATER_FLOOR),
];

/// (x, z, tingkat, jenis kamp)
pub const CAMPS: &[(f32, f32, u8, &str)] = &[
    (-352.0, 418.0, 1, "topeng"),
    (36.0, 262.0, 1, "topeng"),
    (-566.0, 168.0, 2, "api"),
    (-770.0, -196.0, 2, "topeng"),
    (418.0, 44.0, 2, "topeng"),
    (742.0, 26.0, 3, "buto"),
    (556.0, 372.0, 2, "api"),
    (486.0, 640.0, 2, "topeng"),
    (-660.0, -372.0, 3, "api"),
    (-268.0, -610.0, 3, "buto"),
    (338.0, -196.0, 3, "buto"),
    (-92.0, -286.0, 3, "api"),
    (1010.0, 706.0, 2, "topeng"),
    (1004.0, -628.0, 3, "api"),
    (1168.0, -812.0, 4, "buto"),
    (-1132.0, 742.0, 3, "topeng"),
    (-980.0, 862.0, 2, "komodo"),
];

const TOWERS: &[(f32, f32)] = &[(-322.0, 512.0), (-640.0, -128.0), (404.0, -52.0), (-300.0, -470.0), (520.0, 560.0), (852.0, 250.0)];

const BRIDGES: &[(f32, f32, f32, f32)] = &[
    // x, z, arah sungai (derajat, 0 = +z), tinggi lantai
    (-33.5, 505.0, 11.0, 4.3),
    (-190.0, 50.0, 21.0, 52.2),
];

pub fn flats() -> Vec<Flat> {
    let f = |x, z, r, blend, h, plaza| Flat { x, z, r, blend, h, plaza };
    let mut v = vec![
        f(VILLAGE.0, VILLAGE.1, 82.0, 46.0, 4.4, 9.0),
        f(CANDI.0, CANDI.1, 82.0, 70.0, 60.0, 60.0),
        f(1046.0, 862.0, 13.0, 22.0, f32::NAN, 8.0),
        f(470.0, 330.0, 24.0, 20.0, f32::NAN, 14.0),
        f(-1040.0, 780.0, 16.0, 20.0, f32::NAN, 9.0),
        f(-818.0, 52.0, 30.0, 34.0, f32::NAN, 0.0),
    ];
    for s in SHRINES {
        match s.0 {
            "kawah" => v.push(f(VOLCANO.0, VOLCANO.1, 28.0, 7.0, s.3, 25.0)),
            "danau" => v.push(f(s.1, s.2, 16.0, 13.0, s.3, 9.0)),
            _ => v.push(f(s.1, s.2, 15.0, 22.0, s.3, 9.5)),
        }
    }
    for c in CAMPS {
        v.push(f(c.0, c.1, 12.0, 16.0, f32::NAN, 0.0));
    }
    for t in TOWERS {
        v.push(f(t.0, t.1, 5.0, 9.0, f32::NAN, 0.0));
    }
    for b in BRIDGES {
        let (s, c) = b.2.to_radians().sin_cos();
        // Tegak lurus arah sungai.
        for k in [-1.0f32, 1.0] {
            v.push(f(b.0 + c * 17.5 * k, b.1 - s * 17.5 * k, 4.5, 15.0, b.3, 0.0));
        }
    }
    v
}

pub fn roads() -> Vec<Vec<(f32, f32)>> {
    let mut spiral = vec![(250.0, 48.0), (262.0, -20.0), (236.0, -92.0), (186.0, -142.0)];
    for i in 0..=22 {
        let a = (82.0 + i as f32 * 14.6f32).to_radians();
        let r = lerp(322.0, 88.0, (i as f32 / 22.0).powf(0.92));
        spiral.push((VOLCANO.0 + a.cos() * r, VOLCANO.1 + a.sin() * r));
    }
    let b = |i: usize, k: f32, r: f32| {
        let q = BRIDGES[i];
        let (s, c) = q.2.to_radians().sin_cos();
        (q.0 + c * r * k, q.1 - s * r * k)
    };
    vec![
        vec![(-164.0, 592.0), (-120.0, 566.0), (-78.0, 528.0), b(0, -1.0, 24.0), b(0, -1.0, 13.0)],
        vec![b(0, 1.0, 13.0), b(0, 1.0, 26.0), (30.0, 482.0), (66.0, 470.0)],
        vec![(66.0, 456.0), (104.0, 410.0), (138.0, 340.0), (196.0, 282.0), (250.0, 236.0), (250.0, 196.0)],
        vec![(-180.0, 588.0), (-226.0, 546.0), (-276.0, 486.0), (-330.0, 452.0), (-420.0, 372.0), (-506.0, 282.0), (-572.0, 214.0), (-640.0, 128.0), (-730.0, 76.0), (-818.0, 52.0), (-880.0, 34.0), (-920.0, 20.0)],
        vec![(-640.0, 128.0), (-652.0, 30.0), (-640.0, -60.0), (-618.0, -150.0), (-640.0, -230.0), (-600.0, -292.0), (-540.0, -318.0), (-486.0, -346.0)],
        vec![(332.0, 130.0), (396.0, 142.0), (470.0, 170.0), (548.0, 206.0), (610.0, 192.0), (642.0, 178.0)],
        vec![(470.0, 170.0), (478.0, 240.0), (472.0, 318.0), (500.0, 420.0), (520.0, 520.0), (492.0, 616.0)],
        vec![(168.0, 126.0), (96.0, 116.0), (10.0, 78.0), (-80.0, 62.0), (-140.0, 40.0), b(1, 1.0, 24.0), b(1, 1.0, 12.0)],
        vec![b(1, -1.0, 12.0), b(1, -1.0, 24.0), (-250.0, 92.0), (-330.0, 120.0), (-430.0, 150.0), (-520.0, 200.0), (-572.0, 214.0)],
        vec![(-172.0, 600.0), (-170.0, 640.0), (-172.0, 690.0)],
        spiral,
        vec![(930.0, 798.0), (972.0, 826.0), (1012.0, 850.0), (1040.0, 862.0)],
    ]
}

pub struct Out {
    json: String,
    n: usize,
}

struct Ctx<'a> {
    t: &'a Terrain,
    items: Vec<(String, f32, f32, f32, f32, f32)>,
    keep: Vec<(f32, f32, f32)>,
}
impl Ctx<'_> {
    fn y(&self, x: f32, z: f32) -> f32 {
        sample(&self.t.h, x, z)
    }
    fn put(&mut self, n: &str, x: f32, z: f32, yaw: f32, s: f32) {
        let y = self.y(x, z);
        self.items.push((n.into(), x, y, z, yaw.to_radians(), s));
    }
    fn at(&mut self, n: &str, x: f32, y: f32, z: f32, yaw: f32, s: f32) {
        self.items.push((n.into(), x, y, z, yaw.to_radians(), s));
    }
    /// Area bebas tumbuhan besar.
    fn clear(&mut self, x: f32, z: f32, r: f32) {
        self.keep.push((x, z, r));
    }
}

fn village(c: &mut Ctx) {
    let (vx, vz) = VILLAGE;
    c.put("bale", vx, vz - 2.0, 0.0, 1.0);
    c.put("rumah_gadang", vx, vz - 58.0, 0.0, 1.0);
    // (sudut dari pusat, jarak, model)
    let ring: &[(f32, f32, &str)] = &[
        (20.0, 52.0, "rumah_joglo"),
        (52.0, 60.0, "rumah_panggung"),
        (118.0, 58.0, "rumah_panggung"),
        (152.0, 50.0, "rumah_joglo"),
        (184.0, 64.0, "rumah_panggung"),
        (214.0, 56.0, "rumah_joglo"),
        (322.0, 58.0, "rumah_panggung"),
        (348.0, 70.0, "lumbung"),
        (200.0, 34.0, "lumbung"),
    ];
    for &(a, r, m) in ring {
        let (s, co) = a.to_radians().sin_cos();
        let (x, z) = (vx + co * r, vz + s * r);
        let yaw = dir_yaw(v3(vx - x, 0.0, vz - z)).to_degrees();
        c.put(m, x, z, yaw, 1.0);
        c.put("tempayan", x - s * 6.6 + co * -4.0, z + co * 6.6 + s * -4.0, a * 3.0, 1.0);
        c.put("tiang_lentera", x - co * 9.5 + s * 5.0, z - s * 9.5 - co * 5.0, yaw, 1.0);
    }
    for (i, x) in [-13.0f32, 13.0].iter().enumerate() {
        c.put("warung", vx + x, vz + 32.0, if i == 0 { 90.0 } else { -90.0 }, 1.0);
        c.put("warung", vx + x, vz + 42.0, if i == 0 { 90.0 } else { -90.0 }, 1.0);
    }
    c.put("sumur", vx + 17.0, vz - 16.0, 0.0, 1.0);
    c.put("gerobak", vx - 20.0, vz + 22.0, 40.0, 1.0);
    c.put("gerobak", vx + 30.0, vz - 30.0, 200.0, 1.0);
    c.put("rak_layangan", vx - 40.0, vz + 14.0, 110.0, 1.0);
    c.put("rak_layangan", vx - 45.0, vz + 21.0, 95.0, 1.0);
    for i in 0..7 {
        let z = vz + 16.0 + i as f32 * 11.0;
        c.put("penjor", vx - 5.2, z, 90.0, 1.0);
        c.put("penjor", vx + 5.2, z + 5.0, -90.0, 1.0);
    }
    for (x, z, y) in [(24.0, 12.0, 20.0), (26.0, 14.0, 70.0), (-22.0, -14.0, 10.0), (33.0, 34.0, 0.0), (-31.0, 38.0, 60.0)] {
        c.put("keranjang", vx + x, vz + z, y, 1.0);
    }
    for (a0, a1, r) in [(30.0f32, 46.0f32, 78.0f32), (100.0, 80.0, 82.0), (160.0, 178.0, 78.0), (222.0, 250.0, 80.0), (290.0, 312.0, 80.0)] {
        let n = ((a1 - a0).abs().to_radians() * r / 3.0) as i32;
        for i in 0..n {
            let a = lerp(a0, a1, i as f32 / n as f32).to_radians();
            c.put("pagar", vx + a.cos() * r, vz + a.sin() * r, 90.0 - a.to_degrees() + 90.0, 1.0);
        }
    }
    // Dermaga menjorok ke laut.
    let mut z = vz + 60.0;
    while c.y(vx, z) > 1.4 {
        z += 1.0;
    }
    for i in 0..11 {
        c.at("dermaga", vx, 1.55, z + 1.0 + i as f32 * 6.0, 0.0, 1.0);
    }
    c.at("dermaga", vx + 6.0, 1.55, z + 61.0, 90.0, 1.0);
    c.at("dermaga", vx - 6.0, 1.55, z + 61.0, 90.0, 1.0);
    c.at("tiang_lentera", vx + 1.6, 1.6, z + 30.0, 0.0, 0.9);
    c.at("tiang_lentera", vx - 1.6, 1.6, z + 58.0, 0.0, 0.9);
    c.at("pinisi", vx + 96.0, 0.0, z + 118.0, 62.0, 1.0);
    c.at("peti_kayu", vx + 1.0, 1.62, z + 50.0, 20.0, 1.0);
    c.clear(vx, vz, 86.0);
    c.clear(vx, vz + 90.0, 22.0);
}

fn temple(c: &mut Ctx) {
    let (x, z) = CANDI;
    c.put("candi_utama", x, z - 8.0, 0.0, 1.0);
    for (dx, dz) in [(-36.0, -36.0), (36.0, -36.0), (-36.0, 24.0), (36.0, 24.0)] {
        c.put("candi_perwara", x + dx, z + dz, 0.0, 1.0);
    }
    c.put("gapura", x, z + 62.0, 0.0, 1.0);
    c.put("gapura", x + 62.0, z, 90.0, 1.0);
    c.put("gapura", x - 62.0, z, 90.0, 1.0);
    c.put("gapura", x, z - 66.0, 0.0, 1.0);
    for (dx, dz, y) in [(-6.5, 55.0, 0.0), (6.5, 55.0, 0.0), (-6.5, 30.0, 0.0), (6.5, 30.0, 0.0), (55.0, -6.5, 90.0), (55.0, 6.5, 90.0), (-55.0, -6.5, -90.0), (-55.0, 6.5, -90.0)] {
        c.put("arca", x + dx, z + dz, y, 1.0);
    }
    for i in 0..44 {
        let t = i as f32 / 11.0;
        let (side, f) = (t as i32, t.fract() * 124.0 - 62.0 + 5.6);
        if f.abs() < 9.0 {
            continue;
        }
        let (px, pz, yaw) = match side {
            0 => (f, 62.0, 0.0),
            1 => (62.0, f, 90.0),
            2 => (f, -66.0, 0.0),
            _ => (-62.0, f, 90.0),
        };
        c.put("tembok", x + px, z + pz, yaw, 1.0);
    }
    for (dx, dz) in [(-20.0, 46.0), (20.0, 46.0), (-46.0, -10.0), (46.0, -10.0), (-20.0, -46.0), (20.0, -46.0)] {
        c.put("obor", x + dx, z + dz, 0.0, 1.0);
    }
    c.put("altar_garuda", x, z + 40.0, 0.0, 1.0);
    c.clear(x, z, 74.0);
}

fn ruins(c: &mut Ctx, x: f32, z: f32, r: f32, seed: u64) {
    let mut g = Rng::new(seed);
    for i in 0..8 {
        let a = i as f32 / 8.0 * TAU + g.range(-0.2, 0.2);
        let rr = r * g.range(0.85, 1.1);
        let m = ["pilar", "pilar_rusak", "pilar_rusak", "arca"][(g.u32() % 4) as usize];
        c.put(m, x + a.cos() * rr, z + a.sin() * rr, g.range(0.0, 360.0), 1.0);
    }
    for _ in 0..4 {
        let a = g.range(0.0, TAU);
        c.put("tembok_rusak", x + a.cos() * r * 1.25, z + a.sin() * r * 1.25, g.range(0.0, 360.0), 1.0);
    }
    c.clear(x, z, r * 1.2);
}

pub fn build(t: &Terrain) -> Out {
    let mut c = Ctx { t, items: vec![], keep: vec![] };
    village(&mut c);
    temple(&mut c);
    ruins(&mut c, 470.0, 330.0, 15.0, 5);
    ruins(&mut c, -1040.0, 780.0, 11.0, 6);
    c.put("mercusuar", 1046.0, 862.0, -120.0, 1.0);
    c.clear(1046.0, 862.0, 12.0);
    for &(x, z) in TOWERS {
        c.put("menara", x, z, (x + z) * 3.0, 1.0);
        c.clear(x, z, 8.0);
    }
    for b in BRIDGES {
        c.at("jembatan", b.0, b.3, b.1, b.2 + 90.0, 1.0);
        c.clear(b.0, b.1, 24.0);
    }
    for s in SHRINES {
        let y = c.y(s.1, s.2);
        let face = if s.0 == "kawah" { 0.0 } else { dir_yaw(v3(CANDI.0 - s.1, 0.0, CANDI.1 - s.2)).to_degrees() };
        c.at("sanggar", s.1, y, s.2, face, if s.0 == "kawah" { 0.8 } else { 1.0 });
        c.clear(s.1, s.2, 17.0);
        if s.0 != "kawah" {
            for k in 0..4 {
                let a = (face + 45.0 + 90.0 * k as f32).to_radians();
                c.put("obor", s.1 + a.sin() * 10.5, s.2 + a.cos() * 10.5, 0.0, 1.0);
            }
        }
    }
    // Pohon beringin raksasa penjaga rimba.
    c.put("beringin", 596.0, 96.0, 20.0, 1.0);
    c.clear(596.0, 96.0, 15.0);
    c.put("beringin", VILLAGE.0 - 27.0, VILLAGE.1 - 26.0, 80.0, 0.42);
    // Gong untuk teka-teki nada di rimba.
    let (gx, gz) = (652.0, 176.0);
    for k in 0..5 {
        let a = (-60.0 + 30.0 * k as f32).to_radians();
        c.put("gong", gx + a.sin() * 12.5, gz - a.cos() * 12.5, -(-60.0 + 30.0 * k as f32), 1.0);
    }
    // Batu loncatan ke pulau di tengah danau.
    for i in 0..13 {
        let f = i as f32 / 12.0;
        let z = LAKE.1 + 22.0 + f * 100.0;
        let x = LAKE.0 + (f * 7.0).sin() * 7.0 - 14.0 * f;
        if c.y(x, z) < LAKE.3 - 0.3 {
            c.at("batu_loncat", x, LAKE.3 + 0.12, z, i as f32 * 71.0, 1.0);
        }
    }
    for &(x, z, lv, kind) in CAMPS {
        let mut g = Rng::new((x * 13.0 + z * 7.0).abs() as u64);
        c.put("api_unggun", x, z, 0.0, 1.0);
        if kind != "komodo" {
            for k in 0..(5 + lv as i32) {
                let a = k as f32 / (5.0 + lv as f32) * TAU + 0.5;
                if k % 3 == 2 {
                    c.put("tenda", x + a.cos() * 9.0, z + a.sin() * 9.0, 90.0 - a.to_degrees() + 180.0, 1.0);
                } else {
                    c.put("pagar_duri", x + a.cos() * 11.5, z + a.sin() * 11.5, 90.0 - a.to_degrees(), 1.0);
                }
            }
            c.put("totem", x + 4.0, z - 7.0, g.range(0.0, 360.0), 1.0);
        }
        c.clear(x, z, 13.0);
    }
    // Kepulauan melayang di timur Gunung Kala.
    for (i, &(x, y, z, s)) in [
        (430.0f32, 305.0f32, -470.0f32, 1.0f32),
        (520.0, 322.0, -420.0, 1.7),
        (604.0, 338.0, -476.0, 1.1),
        (560.0, 356.0, -560.0, 0.9),
        (470.0, 372.0, -590.0, 0.8),
        (640.0, 318.0, -372.0, 0.8),
    ]
    .iter()
    .enumerate()
    {
        c.at("pulau_langit", x, y, z, i as f32 * 67.0, s);
    }
    c.at("candi_perwara", 520.0, 322.0, -420.0, 30.0, 1.0);
    // Perahu tersebar di pantai utama.
    let boats: &[(f32, f32, f32, f32)] = &[
        (VILLAGE.0 + 14.0, VILLAGE.1 + 136.0, 0.0, 1.0),
        (890.0, 690.0, 0.0, 1.0),
        (-940.0, 660.0, 0.0, 1.0),
        (930.0, -560.0, 0.0, 1.0),
        (-700.0, 330.0, 0.0, 1.0),
    ];
    let mut j = String::from("{\n");
    let _ = writeln!(j, "\"size\":{SIZE},\"lake\":[{},{},{},{}],\"volcano\":[{},{}],\"village\":[{},{}],\"candi\":[{},{}],\"lava\":[{},{},46,{}],", LAKE.0, LAKE.1, LAKE.2, LAKE.3, VOLCANO.0, VOLCANO.1, VILLAGE.0, VILLAGE.1, CANDI.0, CANDI.1, VOLCANO.0, VOLCANO.1, CRATER_FLOOR - 2.0);
    let _ = write!(j, "\"shrines\":{{");
    for (i, s) in SHRINES.iter().enumerate() {
        let _ = write!(j, "{}\"{}\":[{:.2},{:.2},{:.2}]", if i > 0 { "," } else { "" }, s.0, s.1, c.y(s.1, s.2), s.2);
    }
    let _ = write!(j, "}},\n\"camps\":[");
    for (i, s) in CAMPS.iter().enumerate() {
        let _ = write!(j, "{}[{:.1},{:.2},{:.1},{},\"{}\"]", if i > 0 { "," } else { "" }, s.0, c.y(s.0, s.1), s.1, s.2, s.3);
    }
    let _ = write!(j, "],\n\"towers\":[");
    for (i, s) in TOWERS.iter().enumerate() {
        let _ = write!(j, "{}[{:.1},{:.2},{:.1}]", if i > 0 { "," } else { "" }, s.0, c.y(s.0, s.1), s.1);
    }
    let _ = write!(j, "],\n\"boats\":[");
    for (i, s) in boats.iter().enumerate() {
        // Geser ke titik air dangkal terdekat dari pantai.
        let (mut x, mut z) = (s.0, s.1);
        for k in 0..600 {
            let a = k as f32 * 2.4;
            let r = k as f32 * 0.35;
            let (px, pz) = (s.0 + a.cos() * r, s.1 + a.sin() * r);
            let h = c.y(px, pz);
            if (-2.6..-1.0).contains(&h) {
                (x, z) = (px, pz);
                break;
            }
        }
        let _ = write!(j, "{}[{:.1},{:.1},{:.2}]", if i > 0 { "," } else { "" }, x, z, i as f32 * 1.3);
    }
    let _ = write!(j, "],\n\"river\":[");
    for (i, p) in t.river.iter().step_by(2).enumerate() {
        let _ = write!(j, "{}{:.1},{:.1},{:.2},{:.1}", if i > 0 { "," } else { "" }, p.0, p.1, p.2, river_width(p.2));
    }
    let _ = write!(j, "],\n\"clear\":[");
    for (i, p) in c.keep.iter().enumerate() {
        let _ = write!(j, "{}{:.1},{:.1},{:.1}", if i > 0 { "," } else { "" }, p.0, p.1, p.2);
    }
    let _ = write!(j, "],\n\"roads\":[");
    for (i, r) in t.roads.iter().enumerate() {
        let _ = write!(j, "{}[", if i > 0 { "," } else { "" });
        for (k, p) in r.iter().step_by(12).enumerate() {
            let _ = write!(j, "{}{:.0},{:.0}", if k > 0 { "," } else { "" }, p.0, p.1);
        }
        let _ = write!(j, "]");
    }
    let _ = write!(j, "],\n\"items\":[\n");
    let n = c.items.len();
    for (i, s) in c.items.iter().enumerate() {
        let _ = writeln!(j, "[\"{}\",{:.2},{:.2},{:.2},{:.3},{:.2}]{}", s.0, s.1, s.2, s.3, s.4, s.5, if i + 1 < n { "," } else { "" });
    }
    j.push_str("]}\n");
    Out { json: j, n }
}

impl Out {
    pub fn save(&self, path: &str) {
        std::fs::write(path, &self.json).unwrap();
        println!("{} benda ditempatkan", self.n);
    }
}

//! Semua bunyi game disintesis di sini: gamelan, langkah kaki, hewan, dan efek.
//! Tidak ada berkas audio yang diunduh.
use crate::math::*;

pub const SR: f32 = 32000.0;

struct Buf(Vec<f32>);

struct Lp(f32);
impl Lp {
    fn run(&mut self, x: f32, hz: f32) -> f32 {
        let k = 1.0 - (-TAU * hz / SR).exp();
        self.0 += (x - self.0) * k;
        self.0
    }
}
/// Filter pita dua kutub.
#[derive(Default)]
struct Bp {
    a: f32,
    b: f32,
}
impl Bp {
    fn run(&mut self, x: f32, hz: f32, q: f32) -> f32 {
        let f = 2.0 * (PI * (hz / SR).min(0.24)).sin();
        let h = x - self.a - self.b / q;
        self.b += f * h;
        self.a += f * self.b;
        self.b / q
    }
}

impl Buf {
    fn new(sec: f32) -> Buf {
        Buf(vec![0.0; (sec * SR) as usize])
    }
    /// Tambah parsial teredam (rasio, amplitudo, waktu luruh).
    fn modal(&mut self, f0: f32, parts: &[(f32, f32, f32)], attack: f32) {
        for &(ratio, amp, dec) in parts {
            let f = f0 * ratio;
            if f > SR * 0.45 {
                continue;
            }
            let w = TAU * f / SR;
            let r = (-1.0 / (dec * SR)).exp();
            let (c, r2) = (2.0 * r * w.cos(), r * r);
            let (mut y1, mut y2) = (0.0f32, -(amp * w.sin()) / 1.0f32.max(r));
            for (i, o) in self.0.iter_mut().enumerate() {
                let y = c * y1 - r2 * y2;
                y2 = y1;
                y1 = y;
                *o += y * (i as f32 / (attack * SR)).min(1.0);
            }
        }
    }
    fn add(&mut self, mut f: impl FnMut(f32, &mut Rng) -> f32) {
        let mut r = Rng::new(self.0.len() as u64);
        for (i, o) in self.0.iter_mut().enumerate() {
            *o += f(i as f32 / SR, &mut r);
        }
    }
    /// Normalisasi, buang DC, dan pudarkan ujung.
    fn done(mut self, peak: f32) -> Vec<f32> {
        let n = self.0.len();
        let m = self.0.iter().sum::<f32>() / n as f32;
        let mut top = 1e-6f32;
        for v in self.0.iter_mut() {
            *v -= m;
            top = top.max(v.abs());
        }
        let g = peak / top;
        let fade = (n / 8).min(1200);
        for (i, v) in self.0.iter_mut().enumerate() {
            *v *= g * ((n - i) as f32 / fade as f32).min(1.0) * (i as f32 / 24.0).min(1.0);
        }
        self.0
    }
}

fn ns(r: &mut Rng) -> f32 {
    r.f() * 2.0 - 1.0
}
fn env(t: f32, a: f32, d: f32) -> f32 {
    (t / a).min(1.0) * (-(t - a).max(0.0) / d).exp()
}

/// Bangkitkan bunyi `id` dengan nada dasar `f` (diabaikan oleh efek).
pub fn render(id: u32, f: f32) -> Vec<f32> {
    match id {
        // Saron: bilah perunggu cerah.
        0 => {
            let mut b = Buf::new(2.2);
            b.modal(f, &[(1.0, 1.0, 0.75), (2.76, 0.42, 0.34), (5.40, 0.22, 0.15), (8.93, 0.10, 0.06)], 0.001);
            let mut lp = Bp::default();
            b.add(|t, r| lp.run(ns(r), 3400.0, 1.2) * env(t, 0.001, 0.012) * 0.9);
            b.done(0.8)
        }
        // Gender: dua bilah sedikit sumbang, beralun khas Bali.
        1 => {
            let mut b = Buf::new(4.2);
            b.modal(f, &[(1.0, 1.0, 1.5), (2.71, 0.16, 0.5), (5.2, 0.06, 0.15)], 0.004);
            b.modal(f + 5.5, &[(1.0, 0.85, 1.45), (2.71, 0.13, 0.5)], 0.004);
            b.done(0.7)
        }
        // Bonang: pencon perunggu.
        2 => {
            let mut b = Buf::new(1.9);
            b.modal(f, &[(1.0, 1.0, 0.55), (1.51, 0.30, 0.32), (2.02, 0.42, 0.28), (3.05, 0.22, 0.16), (4.2, 0.14, 0.09)], 0.001);
            let mut lp = Bp::default();
            b.add(|t, r| lp.run(ns(r), 1900.0, 1.4) * env(t, 0.001, 0.016) * 0.7);
            b.done(0.75)
        }
        // Gong ageng.
        3 => {
            let mut b = Buf::new(8.0);
            b.modal(f, &[(1.0, 1.0, 3.6), (1.035, 0.7, 3.2), (1.49, 0.32, 1.8), (2.0, 0.5, 1.9), (2.03, 0.4, 1.7), (2.74, 0.26, 1.0), (3.45, 0.18, 0.7), (4.6, 0.12, 0.4), (6.2, 0.07, 0.25)], 0.012);
            let mut lp = Lp(0.0);
            b.add(|t, r| lp.run(ns(r), 420.0) * env(t, 0.004, 0.07) * 0.9);
            b.done(0.95)
        }
        // Kempul.
        4 => {
            let mut b = Buf::new(3.6);
            b.modal(f, &[(1.0, 1.0, 1.4), (1.02, 0.4, 1.3), (1.52, 0.25, 0.7), (2.01, 0.42, 0.7), (2.9, 0.16, 0.35), (4.1, 0.09, 0.2)], 0.006);
            b.done(0.85)
        }
        // Kendang: dung, tak, dah.
        5 => {
            let mut b = Buf::new(0.7);
            let mut ph = 0.0;
            b.add(|t, r| {
                ph += TAU * (78.0 + 70.0 * (-t * 34.0).exp()) / SR;
                ph.sin() * env(t, 0.002, 0.16) + ns(r) * env(t, 0.001, 0.008) * 0.3
            });
            b.done(0.95)
        }
        6 => {
            let mut b = Buf::new(0.22);
            let mut bp = Bp::default();
            let mut ph = 0.0;
            b.add(|t, r| {
                ph += TAU * (430.0 + 200.0 * (-t * 60.0).exp()) / SR;
                bp.run(ns(r), 1750.0, 1.1) * env(t, 0.0008, 0.028) * 2.0 + ph.sin() * env(t, 0.001, 0.03) * 0.5
            });
            b.done(0.75)
        }
        7 => {
            let mut b = Buf::new(0.45);
            let mut ph = 0.0;
            b.add(|t, r| {
                ph += TAU * (168.0 + 80.0 * (-t * 40.0).exp()) / SR;
                (ph.sin() + 0.3 * (ph * 1.59).sin()) * env(t, 0.0015, 0.09) + ns(r) * env(t, 0.001, 0.012) * 0.35
            });
            b.done(0.85)
        }
        // Suling bambu.
        8 => {
            let mut b = Buf::new(2.4);
            let mut ph = 0.0;
            let mut bp = Bp::default();
            b.add(|t, r| {
                let vib = (TAU * 5.2 * t).sin() * 0.011 * sstep(0.25, 0.8, t);
                let bend = -0.05 * (-t * 16.0).exp();
                ph += TAU * f * (1.0 + vib + bend) / SR;
                let e = sstep(0.0, 0.09, t) * sstep(2.4, 1.5, t);
                let breath = bp.run(ns(r), f * 2.0, 2.2) * (0.16 + 0.5 * (-t * 18.0).exp());
                (ph.sin() + 0.20 * (2.0 * ph).sin() + 0.09 * (3.0 * ph).sin() + breath) * e * (1.0 + 0.10 * (TAU * 5.2 * t).sin())
            });
            b.done(0.6)
        }
        // Rebab: gesekan berharmoni kaya untuk nuansa malam.
        9 => {
            let mut b = Buf::new(3.4);
            let mut ph = 0.0f32;
            let mut lp = Lp(0.0);
            let mut bp = Bp::default();
            b.add(|t, r| {
                let vib = (TAU * 5.6 * t).sin() * 0.012 * sstep(0.4, 1.2, t);
                ph = (ph + f * (1.0 + vib) / SR).fract();
                let saw = 2.0 * ph - 1.0;
                let e = sstep(0.0, 0.35, t) * sstep(3.4, 2.3, t);
                let x = saw + ns(r) * 0.10;
                (lp.run(x, 1500.0) * 0.6 + bp.run(x, 950.0, 3.0) * 0.8) * e
            });
            b.done(0.5)
        }

        // Langkah: rumput, pasir, batu, kayu, air.
        20..=24 => {
            let (hz, q, d, thump) = [(1500.0, 0.8, 0.045, 0.25), (2500.0, 0.6, 0.06, 0.12), (2100.0, 1.6, 0.018, 0.55), (520.0, 2.6, 0.045, 0.8), (900.0, 0.7, 0.13, 0.1)][id as usize - 20];
            let mut b = Buf::new(0.32);
            let mut bp = Bp::default();
            let mut ph = 0.0;
            b.add(|t, r| {
                let hz2 = if id == 24 { hz + 900.0 * t * 6.0 } else { hz };
                ph += TAU * 115.0 / SR;
                let gran = if id < 22 { 0.55 + 0.45 * (r.f() > 0.6) as i32 as f32 } else { 1.0 };
                bp.run(ns(r), hz2, q) * env(t, if id == 24 { 0.02 } else { 0.003 }, d) * gran * 1.6 + ph.sin() * env(t, 0.002, 0.03) * thump
            });
            b.done(0.55)
        }
        // Lompat, mendarat.
        25 => whoosh(0.22, 500.0, 1400.0, 0.4),
        26 => {
            let mut b = Buf::new(0.4);
            let mut lp = Lp(0.0);
            let mut ph = 0.0;
            b.add(|t, r| {
                ph += TAU * (62.0 + 50.0 * (-t * 30.0).exp()) / SR;
                ph.sin() * env(t, 0.002, 0.08) + lp.run(ns(r), 700.0) * env(t, 0.002, 0.05) * 1.6
            });
            b.done(0.8)
        }
        // Kain layangan membuka.
        27 => {
            let mut b = Buf::new(0.7);
            let mut bp = Bp::default();
            b.add(|t, r| {
                let flap = (0.5 + 0.5 * (TAU * 17.0 * t).sin()).powi(3) * (-t * 4.0).exp();
                bp.run(ns(r), 700.0 + 500.0 * (-t * 9.0).exp(), 0.9) * (env(t, 0.01, 0.10) + flap * 0.55)
            });
            b.done(0.7)
        }
        28 => whoosh(0.26, 900.0, 3400.0, 0.55),
        // Kena pukul.
        29 => {
            let mut b = Buf::new(0.34);
            let mut bp = Bp::default();
            let mut ph = 0.0;
            b.add(|t, r| {
                ph += TAU * (120.0 + 190.0 * (-t * 46.0).exp()) / SR;
                ph.sin() * env(t, 0.001, 0.07) + bp.run(ns(r), 1300.0, 0.8) * env(t, 0.001, 0.035) * 1.7
            });
            b.done(0.9)
        }
        // Hantaman tanah.
        30 => {
            let mut b = Buf::new(1.4);
            let mut lp = Lp(0.0);
            let mut ph = 0.0;
            b.add(|t, r| {
                ph += TAU * (38.0 + 62.0 * (-t * 13.0).exp()) / SR;
                ph.sin() * env(t, 0.003, 0.32) + lp.run(ns(r), 260.0 + 1600.0 * (-t * 16.0).exp()) * env(t, 0.002, 0.26) * 1.5
            });
            b.done(0.98)
        }
        31 => {
            let mut b = Buf::new(0.8);
            b.modal(1850.0, &[(1.0, 1.0, 0.16), (1.47, 0.8, 0.12), (2.09, 0.7, 0.10), (2.93, 0.5, 0.05)], 0.0005);
            b.done(0.6)
        }
        // Ambil bulu Garuda: tiga nada naik.
        32 => arpeggio(&[784.0, 932.3, 1174.7, 1568.0], 0.075, 0.5, 1.4),
        // Kepeng.
        33 => {
            let mut b = Buf::new(0.6);
            b.modal(2350.0, &[(1.0, 1.0, 0.12), (1.52, 0.7, 0.10), (2.3, 0.4, 0.05)], 0.0005);
            let mut c = Buf::new(0.6);
            c.modal(3130.0, &[(1.0, 1.0, 0.16), (1.52, 0.6, 0.10)], 0.0005);
            let off = (0.06 * SR) as usize;
            for i in off..b.0.len() {
                b.0[i] += c.0[i - off];
            }
            b.done(0.42)
        }
        34 => arpeggio(&[523.3, 622.3, 784.0, 1046.5], 0.10, 0.7, 2.0),
        // Lentera menyala: api menyambar disusul gema gong.
        35 => {
            let mut b = Buf::new(5.0);
            let mut bp = Bp::default();
            b.add(|t, r| bp.run(ns(r), 300.0 + 1500.0 * sstep(0.0, 0.5, t), 0.7) * sstep(0.0, 0.45, t) * (-(t - 0.45).max(0.0) * 3.4).exp());
            let mut g = Buf::new(4.4);
            g.modal(98.0, &[(1.0, 1.0, 2.2), (1.03, 0.6, 2.0), (2.0, 0.6, 1.2), (2.72, 0.3, 0.7), (4.0, 0.3, 0.5), (6.0, 0.24, 0.35)], 0.01);
            let off = (0.42 * SR) as usize;
            for i in 0..g.0.len() {
                if i + off < b.0.len() {
                    b.0[i + off] += g.0[i] * 0.5;
                }
            }
            b.done(0.95)
        }
        36 => blip(660.0, 0.05, 0.3),
        37 => arpeggio(&[587.3, 880.0], 0.05, 0.12, 0.4),
        38 => arpeggio(&[587.3, 392.0], 0.05, 0.10, 0.35),
        // Topeng bergemeretak saat melihat pemain.
        39 => {
            let mut b = Buf::new(0.6);
            let mut bp = Bp::default();
            b.add(|t, r| {
                let k = (t * 21.0).fract() / 21.0;
                bp.run(ns(r), 1500.0 + 500.0 * (t * 9.0).sin(), 3.0) * env(k, 0.001, 0.012) * sstep(0.6, 0.35, t) * 2.0
            });
            b.done(0.7)
        }
        40 => {
            let mut b = Buf::new(0.9);
            let mut bp = Bp::default();
            let mut ph = 0.0;
            b.add(|t, r| {
                ph += TAU * (520.0 * (-t * 4.2).exp() + 60.0) / SR;
                bp.run(ns(r), 2600.0 * (-t * 5.0).exp() + 200.0, 0.8) * env(t, 0.004, 0.16) + ph.sin() * env(t, 0.01, 0.22) * 0.5
            });
            b.done(0.75)
        }
        41 => whoosh(0.55, 260.0, 1100.0, 0.8),
        42 => {
            let mut b = Buf::new(0.9);
            let mut lp = Lp(0.0);
            b.add(|t, r| lp.run(ns(r), 300.0 + 3200.0 * (-t * 11.0).exp()) * env(t, 0.003, 0.17) * 2.0);
            b.done(0.85)
        }
        // Pemain terluka.
        43 => {
            let mut b = Buf::new(0.35);
            let mut bp = Bp::default();
            let mut ph = 0.0f32;
            b.add(|t, r| {
                ph = (ph + (250.0 - 260.0 * t) / SR).fract();
                bp.run((2.0 * ph - 1.0) + ns(r) * 0.25, 900.0, 2.0) * env(t, 0.008, 0.09)
            });
            b.done(0.6)
        }
        44 => {
            let mut b = Buf::new(0.2);
            let mut bp = Bp::default();
            let mut ph = 0.0;
            b.add(|t, r| {
                ph += TAU * (190.0 + 160.0 * (-t * 70.0).exp()) / SR;
                ph.sin() * env(t, 0.001, 0.028) + bp.run(ns(r), 1100.0, 1.5) * env(t, 0.001, 0.014)
            });
            b.done(0.6)
        }
        45 => {
            let mut b = Buf::new(1.3);
            let mut bp = Bp::default();
            let mut lp = Lp(0.0);
            b.add(|t, r| {
                let n = ns(r);
                bp.run(n, 700.0 + 2200.0 * t, 0.6) * env(t, 0.02, 0.26) + lp.run(n, 300.0) * env(t, 0.004, 0.08) * 2.0
            });
            b.done(0.85)
        }
        // Guntur.
        46 => {
            let mut b = Buf::new(5.5);
            let mut lp = Lp(0.0);
            let mut l2 = Lp(0.0);
            let mut amp = 1.0f32;
            b.add(|t, r| {
                if r.f() < 0.0004 {
                    amp = r.range(0.35, 1.2);
                }
                let e = l2.run(amp, 7.0);
                lp.run(ns(r), 90.0 + 900.0 * (-t * 5.0).exp()) * e * env(t, 0.01, 1.5) * 3.0
            });
            b.done(0.95)
        }
        // Kambing, ayam, kerbau, kuda, monyet.
        47 => voice(0.75, |t| 390.0 + 26.0 * (TAU * 9.0 * t).sin(), |t| 0.55 + 0.45 * (TAU * 9.0 * t).sin(), 1150.0, 0.55),
        48 => {
            let mut b = Buf::new(0.6);
            let mut ph = 0.0f32;
            let mut bp = Bp::default();
            b.add(|t, _| {
                let k = if t < 0.36 { (t / 0.12).fract() * 0.12 } else { t - 0.36 };
                let f = if t < 0.36 { 620.0 } else { 880.0 - 900.0 * k };
                ph = (ph + f / SR).fract();
                bp.run(2.0 * ph - 1.0, 1700.0, 2.0) * env(k, 0.008, if t < 0.36 { 0.028 } else { 0.10 })
            });
            b.done(0.4)
        }
        49 => voice(1.5, |t| 118.0 - 22.0 * t + 8.0 * sstep(0.0, 0.3, t), |_| 1.0, 420.0, 0.7),
        50 => voice(1.3, |t| 1050.0 * (-t * 0.95).exp() + 60.0 * (TAU * 13.0 * t).sin(), |t| 0.7 + 0.3 * (TAU * 13.0 * t).sin(), 1600.0, 0.5),
        51 => {
            let mut b = Buf::new(0.8);
            let mut ph = 0.0f32;
            let mut bp = Bp::default();
            b.add(|t, _| {
                let k = (t / 0.2).fract() * 0.2;
                ph = (ph + (520.0 + 2200.0 * k) / SR).fract();
                bp.run(2.0 * ph - 1.0, 1300.0, 1.6) * env(k, 0.012, 0.05) * sstep(0.8, 0.5, t)
            });
            b.done(0.45)
        }
        // Burung: dua siulan berbeda.
        52 | 53 => {
            let mut b = Buf::new(1.1);
            let mut ph = 0.0;
            let up = id == 52;
            b.add(|t, _| {
                let n = if up { 5.0 } else { 3.0 };
                let k = (t * n).fract() / n;
                let f = if up { 2500.0 + 1500.0 * (k * 38.0).sin() } else { 3300.0 - 5200.0 * k + 260.0 * (TAU * 30.0 * t).sin() };
                ph += TAU * f / SR;
                ph.sin() * env(k, 0.012, 0.05) * sstep(1.1, 0.7, t)
            });
            b.done(0.3)
        }
        // Jangkrik.
        54 => {
            let mut b = Buf::new(1.6);
            b.add(|t, _| {
                let burst = ((t * 1.25).fract() < 0.42) as i32 as f32;
                let trill = (0.5 + 0.5 * (TAU * 31.0 * t).sin()).powi(2);
                (TAU * 4350.0 * t).sin() * trill * burst
            });
            b.done(0.22)
        }
        // Raungan Buto Kala.
        55 => {
            let mut b = Buf::new(2.8);
            let mut ph = 0.0f32;
            let mut lp = Lp(0.0);
            let mut bp = Bp::default();
            b.add(|t, r| {
                let f = 64.0 + 34.0 * sstep(0.0, 0.5, t) - 26.0 * sstep(1.4, 2.8, t) + 9.0 * (TAU * 23.0 * t).sin();
                ph = (ph + f / SR).fract();
                let x = (2.0 * ph - 1.0) + ns(r) * 0.8;
                let e = sstep(0.0, 0.18, t) * sstep(2.8, 1.7, t);
                (lp.run(x, 700.0) + bp.run(x, 460.0 + 240.0 * (t * 3.0).sin(), 1.6)) * e * (0.7 + 0.3 * (TAU * 27.0 * t).sin())
            });
            b.done(0.98)
        }
        // Misi selesai.
        57 => arpeggio(&[392.0, 466.2, 587.3, 784.0, 932.3], 0.13, 0.9, 2.8),
        58 => {
            let mut b = Buf::new(0.9);
            let mut bp = Bp::default();
            let mut ph = 0.0f32;
            b.add(|t, r| {
                let creak = (0.5 + 0.5 * (TAU * (24.0 + 50.0 * t) * t).sin()).powi(8);
                ph = (ph + (210.0 + 260.0 * t) / SR).fract();
                bp.run((2.0 * ph - 1.0) * creak + ns(r) * creak * 0.4, 900.0, 3.0) * sstep(0.0, 0.05, t) * sstep(0.7, 0.45, t)
            });
            b.done(0.55)
        }
        59 => arpeggio(&[587.3, 698.5, 880.0, 1174.7, 1396.9], 0.09, 0.9, 2.6),
        60 => whoosh(0.34, 420.0, 1700.0, 0.5),
        // Siulan memanggil kuda.
        61 => {
            let mut b = Buf::new(0.75);
            let mut ph = 0.0;
            b.add(|t, r| {
                let f = if t < 0.28 { 1500.0 + 900.0 * sstep(0.05, 0.25, t) } else { 1900.0 + 700.0 * sstep(0.32, 0.55, t) };
                ph += TAU * f / SR;
                let gate = sstep(0.0, 0.03, t) * sstep(0.28, 0.24, t) + sstep(0.32, 0.36, t) * sstep(0.75, 0.55, t);
                (ph.sin() + ns(r) * 0.05) * gate
            });
            b.done(0.4)
        }
        // Hembusan angin besar.
        62 => whoosh(1.3, 240.0, 1500.0, 0.9),
        _ => vec![0.0; 64],
    }
}

fn whoosh(sec: f32, lo: f32, hi: f32, peak: f32) -> Vec<f32> {
    let mut b = Buf::new(sec);
    let mut bp = Bp::default();
    b.add(|t, r| {
        let k = t / sec;
        let e = (PI * k.powf(0.7)).sin().max(0.0);
        bp.run(ns(r), lerp(lo, hi, (PI * k).sin()), 1.1) * e * e
    });
    b.done(peak)
}
fn blip(f: f32, d: f32, peak: f32) -> Vec<f32> {
    let mut b = Buf::new(d * 4.0);
    b.modal(f, &[(1.0, 1.0, d), (2.76, 0.3, d * 0.4)], 0.001);
    b.done(peak)
}
fn arpeggio(fs: &[f32], gap: f32, dec: f32, sec: f32) -> Vec<f32> {
    let mut b = Buf::new(sec);
    for (i, f) in fs.iter().enumerate() {
        let off = (i as f32 * gap * SR) as usize;
        let mut n = Buf(vec![0.0; b.0.len() - off]);
        n.modal(*f, &[(1.0, 1.0, dec), (2.76, 0.3, dec * 0.4), (5.4, 0.12, dec * 0.15)], 0.001);
        n.modal(*f * 1.006, &[(1.0, 0.6, dec)], 0.002);
        for (o, v) in b.0[off..].iter_mut().zip(&n.0) {
            *o += v;
        }
    }
    b.done(0.55)
}
/// Suara hewan: gigi gergaji lewat dua forman.
fn voice(sec: f32, f: impl Fn(f32) -> f32, am: impl Fn(f32) -> f32, formant: f32, peak: f32) -> Vec<f32> {
    let mut b = Buf::new(sec);
    let mut ph = 0.0f32;
    let (mut a, mut c) = (Bp::default(), Bp::default());
    b.add(|t, r| {
        ph = (ph + f(t) / SR).fract();
        let x = (2.0 * ph - 1.0) + ns(r) * 0.12;
        let e = sstep(0.0, 0.07 * sec, t) * sstep(sec, sec * 0.62, t);
        (a.run(x, formant, 2.2) + 0.5 * c.run(x, formant * 2.3, 3.0)) * e * am(t)
    });
    b.done(peak)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn all_sounds_are_finite_and_audible() {
        for id in (0..10).chain(20..63) {
            let s = render(id, 440.0);
            assert!(s.iter().all(|v| v.is_finite()), "bunyi {id} tidak hingga");
            if id != 56 {
                let p = s.iter().fold(0f32, |a, v| a.max(v.abs()));
                assert!((0.15..=1.0).contains(&p), "bunyi {id} puncak {p}");
            }
        }
    }
}

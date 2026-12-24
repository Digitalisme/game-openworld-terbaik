//! Lingkungan fisika bersama: medan, mesh, batang pohon, dan ombak.
use crate::collide::Coll;
use crate::math::*;
use crate::veg::Veg;
use crate::world::World;

pub struct Env {
    pub w: World,
    pub veg: Veg,
    pub col: Coll,
    pub time: f32,
    /// Pengali tinggi ombak, naik saat badai.
    pub sea: f32,
    /// Kolom angin naik: (posisi dasar, radius, tinggi, sisa waktu; negatif = permanen).
    pub drafts: Vec<(V3, f32, f32, f32)>,
}

/// (arah x, arah z, bilangan gelombang, amplitudo, frekuensi). Sama dengan shader laut.
pub const WAVES: [[f32; 5]; 4] = [
    [0.8, 0.6, 0.1848, 0.42, 1.346],
    [-0.35, 0.937, 0.2992, 0.26, 1.713],
    [0.966, -0.259, 0.5027, 0.13, 2.22],
    [-0.7, -0.714, 0.8607, 0.07, 2.906],
];

#[derive(Default, Clone, Copy)]
pub struct Hit {
    pub ground: bool,
    pub ground_n: V3,
    pub wall: bool,
    pub wall_n: V3,
    pub ceil: bool,
    /// -1 medan, 0.. bentuk mesh
    pub on: i32,
}

pub const WALK_N: f32 = 0.66;

impl Env {
    /// Muka air di titik ini, termasuk ombak bila di laut.
    pub fn water(&self, x: f32, z: f32) -> f32 {
        let wl = self.w.water_level(x, z);
        if wl > 0.05 {
            return wl;
        }
        let depth = -self.w.height(x, z);
        let k = (depth / 7.0).clamp(0.12, 1.0) * self.sea;
        let mut s = 0.0;
        for w in &WAVES {
            let ph = (w[0] * x + w[1] * z) * w[2] - self.time * w[4];
            s += w[3] * ((ph.sin() - 1.0).exp() - 0.466) * 1.6;
        }
        s * k
    }

    /// Dorong kapsul keluar dari semua benda padat. `vel` ikut dikoreksi.
    pub fn solve(&self, p: &mut V3, vel: &mut V3, r: f32, height: f32, was_ground: bool) -> Hit {
        let mut out = Hit { on: -1, ground_n: V3::UP, ..Default::default() };
        let centers = [r, (height * 0.5).max(r), (height - r).max(r)];
        for _ in 0..3 {
            let mut any = false;
            for (i, cy) in centers.iter().enumerate() {
                let c = v3(p.x, p.y + cy, p.z);
                if let Some(k) = self.col.sphere(c, r) {
                    let mut n = k.n;
                    if i == 0 && n.y > 0.5 {
                        out.ground = true;
                        out.ground_n = n;
                        out.on = k.shape as i32;
                        if vel.y < 0.0 {
                            vel.y = 0.0;
                        }
                        // Naik lurus supaya tidak tergelincir di tangga landai.
                        p.y += k.depth / n.y.max(0.5);
                    } else {
                        if n.y < -0.55 {
                            out.ceil = true;
                            vel.y = vel.y.min(0.0);
                        } else {
                            // Bibir rendah di depan kaki: naiki saja, seperti anak tangga.
                            if i == 0 && was_ground {
                                let f = n.flat().norm();
                                let q = *p - f * (r + 0.10);
                                if let Some((y, fnm, on)) = self.floor(v3(q.x, p.y, q.z), 0.42, 0.0) {
                                    if fnm.y > WALK_N && y > p.y + 0.015 {
                                        p.y = y.min(p.y + 0.14);
                                        *p -= f * 0.03;
                                        out.ground = true;
                                        out.ground_n = V3::UP;
                                        out.on = on;
                                        vel.y = vel.y.max(0.0);
                                        any = true;
                                        continue;
                                    }
                                }
                            }
                            out.wall = true;
                            out.wall_n = n;
                            if was_ground && n.y.abs() < 0.5 {
                                n = n.flat().norm();
                            }
                        }
                        *p += n * (k.depth + 0.0005);
                        let vn = vel.dot(n);
                        if vn < 0.0 {
                            *vel -= n * vn;
                        }
                    }
                    any = true;
                }
            }
            if !any {
                break;
            }
        }
        // Batang pohon dan batu besar sebagai silinder.
        let (mut push, mut wn) = (V3::ZERO, V3::ZERO);
        let q = *p;
        self.veg.near(q, 3.5, |i, tr, th| {
            if tr <= 0.0 || q.y > i.p.y + th || q.y + height < i.p.y {
                return;
            }
            let d = v3(q.x - i.p.x, 0.0, q.z - i.p.z);
            let l = d.hlen();
            if l < tr + r && l > 1e-4 {
                let n = d * (1.0 / l);
                push += n * (tr + r - l);
                wn = n;
            }
        });
        if wn != V3::ZERO {
            *p += push;
            let vn = vel.dot(wn);
            if vn < 0.0 {
                *vel -= wn * vn;
            }
        }
        // Medan.
        let th = self.w.height(p.x, p.z);
        if p.y <= th + 0.001 {
            let n = self.w.normal(p.x, p.z);
            p.y = th;
            if n.y >= WALK_N {
                out.ground = true;
                out.ground_n = n;
                out.on = -1;
                if vel.y < 0.0 {
                    vel.y = 0.0;
                }
            } else {
                out.wall = true;
                out.wall_n = n;
                let vn = vel.dot(n);
                if vn < 0.0 {
                    *vel -= n * vn;
                }
            }
        }
        out
    }

    /// Permukaan pijak di bawah titik: (y, normal, bentuk atau -1).
    pub fn floor(&self, p: V3, up: f32, down: f32) -> Option<(f32, V3, i32)> {
        let th = self.w.height(p.x, p.z);
        let mut best = if p.y + up >= th - 0.01 && th >= p.y - down { Some((th, self.w.normal(p.x, p.z), -1)) } else { None };
        if let Some((t, n, s)) = self.col.ray(v3(p.x, p.y + up, p.z), v3(0.0, -1.0, 0.0), up + down) {
            let y = p.y + up - t;
            if best.is_none_or(|b| y > b.0) {
                best = Some((y, n, s as i32));
            }
        }
        best
    }

    /// Sinar terhadap mesh dan medan.
    pub fn ray(&self, o: V3, d: V3, max: f32) -> Option<(f32, V3, i32)> {
        let mut best = self.col.ray(o, d, max).map(|(t, n, s)| (t, n, s as i32));
        let lim = best.map_or(max, |b| b.0);
        let step = 0.45;
        let mut t = 0.0;
        let mut prev = 0.0;
        while t < lim {
            t = (t + step + t * 0.01).min(lim);
            let q = o + d * t;
            if q.y < self.w.height(q.x, q.z) {
                let (mut a, mut b) = (prev, t);
                for _ in 0..8 {
                    let m = 0.5 * (a + b);
                    let q = o + d * m;
                    if q.y < self.w.height(q.x, q.z) {
                        b = m;
                    } else {
                        a = m;
                    }
                }
                let q = o + d * a;
                best = Some((a, self.w.normal(q.x, q.z), -1));
                break;
            }
            prev = t;
        }
        best
    }

    pub fn updraft(&self, p: V3) -> f32 {
        let mut u = 0.0f32;
        for (b, r, h, _) in &self.drafts {
            let d = (p - *b).hlen();
            if d < *r && p.y > b.y - 2.0 && p.y < b.y + h {
                u = u.max(sstep(*r, r * 0.55, d) * sstep(b.y + h, b.y + h * 0.75, p.y));
            }
        }
        u
    }
}

//! Matematika vektor kecil tanpa dependensi.
use std::ops::{Add, AddAssign, Mul, Neg, Sub, SubAssign};

#[derive(Clone, Copy, Debug, Default, PartialEq)]
#[repr(C)]
pub struct V3 {
    pub x: f32,
    pub y: f32,
    pub z: f32,
}

#[inline(always)]
pub const fn v3(x: f32, y: f32, z: f32) -> V3 {
    V3 { x, y, z }
}

impl V3 {
    pub const ZERO: V3 = v3(0.0, 0.0, 0.0);
    pub const UP: V3 = v3(0.0, 1.0, 0.0);
    #[inline(always)]
    pub fn dot(self, o: V3) -> f32 {
        self.x * o.x + self.y * o.y + self.z * o.z
    }
    #[inline(always)]
    pub fn cross(self, o: V3) -> V3 {
        v3(
            self.y * o.z - self.z * o.y,
            self.z * o.x - self.x * o.z,
            self.x * o.y - self.y * o.x,
        )
    }
    #[inline(always)]
    pub fn len2(self) -> f32 {
        self.dot(self)
    }
    #[inline(always)]
    pub fn len(self) -> f32 {
        self.len2().sqrt()
    }
    #[inline(always)]
    pub fn norm(self) -> V3 {
        let l = self.len();
        if l > 1e-8 {
            self * (1.0 / l)
        } else {
            V3::ZERO
        }
    }
    #[inline(always)]
    pub fn flat(self) -> V3 {
        v3(self.x, 0.0, self.z)
    }
    #[inline(always)]
    pub fn hlen(self) -> f32 {
        (self.x * self.x + self.z * self.z).sqrt()
    }
    #[inline(always)]
    pub fn min(self, o: V3) -> V3 {
        v3(self.x.min(o.x), self.y.min(o.y), self.z.min(o.z))
    }
    #[inline(always)]
    pub fn max(self, o: V3) -> V3 {
        v3(self.x.max(o.x), self.y.max(o.y), self.z.max(o.z))
    }
    /// Putar mengelilingi sumbu Y.
    #[inline(always)]
    pub fn rot_y(self, s: f32, c: f32) -> V3 {
        v3(c * self.x + s * self.z, self.y, -s * self.x + c * self.z)
    }
}

impl Add for V3 {
    type Output = V3;
    #[inline(always)]
    fn add(self, o: V3) -> V3 {
        v3(self.x + o.x, self.y + o.y, self.z + o.z)
    }
}
impl Sub for V3 {
    type Output = V3;
    #[inline(always)]
    fn sub(self, o: V3) -> V3 {
        v3(self.x - o.x, self.y - o.y, self.z - o.z)
    }
}
impl Mul<f32> for V3 {
    type Output = V3;
    #[inline(always)]
    fn mul(self, s: f32) -> V3 {
        v3(self.x * s, self.y * s, self.z * s)
    }
}
impl Neg for V3 {
    type Output = V3;
    #[inline(always)]
    fn neg(self) -> V3 {
        v3(-self.x, -self.y, -self.z)
    }
}
impl AddAssign for V3 {
    #[inline(always)]
    fn add_assign(&mut self, o: V3) {
        *self = *self + o;
    }
}
impl SubAssign for V3 {
    #[inline(always)]
    fn sub_assign(&mut self, o: V3) {
        *self = *self - o;
    }
}

#[inline(always)]
pub fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}
#[inline(always)]
pub fn clamp01(x: f32) -> f32 {
    x.clamp(0.0, 1.0)
}
/// Smoothstep yang juga menerima tepi terbalik (a > b).
#[inline(always)]
pub fn sstep(a: f32, b: f32, x: f32) -> f32 {
    let t = clamp01((x - a) / (b - a));
    t * t * (3.0 - 2.0 * t)
}
/// Pendekatan eksponensial yang bebas dari laju frame.
#[inline(always)]
pub fn damp(a: f32, b: f32, rate: f32, dt: f32) -> f32 {
    b + (a - b) * (-rate * dt).exp()
}
#[inline(always)]
pub fn approach(a: f32, b: f32, step: f32) -> f32 {
    if a < b {
        (a + step).min(b)
    } else {
        (a - step).max(b)
    }
}
pub const PI: f32 = std::f32::consts::PI;
pub const TAU: f32 = std::f32::consts::TAU;
/// Selisih sudut terpendek dari a menuju b.
#[inline(always)]
pub fn ang_diff(a: f32, b: f32) -> f32 {
    let mut d = (b - a) % TAU;
    if d > PI {
        d -= TAU;
    }
    if d < -PI {
        d += TAU;
    }
    d
}
#[inline(always)]
pub fn turn_to(a: f32, b: f32, step: f32) -> f32 {
    let d = ang_diff(a, b);
    if d.abs() <= step {
        b
    } else {
        a + step * d.signum()
    }
}
/// Yaw model: 0 menghadap +Z, positif ke +X.
#[inline(always)]
pub fn yaw_dir(yaw: f32) -> V3 {
    v3(yaw.sin(), 0.0, yaw.cos())
}
#[inline(always)]
pub fn dir_yaw(d: V3) -> f32 {
    d.x.atan2(d.z)
}

/// PRNG PCG kecil dan deterministik.
#[derive(Clone, Copy)]
pub struct Rng(pub u64);
impl Rng {
    pub fn new(seed: u64) -> Self {
        let mut r = Rng(seed.wrapping_mul(0x9E3779B97F4A7C15) ^ 0xD1B54A32D192ED03);
        r.u32();
        r
    }
    #[inline]
    pub fn u32(&mut self) -> u32 {
        let old = self.0;
        self.0 = old.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
        let x = (((old >> 18) ^ old) >> 27) as u32;
        x.rotate_right((old >> 59) as u32)
    }
    #[inline]
    pub fn f(&mut self) -> f32 {
        (self.u32() >> 8) as f32 * (1.0 / 16777216.0)
    }
    #[inline]
    pub fn range(&mut self, a: f32, b: f32) -> f32 {
        a + (b - a) * self.f()
    }
}

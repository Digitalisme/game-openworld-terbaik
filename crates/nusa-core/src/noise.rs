//! Noise gradien 2D/3D dan turunannya.

#[inline(always)]
pub fn hash2(x: i32, y: i32, s: u32) -> u32 {
    let mut h = (x as u32).wrapping_mul(0x8da6_b343)
        ^ (y as u32).wrapping_mul(0xd816_3841)
        ^ s.wrapping_mul(0xcb1a_b31f);
    h ^= h >> 15;
    h = h.wrapping_mul(0x2c1b_3c6d);
    h ^= h >> 12;
    h = h.wrapping_mul(0x297a_2d39);
    h ^= h >> 15;
    h
}
#[inline(always)]
pub fn hash01(x: i32, y: i32, s: u32) -> f32 {
    (hash2(x, y, s) >> 8) as f32 * (1.0 / 16777216.0)
}

// Nilai ini dikunci: dunia yang sudah dipanggang bergantung pada angka persisnya.
#[allow(clippy::approx_constant)]
const GX: [f32; 8] = [1.0, -1.0, 0.0, 0.0, 0.7071, -0.7071, 0.7071, -0.7071];
#[allow(clippy::approx_constant)]
const GY: [f32; 8] = [0.0, 0.0, 1.0, -1.0, 0.7071, 0.7071, -0.7071, -0.7071];

#[inline(always)]
fn fade(t: f32) -> f32 {
    t * t * t * (t * (t * 6.0 - 15.0) + 10.0)
}

/// Noise Perlin 2D, kira-kira di rentang -1..1.
#[inline]
pub fn perlin(x: f32, y: f32, seed: u32) -> f32 {
    let xf = x.floor();
    let yf = y.floor();
    let xi = xf as i32;
    let yi = yf as i32;
    let fx = x - xf;
    let fy = y - yf;
    let u = fade(fx);
    let v = fade(fy);
    let g = |ix: i32, iy: i32, dx: f32, dy: f32| {
        let h = (hash2(ix, iy, seed) & 7) as usize;
        GX[h] * dx + GY[h] * dy
    };
    let a = g(xi, yi, fx, fy);
    let b = g(xi + 1, yi, fx - 1.0, fy);
    let c = g(xi, yi + 1, fx, fy - 1.0);
    let d = g(xi + 1, yi + 1, fx - 1.0, fy - 1.0);
    let ab = a + (b - a) * u;
    let cd = c + (d - c) * u;
    (ab + (cd - ab) * v) * 1.55
}

pub fn fbm(x: f32, y: f32, oct: u32, seed: u32) -> f32 {
    let (mut a, mut f, mut s, mut n) = (0.5, 1.0, 0.0, 0.0);
    for o in 0..oct {
        s += a * perlin(x * f + o as f32 * 17.3, y * f - o as f32 * 9.1, seed.wrapping_add(o * 131));
        n += a;
        a *= 0.5;
        f *= 2.03;
    }
    s / n
}

/// Noise bergerigi 0..1, puncaknya tajam.
pub fn ridged(x: f32, y: f32, oct: u32, seed: u32) -> f32 {
    let (mut a, mut f, mut s, mut n, mut w) = (0.5, 1.0, 0.0, 0.0, 1.0f32);
    for o in 0..oct {
        let mut v = 1.0 - perlin(x * f + o as f32 * 5.7, y * f + o as f32 * 3.3, seed.wrapping_add(o * 57)).abs();
        v *= v;
        v *= w;
        w = (v * 1.8).clamp(0.0, 1.0);
        s += a * v;
        n += a;
        a *= 0.5;
        f *= 2.07;
    }
    s / n
}

/// Worley: (jarak terdekat, jarak kedua, hash sel).
pub fn worley(x: f32, y: f32, seed: u32) -> (f32, f32, u32) {
    let xi = x.floor() as i32;
    let yi = y.floor() as i32;
    let (mut d1, mut d2, mut id) = (9.0f32, 9.0f32, 0u32);
    for j in -1..=1 {
        for i in -1..=1 {
            let h = hash2(xi + i, yi + j, seed);
            let px = (xi + i) as f32 + (h & 0xffff) as f32 / 65535.0;
            let py = (yi + j) as f32 + (h >> 16) as f32 / 65535.0;
            let d = (px - x) * (px - x) + (py - y) * (py - y);
            if d < d1 {
                d2 = d1;
                d1 = d;
                id = h;
            } else if d < d2 {
                d2 = d;
            }
        }
    }
    (d1.sqrt(), d2.sqrt(), id)
}

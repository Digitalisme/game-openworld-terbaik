//! Kompresi peta ketinggian: prediktor bidang + range coder biner adaptif.
//! Dipakai dua arah: `nusa-bake` meng-encode, WASM men-decode saat game dimuat.

const TOP: u32 = 1 << 24;
const PBITS: u32 = 12;
const SHIFT: u32 = 5;

pub struct Enc {
    low: u64,
    range: u32,
    cache: u8,
    pending: u64,
    pub out: Vec<u8>,
}
impl Default for Enc {
    fn default() -> Self {
        Self::new()
    }
}
impl Enc {
    pub fn new() -> Self {
        Enc { low: 0, range: u32::MAX, cache: 0, pending: 1, out: vec![] }
    }
    fn shift(&mut self) {
        if self.low < 0xFF00_0000 || self.low > 0xFFFF_FFFF {
            let carry = (self.low >> 32) as u8;
            let mut c = self.cache;
            while self.pending != 0 {
                self.out.push(c.wrapping_add(carry));
                c = 0xFF;
                self.pending -= 1;
            }
            self.cache = (self.low >> 24) as u8;
        }
        self.pending += 1;
        self.low = (self.low & 0x00FF_FFFF) << 8;
    }
    pub fn bit(&mut self, p: &mut u16, b: u32) {
        let bound = (self.range >> PBITS) * (*p as u32);
        if b == 0 {
            self.range = bound;
            *p += ((1 << PBITS) - *p) >> SHIFT;
        } else {
            self.low += bound as u64;
            self.range -= bound;
            *p -= *p >> SHIFT;
        }
        while self.range < TOP {
            self.range <<= 8;
            self.shift();
        }
    }
    pub fn raw(&mut self, v: u32, n: u32) {
        for i in (0..n).rev() {
            self.range >>= 1;
            if (v >> i) & 1 == 1 {
                self.low += self.range as u64;
            }
            while self.range < TOP {
                self.range <<= 8;
                self.shift();
            }
        }
    }
    pub fn finish(mut self) -> Vec<u8> {
        for _ in 0..5 {
            self.shift();
        }
        self.out
    }
}

pub struct Dec<'a> {
    code: u32,
    range: u32,
    d: &'a [u8],
    p: usize,
}
impl<'a> Dec<'a> {
    pub fn new(d: &'a [u8]) -> Self {
        let mut s = Dec { code: 0, range: u32::MAX, d, p: 0 };
        for _ in 0..5 {
            s.code = (s.code << 8) | s.next();
        }
        s
    }
    #[inline(always)]
    fn next(&mut self) -> u32 {
        let v = if self.p < self.d.len() { self.d[self.p] } else { 0 };
        self.p += 1;
        v as u32
    }
    #[inline(always)]
    pub fn bit(&mut self, p: &mut u16) -> u32 {
        let bound = (self.range >> PBITS) * (*p as u32);
        let b = if self.code < bound {
            self.range = bound;
            *p += ((1 << PBITS) - *p) >> SHIFT;
            0
        } else {
            self.code -= bound;
            self.range -= bound;
            *p -= *p >> SHIFT;
            1
        };
        while self.range < TOP {
            self.range <<= 8;
            self.code = (self.code << 8) | self.next();
        }
        b
    }
    #[inline(always)]
    pub fn raw(&mut self, n: u32) -> u32 {
        let mut v = 0;
        for _ in 0..n {
            self.range >>= 1;
            let b = if self.code >= self.range {
                self.code -= self.range;
                1
            } else {
                0
            };
            v = (v << 1) | b;
            while self.range < TOP {
                self.range <<= 8;
                self.code = (self.code << 8) | self.next();
            }
        }
        v
    }
}

struct Model {
    len: Vec<u16>,
    man: Vec<u16>,
}
impl Model {
    fn new() -> Self {
        Model { len: vec![2048; 16 * 32], man: vec![2048; 20 * 16] }
    }
}
#[inline(always)]
fn zig(r: i32) -> u32 {
    ((r << 1) ^ (r >> 31)) as u32
}
#[inline(always)]
fn unzig(z: u32) -> i32 {
    (z >> 1) as i32 ^ -((z & 1) as i32)
}
#[inline(always)]
fn ctx_of(e: u32) -> usize {
    ((32 - e.leading_zeros()) as usize).min(15)
}

fn put(e: &mut Enc, m: &mut Model, ctx: usize, r: i32) {
    let z = zig(r);
    let k = 32 - z.leading_zeros();
    let mut n = 1usize;
    for i in (0..5).rev() {
        let b = (k >> i) & 1;
        e.bit(&mut m.len[ctx * 32 + n], b);
        n = (n << 1) | b as usize;
    }
    if k > 1 {
        let rest = k - 1;
        let top = rest.min(3);
        let mut n = 1usize;
        for i in 0..top {
            let b = (z >> (rest - 1 - i)) & 1;
            e.bit(&mut m.man[(k as usize).min(19) * 16 + n], b);
            n = (n << 1) | b as usize;
        }
        if rest > top {
            e.raw(z & ((1 << (rest - top)) - 1), rest - top);
        }
    }
}
#[inline(always)]
fn get(d: &mut Dec, m: &mut Model, ctx: usize) -> i32 {
    let mut n = 1usize;
    for _ in 0..5 {
        n = (n << 1) | d.bit(&mut m.len[ctx * 32 + n]) as usize;
    }
    let k = (n - 32) as u32;
    if k == 0 {
        return 0;
    }
    let mut z = 1u32;
    if k > 1 {
        let rest = k - 1;
        let top = rest.min(3);
        let mut n = 1usize;
        for _ in 0..top {
            let b = d.bit(&mut m.man[(k as usize).min(19) * 16 + n]);
            n = (n << 1) | b as usize;
            z = (z << 1) | b;
        }
        if rest > top {
            z = (z << (rest - top)) | d.raw(rest - top);
        }
    }
    unzig(z)
}

#[inline(always)]
fn predict(cur: &[i32], up: &[i32], upup: &[i32], x: usize, y: usize) -> i32 {
    if y == 0 {
        return if x == 0 { 0 } else { cur[x - 1] };
    }
    if x == 0 {
        return up[0];
    }
    let (w, n, nw) = (cur[x - 1], up[x], up[x - 1]);
    let plane = w + n - nw;
    if x > 1 && y > 1 {
        let ww = 2 * w - cur[x - 2];
        let nn = 2 * n - upup[x];
        (2 * plane + ww + nn + 2) >> 2
    } else {
        plane
    }
}

/// Encode peta bilangan bulat w×h.
pub fn encode_map(data: &[i32], w: usize, h: usize) -> Vec<u8> {
    let mut e = Enc::new();
    let mut m = Model::new();
    let zero = vec![0i32; w];
    let mut eup = vec![0u32; w + 1];
    for y in 0..h {
        let cur = &data[y * w..(y + 1) * w];
        let up = if y > 0 { &data[(y - 1) * w..y * w] } else { &zero[..] };
        let upup = if y > 1 { &data[(y - 2) * w..(y - 1) * w] } else { &zero[..] };
        let mut ew = 0u32;
        for x in 0..w {
            let r = cur[x] - predict(cur, up, upup, x, y);
            let c = ctx_of((ew * 2 + eup[x] + eup[x + 1]) >> 1);
            put(&mut e, &mut m, c, r);
            ew = r.unsigned_abs();
            eup[x] = ew;
        }
    }
    e.finish()
}

/// Decode baris demi baris; `row` menerima (y, nilai baris).
pub fn decode_map(src: &[u8], w: usize, h: usize, mut row: impl FnMut(usize, &[i32])) {
    let mut d = Dec::new(src);
    let mut m = Model::new();
    let mut cur = vec![0i32; w];
    let mut up = vec![0i32; w];
    let mut upup = vec![0i32; w];
    let mut eup = vec![0u32; w + 1];
    for y in 0..h {
        let mut ew = 0u32;
        for x in 0..w {
            let c = ctx_of((ew * 2 + eup[x] + eup[x + 1]) >> 1);
            let r = get(&mut d, &mut m, c);
            cur[x] = r + predict(&cur, &up, &upup, x, y);
            ew = r.unsigned_abs();
            eup[x] = ew;
        }
        row(y, &cur);
        std::mem::swap(&mut upup, &mut up);
        std::mem::swap(&mut up, &mut cur);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn roundtrip() {
        let (w, h) = (133, 97);
        let data: Vec<i32> = (0..w * h)
            .map(|i| {
                let (x, y) = ((i % w) as f32, (i / w) as f32);
                ((x * 0.1).sin() * 900.0 + (y * 0.07).cos() * 2000.0) as i32 + (i as i32 * 7919 % 13)
                    - if i % 971 == 0 { 30000 } else { 0 }
            })
            .collect();
        let enc = encode_map(&data, w, h);
        let mut out = vec![0; w * h];
        decode_map(&enc, w, h, |y, r| out[y * w..(y + 1) * w].copy_from_slice(r));
        assert!(out == data);
    }
}

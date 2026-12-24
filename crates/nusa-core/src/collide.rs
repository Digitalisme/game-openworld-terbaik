//! Tabrakan bola/kapsul dan sinar terhadap mesh segitiga hasil Blender.
use crate::math::*;
use crate::world::HALF;

struct Node {
    lo: V3,
    hi: V3,
    /// Daun: indeks segitiga pertama. Cabang: indeks anak kiri (kanan = +1).
    first: u32,
    count: u32,
}

pub struct Shape {
    tris: Vec<[V3; 3]>,
    nodes: Vec<Node>,
}

impl Shape {
    pub fn build(mut tris: Vec<[V3; 3]>) -> Shape {
        let mut nodes = vec![];
        if !tris.is_empty() {
            nodes.push(Node { lo: V3::ZERO, hi: V3::ZERO, first: 0, count: 0 });
            let n = tris.len();
            split(&mut tris, 0, n, 0, &mut nodes);
        }
        Shape { tris, nodes }
    }
    pub fn bounds(&self) -> (V3, V3) {
        self.nodes.first().map(|n| (n.lo, n.hi)).unwrap_or((V3::ZERO, V3::ZERO))
    }
    fn query(&self, lo: V3, hi: V3, mut f: impl FnMut(&[V3; 3])) {
        let mut stack = [0u32; 48];
        let mut sp = 1;
        while sp > 0 {
            sp -= 1;
            let n = &self.nodes[stack[sp] as usize];
            if n.lo.x > hi.x || n.hi.x < lo.x || n.lo.y > hi.y || n.hi.y < lo.y || n.lo.z > hi.z || n.hi.z < lo.z {
                continue;
            }
            if n.count > 0 {
                for t in &self.tris[n.first as usize..(n.first + n.count) as usize] {
                    f(t);
                }
            } else {
                stack[sp] = n.first;
                stack[sp + 1] = n.first + 1;
                sp += 2;
            }
        }
    }
    /// Sinar lokal; kembalikan (t, normal) terdekat.
    fn ray(&self, o: V3, d: V3, mut max: f32) -> Option<(f32, V3)> {
        let inv = v3(1.0 / nz(d.x), 1.0 / nz(d.y), 1.0 / nz(d.z));
        let mut best = None;
        let mut stack = [0u32; 48];
        let mut sp = 1;
        while sp > 0 {
            sp -= 1;
            let n = &self.nodes[stack[sp] as usize];
            if !slab(o, inv, n.lo, n.hi, max) {
                continue;
            }
            if n.count > 0 {
                for t in &self.tris[n.first as usize..(n.first + n.count) as usize] {
                    if let Some(h) = ray_tri(o, d, t) {
                        if h < max {
                            max = h;
                            let nn = (t[1] - t[0]).cross(t[2] - t[0]).norm();
                            best = Some((h, if nn.dot(d) > 0.0 { -nn } else { nn }));
                        }
                    }
                }
            } else {
                stack[sp] = n.first;
                stack[sp + 1] = n.first + 1;
                sp += 2;
            }
        }
        best
    }
}

fn nz(x: f32) -> f32 {
    if x.abs() < 1e-9 {
        1e-9
    } else {
        x
    }
}

fn split(tris: &mut [[V3; 3]], a: usize, b: usize, me: usize, nodes: &mut Vec<Node>) {
    let (mut lo, mut hi) = (v3(1e9, 1e9, 1e9), v3(-1e9, -1e9, -1e9));
    for t in &tris[a..b] {
        for p in t {
            lo = lo.min(*p);
            hi = hi.max(*p);
        }
    }
    nodes[me].lo = lo;
    nodes[me].hi = hi;
    if b - a <= 6 {
        nodes[me].first = a as u32;
        nodes[me].count = (b - a) as u32;
        return;
    }
    let e = hi - lo;
    let key = |t: &[V3; 3]| {
        let c = t[0] + t[1] + t[2];
        if e.x >= e.y && e.x >= e.z {
            c.x
        } else if e.y >= e.z {
            c.y
        } else {
            c.z
        }
    };
    let m = (a + b) / 2;
    tris[a..b].select_nth_unstable_by(m - a, |p, q| key(p).total_cmp(&key(q)));
    let l = nodes.len();
    for _ in 0..2 {
        nodes.push(Node { lo: V3::ZERO, hi: V3::ZERO, first: 0, count: 0 });
    }
    nodes[me].first = l as u32;
    split(tris, a, m, l, nodes);
    split(tris, m, b, l + 1, nodes);
}

#[inline]
fn slab(o: V3, inv: V3, lo: V3, hi: V3, max: f32) -> bool {
    let (ax, bx) = ((lo.x - o.x) * inv.x, (hi.x - o.x) * inv.x);
    let (ay, by) = ((lo.y - o.y) * inv.y, (hi.y - o.y) * inv.y);
    let (az, bz) = ((lo.z - o.z) * inv.z, (hi.z - o.z) * inv.z);
    let t0 = ax.min(bx).max(ay.min(by)).max(az.min(bz)).max(0.0);
    let t1 = ax.max(bx).min(ay.max(by)).min(az.max(bz)).min(max);
    t0 <= t1
}

fn ray_tri(o: V3, d: V3, t: &[V3; 3]) -> Option<f32> {
    let (e1, e2) = (t[1] - t[0], t[2] - t[0]);
    let p = d.cross(e2);
    let det = e1.dot(p);
    if det.abs() < 1e-10 {
        return None;
    }
    let inv = 1.0 / det;
    let s = o - t[0];
    let u = s.dot(p) * inv;
    if !(0.0..=1.0).contains(&u) {
        return None;
    }
    let q = s.cross(e1);
    let v = d.dot(q) * inv;
    if v < 0.0 || u + v > 1.0 {
        return None;
    }
    let h = e2.dot(q) * inv;
    (h > 0.0).then_some(h)
}

/// Titik terdekat pada segitiga (Ericson).
fn closest(p: V3, t: &[V3; 3]) -> V3 {
    let (a, b, c) = (t[0], t[1], t[2]);
    let (ab, ac, ap) = (b - a, c - a, p - a);
    let (d1, d2) = (ab.dot(ap), ac.dot(ap));
    if d1 <= 0.0 && d2 <= 0.0 {
        return a;
    }
    let bp = p - b;
    let (d3, d4) = (ab.dot(bp), ac.dot(bp));
    if d3 >= 0.0 && d4 <= d3 {
        return b;
    }
    let vc = d1 * d4 - d3 * d2;
    if vc <= 0.0 && d1 >= 0.0 && d3 <= 0.0 {
        return a + ab * (d1 / (d1 - d3));
    }
    let cp = p - c;
    let (d5, d6) = (ab.dot(cp), ac.dot(cp));
    if d6 >= 0.0 && d5 <= d6 {
        return c;
    }
    let vb = d5 * d2 - d1 * d6;
    if vb <= 0.0 && d2 >= 0.0 && d6 <= 0.0 {
        return a + ac * (d2 / (d2 - d6));
    }
    let va = d3 * d6 - d5 * d4;
    if va <= 0.0 && (d4 - d3) >= 0.0 && (d5 - d6) >= 0.0 {
        return b + (c - b) * ((d4 - d3) / ((d4 - d3) + (d5 - d6)));
    }
    let den = 1.0 / (va + vb + vc);
    a + ab * (vb * den) + ac * (vc * den)
}

pub struct CInst {
    pub shape: usize,
    pub p: V3,
    pub s: f32,
    sin: f32,
    cos: f32,
    lo: V3,
    hi: V3,
    pub on: bool,
}
impl CInst {
    fn to_local(&self, p: V3) -> V3 {
        (p - self.p).rot_y(-self.sin, self.cos) * (1.0 / self.s)
    }
    fn dir_local(&self, d: V3) -> V3 {
        d.rot_y(-self.sin, self.cos)
    }
    fn dir_world(&self, d: V3) -> V3 {
        d.rot_y(self.sin, self.cos)
    }
}

const GC: f32 = 48.0;
const GN: usize = 64;

#[derive(Default)]
pub struct Coll {
    pub shapes: Vec<Shape>,
    pub inst: Vec<CInst>,
    grid: Vec<Vec<u32>>,
}

#[derive(Clone, Copy)]
pub struct Contact {
    pub n: V3,
    pub depth: f32,
    pub shape: usize,
}

impl Coll {
    /// Format: jumlah bentuk, lalu tiap bentuk [jumlah segitiga, 9 float per segitiga].
    pub fn load_shapes(&mut self, d: &[f32]) {
        let mut p = 1;
        for _ in 0..d[0] as usize {
            let n = d[p] as usize;
            p += 1;
            let tris = d[p..p + n * 9]
                .chunks_exact(9)
                .map(|c| [v3(c[0], c[1], c[2]), v3(c[3], c[4], c[5]), v3(c[6], c[7], c[8])])
                .collect();
            p += n * 9;
            self.shapes.push(Shape::build(tris));
        }
        self.grid = vec![vec![]; GN * GN];
    }
    pub fn add(&mut self, shape: usize, p: V3, yaw: f32, s: f32) -> usize {
        let (sin, cos) = yaw.sin_cos();
        let id = self.inst.len();
        let (l, h) = self.shapes[shape].bounds();
        let (mut lo, mut hi) = (v3(1e9, 1e9, 1e9), v3(-1e9, -1e9, -1e9));
        for k in 0..8 {
            let c = v3(if k & 1 == 0 { l.x } else { h.x }, if k & 2 == 0 { l.y } else { h.y }, if k & 4 == 0 { l.z } else { h.z });
            let q = (c * s).rot_y(sin, cos) + p;
            lo = lo.min(q);
            hi = hi.max(q);
        }
        self.inst.push(CInst { shape, p, s, sin, cos, lo, hi, on: true });
        if !self.shapes[shape].nodes.is_empty() {
            let c = |v: f32| ((v + HALF) / GC).clamp(0.0, GN as f32 - 1.0) as usize;
            for j in c(lo.z)..=c(hi.z) {
                for i in c(lo.x)..=c(hi.x) {
                    self.grid[j * GN + i].push(id as u32);
                }
            }
        }
        id
    }
    /// Pindahkan instans dinamis (perahu yang sedang parkir, pintu, dst).
    pub fn set_on(&mut self, id: usize, on: bool) {
        self.inst[id].on = on;
    }

    fn cells(&self, lo: V3, hi: V3, mut f: impl FnMut(&CInst)) {
        if self.grid.is_empty() {
            return;
        }
        let c = |v: f32| ((v + HALF) / GC).clamp(0.0, GN as f32 - 1.0) as usize;
        let (i0, i1, j0, j1) = (c(lo.x), c(hi.x), c(lo.z), c(hi.z));
        for j in j0..=j1 {
            for i in i0..=i1 {
                for &id in &self.grid[j * GN + i] {
                    let k = &self.inst[id as usize];
                    if !k.on || k.lo.x > hi.x || k.hi.x < lo.x || k.lo.y > hi.y || k.hi.y < lo.y || k.lo.z > hi.z || k.hi.z < lo.z {
                        continue;
                    }
                    // Hindari pemrosesan ganda untuk instans yang menempati banyak petak.
                    if (i > i0 && c(k.lo.x) < i) || (j > j0 && c(k.lo.z) < j) {
                        continue;
                    }
                    f(k);
                }
            }
        }
    }

    /// Kontak terdalam antara bola dan seluruh mesh.
    pub fn sphere(&self, c: V3, r: f32) -> Option<Contact> {
        let e = v3(r, r, r);
        let mut best: Option<Contact> = None;
        self.cells(c - e, c + e, |k| {
            let lc = k.to_local(c);
            let lr = r / k.s;
            let le = v3(lr, lr, lr);
            self.shapes[k.shape].query(lc - le, lc + le, |t| {
                let q = closest(lc, t);
                let d = lc - q;
                let l2 = d.len2();
                if l2 < lr * lr {
                    let l = l2.sqrt();
                    let depth = (lr - l) * k.s;
                    if best.is_none_or(|b| depth > b.depth) {
                        let n = if l > 1e-5 { d * (1.0 / l) } else { (t[1] - t[0]).cross(t[2] - t[0]).norm() };
                        best = Some(Contact { n: k.dir_world(n), depth, shape: k.shape });
                    }
                }
            });
        });
        best
    }

    /// Sinar dunia; kembalikan (jarak, normal, bentuk).
    pub fn ray(&self, o: V3, d: V3, max: f32) -> Option<(f32, V3, usize)> {
        let e = o + d * max;
        let mut best: Option<(f32, V3, usize)> = None;
        self.cells(o.min(e), o.max(e), |k| {
            let lim = best.map_or(max, |b| b.0);
            if let Some((t, n)) = self.shapes[k.shape].ray(k.to_local(o), k.dir_local(d), lim / k.s) {
                let t = t * k.s;
                if t < lim {
                    best = Some((t, k.dir_world(n), k.shape));
                }
            }
        });
        best
    }
}

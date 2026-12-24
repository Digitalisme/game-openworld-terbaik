mod layout;
mod light;
mod map;
mod terrain;
mod util;

use nusa_core::codec::encode_map;
use nusa_core::math::*;
use util::*;

/// Berkas dunia: magic, jumlah bagian, lalu [w, h, kanal, panjang, data].
struct Pack {
    out: Vec<u8>,
    n: u32,
}
impl Pack {
    fn add(&mut self, w: usize, h: usize, planes: &[Vec<i32>], name: &str) {
        let mut body = vec![];
        for p in planes {
            let e = encode_map(p, w, h);
            body.extend_from_slice(&(e.len() as u32).to_le_bytes());
            body.extend_from_slice(&e);
        }
        println!("  {name}: {} KB", body.len() / 1024);
        for v in [w as u32, h as u32, planes.len() as u32, body.len() as u32] {
            self.out.extend_from_slice(&v.to_le_bytes());
        }
        self.out.extend_from_slice(&body);
        self.n += 1;
    }
}

fn main() {
    let out = std::env::args().nth(1).unwrap_or("web/public/world".into());
    std::fs::create_dir_all(&out).unwrap();
    let t = terrain::build(&layout::flats(), &layout::roads());
    let (lo, hi) = t.h.iter().fold((1e9f32, -1e9f32), |a, &v| (a.0.min(v), a.1.max(v)));
    println!("tinggi {lo:.1}..{hi:.1}");
    layout::build(&t).save(&format!("{out}/layout.json"));
    let l = light::bake(&t);
    map::draw(&t, &l, &format!("{out}/map.ppm"));

    let half = |a: &[f32], i: usize, j: usize| {
        let k = j * 2 * N + i * 2;
        0.25 * (a[k] + a[k + 1] + a[k + N] + a[k + N + 1])
    };
    let plane = |f: &(dyn Fn(usize, usize) -> f32 + Sync), bits: i32| {
        let mut p = vec![0i32; M * M];
        par_rows(&mut p, M, |j, row| {
            for (i, v) in row.iter_mut().enumerate() {
                *v = (clamp01(f(i, j)) * bits as f32).round() as i32;
            }
        });
        p
    };
    let mut pk = Pack { out: b"NUSA0001".to_vec(), n: 0 };
    pk.out.extend_from_slice(&4u32.to_le_bytes());
    let q: Vec<i32> = t.h.iter().map(|&v| ((v.clamp(-60.0, 560.0) + 60.0) * 100.0).round() as i32).collect();
    pk.add(N, N, &[q], "ketinggian");
    let reg: Vec<Vec<i32>> = (0..4).map(|c| plane(&|i, j| terrain::regions(mpos(i), mpos(j))[c], 63)).collect();
    pk.add(M, M, &reg, "wilayah");
    let sand = |i: usize, j: usize| {
        let h = l.low[j * M + i];
        let c = half(&t.coast, i, j);
        let (x, z) = (mpos(i), mpos(j));
        let n = nusa_core::noise::fbm(x / 24.0, z / 24.0, 3, 301) * 1.3;
        let beach = sstep(3.4, 2.0, h + n) * sstep(70.0, 34.0, c);
        let bank = sstep(terrain::river_width(20.0) + 7.0, 5.0, half(&t.river_d, i, j)) * 0.75;
        beach.max(bank).max(sstep(0.4, -0.4, h))
    };
    pk.add(
        M,
        M,
        &[plane(&sand, 63), plane(&|i, j| half(&t.path, i, j), 63), plane(&|i, j| half(&t.plaza, i, j), 63), plane(&|i, j| half(&t.paddy, i, j), 63)],
        "permukaan",
    );
    pk.add(
        M,
        M,
        &[plane(&|i, j| l.rise[j * M + i], 127), plane(&|i, j| l.set[j * M + i], 127), plane(&|i, j| l.ao[j * M + i], 127), plane(&|i, j| half(&t.paddy_kind, i, j), 2)],
        "cahaya",
    );
    assert_eq!(pk.n, 4);
    println!("world.bin {} KB", pk.out.len() / 1024);
    std::fs::write(format!("{out}/world.bin"), &pk.out).unwrap();
}

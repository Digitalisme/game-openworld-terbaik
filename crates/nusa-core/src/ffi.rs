//! Antarmuka WebAssembly. Data besar dibaca langsung dari memori linear.
use crate::entity::*;
use crate::game::*;
use crate::math::*;
use crate::player::*;
use crate::veg::Veg;
use crate::world::World;
use std::cell::UnsafeCell;

struct Cell<T>(UnsafeCell<T>);
// WASM di sini berjalan pada satu utas.
unsafe impl<T> Sync for Cell<T> {}
static GAME: Cell<Option<Box<Game>>> = Cell(UnsafeCell::new(None));
static SND: Cell<Vec<f32>> = Cell(UnsafeCell::new(vec![]));

fn g() -> &'static mut Game {
    unsafe { (*GAME.0.get()).as_mut().unwrap() }
}
unsafe fn floats<'a>(p: *const f32, n: usize) -> &'a [f32] {
    std::slice::from_raw_parts(p, n)
}

#[no_mangle]
pub extern "C" fn alloc(n: usize) -> *mut u8 {
    let mut v = Vec::<u64>::with_capacity(n.div_ceil(8));
    let p = v.as_mut_ptr() as *mut u8;
    std::mem::forget(v);
    p
}
/// # Safety
/// `p` harus berasal dari `alloc(n)`.
#[no_mangle]
pub unsafe extern "C" fn dealloc(p: *mut u8, n: usize) {
    drop(Vec::<u64>::from_raw_parts(p as *mut u64, 0, n.div_ceil(8)));
}
/// # Safety
/// `p` menunjuk `n` byte berkas dunia.
#[no_mangle]
pub unsafe extern "C" fn load_world(p: *const u8, n: usize) -> u32 {
    match World::load(std::slice::from_raw_parts(p, n)) {
        Some(w) => {
            *GAME.0.get() = Some(Box::new(Game::new(w)));
            1
        }
        None => 0,
    }
}
/// # Safety
/// Pointer menunjuk larik float dengan panjang yang diberikan.
#[no_mangle]
pub unsafe extern "C" fn set_water(lake: *const f32, river: *const f32, n: usize) {
    g().env.w.set_water(floats(lake, 4), floats(river, n));
}
#[no_mangle]
pub extern "C" fn set_lava(x: f32, z: f32, r: f32, y: f32) {
    g().lava = [x, z, r, y];
}
/// # Safety
/// `p` menunjuk `n` float berisi [x, z, r].
#[no_mangle]
pub unsafe extern "C" fn build_veg(p: *const f32, n: usize) -> u32 {
    let s = g();
    s.env.veg = Veg::build(&s.env.w, floats(p, n));
    s.env.veg.list.len() as u32
}
/// # Safety
/// `p` menunjuk data bentuk tabrakan.
#[no_mangle]
pub unsafe extern "C" fn load_shapes(p: *const f32, n: usize) {
    g().env.col.load_shapes(floats(p, n));
}
#[no_mangle]
pub extern "C" fn add_collider(shape: usize, x: f32, y: f32, z: f32, yaw: f32, s: f32) -> usize {
    g().env.col.add(shape, v3(x, y, z), yaw, s)
}
#[no_mangle]
pub extern "C" fn set_collider(id: usize, on: u32) {
    g().env.col.set_on(id, on != 0);
}

// Pointer ke data statis.
#[no_mangle]
pub extern "C" fn ptr_height() -> *const f32 {
    g().env.w.h.as_ptr()
}
#[no_mangle]
pub extern "C" fn ptr_normal() -> *const u8 {
    g().env.w.nrm.as_ptr()
}
#[no_mangle]
pub extern "C" fn ptr_map(k: u32) -> *const u8 {
    let w = &g().env.w;
    [&w.reg, &w.surf, &w.light][k as usize].as_ptr()
}
#[no_mangle]
pub extern "C" fn height(x: f32, z: f32) -> f32 {
    g().env.w.height(x, z)
}
#[no_mangle]
pub extern "C" fn water(x: f32, z: f32) -> f32 {
    g().env.water(x, z)
}
#[no_mangle]
pub extern "C" fn floor_y(x: f32, y: f32, z: f32) -> f32 {
    g().env.floor(v3(x, y, z), 1.5, 60.0).map_or(y, |f| f.0)
}
#[no_mangle]
pub extern "C" fn normal_y(x: f32, z: f32) -> f32 {
    g().env.w.normal(x, z).y
}
/// 0 rumput, 1 pasir, 2 batu, 3 tanah, 4 abu, 5 sawah.
#[no_mangle]
pub extern "C" fn ground_kind(x: f32, z: f32) -> u32 {
    let w = &g().env.w;
    let s = w.surface(x, z);
    let r = w.region(x, z);
    if s[2] > 0.5 || w.normal(x, z).y < 0.75 {
        2
    } else if s[3] > 0.5 {
        5
    } else if s[1] > 0.4 {
        3
    } else if s[0] > 0.45 {
        1
    } else if r[2] > 0.5 {
        4
    } else {
        0
    }
}
/// 0 hutan, 1 sabana, 2 abu, 3 dataran tinggi.
#[no_mangle]
pub extern "C" fn region(k: usize, x: f32, z: f32) -> f32 {
    g().env.w.region(x, z)[k]
}

// LOD medan dan tumbuhan.
/// # Safety
/// `planes` menunjuk 24 float.
#[no_mangle]
pub unsafe extern "C" fn select_terrain(x: f32, y: f32, z: f32, planes: *const f32, grid: usize, r0: f32, min_h: f32) -> usize {
    g().env.w.select(v3(x, y, z), floats(planes, 24), grid, r0, min_h).len() / 4
}
#[no_mangle]
pub extern "C" fn ptr_terrain() -> *const f32 {
    g().env.w.lods.as_ptr()
}
/// # Safety
/// `planes` menunjuk 24 float.
#[no_mangle]
pub unsafe extern "C" fn select_veg(x: f32, y: f32, z: f32, planes: *const f32, dist: f32, detail: f32) -> usize {
    let v = &mut g().env.veg;
    v.select(v3(x, y, z), floats(planes, 24), dist, detail);
    v.out.len() / 6
}
#[no_mangle]
pub extern "C" fn ptr_veg() -> *const f32 {
    g().env.veg.out.as_ptr()
}
#[no_mangle]
pub extern "C" fn ptr_veg_ranges() -> *const u32 {
    g().env.veg.ranges.as_ptr()
}

// Simulasi.
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn input(mx: f32, mz: f32, sx: f32, sy: f32, cam_yaw: f32, cam_pitch: f32, btn: u32, lock: f32, tx: f32, tz: f32) {
    let s = g();
    // Tombol tekan ditumpuk supaya tidak hilang saat frame lebih cepat dari 60 Hz.
    let keep = s.input.btn & !(B_JUMP_HELD | B_SPRINT | B_HEAVY | B_DIVE);
    s.input = Input { mx, mz, sx, sy, cam_yaw, cam_pitch, btn: btn | keep, lock, tx, tz, skill: 0.0 };
}
#[no_mangle]
pub extern "C" fn step(dt: f32) -> u32 {
    g().step(dt)
}
#[no_mangle]
pub extern "C" fn ptr_player() -> *const f32 {
    g().pl_out.as_ptr()
}
#[no_mangle]
pub extern "C" fn ptr_events() -> *const f32 {
    g().ev.as_ptr() as *const f32
}
#[no_mangle]
pub extern "C" fn num_events() -> usize {
    g().ev.len()
}
#[no_mangle]
pub extern "C" fn ptr_ents() -> *const f32 {
    g().ent_out.as_ptr()
}
#[no_mangle]
pub extern "C" fn num_ents() -> usize {
    g().ent_out.len() / ENT_F
}
#[no_mangle]
pub extern "C" fn ptr_shots() -> *const f32 {
    g().shot_out.as_ptr()
}
#[no_mangle]
pub extern "C" fn num_shots() -> usize {
    g().shot_out.len() / SHOT_F
}
#[no_mangle]
pub extern "C" fn set_env(sea: f32) {
    g().env.sea = sea;
}
#[no_mangle]
pub extern "C" fn freeze(on: u32) {
    g().frozen = on != 0;
}
#[no_mangle]
pub extern "C" fn add_draft(x: f32, y: f32, z: f32, r: f32, h: f32, life: f32) {
    g().env.drafts.push((v3(x, y, z), r, h, life));
}
#[no_mangle]
pub extern "C" fn cast(k: u32) {
    g().cast(k);
}
#[no_mangle]
pub extern "C" fn teleport(x: f32, y: f32, z: f32, yaw: f32) {
    let s = g();
    s.pl.p = v3(x, y, z);
    s.prev = s.pl.p;
    s.pl.safe = s.pl.p;
    s.pl.v = V3::ZERO;
    s.pl.yaw = yaw;
    s.prev_yaw = yaw;
    s.pl.mount = -1;
    s.pl.plunge = false;
    s.pl.set(St::Air);
    s.pl.air_y = y;
}
/// Atur statistik pemain; nilai negatif berarti tidak diubah.
#[no_mangle]
pub extern "C" fn set_stats(hp: f32, hp_max: f32, sta_max: f32, power: f32, defense: f32, glide: f32) {
    let p = &mut g().pl;
    if hp_max >= 0.0 {
        p.hp_max = hp_max;
    }
    if hp >= 0.0 {
        p.hp = hp.min(p.hp_max);
    }
    if sta_max >= 0.0 {
        p.sta_max = sta_max;
        p.sta = p.sta.max(sta_max * 0.5);
    }
    if power >= 0.0 {
        p.power = power;
    }
    if defense >= 0.0 {
        p.defense = defense;
    }
    if glide >= 0.0 {
        p.can_glide = glide > 0.5;
    }
}
#[no_mangle]
pub extern "C" fn refill() {
    let p = &mut g().pl;
    p.sta = p.sta_max;
    p.tired = false;
}
#[no_mangle]
pub extern "C" fn revive() {
    let p = &mut g().pl;
    p.hp = p.hp_max;
    p.sta = p.sta_max;
    p.tired = false;
    p.inv = 2.5;
    p.v = V3::ZERO;
    p.mount = -1;
    p.set(St::Ground);
    p.play(anim::IDLE);
}
#[no_mangle]
pub extern "C" fn sit(on: u32) {
    let p = &mut g().pl;
    p.set(if on != 0 { St::Sit } else { St::Ground });
}

#[no_mangle]
pub extern "C" fn spawn(k: u32, x: f32, y: f32, z: f32, yaw: f32, group: i32, level: f32) -> u32 {
    g().sw.spawn(k as u8, v3(x, y, z), yaw, group, level)
}
#[no_mangle]
pub extern "C" fn despawn(id: u32) {
    let s = g();
    if s.pl.mount == id as i32 {
        s.pl.mount = -1;
        s.pl.set(St::Air);
    }
    s.sw.remove(id);
}
#[no_mangle]
pub extern "C" fn set_roam(id: u32, r: f32) {
    if let Some(e) = g().sw.get(id) {
        e.home_r = r;
    }
}
#[no_mangle]
pub extern "C" fn move_ent(id: u32, x: f32, y: f32, z: f32, yaw: f32) {
    if let Some(e) = g().sw.get(id) {
        e.p = v3(x, y, z);
        e.home = e.p;
        e.yaw = yaw;
        e.v = V3::ZERO;
    }
}
/// Posisi entitas walau sedang jauh dari pemain. Hasil di `ptr_ray`.
#[no_mangle]
pub extern "C" fn locate(id: u32) -> u32 {
    let s = g();
    match s.sw.list.iter().find(|e| e.id == id) {
        Some(e) => {
            s.ray_out[..4].copy_from_slice(&[e.p.x, e.p.y, e.p.z, e.yaw]);
            1
        }
        None => 0,
    }
}
#[no_mangle]
pub extern "C" fn mount(id: u32) -> u32 {
    let s = g();
    let Some(e) = s.sw.list.iter_mut().find(|e| e.id == id) else { return 0 };
    s.pl.mount = id as i32;
    s.pl.v = V3::ZERO;
    s.pl.plunge = false;
    s.pl.set(match e.kind {
        kind::PERAHU => St::Sail,
        kind::GARUDA => St::Fly,
        _ => St::Ride,
    });
    if e.kind == kind::GARUDA {
        e.p.y += 2.0;
        e.pitch = 0.5;
        e.sp = 16.0;
    }
    e.v = V3::ZERO;
    e.t = 0.0;
    1
}
#[no_mangle]
pub extern "C" fn unmount() {
    let s = g();
    let id = s.pl.mount;
    if let Some(e) = s.sw.list.iter_mut().find(|e| e.id as i32 == id) {
        dismount(e, &mut s.pl);
    }
}
/// Panggil tunggangan mendekat; dipindah ke dekat pemain bila terlalu jauh.
#[no_mangle]
pub extern "C" fn call_mount(id: u32, bx: f32, bz: f32) {
    let s = g();
    let p = s.pl.p;
    let env = &s.env;
    if let Some(e) = s.sw.list.iter_mut().find(|e| e.id == id) {
        if (e.p - p).len() > 42.0 {
            for k in 0..24 {
                let a = k as f32 * 0.5 * if k % 2 == 0 { 1.0 } else { -1.0 };
                let d = v3(bx, 0.0, bz).norm().rot_y(a.sin(), a.cos());
                let q = p + d * 30.0;
                let y = env.w.height(q.x, q.z);
                if (y - p.y).abs() < 14.0 && y > env.w.water_level(q.x, q.z) && env.w.normal(q.x, q.z).y > 0.8 {
                    e.p = v3(q.x, y, q.z);
                    break;
                }
            }
        }
        e.alive = true;
        e.set(Es::Come);
    }
}

/// Sinar umum; 1 bila kena. Hasil di `ptr_ray`: jarak, normal, bentuk.
#[no_mangle]
pub extern "C" fn ray(ox: f32, oy: f32, oz: f32, dx: f32, dy: f32, dz: f32, max: f32) -> u32 {
    let s = g();
    match s.env.ray(v3(ox, oy, oz), v3(dx, dy, dz), max) {
        Some((t, n, k)) => {
            s.ray_out[..5].copy_from_slice(&[t, n.x, n.y, n.z, k as f32]);
            1
        }
        None => 0,
    }
}
#[no_mangle]
pub extern "C" fn ptr_ray() -> *const f32 {
    g().ray_out.as_ptr()
}

// Suara.
#[no_mangle]
pub extern "C" fn synth(id: u32, f: f32) -> usize {
    let s = crate::synth::render(id, f);
    unsafe {
        *SND.0.get() = s;
        (*SND.0.get()).len()
    }
}
#[no_mangle]
pub extern "C" fn ptr_synth() -> *const f32 {
    unsafe { (*SND.0.get()).as_ptr() }
}

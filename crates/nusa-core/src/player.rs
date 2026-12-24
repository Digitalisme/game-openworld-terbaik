//! Pengendali pemain: lari, lompat, panjat, terbang layang, renang, tempur.
use crate::math::*;
use crate::phys::*;

pub const B_JUMP: u32 = 1;
pub const B_JUMP_HELD: u32 = 2;
pub const B_SPRINT: u32 = 4;
pub const B_DODGE: u32 = 8;
pub const B_ATTACK: u32 = 16;
pub const B_HEAVY: u32 = 32;
pub const B_DROP: u32 = 64;
pub const B_DIVE: u32 = 128;

#[repr(u8)]
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum St {
    Ground,
    Air,
    Glide,
    Climb,
    Swim,
    Dodge,
    Attack,
    Hit,
    Dead,
    Mantle,
    Ride,
    Sail,
    Fly,
    Cast,
    Sit,
}

/// Kode klip animasi, dibaca TypeScript.
pub mod anim {
    pub const IDLE: u8 = 0;
    pub const WALK: u8 = 1;
    pub const RUN: u8 = 2;
    pub const SPRINT: u8 = 3;
    pub const JUMP: u8 = 4;
    pub const FALL: u8 = 5;
    pub const LAND: u8 = 6;
    pub const GLIDE: u8 = 7;
    pub const CLIMB: u8 = 8;
    pub const SWIM: u8 = 9;
    pub const TREAD: u8 = 10;
    pub const ROLL: u8 = 11;
    pub const ATK1: u8 = 12;
    pub const ATK2: u8 = 13;
    pub const ATK3: u8 = 14;
    pub const SPIN: u8 = 15;
    pub const PLUNGE: u8 = 16;
    pub const HIT: u8 = 17;
    pub const DEAD: u8 = 18;
    pub const MANTLE: u8 = 19;
    pub const RIDE: u8 = 20;
    pub const SAIL: u8 = 21;
    pub const CAST: u8 = 22;
    pub const SIT: u8 = 23;
}

/// Kejadian yang dikirim ke TypeScript untuk suara, partikel, dan getar.
pub mod ev {
    pub const STEP: u8 = 1;
    pub const JUMP: u8 = 2;
    pub const LAND: u8 = 3;
    pub const GLIDE_ON: u8 = 4;
    pub const GLIDE_OFF: u8 = 5;
    pub const SPLASH: u8 = 6;
    pub const DODGE: u8 = 7;
    pub const SWING: u8 = 8;
    pub const HIT_ENEMY: u8 = 9;
    pub const HURT: u8 = 10;
    pub const DIED: u8 = 11;
    pub const CLIMB: u8 = 12;
    pub const SLAM: u8 = 13;
    pub const ENEMY_DIED: u8 = 14;
    pub const ENEMY_ALERT: u8 = 15;
    pub const SHOOT: u8 = 16;
    pub const FIRE_HIT: u8 = 17;
    pub const PERFECT: u8 = 18;
    pub const TIRED: u8 = 19;
    pub const HOOF: u8 = 20;
    pub const DROWN: u8 = 21;
    pub const WINDUP: u8 = 22;
    pub const QUAKE: u8 = 23;
    pub const BOSS_PHASE: u8 = 24;
    pub const ANIMAL: u8 = 25;
    pub const CAST: u8 = 26;
    pub const BLOCK: u8 = 27;
}

#[derive(Clone, Copy, Default)]
pub struct Input {
    /// Arah gerak di dunia, panjang 0..1.
    pub mx: f32,
    pub mz: f32,
    /// Stik mentah untuk memanjat dan terbang.
    pub sx: f32,
    pub sy: f32,
    pub cam_yaw: f32,
    pub cam_pitch: f32,
    pub btn: u32,
    /// 1 bila sedang mengunci target di (tx, tz).
    pub lock: f32,
    pub tx: f32,
    pub tz: f32,
    pub skill: f32,
}

pub struct Player {
    pub p: V3,
    pub v: V3,
    pub yaw: f32,
    pub st: St,
    pub t: f32,
    pub anim: u8,
    pub anim_t: f32,
    pub hp: f32,
    pub hp_max: f32,
    pub sta: f32,
    pub sta_max: f32,
    pub tired: bool,
    pub regen_wait: f32,
    pub coyote: f32,
    pub buffer: f32,
    pub ground_n: V3,
    pub wall_n: V3,
    pub wall_push: f32,
    pub on: i32,
    pub inv: f32,
    pub combo: u8,
    pub queued: bool,
    pub hit_done: bool,
    pub charge: f32,
    pub stride: f32,
    pub bank: f32,
    pub pitch: f32,
    pub safe: V3,
    pub safe_t: f32,
    pub air_y: f32,
    pub mantle: (V3, V3),
    pub can_glide: bool,
    pub power: f32,
    pub defense: f32,
    pub wet: f32,
    pub mount: i32,
    pub plunge: bool,
    pub glide_speed: f32,
    pub no_drown: f32,
    pub depth: f32,
    /// Permintaan membuka layangan yang ditahan sebentar.
    pub want_kite: f32,
}

pub struct Ctx<'a> {
    pub env: &'a Env,
    pub ev: &'a mut Vec<[f32; 6]>,
}
impl Ctx<'_> {
    pub fn emit(&mut self, code: u8, p: V3, a: f32, b: f32) {
        if self.ev.len() < 128 {
            self.ev.push([code as f32, p.x, p.y, p.z, a, b]);
        }
    }
}

pub const R: f32 = 0.32;
pub const H: f32 = 1.62;
const GRAV: f32 = 25.0;

impl Player {
    pub fn new(p: V3) -> Player {
        Player {
            p,
            v: V3::ZERO,
            yaw: 0.0,
            st: St::Ground,
            t: 0.0,
            anim: 0,
            anim_t: 0.0,
            hp: 100.0,
            hp_max: 100.0,
            sta: 100.0,
            sta_max: 100.0,
            tired: false,
            regen_wait: 0.0,
            coyote: 0.0,
            buffer: 0.0,
            ground_n: V3::UP,
            wall_n: V3::ZERO,
            wall_push: 0.0,
            on: -1,
            inv: 0.0,
            combo: 0,
            queued: false,
            hit_done: false,
            charge: 0.0,
            stride: 0.0,
            bank: 0.0,
            pitch: 0.0,
            safe: p,
            safe_t: 0.0,
            air_y: p.y,
            mantle: (p, p),
            can_glide: false,
            power: 1.0,
            defense: 1.0,
            wet: 0.0,
            mount: -1,
            plunge: false,
            glide_speed: 0.0,
            no_drown: 0.0,
            depth: 0.0,
            want_kite: 0.0,
        }
    }

    pub fn set(&mut self, st: St) {
        self.st = st;
        self.t = 0.0;
    }
    pub fn play(&mut self, a: u8) {
        if self.anim != a {
            self.anim = a;
            self.anim_t = 0.0;
        }
    }
    fn replay(&mut self, a: u8) {
        self.anim = a;
        self.anim_t = 0.0;
    }
    /// Pakai stamina; menguras sampai nol membuat pemain kelelahan.
    fn spend(&mut self, c: &mut Ctx, a: f32) {
        self.sta -= a;
        self.regen_wait = 0.7;
        if self.sta <= 0.0 {
            self.sta = 0.0;
            if !self.tired {
                self.tired = true;
                c.emit(ev::TIRED, self.p, 0.0, 0.0);
            }
        }
    }

    /// Terima serangan. Kembalikan true bila benar-benar kena.
    pub fn damage(&mut self, c: &mut Ctx, from: V3, dmg: f32, push: f32) -> bool {
        if self.st == St::Dead || self.st == St::Sit {
            return false;
        }
        if self.inv > 0.0 {
            if self.st == St::Dodge && self.t < 0.24 {
                c.emit(ev::PERFECT, self.p, 0.0, 0.0);
                self.sta = (self.sta + 20.0).min(self.sta_max);
            }
            return false;
        }
        self.hp -= dmg * self.defense;
        self.inv = 0.9;
        self.charge = 0.0;
        let d = (self.p - from).flat().norm();
        c.emit(ev::HURT, self.p, dmg, 0.0);
        if self.hp <= 0.0 {
            self.hp = 0.0;
            self.set(St::Dead);
            self.replay(anim::DEAD);
            self.v = d * 3.0;
            self.mount = -1;
            c.emit(ev::DIED, self.p, 0.0, 0.0);
            return true;
        }
        if matches!(self.st, St::Ride | St::Sail | St::Fly) {
            return true;
        }
        self.v = d * push + V3::UP * (push * 0.32);
        self.yaw = dir_yaw(-d);
        self.set(St::Hit);
        self.replay(anim::HIT);
        true
    }

    pub fn tick(&mut self, c: &mut Ctx, i: &Input, dt: f32) {
        self.t += dt;
        self.anim_t += dt;
        self.inv = (self.inv - dt).max(0.0);
        self.buffer = (self.buffer - dt).max(0.0);
        self.coyote = (self.coyote - dt).max(0.0);
        self.regen_wait = (self.regen_wait - dt).max(0.0);
        self.no_drown = (self.no_drown - dt).max(0.0);
        self.wet = (self.wet - dt * 0.05).max(0.0);
        if i.btn & B_JUMP != 0 {
            self.buffer = 0.14;
        }
        let wy = c.env.water(self.p.x, self.p.z);
        let gy = c.env.w.height(self.p.x, self.p.z);
        self.depth = wy - self.p.y;
        let mv = v3(i.mx, 0.0, i.mz);
        let mag = mv.hlen().min(1.0);

        // Pemulihan stamina.
        let resting = matches!(self.st, St::Ground | St::Attack | St::Ride | St::Sail | St::Fly | St::Sit | St::Cast);
        if resting && self.regen_wait <= 0.0 {
            self.sta = (self.sta + 34.0 * dt).min(self.sta_max);
            if self.tired && self.sta > self.sta_max * 0.35 {
                self.tired = false;
            }
        }

        // Masuk air dari keadaan mana pun yang wajar.
        if self.depth > 1.12 && wy - gy > 1.12 && matches!(self.st, St::Ground | St::Air | St::Glide | St::Dodge | St::Attack | St::Hit | St::Climb) {
            if self.v.y < -4.0 || self.st != St::Ground {
                c.emit(ev::SPLASH, v3(self.p.x, wy, self.p.z), (-self.v.y).max(2.0), 0.0);
            }
            if self.st == St::Glide {
                c.emit(ev::GLIDE_OFF, self.p, 0.0, 0.0);
            }
            self.plunge = false;
            self.v.y *= 0.3;
            self.set(St::Swim);
        }

        match self.st {
            St::Ground => self.ground(c, i, mv, mag, dt),
            St::Air => self.air(c, i, mv, mag, dt),
            St::Glide => self.glide(c, i, mv, mag, dt),
            St::Climb => self.climb(c, i, dt),
            St::Mantle => {
                let k = (self.t / 0.34).min(1.0);
                let (a, b) = self.mantle;
                let up = sstep(0.0, 0.65, k);
                let fw = sstep(0.35, 1.0, k);
                self.p = v3(lerp(a.x, b.x, fw), lerp(a.y, b.y, up), lerp(a.z, b.z, fw));
                self.v = V3::ZERO;
                self.play(anim::MANTLE);
                if k >= 1.0 {
                    self.set(St::Ground);
                }
            }
            St::Swim => self.swim(c, i, mv, mag, wy, dt),
            St::Dodge => {
                let k = (self.t / 0.52).min(1.0);
                let sp = lerp(10.6, 4.2, k * k);
                let d = yaw_dir(self.yaw);
                self.v.x = d.x * sp;
                self.v.z = d.z * sp;
                self.v.y -= GRAV * dt;
                let h = self.slide(c, dt, true);
                if k >= 1.0 {
                    self.set(if h.ground { St::Ground } else { St::Air });
                }
            }
            St::Attack => self.attack(c, i, mv, mag, dt),
            St::Cast => {
                self.v.x = damp(self.v.x, 0.0, 12.0, dt);
                self.v.z = damp(self.v.z, 0.0, 12.0, dt);
                self.v.y -= GRAV * dt;
                self.slide(c, dt, true);
                if self.t > 0.55 {
                    self.set(St::Ground);
                }
            }
            St::Hit => {
                self.v.x = damp(self.v.x, 0.0, 3.5, dt);
                self.v.z = damp(self.v.z, 0.0, 3.5, dt);
                self.v.y -= GRAV * dt;
                let h = self.slide(c, dt, false);
                if self.t > 0.42 {
                    self.set(if h.ground { St::Ground } else { St::Air });
                }
            }
            St::Dead => {
                self.v.x = damp(self.v.x, 0.0, 4.0, dt);
                self.v.z = damp(self.v.z, 0.0, 4.0, dt);
                self.v.y -= GRAV * dt;
                self.slide(c, dt, false);
                let wy = c.env.water(self.p.x, self.p.z);
                if self.p.y < wy - 0.6 {
                    self.p.y = damp(self.p.y, wy - 0.6, 3.0, dt);
                    self.v.y = 0.0;
                }
            }
            St::Sit => {
                self.v = V3::ZERO;
                self.play(anim::SIT);
            }
            St::Ride | St::Sail | St::Fly => {}
        }

        // Titik aman terakhir untuk kembali setelah tenggelam.
        self.safe_t += dt;
        if self.st == St::Ground && self.on < 0 && self.safe_t > 0.6 && gy > wy + 0.4 && self.ground_n.y > 0.85 {
            self.safe = self.p;
            self.safe_t = 0.0;
        }
        if self.p.y < gy - 0.5 && self.st != St::Mantle {
            self.p.y = gy;
        }
        let lim = crate::world::HALF - 60.0;
        self.p.x = self.p.x.clamp(-lim, lim);
        self.p.z = self.p.z.clamp(-lim, lim);
    }

    /// Integrasi posisi dengan substep, lalu selesaikan tabrakan.
    fn slide(&mut self, c: &mut Ctx, dt: f32, snap: bool) -> Hit {
        let was = matches!(self.st, St::Ground | St::Attack | St::Dodge | St::Cast) && self.coyote > 0.0 || self.st == St::Ground;
        let n = ((self.v.len() * dt / (R * 0.6)).ceil() as i32).clamp(1, 6);
        let sdt = dt / n as f32;
        let mut hit = Hit::default();
        for _ in 0..n {
            self.p += self.v * sdt;
            let h = c.env.solve(&mut self.p, &mut self.v, R, H, was);
            hit.ground |= h.ground;
            if h.ground {
                hit.ground_n = h.ground_n;
                hit.on = h.on;
            }
            if h.wall {
                hit.wall = true;
                hit.wall_n = h.wall_n;
            }
            hit.ceil |= h.ceil;
        }
        if snap && was && !hit.ground && self.v.y <= 0.0 {
            if let Some((y, n, on)) = c.env.floor(self.p, 0.3, 0.48) {
                if n.y > WALK_N - 0.06 {
                    self.p.y = y;
                    self.v.y = 0.0;
                    hit.ground = true;
                    hit.ground_n = n;
                    hit.on = on;
                }
            }
        }
        if hit.ground {
            self.ground_n = hit.ground_n;
            self.on = hit.on;
            self.coyote = 0.12;
            self.air_y = self.p.y;
        }
        if hit.wall {
            self.wall_n = hit.wall_n;
        }
        hit
    }

    fn face(&mut self, d: V3, rate: f32, dt: f32) {
        if d.hlen() > 0.05 {
            let want = dir_yaw(d);
            let diff = ang_diff(self.yaw, want);
            self.yaw += diff * (1.0 - (-rate * dt).exp());
        }
    }

    fn try_actions(&mut self, c: &mut Ctx, i: &Input, mv: V3, mag: f32) -> bool {
        if i.btn & B_DODGE != 0 && self.sta > 4.0 && !self.tired {
            if mag > 0.2 {
                self.yaw = dir_yaw(mv);
            }
            self.spend(c, 13.0);
            self.inv = 0.36;
            self.set(St::Dodge);
            self.replay(anim::ROLL);
            c.emit(ev::DODGE, self.p, 0.0, 0.0);
            return true;
        }
        if i.btn & B_ATTACK != 0 {
            self.begin_attack(c, i, mv, mag, 0);
            return true;
        }
        false
    }

    fn begin_attack(&mut self, c: &mut Ctx, i: &Input, mv: V3, mag: f32, k: u8) {
        self.set(St::Attack);
        self.combo = k;
        self.queued = false;
        self.hit_done = false;
        if i.lock > 0.5 {
            self.yaw = dir_yaw(v3(i.tx - self.p.x, 0.0, i.tz - self.p.z));
        } else if mag > 0.2 {
            self.yaw = dir_yaw(mv);
        }
        self.replay(match k {
            0 => anim::ATK1,
            1 => anim::ATK2,
            2 => anim::ATK3,
            _ => anim::SPIN,
        });
        let lunge = [4.6, 5.0, 6.6, 1.0][k as usize];
        let d = yaw_dir(self.yaw);
        self.v.x = d.x * lunge;
        self.v.z = d.z * lunge;
        c.emit(ev::SWING, self.p, k as f32, 0.0);
    }

    fn attack(&mut self, c: &mut Ctx, i: &Input, mv: V3, mag: f32, dt: f32) {
        let dur = [0.40, 0.40, 0.62, 0.66][self.combo as usize];
        self.v.x = damp(self.v.x, 0.0, 7.0, dt);
        self.v.z = damp(self.v.z, 0.0, 7.0, dt);
        self.v.y -= GRAV * dt;
        let h = self.slide(c, dt, true);
        if i.btn & B_ATTACK != 0 && self.t > 0.10 {
            self.queued = true;
        }
        if i.btn & B_DODGE != 0 && self.t > 0.14 && self.try_actions(c, i, mv, mag) {
            return;
        }
        if i.btn & B_HEAVY != 0 && self.combo < 3 {
            self.charge += dt;
        } else {
            self.charge = 0.0;
        }
        if self.t >= dur {
            if self.charge > 0.3 && self.sta > 10.0 && !self.tired {
                self.charge = 0.0;
                self.spend(c, 26.0);
                self.begin_attack(c, i, mv, mag, 3);
            } else if self.queued && self.combo < 2 {
                let n = self.combo + 1;
                self.begin_attack(c, i, mv, mag, n);
            } else if self.t > dur + 0.08 || mag > 0.3 || self.queued {
                let again = self.queued;
                self.set(if h.ground { St::Ground } else { St::Air });
                if again && h.ground {
                    self.begin_attack(c, i, mv, mag, 0);
                }
            }
        }
    }

    /// Jendela serang aktif: (radius, kosinus sudut, pengali luka, dorongan).
    pub fn strike(&mut self) -> Option<(f32, f32, f32, f32)> {
        if self.hit_done {
            return None;
        }
        if self.st == St::Attack {
            let at = [0.13, 0.12, 0.24, 0.20][self.combo as usize];
            if self.t >= at {
                self.hit_done = true;
                return Some([(2.5, 0.20, 10.0, 4.0), (2.5, 0.20, 11.0, 4.0), (2.9, 0.0, 19.0, 9.0), (3.6, -1.0, 24.0, 9.0)][self.combo as usize]);
            }
        }
        None
    }

    fn ground(&mut self, c: &mut Ctx, i: &Input, mv: V3, mag: f32, dt: f32) {
        if self.try_actions(c, i, mv, mag) {
            return;
        }
        let sprint = i.btn & B_SPRINT != 0 && mag > 0.5 && !self.tired;
        let wade = sstep(0.35, 1.1, self.depth);
        let mut target = if sprint { 8.8 } else if mag < 0.45 { 2.1 * (mag / 0.45) } else { lerp(3.0, 5.9, (mag - 0.45) / 0.55) };
        target *= 1.0 - 0.45 * wade;
        if self.tired {
            target = target.min(3.0);
        }
        let dir = mv.norm();
        // Kecepatan mengikuti lereng: menanjak lebih lambat.
        let up = -dir.dot(self.ground_n.flat());
        target *= 1.0 - (up.max(0.0) * 0.55).min(0.45) + ((-up).max(0.0) * 0.15);
        let want = dir * target;
        let rate = if mag > 0.05 { 11.0 } else { 14.0 };
        self.v.x = damp(self.v.x, want.x, rate, dt);
        self.v.z = damp(self.v.z, want.z, rate, dt);
        if i.lock > 0.5 && !sprint {
            self.face(v3(i.tx - self.p.x, 0.0, i.tz - self.p.z), 14.0, dt);
        } else {
            self.face(mv, 13.0, dt);
        }
        if sprint {
            self.spend(c, 11.0 * dt);
        }
        self.v.y -= GRAV * dt;
        let h = self.slide(c, dt, true);

        if self.buffer > 0.0 && (h.ground || self.coyote > 0.0) {
            self.jump(c, 9.3);
            return;
        }
        let steep = h.ground && h.on < 0 && h.ground_n.y < WALK_N;
        if (!h.ground && self.coyote <= 0.0) || steep {
            self.set(St::Air);
            self.play(anim::FALL);
            return;
        }
        // Dorongan ke dinding curam memulai panjatan.
        self.check_climb(c, mv, mag, h.wall, dt);

        let sp = self.v.hlen();
        self.stride += sp * dt;
        let len = if sp > 7.0 { 1.95 } else if sp > 3.4 { 1.45 } else { 0.78 };
        if self.stride > len {
            self.stride = 0.0;
            c.emit(ev::STEP, self.p, sp, self.on as f32);
        }
        if self.st != St::Ground {
            return;
        }
        if self.anim == anim::LAND && self.anim_t < 0.22 && sp < 3.0 {
            return;
        }
        self.play(if sp > 7.0 {
            anim::SPRINT
        } else if sp > 3.2 {
            anim::RUN
        } else if sp > 0.35 {
            anim::WALK
        } else {
            anim::IDLE
        });
    }

    pub fn jump(&mut self, c: &mut Ctx, vy: f32) {
        self.v.y = vy;
        self.buffer = 0.0;
        self.coyote = 0.0;
        self.set(St::Air);
        self.replay(anim::JUMP);
        self.p.y += 0.02;
        self.air_y = self.p.y;
        c.emit(ev::JUMP, self.p, vy, self.on as f32);
    }

    fn check_climb(&mut self, c: &mut Ctx, mv: V3, mag: f32, wall: bool, dt: f32) {
        let n = self.wall_n;
        if wall && mag > 0.5 && n.y < WALK_N && n.y > -0.3 && !self.tired && mv.norm().dot(-n.flat().norm()) > 0.55 {
            self.wall_push += dt;
            let need = if self.st == St::Air { 0.04 } else { 0.18 };
            if self.wall_push > need {
                // Pastikan dinding cukup tinggi untuk dipanjat.
                let o = self.p + V3::UP * 1.35;
                let f = -n.flat().norm();
                let side = V3::UP.cross(f) * 0.26;
                // Tiang dan batang tipis tidak dianggap dinding.
                let wide = [side, -side].iter().all(|s| c.env.ray(o + *s, f, 1.6).is_some_and(|h| h.1.y < WALK_N));
                match c.env.ray(o, f, 1.5) {
                    Some((_, hn, _)) if hn.y < WALK_N && !wide => self.wall_push = 0.0,
                    Some((_, hn, _)) if hn.y < WALK_N => {
                        self.wall_push = 0.0;
                        self.wall_n = hn;
                        self.v = V3::ZERO;
                        self.set(St::Climb);
                        self.play(anim::CLIMB);
                        c.emit(ev::CLIMB, self.p, 0.0, 0.0);
                    }
                    _ => {
                        // Rintangan rendah: langsung melangkahinya.
                        let probe = self.p - n.flat().norm() * 0.75 + V3::UP * 1.5;
                        if let Some((y, fnm, _)) = c.env.floor(probe, 0.0, 1.3) {
                            if fnm.y > WALK_N && y > self.p.y + 0.3 {
                                self.wall_push = 0.0;
                                self.mantle = (self.p, v3(probe.x, y, probe.z));
                                self.set(St::Mantle);
                                self.replay(anim::MANTLE);
                            }
                        }
                    }
                }
            }
        } else {
            self.wall_push = (self.wall_push - dt * 2.0).max(0.0);
        }
    }

    fn air(&mut self, c: &mut Ctx, i: &Input, mv: V3, mag: f32, dt: f32) {
        if self.plunge {
            self.v.x = damp(self.v.x, 0.0, 6.0, dt);
            self.v.z = damp(self.v.z, 0.0, 6.0, dt);
            self.v.y = if self.t < 0.16 { 1.5 } else { -30.0 };
            self.play(anim::PLUNGE);
            let from = self.air_y;
            let h = self.slide(c, dt, false);
            if h.ground {
                self.plunge = false;
                self.set(St::Attack);
                self.combo = 3;
                self.t = 0.25;
                self.hit_done = true;
                let drop = (from - self.p.y).clamp(0.0, 40.0);
                c.emit(ev::SLAM, self.p, drop, 0.0);
            }
            return;
        }
        let boost = if i.btn & B_SPRINT != 0 && !self.tired { 8.6 } else { 6.2 };
        let sp0 = self.v.hlen().max(boost);
        let want = mv * sp0;
        if mag > 0.05 {
            self.v.x = damp(self.v.x, want.x, 3.2, dt);
            self.v.z = damp(self.v.z, want.z, 3.2, dt);
            self.face(mv, 8.0, dt);
        }
        let g = if self.v.y > 0.0 && i.btn & B_JUMP_HELD == 0 { GRAV * 1.45 } else { GRAV };
        self.v.y = (self.v.y - g * dt).max(-46.0);
        self.air_y = self.air_y.max(self.p.y);
        let vy = self.v.y;
        let h = self.slide(c, dt, false);
        if self.v.y < -1.0 && self.anim_t > 0.25 {
            self.play(anim::FALL);
        }
        if h.ground {
            self.land(c, vy);
            return;
        }
        let above = self.p.y - c.env.floor(self.p, 0.2, 3.0).map_or(-1e9, |f| f.0);
        self.want_kite = if i.btn & B_JUMP != 0 && self.t > 0.09 { 0.45 } else { self.want_kite - dt };
        if self.want_kite > 0.0 {
            if self.can_glide && !self.tired && above > 1.15 {
                self.want_kite = 0.0;
                self.buffer = 0.0;
                self.set(St::Glide);
                self.play(anim::GLIDE);
                self.glide_speed = self.v.hlen().max(5.0);
                c.emit(ev::GLIDE_ON, self.p, 0.0, 0.0);
                return;
            }
        }
        if i.btn & B_ATTACK != 0 && above > 2.2 {
            self.plunge = true;
            self.air_y = self.p.y;
            self.set(St::Air);
            c.emit(ev::SWING, self.p, 4.0, 0.0);
            return;
        }
        self.check_climb(c, mv, mag, h.wall, dt);
        // Lereng terlalu curam: meluncur turun.
        if h.wall && self.st == St::Air && self.wall_n.y > 0.35 {
            let s = (self.wall_n * -self.wall_n.y + V3::UP) * -1.0;
            self.v += s.norm() * (9.0 * dt);
        }
    }

    fn land(&mut self, c: &mut Ctx, vy: f32) {
        self.want_kite = 0.0;
        let drop = -vy;
        c.emit(ev::LAND, self.p, drop, self.on as f32);
        self.set(St::Ground);
        if drop > 21.0 {
            let dmg = (drop - 21.0) * 4.4;
            self.hp -= dmg;
            c.emit(ev::HURT, self.p, dmg, 1.0);
            if self.hp <= 0.0 {
                self.hp = 0.0;
                self.set(St::Dead);
                self.replay(anim::DEAD);
                c.emit(ev::DIED, self.p, 0.0, 0.0);
                return;
            }
            self.v = V3::ZERO;
        }
        self.replay(anim::LAND);
    }

    fn glide(&mut self, c: &mut Ctx, i: &Input, mv: V3, mag: f32, dt: f32) {
        let up = c.env.updraft(self.p);
        let dive = i.btn & B_SPRINT != 0;
        let target = if dive { 17.5 } else { lerp(7.5, 12.2, mag) };
        self.glide_speed = damp(self.glide_speed, target, 1.1, dt);
        let before = self.yaw;
        if mag > 0.1 {
            let diff = ang_diff(self.yaw, dir_yaw(mv));
            self.yaw += diff.clamp(-1.0, 1.0) * 2.3 * dt;
        }
        let turn = ang_diff(before, self.yaw) / dt.max(1e-4);
        self.bank = damp(self.bank, (turn * 0.32).clamp(-0.65, 0.65), 5.0, dt);
        self.pitch = damp(self.pitch, if dive { 0.42 } else { 0.10 + 0.14 * mag }, 4.0, dt);
        let d = yaw_dir(self.yaw);
        self.v.x = d.x * self.glide_speed;
        self.v.z = d.z * self.glide_speed;
        let sink = if dive { -7.5 } else { lerp(-1.35, -1.95, mag) };
        let vy = lerp(sink, 11.5, up);
        self.v.y = damp(self.v.y, vy, if up > 0.05 { 2.4 } else { 3.4 }, dt);
        self.spend(c, if up > 0.1 { 0.4 } else { 3.3 } * dt);
        self.air_y = self.p.y;
        let fall = self.v.y;
        let h = self.slide(c, dt, false);
        self.play(anim::GLIDE);
        if h.ground {
            c.emit(ev::GLIDE_OFF, self.p, 0.0, 0.0);
            self.land(c, fall);
            // Pertahankan momentum saat mendarat berlari.
            self.v = d * self.glide_speed.min(8.0);
            return;
        }
        if (i.btn & (B_JUMP | B_DROP) != 0 && self.t > 0.2) || self.sta <= 0.0 {
            self.buffer = 0.0;
            self.set(St::Air);
            self.play(anim::FALL);
            c.emit(ev::GLIDE_OFF, self.p, 0.0, 0.0);
            return;
        }
        if i.btn & B_ATTACK != 0 {
            self.plunge = true;
            self.air_y = self.p.y;
            self.set(St::Air);
            c.emit(ev::GLIDE_OFF, self.p, 0.0, 0.0);
            c.emit(ev::SWING, self.p, 4.0, 0.0);
            return;
        }
        if h.wall {
            self.glide_speed = self.v.hlen();
            self.check_climb(c, if mag > 0.5 { mv } else { d }, 1.0, true, dt * 3.0);
            if self.st == St::Climb {
                c.emit(ev::GLIDE_OFF, self.p, 0.0, 0.0);
            }
        }
    }

    fn climb(&mut self, c: &mut Ctx, i: &Input, dt: f32) {
        let n = self.wall_n;
        let flat = n.flat().norm();
        self.yaw = turn_to(self.yaw, dir_yaw(-flat), 10.0 * dt);
        let right = V3::UP.cross(flat);
        let up = (V3::UP - n * n.y).norm();
        let leap = self.t < 0.34 && self.queued;
        if !leap {
            self.queued = false;
        }
        let sp = if leap { 7.6 } else { 2.5 };
        let (sx, sy) = if leap { (self.bank, self.pitch) } else { (i.sx, i.sy) };
        let m = (sx * sx + sy * sy).sqrt();
        let dir = right * sx + up * sy;
        self.v = dir * sp;
        if m > 0.1 && !leap {
            self.spend(c, 7.5 * dt * m.min(1.0));
            self.stride += m * dt;
            if self.stride > 0.42 {
                self.stride = 0.0;
                c.emit(ev::STEP, self.p, 1.0, self.on as f32);
            }
        }
        if i.btn & B_JUMP != 0 && !leap && self.t > 0.2 {
            self.buffer = 0.0;
            if m > 0.2 && sy > -0.3 {
                self.spend(c, 15.0);
                self.t = 0.0;
                self.queued = true;
                self.bank = sx / m;
                self.pitch = sy / m;
                c.emit(ev::JUMP, self.p, 5.0, self.on as f32);
            } else {
                // Lompat menjauh dari dinding.
                self.v = flat * 6.5 + V3::UP * 6.5;
                self.yaw = dir_yaw(flat);
                self.queued = false;
                self.set(St::Air);
                self.replay(anim::JUMP);
                c.emit(ev::JUMP, self.p, 6.0, self.on as f32);
            }
            return;
        }
        if i.btn & (B_DROP | B_DODGE) != 0 || self.sta <= 0.0 {
            self.queued = false;
            self.v = flat * 1.5;
            self.set(St::Air);
            self.play(anim::FALL);
            return;
        }
        let mut p = self.p + self.v * dt;
        // Tempel lagi ke permukaan lewat sinar dari dada.
        let chest = p + V3::UP * 0.85 + flat * 0.55;
        match c.env.ray(chest, -flat, 1.7) {
            Some((t, hn, on)) if hn.y < 0.80 => {
                let q = chest - flat * t;
                p = q + flat * 0.40 - V3::UP * 0.85;
                self.wall_n = (self.wall_n * 0.7 + hn * 0.3).norm();
                self.on = on;
                self.p = p;
                if sy < -0.2 {
                    if let Some((y, fnm, _)) = c.env.floor(self.p, 0.2, 0.12) {
                        if fnm.y > WALK_N {
                            self.p.y = y;
                            self.queued = false;
                            self.set(St::Ground);
                            return;
                        }
                    }
                }
            }
            _ => {
                // Puncak tercapai: cari pijakan di depan atas.
                for (ahead, h) in [(0.75, 2.0), (1.15, 2.2), (0.45, 1.9)] {
                    let probe = self.p - flat * ahead + V3::UP * h;
                    if let Some((y, fnm, _)) = c.env.floor(probe, 0.0, h + 0.4) {
                        if fnm.y > WALK_N - 0.08 && y > self.p.y - 0.3 {
                            self.mantle = (self.p, v3(probe.x, y, probe.z));
                            self.queued = false;
                            self.set(St::Mantle);
                            self.replay(anim::MANTLE);
                            return;
                        }
                    }
                }
                self.queued = false;
                self.set(St::Air);
                return;
            }
        }
        // Cek tepi atas supaya tidak perlu menahan stik terlalu lama.
        if sy > 0.2 {
            let head = self.p + V3::UP * 1.75 + flat * 0.3;
            if c.env.ray(head, -flat, 1.3).is_none_or(|r| r.1.y > 0.8) {
                let probe = self.p - flat * 0.85 + V3::UP * 2.1;
                if let Some((y, fnm, _)) = c.env.floor(probe, 0.0, 2.0) {
                    if fnm.y > WALK_N {
                        self.mantle = (self.p, v3(probe.x, y, probe.z));
                        self.queued = false;
                        self.set(St::Mantle);
                        self.replay(anim::MANTLE);
                        return;
                    }
                }
            }
        }
        self.air_y = self.p.y;
        self.play(anim::CLIMB);
    }

    fn swim(&mut self, c: &mut Ctx, i: &Input, mv: V3, mag: f32, wy: f32, dt: f32) {
        self.wet = 1.0;
        let fast = i.btn & B_SPRINT != 0 && !self.tired && mag > 0.3;
        let sp = if fast { 5.6 } else { 3.5 };
        let want = mv * sp;
        self.v.x = damp(self.v.x, want.x, 4.0, dt);
        self.v.z = damp(self.v.z, want.z, 4.0, dt);
        self.face(mv, 7.0, dt);
        let dive = i.btn & B_DIVE != 0;
        let float = if dive { (wy - 5.5).max(c.env.w.height(self.p.x, self.p.z) + 0.4) } else { wy - 1.18 };
        let rate = if dive { 1.1 } else { 5.0 };
        self.v.y = damp(self.v.y, ((float - self.p.y) * rate).clamp(-3.4, 4.2), 6.0, dt);
        if self.no_drown <= 0.0 {
            self.spend(c, if dive { 5.0 } else if fast { 9.0 } else { 1.7 + 1.8 * mag } * dt);
        }
        self.slide(c, dt, false);
        self.play(if mag > 0.15 || dive { anim::SWIM } else { anim::TREAD });
        self.stride += self.v.hlen() * dt;
        if self.stride > 2.4 {
            self.stride = 0.0;
            c.emit(ev::STEP, self.p, 2.0, -2.0);
        }
        let gy = c.env.w.height(self.p.x, self.p.z);
        if wy - gy < 1.02 && self.p.y >= gy - 0.05 {
            self.set(St::Ground);
            self.p.y = self.p.y.max(gy);
            return;
        }
        // Lompat keluar dari air, misalnya ke dermaga.
        if self.buffer > 0.0 && !dive {
            self.buffer = 0.0;
            if self.sta > 5.0 {
                self.spend(c, 8.0);
                self.p.y = self.p.y.max(wy - 1.0);
                self.jump(c, 8.4);
                return;
            }
        }
        if self.sta <= 0.0 && self.t > 0.5 {
            c.emit(ev::DROWN, self.p, 0.0, 0.0);
            self.hp = (self.hp - 18.0).max(1.0);
            self.p = self.safe;
            self.v = V3::ZERO;
            self.sta = self.sta_max * 0.5;
            self.tired = false;
            self.inv = 2.0;
            self.set(St::Ground);
        }
    }
}

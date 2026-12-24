//! Musuh, hewan, tunggangan, warga, dan proyektil.
use crate::math::*;
use crate::phys::*;
use crate::player::{ev, Ctx, Input, Player, St, B_DODGE, B_DROP, B_JUMP, B_SPRINT};

pub mod kind {
    pub const TOPENG: u8 = 1;
    pub const API: u8 = 2;
    pub const BUTO: u8 = 3;
    pub const KOMODO: u8 = 4;
    pub const KALA: u8 = 5;
    pub const KAMBING: u8 = 10;
    pub const AYAM: u8 = 11;
    pub const KERBAU: u8 = 12;
    pub const KUDA: u8 = 13;
    pub const RUSA: u8 = 14;
    pub const MONYET: u8 = 15;
    pub const PENYU: u8 = 16;
    pub const PERAHU: u8 = 20;
    pub const GARUDA: u8 = 21;
    pub const WARGA: u8 = 30;
}

#[repr(u8)]
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Es {
    Idle,
    Walk,
    Alert,
    Chase,
    Circle,
    Windup,
    Strike,
    Recover,
    Stagger,
    Dead,
    Home,
    Flee,
    Eat,
    Ridden,
    Roar,
    Come,
    Talk,
}

pub struct Ent {
    pub id: u32,
    pub kind: u8,
    pub p: V3,
    pub v: V3,
    pub yaw: f32,
    pub st: Es,
    pub t: f32,
    pub hp: f32,
    pub hp_max: f32,
    pub home: V3,
    pub home_r: f32,
    pub group: i32,
    pub level: f32,
    pub r: f32,
    pub h: f32,
    pub scale: f32,
    pub goal: V3,
    pub cool: f32,
    pub poise: f32,
    pub flash: f32,
    pub pitch: f32,
    pub roll: f32,
    pub sp: f32,
    pub atk: u8,
    pub phase: u8,
    pub ground: bool,
    pub alive: bool,
    pub stamina: f32,
    pub stride: f32,
    pub rng: Rng,
    pub hidden: bool,
}

pub struct Shot {
    pub kind: u8,
    pub p: V3,
    pub v: V3,
    pub t: f32,
    pub life: f32,
    pub dmg: f32,
    pub r: f32,
    pub hits: Vec<u32>,
}
pub mod shot {
    pub const FIREBALL: u8 = 0;
    pub const SLASH: u8 = 1;
    pub const METEOR: u8 = 2;
    pub const RING: u8 = 3;
}

fn is_enemy(k: u8) -> bool {
    k >= kind::TOPENG && k <= kind::KALA
}

impl Ent {
    pub fn new(id: u32, k: u8, p: V3, yaw: f32, group: i32, level: f32) -> Ent {
        use kind::*;
        let (hp, r, h) = match k {
            TOPENG => (26.0 + 11.0 * level, 0.42, 1.35),
            API => (22.0 + 9.0 * level, 0.42, 1.7),
            BUTO => (120.0 + 42.0 * level, 0.95, 2.9),
            KOMODO => (44.0 + 8.0 * level, 0.55, 0.7),
            KALA => (980.0, 2.3, 7.0),
            KUDA => (100.0, 0.62, 1.9),
            KERBAU => (100.0, 0.8, 1.6),
            PERAHU => (100.0, 1.0, 1.0),
            GARUDA => (100.0, 1.2, 2.0),
            AYAM => (10.0, 0.2, 0.4),
            _ => (30.0, 0.38, 1.1),
        };
        let mut rng = Rng::new(id as u64 * 7717 + 13);
        Ent {
            id,
            kind: k,
            p,
            v: V3::ZERO,
            yaw,
            st: Es::Idle,
            t: rng.range(0.0, 3.0),
            hp,
            hp_max: hp,
            home: p,
            home_r: match k {
                AYAM => 7.0,
                WARGA => 0.0,
                KUDA => 26.0,
                RUSA => 30.0,
                TOPENG | API | BUTO => 7.0,
                _ => 16.0,
            },
            group,
            level,
            r,
            h,
            scale: 1.0,
            goal: p,
            cool: rng.range(0.5, 2.0),
            poise: 0.0,
            flash: 0.0,
            pitch: 0.0,
            roll: 0.0,
            sp: 0.0,
            atk: 0,
            phase: 0,
            ground: true,
            alive: true,
            stamina: 100.0,
            stride: 0.0,
            rng,
            hidden: false,
        }
    }
    pub fn set(&mut self, s: Es) {
        self.st = s;
        self.t = 0.0;
    }
    fn face(&mut self, to: V3, rate: f32, dt: f32) {
        let d = to - self.p;
        if d.hlen() > 0.05 {
            self.yaw = turn_to(self.yaw, dir_yaw(d), rate * dt);
        }
    }
    fn go(&mut self, dir: V3, sp: f32, dt: f32) {
        self.v.x = damp(self.v.x, dir.x * sp, 8.0, dt);
        self.v.z = damp(self.v.z, dir.z * sp, 8.0, dt);
    }

    /// Gerak sederhana di atas permukaan, menolak air dalam dan tebing.
    fn walk_phys(&mut self, env: &Env, dt: f32) {
        self.v.y -= 25.0 * dt;
        let old = self.p;
        self.p += self.v * dt;
        let c = v3(self.p.x, self.p.y + (self.h * 0.5).max(self.r), self.p.z);
        if let Some(k) = env.col.sphere(c, self.r) {
            if k.n.y < 0.6 {
                self.p += k.n.flat() * k.depth;
            }
        }
        let th = env.w.height(self.p.x, self.p.z);
        let wet = env.w.water_level(self.p.x, self.p.z) - th;
        let deep = if self.kind == kind::KERBAU || self.kind == kind::KUDA { 1.05 } else { 0.55 };
        let blocked = wet > deep && self.kind != kind::PENYU || (th - old.y > 0.25 && env.w.normal(self.p.x, self.p.z).y < 0.62);
        if blocked {
            self.p.x = old.x;
            self.p.z = old.z;
            self.v.x *= -0.2;
            self.v.z *= -0.2;
            self.goal = self.home;
        }
        let f = env.floor(self.p, 0.9, if self.ground { 0.7 } else { 0.05 });
        self.ground = false;
        if let Some((y, _, _)) = f {
            if self.p.y <= y + if self.v.y <= 0.0 { 0.6 } else { 0.0 } {
                self.p.y = y;
                self.v.y = 0.0;
                self.ground = true;
            }
        } else if self.p.y < th {
            self.p.y = th;
            self.v.y = 0.0;
            self.ground = true;
        }
        self.sp = self.v.hlen();
    }

    pub fn hurt(&mut self, c: &mut Ctx, from: V3, dmg: f32, push: f32) {
        if self.st == Es::Dead || !self.alive || (self.kind == kind::KALA && self.st == Es::Roar) {
            return;
        }
        let weak = self.kind == kind::KALA && self.st == Es::Recover;
        let dmg = if weak { dmg * 1.7 } else { dmg };
        self.hp -= dmg;
        self.flash = 1.0;
        c.emit(ev::HIT_ENEMY, self.p + V3::UP * (self.h * 0.6), dmg, self.id as f32);
        let d = (self.p - from).flat().norm();
        if self.hp <= 0.0 {
            self.hp = 0.0;
            self.v = d * (push * 1.1).min(9.0) + V3::UP * 4.0;
            self.set(Es::Dead);
            c.emit(ev::ENEMY_DIED, self.p, self.kind as f32, self.id as f32);
            return;
        }
        self.poise += dmg;
        let limit = match self.kind {
            kind::BUTO => 58.0,
            kind::KALA => 1e9,
            _ => 0.0,
        };
        if self.poise > limit {
            self.poise = 0.0;
            self.v = d * push + V3::UP * (push * 0.2);
            self.set(Es::Stagger);
        }
    }
}

pub struct Swarm {
    pub list: Vec<Ent>,
    pub shots: Vec<Shot>,
    next: u32,
    pub boss_hp: f32,
}

impl Default for Swarm {
    fn default() -> Self {
        Swarm { list: vec![], shots: vec![], next: 1, boss_hp: -1.0 }
    }
}

impl Swarm {
    pub fn spawn(&mut self, k: u8, p: V3, yaw: f32, group: i32, level: f32) -> u32 {
        let id = self.next;
        self.next += 1;
        self.list.push(Ent::new(id, k, p, yaw, group, level));
        id
    }
    pub fn get(&mut self, id: u32) -> Option<&mut Ent> {
        self.list.iter_mut().find(|e| e.id == id)
    }
    pub fn remove(&mut self, id: u32) {
        self.list.retain(|e| e.id != id);
    }

    /// Luka area dari pemain.
    #[allow(clippy::too_many_arguments)]
    pub fn blast(&mut self, c: &mut Ctx, o: V3, yaw: f32, r: f32, cos: f32, dmg: f32, push: f32) -> u32 {
        let f = yaw_dir(yaw);
        let mut n = 0;
        for e in self.list.iter_mut().filter(|e| is_enemy(e.kind) && e.alive && e.st != Es::Dead) {
            let d = e.p - o;
            let hd = d.hlen();
            if hd > r + e.r || d.y > 3.0 || d.y < -e.h - 0.6 {
                continue;
            }
            if hd > e.r + 0.5 && d.flat().norm().dot(f) < cos {
                continue;
            }
            e.hurt(c, o, dmg, push);
            n += 1;
        }
        n
    }

    pub fn tick(&mut self, c: &mut Ctx, pl: &mut Player, i: &Input, dt: f32) {
        // Jumlah penyerang serempak dibatasi supaya adil.
        let mut tokens = 2 - self.list.iter().filter(|e| matches!(e.st, Es::Windup | Es::Strike) && e.kind != kind::API).count() as i32;
        let mut alerted: Vec<i32> = vec![];
        let mut new_shots: Vec<Shot> = vec![];
        self.boss_hp = -1.0;
        for e in self.list.iter_mut() {
            if e.hidden {
                continue;
            }
            let d = (e.p - pl.p).len();
            let range = match e.kind {
                kind::PERAHU | kind::GARUDA => 700.0,
                kind::KUDA => 260.0,
                kind::KALA => 220.0,
                _ => 150.0,
            };
            e.alive = d < range || pl.mount == e.id as i32;
            if !e.alive {
                continue;
            }
            e.t += dt;
            e.cool -= dt;
            e.flash = (e.flash - dt * 6.0).max(0.0);
            e.poise = (e.poise - dt * 6.0).max(0.0);
            if pl.mount == e.id as i32 {
                match e.kind {
                    kind::KUDA => ride(e, c, pl, i, dt),
                    kind::PERAHU => sail(e, c, pl, i, dt),
                    kind::GARUDA => fly(e, c, pl, i, dt),
                    _ => {}
                }
                continue;
            }
            match e.kind {
                kind::KALA => {
                    self.boss_hp = e.hp / e.hp_max;
                    boss(e, c, pl, &mut new_shots, dt);
                }
                k if is_enemy(k) => enemy(e, c, pl, &mut tokens, &mut alerted, &mut new_shots, d, dt),
                kind::PERAHU => float_boat(e, c.env, dt),
                kind::GARUDA => {
                    e.go(V3::ZERO, 0.0, dt);
                    e.walk_phys(c.env, dt);
                }
                kind::WARGA => npc(e, c.env, pl, d, dt),
                _ => animal(e, c, pl, d, dt),
            }
        }
        // Teman satu kamp ikut waspada.
        if !alerted.is_empty() {
            for e in self.list.iter_mut() {
                if alerted.contains(&e.group) && matches!(e.st, Es::Idle | Es::Walk) && is_enemy(e.kind) {
                    e.set(Es::Alert);
                    e.t = -e.rng.range(0.0, 0.4);
                }
            }
        }
        self.separate(pl);
        self.shots.append(&mut new_shots);
        self.fly_shots(c, pl, dt);
        self.list.retain(|e| !(e.st == Es::Dead && e.t > 2.4));
    }

    fn separate(&mut self, pl: &mut Player) {
        let n = self.list.len();
        for a in 0..n {
            if !self.list[a].alive || self.list[a].st == Es::Dead || self.list[a].hidden {
                continue;
            }
            let (pa, ra, ka) = (self.list[a].p, self.list[a].r, self.list[a].kind);
            if ka < 20 {
                for b in a + 1..n {
                    if !self.list[b].alive || self.list[b].kind >= 20 || self.list[b].st == Es::Dead {
                        continue;
                    }
                    let d = (self.list[b].p - pa).flat();
                    let m = ra + self.list[b].r + 0.15;
                    let l = d.hlen();
                    if l < m && l > 1e-4 {
                        let push = d * ((m - l) * 0.5 / l);
                        self.list[b].p += push;
                        self.list[a].p -= push;
                    }
                }
            }
            let grounded = matches!(pl.st, St::Ground | St::Attack | St::Hit | St::Cast | St::Air);
            if grounded && pl.mount < 0 && (pa.y - pl.p.y).abs() < 2.0 && !matches!(ka, kind::PERAHU) {
                let d = (pl.p - pa).flat();
                let l = d.hlen();
                let m = ra + 0.32;
                if l < m && l > 1e-4 {
                    pl.p += d * ((m - l) / l * 0.6);
                }
            }
        }
    }

    fn fly_shots(&mut self, c: &mut Ctx, pl: &mut Player, dt: f32) {
        let list = &mut self.list;
        self.shots.retain_mut(|s| {
            s.t += dt;
            if s.t > s.life {
                return false;
            }
            match s.kind {
                shot::FIREBALL => {
                    let aim = pl.p + V3::UP * 0.9 - s.p;
                    if s.t < 1.1 && aim.len() > 2.0 {
                        let sp = s.v.len();
                        s.v = (s.v + aim.norm() * (sp * 1.2 * dt)).norm() * sp;
                    }
                    s.p += s.v * dt;
                    if (pl.p + V3::UP * 0.8 - s.p).len() < s.r + 0.45 {
                        if pl.damage(c, s.p, s.dmg, 5.0) || pl.inv <= 0.0 {
                            c.emit(ev::FIRE_HIT, s.p, 0.0, 0.0);
                            return false;
                        }
                    }
                    if s.p.y < c.env.w.height(s.p.x, s.p.z) || c.env.col.sphere(s.p, 0.2).is_some() {
                        c.emit(ev::FIRE_HIT, s.p, 0.0, 0.0);
                        return false;
                    }
                }
                shot::SLASH => {
                    s.p += s.v * dt;
                    let g = c.env.w.height(s.p.x, s.p.z);
                    if s.p.y < g + 0.7 {
                        s.p.y = g + 0.7;
                    }
                    for e in list.iter_mut().filter(|e| is_enemy(e.kind) && e.alive && e.st != Es::Dead) {
                        let d = e.p + V3::UP * (e.h * 0.4) - s.p;
                        if d.hlen() < s.r + e.r && d.y.abs() < e.h && !s.hits.contains(&e.id) {
                            s.hits.push(e.id);
                            let from = s.p - s.v * 0.1;
                            e.hurt(c, from, s.dmg, 7.0);
                        }
                    }
                    if c.env.col.sphere(s.p, 0.3).is_some() {
                        c.emit(ev::FIRE_HIT, s.p, 1.0, 0.0);
                        return false;
                    }
                }
                shot::METEOR => {
                    if s.t >= s.life - dt * 1.01 {
                        c.emit(ev::FIRE_HIT, s.p, 2.0, 0.0);
                        if (pl.p - s.p).hlen() < s.r && (pl.p.y - s.p.y).abs() < 2.5 {
                            pl.damage(c, s.p, s.dmg, 7.0);
                        }
                        return false;
                    }
                }
                _ => {
                    // Cincin kejut merambat di tanah, dihindari dengan lompat.
                    let old = s.r;
                    s.r += s.v.x * dt;
                    let d = (pl.p - s.p).hlen();
                    if d > old - 0.7 && d < s.r + 0.2 && pl.p.y < s.p.y + 0.55 && s.hits.is_empty() {
                        if pl.damage(c, s.p, s.dmg, 8.0) {
                            s.hits.push(0);
                        }
                    }
                }
            }
            true
        });
    }
}

#[allow(clippy::too_many_arguments)]
fn enemy(e: &mut Ent, c: &mut Ctx, pl: &mut Player, tokens: &mut i32, alerted: &mut Vec<i32>, shots: &mut Vec<Shot>, d: f32, dt: f32) {
    use kind::*;
    let to = pl.p - e.p;
    let dir = to.flat().norm();
    let hd = to.hlen();
    let (run, reach) = match e.kind {
        TOPENG => (5.0, 1.75),
        API => (4.0, 11.0),
        BUTO => (3.3, 3.1),
        _ => (6.4, 2.0),
    };
    let dead = pl.st == St::Dead;
    let sees = !dead && d < if pl.v.hlen() > 5.0 { 21.0 } else { 14.0 } && to.y.abs() < 9.0 && {
        let f = yaw_dir(e.yaw).dot(dir) > -0.25;
        f || d < 6.0
    };
    match e.st {
        Es::Idle | Es::Walk | Es::Eat => {
            if sees {
                e.set(Es::Alert);
                alerted.push(e.group);
                c.emit(ev::ENEMY_ALERT, e.p + V3::UP * e.h, e.kind as f32, e.id as f32);
            } else {
                wander(e, 1.4, dt);
            }
        }
        Es::Alert => {
            e.go(V3::ZERO, 0.0, dt);
            e.face(pl.p, 9.0, dt);
            if e.t > 0.55 {
                e.set(Es::Chase);
            }
        }
        Es::Chase | Es::Circle => {
            let from_home = (e.p - e.home).hlen();
            if dead || from_home > 48.0 || d > 42.0 {
                e.set(Es::Home);
            } else {
                e.face(pl.p, if e.kind == BUTO { 3.2 } else { 8.0 }, dt);
                if e.kind == API {
                    let want = if hd < 6.5 { -1.0 } else if hd > 13.0 { 1.0 } else { 0.0 };
                    let side = v3(dir.z, 0.0, -dir.x) * if e.id % 2 == 0 { 0.5 } else { -0.5 };
                    e.go((dir * want + side).norm(), run * if want == 0.0 { 0.4 } else { 1.0 }, dt);
                    if e.cool <= 0.0 && hd < 19.0 {
                        e.set(Es::Windup);
                        c.emit(ev::WINDUP, e.p, e.kind as f32, e.id as f32);
                    }
                } else if hd > reach {
                    // Menunggu giliran sambil mengitari pemain.
                    let wait = (*tokens <= 0 || e.cool > 0.0) && hd < reach + 3.2;
                    let side = v3(dir.z, 0.0, -dir.x) * if e.id % 2 == 0 { 1.0 } else { -1.0 };
                    let ahead = e.p + (if wait { side } else { dir }) * 1.6;
                    let drop = c.env.w.height(e.p.x, e.p.z) - c.env.w.height(ahead.x, ahead.z);
                    if drop > 3.5 {
                        e.go(V3::ZERO, 0.0, dt);
                    } else if wait {
                        e.go((side + dir * (hd - reach - 2.0) * 0.4).norm(), run * 0.42, dt);
                    } else {
                        e.go(dir, run, dt);
                    }
                } else {
                    e.go(V3::ZERO, 0.0, dt);
                    if e.cool <= 0.0 && *tokens > 0 && to.y.abs() < 2.4 {
                        *tokens -= 1;
                        e.atk = (e.rng.f() * 2.0) as u8;
                        e.set(Es::Windup);
                        c.emit(ev::WINDUP, e.p, e.kind as f32, e.id as f32);
                    }
                }
            }
        }
        Es::Windup => {
            let dur = match e.kind {
                TOPENG => 0.46,
                API => 0.85,
                BUTO => 0.95,
                _ => 0.40,
            };
            e.face(pl.p, if e.kind == BUTO { 1.4 } else { 4.0 }, dt);
            e.go(V3::ZERO, 0.0, dt);
            if e.t > dur {
                e.set(Es::Strike);
                let f = yaw_dir(e.yaw);
                match e.kind {
                    API => {
                        let o = e.p + V3::UP * 1.25 + f * 0.7;
                        let aim = (pl.p + V3::UP * 0.8 + pl.v * 0.18 - o).norm();
                        shots.push(Shot { kind: shot::FIREBALL, p: o, v: aim * 13.5, t: 0.0, life: 4.0, dmg: 9.0 + 2.0 * e.level, r: 0.34, hits: vec![] });
                        c.emit(ev::SHOOT, o, 0.0, 0.0);
                    }
                    BUTO => {}
                    KOMODO => e.v = f * 9.5,
                    _ => e.v = f * 6.8,
                }
            }
        }
        Es::Strike => {
            let (hit_at, len) = match e.kind {
                BUTO => (0.12, 0.45),
                API => (9.0, 0.3),
                _ => (0.10, 0.26),
            };
            e.v.x = damp(e.v.x, 0.0, 5.0, dt);
            e.v.z = damp(e.v.z, 0.0, 5.0, dt);
            if e.t > hit_at && e.phase == 0 {
                e.phase = 1;
                let f = yaw_dir(e.yaw);
                match e.kind {
                    BUTO => {
                        let o = e.p + f * 2.1;
                        c.emit(ev::QUAKE, o, 0.6, 0.0);
                        if (pl.p - o).hlen() < 3.0 && to.y < 1.6 && to.y > -2.0 {
                            pl.damage(c, e.p, 20.0 + 4.0 * e.level, 10.0);
                        }
                    }
                    _ => {
                        c.emit(ev::SWING, e.p, 5.0, 0.0);
                        if hd < reach + 0.55 && f.dot(dir) > 0.35 && to.y.abs() < 1.7 {
                            pl.damage(c, e.p, 8.0 + 2.0 * e.level, 5.0);
                        }
                    }
                }
            }
            if e.t > len {
                e.phase = 0;
                e.set(Es::Recover);
            }
        }
        Es::Recover => {
            let len = match e.kind {
                BUTO => 1.25,
                KOMODO => 1.0,
                _ => 0.6,
            };
            if e.kind == KOMODO {
                e.go(-dir, 4.5, dt);
            } else {
                e.go(V3::ZERO, 0.0, dt);
            }
            if e.t > len {
                e.cool = e.rng.range(0.7, 2.1) / (0.8 + 0.12 * e.level) + if e.kind == API { 1.5 } else { 0.0 };
                e.set(Es::Chase);
            }
        }
        Es::Stagger => {
            e.phase = 0;
            e.v.x = damp(e.v.x, 0.0, 4.0, dt);
            e.v.z = damp(e.v.z, 0.0, 4.0, dt);
            if e.t > if e.kind == BUTO { 1.4 } else { 0.45 } {
                e.cool = e.cool.max(0.35);
                e.set(Es::Chase);
                alerted.push(e.group);
            }
        }
        Es::Home => {
            let h = e.home - e.p;
            e.face(e.home, 6.0, dt);
            e.go(h.flat().norm(), run * 0.8, dt);
            e.hp = (e.hp + e.hp_max * 0.2 * dt).min(e.hp_max);
            if h.hlen() < 2.0 || e.t > 14.0 {
                if e.t > 14.0 {
                    e.p = e.home;
                }
                e.set(Es::Idle);
            }
        }
        Es::Dead => {
            e.v.x = damp(e.v.x, 0.0, 2.5, dt);
            e.v.z = damp(e.v.z, 0.0, 2.5, dt);
        }
        _ => e.set(Es::Idle),
    }
    e.walk_phys(c.env, dt);
}

fn wander(e: &mut Ent, sp: f32, dt: f32) {
    match e.st {
        Es::Walk => {
            let d = e.goal - e.p;
            e.face(e.goal, 3.5, dt);
            let f = yaw_dir(e.yaw);
            e.go(f, sp * f.dot(d.flat().norm()).max(0.0), dt);
            if d.hlen() < 0.8 || e.t > 9.0 {
                let eat = e.rng.f() < 0.5 && e.kind >= 10;
                e.set(if eat { Es::Eat } else { Es::Idle });
                e.cool = e.rng.range(1.5, 6.0);
            }
        }
        _ => {
            e.go(V3::ZERO, 0.0, dt);
            if e.cool <= 0.0 && e.home_r > 0.0 {
                let a = e.rng.range(0.0, TAU);
                let r = e.home_r * e.rng.f().sqrt();
                e.goal = e.home + v3(a.cos() * r, 0.0, a.sin() * r);
                e.set(Es::Walk);
            }
        }
    }
}

fn animal(e: &mut Ent, c: &mut Ctx, pl: &Player, d: f32, dt: f32) {
    use kind::*;
    let (walk, run, shy) = match e.kind {
        AYAM => (0.9, 4.2, 3.2),
        KAMBING => (1.1, 5.0, 3.4),
        KERBAU => (0.9, 3.0, 0.0),
        KUDA => (1.6, 8.0, 0.0),
        RUSA => (1.5, 9.5, 17.0),
        MONYET => (1.6, 6.0, 7.0),
        _ => (0.35, 0.6, 0.0),
    };
    if e.st == Es::Come {
        let to = pl.p - e.p;
        e.face(pl.p, 5.0, dt);
        let dist = to.hlen();
        e.go(yaw_dir(e.yaw), if dist > 12.0 { 13.0 } else { 6.0 }, dt);
        if dist < 3.6 || e.t > 16.0 {
            e.home = e.p;
            e.set(Es::Idle);
            e.cool = 14.0;
        }
        e.walk_phys(c.env, dt);
        hoof(e, c, dt);
        return;
    }
    let scare = shy > 0.0 && d < shy && (pl.v.hlen() > 3.4 || d < shy * 0.35) && pl.st != St::Sit;
    if scare && e.st != Es::Flee {
        e.set(Es::Flee);
        c.emit(ev::ANIMAL, e.p, e.kind as f32, 1.0);
        let away = (e.p - pl.p).flat().norm();
        let a = e.rng.range(-0.6, 0.6);
        e.goal = e.p + away.rot_y(a.sin(), a.cos()) * (shy * 2.0 + 6.0);
    }
    if e.st == Es::Flee {
        e.face(e.goal, 8.0, dt);
        e.go(yaw_dir(e.yaw), run, dt);
        if (e.goal - e.p).hlen() < 1.5 || e.t > 4.0 {
            e.set(Es::Idle);
            e.cool = 2.0;
            if (e.home - e.p).hlen() > 60.0 {
                e.home = e.p;
            }
        }
    } else {
        wander(e, walk, dt);
        if e.rng.f() < dt * 0.05 {
            c.emit(ev::ANIMAL, e.p, e.kind as f32, 0.0);
        }
    }
    e.walk_phys(c.env, dt);
    let n = c.env.w.normal(e.p.x, e.p.z);
    let f = yaw_dir(e.yaw);
    e.pitch = damp(e.pitch, n.dot(f).asin(), 6.0, dt);
}

fn npc(e: &mut Ent, env: &Env, pl: &Player, d: f32, dt: f32) {
    if d < 4.5 {
        e.face(pl.p, 4.0, dt);
        e.go(V3::ZERO, 0.0, dt);
        if e.st == Es::Walk {
            e.set(Es::Idle);
            e.cool = 2.0;
        }
    } else if e.home_r > 0.0 {
        wander(e, 1.25, dt);
    }
    e.walk_phys(env, dt);
}

fn hoof(e: &mut Ent, c: &mut Ctx, dt: f32) {
    e.stride += e.sp * dt;
    let len = if e.sp > 9.0 { 2.6 } else { 1.3 };
    if e.stride > len && e.ground {
        e.stride = 0.0;
        c.emit(ev::HOOF, e.p, e.sp, 0.0);
    }
}

fn ride(e: &mut Ent, c: &mut Ctx, pl: &mut Player, i: &Input, dt: f32) {
    e.st = Es::Ridden;
    let mv = v3(i.mx, 0.0, i.mz);
    let mag = mv.hlen().min(1.0);
    let gallop = i.btn & B_SPRINT != 0 && mag > 0.4 && e.stamina > 1.0;
    e.stamina = (e.stamina + if gallop { -9.0 } else { 14.0 } * dt).clamp(0.0, 100.0);
    let want = if gallop { 15.5 } else if mag > 0.5 { 9.0 } else { mag * 6.0 };
    let cur = e.v.dot(yaw_dir(e.yaw));
    let mut sp = damp(cur, want, if want > cur { 1.6 } else { 2.6 }, dt);
    if mag > 0.05 {
        let diff = ang_diff(e.yaw, dir_yaw(mv));
        let rate = lerp(3.6, 1.7, clamp01(sp / 15.0));
        let turn = diff.clamp(-rate * dt, rate * dt);
        e.yaw += turn;
        e.roll = damp(e.roll, -(turn / dt.max(1e-4)) * 0.05 * clamp01(sp / 10.0), 5.0, dt);
        if diff.abs() > 1.9 {
            sp = damp(sp, 1.5, 3.0, dt);
        }
    } else {
        e.roll = damp(e.roll, 0.0, 5.0, dt);
    }
    let f = yaw_dir(e.yaw);
    let old = e.p;
    e.v.x = f.x * sp;
    e.v.z = f.z * sp;
    e.v.y -= 25.0 * dt;
    if i.btn & B_JUMP != 0 && e.ground {
        e.v.y = 9.4;
        e.ground = false;
        e.p.y += 0.1;
        c.emit(ev::JUMP, e.p, 5.0, 0.0);
    }
    let was = e.ground;
    let n = ((e.v.len() * dt / 0.35).ceil() as i32).clamp(1, 5);
    let mut g = false;
    for _ in 0..n {
        e.p += e.v * (dt / n as f32);
        let h = c.env.solve(&mut e.p, &mut e.v, 0.6, 2.0, was);
        g |= h.ground;
    }
    if was && !g && e.v.y <= 0.0 {
        if let Some((y, nn, _)) = c.env.floor(e.p, 0.4, 0.7) {
            if nn.y > 0.6 {
                e.p.y = y;
                e.v.y = 0.0;
                g = true;
            }
        }
    }
    if g && !was && pl.t > 0.3 {
        c.emit(ev::LAND, e.p, 8.0, 0.0);
    }
    e.ground = g;
    let depth = c.env.w.water_level(e.p.x, e.p.z) - c.env.w.height(e.p.x, e.p.z);
    if depth > 1.25 {
        e.p.x = old.x;
        e.p.z = old.z;
        e.v = f * -1.0;
    }
    e.sp = e.v.hlen();
    hoof(e, c, dt);
    let nn = c.env.w.normal(e.p.x, e.p.z);
    let tilt = if g { nn.dot(f).asin() } else { -(e.v.y * 0.03).clamp(-0.4, 0.4) };
    e.pitch = damp(e.pitch, tilt, 7.0, dt);
    pl.p = e.p;
    pl.v = e.v;
    pl.yaw = e.yaw;
    pl.on = -1;
    pl.play(crate::player::anim::RIDE);
    if i.btn & (B_DROP | B_DODGE) != 0 && pl.t > 0.4 || pl.st == St::Dead {
        dismount(e, pl);
    }
}

pub fn dismount(e: &mut Ent, pl: &mut Player) {
    let side = yaw_dir(e.yaw + PI * 0.5);
    pl.mount = -1;
    if pl.st != St::Dead {
        if e.kind == kind::PERAHU || e.kind == kind::GARUDA {
            pl.p = e.p + V3::UP * 0.9;
            pl.v = yaw_dir(e.yaw) * 4.0 + V3::UP * 8.0;
        } else {
            pl.p = e.p + side * 1.15 + V3::UP * 0.3;
            pl.v = side * 1.5;
        }
        pl.set(St::Air);
        pl.no_drown = 4.0;
    }
    e.home = e.p;
    e.v = V3::ZERO;
    e.set(Es::Idle);
    e.cool = 20.0;
}

fn float_boat(e: &mut Ent, env: &Env, dt: f32) {
    let f = yaw_dir(e.yaw);
    let s = v3(f.z, 0.0, -f.x);
    let w = |d: V3| env.water(e.p.x + d.x, e.p.z + d.z);
    let (a, b, l, r) = (w(f * 2.2), w(f * -2.2), w(s * 1.0), w(s * -1.0));
    e.p.y = damp(e.p.y, 0.25 * (a + b + l + r), 7.0, dt);
    e.pitch = damp(e.pitch, ((a - b) / 4.4).atan(), 5.0, dt);
    e.roll = damp(e.roll, ((l - r) / 2.0).atan() * 0.7, 5.0, dt);
}

fn sail(e: &mut Ent, c: &mut Ctx, pl: &mut Player, i: &Input, dt: f32) {
    e.st = Es::Ridden;
    let mv = v3(i.mx, 0.0, i.mz);
    let mag = mv.hlen().min(1.0);
    let fast = i.btn & B_SPRINT != 0;
    let want = mag * if fast { 15.0 } else { 9.5 };
    e.sp = damp(e.sp, want, if want > e.sp { 0.8 } else { 0.7 }, dt);
    if mag > 0.05 {
        let rate = lerp(1.5, 0.95, clamp01(e.sp / 14.0));
        let turn = ang_diff(e.yaw, dir_yaw(mv)).clamp(-rate * dt, rate * dt);
        e.yaw += turn;
        pl.bank = damp(pl.bank, turn / dt.max(1e-4) * 0.16, 3.0, dt);
    } else {
        pl.bank = damp(pl.bank, 0.0, 3.0, dt);
    }
    let f = yaw_dir(e.yaw);
    let next = e.p + f * (e.sp * dt);
    let bow = next + f * 2.4;
    let deep = |p: V3| c.env.w.height(p.x, p.z) < c.env.w.water_level(p.x, p.z) - 0.55;
    if deep(next) && deep(bow) && c.env.col.sphere(bow + V3::UP * 0.6, 0.7).is_none() {
        e.p.x = next.x;
        e.p.z = next.z;
    } else {
        // Geser pelan menyusuri pantai alih-alih berhenti total.
        e.sp = damp(e.sp, 0.0, 6.0, dt);
        let n = c.env.w.normal(bow.x, bow.z).flat().norm();
        let slide = e.p + (f - n * f.dot(n)) * (e.sp * dt) + n * (0.8 * dt);
        if deep(slide) {
            e.p.x = slide.x;
            e.p.z = slide.z;
        }
    }
    e.v = f * e.sp;
    float_boat(e, c.env, dt);
    e.pitch += 0.05 * clamp01(e.sp / 14.0);
    e.stride += e.sp * dt;
    if e.stride > 9.0 {
        e.stride = 0.0;
        c.emit(ev::SPLASH, e.p + f * 2.2, 1.0, 1.0);
    }
    pl.p = e.p;
    pl.v = e.v;
    pl.yaw = e.yaw;
    pl.play(crate::player::anim::SAIL);
    if i.btn & (B_DROP | B_DODGE | B_JUMP) != 0 && pl.t > 0.4 || pl.st == St::Dead {
        dismount(e, pl);
    }
}

fn fly(e: &mut Ent, c: &mut Ctx, pl: &mut Player, i: &Input, dt: f32) {
    e.st = Es::Ridden;
    let fast = i.btn & B_SPRINT != 0;
    e.sp = damp(e.sp, if fast { 46.0 } else { 24.0 }, 1.0, dt);
    let turn = -i.sx * 1.25;
    e.yaw += turn * dt;
    e.roll = damp(e.roll, turn * 0.62, 3.0, dt);
    let ph = c.env.w.height(e.p.x, e.p.z).max(0.0);
    let mut want = -i.sy * 0.72;
    if e.p.y < ph + 6.0 {
        want = want.max(0.25);
    }
    if e.p.y > 620.0 {
        want = want.min(-0.1);
    }
    e.pitch = damp(e.pitch, want, 2.2, dt);
    let f = yaw_dir(e.yaw) * e.pitch.cos() + V3::UP * e.pitch.sin();
    e.v = f * e.sp;
    e.p += e.v * dt;
    let floor = c.env.w.height(e.p.x, e.p.z).max(0.0) + 3.0;
    if e.p.y < floor {
        e.p.y = damp(e.p.y, floor, 8.0, dt);
        e.pitch = e.pitch.max(0.1);
    }
    let lim = crate::world::HALF + 200.0;
    if e.p.hlen() > lim {
        let want = dir_yaw(-e.p);
        e.yaw = turn_to(e.yaw, want, 1.6 * dt);
    }
    pl.p = e.p;
    pl.v = e.v;
    pl.yaw = e.yaw;
    pl.pitch = e.pitch;
    pl.bank = e.roll;
    pl.play(crate::player::anim::RIDE);
    if i.btn & (B_DROP | B_DODGE) != 0 && pl.t > 0.6 {
        dismount(e, pl);
        pl.v = e.v * 0.4;
        pl.air_y = pl.p.y;
    }
}

fn boss(e: &mut Ent, c: &mut Ctx, pl: &mut Player, shots: &mut Vec<Shot>, dt: f32) {
    let to = pl.p - e.p;
    let hd = to.hlen();
    let dir = to.flat().norm();
    let ratio = e.hp / e.hp_max;
    let rage = if ratio < 0.34 { 2 } else if ratio < 0.67 { 1 } else { 0 };
    let speed = 1.0 + rage as f32 * 0.17;
    if rage > e.phase && !matches!(e.st, Es::Dead | Es::Roar) {
        e.phase = rage;
        e.set(Es::Roar);
        c.emit(ev::BOSS_PHASE, e.p, rage as f32, 0.0);
    }
    match e.st {
        Es::Idle => {
            e.go(V3::ZERO, 0.0, dt);
            if hd < 30.0 && pl.st != St::Dead {
                e.set(Es::Roar);
                c.emit(ev::BOSS_PHASE, e.p, 0.0, 0.0);
            }
        }
        Es::Roar => {
            e.go(V3::ZERO, 0.0, dt);
            e.face(pl.p, 1.5, dt);
            if e.t > 2.6 {
                e.cool = 0.4;
                e.set(Es::Chase);
            }
        }
        Es::Chase => {
            e.face(pl.p, 1.7 * speed, dt);
            let stop = (e.p - e.home).hlen() > 11.0 && (e.home - e.p).dot(dir) < 0.0;
            e.go(dir, if hd > 5.5 && !stop { 3.0 * speed } else { 0.0 }, dt);
            if e.cool <= 0.0 && pl.st != St::Dead {
                let r = e.rng.f();
                e.atk = if hd > 13.0 || r < 0.28 { 2 } else if r < 0.64 { 0 } else { 1 };
                e.set(Es::Windup);
                c.emit(ev::WINDUP, e.p, 5.0, e.atk as f32);
            }
        }
        Es::Windup => {
            e.go(V3::ZERO, 0.0, dt);
            e.face(pl.p, if e.t < 0.6 { 1.6 } else { 0.35 }, dt);
            let dur = [1.15, 0.9, 1.0][e.atk as usize] / speed;
            if e.t > dur {
                e.set(Es::Strike);
                e.poise = 0.0;
                e.level = 0.0;
            }
        }
        Es::Strike => {
            let f = yaw_dir(e.yaw);
            let once = e.level == 0.0;
            match e.atk {
                0 if once && e.t > 0.14 => {
                    e.level = 1.0;
                    let o = e.p + f * 5.0;
                    c.emit(ev::QUAKE, o, 1.6, 0.0);
                    if (pl.p - o).hlen() < 4.8 && to.y < 2.5 {
                        pl.damage(c, e.p, 30.0, 12.0);
                    }
                    for k in 0..=(rage as i32).min(2) {
                        shots.push(Shot { kind: shot::RING, p: v3(o.x, e.p.y, o.z), v: v3(13.0, 0.0, 0.0), t: -0.45 * k as f32, life: 2.6, dmg: 18.0, r: 1.0 - 5.8 * k as f32, hits: vec![] });
                    }
                }
                1 if once && e.t > 0.10 => {
                    e.level = 1.0;
                    c.emit(ev::SWING, e.p, 6.0, 0.0);
                    if hd < 8.4 && f.dot(dir) > -0.2 && to.y < 3.2 {
                        pl.damage(c, e.p, 24.0, 13.0);
                    }
                }
                2 if once => {
                    e.level = 1.0;
                    c.emit(ev::SHOOT, e.p + V3::UP * 6.0, 1.0, 0.0);
                    let n = 6 + rage as i32 * 3;
                    for k in 0..n {
                        let a = e.rng.range(0.0, TAU);
                        let r = if k == 0 { 0.0 } else { e.rng.range(2.5, 13.0) };
                        let mut p = pl.p + v3(a.cos() * r, 0.0, a.sin() * r);
                        let off = (p - e.home).flat();
                        if off.hlen() > 24.0 {
                            p = e.home + off.norm() * 24.0;
                        }
                        p.y = c.env.w.height(p.x, p.z);
                        shots.push(Shot { kind: shot::METEOR, p, v: V3::ZERO, t: 0.0, life: 1.35 + 0.16 * k as f32, dmg: 20.0, r: 2.7, hits: vec![] });
                    }
                }
                _ => {}
            }
            if e.t > 0.55 {
                e.set(Es::Recover);
            }
        }
        Es::Recover => {
            e.go(V3::ZERO, 0.0, dt);
            let len = [2.3, 1.3, 1.6][e.atk as usize] / speed;
            if e.t > len {
                e.cool = e.rng.range(0.5, 1.4) / speed;
                e.set(Es::Chase);
            }
        }
        Es::Dead => e.go(V3::ZERO, 0.0, dt),
        _ => e.set(Es::Chase),
    }
    if e.st != Es::Dead && pl.st == St::Dead && e.st != Es::Idle && e.t > 3.0 {
        e.hp = e.hp_max;
        e.phase = 0;
        e.p = e.home;
        e.set(Es::Idle);
    }
    e.walk_phys(c.env, dt);
}

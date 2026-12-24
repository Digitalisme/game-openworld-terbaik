//! Perekat simulasi: satu langkah waktu tetap untuk seluruh dunia.
use crate::collide::Coll;
use crate::entity::*;
use crate::math::*;
use crate::phys::Env;
use crate::player::*;
use crate::veg::*;
use crate::world::World;

pub const ENT_F: usize = 16;
pub const SHOT_F: usize = 10;

pub struct Game {
    pub env: Env,
    pub pl: Player,
    pub sw: Swarm,
    pub input: Input,
    pub ev: Vec<[f32; 6]>,
    pub acc: f32,
    /// Lahar kawah: x, z, radius, tinggi.
    pub lava: [f32; 4],
    pub ent_out: Vec<f32>,
    pub shot_out: Vec<f32>,
    pub pl_out: [f32; 32],
    pub ray_out: [f32; 8],
    pub prev: V3,
    pub prev_yaw: f32,
    pub frozen: bool,
}

pub const DT: f32 = 1.0 / 60.0;

impl Game {
    pub fn new(w: World) -> Game {
        Game {
            env: Env { w, veg: Veg::empty(), col: Coll::default(), time: 0.0, sea: 1.0, drafts: vec![] },
            pl: Player::new(V3::ZERO),
            sw: Swarm::default(),
            input: Input::default(),
            ev: vec![],
            acc: 0.0,
            lava: [0.0; 4],
            ent_out: vec![],
            shot_out: vec![],
            pl_out: [0.0; 32],
            ray_out: [0.0; 8],
            prev: V3::ZERO,
            prev_yaw: 0.0,
            frozen: false,
        }
    }

    /// Majukan simulasi sebesar `dt` detik dengan langkah tetap 60 Hz.
    pub fn step(&mut self, dt: f32) -> u32 {
        self.ev.clear();
        self.acc = (self.acc + dt).min(0.1);
        let mut n = 0;
        while self.acc >= DT {
            self.acc -= DT;
            self.prev = self.pl.p;
            self.prev_yaw = self.pl.yaw;
            self.tick();
            // Tombol sekali tekan hanya berlaku pada langkah pertama.
            self.input.btn &= B_JUMP_HELD | B_SPRINT | B_HEAVY | B_DIVE;
            n += 1;
        }
        self.write();
        n
    }

    fn tick(&mut self) {
        self.env.time += DT;
        for d in self.env.drafts.iter_mut() {
            if d.3 > 0.0 {
                d.3 = (d.3 - DT).max(0.0001);
            }
        }
        self.env.drafts.retain(|d| d.3 < 0.0 || d.3 > 0.001);
        let i = self.input;
        let mut c = Ctx { env: &self.env, ev: &mut self.ev };
        if !self.frozen {
            self.pl.tick(&mut c, &i, DT);
            if let Some((r, cos, dmg, push)) = self.pl.strike() {
                let (p, yaw, pw) = (self.pl.p, self.pl.yaw, self.pl.power);
                self.sw.blast(&mut c, p, yaw, r, cos, dmg * pw, push);
            }
            let slam = c.ev.iter().find(|e| e[0] == ev::SLAM as f32 && e[5] == 0.0).copied();
            if let Some(s) = slam {
                let o = v3(s[1], s[2], s[3]);
                self.sw.blast(&mut c, o, 0.0, 4.0 + s[4] * 0.06, -1.0, (18.0 + s[4] * 1.3) * self.pl.power, 9.0);
                if let Some(e) = c.ev.iter_mut().find(|e| e[0] == ev::SLAM as f32 && e[5] == 0.0) {
                    e[5] = 1.0;
                }
            }
        }
        self.sw.tick(&mut c, &mut self.pl, &i, DT);
        // Lahar melontarkan pemain kembali ke daratan.
        let l = self.lava;
        let d = v3(self.pl.p.x - l[0], 0.0, self.pl.p.z - l[1]);
        if l[2] > 0.0 && d.hlen() < l[2] && self.pl.p.y < l[3] + 0.15 && self.pl.st != St::Dead {
            self.pl.inv = 0.0;
            self.pl.damage(&mut c, self.pl.p + d.norm(), 16.0, 1.0);
            if self.pl.st != St::Dead {
                self.pl.v = -d.norm() * 9.0 + V3::UP * 12.5;
                self.pl.set(St::Air);
                self.pl.play(anim::FALL);
            }
        }
    }

    pub fn cast(&mut self, k: u32) {
        let mut c = Ctx { env: &self.env, ev: &mut self.ev };
        let p = self.pl.p;
        let f = yaw_dir(self.pl.yaw);
        c.emit(ev::CAST, p, k as f32, 0.0);
        match k {
            0 => {
                self.env.drafts.push((p, 4.6, 40.0, 7.0));
                self.pl.jump(&mut Ctx { env: &self.env, ev: &mut self.ev }, 21.0);
            }
            1 => {
                self.pl.hp = (self.pl.hp + 45.0).min(self.pl.hp_max);
                self.pl.set(St::Cast);
                self.pl.play(anim::CAST);
            }
            2 => {
                self.sw.shots.push(Shot { kind: shot::SLASH, p: p + V3::UP * 0.9 + f, v: f * 24.0, t: 0.0, life: 1.1, dmg: 34.0 * self.pl.power, r: 1.7, hits: vec![] });
                self.pl.set(St::Cast);
                self.pl.anim = 255;
                self.pl.play(anim::ATK3);
            }
            _ => {
                self.sw.blast(&mut c, p, 0.0, 8.5, -1.0, 38.0 * self.pl.power, 11.0);
                self.pl.set(St::Cast);
                self.pl.anim = 255;
                self.pl.play(anim::SPIN);
            }
        }
    }

    fn write(&mut self) {
        let a = self.acc / DT;
        let p = &self.pl;
        // Interpolasi antar langkah supaya mulus di layar 90/120 Hz.
        let jump = (p.p - self.prev).len() > 3.0;
        let q = if jump { p.p } else { self.prev + (p.p - self.prev) * a };
        let yaw = self.prev_yaw + ang_diff(self.prev_yaw, p.yaw) * a;
        let sp = p.v.hlen();
        self.pl_out = [
            q.x, q.y, q.z, yaw, p.v.x, p.v.y, p.v.z, p.st as u8 as f32, p.anim as f32, p.anim_t, p.hp, p.hp_max, p.sta, p.sta_max, p.tired as i32 as f32, sp, p.bank, p.pitch, p.wall_n.x,
            p.wall_n.y, p.wall_n.z, p.on as f32, p.depth, p.mount as f32, p.wet, p.charge, self.sw.boss_hp, p.t, p.inv, self.env.time, p.ground_n.x, p.ground_n.z,
        ];
        self.ent_out.clear();
        for e in &self.sw.list {
            if !e.alive || e.hidden {
                continue;
            }
            let mounted = p.mount == e.id as i32;
            let pos = if mounted { q } else { e.p };
            let y = if mounted { yaw } else { e.yaw };
            self.ent_out.extend_from_slice(&[
                e.id as f32, e.kind as f32, pos.x, pos.y, pos.z, y, e.st as u8 as f32, e.t, e.hp / e.hp_max, e.sp, e.pitch, e.roll, e.scale, e.atk as f32, e.flash, if e.kind == kind::KUDA { e.stamina } else { e.phase as f32 },
            ]);
        }
        self.shot_out.clear();
        for s in &self.sw.shots {
            self.shot_out.extend_from_slice(&[s.kind as f32, s.p.x, s.p.y, s.p.z, s.v.x, s.v.y, s.v.z, s.t, s.life, s.r]);
        }
    }
}

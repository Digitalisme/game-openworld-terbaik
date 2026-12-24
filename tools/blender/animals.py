"""Hewan Nusantara, komodo, dan Garuda tunggangan."""
import math
import sys

import numpy as np
from characters import CL, CREAM, GL, GOLD, INDIGO, ME, NIGHT, RED, S_, TH, W, WV, disc, part, shade_y, tint
from clips import C, S, TAU, ez, key
from lib import *
from rig import Body, Skeleton, bake_clip, eul
from sdf import *


def quad(H, L, w, leg, neck, neck_a, head, tail, tail_a=-60, sprawl=0.0):
    """Kerangka berkaki empat; menghadap +z."""
    J = {}
    b, m, f = A(0, H, -L / 2), A(0, H, 0), A(0, H, L / 2)
    J["hips"] = (None, b, m)
    J["chest"] = ("hips", m, f)
    na = math.radians(neck_a)
    nd = A(0, math.sin(na), math.cos(na))
    n0 = f + A(0, 0.02, 0)
    n1 = n0 + nd * neck
    J["neck"] = ("chest", n0, n1)
    J["head"] = ("neck", n1, n1 + A(0, -0.18, 1.0) * head)
    ta = math.radians(tail_a)
    td = A(0, math.sin(ta), -math.cos(ta))
    J["tail1"] = ("hips", b, b + td * tail * 0.5)
    J["tail2"] = ("tail1", b + td * tail * 0.5, b + td * tail)
    for k, z in (("F", f), ("B", b)):
        for sd, x in (("L", 1), ("R", -1)):
            o = z + A(x * w, -0.02, -0.02 if k == "F" else 0.02)
            bend = 0.04 * leg * (1 if k == "F" else -1)
            kn = o + A(x * sprawl, -leg * 0.50 * (1 - sprawl * 0.8), bend)
            an = kn + A(x * sprawl * 0.25, -leg * 0.50 + (0.0 if not sprawl else 0.02), -bend)
            an[1] = max(an[1], 0.03)
            J[f"up{k}.{sd}"] = ("chest" if k == "F" else "hips", o, kn)
            J[f"lo{k}.{sd}"] = (f"up{k}.{sd}", kn, an)
    return Skeleton(J)


LEGS = [("F", "L"), ("F", "R"), ("B", "L"), ("B", "R")]


def q_idle(t):
    b = S(t * TAU)
    return {"neck": (2 * b, 6 * S(t * TAU + 1), 0), "head": (-2 * b, 4 * b, 0), "tail1": (0, 12 * S(2 * t * TAU), 0), "tail2": (0, 18 * S(2 * t * TAU - 0.8), 0)}, (0, 0.003 * b, 0)


def q_eat(t):
    k = key(t, (0, 0), (0.18, 1), (0.82, 1), (1, 0))[0]
    b = S(t * 8 * TAU) * k
    return {"neck": (72 * k, 0, 0), "head": (-22 * k + 5 * b, 0, 0), "tail1": (0, 14 * S(2 * t * TAU), 0), "tail2": (0, 16 * S(2 * t * TAU - 1), 0)}, (0, 0, 0)


def q_gait(stride, knee, ph, nod, bounce, lean=0.0):
    def f(t):
        p = {}
        for (k, sd), o in zip(LEGS, ph):
            a = (t + o) * TAU
            sw = max(0.0, C(a))
            dirk = 1 if k == "F" else -1
            p[f"up{k}.{sd}"] = (-stride * S(a) - 8 * sw * dirk, 0, 0)
            p[f"lo{k}.{sd}"] = (knee * sw * dirk, 0, 0)
        a = t * TAU
        p["neck"] = (nod * S(2 * a) + lean, 0, 0)
        p["head"] = (-nod * 0.6 * S(2 * a) - lean * 0.6, 0, 0)
        p["hips"] = (0, 2 * S(a), 0)
        p["tail1"] = (-10 - bounce * 120, 8 * S(a), 0)
        p["tail2"] = (0, 12 * S(a - 0.8), 0)
        return p, (0, bounce * S(2 * a), 0)

    return f


def q_gallop(stride, knee, bounce, arch=9.0):
    def f(t):
        a = t * TAU
        p = {}
        for (k, sd), o in zip(LEGS, (0.0, 0.10, 0.50, 0.60)):
            q = (t + o) * TAU
            sw = max(0.0, C(q))
            dirk = 1 if k == "F" else -1
            p[f"up{k}.{sd}"] = (-stride * S(q) - 14 * sw * dirk, 0, 0)
            p[f"lo{k}.{sd}"] = (knee * sw * dirk, 0, 0)
        p["hips"] = (arch * S(a + 0.6), 0, 0)
        p["chest"] = (-arch * 1.6 * S(a + 0.6), 0, 0)
        p["neck"] = (14 + arch * 0.9 * S(a + 0.9), 0, 0)
        p["head"] = (-12 - arch * 0.6 * S(a + 0.9), 0, 0)
        p["tail1"] = (-46, 5 * S(a), 0)
        p["tail2"] = (10 + 10 * S(a), 0, 0)
        return p, (0, bounce * S(a + 2.2), 0)

    return f


WALK = q_gait(22, 46, (0.0, 0.5, 0.75, 0.25), 3, 0.012)
TROT = q_gait(30, 60, (0.0, 0.5, 0.5, 0.0), 4, 0.03, 4)
Q_CLIPS = {"idle": (2.4, q_idle), "walk": (1.0, WALK), "eat": (3.0, q_eat), "run": (0.46, q_gallop(46, 78, 0.07))}


def eyes(b, hd, e, r, nx=1.0, col=rgb("#1c100a")):
    m = Mesh()
    for sd in (-1, 1):
        c = hd + A(sd * e[0], e[1], e[2])
        m.merge(disc(c, r, r * 1.12, (sd * nx, 0.12, 0.35), col, r * 0.5, 12))
        m.merge(disc(c + A(sd * r * 0.45, r * 0.42, r * 0.25), r * 0.30, r * 0.30, (sd * nx, 0.12, 0.35), (1.3, 1.3, 1.3), r * 0.2, 8, 2))
    b.mesh(m, "head")


def beast(sk, o):
    b = Body(sk)
    J = {k: sk.seg(k) for k in sk.order}
    hp, ch, nk, hd, he = J["hips"][0], J["chest"][1], J["neck"][0], J["head"][0], J["head"][1]
    r, col = o["r"], o["col"]
    belly = o.get("belly", col)
    mid = (hp + ch) / 2

    def coat(v, c):
        k = smooth(mid[1] - r * 0.35, mid[1] - r * 0.95, v[:, 1])[:, None]
        c = c * (1 - k) + np.asarray(belly) * k
        return c * (0.90 + 0.16 * fnoise(v * 5, 3, 2))[:, None]

    f = join(ell(hp + A(0, -0.02 * r, 0.06 * r), A(r * 0.92, r * 1.02, r * 1.20)), ell(mid + A(0, -r * o.get("sag", 0.12), 0), A(r * o.get("fat", 1.0), r * o.get("fat", 1.0), r * 1.5)), ell(ch + A(0, 0, -0.05 * r), A(r * 0.86, r * 1.05, r * 1.05)), k=r * 0.6)
    f = join(f, chain([nk - A(0, 0.02, r * 0.3), (nk + hd) / 2, hd], A(r * 0.72, r * o.get("nr", 0.46), r * o.get("nr", 0.46) * 0.84)), k=r * 0.34)
    part(b, f, r * 0.082, o.get("t", 1500), col, ["hips", "chest", "neck"], mods=(coat,), power=3)
    hl = np.linalg.norm(he - hd)
    hw = o.get("hw", 0.30) * hl
    d = norm(he - hd)
    hf = join(ell(hd + d * hl * 0.10, A(hw, hw * 1.12, hw * 1.15)), cap(hd + d * hl * 0.2, hd + d * hl * 0.80, hw * 0.82, hw * o.get("snout", 0.62)), k=hw * 0.4)
    ear = o.get("ear", (0.9, 0.9, 0.5))
    ears = mirror(cap(hd + A(hw * 0.7, hw * 0.75, -hw * 0.1), hd + A(hw * ear[0] * 1.5, hw * (0.75 + ear[1]), -hw * ear[2]), hw * 0.26, hw * 0.10))
    muzzle = lambda v, c: np.where((((v - hd) @ d) > hl * 0.72)[:, None], np.asarray(o.get("muzzle", c * 0.6)), c)
    part(b, join(hf, ears, k=hw * 0.12), hw * 0.115, o.get("th", 900), o.get("hcol", col), ["head"], mods=(coat, muzzle))
    eyes(b, hd + d * hl * 0.14, (hw * 0.86, hw * 0.34, hw * 0.45), hw * o.get("eye", 0.20))
    for k, sd in LEGS:
        u, lo = f"up{k}.{sd}", f"lo{k}.{sd}"
        p0, p1, p2 = J[u][0], J[lo][0], J[lo][1]
        lr = o["lr"]
        fl = chain([p0 + A(0, r * 0.1, 0), p0 * 0.45 + p1 * 0.55, p1, p2], A(lr * (2.1 if k == "B" else 1.7), lr * 1.25, lr * 0.92, lr * 0.78))
        socks = lambda v, c, y=p2[1]: np.where((v[:, 1] < y + lr * o.get("sock", 1.0))[:, None], np.asarray(o.get("leg", c * 0.6)), c)
        part(b, fl, lr * 0.30, 330, col, [("chest" if k == "F" else "hips"), u, lo], mods=(coat, socks), power=5)
        m = Mesh()
        m.lathe([(lr * 1.12, 0.0), (lr * 0.92, p2[1] + lr * 0.35), (0, p2[1] + lr * 0.4)], 8, o.get("hoof", NIGHT * 0.7), 0.0, (p2[0], 0.0, p2[2] + lr * 0.12))
        b.mesh(m, lo)
    if o.get("tuft", True):
        t0, t1, t2 = J["tail1"][0], J["tail2"][0], J["tail2"][1]
        tr = o.get("tr", lr * 0.5)
        part(b, chain([t0, t1, t2], A(tr, tr * o.get("tm", 0.9), tr * o.get("te", 0.6))), tr * 0.34, 260, o.get("tail", col), ["hips", "tail1", "tail2"], power=5)
    return b, J


def kuda():
    sk = quad(1.12, 0.92, 0.17, 1.10, 0.62, 52, 0.46, 0.72, -58)
    b, J = beast(sk, dict(r=0.30, col=rgb("#8a4f2c"), belly=rgb("#a8703f"), lr=0.068, nr=0.52, hw=0.29, snout=0.66, leg=rgb("#2c1c14"), muzzle=rgb("#3d271c"), sock=4.2, tail=rgb("#241611"), tr=0.050, tm=1.9, te=0.7, t=1900, th=1100, ear=(0.5, 1.15, 0.1), eye=0.17))
    n0, n1, hd = J["neck"][0], J["neck"][1], J["head"][0]
    m = Mesh()
    dk = rgb("#241611")
    for i in range(13):
        t = i / 12
        p = n0 * (1 - t) + n1 * t + A(0, 0.16 - 0.03 * t, -0.10)
        s = -1 if i % 2 else 1
        m.sheet([[p + A(0, 0.03, -0.05), p + A(0, 0.03, 0.05)], [p + A(s * 0.09, -0.06, -0.07), p + A(s * 0.09, -0.06, 0.05)], [p + A(s * 0.12, -0.24, -0.06), p + A(s * 0.12, -0.22, 0.02)]], np.array([dk * 1.3] * 2 + [dk] * 2 + [dk * 0.8] * 2), two=True)
    b.mesh(m, "neck")
    m = Mesh()
    for s in (-0.5, 0.0, 0.5):
        m.tube([hd + A(s * 0.07, 0.16, 0.02), hd + A(s * 0.09, 0.15, 0.12), hd + A(s * 0.10, 0.05, 0.19)], A(0.035, 0.032, 0.006), 5, dk)
    d = norm(J["head"][1] - hd)
    m.tube([hd + d * 0.28 + A(math.sin(a) * 0.104, math.cos(a) * 0.108, 0) for a in np.linspace(0, TAU, 13)], 0.012, 5, RED, cap=False)
    b.mesh(m, "head")
    # Pelana tenun.
    top = J["chest"][0] + A(0, 0, 0.02)
    m = Mesh()
    g = [[(math.sin(a) * 0.322, top[1] + math.cos(a) * 0.330 - 0.028, top[2] + z) for a in np.linspace(-1.9, 1.9, 13)] for z in np.linspace(-0.30, 0.30, 6)]
    cc = np.array([[RED * 0.9 if 0 < i < 5 else GOLD for _ in range(13)] for i in range(6)]).reshape(-1, 3)
    m.sheet(g[::-1], cc[::-1], CL, two=True)
    m.ico(top + A(0, 0.335, 0.0), 0.16, rgb("#6b4426"), 2, a=W, scale=(1.15, 0.42, 1.35))
    m.ico(top + A(0, 0.40, 0.19), 0.06, rgb("#6b4426"), 1, a=W)
    b.mesh(m, "chest")
    return sk, b, Q_CLIPS | {"trot": (0.62, TROT)}


def kambing():
    sk = quad(0.56, 0.46, 0.09, 0.54, 0.24, 52, 0.24, 0.14, 40)
    b, J = beast(sk, dict(r=0.165, col=rgb("#ece4d6"), belly=rgb("#d8cbb6"), lr=0.034, nr=0.50, hw=0.32, snout=0.62, leg=rgb("#5d4a3c"), muzzle=rgb("#caa58c"), sock=2.6, ear=(1.6, -0.1, 0.3), hcol=rgb("#8a5a3a"), tr=0.028, t=1000, th=650, fat=1.1))
    hd = J["head"][0]
    m = Mesh()
    for s in (-1, 1):
        m.tube([hd + A(s * 0.035, 0.07, 0.0), hd + A(s * 0.050, 0.145, -0.03), hd + A(s * 0.062, 0.175, -0.095), hd + A(s * 0.075, 0.150, -0.150)], A(0.019, 0.016, 0.011, 0.002), 6, rgb("#7d7466"))
    d = norm(J["head"][1] - hd)
    m.tube([hd + d * 0.20 + A(0, -0.04, 0), hd + d * 0.20 + A(0, -0.13, -0.01)], A(0.022, 0.003), 5, CREAM)
    b.mesh(m, "head")
    return sk, b, Q_CLIPS


def kerbau():
    sk = quad(0.98, 1.05, 0.22, 0.92, 0.34, 18, 0.44, 0.66, -72)
    b, J = beast(sk, dict(r=0.40, col=rgb("#5d5752"), belly=rgb("#7a726a"), lr=0.092, nr=0.60, hw=0.36, snout=0.70, leg=rgb("#3a3431"), muzzle=rgb("#38302d"), sock=1.4, ear=(1.9, 0.0, 0.2), tr=0.030, tm=0.7, te=1.0, sag=0.20, fat=1.10, t=1700, eye=0.13))
    hd = J["head"][0]
    m = Mesh()
    for s in (-1, 1):
        m.tube([hd + A(s * 0.11, 0.12, 0.0), hd + A(s * 0.34, 0.15, -0.05), hd + A(s * 0.50, 0.27, -0.13), hd + A(s * 0.50, 0.44, -0.18), hd + A(s * 0.42, 0.54, -0.16)], A(0.062, 0.056, 0.044, 0.028, 0.004), 8, np.array([rgb("#4a4440"), rgb("#56504a"), rgb("#3f3a36"), rgb("#2c2826"), rgb("#1d1a19")]))
    b.mesh(m, "head")
    return sk, b, Q_CLIPS


def rusa():
    sk = quad(0.92, 0.70, 0.11, 0.90, 0.46, 58, 0.30, 0.16, 20)
    b, J = beast(sk, dict(r=0.20, col=rgb("#a0643a"), belly=rgb("#e2cba4"), lr=0.036, nr=0.46, hw=0.29, snout=0.56, leg=rgb("#7a4a2c"), muzzle=rgb("#3a2a22"), sock=0.6, ear=(1.5, 0.75, 0.2), tr=0.035, tail=CREAM, t=1100, th=700))
    hd = J["head"][0]
    m = Mesh()
    for s in (-1, 1):
        c = rgb("#b89a72")
        m.tube([hd + A(s * 0.03, 0.09, 0), hd + A(s * 0.10, 0.22, -0.05), hd + A(s * 0.17, 0.36, -0.05), hd + A(s * 0.15, 0.50, 0.02)], A(0.017, 0.015, 0.012, 0.003), 6, c)
        m.tube([hd + A(s * 0.08, 0.18, -0.04), hd + A(s * 0.11, 0.25, 0.08)], A(0.012, 0.003), 5, c)
        m.tube([hd + A(s * 0.165, 0.35, -0.05), hd + A(s * 0.24, 0.46, -0.08)], A(0.011, 0.003), 5, c)
    b.mesh(m, "head")
    return sk, b, Q_CLIPS


def monyet():
    sk = quad(0.36, 0.30, 0.075, 0.35, 0.11, 60, 0.13, 0.62, 42)
    b, J = beast(sk, dict(r=0.105, col=rgb("#8a7a66"), belly=rgb("#c9bba4"), lr=0.026, nr=0.62, hw=0.72, snout=0.50, leg=rgb("#5d5046"), muzzle=rgb("#d9b7a0"), hcol=rgb("#8a7a66"), sock=1.0, ear=(1.35, -0.1, 0.0), tr=0.020, tm=0.85, te=0.7, t=700, th=800, hoof=rgb("#4a3e36"), eye=0.22))
    hd = J["head"][0]
    m = Mesh()
    m.merge(disc(hd + A(0, 0.015, 0.098), 0.062, 0.066, (0, 0.05, 1), rgb("#d9b7a0"), 0.014, 14))
    for s in (-1, 1):
        m.merge(disc(hd + A(s * 0.026, 0.032, 0.108), 0.013, 0.015, (s * 0.2, 0, 1), rgb("#1c100a"), 0.006, 10, 2))
    b.mesh(m, "head")
    return sk, b, Q_CLIPS


def k_walk(t):
    a = t * TAU
    p = {}
    for (k, sd), o in zip(LEGS, (0.0, 0.5, 0.5, 0.0)):
        q = (t + o) * TAU
        s = 1 if sd == "L" else -1
        p[f"up{k}.{sd}"] = eul(-8 * max(0, C(q)), 26 * S(q) * s * 0.9, 16 * max(0, C(q)) * s)
        p[f"lo{k}.{sd}"] = (0, 0, -14 * max(0, C(q)) * s)
    p["hips"] = (0, 9 * S(a), 0)
    p["chest"] = (0, -15 * S(a), 0)
    p["neck"] = (0, 9 * S(a), 0)
    p["head"] = (0, 4 * S(a), 0)
    p["tail1"] = (0, -18 * S(a), 0)
    p["tail2"] = (0, -26 * S(a - 0.7), 0)
    return p, (0, 0, 0)


def k_idle(t):
    b = S(t * TAU)
    return {"neck": (-6 + 3 * b, 8 * S(t * TAU + 1), 0), "head": (4 * b, 6 * b, 0), "tail1": (0, 8 * b, 0), "tail2": (0, 14 * S(t * TAU - 0.8), 0)}, (0, 0.004 * b, 0)


def k_wind(t):
    k = ez(t * 1.6)
    return {"neck": (-30 * k, 0, 0), "head": (18 * k, 0, 0), "chest": (-12 * k, 0, 0), "tail1": (-10 * k, 0, 0)}, (0, 0, -0.10 * k)


def k_bite(t):
    n, h, z = key(t, (0, -30, 18, -0.1), (0.35, 16, -30, 0.22), (1, 4, 0, 0.05))
    return {"neck": (n, 0, 0), "head": (h, 0, 0), "chest": (n * 0.3, 0, 0), "tail1": (0, 20 * S(t * TAU), 0)}, (0, 0, z)


def k_dead(t):
    k = ez(t * 1.8)
    return {"hips": (0, 0, 168 * k), "neck": (-20 * k, 0, 0), "tail1": (0, 30 * k, 0)}, (0, -0.02 * k + 0.30 * S(min(1, t * 1.8) * math.pi), 0)


def komodo():
    sk = quad(0.31, 0.86, 0.13, 0.33, 0.30, 14, 0.36, 1.35, -7, sprawl=0.20)
    b = Body(sk)
    J = {k: sk.seg(k) for k in sk.order}
    hp, ch, nk, hd, he = J["hips"][0], J["chest"][1], J["neck"][0], J["head"][0], J["head"][1]
    col, light = rgb("#6b6450"), rgb("#a3967a")

    def hide(v, c):
        k = smooth(0.26, 0.12, v[:, 1])[:, None]
        c = c * (1 - k) + light * k
        return c * (0.82 + 0.30 * fnoise(v * 11, 6, 2) + 0.10 * np.sin(v[:, 2] * 34))[:, None]

    f = join(ell(hp + A(0, 0, 0.05), A(0.150, 0.130, 0.230)), ell((hp + ch) / 2 + A(0, -0.015, 0), A(0.180, 0.150, 0.42)), ell(ch, A(0.145, 0.130, 0.210)), k=0.10)
    f = join(f, chain([ch, nk + A(0, 0, 0.05), hd], A(0.125, 0.098, 0.078)), k=0.06)
    f = join(f, chain([hp, J["tail2"][0], J["tail2"][1]], A(0.118, 0.068, 0.010)), k=0.07)
    part(b, f, 0.017, 1900, col, ["hips", "chest", "neck", "tail1", "tail2"], S_, mods=(hide,), power=4)
    h = join(ell(hd + A(0, 0.012, 0.03), A(0.082, 0.070, 0.105)), cap(hd + A(0, 0, 0.08), he + A(0, 0.03, -0.05), 0.068, 0.046), k=0.03)
    part(b, h, 0.0115, 700, col * 1.05, ["head"], S_, mods=(hide,))
    eyes(b, hd, (0.070, 0.040, 0.055), 0.015, col=rgb("#d9a12c"))
    m = Mesh()
    for s in (-1, 1):
        m.tube([he + A(s * 0.045, 0.005, -0.02), he + A(s * 0.055, -0.004, -0.10), hd + A(s * 0.066, -0.012, 0.06)], 0.006, 4, rgb("#3d2f26"))
    m.sheet([[he + A(-0.010, 0.0, -0.01), he + A(0.010, 0.0, -0.01)], [he + A(-0.010, -0.012, 0.09), he + A(0.010, -0.012, 0.09)], [he + A(-0.034, -0.020, 0.16), he + A(0.034, -0.020, 0.16)]], rgb("#d98a5a"), two=True)
    b.mesh(m, "head")
    for k, sd in LEGS:
        u, lo = f"up{k}.{sd}", f"lo{k}.{sd}"
        x = 1 if sd == "L" else -1
        p0, p1, p2 = J[u][0], J[lo][0], J[lo][1]
        toes = [cap(p2, p2 + A(x * 0.03 + 0.045 * q, -0.012, 0.085), 0.020, 0.006) for q in (-1, 0, 1)]
        part(b, above(join(chain([p0, p1, p2], A(0.080, 0.058, 0.042)), *toes, k=0.016), 0.004), 0.0125, 330, col * 0.92, [("chest" if k == "F" else "hips"), u, lo], S_, mods=(hide,), power=5)
    return sk, b, {"idle": (2.6, k_idle), "walk": (0.8, k_walk), "windup": (0.42, k_wind), "strike": (0.36, k_bite), "dead": (0.9, k_dead)}


def ayam():
    J = {"hips": (None, A(0, 0.22, -0.02), A(0, 0.24, 0.08)), "neck": ("hips", A(0, 0.27, 0.08), A(0, 0.37, 0.11)), "head": ("neck", A(0, 0.37, 0.11), A(0, 0.37, 0.19)), "tail1": ("hips", A(0, 0.27, -0.10), A(0, 0.36, -0.22))}
    for sd, x in (("L", 1), ("R", -1)):
        J[f"up.{sd}"] = ("hips", A(0.040 * x, 0.18, 0.0), A(0.042 * x, 0.10, 0.012))
        J[f"lo.{sd}"] = (f"up.{sd}", A(0.042 * x, 0.10, 0.012), A(0.042 * x, 0.012, 0.0))
        J[f"wing.{sd}"] = ("hips", A(0.078 * x, 0.27, 0.05), A(0.092 * x, 0.23, -0.10))
    sk = Skeleton(J)
    b = Body(sk)
    col = rgb("#b5532a")
    f = join(ell(A(0, 0.235, -0.01), A(0.092, 0.092, 0.130)), chain([A(0, 0.27, 0.07), A(0, 0.35, 0.10), A(0, 0.385, 0.115)], A(0.060, 0.042, 0.036)), ell(A(0, 0.29, -0.11), A(0.05, 0.055, 0.07)), k=0.04)
    part(b, f, 0.0085, 700, col, ["hips", "neck", "head"], mods=(lambda v, c: np.where((v[:, 1] > 0.29)[:, None], rgb("#e09a35"), c * (0.75 + 0.5 * smooth(0.14, 0.28, v[:, 1]))[:, None]),), power=4)
    m = Mesh()
    m.tube([A(0, 0.380, 0.140), A(0, 0.370, 0.185)], A(0.017, 0.002), 6, rgb("#e2b03c"))
    for k in range(4):
        m.ico(A(0, 0.425 - 0.006 * abs(k - 1.5), 0.085 + 0.022 * k), 0.017, RED * 1.1, 1, scale=(0.4, 1.3, 0.8))
    m.ico(A(0, 0.345, 0.150), 0.014, RED * 1.1, 1, scale=(0.6, 1.4, 0.7))
    for s in (-1, 1):
        m.ico(A(s * 0.029, 0.392, 0.130), 0.0075, rgb("#150a06"), 1)
    b.mesh(m, "head")
    m = Mesh()
    for k in range(7):
        a = (k - 3) * 0.16
        d = A(a * 0.5, 0.9 - 0.10 * abs(k - 3), -0.62)
        o = A(a * 0.10, 0.285, -0.115)
        c = [rgb("#17332f"), rgb("#1f4a44"), rgb("#2a2a30")][k % 3]
        m.sheet([[o - A(0.012, 0, 0), o + A(0.012, 0, 0)], [o + d * 0.15 - A(0.020, 0, 0), o + d * 0.15 + A(0.020, 0, 0)], [o + d * 0.21 + A(-0.012, -0.02, -0.08), o + d * 0.21 + A(0.012, -0.02, -0.08)], [o + d * 0.16 + A(-0.002, -0.06, -0.15), o + d * 0.16 + A(0.002, -0.06, -0.15)]], c, two=True)
    b.mesh(m, "tail1")
    for sd, x in (("L", 1), ("R", -1)):
        part(b, ell(A(0.088 * x, 0.245, -0.02), A(0.020, 0.052, 0.090)), 0.008, 120, rgb("#5a2a1c"), [f"wing.{sd}"])
        m = Mesh()
        m.tube([J[f"up.{sd}"][1], J[f"up.{sd}"][2]], A(0.024, 0.012), 6, col * 0.8)
        b.mesh(m, f"up.{sd}")
        m = Mesh()
        q = J[f"lo.{sd}"][2]
        m.tube([J[f"lo.{sd}"][1], q], 0.0075, 5, rgb("#d9a83c"))
        for a in (-0.5, 0, 0.5, math.pi):
            m.tube([q, q + A(math.sin(a) * 0.045, -0.008, math.cos(a) * 0.045)], A(0.007, 0.002), 4, rgb("#d9a83c"))
        b.mesh(m, f"lo.{sd}")

    def idle(t):
        k = S(t * TAU)
        return {"neck": (4 * k, 14 * S(t * TAU * 2), 0), "head": (0, 18 * (1 if S(t * TAU * 2 + 0.4) > 0 else -1), 0)}, (0, 0, 0)

    def eat(t):
        k = key(t, (0, 0), (0.12, 1), (0.88, 1), (1, 0))[0]
        q = abs(S(t * 5 * TAU)) * k
        return {"hips": (34 * k + 10 * q, 0, 0), "neck": (52 * k + 14 * q, 0, 0), "up.L": (-34 * k - 10 * q, 0, 0), "up.R": (-34 * k - 10 * q, 0, 0)}, (0, -0.012 * k, 0)

    def gait(amp, flap):
        def f(t):
            a = t * TAU
            p = {"neck": (12 * S(2 * a), 0, 0), "head": (-10 * S(2 * a), 0, 0), "hips": (4, 5 * S(a), 0)}
            for sd, o, x in (("L", 0, 1), ("R", math.pi, -1)):
                p[f"up.{sd}"] = (-amp * S(a + o), 0, 0)
                p[f"lo.{sd}"] = (amp * 1.3 * max(0, C(a + o)), 0, 0)
                p[f"wing.{sd}"] = (0, 0, flap * (0.6 + 0.4 * S(3 * a)) * x)
            return p, (0, 0.008 * abs(S(a)), 0)

        return f

    return sk, b, {"idle": (1.8, idle), "eat": (2.2, eat), "walk": (0.55, gait(30, 0)), "run": (0.32, gait(46, 58))}


def penyu():
    J = {"hips": (None, A(0, 0.16, -0.1), A(0, 0.16, 0.2)), "head": ("hips", A(0, 0.15, 0.40), A(0, 0.17, 0.62)), "tail1": ("hips", A(0, 0.1, -0.42), A(0, 0.08, -0.54))}
    for sd, x in (("L", 1), ("R", -1)):
        J[f"fF.{sd}"] = ("hips", A(0.27 * x, 0.11, 0.26), A(0.62 * x, 0.05, 0.10))
        J[f"fB.{sd}"] = ("hips", A(0.22 * x, 0.10, -0.32), A(0.36 * x, 0.04, -0.50))
    sk = Skeleton(J)
    b = Body(sk)

    def shell(v, c):
        q = np.abs(fnoise(v * 6.5, 4, 1))
        return c * (0.62 + 0.9 * smooth(0.02, 0.16, q))[:, None]

    part(b, above(ell(A(0, 0.12, 0), A(0.355, 0.235, 0.455)), 0.10), 0.020, 900, rgb("#6d7a3c"), ["hips"], S_, mods=(shell,))
    part(b, ell(A(0, 0.115, 0), A(0.335, 0.075, 0.43)), 0.022, 260, rgb("#d9c48a"), ["hips"])
    skin = rgb("#7f9468")
    part(b, join(chain([A(0, 0.13, 0.36), A(0, 0.17, 0.50)], A(0.070, 0.062)), ell(A(0, 0.19, 0.56), A(0.078, 0.070, 0.095)), k=0.03), 0.014, 380, skin, ["head", "hips"], mods=(shell,), power=6)
    eyes(b, A(0, 0.19, 0.56), (0.066, 0.018, 0.038), 0.014)
    for sd, x in (("L", 1), ("R", -1)):
        for k, w in (("F", 0.095), ("B", 0.075)):
            p, q = J[f"f{k}.{sd}"][1], J[f"f{k}.{sd}"][2]
            f0 = chain([p, (p + q) / 2 + A(0, 0, 0.04 if k == "F" else 0), q], A(w * 0.75, w, w * 0.35))
            f = lambda v, f0=f0, y=(p[1] + q[1]) / 2: np.maximum(f0(v), np.abs(v[:, 1] - y + 0.0) - 0.035)
            f.box = f0.box
            part(b, f, 0.013, 260, skin, [f"f{k}.{sd}"], mods=(shell,))

    def walk(t):
        a = t * TAU
        p = {"head": (0, 6 * S(a), 0), "hips": (0, 4 * S(a), 0)}
        for sd, o, x in (("L", 0, 1), ("R", math.pi, -1)):
            p[f"fF.{sd}"] = eul(0, 34 * S(a + o) * x, 14 * max(0, C(a + o)) * x)
            p[f"fB.{sd}"] = eul(0, -24 * S(a + o) * x, 8 * max(0, -C(a + o)) * x)
        return p, (0, 0.012 * abs(S(a)), 0)

    return sk, b, {"idle": (3.0, lambda t: ({"head": (4 * S(t * TAU), 9 * S(t * TAU + 1), 0)}, (0, 0, 0))), "walk": (1.8, walk)}


def leaf(m, o, T, N, L, w, cols, lift=0.04, a=0.0, curl=0.0):
    """Sehelai bulu atau daun logam: empat baris, tulang tengah sedikit terangkat."""
    T, N = norm(A(*T)), norm(A(*N))
    B = norm(np.cross(N, T))
    o = A(*o)
    g, c = [], []
    for t, k, col in ((0.0, 0.62, cols[0]), (0.42, 1.0, cols[1]), (0.80, 0.74, cols[1] * 0.4 + cols[2] * 0.6), (1.0, 0.03, cols[2])):
        p = o + T * L * t + N * lift * math.sqrt(t) - A(0, curl * t * t, 0)
        g.append([p - B * w * 0.5 * k, p + N * w * 0.11 * k, p + B * w * 0.5 * k])
        c.append([col * 0.86, col * 1.08, col * 0.86])
    m.sheet(g, np.array(c), a)


def surface(f, o, d, far=1.6):
    """Titik dan normal permukaan SDF bila dilihat dari luar ke arah sumbu badan."""
    d = norm(A(*d))
    p = A(*o) + d * far
    for _ in range(48):
        s = float(f(p[None])[0])
        if s < 0.002:
            break
        p = p - d * s * 0.9
    e = np.eye(3) * 0.01
    n = norm(A(*[f((p + q)[None])[0] - f((p - q)[None])[0] for q in e]))
    return p, n


def coat(m, f, rows, per, axis, flow, L, w, cols, seed, lift=0.045, skip=None):
    """Lapisan bulu seperti sirap menutupi badan; axis(t) memberi titik sumbu dan dua arah melingkar."""
    r = np.random.default_rng(seed)
    for i in range(rows):
        t = i / max(1, rows - 1)
        o, u, v = axis(t)
        for k in range(per):
            a = (k + 0.5 * (i % 2)) / per * TAU + r.uniform(-0.05, 0.05)
            if skip and skip(t, a):
                continue
            p, n = surface(f, o, A(*u) * math.cos(a) + A(*v) * math.sin(a))
            fl = A(*flow(t))
            T = norm(fl - n * (fl @ n))
            j = r.uniform(0.86, 1.12)
            l, ww = (L(t), w(t)) if callable(L) else (L, w)
            c = cols(t)
            leaf(m, p - n * 0.012, T, n, l * r.uniform(0.92, 1.10), ww, [c[0] * j, c[1] * j, c[2] * j], lift)


def garuda():
    """Garuda: rajawali raksasa bermahkota emas yang bisa ditunggangi."""
    J = {"hips": (None, A(0, 1.55, -0.45), A(0, 1.65, 0.35)), "neck": ("hips", A(0, 1.85, 0.62), A(0, 2.35, 1.05)), "head": ("neck", A(0, 2.35, 1.05), A(0, 2.35, 1.55)), "tail1": ("hips", A(0, 1.55, -0.95), A(0, 1.45, -2.4))}
    for sd, x in (("L", 1), ("R", -1)):
        J[f"w1.{sd}"] = ("hips", A(0.36 * x, 1.86, 0.30), A(1.70 * x, 2.05, 0.20))
        J[f"w2.{sd}"] = (f"w1.{sd}", A(1.70 * x, 2.05, 0.20), A(3.20 * x, 2.00, 0.25))
        J[f"w3.{sd}"] = (f"w2.{sd}", A(3.20 * x, 2.00, 0.25), A(4.90 * x, 1.85, -0.30))
        J[f"up.{sd}"] = ("hips", A(0.28 * x, 1.28, -0.10), A(0.32 * x, 0.70, 0.05))
        J[f"lo.{sd}"] = (f"up.{sd}", A(0.32 * x, 0.70, 0.05), A(0.32 * x, 0.06, 0.0))
    sk = Skeleton(J)
    b = Body(sk)
    gold, amber, deep, wine = rgb("#a85c1a"), rgb("#cf8a2c"), rgb("#8a2318"), rgb("#3c131a")
    horn, claw = rgb("#c98a22"), rgb("#2a1c18")
    metal = rgb("#c9932e")
    f = join(ell(A(0, 1.55, -0.02), A(0.50, 0.50, 0.92)), ell(A(0, 1.60, 0.48), A(0.45, 0.54, 0.48)), chain([A(0, 1.82, 0.58), A(0, 2.12, 0.86), A(0, 2.36, 1.02)], A(0.40, 0.29, 0.22)), ell(A(0, 1.55, -0.78), A(0.33, 0.27, 0.48)), k=0.2)
    part(b, f, 0.050, 1700, gold * 0.62, ["hips", "neck", "head"], power=4)

    # Kepala rajawali: ubun-ubun rata, alis menonjol, muka krem.
    h = join(ell(A(0, 2.43, 1.12), A(0.205, 0.195, 0.29)), ell(A(0, 2.46, 1.24), A(0.165, 0.135, 0.18)), k=0.06)
    face = lambda v, c: np.where((v[:, 2] > 1.20)[:, None] & (v[:, 1] < 2.53)[:, None], CREAM * 0.94, amber)
    part(b, h, 0.026, 640, amber, ["head"], mods=(face,))
    m = Mesh()
    tip = rgb("#5a3216")
    path = [A(0, 2.445, 1.36), A(0, 2.475, 1.50), A(0, 2.43, 1.67), A(0, 2.31, 1.775), A(0, 2.17, 1.765)]
    m.tube(path[:4], A(0.114, 0.101, 0.074, 0.040), 10, horn, cap=False)
    m.tube(path[3:], A(0.040, 0.003), 10, tip)
    m.tube([A(0, 2.355, 1.36), A(0, 2.325, 1.52), A(0, 2.295, 1.62)], A(0.088, 0.055, 0.006), 8, horn * 0.72)
    for s in (-1, 1):
        n = (s, 0.02, 0.50)
        m.merge(disc(A(s * 0.158, 2.468, 1.312), 0.066, 0.058, n, NIGHT * 0.5, 0.012, 14, tilt=-0.25 * s))
        m.merge(disc(A(s * 0.166, 2.468, 1.316), 0.047, 0.043, n, rgb("#ffae1f"), 0.016, 14))
        m.merge(disc(A(s * 0.176, 2.470, 1.322), 0.023, 0.026, n, rgb("#120605"), 0.014, 10, 2))
        m.merge(disc(A(s * 0.183, 2.482, 1.332), 0.007, 0.008, n, rgb("#ffffff"), 0.014, 8, 1))
        m.tube([A(s * 0.055, 2.535, 1.440), A(s * 0.150, 2.548, 1.360), A(s * 0.222, 2.520, 1.200), A(s * 0.235, 2.470, 1.080)], A(0.026, 0.044, 0.036, 0.006), 7, deep * 0.9)
        # Lubang hidung di pangkal paruh.
        m.merge(disc(A(s * 0.094, 2.498, 1.500), 0.022, 0.012, (s, 0.45, 0.25), claw, 0.004, 8, 1))
    # Mahkota: tujuh daun emas mengelilingi ubun-ubun, permata di tengah.
    for k in range(-3, 4):
        q = k * 0.40
        o = A(math.sin(q) * 0.205, 2.455 + math.cos(q) * 0.150, 1.26 - abs(k) * 0.052)
        L = (0.36, 0.27, 0.21, 0.15)[abs(k)]
        leaf(m, o, (math.sin(q) * 0.62, 1.0, -0.34), (math.sin(q), 0.32, 0.95), L, 0.125, [metal * 0.75, metal, metal * 1.35], 0.012, ME)
        m.merge(disc(o + A(math.sin(q) * 0.012, 0.035, 0.022), 0.026, 0.026, (math.sin(q), 0.3, 0.95), RED if k % 2 == 0 else INDIGO, 0.018, 10))
    m.tube([A(math.sin(q) * 0.216, 2.452 + math.cos(q) * 0.150, 1.268 - abs(q) * 0.13) for q in np.linspace(-1.45, 1.45, 13)], 0.022, 6, metal, ME)
    # Sumping di belakang mata dan jambul panjang yang menyapu ke belakang.
    for s in (-1, 1):
        for k, (dy, L) in enumerate(((0.55, 0.30), (0.10, 0.36), (-0.35, 0.28))):
            leaf(m, A(s * 0.196, 2.455 - 0.035 * k, 1.05), (s * 0.55, dy, -0.80), (s, 0.1, 0.5), L, 0.120, [metal * 0.7, metal, metal * 1.3], 0.02, ME)
    for k in range(-2, 3):
        L = 0.98 - 0.12 * abs(k)
        leaf(m, A(k * 0.052, 2.585 - 0.012 * abs(k), 1.06), (k * 0.17, 0.50, -1.0), (k * 0.12, 1.0, 0.45), L, 0.150, [gold, deep, amber * 1.15], 0.05, 0.0, 0.16)
    b.mesh(m, "head")

    # Surai leher, sirap bulu badan, dan kalung.
    nd = norm(A(0, 0.52, 0.44))
    nv = norm(np.cross(A(1, 0, 0), nd))
    m = Mesh()
    ax = lambda t: (A(0, 2.34, 1.00) + (A(0, 1.86, 0.62) - A(0, 2.34, 1.00)) * t, (1, 0, 0), nv)
    coat(m, f, 6, 12, ax, lambda t: (0, -0.86, -0.42 + 0.1 * t), lambda t: 0.30 + 0.16 * t, lambda t: 0.150 + 0.075 * t, lambda t: [gold * 0.7, amber * (1.12 - 0.35 * t), rgb("#e9bd63") * (1 - t) + amber * t], 5, 0.06)
    b.mesh(m, "neck")
    m = Mesh()
    ax = lambda t: (A(0, 1.58, 0.74 - 1.62 * t), (1, 0, 0), (0, 1, 0))
    saddle = lambda t, a: 0.9 < a % TAU < 2.24 and 0.22 < t < 0.76
    coat(m, f, 9, 15, ax, lambda t: (0, -0.42 + 0.3 * t, -1), lambda t: 0.40, lambda t: 0.250 - 0.05 * t, lambda t: [wine, deep * 0.55 + gold * 0.45, amber], 8, 0.05, saddle)
    for k in range(-3, 4):
        a = k * 0.36
        p, n = surface(f, A(0, 1.80, 0.62), (math.sin(a), -0.42, math.cos(a)))
        T = A(0, -1, 0.1) - n * (A(0, -1, 0.1) @ n)
        leaf(m, p + n * 0.075, T, n, (0.40, 0.31, 0.25, 0.18)[abs(k)], 0.185, [metal * 0.7, metal, metal * 1.35], 0.03, ME)
        m.merge(disc(p + n * 0.110 + norm(T) * 0.07, 0.036, 0.036, n, RED if k % 2 == 0 else INDIGO, 0.022, 10))
    # Pelana kain merah berpinggir emas.
    arc = np.linspace(-1.18, 1.18, 13)
    m.sheet([[(math.sin(a) * 0.55, 1.57 + math.cos(a) * 0.57, z) for a in arc] for z in np.linspace(0.32, -0.46, 5)], RED * 0.9, CL, two=True)
    for z in (0.32, -0.46):
        m.tube([(math.sin(a) * 0.56, 1.57 + math.cos(a) * 0.58, z) for a in arc], 0.024, 5, metal, ME)
    for s in (-1, 1):
        m.tube([(math.sin(1.18) * 0.56 * s, 1.57 + math.cos(1.18) * 0.58, z) for z in (0.32, -0.46)], 0.024, 5, metal, ME)
    b.mesh(m, "hips")

    # Sayap: bulu primer panjang di ujung, sekunder di tengah, dan tiga lapis penutup di atas lengan.
    for sd, x in (("L", 1), ("R", -1)):
        knots = [A(0.30 * x, 1.84, 0.28), A(1.70 * x, 2.03, 0.20), A(3.20 * x, 1.985, 0.23), A(4.40 * x, 1.89, -0.03)]
        arm = chain(knots, A(0.20, 0.13, 0.09, 0.04))
        part(b, arm, 0.040, 420, gold * 0.6, [f"w1.{sd}", f"w2.{sd}", f"w3.{sd}"], power=6)
        for bone, x0, x1, n, L0, L1, sw in (("w1", 0.45, 1.75, 7, 1.20, 1.45, 0.02), ("w2", 1.75, 3.2, 8, 1.50, 1.72, 0.10), ("w3", 3.15, 4.75, 9, 1.90, 2.25, 0.55)):
            m = Mesh()
            y = lambda px: 1.86 + 0.17 * min(1.0, (px - 0.3) / 1.4) - 0.10 * max(0.0, (px - 3.0) / 1.5)
            for k in range(n):
                t = k / (n - 1)
                px = x0 + (x1 - x0) * t
                back = 0.25 * t if bone == "w3" else 0
                ang = sw * t * 1.6
                d = (math.sin(ang) * x, -0.03, -math.cos(ang))
                L = L0 + (L1 - L0) * t
                o = A(px * x, y(px) - 0.02 * k / n, 0.12 - back)
                cols = [deep, wine if bone == "w3" else deep, amber if bone == "w3" else wine]
                for nn, yy in (((0, 1, 0), 0.0), ((0, -1, 0), -0.02)):
                    leaf(m, o + A(0, yy, 0), d, nn, L, 0.300, cols if yy == 0 else [amber * 0.8, gold, deep], 0.0, 0.0, 0.05)
            for r, (z0, L, w_, cc) in enumerate(((-0.12, 0.98, 0.260, [wine, deep, gold]), (0.02, 0.66, 0.230, [deep, gold, amber]), (0.15, 0.42, 0.200, [gold, amber, rgb("#e9bd63")]))):
                nn_ = n + 1
                for k in range(nn_):
                    t = (k + 0.5 * (r % 2)) / nn_
                    px = x0 + (x1 - x0) * t
                    back = 0.25 * t if bone == "w3" else 0
                    ang = sw * t * 1.3
                    d = (math.sin(ang) * x, -0.06 - 0.05 * r, -math.cos(ang))
                    leaf(m, A(px * x, y(px) + 0.055 + 0.045 * r, z0 + 0.10 - back), d, (0, 1, 0.12), L, w_, cc, 0.02)
            # Tepi depan sayap dibalut bulu pendek supaya lengannya tidak terlihat polos.
            i0 = ("w1", "w2", "w3").index(bone)
            ax = lambda t, p=knots[i0], q=knots[i0 + 1]: (p + (q - p) * min(t, 0.96), (0, 0, 1), (0, 1, 0))
            rim = lambda t, a: math.cos(a) < -0.35
            coat(m, arm, 9, 7, ax, lambda t: (1.0 * x, 0, -0.42), lambda t: 0.36 - 0.05 * i0, lambda t: 0.190 - 0.03 * i0, lambda t: [deep, gold, amber], 21 + i0, 0.022, rim)
            b.mesh(m, f"{bone}.{sd}")
        # Kaki: celana bulu tebal, betis pendek bersisik, cakar gelap.
        kn, q = J[f"lo.{sd}"][1], J[f"lo.{sd}"][2]
        hip = J[f"up.{sd}"][1]
        fl = chain([hip, kn + A(0, 0.02, 0), kn + A(0, -0.18, -0.01)], A(0.27, 0.185, 0.10))
        part(b, fl, 0.045, 260, gold * 0.6, [f"up.{sd}", "hips"])
        m = Mesh()
        ax = lambda t, hip=hip, kn=kn: (hip + (kn + A(0, -0.06, 0) - hip) * t, (1, 0, 0), (0, 0, 1))
        coat(m, fl, 5, 9, ax, lambda t: (0, -1, -0.16), lambda t: 0.34, lambda t: 0.200 - 0.06 * t, lambda t: [wine, deep * (0.4 + 0.6 * t) + gold * (0.6 - 0.6 * t), amber], 11, 0.045)
        b.mesh(m, f"up.{sd}")
        m = Mesh()
        m.tube([kn + A(0, -0.06, 0), (kn + q) / 2, q + A(0, 0.03, 0)], A(0.098, 0.078, 0.088), 9, horn)
        for z in np.linspace(0.18, 0.46, 5):
            m.tube([A(q[0], z, -0.01 + 0.02), A(q[0], z + 0.030, 0.0 + 0.02)], A(0.097, 0.084), 9, horn * 0.86)
        for a, L in ((-0.62, 0.30), (0, 0.36), (0.62, 0.30), (math.pi, 0.24)):
            d = A(math.sin(a), 0, math.cos(a))
            m.tube([q + A(0, 0.03, 0), q + d * L * 0.55 + A(0, 0.055, 0), q + d * L + A(0, 0.03, 0)], A(0.066, 0.060, 0.046), 7, horn)
            m.tube([q + d * (L - 0.02) + A(0, 0.045, 0), q + d * (L + 0.10) + A(0, 0.035, 0), q + d * (L + 0.17) + A(0, -0.045, 0)], A(0.042, 0.030, 0.002), 6, claw)
        b.mesh(m, f"lo.{sd}")

    # Ekor: kipas panjang dengan mata bulu biru dan emas di ujungnya.
    m = Mesh()
    for k in range(9):
        a = (k - 4) * 0.145
        d = A(math.sin(a), 0.03 - 0.022 * abs(k - 4), -math.cos(a))
        o = A(a * 0.45, 1.56 - 0.006 * abs(k - 4), -0.92)
        L = 2.45 - 0.13 * abs(k - 4)
        for nn, yy in (((0, 1, 0), 0.0), ((0, -1, 0), -0.02)):
            leaf(m, o + A(0, yy, 0), d, nn, L, 0.270, [gold, deep, amber], 0.0, 0.0, 0.10)
        e = o + d * L * 0.84 + A(0, 0.022 - 0.07, 0)
        m.merge(disc(e, 0.082, 0.120, (0, 1, 0), metal, 0.016, 12, 2, tilt=-a))
        m.merge(disc(e + A(0, 0.010, 0), 0.050, 0.075, (0, 1, 0), INDIGO, 0.016, 12, 2, tilt=-a))
    for k in range(6):
        a = (k - 2.5) * 0.17
        leaf(m, A(a * 0.5, 1.66, -0.78), (math.sin(a), 0.0, -math.cos(a)), (0, 1, 0), 0.95, 0.240, [amber * 0.8, amber, deep], 0.03, 0.0, 0.06)
    b.mesh(m, "tail1")

    def wings(amp, base, fold=0.0):
        def f(t):
            a = t * TAU
            p = {"hips": (0, 0, 0), "neck": (-4 * S(a), 0, 0), "tail1": (5 * S(a - 0.8), 0, 0)}
            for sd, x in (("L", 1), ("R", -1)):
                p[f"w1.{sd}"] = eul(0, -40 * fold * x * -1, (base + amp * S(a)) * x)
                p[f"w2.{sd}"] = eul(0, 95 * fold * x * -1 * -1, (amp * 0.55 * S(a - 0.7) - base * 0.4) * x)
                p[f"w3.{sd}"] = eul(0, -100 * fold * x * -1, (amp * 0.75 * S(a - 1.3) - base * 0.4) * x)
                p[f"up.{sd}"] = (62 * (1 - fold), 0, 0)
                p[f"lo.{sd}"] = (-24 * (1 - fold), 0, 0)
            return p, (0, -0.10 * S(a) * (amp / 30), 0)

        return f

    def rest(t):
        # Pose lambang: kedua sayap terangkat ke belakang, bulunya menjuntai seperti tirai.
        a = t * TAU
        p = {"hips": (0, 0, 0), "tail1": (3 * S(a - 0.8), 0, 0)}
        for sd, x in (("L", 1), ("R", -1)):
            p[f"w1.{sd}"] = eul(-46, 12 * x, (34 + 2.0 * S(a)) * x)
            p[f"w2.{sd}"] = eul(-10, 16 * x, (12 + 1.5 * S(a - 0.6)) * x)
            p[f"w3.{sd}"] = eul(-8, 22 * x, (6 + 2.0 * S(a - 1.2)) * x)
        p["neck"] = (4 * S(t * TAU), 12 * S(t * TAU + 0.8), 0)
        p["head"] = (0, 10 * S(t * TAU + 0.8), 0)
        return p, (0, 0.02 * S(t * TAU), 0)

    return sk, b, {"idle": (3.2, rest), "glide": (2.8, wings(5, 7)), "flap": (0.95, wings(34, 6))}


ALL = {f.__name__: f for f in (kuda, kambing, kerbau, rusa, monyet, komodo, ayam, penyu, garuda)}

if __name__ == "__main__":
    out, names = sys.argv[1], sys.argv[2].split(",")
    pv = sys.argv[3] if len(sys.argv) > 3 else None
    objs, x = [], 0.0
    for i, nm in enumerate(names):
        if not pv or i == 0:
            reset()
        sk, b, clips = ALL[nm]()
        arm = sk.armature("rangka")
        o = b.build(nm, arm)
        print(nm, sum(len(p.vertices) - 2 for p in o.data.polygons), "segitiga", flush=True)
        if pv:
            arm.rotation_euler.z = 0.9
            arm.location.x = x
            x += 1.5 if nm != "garuda" else 5
            objs.append(o)
        else:
            for c, (d, f) in clips.items():
                bake_clip(sk, c, d, f)
            export(f"{out}/{nm}.glb", [arm, o], anim=True)
    if pv:
        g = "garuda" in names
        c = 0 if g else (x - 1.5) / 2
        preview(pv, objs, (1300, 560), (c, 1.7 if not g else 3.4, 7.2 if not g else 11), (c, 0.6 if not g else 1.8, 0), 24, fov=52)

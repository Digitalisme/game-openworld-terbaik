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


def garuda():
    """Garuda: burung raksasa emas dan merah yang bisa ditunggangi."""
    J = {"hips": (None, A(0, 1.55, -0.45), A(0, 1.65, 0.35)), "neck": ("hips", A(0, 1.85, 0.62), A(0, 2.35, 1.05)), "head": ("neck", A(0, 2.35, 1.05), A(0, 2.35, 1.55)), "tail1": ("hips", A(0, 1.55, -0.95), A(0, 1.45, -2.4))}
    for sd, x in (("L", 1), ("R", -1)):
        J[f"w1.{sd}"] = ("hips", A(0.36 * x, 1.86, 0.30), A(1.70 * x, 2.05, 0.20))
        J[f"w2.{sd}"] = (f"w1.{sd}", A(1.70 * x, 2.05, 0.20), A(3.20 * x, 2.00, 0.25))
        J[f"w3.{sd}"] = (f"w2.{sd}", A(3.20 * x, 2.00, 0.25), A(4.90 * x, 1.85, -0.30))
        J[f"up.{sd}"] = ("hips", A(0.26 * x, 1.25, -0.10), A(0.30 * x, 0.70, 0.05))
        J[f"lo.{sd}"] = (f"up.{sd}", A(0.30 * x, 0.70, 0.05), A(0.30 * x, 0.06, 0.0))
    sk = Skeleton(J)
    b = Body(sk)
    gold, deep = rgb("#d99a34"), rgb("#a8432a")
    f = join(ell(A(0, 1.55, 0.0), A(0.52, 0.55, 0.92)), ell(A(0, 1.66, 0.45), A(0.44, 0.50, 0.50)), chain([A(0, 1.80, 0.60), A(0, 2.15, 0.90), A(0, 2.38, 1.08)], A(0.36, 0.25, 0.21)), ell(A(0, 1.55, -0.75), A(0.32, 0.28, 0.45)), k=0.2)
    plume = lambda v, c: (c * (0.72 + 0.34 * np.abs(np.sin(v[:, 1] * 19 + np.sin(v[:, 2] * 13))))[:, None]) * np.where((v[:, 1] > 2.05)[:, None], A(1.25, 1.2, 1.1), 1.0)
    part(b, f, 0.050, 2200, gold, ["hips", "neck", "head"], mods=(plume,), power=4)
    part(b, join(ell(A(0, 2.42, 1.16), A(0.215, 0.215, 0.245)), k=0), 0.030, 500, CREAM, ["head"], mods=(plume,))
    m = Mesh()
    m.tube([A(0, 2.42, 1.33), A(0, 2.42, 1.55), A(0, 2.33, 1.70), A(0, 2.20, 1.72)], A(0.105, 0.085, 0.050, 0.004), 8, rgb("#e2a52c"))
    m.tube([A(0, 2.33, 1.33), A(0, 2.29, 1.52)], A(0.070, 0.015), 7, rgb("#b87a20"))
    for s in (-1, 1):
        m.merge(disc(A(s * 0.165, 2.48, 1.30), 0.050, 0.046, (s, 0.05, 0.62), rgb("#ff8a1e"), 0.020, 12))
        m.merge(disc(A(s * 0.180, 2.482, 1.315), 0.022, 0.026, (s, 0.05, 0.62), rgb("#150806"), 0.012, 10, 2))
        m.tube([A(s * 0.09, 2.60, 1.36), A(s * 0.20, 2.56, 1.24)], A(0.035, 0.018), 5, deep)
    for k in range(6):
        t = k / 5
        a = A(0, 2.56 + 0.10 * (1 - abs(t - 0.4)), 1.20 - 0.34 * t)
        d = A(0, 0.55 - 0.15 * t, -0.42 - 0.30 * t)
        m.sheet([[a - A(0.05, 0, 0), a + A(0.05, 0, 0)], [a + d * 0.6 - A(0.075, 0, 0), a + d * 0.6 + A(0.075, 0, 0)], [a + d - A(0.008, 0, 0), a + d + A(0.008, 0, 0)]], np.array([deep] * 2 + [RED * 1.1] * 2 + [GOLD * 1.3] * 2), two=True)
    b.mesh(m, "head")
    # Bulu sayap: primer panjang di ujung, sekunder di tengah.
    for sd, x in (("L", 1), ("R", -1)):
        part(b, chain([A(0.30 * x, 1.86, 0.30), A(1.70 * x, 2.05, 0.22), A(3.20 * x, 2.00, 0.25), A(4.40 * x, 1.90, -0.02)], A(0.22, 0.17, 0.12, 0.05)), 0.040, 700, gold, [f"w1.{sd}", f"w2.{sd}", f"w3.{sd}"], mods=(plume,), power=6)
        for bone, x0, x1, n, L0, L1, sw in (("w1", 0.45, 1.75, 7, 1.15, 1.35, 0.02), ("w2", 1.75, 3.2, 8, 1.40, 1.60, 0.10), ("w3", 3.15, 4.75, 9, 1.75, 2.05, 0.55)):
            m = Mesh()
            for k in range(n):
                t = k / (n - 1)
                px = x0 + (x1 - x0) * t
                L = L0 + (L1 - L0) * t
                o = A(px * x, 1.98 - 0.02 * k / n, 0.12 - (0.25 * t if bone == "w3" else 0))
                ang = sw * t * 1.6
                d = A(math.sin(ang) * x, -0.03, -math.cos(ang))
                w_ = 0.135
                sdv = A(math.cos(ang), 0, math.sin(ang) * x) * w_
                c0, c1, c2 = gold * 0.9, (RED * 0.95 if bone != "w1" else gold), rgb("#3a2226") if bone == "w3" else GOLD * 1.1
                m.sheet([[o - sdv, o + sdv], [o + d * L * 0.62 - sdv * 1.1, o + d * L * 0.62 + sdv * 1.1], [o + d * L - sdv * 0.35 - A(0, 0.03, 0), o + d * L + sdv * 0.35 - A(0, 0.03, 0)]], np.array([c0] * 2 + [c1] * 2 + [c2] * 2), two=True)
                o2 = o + A(0, 0.05, 0.05)
                m.sheet([[o2 - sdv * 0.9, o2 + sdv * 0.9], [o2 + d * L * 0.38 - sdv * 0.6, o2 + d * L * 0.38 + sdv * 0.6]], np.array([gold * 1.15] * 2 + [deep] * 2), two=True)
            b.mesh(m, f"{bone}.{sd}")
        m = Mesh()
        q = J[f"lo.{sd}"][2]
        m.tube([J[f"lo.{sd}"][1], q], A(0.085, 0.060), 7, rgb("#d9a83c"))
        for a in (-0.55, 0, 0.55, math.pi):
            m.tube([q, q + A(math.sin(a) * 0.24, -0.01, math.cos(a) * 0.24), q + A(math.sin(a) * 0.34, -0.05, math.cos(a) * 0.34)], A(0.050, 0.042, 0.005), 5, rgb("#d9a83c"))
        b.mesh(m, f"lo.{sd}")
        part(b, chain([J[f"up.{sd}"][1], J[f"up.{sd}"][2]], A(0.24, 0.10)), 0.040, 240, gold * 0.9, [f"up.{sd}", "hips"], mods=(plume,))
    m = Mesh()
    for k in range(9):
        a = (k - 4) * 0.135
        d = A(math.sin(a), 0.02 - 0.02 * abs(k - 4), -math.cos(a))
        o = A(a * 0.45, 1.55, -0.95)
        L = 2.15 - 0.08 * abs(k - 4)
        s2 = A(math.cos(a), 0, math.sin(a)) * 0.125
        m.sheet([[o - s2 * 0.6, o + s2 * 0.6], [o + d * L * 0.65 - s2, o + d * L * 0.65 + s2], [o + d * L - s2 * 0.4, o + d * L + s2 * 0.4]], np.array([gold] * 2 + [RED] * 2 + [GOLD * 1.3] * 2), two=True)
    b.mesh(m, "tail1")
    # Pelana.
    m = Mesh()
    m.sheet([[(math.sin(a) * 0.53, 1.58 + math.cos(a) * 0.56, z) for a in np.linspace(-1.5, 1.5, 11)] for z in np.linspace(0.30, -0.42, 5)], RED * 0.9, CL, two=True)
    b.mesh(m, "hips")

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
        p, o = wings(2.0, 6, 1.0)(t)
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

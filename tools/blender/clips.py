"""Klip animasi humanoid sebagai fungsi pose. Derajat; +x membungkuk ke depan, kaki/lengan ke depan = -x."""
import math

import numpy as np
from rig import eul

S, C, PI = math.sin, math.cos, math.pi
TAU = 2 * PI


def ez(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def key(t, *ks):
    """Interpolasi halus antar kunci (waktu, nilai...)."""
    if t <= ks[0][0]:
        return np.array(ks[0][1:], float)
    for a, b in zip(ks, ks[1:]):
        if t <= b[0]:
            k = ez((t - a[0]) / (b[0] - a[0]))
            return np.array(a[1:], float) * (1 - k) + np.array(b[1:], float) * k
    return np.array(ks[-1][1:], float)


def base(sw=0.0):
    """Lengan turun santai di sisi badan."""
    return {
        "upperarm.L": (0, 0, -30),
        "upperarm.R": (0, 0, 30),
        "forearm.L": (-14, 0, -8),
        "forearm.R": (-14, 0, 8),
        "hand.L": (0, 0, -4),
        "hand.R": (0, 0, 4),
    }


def idle(t):
    b = S(t * TAU)
    p = base()
    p.update({"hips": (1, 4, 0), "spine": (2 + b * 0.8, 0, 0), "chest": (2 + b * 1.6, -5, 0), "neck": (-1, 0, 0), "head": (-3 - b * 1.2, 3 * S(t * TAU + 1), 0)})
    p["upperarm.L"] = (4 + b * 2, 0, -29 - b)
    p["upperarm.R"] = (-3 + b * 2, 0, 30 + b)
    p["forearm.L"], p["forearm.R"] = (-20, 0, -8), (-24, 0, 8)
    p["thigh.L"], p["thigh.R"] = (-5, 0, 3), (3, 0, -3)
    p["shin.L"], p["shin.R"] = (6, 0, 0), (4, 0, 0)
    p["foot.L"], p["foot.R"] = (-1, 12, -3), (-6, -14, 3)
    return p, (0, -0.012 + 0.004 * b, 0)


def gait(t, stride, knee, lift, lean, arm, elbow, bounce, twist, roll=3.0, phase=0.0, air=0.0):
    """Siklus langkah umum untuk jalan, lari, dan lari kencang."""
    p = {}
    for sd, o, s in (("L", 0.0, 1), ("R", 0.5, -1)):
        a = (t + o + phase) * TAU
        sw = S(a)
        swing = max(0.0, C(a))
        p[f"thigh.{sd}"] = (-stride * sw - lift * swing + 2, 0, 2 * s)
        kb = knee * (0.10 + 0.90 * max(0.0, C(a + 0.55)) ** 1.3) + 0.30 * knee * max(0.0, -S(a)) ** 2
        p[f"shin.{sd}"] = (kb, 0, 0)
        p[f"foot.{sd}"] = (-8 + 26 * max(0.0, -S(a + 0.4)) - 12 * max(0.0, S(a)), 0, 0)
        p[f"upperarm.{sd}"] = (arm * sw + lean * 0.35, 0, -30 * s)
        p[f"forearm.{sd}"] = (-elbow - arm * 0.32 * max(0.0, -sw), 0, -10 * s)
        p[f"hand.{sd}"] = (0, 0, -6 * s)
    a = (t + phase) * TAU
    p["hips"] = (lean * 0.45, twist * S(a), roll * C(a))
    p["spine"] = (lean * 0.35, -twist * 0.7 * S(a), -roll * 0.6 * C(a))
    p["chest"] = (lean * 0.30, -twist * 1.3 * S(a), -roll * 0.5 * C(a))
    p["neck"] = (-lean * 0.35, twist * 0.5 * S(a), 0)
    p["head"] = (-lean * 0.55, twist * 0.5 * S(a), 0)
    return p, (0, bounce * (abs(S(a)) ** 1.0 - 0.6) - air, 0)


walk = lambda t: gait(t, 25, 46, 8, 4, 22, 18, 0.026, 6, 3.0)
run = lambda t: gait(t, 42, 92, 22, 14, 44, 72, 0.055, 9, 4.0, air=0.02)
sprint = lambda t: gait(t, 54, 112, 30, 24, 62, 84, 0.075, 11, 4.5, air=0.035)


def jump(t):
    k = key(t, (0, 0.55), (0.16, 1), (1, 0.75))[0]
    p = {
        "hips": (6, 0, 0), "spine": (-4, 0, 0), "chest": (-7, 0, 0), "head": (-6, 0, 0),
        "upperarm.L": (-60 * k, 0, 12), "upperarm.R": (-52 * k, 0, -12), "forearm.L": (-42, 0, -8), "forearm.R": (-46, 0, 8),
        "thigh.L": (-58 * k, 0, 4), "shin.L": (74 * k, 0, 0), "foot.L": (18, 0, 0), "thigh.R": (12 * k, 0, -3), "shin.R": (28 * k, 0, 0), "foot.R": (32, 0, 0),
    }
    return p, (0, 0, 0)


def fall(t):
    b = S(t * TAU)
    p = {
        "hips": (8, 0, 0), "spine": (4, 0, 0), "chest": (2, 0, 0), "head": (6, 0, 0),
        "upperarm.L": (-16 + 6 * b, 0, 42 + 7 * b), "upperarm.R": (-16 - 6 * b, 0, -42 + 7 * b), "forearm.L": (-34, 0, 12), "forearm.R": (-34, 0, -12),
        "thigh.L": (-34 + 5 * b, 0, 7), "shin.L": (52, 0, 0), "foot.L": (24, 0, 0), "thigh.R": (-10 - 5 * b, 0, -7), "shin.R": (38, 0, 0), "foot.R": (28, 0, 0),
    }
    return p, (0, 0, 0)


def land(t):
    k = key(t, (0, 0.8), (0.22, 1), (1, 0))[0]
    q, _ = idle(0)
    p = dict(q)
    p.update({
        "hips": (24 * k, 4, 0), "spine": (18 * k + 2, 0, 0), "chest": (10 * k + 2, -4, 0), "head": (-26 * k - 3, 0, 0),
        "thigh.L": (-72 * k - 5, 0, 6), "shin.L": (102 * k + 6, 0, 0), "foot.L": (-30 * k, 10, 0), "thigh.R": (-60 * k, 0, -8), "shin.R": (98 * k, 0, 0), "foot.R": (-36 * k, -12, 0),
        "upperarm.L": (28 * k, 0, -30 + 42 * k), "upperarm.R": (28 * k, 0, 30 - 42 * k),
    })
    return p, (0, -0.24 * k - 0.012, 0)


def glide(t):
    b = S(t * TAU)
    p = {
        "hips": (34 + 2 * b, 0, 2 * b), "spine": (2, 0, 0), "chest": (-6, 0, 0), "neck": (-8, 0, 0), "head": (-20, 0, 0),
        "upperarm.L": (-92, 0, 66), "upperarm.R": (-92, 0, -66), "forearm.L": (-20, 0, 8), "forearm.R": (-20, 0, -8), "hand.L": (-16, 0, 0), "hand.R": (-16, 0, 0),
        "thigh.L": (14 + 5 * b, 0, 4), "shin.L": (26 + 6 * b, 0, 0), "foot.L": (42, 0, 0), "thigh.R": (22 - 5 * b, 0, -4), "shin.R": (34 - 6 * b, 0, 0), "foot.R": (42, 0, 0),
    }
    return p, (0, 0.01 * b, 0)


def climb(t):
    a = t * TAU
    p = {"hips": (4, 0, 5 * S(a)), "spine": (4, 0, -4 * S(a)), "chest": (2, 7 * S(a), -4 * S(a)), "head": (-20, 0, 0)}
    for sd, o, s in (("L", 0, 1), ("R", PI, -1)):
        k = 0.5 + 0.5 * S(a + o)
        p[f"upperarm.{sd}"] = (-104 - 52 * k, 0, 24 * s)
        p[f"forearm.{sd}"] = (-78 + 56 * k, 0, 0)
        p[f"hand.{sd}"] = (-20, 0, 0)
        j = 0.5 + 0.5 * S(a + o + PI)
        p[f"thigh.{sd}"] = (-34 - 52 * j, 0, 20 * s)
        p[f"shin.{sd}"] = (56 + 44 * j, 0, 0)
        p[f"foot.{sd}"] = (-4, 0, 0)
    return p, (0, 0.05 * abs(S(a)), 0.02)


def swim(t):
    a = t * TAU
    p = {"hips": (74, 8 * S(a), 0), "spine": (-6, 0, 0), "chest": (-10, 10 * S(a), 0), "neck": (-20, 0, 0), "head": (-34, -8 * S(a), 0)}
    for sd, o, s in (("L", 0, 1), ("R", PI, -1)):
        k = a + o
        p[f"upperarm.{sd}"] = eul(-96 - 78 * C(k), 0, 0) @ eul(0, 0, (18 + 26 * S(k)) * s)
        p[f"forearm.{sd}"] = (-26 - 34 * max(0, S(k)), 0, 0)
        p[f"thigh.{sd}"] = (-4 + 17 * S(2 * a + o), 0, 3 * s)
        p[f"shin.{sd}"] = (16 + 12 * S(2 * a + o - 0.9), 0, 0)
        p[f"foot.{sd}"] = (48, 0, 0)
    return p, (0, 0.26, 0)


def tread(t):
    a = t * TAU
    p = {"hips": (10, 0, 0), "spine": (0, 0, 0), "chest": (-4, 0, 0), "head": (-10, 0, 0)}
    for sd, o, s in (("L", 0, 1), ("R", PI, -1)):
        p[f"upperarm.{sd}"] = (-34 + 10 * S(a), 24 * s * C(a), 18 * s)
        p[f"forearm.{sd}"] = (-34, 0, 14 * s)
        p[f"thigh.{sd}"] = (-34 + 22 * S(a + o), 0, 9 * s)
        p[f"shin.{sd}"] = (54 + 20 * C(a + o), 0, 0)
        p[f"foot.{sd}"] = (24, 0, 0)
    return p, (0, 0.02 * S(a * 2), 0)


def roll(t):
    k = key(t, (0, 0), (0.18, 1), (0.72, 1), (1, 0))[0]
    p = {
        "hips": eul(360 * ez(t * 1.04)), "spine": (34 * k, 0, 0), "chest": (32 * k, 0, 0), "neck": (22 * k, 0, 0), "head": (26 * k, 0, 0),
        "upperarm.L": (-62 * k, 0, -30 + 20 * k), "upperarm.R": (-62 * k, 0, 30 - 20 * k), "forearm.L": (-96 * k - 14, 0, 0), "forearm.R": (-96 * k - 14, 0, 0),
        "thigh.L": (-112 * k, 0, 0), "thigh.R": (-104 * k, 0, 0), "shin.L": (124 * k, 0, 0), "shin.R": (118 * k, 0, 0), "foot.L": (20 * k, 0, 0), "foot.R": (20 * k, 0, 0),
    }
    return p, (0, -0.38 * k, 0)


def slash(t, ks):
    """Tebasan: tiap kunci = waktu, putar badan, angkat lengan, ayun samping, siku, condong."""
    tw, up, side, el, lean = key(t, *ks)
    p = {
        "hips": (lean * 0.5, tw * 0.45, 0), "spine": (lean * 0.4, tw * 0.30, 0), "chest": (lean * 0.3, tw * 0.45, 0), "neck": (0, -tw * 0.35, 0), "head": (-lean * 0.7, -tw * 0.5, 0),
        "upperarm.R": eul(0, side, 0) @ eul(up, 0, 0) @ eul(0, 0, -8), "forearm.R": (el, 0, 0), "hand.R": (-30, 0, 0),
        "upperarm.L": (18 - tw * 0.3, 0, -6), "forearm.L": (-62, 0, 0),
        "thigh.L": (-34 - lean * 0.6, 0, 6), "shin.L": (40, 0, 0), "foot.L": (-10, 8, 0), "thigh.R": (20, 0, -8), "shin.R": (26, 0, 0), "foot.R": (10, -20, 0),
    }
    return p, (0, -0.07, 0.02)


atk1 = lambda t: slash(t, [(0, 46, -120, 40, -70, 0), (0.24, 58, -140, 50, -80, -4), (0.46, -34, -58, -46, -14, 14), (0.72, -46, -40, -62, -22, 14), (1, -30, -30, -40, -40, 8)])
atk2 = lambda t: slash(t, [(0, -40, -60, -66, -52, 6), (0.22, -56, -78, -80, -66, 6), (0.44, 40, -84, 46, -12, 14), (0.72, 56, -80, 66, -20, 12), (1, 34, -60, 44, -46, 6)])


def atk3(t):
    up, el, lean, y = key(t, (0, -120, -80, -4, 0), (0.34, -196, -74, -20, 0.10), (0.48, -70, -8, 40, -0.14), (0.74, -56, -14, 44, -0.17), (1, -34, -40, 16, -0.05))
    p = {
        "hips": (lean * 0.5, 0, 0), "spine": (lean * 0.4, 0, 0), "chest": (lean * 0.4, 0, 0), "head": (-lean * 0.8, 0, 0),
        "upperarm.R": eul(up, 0, 0) @ eul(0, 0, 14), "forearm.R": (el, 0, 0), "hand.R": (-26, 0, 0), "upperarm.L": eul(up, 0, 0) @ eul(0, 0, -14), "forearm.L": (el, 0, 0), "hand.L": (-26, 0, 0),
        "thigh.L": (-46 - lean * 0.5, 0, 6), "shin.L": (54 + lean * 0.4, 0, 0), "foot.L": (-10, 0, 0), "thigh.R": (22, 0, -6), "shin.R": (34, 0, 0), "foot.R": (12, 0, 0),
    }
    return p, (0, y, 0.03)


def spin(t):
    a = key(t, (0, -50), (0.18, -70), (0.80, 360), (1, 360))[0]
    k = key(t, (0, 0.3), (0.2, 1), (0.8, 1), (1, 0))[0]
    p = {
        "hips": eul(8 * k, a, 0), "spine": (6 * k, 0, 0), "chest": (4 * k, 18 * k, 0), "head": (-10 * k, 0, 0),
        "upperarm.R": eul(0, -26, 0) @ eul(-84 * k, 0, 0) @ eul(0, 0, 0), "forearm.R": (-8, 0, 0), "hand.R": (-34, 0, 0), "upperarm.L": (-20 * k, 0, 32 * k - 30), "forearm.L": (-40, 0, 0),
        "thigh.L": (-34 * k, 0, 10), "shin.L": (52 * k, 0, 0), "foot.L": (-14, 0, 0), "thigh.R": (-14 * k, 0, -14), "shin.R": (48 * k, 0, 0), "foot.R": (-20 * k, 0, 0),
    }
    return p, (0, -0.12 * k, 0)


def plunge(t):
    b = S(t * TAU)
    p = {
        "hips": (30, 0, 0), "spine": (12, 0, 0), "chest": (8, 0, 0), "head": (6, 0, 0),
        "upperarm.R": eul(-128 + 2 * b, 0, 0) @ eul(0, 0, 16), "forearm.R": (-48, 0, 0), "hand.R": (34, 0, 0), "upperarm.L": eul(-128, 0, 0) @ eul(0, 0, -16), "forearm.L": (-48, 0, 0), "hand.L": (34, 0, 0),
        "thigh.L": (-66, 0, 6), "shin.L": (100, 0, 0), "foot.L": (34, 0, 0), "thigh.R": (-30, 0, -6), "shin.R": (92, 0, 0), "foot.R": (34, 0, 0),
    }
    return p, (0, 0, 0)


def hit(t):
    k = key(t, (0, 0.5), (0.2, 1), (1, 0))[0]
    p = base()
    p.update({"hips": (-14 * k, 0, 0), "spine": (-16 * k, 0, 0), "chest": (-12 * k, 0, 0), "head": (24 * k, 0, 0), "upperarm.L": (-44 * k, 0, 14 * k - 30), "upperarm.R": (-44 * k, 0, 30 - 14 * k), "forearm.L": (-52 * k, 0, 0), "forearm.R": (-52 * k, 0, 0), "thigh.L": (-22 * k, 0, 5), "shin.L": (28 * k, 0, 0), "thigh.R": (12 * k, 0, -5), "shin.R": (32 * k, 0, 0)})
    return p, (0, -0.05 * k, -0.04 * k)


def dead(t):
    a, y, k = key(t, (0, 0, 0, 0), (0.22, -20, -0.10, 0.5), (0.62, -86, -0.66, 1), (0.74, -82, -0.62, 1), (1, -86, -0.66, 1))
    p = {
        "hips": (a, 0, 0), "spine": (-6 * k, 0, 0), "chest": (-4 * k, 0, 0), "head": (14 * k, 16 * k, 0),
        "upperarm.L": (-24 * k, 0, 48 * k - 30), "upperarm.R": (-18 * k, 0, 30 - 58 * k), "forearm.L": (-18, 0, 0), "forearm.R": (-38 * k, 0, 0),
        "thigh.L": (-22 * k, 0, 8 * k), "shin.L": (30 * k, 0, 0), "thigh.R": (-6 * k, 0, -10 * k), "shin.R": (14 * k, 0, 0), "foot.L": (24 * k, 0, 0), "foot.R": (24 * k, 0, 0),
    }
    return p, (0, y, -0.1 * k)


def mantle(t):
    u, f = key(t, (0, 1, 0), (0.55, 0.35, 0.8), (1, 0, 0))
    p = {
        "hips": (16 + 24 * f, 0, 0), "spine": (12 * f, 0, 0), "chest": (6, 0, 0), "head": (-26, 0, 0),
        "upperarm.L": (-150 * u - 20 * f, 0, -8), "upperarm.R": (-150 * u - 20 * f, 0, 8), "forearm.L": (-34, 0, 0), "forearm.R": (-34, 0, 0),
        "thigh.L": (-88 * f - 20 * u, 0, 6), "shin.L": (104 * f + 30 * u, 0, 0), "thigh.R": (-10 * u, 0, -6), "shin.R": (40 * u + 30 * f, 0, 0),
    }
    return p, (0, -0.08 * f, 0)


def ride(t):
    b = S(t * TAU)
    p = {"hips": (6 + 2 * b, 0, 0), "spine": (4 - 2 * b, 0, 0), "chest": (4, 0, 0), "head": (-8, 0, 0)}
    for sd, s in (("L", 1), ("R", -1)):
        p[f"upperarm.{sd}"] = (-34 + 3 * b, 0, -22 * s)
        p[f"forearm.{sd}"] = (-52 - 4 * b, 0, 10 * s)
        p[f"thigh.{sd}"] = eul(-64, 0, 0) @ eul(0, 0, 34 * s)
        p[f"shin.{sd}"] = (74, 0, 0)
        p[f"foot.{sd}"] = (-12, 16 * s, 0)
    return p, (0, 0.02 * abs(b), 0)


def sail(t):
    b = S(t * TAU)
    p = {
        "hips": (4, 14, 2 * b), "spine": (4, 0, -2 * b), "chest": (0, -8, 0), "head": (-6, -6, 0),
        "upperarm.R": (-58, 0, -18), "forearm.R": (-34, 0, 0), "upperarm.L": (24, 0, 14), "forearm.L": (-20, 0, 0),
        "thigh.L": (-22, 0, 12), "shin.L": (28, 0, 0), "foot.L": (-6, 10, -8), "thigh.R": (10, 0, -14), "shin.R": (22, 0, 0), "foot.R": (-26, -20, 10),
    }
    return p, (0, -0.05, 0)


def cast(t):
    k = key(t, (0, 0), (0.28, 1), (0.72, 1), (1, 0))[0]
    p = base()
    p.update({
        "hips": (-4 * k, 0, 0), "spine": (-8 * k, 0, 0), "chest": (-10 * k, 0, 0), "head": (-18 * k, 0, 0),
        "upperarm.L": eul(-150 * k, 0, 0) @ eul(0, 0, -30 + 52 * k), "upperarm.R": eul(-150 * k, 0, 0) @ eul(0, 0, 30 - 52 * k), "forearm.L": (-24, 0, 0), "forearm.R": (-24, 0, 0),
        "thigh.L": (-6, 0, 7 * k), "thigh.R": (2, 0, -7 * k),
    })
    return p, (0, 0.04 * k, 0)


def sit(t):
    b = S(t * TAU)
    p = {"hips": (-4, 0, 0), "spine": (6 + b, 0, 0), "chest": (6 + b, 0, 0), "head": (-4 - b, 4 * S(t * TAU + 1), 0)}
    for sd, s in (("L", 1), ("R", -1)):
        p[f"thigh.{sd}"] = eul(-86, 0, 0) @ eul(0, 0, 0) @ eul(0, 0, 44 * s)
        p[f"shin.{sd}"] = eul(0, 0, 0) @ eul(112, 0, 0)
        p[f"foot.{sd}"] = (30, 0, 0)
        p[f"upperarm.{sd}"] = (-26, 0, -20 * s)
        p[f"forearm.{sd}"] = (-42, 20 * s * -1, 0)
    return p, (0, -0.62, 0)


def talk(t):
    b, d = S(t * TAU), S(2 * t * TAU + 0.6)
    p, o = idle(t)
    p["upperarm.R"] = (-28 - 8 * b, 0, 14)
    p["forearm.R"] = (-76 - 14 * d, 0, -6)
    p["hand.R"] = (-10 * d, 0, 0)
    p["head"] = (-3 + 3 * d, 5 * b, 2 * b)
    return p, o


def wave(t):
    d = S(3 * t * TAU)
    p, o = idle(t)
    p["upperarm.R"] = eul(-20, 0, 0) @ eul(0, 0, -98)
    p["forearm.R"] = eul(0, 0, -44 + 22 * d)
    p["head"] = (-6, 0, 4)
    return p, o


# ---- musuh ----
def t_idle(t):
    b, d = S(t * TAU), S(2 * t * TAU)
    p = {"hips": (16, 6 * b, 0), "spine": (12, 0, 0), "chest": (8, -8 * b, 0), "head": (-24, 14 * b, 5 * d)}
    for sd, s in (("L", 1), ("R", -1)):
        p[f"upperarm.{sd}"] = (-6 + 5 * d, 0, (-14 + 3 * b) * s)
        p[f"forearm.{sd}"] = (-52, 0, 0)
        p[f"thigh.{sd}"] = (-38, 0, 14 * s)
        p[f"shin.{sd}"] = (56, 0, 0)
        p[f"foot.{sd}"] = (-30, 12 * s, -8 * s)
    return p, (0, -0.10 + 0.012 * d, 0)


def t_run(t):
    p, o = gait(t, 46, 96, 24, 30, 26, 74, 0.07, 14, 7)
    p["upperarm.L"], p["upperarm.R"] = (26 + 20 * S(t * TAU), 0, 6), (26 - 20 * S(t * TAU), 0, -6)
    p["head"] = (-32, 0, 8 * S(t * TAU))
    return p, (0, o[1] - 0.08, 0)


def t_alert(t):
    k = key(t, (0, 0), (0.25, 1), (0.7, 1), (1, 0.3))[0]
    p, _ = t_idle(0)
    p.update({"hips": (-6 * k, 0, 0), "spine": (-10 * k, 0, 0), "chest": (-8 * k, 0, 0), "head": (-6, 0, 12 * S(t * 40) * k)})
    p["upperarm.L"], p["upperarm.R"] = (-30, 0, 60 * k), (-30, 0, -60 * k)
    return p, (0, 0.10 * k - 0.06, 0)


def t_windup(t):
    k = ez(t * 1.6)
    p, _ = t_idle(0)
    p.update({"hips": (4, 34 * k, 0), "chest": (-6 * k, 26 * k, 0), "head": (-14, -40 * k, 0), "upperarm.R": eul(-150 * k, 0, 0) @ eul(0, 0, 4), "forearm.R": (-70, 0, 0), "upperarm.L": (-46 * k, 0, -8)})
    return p, (0, -0.10 - 0.05 * k, -0.06 * k)


def t_strike(t):
    p, o = slash(t, [(0, 40, -150, 30, -60, 0), (0.42, -34, -46, -34, -8, 34), (1, -30, -30, -40, -30, 24)])
    return p, (0, -0.12, 0.05)


def t_cast(t):
    k = ez(t * 1.5)
    b = S(t * 5 * TAU) * k
    p, _ = t_idle(0)
    p.update({"hips": (-4 * k, 0, 0), "chest": (-12 * k, 0, 0), "head": (-10, 0, 4 * b)})
    for sd, s in (("L", 1), ("R", -1)):
        p[f"upperarm.{sd}"] = eul(-128 * k + 4 * b, 0, 0) @ eul(0, 0, 10 * s)
        p[f"forearm.{sd}"] = (-46, 0, -26 * s)
    return p, (0, -0.04 + 0.08 * k, 0)


def t_throw(t):
    a, lean = key(t, (0, -140, -10), (0.35, -56, 24), (1, -30, 12))
    p, _ = t_idle(0)
    p.update({"hips": (lean, 0, 0), "chest": (lean * 0.6, 0, 0), "head": (-lean, 0, 0)})
    for sd, s in (("L", 1), ("R", -1)):
        p[f"upperarm.{sd}"] = eul(a, 0, 0) @ eul(0, 0, 6 * s)
        p[f"forearm.{sd}"] = (-12, 0, 0)
    return p, (0, -0.06, 0.05)


# ---- raksasa ----
def b_idle(t):
    b = S(t * TAU)
    p = {"hips": (10, 0, 0), "spine": (8 + 2 * b, 0, 0), "chest": (10 + 3 * b, 0, 0), "head": (-22 - 3 * b, 6 * S(t * TAU + 1), 0)}
    for sd, s in (("L", 1), ("R", -1)):
        p[f"upperarm.{sd}"] = (4 + 2 * b, 0, (-8 + 3 * b) * s)
        p[f"forearm.{sd}"] = (-34, 0, 0)
        p[f"thigh.{sd}"] = (-22, 0, 12 * s)
        p[f"shin.{sd}"] = (32, 0, 0)
        p[f"foot.{sd}"] = (-18, 14 * s, -8 * s)
    return p, (0, -0.05 + 0.012 * b, 0)


def b_walk(t):
    p, o = gait(t, 30, 44, 14, 16, 20, 34, 0.045, 12, 8)
    for sd, s in (("L", 1), ("R", -1)):
        x, y, z = p[f"upperarm.{sd}"]
        p[f"upperarm.{sd}"] = (x, y, -8 * s)
    return p, (0, o[1] - 0.05, 0)


def b_slam_up(t):
    k = ez(t * 1.35)
    p, _ = b_idle(0)
    p.update({"hips": (-6 * k, 0, 0), "spine": (-12 * k, 0, 0), "chest": (-16 * k, 0, 0), "head": (4, 0, 0)})
    for sd, s in (("L", 1), ("R", -1)):
        p[f"upperarm.{sd}"] = eul(-196 * k, 0, 0) @ eul(0, 0, 10 * s)
        p[f"forearm.{sd}"] = (-44, 0, 0)
    return p, (0, 0.03 * k, -0.04 * k)


def b_slam(t):
    a, lean, y = key(t, (0, -190, -20, 0), (0.24, -64, 58, -0.20), (0.7, -60, 60, -0.21), (1, -52, 52, -0.18))
    p, _ = b_idle(0)
    p.update({"hips": (lean * 0.55, 0, 0), "spine": (lean * 0.45, 0, 0), "chest": (lean * 0.4, 0, 0), "head": (-lean * 0.8, 0, 0)})
    for sd, s in (("L", 1), ("R", -1)):
        p[f"upperarm.{sd}"] = eul(a, 0, 0) @ eul(0, 0, 8 * s)
        p[f"forearm.{sd}"] = (-6, 0, 0)
        p[f"thigh.{sd}"] = (-52 * max(0, lean) / 58 - 20, 0, 14 * s)
        p[f"shin.{sd}"] = (58 * max(0, lean) / 58 + 28, 0, 0)
    return p, (0, y, 0.05)


def b_weak(t):
    b = S(t * TAU * 1.5)
    p, _ = b_slam(1)
    p["head"] = (4 + 5 * b, 5 * b, 0)
    p["chest"] = (22 + 3 * b, 0, 0)
    return p, (0, -0.19 + 0.008 * b, 0.05)


def b_sweep_up(t):
    k = ez(t * 1.4)
    p, _ = b_idle(0)
    p.update({"hips": (6, 32 * k, 0), "spine": (4, 22 * k, 0), "chest": (0, 26 * k, 0), "head": (-14, -56 * k, 0), "upperarm.R": eul(0, 40 * k, 0) @ eul(-70 * k, 0, 0) @ eul(0, 0, -40 * k), "forearm.R": (-28, 0, 0)})
    return p, (0, -0.08 * k, 0)


def b_sweep(t):
    a = key(t, (0, 78), (0.42, -92), (1, -84))[0]
    p, _ = b_idle(0)
    p.update({"hips": (12, a * 0.42, 0), "spine": (8, a * 0.30, 0), "chest": (8, a * 0.32, 0), "head": (-16, -a * 0.5, 0), "upperarm.R": eul(0, a * 0.5, 0) @ eul(-74, 0, 0) @ eul(0, 0, -10), "forearm.R": (-8, 0, 0)})
    return p, (0, -0.10, 0)


def b_roar(t):
    k = key(t, (0, 0), (0.22, 1), (0.80, 1), (1, 0))[0]
    sh = S(t * 60) * k
    p, _ = b_idle(0)
    p.update({"hips": (-8 * k, 0, 0), "spine": (-14 * k, sh, 0), "chest": (-18 * k, 0, sh), "head": (-26 * k + sh, 0, 0)})
    for sd, s in (("L", 1), ("R", -1)):
        p[f"upperarm.{sd}"] = (-24 * k, 0, 56 * k * s)
        p[f"forearm.{sd}"] = (-66 * k - 20, 0, 0)
    return p, (0, 0.02 * k, 0)


CLIPS = {
    "idle": (2.6, idle), "walk": (0.94, walk), "run": (0.62, run), "sprint": (0.50, sprint), "jump": (0.5, jump), "fall": (0.7, fall), "land": (0.34, land), "glide": (1.8, glide),
    "climb": (0.95, climb), "swim": (1.15, swim), "tread": (1.6, tread), "roll": (0.52, roll), "atk1": (0.42, atk1), "atk2": (0.42, atk2), "atk3": (0.64, atk3), "spin": (0.66, spin),
    "plunge": (0.5, plunge), "hit": (0.42, hit), "dead": (1.1, dead), "mantle": (0.36, mantle), "ride": (0.6, ride), "sail": (2.4, sail), "cast": (0.6, cast), "sit": (3.0, sit),
    "talk": (2.4, talk), "wave": (1.6, wave),
    "t_idle": (1.7, t_idle), "t_run": (0.52, t_run), "t_alert": (0.55, t_alert), "t_windup": (0.5, t_windup), "t_strike": (0.32, t_strike), "t_cast": (0.85, t_cast), "t_throw": (0.4, t_throw),
    "b_idle": (2.8, b_idle), "b_walk": (1.15, b_walk), "b_slam_up": (1.0, b_slam_up), "b_slam": (0.55, b_slam), "b_weak": (2.0, b_weak), "b_sweep_up": (0.9, b_sweep_up), "b_sweep": (0.55, b_sweep), "b_roar": (2.4, b_roar),
}

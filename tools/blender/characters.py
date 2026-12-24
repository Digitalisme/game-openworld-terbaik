"""Pemain, warga, gerombolan topeng, dan Buto Kala. Semua dipahat dengan SDF."""
import math
import sys

import numpy as np
from clips import CLIPS
from lib import *
from rig import Body, Skeleton, bake_clip, humanoid
from sdf import *

W, S_, CL, GL, ME, TH, WV = (cls(k) for k in (WOOD, STONE, CLOTH, GLOW, METAL, THATCH, WOVEN))
SKIN, HAIR = rgb("#c4825a"), rgb("#251915")
RED, CREAM, GOLD, INDIGO = rgb("#c23a2c"), rgb("#efe4cc"), rgb("#dba23c"), rgb("#2f5482")
SOGA, NIGHT, LEAF, PLUM = rgb("#96552e"), rgb("#2f2a30"), rgb("#4f7a44"), rgb("#84375a")


def tint(v, col, *mods):
    c = np.tile(np.asarray(col, float), (len(v), 1))
    for m in mods:
        c = m(v, c)
    return c


def shade_y(y0, y1, k):
    """Gelapkan lembut di bagian bawah."""
    return lambda v, c: c * (k + (1 - k) * smooth(y0, y1, v[:, 1]))[:, None]


def part(b, f, res, tris, col, bones, a=0.0, mods=(), **kw):
    v, t, n = polygonize(f, res, tris)
    b.add(v, t, n, tint(v, col, *mods), a, bones, **kw)
    return v


def disc(c, rx, ry_, nrm, col, bulge=0.004, seg=16, rings=3, top=1.0, bot=1.0, tilt=0.0):
    """Cakram lonjong cembung untuk mata dan pipi."""
    m = Mesh()
    nrm = norm(nrm)
    x = norm(np.cross((0, 1, 0), nrm))
    y = np.cross(nrm, x)
    ct, st = math.cos(tilt), math.sin(tilt)
    x, y = x * ct + y * st, y * ct - x * st
    v, n = [np.asarray(c, float) + nrm * bulge], [nrm]
    for r in range(1, rings + 1):
        q = r / rings
        for k in range(seg):
            a = k / seg * TAU
            sy = math.sin(a) * (top if math.sin(a) > 0 else bot)
            d = x * math.cos(a) * rx * q + y * sy * ry_ * q
            v.append(np.asarray(c, float) + d + nrm * bulge * (1 - q * q))
            n.append(norm(nrm + d / max(rx, ry_) * 0.35))
    f = [(0, 1 + k, 1 + (k + 1) % seg) for k in range(seg)]
    for r in range(rings - 1):
        for k in range(seg):
            a, b = 1 + r * seg + k, 1 + r * seg + (k + 1) % seg
            f.append((a, a + seg, b + seg, b))
    m.add(v, f, col, n)
    return m


def face(b, hd, s, iris=rgb("#3a2115"), brow=HAIR, happy=0.35, old=False, fem=False):
    """Mata besar bergaya ilustrasi, alis, mulut, rona pipi."""
    for sd in (-1, 1):
        c = hd + A(sd * 0.066, 0.150, 0.1545) * s
        nn = norm((sd * 0.30, 0.02, 1.0))
        e = lambda dx, dy, dz: c + A(sd * dx, dy, dz) * s
        m = Mesh()
        m.merge(disc(c, 0.0325 * s, 0.040 * s, nn, CREAM * 1.12, 0.005 * s, 18, 3, 1.0, 0.92))
        m.merge(disc(e(-0.003, -0.002, 0.0042), 0.0235 * s, 0.0315 * s, nn, iris, 0.004 * s, 16))
        m.merge(disc(e(-0.003, 0.001, 0.0078), 0.0125 * s, 0.0185 * s, nn, rgb("#0d0705"), 0.0022 * s, 12, 2))
        m.merge(disc(e(-0.003, -0.018, 0.0078), 0.0145 * s, 0.0085 * s, nn, iris * 2.3 + 0.02, 0.002 * s, 10, 2))
        m.merge(disc(e(-0.012 if sd > 0 else 0.006, 0.013, 0.0100), 0.0070 * s, 0.0082 * s, nn, (1.5, 1.5, 1.5), 0.0015 * s, 9, 2))
        # Kelopak atas tebal.
        lid = [e(x, y, z) for x, y, z in ((-0.034, 0.015, 0.001), (-0.018, 0.036, 0.004), (0.004, 0.041, 0.002), (0.025, 0.032, -0.004), (0.040 if fem else 0.036, 0.018 if fem else 0.012, -0.011))]
        m.tube(lid, np.array([0.0022, 0.0052, 0.0060, 0.0056, 0.0018]) * s, 5, brow * 0.7)
        b.mesh(m, "mata")
        k = Mesh()
        lift = 0.004 if fem else 0.0
        br = [e(x, y + lift, z) for x, y, z in ((-0.030, 0.062, 0.006), (-0.004, 0.073, 0.004), (0.022, 0.071, -0.006), (0.043, 0.057, -0.020))]
        k.tube(br, np.array([0.0052, 0.0075, 0.0062, 0.0020]) * s * (1.5 if old else (0.72 if fem else 1.0)), 5, brow)
        k.merge(disc(hd + A(sd * 0.103, 0.102, 0.128) * s, 0.024 * s, 0.015 * s, (sd * 0.62, -0.05, 0.8), SKIN * A(1.10, 0.86, 0.82), 0.0022 * s, 12, 2))
        b.mesh(k, "head")
    m = Mesh()
    w = 0.026 * s
    mo = [hd + A(x * w, 0.071 * s + happy * 0.016 * s * (x * x), (0.1655 - 0.012 * x * x) * s) for x in np.linspace(-1, 1, 7)]
    m.tube(mo, np.array([0.0015, 0.0032, 0.0040, 0.0044, 0.0040, 0.0032, 0.0015]) * s, 5, rgb("#7d2f26"))
    b.mesh(m, "head")


def head_sdf(hd, s):
    h = lambda x, y, z: hd + A(x, y, z) * s
    f = join(ell(h(0, 0.175, -0.008), A(0.158, 0.172, 0.158) * s), ell(h(0, 0.095, 0.030), A(0.118, 0.098, 0.112) * s), k=0.05 * s)
    f = join(f, mirror(ell(h(0.068, 0.098, 0.066), A(0.060, 0.050, 0.055) * s)), k=0.045 * s)
    f = join(f, ell(h(0, 0.040, 0.095), A(0.036, 0.028, 0.032) * s), k=0.035 * s)
    f = join(f, cap(h(0, 0.122, 0.150), h(0, 0.105, 0.172), 0.008 * s, 0.0125 * s), k=0.018 * s)
    ears = join(mirror(ell(h(0.158, 0.128, -0.012), A(0.020, 0.036, 0.026) * s)), k=0)
    return join(f, ears, k=0.012 * s)


def hair_short(hd, s):
    h = lambda x, y, z: hd + A(x, y, z) * s
    f = ell(h(0, 0.198, -0.022), A(0.176, 0.176, 0.176) * s)
    f = above(f, (h(0, 0.112, 0))[1])
    # Poni dan jambul acak.
    tufts = [((0.02, 0.30, 0.12), (-0.075, 0.232, 0.178), 0.050, 0.010), ((0.06, 0.30, 0.10), (0.040, 0.226, 0.186), 0.046, 0.009), ((0.10, 0.27, 0.08), (0.122, 0.196, 0.142), 0.044, 0.010), ((-0.08, 0.28, 0.09), (-0.136, 0.190, 0.122), 0.046, 0.010),
             ((0.02, 0.34, 0.02), (0.075, 0.418, 0.045), 0.056, 0.010), ((-0.04, 0.33, -0.03), (-0.085, 0.408, -0.055), 0.058, 0.012), ((0.05, 0.32, -0.08), (0.120, 0.362, -0.150), 0.056, 0.012), ((-0.05, 0.25, -0.13), (-0.090, 0.226, -0.236), 0.060, 0.012),
             ((0.06, 0.20, -0.14), (0.080, 0.130, -0.222), 0.058, 0.012), ((0.0, 0.16, -0.14), (-0.02, 0.070, -0.196), 0.062, 0.014), ((0.13, 0.20, -0.02), (0.166, 0.110, 0.030), 0.040, 0.010), ((-0.13, 0.20, -0.02), (-0.166, 0.106, 0.026), 0.040, 0.010)]
    t = [cap(h(*a), h(*b), r0 * s, r1 * s) for a, b, r0, r1 in tufts]
    return join(f, *t, k=0.018 * s)


def hair_long(hd, s):
    h = lambda x, y, z: hd + A(x, y, z) * s
    f = above(ell(h(0, 0.198, -0.020), A(0.176, 0.176, 0.176) * s), h(0, 0.118, 0)[1])
    t = [((0.03, 0.32, 0.10), (-0.100, 0.236, 0.158), 0.054, 0.014), ((0.05, 0.32, 0.09), (0.085, 0.236, 0.168), 0.052, 0.014), ((0.12, 0.25, 0.05), (0.158, 0.085, 0.070), 0.044, 0.014), ((-0.12, 0.25, 0.05), (-0.158, 0.085, 0.070), 0.044, 0.014)]
    return join(f, *[cap(h(*a), h(*b), r0 * s, r1 * s) for a, b, r0, r1 in t], k=0.022 * s)


def human(name, sk, o):
    b = Body(sk)
    s = o.get("s", 1.0)
    J = {k: sk.seg(k) for k in sk.order}
    hd, hip, chest = J["head"][0], J["hips"][0], J["chest"][0]
    skin = o.get("skin", SKIN)
    P = lambda k, i=0: J[k][i]
    torso_b = ["hips", "spine", "chest", "upperarm.L", "upperarm.R"]
    fat = o.get("fat", 1.0)
    # Kepala dan leher.
    f = join(head_sdf(hd, s), cap(P("neck") - A(0, 0.05, 0) * s, hd + A(0, 0.05, 0), 0.050 * s), k=0.02 * s)
    ear = lambda v, c: c * np.where(np.abs(v[:, 0]) > 0.150 * s, 0.93, 1.0)[:, None]
    v = part(b, f, 0.0105 * s, o.get("t_head", 1500), skin, ["head"], mods=(shade_y(hd[1] - 0.06 * s, hd[1] + 0.05 * s, 0.70), ear))
    face(b, hd, s, brow=o.get("brow", HAIR), old=o.get("old", False), fem=o.get("fem", False))
    # Lengan dan tangan.
    for sd, x in (("L", 1), ("R", -1)):
        sh, el, wr, ti = P(f"upperarm.{sd}"), P(f"forearm.{sd}"), P(f"hand.{sd}"), P(f"hand.{sd}", 1)
        d = norm(ti - wr)
        fw = A(0, 0, 1)
        hand = join(cap(wr, wr + d * 0.045 * s, 0.026 * s, 0.031 * s), cap(wr + d * 0.045 * s, wr + d * 0.092 * s, 0.029 * s, 0.018 * s), cap(wr + d * 0.015 * s + fw * 0.012 * s, wr + d * 0.052 * s + fw * 0.046 * s, 0.013 * s, 0.010 * s), k=0.016 * s)
        arm = join(chain([sh, el, wr], A(0.046, 0.037, 0.029) * s * (0.6 + 0.4 * fat)), hand, k=0.014 * s)
        part(b, arm, 0.010 * s, o.get("t_arm", 520), skin, [f"upperarm.{sd}", f"forearm.{sd}", f"hand.{sd}"], power=6)
        if o.get("sleeve", 0.55):
            q = o["sleeve"] if "sleeve" in o else 0.55
            e = sh + (el - sh) * min(1, q) if q <= 1 else el + (wr - el) * (q - 1)
            pts = [sh + A(-0.03 * x, 0.004, 0) * s, sh, e] if q <= 1 else [sh + A(-0.03 * x, 0.004, 0) * s, sh, el, e]
            rr = [0.062, 0.062, 0.060] if q <= 1 else [0.062, 0.062, 0.052, 0.050]
            part(b, chain(pts, A(*rr) * s * (0.65 + 0.35 * fat)), 0.012 * s, 300, o["top"], ["chest", f"upperarm.{sd}", f"forearm.{sd}"], o.get("top_a", 0.0), power=6)
        if o.get("cuff") is not None:
            m = Mesh()
            m.tube([wr - d * 0.030 * s, wr - d * 0.004 * s], 0.036 * s, 9, o["cuff"])
            b.mesh(m, f"forearm.{sd}")
        # Kaki.
        th, kn, an = P(f"thigh.{sd}"), P(f"shin.{sd}"), P(f"foot.{sd}")
        leg = chain([kn + A(0, 0.03, 0) * s, kn - A(0, 0.10, 0.012) * s, an], A(0.047, 0.050, 0.033) * s)
        toe = an + A(0, -0.055, 0.0) * s
        foot = join(cap(toe + A(0, 0.012, -0.022) * s, toe + A(0.004 * x, 0.004, 0.105) * s, 0.034 * s, 0.030 * s), cap(an, toe, 0.034 * s, 0.034 * s), k=0.02 * s)
        foot = above(foot, 0.012 * s)
        part(b, join(leg, foot, k=0.015 * s), 0.0105 * s, 460, skin, [f"thigh.{sd}", f"shin.{sd}", f"foot.{sd}"], power=6, mods=(shade_y(0, 0.35 * s, 0.82),))
        if o.get("sandal", True):
            sole = rbox(toe + A(0.003 * x, -0.033, 0.045) * s, A(0.045, 0.011, 0.105) * s, 0.010 * s)
            strap = cap(toe + A(-0.036, 0.006, 0.050) * s, toe + A(0.036, 0.006, 0.050) * s, 0.012 * s)
            part(b, sole, 0.009 * s, 90, rgb("#5a3b28"), [f"foot.{sd}"], W)
            m = Mesh()
            m.tube([toe + A(-0.038, -0.018, 0.030) * s, toe + A(-0.020, 0.030, 0.050) * s, toe + A(0.004, 0.036, 0.075) * s, toe + A(0.022, 0.028, 0.050) * s, toe + A(0.040, -0.018, 0.030) * s], 0.009 * s, 5, RED * 0.85)
            b.mesh(m, f"foot.{sd}")
            del strap
        if o.get("pants") is not None:
            e = kn - A(0, 0.015 if o.get("long_pants") is None else 0.22, 0) * s
            pants = join(cap(th + A(-0.01 * x, 0.03, 0) * s, kn, 0.078 * s * fat, 0.066 * s), cap(kn, e, 0.066 * s, 0.070 * s), k=0.012 * s)
            part(b, below(above(pants, e[1] - 0.012 * s), th[1] + 0.06 * s), 0.0125 * s, 330, o["pants"], ["hips", f"thigh.{sd}", f"shin.{sd}"], power=5)
    # Badan.
    w = 0.128 * s * (0.55 + 0.45 * fat)
    body = join(ell(chest + A(0, 0.095, -0.004) * s, A(0.148, 0.108, 0.098) * s * A(1, 1, fat)), ell(P("spine") + A(0, 0.03, 0.004) * s, A(0.122 * fat, 0.135, 0.092 * fat) * s), ell(hip + A(0, 0.035, -0.004) * s, A(0.128 * fat, 0.100, 0.100 * fat) * s), k=0.05 * s)
    neckhole = ell(P("neck") + A(0, 0.045, 0.012) * s, A(0.066, 0.045, 0.062) * s)
    v = part(b, cut(body, neckhole, 0.012 * s), 0.0125 * s, 950, o["top"], torso_b, o.get("top_a", 0.0), mods=(shade_y(hip[1], chest[1], 0.80),), power=4)
    if o.get("trim") is not None:
        # Kerah dan garis kancing.
        m = Mesh()
        c0 = P("neck") + A(0, 0.004, 0.010) * s
        m.tube([c0 + A(math.sin(a) * 0.072, 0.012 * -math.cos(a) - 0.004, math.cos(a) * 0.064) * s for a in np.linspace(0, TAU, 17)], 0.0125 * s, 6, o["trim"], cap=False)
        m.tube([chest + A(0, y, z) * s for y, z in ((0.150, 0.092), (0.09, 0.105), (0.0, 0.103), (-0.10, 0.100 * fat))], 0.0105 * s, 6, o["trim"])
        b.mesh(m, "chest")
    if o.get("sash") is not None:
        y = hip[1] + 0.075 * s
        r0 = 0.134 * s * fat
        ring = cone_shell(y - 0.036 * s, y + 0.036 * s, r0 + 0.006 * s, r0, 0.014 * s, 0.80)
        part(b, ring, 0.0095 * s, 420, o["sash"], ["hips", "spine"], CL if o.get("sash_batik") else 0.0, power=3)
        m = Mesh()
        for q in (0, 1):
            g = [[(0.075 * s + (0.030 * q + 0.018 * k) * s, y - (0.02 + 0.062 * k) * s, (0.098 * fat + 0.006 * math.sin(k + q)) * s + 0.012 * s), (0.110 * s + (0.030 * q + 0.018 * k) * s, y - (0.015 + 0.062 * k) * s, (0.090 * fat + 0.006 * math.sin(k + q)) * s + 0.012 * s)] for k in range(5)]
            m.sheet(g, o["sash"] * (0.95 - 0.1 * q), two=True)
        b.mesh(m, "hips")
    if o.get("sarong") is not None:
        L = o.get("sarong_len", 0.27)
        y1 = hip[1] + 0.060 * s
        y0 = y1 - (0.06 + L) * s
        flare = o.get("flare", 0.235)
        sh = cone_shell(y0, y1, flare * s, 0.135 * s * fat, 0.0085 * s, 0.84, fold=0.0065 * s, nf=7)

        def wf(v, y0=y0, y1=y1):
            t = np.clip((y1 - v[:, 1]) / (y1 - y0), 0, 1) ** 0.8
            side = np.clip(0.5 + v[:, 0] / (0.16 * s), 0, 1)
            side = side * side * (3 - 2 * side)
            q = np.clip(L / 0.62, 0, 1)
            low = np.clip((t - 0.55) / 0.45, 0, 1) * q
            leg = 0.62 * t
            return np.stack([1 - leg, leg * side * (1 - low), leg * (1 - side) * (1 - low), leg * side * low, leg * (1 - side) * low], 1)

        hem = lambda v, c: np.where((v[:, 1] < y0 + 0.030 * s)[:, None], o.get("hem", GOLD * 0.8), c)
        part(b, sh, 0.0125 * s, 1000, o["sarong"], ["hips", "thigh.L", "thigh.R", "shin.L", "shin.R"], CL, wfn=wf, mods=(hem,))
    # Rambut dan tutup kepala.
    hr = o.get("hair", "short")
    if hr == "short":
        part(b, hair_short(hd, s), 0.0105 * s, 1500, o.get("hair_col", HAIR), ["head"], mods=(lambda v, c: c * (0.75 + 0.9 * smooth(hd[1] + 0.12 * s, hd[1] + 0.40 * s, v[:, 1]))[:, None],))
    elif hr:
        part(b, hair_long(hd, s), 0.0105 * s, 1100, o.get("hair_col", HAIR), ["head"], mods=(lambda v, c: c * (0.8 + 0.8 * smooth(hd[1] + 0.12 * s, hd[1] + 0.36 * s, v[:, 1]))[:, None],))
        h = lambda x, y, z: hd + A(x, y, z) * s
        if hr == "tail":
            f = chain([h(0, 0.27, -0.165), h(0.0, 0.265, -0.235), h(0.01, 0.170, -0.285), h(0, 0.040, -0.270), h(-0.01, -0.085, -0.235)], A(0.036, 0.054, 0.062, 0.048, 0.012) * s)
            part(b, f, 0.0115 * s, 420, o.get("hair_col", HAIR) * 1.25, ["head"])
            m = Mesh()
            m.tube([h(0, 0.285, -0.170), h(0, 0.262, -0.205)], 0.045 * s, 9, RED)
            b.mesh(m, "head")
        else:
            part(b, ell(h(0, 0.205, -0.205), A(0.082, 0.075, 0.060) * s), 0.012 * s, 260, o.get("hair_col", HAIR) * 1.2, ["head"])
            m = Mesh()
            m.tube([h(-0.12, 0.235, -0.205), h(0.12, 0.215, -0.215)], 0.007 * s, 5, GOLD, a=ME)
            m.ico(h(0.125, 0.215, -0.215), 0.016 * s, RED, 1)
            b.mesh(m, "head")
    if o.get("blangkon") is not None:
        h = lambda x, y, z: hd + A(x, y, z) * s
        f = above(ell(h(0, 0.195, -0.018), A(0.180, 0.176, 0.182) * s), h(0, 0.188, 0)[1])
        f = join(f, ell(h(0, 0.225, -0.190), A(0.050, 0.055, 0.038) * s), k=0.02 * s)
        part(b, f, 0.0105 * s, 800, o["blangkon"], ["head"], CL)
        m = Mesh()
        m.tube([h(math.sin(a) * 0.178, 0.192 + 0.020 * math.cos(a), math.cos(a) * 0.178 - 0.018) for a in np.linspace(0, TAU, 25)], 0.013 * s, 6, o["blangkon"] * 0.55, cap=False)
        b.mesh(m, "head")
    if o.get("band") is not None:
        h = lambda x, y, z: hd + A(x, y, z) * s
        ring = cone_shell(hd[1] + 0.205 * s, hd[1] + 0.258 * s, 0.183 * s, 0.176 * s, 0.0105 * s, 0.985, (hd[0], hd[2] - 0.014 * s))
        part(b, ring, 0.0095 * s, 620, o["band"], ["head"], CL if o.get("band_batik") else 0.0)
        m = Mesh()
        m.ico(h(0, 0.232, -0.200), 0.030 * s, o["band"], 1, scale=(1.3, 0.9, 0.8))
        for q in (-1, 1):
            g = [[h(q * (0.015 + 0.020 * k), 0.236 - 0.040 * k, -0.205 - 0.030 * k), h(q * (0.045 + 0.026 * k), 0.226 - 0.044 * k, -0.200 - 0.028 * k)] for k in range(5)]
            m.sheet(g, o["band"] * 0.92, two=True)
        b.mesh(m, "head")
    if o.get("caping"):
        m = Mesh()
        y = 0.235 * s
        m.lathe([(0.37 * s, y - 0.045 * s), (0.20 * s, y + 0.085 * s), (0.0, y + 0.225 * s)], 18, rgb("#c9a85e"), WV, hd + A(0, 0, -0.01) * s)
        m.lathe([(0.0, y + 0.19 * s), (0.19 * s, y + 0.06 * s), (0.37 * s, y - 0.045 * s)][::1], 18, rgb("#8a6f3c"), WV, hd + A(0, 0, -0.01) * s)
        b.mesh(m, "head")
    if o.get("beard") is not None:
        h = lambda x, y, z: hd + A(x, y, z) * s
        f = join(cap(h(0, 0.045, 0.110), h(0, -0.095, 0.120), 0.050 * s, 0.010 * s), mirror(cap(h(0.095, 0.095, 0.075), h(0.030, 0.030, 0.120), 0.026 * s, 0.036 * s)), mirror(cap(h(0.006, 0.090, 0.166), h(0.055, 0.066, 0.140), 0.013 * s, 0.006 * s)), k=0.02 * s)
        part(b, f, 0.0105 * s, 420, o["beard"], ["head"])
    if o.get("bag"):
        m = Mesh()
        m.tube([chest + A(0.115, 0.165, 0.02) * s, chest + A(0.02, 0.06, 0.112) * s, chest + A(-0.10, -0.10, 0.092) * s, hip + A(-0.150, 0.05, 0.0) * s, chest + A(-0.10, -0.08, -0.10) * s, chest + A(0.03, 0.08, -0.112) * s, chest + A(0.115, 0.165, -0.02) * s], 0.0115 * s, 5, rgb("#6b4426"), a=W)
        b.mesh(m, "chest")
        m = Mesh()
        m.box(hip + A(-0.172, -0.060, 0.0) * s, A(0.060, 0.125, 0.130) * s, rgb("#a07a48"), WV)
        m.box(hip + A(-0.178, 0.015, 0.0) * s, A(0.066, 0.055, 0.138) * s, rgb("#6b4426"), W)
        b.mesh(m, "hips")
    return b


def with_eyes(sk):
    """Tulang 'mata' untuk berkedip."""
    a = sk.seg("head")[0]
    h = np.linalg.norm(sk.seg("head")[1] - a) / 0.36
    sk.j["mata"] = ("head", a + A(0, 0.150, 0.150) * h, a + A(0, 0.150, 0.190) * h)
    sk.order.append("mata")
    return sk


HERO = dict(top=INDIGO, trim=CREAM, sash=RED, sarong=SOGA, sarong_len=0.19, flare=0.215, pants=NIGHT, band=RED, bag=True, cuff=rgb("#6b4426"))
SEKAR = dict(top=rgb("#d8ccb0"), trim=RED, sash=INDIGO, sarong=PLUM, sarong_len=0.22, flare=0.225, pants=NIGHT, band=RED, bag=True, cuff=rgb("#6b4426"), hair="tail", fem=True)
NPCS = {
    "kakek": dict(top=rgb("#5a5148"), trim=CREAM, sash=SOGA, sarong=SOGA * 0.8, sarong_len=0.52, flare=0.205, hair=None, blangkon=SOGA * 0.9, beard=rgb("#e6e2da"), brow=rgb("#ddd8d0"), old=True, sleeve=1.6),
    "ibu": dict(top=rgb("#3f8a78"), trim=GOLD, sash=GOLD * 0.9, sarong=rgb("#7a3b2c"), sarong_len=0.60, flare=0.185, hair="bun", fem=True, sleeve=1.7, fat=1.06),
    "petani": dict(top=rgb("#8a7a58"), sash=RED * 0.8, pants=rgb("#4a4640"), hair="short", caping=True, sleeve=0.6),
    "nelayan": dict(top=rgb("#c9b48a"), sash=INDIGO, sarong=INDIGO * 0.8, sarong_len=0.12, pants=rgb("#5a5a64"), hair="short", band=INDIGO, sleeve=0.35, fat=1.08),
    "gadis": dict(top=rgb("#c65a72"), trim=CREAM, sash=GOLD, sarong=rgb("#3d5f8c"), sarong_len=0.58, flare=0.19, hair="tail", fem=True, sleeve=0.8),
}


# ---------------------------------------------------------------- musuh
def mask(hd, s, col, kind=0):
    """Topeng kayu: mata melotot, taring, tanduk daun."""
    m = Mesh()
    base = ell(hd + A(0, 0.16, 0.085) * s, A(0.168, 0.215, 0.105) * s)
    f = join(base, mirror(cap(hd + A(0.035, 0.255, 0.170) * s, hd + A(0.125, 0.285, 0.130) * s, 0.026 * s, 0.020 * s)), ell(hd + A(0, 0.130, 0.195) * s, A(0.034, 0.040, 0.050) * s), mirror(ell(hd + A(0.090, 0.090, 0.150) * s, A(0.045, 0.035, 0.040) * s)), k=0.022 * s)
    f = cut(f, ell(hd + A(0, 0.030, 0.195) * s, A(0.085, 0.030, 0.06) * s), 0.01)
    v, t, n = polygonize(f, 0.0125 * s, 900)
    c = tint(v, col, lambda v, c: c * (0.62 + 0.38 * smooth(0.02 * s, 0.13 * s, v[:, 2] - hd[2]))[:, None])
    m.add(v, t, c, n, a=W)
    for sd in (-1, 1):
        e = hd + A(sd * 0.066, 0.190, 0.176) * s
        nn = (sd * 0.25, 0, 1)
        m.merge(disc(e, 0.044 * s, 0.040 * s, nn, CREAM, 0.016 * s, 14))
        m.merge(disc(e + A(0, 0, 0.014) * s, 0.024 * s, 0.026 * s, nn, rgb("#ff9a2e"), 0.010 * s, 12).__class__().merge(disc(e + A(0, 0, 0.014) * s, 0.024 * s, 0.026 * s, nn, rgb("#ff9a2e"), 0.010 * s, 12)))
        g = disc(e + A(0, 0, 0.018) * s, 0.021 * s, 0.024 * s, nn, rgb("#ffb545"), 0.010 * s, 12)
        g.c = [np.hstack([q[:, :3], np.full((len(q), 1), GL)]) for q in g.c]
        m.merge(g)
        m.merge(disc(e + A(0, 0, 0.028) * s, 0.0085 * s, 0.018 * s, nn, rgb("#1a0805"), 0.004 * s, 10, 2))
        m.tube([hd + A(sd * 0.052, 0.045, 0.186) * s, hd + A(sd * 0.060, 0.010, 0.212) * s, hd + A(sd * 0.052, 0.072 if kind else -0.032, 0.222) * s], A(0.017, 0.013, 0.002) * s, 6, CREAM * 1.05)
    m.box(hd + A(0, 0.030, 0.150) * s, A(0.135, 0.018, 0.03) * s, CREAM)
    return m


def topeng(sk, col, body, crest, api=False):
    b = Body(sk)
    J = {k: sk.seg(k) for k in sk.order}
    s = 0.92
    hd = J["head"][0]
    b.mesh(mask(hd, s * 1.22, col, 1 if api else 0), "head")
    # Surai daun kering atau lidah api.
    m = Mesh()
    r = np.random.default_rng(3 if api else 4)
    for i in range(30):
        a = -2.35 + 4.7 * i / 29
        L = (0.30 + 0.16 * r.random()) * (1.25 if api else 1.0)
        d = A(math.sin(a), max(-0.35, math.cos(a)) * 1.0 + 0.16, -0.30 - 0.3 * r.random())
        o = hd + A(math.sin(a) * 0.17, 0.19 + math.cos(a) * 0.20, 0.03) * s
        sd = norm(np.cross(d, (0, 0, 1))) * 0.052
        c = crest * r.uniform(0.75, 1.2)
        al = GL if api else TH
        m.sheet([[o - sd, o + sd], [o + d * L * 0.55 - sd * 1.2, o + d * L * 0.55 + sd * 1.2], [o + d * L - sd * 0.1, o + d * L + sd * 0.1]], np.array([c * 0.6] * 2 + [c] * 2 + [c * 1.25] * 2), al, two=True)
    b.mesh(m, "head")
    f = join(ell(J["chest"][0] + A(0, 0.06, -0.01), A(0.150, 0.150, 0.120)), ell(J["hips"][0] + A(0, 0.05, 0), A(0.120, 0.120, 0.105)), k=0.07)
    part(b, bumpy(f, 0.010, 16), 0.0135, 560, body, ["hips", "spine", "chest"], TH, power=3)
    part(b, cap(J["neck"][0] - A(0, 0.03, 0), hd + A(0, 0.08, 0), 0.055), 0.014, 80, body * 0.8, ["neck", "head"])
    for sd, x in (("L", 1), ("R", -1)):
        sh, el, wr, ti = J[f"upperarm.{sd}"][0], J[f"forearm.{sd}"][0], J[f"hand.{sd}"][0], J[f"hand.{sd}"][1]
        d = norm(ti - wr)
        claws = [cap(wr + d * 0.03 + A(0, 0, z), wr + d * 0.125 + A(0.01 * x, 0.01, z * 1.8), 0.017, 0.004) for z in (-0.026, 0, 0.026)]
        part(b, join(chain([sh, el, wr], A(0.052, 0.038, 0.034)), cap(wr, wr + d * 0.04, 0.038), *claws, k=0.012), 0.0115, 430, body * 0.9, [f"upperarm.{sd}", f"forearm.{sd}", f"hand.{sd}"], power=6)
        th, kn, an = J[f"thigh.{sd}"][0], J[f"shin.{sd}"][0], J[f"foot.{sd}"][0]
        toe = an + A(0, -0.05, 0)
        part(b, above(join(chain([th, kn, an], A(0.072, 0.050, 0.036)), cap(toe, toe + A(0.02 * x, 0, 0.12), 0.036, 0.026), k=0.014), 0.008), 0.0125, 400, body * 0.9, [f"thigh.{sd}", f"shin.{sd}", f"foot.{sd}"], power=6)
    sk_ = cone_shell(J["hips"][0][1] - 0.20, J["hips"][0][1] + 0.05, 0.215, 0.130, 0.010, 0.9, fold=0.016, nf=8)
    part(b, sk_, 0.0135, 460, crest * (0.35 if api else 0.8), ["hips", "thigh.L", "thigh.R"], TH, power=2)
    return b


def buto(sk, s, skin, kala=False):
    """Buto Ijo; versi Kala lebih gelap dengan retakan lahar."""
    b = Body(sk)
    J = {k: sk.seg(k) for k in sk.order}
    hd, hip, ch = J["head"][0], J["hips"][0], J["chest"][0]
    B = lambda *a: A(*a) * s
    lava = lambda v, c: c
    T = 2.0 if kala else 1.0
    if kala:

        def lava(v, c):
            q = np.abs(fnoise(v / s * 5.2, 5, 3))
            k = smooth(0.055, 0.012, q)[:, None]
            return c * (1 - k) + rgb("#ff5a14") * 1.0 * k

    def skinpart(f, res, tris, col, bones, power=5):
        v, t, n = polygonize(f, res * s, int(tris * T))
        c = tint(v, col, lava, lambda v, c: c)
        al = 0.0
        if kala:
            q = np.abs(fnoise(v / s * 5.2, 5, 3))
            al = np.where(q < 0.026, GL, S_)
        b.add(v, t, n, c, al, bones, power=power)

    # Badan gempal dengan perut besar.
    f = join(ell(ch + B(0, 0.10, -0.02), B(0.265, 0.190, 0.185)), ell(hip + B(0, 0.115, 0.045), B(0.235, 0.205, 0.225)), ell(hip + B(0, 0.0, -0.01), B(0.205, 0.130, 0.170)), mirror(ell(ch + B(0.10, 0.10, 0.115), B(0.115, 0.085, 0.075))), k=0.075 * s)
    skinpart(bumpy(f, 0.006 * s, 9 / s), 0.021, 1500, skin, ["hips", "spine", "chest"], 3.5)
    # Kepala: rahang lebar, taring, mata menyala.
    h = lambda x, y, z: hd + B(x, y, z)
    f = join(ell(h(0, 0.150, 0.01), B(0.150, 0.150, 0.150)), ell(h(0, 0.040, 0.050), B(0.160, 0.092, 0.135)), mirror(cap(h(0.02, 0.200, 0.135), h(0.125, 0.225, 0.095), 0.030 * s, 0.024 * s)), ell(h(0, 0.110, 0.165), B(0.050, 0.038, 0.042)), k=0.035 * s)
    f = join(f, mirror(cap(h(0.145, 0.14, 0), h(0.265, 0.205, -0.03), 0.034 * s, 0.006 * s)), k=0.02 * s)
    skinpart(join(f, cap(ch + B(0, 0.12, 0), hd + B(0, 0.05, 0), 0.115 * s), k=0.04 * s), 0.016, 1300, skin * 1.06, ["head", "neck", "chest"], 5)
    m = Mesh()
    for sd in (-1, 1):
        e = h(sd * 0.062, 0.158, 0.146)
        nn = (sd * 0.32, 0.02, 1)
        m.merge(disc(e, 0.040 * s, 0.031 * s, nn, CREAM * 0.95, 0.012 * s, 14))
        g = disc(e + B(0, 0, 0.0115), 0.020 * s, 0.022 * s, nn, rgb("#ffb02e") if not kala else rgb("#ff5a1a"), 0.007 * s, 12)
        g.c = [np.hstack([q[:, :3], np.full((len(q), 1), GL)]) for q in g.c]
        m.merge(g)
        m.merge(disc(e + B(0, 0, 0.019), 0.0085 * s, 0.0085 * s, nn, rgb("#170604"), 0.003 * s, 9, 2))
        m.tube([h(sd * 0.075, 0.010, 0.160), h(sd * 0.088, 0.050, 0.195), h(sd * 0.080, 0.105, 0.198)], B(0.021, 0.016, 0.003), 7, CREAM)
        m.tube([h(sd * 0.085, 0.265, 0.03), h(sd * 0.170, 0.360, 0.03), h(sd * 0.175, 0.470, 0.07), h(sd * 0.120, 0.540, 0.10)], B(0.040, 0.034, 0.022, 0.003), 8, np.array([CREAM * 0.6, CREAM * 0.75, CREAM * 0.9, CREAM]), a=S_)
    m.tube([h(x, 0.018 - 0.010 * (1 - (x / 0.105) ** 2), 0.172 - 1.4 * x * x) for x in np.linspace(-0.105, 0.105, 7)], 0.010 * s, 5, rgb("#3a0d0a"))
    for x in (-0.030, 0.0, 0.030):
        m.tube([h(x, 0.020, 0.172), h(x, -0.006, 0.180)], B(0.011, 0.004), 5, CREAM)
    b.mesh(m, "head")
    # Rambut gimbal.
    m = Mesh()
    r = np.random.default_rng(9)
    hc = rgb("#ff7a1f") if kala else rgb("#3b2418")
    for i in range(34 if kala else 26):
        a = r.uniform(0.75, TAU - 0.75)
        z0 = r.uniform(0.15, 0.95)
        d = A(math.sin(a) * z0, 1.05 - z0 * 0.6, math.cos(a) * z0)
        o = h(0, 0.15, 0) + d * B(0.145, 0.150, 0.145)
        L = r.uniform(0.22, 0.42) * s
        e = o + d * A(1, 0.4, 1) * L * 0.5
        g = e + A(d[0] * 0.3, -0.75 if not kala else 0.55, d[2] * 0.3) * L
        m.tube([o, e, g], B(0.036, 0.032, 0.005), 5, np.array([hc * 0.5, hc * 0.9, hc * 1.3]), a=GL if kala else TH)
    b.mesh(m, "head")
    for sd, x in (("L", 1), ("R", -1)):
        sh, el, wr, ti = (J[f"upperarm.{sd}"][0], J[f"forearm.{sd}"][0], J[f"hand.{sd}"][0], J[f"hand.{sd}"][1])
        d = norm(ti - wr)
        fist = join(ell(wr + d * 0.055 * s, B(0.082, 0.082, 0.082)), *[cap(wr + d * 0.045 * s + B(0, 0, z), wr + d * 0.125 * s + B(0.015 * x, 0.02, z * 1.1), 0.030 * s, 0.025 * s) for z in (-0.050, 0, 0.050)], cap(wr + d * 0.02 * s + B(0, 0, 0.06), wr + d * 0.085 * s + B(0, 0, 0.095), 0.026 * s, 0.022 * s), k=0.016 * s)
        skinpart(join(chain([sh - B(0.02 * x, 0, 0), (sh + el) / 2, el, (el + wr) / 2, wr], B(0.115, 0.105, 0.078, 0.088, 0.062)), fist, k=0.03 * s), 0.018, 900, skin, ["chest", f"upperarm.{sd}", f"forearm.{sd}", f"hand.{sd}"], 6)
        th, kn, an = J[f"thigh.{sd}"][0], J[f"shin.{sd}"][0], J[f"foot.{sd}"][0]
        toe = an + B(0, -0.045, 0)
        ft = join(cap(toe, toe + B(0.02 * x, -0.004, 0.105), 0.060 * s, 0.055 * s), *[cap(toe + B(0.02 * x + q, -0.012, 0.11), toe + B(0.024 * x + q * 1.2, -0.016, 0.155), 0.026 * s, 0.020 * s) for q in (-0.036, 0, 0.036)], k=0.014 * s)
        skinpart(above(join(chain([th, kn, an], B(0.135, 0.090, 0.070)), ft, k=0.03 * s), 0.008), 0.018, 700, skin * 0.95, ["hips", f"thigh.{sd}", f"shin.{sd}", f"foot.{sd}"], 6)
        m = Mesh()
        m.tube([wr - norm(wr - el) * 0.065 * s, wr - norm(wr - el) * 0.005 * s], 0.080 * s, 12, GOLD, a=ME)
        b.mesh(m, f"forearm.{sd}")
        m = Mesh()
        m.tube([sh + (el - sh) * 0.42, sh + (el - sh) * 0.62], 0.112 * s, 12, GOLD * 0.9, a=ME)
        b.mesh(m, f"upperarm.{sd}")
    # Cawat kotak-kotak poleng dan sabuk kepala kala.
    y1, y0 = hip[1] + 0.03 * s, hip[1] - 0.22 * s
    sh = cone_shell(y0, y1, 0.275 * s, 0.225 * s, 0.013 * s, 0.93, fold=0.012 * s, nf=7)

    def poleng(v, c):
        a = np.floor(np.arctan2(v[:, 0], v[:, 2]) * 3.6) + np.floor((v[:, 1] - y0) / (0.050 * s))
        return np.where((a % 2 == 0)[:, None], CREAM * 0.92, NIGHT * 0.8)

    v, t, n = polygonize(sh, 0.0125 * s, 2600)
    b.add(v, t, n, poleng(v, None), 0.0, ["hips", "thigh.L", "thigh.R"], power=2)
    m = Mesh()
    m.tube([hip + B(math.sin(a) * 0.236, 0.055, math.cos(a) * 0.222 + 0.004) for a in np.linspace(0, TAU, 25)], 0.032 * s, 6, RED * 0.85, cap=False)
    m.ico(hip + B(0, 0.055, 0.245), 0.070 * s, GOLD, 2, a=ME, scale=(1.1, 1.0, 0.5))
    b.mesh(m, "hips")
    if kala:
        m = Mesh()
        for k in range(9):
            a = (k - 4) * 0.30
            o = ch + B(math.sin(a) * 0.19, 0.165 - 0.05 * math.cos(a), math.cos(a) * 0.150)
            m.ico(o, 0.036 * s, CREAM * 0.9, 1, scale=(1, 1.15, 0.9))
        b.mesh(m, "chest")
    return b


SKN = {}


def get(name):
    if name in ("raka", "sekar"):
        sk = with_eyes(humanoid(1.62))
        return sk, human(name, sk, HERO if name == "raka" else SEKAR)
    if name in NPCS:
        sk = with_eyes(humanoid(1.60 if name != "kakek" else 1.52, torso=1.0))
        return sk, human(name, sk, NPCS[name] | {"s": 0.985 if name != "kakek" else 0.94, "t_head": 1000, "t_arm": 360})
    if name == "bocah":
        sk = with_eyes(humanoid(1.12, head=1.25, leg=0.92))
        return sk, human(name, sk, dict(s=0.80, top=GOLD, sash=RED, pants=INDIGO, hair="short", sleeve=0.6, sandal=False, t_head=900, fat=0.92))
    if name == "topeng":
        sk = humanoid(1.22, arm=1.12, leg=0.92, head=1.0)
        return sk, topeng(sk, rgb("#b8492f"), rgb("#5b4632"), rgb("#8f8a3c"))
    if name == "api":
        sk = humanoid(1.34, arm=1.1, leg=0.95)
        return sk, topeng(sk, rgb("#e9dfc6"), rgb("#33262c"), rgb("#ff7a22"), True)
    if name == "buto":
        sk = humanoid(2.55, arm=1.32, leg=0.78, torso=1.1, width=1.85)
        return sk, buto(sk, 1.55, rgb("#5f8f3f"))
    if name == "kala":
        sk = humanoid(6.4, arm=1.34, leg=0.80, torso=1.1, width=1.85)
        return sk, buto(sk, 3.9, rgb("#4a2a30"), True)
    raise KeyError(name)


ALL = ["raka", "sekar", *NPCS, "bocah", "topeng", "api", "buto", "kala"]

if __name__ == "__main__":
    out, names = sys.argv[1], sys.argv[2].split(",")
    pv = sys.argv[3] if len(sys.argv) > 3 else None
    objs = []
    for i, nm in enumerate(names):
        if not pv or i == 0:
            reset()
        sk, b = get(nm)
        arm = sk.armature("rangka")
        o = b.build(nm, arm)
        print(nm, sum(len(p.vertices) - 2 for p in o.data.polygons), "segitiga", flush=True)
        if nm == "raka" and not pv:
            for c, (d, f) in CLIPS.items():
                bake_clip(sk, c, d, f)
        if pv:
            arm.location.x = i * (1.1 if nm != "kala" else 2.4)
            objs.append(o)
        else:
            export(f"{out}/{nm}.glb", [arm, o], anim=nm == "raka")
    if pv:
        c = (len(names) - 1) * 0.55
        big = names == ["kala"] or "buto" in names
        preview(pv, objs, (1200, 720), (c + 0.9, 1.5 if not big else 2.4, 4.4 if not big else 9.5), (c, 0.85 if not big else 1.5, 0), 28, fov=36 if not big else 44)

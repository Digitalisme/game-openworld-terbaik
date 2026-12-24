"""Semua tumbuhan dan batu Layang Nusa, tiga tingkat detail per jenis."""
import math
import sys

import bpy
import numpy as np
from lib import *

ROOT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "."
C4 = 0.25
BARK = (3.05 * C4, 3.05 * C4, 0.9 * C4, 0.9 * C4)


def uvrect(x, y, w=1, h=1, inset=0.012):
    return (x * C4 + inset * C4, y * C4 + inset * C4, (w - 2 * inset) * C4, (h - 2 * inset) * C4)


BIG, SMALL, FROND, BANANA = uvrect(0, 0), uvrect(1, 0), uvrect(2, 0, 2), uvrect(0, 1, 2)
FERN, BAMBOO, PINE, FAN = uvrect(2, 1, 2), uvrect(0, 2), uvrect(1, 2), uvrect(2, 2)
BUSH, PAD, WEED = uvrect(3, 2), uvrect(1, 3), uvrect(2, 3)
FL = [(x * C4 / 2 + 0.002, 3 * C4 + y * C4 / 2 + 0.002, C4 / 2 - 0.004, C4 / 2 - 0.004) for y in (0, 1) for x in (0, 1)]


def card(m, c, nrm, up, w, h, rect, col, ln, a0=1.0, a1=1.0, pivot=0.5):
    """Bidang daun; ln = normal pencahayaan (dibuat membulat)."""
    nrm = norm(nrm)
    x = norm(np.cross(up, nrm))
    y = np.cross(nrm, x)
    c = np.asarray(c, float)
    p = [c + x * (sx * w / 2) + y * ((sy - pivot) * h) for sy in (0, 1) for sx in (-1, 1)]
    u, v, uw, vh = rect
    uv = [(u, v + vh), (u + uw, v + vh), (u, v), (u + uw, v)]
    n = [ln] * 4 if np.asarray(ln).ndim == 1 else ln
    m.add(p, [(0, 1, 3, 2)], col, n, uv, a=np.array([a0, a0, a1, a1]))


def crown(m, center, radii, n, size, rect, col, seed, wind=(0.55, 1.0), dark=0.42, shell=0.62, squash=0.0, up_bias=0.25):
    """Tajuk berbulu: kartu daun di kulit elipsoid dengan normal membulat."""
    r = np.random.default_rng(seed)
    center, radii = np.asarray(center, float), np.asarray(radii, float)
    g = math.pi * (3 - math.sqrt(5))
    for i in range(n):
        z = 1 - 2 * (i + 0.5) / n
        z = z * (1 - squash) + squash * 0.35
        rad = math.sqrt(max(0, 1 - z * z))
        a = i * g + r.uniform(-0.25, 0.25)
        d = np.array([math.cos(a) * rad, z, math.sin(a) * rad])
        k = shell + (1 - shell) * r.random() ** 0.5
        p = center + d * radii * k
        ln = norm(d * (1 / radii) * radii.max() + np.array([0, up_bias, 0]))
        nn = norm(d + r.normal(0, 0.42, 3))
        up = norm(r.normal(0, 1, 3) + np.array([0, 0.8, 0]))
        s = size * r.uniform(0.82, 1.22)
        sh = dark + (1 - dark) * (0.55 * k + 0.45 * smooth(-0.9, 0.7, d[1]))
        c = np.asarray(col) * sh * r.uniform(0.90, 1.10)
        card(m, p, nn, up, s, s, rect, c, ln, *wind)


def limb(m, a, b, r0, r1, col, sides, seg, bend, seed, w0=0.0, w1=0.35):
    r = np.random.default_rng(seed)
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = np.linspace(0, 1, seg + 1)[:, None]
    off = r.normal(0, 1, 3) * bend * np.linalg.norm(b - a)
    p = a + (b - a) * t + off * (np.sin(t * math.pi))
    rad = r0 + (r1 - r0) * t[:, 0] ** 0.8
    m.tube(p, rad, sides, col, a=np.linspace(w0, w1, seg + 1), uv=BARK, cap=False)
    return p


LEAF_A, LEAF_B = rgb("#5f8f2c"), rgb("#7da53a")


def trembesi(lod):
    """Trembesi: payung lebar, dahan menyebar."""
    m = Mesh()
    bark = rgb("#6b5644")
    s, g = [(9, 5), (6, 3), (3, 1)][lod]
    top = np.array([0.25, 4.6, 0.1])
    limb(m, (0, -0.3, 0), top, 0.52, 0.34, bark, s, g, 0.05, 1, 0, 0.10)
    if lod == 0:
        for k in range(5):
            a = k / 5 * TAU
            m.tube([(math.cos(a) * 1.05, -0.25, math.sin(a) * 1.05), (math.cos(a) * 0.45, 0.35, math.sin(a) * 0.45), (0, 1.2, 0)], [0.10, 0.20, 0.14], 5, bark * 0.9, uv=BARK, cap=False)
    lobes = [(-2.9, 6.9, 0.7, 2.5), (2.6, 7.3, -1.0, 2.7), (0.3, 7.9, 2.5, 2.4), (-0.4, 8.4, -2.2, 2.6), (0.2, 8.9, 0.2, 2.7)]
    for i, (x, y, z, r) in enumerate(lobes):
        if lod < 2:
            limb(m, top - (0, 0.4, 0), (x * 0.85, y - 0.5, z * 0.85), 0.24, 0.07, bark, 5 if lod == 0 else 3, 3 if lod == 0 else 1, 0.08, 10 + i, 0.1, 0.45)
        n, sz = [(26, 1.75), (9, 2.7), (3, 4.6)][lod]
        crown(m, (x, y, z), (r * 1.12, r * 0.60, r * 1.12), n, sz, SMALL if lod == 0 else BIG, LEAF_A * (0.92 + 0.05 * i), 20 + i, squash=0.35)
    return m


def meranti(lod):
    """Pohon rimba menjulang dengan tajuk bertingkat."""
    m = Mesh()
    bark = rgb("#7a6a58")
    s, g = [(9, 7), (5, 3), (3, 1)][lod]
    limb(m, (0, -0.3, 0), (0.3, 13.5, -0.2), 0.46, 0.18, bark, s, g, 0.015, 2, 0, 0.22)
    if lod == 0:
        for k in range(6):
            a = k / 6 * TAU + 0.3
            c, sn = math.cos(a), math.sin(a)
            p = np.array([[0.25 * c, 2.7, 0.25 * sn], [0.6 * c, 1.0, 0.6 * sn], [1.35 * c, -0.25, 1.35 * sn], [0.2 * c, -0.25, 0.2 * sn]])
            m.add(np.vstack([p, p]), [(0, 1, 2, 3), (7, 6, 5, 4)], bark * 0.85, uv=np.full((8, 2), 0.85), a=0.0)
    lobes = [(0.2, 14.6, 0, 3.0, 1.9), (-1.9, 12.2, 0.9, 2.1, 1.3), (1.9, 11.3, -0.9, 2.2, 1.25), (0.3, 10.2, 1.9, 1.8, 1.0)]
    for i, (x, y, z, r, h) in enumerate(lobes):
        if lod < 2 and i:
            limb(m, (0.2, y - 1.5, 0), (x * 0.8, y - 0.3, z * 0.8), 0.14, 0.05, bark, 4 if lod == 0 else 3, 2 if lod == 0 else 1, 0.05, 30 + i, 0.15, 0.4)
        n, sz = [(34, 1.7), (11, 2.6), (4, 4.0)][lod]
        crown(m, (x, y, z), (r, h, r), n if i == 0 else int(n * 0.62), sz, BIG, rgb("#3f7a2c") * (0.95 + 0.06 * i), 40 + i, squash=0.15)
    return m


def frond_strip(m, base, yaw, pitch, length, droop, width, rect, col, seg, fold=0.32, a=(0.35, 1.0), roll=0.0, tipdark=1.0):
    """Pelepah melengkung berlipat V, dua sisi tekstur."""
    d = np.array([math.sin(yaw), 0, math.cos(yaw)])
    side = np.array([d[2], 0, -d[0]])
    p, ang = np.asarray(base, float).copy(), pitch
    u, v, uw, vh = rect
    rows, uvs, ns, cs, al = [], [], [], [], []
    for i in range(seg + 1):
        t = i / seg
        dirv = d * math.cos(ang) + np.array([0, math.sin(ang), 0])
        up = np.array([0, math.cos(ang), 0]) - d * math.sin(ang)
        sd = side * math.cos(roll) + up * math.sin(roll)
        w = width / 2
        rows.append([p - sd * w - up * w * fold, p, p + sd * w - up * w * fold])
        uvs += [(u + uw * t, v), (u + uw * t, v + vh / 2), (u + uw * t, v + vh)]
        for sg in (-1, 0, 1):
            ns.append(norm(up + sd * sg * 0.45 + np.array([0, 0.25, 0])))
            cs.append(np.asarray(col) * (0.62 + 0.38 * min(1, t * 2.4)) * (1 + (tipdark - 1) * t))
            al.append(a[0] + (a[1] - a[0]) * t)
        p = p + dirv * length / seg
        ang -= droop / seg * (0.55 + 0.9 * t)
    m.sheet(rows, np.array(cs), np.array(al), n=np.array(ns), uv=uvs)


def kelapa(lod):
    m = Mesh()
    bark = rgb("#8a765c")
    H = 8.6
    seg, sides = [(11, 8), (5, 5), (2, 3)][lod]
    t = np.linspace(0, 1, seg + 1)
    path = np.column_stack([1.55 * t**1.7, H * t - 0.3, 0.35 * np.sin(t * 2.2)])
    rad = 0.24 - 0.11 * t + 0.17 * np.exp(-t * 14)
    cols = np.array([bark * (0.78 + 0.30 * (i % 2)) for i in range(seg + 1)])
    m.tube(path, rad, sides, cols, a=t * 0.30, uv=BARK, cap=False)
    top = path[-1]
    n, sg = [(17, 6), (11, 3), (7, 1)][lod]
    r = np.random.default_rng(5)
    for i in range(n):
        k = i / n
        yaw = i * 2.39996
        pitch = 1.02 - 1.55 * k + r.uniform(-0.1, 0.1)
        L = (3.7 + 0.5 * math.sin(i * 1.9)) * (1.08 if lod == 2 else 1)
        col = rgb("#7fa336") * (1.10 - 0.22 * k) if k < 0.86 else rgb("#a08a3c")
        frond_strip(m, top + (0, 0.05, 0), yaw, pitch, L, 1.35 + 0.5 * (1 - k) if lod < 2 else 0.5, 1.45 if lod < 2 else 1.7, FROND, col, sg, fold=0.42, a=(0.32, 1.0), roll=r.uniform(-0.2, 0.2))
    if lod == 0:
        for i in range(6):
            a = i / 6 * TAU
            m.ico(top + np.array([math.cos(a) * 0.24, -0.22 - 0.08 * (i % 2), math.sin(a) * 0.24]), 0.15, rgb("#7d8a34") if i % 3 else rgb("#8e6a34"), 1, a=0.3, scale=(1, 1.2, 1))
            m.uv[-1][:] = (0.86, 0.86)
    return m


def pisang(lod):
    m = Mesh()
    stem = rgb("#8c9a4e")
    seg, sides = [(5, 7), (2, 4), (1, 3)][lod]
    H = 2.3
    t = np.linspace(0, 1, seg + 1)
    m.tube(np.column_stack([0.05 * t, H * t - 0.2, 0 * t]), 0.17 - 0.08 * t, sides, np.array([stem * (0.72 + 0.35 * q) for q in t]), a=t * 0.25, uv=BARK, cap=False)
    n, sg = [(9, 6), (7, 3), (5, 1)][lod]
    r = np.random.default_rng(8)
    for i in range(n):
        k = i / n
        frond_strip(m, (0.04, H - 0.25, 0), i * 2.4, 1.30 - 0.95 * k, 2.25 * r.uniform(0.85, 1.1), 1.7 if lod < 2 else 0.7, 0.86, BANANA, rgb("#86b23c") * r.uniform(0.86, 1.1), sg, fold=0.30, a=(0.25, 0.95), roll=r.uniform(-0.35, 0.35), tipdark=0.9)
    if lod == 0:
        m.tube([(0.05, H - 0.2, 0.05), (0.18, H - 0.05, 0.42), (0.2, H - 0.7, 0.62)], [0.035, 0.03, 0.025], 5, rgb("#7c8c3c"), a=0.3, uv=BARK)
        for j in range(3):
            for q in range(7):
                a = q / 7 * TAU
                c = np.array([0.2, H - 0.36 - j * 0.14, 0.55 + j * 0.03])
                m.tube([c, c + np.array([math.cos(a) * 0.12, 0.02, math.sin(a) * 0.12]), c + np.array([math.cos(a) * 0.15, 0.12, math.sin(a) * 0.15])], [0.012, 0.026, 0.008], 4, rgb("#c9b83a"), a=0.3, uv=BARK)
        m.ico((0.2, H - 0.86, 0.64), 0.09, rgb("#7a2338"), 1, a=0.3, scale=(0.8, 1.6, 0.8))
        m.uv[-1][:] = (0.86, 0.86)
    return m


def bambu(lod):
    m = Mesh()
    r = np.random.default_rng(12)
    n, seg, sides, nl = [(15, 7, 5, 5), (9, 3, 3, 3), (5, 1, 3, 2)][lod]
    for i in range(n):
        a = i * 2.4
        rad = 0.55 * math.sqrt((i + 0.5) / n)
        b = np.array([math.cos(a) * rad, -0.2, math.sin(a) * rad])
        H = r.uniform(6.6, 9.4)
        lean = np.array([math.cos(a), 0, math.sin(a)]) * r.uniform(0.7, 1.9)
        t = np.linspace(0, 1, seg + 1)
        p = b + np.outer(t**2.1, lean * (1 + 0.6 * rad)) + np.outer(t, (0, H, 0)) - np.outer(t**4, (0, 0.8, 0))
        col = rgb("#93a548") if i % 4 else rgb("#c4b25a")
        m.tube(p, 0.062 - 0.040 * t, sides, np.array([col * (0.80 + 0.26 * (q % 2)) for q in range(seg + 1)]), a=t * 0.7, uv=BARK, cap=False)
        for j in range(nl):
            q = 0.46 + 0.54 * (j + r.random()) / nl
            k = min(seg, int(q * seg))
            c = p[k] + (p[min(seg, k + 1)] - p[k]) * (q * seg - k)
            aa = r.uniform(0, TAU)
            nn = np.array([math.cos(aa), 0.35, math.sin(aa)])
            s = [1.7, 2.3, 3.6][lod] * r.uniform(0.8, 1.15)
            card(m, c + nn * 0.2, nn, (0, 1, 0), s, s, BAMBOO, rgb("#86a83c") * r.uniform(0.85, 1.12), norm(np.array([math.cos(aa) * 0.7, 0.8, math.sin(aa) * 0.7])), 1.0, 0.8, pivot=0.75)
    return m


def cemara(lod):
    m = Mesh()
    bark = rgb("#5d4636")
    H = 10.5
    s, g = [(7, 5), (4, 2), (3, 1)][lod]
    limb(m, (0, -0.3, 0), (0.1, H, 0), 0.27, 0.03, bark, s, g, 0.008, 3, 0, 0.45)
    r = np.random.default_rng(14)
    layers, per = [(11, 8), (7, 5), (4, 3)][lod]
    for i in range(layers):
        t = i / (layers - 1)
        y = 1.9 + (H - 2.2) * t
        R = (2.65 * (1 - t) ** 0.85 + 0.35) * (1.12 if lod == 2 else 1)
        for k in range(per):
            a = k / per * TAU + i * 0.8 + r.uniform(-0.2, 0.2)
            d = np.array([math.cos(a), 0, math.sin(a)])
            dr = 0.42 - 0.35 * t
            tip = np.array([0.05, y, 0]) + d * R - np.array([0, R * dr, 0])
            base = np.array([0.05, y, 0])
            ax = norm(tip - base)
            sd = norm(np.cross((0, 1, 0), ax))
            w = R * [0.78, 1.15, 1.9][lod]
            up = np.cross(ax, sd)
            u, v, uw, vh = PINE
            p = [base - sd * w * 0.32, base + sd * w * 0.32, tip - sd * w * 0.5 - up * 0.10 * R, tip + sd * w * 0.5 - up * 0.10 * R]
            ln = norm(d * 0.75 + np.array([0, 0.75, 0]))
            c = rgb("#4c7038") * (0.62 + 0.46 * t) * r.uniform(0.9, 1.1)
            m.add(p, [(0, 1, 3, 2)], np.array([c * 0.55, c * 0.55, c * 1.15, c * 1.15]), [ln] * 4, [(u + uw * 0.18, v), (u + uw * 0.82, v), (u, v + vh), (u + uw, v + vh)], a=np.array([0.3 + 0.3 * t] * 2 + [0.65 + 0.35 * t] * 2))
    card(m, (0.1, H - 0.1, 0), (0, 0, 1), (0, -1, 0), 0.8, 1.5, PINE, rgb("#5a7f42"), (0, 0.6, 0.6), 0.8, 0.8)
    card(m, (0.1, H - 0.1, 0), (1, 0, 0), (0, -1, 0), 0.8, 1.5, PINE, rgb("#5a7f42"), (0.6, 0.6, 0), 0.8, 0.8)
    return m


def lontar(lod):
    """Pohon lontar khas Nusa Tenggara: batang lurus, kepala bundar daun kipas."""
    m = Mesh()
    bark = rgb("#6f5f50")
    H = 8.0
    seg, sides = [(8, 9), (4, 5), (1, 4)][lod]
    t = np.linspace(0, 1, seg + 1)
    m.tube(np.column_stack([0.12 * np.sin(t * 3), H * t - 0.3, 0 * t]), 0.30 - 0.09 * t + 0.10 * np.exp(-t * 9), sides, np.array([bark * (0.8 + 0.22 * (i % 2)) for i in range(seg + 1)]), a=t * 0.12, uv=BARK, cap=False)
    n, sz = [(34, 1.75), (18, 2.2), (9, 3.0)][lod]
    c0 = np.array([0.02, H + 0.15, 0])
    r = np.random.default_rng(17)
    for i in range(n):
        z = 1 - 1.72 * (i + 0.5) / n
        rad = math.sqrt(max(0, 1 - z * z))
        a = i * 2.39996
        d = np.array([math.cos(a) * rad, z, math.sin(a) * rad])
        ax = norm(d)
        side = norm(np.cross((0, 1, 0), ax) + 1e-4)
        nn = np.cross(side, ax)
        col = rgb("#8da04a") * r.uniform(0.86, 1.1) if z > -0.45 else rgb("#a48b52") * 0.9
        card(m, c0 + d * 0.95, norm(nn + r.normal(0, 0.25, 3)), ax, sz, sz, FAN, col * (0.66 + 0.34 * smooth(-0.8, 0.6, z)), norm(d + (0, 0.3, 0)), 0.35, 0.8)
    return m


def kamboja(lod):
    m = Mesh()
    bark = rgb("#8f8474")
    r = np.random.default_rng(21)
    s = [6, 4, 3][lod]
    tips = []

    def grow(p, d, L, rad, dep):
        q = p + d * L
        m.tube([p, (p + q) / 2 + r.normal(0, 0.03, 3), q], [rad, rad * 0.85, rad * 0.72], s, bark * (0.8 + 0.1 * dep), a=0.12 * dep, uv=BARK, cap=False)
        if dep == [3, 2, 2][lod]:
            tips.append((q, d))
            return
        for k in range(2 if dep else 3):
            a = r.uniform(0, TAU) if dep else k / 3 * TAU
            nd = norm(d + np.array([math.cos(a), 0.12, math.sin(a)]) * 0.75)
            grow(q, nd, L * 0.74, rad * 0.70, dep + 1)

    grow(np.array([0, -0.2, 0.0]), np.array([0, 1.0, 0]), 1.05, 0.17, 0)
    for i, (q, d) in enumerate(tips):
        n = [6, 5, 2][lod]
        for k in range(n):
            a = k / n * TAU + i
            dd = norm(np.array([math.cos(a), 0.42, math.sin(a)]))
            card(m, q + dd * 0.28, norm(np.cross(np.cross((0, 1, 0), dd), dd) * -1), dd, [0.62, 0.95, 1.9][lod], [0.85, 1.0, 1.7][lod], SMALL, rgb("#6d9a3a") * r.uniform(0.85, 1.1), norm(q - (0, 1.6, 0)), 0.5, 1.0)
        if lod == 0 and i % 2 == 0:
            for k in range(3):
                a = k * 2.1 + i
                o = q + np.array([math.cos(a) * 0.14, 0.24 + 0.05 * k, math.sin(a) * 0.14])
                card(m, o, (math.cos(a) * 0.5, 1, math.sin(a) * 0.5), (0, 0, 1), 0.24, 0.24, FL[1], (1, 1, 1), (0, 1, 0), 0.8, 0.8)
        elif lod == 1 and i % 2 == 0:
            card(m, q + (0, 0.3, 0), (0.2, 1, 0.2), (0, 0, 1), 0.42, 0.42, FL[1], (1, 1, 1), (0, 1, 0), 0.8, 0.8)
    return m


def pohon_mati(lod):
    m = Mesh()
    bark = rgb("#5a4f4a")
    r = np.random.default_rng(29)
    s = [7, 4, 3][lod]

    def grow(p, d, L, rad, dep):
        n = [4, 2, 1][lod]
        pts = [p]
        for _ in range(n):
            d = norm(d + r.normal(0, 0.20, 3) + (0, 0.05, 0))
            pts.append(pts[-1] + d * L / n)
        m.tube(pts, np.linspace(rad, rad * 0.55, n + 1), s if dep < 2 else 3, bark * (0.85 + 0.12 * dep), a=0.10 * dep, uv=BARK, cap=False)
        if dep >= [3, 2, 1][lod]:
            return
        for k in range(3):
            i = min(n, 1 + k) if n > 1 else 1
            a = r.uniform(0, TAU)
            grow(pts[i], norm(d * 0.5 + np.array([math.cos(a), 0.35, math.sin(a)])), L * 0.62, rad * 0.50, dep + 1)

    grow(np.array([0, -0.3, 0.0]), np.array([0.1, 1.0, 0]), 3.0, 0.26, 0)
    return m


def semak(lod):
    m = Mesh()
    n, sz = [(22, 0.74), (9, 1.10), (4, 1.6)][lod]
    crown(m, (0, 0.48, 0), (0.78, 0.58, 0.78), n, sz, BUSH, rgb("#5f8f30"), 33, wind=(0.35, 0.8), squash=0.45, dark=0.36)
    return m


def pakis(lod):
    m = Mesh()
    n, sg = [(11, 4), (7, 2), (4, 1)][lod]
    r = np.random.default_rng(35)
    for i in range(n):
        frond_strip(m, (0, 0.02, 0), i * 2.4, 1.15 - 0.5 * (i / n), 1.15 * r.uniform(0.8, 1.15), 1.5 if lod < 2 else 0.6, 0.52, FERN, rgb("#5d9a34") * r.uniform(0.82, 1.12), sg, fold=0.22, a=(0.05, 0.8))
    return m


def kembang(lod):
    m = Mesh()
    n, sz = [(18, 0.66), (8, 0.95), (4, 1.4)][lod]
    crown(m, (0, 0.50, 0), (0.64, 0.60, 0.64), n, sz, SMALL, rgb("#4f8230"), 37, wind=(0.35, 0.8), squash=0.4, dark=0.36)
    r = np.random.default_rng(38)
    k = [13, 7, 3][lod]
    for i in range(k):
        z = 0.95 - 0.95 * (i + 0.5) / k
        rad = math.sqrt(1 - z * z)
        a = i * 2.4
        d = np.array([math.cos(a) * rad, z, math.sin(a) * rad])
        s = [0.21, 0.30, 0.55][lod] * r.uniform(0.85, 1.2)
        card(m, np.array([0, 0.5, 0]) + d * np.array([0.86, 0.80, 0.86]), norm(d + (0, 0.35, 0)), (0.1, 1, 0.2), s, s, FL[0] if i % 5 else FL[3], (1, 1, 1), norm(d + (0, 0.5, 0)), 0.7, 0.7)
    return m


def batu(lod, seed, col, scale=(1, 0.72, 0.9), rough=0.30, moss=None, size=1.0):
    """Batu: ikosfer dipahat bidang acak lalu diberi AO dari ketinggian."""
    v, f = icosphere([3, 2, 1][lod])
    r = np.random.default_rng(seed)
    p = v.copy()
    for _ in range(17):
        d = norm(r.normal(0, 1, 3))
        h = r.uniform(0.66, 0.93)
        k = p @ d
        p = p - np.outer(np.maximum(k - h, 0) * 0.93, d)
    p = p * (1 + rough * 0.42 * fnoise(v * 2.3, seed, 3))[:, None]
    p = p * np.asarray(scale) * size
    p[:, 1] += 0.30 * size
    m = Mesh()
    tri = np.array(f)
    fn = norm(np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]]))
    sn = np.zeros_like(p)
    for k in range(3):
        np.add.at(sn, tri[:, k], fn)
    sn = norm(sn)
    c0 = np.asarray(col)
    # Bidang datar dengan sedikit pelunakan normal.
    for q, n in zip(f, fn):
        ids = list(q)
        y = p[ids][:, 1] / size
        ao = 0.42 + 0.58 * smooth(-0.25, 0.55, y)
        cc = c0 * ao[:, None] * (0.92 + 0.16 * fnoise(p[ids] * 1.9, seed + 5, 2))[:, None]
        if moss is not None:
            w = smooth(0.55, 0.9, n[1] + 0.25 * fnoise(p[ids] * 2.7, seed + 9, 2))[:, None] * 0.75
            cc = cc * (1 - w) + np.asarray(moss) * w * ao[:, None]
        m.add(p[ids], [(0, 1, 2)], cc, norm(n * 0.62 + sn[ids] * 0.38), np.full((3, 2), 0.86), a=0.0)
    return m


def karang(lod):
    m = Mesh()
    r = np.random.default_rng(51)
    col = rgb("#e0795a")

    def grow(p, d, L, rad, dep):
        q = p + d * L
        m.tube([p, q], [rad, rad * 0.8], [5, 3, 3][lod], np.array([col * (0.55 + 0.15 * dep), col * (0.75 + 0.16 * dep)]), a=0.0, uv=BARK, cap=dep == 2 and lod == 0)
        if dep < [2, 2, 1][lod]:
            for _ in range(3):
                a = r.uniform(0, TAU)
                grow(q, norm(d + np.array([math.cos(a), 0.25, math.sin(a)]) * 0.8), L * 0.75, rad * 0.75, dep + 1)

    for k in range([5, 3, 3][lod]):
        a = k / 5 * TAU
        grow(np.array([math.cos(a) * 0.16, -0.05, math.sin(a) * 0.16]), norm((math.cos(a) * 0.55, 1, math.sin(a) * 0.55)), 0.30, 0.075, 0)
    return m


def karang_kipas(lod):
    m = Mesh()
    col = rgb("#b9559c")
    n = [3, 3, 2][lod]
    for k in range(n):
        a = k * 1.1 + 0.2
        s = 0.95 - 0.2 * k
        card(m, (0.18 * k - 0.1, 0.42 * s, 0.14 * k), (math.cos(a), 0.05, math.sin(a)), (0, 1, 0), s, s, FERN if False else FAN, col * (0.85 + 0.15 * k), (0, 1, 0), 0.05, 0.4)
    m.merge(batu(max(1, lod), 61, rgb("#7f9a8c"), (0.5, 0.35, 0.45), size=0.6))
    return m


def lamun(lod):
    m = Mesh()
    for k in range([5, 3, 2][lod]):
        a = k * 1.3
        card(m, (math.cos(a) * 0.15, 0.0, math.sin(a) * 0.15), (math.cos(a), 0, math.sin(a)), (0, 1, 0), 0.9, 1.05, WEED, rgb("#5f8f4a") * (0.8 + 0.08 * k), (0, 1, 0), 0.0, 1.0, pivot=0.0)
    return m


def teratai(lod):
    m = Mesh()
    r = np.random.default_rng(66)
    for k in range([6, 5, 3][lod]):
        a = k * 2.4
        d = 0.62 * math.sqrt(k + 0.2)
        s = r.uniform(0.55, 0.95)
        card(m, (math.cos(a) * d, 0.0 + 0.004 * k, math.sin(a) * d), (0.02, 1, 0.02), (math.cos(a * 3), 0, math.sin(a * 3)), s, s, PAD, rgb("#5f9a4c") * r.uniform(0.85, 1.1), (0, 1, 0), 0.0, 0.0)
    if lod < 2:
        for x, z in ((0.1, 0.1), (-0.9, 0.5)):
            for ring in range(2 if lod == 0 else 1):
                for k in range(6):
                    a = k / 6 * TAU + ring * 0.5
                    d = np.array([math.cos(a), 0.8 + ring, math.sin(a)])
                    card(m, np.array([x, 0.10, z]) + norm(d) * 0.10, norm(np.cross(np.cross((0, 1, 0), d), d) * -1), norm(d), 0.13, 0.26, uvrect(0.36, 0.40, 0.12, 0.2, 0), rgb("#f3a6c4") * (1.0 + 0.25 * ring), (0, 1, 0), 0.0, 0.0)
    return m


def kayu(lod):
    m = Mesh()
    s = [8, 5, 3][lod]
    col = rgb("#8b7860")
    p = [(-1.35, 0.16, 0.05), (-0.5, 0.20, -0.06), (0.4, 0.19, 0.04), (1.4, 0.26, 0.0)]
    m.tube(p, [0.20, 0.21, 0.18, 0.12], s, np.array([col * 0.85, col, col * 0.95, col * 1.05]), uv=BARK, flat=True)
    if lod < 2:
        m.tube([(0.35, 0.28, 0.03), (0.55, 0.62, 0.22)], [0.07, 0.03], 4, col, uv=BARK)
    return m


def jamur(lod):
    m = Mesh()
    r = np.random.default_rng(71)
    for i in range([5, 3, 2][lod]):
        a = i * 2.4
        x, z, h = math.cos(a) * 0.16 * i**0.5, math.sin(a) * 0.16 * i**0.5, r.uniform(0.14, 0.32)
        m.tube([(x, -0.03, z), (x + 0.01, h, z)], [0.022, 0.017], [6, 4, 3][lod], rgb("#eadfca"), uv=BARK, cap=False)
        R = h * 0.42
        s = [9, 6, 4][lod]
        m.lathe([(R, h - 0.01), (R * 0.86, h + R * 0.42), (R * 0.45, h + R * 0.74), (0, h + R * 0.84)], s, rgb("#d2542f"), a=0.0, c=(x + 0.01, 0, z))
    for u in m.uv:
        u[:] = np.where(u == 0, 0.86, u)
    return m


STONE_C, DARK = rgb("#8b8378"), rgb("#3b3436")
MOSS = rgb("#5e7a30")
KINDS = {
    "kelapa": kelapa,
    "trembesi": trembesi,
    "meranti": meranti,
    "pisang": pisang,
    "bambu": bambu,
    "cemara": cemara,
    "lontar": lontar,
    "kamboja": kamboja,
    "pohon_mati": pohon_mati,
    "semak": semak,
    "pakis": pakis,
    "kembang": kembang,
    "batu_besar": lambda l: batu(l, 81, STONE_C, (1.5, 1.15, 1.25), moss=MOSS, size=1.05),
    "batu_kecil": lambda l: batu(min(2, l + 1), 82, STONE_C, (1.0, 0.65, 0.85), size=0.30),
    "batu_lava": lambda l: batu(l, 83, DARK, (1.2, 1.0, 1.1), rough=0.6, size=0.9),
    "karang": karang,
    "karang_kipas": karang_kipas,
    "lamun": lamun,
    "teratai": teratai,
    "kayu": kayu,
    "jamur": jamur,
}

if __name__ == "__main__":
    reset()
    objs, tot = [], [0, 0, 0]
    for name, fn in KINDS.items():
        for lod in range(3):
            o = fn(lod).object(f"{name}_{lod}")
            t = sum(len(p.vertices) - 2 for p in o.data.polygons)
            tot[lod] += t
            objs.append(o)
            if lod == 0:
                line = f"{name:13s}"
            line += f" {t:5d}"
        print(line)
    print("total", tot)
    export(f"{ROOT}/flora.glb", objs)
    if "--preview" in sys.argv:
        for i, o in enumerate(objs):
            k, lod = i // 3, i % 3
            o.location = ((k % 7) * 9 - 27, 0, 0) if False else ((k % 7) * 9 - 27, (k // 7) * 14 + lod * 0, 0)
            o.hide_render = lod != 0
        preview(sys.argv[sys.argv.index("--preview") + 1], objs, (1200, 760), (0, 13, 40), (0, 5, -14), 24, tex="web/public/tex/leaf.png", fov=62)

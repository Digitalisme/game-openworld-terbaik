"""Benda dinamis: layangan Garuda, keris, peti, bulu, kepeng, lentera agung, perahu cadik, burung, ikan."""
import math
import sys

import numpy as np
from characters import CL, CREAM, GL, GOLD, INDIGO, ME, NIGHT, RED, S_, W, WV
from lib import *
from sdf import *

BAMBU, WOODC, DARKW = rgb("#c4a35c"), rgb("#8a6242"), rgb("#5c3f2b")


def layangan():
    """Layangan janggan bersayap: rangka bambu dan kain merah, krem, emas."""
    m = Mesh()
    for s in (-1, 1):
        n = 9
        lead = [A(s * (0.10 + 1.95 * t), 0.10 * math.sin(t * 2.6), 0.30 - 0.62 * t**1.7) for t in np.linspace(0, 1, n)]
        trail = [A(s * (0.08 + 1.80 * t), 0.03 * math.sin(t * 2.6), -0.62 + 0.10 * math.cos(t * 9.5) * t + 0.20 * t**2) for t in np.linspace(0, 1, n)]
        for i in range(n - 1):
            col = [RED, CREAM, RED, GOLD, RED, CREAM, RED, NIGHT][i]
            g = [[lead[j] * (1 - q) + trail[j] * q + A(0, 0.10 * math.sin(math.pi * q), 0) for q in np.linspace(0, 1, 5)] for j in (i, i + 1)]
            m.sheet(g if s < 0 else g[::-1], col, 0.0, two=True)
        m.tube(lead, np.linspace(0.026, 0.010, n), 6, BAMBU, a=W)
        for j in (2, 4, 6):
            m.tube([lead[j], (lead[j] + trail[j]) / 2 + A(0, 0.10, 0), trail[j]], 0.011, 4, BAMBU, a=W)
        # Mata pada sayap.
        c = A(s * 0.92, 0.155, 0.02)
        for r, col, y in ((0.19, CREAM, 0.0), (0.13, INDIGO, 0.006), (0.065, NIGHT, 0.012)):
            m.lathe([(r, y), (0, y + 0.004)], 14, col, 0.0, c)
        m.tube([A(s * 0.34, -0.02, -0.05), A(s * 0.20, -0.52, 0.06)], 0.012, 4, BAMBU, a=W)
    # Badan dan kepala Garuda.
    m.tube([A(0, 0.02, 0.62), A(0, 0.06, 0.1), A(0, 0.02, -0.75)], [0.05, 0.075, 0.03], 7, GOLD, a=W)
    m.ico((0, 0.09, 0.66), 0.105, GOLD * 1.05, 2, a=W, scale=(0.9, 0.95, 1.15))
    m.tube([A(0, 0.08, 0.75), A(0, 0.05, 0.86), A(0, -0.03, 0.89)], [0.045, 0.028, 0.003], 6, RED, a=W)
    for s in (-1, 1):
        m.ico((s * 0.075, 0.13, 0.71), 0.026, CREAM, 1)
        m.ico((s * 0.090, 0.13, 0.722), 0.014, NIGHT, 1)
        m.sheet([[A(s * 0.02, 0.17, 0.62), A(s * 0.06, 0.16, 0.60)], [A(s * 0.05, 0.32, 0.46), A(s * 0.11, 0.29, 0.45)]], RED, two=True)
        # Ekor kipas.
        g = [[A(0, 0.03, -0.55), A(s * 0.04, 0.03, -0.55)], [A(0, 0.04, -1.25), A(s * 0.40, 0.02, -1.12)]]
        m.sheet(g if s > 0 else [r[::-1] for r in g], RED, two=True)
    m.tube([A(-0.24, -0.53, 0.06), A(0.24, -0.53, 0.06)], 0.018, 6, BAMBU, a=W)
    return m


def layangan_pita():
    """Pita ekor; alpha dan uv.y dipakai shader untuk bergelombang."""
    m = Mesh()
    for k, (x, L, w, c0, c1) in enumerate(((0.0, 4.6, 0.075, RED, CREAM), (-0.30, 3.2, 0.050, CREAM, RED), (0.30, 3.2, 0.050, GOLD, RED))):
        n = 26
        g, col, uv = [], [], []
        for i in range(n):
            t = i / (n - 1)
            g.append([(x - w * (1 - 0.5 * t), 0.03, -1.1 - L * t), (x + w * (1 - 0.5 * t), 0.03, -1.1 - L * t)])
            c = c0 if (i // 3) % 2 == 0 else c1
            col += [c, c]
            uv += [(k / 3, t), (k / 3 + 0.2, t)]
        m.sheet(g, np.array(col), 0.0, two=True, uv=uv)
    return m


def pedang():
    """Keris besar berluk tujuh."""
    m = Mesh()
    n = 25
    rows = []
    for i in range(n):
        t = i / (n - 1)
        y = 0.13 + 0.78 * t
        w = 0.046 * (1 - t) ** 0.55 + 0.004
        x = 0.024 * math.sin(t * 7 * math.pi) * (1 - 0.3 * t)
        rows.append((x, y, w))
    steel, edge = rgb("#8f97a3"), rgb("#e4e9ef")
    for s in (-1, 1):
        g = [[(x - w, y, 0), (x, y, s * 0.011), (x + w, y, 0)] for x, y, w in rows]
        c = np.array([[edge, steel * (0.8 + 0.3 * (i % 2)), edge] for i in range(n)]).reshape(-1, 3)
        m.sheet(g if s < 0 else [r[::-1] for r in g], c, ME)
    m.tube([(-0.105, 0.125, 0), (-0.02, 0.105, 0), (0.06, 0.110, 0), (0.115, 0.150, 0)], [0.012, 0.026, 0.024, 0.008], 7, GOLD, a=ME)
    m.tube([(0, 0.10, 0), (0.006, 0.02, 0), (0.0, -0.06, 0), (0.028, -0.115, 0)], [0.020, 0.023, 0.021, 0.026], 8, rgb("#6e2f22"), a=W)
    m.ico((0.032, -0.128, 0), 0.026, GOLD, 1, a=ME)
    m.sheet([[(-0.01, -0.07, 0.018), (0.02, -0.07, 0.018)], [(-0.05, -0.16, 0.03), (-0.01, -0.17, 0.03)], [(-0.07, -0.26, 0.02), (-0.035, -0.27, 0.02)]], RED, CL, two=True)
    return m


def sarung():
    m = Mesh()
    m.tube([(0, 0.12, 0), (0, 0.9, 0)], [0.058, 0.030], 8, rgb("#6b3a24"), a=W)
    m.tube([(-0.15, 0.17, 0), (0, 0.12, 0), (0.15, 0.17, 0)], [0.012, 0.050, 0.012], 7, rgb("#8a5230"), a=W)
    for y in (0.3, 0.6, 0.88):
        m.tube([(0, y, 0), (0, y + 0.03, 0)], 0.054 - 0.022 * y, 8, GOLD, a=ME)
    return m


def peti():
    m = Mesh()
    m.box((0, 0, 0), (1.15, 0.55, 0.72), WOODC * 0.9, W, sub=0.4)
    for x in (-0.52, 0.52):
        m.box((x, -0.01, 0), (0.12, 0.58, 0.77), GOLD * 0.9, ME, sub=0.4)
    m.box((0, 0.44, 0.37), (0.22, 0.20, 0.05), GOLD, ME)
    m.box((0, 0.0, 0), (1.19, 0.07, 0.76), GOLD * 0.75, ME)
    m.box((0, 0.5, 0), (1.0, 0.02, 0.58), rgb("#20130c"), 0.0)
    return m


def peti_tutup():
    m = Mesh()
    pr = [(0.36 * math.cos(a), 0.30 * math.sin(a)) for a in np.linspace(0, math.pi, 9)]
    for x0, x1, c, al, k in ((-0.575, 0.575, WOODC * 0.95, W, 1.0), (-0.58, -0.46, GOLD * 0.9, ME, 1.07), (0.46, 0.58, GOLD * 0.9, ME, 1.07), (-0.06, 0.06, GOLD * 0.9, ME, 1.07)):
        m.sheet([[(x, y * k, z * k + 0.36) for z, y in pr] for x in (x0, x1)], c, al, two=True)
        for x, s in ((x0, -1), (x1, 1)):
            p = [(x, y * k, z * k + 0.36) for z, y in pr]
            m.add(p if s < 0 else p[::-1], [tuple(range(9))], c * 0.85, a=al)
    return m


def bulu():
    """Bulu Garuda."""
    m = Mesh()
    n = 13
    g, c = [], []
    for i in range(n):
        t = i / (n - 1)
        w = 0.105 * math.sin(math.pi * min(1, 0.12 + 0.88 * t)) ** 0.7
        y = -0.32 + 0.70 * t
        z = 0.10 * t * t
        sw = 0.012 * (i % 2)
        g.append([(-w - sw, y - 0.03, z), (0, y, z + 0.014), (w + sw, y - 0.03, z)])
        k = np.array(GOLD) * (1 - smooth(0.62, 0.9, t)) + np.array(RED) * smooth(0.62, 0.9, t)
        c.append([k * 0.95, k * 1.25, k * 0.95])
    m.sheet(g, np.array(c).reshape(-1, 3), GL * 0 + ME, two=True)
    m.tube([(0, -0.46, 0.0), (0, 0.0, 0.03), (0, 0.33, 0.10)], [0.010, 0.008, 0.002], 5, CREAM)
    return m


def kepeng():
    """Uang kepeng berlubang persegi."""
    m = Mesh()
    n = 20
    for s in (-1, 1):
        o = [(math.sin(a) * 0.17, math.cos(a) * 0.17, s * 0.016) for a in np.linspace(0, TAU, n + 1)]
        r1 = [(math.sin(a) * 0.145, math.cos(a) * 0.145, s * 0.018) for a in np.linspace(0, TAU, n + 1)]
        i = []
        for a in np.linspace(0, TAU, n + 1):
            x, y = math.sin(a), math.cos(a)
            k = 0.055 / max(abs(x), abs(y))
            i.append((x * k, y * k, s * 0.012))
        g = [[a, b, c] for a, b, c in zip(o, r1, i)]
        m.sheet(g if s > 0 else g[::-1], np.array([[GOLD * 1.1, GOLD * 0.85, GOLD * 0.7]] * (n + 1)).reshape(-1, 3), ME)
    m.tube([(0, 0, -0.016), (0, 0, 0.016)], 0.17, n, GOLD * 0.9, a=ME, cap=False)
    return m


def buah():
    """Mangga pemulih nyawa."""
    m = Mesh()
    m.ico((0, 0, 0), 0.17, rgb("#e8a02c"), 2, scale=(0.92, 1.12, 0.86))
    m.c[-1][:, :3] = np.where((m.v[-1][:, 0] > 0.03)[:, None], rgb("#d9552a"), m.c[-1][:, :3])
    m.tube([(0, 0.18, 0), (0.02, 0.25, 0)], 0.012, 5, DARKW)
    m.sheet([[(0.01, 0.21, -0.01), (0.01, 0.21, 0.01)], [(0.10, 0.27, -0.045), (0.10, 0.27, 0.045)], [(0.21, 0.24, -0.004), (0.21, 0.24, 0.004)]], rgb("#5f9a3a"), two=True)
    return m


def lentera():
    """Lentera agung di sanggar; kaca memakai kelas GLOW."""
    m = Mesh()
    br = rgb("#a87a3a")
    m.lathe([(0.95, 0), (0.95, 0.12), (0.80, 0.18), (0.72, 0.42), (0.86, 0.50), (0.86, 0.58), (0.0, 0.58)], 12, br, ME)
    m.lathe([(0.70, 0.58), (0.92, 1.25), (0.86, 1.95), (0.62, 2.35)], 12, rgb("#ffcf7a"), GL)
    for k in range(6):
        a = k / 6 * TAU
        s, c = math.sin(a), math.cos(a)
        m.tube([(s * r, y, c * r) for r, y in ((0.76, 0.55), (0.97, 1.25), (0.91, 1.95), (0.66, 2.38))], [0.050, 0.045, 0.045, 0.050], 6, br, a=ME)
        m.ico((s * 0.98, 1.27, c * 0.98), 0.085, GOLD, 1, a=ME)
        m.tube([(s * 0.72, 2.44, c * 0.72), (s * 1.10, 2.52, c * 1.10), (s * 1.28, 2.82, c * 1.28)], [0.060, 0.050, 0.010], 6, GOLD, a=ME)
    m.lathe([(0.97, 1.18), (1.02, 1.25), (0.97, 1.32)], 12, br, ME)
    m.lathe([(0.78, 2.32), (0.90, 2.42), (0.60, 2.70), (0.34, 2.90), (0.38, 3.02), (0.16, 3.14), (0.05, 3.62), (0, 3.7)], 12, br, ME)
    return m


def perahu():
    """Jukung bercadik dengan layar segitiga bergaris."""
    m = Mesh()
    xs = np.linspace(-1, 1, 19)
    L = 2.9
    rows, cc = [], []
    for u in xs:
        w = 0.46 * (1 - abs(u) ** 2.8) ** 0.75 + 0.015
        rim = 0.42 + 0.50 * abs(u) ** 2.6
        keel = -0.28 + 0.55 * abs(u) ** 4
        r, c = [], []
        for k in range(9):
            t = k / 4 - 1
            a = abs(t)
            r.append((math.copysign(w * (1 - (1 - a) ** 2.2) ** 0.6, t) if a else 0, keel + (rim - keel) * a**1.6, u * L))
            c.append(CREAM if a > 0.9 else (RED if a > 0.6 else rgb("#2d6a78")))
        rows.append(r)
        cc.append(c)
    m.sheet(rows, np.array(cc).reshape(-1, 3), W, two=True)
    for z in (-1.35, 0.25, 1.5):
        m.box((0, 0.24, z), (0.80, 0.05, 0.34), WOODC, W)
    m.box((0, -0.06, 0), (0.44, 0.04, 3.9), WOODC * 0.8, W, sub=0.8)
    for s in (-1, 1):
        m.tube([(s * 1.95, -0.02 + 0.22 * abs(t) ** 3, t * 2.3) for t in np.linspace(-1, 1, 9)], [0.02, 0.06, 0.075, 0.08, 0.08, 0.08, 0.075, 0.06, 0.02], 7, BAMBU, a=W)
        for z in (-1.05, 1.05):
            m.tube([(s * 0.2, 0.50, z), (s * 1.1, 0.62, z), (s * 1.8, 0.30, z), (s * 1.95, 0.06, z)], [0.045, 0.04, 0.036, 0.03], 6, BAMBU, a=W)
        m.ico((s * 0.13, 0.80, L - 0.28), 0.045, CREAM, 1)
        m.ico((s * 0.15, 0.80, L - 0.262), 0.024, NIGHT, 1)
    m.tube([(0, 0.0, 0.62), (0, 3.6, 0.45)], [0.055, 0.035], 7, BAMBU, a=W)
    return m


def perahu_layar():
    """Layar terpisah supaya bisa diputar mengikuti angin."""
    m = Mesh()
    n = 8
    a0, a1, b0, b1 = A(0, 0.85, 0.45), A(0, 4.6, -0.5), A(0, 0.75, -2.6), A(0, 4.62, -0.55)
    pal = [RED, CREAM, GOLD, CREAM, INDIGO, CREAM, RED, CREAM]
    for i in range(n):
        g = []
        for t in (i / n, (i + 1) / n):
            p, q = a0 + (a1 - a0) * t, b0 + (b1 - b0) * t
            g.append([p * (1 - s) + q * s + A(0.42 * math.sin(math.pi * s) * math.sin(math.pi * min(1, t + 0.18)), 0, 0) for s in np.linspace(0, 1, 7)])
        m.sheet(g, pal[i], 0.0, two=True)
    m.tube([a0, a1], [0.035, 0.018], 6, BAMBU, a=W)
    m.tube([a0 + A(0, -0.03, 0.02), b0], [0.032, 0.022], 6, BAMBU, a=W)
    return m


def cincin():
    """Gelang angin untuk lomba terbang."""
    m = Mesh()
    R = 3.2
    p = [(math.sin(a) * R, math.cos(a) * R, 0) for a in np.linspace(0, TAU, 49)]
    m.tube(p, 0.13, 8, GOLD * 1.1, a=GL, cap=False)
    for k in range(8):
        a = k / 8 * TAU
        c = A(math.sin(a) * R, math.cos(a) * R, 0)
        o = norm(c)
        t = A(o[1], -o[0], 0)
        for s in (-1, 1):
            m.sheet([[c + o * 0.05 - t * 0.10, c + o * 0.05 + t * 0.10], [c + o * 0.55 + t * s * 0.22 - t * 0.14, c + o * 0.55 + t * s * 0.22 + t * 0.14], [c + o * 1.0 + t * s * 0.42, c + o * 1.0 + t * s * 0.44]], np.array([CREAM] * 2 + [RED] * 2 + [GOLD] * 2), CL, two=True)
    return m


def burung():
    """Burung kecil; |uv.x| = lengan sayap untuk kepakan di shader."""
    m = Mesh()
    m.ico((0, 0, 0), 0.10, CREAM * 0.95, 1, scale=(0.75, 0.75, 1.9))
    m.ico((0, 0.035, 0.18), 0.062, CREAM, 1)
    m.tube([(0, 0.03, 0.23), (0, 0.015, 0.31)], [0.018, 0.002], 4, GOLD)
    m.sheet([[(-0.02, 0, -0.15), (0.02, 0, -0.15)], [(-0.07, 0, -0.34), (0.07, 0, -0.34)]], CREAM * 0.8, two=True)
    for s in (-1, 1):
        g = [[(s * x, 0.03, z0), (s * x, 0.03, z1)] for x, z0, z1 in ((0.05, 0.10, -0.10), (0.30, 0.12, -0.08), (0.58, -0.02, -0.14))]
        uv = [(q, 0) for x in (0.0, 0.5, 1.0) for q in (x, x)]
        m.sheet(g, np.array([CREAM] * 2 + [CREAM * 0.85] * 2 + [NIGHT] * 2), two=True, uv=uv)
    return m


def ikan():
    m = Mesh()
    m.ico((0, 0, 0), 0.12, (1, 1, 1), 1, scale=(0.36, 0.85, 1.6))
    m.sheet([[(0, 0, -0.17), (0, 0.01, -0.17)], [(0, -0.09, -0.30), (0, 0.10, -0.30)]], (0.8, 0.8, 0.8), two=True, uv=[(0.6, 0)] * 2 + [(1, 0)] * 2)
    m.sheet([[(0, 0.09, 0.05), (0, 0.095, -0.06)], [(0, 0.17, -0.05), (0, 0.13, -0.10)]], (0.8, 0.8, 0.8), two=True)
    for s in (-1, 1):
        m.ico((s * 0.036, 0.02, 0.13), 0.015, (0.03, 0.02, 0.02), 1)
    return m


def kupu():
    m = Mesh()
    m.tube([(0, 0, -0.05), (0, 0, 0.05)], [0.006, 0.009], 4, NIGHT)
    for s in (-1, 1):
        m.sheet([[(0, 0, 0.045), (0, 0, -0.01)], [(s * 0.085, 0, 0.085), (s * 0.075, 0, -0.005)]], (1, 1, 1), two=True, uv=[(0, 0)] * 2 + [(1, 0)] * 2)
        m.sheet([[(0, 0, 0.0), (0, 0, -0.045)], [(s * 0.070, 0, -0.01), (s * 0.048, 0, -0.080)]], (0.8, 0.8, 0.8), two=True, uv=[(0, 0)] * 2 + [(0.8, 0)] * 2)
    return m


def lumba():
    f = join(ell(A(0, 0, 0), A(0.26, 0.29, 0.85)), chain([A(0, 0.03, -0.6), A(0, 0.06, -1.15), A(0, 0.05, -1.45)], A(0.19, 0.08, 0.04)), ell(A(0, 0.03, 0.72), A(0.19, 0.19, 0.30)), cap(A(0, -0.03, 0.9), A(0, -0.05, 1.18), 0.085, 0.045), k=0.14)
    fin = join(ell(A(0, 0.34, -0.12), A(0.03, 0.20, 0.13)), mirror(ell(A(0.30, -0.13, 0.28), A(0.20, 0.025, 0.09))), mirror(ell(A(0.20, 0.05, -1.52), A(0.22, 0.022, 0.10))), k=0.05)
    v, t, n = polygonize(join(f, fin, k=0.05), 0.035, 700)
    c = np.where((v[:, 1] < -0.06)[:, None], rgb("#dfe6ea"), rgb("#5d7688"))
    m = Mesh()
    m.add(v, t, c, n)
    for s in (-1, 1):
        m.ico((s * 0.165, 0.02, 0.86), 0.022, NIGHT, 1)
    return m


def caping_tali():
    m = Mesh()
    m.box((0, 0, 0), (0.1, 0.1, 0.1), WOODC, W)
    return m


ITEMS = [layangan, layangan_pita, pedang, sarung, peti, peti_tutup, bulu, kepeng, buah, lentera, perahu, perahu_layar, cincin, burung, ikan, kupu, lumba]
AO = {"peti": 0.8, "perahu": 1.2, "lentera": 1.2, "lumba": 1.5}

if __name__ == "__main__":
    out = sys.argv[1]
    reset()
    objs = []
    for f in ITEMS:
        m = f()
        if f.__name__ in AO:
            bake_ao(m, 24, AO[f.__name__], 0.6, False)
        objs.append(m.object(f.__name__))
    print("benda:", sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs), "segitiga")
    export(f"{out}/items.glb", objs)
    if len(sys.argv) > 2:
        pos = [(0, 1.9, 0), (0, 1.9, 0), (2.8, 0.4, 0), (3.2, 0.4, 0), (4.4, 0, 0), (4.4, 0.55, -0.36), (5.6, 0.8, 0), (6.3, 0.6, 0), (6.9, 0.6, 0), (8.4, 0, 0), (12.0, 0.3, 0), (12.0, 0.3, 0), (0, -50, 0), (2.8, 2.2, 0), (4.0, 2.2, 0), (4.8, 2.2, 0), (6.6, 2.4, 0)]
        for o, p in zip(objs, pos):
            o.location = (p[0], -p[2], p[1])
        preview(sys.argv[2], objs, (1400, 560), (6.2, 3.6, 10.5), (6.2, 1.5, 0), 24, fov=66)

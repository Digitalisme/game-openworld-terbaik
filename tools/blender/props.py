"""Bangunan, candi, dan perabot dunia Layang Nusa, lengkap dengan mesh tabrakan."""
import json
import math
import struct
import sys

import numpy as np
from lib import *

W, S, TH, TL, WV, CL, GL, ME = (cls(k) for k in (WOOD, STONE, THATCH, TILE, WOVEN, CLOTH, GLOW, METAL))
C_WOOD, C_DARKW, C_LIGHTW = rgb("#8a6242"), rgb("#5c3f2b"), rgb("#b08a5a")
C_BAMBU, C_GEDEK = rgb("#b99a56"), rgb("#c9ab72")
C_IJUK, C_ALANG, C_TILE = rgb("#4a3d34"), rgb("#a08350"), rgb("#b8583a")
C_STONE, C_STONE2, C_MOSSY = rgb("#8d877e"), rgb("#a39c90"), rgb("#76795f")
C_RED, C_WHITE, C_GOLD, C_INDIGO = rgb("#b8322a"), rgb("#ece3d0"), rgb("#d9a441"), rgb("#2c4a6e")
C_GLOW = rgb("#ffb347")
REG = {}


def prop(ao=2.6, strength=0.8, ground=True):
    def deco(fn):
        REG[fn.__name__] = (fn, ao, strength, ground)
        return fn

    return deco


class Col:
    """Segitiga tabrakan sederhana."""

    def __init__(self):
        self.t = []

    def quad(self, a, b, c, d):
        self.t += [(a, b, c), (a, c, d)]

    def box(self, c, size, r=None, top=(1, 1)):
        x, y, z = size[0] / 2, size[1], size[2] / 2
        r = np.eye(3) if r is None else r
        tx, tz = top
        p = [np.array(q, float) for q in ((-x, 0, -z), (x, 0, -z), (x, 0, z), (-x, 0, z), (-x * tx, y, -z * tz), (x * tx, y, -z * tz), (x * tx, y, z * tz), (-x * tx, y, z * tz))]
        p = [r @ q + np.asarray(c, float) for q in p]
        for f in ((4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0), (0, 1, 2, 3)):
            self.quad(*(p[i] for i in f))
        return self

    def ramp(self, a, b, w):
        """Bidang miring dari titik a (bawah) ke b (atas) selebar w."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        d = norm((b - a) * (1, 0, 1))
        # Geser sedikit ke luar supaya tepi lantai tidak menonjol di ujung atas.
        a, b = a - d * 0.20, b - d * 0.20
        s = np.array([d[2], 0, -d[0]]) * w / 2
        self.quad(a - s, a + s, b + s, b - s)
        dn = np.array([0, b[1] - a[1], 0])
        self.t += [(a - s, b - s, b - s - dn), (a + s, b + s - dn, b + s)]
        return self

    def cyl(self, c, r, h, n=8, r2=None):
        r2 = r if r2 is None else r2
        c = np.asarray(c, float)
        for i in range(n):
            a0, a1 = i / n * TAU, (i + 1) / n * TAU
            p = [c + np.array([math.sin(a) * rr, y, math.cos(a) * rr]) for a, rr, y in ((a0, r, 0), (a1, r, 0), (a1, r2, h), (a0, r2, h))]
            self.quad(*p)
            self.t.append((p[3], p[2], c + np.array([0, h, 0])))
        return self

    def mesh(self, m):
        v, _, _, _, f = m.arrays()
        for q in f:
            self.t.append((v[q[0]], v[q[1]], v[q[2]]))
            if len(q) == 4:
                self.t.append((v[q[0]], v[q[2]], v[q[3]]))
        return self


def loft(m, rects, col, a=0.0, n=3, curve=None):
    """Sambung penampang persegi panjang (setengah-x, setengah-z, y)."""
    for (x0, z0, y0), (x1, z1, y1) in zip(rects, rects[1:]):
        for sd in range(4):
            g = []
            for j in range(n + 1):
                t = j / n
                row = []
                for hx, hz, y in ((x0, z0, y0), (x1, z1, y1)):
                    u = -1 + 2 * t
                    p = [(u * hx, y, hz), (hx, y, -u * hz), (-u * hx, y, -hz), (-hx, y, u * hz)][sd]
                    row.append(p)
                g.append(row)
            m.sheet(g, col, a)
    return m


def posts(m, pts, y0, h, r, col, a=W, sides=6):
    for x, z in pts:
        m.tube([(x, y0, z), (x, y0 + h, z)], r, sides, col, a=a, cap=False)


def steps(m, c, z0, z1, y0, y1, w, n, col, a=S):
    """Anak tangga menghadap +z dari z1 (bawah) ke z0 (atas)."""
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n
        za = z1 + (z0 - z1) * t0
        zb = z1 + (z0 - z1) * min(1.0, t1 + 0.6 / n)
        h = y0 + (y1 - y0) * t1
        m.box((c, y0, (za + zb) / 2), (w, h - y0, abs(za - zb)), col, a, sub=1.2)


def lantern(m, c, s=1.0, lit=True):
    """Lampion kayu dan kertas."""
    x, y, z = c
    m.lathe([(0.02 * s, 0.34 * s), (0.17 * s, 0.24 * s), (0.18 * s, 0.22 * s)], 4, C_DARKW, W, c, square=False, off=TAU / 8)
    m.lathe([(0.13 * s, 0.22 * s), (0.15 * s, 0.10 * s), (0.11 * s, -0.08 * s)], 6, C_GLOW, GL, c)
    m.lathe([(0.12 * s, -0.08 * s), (0.13 * s, -0.11 * s), (0.0, -0.13 * s)], 6, C_DARKW, W, c)


# ---------------------------------------------------------------- rumah
@prop()
def rumah_joglo(m, c):
    loft(m, [(5.3, 4.5, 0), (5.3, 4.5, 0.45), (5.15, 4.35, 0.5)], C_STONE, S, 6)
    m.sheet([[(x, 0.5, z) for z in np.linspace(-4.35, 4.35, 9)] for x in np.linspace(-5.15, 5.15, 11)], C_TILE * 0.8, S)
    m.box((0, 0, 4.75), (2.4, 0.25, 0.6), C_STONE2, S)
    # Dinding gedek dengan rangka kayu.
    for sx in (-1, 1):
        m.box((sx * 3.9, 0.5, -1.0), (0.12, 2.5, 5.0), C_GEDEK, WV, sub=0.9)
    m.box((0, 0.5, -3.5), (7.8, 2.5, 0.12), C_GEDEK, WV, sub=0.9)
    for x, w in ((-2.55, 2.7), (2.55, 2.7)):
        m.box((x, 0.5, 1.5), (w, 2.5, 0.12), C_GEDEK, WV, sub=0.9)
    m.box((0, 2.5, 1.5), (2.4, 0.5, 0.14), C_WOOD, W)
    for s in (-1, 1):
        m.box((s * 0.62, 0.5, 1.62), (0.6, 2.0, 0.08), C_WOOD * 0.9, W, r=ry(s * 0.35))
        m.box((s * 2.6, 1.35, 1.58), (1.1, 0.95, 0.06), C_GLOW * 0.9, GL)
        for k in (-1, 0, 1):
            m.box((s * 2.6 + k * 0.36, 1.35, 1.63), (0.06, 0.95, 0.05), C_DARKW, W)
        m.box((s * 2.6, 1.25, 1.62), (1.3, 0.1, 0.12), C_DARKW, W)
        m.box((s * 2.6, 2.3, 1.62), (1.3, 0.1, 0.12), C_DARKW, W)
    posts(m, [(x, z) for x in (-4.7, -1.6, 1.6, 4.7) for z in (4.0,)] + [(x, z) for x in (-3.9, 3.9) for z in (1.5, -3.5)] + [(-4.7, 0), (4.7, 0), (-4.7, -4.0), (4.7, -4.0)], 0.5, 2.6, 0.12, C_WOOD, sides=6)
    m.box((0, 2.98, 4.0), (10.0, 0.18, 0.2), C_DARKW, W)
    for sx in (-1, 1):
        m.box((sx * 4.7, 2.98, 0), (0.2, 0.18, 8.2), C_DARKW, W)
    # Atap joglo: sayap landai lalu brunjung curam.
    r = [(6.3, 5.5, 2.72), (4.8, 4.05, 3.35), (3.35, 2.55, 4.05), (3.1, 2.25, 4.35), (2.45, 1.15, 6.0), (2.2, 0.10, 7.2)]
    loft(m, r, C_TILE, TL, 8)
    loft(m, [(6.3, 5.5, 2.72), (6.2, 5.4, 2.60), (3.3, 2.5, 3.9)], C_DARKW * 0.8, W, 6)
    m.box((0, 7.12, 0), (4.6, 0.22, 0.26), C_TILE * 0.65, W)
    for s in (-1, 1):
        m.tube([(s * 2.25, 7.2, 0), (s * 2.6, 7.45, 0), (s * 2.75, 7.95, 0)], [0.13, 0.11, 0.03], 5, C_TILE * 0.65, a=W)
    m.tube([(0, 3.0, 3.6), (0, 2.6, 3.6)], 0.015, 4, C_DARKW)
    lantern(m, (0, 2.25, 3.6), 1.2)
    c.box((0, 0, 0), (10.6, 0.5, 9.0)).ramp((0, 0, 5.6), (0, 0.5, 4.5), 2.6)
    for sx in (-1, 1):
        c.box((sx * 3.9, 0.5, -1.0), (0.3, 2.6, 5.2))
        c.box((sx * 2.55, 0.5, 1.5), (2.7, 2.6, 0.3))
    c.box((0, 0.5, -3.5), (7.8, 2.6, 0.3))
    c.box((0, 2.7, 0), (12.4, 0.6, 10.8), top=(0.78, 0.76)).box((0, 3.3, 0), (9.6, 1.0, 8.2), top=(0.66, 0.56)).box((0, 4.3, 0), (6.2, 2.9, 4.5), top=(0.72, 0.1))


@prop()
def rumah_panggung(m, c):
    P = [(x, z) for x in (-2.9, 0, 2.9) for z in (-2.3, 0, 2.3)]
    posts(m, P, -0.2, 1.75, 0.13, C_DARKW, sides=6)
    for x, z in P:
        m.box((x, -0.1, z), (0.5, 0.25, 0.5), C_STONE, S)
    m.box((0, 1.5, 0.35), (6.6, 0.16, 6.0), C_LIGHTW, W, sub=0.9)
    for sx in (-1, 1):
        m.box((sx * 2.85, 1.66, -0.55), (0.10, 2.15, 3.7), C_GEDEK, WV, sub=0.8)
    m.box((0, 1.66, -2.4), (5.7, 2.15, 0.10), C_GEDEK, WV, sub=0.8)
    for x, w in ((-1.85, 2.0), (1.85, 2.0)):
        m.box((x, 1.66, 1.3), (w, 2.15, 0.10), C_GEDEK, WV, sub=0.8)
    m.box((0, 3.5, 1.3), (1.7, 0.32, 0.12), C_WOOD, W)
    m.box((-0.95, 1.66, 1.62), (0.75, 1.8, 0.07), C_WOOD, W, r=ry(1.1))
    for s in (-1, 1):
        m.box((s * 1.95, 2.25, 1.37), (0.85, 0.75, 0.05), C_GLOW * 0.85, GL)
        for k in (-0.22, 0.22):
            m.box((s * 1.95 + k, 2.25, 1.41), (0.05, 0.75, 0.04), C_DARKW, W)
        m.box((s * 1.95, 2.16, 1.41), (1.0, 0.08, 0.1), C_DARKW, W)
        m.box((s * 1.95, 3.0, 1.41), (1.0, 0.08, 0.1), C_DARKW, W)
        posts(m, [(s * 2.9, 1.3), (s * 2.9, -2.4), (s * 3.1, 3.2), (s * 0.9, 3.2)], 1.6, 2.35, 0.08, C_WOOD, sides=5)
        # Pagar beranda.
        for y in (2.05, 2.45):
            m.box((s * 2.0, y, 3.22), (2.2, 0.07, 0.07), C_WOOD, W)
            m.box((s * 3.1, y, 2.3), (0.07, 0.07, 1.9), C_WOOD, W)
        for k in range(6):
            m.box((s * (1.0 + 0.4 * k), 1.66, 3.22), (0.05, 0.8, 0.05), C_WOOD, W)
    # Tangga kayu.
    for i in range(6):
        t = (i + 0.5) / 6
        m.box((0, 1.55 * t, 5.05 - 1.6 * t), (1.35, 0.08, 0.32), C_LIGHTW, W)
    for s in (-1, 1):
        m.box((s * 0.72, 0.0, 5.15), (0.09, 0.14, 2.25), C_DARKW, W, r=rot((1, 0, 0), -0.0) @ rot((1, 0, 0), 0.77))
    # Atap alang-alang tinggi dengan kemuncak menyilang.
    loft(m, [(4.2, 4.1, 3.35), (3.7, 3.2, 4.0), (3.35, 1.7, 5.15), (3.3, 0.12, 6.15)], C_ALANG, TH, 7)
    loft(m, [(4.2, 4.1, 3.35), (4.1, 4.0, 3.20), (3.2, 1.6, 4.9)], C_ALANG * 0.6, TH, 5)
    for s in (-1, 1):
        for k in (-1, 1):
            m.box((s * 3.25, 5.7, 0), (0.10, 1.25, 0.14), C_DARKW, W, r=rot((1, 0, 0), k * 0.62))
    m.box((0, 6.08, 0), (6.8, 0.2, 0.34), C_IJUK, TH)
    lantern(m, (1.6, 3.0, 2.7), 1.0)
    c.box((0, 1.45, 0.35), (6.6, 0.21, 6.0)).ramp((0, 0, 5.4), (0, 1.66, 3.3), 1.5)
    for sx in (-1, 1):
        c.box((sx * 2.85, 1.66, -0.55), (0.25, 2.2, 3.8)).box((sx * 1.85, 1.66, 1.3), (2.0, 2.2, 0.25)).box((sx * 2.0, 1.66, 3.22), (2.2, 0.9, 0.15))
    c.box((0, 1.66, -2.4), (5.7, 2.2, 0.25))
    for x, z in P:
        c.box((x, 0, z), (0.3, 1.5, 0.3))
    c.box((0, 3.85, 0), (7.6, 1.3, 6.8), top=(0.88, 0.5)).box((0, 5.15, 0), (6.7, 1.1, 3.4), top=(1, 0.1))


def gonjong(m, hx, hz, y0, rise, sag, col, z=0.0, n=16):
    """Atap bagonjong: bubungan melengkung dengan ujung menjulang seperti tanduk."""
    xs = np.linspace(-1, 1, n + 1)
    ridge = lambda u: y0 + sag + rise * abs(u) ** 3.0
    for s in (-1, 1):
        g, cc = [], []
        for u in xs:
            row = []
            for j in range(6):
                t = j / 5
                e = (1 - t) ** 1.0
                zz = s * hz * (1 - 0.35 * abs(u) ** 2) * (e**1.25)
                yy = y0 - 0.25 + (ridge(u) - y0 + 0.25) * (t**1.35) + 0.5 * abs(u) ** 2 * (1 - t)
                row.append((u * hx * (1 + 0.10 * t * abs(u)), yy, z + zz))
                cc.append(col * (0.80 + 0.25 * t))
            g.append(row if s > 0 else row[::-1])
        m.sheet(g, np.array(cc), TH, two=True)
    for s in (-1, 1):
        x1, y1 = s * hx * 1.10, ridge(1)
        m.tube([(x1 * 0.985, y1 - 0.1, z), (x1 * 1.02, y1 + 0.7, z), (x1 * 1.035, y1 + 1.7, z)], [0.13, 0.08, 0.015], 6, C_GOLD, a=ME)
        m.ico((x1 * 1.012, y1 + 0.5, z), 0.13, C_GOLD, 1, a=ME)


@prop(ao=3.2)
def rumah_gadang(m, c):
    hx, hz = 7.6, 3.4
    posts(m, [(x, z) for x in np.linspace(-hx + 0.4, hx - 0.4, 6) for z in (-hz + 0.3, 0, hz - 0.3)], -0.1, 1.9, 0.17, C_DARKW, sides=7)
    m.box((0, 1.7, 0), (2 * hx + 0.4, 0.22, 2 * hz + 0.4), C_WOOD, W, sub=1.1)
    # Dinding melebar ke atas, panel ukir merah-emas.
    for s in (-1, 1):
        n = 10
        for i in range(n):
            x0, x1 = -hx + 2 * hx * i / n, -hx + 2 * hx * (i + 1) / n
            if s > 0 and i in (4, 5):
                continue
            col = C_RED * 0.8 if i % 2 else C_RED * 0.62
            xm = (x0 + x1) / 2
            m.box((xm, 1.92, s * (hz - 0.1)), (x1 - x0, 2.9, 0.12), col, CL, sub=1.0, r=rot((1, 0, 0), s * 0.07))
            m.box((xm, 2.9, s * (hz + 0.10)), (0.95, 1.05, 0.08), C_GLOW * 0.9 if i % 2 == 0 else C_DARKW, GL if i % 2 == 0 else W)
            for k in (-1, 0, 1):
                m.box((xm + k * 0.3, 2.9, s * (hz + 0.15)), (0.06, 1.05, 0.05), C_GOLD * 0.8, W)
            m.box((x0, 1.92, s * (hz + 0.02)), (0.16, 3.0, 0.2), C_DARKW, W, r=rot((1, 0, 0), s * 0.07))
        m.box((0, 2.55, s * (hz + 0.08)), (2 * hx + 0.3, 0.13, 0.14), C_GOLD, W)
        m.box((0, 4.55, s * (hz + 0.24)), (2 * hx + 0.5, 0.24, 0.18), C_GOLD * 0.85, W)
        m.box((s * hx, 1.92, 0), (0.14, 3.1, 2 * hz), C_RED * 0.7, CL, sub=1.0)
        tri = [(s * (hx + 0.02), 4.9, -hz * 0.86), (s * (hx + 0.02), 4.9, hz * 0.86), (s * (hx + 0.25), 7.6, 0)]
        m.add(tri if s > 0 else tri[::-1], [(0, 2, 1)], C_RED * 0.55, a=CL)
    # Beranda berundak dengan atap sendiri.
    m.box((0, 0, hz + 2.2), (4.6, 1.3, 3.0), C_STONE, S, sub=1.2)
    steps(m, 0, hz + 3.6, hz + 5.6, 0, 1.3, 2.8, 6, C_STONE2)
    m.box((0, 1.3, hz + 0.9), (2.9, 0.42, 1.0), C_STONE2, S)
    posts(m, [(-2.0, hz + 3.4), (2.0, hz + 3.4)], 1.3, 3.2, 0.13, C_DARKW, sides=7)
    for i, (sx, y, r, sg) in enumerate(((hx + 0.6, 4.75, 3.3, 1.9), (hx * 0.60, 6.1, 2.5, 1.7))):
        gonjong(m, sx, hz + 0.95 - 0.55 * i, y, r, sg, C_IJUK * 1.15)
    gonjong(m, 2.7, 1.9, 4.5, 1.9, 1.3, C_IJUK * 1.2, z=hz + 2.0, n=10)
    lantern(m, (-1.2, 3.6, hz + 3.0), 1.4)
    lantern(m, (1.2, 3.6, hz + 3.0), 1.4)
    c.box((0, 1.6, 0), (2 * hx + 0.4, 0.32, 2 * hz + 0.4)).box((0, 0, hz + 2.2), (4.6, 1.3, 3.0)).ramp((0, 0, hz + 5.7), (0, 1.3, hz + 3.6), 2.9).ramp((0, 1.3, hz + 1.5), (0, 1.92, hz), 2.9)
    for s in (-1, 1):
        c.box((s * hx, 1.9, 0), (0.3, 3.0, 2 * hz)).box((s * hx * 0.6, 1.9, hz), (2 * hx * 0.4, 3.0, 0.3))
    c.box((0, 1.9, -hz), (2 * hx, 3.0, 0.3)).box((0, 4.7, 0), (2 * hx + 1.4, 1.8, 2 * hz + 1.8), top=(1, 0.42)).box((0, 6.5, 0), (hx * 1.3, 1.5, 3.2), top=(0.8, 0.1))
    for x in np.linspace(-hx + 0.4, hx - 0.4, 6):
        c.box((x, 0, 0), (0.4, 1.7, 0.4)).box((x, 0, -hz + 0.3), (0.4, 1.7, 0.4)).box((x, 0, hz - 0.3), (0.4, 1.7, 0.4))


@prop()
def lumbung(m, c):
    """Lumbung padi Sasak dengan atap topi melengkung."""
    P = [(x, z) for x in (-1.25, 1.25) for z in (-1.25, 1.25)]
    posts(m, P, -0.1, 2.2, 0.14, C_WOOD, sides=7)
    for x, z in P:
        m.lathe([(0.42, 1.78), (0.42, 1.86), (0.12, 1.9)], 10, C_DARKW, W, (x, 0, z))
        m.box((x, -0.1, z), (0.55, 0.28, 0.55), C_STONE, S)
    m.box((0, 0.55, 0), (3.0, 0.14, 3.0), C_LIGHTW, W, sub=0.8)
    m.box((0, 2.0, 0), (3.3, 0.16, 3.3), C_WOOD, W, sub=0.9)
    prof = [(1.95, 2.0), (2.15, 2.55), (1.98, 3.4), (1.45, 4.35), (0.62, 5.05), (0.10, 5.3)]
    for s in (-1, 1):
        g = [[(x, y, s * z) for z, y in prof] for x in np.linspace(-1.75, 1.75, 6)]
        m.sheet(g if s < 0 else g[::-1], C_ALANG, TH)
        f = [(s * 1.6, 2.1, -1.5), (s * 1.6, 2.1, 1.5), (s * 1.6, 3.4, 1.62), (s * 1.6, 4.3, 1.2), (s * 1.6, 5.0, 0.4), (s * 1.6, 5.0, -0.4), (s * 1.6, 4.3, -1.2), (s * 1.6, 3.4, -1.62)]
        m.add(f if s < 0 else f[::-1], [tuple(range(8))], C_GEDEK, a=WV)
        m.box((s * 1.66, 3.1, 0), (0.06, 0.9, 0.75), C_DARKW, W)
    m.box((0, 5.2, 0), (3.7, 0.18, 0.3), C_IJUK, TH)
    c.box((0, 0.4, 0), (3.0, 0.29, 3.0)).box((0, 2.0, 0), (3.5, 2.2, 4.0), top=(1, 0.76)).box((0, 4.2, 0), (3.5, 1.1, 3.0), top=(1, 0.1))
    for x, z in P:
        c.box((x, 0, z), (0.3, 2.0, 0.3))


@prop()
def bale(m, c):
    loft(m, [(4.6, 4.6, 0), (4.6, 4.6, 0.4), (4.4, 4.4, 0.4), (4.4, 4.4, 0.8)], C_STONE, S, 6)
    m.sheet([[(x, 0.8, z) for z in np.linspace(-4.4, 4.4, 9)] for x in np.linspace(-4.4, 4.4, 9)], C_WOOD, W)
    steps(m, 0, 4.4, 5.6, 0, 0.8, 2.6, 4, C_STONE2)
    # Sisi depan memakai sepasang tiang pembingkai, supaya tangganya tidak berujung di tiang tengah.
    P = [(x, z) for x in (-3.7, 0, 3.7) for z in (-3.7, 0, 3.7) if (x or z) and (x, z) != (0, 3.7)] + [(-1.75, 3.7), (1.75, 3.7)]
    posts(m, P, 0.8, 2.9, 0.13, C_RED * 0.8, sides=8)
    for x, z in P:
        m.lathe([(0.26, 0.8), (0.24, 1.05), (0.15, 1.15)], 8, C_STONE2, S, (x, 0, z))
        m.box((x, 3.4, z), (0.75, 0.16, 0.16), C_GOLD, W)
    for s in (-1, 1):
        m.box((0, 3.6, s * 3.7), (7.9, 0.2, 0.2), C_DARKW, W)
        m.box((s * 3.7, 3.6, 0), (0.2, 0.2, 7.9), C_DARKW, W)
    loft(m, [(5.7, 5.7, 3.35), (4.4, 4.4, 4.15), (3.1, 3.1, 5.05), (2.75, 2.75, 5.3)], C_ALANG, TH, 8)
    loft(m, [(5.7, 5.7, 3.35), (5.6, 5.6, 3.2), (2.8, 2.8, 4.9)], C_ALANG * 0.55, TH, 6)
    loft(m, [(2.5, 2.5, 5.3), (2.5, 2.5, 5.75)], C_RED * 0.7, CL, 4)
    loft(m, [(3.4, 3.4, 5.6), (2.2, 2.2, 6.5), (1.1, 1.1, 7.7), (0.12, 0.12, 8.7)], C_ALANG, TH, 7)
    loft(m, [(3.4, 3.4, 5.6), (3.3, 3.3, 5.5), (1.6, 1.6, 6.6)], C_ALANG * 0.55, TH, 4)
    m.lathe([(0.18, 8.55), (0.30, 8.8), (0.12, 9.0), (0.18, 9.2), (0.0, 9.75)], 8, C_GOLD, ME)
    for x, z in ((-2.6, -2.6), (2.6, -2.6), (-2.6, 2.6), (2.6, 2.6)):
        lantern(m, (x, 2.9, z), 1.3)
    c.box((0, 0, 0), (9.0, 0.8, 9.0)).ramp((0, 0, 5.8), (0, 0.8, 4.4), 2.8)
    for x, z in P:
        c.box((x, 0.8, z), (0.34, 2.8, 0.34))
    c.box((0, 3.3, 0), (11.3, 1.9, 11.3), top=(0.5, 0.5)).box((0, 5.4, 0), (6.6, 3.2, 6.6), top=(0.06, 0.06))


@prop()
def warung(m, c):
    m.box((0, 0, 0), (3.4, 0.18, 2.6), C_LIGHTW, W, sub=0.9)
    posts(m, [(-1.6, -1.2), (1.6, -1.2)], 0, 2.9, 0.07, C_BAMBU, sides=6)
    posts(m, [(-1.6, 1.2), (1.6, 1.2)], 0, 2.4, 0.07, C_BAMBU, sides=6)
    m.box((0, 0.18, 0.85), (3.1, 0.85, 0.5), C_WOOD, W, sub=0.8)
    m.box((0, 1.03, 0.85), (3.3, 0.08, 0.7), C_LIGHTW, W)
    m.box((0, 0.18, -1.15), (3.2, 2.2, 0.08), C_GEDEK, WV, sub=0.8)
    for y in (1.0, 1.6):
        m.box((0, y, -0.95), (3.0, 0.06, 0.4), C_LIGHTW, W)
    # Tenda kain bergaris.
    n = 8
    for i in range(n):
        x0, x1 = -1.95 + 3.9 * i / n, -1.95 + 3.9 * (i + 1) / n
        col = C_RED if i % 2 else C_WHITE
        g = [[(x, y, z) for z, y in ((-1.45, 3.0), (-0.3, 2.85), (0.9, 2.55), (1.75, 2.15), (1.78, 1.92))] for x in (x0, x1)]
        m.sheet(g[::-1], col, 0.0, two=True)
    fruit = [("#e0a030", 0.09), ("#5e9a3c", 0.10), ("#c93f2e", 0.08), ("#d8c04a", 0.08)]
    r = np.random.default_rng(4)
    for b, (h, rad) in enumerate(fruit):
        x = -1.2 + 0.8 * b
        m.lathe([(0.30, 1.11), (0.36, 1.27), (0.33, 1.27), (0.28, 1.15)], 9, C_GEDEK, WV, (x, 0, 0.85))
        for k in range(9):
            a = k * 2.4
            q = 0.075 * math.sqrt(k)
            m.ico((x + math.cos(a) * q, 1.26 + 0.05 * (k < 4), 0.85 + math.sin(a) * q), rad, rgb(h) * r.uniform(0.85, 1.1), 1)
    for k in range(6):
        m.lathe([(0.0, 0), (0.09, 0.02), (0.11, 0.14), (0.05, 0.22), (0.07, 0.26)], 7, C_TILE * (0.7 + 0.08 * k), S, (-1.2 + 0.48 * k, 1.66 if k % 2 else 1.06, -0.95))
    lantern(m, (1.3, 2.05, 1.35), 0.9)
    c.box((0, 0, 0), (3.4, 0.18, 2.6)).box((0, 0.18, 0.85), (3.2, 0.95, 0.6)).box((0, 0.18, -1.15), (3.2, 2.4, 0.2)).box((0, 2.3, 0.1), (3.9, 0.6, 3.4), top=(1, 0.7))


# ---------------------------------------------------------------- perabot
@prop(ao=1.0)
def sumur(m, c):
    m.lathe([(1.0, 0), (1.0, 0.85), (1.08, 0.88), (1.08, 1.0), (0.78, 1.0), (0.78, 0.1), (0.0, 0.1)], 14, C_STONE, S)
    m.lathe([(0.78, 0.45), (0.0, 0.46)], 14, rgb("#1d4a50"), 0.0)
    posts(m, [(-1.2, 0), (1.2, 0)], 0, 2.5, 0.09, C_WOOD, sides=6)
    m.tube([(-1.3, 2.0, 0), (1.3, 2.0, 0)], 0.08, 7, C_LIGHTW, a=W)
    m.tube([(0, 2.0, 0.08), (0, 1.15, 0.08)], 0.02, 4, C_ALANG)
    m.lathe([(0.14, 0.95), (0.18, 1.2), (0.15, 1.2), (0.12, 0.98)], 8, C_WOOD, W, (0, 0, 0.08))
    loft(m, [(1.7, 1.1, 2.35), (1.6, 0.08, 3.1)], C_ALANG, TH, 4)
    c.cyl((0, 0, 0), 1.08, 1.0, 10)


@prop(ao=0.7)
def tempayan(m, c):
    for x, z, s in ((0, 0, 1.0), (0.62, 0.3, 0.75), (0.15, 0.68, 0.6)):
        m.lathe([(0.16 * s, 0), (0.33 * s, 0.22 * s), (0.36 * s, 0.42 * s), (0.22 * s, 0.68 * s), (0.18 * s, 0.74 * s), (0.25 * s, 0.82 * s), (0.20 * s, 0.82 * s), (0.14 * s, 0.70 * s)], 12, C_TILE * (0.75 + 0.15 * s), S, (x, 0, z))
    c.cyl((0.2, 0, 0.25), 0.62, 0.7, 8)


@prop(ao=0.7)
def keranjang(m, c):
    m.lathe([(0.32, 0), (0.42, 0.42), (0.38, 0.42), (0.30, 0.06), (0.0, 0.06)], 11, C_GEDEK, WV)
    r = np.random.default_rng(6)
    for k in range(13):
        a = k * 2.4
        q = 0.085 * math.sqrt(k)
        m.ico((math.cos(a) * q, 0.40 + 0.06 * (k < 5), math.sin(a) * q), 0.10, rgb("#dba53a") * r.uniform(0.8, 1.1), 1, scale=(1, 1.15, 1))
    m.box((0.85, 0, 0.1), (0.62, 0.46, 0.62), C_LIGHTW, W, r=ry(0.5))
    m.box((0.85, 0.46, 0.1), (0.68, 0.06, 0.68), C_WOOD, W, r=ry(0.5))
    c.cyl((0, 0, 0), 0.42, 0.45, 7).box((0.85, 0, 0.1), (0.7, 0.52, 0.7), ry(0.5))


@prop(ao=0.8)
def peti_kayu(m, c):
    m.box((0, 0, 0), (0.95, 0.8, 0.95), C_LIGHTW, W, sub=0.5)
    for s in (-1, 1):
        for t in (-1, 1):
            m.box((s * 0.45, 0, t * 0.45), (0.12, 0.84, 0.12), C_WOOD, W)
    c.box((0, 0, 0), (1.0, 0.84, 1.0))


@prop(ao=1.0)
def gerobak(m, c):
    m.box((0, 0.72, 0), (1.5, 0.1, 2.6), C_LIGHTW, W, sub=0.7)
    for s in (-1, 1):
        m.box((s * 0.74, 0.82, 0), (0.07, 0.42, 2.6), C_WOOD, W, sub=0.8)
        m.box((s * 0.55, 0.70, 2.1), (0.08, 0.10, 1.9), C_DARKW, W)
        ring = [(s * 0.9, 0.62 + math.sin(t) * 0.58, math.cos(t) * 0.58) for t in np.linspace(0, TAU, 17)]
        m.tube(ring, 0.055, 5, C_DARKW, a=W, cap=False)
        for k in range(4):
            t = k / 4 * math.pi
            d = np.array([0, math.sin(t) * 0.55, math.cos(t) * 0.55])
            m.tube([np.array([s * 0.9, 0.62, 0]) - d, np.array([s * 0.9, 0.62, 0]) + d], 0.03, 4, C_WOOD, a=W, cap=False)
    m.tube([(-0.95, 0.62, 0), (0.95, 0.62, 0)], 0.06, 6, C_DARKW, a=W)
    for k in range(4):
        m.ico((-0.3 + 0.2 * k, 1.0 + 0.1 * (k % 2), -0.5 + 0.35 * k), 0.38, C_ALANG * 1.05, 2, a=TH, scale=(1.1, 0.7, 1.0), noise=0.15, seed=k)
    c.box((0, 0.1, 0), (1.9, 1.15, 2.7))


@prop(ao=1.0)
def pagar(m, c):
    for x in (-1.5, 1.5):
        m.tube([(x, -0.1, 0), (x, 1.12, 0)], 0.07, 6, C_BAMBU, a=W)
    for y in (0.42, 0.86):
        m.tube([(-1.65, y, 0.04), (1.65, y + 0.02, 0.04)], 0.045, 5, C_BAMBU * 0.95, a=W)
    for k in range(9):
        x = -1.35 + 0.34 * k
        m.tube([(x, 0.0, -0.02), (x + 0.03, 1.0 + 0.05 * (k % 3), -0.02)], 0.035, 5, C_BAMBU * (0.85 + 0.08 * (k % 3)), a=W)
    c.box((0, 0, 0), (3.3, 1.05, 0.16))


@prop(ao=1.0)
def tiang_lentera(m, c):
    m.box((0, -0.1, 0), (0.42, 0.34, 0.42), C_STONE, S)
    m.tube([(0, 0.2, 0), (0, 2.75, 0)], [0.075, 0.06], 7, C_DARKW, a=W)
    m.tube([(-0.05, 2.5, 0), (0.35, 2.78, 0), (0.72, 2.72, 0)], [0.05, 0.045, 0.03], 5, C_DARKW, a=W)
    m.tube([(0.66, 2.72, 0), (0.66, 2.48, 0)], 0.012, 4, C_DARKW)
    lantern(m, (0.66, 2.12, 0), 1.35)
    c.box((0, 0, 0), (0.3, 2.8, 0.3))


@prop(ao=1.0)
def obor(m, c):
    m.lathe([(0.36, 0), (0.34, 0.16), (0.20, 0.24)], 8, C_STONE, S)
    m.tube([(0, 0.2, 0), (0.0, 1.75, 0)], [0.06, 0.055], 7, C_BAMBU * 0.8, a=W)
    m.lathe([(0.07, 1.62), (0.21, 1.86), (0.24, 1.98), (0.19, 1.98), (0.06, 1.8)], 9, rgb("#4b4038"), ME)
    c.box((0, 0, 0), (0.4, 1.9, 0.4))


@prop(ao=1.2)
def penjor(m, c):
    """Penjor Bali: bambu melengkung berhias janur."""
    t = np.linspace(0, 1, 15)
    p = np.column_stack([np.zeros(15), 8.2 * np.sin(t * 1.62) ** 0.92, 0.1 + 3.3 * t**3.1])
    p[:, 1] -= 1.7 * t**7
    m.tube(p, 0.062 - 0.045 * t, 6, np.array([C_BAMBU * (0.85 + 0.2 * (i % 2)) for i in range(15)]), a=W)
    for i in range(3, 14):
        q = p[i]
        for s in (-1, 1):
            g = [[q, q + (s * 0.10, -0.05, 0)], [q + (s * 0.20, -0.42, 0.02), q + (s * 0.30, -0.36, 0.02)], [q + (s * 0.16, -0.85, 0), q + (s * 0.22, -0.85, 0)]]
            m.sheet(g, rgb("#d9c768") * (0.8 + 0.2 * (i % 2)), CL, two=True)
    e = p[-1]
    m.tube([e, e - (0, 0.5, 0)], 0.012, 4, C_BAMBU)
    for k in range(4):
        w = 0.20 - 0.03 * k
        y = e[1] - 0.55 - 0.28 * k
        col = C_WHITE if k % 2 else rgb("#e2c24d")
        m.lathe([(0.02, y + 0.14), (w, y), (0.02, y - 0.14)], 6, col, 0.0, (e[0], 0, e[2]))
    for k in range(3):
        a = k / 3 * TAU
        g = [[(e[0] + math.cos(a) * 0.03, e[1] - 1.6 - 0.4 * j, e[2] + math.sin(a) * 0.05 * (j + 1)), (e[0] + math.cos(a) * 0.03 + 0.07, e[1] - 1.6 - 0.4 * j, e[2] + math.sin(a) * 0.05 * (j + 1))] for j in range(4)]
        m.sheet(g, C_RED if k else C_WHITE, CL, two=True)
    m.box((0, 0, 0.0), (0.5, 0.35, 0.5), C_STONE, S)
    m.box((0, 0.9, 0.14), (0.42, 0.5, 0.3), C_GEDEK, WV)


def kite_shape(m, c, s, r, cols):
    """Layang-layang belah ketupat kecil sebagai hiasan."""
    p = np.array([(0, 0.62, 0), (0.42, 0.18, 0), (0, -0.62, 0), (-0.42, 0.18, 0), (0, 0.18, 0.05)]) * s
    p = p @ r.T + np.asarray(c, float)
    for i, q in enumerate([(4, 1, 0), (4, 2, 1), (4, 3, 2), (4, 0, 3)]):
        m.add(p[list(q)], [(0, 1, 2)], cols[i % len(cols)])
        m.add(p[list(q)], [(2, 1, 0)], cols[i % len(cols)] * 0.8)
    tail = [p[2] + r @ np.array([0.10 * math.sin(k * 1.4), -0.22 * k, 0]) * s for k in range(6)]
    g = [[q - r @ np.array([0.035, 0, 0]) * s, q + r @ np.array([0.035, 0, 0]) * s] for q in tail]
    m.sheet(g, cols[0], CL, two=True)


@prop(ao=1.0)
def rak_layangan(m, c):
    for x in (-1.7, 1.7):
        m.tube([(x, -0.1, 0.3), (x, 2.5, 0)], 0.055, 6, C_BAMBU, a=W)
        m.tube([(x, -0.1, -0.7), (x, 2.4, 0)], 0.045, 6, C_BAMBU, a=W)
    for y in (0.9, 2.35):
        m.tube([(-1.9, y, 0.12), (1.9, y, 0.12)], 0.045, 6, C_BAMBU, a=W)
    pal = [(C_RED, C_WHITE), (C_GOLD, C_INDIGO), (C_INDIGO, C_WHITE), (C_WHITE, C_RED)]
    for i, x in enumerate((-1.2, -0.35, 0.5, 1.3)):
        kite_shape(m, (x, 1.72 + 0.1 * (i % 2), 0.22), 0.95, rot((1, 0, 0), -0.12) @ rot((0, 0, 1), 0.12 * (i - 1.5)), pal[i])
    c.box((0, 0, 0), (3.6, 2.3, 0.7))


@prop(ao=1.6)
def dermaga(m, c):
    for k in range(9):
        z = -2.7 + 0.68 * k
        m.box((0, -0.10, z), (3.3 + 0.12 * (k % 3), 0.10, 0.60), C_LIGHTW * (0.82 + 0.07 * (k % 4)), W, sub=1.2)
    for s in (-1, 1):
        m.box((s * 1.25, -0.30, 0), (0.18, 0.2, 6.1), C_DARKW, W, sub=1.6)
        for z in (-2.4, 2.4):
            m.tube([(s * 1.55, -6.0, z), (s * 1.55, 0.72, z)], 0.15, 7, C_DARKW * 0.95, a=W)
    c.box((0, -0.30, 0), (3.4, 0.30, 6.05))
    for s in (-1, 1):
        for z in (-2.4, 2.4):
            c.box((s * 1.55, -2.0, z), (0.34, 2.7, 0.34))


@prop(ao=2.0, ground=False)
def pinisi(m, c):
    """Kapal pinisi: lambung kayu, dua tiang, tujuh layar."""
    L = 13.0
    xs = np.linspace(-1, 1, 23)
    rows, cols = [], []
    for u in xs:
        w = 3.3 * (1 - abs(u) ** 2.6) ** 0.72 * (1.0 if u < 0 else 1.0 - 0.12 * u) + 0.06
        deck = 1.75 + 1.35 * abs(u) ** 2.4 + (0.55 if u > 0 else 0.25) * u * u
        keel = -1.7 + 1.9 * abs(u) ** 5
        row, cc = [], []
        for k in range(13):
            t = (k / 12) * 2 - 1
            a = abs(t)
            y = keel + (deck - keel) * a**1.5
            x = math.copysign(w * (1 - (1 - a) ** 2.0) ** 0.62, t) if a > 0 else 0
            row.append((x, y, u * L))
            band = C_WHITE if a > 0.86 else (C_DARKW if a > 0.4 else rgb("#6d3a2a"))
            cc.append(band * 0.95)
        rows.append(row)
        cols.append(cc)
    m.sheet(rows, np.array(cols).reshape(-1, 3), W, two=True)
    dk = []
    for u in xs[1:-1]:
        w = 3.3 * (1 - abs(u) ** 2.6) ** 0.72 * (1.0 if u < 0 else 1.0 - 0.12 * u)
        y = 1.15 + 1.05 * abs(u) ** 2.4
        dk.append([(x, y, u * L) for x in np.linspace(-w * 0.93, w * 0.93, 5)])
    m.sheet(dk, C_LIGHTW, W, two=False)
    m.sheet([r[::-1] for r in dk], C_LIGHTW, W, two=False)
    m.box((0, 1.2, -6.2), (3.6, 2.2, 4.4), C_WOOD, W, sub=1.0)
    m.box((0, 3.4, -6.2), (4.2, 0.18, 5.0), C_RED * 0.7, W, sub=1.2)
    for s in (-1, 1):
        for z in (-7.4, -6.2, -5.0):
            m.box((s * 1.82, 1.9, z), (0.06, 0.6, 0.7), C_GLOW * 0.8, GL)
    m.tube([(0, 2.5, L * 0.93), (0, 4.3, L * 1.42)], [0.16, 0.07], 7, C_LIGHTW, a=W)
    for z, h in ((3.4, 15.0), (-2.6, 13.4)):
        m.tube([(0, 0.5, z), (0, h, z)], [0.21, 0.09], 8, C_LIGHTW, a=W)
        m.tube([(0, 2.9, z - 0.2), (0, 3.1, z - 5.0)], 0.09, 6, C_LIGHTW, a=W)
        m.tube([(0, h * 0.62, z - 0.2), (0, h * 0.78, z - 4.0)], 0.08, 6, C_LIGHTW, a=W)
        g = []
        for i in range(7):
            t = i / 6
            a0 = np.array([0, 3.1, z - 0.35]) * (1 - t) + np.array([0, h * 0.62, z - 0.3]) * t
            a1 = np.array([0, 3.25, z - 4.9]) * (1 - t) + np.array([0, h * 0.775, z - 3.9]) * t
            g.append([a0 * (1 - q) + a1 * q + (1.1 * math.sin(math.pi * q) * math.sin(math.pi * (0.15 + 0.7 * t)), 0, 0) for q in np.linspace(0, 1, 7)])
        m.sheet(g, C_WHITE, 0.0, two=True)
        top = [[(0, h * 0.66, z - 0.3), (0, h * 0.80, z - 3.8)], [(0.5, h * 0.80, z - 0.3), (0.45, h * 0.86, z - 1.9)], [(0, h * 0.97, z - 0.1), (0, h * 0.97, z - 0.2)]]
        m.sheet(top, C_WHITE * 0.96, 0.0, two=True)
    for k in range(3):
        b0, tp = np.array([0, 3.0 + 0.45 * k, 13.0 + 1.75 * k]), np.array([0, 13.0 - 2.0 * k, 3.7])
        b1 = b0 + (0, 0.2, -3.6)
        g = [[b0 * (1 - t) + tp * t, (b0 * 0.5 + b1 * 0.5) * (1 - t) + tp * t + (0.8 * math.sin(math.pi * t), 0, 0), b1 * (1 - t) + tp * t] for t in np.linspace(0, 0.94, 7)]
        m.sheet(g, C_WHITE * (0.98 - 0.03 * k), 0.0, two=True)
    m.sheet([[(0.0, 15.1, 3.4), (0, 14.55, 3.4)], [(0.15, 15.05, 2.6), (0.15, 14.5, 2.6)], [(0.0, 15.1, 1.8), (0, 14.55, 1.8)]], C_RED, CL, two=True)
    m.sheet([[(0.0, 14.55, 3.4), (0, 14.0, 3.4)], [(0.15, 14.5, 2.6), (0.15, 13.95, 2.6)], [(0.0, 14.55, 1.8), (0, 14.0, 1.8)]], C_WHITE, CL, two=True)
    d = Mesh()
    d.sheet(dk, C_WOOD)
    d.sheet(rows[2:-2], C_WOOD)
    c.mesh(d).box((0, 1.2, -6.2), (3.8, 2.4, 4.6)).box((0, 0.5, 3.4), (0.45, 9, 0.45)).box((0, 0.5, -2.6), (0.45, 9, 0.45))


# ---------------------------------------------------------------- candi
def stupa(m, x, y, z, s, col=C_STONE2, sides=10):
    m.lathe([(0.62 * s, 0), (0.62 * s, 0.10 * s), (0.52 * s, 0.14 * s), (0.50 * s, 0.45 * s), (0.40 * s, 0.72 * s), (0.20 * s, 0.88 * s), (0.15 * s, 0.92 * s), (0.17 * s, 1.0 * s), (0.10 * s, 1.05 * s), (0.02 * s, 1.55 * s), (0, 1.6 * s)], sides, col, S, (x, y, z))


def tier(m, hs, y, h, col, n=4, lip=0.35):
    """Satu tingkat candi berpelipit."""
    p = [(hs + lip, y), (hs + lip, y + h * 0.12), (hs + lip * 0.45, y + h * 0.20), (hs, y + h * 0.26), (hs, y + h * 0.74), (hs + lip * 0.5, y + h * 0.80), (hs + lip * 1.1, y + h * 0.88), (hs + lip * 1.1, y + h)]
    loft(m, [(r, r, yy) for r, yy in p], col, S, n)


@prop(ao=5.0, strength=0.85)
def candi_utama(m, c):
    H = [(17.0, 0.0, 2.6), (13.4, 2.6, 2.6), (9.9, 5.2, 2.6)]
    for i, (hs, y, h) in enumerate(H):
        tier(m, hs, y, h, C_STONE * (1 - 0.04 * i), 12, 0.42)
        inner = H[i + 1][0] if i < 2 else 0
        e = hs + 0.46
        for sd in range(4):
            r = ry(sd * TAU / 4)
            g = [[r @ np.array([x, y + h, z]) for z in np.linspace(max(inner, 0.01), e, 3)] for x in np.linspace(-e, e, 13)]
            g = [[(p if abs(p[0]) <= 1e9 else p) for p in row] for row in g]
            m.sheet(g[::-1], C_STONE2 * 0.92, S)
        k = 5 - i
        for sd in range(4):
            r = ry(sd * TAU / 4)
            for j in range(-k, k + 1):
                x = j * (hs - 0.4) / k
                if abs(x) < 2.6:
                    continue
                p = r @ np.array([x, 0, hs - 0.35])
                stupa(m, p[0], y + h, p[2], 0.95 if abs(j) < k else 1.35, C_STONE2, 8)
    for sd in range(4):
        r = ry(sd * TAU / 4)
        st = Mesh()
        steps(st, 0, 9.6, 21.2, 0, 7.8, 3.8, 26, C_STONE2 * 0.95)
        for s in (-1, 1):
            g = [[(s * 2.0, 0, z), (s * 2.0, 0.55 + (21.6 - z) / 11.8 * 7.8, z)] for z in np.linspace(21.6, 9.6, 9)]
            st.sheet(g if s > 0 else g[::-1], C_STONE, S)
            g2 = [[(s * 2.55, 0, z), (s * 2.55, 0.55 + (21.6 - z) / 11.8 * 7.8, z)] for z in np.linspace(21.6, 9.6, 9)]
            st.sheet(g2[::-1] if s > 0 else g2, C_STONE, S)
            tp = [[(s * 2.0, 0.55 + (21.6 - z) / 11.8 * 7.8, z), (s * 2.55, 0.55 + (21.6 - z) / 11.8 * 7.8, z)] for z in np.linspace(21.6, 9.6, 9)]
            st.sheet(tp if s > 0 else [q[::-1] for q in tp], C_STONE2, S)
            st.ico((s * 2.28, 0.75, 21.9), 0.55, C_STONE2, 2, a=S, scale=(0.8, 1.1, 0.9))
        m.merge(st, r=r)
    # Tubuh utama dengan bilik di empat sisi.
    y = 7.8
    tier(m, 5.6, y, 1.5, C_STONE, 6, 0.4)
    for s in (-1, 1):
        for t in (-1, 1):
            loft_c = [(1.55, 1.55, y + 1.5), (1.45, 1.45, y + 7.2)]
            q = Mesh()
            loft(q, loft_c, C_STONE, S, 3)
            m.merge(q, (s * 3.75, 0, t * 3.75))
    loft(m, [(3.9, 3.9, y + 1.5), (3.8, 3.8, y + 7.2)], C_STONE * 0.72, S, 6)
    for sd in range(4):
        r = ry(sd * TAU / 4)
        d = Mesh()
        for s in (-1, 1):
            d.box((s * 1.55, y + 1.5, 4.7), (0.8, 3.9, 1.7), C_STONE2, S, sub=1.0)
        # Kepala kala di atas ambang pintu.
        d.box((0, y + 5.3, 4.8), (4.4, 0.8, 1.9), C_STONE2, S, sub=1.0)
        d.ico((0, y + 6.5, 5.2), 1.15, C_STONE2 * 0.95, 2, a=S, scale=(1.35, 0.95, 0.6), noise=0.12, seed=3)
        for s in (-1, 1):
            d.ico((s * 0.55, y + 6.75, 5.8), 0.26, C_STONE2 * 1.15, 1, a=S)
            d.tube([(s * 0.5, y + 5.75, 5.75), (s * 0.55, y + 5.45, 5.95)], [0.13, 0.03], 5, C_STONE2 * 1.2, a=S)
        d.box((0, y + 1.5, 3.95), (2.3, 3.8, 0.2), rgb("#1b1614"), 0.0)
        m.merge(d, r=r)
    # Atap bertingkat dengan ratna.
    yy = y + 7.2
    for i, (hs, h) in enumerate(((5.7, 2.0), (4.5, 2.0), (3.35, 1.9), (2.3, 1.7))):
        tier(m, hs, yy, h, C_STONE * (1.0 - 0.02 * i), 5, 0.42)
        loft(m, [(hs + 0.46, hs + 0.46, yy + h), (0.3, 0.3, yy + h + 0.02)], C_STONE2 * 0.9, S, 3)
        for sx in (-1, 0, 1):
            for sz in (-1, 0, 1):
                if sx or sz:
                    stupa(m, sx * (hs - 0.25), yy + h, sz * (hs - 0.25), 0.85 if sx and sz else 0.62, C_STONE2, 7)
        yy += h
    m.lathe([(1.7, yy), (1.7, yy + 0.3), (1.35, yy + 0.4), (1.3, yy + 1.5), (0.95, yy + 2.3), (0.45, yy + 2.8), (0.5, yy + 3.05), (0.25, yy + 3.2), (0.05, yy + 5.2), (0, yy + 5.3)], 14, C_STONE2, S)
    for hs, y0, h in H:
        c.box((0, y0, 0), (2 * hs + 0.9, h, 2 * hs + 0.9))
    for sd in range(4):
        r = ry(sd * TAU / 4)
        t = Col().ramp((0, 0, 21.6), (0, 7.8, 9.7), 4.0)
        for s in (-1, 1):
            t.box((s * 2.28, 0, 15.6), (0.55, 0.2, 11.8))
            t.quad(np.array([s * 2.0, 0.55, 21.6]), np.array([s * 2.55, 0.55, 21.6]), np.array([s * 2.55, 8.35, 9.6]), np.array([s * 2.0, 8.35, 9.6]))
            t.quad(np.array([s * 2.0, 0, 21.6]), np.array([s * 2.0, 0.55, 21.6]), np.array([s * 2.0, 8.35, 9.6]), np.array([s * 2.0, 7.8, 9.6]))
        c.t += [tuple(r @ np.asarray(p) for p in q) for q in t.t]
    c.box((0, 7.8, 0), (12.0, 1.5, 12.0)).box((0, 9.3, 0), (10.6, 5.7, 10.6))
    q = 15.0
    for hs, h in ((5.7, 2.0), (4.5, 2.0), (3.35, 1.9), (2.3, 1.7)):
        c.box((0, q, 0), (2 * hs + 0.9, h, 2 * hs + 0.9))
        q += h
    c.cyl((0, q, 0), 1.5, 2.6, 8, 0.4)


@prop(ao=3.0)
def candi_perwara(m, c):
    tier(m, 2.9, 0, 1.3, C_STONE, 5, 0.3)
    loft(m, [(3.2, 3.2, 1.3), (0.2, 0.2, 1.31)], C_STONE2 * 0.9, S, 4)
    steps(m, 0, 2.9, 4.7, 0, 1.3, 1.7, 6, C_STONE2)
    tier(m, 1.95, 1.3, 3.0, C_STONE, 4, 0.22)
    m.box((0, 1.6, 1.98), (1.1, 2.0, 0.12), rgb("#1b1614"), 0.0)
    m.box((0, 3.6, 2.05), (1.6, 0.42, 0.4), C_STONE2, S)
    y = 4.3
    for hs, h in ((1.95, 0.95), (1.45, 0.9), (0.95, 0.8)):
        tier(m, hs, y, h, C_STONE, 3, 0.24)
        loft(m, [(hs + 0.26, hs + 0.26, y + h), (0.1, 0.1, y + h + 0.01)], C_STONE2 * 0.9, S, 2)
        for sx in (-1, 1):
            for sz in (-1, 1):
                stupa(m, sx * (hs - 0.05), y + h, sz * (hs - 0.05), 0.42, C_STONE2, 6)
        y += h
    stupa(m, 0, y, 0, 1.1, C_STONE2, 10)
    c.box((0, 0, 0), (6.4, 1.3, 6.4)).ramp((0, 0, 5.0), (0, 1.3, 3.0), 1.8).box((0, 1.3, 0), (4.2, 3.0, 4.2)).box((0, 4.3, 0), (4.3, 2.7, 4.3), top=(0.45, 0.45))


@prop(ao=2.4)
def gapura(m, c):
    """Candi bentar: gerbang terbelah."""
    for s in (-1, 1):
        q = Mesh()
        y = 0.0
        for w, d, h in ((3.3, 2.5, 1.0), (2.7, 2.0, 2.2), (2.95, 2.25, 0.4), (2.2, 1.7, 1.5), (2.45, 1.95, 0.35), (1.65, 1.35, 1.15), (1.85, 1.55, 0.3), (1.1, 1.0, 0.9), (1.25, 1.15, 0.24), (0.55, 0.6, 0.9)):
            q.box((s * (1.75 + w / 2), y, 0), (w, h, d), rgb("#a9583c") if h > 0.5 and w > 0.6 else C_STONE2, S, sub=0.9)
            if 0.2 < h < 0.45:
                for t in (-1, 1):
                    q.box((s * (1.75 + w - 0.18), y + h, t * (d / 2 - 0.18)), (0.3, 0.55, 0.3), C_STONE2, S, taper=(0.25, 0.25))
            y += h
        m.merge(q)
        for t in (-1, 1):
            m.box((s * 3.1, 1.5, t * 1.05), (0.9, 1.1, 0.14), C_STONE2 * 0.95, S)
        c.box((s * 3.4, 0, 0), (3.3, 3.6, 2.5)).box((s * 2.85, 3.6, 0), (2.3, 5.4, 1.9), top=(0.35, 0.4))


@prop(ao=1.4)
def arca(m, c):
    """Dwarapala: penjaga gerbang bertubuh gempal."""
    m.box((0, 0, 0), (1.5, 0.55, 1.5), C_STONE, S, sub=0.7, taper=(0.92, 0.92))
    col = C_MOSSY * 1.15
    m.ico((0, 1.15, -0.05), 0.62, col, 2, a=S, scale=(1.05, 0.95, 0.85))
    m.ico((0, 1.62, -0.02), 0.52, col, 2, a=S, scale=(1.1, 0.75, 0.8))
    m.ico((0, 2.2, 0.05), 0.40, col * 1.05, 2, a=S, scale=(1.0, 1.0, 0.95))
    m.lathe([(0.42, 2.38), (0.36, 2.55), (0.20, 2.68), (0.16, 2.95), (0, 3.05)], 9, col * 0.95, S)
    for s in (-1, 1):
        m.ico((s * 0.42, 0.78, 0.35), 0.32, col, 2, a=S, scale=(0.85, 0.8, 1.25))
        m.ico((s * 0.17, 2.27, 0.38), 0.10, C_STONE2 * 1.15, 1, a=S)
        m.ico((s * 0.42, 2.15, 0.0), 0.13, col, 1, a=S, scale=(0.5, 1.3, 1))
        m.tube([(s * 0.55, 1.75, 0), (s * 0.80, 1.35, 0.15), (s * 0.62, 1.05, 0.48)], [0.19, 0.16, 0.13], 7, col, a=S)
        m.tube([(s * 0.10, 2.0, 0.38), (s * 0.12, 1.88, 0.45)], [0.04, 0.01], 4, C_STONE2 * 1.25, a=S)
    m.ico((0, 2.14, 0.44), 0.10, col, 1, a=S, scale=(1.3, 0.9, 1))
    m.tube([(0.62, 0.45, 0.62), (0.62, 1.15, 0.52), (0.60, 1.8, 0.50)], [0.10, 0.11, 0.17], 8, col * 0.9, a=S)
    c.box((0, 0, 0), (1.5, 2.6, 1.5), top=(0.6, 0.6))


@prop(ao=2.0)
def tembok(m, c):
    m.box((0, -0.3, 0), (11.6, 0.8, 1.3), C_STONE, S, sub=1.3)
    m.box((0, 0.5, 0), (11.6, 1.5, 0.9), rgb("#a9583c") * 0.95, S, sub=1.3)
    m.box((0, 2.0, 0), (11.6, 0.28, 1.25), C_STONE2, S, sub=1.3)
    m.box((0, 2.28, 0), (11.6, 0.22, 0.85), C_STONE2, S, sub=1.3)
    for x in (-5.4, 0, 5.4):
        m.box((x, 0, 0), (1.0, 2.7, 1.45), C_STONE, S, sub=0.9)
        m.box((x, 2.7, 0), (1.2, 0.2, 1.6), C_STONE2, S)
        stupa(m, x, 2.9, 0, 0.62, C_STONE2, 7)
    c.box((0, -0.3, 0), (11.6, 2.8, 1.25))


@prop(ao=1.6)
def tembok_rusak(m, c):
    r = np.random.default_rng(3)
    for k in range(6):
        x = -2.5 + k
        h = [1.5, 2.1, 1.2, 0.7, 0.9, 0.4][k]
        m.box((x, -0.2, 0), (1.0, h, 0.9), C_MOSSY * r.uniform(0.9, 1.1), S, sub=0.6, r=rot((0, 0, 1), r.uniform(-0.04, 0.04)))
    for k in range(5):
        m.box((r.uniform(-2.5, 2.8), -0.05, r.uniform(0.7, 1.7) * r.choice([-1, 1])), (r.uniform(0.4, 0.8), r.uniform(0.3, 0.45), r.uniform(0.4, 0.7)), C_STONE * r.uniform(0.85, 1.1), S, r=ry(r.uniform(0, 3)))
    c.box((-1.5, -0.2, 0), (3.0, 1.8, 0.9)).box((1.5, -0.2, 0), (3.0, 0.8, 0.9))


@prop(ao=1.6)
def pilar(m, c):
    m.box((0, -0.2, 0), (1.3, 0.55, 1.3), C_STONE, S)
    m.lathe([(0.55, 0.35), (0.42, 0.5), (0.40, 3.6), (0.52, 3.75), (0.62, 3.95)], 8, C_MOSSY * 1.1, S)
    m.box((0, 3.95, 0), (1.35, 0.4, 1.35), C_STONE2, S)
    stupa(m, 0, 4.35, 0, 0.7, C_STONE2, 8)
    c.box((0, -0.2, 0), (1.3, 0.55, 1.3)).cyl((0, 0.35, 0), 0.48, 3.6, 7).box((0, 3.95, 0), (1.35, 0.4, 1.35))


@prop(ao=1.6)
def pilar_rusak(m, c):
    m.box((0, -0.2, 0), (1.3, 0.55, 1.3), C_STONE, S)
    m.lathe([(0.55, 0.35), (0.42, 0.5), (0.41, 1.75), (0.30, 1.95), (0, 1.8)], 8, C_MOSSY * 1.1, S)
    m.tube([(0.9, 0.36, 0.8), (2.4, 0.32, 1.5)], 0.40, 8, C_MOSSY, a=S)
    m.box((-1.1, -0.1, 0.9), (0.8, 0.45, 0.7), C_STONE2, S, r=ry(0.7))
    c.box((0, -0.2, 0), (1.3, 0.55, 1.3)).cyl((0, 0.35, 0), 0.45, 1.5, 7).box((1.65, -0.05, 1.15), (1.8, 0.75, 0.8), ry(-0.44))


@prop(ao=1.8)
def altar_garuda(m, c):
    """Altar bulu Garuda di pelataran candi."""
    m.lathe([(2.6, 0), (2.6, 0.22), (2.3, 0.26), (2.3, 0.5), (0, 0.5)], 16, C_STONE, S)
    m.lathe([(0.9, 0.5), (0.7, 0.7), (0.62, 1.25), (0.95, 1.45), (0.95, 1.6), (0, 1.6)], 12, C_STONE2, S)
    g = C_GOLD * 0.95
    m.ico((0, 2.25, 0), 0.42, g, 2, a=ME, scale=(0.9, 1.35, 0.85))
    m.ico((0, 3.0, 0.12), 0.26, g, 2, a=ME)
    m.tube([(0, 3.0, 0.32), (0, 2.96, 0.56), (0, 2.84, 0.62)], [0.10, 0.06, 0.01], 6, C_GOLD * 0.75, a=ME)
    for k in range(3):
        m.tube([(0, 3.18, -0.02), (0, 3.42 + 0.05 * k, -0.12 - 0.12 * k)], [0.06, 0.01], 4, g, a=ME)
    for s in (-1, 1):
        m.ico((s * 0.11, 3.06, 0.31), 0.04, rgb("#20140c"), 1)
        for k in range(8):
            a = 0.25 + 0.17 * k
            L = 1.75 - 0.10 * abs(k - 2)
            d = np.array([s * math.cos(a), math.sin(a), -0.18])
            b = np.array([s * 0.30, 2.45, -0.06])
            q = np.array([-d[1] * s, d[0] * s, 0]) * 0.13
            m.sheet([[b - q, b + q], [b + d * L * 0.7 - q * 1.25, b + d * L * 0.7 + q * 1.25], [b + d * L - q * 0.2, b + d * L + q * 0.2]], g * (0.82 + 0.05 * k), ME, two=True)
    for k in range(5):
        a = (k - 2) * 0.24
        d = np.array([math.sin(a), -0.35, -0.9])
        b = np.array([0, 1.95, -0.25])
        m.sheet([[b - (0.06, 0, 0), b + (0.06, 0, 0)], [b + d * 0.9 - (0.12, 0, 0), b + d * 0.9 + (0.12, 0, 0)]], g * 0.85, ME, two=True)
    c.cyl((0, 0, 0), 2.6, 0.5, 14).cyl((0, 0.5, 0), 0.8, 2.6, 8)


# ---------------------------------------------------------------- lentera dan bangunan khusus
@prop(ao=3.0)
def sanggar(m, c):
    """Sanggar lentera: pelataran bundar dengan empat rusuk melengkung."""
    m.lathe([(8.4, -0.4), (8.4, 0.32), (8.0, 0.36), (8.0, 0.72), (6.6, 0.72)], 28, C_STONE, S)
    m.lathe([(6.6, 0.72), (6.6, 1.05), (6.2, 1.1), (3.0, 1.1)], 28, C_STONE2, S)
    m.lathe([(3.0, 1.1), (3.0, 1.42), (2.7, 1.46), (1.5, 1.46)], 20, C_STONE, S)
    m.lathe([(1.5, 1.46), (1.15, 1.7), (0.95, 2.2), (1.05, 2.45), (1.45, 2.65), (1.45, 2.85), (0, 2.85)], 14, C_STONE2, S)
    for k in range(4):
        r = ry(k * TAU / 4 + TAU / 8)
        t = np.linspace(0, 1, 11)
        p = np.column_stack([0 * t, 1.0 + 7.6 * t, 5.9 - 0.4 * np.sin(t * math.pi) + 1.15 * np.sin(t * math.pi) - 4.3 * t**2.6])
        w = 0.62 - 0.44 * t
        q = Mesh()
        q.tube(p, w, 6, np.array([C_STONE * (0.95 + 0.12 * (i % 2)) for i in range(11)]), a=S, flat=True)
        q.box((0, 1.05, 6.0), (1.5, 0.75, 1.5), C_STONE2, S, taper=(0.85, 0.85))
        for i in (3, 5, 7):
            q.ico(p[i] + (0, 0, w[i] * 0.8), 0.17, C_GOLD, 1, a=ME)
        m.merge(q, r=r)
        s = Mesh()
        steps(s, 0, 6.4, 9.6, -0.2, 1.1, 3.0, 5, C_STONE2)
        m.merge(s, r=ry(k * TAU / 4))
    m.lathe([(1.75, 8.35), (1.85, 8.5), (1.75, 8.68), (1.45, 8.68), (1.45, 8.35)], 16, C_STONE2, S)
    m.lathe([(1.6, 8.68), (0.9, 9.25), (0.35, 9.6), (0.42, 9.85), (0.12, 10.05), (0, 10.9)], 12, C_GOLD * 0.9, ME)
    c.cyl((0, -0.4, 0), 8.4, 1.12, 20).cyl((0, 0.7, 0), 6.6, 0.4, 18).cyl((0, 1.1, 0), 3.0, 0.36, 14).cyl((0, 1.46, 0), 1.3, 3.2, 10)
    for k in range(4):
        t = Col().ramp((0, -0.2, 9.8), (0, 1.1, 6.4), 3.0)
        r = ry(k * TAU / 4)
        c.t += [tuple(r @ np.asarray(p) for p in q) for q in t.t]
        t = Col().box((0, 1.0, 6.0), (1.3, 3.2, 1.3))
        r = ry(k * TAU / 4 + TAU / 8)
        c.t += [tuple(r @ np.asarray(p) for p in q) for q in t.t]


@prop(ao=3.0)
def mercusuar(m, c):
    m.lathe([(4.6, -0.5), (4.6, 0.5), (4.2, 0.6), (0, 0.6)], 20, C_STONE, S)
    n = 9
    for i in range(n):
        y0, y1 = 0.6 + 20.0 * i / n, 0.6 + 20.0 * (i + 1) / n
        r0, r1 = 2.85 - 1.25 * i / n, 2.85 - 1.25 * (i + 1) / n
        m.lathe([(r0, y0), (r1, y1)], 18, C_WHITE if i % 2 == 0 else C_RED, 0.0)
    for i in range(6):
        a = i * 1.7
        y = 3 + i * 2.8
        r = 2.85 - 1.25 * (y - 0.6) / 20
        m.box((math.sin(a) * r, y, math.cos(a) * r), (0.6, 1.0, 0.16), C_GLOW * 0.8, GL, r=ry(a))
    m.lathe([(1.6, 20.6), (2.7, 21.1), (2.7, 21.3), (0, 21.3)], 18, C_STONE2, S)
    for k in range(15):
        a = 0.34 + k / 14 * (TAU - 0.68)
        m.tube([(math.sin(a) * 2.55, 21.3, math.cos(a) * 2.55), (math.sin(a) * 2.55, 22.2, math.cos(a) * 2.55)], 0.035, 4, C_DARKW, a=ME, cap=False)
    m.tube([(math.sin(t) * 2.55, 22.2, math.cos(t) * 2.55) for t in np.linspace(0.34, TAU - 0.34, 24)], 0.045, 5, C_DARKW, a=ME, cap=False)
    m.lathe([(1.15, 21.3), (1.15, 23.3)], 12, C_GLOW, GL)
    for k in range(6):
        a = k / 6 * TAU
        m.tube([(math.sin(a) * 1.2, 21.3, math.cos(a) * 1.2), (math.sin(a) * 1.2, 23.4, math.cos(a) * 1.2)], 0.06, 4, C_DARKW, a=ME, cap=False)
    m.lathe([(1.7, 23.3), (1.55, 23.6), (0.6, 24.6), (0.15, 24.9), (0.2, 25.2), (0, 26.0)], 14, C_RED * 0.8, TL)
    # Tangga luar spiral supaya puncak bisa didaki.
    N = 78
    inner = lambda t: 2.85 - 1.25 * t + 1.10 * smooth(0.80, 0.90, t)
    for i in range(N + 1):
        t = i / N
        a = t * TAU * 3.0
        y = 0.6 + 20.62 * t
        r = float(inner(t)) + 0.62
        m.box((math.sin(a) * r, y, math.cos(a) * r), (1.25, 0.12, 0.92), C_LIGHTW * (0.85 + 0.1 * (i % 3)), W, r=ry(a + TAU / 4))
    c.cyl((0, -0.5, 0), 4.6, 1.1, 16).cyl((0, 0.6, 0), 2.85, 20.7, 14, 1.6).cyl((0, 20.9, 0), 2.7, 0.4, 14).cyl((0, 21.3, 0), 1.2, 3.4, 10, 0.4)
    prev = None
    for i in range(N + 1):
        t = i / N
        a = t * TAU * 3.0
        y = 0.72 + 20.62 * t
        r = float(inner(t))
        p, q = np.array([math.sin(a) * (r - 0.1), y, math.cos(a) * (r - 0.1)]), np.array([math.sin(a) * (r + 1.3), y, math.cos(a) * (r + 1.3)])
        if prev:
            c.quad(prev[0], prev[1], q, p)
        prev = (p, q)


@prop(ao=2.2)
def menara(m, c):
    """Menara pandang bambu, tempat melompat dan terbang."""
    H = 11.0
    leg = lambda s, t, y: (s * (2.0 - 0.75 * y / H), y, t * (2.0 - 0.75 * y / H))
    for s in (-1, 1):
        for t in (-1, 1):
            m.tube([leg(s, t, -0.3), leg(s, t, H + 2.6)], 0.11, 6, C_BAMBU * 0.85, a=W)
    for y0 in (0.2, 2.9, 5.6, 8.3):
        y1 = y0 + 2.7
        for a, b in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
            m.tube([leg(*a, y1), leg(*b, y1)], 0.06, 5, C_BAMBU, a=W, cap=False)
            if b != (-1, 1) or y0 > 0.5:
                m.tube([leg(*a, y0), leg(*b, y1)], 0.05, 5, C_BAMBU * 0.9, a=W, cap=False)
    m.box((0, H, 0), (3.9, 0.16, 3.9), C_LIGHTW, W, sub=0.8)
    for s in (-1, 1):
        m.tube([(s * 1.85, H + 1.0, -1.85), (s * 1.85, H + 1.0, 1.85)], 0.05, 5, C_BAMBU, a=W)
        m.tube([(-1.85, H + 1.0, s * 1.85), (-0.7 if s > 0 else 1.85, H + 1.0, s * 1.85)], 0.05, 5, C_BAMBU, a=W)
    loft(m, [(2.5, 2.5, H + 2.5), (1.4, 1.4, H + 3.2), (0.08, 0.08, H + 4.4)], C_ALANG, TH, 5)
    loft(m, [(2.5, 2.5, H + 2.5), (2.4, 2.4, H + 2.4), (0.6, 0.6, H + 3.4)], C_ALANG * 0.5, TH, 3)
    m.tube([(1.95, H, 1.95), (1.95, H + 5.8, 1.95)], 0.045, 5, C_BAMBU, a=W)
    m.sheet([[(1.95 + 0.42 * k, H + 5.7 - 0.1 * k, 1.95 + 0.06 * math.sin(k)), (1.95 + 0.42 * k, H + 4.5 + 0.12 * k, 1.95 + 0.06 * math.sin(k))] for k in range(5)], C_RED, CL, two=True)
    # Tangga landai zigzag dua lajur supaya kepala tidak terbentur lajur di atasnya.
    for i in range(4):
        y0, y1 = 2.75 * i, 2.75 * (i + 1)
        s = 1 if i % 2 == 0 else -1
        lane = 2.75 if i % 2 == 0 else 4.0
        for k in range(9):
            t = (k + 0.5) / 9
            m.box((s * (-2.4 + 4.8 * t), y0 + (y1 - y0) * t, lane), (0.55, 0.08, 1.1), C_LIGHTW, W)
        for z in (lane - 0.55, lane + 0.55):
            m.tube([(s * -2.5, y0, z), (s * 2.5, y1, z)], 0.055, 5, C_BAMBU, a=W)
        m.box((s * 3.05, y1 - 0.08, 3.38), (1.3, 0.12, 2.6), C_LIGHTW, W, sub=0.8)
        for z in (2.15, 4.6):
            m.tube([(s * 3.6, -0.2, z), (s * 3.6, y1 + 0.95, z)], 0.07, 5, C_BAMBU, a=W)
        m.tube([(s * 3.6, y1 + 0.9, 2.15), (s * 3.6, y1 + 0.9, 4.6)], 0.045, 5, C_BAMBU, a=W)
        c.ramp((s * -2.6, y0, lane), (s * 2.7, y1, lane), 1.2).box((s * 3.05, y1 - 0.2, 3.38), (1.3, 0.24, 2.6))
    m.box((-2.3, H - 0.02, 2.2), (2.9, 0.12, 1.5), C_LIGHTW, W, sub=0.8)
    c.box((0, H - 0.1, 0), (3.9, 0.26, 3.9)).box((-2.3, H - 0.12, 2.2), (2.9, 0.24, 1.6)).box((0, H + 2.5, 0), (5.0, 1.9, 5.0), top=(0.05, 0.05))
    for s in (-1, 1):
        for t in (-1, 1):
            c.box((s * 1.7, 0, t * 1.7), (0.3, H + 2.5, 0.3))


@prop(ao=2.0, ground=False)
def jembatan(m, c):
    """Jembatan bambu melengkung sepanjang 34 meter, arah lintasan = X."""
    L = 17.0
    f = lambda x: 1.5 * (1 - (x / L) ** 2)
    n = 62
    for i in range(n):
        x = -L + 2 * L * (i + 0.5) / n
        m.box((x, f(x) - 0.08, 0), (0.50, 0.09, 3.0 + 0.1 * (i % 3)), C_LIGHTW * (0.82 + 0.08 * (i % 4)), W, sub=1.5)
    xs = np.linspace(-L, L, 19)
    for s in (-1, 1):
        m.tube([(x, f(x) - 0.22, s * 1.2) for x in xs], 0.11, 6, C_DARKW, a=W)
        m.tube([(x, f(x) + 1.0, s * 1.5) for x in xs], 0.06, 6, C_BAMBU, a=W)
        m.tube([(x, f(x) + 0.55, s * 1.5) for x in xs], 0.04, 5, C_BAMBU, a=W)
        for x in xs:
            m.tube([(x, f(x) - 0.3, s * 1.5), (x, f(x) + 1.1, s * 1.5)], 0.055, 5, C_BAMBU * 0.85, a=W, cap=False)
        for x in (-8.0, 0.0, 8.0):
            m.tube([(x, f(x) - 7.0, s * 1.7), (x, f(x) - 0.1, s * 1.25)], 0.14, 6, C_DARKW, a=W, cap=False)
        for x in (-16.5, 16.5):
            m.tube([(x, -0.6, s * 1.6), (x, 2.3, s * 1.6)], 0.11, 6, C_RED * 0.8, a=W)
            lantern(m, (x, 1.7 + f(x), s * 1.6), 1.0)
    for a, b in zip(xs, xs[1:]):
        for z0, z1 in ((-1.55, 1.55),):
            c.quad(np.array([a, f(a), z0]), np.array([a, f(a), z1]), np.array([b, f(b), z1]), np.array([b, f(b), z0]))
        for s in (-1, 1):
            c.quad(np.array([a, f(a) - 0.2, s * 1.55]), np.array([b, f(b) - 0.2, s * 1.55]), np.array([b, f(b) + 1.05, s * 1.55]), np.array([a, f(a) + 1.05, s * 1.55]))


@prop(ao=1.4)
def gong(m, c):
    m.box((0, 0, 0), (2.5, 0.16, 0.9), C_DARKW, W)
    for s in (-1, 1):
        m.tube([(s * 1.05, 0.1, 0), (s * 1.05, 2.35, 0)], 0.10, 8, C_RED * 0.85, a=W)
        m.ico((s * 1.05, 2.45, 0), 0.15, C_GOLD, 1, a=ME)
        m.tube([(s * 1.05, 2.2, 0), (s * 1.42, 2.42, 0), (s * 1.62, 2.85, 0)], [0.10, 0.09, 0.02], 6, C_GOLD, a=ME)
    m.tube([(-1.15, 2.2, 0), (1.15, 2.2, 0)], 0.09, 7, C_RED * 0.85, a=W)
    g = rgb("#c98f3e")
    q = Mesh()
    q.lathe([(0.0, 0.16), (0.16, 0.14), (0.20, 0.04), (0.66, 0.0), (0.72, -0.04), (0.70, -0.20), (0.0, -0.16)], 22, g, ME)
    m.merge(q, (0, 1.28, 0.02), rot((1, 0, 0), TAU / 4))
    for s in (-1, 1):
        m.tube([(s * 0.42, 2.15, 0), (s * 0.40, 1.82, 0)], 0.018, 4, C_ALANG)
    c.box((0, 0, 0), (2.5, 2.4, 0.7))


@prop(ao=1.0)
def batu_loncat(m, c):
    m.lathe([(1.15, -5.0), (1.2, -0.3), (1.08, 0.0), (0, 0.04)], 10, C_STONE, S)
    m.ico((0.5, 0.0, 0.4), 0.25, C_MOSSY, 1, a=S, scale=(1.4, 0.3, 1))
    c.cyl((0, -5.0, 0), 1.18, 5.02, 9)


@prop(ao=1.0)
def api_unggun(m, c):
    for k in range(9):
        a = k / 9 * TAU
        m.ico((math.cos(a) * 0.72, 0.08, math.sin(a) * 0.72), 0.20, C_STONE * (0.8 + 0.1 * (k % 3)), 1, a=S, scale=(1.1, 0.8, 0.9), noise=0.2, seed=k)
    for k in range(5):
        a = k / 5 * TAU + 0.3
        m.tube([(math.cos(a) * 0.55, 0.05, math.sin(a) * 0.55), (math.cos(a + 2.6) * 0.12, 0.42, math.sin(a + 2.6) * 0.12)], [0.075, 0.055], 6, C_DARKW * 0.7, a=W)
    m.lathe([(0.5, 0.03), (0, 0.10)], 9, rgb("#ff6a1f"), GL)
    c.cyl((0, 0, 0), 0.75, 0.3, 7)


@prop(ao=1.4)
def tenda(m, c):
    col = rgb("#7a4a35")
    n = 7
    for s in (-1, 1):
        g = [[(x, 0.0 + 2.3 * t - 0.12 * math.sin(math.pi * t), s * 1.75 * (1 - t)) for t in np.linspace(0, 1, 5)] for x in np.linspace(-1.7, 1.7, n)]
        m.sheet(g if s < 0 else g[::-1], col, CL, two=True)
        m.tube([(s * 1.75, -0.1, 1.0), (s * 1.75, 2.75, -0.12)], 0.05, 5, C_WOOD, a=W)
        m.tube([(s * 1.75, -0.1, -1.0), (s * 1.75, 2.75, 0.12)], 0.05, 5, C_WOOD, a=W)
    m.tube([(-1.95, 2.35, 0), (1.95, 2.35, 0)], 0.05, 5, C_WOOD, a=W)
    m.box((0, 0.0, 0), (2.6, 0.12, 1.6), C_ALANG * 0.7, TH)
    c.box((0, 0, 0), (3.5, 2.3, 3.4), top=(1, 0.04))


@prop(ao=1.2)
def pagar_duri(m, c):
    r = np.random.default_rng(8)
    for k in range(9):
        x = -2.0 + 0.5 * k
        h = r.uniform(1.5, 2.1)
        m.tube([(x, -0.2, 0), (x + r.uniform(-0.1, 0.1), h * 0.86, 0.35), (x + r.uniform(-0.12, 0.12), h, 0.55)], [0.10, 0.085, 0.005], 6, C_WOOD * r.uniform(0.7, 1.0), a=W)
    for y in (0.5, 1.05):
        m.tube([(-2.2, y, 0.16 * y + 0.05), (2.2, y + 0.05, 0.16 * y + 0.05)], 0.055, 5, C_DARKW, a=W)
    c.box((0, -0.2, 0.15), (4.4, 1.9, 0.4))


@prop(ao=1.2)
def totem(m, c):
    """Tiang topeng, tanda wilayah gerombolan Kala."""
    m.tube([(0, -0.3, 0), (0, 3.3, 0)], [0.17, 0.13], 7, C_DARKW, a=W)
    for y, s, col in ((2.35, 1.0, C_RED * 0.8), (1.25, 0.8, rgb("#cfc3a8"))):
        m.ico((0, y, 0.17), 0.48 * s, col, 2, a=W, scale=(0.9, 1.15, 0.42))
        for t in (-1, 1):
            m.ico((t * 0.17 * s, y + 0.12 * s, 0.37 * s), 0.10 * s, rgb("#ffcf4a"), 1, a=GL)
            m.tube([(t * 0.30 * s, y + 0.40 * s, 0.15), (t * 0.55 * s, y + 0.75 * s, 0.12), (t * 0.48 * s, y + 1.05 * s, 0.1)], [0.09 * s, 0.06 * s, 0.01], 5, C_WHITE * 0.9, a=W)
            m.tube([(t * 0.14 * s, y - 0.24 * s, 0.34 * s), (t * 0.16 * s, y - 0.02 * s, 0.42 * s)], [0.05 * s, 0.01], 4, C_WHITE, a=W)
        m.box((0, y - 0.32 * s, 0.32 * s), (0.42 * s, 0.12 * s, 0.10), rgb("#2a0f0c"), 0.0)
    c.box((0, 0, 0.1), (0.6, 3.2, 0.6))


@prop(ao=6.0, ground=False)
def pulau_langit(m, c):
    """Pulau melayang: puncak berumput di atas akar batu."""
    R, n, k = 13.0, 30, 9
    top, low = [], []
    seed = 5
    edge = [1 + 0.16 * fnoise(np.array([[math.cos(a) * 1.4, 0, math.sin(a) * 1.4]]), seed, 3)[0] for a in np.linspace(0, TAU, n + 1)]
    edge[-1] = edge[0]
    for i in range(n + 1):
        a = i / n * TAU
        rt, rl = [], []
        for j in range(k):
            t = j / (k - 1)
            r = R * edge[i] * t
            p = np.array([[math.cos(a) * r, 0, math.sin(a) * r]])
            y = 1.1 * (1 - t**2) + 0.55 * fnoise(p * 0.21, 9, 2)[0] * (1 - t**4) - 0.55 * t**6
            rt.append((p[0][0], y, p[0][2]))
        for j in range(k + 2):
            t = j / (k + 1)
            r = R * edge[i] * (1 - t) ** 0.62 * (1 + 0.22 * fnoise(np.array([[math.cos(a) * 2, t * 3.4, math.sin(a) * 2]]), 11, 3)[0] * (1 - t))
            y = -0.55 - 17.0 * t**1.25 * (1 + 0.12 * math.sin(a * 5))
            rl.append((math.cos(a) * r, y, math.sin(a) * r))
        top.append(rt)
        low.append(rl)
    top[-1], low[-1] = top[0], low[0]
    grass, rock = rgb("#6f9a3a"), rgb("#8a7d6c")
    g = np.array(top)
    cc = np.array([[grass * (0.92 + 0.16 * vnoise(np.array([q]) * 0.5, 2)[0]) for q in row] for row in g])
    m.sheet(g[::-1], cc[::-1].reshape(-1, 3), 0.0, n=np.tile((0, 1.0, 0), (g.shape[0] * g.shape[1], 1)))
    lw = np.array(low)
    lc = np.array([[rock * (0.95 - 0.35 * j / (k + 1)) * (1 + 0.12 * ((j + i) % 2)) for j in range(k + 2)] for i in range(n + 1)])
    m.sheet(lw, lc.reshape(-1, 3), S)
    for i in range(12):
        a = i * 2.4
        r = R * 0.94
        x, z = math.cos(a) * r, math.sin(a) * r
        L = 2.0 + 2.5 * ((i * 37) % 10) / 10
        m.tube([(x, -0.3, z), (x * 1.03, -0.3 - L * 0.5, z * 1.03), (x * 1.0, -0.3 - L, z)], [0.09, 0.06, 0.01], 4, rgb("#5d7d34"))
    q = Mesh()
    q.sheet(g[::-1], grass)
    q.sheet(lw, rock)
    c.mesh(q)


@prop(ao=4.0)
def beringin(m, c):
    """Batang beringin raksasa: jalinan akar gantung. Tajuknya ada di flora."""
    r = np.random.default_rng(77)
    bark = rgb("#7b6a58")
    for i in range(15):
        a = i / 15 * TAU
        s, e = r.uniform(2.6, 4.6), r.uniform(0.8, 1.5)
        t = np.linspace(0, 1, 9)
        rad = s * (1 - t) ** 2.4 + e
        aa = a + 0.9 * t + r.uniform(-0.1, 0.1)
        p = np.column_stack([np.cos(aa) * rad, -0.7 + 12.5 * t**0.92, np.sin(aa) * rad])
        w = 0.62 - 0.20 * t + 0.10 * np.sin(t * 9 + i)
        m.tube(p, w, 7, np.array([bark * (0.72 + 0.3 * ((k + i) % 2)) for k in range(9)]), a=W)
    m.tube([(0, 0, 0), (0, 12, 0)], 1.35, 9, bark * 0.5, a=W)
    for i in range(9):
        a = i / 9 * TAU + 0.2
        L = r.uniform(6.5, 9.5)
        b = np.array([math.cos(a) * 1.2, r.uniform(9.5, 11.5), math.sin(a) * 1.2])
        e = np.array([math.cos(a + 0.25) * L, r.uniform(12.5, 16.0), math.sin(a + 0.25) * L])
        mid = (b + e) / 2 + (0, 1.2, 0)
        t = np.linspace(0, 1, 7)[:, None]
        p = (1 - t) ** 2 * b + 2 * t * (1 - t) * mid + t**2 * e
        m.tube(p, np.linspace(0.62, 0.18, 7), 7, bark, a=W)
        for k in range(3):
            q = p[2 + k * 2] if 2 + k * 2 < 7 else p[-1]
            if r.random() < 0.75:
                g = q * (1, 0, 1) + (r.uniform(-0.4, 0.4), -0.5, r.uniform(-0.4, 0.4))
                m.tube([q, (q + g) / 2 + r.normal(0, 0.18, 3), g], [0.10, 0.11, 0.17], 5, bark * 0.92, a=W, cap=False)
                c.box((g[0], 0, g[2]), (0.4, 4.0, 0.4))
    c.cyl((0, -0.6, 0), 3.0, 4.0, 10, 1.9).cyl((0, 3.4, 0), 1.9, 9.0, 10, 1.7)


def build_all(only=None):
    objs, shapes, names = [], [], []
    for name, (fn, dist, st, ground) in REG.items():
        if only and name not in only:
            continue
        m, c = Mesh(), Col()
        fn(m, c)
        bake_ao(m, 30, dist, st, ground)
        o = m.object(name)
        objs.append(o)
        names.append(name)
        shapes.append(c.t)
        print(f"{name:14s} {sum(len(p.vertices) - 2 for p in o.data.polygons):6d} segitiga, tabrakan {len(c.t)}", flush=True)
    return objs, names, shapes


if __name__ == "__main__":
    args = sys.argv[1:]
    out = args[0]
    only = args[args.index("--only") + 1].split(",") if "--only" in args else None
    part = args[args.index("--part") + 1] if "--part" in args else None
    reset()
    if part:
        i, n = map(int, part.split("/"))
        only = [k for j, k in enumerate(REG) if j % n == i]
    objs, names, shapes = build_all(only)
    tag = f"_{part.split('/')[0]}" if part else ""
    export(f"{out}/props{tag}.glb", objs)
    d = [float(len(shapes))]
    for t in shapes:
        d.append(float(len(t)))
        d += [float(v) for q in t for p in q for v in p]
    with open(f"{out}/colliders{tag}.json", "w") as fh:
        json.dump({"names": names, "shapes": [[round(float(v), 3) for q in t for p in q for v in p] for t in shapes]}, fh)
    if "--preview" in args:
        x = 0.0
        row = []
        for o in objs:
            w = max(o.dimensions.x, o.dimensions.y)
            x += w / 2 + 1
            o.location.x = x
            x += w / 2 + 1
        cx = x / 2
        preview(args[args.index("--preview") + 1], objs, (1400, 620), (cx, 9 + x * 0.10, x * 0.62 + 12), (cx, 3.5, 0), 20, fov=62)

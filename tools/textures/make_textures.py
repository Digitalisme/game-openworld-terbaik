"""Tekstur prosedural yang menyambung mulus: detail tanah, noise, awan, air."""
import sys
import numpy as np
from PIL import Image

OUT = sys.argv[1] if len(sys.argv) > 1 else "web/public/tex"
rng = np.random.default_rng(42)


def fade(t):
    return t * t * t * (t * (t * 6 - 15) + 10)


def perlin(n, freq, seed):
    r = np.random.default_rng(seed)
    a = r.uniform(0, 2 * np.pi, (freq, freq))
    gx, gy = np.cos(a), np.sin(a)
    c = (np.arange(n) + 0.5) / n * freq
    x, y = np.meshgrid(c, c)
    xi, yi = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - xi, y - yi
    u, v = fade(fx), fade(fy)

    def g(ix, iy, dx, dy):
        ix, iy = ix % freq, iy % freq
        return gx[iy, ix] * dx + gy[iy, ix] * dy

    a0 = g(xi, yi, fx, fy)
    b0 = g(xi + 1, yi, fx - 1, fy)
    c0 = g(xi, yi + 1, fx, fy - 1)
    d0 = g(xi + 1, yi + 1, fx - 1, fy - 1)
    return ((a0 + (b0 - a0) * u) * (1 - v) + (c0 + (d0 - c0) * u) * v) * 1.5


def fbm(n, freq, octv, seed, gain=0.5):
    s, amp, tot = 0, 1.0, 0
    for o in range(octv):
        s = s + amp * perlin(n, freq * 2**o, seed + o * 17)
        tot += amp
        amp *= gain
    return s / tot


def worley(n, cells, seed, jitter=1.0):
    r = np.random.default_rng(seed)
    px = (r.random((cells, cells)) - 0.5) * jitter + 0.5
    py = (r.random((cells, cells)) - 0.5) * jitter + 0.5
    c = (np.arange(n) + 0.5) / n * cells
    x, y = np.meshgrid(c, c)
    xi, yi = np.floor(x).astype(int), np.floor(y).astype(int)
    d1 = np.full((n, n), 9.0)
    d2 = np.full((n, n), 9.0)
    idc = np.zeros((n, n))
    ids = r.random((cells, cells))
    for j in (-1, 0, 1):
        for i in (-1, 0, 1):
            cx, cy = xi + i, yi + j
            wx, wy = cx % cells, cy % cells
            d = np.hypot(cx + px[wy, wx] - x, cy + py[wy, wx] - y)
            near = d < d1
            d2 = np.where(near, d1, np.minimum(d2, d))
            idc = np.where(near, ids[wy, wx], idc)
            d1 = np.where(near, d, d1)
    return d1, d2, idc


def norm01(a):
    lo, hi = np.percentile(a, 0.5), np.percentile(a, 99.5)
    return np.clip((a - lo) / (hi - lo), 0, 1)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def layer(alb, h, strength):
    """Gabung pengali albedo dan normal dari tinggi."""
    dx = (np.roll(h, 1, 1) - np.roll(h, -1, 1)) * strength
    dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * strength
    inv = 1 / np.sqrt(dx * dx + dy * dy + 1)
    return np.stack([np.clip(alb, 0, 1), dx * inv * 0.5 + 0.5, dy * inv * 0.5 + 0.5], -1)


def strokes(n, count, length, width, seed, spread=np.pi):
    """Sapuan pendek acak, dasar tekstur rumput."""
    r = np.random.default_rng(seed)
    img = np.zeros((n, n))
    for _ in range(count):
        x, y, a = r.random() * n, r.random() * n, r.uniform(-spread, spread)
        l = length * r.uniform(0.6, 1.4)
        v = r.uniform(0.25, 1)
        t = np.linspace(0, 1, int(l * 1.5))
        bend = r.uniform(-0.6, 0.6)
        cx = x + np.cos(a + bend * t) * t * l
        cy = y + np.sin(a + bend * t) * t * l
        for w in range(-width, width + 1):
            xi = np.round(cx + np.cos(a + 1.57) * w * (1 - t)).astype(int) % n
            yi = np.round(cy + np.sin(a + 1.57) * w * (1 - t)).astype(int) % n
            img[yi, xi] = np.maximum(img[yi, xi], v * (0.45 + 0.55 * t) * (1 - abs(w) / (width + 1)))
    return img


def detail(n=512):
    out = []
    # 0 rumput
    s = strokes(n, 9000, 26, 1, 1)
    m = fbm(n, 5, 4, 3)
    out.append(layer(0.30 + 0.42 * s + 0.16 * m, s * 0.8 + m * 0.4, 2.2))
    # 1 pasir: riak angin
    f = fbm(n, 4, 4, 11)
    yy = np.linspace(0, 1, n, endpoint=False)[:, None]
    xx = np.linspace(0, 1, n, endpoint=False)[None, :]
    rip = np.sin(2 * np.pi * (yy * 14 + xx * 3 + f * 1.7)) * 0.5 + 0.5
    g = rng.random((n, n))
    out.append(layer(0.44 + 0.10 * rip + 0.10 * f + 0.07 * (g - 0.5), rip**1.6 * 1.1 + f * 0.6 + g * 0.05, 1.7))
    # 2 tanah jalan: kerikil
    d1, d2, c = worley(n, 26, 21)
    peb = ss(0.42, 0.10, d1) * (c > 0.45)
    f = fbm(n, 6, 5, 23)
    out.append(layer(0.42 + 0.20 * peb * (0.4 + c) + 0.20 * f, peb * 1.4 + f * 1.1, 1.9))
    # 3 batu: retakan berlapis
    w = fbm(n, 3, 4, 31)
    d1, d2, c = worley(n, 7, 33)
    e1 = ss(0.0, 0.16, d2 - d1 + w * 0.10)
    d1b, d2b, cb = worley(n, 17, 35)
    e2 = ss(0.0, 0.14, d2b - d1b + w * 0.12)
    f = fbm(n, 8, 5, 37)
    h = e1 * 1.4 + e2 * 0.5 + f * 0.8 + c * 0.8
    out.append(layer(0.24 + 0.17 * e1 + 0.09 * e2 + 0.12 * c + 0.16 * f, h, 3.0))
    # 4 abu vulkanik
    d1, d2, c = worley(n, 34, 41)
    f = fbm(n, 6, 5, 43)
    peb = ss(0.5, 0.05, d1)
    out.append(layer(0.38 + 0.26 * peb * c + 0.26 * f, peb * 1.2 + f * 1.2, 2.2))
    # 5 pelataran batu andesit
    k = 6
    u, v = xx * k, yy * k
    row = np.floor(v)
    u = u + (row % 2) * 0.5
    fu, fv = u - np.floor(u), v - np.floor(v)
    edge = np.minimum(np.minimum(fu, 1 - fu), np.minimum(fv, 1 - fv)) + fbm(n, 24, 2, 51) * 0.02
    tile = ss(0.015, 0.075, edge)
    idd = np.random.default_rng(5).random((k, k))[(row % k).astype(int), (np.floor(u) % k).astype(int)]
    f = fbm(n, 9, 5, 53)
    out.append(layer(0.17 + 0.22 * tile + 0.13 * idd * tile + 0.17 * f, tile * 2.0 + f * 0.7, 2.4))
    img = np.concatenate(out, 0)
    Image.fromarray((img * 255 + 0.5).astype(np.uint8)).save(f"{OUT}/detail.webp", quality=88, method=6)


def noise(n=256):
    r = norm01(fbm(n, 4, 6, 61))
    g = norm01(fbm(n, 8, 5, 71))
    d1, _, _ = worley(n, 12, 81)
    b = np.clip(1 - d1, 0, 1)
    Image.fromarray((np.stack([r, g, b], -1) * 255).astype(np.uint8)).save(f"{OUT}/noise.png", optimize=True)


def warp(a, dx, dy):
    """Geser tekstur menyambung dengan medan pergeseran (dalam piksel)."""
    n = a.shape[0]
    y, x = np.mgrid[0:n, 0:n].astype(float)
    x, y = (x + dx) % n, (y + dy) % n
    i, j = x.astype(int), y.astype(int)
    u, v = x - i, y - j
    i1, j1 = (i + 1) % n, (j + 1) % n
    return (a[j, i] * (1 - u) + a[j, i1] * u) * (1 - v) + (a[j1, i] * (1 - u) + a[j1, i1] * u) * v


def clouds(n=512):
    # Gumpalan kumulus: bentuk besar yang tepinya digembungkan oleh bola-bola Worley.
    big = norm01(fbm(n, 3, 3, 95, 0.42))
    puff = 0
    for c, w, sd in ((9, 0.5, 91), (19, 0.3, 92), (37, 0.2, 93)):
        d, _, _ = worley(n, c, sd)
        puff = puff + w * np.sqrt(np.clip(1 - d * d * 1.25, 0, 1))
    wx, wy = fbm(n, 6, 3, 131) * 22, fbm(n, 6, 3, 137) * 22
    puff = warp(puff, wx, wy)
    base = norm01(big * 0.80 + puff * 0.34 * (0.35 + big))
    # Serpihan tepi: noise menggelembung (nilai mutlak) yang dipuntir, tanpa kisi sel yang teratur.
    bil = 0
    for o, fr in enumerate((7, 15, 31, 63)):
        bil = bil + np.sqrt(np.abs(perlin(n, fr, 141 + o))) * 0.58**o
    det = norm01(warp(norm01(bil) * 0.66 + norm01(fbm(n, 9, 5, 97)) * 0.34, wy * 0.55, wx * 0.55))
    # Sirus: noise yang ditarik memanjang.
    s = fbm(n, 4, 5, 99)
    y, x = np.mgrid[0:n, 0:n]
    ci = perlin(n, 4, 101) * 0.6
    for o, fr in enumerate((8, 16, 32, 64)):
        p = perlin(n, fr, 103 + o)
        ci = ci + p[(y * 3) % n, (x + (s * 40).astype(int)) % n] * 0.5 ** (o + 1)
    img = np.stack([base, det, norm01(ci)], -1)
    # Tanpa kompresi rugi: subsampling warna WebP meninggalkan pola kotak saat awan diperbesar.
    im = Image.fromarray((img * 255 + 0.5).astype(np.uint8))
    im.save(f"{OUT}/clouds.webp", lossless=True, quality=100, method=6)


def water(n=512):
    h = np.zeros((n, n))
    y, x = np.mgrid[0:n, 0:n] / n
    r = np.random.default_rng(7)
    for i in range(70):
        k = r.integers(2, 26)
        a = r.uniform(0, 2 * np.pi)
        kx, ky = int(round(np.cos(a) * k)), int(round(np.sin(a) * k))
        kk = np.hypot(kx, ky)
        if kk < 1:
            continue
        ph = r.uniform(0, 2 * np.pi)
        # Lekukannya juga harus berfrekuensi bulat, kalau tidak tepi ubinnya tidak menyambung.
        qx, qy = int(round(ky / kk)), int(round(-kx / kk))
        w = np.sin(2 * np.pi * (kx * x + ky * y) + ph + 0.6 * np.sin(2 * np.pi * (qx * x + qy * y) + ph))
        h += (np.exp(w - 1)) / kk**1.15
    h = norm01(h)
    dx = (np.roll(h, 1, 1) - np.roll(h, -1, 1)) * 14
    dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * 14
    inv = 1 / np.sqrt(dx * dx + dy * dy + 1)
    # Buih: jaring sel seperti kaustik.
    wob = fbm(n, 6, 3, 111) * 0.10
    d1, d2, _ = worley(n, 10, 112)
    e1, e2, _ = worley(n, 21, 113)
    foam = ss(0.22, 0.0, d2 - d1 + wob) * 0.8 + ss(0.2, 0.0, e2 - e1 + wob) * 0.4
    img = np.stack([dx * inv * 0.5 + 0.5, dy * inv * 0.5 + 0.5, np.clip(foam, 0, 1)], -1)
    # Tanpa kehilangan mutu: kompresi biasa mencampur buih ke arah ombak dan merusak sambungan tepi.
    Image.fromarray((img * 255).round().astype(np.uint8)).save(f"{OUT}/water.webp", lossless=True, quality=100, method=6)


if __name__ == "__main__":
    # Tanpa nama, semua tekstur dibuat; dengan nama, hanya yang disebut.
    todo = {"detail": detail, "noise": noise, "clouds": clouds, "water": water}
    for name in [a for a in sys.argv[2:] if a in todo] or todo:
        todo[name]()

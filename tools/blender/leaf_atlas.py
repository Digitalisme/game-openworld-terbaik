"""Atlas daun 1024² (digambar 2×): rumpun daun, pelepah kelapa, pisang, pakis, dan bunga."""
import math
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

S = 2048
im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
rng = np.random.default_rng(3)


def cell(x, y, w=1, h=1):
    k = S // 4
    return x * k, y * k, w * k, h * k


def leaf(d, x, y, ang, l, w, col, rib=True):
    """Satu helai daun berujung lancip."""
    n = 14
    pts, back = [], []
    for i in range(n + 1):
        t = i / n
        ww = w * math.sin(math.pi * t**0.75) ** 0.85
        px, py = x + math.cos(ang) * l * t, y + math.sin(ang) * l * t
        nx, ny = -math.sin(ang), math.cos(ang)
        pts.append((px + nx * ww, py + ny * ww))
        back.append((px - nx * ww, py - ny * ww))
    d.polygon(pts + back[::-1], fill=col)
    if rib:
        hi = tuple(min(255, int(c * 1.16)) for c in col[:3]) + (255,)
        d.polygon(pts + [(x + math.cos(ang) * l, y + math.sin(ang) * l), (x, y)], fill=hi)
        lo = tuple(int(c * 0.80) for c in col[:3]) + (255,)
        d.line([(x, y), (x + math.cos(ang) * l * 0.94, y + math.sin(ang) * l * 0.94)], fill=lo, width=max(2, int(w * 0.12)))


def tone(v):
    v = int(255 * max(0.0, min(1.0, v)))
    return (v, v, v, 255)


def cluster(box, n, l, w, spread, layers=3, seed=0, gap=0.0):
    """Rumpun membulat: lapisan belakang gelap, depan terang."""
    r = np.random.default_rng(seed)
    x0, y0, bw, bh = box
    t = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
    d = ImageDraw.Draw(t)
    for la in range(layers):
        k = la / max(1, layers - 1)
        for i in range(n):
            a = r.uniform(0, math.tau)
            rad = bw * spread * math.sqrt(r.random()) * (1 - 0.25 * k)
            if rad < bw * gap:
                continue
            x, y = bw / 2 + math.cos(a) * rad, bh / 2 + math.sin(a) * rad
            ang = a + (r.uniform(-0.9, 0.9) if r.random() > 0.38 else r.uniform(-3.1, 3.1))
            v = 0.42 + 0.40 * k + r.uniform(-0.07, 0.10) - 0.10 * (y / bh - 0.5)
            ll = bw * l * r.uniform(0.75, 1.2)
            ex, ey = x + math.cos(ang) * ll, y + math.sin(ang) * ll
            m = bw * 0.03
            if not (m < ex < bw - m and m < ey < bh - m):
                ang = math.atan2(bh / 2 - y, bw / 2 - x) + r.uniform(-0.6, 0.6)
            leaf(d, x, y, ang, ll, bw * w * r.uniform(0.8, 1.2), tone(v))
        # Isi tengah rumpun supaya tidak berlubang.
        for i in range(9):
            ang = r.uniform(0, math.tau)
            o = bw * 0.05
            leaf(d, bw / 2 - math.cos(ang) * o, bh / 2 - math.sin(ang) * o, ang, bw * l, bw * w, tone(0.44 + 0.38 * k + r.uniform(-0.05, 0.08)))
    im.paste(t, (x0, y0))


# (0,0) rumpun daun lebar, (1,0) rumpun daun kecil
cluster(cell(0, 0), 30, 0.20, 0.050, 0.33, seed=1)
cluster(cell(1, 0), 62, 0.13, 0.032, 0.36, seed=2)

# (2,0)+(3,0) pelepah kelapa: pangkal di kiri, ujung di kanan
x0, y0, w, h = cell(2, 0, 2, 1)
t = Image.new("RGBA", (w, h), (0, 0, 0, 0))
d = ImageDraw.Draw(t)
for side in (-1, 1):
    for i in range(64):
        k = i / 63
        x = w * (0.03 + 0.93 * k)
        l = h * 0.47 * math.sin(math.pi * min(1, 0.16 + 0.80 * k)) ** 0.62
        ang = side * (1.10 - 0.62 * k)
        v = 0.56 + 0.26 * rng.random() + 0.08 * k
        leaf(d, x, h / 2, ang, l, h * 0.019, tone(v), rib=False)
d.polygon([(0, h / 2 - 9), (w * 0.97, h / 2 - 2), (w * 0.97, h / 2 + 2), (0, h / 2 + 9)], fill=(226, 214, 150, 255))
im.paste(t, (x0, y0))

# (0,1)+(1,1) daun pisang
x0, y0, w, h = cell(0, 1, 2, 1)
t = Image.new("RGBA", (w, h), (0, 0, 0, 0))
d = ImageDraw.Draw(t)
N = 120
for side in (-1, 1):
    top = []
    for i in range(N + 1):
        k = i / N
        ww = h * 0.42 * math.sin(math.pi * min(1, 0.05 + 0.93 * k)) ** 0.42
        top.append((w * (0.02 + 0.95 * k), h / 2 + side * ww))
    d.polygon([(w * 0.02, h / 2)] + top + [(w * 0.97, h / 2)], fill=tone(0.78 if side < 0 else 0.70))
    for i in range(46):
        k = i / 45
        x = w * (0.03 + 0.93 * k)
        ww = h * 0.42 * math.sin(math.pi * min(1, 0.05 + 0.93 * k)) ** 0.42
        v = 0.60 + 0.24 * rng.random()
        d.line([(x, h / 2), (x + 26, h / 2 + side * ww)], fill=tone(v), width=9)
    # Sobekan khas daun pisang.
    for i in range(7):
        k = rng.uniform(0.15, 0.92)
        x = w * k
        ww = h * 0.46
        d.polygon([(x, h / 2 + side * ww * rng.uniform(0.25, 0.6)), (x + 16, h / 2 + side * ww * 1.1), (x + 40, h / 2 + side * ww * 1.1)], fill=(0, 0, 0, 0))
d.polygon([(0, h / 2 - 11), (w * 0.97, h / 2 - 3), (w * 0.97, h / 2 + 3), (0, h / 2 + 11)], fill=(238, 232, 170, 255))
im.paste(t, (x0, y0))

# (2,1)+(3,1) pakis
x0, y0, w, h = cell(2, 1, 2, 1)
t = Image.new("RGBA", (w, h), (0, 0, 0, 0))
d = ImageDraw.Draw(t)
for side in (-1, 1):
    for i in range(34):
        k = i / 33
        x = w * (0.05 + 0.90 * k)
        l = h * 0.44 * (1 - k) ** 0.75 + 10
        ang = side * (1.28 - 0.35 * k)
        for j in range(9):
            q = j / 8
            px, py = x + math.cos(ang) * l * q, h / 2 + math.sin(ang) * l * q
            for s2 in (-1, 1):
                leaf(d, px, py, ang + s2 * 0.95, 26 * (1 - q * 0.75) * (0.4 + 0.6 * (1 - k)) + 7, 5.5, tone(0.58 + 0.3 * rng.random()), rib=False)
        d.line([(x, h / 2), (x + math.cos(ang) * l, h / 2 + math.sin(ang) * l)], fill=tone(0.6), width=4)
d.line([(0, h / 2), (w * 0.96, h / 2)], fill=(190, 170, 120, 255), width=8)
im.paste(t, (x0, y0))

# (0,2) bambu, (1,2) jarum cemara
x0, y0, w, h = cell(0, 2)
t = Image.new("RGBA", (w, h), (0, 0, 0, 0))
d = ImageDraw.Draw(t)
for i in range(9):
    a = rng.uniform(-1.0, 1.0) + math.pi / 2
    bx, by = w / 2 + rng.uniform(-40, 40), h * 0.06
    l = h * rng.uniform(0.45, 0.80)
    ex, ey = bx + math.cos(a) * l, by + math.sin(a) * l
    d.line([(bx, by), (ex, ey)], fill=(190, 185, 120, 255), width=5)
    for j in range(8):
        q = 0.2 + 0.8 * j / 7
        px, py = bx + math.cos(a) * l * q, by + math.sin(a) * l * q
        for s2 in (-1, 1):
            leaf(d, px, py, a + s2 * rng.uniform(0.3, 0.8), h * 0.17, h * 0.017, tone(0.52 + 0.4 * rng.random()), rib=False)
im.paste(t, (x0, y0))
x0, y0, w, h = cell(1, 2)
t = Image.new("RGBA", (w, h), (0, 0, 0, 0))
d = ImageDraw.Draw(t)
d.line([(w / 2, 4), (w / 2, h * 0.93)], fill=(120, 92, 70, 255), width=12)
for i in range(420):
    k = rng.random()
    y = h * (0.02 + 0.90 * k)
    wd = w * 0.46 * (1 - k * 0.62) * (0.72 + 0.28 * abs(math.sin(k * 21)))
    s2 = rng.choice([-1, 1])
    a = s2 * rng.uniform(0.35, 1.0)
    l = wd * rng.uniform(0.5, 1.0)
    d.line([(w / 2, y), (w / 2 + math.sin(a) * l, y + math.cos(a) * l * 0.75)], fill=tone(0.42 + 0.45 * rng.random()), width=5)
im.paste(t, (x0, y0))

# (2,2) kipas lontar
x0, y0, w, h = cell(2, 2)
t = Image.new("RGBA", (w, h), (0, 0, 0, 0))
d = ImageDraw.Draw(t)
cx, cy = w / 2, h * 0.66
for i in range(31):
    a = math.pi * (1.5 + (i / 30 - 0.5) * 1.42)
    l = h * 0.62 * (0.86 + 0.14 * math.sin(i * 1.7))
    leaf(d, cx, cy, a, l, h * 0.028, tone(0.56 + 0.28 * (i % 2) + 0.08 * rng.random()), rib=False)
d.line([(cx, cy), (cx, h)], fill=(196, 178, 110, 255), width=16)
im.paste(t, (x0, y0))

# (3,2) semak padat
cluster(cell(3, 2), 46, 0.16, 0.046, 0.35, layers=4, seed=9)

# (0,3) bunga: sepatu merah, kamboja putih, kecil kuning, ungu
x0, y0, w, h = cell(0, 3)
t = Image.new("RGBA", (w, h), (0, 0, 0, 0))
d = ImageDraw.Draw(t)


def flower(cx, cy, r, petals, col, core, wide):
    for lay in (0.82, 1.0):
        for i in range(petals):
            a = i / petals * math.tau + (0.3 if lay < 1 else 0)
            c = tuple(int(v * lay) for v in col) + (255,)
            leaf(d, cx, cy, a, r, r * wide, c, rib=False)
    d.ellipse([cx - r * 0.2, cy - r * 0.2, cx + r * 0.2, cy + r * 0.2], fill=core + (255,))


q = w / 4
flower(q, q, q * 0.92, 5, (226, 38, 44), (250, 206, 92), 0.42)
flower(3 * q, q, q * 0.92, 5, (252, 248, 236), (250, 196, 60), 0.40)
flower(q, 3 * q, q * 0.92, 7, (250, 190, 48), (196, 104, 30), 0.26)
flower(3 * q, 3 * q, q * 0.92, 6, (232, 110, 170), (252, 232, 160), 0.36)
im.paste(t, (x0, y0))

# (1,3) teratai: daun bulat
x0, y0, w, h = cell(1, 3)
t = Image.new("RGBA", (w, h), (0, 0, 0, 0))
d = ImageDraw.Draw(t)
d.pieslice([10, 10, w - 10, h - 10], 12, 348, fill=tone(0.70))
for i in range(22):
    a = math.radians(14 + i * 332 / 21)
    d.line([(w / 2, h / 2), (w / 2 + math.cos(a) * w * 0.46, h / 2 + math.sin(a) * h * 0.46)], fill=tone(0.88), width=5)
d.arc([10, 10, w - 10, h - 10], 12, 348, fill=tone(0.5), width=9)
im.paste(t, (x0, y0))

# (2,3) lamun; (3,3) kulit kayu buram
x0, y0, w, h = cell(2, 3)
t = Image.new("RGBA", (w, h), (0, 0, 0, 0))
d = ImageDraw.Draw(t)
for i in range(15):
    x = w * (0.08 + 0.84 * i / 14)
    sway = rng.uniform(-30, 30)
    top = h * rng.uniform(0.03, 0.35)
    v = 0.5 + 0.4 * rng.random()
    d.polygon([(x - 11, h), (x + 11, h), (x + sway * 0.6 + 9, (h + top) / 2), (x + sway, top), (x + sway * 0.6 - 9, (h + top) / 2)], fill=tone(v))
im.paste(t, (x0, y0))
x0, y0, w, h = cell(3, 3)
g = rng.normal(0, 1, (h // 4, w // 16))
b = Image.fromarray(np.uint8(np.clip(198 + g * 26, 0, 255))).resize((w, h), Image.BICUBIC)
im.paste(Image.merge("RGBA", (b, b, b, Image.new("L", (w, h), 255))), (x0, y0))

# Sebarkan warna ke area transparan supaya mipmap tidak bertepi hitam.
a = im.split()[3]
rgbim = im.convert("RGB")
solid = np.asarray(a) > 8
arr = np.asarray(rgbim).astype(float)
acc, wt = np.where(solid[..., None], arr, 0), solid.astype(float)
fill = acc.copy()
for r in (6, 18, 48, 120):
    num = np.stack([np.asarray(Image.fromarray(acc[..., c].astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), float) for c in range(3)], -1)
    den = np.asarray(Image.fromarray((wt * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), float) / 255
    est = num / np.maximum(den, 1e-3)[..., None]
    hole = (fill.sum(-1) == 0) & (den > 0.004)
    fill[hole] = est[hole]
fill[fill.sum(-1) == 0] = 120
out = Image.merge("RGBA", (*Image.fromarray(np.uint8(np.clip(fill, 0, 255))).split(), a)).resize((1024, 1024), Image.LANCZOS)
out.save(sys.argv[1] if len(sys.argv) > 1 else "web/public/tex/leaf.png", optimize=True)

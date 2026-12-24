"""Tekstur bahan bangunan: papan, andesit, ijuk, genteng, anyaman bambu, batik. Menyambung mulus."""
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "../textures"))
_argv, sys.argv = sys.argv, ["x", "/tmp"]
import importlib.util

spec = importlib.util.spec_from_file_location("mt", os.path.join(os.path.dirname(__file__), "../textures/make_textures.py"))
src = open(spec.origin).read().split("\ndetail()\nnoise()")[0]
ns = {}
exec(compile(src, spec.origin, "exec"), ns)
sys.argv = _argv
fbm, worley, ss, layer, perlin = (ns[k] for k in ("fbm", "worley", "ss", "layer", "perlin"))

n = 512
y, x = np.mgrid[0:n, 0:n] / n
R = np.random.default_rng(9)
out = []

# 0 papan kayu vertikal
k = 5
b = np.floor(x * k).astype(int) % k
fx = x * k - np.floor(x * k)
gap = ss(0.0, 0.045, np.minimum(fx, 1 - fx))
tone = R.random(k)[b]
grain = perlin(n, 4, 1)
g = 0
for o, f in enumerate((16, 32, 64)):
    p = perlin(n, f, 5 + o)
    g = g + p[(y * n * 0.14 + tone * 90).astype(int) % n, (x * n + grain * 9).astype(int) % n] * 0.6**o
out.append(layer(0.26 + 0.22 * gap + 0.14 * tone + 0.12 * g, gap * 1.8 + g * 0.45, 1.7))

# 1 andesit: balok besar tidak seragam
rows = 5
v = y * rows
r = np.floor(v).astype(int) % rows
cnt = np.array([3, 4, 3, 5, 4])[r]
off = np.array([0.0, 0.35, 0.6, 0.15, 0.8])[r]
u = x * cnt + off
fu, fv = u - np.floor(u), v - np.floor(v)
e = np.minimum(np.minimum(fu, 1 - fu) / cnt * 3.4, np.minimum(fv, 1 - fv) * 0.7) + fbm(n, 20, 3, 21) * 0.022
blk = ss(0.012, 0.060, e)
idd = R.random((rows, 8))[r, np.floor(u).astype(int) % 8]
f = fbm(n, 7, 6, 23, 0.6)
pit = ss(0.35, 0.05, worley(n, 40, 24)[0]) * 0.5
out.append(layer(0.17 + 0.24 * blk + 0.12 * idd * blk + 0.20 * f - 0.10 * pit, blk * 1.9 + f * 0.9 - pit * 0.6, 2.4))

# 2 ijuk / alang-alang: lapisan serat menurun
rows = 7
v = y * rows + fbm(n, 9, 3, 31) * 0.28
fv = v - np.floor(v)
s = 0
for o, fr in enumerate((32, 64, 128)):
    p = perlin(n, fr, 33 + o)
    s = s + p[(y * n * 0.10).astype(int) % n, (x * n).astype(int) % n] * 0.7**o
edge = ss(0.0, 0.30, fv)
out.append(layer(0.20 + 0.26 * edge + 0.24 * s * 0.8 + 0.06 * fbm(n, 5, 3, 37), edge * 1.3 + s * 0.8, 2.0))

# 3 genteng tanah liat
rows, cols = 9, 8
v = y * rows
r = np.floor(v)
u = x * cols + (r % 2) * 0.5
fu, fv = u - np.floor(u), v - np.floor(v)
arch = np.sqrt(np.clip(1 - (fu * 2 - 1) ** 2, 0, 1))
lip = fv < (0.18 + 0.80 * (0.35 + 0.65 * arch))
h = np.where(lip, 0.55 * arch + 0.5 * (1 - fv), 0.0)
idd = R.random((rows, cols + 1))[r.astype(int) % rows, np.floor(u).astype(int) % cols]
out.append(layer(0.20 + 0.27 * np.where(lip, 0.6 + 0.4 * (1 - fv), 0.15) + 0.16 * idd + 0.10 * fbm(n, 8, 4, 41), h * 1.7, 2.2))

# 4 gedek: anyaman bambu diagonal kepang
k = 12
u, v = x * k, y * k
iu, iv = np.floor(u).astype(int), np.floor(v).astype(int)
fu, fv = u - iu, v - iv
over = ((iu + iv * 1) // 2) % 2 == 0
a = np.where(over, np.sin(np.pi * fv), np.sin(np.pi * fu)) ** 0.5
end = np.where(over, ss(0, 0.12, np.minimum(fu, 1 - fu)) * 0.3 + 0.7, ss(0, 0.12, np.minimum(fv, 1 - fv)) * 0.3 + 0.7)
strand = np.where(over, perlin(n, 64, 51)[(y * n).astype(int), (x * n * 0.1).astype(int) % n], perlin(n, 64, 52)[(y * n * 0.1).astype(int) % n, (x * n).astype(int)])
out.append(layer(0.20 + 0.28 * a * end + np.where(over, 0.06, 0.0) + 0.10 * strand, a * end * 1.5, 1.8))

# 5 batik kawung: irisan empat lingkaran
k = 6
u, v = x * k, y * k
fu, fv = u - np.floor(u) - 0.5, v - np.floor(v) - 0.5
d = np.minimum.reduce([np.hypot(fu - sx * 0.25, (fv - sy * 0.25)) for sx in (-1, 1) for sy in (-1, 1)])
rx = (fu + fv) * 0.7071
ry = (fu - fv) * 0.7071
pet = np.maximum(1 - ((np.abs(rx) - 0.33) / 0.27) ** 2 - (ry / 0.13) ** 2, 1 - ((np.abs(ry) - 0.33) / 0.27) ** 2 - (rx / 0.13) ** 2)
petal = ss(0.0, 0.10, pet)
seed = ss(0.10, 0.0, np.abs(pet - 0.62))
dot = ss(0.075, 0.05, np.hypot(fu, fv)) + ss(0.075, 0.05, np.hypot(np.abs(fu) - 0.5, np.abs(fv) - 0.5))
weave = 0.02 * np.sin(2 * np.pi * x * 128) * np.sin(2 * np.pi * y * 128)
out.append(layer(0.22 + 0.46 * petal - 0.22 * seed * petal + 0.40 * dot + weave, 0.15 * petal, 0.6))

img = np.concatenate(out, 0)
Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8)).save(_argv[1] if len(_argv) > 1 else "web/public/tex/bahan.webp", quality=88, method=6)

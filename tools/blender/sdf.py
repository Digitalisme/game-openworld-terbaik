"""Pemahatan organik dengan signed distance field, lalu marching cubes dan decimate Blender."""
import math

import bpy
import numpy as np
from lib import norm
from skimage import measure

A = lambda *v: np.array(v, float)


def ell(c, r, rot=None):
    c, r = np.asarray(c, float), np.asarray(r, float)

    def f(p):
        q = p - c
        if rot is not None:
            q = q @ rot
        k0 = np.linalg.norm(q / r, axis=1)
        k1 = np.linalg.norm(q / (r * r), axis=1)
        return k0 * (k0 - 1) / np.maximum(k1, 1e-9)

    f.box = (c - r.max() * 1.05, c + r.max() * 1.05)
    return f


def cap(a, b, ra, rb=None):
    a, b = np.asarray(a, float), np.asarray(b, float)
    rb = ra if rb is None else rb
    ba = b - a
    l2 = max(1e-9, ba @ ba)

    def f(p):
        h = np.clip((p - a) @ ba / l2, 0, 1)
        return np.linalg.norm(p - a - np.outer(h, ba), axis=1) - (ra + (rb - ra) * h)

    r = max(ra, rb)
    f.box = (np.minimum(a, b) - r, np.maximum(a, b) + r)
    return f


def chain(pts, radii):
    """Rangkaian kapsul berjari-jari berubah."""
    fs = [cap(p, q, r, s) for p, q, r, s in zip(pts, pts[1:], radii, radii[1:])]
    f = lambda p: np.minimum.reduce([g(p) for g in fs])
    f.box = (np.min([g.box[0] for g in fs], 0), np.max([g.box[1] for g in fs], 0))
    return f


def rbox(c, h, r=0.02, rot=None):
    c, h = np.asarray(c, float), np.asarray(h, float)

    def f(p):
        q = p - c
        if rot is not None:
            q = q @ rot
        d = np.abs(q) - h + r
        return np.linalg.norm(np.maximum(d, 0), axis=1) + np.minimum(d.max(1), 0) - r

    m = np.linalg.norm(h)
    f.box = (c - m, c + m)
    return f


def cone_shell(y0, y1, r0, r1, th, sq=1.0, c=(0, 0), fold=0.0, nf=9):
    """Kain melingkar: selubung kerucut setebal th, sq memipihkan arah z."""

    def f(p):
        x, z = p[:, 0] - c[0], (p[:, 2] - c[1]) / sq
        t = np.clip((p[:, 1] - y0) / (y1 - y0), 0, 1)
        a = np.arctan2(x, z)
        rr = r0 + (r1 - r0) * t + fold * np.sin(a * nf) * (1 - t)
        d = np.abs(np.hypot(x, z) - rr) - th
        dy = np.maximum(y0 - p[:, 1], p[:, 1] - y1)
        return np.maximum(d * 0.92, dy)

    m = max(r0, r1) + th + abs(fold)
    f.box = (A(c[0] - m, y0 - 0.01, c[1] - m), A(c[0] + m, y1 + 0.01, c[1] + m))
    return f


def join(*fs, k=0.0):
    """Gabungan halus."""

    def f(p):
        d = fs[0](p)
        for g in fs[1:]:
            e = g(p)
            if k > 0:
                h = np.clip(0.5 + 0.5 * (e - d) / k, 0, 1)
                d = e * (1 - h) + d * h - k * h * (1 - h)
            else:
                d = np.minimum(d, e)
        return d

    f.box = (np.min([g.box[0] for g in fs], 0), np.max([g.box[1] for g in fs], 0))
    return f


def cut(a, b, k=0.01):
    """a dikurangi b."""

    def f(p):
        d, e = a(p), -b(p)
        h = np.clip(0.5 - 0.5 * (e - d) / k * -1, 0, 1)
        return np.maximum(d, e) + 0 * h

    f.box = a.box
    return f


def below(f0, y):
    f = lambda p: np.maximum(f0(p), p[:, 1] - y)
    f.box = f0.box
    return f


def above(f0, y):
    f = lambda p: np.maximum(f0(p), y - p[:, 1])
    f.box = f0.box
    return f


def mirror(f0):
    """Cerminkan terhadap bidang x=0 (sumber di sisi x positif)."""

    def f(p):
        q = p.copy()
        q[:, 0] = np.abs(q[:, 0])
        return f0(q)

    lo, hi = f0.box
    m = max(abs(lo[0]), abs(hi[0]))
    f.box = (A(-m, lo[1], lo[2]), A(m, hi[1], hi[2]))
    return f


def bumpy(f0, amp, freq, seed=0):
    from lib import fnoise

    f = lambda p: f0(p) + amp * fnoise(p * freq, seed, 2)
    f.box = (f0.box[0] - amp, f0.box[1] + amp)
    return f


def gradient(f, p, e=0.002):
    g = np.zeros_like(p)
    for k in range(3):
        d = np.zeros(3)
        d[k] = e
        g[:, k] = f(p + d) - f(p - d)
    return norm(g)


def polygonize(f, res, tris):
    """Kembalikan (simpul, muka, normal) yang sudah disederhanakan menjadi ± tris segitiga."""
    lo, hi = f.box
    lo, hi = lo - res * 2.5, hi + res * 2.5
    n = np.ceil((hi - lo) / res).astype(int) + 1
    ax = [lo[k] + np.arange(n[k]) * res for k in range(3)]
    g = np.stack(np.meshgrid(*ax, indexing="ij"), -1).reshape(-1, 3)
    vol = f(g).reshape(n)
    v, t, _, _ = measure.marching_cubes(vol, 0.0, spacing=(res,) * 3, gradient_direction="ascent")
    v = v + lo
    me = bpy.data.meshes.new("t")
    me.from_pydata(v.tolist(), [], t.tolist())
    o = bpy.data.objects.new("t", me)
    bpy.context.scene.collection.objects.link(o)
    if len(t) > tris:
        d = o.modifiers.new("d", "DECIMATE")
        d.ratio = tris / len(t)
        d.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get()
    em = o.evaluated_get(dg).to_mesh()
    v = np.array([p.co[:] for p in em.vertices])
    t = [tuple(p.vertices) for p in em.polygons]
    bpy.data.objects.remove(o)
    # Pastikan muka menghadap keluar menurut gradien.
    nn = gradient(f, v)
    a, b, c = (v[[q[i] for q in t]] for i in range(3))
    fn = np.cross(b - a, c - a)
    mid = nn[[q[0] for q in t]] + nn[[q[1] for q in t]] + nn[[q[2] for q in t]]
    flip = (fn * mid).sum(1) < 0
    t = [q[::-1] if s else q for q, s in zip(t, flip)]
    return v, t, nn

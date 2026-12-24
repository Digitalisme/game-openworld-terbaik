"""Pustaka pemodelan prosedural di atas bpy: bangun mesh dari numpy, AO, ekspor GLB."""
import math
import os

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

TAU = math.tau
# Kelas material yang disimpan di alpha warna simpul (dibaca shader).
PLAIN, WOOD, STONE, THATCH, TILE, WOVEN, CLOTH, GLOW, METAL = range(9)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def rgb(h):
    """Heksadesimal sRGB menjadi linear."""
    h = h.lstrip("#")
    c = np.array([int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def norm(v):
    v = np.asarray(v, float)
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.maximum(n, 1e-9)


def rot(axis, a):
    x, y, z = norm(axis)
    c, s = math.cos(a), math.sin(a)
    t = 1 - c
    return np.array([[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]])


def ry(a):
    return rot((0, 1, 0), a)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Mesh:
    """Penampung mesh dalam ruang Y-atas (sama dengan three.js)."""

    def __init__(self):
        self.v, self.n, self.uv, self.c, self.f = [], [], [], [], []
        self.count = 0

    def add(self, v, f, color=(1, 1, 1), n=None, uv=None, a=0.0):
        v = np.asarray(v, float).reshape(-1, 3)
        k = len(v)
        c = np.asarray(color, float)
        if c.ndim == 1:
            c = np.tile(c[:3], (k, 1))
        aa = np.full((k, 1), a) if np.isscalar(a) else np.asarray(a, float).reshape(-1, 1)
        self.v.append(v)
        self.n.append(np.full((k, 3), np.nan) if n is None else np.asarray(n, float).reshape(-1, 3))
        self.uv.append(np.zeros((k, 2)) if uv is None else np.asarray(uv, float).reshape(-1, 2))
        self.c.append(np.hstack([c, aa]))
        self.f += [tuple(int(i) + self.count for i in q) for q in f]
        self.count += k
        return self

    def merge(self, o, t=(0, 0, 0), r=None, s=1.0):
        v, n, uv, c, f = o.arrays()
        r = np.eye(3) if r is None else r
        v2 = (v * s) @ r.T + np.asarray(t, float)
        self.v.append(v2)
        self.n.append(n @ r.T)
        self.uv.append(uv)
        self.c.append(c)
        self.f += [tuple(i + self.count for i in q) for q in f]
        self.count += len(v)
        return self

    def arrays(self):
        return np.vstack(self.v), np.vstack(self.n), np.vstack(self.uv), np.vstack(self.c), self.f

    # ---- bentuk dasar ----
    def box(self, c, size, color, a=PLAIN, r=None, sub=0.0, taper=(1, 1), bevel=0.0):
        """Kotak dengan titik tengah alas di c. taper mengecilkan sisi atas."""
        sx, sy, sz = size
        nx = max(1, int(math.ceil(sx / sub))) if sub else 1
        ny = max(1, int(math.ceil(sy / sub))) if sub else 1
        nz = max(1, int(math.ceil(sz / sub))) if sub else 1
        r = np.eye(3) if r is None else r

        def face(o, u, w, nu, nw):
            g = [(o + np.outer(np.full(nw + 1, i / nu), u) + np.outer(np.arange(nw + 1) / nw, w)) for i in range(nu + 1)]
            v = np.vstack(g)
            q = [(i * (nw + 1) + j, (i + 1) * (nw + 1) + j, (i + 1) * (nw + 1) + j + 1, i * (nw + 1) + j + 1) for i in range(nu) for j in range(nw)]
            t = v[:, 1:2] / sy
            k = np.hstack([1 + (taper[0] - 1) * t, np.ones_like(t), 1 + (taper[1] - 1) * t])
            self.add((v * k) @ r.T + np.asarray(c, float), q, color, a=a)

        X, Y, Z = np.array([sx, 0, 0.0]), np.array([0, sy, 0.0]), np.array([0, 0, sz * 1.0])
        o = np.array([-sx / 2, 0, -sz / 2])
        face(o + Z, X, Y, nx, ny)
        face(o + X, -X, Y, nx, ny)
        face(o + X + Z, -Z, Y, nz, ny)
        face(o, Z, Y, nz, ny)
        face(o + Y + Z, X, -Z, nx, nz)
        face(o, X, Z, nx, nz)
        return self

    def tube(self, path, radii, sides, color, a=PLAIN, cap=True, uv=None, twist=0.0, vary=0.0, seed=0, flat=False):
        """Tabung mengikuti lintasan titik."""
        p = np.asarray(path, float)
        n = len(p)
        rd = np.full(n, radii) if np.isscalar(radii) else np.asarray(radii, float)
        t = norm(np.gradient(p, axis=0))
        up = np.array([1.0, 0, 0]) if abs(t[0][1]) > 0.8 else np.array([0, 1.0, 0])
        x = norm(np.cross(up, t[0]))
        rng = np.random.default_rng(seed)
        vs, ns, us, cs, al = [], [], [], [], []
        col = np.asarray(color, float)
        for i in range(n):
            x = norm(x - t[i] * np.dot(x, t[i]))
            y = np.cross(t[i], x)
            for k in range(sides + 1):
                ang = k / sides * TAU + twist * i
                d = x * math.cos(ang) + y * math.sin(ang)
                j = 1 + (rng.random() - 0.5) * vary if k < sides else None
                if j is None:
                    vs.append(vs[-sides])
                else:
                    vs.append(p[i] + d * rd[i] * j)
                ns.append(d)
                us.append((k / sides, i / max(1, n - 1)))
                cs.append(col[i] if col.ndim == 2 else col)
                al.append(a[i] if not np.isscalar(a) else a)
        w = sides + 1
        f = [(i * w + k, i * w + k + 1, (i + 1) * w + k + 1, (i + 1) * w + k) for i in range(n - 1) for k in range(sides)]
        if uv is not None:
            us = [(uv[0] + u * uv[2], uv[1] + v * uv[3]) for u, v in us]
        base = len(vs)
        if cap:
            for end, sgn in ((0, -1), (n - 1, 1)):
                c0 = len(vs)
                vs.append(p[end])
                ns.append(t[end] * sgn)
                us.append(us[end * w])
                cs.append(col[end] if col.ndim == 2 else col)
                al.append(a[end] if not np.isscalar(a) else a)
                for k in range(sides + 1):
                    vs.append(vs[end * w + k])
                    ns.append(t[end] * sgn)
                    us.append(us[end * w])
                    cs.append(cs[end * w])
                    al.append(al[end * w])
                for k in range(sides):
                    f.append((c0, c0 + 1 + k + 1, c0 + 1 + k) if sgn < 0 else (c0, c0 + 1 + k, c0 + 2 + k))
        del base
        return self.add(vs, f, np.array(cs), None if flat else np.array(ns), us, np.array(al))

    def lathe(self, prof, sides, color, a=PLAIN, c=(0, 0, 0), square=False, off=0.0):
        """Putar profil [(r, y)] mengelilingi sumbu Y. square=True menghasilkan penampang persegi."""
        prof = np.asarray(prof, float)
        col = np.asarray(color, float)
        if square:
            sides = 4
            off = TAU / 8
        k = 1 / math.cos(TAU / 8) if square else 1
        for i in range(len(prof) - 1):
            (r0, y0), (r1, y1) = prof[i], prof[i + 1]
            for s in range(sides):
                a0, a1 = s / sides * TAU + off, (s + 1) / sides * TAU + off
                q = [(math.sin(t) * rr * k, y, math.cos(t) * rr * k) for t, rr, y in ((a0, r0, y0), (a1, r0, y0), (a1, r1, y1), (a0, r1, y1))]
                n = None
                if not square and sides > 6:
                    sl = norm(np.array([y1 - y0, r0 - r1]))
                    n = [(math.sin(t) * sl[0], sl[1], math.cos(t) * sl[0]) for t in (a0, a1, a1, a0)]
                cc = col[i] if col.ndim == 2 else col
                if r1 < 1e-5:
                    self.add(np.array(q[:3]) + c, [(0, 1, 2)], cc, None if n is None else n[:3], a=a)
                elif r0 < 1e-5:
                    self.add(np.array([q[0], q[2], q[3]]) + c, [(0, 1, 2)], cc, None if n is None else [n[0], n[2], n[3]], a=a)
                else:
                    self.add(np.array(q) + c, [(0, 1, 2, 3)], cc, n, a=a)
        return self

    def ico(self, c, r, color, sub=1, a=PLAIN, scale=(1, 1, 1), noise=0.0, seed=0):
        v, f = icosphere(sub)
        n = v.copy()
        if noise:
            v = v * (1 + noise * vnoise(v * 1.7 + seed * 3.1, seed))[:, None]
        s = np.asarray(scale, float)
        return self.add(v * r * s + np.asarray(c, float), f, color, norm(n / s), a=a)

    def sheet(self, grid, color, a=PLAIN, two=False, n=None, uv=None):
        """Permukaan dari grid titik [m][n]."""
        g = np.asarray(grid, float)
        m, k = g.shape[:2]
        f = [(i * k + j, (i + 1) * k + j, (i + 1) * k + j + 1, i * k + j + 1) for i in range(m - 1) for j in range(k - 1)]
        self.add(g.reshape(-1, 3), f, color if np.asarray(color).ndim == 1 else np.asarray(color).reshape(-1, 3), n, uv, a if np.isscalar(a) else np.asarray(a).reshape(-1))
        if two:
            self.add(g.reshape(-1, 3), [q[::-1] for q in f], color if np.asarray(color).ndim == 1 else np.asarray(color).reshape(-1, 3), None, uv, a)
        return self

    # ---- keluaran ----
    def object(self, name, smooth_angle=None, mat=None):
        v, n, uv, c, f = self.arrays()
        me = bpy.data.meshes.new(name)
        # Tukar ke Z-atas milik Blender.
        me.from_pydata([(p[0], -p[2], p[1]) for p in v], [], f)
        me.update()
        fl = np.array([i for q in f for i in q])
        u = me.uv_layers.new(name="UVMap")
        u.data.foreach_set("uv", np.column_stack([uv[fl][:, 0], 1 - uv[fl][:, 1]]).ravel().astype(np.float32))
        ca = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        ca.data.foreach_set("color", c.ravel().astype(np.float32))
        me.color_attributes.active_color = ca
        # Normal kosong diisi normal muka (bidang datar).
        fn = np.zeros((len(fl), 3))
        i = 0
        for q in f:
            p = v[list(q)]
            m = np.zeros(3)
            for a in range(len(q)):
                m += np.cross(p[a] - p[0], p[(a + 1) % len(q)] - p[0])
            fn[i : i + len(q)] = norm(m)
            i += len(q)
        ln = n[fl]
        ln = np.where(np.isnan(ln), fn, ln)
        me.normals_split_custom_set([(a[0], -a[2], a[1]) for a in ln])
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)
        if mat:
            me.materials.append(mat)
        return o


def icosphere(sub):
    t = (1 + math.sqrt(5)) / 2
    v = norm(np.array([(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)], float))
    f = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    v = list(map(tuple, v))
    for _ in range(sub):
        cache, nf = {}, []

        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in cache:
                cache[k] = len(v)
                v.append(tuple(norm((np.array(v[a]) + np.array(v[b])) / 2)))
            return cache[k]

        for a, b, c in f:
            x, y, z = mid(a, b), mid(b, c), mid(c, a)
            nf += [(a, x, z), (b, y, x), (c, z, y), (x, y, z)]
        f = nf
    return np.array(v), f


def vnoise(p, seed=0):
    """Noise nilai 3D halus, -1..1."""
    p = np.asarray(p, float) + seed * 13.7
    i = np.floor(p).astype(np.int64)
    f = p - i
    u = f * f * (3 - 2 * f)

    def h(q):
        k = (q[:, 0] * 374761393 + q[:, 1] * 668265263 + q[:, 2] * 2147483647 + seed * 1274126177) & 0xFFFFFFFF
        k = ((k ^ (k >> 13)) * 1274126177) & 0xFFFFFFFF
        return ((k ^ (k >> 16)) & 0xFFFF) / 32767.5 - 1

    s = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (u[:, 0] if a else 1 - u[:, 0]) * (u[:, 1] if b else 1 - u[:, 1]) * (u[:, 2] if c else 1 - u[:, 2])
                s = s + w * h(i + np.array([a, b, c]))
    return s


def fnoise(p, seed=0, octv=3):
    s, a, t = 0, 1.0, 0
    for o in range(octv):
        s = s + a * vnoise(np.asarray(p) * 2**o, seed + o)
        t += a
        a *= 0.5
    return s / t


def bake_ao(m, rays=40, dist=4.0, strength=0.85, ground=True, power=1.0):
    """AO berbasis sinar ke dalam warna simpul. Warna hasil = warna × AO."""
    v, n, uv, c, f = m.arrays()
    tris = [t for q in f for t in ((q[0], q[1], q[2]),) + (((q[0], q[2], q[3]),) if len(q) == 4 else ())]
    vv = [Vector(p) for p in v]
    if ground:
        lo, hi = v.min(0) - 30, v.max(0) + 30
        k = len(vv)
        vv += [Vector((lo[0], -0.02, lo[2])), Vector((hi[0], -0.02, lo[2])), Vector((hi[0], -0.02, hi[2])), Vector((lo[0], -0.02, hi[2]))]
        tris += [(k, k + 2, k + 1), (k, k + 3, k + 2)]
    tree = BVHTree.FromPolygons(vv, tris, epsilon=0.0)
    # Normal muka untuk simpul tanpa normal eksplisit.
    fn = np.zeros_like(v)
    for q in f:
        p = v[list(q)]
        nn = np.cross(p[1] - p[0], p[2] - p[0])
        for i in q:
            fn[i] += nn
    nn = norm(np.where(np.isnan(n), fn, n))
    g = (1 + math.sqrt(5)) / 2
    i = np.arange(rays) + 0.5
    ph, zz = TAU * i / g, 1 - i / rays
    rr = np.sqrt(1 - zz * zz)
    hemi = np.column_stack([np.cos(ph) * rr, np.sin(ph) * rr, zz])
    w = hemi[:, 2] / hemi[:, 2].sum()
    out = np.ones(len(v))
    cache = {}
    for k in range(len(v)):
        key = (tuple(np.round(v[k], 3)), tuple(np.round(nn[k], 2)))
        if key in cache:
            out[k] = cache[key]
            continue
        z = nn[k]
        x = norm(np.cross(z, (0, 1, 0) if abs(z[1]) < 0.9 else (1, 0, 0)))
        y = np.cross(z, x)
        d = hemi @ np.array([x, y, z])
        o = Vector(v[k] + z * 0.02)
        s = 0.0
        for j in range(rays):
            h = tree.ray_cast(o, Vector(d[j]), dist)
            s += w[j] * (1.0 if h[0] is None else min(1.0, (h[3] / dist) ** 0.7))
        cache[key] = out[k] = s
    ao = (1 - strength) + strength * np.clip(out, 0, 1) ** power
    c2 = c.copy()
    # Bayangan sedikit hangat supaya tidak tampak kotor.
    c2[:, :3] *= np.column_stack([ao**0.92, ao, ao**1.04])
    glow = np.abs(c[:, 3] - GLOW / 10) < 0.01
    c2[glow] = c[glow]
    k = 0
    for i, part in enumerate(m.c):
        m.c[i] = c2[k : k + len(part)]
        k += len(part)
    return m


def cls(k):
    """Kelas material sebagai nilai alpha."""
    return k / 10


def export(path, objs=None, anim=False, tangents=False):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs or bpy.context.scene.objects:
        o.select_set(True)
    kw = dict(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_vertex_color="ACTIVE",
        export_active_vertex_color_when_no_material=True,
        export_animations=anim,
        export_tangents=tangents,
        export_materials="EXPORT" if anim else "NONE",
        export_texcoords=True,
        export_normals=True,
    )
    if anim:
        kw |= dict(export_animation_mode="ACTIONS", export_force_sampling=True, export_optimize_animation_size=True, export_def_bones=False, export_anim_single_armature=True, export_skins=True, export_all_influences=False)
    bpy.ops.export_scene.gltf(**kw)
    print("->", os.path.basename(path), os.path.getsize(path) // 1024, "KB")


def preview(path, objs, size=(640, 480), cam=(4, 3, 6), look=(0, 1, 0), samples=24, bg=(0.55, 0.68, 0.8), fov=35, tex=None):
    """Render cepat Cycles untuk pemeriksaan mata."""
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.film_transparent = False
    sc.view_settings.view_transform = "Standard"
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (*bg, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    mat = bpy.data.materials.new("pv")
    mat.use_nodes = True
    nt = mat.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = 0.8
    at = nt.nodes.new("ShaderNodeVertexColor")
    at.layer_name = "Col"
    if tex:
        im = nt.nodes.new("ShaderNodeTexImage")
        im.image = bpy.data.images.load(os.path.abspath(tex), check_existing=True)
        mx = nt.nodes.new("ShaderNodeMix")
        mx.data_type = "RGBA"
        mx.blend_type = "MULTIPLY"
        mx.inputs[0].default_value = 1
        nt.links.new(at.outputs[0], mx.inputs[6])
        nt.links.new(im.outputs[0], mx.inputs[7])
        nt.links.new(mx.outputs[2], b.inputs["Base Color"])
        nt.links.new(im.outputs[1], b.inputs["Alpha"])
    else:
        nt.links.new(at.outputs[0], b.inputs["Base Color"])
    old = {}
    for o in objs:
        if o.type == "MESH" and (not o.data.materials or tex):
            old[o] = list(o.data.materials)
            o.data.materials.clear()
            o.data.materials.append(mat)
    c = bpy.data.objects.new("pc", bpy.data.cameras.new("pc"))
    sc.collection.objects.link(c)
    c.location = (cam[0], -cam[2], cam[1])
    d = Vector((look[0], -look[2], look[1])) - c.location
    c.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    c.data.angle = math.radians(fov)
    c.data.clip_end = 1000
    s = bpy.data.objects.new("ps", bpy.data.lights.new("ps", "SUN"))
    s.data.energy = 3.4
    s.data.angle = 0.06
    s.rotation_euler = (math.radians(48), 0, math.radians(38))
    sc.collection.objects.link(s)
    sc.camera = c
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(c)
    bpy.data.objects.remove(s)
    for o, m in old.items():
        o.data.materials.clear()
        for k in m:
            o.data.materials.append(k)

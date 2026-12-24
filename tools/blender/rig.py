"""Rangka humanoid dan hewan, bobot kulit, serta pemanggangan klip animasi."""
import math

import bpy
import numpy as np
from lib import *
from mathutils import Matrix, Quaternion, Vector

R2 = math.pi / 180


class Skeleton:
    """Sendi: nama -> (induk, posisi kepala, posisi ekor) dalam ruang Y-atas."""

    def __init__(self, joints):
        self.j = joints
        self.order = list(joints)

    def seg(self, n):
        return np.asarray(self.j[n][1], float), np.asarray(self.j[n][2], float)

    def armature(self, name):
        ad = bpy.data.armatures.new(name)
        ob = bpy.data.objects.new(name, ad)
        bpy.context.scene.collection.objects.link(ob)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.mode_set(mode="EDIT")
        z = lambda p: Vector((p[0], -p[2], p[1]))
        for n, (par, h, t) in self.j.items():
            b = ad.edit_bones.new(n)
            b.head, b.tail = z(h), z(t)
            b.roll = 0
            if par:
                b.parent = ad.edit_bones[par]
        bpy.ops.object.mode_set(mode="OBJECT")
        self.ob = ob
        self.rest = {b.name: b.matrix_local.to_3x3() for b in ad.bones}
        return ob


def humanoid(h=1.62, arm=1.0, leg=1.0, torso=1.0, width=1.0, head=1.0):
    """Kerangka dengan arah tulang tetap; hanya panjang yang berubah, jadi klip bisa dipakai bersama."""
    s = h / 1.62
    J = {}
    hip = np.array([0, 0.80 * leg, 0]) * s
    up = lambda y: np.array([0, y * torso, 0]) * s
    J["hips"] = (None, hip, hip + up(0.12))
    J["spine"] = ("hips", hip + up(0.12), hip + up(0.26))
    J["chest"] = ("spine", hip + up(0.26), hip + up(0.43))
    J["neck"] = ("chest", hip + up(0.43), hip + up(0.43) + np.array([0, 0.06, 0]) * s)
    hd = hip + up(0.43) + np.array([0, 0.06, 0]) * s
    J["head"] = ("neck", hd, hd + np.array([0, 0.36 * head, 0]) * s)
    for sd, x in (("L", 1), ("R", -1)):
        sh = hip + up(0.395) + np.array([0.150 * width * x, 0, 0]) * s
        el = sh + np.array([0.185 * x, -0.175, 0.0]) * s * arm
        wr = el + np.array([0.160 * x, -0.150, 0.02]) * s * arm
        J[f"upperarm.{sd}"] = ("chest", sh, el)
        J[f"forearm.{sd}"] = (f"upperarm.{sd}", el, wr)
        J[f"hand.{sd}"] = (f"forearm.{sd}", wr, wr + np.array([0.075 * x, -0.070, 0.01]) * s)
        th = hip + np.array([0.088 * width * x, -0.02, 0]) * s
        kn = th + np.array([0.008 * x, -0.34 * leg, 0.012]) * s
        an = kn + np.array([0, -0.35 * leg, -0.022]) * s
        J[f"thigh.{sd}"] = ("hips", th, kn)
        J[f"shin.{sd}"] = (f"thigh.{sd}", kn, an)
        J[f"foot.{sd}"] = (f"shin.{sd}", an, an + np.array([0, -0.06 * s, 0.15 * s]))
    return Skeleton(J)


def seg_dist(p, a, b):
    ba = b - a
    h = np.clip((p - a) @ ba / max(1e-9, ba @ ba), 0, 1)
    return np.linalg.norm(p - a - np.outer(h, ba), axis=1)


class Body:
    """Kumpulan bagian mesh berbobot menjadi satu objek kulit."""

    def __init__(self, sk):
        self.sk = sk
        self.m = Mesh()
        self.w = []

    def add(self, v, f, n, col, a=0.0, bones=None, power=5.0, soft=0.012, wfn=None):
        """bones: daftar tulang yang boleh memengaruhi bagian ini."""
        v = np.asarray(v, float)
        self.m.add(v, f, col, n, a=a)
        if wfn is not None:
            self.w.append((bones, wfn(v)))
            return self
        d = np.stack([seg_dist(v, *self.sk.seg(b)) for b in bones], 1) + soft
        w = d**-power
        w /= w.sum(1, keepdims=True)
        self.w.append((bones, w))
        return self

    def mesh(self, m, bone):
        """Tempelkan Mesh kaku pada satu tulang."""
        v, n, uv, c, f = m.arrays()
        fn = np.zeros_like(v)
        for q in f:
            nn = np.cross(v[q[1]] - v[q[0]], v[q[2]] - v[q[0]])
            for i in q:
                fn[i] += nn
        n = np.where(np.isnan(n), norm(fn), n)
        self.m.add(v, f, c[:, :3], n, uv, a=c[:, 3])
        self.w.append(([bone], np.ones((len(v), 1))))
        return self

    def build(self, name, arm):
        o = self.m.object(name)
        for b in self.sk.order:
            o.vertex_groups.new(name=b)
        k = 0
        for bones, w in self.w:
            top = np.argsort(-w, 1)[:, :4]
            for i in range(len(w)):
                s = sum(w[i, j] for j in top[i])
                for j in top[i]:
                    x = w[i, j] / s
                    if x > 0.004:
                        o.vertex_groups[bones[j]].add([k + i], float(x), "REPLACE")
            k += len(w)
        o.parent = arm
        md = o.modifiers.new("Armature", "ARMATURE")
        md.object = arm
        return o


def eul(x=0, y=0, z=0):
    """Rotasi derajat pada sumbu ruang Y-atas, urutan Y lalu X lalu Z."""
    a, b, c = x * R2, y * R2, z * R2
    return rot((0, 1, 0), b) @ rot((1, 0, 0), a) @ rot((0, 0, 1), c)


# Konversi basis Y-atas -> Z-atas.
TO_Z = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0.0]])


def bake_clip(sk, name, dur, fn, fps=30, step=2):
    """fn(t 0..1) -> (dict tulang: (x,y,z) derajat, offset pinggul (x,y,z) meter)."""
    ob = sk.ob
    ad = ob.animation_data or ob.animation_data_create()
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    ad.action = act
    n = max(2, round(dur * fps))
    frames = list(range(0, n + 1, step))
    if frames[-1] != n:
        frames.append(n)
    prev = {}
    for fr in frames:
        pose, off = fn(fr / n)
        for b in sk.order:
            pb = ob.pose.bones[b]
            pb.rotation_mode = "QUATERNION"
            r = pose.get(b)
            if r is None:
                q = Quaternion()
            else:
                d = Matrix((TO_Z @ (r if isinstance(r, np.ndarray) else eul(*r)) @ TO_Z.T).tolist())
                q = (sk.rest[b].inverted() @ d @ sk.rest[b]).to_quaternion()
            if b in prev and prev[b].dot(q) < 0:
                q.negate()
            prev[b] = q
            pb.rotation_quaternion = q
            pb.keyframe_insert("rotation_quaternion", frame=fr)
        root = ob.pose.bones[sk.order[0]]
        z = Vector((off[0], -off[2], off[1]))
        root.location = sk.rest[sk.order[0]].inverted() @ z
        root.keyframe_insert("location", frame=fr)
    ad.action = None
    # Simpan lewat NLA supaya eksportir mengambil semua klip.
    tr = ad.nla_tracks.new()
    tr.name = name
    tr.strips.new(name, 0, act)
    tr.mute = True
    return act

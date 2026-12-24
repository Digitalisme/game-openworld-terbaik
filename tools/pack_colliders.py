"""Gabungkan mesh tabrakan dari beberapa bagian menjadi satu berkas float32."""
import json
import struct
import sys

src, dst = sys.argv[1:3]
names, shapes = [], []
for i in range(4):
    d = json.load(open(f"{src}/colliders_{i}.json"))
    names += d["names"]
    shapes += d["shapes"]
o = [float(len(shapes))]
for s in shapes:
    o.append(float(len(s) // 9))
    o += s
open(f"{dst}/colliders.bin", "wb").write(struct.pack(f"<{len(o)}f", *o))
json.dump(names, open(f"{dst}/colliders.json", "w"))
print("tabrakan:", len(names), "bentuk,", len(o) * 4 // 1024, "KB")

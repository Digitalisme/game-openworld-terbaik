#!/usr/bin/env bash
# Bangun ulang semua aset: tekstur, model Blender, tabrakan, dunia, dan WASM.
# Butuh: Rust + target wasm32, Python 3.13 dengan bpy, scikit-image, pillow; Node.
set -euo pipefail
cd "$(dirname "$0")/.."
T="${TMPDIR:-/tmp}/nusa-aset"
mkdir -p "$T" web/public/{models,tex,world}
python3 tools/textures/make_textures.py web/public/tex
python3 tools/blender/prop_tex.py web/public/tex/bahan.webp
python3 tools/blender/leaf_atlas.py web/public/tex/leaf.png
python3 tools/blender/flora.py -- "$T" &
python3 tools/blender/items.py "$T" &
for i in 0 1 2 3; do python3 tools/blender/props.py "$T" --part "$i/4" & done
wait
python3 tools/blender/characters.py "$T" raka,topeng,buto &
python3 tools/blender/characters.py "$T" sekar,kakek,ibu,api &
python3 tools/blender/characters.py "$T" petani,nelayan,gadis,bocah,kala &
python3 tools/blender/animals.py "$T" kuda,kambing,kerbau,rusa,monyet,komodo,ayam,penyu,garuda &
wait
python3 tools/pack_colliders.py "$T" web/public/models
node tools/pack_glb.mjs "$T" web/public/models
cargo run --release -p nusa-bake -- web/public/world
python3 -c "from PIL import Image; Image.open('web/public/world/map.ppm').save('web/public/world/map.webp', quality=88, method=6)"
rm web/public/world/map.ppm
cargo build --release -p nusa-core --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/nusa_core.wasm web/public/

// Kompres GLB hasil Blender: gabung duplikat, kuantisasi, lalu meshopt.
import { readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const web = path.resolve(import.meta.dirname, '../web');
const req = createRequire(path.join(web, 'package.json'));
const load = (m) => import(pathToFileURL(req.resolve(m)).href);
const { NodeIO } = await load('@gltf-transform/core');
const { ALL_EXTENSIONS } = await load('@gltf-transform/extensions');
const { dedup, meshopt, prune, resample, weld } = await load('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } = await load('meshoptimizer');
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);

const [src, dst] = process.argv.slice(2);
const only = process.argv.slice(4);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
for (const f of readdirSync(src).filter((f) => f.endsWith('.glb') && (!only.length || only.includes(f)))) {
  const doc = await io.read(path.join(src, f));
  doc.setLogger({ debug() {}, info() {}, warn: console.warn, error: console.error });
  const tr = [dedup(), weld(), prune({ keepAttributes: true, keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeColor: 8 })];
  if (doc.getRoot().listAnimations().length) tr.splice(1, 0, resample());
  await doc.transform(...tr);
  await io.write(path.join(dst, f), doc);
  console.log(f, (statSync(path.join(src, f)).size / 1024) | 0, '->', (statSync(path.join(dst, f)).size / 1024) | 0, 'KB');
}

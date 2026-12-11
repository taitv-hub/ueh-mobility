import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.js';

test('Campus E viewing asset stays compact, includes all original floor anchors, and decodes', async () => {
  const model = await readFile(new URL('../assets/models/campus-e-lite.glb', import.meta.url));
  assert.ok(model.length < 1_300_000);
  assert.equal(model.toString('ascii', 0, 4), 'glTF');
  const jsonLength = model.readUInt32LE(12);
  const gltf = JSON.parse(model.toString('utf8', 20, 20 + jsonLength));
  const start = 28 + jsonLength;
  const anchors = gltf.scenes[0].extras.floors;
  assert.deepEqual(anchors.map(a => a.floor), [0,1,2,3,4,5,6,7]);
  assert.equal(anchors[0].min[0], 5.12214114);
  assert.equal(anchors[0].max[0], 35.69488086990625);
  assert.equal(anchors[3].max[2], -213.25459);
  assert.deepEqual(gltf.scenes[0].nodes.map(i => gltf.nodes[i].name),
    anchors.map(a => 'Floor_' + a.floor));
  assert.ok(gltf.extensionsRequired.includes('EXT_meshopt_compression'));
  await MeshoptDecoder.ready;
  let decodedSize = 0;
  for (const view of gltf.bufferViews) {
    const ext = view.extensions.EXT_meshopt_compression;
    const source = model.subarray(start + ext.byteOffset, start + ext.byteOffset + ext.byteLength);
    const result = new Uint8Array(ext.count * ext.byteStride);
    MeshoptDecoder.decodeGltfBuffer(result, ext.count, ext.byteStride, source, ext.mode);
    decodedSize += result.byteLength;
  }
  assert.ok(decodedSize < 4_000_000);
});

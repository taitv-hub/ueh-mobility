// Authoring only: npm install (in a separate prefix) @xmldom/xmldom meshoptimizer.
// Run from the repository root: NODE_PATH=<prefix>/node_modules node tools/bake-campus-e.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import { gunzipSync } from 'node:zlib';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { DOMParser, Element } = require('@xmldom/xmldom');
const meshopt = require.resolve('meshoptimizer', { paths: require.resolve.paths('meshoptimizer') });
const { MeshoptEncoder, MeshoptSimplifier } = await import(pathToFileURL(meshopt).href);
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);

// ColladaLoader r128 uses a browser's DOM getElementById/querySelector. The
// model contains no animations whose transforms need changing during the bake.
Element.prototype.querySelector = function (selector) {
  const match = selector.match(/^\[(id|sid)="([^"]+)"\]$/);
  if (!match) throw new Error('Unexpected Collada selector: ' + selector);
  if (match[1] === 'id') return this.ownerDocument.getElementById(match[2]);
  const nodes = this.getElementsByTagName('*');
  for (let i = 0; i < nodes.length; i++) if (nodes[i].getAttribute('sid') === match[2]) return nodes[i];
  return null;
};

const context = vm.createContext({ DOMParser, console: { ...console, log() {} } });
for (const name of ['three.min.js', 'ColladaLoader.js']) {
  vm.runInContext(fs.readFileSync('vendor/' + name, 'utf8'), context);
}
const THREE = context.THREE;
// The site already uses a solid override material. No image loads are needed.
THREE.TextureLoader.prototype.load = () => new THREE.Texture();

const file = fs.readFileSync('assets/models/campus-e-source.dae.gz');
const root = new THREE.ColladaLoader().parse(gunzipSync(file).toString('utf8'), '').scene;
root.updateMatrixWorld(true);
const floors = [];
const union = new THREE.Box3();
for (let f = 0; f <= 7; f++) {
  let found = null;
  const prefix = f === 0 ? 'Campus_E_GF' : 'Campus_E_F' + f;
  root.traverse(node => { if (!found && node.name?.startsWith(prefix)) found = node; });
  if (!found) throw new Error('Missing source floor ' + f);
  const bounds = new THREE.Box3().setFromObject(found);
  union.union(bounds);
  floors.push({ f, found, bounds });
}

if (process.argv.includes('--inspect')) {
  for (const {f, found} of floors) {
    const meshes = [];
    found.traverse(node => {
      if (!node.isMesh || !node.geometry?.attributes.position) return;
      const box = new THREE.Box3().setFromObject(node);
      meshes.push({ n: Math.round((node.geometry.index?.count ?? node.geometry.attributes.position.count)/3),
        dims: box.getSize(new THREE.Vector3()).toArray().map(n => Math.round(n*10)/10),
        pos: box.getCenter(new THREE.Vector3()).toArray().map(n => Math.round(n*10)/10),
        names: [node.parent?.parent?.name, node.parent?.name, node.name],
        mat: Array.isArray(node.material)?node.material.map(m=>m.name):node.material?.name });
    });
    console.log(JSON.stringify({f, count:meshes.length,
      sum:meshes.reduce((a,b)=>a+b.n,0),
      superHigh:meshes.filter(x=>x.n>1500).length,
      top:meshes.sort((a,b)=>b.n-a.n).slice(0,12)}));
  }
  process.exit(0);
}

const align4 = size => (size + 3) & ~3;
const gltf = {
  asset: { version: '2.0', generator: 'UEH Mobility campus model bake' },
  extensionsUsed: ['EXT_meshopt_compression'],
  extensionsRequired: ['EXT_meshopt_compression'],
  scene: 0,
  scenes: [{ nodes: [], extras: {
    horizontalCenter: [union.getCenter(new THREE.Vector3()).x, union.getCenter(new THREE.Vector3()).z],
    floors: floors.map(({f, bounds}) => ({ floor: f, min: bounds.min.toArray(), max: bounds.max.toArray() })),
  } }],
  nodes: [], meshes: [], bufferViews: [], accessors: [],
  buffers: [{ byteLength: 0 }, { byteLength: 0, extensions: { EXT_meshopt_compression: { fallback: true } } }],
};
const chunks = [];
function addBuffer(data, count, stride, mode) {
  const byteOffset = gltf.buffers[0].byteLength;
  const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  const compressed = Buffer.from(MeshoptEncoder.encodeGltfBuffer(bytes, count, stride, mode, 0));
  const fallbackOffset = gltf.buffers[1].byteLength;
  const idx = gltf.bufferViews.length;
  gltf.bufferViews.push({
    buffer: 1, byteOffset: fallbackOffset, byteLength: bytes.byteLength,
    ...(mode === 'ATTRIBUTES' ? { byteStride: stride, target: 34962 } : { target: 34963 }),
    extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset, byteLength: compressed.length, byteStride: stride, count, mode } }
  });
  chunks.push(compressed, Buffer.alloc(align4(compressed.length) - compressed.length));
  gltf.buffers[0].byteLength += align4(compressed.length);
  gltf.buffers[1].byteLength += align4(bytes.byteLength);
  return idx;
}
function addPrimitive(source, surface) {
  const v = new Float32Array(source.pos);
  let indices = new Uint32Array(source.indices);
  if (indices.length > 300) {
    const budget = (surface === 'wall' ? 14000 : surface === 'slab' ? 7000 : 4500) * 3;
    const target = Math.min(indices.length, budget);
    [indices] = MeshoptSimplifier.simplify(indices, v, 3, target, 0.08, ['ErrorAbsolute', 'Permissive', 'Prune']);
    if (indices.length > budget) {
      // Dense disconnected decoration resists topological simplification.
      // Cap its fidelity in the viewing copy; retain exact authored bounds for wayfinding.
      const [compact] = MeshoptSimplifier.simplifySloppy(indices, v, 3, null, target, 0.006);
      if (compact.length) indices = compact;
    }
  }
  const [remap, count] = MeshoptEncoder.reorderMesh(indices, true, true);
  const positions = new Float32Array(count * 3);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let src = 0; src < remap.length; src++) {
    const dest = remap[src];
    if (dest >= count) continue;
    for (let d = 0; d < 3; d++) {
      const val = v[src * 3 + d];
      positions[dest * 3 + d] = val;
      min[d] = Math.min(min[d], val); max[d] = Math.max(max[d], val);
    }
  }
  const idx = count <= 65535 ? new Uint16Array(indices) : indices;
  const pIdx = gltf.accessors.length;
  gltf.accessors.push({
    bufferView: addBuffer(positions, count, 12, 'ATTRIBUTES'),
    componentType: 5126, count, type: 'VEC3', min, max,
  }, {
    bufferView: addBuffer(idx, idx.length, idx.BYTES_PER_ELEMENT, 'TRIANGLES'),
    componentType: idx.BYTES_PER_ELEMENT === 2 ? 5123 : 5125, count: idx.length, type: 'SCALAR',
  });
  return { primitive: { attributes: { POSITION: pIdx }, indices: pIdx + 1 }, triangles: idx.length / 3, vertices: count };
}
let originalTriangles = 0, optimizedTriangles = 0, verts = 0;
const tmp = new THREE.Vector3();
for (const {f, found, bounds} of floors) {
  const rootIdx = gltf.nodes.length;
  gltf.nodes.push({ name: 'Floor_' + f, children: [] });
  gltf.scenes[0].nodes.push(rootIdx);
  const surfaces = new Map();
  found.traverse(node => {
    const geo = node.geometry;
    if (!node.isMesh || !geo?.attributes.position) return;
    const pa = geo.attributes.position, gi = geo.index;
    const length = gi ? gi.count : pa.count;
    originalTriangles += Math.floor(length / 3);
    if (length > 120) {
      const bounds = new THREE.Box3().setFromObject(node);
      const size = bounds.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z);
      const furniture = node.parent?.parent?.name === 'Assembly-294';
      if (furniture || maxDim < 0.13 || (length > 3600 && maxDim < 1.4)) return;
    }
    const points = new Float64Array(pa.count * 3);
    for (let n = 0; n < pa.count; n++) {
      tmp.fromBufferAttribute(pa, n).applyMatrix4(node.matrixWorld);
      // Millimetre rounding makes duplicates identical without moving floor anchors.
      points[n * 3] = Math.round(tmp.x * 1000) / 1000;
      points[n * 3 + 1] = Math.round(tmp.y * 1000) / 1000;
      points[n * 3 + 2] = Math.round(tmp.z * 1000) / 1000;
    }
    for (let i = 0; i + 2 < length; i += 3) {
      const a = (gi ? gi.getX(i) : i) * 3, b = (gi ? gi.getX(i + 1) : i + 1) * 3, c = (gi ? gi.getX(i + 2) : i + 2) * 3;
      const [ax, ay, az] = [points[a], points[a+1], points[a+2]];
      const [bx, by, bz] = [points[b], points[b+1], points[b+2]];
      const [cx, cy, cz] = [points[c], points[c+1], points[c+2]];
      const x = (by-ay)*(cz-az) - (bz-az)*(cy-ay);
      const y = (bz-az)*(cx-ax) - (bx-ax)*(cz-az);
      const z = (bx-ax)*(cy-ay) - (by-ay)*(cx-ax);
      const mag = Math.hypot(x,y,z);
      if (mag < 1e-7) continue;
      const key = Math.abs(y)/mag > 0.80 ? ((ay+by+cy)/3 - bounds.min.y < 0.55 ? 'floor' : 'slab') : 'wall';
      let surface = surfaces.get(key);
      if (!surface) { surface = { pos: [], indices: [], seen: new Map(), tris: new Set() }; surfaces.set(key, surface); }
      const out = [];
      for (const d of [a,b,c]) {
        const px = points[d], py = points[d+1], pz = points[d+2];
        const k = px + ',' + py + ',' + pz;
        let j = surface.seen.get(k);
        if (j === undefined) { j = surface.pos.length / 3; surface.seen.set(k,j); surface.pos.push(px,py,pz); }
        out.push(j);
      }
      if (new Set(out).size !== 3) continue;
      const triKey = [...out].sort((n,m) => n-m).join(',');
      if (surface.tris.has(triKey)) continue;
      surface.tris.add(triKey); surface.indices.push(...out);
    }
  });
  for (const [name, source] of surfaces) {
    if (!source.indices.length) continue;
    const { primitive, triangles, vertices } = addPrimitive(source, name);
    const mesh = gltf.meshes.length, idx = gltf.nodes.length;
    gltf.nodes.push({ name, mesh, extras: { surface: name } });
    gltf.nodes[rootIdx].children.push(idx);
    gltf.meshes.push({ primitives: [primitive] });
    optimizedTriangles += triangles; verts += vertices;
  }
  console.log('floor', f, bounds.min.toArray(), bounds.max.toArray());
}
const json = Buffer.from(JSON.stringify(gltf));
const jc = Buffer.alloc(align4(json.length), 0x20); json.copy(jc);
const binary = Buffer.concat(chunks);
const h = Buffer.alloc(12), j = Buffer.alloc(8), b = Buffer.alloc(8);
h.write('glTF'); h.writeUInt32LE(2, 4); h.writeUInt32LE(12 + 8 + jc.length + 8 + binary.length, 8);
j.writeUInt32LE(jc.length); j.write('JSON', 4);
b.writeUInt32LE(binary.length); b.write('BIN\0', 4);
const result = Buffer.concat([h,j,jc,b,binary]);
fs.writeFileSync('assets/models/campus-e-lite.glb', result);
console.log(JSON.stringify({ sourceBytes: file.length, bytes: result.length, originalTriangles, optimizedTriangles, verts }));

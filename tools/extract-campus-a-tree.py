"""Extract a normalized tree mesh and palette from the existing Campus A M01 GLB.
This only reads the locally supplied A asset; it does not reach any external service.
"""
import json
import struct
from pathlib import Path

root = Path(__file__).resolve().parents[1]
raw = (root / 'assets/models/Masterplan_Hien_Trang_M01.glb').read_bytes()
size = struct.unpack_from('<I', raw, 12)[0]
gltf = json.loads(raw[20:20+size])
binary = 28+size

def accessor(index):
    a = gltf['accessors'][index]
    v = gltf['bufferViews'][a['bufferView']]
    c = {5121:'B',5123:'H',5125:'I',5126:'f'}[a['componentType']]
    n = {'SCALAR':1,'VEC3':3}[a['type']]
    fmt = '<'+c*n
    stride = v.get('byteStride',struct.calcsize(fmt))
    offset = binary+v.get('byteOffset',0)+a.get('byteOffset',0)
    return [struct.unpack_from(fmt,raw,offset+i*stride) for i in range(a['count'])]

def component(name):
    node = next(n for n in gltf['nodes'] if n.get('name')==name)
    prim = gltf['meshes'][node['mesh']]['primitives'][0]
    pts = accessor(prim['attributes']['POSITION'])
    mins = [min(p[i] for p in pts) for i in range(3)]
    maxs = [max(p[i] for p in pts) for i in range(3)]
    points = [round((p[i]-mins[i])/(maxs[i]-mins[i])-(0 if i==1 else .5),5)
              for p in pts for i in range(3)]
    indices = [i[0] for i in accessor(prim['indices'])]
    return {'position': points, 'index': indices}

palette = {n['name'].split(' | ')[-1]:n['pbrMetallicRoughness']['baseColorFactor'][:3]
           for n in gltf['materials'] if n.get('name','').startswith('MP | Canopy')
           or n.get('name')=='MP | Tree trunk'}
data = {
    'provenance': 'UEH Campus A handover Masterplan M01, existing canopy and tree trunk geometry (normalized template); do not copy locations or survey heights.',
    'canopy': component('Simplified existing canopy'),
    'trunk': component('Trunk position is canopy interpretation'),
    'palette': palette,
}
target = root / 'assets/models/campus-a-tree-template.json'
target.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
print(f'{target.name}: {target.stat().st_size} bytes')

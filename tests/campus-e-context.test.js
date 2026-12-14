import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(n)=>JSON.parse(readFileSync(new URL('../assets/models/'+n,import.meta.url),'utf8'));
test('Campus E open context has well-formed clipped geometry separated from the existing campus',()=>{
  const d=read('campus-e-neighborhood.json');
  assert.ok(d.roads.some(r=>r.name==='Nguyễn Văn Thủ'));
  assert.ok(d.roads.some(r=>r.name==='Phan Kế Bính'));
  assert.ok(d.buildings.length>=40);
  assert.ok(d.provenance.footprints.some(p=>p.license==='CDLA-Permissive-2.0'));
  for (const p of [...d.roads.flatMap(r=>r.points),...d.buildings.flatMap(b=>b.outline)]) {
    assert.equal(p.length,2);
    assert.ok(p.every(v=>Number.isFinite(v)&&Math.abs(v)<=120.1));
  }
});
test('Campus E reuses normalized tree mesh and the existing Campus A palette',()=>{
  const t=read('campus-a-tree-template.json');
  assert.match(t.provenance,/Campus A/);
  assert.deepEqual(Object.keys(t.palette).sort(),['Canopy green','Canopy light','Canopy olive','Tree trunk']);
  for (const mesh of [t.canopy,t.trunk]){
    assert.equal(mesh.position.length%3,0);
    assert.ok(mesh.position.every(Number.isFinite));
    assert.ok(mesh.index.every(i=>Number.isInteger(i)&&i>=0&&i<mesh.position.length/3));
    assert.equal(mesh.index.length%3,0);
  }
});

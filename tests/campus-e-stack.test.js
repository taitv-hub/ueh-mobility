import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CAMPUS_E_STOREY_HEIGHT, campusEStoreyPlacement } from '../src/campus-e-stack.js';

function modelFloors() {
  const glb = readFileSync(new URL('../assets/models/campus-e-lite.glb', import.meta.url));
  const metadata = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
  return metadata.scenes[0].extras.floors;
}

test('Campus E aligns each authored slab to the navigation elevation, not the lowest stair', () => {
  const floors = modelFloors();
  for (const { floor, min, max } of floors) {
    const p = campusEStoreyPlacement(floor, min[1], max[1]);
    assert.equal(p.standingY, floor * CAMPUS_E_STOREY_HEIGHT);
    assert.ok(Math.abs(p.slabTop * p.scaleY + p.y - p.standingY) < 1e-9);
    assert.ok(p.scaleY > 0.9 && p.scaleY < 1.08);
  }
  const one = floors[1];
  assert.ok(campusEStoreyPlacement(1, one.min[1], one.max[1]).slabTop - one.min[1] > 1.4);
});

test('Campus E mesh envelopes meet the next slab without visible gaps or interpenetration', () => {
  const floors = modelFloors();
  for (let f = 0; f < floors.length - 1; f++) {
    const below = floors[f], above = floors[f + 1];
    const p = campusEStoreyPlacement(f, below.min[1], below.max[1]);
    const q = campusEStoreyPlacement(f + 1, above.min[1], above.max[1]);
    const worldTop = p.y + p.scaleY * below.max[1];
    const upperUnderside = q.standingY - q.scaleY * 0.200;
    const join = worldTop - upperUnderside;
    assert.ok(join >= 0 && join <= 0.07, `floor ${f}: ${join} m`);
  }
});

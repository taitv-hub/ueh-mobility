import test from 'node:test';
import assert from 'node:assert/strict';
import {continuousPhase} from '../src/continuous.js';

test('one demo clock automatically reaches all handoffs and the destination',()=>{
  assert.deepEqual([0,5800,7900,16400,18500,23800].map(ms=>continuousPhase(ms).i),[0,1,2,3,4,5]);
  assert.deepEqual([0,5800,7900,16400,18500,23800].map(ms=>continuousPhase(ms).group),[0,0,1,2,2,2]);
  assert.equal(continuousPhase(40000).p,1);
});

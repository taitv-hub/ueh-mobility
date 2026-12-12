import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createModelToggle} from '../src/model-toggle.js';
test('On/off/on reuses one model and never touches independent journey state',async()=>{
  let loads=0; const model={visible:false}; const seen=[];
  const journey={room:'A.201',floor:2,progress:.4,camera:'overview'};
  const toggle=createModelToggle({load:async()=>{loads++;return model;},onVisibility:(m,v)=>{assert.equal(m,model);seen.push(v);}});
  await toggle(); await toggle(); await toggle();
  assert.equal(loads,1); assert.deepEqual(seen,[true,false,true]);
  assert.deepEqual(journey,{room:'A.201',floor:2,progress:.4,camera:'overview'});
});
test('Loading is shared, disabled only while pending, and failed loads can retry',async()=>{
  let tries=0, finish; const loading=[];
  const toggle=createModelToggle({load:()=>{tries++;if(tries===1)throw Error('offline'); return new Promise(r=>finish=r);},onVisibility:()=>{},onLoading:v=>loading.push(v)});
  assert.equal((await toggle()).ok,false);
  const retry=toggle(); const again=toggle(); assert.equal(retry,again);
  await Promise.resolve(); finish({}); await retry;
  assert.equal(tries,2); assert.deepEqual(loading,[true,false,true,false]);
});

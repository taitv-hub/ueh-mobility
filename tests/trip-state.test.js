import { test } from 'node:test';
import assert from 'node:assert/strict';
import { journeyUI, hasActiveJourney } from '../src/trip-state.js';
import { initial, details, advance } from '../src/phone-flow.js';
import { translate } from '../src/i18n.js';

for (const originCampus of ['A','E']) {
  test(`One explicit CTA advances FLEX ${originCampus} without confirming a booking implicitly`, () => {
    const state={mode:'flex',stage:'plan',journeyLeg:2};
    assert.equal(journeyUI(state).primaryAction.action,'book');
    assert.equal(journeyUI(state,{full:true}).primaryAction.disabled,true);
    assert.equal(journeyUI(state,{rider:{status:'held'}}).currentStage,'walk');
    assert.equal(journeyUI(state,{rider:{status:'held'}}).primaryAction.action,'sampleTicket');
    assert.equal(journeyUI(state,{rider:{status:'boarded'}}).primaryAction.action,'alight');
    assert.equal(journeyUI(state,{rider:{status:'alighted'}}).primaryAction.action,'arriveDoor');
    assert.equal(journeyUI({...state,arrived:true},{rider:{status:'alighted'}}).primaryAction.action,'newTrip');
    assert.equal(state.stage,'plan');
    assert.equal(hasActiveJourney({...state,activeTicket:{code:'held'}}),true);
  });
  test(`E-bike ${originCampus} uses the same shell and correct-campus QR`,()=>{
    const state={mode:'ebike',stage:'plan',journeyLeg:2};
    assert.equal(journeyUI(state,{originCampus}).primaryAction.action,'beginWalk');
    const walk=journeyUI({...state,journeyLeg:1},{originCampus});
    assert.equal(walk.currentStage,'walk');
    assert.equal(walk.primaryAction.value,originCampus==='A'?'UEH-EB-02':'UEH-EB-01');
    assert.equal(journeyUI({...state,stage:'riding'}).primaryAction.action,'return');
    assert.equal(journeyUI({...state,stage:'returned'}).stageNumber,3);
  });
}

test('Phone automatic/lift/stairs resolves the same core used for the indoor scene',()=>{
  for(const access of ['auto','lift','stairs']){
    const state={...initial(),access};
    const nav=details(state).navIn;
    assert.equal(nav.usedLift,access==='lift');
    assert.match(nav.coreLabel,access==='lift'?/Thang máy/:/CT/);
  }
});

test('The primary CTA is translated in every phase without changing its action or QR value',()=>{
  for(const mode of ['flex','ebike']) for(const status of ['held','boarded','alighted']) {
    const state={mode,stage:status==='boarded'?'riding':status==='alighted'?'returned':'plan',journeyLeg:1};
    const action=journeyUI(state,{rider:{status}}).primaryAction;
    const copy={...action};
    assert.doesNotMatch(translate(action.label),/[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i);
    assert.deepEqual(action,copy);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createIncident,restoreIncidents,LOCAL_REPORT_STATUS} from '../src/incidents.js';
import {route,selectBike,unlock,restore,reportFault} from '../src/mobility.js';
import {planCampusRoute,CAMPUS_A_ELEVATIONS,CAMPUS_E_RULES,CAMPUS_E_TOUR_SCALE} from '../src/campus-nav.js';
import {translate} from '../src/i18n.js';

test('Bike incident requires an active ride, description and GPS or manual landmark; does not end the trip',()=>{
  const now=Date.now();
  const walking=selectBike(route('E302','A.201','ebike'),'EB-01',now).trip;
  assert.equal(createIncident(walking,{description:'Flat tyre',landmark:'Gate E'},now).ok,false);
  const trip=unlock(walking,'UEH-EB-01',now).trip;
  assert.equal(createIncident(trip,{description:'',landmark:'Gate E'},now).error,'incidentDescription');
  assert.equal(createIncident(trip,{description:'Flat tyre'},now).error,'incidentLocation');
  const before=JSON.stringify(trip);
  const result=createIncident(trip,{description:'Flat tyre',landmark:'54 Nguyễn Văn Thủ'},now);
  assert.equal(result.report.vehicleId,'EB-01');
  assert.equal(result.report.created,now);
  assert.equal(result.report.status,'device-only');
  assert.equal(JSON.stringify(trip),before);
  assert.equal(restore(JSON.stringify(trip),now).trip.status,'riding');
  assert.deepEqual(restoreIncidents(JSON.stringify([result.report]),now),[result.report]);
  assert.equal(createIncident({...trip,mode:'flex'},{description:'Test',landmark:'Test'},now).ok,false);
  assert.doesNotMatch(translate(LOCAL_REPORT_STATUS),/[À-ỹ]/u);
});

test('Replacement bike incident keeps current vehicle after reload; invalid stored reports cannot claim server receipt',()=>{
  const now=Date.now();
  const walking=reportFault(selectBike(route('E302','A.201','ebike'),'EB-01',now).trip).trip;
  const trip=unlock(restore(JSON.stringify(walking),now).trip,'UEH-EB-03',now).trip;
  const result=createIncident(trip,{description:'Brake',position:{latitude:10.7,longitude:106.6,accuracy:5}},now);
  assert.equal(result.report.vehicleId,'EB-03');
  assert.equal(result.report.position.accuracy,5);
  assert.deepEqual(restoreIncidents(JSON.stringify([{...result.report,status:'dispatched'}]),now),[]);
  assert.equal(restoreIncidents(JSON.stringify([{...result.report,position:{latitude:999,longitude:1}}]),now).length,0);
});

test('Main room pair keeps exactly reversed 3D routes and outdoor endpoints for both modes and access choices',()=>{
  for(const roomId of ['E302','A.201']) for(const transportMode of ['flex','ebike']) for(const accessPreference of ['auto','lift','stairs']) {
    const inbound=planCampusRoute({roomId,transportMode,accessPreference});
    const outbound=planCampusRoute({roomId,transportMode,accessPreference,direction:'from_room'});
    assert.deepEqual(outbound.waypoints3D,[...inbound.waypoints3D].reverse());
    assert.deepEqual(outbound.outdoorWalkLonLat,[...inbound.outdoorWalkLonLat].reverse());
    if(roomId==='E302') {assert.equal(inbound.coreId,'CT1');assert.deepEqual(inbound.pathsByFloor[3].at(-1),[5.38,4.6]);}
    else {
      assert.deepEqual(inbound.pathsByFloor[2].at(-1),[38.78,11.2]);
      assert.equal(inbound.entranceHasSteps,transportMode==='flex');
      if(transportMode==='ebike') assert.ok(inbound.pathsByFloor[0].some(([x,y])=>x===24.8&&y===37.8));
      if(inbound.usedLift) assert.deepEqual(inbound.pathsByFloor[0].at(-1),[27.5,24.05]);
      else assert.ok(inbound.waypoints3D.some(p=>p[2]===CAMPUS_A_ELEVATIONS[1]));
    }
  }
});

test('E walkway first crosses the open gate perpendicularly then follows the near sidewalk about115m',()=>{
  const path=CAMPUS_E_RULES.outdoor.flex.localPath;
  assert.deepEqual(path[0],CAMPUS_E_RULES.gate.point);
  assert.equal(path[0][1],path[1][1]);
  assert.equal(path[1][0],path[2][0]);
  assert.ok(path[1][0]<15);
  const metres=path.slice(1).reduce((n,p,i)=>n+Math.hypot(p[0]-path[i][0],p[1]-path[i][1])*CAMPUS_E_TOUR_SCALE,0);
  assert.ok(metres>114&&metres<116);
});

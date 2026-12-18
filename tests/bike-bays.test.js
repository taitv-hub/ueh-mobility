import test from 'node:test';
import assert from 'node:assert/strict';
import {bayLayouts} from '../src/bay-layout.js';
import {baySnapshot} from '../src/bike-bays.js';
import {route,selectBike,unlock,dock,inventory,restore} from '../src/mobility.js';
import {vehicles,parking,stations} from '../src/data.js';
import {planCampusRoute,campusALonLatToLocal} from '../src/campus-nav.js';
import {roadFor} from '../src/journey.js';
import {readFileSync} from 'node:fs';

const inside=(p,polygon)=>{
  let yes=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const a=polygon[i],b=polygon[j];
    if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])yes=!yes;
  }return yes;
};

test('Bay counts, occupied slots and physical design capacity distinguish simulation and unknown data',()=>{
  for(const campus of ['A','E'])for(const state of ['normal','empty','full','unknown']){
    const s=baySnapshot({},campus,state);
    assert.equal(s.slots.length,s.capacity);
    if(state==='unknown') {assert.equal(s.docks,null);assert.equal(s.availableCount,null);assert(s.slots.every(x=>x.occupied===null));continue;}
    assert.equal(s.slots.filter(x=>x.occupied).length+s.docks,s.capacity);
    assert.equal(s.availableCount,s.slots.filter(x=>x.state==='available').length);
    assert.equal(s.charging,s.slots.filter(x=>x.state==='charging').length);
    if(state==='empty')assert.equal(s.availableCount,0);
    if(state==='full')assert.equal(s.docks,0);
  }
  assert.deepEqual(bayLayouts.A.designCapacity,{min:25,max:30,confirmed:false});
  assert.equal(bayLayouts.E.designCapacity.min,15);
  assert.notDeepEqual(parking.E.lonLat,stations.E.lonLat);
  assert.notDeepEqual(parking.A.lonLat,bayLayouts.A.referencePin);
  assert(campusALonLatToLocal(parking.A.lonLat)[1]>70);
});

test('Bike moves between the same map/model bay snapshots once; full, empty, unknown and wrong return are rejected',()=>{
  const now=Date.now();
  for(const [origin,room] of [['E302','A.201'],['A.201','E302']]){
    const plan=route(origin,room,'ebike'),from=origin.startsWith('E')?'E':'A',to=from==='E'?'A':'E';
    const before=inventory(plan,from),destBefore=inventory(plan,to),bike=before.available[0];
    for(const scenario of ['empty','unknown'])assert.equal(selectBike(plan,bike.id,now,scenario).ok,false);
    let trip=selectBike(plan,bike.id,now).trip;
    trip=unlock(trip,bike.code,now).trip;
    assert.equal(inventory(trip,from).docks,before.docks+1);
    assert.equal(inventory(trip,to).docks,destBefore.docks);
    assert.equal(dock(trip,parking[from].id).error,'wrongBay');
    assert.equal(dock(trip,parking[to].id,'full').error,'fullBay');
    assert.equal(dock(trip,parking[to].id,'unknown').error,'bayUnknown');
    trip=dock(trip,parking[to].id).trip;
    assert.equal(inventory(trip,to).docks,destBefore.docks-1);
    assert.equal(inventory(trip,to).availableCount,destBefore.availableCount+1);
    assert.equal(restore(JSON.stringify(trip),now).trip.room,room);
    assert.equal(dock(trip,parking[to].id).ok,false);
  }
});

test('E courtyard bikes stay inside gate; A walk follows M01 entrance gap and sidewalk; street routes reach new bays both ways',()=>{
  assert(bayLayouts.E.slots.every(s=>s.local[0]<14.1));
  const e=planCampusRoute({roomId:'E302',transportMode:'ebike',direction:'from_room'});
  assert(e.waypoints3D.every(p=>p[0]<=14.1));
  assert.deepEqual(e.waypoints3D.at(-1),[12.3,0,4.4]);
  const a=planCampusRoute({roomId:'A.201',transportMode:'ebike',direction:'from_room'});
  assert(a.waypoints3D.some(p=>p[0]===-2.5&&p[1]===72.5));
  assert.deepEqual(a.outdoorWalkLonLat.at(-1),parking.A.lonLat);
  for(const [from,to]of[['A','E'],['E','A']]){
    const road=roadFor('ebike',from,to,{});
    assert.deepEqual(road.geometry.coordinates[0],parking[from].lonLat);
    assert.deepEqual(road.geometry.coordinates.at(-1),parking[to].lonLat);
  }
});

test('A rack pads and handling space stay within M01 paved yard, outside existing gardens and architecture',()=>{
  const model=JSON.parse(readFileSync(new URL('../assets/models/campus-a-context-lite.json',import.meta.url)));
  const yard=model.groups.find(g=>g.name.includes('courtyard ground')).meshes[0].vertices;
  const landscape=model.groups.find(g=>g.name.includes('Existing landscape'));
  const gardens=landscape.meshes.flatMap(m=>m.faces.filter(f=>Array.isArray(f)&&f.length>2).map(f=>f.map(i=>m.vertices[i])));
  for(const slot of bayLayouts.A.slots){
    // Include .4m lateral and .95m longitudinal envelope beyond the1.48m pad.
    for(const dx of [-.4,0,.4])for(const dy of [-.95,0,.95]){
      const p=[slot.local[0]+dx,slot.local[1]+dy];
      assert(inside(p,yard),`Slot ${slot.id} leaves paved yard`);
      assert(!gardens.some(poly=>inside(p,poly)),`Slot ${slot.id} enters planted area`);
      assert(p[1]>103.5,'Rack must clear existing Ministry building/wing');
    }
  }
  // The gate-to-rack connector stays inside the site envelope, unlike a
  // diagonal shortcut outside the irregular western fence.
  const path=bayLayouts.A.walkLocal.slice(6);
  for(let i=1;i<path.length;i++)for(let t=.05;t<1;t+=.05){
    const p=path[i-1].map((v,j)=>v+(path[i][j]-v)*t);
    assert(inside(p,yard),'Courtyard connector crosses the site fence');
    assert(!gardens.some(poly=>inside(p,poly)),'Courtyard connector enters planted area');
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {CAMPUS_E_RULES, planCampusRoute} from '../src/campus-nav.js';
import {roomsForCampus} from '../src/data.js';

// Continuous segment/rectangle clipping catches a thin room crossing between samples.
function entersRoom(a,b,box,inset) {
  let lo=0,hi=1;
  for(let axis=0;axis<2;axis++) {
    const min=box[axis]+inset,max=box[axis+2]-inset,d=b[axis]-a[axis];
    if(Math.abs(d)<1e-12) {if(a[axis]<=min||a[axis]>=max)return false;continue;}
    const t1=(min-a[axis])/d,t2=(max-a[axis])/d;
    lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2));
    if(hi<=lo+1e-9)return false;
  }
  return hi>lo+1e-9;
}

test('E approaches the gate perpendicular to the frontage after reaching the sidewalk centerline', () => {
  for (const transportMode of ['flex','ebike']) {
    const wp = planCampusRoute({roomId:'E302',transportMode}).waypoints3D;
    const i = wp.findIndex(([x,y,z]) => x === 14.1 && y === 0 && z === 7.2);
    assert(i > 0 && i < wp.length-1);
    assert.equal(wp[i-1][2], 7.2);
    assert.equal(wp[i+1][2], 7.2);
    assert(wp[i-1][0] > 14.1 && wp[i+1][0] < 14.1);
  }
});

test('A and E floor routes do not enter interiors of mapped rooms before reaching the door', () => {
  for (const campus of ['A','E']) for (const room of roomsForCampus(campus)) {
    for (const transportMode of ['flex','ebike']) for (const accessPreference of ['auto','lift','stairs']) {
      const route = planCampusRoute({roomId:room.id,transportMode,accessPreference});
      for (const [floor,path] of Object.entries(route.pathsByFloor)) {
        const rooms = campus === 'E' ? CAMPUS_E_RULES.floorBoxesByFloor(+floor) :
          roomsForCampus(campus).filter(r => r.floor === +floor);
        const inset = campus === 'A' ? .15 : .04;
        for (let i=1;i<path.length;i++) {
          for (const r of rooms) {
            assert(!entersRoom(path[i-1],path[i],r.box,inset),
              `${room.id}: route enters ${r.id} on floor ${floor}`);
          }
        }
      }
    }
  }
});

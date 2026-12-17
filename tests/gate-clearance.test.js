import test from 'node:test';
import assert from 'node:assert/strict';
import {CAMPUS_E_RULES, planCampusRoute} from '../src/campus-nav.js';
import {roomsForCampus} from '../src/data.js';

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
        for (let i=1;i<path.length;i++) for (let j=1;j<=30;j++) {
          const [x,y] = path[i].map((n,k) => path[i-1][k] + (n-path[i-1][k])*j/30);
          for (const r of rooms) {
            const [a,b,c,d] = r.box;
            assert(!(x>a+inset && x<c-inset && y>b+inset && y<d-inset),
              `${room.id}: route enters ${r.id} on floor ${floor}`);
          }
        }
      }
    }
  }
});

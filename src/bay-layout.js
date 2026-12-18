import { campusALocalToLonLat } from './site-frame.js';

// The E plan is registered at the existing gate and FLEX stop, independently
// from Campus A's metre frame. These are presentation coordinates, not a survey.
export function campusELocalToLonLat([x,z]) {
  const dx=x-14.1, dz=z-7.2;
  const angle=Math.atan2(-22.67,86.17)-Math.atan2(14.388,-28.408);
  const east=(dx*Math.cos(angle)-dz*Math.sin(angle))*2.57;
  const north=(dx*Math.sin(angle)+dz*Math.cos(angle))*2.57;
  return [106.69888+east/109354.533,10.7898+north/110574];
}

const slots=(campus,columns,rows,start,step)=>Array.from({length:columns*rows},(_,i)=>({
  id:`${campus}-${String(i+1).padStart(2,'0')}`,
  local:[start[0]+i%columns*step[0],start[1]+Math.floor(i/columns)*step[1]],
}));

export const bayLayouts={
  E:{
    campus:'E',id:'E-P1',local:[12.3,4.4],gateLocal:[14.1,7.2],
    lonLat:campusELocalToLonLat([12.3,4.4]),
    designCapacity:{min:15,max:15,confirmed:true}, simulationCapacity:15,
    locationStatus:'proposed',gateStatus:'existing-campus-gate',
    // 3 x 5 spaces INSIDE the front courtyard, clear of the path to the gate.
    slots:slots('E',5,3,[10.6,1.0],[.5,1.2]),
    walkLocal:[[12.3,7.2],[12.3,4.4]],
    rideLocal:[[12.3,4.4],[12.3,7.2],[14.1,7.2]],
  },
  A:{
    campus:'A',id:'A-P1',local:[40,113],gateLocal:[-2.5,72.5],
    lonLat:campusALocalToLonLat([40,113]),
    // A place pin identifies the precinct, never its gate or bike rack.
    referencePin:[106.6952455,10.7826254],
    designCapacity:{min:25,max:30,confirmed:false}, simulationCapacity:25,
    locationStatus:'proposed',gateStatus:'unverified',
    // Lower bound used only for the explicitly labelled local simulation.
    slots:slots('A',5,5,[42,112],[1.15,2.4]),
    // Existing M01 yard, entrance gap (-4.7,71)..(-.66,73.93), street footpath.
    // Walk from the A building entrance to the proposed off-campus rack.
    walkLocal:[[2.2,37.8],[-.8,37.8],[-5.3,38],[-6.6,69],[-6,71],[-2.5,72.5],[3,74],[6,73.5],[12,72],[20,73],[21,82],[29,86],[31,91],[37,101],[40,110],[40,113]],
    rideLocal:[[40,113],[40,110],[37,101],[31,91],[29,86],[21,82],[20,73],[12,72],[6,73.5],[3,74],[-2.5,72.5],[-8,72.5],[-14.1,72.5],[-12.8,33.3]],
  },
};
export const bayLocalToLonLat=(campus,point)=>campus==='A'?campusALocalToLonLat(point):campusELocalToLonLat(point);

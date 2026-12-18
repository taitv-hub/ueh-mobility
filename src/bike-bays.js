import { bayLayouts } from './bay-layout.js';
import { parking, vehicles, roomById } from './data.js';

// Counts, maps and 3D racks consume this same trip-scoped simulation snapshot.
// Unknown means null, never zero. Charging/faulty bikes still occupy a slot.
export function baySnapshot(trip={},campus,scenario='normal') {
  const layout=bayLayouts[campus];
  if(!layout) throw new RangeError('Unknown bay');
  const unknown=scenario==='unknown';
  const moved=['riding','returned','done'].includes(trip.status);
  const dest=roomById(trip.room)?.campus;
  let atBay=vehicles.filter(bike=>moved&&trip.vehicleId===bike.id
    ? ['returned','done'].includes(trip.status)&&dest===campus : bike.campus===campus);
  if(scenario==='empty') atBay=[];
  if(scenario==='full') atBay=atBay.concat(Array.from({length:layout.simulationCapacity-atBay.length},(_,i)=>({id:`DEMO-PARKED-${campus}-${i+1}`,campus,status:'parked'})));
  const available=unknown?[]:atBay.filter(b=>b.id!==trip.fault&&b.battery>=20);
  const full=scenario==='full';
  const slots=layout.slots.map((slot,i)=>{
    const bike=atBay[i];
    const occupied=unknown?null:full||!!bike;
    return {...slot,occupied,bikeId:bike?.id||null,
      state:unknown?'unknown':bike?bike.status==='parked'?'occupied':bike.id===trip.fault?'fault':bike.battery<20?'charging':'available':full?'occupied':'empty'};
  });
  return {...layout,bay:parking[campus],dataStatus:unknown?'unknown':'simulation',
    capacity:layout.simulationCapacity,atBay:unknown?[]:atBay,available,
    availableCount:unknown?null:available.length,
    docks:unknown?null:full?0:layout.simulationCapacity-atBay.length,
    charging:unknown?null:atBay.filter(b=>b.battery<20).length,
    state:unknown?'unknown':full?'full':available.length===0?'empty':'available',slots};
}

// All inventory, times, QR and check-ins here are local simulations. A single
// active record owns the seat/bike: never increment counts on clicks or scans.
import { roomById, parking, vehicles } from './data.js';
import { getFlexFleetSnapshot, reserveFlexSeat } from './flex-fleet.js';
import { scanVehicle, returnVehicle } from './scooter.js';
import { flexJourney } from './flex.js';

export const STORE_KEY = 'ueh-mobility:demo:v1';
const DAY_MS = 86400000;
export const DEMO_RIDER = 'SV-01';
const idList = ['FLEX-01', 'FLEX-02'];
const soldOrder = ['1B','2D','2C','3B','1D','3A','2A','3D','1C','1A','3C','2B'];
const live = tk => tk?.status === 'held' || tk?.status === 'boarded';
const notOK = error => ({ok:false,error});
const accepted = trip => ({ok:true,trip});
export const isActive = trip => !!trip?.status && trip.status !== 'done';
export const fromCampus = trip => roomById(trip.origin)?.campus || trip.origin;
export const toCampus = trip => roomById(trip.room)?.campus;
export const busses = idList.slice();

export function route(origin='E302', room='A.201', mode='flex') {
  if (!roomById(origin) && !['A','E'].includes(origin)) origin='E302';
  const campus=fromCampus({origin});
  if (!roomById(room) || roomById(room).campus===campus) room=campus==='E'?'A.201':'E302';
  return {origin,room,mode:mode==='ebike'||mode==='scooter'?'ebike':'flex',viaV:false};
}
export function stopsFor(trip) {
  return flexJourney(fromCampus(trip),toCampus(trip),false).stops;
}

// Half-open segments: a seat released at an intermediate stop can be picked
// up there. A through passenger needs the SAME seat free for every segment.
export function segmentAvailability(stops, seatIds, tickets, from, to) {
  const start=stops.indexOf(from), end=stops.indexOf(to);
  if (start<0 || end<=start) throw new RangeError('Invalid journey segment');
  const taken=new Map();
  for (const t of tickets) {
    const a=stops.indexOf(t.from), b=stops.indexOf(t.to);
    if (a<0 || b<=a || a>=end || b<=start || !live(t)) continue;
    if (!taken.has(t.seat) || t.mine || t.status==='boarded') {
      taken.set(t.seat, t.mine?'mine':t.status==='held'?'held':'occupied');
    }
  }
  const seats=seatIds.map(id=>({id,kind:taken.get(id)||'free'}));
  const freeSeats=seats.filter(s=>s.kind==='free').length;
  return {seats,freeSeats,occupied:seats.length-freeSeats,isFull:freeSeats===0};
}

export function fleet(trip, nowMs = Date.now(), { fullBus = '' } = {}) {
  const from=fromCampus(trip), to=toCampus(trip);
  const rows=getFlexFleetSnapshot({originCampus:from,destCampus:to,nowMs,activeTickets:[]}).vehicles;
  return rows.map(row => {
    const background=fullBus===row.id?row.capacity:row.occupied;
    const mine=row.id===trip.vehicleId && live(trip) && !missed(trip,nowMs);
    const tickets=soldOrder.slice(0,background).map((seat,i)=>({
      from, to, seat, status:i===background-1?'held':'boarded'
    }));
    if (mine) tickets.push({from,to,seat:trip.seat,status:trip.status,mine:true});
    return {...row,background,mine:mine?trip.seat:null,
      ...segmentAvailability(stopsFor(trip),[...soldOrder].sort(),tickets,from,to)};
  });
}
export const seatLayout = bus => bus.seats;

const codeFor = trip =>
  'FLEX-' + fromCampus(trip) + toCampus(trip) + '-' + trip.vehicleId.slice(-2) + '-' + trip.seat + '-' + trip.id;
export const ticketQR = trip => 'UEH1|' + trip.vehicleId + '|' + codeFor(trip);
const makeId = () => Array.from(crypto.getRandomValues(new Uint8Array(4)),n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();

export function hold(plan, vehicleId, seat, now = Date.now(), scenario = {}) {
  if (isActive(plan)) return notOK('active');
  if (plan.mode !== 'flex' || !stopsFor(plan).length) return notOK('route');
  const bus = fleet(plan,now,scenario).find(b=>b.id===vehicleId);
  if (!bus || bus.isFull || bus.pickupClosesAt <= now) return notOK('full');
  if (!seatLayout(bus).some(s=>s.id===seat && s.kind==='free')) return notOK('taken');
  const check = reserveFlexSeat({
    fleetVehicle:bus,fromCampus:fromCampus(plan),toCampus:toCampus(plan),viaV:plan.viaV
  });
  if (!check.ok) return notOK('full');
  const trip = {...route(plan.origin,plan.room,'flex',plan.viaV), id:makeId(), vehicleId, seat,
    created:now, status:'held', expires:bus.pickupClosesAt, reminded:false};
  return accepted({...trip,code:codeFor(trip)});
}

export const missed = (trip, now=Date.now()) => trip?.status==='held' && now >= trip.expires;
export const reminderDue = (trip, now=Date.now()) =>
  trip?.status==='held' && !trip.reminded && !missed(trip,now) && trip.expires-now <= 32000;

export function board(trip, input, scannedBus, now=Date.now()) {
  if (!trip || trip.mode!=='flex' || !trip.code) return notOK('invalid');
  if (missed(trip,now)) return notOK('expired');
  if (scannedBus!==trip.vehicleId) return notOK('wrongBus');
  const value = String(input).trim().toUpperCase();
  if (value !== ticketQR(trip) && value !== trip.code) return notOK('invalid');
  if (trip.status!=='held') return notOK('repeat');
  return accepted({...trip,status:'boarded',boarded:now});
}

export function alight(trip) {
  return trip?.status==='boarded' ? accepted({...trip,status:'alighted'}) : notOK('invalid');
}

// Snapshots are scoped to this demo trip. Each bay also has a bike awaiting a
// charge; a fault is a local flag, not a support request sent to a real operator.
export function inventory(trip, campus, forcedFull=false) {
  const moved = ['riding','returned'].includes(trip.status);
  const atBay = vehicles.filter(bike=>{
    if (moved && trip.vehicleId===bike.id) return trip.status==='returned' && toCampus(trip)===campus;
    return bike.campus===campus;
  });
  const available = atBay.filter(bike=>bike.id!==trip.fault && bike.battery>=20);
  const capacity = 5;
  return {bay:parking[campus], capacity, available, atBay,
    docks:forcedFull?0:capacity-atBay.length, charging:atBay.filter(b=>b.battery<20).length};
}

export function selectBike(plan, vehicleId, now=Date.now()) {
  if (plan.mode!=='ebike' || plan.status) return notOK('active');
  const bikes = inventory(plan,fromCampus(plan));
  if (!bikes.available.some(b=>b.id===vehicleId)) return notOK('bikeUnavailable');
  return accepted({...route(plan.origin,plan.room,'ebike'), id:makeId(),created:now,status:'walking',vehicleId});
}

export function unlock(trip, input, now=Date.now()) {
  if (!trip || trip.status!=='walking') return notOK('active');
  const scanned = scanVehicle(input);
  if (!scanned.ok || scanned.vehicle.id!==trip.vehicleId) return notOK('wrongBike');
  const eligible = inventory(trip,fromCampus(trip)).available;
  if (!eligible.some(b=>b.id===scanned.vehicle.id)) return notOK('bikeUnavailable');
  return accepted({...trip,status:'riding',boarded:now});
}
export function dock(trip, bay, forcedFull=false) {
  if (trip?.status!=='riding') return notOK('invalid');
  const campus = toCampus(trip);
  const result = returnVehicle({...trip,campus},bay);
  if (!result.ok) return notOK('wrongBay');
  if (!inventory(trip,campus,forcedFull).docks) return notOK('fullBay');
  return accepted({...trip,status:'returned',returnedLot:bay});
}
export function reportFault(trip) {
  if (!trip || trip.mode!=='ebike' || !['walking','riding'].includes(trip.status)) return notOK('invalid');
  if (trip.fault===trip.vehicleId || (trip.status==='walking' && trip.fault)) return notOK('alreadyReported');
  const next = inventory(trip,fromCampus(trip)).available.find(b=>b.id!==trip.vehicleId);
  if (trip.status==='walking' && !next) return notOK('bikeUnavailable');
  return accepted({...trip,fault:trip.vehicleId,vehicleId:trip.status==='walking'?next.id:trip.vehicleId});
}

// Never put arbitrary values from URLs or persistent storage into markup.
// Reconstruct only allow-listed fields and reject impossible transitions.
export function restore(raw, now=Date.now()) {
  if (!raw) return {};
  try {
    const x=JSON.parse(raw);
    const plan=route(x.origin,x.room,x.mode,x.viaV);
    if (Object.keys(plan).some(k=>plan[k]!==x[k]) || typeof x.id!=='string' || !/^[0-9A-F]{8}$/.test(x.id) ||
        !Number.isSafeInteger(x.created) || x.created>now || now-x.created>DAY_MS) return {error:'stale'};
    const trip={...plan,created:x.created,id:x.id,status:x.status,vehicleId:x.vehicleId};
    const riding = ['boarded','riding','alighted','returned'].includes(x.status);
    if (riding) {
      if (!Number.isSafeInteger(x.boarded) || x.boarded<trip.created || x.boarded>now) return {error:'stale'};
      trip.boarded=x.boarded;
    }
    if (trip.mode==='flex') {
      if (!idList.includes(trip.vehicleId) || !['held','boarded','alighted'].includes(x.status)) return {error:'stale'};
      const bus=fleet(plan,x.created).find(b=>b.id===x.vehicleId);
      if (!seatLayout(bus).some(s=>s.kind==='free' && s.id===x.seat) ||
          x.expires!==bus.pickupClosesAt || (riding && x.boarded>=x.expires)) return {error:'stale'};
      Object.assign(trip,{seat:x.seat,expires:x.expires,reminded:x.reminded===true});
      trip.code=codeFor(trip);
      if (x.code!==trip.code) return {error:'stale'};
      if (missed(trip,now)) return {error:'expired',plan};
    } else {
      const bikes=inventory(plan,fromCampus(plan)).available;
      if (!['walking','riding','returned'].includes(x.status) ||
          !bikes.some(b=>b.id===x.vehicleId)) return {error:'stale'};
      if (x.fault) {
        if (!bikes.some(b=>b.id===x.fault) || (x.status==='walking' && x.fault===x.vehicleId)) return {error:'stale'};
        trip.fault=x.fault;
      }
      if (x.status==='returned') {
        if (x.returnedLot!==parking[toCampus(trip)].id) return {error:'stale'};
        trip.returnedLot=x.returnedLot;
      }
    }
    return accepted(trip);
  } catch { return {error:'stale'}; }
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  route, stopsFor, segmentAvailability, fleet, seatLayout, hold, missed,
  reminderDue, ticketQR, board, alight, inventory, selectBike, unlock, dock,
  reportFault, restore
} from '../src/mobility.js';

const now = Date.UTC(2026, 0, 1, 0, 1);
const plan = route();
const replay = (x, at=now) => restore(JSON.stringify(x), at);
function reserve(p=plan) {
  const bus=fleet(p,now)[0];
  const seat=seatLayout(bus).find(s=>s.kind==='free');
  return hold(p,bus.id,seat.id,now).trip;
}
test('Public pilot only exposes A and E with distinct endpoints, in both directions',()=>{
  assert.deepEqual(stopsFor(route('V','V','flex',true)),['E','A']);
  assert.deepEqual(stopsFor(route('A.201','A.210','flex',true)),['A','E']);
  assert.deepEqual(stopsFor(route('E302','A.201','ebike')),['E','A']);
});
test('Through seats require the same seat free on each leg; V is an internal fixture',()=>{
  const tickets=[{from:'V',to:'E',seat:'X',status:'held'}];
  const get=(a,b)=>segmentAvailability(['A','V','E'],['X','Y'],tickets,a,b);
  const counts=()=>[get('A','V'),get('V','E'),get('A','E')].map(r=>{
    assert.equal(r.freeSeats,r.seats.filter(s=>s.kind==='free').length);
    return r.freeSeats;
  });
  assert.deepEqual(counts(),[2,1,1]);
  tickets.push({from:'A',to:'E',seat:'Y',status:'held',mine:true});
  assert.deepEqual(counts(),[1,0,0]);
  assert.equal(get('A','E').isFull,true);
  assert.deepEqual(get('A','E').seats.map(s=>s.kind),['held','mine']);
  tickets[1].to='V';
  assert.deepEqual(counts(),[1,1,0]);
  tickets[0].status='alighted';
  assert.deepEqual(counts(),[1,2,1]);
  assert.throws(()=>get('E','A'),RangeError);
});
test('Full bus, occupied or held seats cannot issue a ticket; another bus can',()=>{
  const opts={fullBus:'FLEX-01'};
  const rows=fleet(plan,now,opts);
  const full=rows.find(b=>b.isFull), other=rows.find(b=>!b.isFull);
  assert.equal(hold(plan,full.id,'1A',now,opts).error,'full');
  for (const {id,kind} of seatLayout(other)) {
    const response=hold(plan,other.id,id,now,opts);
    assert.equal(response.ok,kind==='free');
    if (!response.ok) assert.equal(response.error,'taken');
  }
  assert.equal(hold(plan,'FLEX-01','Z',now).error,'taken');
});
test('One hold, one check-in, wrong code/bus and repeat do not mutate inventory',()=>{
  for (const p of [plan,route('A.201','E302')]) {
    const ticket=reserve(p), id=ticket.vehicleId;
    const row=t=>fleet(t,now).find(b=>b.id===id);
    assert.equal(row(ticket).freeSeats,row(p).freeSeats-1);
    assert.equal(row(ticket).seats.find(s=>s.id===ticket.seat).kind,'mine');
    assert.equal(hold(ticket,id,'3C',now).error,'active');
    assert.equal(alight(ticket).ok,false);
    assert.equal(board(ticket,'MISSING',id,now).error,'invalid');
    assert.equal(board(ticket,ticketQR(ticket),'FLEX-99',now).error,'wrongBus');
    const checked=board(ticket,ticketQR(ticket),id,now).trip;
    assert.equal(checked.status,'boarded');
    assert.equal(board(checked,ticket.code,id,now).error,'repeat');
    assert.equal(row(checked).freeSeats,row(ticket).freeSeats);
    assert.equal(row(alight(checked).trip).freeSeats,row(p).freeSeats);
    assert.deepEqual(replay(checked).trip,checked);
    assert.deepEqual(replay(alight(checked).trip).trip,alight(checked).trip);
  }
});
test('A missed pickup frees the seat, one reminder, no stale or tampered booking',()=>{
  const ticket=reserve();
  assert.equal(reminderDue(ticket,ticket.expires-30000),true);
  assert.equal(reminderDue({...ticket,reminded:true},ticket.expires-20000),false);
  assert.equal(missed(ticket,ticket.expires),true);
  assert.equal(fleet(ticket,ticket.expires).some(bus=>bus.mine),false);
  assert.equal(board(ticket,ticket.code,ticket.vehicleId,ticket.expires).error,'expired');
  assert.deepEqual(replay(ticket,ticket.expires),{error:'expired',plan});
  assert.equal(restore('{').error,'stale');
  for (const x of [{expires:ticket.expires+5},{seat:'DUMMY'},{room:'<bad>'},{vehicleId:'OTHER'},{code:'OTHER'},{status:'boarded'},{viaV:true}]) {
    assert.equal(replay({...ticket,...x}).error,'stale');
  }
});
test('Charging bikes cannot unlock; QR, dock and fault transitions are validated in each direction',()=>{
  for (const [from,to] of [['E','A'],['A','E']]) {
    const p=route(from,null,'ebike');
    const initial=inventory(p,from);
    const end=inventory(p,to);
    const charging=initial.atBay.find(b=>b.battery<20);
    assert.equal(selectBike(p,charging.id,now).ok,false);
    const bike=initial.available[0];
    const walk=selectBike(p,bike.id,now).trip;
    assert.equal(unlock(walk,initial.available[1].code,now).error,'wrongBike');
    assert.notEqual(reportFault(walk).trip.vehicleId,bike.id);
    assert.equal(dock(walk,end.bay.id).ok,false);
    const active=unlock(walk,bike.code,now).trip;
    assert.deepEqual(replay(active).trip,active);
    assert.equal(unlock(active,bike.code,now).ok,false);
    assert.equal(inventory(active,from).docks,initial.docks+1);
    assert.equal(dock(active,initial.bay.id).error,'wrongBay');
    assert.equal(dock(active,end.bay.id,true).error,'fullBay');
    const fixed=reportFault(active).trip;
    assert.equal(reportFault(fixed).error,'alreadyReported');
    const returned=dock(fixed,end.bay.id).trip;
    assert.equal(inventory(returned,to).docks,end.docks-1);
    assert.equal(inventory(returned,to).available.length,end.available.length);
    assert.deepEqual(replay(returned).trip,returned);
    assert.equal(dock(returned,end.bay.id).ok,false);
    assert.equal(replay({...returned,returnedLot:'OTHER'}).error,'stale');
  }
});

test('A fault on the replaced bike is reportable during its ride after reload',()=>{
  const p=route('E302','A.201','ebike');
  const bike=inventory(p,'E').available[0];
  const replacement=reportFault(selectBike(p,bike.id,now).trip).trip;
  assert.notEqual(replacement.vehicleId,bike.id);
  const next=inventory(p,'E').atBay.find(b=>b.id===replacement.vehicleId);
  const active=replay(unlock(replacement,next.code,now).trip).trip;
  assert.equal(reportFault(active).trip.fault,next.id);
});

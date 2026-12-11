import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,details,initial} from '../src/phone-flow.js';
const step=(s,...acts)=>acts.reduce((current,x)=>advance(current,...(Array.isArray(x)?x:[x])),s);
test('phone FLEX needs boarding before getting off and keeps the chosen room',()=>{
 const plan=step(initial(),['room','A.405'],'compare',['slot','08:30–08:45'],'confirm');
 assert.equal(plan.step,2); assert.equal(plan.slot,'08:30–08:45'); assert.equal(plan.booking[0].status,'held');
 assert.equal(advance(plan,'drop'),plan);
 const boarded=step(plan,'board'); assert.equal(boarded.booking[0].status,'boarded'); assert.equal(plan.booking[0].status,'held');
 assert.equal(advance(boarded,'drop'),boarded);
 const done=step(boarded,'reach','drop','finish');
 assert.equal(done.step,5); assert.equal(done.dest,'A.405'); assert.equal(done.booking[0].status,'alighted');
});
test('phone scooter only returns to assigned bay and can start A → E',()=>{
 const planned=step(initial(),['start','A.405'],['room','E501'],'compare',['mode','scooter'],'confirm','board','reach');
 assert.equal(details(planned).vehicle.id,'XM-02');
 const wrong=advance(planned,'drop','OTHER');
 assert.equal(wrong.step,3); assert.match(wrong.notice,/chưa được phép/);
 const done=step(wrong,['drop','E-P1'],'finish');
 assert.equal(done.ride.status,'returned'); assert.equal(done.ride.room,'E501');
 assert.equal(done.step,5); assert.deepEqual(advance(done,'reset'),initial());
});
test('changing start campus always keeps departure and destination at different campuses',()=>{
 const a=advance(initial(),'start','A.203');
 assert.equal(details(a).from,'A'); assert.equal(details(a).to,'E');
 assert.equal(advance(a,'room','A.405'),a);
});

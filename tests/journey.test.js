import test from 'node:test';
import assert from 'node:assert/strict';
import {flexJourney,roadFor} from '../src/journey.js';
import {book,scanTicket} from '../src/flex.js';

for(const [from,to,via,order] of [['E','A',true,'EA'],['A','E',true,'AVE'],['A','E',false,'AE'],['V','E',false,'VE']]){
  test('Danh sách trạm thống nhất trước và sau khi đặt '+order,()=>{
    const preview=flexJourney(from,to,via);
    const result=book(preview.passengers,{from,to,code:'ticket'});
    assert.equal(result.ok,true);
    const held=flexJourney(from,to,via,result.bookings);
    assert.equal(preview.stops.join(''),order);
    assert.deepEqual(result.stops,preview.stops);
    assert.deepEqual(held.stops,preview.stops);
    assert.equal(held.free,preview.free-1);
    assert.ok(roadFor('flex',from,to,held).geometry.coordinates.length>3);
    assert.equal(scanTicket(result.bookings,'wrong').ok,false);
    assert.equal(scanTicket(result.bookings,'ticket').ok,true);
    assert.equal(scanTicket(result.bookings,'ticket').ok,false);
    assert.deepEqual(flexJourney(from,to,via,result.bookings).loads,held.loads);
  });
}
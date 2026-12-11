import {rooms, stations, parking, vehicles} from './data.js';
import {book, flexJourney, scanTicket} from './flex.js';
import {scanVehicle, returnVehicle} from './scooter.js';

const ticketCode='FLEX-DEMO-01';
export const slots=['08:00–08:15','08:30–08:45','09:00–09:15'];
export const roomById=id=>rooms.find(x=>x.id===id);
export const initial=()=>({step:0, origin:'E302', dest:'A.203', mode:'flex', slot:slots[0], booking:[], ride:null, atDrop:false, notice:''});
const fail=(s,notice)=>({...s,notice});
export function details(s){
 const origin=roomById(s.origin), dest=roomById(s.dest);
 const from=origin.campus, to=dest.campus, flex=s.mode==='flex';
 const vehicle=vehicles[from==='E'?0:1];
 const pickup=flex?stations[from].name:vehicle.id;
 const drop=flex?stations[to].name:parking[to].id;
 return {origin,dest,from,to,flex,vehicle,pickup,drop,lot:parking[to],slot:s.slot,ticketCode,
  pickupLabel:flex?stations[from].address:vehicle.location,
  dropLabel:flex?stations[to].address:parking[to].vehicle,
  available:flexJourney(from,to,false,s.booking).free};
}
export function advance(s,event,value){
 const d=details(s);
 const next=(step,extra={})=>({...s,step,notice:'',...extra});
 if(event==='reset')return initial();
 if(event==='back'&&s.step===1)return next(0);
 if(event==='room'&&s.step===0&&roomById(value)&&(d.from!==roomById(value).campus))return next(0,{dest:value});
 if(event==='start'&&s.step===0&&roomById(value)){
   const start=roomById(value);
   return next(0,{origin:value,dest:start.campus===d.to?rooms.find(x=>x.campus!==start.campus).id:s.dest});
 }
 if(event==='compare'&&s.step===0)return next(1);
 if(event==='mode'&&s.step===1&&['flex','scooter'].includes(value))return next(1,{mode:value});
 if(event==='slot'&&s.step===1&&slots.includes(value))return next(1,{slot:value});
 if(event==='confirm'&&s.step===1){
   if(!d.flex)return next(2);
   const result=book([],{from:d.from,to:d.to,code:ticketCode,maxDelay:5});
   return result.ok?next(2,{booking:result.bookings}):fail(s,result.reason);
 }
 if(event==='board'&&s.step===2){
   if(d.flex){
     const booking=s.booking.map(x=>({...x})); const result=scanTicket(booking,ticketCode);
     return result.ok?next(3,{booking}):fail(s,result.reason);
   }
   const result=scanVehicle(d.vehicle.code);
   return result.ok?next(3,{ride:{status:'riding',campus:d.to,room:s.dest,vehicle:result.vehicle}}):fail(s,result.reason);
 }
 if(event==='reach'&&s.step===3&&!s.atDrop)return next(3,{atDrop:true});
 if(event==='drop'&&s.step===3&&s.atDrop){
   if(d.flex){
     if(s.booking[0]?.status!=='boarded')return fail(s,'Hãy xác nhận lên xe trước.');
     return next(4,{booking:s.booking.map(b=>({...b,status:'alighted'}))});
   }
   const result=returnVehicle(s.ride,value??d.lot.id);
   return result.ok?next(4,{ride:result.ride}):fail(s,result.reason);
 }
 if(event==='finish'&&s.step===4)return next(5);
 return s;
}

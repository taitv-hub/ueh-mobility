export function flexJourney(from,to,viaV,bookings=[],capacity=2) {
  const stops=from==='E'&&to==='A'?['E','A']:to==='E'&&from==='A'?(viaV?['A','V','E']:['A','E']):from==='V'&&to==='E'?['V','E']:[];
  const passengers=bookings.length?bookings:(viaV&&to==='E'?[{from:'V',to:'E',status:'held',code:'FLEX-V'}]:[]);
  const segments=stops.slice(1).map((s,i)=>stops[i]+'–'+s);
  const loads=segments.map((s,i)=>passengers.filter(b=>stops.indexOf(b.from)>=0&&stops.indexOf(b.from)<=i&&stops.indexOf(b.to)>i).length);
  return {ok:stops.length>0,stops,segments,loads,capacity,passengers,free:capacity-Math.max(0,...loads)};
}
export function planTrip(bookings,capacity=2) {
  const from=bookings.some(b=>b.from==='A')?'A':bookings[0]?.from??'A';
  const to=bookings[0]?.to??'E';
  if(bookings.some(b=>b.to!==to)) return {ok:false,reason:'Không ghép các lượt ngược chiều.'};
  const via=bookings.some(b=>b.from==='V');
  const plan=flexJourney(from,to,via,bookings,capacity);
  if(!plan.ok || bookings.some(b=>!plan.stops.slice(0,-1).includes(b.from))) return {ok:false,reason:'Hai trạm không cùng hướng.'};
  if(plan.free<0) return {ok:false,reason:'Hết chỗ trên một đoạn. Hãy chọn khung giờ khác.'};
  if(via && bookings.some(b=>b.from==='A' && (b.maxDelay??5)<4)) return {ok:false,reason:'Điểm ghé làm lượt đã xác nhận trễ quá giới hạn.'};
  return plan;
}
export function book(bookings,request,capacity=2){const result=planTrip([...bookings,request],capacity);return result.ok?{...result,bookings:[...bookings,{...request,status:'held'}]}:result}
export function scanTicket(bookings,code){const ticket=bookings.find(x=>x.code===code);if(!ticket)return {ok:false,reason:'Mã vé không thuộc chuyến này.'};if(ticket.status!=='held')return {ok:false,reason:'Vé đã được quét trước đó.'};ticket.status='boarded';return {ok:true}}

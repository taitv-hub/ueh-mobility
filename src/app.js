import { finishLocalTrip } from './account-core.js';
import { showSeatChoice } from './seat-cabin.js?v=20261217-campus-link';
import { renderTripView, eta } from './trip-view.js?v=20261217-campus-link';
import { mountJourneyHelp } from './help-tour.js?v=20261217-campus-link';
import { roomById, vehicles, parking } from './data.js';
import { startScanner, stopScanner } from './qr.js';
import { roadFor } from './journey.js?v=20261217-campus-link';
import { mountRoute } from './route-map.js?v=20261217-campus-link';
import { planCampusRoute } from './campus-nav.js?v=20261217-campus-link';
import { INCIDENTS_KEY, createIncident, restoreIncidents } from './incidents.js?v=20261217-campus-link';
import {
  STORE_KEY, route, fromCampus, toCampus, fleet, seatLayout, stopsFor, inventory, ticketQR,
  hold, missed, reminderDue, board, alight, selectBike, unlock, reportFault, dock, restore
} from './mobility.js';

const errors = {
  taken:'Ghế không còn trống. Chọn ghế khác.',
  full:'Xe hết chỗ. Vui lòng chọn xe khác.',
  expired:'Đã lỡ lượt đón. Ghế đã được trả lại, bạn có thể chọn chuyến mới.',
  stale:'Chuyến lưu trước đó không hợp lệ hoặc quá hạn. Vui lòng chọn lại.',
  invalid:'Mã vé không đúng với chuyến đang giữ.',
  repeat:'Vé đã quét. Không ghi nhận thêm lượt lên xe.',
  wrongBus:'Sai xe. Kiểm tra số xe trên vé trước khi lên.',
  wrongBike:'Mã không khớp với xe đã chọn. Kiểm tra lại mã trên xe.',
  wrongBay:'Sai bãi. Hãy đến bãi trả đã chọn, chuyến chưa kết thúc.',
  fullBay:'Bãi đang đầy. Chờ có chỗ rồi chọn lại bãi để trả xe.',
  bayUnknown:'Chưa có dữ liệu bãi. Chưa thể xác nhận nhận hoặc trả xe.',
  bikeUnavailable:'Xe này không sẵn sàng. Chọn xe khác.',
  active:'Bạn đang có một chuyến. Không tạo thêm lượt mới.',
  alreadyReported:'Lỗi này đã được ghi nhận trên máy.',
  route:'Chặng này chưa được hỗ trợ.',
  warning:'Xe sắp rời trạm. Chỉ quét khi lên đúng xe.',
  storage:'Không lưu được trên máy. Tải lại trang sẽ mất chuyến.',
  resumed:'Đã tiếp tục chuyến đang đi.',
  other:'Chuyến đã thay đổi ở tab khác. Hãy kiểm tra trước khi tiếp tục.',
  fault:'Đã lưu báo cáo trên thiết bị. Chưa gửi đến bộ phận hỗ trợ. Hãy dừng xe ở nơi an toàn và liên hệ nhân viên tại cơ sở.',
  replacement:'Đã chọn xe khác tại cùng bãi. Xe hỏng được đánh dấu trên thiết bị.',
  incidentDescription:'Nhập mô tả sự cố.',
  incidentLocation:'Nhập địa điểm gần bạn hoặc chọn lấy vị trí.',
  incidentRide:'Chỉ báo sự cố khi đang đi xe đạp điện.',
  incidentStorage:'Chưa lưu được báo cáo. Hãy thử lại trên thiết bị này.',
  scene:'Không mở được 3D. Đang dùng sơ đồ 2D.',
};

const app=document.querySelector('#app');
const $=selector=>app.querySelector(selector);
const query=new URLSearchParams(location.search);
const preview=query.get('preview')==='1';
let plan=route(query.get('from'),query.get('to'),query.get('mode'));
let trip=null, notice='', seat='', busId='', bikeId='', bayId='';
let scene='2d', access='Thang máy', floor=null, streetView=false;
let release=()=>{}, current, generation=0, volatile=false, saved;
let incidentOpen=false, incidentError='', incidentLocationStatus='idle';
let incidentDraft={description:'',landmark:'',position:null};
let reports=[];
try {reports=restoreIncidents(localStorage.getItem(INCIDENTS_KEY));} catch {}

function readStore() {
  if(preview) return null;
  try { return localStorage.getItem(STORE_KEY); }
  catch { volatile=true; return null; }
}

function writeStore() {
  if(preview) return;
  if (volatile) return;
  try {
    if (trip && trip.status!=='done') {
      saved=JSON.stringify(trip);
      localStorage.setItem(STORE_KEY,saved);
    } else {
      saved=null;
      localStorage.removeItem(STORE_KEY);
    }
  } catch { volatile=true; }
}

function resetView() {
  scene='2d'; floor=null; access='Thang máy'; streetView=false;
  seat=''; busId=''; bikeId=''; bayId='';
  incidentOpen=false; incidentError=''; incidentLocationStatus='idle';
  incidentDraft={description:'',landmark:'',position:null};
}

function resume(other=false) {
  saved=readStore();
  const result=restore(saved);
  resetView();
  trip=result.trip||null;
  if (trip) plan=route(trip.origin,trip.room,trip.mode,trip.viaV);
  else if (result.plan && query.get('entry')!=='guided') plan=result.plan;
  notice=errors[result.error] || (other?errors.other:trip?errors.resumed:'');
  if (result.error) writeStore();
}

function dirty() {
  if (volatile || saved===readStore()) return false;
  resume(true); render(); return true;
}

const stages={held:'walk',walking:'walk',boarded:'ride',riding:'ride',alighted:'room',returned:'room',done:'done'};
const scenario=()=>trip?{}:{fullBus:query.get('demoFull')};
const bayScenario=campus=>query.get('bayCampus')===campus && ['empty','full','unknown'].includes(query.get('bayState'))?query.get('bayState'):'normal';
function makeView() {
  const stage=stages[trip?.status] || 'plan';
  const walk=stage==='walk';
  const flex=plan.mode==='flex';
  const rows=flex?fleet(trip||plan,Date.now(),scenario()):[];
  const bus=rows.find(b=>b.id===(trip?.vehicleId||busId)) || rows.find(b=>!b.isFull && b.pickupClosesAt-Date.now()>12000) || rows.find(b=>!b.isFull) || rows[0];
  if (bus) {
    busId=bus.id;
    const free=seatLayout(bus).filter(x=>x.kind==='free');
    seat=trip?.seat || free.find(x=>x.id===seat)?.id || free[0]?.id || '';
  }
  const available=inventory(trip||plan,fromCampus(plan),bayScenario(fromCampus(plan))).available;
  const bike=!flex && (trip?vehicles.find(b=>b.id===trip.vehicleId):available.find(b=>b.id===bikeId)||available[0]);
  if (bike) bikeId=bike.id;
  const room=roomById(walk?plan.origin:plan.room);
  const nav=room && planCampusRoute({roomId:room,direction:walk?'from_room':'to_room',
    transportMode:plan.mode,accessPreference:access==='Thang máy'?'lift':'stairs'});
  const activeAccess=nav && !nav.liftAvailable?'Cầu thang':access;
  const baySnapshots=Object.fromEntries(['A','E'].map(c=>[c,inventory(trip||plan,c,bayId==='FULL'&&c===toCampus(plan)?'full':bayScenario(c))]));
  return {plan,trip,stage,flex,walk,bus,rows,bike,seat,bayId,blocked:bayId==='FULL',room,nav,streetView,baySnapshots,
    floor:floor??room?.floor,scene,access:activeAccess,notice:notice || (volatile?errors.storage:''),
    serviceNotice:stage==='plan'?'Không đặt chỗ hoặc mở khóa xe thật. Dữ liệu bãi chưa kết nối.':'',
    incidentOpen,incidentError,incidentLocationStatus,incidentDraft,
    incident:reports.findLast(r=>r.tripId===trip?.id)||null};
}

function say(message) {
  const el=$('.notice');
  if (!el) return;
  el.textContent=message;
  el.hidden=!message;
}

function tick() {
  const now=Date.now();
  if (missed(trip,now)) {
    if (dirty()) return;
    const missedBus=trip.vehicleId;
    clearTrip(); notice=errors.expired;
    busId=fleet(plan).find(b=>b.id!==missedBus && !b.isFull)?.id || '';
    render(); return;
  }
  if (reminderDue(trip,now)) {
    if (dirty()) return;
    trip.reminded=true; writeStore();
    say(errors.warning);
  }
  const clock=$('[data-left]');
  if (clock && trip) {
    const seconds=Math.max(0, Math.ceil((trip.expires-now)/1000));
    clock.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  }
  if (!trip && plan.mode==='flex') {
    for (const bus of fleet(plan,now,scenario())) {
      const label=$('[data-eta="'+bus.id+'"]');
      if (label && label.dataset.min!==String(bus.etaMin)) {
        label.innerHTML=eta(bus);
        label.dataset.min=String(bus.etaMin);
      }
    }
  }
}

// The optional 3D view is the only path that downloads the 3D engine.
let libs;
function load3d() {
  if (!libs) libs=['three.min.js','OrbitControls.js','GLTFLoader.js'].reduce((previous,name)=>
    previous.then(()=>new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=new URL('../vendor/'+name,import.meta.url).href;
      script.onload=resolve; script.onerror=reject; document.head.append(script);
    })),Promise.resolve()).catch(error=>{libs=null; throw error;});
  return libs;
}

async function openScene(ctx,id) {
  const failed=()=>{
    if (generation!==id) return;
    notice=errors.scene; scene='2d'; render({focus:'[data-scene-mode="2d"]'});
  };
  try {
    await load3d();
    const {indoorWorld}=await import('./scene.js?v=20261217-campus-link');
    const {mountWebGLScene}=await import('./scene-webgl.js?v=20261217-campus-link');
    if (generation!==id) return;
    const host=$('.playback');
    if (!host) return;
    host.dataset.sceneInspect='true';
    host.addEventListener('scene:asset-error',failed,{once:true});
    const world=indoorWorld(ctx.room,ctx.plan.mode,ctx.walk?'from_room':'to_room',ctx.access);
    world.baySnapshot=ctx.baySnapshots[ctx.room.campus];
    const dispose=mountWebGLScene(host,world);
    if (!dispose) throw Error('WebGL unavailable');
    release=()=>{
      host.removeEventListener('scene:asset-error',failed);
      dispose();
    };
  } catch {
    failed();
  }
}

function render({editor=false,focus='',jump=false}={}) {
  stopScanner(); release(); release=()=>{};
  const id=++generation;
  current=makeView();
  app.innerHTML=renderTripView(current);
  if ($('#incident-description')) $('#incident-description').value=incidentDraft.description;
  if ($('#incident-location')) $('#incident-location').value=incidentDraft.landmark;
  if ($('#incident-point') && incidentDraft.category) $('#incident-point').value=incidentDraft.category;
  if ($('[data-action=incidentGPS]')) $('[data-action=incidentGPS]').disabled=incidentLocationStatus==='requesting';
  if ($('.picker')) $('.picker').open=editor;
  const action=$('.primary').dataset.action;
  mountJourneyHelp({action});
  if ($('#osm-map')) {
    const stops=stopsFor(plan);
    const sample=roadFor(plan.mode,fromCampus(plan),toCampus(plan),{stops});
    release=mountRoute(sample,plan.mode,stops,()=>{}, {
      trip, baySnapshots:current.baySnapshots, getFleet:now=>fleet(trip||plan,now,scenario()),
      getSelectedBusId:()=>busId,
      onBusClick:id=>{if(!trip) handle('pickBus',id);}
    });
  } else if (scene==='3d') openScene(current,id);
  if (focus) $(focus)?.focus({preventScroll:true});
  if (jump) {
    window.scrollTo({top:0,behavior:'instant'});
    $('h1').tabIndex=-1;
    $('h1').focus({preventScroll:true});
  }
  tick();
}

function clearTrip() {
  trip=null; resetView(); writeStore();
}

function commit(result, message='') {
  if (!result.ok) {
    if (result.error==='expired') tick();
    else say(errors[result.error]);
    return;
  }
  trip=result.trip;
  writeStore(); resetView(); notice=message;
  render({jump:true});
}

function handle(a,v='') {
  if (dirty()) return;
  if (missed(trip)) {tick(); return;}
  notice='';
  if (a.startsWith('incident') && trip?.mode==='ebike' && trip.status==='riding') {
    if (a==='incidentOpen') {incidentOpen=true;incidentError='';render({focus:'#incident-description'});return;}
    if (a==='incidentClose') {incidentOpen=false;render({focus:'[data-action=incidentOpen]'});return;}
    incidentDraft.description=$('#incident-description')?.value||'';
    incidentDraft.landmark=$('#incident-location')?.value||'';
    incidentDraft.category=$('#incident-point')?.value||'';
    if (a==='incidentGPS') {
      const tripId=trip.id;
      incidentLocationStatus='requesting';render();
      const update=(position)=>{
        if(trip?.id!==tripId||trip.status!=='riding') return;
        incidentDraft.position=position;
        incidentLocationStatus=position?'ready':'denied';render();
      };
      if (!navigator.geolocation) update(null);
      else navigator.geolocation.getCurrentPosition(p=>update({latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:p.coords.accuracy}),()=>update(null),{timeout:10000,maximumAge:60000});
      return;
    }
    if (a==='incidentSave') {
      const result=createIncident(trip,incidentDraft);
      if(!result.ok) {incidentError=errors[result.error];render();return;}
      try {
        const latest=restoreIncidents(localStorage.getItem(INCIDENTS_KEY));
        const next=[...latest,result.report].slice(-50);
        localStorage.setItem(INCIDENTS_KEY,JSON.stringify(next));reports=next;
        incidentOpen=false;incidentError='';render({focus:'[data-action=incidentOpen]'});
      } catch {incidentError=errors.incidentStorage;render();}
      return;
    }
    return;
  }
  if (a==='cancel' && current.walk) { clearTrip(); render({jump:true}); return; }
  if (a==='newTrip' && current.stage==='done') {
    clearTrip();
    if (query.get('entry')==='guided') {
      const start=new URL('./start.html',location.href);
      start.searchParams.set('lang',document.documentElement.lang);
      location.assign(start); return;
    }
    render({jump:true}); return;
  }
  if (!trip) {
    if (a==='mode' && ['flex','ebike'].includes(v)) {
      plan=route(plan.origin,plan.room,v); resetView(); render({focus:'[data-action=mode][aria-pressed=true]'});return;
    }
    if (a==='originMode') {
      const campus=fromCampus(plan);
      const from=v==='room'? (campus==='E'?'E302':'A.201') : campus;
      plan=route(from,plan.room,plan.mode,plan.viaV);
      resetView();render({editor:true,focus:'#origin'});return;
    }
    if (a==='swapDirection') {
      const room=!!roomById(plan.origin);
      plan=route(room?plan.room:toCampus(plan),room?plan.origin:null,plan.mode);
      resetView();render({editor:true,focus:'#origin'});return;
    }
    if (a==='closeSetup') { $('.picker').open=false; $('.picker summary').focus(); return; }
    if (a==='pickBus' && current.rows.some(b=>b.id===v)) {
      busId=v; seat=''; render({focus:'[data-bus-card][aria-pressed=true]'});return;
    }
    if (a==='seat' && current.flex && seatLayout(current.bus).some(s=>s.id===v&&s.kind==='free')) {
      seat=v;
      showSeatChoice(app,seat);
      $('.primary b').textContent=seat; $('.primary').dataset.value=seat;
      return;
    }
    if (a==='chooseBike' && !current.flex) {
      bikeId=v;render({focus:'[data-action=chooseBike][aria-pressed=true]'});return;
    }
    if (a==='book' && current.flex) return commit(hold(plan,busId,seat,Date.now(),scenario()));
    if (a==='beginWalk' && !current.flex) {
      const destination=current.baySnapshots[toCampus(plan)];
      if(destination.dataStatus==='unknown'){say(errors.bayUnknown);return;}
      if(!destination.docks){say(errors.fullBay);return;}
      return commit(selectBike(plan,bikeId,Date.now(),bayScenario(fromCampus(plan))));
    }
    return;
  }
  if (a==='street') {streetView=!streetView;render({jump:true});return;}
  if (a==='viewFloor' && current.room && [0,current.room.floor].includes(Number(v))) {
    floor=Number(v);render({focus:'[data-action=viewFloor][aria-pressed=true]'});return;
  }
  if (a==='view' && ['2d','3d'].includes(v)) {
    scene=v;render({focus:'[data-scene-mode][aria-pressed=true]'});return;
  }
  if (a==='fault' && current.walk) return commit(reportFault(trip),errors.replacement);
  if (a==='camera' && current.walk) {
    const id=generation;
    const bus=$('#boardingBus')?.value;
    startScanner($('#scanner'),value=>{
      if (generation!==id || dirty()) return;
      commit(current.flex?board(trip,value,bus):unlock(trip,value,Date.now(),bayScenario(fromCampus(trip))));
    });
    return;
  }
  if (a==='sampleTicket' && current.walk && current.flex) return commit(board(trip,ticketQR(trip),$('#boardingBus').value));
  if (a==='scanTicket') return commit(board(trip,$('#ticketCode').value,$('#boardingBus').value));
  if (a==='scanRepeat') return commit(board(trip,ticketQR(trip),trip.vehicleId));
  if (a==='alight') return commit(alight(trip));
  if (a==='sampleVehicle' && current.walk && !current.flex) return commit(unlock(trip,current.bike.code,Date.now(),bayScenario(fromCampus(trip))));
  if (a==='unlock') return commit(unlock(trip,$('#vehicleCode').value,Date.now(),bayScenario(fromCampus(trip))));
  if (a==='return') return commit(dock(trip,bayId==='FULL'?parking[toCampus(trip)].id:$('#lot').value,bayId==='FULL'?'full':bayScenario(toCampus(trip))));
  if (a==='arriveDoor' && current.stage==='room') {
    const completed={...trip,status:'done'};
    if(!preview&&!finishLocalTrip(completed).ok){notice=errors.storage;render();return;}
    trip=completed; writeStore(); render({jump:true});
  }
}

app.addEventListener('click',event=>{
  const el=event.target.closest('[data-action]');
  if (el && !el.disabled) handle(el.dataset.action,el.dataset.value);
});
app.addEventListener('change',event=>{
  if (dirty()) return;
  const {id,value}=event.target;
  if(id==='incident-point') {incidentDraft.category=value;return;}
  if (id==='access') {access=value;render({focus:'#access'});return;}
  if (id==='lot') {bayId=value;notice='';render({focus:'#lot'});return;}
  if (trip || !['origin','room'].includes(id)) return;
  plan=route(id==='origin'?value:plan.origin,id==='room'?value:plan.room,plan.mode);
  resetView();render({editor:true,focus:'#'+id});
});
app.addEventListener('input',event=>{
  if(event.target.id==='incident-description') incidentDraft.description=event.target.value;
  if(event.target.id==='incident-location') incidentDraft.landmark=event.target.value;
});
app.addEventListener('toggle',e=>{if(e.target.matches('.entry-method')&&!e.target.open) stopScanner();},true);
app.addEventListener('keydown',e=>{
  if (e.key==='Escape') {
    if ($('.picker[open]')) handle('closeSetup');
    else if ($('.entry-method[open]')) $('.entry-method').open=false;
    else if ($('[data-help-bubble]:not([hidden])')) $('[data-help-close]').click();
  }
  if (e.key==='Enter' && ['vehicleCode','ticketCode'].includes(e.target.id)) {
    e.preventDefault(); handle(current.flex?'scanTicket':'unlock');
  }
});
document.addEventListener('click',e=>{if ($('.picker[open]') && !e.target.closest('.picker')) $('.picker').open=false;},true);
window.addEventListener('storage',event=>{if(event.key===STORE_KEY || event.key===null) dirty();});
window.addEventListener('pagehide',()=>stopScanner());
window.addEventListener('pageshow',()=>{if (!dirty()) tick();});
document.addEventListener('visibilitychange',()=>{ if (document.hidden) stopScanner(); else if(!dirty()) tick();});
resume();
render();
setInterval(tick,1000);
if (query.get('demo')==='1' && !trip && roomById(plan.origin)) {
  const id=generation;
  try {
    await load3d();
    const {openContinuous}=await import('./continuous.js?v=20261217-campus-link');
    if (generation===id) openContinuous({origin:roomById(plan.origin),destination:roomById(plan.room),mode:plan.mode});
  } catch {say(errors.scene);}
}

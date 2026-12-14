import { seatGrid } from './seat-cabin.js';
import { rooms, stations, vehicles, parking, roomById } from './data.js';
import { streetMap, indoorMap } from './map.js?v=20261214d';
import { scenePanel } from './journey.js';
import { makeQR } from './qr.js';
import { busses, DEMO_RIDER, fromCampus, toCampus, inventory, ticketQR } from './mobility.js';

const bikeSvg = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M5.5 17.5 9.5 10h5l2 4.5M9.5 10 8 7h2.5M14.5 10l1.5-3.5h2.5M12 17.5l-2.5-7.5"/><path d="M11 13.5h3"/></svg>`;
const busSvg = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 11h16M8 18v3m8-3v3M8 15h.01m8 0h.01M9 6h6"/></svg>`;

const option = (id, label, selected) =>
  `<option value="${id}" ${selected===id?'selected':''}>${label}</option>`;
const roomOptions = (list, selected) => list.map(x=>option(x.id,x.id+' · '+x.purpose,selected)).join('');
const btn = (a,label,v='',attrs='') =>
  `<button type="button" data-action="${a}" data-value="${v}" ${attrs}>${label}</button>`;
const eta = bus => bus.etaMin ? `<strong>~${bus.etaMin} <span>phút</span></strong>` : '<strong>Đang đón</strong>';
const choice = selected => `aria-pressed="${selected}"`;
const formatCode = s=>`<b data-no-translate>${s}</b>`;
const pill = label=>`<span class="pill">${label}</span>`;

function routePicker(plan) {
  const from = fromCampus(plan), flex=plan.mode==='flex', room=!!roomById(plan.origin);
  const stops = ['E','A'].map(id => option(id, (flex?stations:parking)[id].name, plan.origin)).join('');
  return `<details class="picker">
    <summary>Đổi hành trình</summary>
    <div class="editor">
      <div class="tabs">
        ${btn('originMode','Từ cửa phòng','room',choice(room))}
        ${btn('originMode',flex?'Từ trạm':'Từ bãi','stop',choice(!room))}
      </div>
      <label>Điểm đi<select id="origin">${room?roomOptions(rooms,plan.origin):stops}</select></label>
      <label>Phòng đến<select id="room">${roomOptions(rooms.filter(x=>x.campus!==from),plan.room)}</select></label>
      <div class="split">${btn('swapDirection','⇄ Đổi chiều')}${btn('closeSetup','Xong')}</div>
    </div>
  </details>`;
}

function flexOptions({rows,bus,seat}) {
  return `<div class="vehicles" role="group" aria-label="Chọn xe FLEX">
      ${rows.map(row=>btn('pickBus',`
        <span class="split"><b>${row.id}</b><span data-eta="${row.id}">${eta(row)}</span></span>
        <span>${row.isFull?'Hết chỗ':`<b>${row.freeSeats}/${row.capacity}</b> <span>chỗ trống</span>`}</span>`,
        row.id,`data-bus-card="${row.id}" ${choice(row.id===bus.id)}`)).join('')}
    </div>
    ${bus.isFull ? `<p class="hint">Chuyến này đã đầy. Chọn xe còn chỗ.</p>` : seatGrid(bus,seat)}`;
}

function bikeOptions({plan,bike}) {
  const origin = inventory(plan,fromCampus(plan)), destination = inventory(plan,toCampus(plan));
  return `<div class="bay-info">
      <span><b>${origin.bay.id}</b><br><strong>${origin.available.length}</strong> <span>xe sẵn sàng</span></span>
      <span aria-hidden="true">→</span>
      <span><b>${destination.bay.id}</b><br><strong>${destination.docks}</strong> <span>chỗ trả trống</span></span>
    </div>
    <div class="vehicles" role="group" aria-label="Chọn xe đạp điện">
    ${origin.available.map(x=>btn('chooseBike',`
      <span class="split"><strong>${x.id}</strong><span class="battery">${x.battery}%</span></span>
      <span>~${x.rangeKm} km</span>`,x.id,choice(x.id===bike.id))).join('')}
    </div>
    <p class="muted">Xe và bãi là dữ liệu mẫu. Chọn xe chưa mở khóa.</p>`;
}

function scanPanel(trip,bike,isFlex,manual) {
  const qr = isFlex ? ticketQR(trip) : bike.code;
  const code = isFlex ? trip.code : bike.code;
  const field = isFlex ? 'ticketCode':'vehicleCode';
  return `<div class="scan">
     <div class="pass">
       <div class="qr" aria-hidden="true">${makeQR(qr)}</div>
       <div>
          <small>${isFlex?'Vé mô phỏng':'Mã xe mẫu'} · ${DEMO_RIDER}</small>
          <h3>${trip.vehicleId}${isFlex?' · <span>Ghế</span> '+trip.seat:' · '+bike.battery+'%'}</h3>
          <code>${code}</code>
          ${isFlex ? '<div class="remaining"><span>Giữ thêm</span> <time data-left></time></div>':''}
       </div>
     </div>
     <details class="entry-method" ${manual?'open':''}>
       <summary>Quét bằng camera hoặc nhập mã</summary>
       ${isFlex?`<label>Xe đang đón<select id="boardingBus">${busses.map(b=>option(b,b,trip.vehicleId)).join('')}</select></label>`:''}
       <div id="scanner"></div>
       <label>${isFlex?'Mã vé':'Mã xe'}<input id="${field}" maxlength="64" autocomplete="off" spellcheck="false" autocapitalize="characters" placeholder="${code}"></label>
       <div class="split">${btn('camera','Mở camera')}${btn(isFlex?'scanTicket':'unlock','Dùng mã này')}</div>
     </details>
  </div>`;
}

function confirmation(trip,isFlex) {
  return `<div class="confirm">
    ${pill(isFlex?'Đã lên xe':'Đã mở khóa')} <b>${trip.vehicleId}</b>
    ${isFlex?`<b>· <span>Ghế</span> ${trip.seat}</b>`:''}
  </div>`;
}

function rideOptions({plan,trip,flex,bike,bayId,blocked}) {
  if (flex) return `${confirmation(trip,true)}
    <h2>${stations[toCampus(plan)].shortAddress}</h2>
    <p class="muted">Xác nhận khi đã xuống đúng trạm để mở đường vào phòng.</p>
    <details><summary>Vé đã xác nhận</summary>
      <code>${trip.code}</code> ${btn('scanRepeat','Quét lại vé mẫu')}
    </details>`;
  const dest=inventory(trip,toCampus(plan),blocked);
  return `${confirmation(trip,false)}
    <h2>${dest.bay.id} · ${dest.bay.shortAddress}</h2>
    <div class="split"><span><b>${dest.docks}</b> <span>chỗ trả trống</span></span><span><span>Pin lúc nhận</span> ${bike.battery}%</span></div>
    <label>Bãi đang trả
      <select id="lot">
        ${option(dest.bay.id,dest.bay.id+' · '+dest.bay.shortAddress,bayId)}
        ${option('OTHER','Ngoài bãi quy định',bayId)}
        ${option('FULL',dest.bay.id+' · Bãi đầy (thử)',bayId)}
      </select>
    </label>
    <p class="muted">Chỉ xác nhận sau khi đỗ xe đúng bãi. Không điều khiển khóa thật.</p>`;
}

function indoors({trip,walk,nav,room,scene,floor,access}) {
  const title = walk ? room.id+' → '+ (trip.mode==='flex'?stations[room.campus].name:parking[room.campus].id) : room.door;
  return `<section class="indoor-view">
    <div class="view-controls">
      <h2>${title}</h2>
      <div class="tabs" role="group" aria-label="Chế độ xem">
        ${btn('view','2D','2d',`data-scene-mode="2d" ${choice(scene==='2d')}`)}
        ${btn('view','3D','3d',`data-scene-mode="3d" ${choice(scene==='3d')}`)}
      </div>
    </div>
    ${scene==='3d' ? scenePanel('Mô hình 3D · '+room.id,'Đi thử',{preview:room.campus==='A'?'campus-a.jpg':'campus-e.jpg'}) :
       `<div class="indoormap">${indoorMap(room,access,false,{nav,viewFloor:floor,direction:walk?'from_room':'to_room',transportMode:trip.mode})}</div>
        <div class="floor-bar">
          ${[...new Set([room.floor,0])].sort((a,b)=>a-b).map(n=>btn('viewFloor',n===0?'Tầng trệt':room.floorLabel,n,choice(n===floor))).join('')}
          ${nav.liftAvailable ? `<label><span class="sr">Lối lên tầng</span><select id="access">${option('Thang máy','Thang máy',access)}${option('Cầu thang','Cầu thang bộ',access)}</select></label>`:''}
        </div>`}
    <details class="directions">
      <summary>Đường đi từng bước</summary>
      <ol>${nav.steps.map(x=>`<li>${x}</li>`).join('')}</ol>
      ${nav.fallbackReason?`<p class="muted">${nav.fallbackReason}</p>`:''}
      ${room.campus==='A' && trip.mode==='flex'?'<p class="muted">Cổng 59C có bậc. Lối 17 Phạm Ngọc Thạch có dốc; chưa xác minh toàn tuyến không bậc.</p>':''}
    </details>
  </section>`;
}

function street({plan,flex,stage,trip}) {
  const points = flex ? stations : parking;
  const riding = stage==='ride' && flex;
  return `<div class="map-card">
     ${riding ? `<div class="ride-map-title"><span class="ride-dot" aria-hidden="true"></span><strong>Xe của bạn trên tuyến</strong><b data-no-translate>${trip.vehicleId}</b></div>` : ''}
     ${streetMap({mode:plan.mode,riding:stage==='ride',stops:[points[fromCampus(plan)],points[toCampus(plan)]]})}
     <p class="map-note">${riding?'Cam: đã đi · Xanh: còn lại. Vị trí xe được mô phỏng.':flex?'Nét đứt là đoạn đi bộ. Vị trí cổng và trạm chỉ mang tính minh họa.':'Vùng nét cam là hành lang minh họa giữa hai bãi. Không phải chỉ dẫn đạp xe thực tế.'}</p>
  </div>`;
}

export function renderTripView(ctx) {
  const {plan,trip,stage,flex,walk,bus,bike,seat,manual,streetView,notice,scene} = ctx;
  const dest = roomById(plan.room);
  const start = roomById(plan.origin);
  const atDoor = stage==='room' || stage==='done';
  const steps = [flex?'Ra trạm':'Nhận xe','Di chuyển','Vào phòng'];
  const current = atDoor?3:stage==='ride'?2:1;
  const pickup = (flex ? stations : parking)[fromCampus(plan)];
  const routeTitle = (start?.id || pickup.id)+' → '+dest.id;
  const canSeeIndoor = !!((walk&&start) || atDoor);
  const inspectStreet = !canSeeIndoor || streetView;
  const alt = ctx.rows.find(x=>!x.isFull && x.id!==bus?.id);
  const full = flex && bus.isFull && !trip;
  const action = {
    plan: flex ? (full ? ['pickBus','Chọn xe khác',alt?.id] : ['book','Giữ chỗ',seat]) : ['beginWalk','Đi bộ tới bãi xe',bike?.id],
    walk: flex?['sampleTicket','Quét vé mẫu lên xe']:['sampleVehicle','Quét mã mẫu & mở khóa'],
    ride: flex?['alight','Xác nhận xuống xe']:['return','Xác nhận trả xe'],
    room: ['arriveDoor','Đã đến cửa phòng'],done:['newTrip','Tìm chuyến khác']
  }[stage];
  const [primary,label,detail] = action;
  const panel = stage==='plan' ? `<h2>${flex?'Chọn xe và ghế':'Chọn xe đạp điện'}</h2>${flex?flexOptions(ctx):bikeOptions(ctx)}` :
    stage==='walk' ? `<h2>${pickup.shortAddress}</h2>${scanPanel(trip,bike,flex,manual)}
      ${flex ? `<details><summary>Ghế của bạn</summary>${seatGrid(bus)}</details>`:''}` :
    stage==='ride' ? rideOptions(ctx) :
    `<span class="success-mark" aria-hidden="true">✓</span>
       ${pill(stage==='done'?'Đã đến nơi':flex?'Đã xuống xe':'Đã trả xe')}
       <h2>${dest.id} · ${dest.purpose}</h2>
       <p>${dest.floorLabel} · ${ctx.nav.coreLabel}</p>
       <p class="muted">${stage==='room'?ctx.nav.steps[0]:'Hành trình đã hoàn tất.'}</p>`;

  return `<header class="trip-nav">
    <a class="brand" href="./" target="_top"><span data-no-translate>UEH Mobility</span></a>
    <div class="trip-nav-links"><button type="button" data-help-toggle aria-expanded="false">Hướng dẫn</button></div>
  </header>
  <main class="trip-main" data-stage="${stage}" data-scene-view="${scene}">
    <div class="headline">
      <div>
        <div class="kicker"><span>Bản mô phỏng</span></div>
        <h1>${routeTitle}</h1>
      </div>
      ${!trip?routePicker(plan):pill(flex?'UEH FLEX':'Xe đạp điện')}
    </div>
    ${!trip?`<div class="tabs mode" role="group" aria-label="Chọn phương tiện">
       ${btn('mode',busSvg+'<span>UEH FLEX</span>','flex',choice(flex))}
       ${btn('mode',bikeSvg+'<span>Xe đạp điện</span>','ebike',choice(!flex))}
     </div>`:`<ol class="progress">${steps.map((label,i)=>
        `<li ${current===i+1?'aria-current="step"':''}><i>${current>i+1||stage==='done'?'✓':i+1}</i><span>${label}</span></li>`).join('')}</ol>`}
    <div class="trip-workspace">
      <section class="trip-map-pane">
        ${inspectStreet?street(ctx):indoors(ctx)}
        ${canSeeIndoor?btn('street',streetView?'Xem sơ đồ tầng':'Bản đồ phố','','class="map-alt"'):''}
      </section>
      <section class="trip-action-pane" aria-label="Thông tin chuyến">
        <div class="flow">
          ${panel}
          <p class="notice" role="status" ${notice?'':'hidden'}>${notice||''}</p>
          <aside class="journey-help" data-help-bubble hidden role="status"><p data-help-text></p><button type="button" data-help-close>Đóng</button></aside>
          ${btn(primary,`<span>${label}</span>${detail?formatCode(detail):''}<span aria-hidden="true">→</span>`,detail||'',
            `class="primary" ${full&&!alt?'disabled':''}`)}
          ${walk||(!flex&&stage==='ride')?`<div class="split low">
             ${walk?btn('cancel',flex?'Hủy giữ chỗ':'Hủy chọn xe'):''}
             ${!flex ? (trip.fault?'<span>Đã ghi nhận lỗi trên máy</span>':btn('fault','Báo lỗi xe (mẫu)')):''}
          </div>`:''}
        </div>
      </section>
    </div>
    <footer>
      <span>Vị trí, thời gian và số chỗ đều là mô phỏng. Không đặt xe thật.</span>
      ${!flex?`<details class="ops">
        <summary>Điều phối thử nghiệm</summary>
        ${['A','E'].map(c=>{
          const inv=inventory(trip||plan,c,ctx.blocked && c===dest.campus);
          return `<p><b>${inv.bay.id}</b> · ${inv.available.length} <span>xe sẵn sàng</span> · ${inv.docks} <span>chỗ trả trống</span> · ${inv.charging} <span>đang sạc</span></p>`;
        }).join('')}
        ${trip?.fault?`<p><b>${trip.fault}</b> · <span>Cần kiểm tra</span></p>`:''}
        <p>Ghi nhận trên thiết bị này, không gửi cho đơn vị vận hành.</p>
      </details>`:''}
    </footer>
  </main>`;
}
export { eta };

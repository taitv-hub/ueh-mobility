import { seatGrid } from './seat-cabin.js?v=20261217-campus-link';
import { rooms, stations, vehicles, parking, roomById } from './data.js';
import { streetMap, indoorMap } from './map.js?v=20261217-campus-link';
import { scenePanel } from './journey.js?v=20261217-campus-link';
import { makeQR } from './qr.js';
import { busses, DEMO_RIDER, fromCampus, toCampus, inventory, ticketQR } from './mobility.js';

const bikeSvg = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M5.5 17.5 9.5 10h5l2 4.5M9.5 10 8 7h2.5M14.5 10l1.5-3.5h2.5M12 17.5l-2.5-7.5"/><path d="M11 13.5h3"/></svg>`;
const busSvg = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 11h16M8 18v3m8-3v3M8 15h.01m8 0h.01M9 6h6"/></svg>`;

const safeQR = (code) => {
  try {
    return makeQR(code);
  } catch {
    return '';
  }
};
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

function bikeOptions({plan,bike,baySnapshots}) {
  const origin = baySnapshots?.[fromCampus(plan)]||inventory(plan,fromCampus(plan)), destination = baySnapshots?.[toCampus(plan)]||inventory(plan,toCampus(plan));
  return `<div class="bay-info">
      <span><b>${origin.bay.id}</b><br><strong>${origin.availableCount??'—'}</strong> <span>xe sẵn sàng</span></span>
      <span aria-hidden="true">→</span>
      <span><b>${destination.bay.id}</b><br><strong>${destination.docks??'—'}</strong> <span>chỗ trả trống</span></span>
    </div>
    <div class="vehicles" role="group" aria-label="Chọn xe đạp điện">
    ${origin.available.map(x=>btn('chooseBike',`
      <span class="split"><strong>${x.id}</strong><span class="battery">${x.battery}%</span></span>
      <span>Pin</span>`,x.id,choice(x.id===bike?.id))).join('')}
    </div>
    <p class="muted">${origin.state==='unknown'?'Chưa có dữ liệu bãi đi.':origin.state==='empty'?'Bãi đi hết xe sẵn sàng.':'Chọn xe sẵn sàng tại bãi để nhận xe.'}</p>
    ${destination.state==='unknown'?'<p role="status">Chưa có dữ liệu bãi trả.</p>':destination.docks===0?'<p role="status">Bãi trả đang đầy. Chờ có chỗ trước khi nhận xe.</p>':''}
    ${bayDetails(origin)}${bayDetails(destination)}`;
}

function bayDetails(snapshot) {
  const c=snapshot.designCapacity;
  return `<p class="bay-capacity"><b>${snapshot.id}</b> · <span>${c.confirmed?'Thiết kế 15 ô':'Dự kiến 25–30 xe; chưa xác nhận mặt bằng'}</span>${snapshot.dataStatus==='unknown'?'<br><small>Chưa có dữ liệu</small>':''}${snapshot.campus==='A'?'<br><small>Bãi ngoài trường tại khuôn viên 3 Công trường Quốc Tế. Cổng và vị trí đỗ đề xuất, cần xác nhận.</small>':''}</p>`;
}

function scanPanel(trip,bike,isFlex,manual) {
  const qr = isFlex ? ticketQR(trip) : bike.code;
  const code = isFlex ? trip.code : bike.code;
  const field = isFlex ? 'ticketCode':'vehicleCode';
  return `<div class="scan">
     <div class="pass">
       <div class="qr" aria-hidden="true">${safeQR(qr)}</div>
       <div>
          <small>${isFlex?'Vé chuyến đi':'Mã xe đạp điện'} · ${DEMO_RIDER}</small>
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

function incidentPanel({trip,bike,plan,dest,incidentLocationStatus='idle',incidentError=''}) {
  const locMsg = {
    requesting: 'Đang xác định vị trí…',
    denied: 'Không lấy được GPS. Hãy nhập mốc gần nhất.',
    ready: 'Đã điền vị trí hiện tại.',
  }[incidentLocationStatus] || '';
  return `<section class="incident-panel" aria-label="Báo sự cố xe">
    <div class="incident-head">
      <strong>Báo sự cố · <span data-no-translate>${trip.vehicleId}</span></strong>
      <small>${bike?.code || ''} · ${fromCampus(plan)} → ${dest.bay.id}</small>
    </div>
    <label for="incident-point">Loại sự cố
      <select id="incident-point">
        <option value="Lốp / bánh xe">Lốp / bánh xe</option>
        <option value="Phanh / tay lái">Phanh / tay lái</option>
        <option value="Pin / động cơ">Pin / động cơ</option>
        <option value="Khóa / bãi trả">Khóa / bãi trả</option>
        <option value="Khác">Khác</option>
      </select>
    </label>
    <label for="incident-description">Mô tả sự cố
      <textarea id="incident-description" rows="3" required placeholder="Mô tả tình trạng xe (ví dụ: xẹp lốp, phanh lỏng, báo lỗi khóa)"></textarea>
    </label>
    <label for="incident-location">Vị trí hoặc mốc gần nhất
      <input id="incident-location" type="text" placeholder="Ví dụ: góc Nguyễn Đình Chiểu – Phạm Ngọc Thạch">
    </label>
    <div class="incident-gps-row">
      ${btn('incidentGPS','Lấy vị trí hiện tại','','class="incident-gps-btn"')}
      ${locMsg?`<span class="incident-gps-status" role="status">${locMsg}</span>`:''}
    </div>
    ${incidentError?`<p class="incident-error" role="alert">${incidentError}</p>`:''}
    <div class="incident-actions">
      ${btn('incidentSave','Lưu báo cáo','','class="incident-save-btn"')}
      ${btn('incidentClose','Đóng','','class="incident-close-btn"')}
    </div>
  </section>`;
}

function rideOptions(ctx) {
  const {plan,trip,flex,bike,bayId,blocked,incidentOpen=false,incident=null,incidentLocationStatus='idle',incidentError=''}=ctx;
  if (flex) return `${confirmation(trip,true)}
    <h2>${stations[toCampus(plan)].shortAddress}</h2>
    <p class="muted">Xác nhận khi đã xuống đúng trạm để mở đường vào phòng.</p>
    <details><summary>Vé đã xác nhận</summary>
      <code>${trip.code}</code> ${btn('scanRepeat','Kiểm tra lại mã vé')}
    </details>`;
  const dest=ctx.baySnapshots?.[toCampus(plan)]||inventory(trip,toCampus(plan),blocked);
  const savedLocal=Boolean(incident || trip?.fault===trip?.vehicleId);
  return `${confirmation(trip,false)}
    <h2>${dest.bay.id} · ${dest.bay.shortAddress}</h2>
    <div class="split"><span><b>${dest.docks??'—'}</b> <span>chỗ trả trống</span></span><span><span>Pin lúc nhận</span> ${bike.battery}%</span></div>
    ${incidentOpen?incidentPanel({trip,bike,plan,dest,incidentLocationStatus,incidentError}):''}
    ${!incidentOpen && savedLocal?`<p class="incident-saved" role="status">Đã lưu báo cáo trên thiết bị, chưa gửi đến bộ phận hỗ trợ.</p>`:''}
    <label>Bãi đang trả
      <select id="lot">
        ${option(dest.bay.id,dest.bay.id+' · '+dest.bay.shortAddress,bayId)}
        ${option('OTHER','Ngoài bãi quy định',bayId)}
        ${option('FULL',dest.bay.id+' · Bãi đầy',bayId)}
      </select>
    </label>
    <p class="muted">Chỉ xác nhận khi xe đã ở đúng bãi.</p>${bayDetails(dest)}`;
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
  const legend = riding ? 'Cam: đã đi · Xanh: còn lại.' : flex ? 'Đường nét liền: tuyến xe · Đường nét đứt: đi bộ.' : '';
  return `<div class="map-card">
     ${riding ? `<div class="ride-map-title"><span class="ride-dot" aria-hidden="true"></span><strong>Xe của bạn trên tuyến</strong><b data-no-translate>${trip.vehicleId}</b></div>` : ''}
     ${streetMap({mode:plan.mode,riding:stage==='ride',stops:[points[fromCampus(plan)],points[toCampus(plan)]]})}
     ${legend?`<p class="map-note">${legend}</p>`:''}
  </div>`;
}

export function renderTripView(ctx) {
  const {plan,trip,stage,flex,walk,bus,bike,seat,manual,streetView,notice,scene,serviceNotice='',incidentOpen=false} = ctx;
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
    walk: flex?['sampleTicket','Xác nhận lên xe']:['sampleVehicle','Mở khóa xe'],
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
    <a class="brand" href="./" target="_top"><span data-no-translate>Campus Link</span></a>
    <div class="trip-nav-links"><button type="button" data-help-toggle aria-expanded="false">Hướng dẫn</button></div>
  </header>
  <main class="trip-main" data-stage="${stage}" data-scene-view="${scene}">
    <div class="headline">
      <div>
        <h1>${routeTitle}</h1>
      </div>
      ${!trip?routePicker(plan):pill(flex?'UEH FLEX':'Xe đạp điện')}
    </div>
    ${!trip?`<div class="tabs mode" role="group" aria-label="Chọn phương tiện">
       ${btn('mode',busSvg+'<span>UEH FLEX</span>','flex',choice(flex))}
       ${btn('mode',bikeSvg+'<span>Xe đạp điện</span>','ebike',choice(!flex))}
     </div>`:`<ol class="progress">${steps.map((stepLabel,i)=>
        `<li ${current===i+1?'aria-current="step"':''}><i>${current>i+1||stage==='done'?'✓':i+1}</i><span>${stepLabel}</span></li>`).join('')}</ol>`}
    <div class="trip-workspace">
      <section class="trip-map-pane">
        ${inspectStreet?street(ctx):indoors(ctx)}
        ${canSeeIndoor?btn('street',streetView?'Xem sơ đồ tầng':'Bản đồ phố','','class="map-alt"'):''}
      </section>
      <section class="trip-action-pane" aria-label="Thông tin chuyến">
        <div class="flow">
          ${panel}
          <p class="notice" role="status" ${notice?'':'hidden'}>${notice||''}</p>
          ${stage==='plan' && serviceNotice ? `<p class="service-notice">${serviceNotice}</p>` : ''}
          <aside class="journey-help" data-help-bubble hidden role="status"><p data-help-text></p><button type="button" data-help-close>Đóng</button></aside>
          ${btn(primary,`<span>${label}</span>${detail?formatCode(detail):''}<span aria-hidden="true">→</span>`,detail||'',
            `class="primary" ${full&&!alt||!flex&&stage==='plan'&&(!bike||ctx.baySnapshots?.[toCampus(plan)]?.docks===0||ctx.baySnapshots?.[toCampus(plan)]?.dataStatus==='unknown')?'disabled':''}`)}
          ${walk||(!flex&&stage==='ride')?`<div class="split low">
             ${walk?btn('cancel',flex?'Hủy giữ chỗ':'Hủy chọn xe'):''}
             ${!flex && walk ? (trip?.fault?`<span>Đã lưu báo cáo trên thiết bị</span>`:btn('fault','Báo hỏng và đổi xe')) : ''}
             ${!flex && stage==='ride' && !incidentOpen ? btn('incidentOpen','Báo lỗi') : ''}
          </div>`:''}
        </div>
      </section>
    </div>
    <footer>
      ${!flex?`<details class="ops">
        <summary>Tình trạng bãi xe</summary>
        ${['A','E'].map(c=>{
          const inv=ctx.baySnapshots?.[c]||inventory(trip||plan,c,ctx.blocked && c===dest.campus);
          return `<p><b>${inv.bay.id}</b> · ${inv.availableCount??'—'} <span>xe sẵn sàng</span> · ${inv.docks??'—'} <span>chỗ trả trống</span> · ${inv.charging??'—'} <span>đang sạc</span></p>`;
        }).join('')}
        ${trip?.fault?`<p><b>${trip.fault}</b> · <span>Cần kiểm tra</span></p>`:''}
      </details>`:''}
    </footer>
  </main>`;
}
export { eta };

// Presentation owned by Antigravity. Pure HTML string only: no state mutations, booking effects, or event bindings.
import { rooms, stations, vehicles, parking } from './data.js';
import { streetMap, indoorMap } from './map.js';
import { scenePanel } from './journey.js';
import { makeQR } from './qr.js';
import { planCampusRoute } from './campus-nav.js';

const bikeSvg = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M5.5 17.5 9.5 10h5l2 4.5M9.5 10 8 7h2.5M14.5 10l1.5-3.5h2.5M12 17.5l-2.5-7.5"/><path d="M11 13.5h3"/></svg>`;
const busSvg = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 11h16M8 18v3m8-3v3M8 15h.01m8 0h.01M9 6h6"/></svg>`;

const options = (items, value) =>
  items.map(([v, l]) => `<option value="${v}" ${String(v) === String(value) ? 'selected' : ''}>${l}</option>`).join('');

function safeQR(code) {
  try {
    return makeQR(code);
  } catch {
    return '';
  }
}

function renderPrimaryAction(pa) {
  if (!pa || !pa.action) return '';
  const valAttr = pa.value !== undefined && pa.value !== null && pa.value !== '' ? ` data-value="${pa.value}"` : '';
  return `<button type="button" class="primary" data-action="${pa.action}"${valAttr} ${pa.disabled ? 'disabled' : ''}><span>${pa.label}</span><span aria-hidden="true">→</span></button>`;
}

function renderSceneModeToggle(sceneMode) {
  return `
    <div class="scene-mode-switch" role="group" aria-label="Chế độ bản đồ trong nhà" ${sceneMode ? '' : 'hidden'}>
      <button type="button" data-scene-mode="2d" aria-pressed="${sceneMode !== '3d'}" class="${sceneMode !== '3d' ? 'is-on' : ''}">Mặt bằng 2D</button>
      <button type="button" data-scene-mode="3d" aria-pressed="${sceneMode === '3d'}" class="${sceneMode === '3d' ? 'is-on' : ''}">Mô hình 3D</button>
    </div>`;
}

export function renderTripView(context) {
  const {
    state,
    r,
    sRoom,
    originCampus,
    lot,
    originLot,
    station,
    hasRoomOrigin,
    plan,
    suitable,
    fleetSnap,
    suggestedBus,
    destNav,
    activeViewFloor,
    walkingToPickup,
    route,
    isFlex,
    endStation,
    canChange,
    rider,
  } = context;

  const activeRider = typeof rider === 'function' ? rider() : null;
  const derivedStage = (() => {
    if (state.indoor || state.journeyLeg === 3) return 'room';
    if (walkingToPickup || state.journeyLeg === 1) return 'walk';
    if (isFlex) {
      if (!state.ticket) return 'plan';
      if (activeRider?.status === 'held') return 'walk';
      if (activeRider?.status === 'boarded') return 'ride';
      if (activeRider?.status === 'alighted') return 'ride';
      return 'plan';
    }
    if (state.stage === 'plan') return 'plan';
    if (state.stage === 'riding') return 'ride';
    if (state.stage === 'returned') return 'ride';
    return 'plan';
  })();

  const currentStage = context.currentStage || derivedStage;
  const isWalking = context.isWalking ?? (currentStage === 'walk');
  const isRiding = context.isRiding ?? (currentStage === 'ride');
  const stageNumber =
    context.stageNumber ||
    (currentStage === 'room' || currentStage === 'done' ? 3 : currentStage === 'ride' || isRiding ? 2 : 1);
  const sceneMode = context.sceneMode || state.sceneMode || '';

  const walkPlan =
    context.walkingNav ||
    (sRoom
      ? planCampusRoute({
          roomId: sRoom,
          direction: 'from_room',
          transportMode: state.mode,
          accessPreference: sRoom.campus === 'E' && sRoom.floor === 3 ? 'stairs' : 'auto',
        })
      : null);

  const bike = vehicles.find((v) => v.campus === originCampus) || vehicles[0];
  const pickupLabel = isFlex ? `${station.name} · ${station.shortAddress}` : `${originLot.name} · ${originLot.shortAddress}`;
  const dropoffLabel = isFlex ? `${endStation.name} · ${endStation.shortAddress}` : `${lot.name} · ${lot.shortAddress}`;

  const stageItems = [
    { num: 1, title: isFlex ? 'Ra điểm đón' : 'Nhận xe', detail: isFlex ? station.name : originLot.id },
    { num: 2, title: 'Tuyến phố', detail: isFlex ? `${station.id} → ${endStation.id}` : `${originLot.id} → ${lot.id}` },
    { num: 3, title: 'Vào phòng', detail: r.id },
  ];

  const nextStepSummary = (() => {
    if (currentStage === 'plan') {
      return isFlex
        ? `Tiếp tục: Đi tới ${station.name} · Xác nhận vé lên xe`
        : `Tiếp tục: Đi theo lộ trình tới bãi ${lot.id}`;
    }
    if (currentStage === 'walk') {
      return isFlex
        ? `Tiếp tục: Đón tại ${station.shortAddress} → ${endStation.name}`
        : `Tiếp tục: Mở khóa nhanh ${bike.id} tại ${originLot.id}`;
    }
    if (currentStage === 'ride') {
      if ((isFlex && activeRider?.status === 'alighted') || (!isFlex && state.stage === 'returned')) {
        return `Tiếp tục: Xem đường lên ${r.door}`;
      }
      return isFlex
        ? `Tiếp tục: Xác nhận xuống xe tại ${endStation.name} → ${r.id}`
        : `Tiếp tục: Xác nhận trả xe đạp điện tại ${lot.id} → ${r.id}`;
    }
    return `Đích: ${r.door} · ${r.floorLabel} Cơ sở ${r.campus}`;
  })();

  function resolveFallbackPrimary() {
    if (context.primaryAction) return context.primaryAction;
    if (currentStage === 'room' || currentStage === 'done') return null;
    if (isFlex) {
      if (!suitable) return null;
      if (!state.ticket) {
        return {
          action: 'book',
          label: 'Giữ 1 chỗ',
          disabled: !suggestedBus || suggestedBus.isFull,
        };
      }
      if (activeRider?.status === 'held') {
        return { action: 'sampleTicket', label: 'Xác nhận vé lên xe' };
      }
      if (activeRider?.status === 'boarded') {
        return { action: 'alight', label: 'Xác nhận xuống xe' };
      }
      if (activeRider?.status === 'alighted') {
        return { action: 'arrive', label: `Vào tòa tới ${r.id}` };
      }
      return null;
    }
    if (state.stage === 'plan') {
      return { action: 'sampleVehicle', value: bike.code, label: `Mở khóa nhanh ${bike.id}` };
    }
    if (state.stage === 'riding') {
      return { action: 'return', label: 'Xác nhận trả xe đạp điện' };
    }
    return { action: 'arrive', label: `Vào tòa tới ${r.id}` };
  }

  const resolvedPrimary = resolveFallbackPrimary();

  function renderDepartureWalkCard() {
    if (!sRoom || !walkPlan) return '';
    return `
      <div class="departure-guidance">
        <div class="departure-guidance-head">
          <span class="eyebrow">TỪ CỬA PHÒNG RA ĐIỂM ĐÓN</span>
          ${!walkingToPickup ? `<button type="button" class="text-button compact-link" data-action="leg" data-value="1">Mô hình 3D →</button>` : `<button type="button" class="text-button compact-link" data-action="leg" data-value="2">← Bản đồ phố</button>`}
        </div>
        ${walkPlan.fallbackReason ? `<p class="core-rule-note">${walkPlan.fallbackReason}</p>` : ''}
        <ol class="compact-steps">${walkPlan.steps.map((s) => `<li>${s}</li>`).join('')}</ol>
      </div>`;
  }

  function flexActionCard() {
    if (!suitable) {
      return `<span class="eyebrow">UEH FLEX</span><h2>Chưa hỗ trợ chặng này</h2><p>Hãy chọn hành trình giữa Cơ sở A, V và E.</p>`;
    }
    const title = !state.ticket
      ? state.busManuallySelected
        ? 'Chuyến đã chọn'
        : 'Chuyến đề xuất'
      : activeRider?.status === 'held'
        ? 'Đã giữ 1 chỗ · Chờ lên xe'
        : activeRider?.status === 'boarded'
          ? `Đang di chuyển · ${state.activeTicket?.vehicleId || 'FLEX-01'}`
          : 'Hoàn tất';

    return `
      <div class="flow-head-row">
        <span class="eyebrow">UEH FLEX</span>
        <span class="stage-step-pill">${stageNumber}/3</span>
      </div>
      <h2>${title}</h2>
      ${
        !state.ticket && suggestedBus
          ? `<div class="trip-recommend">
               <div class="trip-recommend-top">
                 <strong data-suggestion-bus>${suggestedBus.id}</strong>
                 <span data-suggestion-eta>${suggestedBus.etaText}</span>
               </div>
               <p><span>Điểm đón</span><b>${station.shortAddress}</b></p>
               <p><span>Điểm đến</span><b>${endStation.shortAddress} → ${r.id}</b></p>
               <p><span>Chỗ còn</span><b data-suggestion-count>${suggestedBus.freeSeats}/${suggestedBus.capacity}</b></p>
             </div>`
          : ''
      }
      ${
        state.ticket
          ? `<div class="ticket">
               <div class="ticket-art">FLEX<small>${state.activeTicket?.vehicleId || 'FLEX-01'}</small></div>
               <div>
                 <b>${plan.stops.join(' → ')} · ${state.activeTicket?.etaText || 'Chuyến tới'}</b>
                 <p>Đón: ${station.shortAddress} · Trả: ${endStation.shortAddress}</p>
                 <p>Mã vé: <b>${state.ticket}</b></p>
               </div>
             </div>`
          : ''
      }
      ${(state.ticket && activeRider?.status === 'held') || isWalking ? renderDepartureWalkCard() : ''}
      <p class="next-step-hint">${nextStepSummary}</p>
      ${renderPrimaryAction(resolvedPrimary)}
      ${
        !state.ticket
          ? `<details class="trip-more trip-fleet-more" ${state.fleetOpen ? 'open' : ''}>
               <summary>Xem xe khác</summary>
               <div class="fleet-cards" role="group" aria-label="2 xe FLEX đang vận hành mô phỏng">
                 ${fleetSnap.vehicles
                   .map(
                     (v) => `
                   <button type="button" data-bus-card="${v.id}" class="fleet-card ${state.selectedBusId === v.id ? 'is-selected' : ''} ${v.isFull ? 'is-full' : ''}" data-action="pickBus" data-value="${v.id}" aria-pressed="${state.selectedBusId === v.id}">
                     <div class="fleet-card-top"><strong>${v.id}</strong><span class="fleet-state ${v.status}" data-bus-status>${v.statusLabel}</span></div>
                     <div class="fleet-card-mid"><span data-bus-eta>${v.etaText}</span></div>
                     <div class="fleet-card-Seat"><b data-bus-free>${v.isFull ? `Hết chỗ (${v.pickupStationShort})` : `Lượt đón ${v.pickupStationShort}: còn ${v.freeSeats}/${v.capacity} chỗ`}</b></div>
                   </button>`
                   )
                   .join('')}
               </div>
             </details>`
          : ''
      }
      ${
        state.ticket && activeRider?.status === 'held'
          ? `<details class="trip-more">
               <summary>Mã vé · Mã QR mô phỏng</summary>
               <div class="qr-example">
                 <div class="qr-code">${safeQR(state.ticket)}</div>
                 <div><b>${state.ticket}</b><p>Mã QR mô phỏng</p></div>
               </div>
               <button type="button" class="secondary" data-action="cameraTicket">QR Camera</button>
               <div id="scanner"></div>
               <p id="scan-result" class="micro" role="status"></p>
               <label>Mã vé<input id="ticketCode" placeholder="${state.ticket}"></label>
               <button type="button" class="secondary" data-action="scanTicket">Xác nhận vé lên xe</button>
             </details>`
          : state.ticket
            ? `<input type="hidden" id="ticketCode" value="${state.ticket}">`
            : ''
      }
      ${
        state.ticket && activeRider?.status === 'boarded'
          ? `<details class="trip-more">
               <summary>Vé đã xác nhận</summary>
               <label>Mã vé<input id="ticketCodeRepeat" value="${state.ticket}"></label>
               <button type="button" class="secondary" data-action="scanRepeat">Xác nhận vé lên xe</button>
             </details>`
          : ''
      }`;
  }

  function ebikeActionCard() {
    const title =
      state.stage === 'plan'
        ? `Nhận xe đạp điện tại ${originLot.id}`
        : state.stage === 'riding'
          ? `Đang đạp xe tới ${lot.id}`
          : `Đã trả xe tại ${lot.id}`;

    return `
      <div class="flow-head-row">
        <span class="eyebrow">XE ĐẠP ĐIỆN UEH</span>
        <span class="stage-step-pill">${stageNumber}/3</span>
      </div>
      <h2>${title}</h2>
      <div class="trip-recommend">
        <div class="trip-recommend-top">
          <strong>${state.ride?.vehicle?.id || bike.id}</strong>
          <span>Pin ${bike.battery}% · ~${bike.rangeKm} km</span>
        </div>
        <p><span>Nhận xe</span><b>${originLot.id} · ${originLot.shortAddress}</b></p>
        <p><span>Trả xe</span><b>${lot.id} · ${lot.shortAddress} → ${r.id}</b></p>
      </div>
      ${state.stage === 'plan' && hasRoomOrigin && isWalking ? renderDepartureWalkCard() : ''}
      ${
        state.stage === 'riding'
          ? `<label>CHỌN BÃI TRẢ XE ĐẠP ĐIỆN
               <select id="lot">
                 ${options(
                   [
                     [lot.id, `${lot.id} · ${lot.name} (được phép)`],
                     ['OTHER', 'Bãi tự phát ngoài cổng (không được phép)'],
                   ],
                   lot.id
                 )}
               </select>
             </label>`
          : ''
      }
      <p class="next-step-hint">${nextStepSummary}</p>
      ${renderPrimaryAction(resolvedPrimary)}
      ${
        state.stage === 'plan'
          ? `<details class="trip-more">
               <summary>Quét QR hoặc nhập mã xe đạp điện</summary>
               <div class="qr-example">
                 <div class="qr-code">${safeQR(bike.code)}</div>
                 <div><b>${bike.id} · ${bike.code}</b><p>Mã QR mô phỏng</p></div>
               </div>
               <button type="button" class="secondary" data-action="cameraVehicle">Quét QR xe bằng camera</button>
               <div id="scanner"></div>
               <p id="scan-result" class="micro" role="status"></p>
               <label>MÃ QR XE ĐẠP ĐIỆN<input id="vehicleCode" placeholder="${bike.code}"></label>
               <button type="button" class="secondary" data-action="unlock">Xác nhận mã &amp; mở khóa</button>
             </details>`
          : ''
      }`;
  }

  function indoorDirectionsCard() {
    const accessOptions = destNav.liftAvailable
      ? [
          ['Thang máy', 'Thang máy'],
          ['Cầu thang', 'Cầu thang bộ'],
        ]
      : [['Cầu thang', `Cầu thang bộ (${destNav.coreLabel})`]];

    return `
      <div class="card directions" tabindex="-1">
        <div class="flow-head-row">
          <span class="eyebrow">CHẶNG 3 · VÀO TÒA NHÀ ĐẾN TẬN CỬA PHÒNG</span>
          <span class="stage-step-pill">3/3</span>
        </div>
        <h2>${destNav.gateLabel} → ${r.door}</h2>
        <p class="dest-purpose-tag"><b>${r.purpose}</b> · ${r.floorLabel} (+${r.elevation.toFixed(2)} m)</p>
        ${destNav.fallbackReason ? `<p class="core-rule-note">${destNav.fallbackReason}</p>` : ''}
        <label>LỐI LÊN TẦNG
          <select id="access">${options(accessOptions, state.access)}</select>
        </label>
        ${scenePanel(`Mô hình 3D Cơ sở ${r.campus} · ${r.door}`, 'Đi thử vào phòng', {
          preview: r.campus === 'A' ? 'campus-a.jpg' : 'campus-e.jpg',
        })}
        <ol>${destNav.steps.map((s) => `<li>${s}</li>`).join('')}</ol>
        ${renderPrimaryAction(resolvedPrimary)}
        <p class="micro">${destNav.provenanceNote}</p>
      </div>`;
  }

  function renderDepartureVisualPane() {
    return `
      <section class="card reverse-journey">
        <div class="map-top trip-map-top">
          <div>
            <span class="eyebrow">CHẶNG 1 · RA ĐIỂM ĐÓN</span>
            <h2>${sRoom.door} → ${isFlex ? station.name : originLot.name}</h2>
          </div>
          <button type="button" class="text-button" data-action="leg" data-value="2">Bản đồ phố</button>
        </div>
        ${scenePanel(`Mô hình 3D Cơ sở ${sRoom.campus} · ${sRoom.door}`, 'Đi thử từ phòng', {
          preview: sRoom.campus === 'A' ? 'campus-a.jpg' : 'campus-e.jpg',
        })}
        ${walkPlan ? `<p class="micro">${walkPlan.provenanceNote}</p>` : ''}
      </section>`;
  }

  return `
    <header class="trip-nav">
      <div class="trip-brand-group">
        <a class="brand" href="./" aria-label="Về trang chủ UEH Mobility"><span data-no-translate>UEH Mobility</span></a>
        <span class="sim-badge">Bản mô phỏng</span>
      </div>
      <div class="trip-nav-links">
        <button type="button" class="text-button help-toggle" data-help-toggle aria-expanded="false">Hướng dẫn</button>
        <a class="trip-guide" href="./phone.html">Khung điện thoại</a>
      </div>
    </header>
    <main class="trip-main" data-stage="${currentStage}" data-stage-number="${stageNumber}" ${sceneMode ? `data-scene-view="${sceneMode}"` : ''}>
      <aside class="journey-help" data-help-bubble hidden role="status"><p data-help-text></p><button type="button" data-help-close>Đóng</button></aside>
      <section class="trip-topbar" aria-labelledby="trip-title">
        <div class="trip-route-head">
          <div class="trip-route-meta">
            <span class="eyebrow">${isFlex ? 'UEH FLEX' : 'XE ĐẠP ĐIỆN'}</span>
            <span class="trip-meta-sep" aria-hidden="true">·</span>
            <span class="trip-dest-meta">${r.purpose} (${r.floorLabel} Cơ sở ${r.campus})</span>
          </div>
          <h1 id="trip-title">${route}</h1>
        </div>
        <details class="trip-setup" ${state.setupOpen ? 'open' : ''}>
          <summary>Đổi hành trình</summary>
          <div class="trip-setup-panel card journey">
            <div class="setup-mode-block">
              <span class="setup-block-label">Chọn phương tiện</span>
              <div class="trip-modes" role="group" aria-label="Chọn phương tiện">
                <button type="button" data-action="mode" data-value="flex" aria-pressed="${isFlex}" ${!canChange ? 'disabled' : ''}>
                  ${busSvg}<span>UEH FLEX</span>
                </button>
                <button type="button" data-action="mode" data-value="ebike" aria-pressed="${!isFlex}" ${!canChange || originCampus === 'V' ? 'disabled' : ''}>
                  ${bikeSvg}<span>Xe đạp điện</span>
                </button>
              </div>
            </div>
            <div class="toggle" role="group" aria-label="Cách chọn điểm đi">
              <button type="button" data-action="originMode" data-value="room" class="${state.originMode === 'room' ? 'active' : ''}">Từ cửa phòng</button>
              <button type="button" data-action="originMode" data-value="manual" class="${state.originMode === 'manual' ? 'active' : ''}">${isFlex ? 'Từ điểm đón FLEX' : 'Từ bãi xe đạp điện'}</button>
              <button type="button" data-action="swapDirection">⇄ Đổi chiều</button>
            </div>
            <label>ĐIỂM XUẤT PHÁT
              <select id="origin">
                ${options(
                  state.originMode === 'room'
                    ? rooms.map((x) => [x.id, `${x.id} · ${x.purpose} (${x.floorLabel} Cơ sở ${x.campus})`])
                    : (isFlex ? ['E', 'A', 'V'] : ['E', 'A']).map((campus) => {
                        const point = isFlex ? stations[campus] : parking[campus];
                        return [campus, `${point.name} · ${point.shortAddress}`];
                      }),
                  state.origin
                )}
              </select>
            </label>
            <label>PHÒNG ĐẾN
              <select id="room">
                ${options(
                  rooms
                    .filter((x) => x.campus !== originCampus)
                    .map((x) => [x.id, `${x.id} · ${x.purpose} · ${x.floorLabel} Cơ sở ${x.campus}`]),
                  state.room
                )}
              </select>
            </label>
            ${isFlex && originCampus === 'A' && r.campus === 'E' ? `<label class="check"><input id="via" type="checkbox" ${state.viaV ? 'checked' : ''}> Ghé qua Trạm V (115 Trần Quốc Thảo) trên chiều A → E</label>` : ''}
            ${!canChange ? '<p class="micro">Đổi hành trình sẽ đặt lại vé hoặc lượt xe hiện tại.</p>' : ''}
            <button class="secondary" type="button" data-action="closeSetup">Xong</button>
          </div>
        </details>
      </section>

      <ol class="stage-rail" aria-label="Ba chặng hành trình">
        ${stageItems
          .map(
            (st) => `
          <li class="${st.num < stageNumber ? 'is-done' : st.num === stageNumber ? 'is-current' : ''}" ${st.num === stageNumber ? 'aria-current="step"' : ''}>
            <span class="stage-num">0${st.num}</span>
            <div><strong>${st.title}</strong><small>${st.detail}</small></div>
          </li>`
          )
          .join('')}
      </ol>

      <p class="trip-notice" role="status" ${state.notice ? '' : 'hidden'}>${state.notice}</p>

      <div class="trip-workspace ${state.indoor ? 'is-room-stage' : ''}">
        <section class="trip-map-pane">
          ${isRiding || isWalking || state.indoor ? renderSceneModeToggle(sceneMode) : ''}
          ${
            walkingToPickup && sRoom
              ? renderDepartureVisualPane()
              : `<div class="map-card">
                  ${
                    state.indoor
                      ? `<div class="map-top trip-map-top">
                           <div><span class="eyebrow">CHẶNG CUỐI</span><h2>Vào phòng ${r.id}</h2></div>
                           <button class="text-button" type="button" data-action="map" data-value="out">Bản đồ phố</button>
                         </div>
                         <div class="floor-switch-bar" role="group" aria-label="Xem mặt bằng theo tầng">
                           <span>Xem mặt bằng:</span>
                           <button type="button" data-action="viewFloor" data-value="0" class="${activeViewFloor === 0 ? 'is-on' : ''}">Tầng trệt</button>
                           ${r.floor !== 0 ? `<button type="button" data-action="viewFloor" data-value="${r.floor}" class="${activeViewFloor === r.floor ? 'is-on' : ''}">${r.floorLabel} (${r.id})</button>` : ''}
                         </div>
                         <div class="map is-indoor-map">${indoorMap(r, state.access, state.threeD, {
                           nav: destNav,
                           viewFloor: activeViewFloor,
                           direction: 'to_room',
                           transportMode: state.mode,
                         })}</div>`
                      : `<div class="map is-street-map">
                           ${streetMap({ mode: state.mode, stops: isFlex ? [station, endStation] : [originLot, lot] })}
                           ${isRiding ? `<section class="trip-road-scene">${scenePanel(isFlex ? 'Xe FLEX chạy trên tuyến phố 3D' : 'Xe đạp điện chạy trên tuyến phố 3D', 'Chạy thử', {preview:'street.jpg'})}</section>` : ''}
                         </div>`
                  }
                </div>`
          }
        </section>
        <aside class="trip-action-pane">
          ${
            state.indoor
              ? indoorDirectionsCard()
              : `<div class="card flow" tabindex="-1">
                   ${isFlex ? flexActionCard() : ebikeActionCard()}
                 </div>`
          }
        </aside>
      </div>

      <footer class="trip-footer">
        <span>Dữ liệu xe &amp; giao thông là mô phỏng · Không phải cổng vận hành chính thức</span>
        <button type="button" class="text-button demo-journey-link" data-action="demoReverse">Xem hành trình tự chạy →</button>
      </footer>
    </main>`;
}

import {
  rooms,
  stations,
  parking,
  vehicles,
  source,
  roomById,
  FLEX_SEAT_CAPACITY,
} from './data.js';
import { book, scanTicket } from './flex.js';
import {
  getFlexFleetSnapshot,
  reserveFlexSeat,
  setSharedFlexTickets,
  subscribeFlexFleet,
} from './flex-fleet.js';
import { scanVehicle, returnVehicle } from './scooter.js';
import { streetMap, indoorMap } from './map.js';
import { makeQR, startScanner, stopScanner } from './qr.js';
import { journeyPanel, flexJourney, roadFor, scenePanel } from './journey.js';
import { mountRoute } from './route-map.js';
import { openContinuous } from './continuous.js';
import { indoorWorld, playScene } from './scene.js';
import { planCampusRoute } from './campus-nav.js';

let releaseScene = () => {};
let releaseArrivalScene = () => {};

const entry = new URLSearchParams(location.search);
const rawMode = entry.get('mode');
const requestedMode = rawMode === 'ebike' || rawMode === 'scooter' ? 'ebike' : 'flex';
const requestedStart = roomById(entry.get('from'))?.id || 'E302';
const defaultDestForStart = (startId) => {
  const startRoom = roomById(startId);
  const reqDest = roomById(entry.get('to'));
  if (reqDest && (!startRoom || reqDest.campus !== startRoom.campus)) return reqDest.id;
  return startRoom?.campus === 'A' ? 'E302' : 'A.201';
};

const state = {
  origin: requestedStart,
  originMode: 'room',
  room: defaultDestForStart(requestedStart),
  mode: requestedMode,
  selectedBusId: 'FLEX-01',
  stage: 'plan',
  indoor: false,
  threeD: false,
  indoorViewFloor: null,
  access: 'Thang máy',
  booking: [],
  activeTicket: null,
  slot: 'Chuyến tới',
  viaV: false,
  notice: '',
  ride: null,
  ticket: null,
  journeyLeg: 1,
};

const app = document.querySelector('#app');
const destRoom = () => roomById(state.room) || rooms[0];
const startRoom = () => (state.originMode === 'room' ? roomById(state.origin) : null);
const originCampusOf = () => (state.originMode === 'room' ? startRoom()?.campus || 'E' : state.origin);
const rider = () => state.booking.find((b) => b.code === state.ticket);
const mayEnter = () => (state.mode === 'flex' ? rider()?.status === 'alighted' : state.stage === 'returned');

const bikeSvg = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M5.5 17.5 9.5 10h5l2 4.5M9.5 10 8 7h2.5M14.5 10l1.5-3.5h2.5M12 17.5l-2.5-7.5"/><path d="M11 13.5h3"/></svg>`;
const busSvg = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 11h16M8 18v3m8-3v3M8 15h.01m8 0h.01M9 6h6"/></svg>`;

function syncSharedTickets() {
  setSharedFlexTickets(state.activeTicket ? [state.activeTicket] : []);
}

function resetTrip({ keepTicketOnBack = false } = {}) {
  if (!keepTicketOnBack) {
    state.stage = 'plan';
    state.ride = null;
    state.booking = [];
    state.activeTicket = null;
    state.ticket = null;
    syncSharedTickets();
  }
  state.landmark = null;
  state.indoorViewFloor = null;
  state.journeyLeg = state.originMode === 'room' ? 1 : 2;
  state.indoor = false;
}

function ensureDifferentCampuses() {
  const fromC = originCampusOf();
  const curDest = destRoom();
  if (curDest.campus === fromC) {
    const fallback = fromC === 'A' ? roomById('E302') : roomById('A.201');
    if (fallback) state.room = fallback.id;
  }
}

function showLeg(leg) {
  if (leg === 3 && !mayEnter()) {
    state.notice =
      state.mode === 'flex'
        ? 'Hãy giữ chỗ, xác nhận lên xe và bấm Xác nhận xuống xe trước khi vào tòa đích.'
        : 'Hãy mở khóa và trả xe đạp điện đúng bãi được phép trước khi vào tòa đích.';
    render();
    return;
  }
  state.journeyLeg = leg;
  state.indoor = leg === 3;
  render();
  document
    .querySelector(leg === 3 ? '.directions' : leg === 2 ? '.map-card' : '.reverse-journey')
    ?.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

const options = (items, value) =>
  items.map(([v, l]) => `<option value="${v}" ${String(v) === String(value) ? 'selected' : ''}>${l}</option>`).join('');

// Cập nhật trực tiếp text của Card FLEX & Lượt sắp tới theo đồng hồ chung mà KHÔNG remount DOM / mất focus / xóa input
function updateFlexCardsInPlace(nowMs = Date.now()) {
  if (state.mode !== 'flex') return;
  const r = destRoom();
  const originCampus = originCampusOf();
  const viaVActive = originCampus === 'A' && r.campus === 'E' && state.viaV;
  const snap = getFlexFleetSnapshot({
    originCampus,
    destCampus: r.campus,
    viaV: viaVActive,
    capacity: FLEX_SEAT_CAPACITY,
    nowMs,
  });
  for (const v of snap.vehicles) {
    const card = app.querySelector(`[data-bus-card="${v.id}"]`);
    if (!card) continue;
    const stEl = card.querySelector('[data-bus-status]');
    if (stEl) {
      stEl.textContent = v.statusLabel;
      stEl.className = `fleet-state ${v.status}`;
    }
    const posEl = card.querySelector('[data-bus-pos]');
    if (posEl) posEl.textContent = `Vị trí: ${v.currentStreet} · Hướng ${v.directionLabel}`;
    const etaEl = card.querySelector('[data-bus-eta]');
    if (etaEl) etaEl.innerHTML = `Trạm kế: <b>${v.nextStopName}</b> · <b>${v.etaText}</b>`;
    const onboardEl = card.querySelector('[data-bus-onboard]');
    if (onboardEl) onboardEl.textContent = `Đang ngồi trên xe: ${v.onboardCount}/${v.capacity}`;
    const freeEl = card.querySelector('[data-bus-free]');
    if (freeEl) {
      freeEl.textContent = v.isFull
        ? `Hết chỗ (${v.pickupStationShort})`
        : `Lượt đón ${v.pickupStationShort}: còn ${v.freeSeats}/${v.capacity} chỗ`;
    }
    card.classList.toggle('is-full', v.isFull);
  }
  const depWrap = app.querySelector('[data-dep-pills]');
  if (depWrap) {
    depWrap.innerHTML = snap.upcomingDepartures
      .map((d) => `<span><b>${d.vehicleId}</b> · ${d.label} (còn ${d.freeSeats} chỗ)</span>`)
      .join('');
  }
}

subscribeFlexFleet(updateFlexCardsInPlace);

function render() {
  ensureDifferentCampuses();
  syncSharedTickets();
  const r = destRoom();
  const destNavCheck = planCampusRoute({
    roomId: r,
    direction: 'to_room',
    transportMode: state.mode,
    accessPreference: state.access === 'Cầu thang' ? 'stairs' : 'lift',
  });
  if (!destNavCheck.liftAvailable) {
    state.access = 'Cầu thang';
  }

  stopScanner();
  releaseScene();
  releaseScene = () => {};
  releaseArrivalScene();
  releaseArrivalScene = () => {};

  const sRoom = startRoom();
  const originCampus = originCampusOf();
  const lot = parking[r.campus];
  const originLot = parking[originCampus] || parking.E;
  const station = stations[originCampus];
  const hasRoomOrigin = Boolean(sRoom);
  const viaVActive = originCampus === 'A' && r.campus === 'E' && state.viaV;
  const plan = flexJourney(originCampus, r.campus, viaVActive, state.booking, FLEX_SEAT_CAPACITY);
  const suitable = plan.ok;
  const fleetSnap = getFlexFleetSnapshot({
    originCampus,
    destCampus: r.campus,
    viaV: viaVActive,
    capacity: FLEX_SEAT_CAPACITY,
  });
  if (!fleetSnap.vehicles.some((v) => v.id === state.selectedBusId)) {
    state.selectedBusId = fleetSnap.vehicles[0]?.id || 'FLEX-01';
  }

  const destNav = planCampusRoute({
    roomId: r,
    direction: 'to_room',
    transportMode: state.mode,
    accessPreference: state.access === 'Cầu thang' ? 'stairs' : 'lift',
  });
  const activeViewFloor = state.indoorViewFloor ?? r.floor;

  app.innerHTML = `
    <header class="trip-nav">
      <a class="brand" href="./" aria-label="Về trang chủ UEH Mobility">
        <img class="brand-ueh-logo" src="./assets/brand/ueh-logo.png" alt="UEH" width="46" height="28">
        <span>UEH <b>Mobility</b><small>ĐI HỌC GIỮA CƠ SỞ A &amp; E</small></span>
      </a>
      <div class="trip-nav-links">
        <a class="trip-guide" href="./phone.html">Khung điện thoại</a>
        <a class="trip-guide" href="./#huong-dan">Hướng dẫn ↗</a>
      </div>
    </header>
    <main class="trip-main">
      <section class="trip-intro" aria-labelledby="trip-title">
        <div>
          <span class="eyebrow">CỬA PHÒNG ĐẾN CỬA PHÒNG · DỰ ÁN MINH HỌA SINH VIÊN</span>
          <h1 id="trip-title">${hasRoomOrigin ? `${sRoom.id} → ${r.id}` : `Trạm ${originCampus} → ${r.id}`}</h1>
          <p>Đi liền một mạch từ ${hasRoomOrigin ? `${sRoom.door} (${sRoom.floorLabel} Cơ sở ${sRoom.campus})` : `điểm xuất phát ${originCampus}`} tới <b>${r.door}</b> (${r.purpose} · ${r.floorLabel} Cơ sở ${r.campus}).</p>
        </div>
        <button type="button" class="demo-journey-button" data-action="demoReverse">▷ Xem hành trình tự chạy</button>
      </section>

      <div class="layout">
        <section class="left">
          <div class="card journey">
            <div class="section-title">
              <h2>1. Chọn phòng đi &amp; phòng đến</h2>
            </div>
            <div class="toggle" role="group" aria-label="Cách chọn điểm đi">
              <button type="button" data-action="originMode" data-value="room" class="${state.originMode === 'room' ? 'active' : ''}">Từ cửa phòng</button>
              <button type="button" data-action="originMode" data-value="manual" class="${state.originMode === 'manual' ? 'active' : ''}">Từ trạm / cơ sở</button>
              <button type="button" data-action="swapDirection" title="Đổi chiều nhanh A ↔ E">⇄ Đổi chiều</button>
            </div>
            <label>ĐIỂM XUẤT PHÁT
              <select id="origin">
                ${options(
                  state.originMode === 'room'
                    ? rooms.map((x) => [x.id, `${x.id} · ${x.purpose} (${x.floorLabel} Cơ sở ${x.campus})`])
                    : [
                        ['E', 'Cơ sở E · 54 Nguyễn Văn Thủ / Trạm 06 Phan Kế Bính'],
                        ['A', 'Cơ sở A · 59C Nguyễn Đình Chiểu / Trạm đ/d 138B NĐC'],
                        ['V', 'Cơ sở V · Trạm 115 Trần Quốc Thảo'],
                      ],
                  state.origin
                )}
              </select>
            </label>
            <label>PHÒNG ĐẾN <span class="hint">Giữ nguyên xuyên suốt các chặng</span>
              <select id="room">
                ${options(
                  rooms
                    .filter((x) => x.campus !== originCampus)
                    .map((x) => [x.id, `${x.id} · ${x.purpose} · ${x.floorLabel} Cơ sở ${x.campus}`]),
                  state.room
                )}
              </select>
            </label>
            <p class="micro status-line" role="status">${state.notice || `Nguồn phòng đến: ${r.provenance}.`}</p>
          </div>

          <div class="section-title compare-head">
            <h2>2. Chọn phương tiện</h2>
            <span class="hint">Giữ nguyên phòng ${r.id} khi đổi</span>
          </div>
          <div class="choices">
            <button type="button" class="choice ${state.mode === 'flex' ? 'chosen' : ''}" data-action="mode" data-value="flex" aria-pressed="${state.mode === 'flex'}">
              <span class="choice-icon">${busSvg}</span>
              <span>
                <b>Xe buýt điện UEH FLEX</b>
                <small>2 xe luân chuyển · Xem vị trí, ETA &amp; giữ 1 chỗ</small>
              </span>
              <strong>~18 <small>phút</small></strong>
            </button>
            <button type="button" class="choice ${state.mode === 'ebike' ? 'chosen' : ''}" data-action="mode" data-value="ebike" aria-pressed="${state.mode === 'ebike'}">
              <span class="choice-icon peach">${bikeSvg}</span>
              <span>
                <b>Xe đạp điện</b>
                <small>Quét QR tại bãi ${originLot.id} · Trả tại bãi ${lot.id}</small>
              </span>
              <strong>~14 <small>phút</small></strong>
            </button>
          </div>

          <div class="card flow" tabindex="-1">
            ${state.mode === 'flex' ? flexView(suitable, plan, station, originCampus, r.campus, fleetSnap) : ebikeView(originLot, lot, originCampus)}
          </div>
        </section>

        <section class="right">
          ${
            hasRoomOrigin
              ? journeyPanel(
                  sRoom,
                  r,
                  state.mode,
                  state.journeyLeg,
                  mayEnter(),
                  sRoom.campus === 'E' && sRoom.floor === 3 ? 'stairs' : 'auto'
                )
              : ''
          }
          <div class="map-card" ${hasRoomOrigin && state.journeyLeg === 1 ? 'hidden' : ''}>
            <div class="map-top">
              <div>
                <span class="eyebrow">${state.indoor ? `CHỈ ĐƯỜNG TRONG TÒA · CƠ SỞ ${r.campus}` : 'BẢN ĐỒ ĐƯỜNG PHỐ & ĐỘI XE'}</span>
                <h2>${state.indoor ? `Vào cổng tới ${r.door}` : `Tuyến ${originCampus} → ${r.campus}`}</h2>
              </div>
              <span class="pill">${state.indoor ? `${r.floorLabel.toUpperCase()} · CƠ SỞ ${r.campus}` : 'NGOÀI TRỜI'}</span>
            </div>
            <div class="map-tabs">
              ${hasRoomOrigin ? `<button type="button" data-action="leg" data-value="1" class="${state.journeyLeg === 1 ? 'selected' : ''}">① Ra điểm đón</button>` : ''}
              <button type="button" data-action="map" data-value="out" class="${!state.indoor ? 'selected' : ''}">② Tuyến phố</button>
              <button type="button" ${!mayEnter() ? 'disabled title="Hoàn thành chặng xe để mở chỉ đường vào phòng đích"' : ''} data-action="map" data-value="in" class="${state.indoor ? 'selected' : ''}">③ Vào phòng ${r.id}</button>
              ${state.indoor ? `<button type="button" data-action="threeD">${state.threeD ? '2D phẳng' : '2.5D nghiêng'}</button>` : ''}
            </div>
            ${
              state.indoor
                ? `<div class="floor-switch-bar" role="group" aria-label="Xem mặt bằng theo tầng">
                    <span>Xem mặt bằng:</span>
                    <button type="button" data-action="viewFloor" data-value="0" class="${activeViewFloor === 0 ? 'is-on' : ''}">Tầng trệt (lối vào)</button>
                    <button type="button" data-action="viewFloor" data-value="${r.floor}" class="${activeViewFloor === r.floor ? 'is-on' : ''}">${r.floorLabel} (${r.id})</button>
                  </div>`
                : ''
            }
            <div class="map">
              ${
                state.indoor
                  ? indoorMap(r, state.access, state.threeD, {
                      nav: destNav,
                      viewFloor: activeViewFloor,
                      direction: 'to_room',
                      transportMode: state.mode,
                    })
                  : streetMap()
              }
            </div>
            <div class="destination">
              <span class="destination-dot">●</span>
              <div>
                <small>PHÒNG ĐÍCH ĐƯỢC GIỮ XUYÊN SUỐT</small>
                <b>${r.door} · ${r.purpose} · ${r.floorLabel} Cơ sở ${r.campus}</b>
                <p>${r.provenance}</p>
              </div>
              <span>↗</span>
            </div>
          </div>
          ${
            state.indoor
              ? indoorDirections(r, lot, destNav)
              : `<div class="note-card">
                  <b>◎ Phân biệt rõ địa chỉ cơ sở, bãi xe đạp điện và điểm đón FLEX</b>
                  <p>Cơ sở E tại <b>54 Nguyễn Văn Thủ</b> (nơi đặt <b>Bãi xe đạp điện E-P1</b>) nối bộ ~115 m sang <b>Trạm FLEX E (06 Phan Kế Bính)</b>. Cơ sở A có cổng chính <b>59C Nguyễn Đình Chiểu</b> (gần <b>Trạm FLEX A đối diện 138B NĐC</b>) và cổng phụ <b>17 Phạm Ngọc Thạch (Bãi xe đạp điện A-P1)</b>.</p>
                </div>`
          }
          <footer>
            <a href="${source}" target="_blank" rel="noopener">Nguồn trạm UEH FLEX ↗</a>
            <span>Dữ liệu xe &amp; giao thông là mô phỏng · Không phải cổng vận hành chính thức</span>
          </footer>
        </section>
      </div>
    </main>`;

  document.querySelector('#origin').onchange = (e) => {
    state.origin = e.target.value;
    ensureDifferentCampuses();
    resetTrip();
    render();
  };
  document.querySelector('#room').onchange = (e) => {
    state.room = e.target.value;
    resetTrip();
    render();
  };
  document.querySelectorAll('[data-action]').forEach((el) => {
    el.onclick = () => action(el.dataset.action, el.dataset.value);
  });

  if (hasRoomOrigin && state.journeyLeg === 1) {
    const outPref = sRoom.campus === 'E' && sRoom.floor === 3 ? 'Cầu thang' : 'Thang máy';
    releaseScene = playScene(
      document.querySelector('.reverse-journey .playback'),
      indoorWorld(sRoom, state.mode, 'from_room', outPref),
      () => showLeg(2)
    );
  } else if (!state.indoor) {
    const stops = state.mode === 'flex' ? plan.stops : [originCampus, r.campus];
    releaseScene = mountRoute(
      roadFor(state.mode, originCampus, r.campus, plan),
      state.mode,
      stops,
      () => {
        if (mayEnter()) {
          showLeg(3);
          return;
        }
        state.notice =
          state.mode === 'flex'
            ? 'Xe mô phỏng đã tới trạm trả. Hãy giữ chỗ, xác nhận vé lên xe rồi bấm Xác nhận xuống xe để vào tòa.'
            : `Xe đạp điện đã tới cổng ${lot.id}. Hãy chọn đúng bãi ${lot.id} và bấm Xác nhận trả xe để lên phòng ${r.id}.`;
        const statusEl = document.querySelector('.journey .status-line');
        if (statusEl) statusEl.textContent = state.notice;
        document.querySelector('.flow')?.scrollIntoView({ block: 'nearest' });
      },
      { getSelectedBusId: () => state.selectedBusId }
    );
  } else {
    const host3d = document.querySelector('.directions .playback');
    if (host3d) {
      releaseArrivalScene = playScene(
        host3d,
        indoorWorld(r, state.mode, 'to_room', state.access),
        () => {}
      );
    }
  }

  const via = document.querySelector('#via');
  if (via) {
    via.onchange = (e) => {
      state.viaV = e.target.checked;
      resetTrip();
      render();
    };
  }
  const access = document.querySelector('#access');
  if (access) {
    access.onchange = (e) => {
      state.access = e.target.value;
      render();
    };
  }
}

function flexView(suitable, plan, station, from, to, fleetSnap) {
  if (!suitable) {
    return `<span class="eyebrow">UEH FLEX</span><h2>Chưa hỗ trợ chặng này</h2><p>Hãy chọn hành trình giữa Cơ sở A, V và E.</p>`;
  }
  const active = rider();
  return `
    <div class="flow-head-row">
      <span class="eyebrow">3 · THEO DÕI XE &amp; GIỮ CHỖ FLEX</span>
      <span class="sim-badge">Dữ liệu mô phỏng</span>
    </div>
    <h2>${
      !state.ticket
        ? 'Chọn chuyến FLEX đang chạy'
        : active?.status === 'held'
          ? 'Đã giữ 1 chỗ · Chờ lên xe'
          : active?.status === 'boarded'
            ? `Đang trên xe ${state.activeTicket?.vehicleId || 'FLEX-01'}`
            : 'Đã xuống trạm · Sẵn sàng vào tòa'
    }</h2>
    <p class="station-pair">
      Đón: <b>${station.name}</b> — ${station.address}<br>
      Trả: <b>${stations[to].name}</b> — ${stations[to].address}
    </p>

    <div class="fleet-cards" role="group" aria-label="2 xe FLEX đang vận hành mô phỏng">
      ${fleetSnap.vehicles
        .map(
          (v) => `
        <button type="button" data-bus-card="${v.id}" class="fleet-card ${state.selectedBusId === v.id ? 'is-selected' : ''} ${v.isFull ? 'is-full' : ''}" data-action="pickBus" data-value="${v.id}" ${state.ticket ? 'disabled' : ''}>
          <div class="fleet-card-top">
            <strong>${v.id} · <small>${v.plate}</small></strong>
            <span class="fleet-state ${v.status}" data-bus-status>${v.statusLabel}</span>
          </div>
          <div class="fleet-card-mid">
            <span data-bus-pos>Vị trí: ${v.currentStreet} · Hướng ${v.directionLabel}</span>
            <span data-bus-eta>Trạm kế: <b>${v.nextStopName}</b> · <b>${v.etaText}</b></span>
          </div>
          <div class="fleet-card-Seat">
            <span data-bus-onboard>Đang ngồi trên xe: ${v.onboardCount}/${v.capacity}</span>
            <b data-bus-free>${v.isFull ? `Hết chỗ (${v.pickupStationShort})` : `Lượt đón ${v.pickupStationShort}: còn ${v.freeSeats}/${v.capacity} chỗ`}</b>
          </div>
        </button>`
        )
        .join('')}
    </div>

    ${
      from === 'A' && to === 'E'
        ? `<label class="check"><input id="via" type="checkbox" ${state.viaV ? 'checked' : ''} ${state.ticket ? 'disabled' : ''}> Ghé qua Trạm V (115 Trần Quốc Thảo) trên chiều A → E</label>`
        : ''
    }

    <div class="departures-strip">
      <small>CÁC LƯỢT SẮP TỚI (${plan.stops.join(' → ')})</small>
      <div class="dep-pills" data-dep-pills>
        ${fleetSnap.upcomingDepartures.map((d) => `<span><b>${d.vehicleId}</b> · ${d.label} (còn ${d.freeSeats} chỗ)</span>`).join('')}
      </div>
    </div>

    ${
      !state.ticket
        ? `<button type="button" class="primary" data-action="book">Giữ 1 chỗ trên ${state.selectedBusId} <span>→</span></button>`
        : `<div class="ticket">
            <div class="ticket-art">FLEX<small>${state.activeTicket?.vehicleId || 'FLEX-01'}</small></div>
            <div>
              <b>${plan.stops.join(' → ')} · ${state.activeTicket?.etaText || 'Chuyến tới'}</b>
              <p>Xe ${state.activeTicket?.vehicleId || 'FLEX-01'} · Biển số mẫu ${state.activeTicket?.plate || '51B-298.16'}<br>Đón tại ${station.name}</p>
              <p>Mã vé: <b>${state.ticket}</b> · <b>${
                { held: 'Đã giữ 1 chỗ · Chưa lên xe', boarded: 'Đã xác nhận lên xe', alighted: 'Đã xuống trạm đích' }[
                  active?.status
                ]
              }</b></p>
            </div>
          </div>
          ${
            active?.status === 'held'
              ? `<button type="button" class="primary" data-action="sampleTicket">Xác nhận lên xe với vé ${state.ticket} <span>→</span></button>
                 <details class="trip-more">
                   <summary>Quét QR hoặc nhập mã vé thủ công (kiểm thử sai mã / quét lặp)</summary>
                   <div class="qr-example">
                     <div class="qr-code">${makeQR(state.ticket)}</div>
                     <div><b>QR vé ${state.ticket}</b><p>Dùng để thử camera hoặc nhập tay mã bên dưới.</p></div>
                   </div>
                   <button type="button" class="secondary" data-action="cameraTicket">Quét QR vé bằng camera</button>
                   <div id="scanner"></div>
                   <label>NHẬP MÃ VÉ<input id="ticketCode" placeholder="Nhập ${state.ticket}"></label>
                   <button type="button" class="secondary" data-action="scanTicket">Kiểm tra &amp; xác nhận mã vé</button>
                 </details>`
              : `<input type="hidden" id="ticketCode" value="${state.ticket}">`
          }
          ${
            active?.status === 'boarded'
              ? `<button type="button" class="primary" data-action="alight">Xác nhận xuống xe tại ${stations[to].name} <span>→</span></button>
                 <details class="trip-more">
                   <summary>Thử quét lại mã vé (kiểm tra chống lặp vé)</summary>
                   <label>MÃ VÉ ĐÃ DÙNG<input id="ticketCodeRepeat" value="${state.ticket}"></label>
                   <button type="button" class="secondary" data-action="scanRepeat">Thử quét lại vé</button>
                 </details>`
              : ''
          }
          ${
            active?.status === 'alighted'
              ? `<button type="button" class="primary" data-action="arrive">Xem đường vào ${destRoom().door} <span>→</span></button>`
              : ''
          }`
    }`;
}

function ebikeView(originLot, destLot, originCampus) {
  const bike = vehicles.find((v) => v.campus === originCampus) || vehicles[0];
  const r = destRoom();
  return `
    <div class="flow-head-row">
      <span class="eyebrow">3 · XE ĐẠP ĐIỆN UEH</span>
      <span class="sim-badge">Dữ liệu mô phỏng</span>
    </div>
    <h2>${
      state.stage === 'plan'
        ? `Nhận xe đạp điện tại ${originLot.id}`
        : state.stage === 'riding'
          ? `Đang đạp xe tới ${destLot.id}`
          : `Đã trả xe tại ${destLot.id}`
    }</h2>
    ${
      state.stage === 'plan'
        ? `<p>Xe đạp điện đặt ngay tại bãi cổng trường. Quét mã QR trên khung xe để mở khóa.</p>
           <div class="vehicle">
             <span class="vehicle-icon">${bikeSvg}</span>
             <div>
               <b>${bike.id} · Pin ${bike.battery}% (~${bike.rangeKm} km)</b>
               <small>${bike.location} · Mã: ${bike.code}</small>
             </div>
             <span>Sẵn sàng</span>
           </div>
           <button type="button" class="primary" data-action="sampleVehicle" data-value="${bike.code}">Mở khóa nhanh ${bike.id} (${bike.code}) <span>→</span></button>
           <details class="trip-more">
             <summary>Quét QR hoặc nhập mã xe đạp điện</summary>
             <label>MÃ QR XE ĐẠP ĐIỆN<input id="vehicleCode" placeholder="${bike.code}"></label>
             <div class="qr-example">
               <div class="qr-code">${makeQR(bike.code)}</div>
               <div><b>QR xe ${bike.id}</b><p>Thử nhập mã đúng (${bike.code}) hoặc mã sai để kiểm tra.</p></div>
             </div>
             <button type="button" class="secondary" data-action="cameraVehicle">Quét QR xe bằng camera</button>
             <div id="scanner"></div>
             <p id="scan-result" class="micro" role="status"></p>
             <button type="button" class="secondary" data-action="unlock">Xác nhận mã &amp; mở khóa <span>→</span></button>
           </details>`
        : state.stage === 'riding'
          ? `<p>Đạp theo lộ trình tới <b>${destLot.vehicle}</b>. Hệ thống chỉ cho phép kết thúc lượt tại đúng bãi quy định của Cơ sở ${r.campus}.</p>
             <label>CHỌN BÃI TRẢ XE ĐẠP ĐIỆN
               <select id="lot">
                 ${options(
                   [
                     [destLot.id, `${destLot.id} · ${destLot.name} (được phép)`],
                     ['OTHER', 'Bãi tự phát ngoài cổng (không được phép)'],
                   ],
                   destLot.id
                 )}
               </select>
             </label>
             <button type="button" class="primary" data-action="return">Xác nhận trả xe đạp điện <span>→</span></button>`
          : `<p>Đã trả xe <b>${state.ride?.vehicle?.id || bike.id}</b> đúng tại <b>${destLot.id}</b>. Đi qua ${destLot.pedestrian} vào ${destLot.lobby} để lên <b>${r.door}</b> (${r.purpose}).</p>
             <button type="button" class="primary" data-action="arrive">Xem đường lên ${r.door} <span>→</span></button>`
    }`;
}

function indoorDirections(r, lot, nav) {
  const accessOptions = nav.liftAvailable
    ? [
        ['Thang máy', 'Thang máy'],
        ['Cầu thang', 'Cầu thang bộ'],
      ]
    : [['Cầu thang', `Cầu thang bộ (${nav.coreLabel})`]];

  return `
    <div class="card directions" tabindex="-1">
      <span class="eyebrow">CHẶNG 3 · VÀO TÒA NHÀ ĐẾN TẬN CỬA PHÒNG</span>
      <h2>${nav.gateLabel} → ${r.door}</h2>
      <p class="dest-purpose-tag">Chức năng phòng: <b>${r.purpose}</b> · ${r.floorLabel} (+${r.elevation.toFixed(2)} m)</p>
      ${nav.fallbackReason ? `<p class="core-rule-note">ℹ ${nav.fallbackReason}</p>` : ''}
      <label>CHỌN LỐI LÊN TẦNG (2D, 3D &amp; hướng dẫn tự cập nhật khớp nhau)
        <select id="access">${options(accessOptions, state.access)}</select>
      </label>
      <ol>${nav.steps.map((s) => `<li>${s}</li>`).join('')}</ol>
      ${scenePanel(`Mô hình 3D · Vào tòa Cơ sở ${r.campus} tới ${r.door}`, 'Đi thử vào phòng')}
      <p class="micro">${nav.provenanceNote}</p>
    </div>`;
}

function action(a, v) {
  state.notice = '';
  const r = destRoom();
  const originCampus = originCampusOf();

  if (a === 'demoReverse') {
    const start = startRoom() || roomById('E302');
    const end = r.campus !== start.campus ? r : start.campus === 'E' ? roomById('A.201') : roomById('E302');
    openContinuous({ origin: start, destination: end, mode: state.mode });
    return;
  }
  if (a === 'swapDirection') {
    if (state.originMode === 'room') {
      const curStart = startRoom() || roomById('E302');
      const prevDest = r;
      state.origin = prevDest.id;
      state.room = curStart.id;
    } else {
      const prevOrigin = originCampus;
      state.origin = r.campus;
      state.room = prevOrigin === 'A' ? 'A.201' : 'E302';
    }
    resetTrip();
    render();
    return;
  }
  if (a === 'leg') {
    showLeg(Number(v));
    return;
  }
  if (a === 'viewFloor') {
    state.indoorViewFloor = Number(v);
    render();
    return;
  }
  if (a === 'pickBus') {
    if (!state.ticket) {
      state.selectedBusId = v;
      app.querySelectorAll('[data-bus-card]').forEach((c) =>
        c.classList.toggle('is-selected', c.dataset.busCard === v)
      );
      const bookBtn = app.querySelector('[data-action="book"]');
      if (bookBtn) bookBtn.innerHTML = `Giữ 1 chỗ trên ${v} <span>→</span>`;
      syncSharedTickets();
    }
    return;
  }
  if (a === 'cameraVehicle' || a === 'cameraTicket') {
    const target = a === 'cameraVehicle' ? 'vehicleCode' : 'ticketCode';
    startScanner(document.querySelector('#scanner'), (value) => {
      const input = document.querySelector('#' + target);
      if (input) input.value = value;
      if (target === 'ticketCode') action('scanTicket');
      else {
        const result = scanVehicle(value);
        const info = document.querySelector('#scan-result');
        if (info) info.textContent = result.ok ? `Đã đọc đúng mã xe ${result.vehicle.id}. Hãy bấm mở khóa.` : result.reason;
      }
    });
    return;
  }
  if (a === 'originMode') {
    state.originMode = v;
    state.origin = v === 'room' ? (r.campus === 'A' ? 'E302' : 'A.302') : r.campus === 'A' ? 'E' : 'A';
    resetTrip();
  }
  if (a === 'mode' && state.mode !== v) {
    resetTrip();
    state.mode = v;
  }
  if (a === 'map') {
    if (v === 'in' && !mayEnter()) {
      state.notice = 'Hãy hoàn thành xác nhận xuống xe / trả xe đạp điện trước khi xem chặng vào tòa.';
      render();
      return;
    }
    state.indoor = v === 'in';
    state.journeyLeg = state.indoor ? 3 : 2;
  }
  if (a === 'threeD') state.threeD = !state.threeD;

  if (a === 'unlock' || a === 'sampleVehicle') {
    const code = a === 'sampleVehicle' ? v : document.querySelector('#vehicleCode')?.value || '';
    const result = scanVehicle(code);
    if (!result.ok) {
      state.notice = result.reason;
    } else if (result.vehicle.campus && result.vehicle.campus !== originCampus) {
      state.notice = `Mã ${result.vehicle.code} thuộc bãi Cơ sở ${result.vehicle.campus}. Tại Cơ sở ${originCampus}, hãy dùng xe ${
        vehicles.find((vh) => vh.campus === originCampus)?.code || 'UEH-EB-01'
      }.`;
    } else {
      state.ride = { status: 'riding', campus: r.campus, room: r.id, vehicle: result.vehicle };
      state.stage = 'riding';
      state.journeyLeg = 2;
      state.indoor = false;
      state.notice = `Đã mở khóa ${result.vehicle.label}. Đi theo lộ trình tới bãi ${parking[r.campus].id}.`;
    }
  }
  if (a === 'return') {
    const chosenLot = document.querySelector('#lot')?.value;
    const result = returnVehicle(state.ride, chosenLot);
    if (result.ok) {
      state.ride = result.ride;
      state.stage = 'returned';
      state.journeyLeg = 3;
      state.indoor = true;
      state.indoorViewFloor = r.floor;
      state.notice = `Đã trả xe tại ${chosenLot}. Chuyển sang chỉ đường vào ${r.door}.`;
    } else {
      state.notice = result.reason;
    }
  }
  if (a === 'book') {
    const viaVActive = originCampus === 'A' && r.campus === 'E' && state.viaV;
    const fleetSnap = getFlexFleetSnapshot({
      originCampus,
      destCampus: r.campus,
      viaV: viaVActive,
      capacity: FLEX_SEAT_CAPACITY,
    });
    const chosenBus = fleetSnap.vehicles.find((b) => b.id === state.selectedBusId) || fleetSnap.vehicles[0];
    const seatRes = reserveFlexSeat({
      existingTicket: state.activeTicket,
      fleetVehicle: chosenBus,
      fromCampus: originCampus,
      toCampus: r.campus,
      viaV: viaVActive,
    });
    if (!seatRes.ok) {
      state.notice = seatRes.reason;
    } else if (seatRes.idempotent) {
      state.notice = `Bạn đã giữ vé ${seatRes.ticket.code} trên ${seatRes.ticket.vehicleId}; không tạo vé trùng.`;
    } else {
      const prior = flexJourney(originCampus, r.campus, viaVActive, [], FLEX_SEAT_CAPACITY).passengers;
      const result = book(
        prior,
        { from: originCampus, to: r.campus, code: seatRes.ticket.code, vehicleId: seatRes.ticket.vehicleId, maxDelay: 5 },
        FLEX_SEAT_CAPACITY
      );
      if (result.ok) {
        state.booking = result.bookings;
        state.activeTicket = seatRes.ticket;
        state.ticket = seatRes.ticket.code;
        syncSharedTickets();
        state.journeyLeg = 2;
        state.indoor = false;
        state.notice = `Đã giữ 1 chỗ trên ${seatRes.ticket.vehicleId} (Mã vé: ${seatRes.ticket.code}). Số chỗ còn trên bản đồ và thẻ xe đã cập nhật.`;
      } else {
        state.notice = result.reason;
      }
    }
  }
  if (a === 'scanTicket' || a === 'sampleTicket') {
    const codeInput =
      a === 'sampleTicket' ? state.ticket : document.querySelector('#ticketCode')?.value?.trim() || '';
    const result = scanTicket(state.booking, codeInput);
    if (result.ok) {
      if (state.activeTicket) state.activeTicket.status = 'boarded';
      syncSharedTickets();
      state.journeyLeg = 2;
      state.indoor = false;
      state.notice = `Đã xác nhận lên xe ${state.activeTicket?.vehicleId || 'FLEX-01'}. Khi tới trạm ${r.campus}, hãy bấm Xác nhận xuống xe.`;
    } else {
      state.notice = result.reason;
    }
  }
  if (a === 'scanRepeat') {
    const codeRepeat = document.querySelector('#ticketCodeRepeat')?.value?.trim() || state.ticket;
    const result = scanTicket(state.booking, codeRepeat);
    state.notice = result.ok ? 'Đã xác nhận.' : result.reason;
  }
  if (a === 'alight') {
    if (rider()?.status !== 'boarded') {
      state.notice = 'Cần quét hoặc xác nhận vé lên xe trước khi xuống trạm.';
    } else {
      rider().status = 'alighted';
      if (state.activeTicket) state.activeTicket.status = 'alighted';
      syncSharedTickets();
      state.journeyLeg = 3;
      state.indoor = true;
      state.indoorViewFloor = r.floor;
      state.notice = `Đã xuống tại ${stations[r.campus].name}. Xem chỉ đường vào ${r.door}.`;
    }
  }
  if (a === 'arrive') {
    if (!mayEnter()) return;
    showLeg(3);
    return;
  }

  render();
  if ((a === 'return' && state.indoor) || (a === 'alight' && rider()?.status === 'alighted')) {
    document.querySelector('.directions')?.focus({ preventScroll: true });
    document.querySelector('.directions')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    return;
  }
  if (['book', 'sampleTicket', 'scanTicket', 'scanRepeat', 'sampleVehicle', 'unlock'].includes(a)) {
    document.querySelector('.flow')?.focus({ preventScroll: true });
  }
}

render();
if (entry.get('demo') === '1') {
  if (typeof HTMLDialogElement !== 'undefined') action('demoReverse');
  entry.delete('demo');
  history.replaceState(null, '', location.pathname + (entry.toString() ? '?' + entry.toString() : '') + location.hash);
}

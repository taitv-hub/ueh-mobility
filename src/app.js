import { renderTripView } from './trip-view.js';
import { journeyUI, hasActiveJourney } from './trip-state.js';
import { mountJourneyHelp } from './help-tour.js';
import {
  rooms,
  stations,
  parking,
  vehicles,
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
  selectedBusId: null,
  busManuallySelected: false,
  setupOpen: false,
  fleetOpen: false,
  stage: 'plan',
  indoor: false,
  threeD: false,
  sceneMode: '3d',
  indoorViewFloor: null,
  access: 'Thang máy',
  booking: [],
  activeTicket: null,
  slot: 'Chuyến tới',
  viaV: false,
  notice: '',
  arrived: false,
  ride: null,
  ticket: null,
  journeyLeg: 2,
};

const app = document.querySelector('#app');
const destRoom = () => roomById(state.room) || rooms[0];
const startRoom = () => (state.originMode === 'room' ? roomById(state.origin) : null);
const originCampusOf = () => (state.originMode === 'room' ? startRoom()?.campus || 'E' : state.origin);
const rider = () => state.booking.find((b) => b.code === state.ticket);
const mayEnter = () => (state.mode === 'flex' ? rider()?.status === 'alighted' : state.stage === 'returned');



function syncSharedTickets() {
  setSharedFlexTickets(state.activeTicket ? [state.activeTicket] : []);
}

function resetTrip({ keepTicketOnBack = false } = {}) {
  state.arrived = false;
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
  state.journeyLeg = 2;
  if (!keepTicketOnBack) {
    state.selectedBusId = null;
    state.busManuallySelected = false;
  }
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




function chooseBusFrom(snap) {
  if (state.activeTicket) {
    return snap.vehicles.find((bus) => bus.id === state.activeTicket.vehicleId);
  }
  const chosen = state.busManuallySelected && snap.vehicles.find((bus) => bus.id === state.selectedBusId);
  return chosen || snap.vehicles.find((bus) => !bus.isFull) || snap.vehicles[0];
}

function updateSuggestedBus(snap) {
  const bus = chooseBusFrom(snap);
  if (!bus) return;
  state.selectedBusId = bus.id;
  for (const card of app.querySelectorAll('[data-bus-card]')) {
    const selected = card.dataset.busCard === bus.id;
    card.classList.toggle('is-selected', selected);
    card.setAttribute('aria-pressed', String(selected));
  }
  const write = (selector, text) => {
    const el = app.querySelector(selector);
    if (el && el.dataset.current !== text) {
      el.dataset.current = text;
      el.textContent = text;
    }
  };
  write('[data-suggestion-bus]', bus.id);
  write('[data-suggestion-eta]', bus.etaText);
  const seats = app.querySelector('[data-suggestion-count]');
  if (seats) seats.textContent = `${bus.freeSeats}/${bus.capacity}`;
  const button = app.querySelector('[data-action="book"]');
  if (button) button.disabled = bus.isFull;
}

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
  updateSuggestedBus(snap);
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
    if (etaEl) etaEl.textContent = v.etaText;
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
  const suggestedBus = state.mode === 'flex' ? chooseBusFrom(fleetSnap) : null;
  state.selectedBusId = suggestedBus?.id || null;

  const destNav = planCampusRoute({
    roomId: r,
    direction: 'to_room',
    transportMode: state.mode,
    accessPreference: state.access === 'Cầu thang' ? 'stairs' : 'lift',
  });
  const activeViewFloor = state.indoorViewFloor ?? r.floor;

  const walkingToPickup = hasRoomOrigin && state.journeyLeg === 1;
  const startLabel = hasRoomOrigin ? sRoom.id : state.mode === 'flex' ? `Trạm FLEX ${originCampus}` : originLot.id;
  const route = `${startLabel} → ${r.id}`;
  const isFlex = state.mode === 'flex';
  const endStation = stations[r.campus];
  const canChange = !hasActiveJourney(state);
  const walkingNav = sRoom ? planCampusRoute({roomId:sRoom, direction:'from_room', transportMode:state.mode, accessPreference:'auto'}) : null;
  const ui = journeyUI(state, {rider:rider(), hasRoomOrigin, originCampus, full: !suggestedBus || suggestedBus.isFull});

  app.innerHTML = renderTripView({state,r,sRoom,originCampus,lot,originLot,station,hasRoomOrigin,plan,suitable,fleetSnap,suggestedBus,destNav,activeViewFloor,walkingToPickup,route,isFlex,endStation,canChange,startRoom,destRoom,rider,mayEnter,walkingNav,...ui});
  mountJourneyHelp({action:ui.primaryAction.action});

  const setup = app.querySelector('.trip-setup');
  setup.addEventListener('toggle', () => { if (setup.isConnected) state.setupOpen = setup.open; });
  const fleet = app.querySelector('.trip-fleet-more');
  if (fleet) fleet.addEventListener('toggle', () => { if (fleet.isConnected) state.fleetOpen = fleet.open; });

  document.querySelector('#origin').onchange = (e) => {
    if (!canChange) { render(); return; }
    state.origin = e.target.value;
    ensureDifferentCampuses();
    resetTrip();
    render();
  };
  document.querySelector('#room').onchange = (e) => {
    if (!canChange) { render(); return; }
    state.room = e.target.value;
    resetTrip();
    render();
  };
  document.querySelectorAll('[data-action]').forEach((el) => {
    el.onclick = () => action(el.dataset.action, el.dataset.value);
  });
  app.querySelectorAll('[data-scene-mode]').forEach(button => {
    button.onclick = () => {
      state.sceneMode = button.dataset.sceneMode;
      const main = app.querySelector('.trip-main');
      if (main) main.dataset.sceneView = state.sceneMode;
      app.querySelectorAll('[data-scene-mode]').forEach(control => control.setAttribute('aria-pressed',String(control.dataset.sceneMode === state.sceneMode)));
      app.querySelectorAll('.playback').forEach(host => host.dispatchEvent(new CustomEvent('scene-mode',{detail:state.sceneMode})));
    };
  });

  if (hasRoomOrigin && state.journeyLeg === 1) {
    const outPref = sRoom.campus === 'E' && sRoom.floor === 3 ? 'Cầu thang' : 'Thang máy';
    releaseScene = playScene(
      document.querySelector('.reverse-journey .playback'),
      indoorWorld(sRoom, state.mode, 'from_room', outPref),
      () => {} // Preview playback never confirms the user's location or boarding.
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
        const statusEl = document.querySelector('.trip-notice');
        if (statusEl) {
          statusEl.hidden = false;
          statusEl.textContent = state.notice;
        }
        document.querySelector('.flow')?.scrollIntoView({ block: 'nearest' });
      },
      { getSelectedBusId: () => state.selectedBusId, onBusClick: id => action('pickBus', id), showScene: ui.isRiding }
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
      if (!canChange) { render(); return; }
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

function action(a, v) {
  state.notice = '';
  const r = destRoom();
  const originCampus = originCampusOf();
  if (['originMode', 'swapDirection', 'mode'].includes(a) && hasActiveJourney(state)) {
    state.notice = 'Hoàn thành hành trình hiện tại trước khi đổi chuyến.';
    render();
    return;
  }
  if (a === 'newTrip') { resetTrip(); render(); return; }
  if (a === 'beginWalk') { state.journeyLeg = 1; render(); return; }
  if (a === 'arriveDoor') {
    if (!mayEnter()) return;
    state.arrived = true;
    render();
    return;
  }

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
  if (a === 'closeSetup') {
    const setup = app.querySelector('.trip-setup');
    if (setup) {
      setup.open = false;
      state.setupOpen = false;
      setup.querySelector('summary').focus();
    }
    return;
  }
  if (a === 'pickBus') {
    if (!state.ticket) {
      state.selectedBusId = v;
      state.busManuallySelected = true;
      const heading = app.querySelector('.flow h2');
      if (heading) heading.textContent = 'Chuyến đã chọn';
      updateFlexCardsInPlace();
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
    if (v === 'ebike' && originCampus === 'V') return;
    if (state.ticket || state.stage !== 'plan') return;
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
        state.journeyLeg = startRoom() ? 1 : 2;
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
    const next = document.querySelector('.flow');
    next?.focus({ preventScroll: true });
    next?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}

render();
if (entry.get('demo') === '1') {
  if (typeof HTMLDialogElement !== 'undefined') action('demoReverse');
  entry.delete('demo');
  history.replaceState(null, '', location.pathname + (entry.toString() ? '?' + entry.toString() : '') + location.hash);
}

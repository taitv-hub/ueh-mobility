// Mô phỏng 2 xe buýt điện FLEX-01 & FLEX-02 luân chuyển liên tục trên vòng tuyến A ↔ E.
// Đồng hồ neo theo mốc cố định để KHÔNG bị reset mỗi lần render giao diện.
// Dùng chung một nguồn trạng thái vé & snapshot định kỳ giữa Map, Card trên Web và Khung Điện thoại.

import { FLEX_SEAT_CAPACITY, stations } from './data.js';
import { roadSamples } from './road-samples.js';
import { routes } from './route-library.js';

// A fixed anchor keeps the same simulated vehicle position across tabs/reloads.
const CLOCK_EPOCH_MS = Date.UTC(2026, 0, 1);
const LOOP_CYCLE_SEC = 240; // 4 phút / vòng demo để quan sát rõ đón - chạy - trả

const FLEET_DEFS = [
  {
    id: 'FLEX-01',
    plate: '51B-298.16',
    phaseOffsetSec: 8,
    // Lượng khách nền theo chiều chạy thực tế của xe (KHÔNG nhảy khi người dùng đổi bộ lọc điểm đi)
    legLoadEA: 7,
    legLoadAE: 8,
  },
  {
    id: 'FLEX-02',
    plate: '51B-304.82',
    phaseOffsetSec: 128,
    legLoadEA: 10,
    legLoadAE: 5,
  },
];

// Nguồn vé dùng chung để Map / Card / Phone luôn hiển thị khớp tuyệt đối số ghế
let sharedActiveTickets = [];
const liveSubscribers = new Set();
let tickerHandle = null;

export function setSharedFlexTickets(tickets = []) {
  sharedActiveTickets = Array.isArray(tickets) ? tickets.map((t) => ({ ...t })) : [];
  notifyFlexSubscribers();
}

export function getSharedFlexTickets() {
  return sharedActiveTickets;
}

function notifyFlexSubscribers() {
  const nowMs = Date.now();
  for (const fn of liveSubscribers) {
    try {
      fn(nowMs);
    } catch {}
  }
}

export function subscribeFlexFleet(listener, intervalMs = 1500) {
  liveSubscribers.add(listener);
  if (!tickerHandle) {
    tickerHandle = setInterval(notifyFlexSubscribers, intervalMs);
  }
  return () => {
    liveSubscribers.delete(listener);
    if (liveSubscribers.size === 0 && tickerHandle) {
      clearInterval(tickerHandle);
      tickerHandle = null;
    }
  };
}

function buildCumulativeDistances(coords) {
  const dists = [0];
  for (let i = 1; i < coords.length; i++) {
    const dx = (coords[i][0] - coords[i - 1][0]) * 109350;
    const dy = (coords[i][1] - coords[i - 1][1]) * 110570;
    dists.push(dists[i - 1] + Math.hypot(dx, dy));
  }
  return dists;
}

function interpolateAlong(coords, progress) {
  if (!coords?.length) return { lonLat: [106.697, 10.786], bearingDeg: 0 };
  const p = Math.max(0, Math.min(1, progress));
  const dists = buildCumulativeDistances(coords);
  const target = dists[dists.length - 1] * p;
  let i = 1;
  while (i < coords.length - 1 && dists[i] < target) i++;
  const segLen = dists[i] - dists[i - 1] || 1;
  const t = (target - dists[i - 1]) / segLen;
  const a = coords[i - 1];
  const b = coords[i];
  const lon = a[0] + (b[0] - a[0]) * t;
  const lat = a[1] + (b[1] - a[1]) * t;
  const bearingDeg = (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI;
  return { lonLat: [lon, lat], bearingDeg };
}

function streetNameForPhase(dir, progress, viaV) {
  if (dir === 'EA') {
    return progress < 0.12 ? 'Phan Kế Bính' : 'Nguyễn Đình Chiểu';
  }
  if (viaV) {
    if (progress < 0.14) return 'Nguyễn Đình Chiểu';
    if (progress < 0.32) return 'Pasteur → Võ Thị Sáu';
    if (progress < 0.56) return 'Trần Quốc Thảo (qua Trạm V)';
    if (progress < 0.9) return 'Điện Biên Phủ';
    return 'Phan Kế Bính';
  }
  if (progress < 0.12) return 'Nguyễn Đình Chiểu';
  if (progress < 0.31) return 'Pasteur';
  if (progress < 0.87) return 'Điện Biên Phủ';
  return 'Phan Kế Bính';
}

export function getSimElapsedSec(nowMs = Date.now()) {
  return Math.max(0, (nowMs - CLOCK_EPOCH_MS) / 1000);
}

export function getFlexFleetSnapshot({
  originCampus = 'E',
  destCampus = 'A',
  viaV = false,
  activeTickets = undefined,
  capacity = FLEX_SEAT_CAPACITY,
  nowMs = Date.now(),
} = {}) {
  const tickets = activeTickets !== undefined ? activeTickets : sharedActiveTickets;
  const elapsed = getSimElapsedSec(nowMs);
  const eaCoords = roadSamples.flex?.geometry?.coordinates || [];
  const aeCoords = (viaV ? routes.AVE : routes.AE)?.geometry?.coordinates || [];

  const vehicles = FLEET_DEFS.map((bus) => {
    const t = (elapsed + bus.phaseOffsetSec) % LOOP_CYCLE_SEC;
    let status = 'en_route';
    let statusLabel = 'Đang di chuyển';
    let direction = 'EA';
    let directionLabel = 'Cơ sở E → Cơ sở A';
    let nextStop = 'A';
    let progress = 0;
    let lonLat = stations.E.lonLat;
    let bearingDeg = 220;
    let currentStreet = 'Phan Kế Bính';

    if (t < 22) {
      status = 'picking_up';
      statusLabel = 'Đang đón tại Trạm E';
      direction = 'EA';
      directionLabel = 'Cơ sở E → Cơ sở A';
      nextStop = 'A';
      lonLat = stations.E.lonLat;
      currentStreet = '06 Phan Kế Bính';
    } else if (t < 105) {
      status = 'en_route';
      statusLabel = 'Đang chạy về Trạm A';
      direction = 'EA';
      directionLabel = 'Cơ sở E → Cơ sở A';
      nextStop = 'A';
      progress = (t - 22) / (105 - 22);
      const pos = interpolateAlong(eaCoords, progress);
      lonLat = pos.lonLat;
      bearingDeg = pos.bearingDeg;
      currentStreet = streetNameForPhase('EA', progress, false);
    } else if (t < 120) {
      status = 'dropping_off';
      statusLabel = 'Đang trả khách tại Trạm A';
      direction = 'EA';
      directionLabel = 'Trả khách tại Trạm A';
      nextStop = 'A';
      progress = 1;
      lonLat = stations.A.lonLat;
      currentStreet = 'Đối diện 138B Nguyễn Đình Chiểu';
    } else if (t < 142) {
      status = 'picking_up';
      statusLabel = 'Đang đón tại Trạm A';
      direction = 'AE';
      directionLabel = viaV ? 'Cơ sở A → V → E' : 'Cơ sở A → Cơ sở E';
      nextStop = viaV ? 'V' : 'E';
      lonLat = stations.A.lonLat;
      currentStreet = 'Đối diện 138B Nguyễn Đình Chiểu';
    } else if (t < 225) {
      status = 'en_route';
      statusLabel = 'Đang chạy về Trạm E';
      direction = 'AE';
      directionLabel = viaV ? 'Cơ sở A → V → E' : 'Cơ sở A → Cơ sở E';
      progress = (t - 142) / (225 - 142);
      nextStop = viaV && progress < 0.45 ? 'V' : 'E';
      const pos = interpolateAlong(aeCoords, progress);
      lonLat = pos.lonLat;
      bearingDeg = pos.bearingDeg;
      currentStreet = streetNameForPhase('AE', progress, viaV);
    } else {
      status = 'dropping_off';
      statusLabel = 'Đang trả khách tại Trạm E';
      direction = 'AE';
      directionLabel = 'Trả khách tại Trạm E';
      nextStop = 'E';
      progress = 1;
      lonLat = stations.E.lonLat;
      currentStreet = '06 Phan Kế Bính';
    }

    // 1. SỐ KHÁCH ĐANG NGỒI TRÊN XE HIỆN TẠI (onboardCount):
    // Chỉ phụ thuộc pha/chiều thực tế của chiếc xe (direction === 'EA' hay 'AE') và vé đã boarded trên xe đó.
    // KHÔNG thay đổi khi người dùng đổi bộ lọc điểm xuất phát E <-> A!
    const boardedUserOnThisLeg = tickets.filter(
      (tk) =>
        tk.vehicleId === bus.id &&
        tk.status === 'boarded' &&
        ((direction === 'EA' && tk.from === 'E') || (direction === 'AE' && tk.from !== 'E'))
    ).length;
    const rawOnboardBase =
      status === 'dropping_off'
        ? Math.max(2, Math.floor((direction === 'EA' ? bus.legLoadEA : bus.legLoadAE) / 2))
        : direction === 'EA'
          ? bus.legLoadEA
          : bus.legLoadAE;
    const onboardCount = Math.min(capacity, rawOnboardBase + boardedUserOnThisLeg);

    // 2. SỐ CHỖ TRỐNG CHO LƯỢT ĐÓN TẠI TRẠM NGƯỜI DÙNG CHỌN (occupied / freeSeats):
    const userRunDir = originCampus === 'E' ? 'EA' : 'AE';
    const userReservedForRun = tickets.filter(
      (tk) =>
        tk.vehicleId === bus.id &&
        (tk.status === 'held' || tk.status === 'boarded') &&
        ((userRunDir === 'EA' && tk.from === 'E') || (userRunDir === 'AE' && tk.from !== 'E'))
    ).length;
    const baseForUserRun = userRunDir === 'EA' ? bus.legLoadEA : bus.legLoadAE;
    const occupied = Math.min(capacity, baseForUserRun + userReservedForRun);
    const freeSeats = Math.max(0, capacity - occupied);

    // 3. ETA tới trạm đón của người dùng
    const pickupTargetPhase = originCampus === 'E' ? 0 : originCampus === 'V' ? 179 : 120;
    const dwellEndPhase = pickupTargetPhase + 22;
    let waitSec = 0;
    if (t >= pickupTargetPhase && t < dwellEndPhase) {
      waitSec = 0;
    } else if (t < pickupTargetPhase) {
      waitSec = pickupTargetPhase - t;
    } else {
      waitSec = LOOP_CYCLE_SEC - t + pickupTargetPhase;
    }
    const etaMin = waitSec === 0 ? 0 : Math.max(1, Math.ceil(waitSec / 60));
    const pickupStationShort = stations[originCampus]?.name || `Trạm ${originCampus}`;

    return {
      id: bus.id,
      plate: bus.plate,
      status,
      statusLabel,
      direction,
      directionLabel,
      nextStop,
      nextStopName: stations[nextStop]?.name || `Trạm ${nextStop}`,
      currentStreet,
      progress,
      lonLat,
      bearingDeg,
      // Use the same simulated clock as the pickup ETA and the hold countdown.
      pickupClosesAt: Math.round(nowMs + 1000 * (dwellEndPhase - t + (t >= dwellEndPhase ? LOOP_CYCLE_SEC : 0))),
      etaMin,
      etaText: etaMin === 0 ? `Đang đón tại ${pickupStationShort}` : `~${etaMin} phút tới ${pickupStationShort}`,
      capacity,
      onboardCount,
      occupied,
      freeSeats,
      pickupStationShort,
      isFull: freeSeats <= 0,
      matchesUserDirection:
        (originCampus === 'E' && destCampus === 'A') || (originCampus !== 'E' && destCampus === 'E'),
    };
  });

  vehicles.sort((a, b) => a.etaMin - b.etaMin);
  return {
    simulated: true,
    capacity,
    vehicles,
    upcomingDepartures: [
      {
        id: 'DEP-1',
        vehicleId: vehicles[0].id,
        label: vehicles[0].etaMin === 0 ? 'Đang đón · Khởi hành ngay' : `Chuyến tới · ~${vehicles[0].etaMin} phút`,
        etaMin: vehicles[0].etaMin,
        freeSeats: vehicles[0].freeSeats,
      },
      {
        id: 'DEP-2',
        vehicleId: vehicles[1].id,
        label: `Chuyến kế · ~${vehicles[1].etaMin} phút`,
        etaMin: vehicles[1].etaMin,
        freeSeats: vehicles[1].freeSeats,
      },
      {
        id: 'DEP-3',
        vehicleId: vehicles[0].id,
        label: `Lượt sau · ~${vehicles[0].etaMin + 15} phút`,
        etaMin: vehicles[0].etaMin + 15,
        freeSeats: Math.max(3, capacity - 5),
      },
    ],
  };
}

export function reserveFlexSeat({
  existingTicket = null,
  fleetVehicle,
  fromCampus,
  toCampus,
  viaV = false,
  slotLabel = '',
}) {
  if (existingTicket && (existingTicket.status === 'held' || existingTicket.status === 'boarded')) {
    if (
      (!fleetVehicle || existingTicket.vehicleId === fleetVehicle.id) &&
      existingTicket.from === fromCampus &&
      existingTicket.to === toCampus
    ) {
      return { ok: true, idempotent: true, ticket: existingTicket };
    }
  }
  if (!fleetVehicle) {
    return { ok: false, reason: 'Hãy chọn một xe FLEX hợp lệ.' };
  }
  if (fleetVehicle.freeSeats <= 0) {
    return {
      ok: false,
      reason: `Xe ${fleetVehicle.id} đã hết chỗ đón tại ${fleetVehicle.pickupStationShort || 'trạm'} (${fleetVehicle.occupied}/${fleetVehicle.capacity} chỗ). Hãy chọn xe kế tiếp.`,
    };
  }
  const stops =
    fromCampus === 'E' && toCampus === 'A'
      ? ['E', 'A']
      : fromCampus === 'V' && toCampus === 'E'
        ? ['V', 'E']
        : viaV
          ? ['A', 'V', 'E']
          : ['A', 'E'];

  const suffix = fleetVehicle.id.endsWith('02') ? '02' : '01';
  const code = `FLEX-${fromCampus}${toCampus}-${suffix}`;
  return {
    ok: true,
    idempotent: false,
    ticket: {
      code,
      vehicleId: fleetVehicle.id,
      plate: fleetVehicle.plate,
      from: fromCampus,
      to: toCampus,
      stops,
      pickupName: stations[fromCampus]?.name || `Trạm ${fromCampus}`,
      pickupAddress: stations[fromCampus]?.address || '',
      dropName: stations[toCampus]?.name || `Trạm ${toCampus}`,
      dropAddress: stations[toCampus]?.address || '',
      etaText: slotLabel || fleetVehicle.etaText,
      capacity: fleetVehicle.capacity,
      status: 'held',
    },
  };
}

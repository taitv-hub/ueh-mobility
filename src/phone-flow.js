import { rooms, stations, parking, vehicles, FLEX_SEAT_CAPACITY } from './data.js';
import { book, scanTicket } from './flex.js';
import { getFlexFleetSnapshot, reserveFlexSeat } from './flex-fleet.js';
import { scanVehicle, returnVehicle } from './scooter.js';
import { planCampusRoute } from './campus-nav.js?v=20261217-campus-link';

export const slots = ['08:00–08:15', '08:30–08:45', '09:00–09:15'];
export const roomById = (id) => rooms.find((x) => x.id === id);

const normalizeMode = (m) => (m === 'ebike' || m === 'scooter' ? 'ebike' : 'flex');

export const initial = () => ({
  step: 0,
  maxStep: 0,
  origin: 'E302',
  dest: 'A.201',
  mode: 'flex',
  busId: 'FLEX-01',
  access: 'auto',
  slot: slots[0],
  booking: [],
  ticket: null,
  ride: null,
  atDrop: false,
  notice: '',
});

const fail = (s, notice) => ({ ...s, notice });

export function details(s) {
  const origin = roomById(s.origin) || rooms.find((r) => r.campus === 'E');
  const dest = roomById(s.dest) || rooms.find((r) => r.campus !== origin.campus);
  const from = origin.campus;
  const to = dest.campus;
  const mode = normalizeMode(s.mode);
  const flex = mode === 'flex';
  const vehicle = vehicles.find((v) => v.campus === from) || vehicles[from === 'E' ? 0 : 1];
  const activeTickets =
    s.ticket && (s.ticket.status === 'held' || s.ticket.status === 'boarded') ? [s.ticket] : [];
  const fleet = getFlexFleetSnapshot({
    originCampus: from,
    destCampus: to,
    activeTickets,
    capacity: FLEX_SEAT_CAPACITY,
  });
  const chosenBus = fleet.vehicles.find((b) => b.id === s.busId) || fleet.vehicles[0];
  const ticketCode = s.ticket?.code || `FLEX-${from}${to}-${chosenBus.id.endsWith('02') ? '02' : '01'}`;
  const pickup = flex ? stations[from].name : `${parking[from].id} (${vehicle.id})`;
  const drop = flex ? stations[to].name : parking[to].id;
  const navOut = planCampusRoute({
    roomId: origin,
    direction: 'from_room',
    transportMode: mode,
    accessPreference: s.access,
  });
  const navIn = planCampusRoute({
    roomId: dest,
    direction: 'to_room',
    transportMode: mode,
    accessPreference: s.access,
  });

  return {
    origin,
    dest,
    from,
    to,
    mode,
    flex,
    vehicle,
    fleet,
    chosenBus,
    pickup,
    drop,
    lot: parking[to],
    originLot: parking[from],
    slot: s.slot,
    ticketCode,
    pickupLabel: flex ? stations[from].address : vehicle.location,
    dropLabel: flex ? stations[to].address : parking[to].vehicle,
    available: chosenBus.freeSeats,
    onboardCount: chosenBus.onboardCount,
    capacity: FLEX_SEAT_CAPACITY,
    navOut,
    navIn,
  };
}

export function advance(s, event, value) {
  const d = details(s);
  const next = (step, extra = {}) => {
    const merged = { ...s, step, notice: '', ...extra };
    merged.maxStep = Math.max(merged.maxStep ?? 0, step);
    return merged;
  };

  if (event === 'reset') return initial();

  // Back hợp lý ở mọi bước (1..5): giữ nguyên phòng đích, không mất vé hay lượt thuê đang có
  if (event === 'back' && s.step > 0) {
    return { ...s, step: s.step - 1, notice: '' };
  }

  // Điều hướng trực tiếp theo lịch sử trình duyệt (Browser Back / Forward) trong phạm vi bước đã mở khóa
  if (event === 'goStep') {
    const target = Number(value);
    if (Number.isInteger(target) && target >= 0 && target <= (s.maxStep ?? s.step)) {
      return { ...s, step: target, notice: '' };
    }
    return s;
  }

  if (event === 'room' && s.step === 0 && roomById(value) && d.from !== roomById(value).campus) {
    return { ...s, step: 0, maxStep: 0, dest: value, booking: [], ticket: null, ride: null, atDrop: false, notice: '' };
  }
  if (event === 'start' && s.step === 0 && roomById(value)) {
    const start = roomById(value);
    const nextDest =
      start.campus === d.to
        ? (start.campus === 'A' ? roomById('E302') : roomById('A.201')).id
        : s.dest;
    return { ...s, step: 0, maxStep: 0, origin: value, dest: nextDest, booking: [], ticket: null, ride: null, atDrop: false, notice: '' };
  }
  if (event === 'compare' && s.step === 0) return next(1);

  // Đổi phương tiện tại bước 1 (kể cả sau khi đã Back về từ bước sau):
  // giữ nguyên phòng đi & phòng đến, làm sạch trạng thái chặng xe tạm thời để đi tiếp không bị kẹt
  if (event === 'mode' && s.step === 1 && ['flex', 'ebike', 'scooter'].includes(value)) {
    const newMode = normalizeMode(value);
    if (newMode === d.mode) return s;
    return {
      ...s,
      step: 1,
      maxStep: 1,
      mode: newMode,
      atDrop: false,
      ride: newMode === 'flex' ? null : s.ride?.status === 'returned' ? null : s.ride,
      notice: '',
    };
  }
  if (event === 'bus' && s.step === 1 && ['FLEX-01', 'FLEX-02'].includes(value)) {
    if (s.busId === value) return s;
    // Nếu đổi sang xe FLEX khác khi vé cũ chưa lên xe, cho phép đặt lại trên xe mới
    const keepTicket = s.ticket?.status === 'boarded';
    return {
      ...s,
      step: 1,
      busId: value,
      booking: keepTicket ? s.booking : [],
      ticket: keepTicket ? s.ticket : null,
      atDrop: keepTicket ? s.atDrop : false,
      notice: '',
    };
  }
  if (event === 'slot' && s.step === 1 && slots.includes(value)) {
    return next(1, { slot: value });
  }
  if (event === 'access' && ['auto', 'lift', 'stairs'].includes(value)) {
    return next(s.step, { access: value });
  }

  if (event === 'confirm' && s.step === 1) {
    if (!d.flex) {
      // Nếu từng trả xe rồi Back về bước 1 để đi lại, mở lượt xe mới sạch sẽ
      const cleanRide = s.ride?.status === 'returned' ? null : s.ride;
      return next(2, { ride: cleanRide, atDrop: cleanRide ? s.atDrop : false });
    }
    // Nếu vé cũ đã kết thúc (alighted) rồi người dùng Back về bước 1 bấm giữ chỗ mới -> tạo vé mới
    const reusableTicket =
      s.ticket && (s.ticket.status === 'held' || s.ticket.status === 'boarded') ? s.ticket : null;
    const seatRes = reserveFlexSeat({
      existingTicket: reusableTicket,
      fleetVehicle: d.chosenBus,
      fromCampus: d.from,
      toCampus: d.to,
      slotLabel: s.slot,
    });
    if (!seatRes.ok) return fail(s, seatRes.reason);
    if (seatRes.idempotent && s.booking.length > 0) {
      return next(2, { ticket: seatRes.ticket, booking: s.booking });
    }
    const result = book(
      [],
      { from: d.from, to: d.to, code: seatRes.ticket.code, vehicleId: seatRes.ticket.vehicleId, maxDelay: 5 },
      FLEX_SEAT_CAPACITY
    );
    return result.ok
      ? next(2, { booking: result.bookings, ticket: seatRes.ticket, atDrop: false })
      : fail(s, result.reason);
  }

  if (event === 'board' && s.step === 2) {
    if (d.flex) {
      // Nếu đã lên xe hoặc đã xuống xe mà người dùng chỉ Back về xem lại vé rồi bấm Tiếp tục (không truyền mã tay mới)
      if (!value && (s.booking[0]?.status === 'boarded' || s.booking[0]?.status === 'alighted')) {
        return next(3);
      }
      const booking = s.booking.map((x) => ({ ...x }));
      const codeToScan = value !== undefined ? String(value).trim() : d.ticketCode;
      const result = scanTicket(booking, codeToScan);
      return result.ok
        ? next(3, { booking, ticket: s.ticket ? { ...s.ticket, status: 'boarded' } : null })
        : fail(s, result.reason);
    }
    if (!value && (s.ride?.status === 'riding' || s.ride?.status === 'returned')) {
      return next(3);
    }
    const result = scanVehicle(value !== undefined ? value : d.vehicle.code);
    if (!result.ok) return fail(s, result.reason);
    if (result.vehicle.campus && result.vehicle.campus !== d.from) {
      return fail(s, `Mã ${result.vehicle.code} thuộc bãi Cơ sở ${result.vehicle.campus}, không ở Cơ sở ${d.from}.`);
    }
    return next(3, {
      ride: { status: 'riding', campus: d.to, room: s.dest, vehicle: result.vehicle },
      atDrop: false,
    });
  }

  if (event === 'reach' && s.step === 3 && !s.atDrop) return next(3, { atDrop: true });

  if (event === 'drop' && s.step === 3 && s.atDrop) {
    if (d.flex) {
      // Idempotent khi người dùng đã xuống xe ở bước 4 rồi bấm Back về bước 3 xem lại bản đồ và bấm tiếp tục
      if (s.booking[0]?.status === 'alighted') return next(4);
      if (s.booking[0]?.status !== 'boarded') return fail(s, 'Hãy xác nhận lên xe trước khi xuống trạm.');
      return next(4, {
        booking: s.booking.map((b) => ({ ...b, status: 'alighted' })),
        ticket: s.ticket ? { ...s.ticket, status: 'alighted' } : null,
      });
    }
    const targetLot = value ?? d.lot.id;
    if (s.ride?.status === 'returned') {
      if (d.lot.id !== targetLot) {
        return fail(s, `Bãi này chưa được phép trả cho hành trình tới Cơ sở ${d.to}. Hãy trả đúng tại ${d.lot.id}.`);
      }
      return next(4);
    }
    const result = returnVehicle(s.ride, targetLot);
    return result.ok ? next(4, { ride: result.ride }) : fail(s, result.reason);
  }

  if (event === 'finish' && s.step === 4) return next(5);
  return s;
}

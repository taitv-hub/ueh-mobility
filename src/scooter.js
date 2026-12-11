import { parking, vehicles } from './data.js';

export function scanVehicle(code) {
  const cleaned = String(code || '').trim().toUpperCase();
  const vehicle = vehicles.find(
    (v) => v.code.toUpperCase() === cleaned || (v.legacyCodes || []).some((c) => c.toUpperCase() === cleaned)
  );
  return vehicle
    ? { ok: true, vehicle }
    : { ok: false, reason: 'Mã xe đạp điện không hợp lệ. Hãy thử mã mẫu UEH-EB-01 hoặc UEH-EB-02.' };
}

export function returnVehicle(ride, lot) {
  if (!ride || ride.status !== 'riding') {
    return { ok: false, reason: 'Chưa có lượt xe đạp điện đang chạy.' };
  }
  if (parking[ride.campus]?.id !== lot) {
    return {
      ok: false,
      reason: `Bãi này chưa được phép trả cho hành trình tới Cơ sở ${ride.campus}. Hãy trả đúng tại ${parking[ride.campus]?.id}.`,
    };
  }
  return { ok: true, ride: { ...ride, status: 'returned', returnedLot: lot } };
}

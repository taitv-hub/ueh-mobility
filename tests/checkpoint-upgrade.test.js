import test from 'node:test';
import assert from 'node:assert/strict';
import { rooms, roomById, vehicles, FLEX_SEAT_CAPACITY } from '../src/data.js';
import {
  CAMPUS_A_VOIDS,
  campusALocalToLonLat,
  campusALonLatToLocal,
  campusELocalToMeters,
  campusELocalToViewerNorm,
  planCampusRoute,
} from '../src/campus-nav.js';
import { getFlexFleetSnapshot, reserveFlexSeat } from '../src/flex-fleet.js';
import { osmCorridor } from '../src/data/osm-corridor.js';

function segmentCrossesInteriorOfRect(a, b, [rx1, ry1, rx2, ry2]) {
  // Lấy mẫu dày dọc đoạn thẳng để chắc chắn không cắt xuyên lõi khoảng thông tầng
  const samples = 24;
  for (let i = 1; i < samples; i++) {
    const t = i / samples;
    const x = a[0] + (b[0] - a[0]) * t;
    const y = a[1] + (b[1] - a[1]) * t;
    if (x > rx1 + 0.15 && x < rx2 - 0.15 && y > ry1 + 0.15 && y < ry2 - 0.15) {
      return true;
    }
  }
  return false;
}

test('Registry bỏ A.405 bịa, phân biệt đúng A.201 (Phòng học) và A.203 (Ban Quản trị Hạ tầng)', () => {
  assert.equal(roomById('A.405'), null);
  const a201 = roomById('A.201');
  const a203 = roomById('A.203');
  assert.ok(a201);
  assert.equal(a201.purpose, 'Phòng học');
  assert.equal(a201.category, 'classroom');
  assert.ok(a203);
  assert.equal(a203.purpose, 'Ban Quản trị Hạ tầng');
  assert.equal(a203.category, 'office');
  assert.ok(vehicles.every((v) => v.kind === 'ebike' && v.id.startsWith('EB-')));
});

test('Campus E: E302 (tầng 3) bắt buộc đi cầu thang vì thang máy chỉ dừng 0,4,5,6; tầng 7 chỉ đi CT1', () => {
  const e302Out = planCampusRoute({ roomId: 'E302', direction: 'from_room', transportMode: 'flex', accessPreference: 'lift' });
  assert.equal(e302Out.ok, true);
  assert.equal(e302Out.usedLift, false);
  assert.match(e302Out.coreId, /^CT[12]$/);
  assert.match(e302Out.fallbackReason, /0, 4, 5, 6/);

  const e302In = planCampusRoute({ roomId: 'E302', direction: 'to_room', transportMode: 'ebike', accessPreference: 'lift' });
  assert.equal(e302In.usedLift, false);
  const endPt = e302In.pathsByFloor[3].at(-1);
  assert.ok(Math.hypot(endPt[0] - 4.2, endPt[1] - 2.62) < 1.5 || Math.hypot(endPt[0] - 5.38, endPt[1] - 4.6) < 0.1);

  const e501Lift = planCampusRoute({ roomId: 'E501', direction: 'to_room', transportMode: 'flex', accessPreference: 'lift' });
  assert.equal(e501Lift.usedLift, true);
  assert.equal(e501Lift.coreId, 'LIFT');

  const e701 = planCampusRoute({ roomId: 'E701', direction: 'to_room', transportMode: 'flex', accessPreference: 'lift' });
  assert.equal(e701.usedLift, false);
  assert.equal(e701.coreId, 'CT1');
});

test('Campus A: tuyến tới cửa A.201, A.203, A.302 hỗ trợ cả hai chiều, thang máy/cầu thang và không cắt xuyên sân thông tầng', () => {
  for (const roomId of ['A.201', 'A.203', 'A.210', 'A.217', 'A.302', 'A.303']) {
    for (const dir of ['to_room', 'from_room']) {
      for (const pref of ['lift', 'stairs']) {
        const res = planCampusRoute({ roomId, direction: dir, transportMode: 'flex', accessPreference: pref });
        assert.equal(res.ok, true);
        assert.equal(res.usedLift, pref === 'lift');
        for (const pts of Object.values(res.pathsByFloor)) {
          for (let i = 1; i < pts.length; i++) {
            assert.equal(
              segmentCrossesInteriorOfRect(pts[i - 1], pts[i], CAMPUS_A_VOIDS.mainCourtyard),
              false,
              `Tuyến ${roomId} (${dir}, ${pref}) không được cắt sân thông tầng lớn`
            );
            assert.equal(
              segmentCrossesInteriorOfRect(pts[i - 1], pts[i], CAMPUS_A_VOIDS.smallAtrium),
              false,
              `Tuyến ${roomId} (${dir}, ${pref}) không được cắt giếng trời nhỏ`
            );
          }
        }
      }
    }
  }
  const a201In = planCampusRoute({ roomId: 'A.201', direction: 'to_room', transportMode: 'flex', accessPreference: 'lift' });
  assert.deepEqual(a201In.pathsByFloor[2].at(-1), [38.78, 11.2]);
});

test('Phép đổi tọa độ Campus A (WGS84 ↔ mét) và Campus E (3 hệ) tách biệt, chính xác', () => {
  const sampleXY = [38.78, 11.2];
  const lonLat = campusALocalToLonLat(sampleXY);
  const roundTrip = campusALonLatToLocal(lonLat);
  assert.ok(Math.hypot(roundTrip[0] - sampleXY[0], roundTrip[1] - sampleXY[1]) < 0.05);

  const metersE = campusELocalToMeters([5.1, 3.6]);
  assert.deepEqual(metersE, [0, 0]);
  const normE = campusELocalToViewerNorm([5.175, 3.7], 3);
  assert.ok(normE.x > 45 && normE.x < 55 && normE.y > 45 && normE.y < 55);
});

test('Đội xe FLEX-01 & FLEX-02 (12 ghế/xe): không nhầm 2 xe = 2 chỗ, giữ chỗ idempotent và từ chối khi đầy', () => {
  assert.equal(FLEX_SEAT_CAPACITY, 12);
  const snap1 = getFlexFleetSnapshot({ originCampus: 'E', destCampus: 'A', nowMs: Date.now() });
  assert.equal(snap1.vehicles.length, 2);
  assert.ok(snap1.vehicles.every((v) => v.capacity === 12));

  const bus = snap1.vehicles[0];
  const r1 = reserveFlexSeat({ existingTicket: null, fleetVehicle: bus, fromCampus: 'E', toCampus: 'A' });
  assert.equal(r1.ok, true);
  assert.equal(r1.idempotent, false);

  const r2 = reserveFlexSeat({ existingTicket: r1.ticket, fleetVehicle: bus, fromCampus: 'E', toCampus: 'A' });
  assert.equal(r2.ok, true);
  assert.equal(r2.idempotent, true);
  assert.equal(r2.ticket.code, r1.ticket.code);

  const fullBus = { ...bus, occupied: 12, freeSeats: 0, isFull: true };
  const rFull = reserveFlexSeat({ existingTicket: null, fleetVehicle: fullBus, fromCampus: 'E', toCampus: 'A' });
  assert.equal(rFull.ok, false);
});

test('Dữ liệu vector cục bộ có đủ tên đường trọng yếu và phân biệt địa chỉ trường với trạm FLEX', () => {
  const roadNames = new Set(osmCorridor.roads.map((r) => r.name));
  for (const required of ['Nguyễn Đình Chiểu', 'Phan Kế Bính', 'Phạm Ngọc Thạch', 'Nguyễn Văn Thủ', 'Điện Biên Phủ']) {
    assert.equal(roadNames.has(required), true, `Thiếu đường ${required}`);
  }
  const landmarkIds = new Set(osmCorridor.landmarks.map((l) => l.id));
  for (const id of ['CAMPUS_A', 'STATION_A', 'CAMPUS_E', 'STATION_E', 'TURTLE_LAKE']) {
    assert.equal(landmarkIds.has(id), true);
  }
});

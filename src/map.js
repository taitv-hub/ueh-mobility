import { roomsForCampus } from './data.js';
import {
  CAMPUS_A_CORES,
  CAMPUS_A_VOIDS,
  CAMPUS_E_RULES,
  planCampusRoute,
} from './campus-nav.js';

export function streetMap({ mode = 'flex', stops = [] } = {}) {
  const flex = mode === 'flex';
  const [first, last] = stops;
  const campusGate = (point) => flex && point?.id === 'E'
    ? `<span class="trip-stop-gate"><span>Cổng Cơ sở E:</span> ${point.campusAddress}</span>`
    : '';
  const pointLabel = (point) => `<b>${point?.name || ''}</b><span class="trip-stop-address">${point?.shortAddress || ''}</span>${campusGate(point)}`;
  return `
    <div class="trip-map-frame">
      <div id="osm-map" class="osm-map" aria-label="Bản đồ đường phố và lộ trình mô phỏng"></div>
      <button type="button" class="map-tool-btn trip-map-fit" data-map-cmd="fit">Khớp tuyến</button>
    </div>
    <div class="trip-map-stops">
      <div><span class="trip-stop-dot is-start" aria-hidden="true"></span><div><small>${flex ? 'ĐÓN' : 'NHẬN XE'}</small>${pointLabel(first)}</div></div>
      <div><span class="trip-stop-dot is-end" aria-hidden="true"></span><div><small>${flex ? 'XUỐNG' : 'TRẢ XE'}</small>${pointLabel(last)}</div></div>
    </div>
    ${flex ? `<div class="map-toolbar" role="toolbar" aria-label="Điều khiển bản đồ ngoài trời">
      <button type="button" class="map-tool-btn" data-map-cmd="follow-1">Theo FLEX-01</button>
      <button type="button" class="map-tool-btn" data-map-cmd="follow-2">Theo FLEX-02</button>
    </div>` : ''}
    <div class="osm-status" id="osm-status">Bản đồ đường phố có lớp vector cục bộ</div>
    <details class="trip-map-more">
      <summary>Hướng dẫn</summary>
      <ol class="road-steps" id="road-steps"></ol>
      <div class="map-foot-row">
        <a id="gmaps-ext-link" class="gmaps-link" href="https://www.google.com/maps" target="_blank" rel="noopener noreferrer">Mở Google Maps ↗</a>
      </div>
    </details>`;
}

function renderCampusESvg(room, nav, viewFloor, threeD) {
  const floor = viewFloor ?? room.floor;
  const boxes = CAMPUS_E_RULES.floorBoxesByFloor(floor);
  const path = nav.pathsByFloor[floor] || [];
  const tx = (x) => Math.round(28 + x * 41);
  const tz = (z) => Math.round(30 + z * 31);
  const tf = threeD ? 'transform="translate(34 14) skewX(-9) scale(.92 .92)"' : '';

  const roomsSvg = boxes
    .map((b) => {
      const [x1, z1, x2, z2] = b.box;
      const isTarget = b.id === room.id;
      const fill = isTarget ? '#fff1e8' : '#f3f7f8';
      const stroke = isTarget ? '#f26f33' : '#9bb6bc';
      return `<g>
        <rect x="${tx(x1)}" y="${tz(z1)}" width="${tx(x2) - tx(x1)}" height="${tz(z2) - tz(z1)}" rx="5" fill="${fill}" stroke="${stroke}" stroke-width="${isTarget ? 2.4 : 1.4}"/>
        <text x="${Math.round((tx(x1) + tx(x2)) / 2)}" y="${Math.round((tz(z1) + tz(z2)) / 2 + 4)}" text-anchor="middle" font-weight="${isTarget ? '600' : '500'}" font-size="11.5" fill="#102a30">${b.label}</text>
        <circle cx="${tx(b.door[0])}" cy="${tz(b.door[1])}" r="4.5" fill="${isTarget ? '#f26f33' : '#005e69'}"/>
      </g>`;
    })
    .join('');

  const liftServes = CAMPUS_E_RULES.liftStops.includes(floor);
  const liftCx = tx(6.55);
  const liftCy = tz(5.32);
  const coresSvg = `
    <g>
      <rect x="${tx(6.0)}" y="${tz(3.15)}" width="46" height="30" rx="5" fill="#e6f2f4" stroke="#005e69" stroke-width="1.4"/>
      <text x="${tx(6.55)}" y="${tz(3.66)}" text-anchor="middle" font-size="11" font-weight="600" fill="#00464f">CT1</text>
      ${
        floor < 7
          ? `<rect x="${tx(0.95)}" y="${tz(1.0)}" width="46" height="28" rx="5" fill="#e6f2f4" stroke="#005e69" stroke-width="1.4"/>
             <text x="${tx(1.5)}" y="${tz(1.48)}" text-anchor="middle" font-size="11" font-weight="600" fill="#00464f">CT2</text>
             <rect x="${liftCx - 35}" y="${liftCy - 12}" width="70" height="24" rx="5" fill="${liftServes ? '#eaf3f4' : '#f7eded'}" stroke="${liftServes ? '#005e69' : '#b87474'}" stroke-width="1.4"/>
             <text x="${liftCx}" y="${liftCy + 4}" text-anchor="middle" font-size="10.5" font-weight="600" fill="${liftServes ? '#00464f' : '#8b4242'}">${liftServes ? 'Thang máy' : 'Thang máy ×'}</text>`
          : ''
      }
      ${
        floor === 0
          ? `<rect x="${tx(13.5)}" y="${tz(6.6)}" width="24" height="38" rx="4" fill="#fff1e8" stroke="#f26f33" stroke-width="1.8"/>
             <text x="${tx(13.2)}" y="${tz(6.3)}" text-anchor="end" font-size="11" font-weight="600" fill="#b84814">Cổng 54 Nguyễn Văn Thủ</text>`
          : ''
      }
    </g>`;

  const poly =
    path.length >= 2
      ? `<polyline points="${path.map(([x, z]) => `${tx(x)},${tz(z)}`).join(' ')}" fill="none" stroke="#005e69" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="9 5" marker-end="url(#nav-arrow)"/>
         <circle cx="${tx(path[0][0])}" cy="${tz(path[0][1])}" r="5.8" fill="#ffffff" stroke="#005e69" stroke-width="2.8"/>
         <circle cx="${tx(path[path.length - 1][0])}" cy="${tz(path[path.length - 1][1])}" r="6.5" fill="#f26f33" stroke="#ffffff" stroke-width="2"/>`
      : '';

  return `<svg viewBox="0 0 650 315" role="img" aria-label="Sơ đồ Cơ sở E tầng ${floor} từ ${nav.coreLabel} tới ${room.door}">
    <defs>
      <marker id="nav-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
        <path d="M 0 1 L 9 5 L 0 9 z" fill="#005e69"/>
      </marker>
    </defs>
    <rect width="650" height="315" fill="#f4f7f8"/>
    <g ${tf}>
      <rect x="24" y="24" width="${floor === 0 ? 575 : 435}" height="${floor === 0 ? 268 : 245}" rx="10" fill="#ffffff" stroke="#c7d6da" stroke-width="2"/>
      ${floor === 0 ? `<rect x="598" y="18" width="38" height="278" rx="6" fill="#e5eef0"/><text transform="translate(621 162) rotate(-90)" text-anchor="middle" font-size="10.5" font-weight="600" fill="#476168">ĐƯỜNG NGUYỄN VĂN THỦ</text>` : ''}
      ${roomsSvg}
      ${coresSvg}
      ${poly}
    </g>
  </svg>`;
}

function renderCampusASvg(room, nav, viewFloor, threeD) {
  const floor = viewFloor ?? room.floor;
  const campusRooms = roomsForCampus('A').filter((r) => r.floor === floor);
  const path = nav.pathsByFloor[floor] || [];
  // Campus A X: -2..72 (span 74), Y: -4..44 (span 48). Y+ goes UP on PDF!
  const tx = (x) => Math.round(32 + (x + 2) * 7.85);
  const ty = (y) => Math.round(274 - (y + 3.5) * 5.35);
  const tf = threeD ? 'transform="translate(32 14) skewX(-9) scale(.92 .92)"' : '';

  const [mcX1, mcY1, mcX2, mcY2] = CAMPUS_A_VOIDS.mainCourtyard;
  const [saX1, saY1, saX2, saY2] = CAMPUS_A_VOIDS.smallAtrium;

  const roomsSvg = campusRooms
    .map((r) => {
      const [x1, y1, x2, y2] = r.box;
      const isTarget = r.id === room.id;
      const rx = tx(x1);
      const ry = ty(y2);
      const rw = Math.max(24, tx(x2) - tx(x1));
      const rh = Math.max(18, ty(y1) - ty(y2));
      return `<g>
        <rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" rx="4" fill="${isTarget ? '#fff1e8' : '#f3f7f8'}" stroke="${isTarget ? '#f26f33' : '#9bb6bc'}" stroke-width="${isTarget ? 2.4 : 1.4}"/>
        <text x="${Math.round(rx + rw / 2)}" y="${Math.round(ry + rh / 2 + 4)}" text-anchor="middle" font-size="11" font-weight="${isTarget ? '600' : '500'}" fill="#102a30">${r.id}</text>
        <circle cx="${tx(r.doorXY[0])}" cy="${ty(r.doorXY[1])}" r="4.5" fill="${isTarget ? '#f26f33' : '#005e69'}"/>
      </g>`;
    })
    .join('');

  // Offset core label badges into adjacent open lobby/void pockets so labels never collide with room boxes (A.203, A.303, A.201)
  const coreLabelOffsets = {
    A_LIFT: { dx: 24, dy: -2, w: 68 },
    A_STAIR_SOUTH: { dx: 24, dy: 2, w: 46 },
    A_STAIR_NW: { dx: -28, dy: -2, w: 44 },
    A_STAIR_NE: { dx: 22, dy: 0, w: 46 },
  };

  const coresSvg = Object.values(CAMPUS_A_CORES)
    .filter((c) => c.floors.includes(floor))
    .map((c) => {
      const cx = tx(c.point[0]);
      const cy = ty(c.point[1]);
      const isLift = c.kind === 'lift';
      const rawTag = isLift ? 'Thang máy' : c.planLabels[floor] || 'Cầu thang';
      const shortTag = isLift ? 'Thang máy' : rawTag.replace(/\s*\([^)]*\)/, '');
      const off = coreLabelOffsets[c.id] || { dx: 0, dy: 0, w: isLift ? 68 : 46 };
      const bx = cx + off.dx;
      const by = cy + off.dy;
      return `<g>
        <circle cx="${cx}" cy="${cy}" r="3.5" fill="${isLift ? '#005e69' : '#3a6b72'}"/>
        <rect x="${bx - off.w / 2}" y="${by - 11}" width="${off.w}" height="22" rx="5" fill="${isLift ? '#e6f3f5' : '#eef5f6'}" stroke="${isLift ? '#005e69' : '#6c9298'}" stroke-width="1.3"/>
        <text x="${bx}" y="${by + 4}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#00464f">${shortTag}</text>
      </g>`;
    })
    .join('');

  const poly =
    path.length >= 2
      ? `<polyline points="${path.map(([x, y]) => `${tx(x)},${ty(y)}`).join(' ')}" fill="none" stroke="#005e69" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="9 5" marker-end="url(#nav-arrow-a)"/>
         <circle cx="${tx(path[0][0])}" cy="${ty(path[0][1])}" r="5.8" fill="#ffffff" stroke="#005e69" stroke-width="2.8"/>
         <circle cx="${tx(path[path.length - 1][0])}" cy="${ty(path[path.length - 1][1])}" r="6.5" fill="#f26f33" stroke="#ffffff" stroke-width="2"/>`
      : '';

  return `<svg viewBox="0 0 650 315" role="img" aria-label="Sơ đồ Cơ sở A tầng ${floor} tới ${room.door}">
    <defs>
      <marker id="nav-arrow-a" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
        <path d="M 0 1 L 9 5 L 0 9 z" fill="#005e69"/>
      </marker>
    </defs>
    <rect width="650" height="315" fill="#f4f7f8"/>
    <g ${tf}>
      <rect x="${tx(-1)}" y="${ty(43.5)}" width="${tx(71.8) - tx(-1)}" height="${ty(-2.5) - ty(43.5)}" rx="9" fill="#ffffff" stroke="#c7d6da" stroke-width="2"/>
      <rect x="${tx(0)}" y="${ty(43.2)}" width="${tx(23.4) - tx(0)}" height="${ty(7.8) - ty(43.2)}" rx="4" fill="#f7f9fa" stroke="#cfdbe0" stroke-dasharray="4 3"/>
      <text x="${tx(11.2)}" y="${ty(25)}" text-anchor="middle" font-size="10.5" font-weight="500" fill="#60787e">${floor === 0 ? 'KHU VP TRỆT' : 'HỘI TRƯỜNG A.116'}</text>
      <rect x="${tx(mcX1)}" y="${ty(mcY2)}" width="${tx(mcX2) - tx(mcX1)}" height="${ty(mcY1) - ty(mcY2)}" fill="#eaf2f3" stroke="#9ab6bc" stroke-dasharray="4 3"/>
      <text x="${tx((mcX1 + mcX2) / 2)}" y="${ty((mcY1 + mcY2) / 2) + 3}" text-anchor="middle" font-size="9.5" font-weight="600" fill="#47686e">SÂN THÔNG TẦNG</text>
      ${
        floor > 0
          ? `<rect x="${tx(saX1)}" y="${ty(saY2)}" width="${tx(saX2) - tx(saX1)}" height="${ty(saY1) - ty(saY2)}" fill="#eaf2f3" stroke="#9ab6bc" stroke-dasharray="3 3"/>`
          : ''
      }
      ${roomsSvg}
      ${coresSvg}
      <text x="${tx(26)}" y="305" text-anchor="middle" font-size="10.5" font-weight="600" fill="#00464f">CỔNG 59C NGUYỄN ĐÌNH CHIỂU ↓</text>
      <text transform="translate(15 ${ty(24)}) rotate(-90)" text-anchor="middle" font-size="10" font-weight="600" fill="#00464f">← CỔNG 17 PHẠM NGỌC THẠCH · A-P1</text>
      ${poly}
    </g>
  </svg>`;
}

export function indoorMap(room, access = 'Thang máy', threeD = false, opts = {}) {
  const nav =
    opts.nav ||
    planCampusRoute({
      roomId: room,
      direction: opts.direction || 'to_room',
      transportMode: opts.transportMode || 'flex',
      accessPreference: access === 'Cầu thang' ? 'stairs' : access === 'Thang máy' ? 'lift' : 'auto',
    });
  const floor = opts.viewFloor ?? room.floor;
  const svg =
    room.campus === 'E'
      ? renderCampusESvg(room, nav, floor, threeD)
      : renderCampusASvg(room, nav, floor, threeD);
  const floorTitle = floor === 0 ? 'TẦNG TRỆT' : `TẦNG ${floor}`;
  return `<div class="map-label">SƠ ĐỒ ${room.campus === 'A' ? 'CƠ SỞ A' : 'CƠ SỞ E'} · ${floorTitle} · ${nav.coreLabel.toUpperCase()} ${threeD ? '· PHỐI CẢNH' : ''}</div>
    <div class="indoor-svg-frame">${svg}</div>
    <p class="map-note">Đích: <b>${room.door}</b> (${room.purpose || room.provenance}) · Lối lên: ${access} (${nav.coreLabel}).</p>`;
}

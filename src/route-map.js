import { stations, parking, campuses } from './data.js';
import { osmCorridor } from './data/osm-corridor.js';
import { getFlexFleetSnapshot, subscribeFlexFleet } from './flex-fleet.js';
import { scenePanel } from './journey.js';
import { roadWorld, playScene } from './scene.js';

const ll = ([lon, lat]) => [lat, lon];

function renderLocalVectorBasemap(map) {
  const vectorGroup = L.layerGroup().addTo(map);

  // 1. Công viên & mặt nước (Hồ Con Rùa, Công viên Lê Văn Tám)
  for (const park of osmCorridor.parks || []) {
    if (park.pts.length >= 3) {
      L.polygon(park.pts.map(ll), {
        color: '#b5d2b8',
        weight: 1,
        fillColor: '#d7ead4',
        fillOpacity: 0.65,
        interactive: false,
      }).addTo(vectorGroup);
    }
  }
  for (const water of osmCorridor.waters || []) {
    if (water.pts.length >= 3) {
      L.polygon(water.pts.map(ll), {
        color: '#5fa3b8',
        weight: 1.5,
        fillColor: '#8ecae0',
        fillOpacity: 0.85,
        interactive: false,
      }).addTo(vectorGroup);
    }
  }
  if (osmCorridor.campusA?.turtleLakeLonLat) {
    L.polygon(osmCorridor.campusA.turtleLakeLonLat.map(ll), {
      color: '#3f8ea8',
      weight: 1.8,
      fillColor: '#79bfd8',
      fillOpacity: 0.9,
    })
      .bindTooltip('Hồ Con Rùa (Công trường Quốc Tế)', { direction: 'top' })
      .addTo(vectorGroup);
  }

  // 2. Mạng đường phố OSM đã cache cục bộ (luôn đọc được kể cả khi tile online bị chặn)
  const majorLabelCandidates = new Map();
  for (const road of osmCorridor.roads || []) {
    const style =
      road.tier === 1
        ? { color: '#ffffff', weight: 7.5, opacity: 0.96 }
        : road.tier === 2
          ? { color: '#fbfcfa', weight: 6.0, opacity: 0.94 }
          : road.tier === 3
            ? { color: '#f6f8f4', weight: 4.5, opacity: 0.9 }
            : { color: '#eef2eb', weight: 2.8, opacity: 0.82 };
    // Viền đường nhẹ để nổi rõ trên nền
    if (road.tier <= 3) {
      L.polyline(road.pts.map(ll), {
        color: '#cad6cb',
        weight: style.weight + 2,
        opacity: 0.85,
        interactive: false,
      }).addTo(vectorGroup);
    }
    L.polyline(road.pts.map(ll), { ...style, interactive: false }).addTo(vectorGroup);

    if (
      road.name &&
      [
        'Nguyễn Đình Chiểu',
        'Phan Kế Bính',
        'Phạm Ngọc Thạch',
        'Nguyễn Văn Thủ',
        'Điện Biên Phủ',
        'Pasteur',
        'Hai Bà Trưng',
        'Võ Thị Sáu',
        'Trần Quốc Thảo',
        'Công trường Quốc Tế',
      ].includes(road.name)
    ) {
      const mid = road.pts[Math.floor(road.pts.length / 2)];
      const prev = majorLabelCandidates.get(road.name);
      if (!prev || road.pts.length > prev.len) {
        majorLabelCandidates.set(road.name, { pt: mid, len: road.pts.length });
      }
    }
  }

  // 3. Nhãn tên đường cố định trên lớp vector cục bộ
  for (const [streetName, info] of majorLabelCandidates.entries()) {
    L.marker(ll(info.pt), {
      interactive: false,
      icon: L.divIcon({
        className: 'street-name-chip',
        html: `<span>${streetName}</span>`,
        iconSize: [120, 18],
        iconAnchor: [60, 9],
      }),
    }).addTo(vectorGroup);
  }

  // 4. Footprint thật của Cơ sở A (từ site_coordinates.json) & Cơ sở E
  if (osmCorridor.campusA?.buildingLonLat) {
    L.polygon(osmCorridor.campusA.buildingLonLat.map(ll), {
      color: '#1b634e',
      weight: 2,
      fillColor: '#9fd0b8',
      fillOpacity: 0.68,
    })
      .bindTooltip('Tòa nhà UEH Cơ sở A · 59C Nguyễn Đình Chiểu / 17 Phạm Ngọc Thạch', { direction: 'top' })
      .addTo(vectorGroup);
  }
  L.circleMarker(ll(campuses.E.lonLat), {
    radius: 11,
    color: '#1b634e',
    weight: 2,
    fillColor: '#9fd0b8',
    fillOpacity: 0.72,
  })
    .bindTooltip('Tòa nhà UEH Cơ sở E · 54 Nguyễn Văn Thủ (khác Trạm FLEX E 06 Phan Kế Bính)', { direction: 'left' })
    .addTo(vectorGroup);

  return vectorGroup;
}

export function mountRoute(sample, mode, stops, done, extra = {}) {
  const el = document.querySelector('#osm-map');
  const status = document.querySelector('#osm-status');
  const list = document.querySelector('#road-steps');
  if (!el || !globalThis.L) return () => {};

  const map = L.map(el, { zoomControl: true, scrollWheelZoom: false, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false }).setView([10.7862, 106.6968], 15);
  map.attributionControl.setPrefix(false);
  map.attributionControl.addAttribution('© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> (ODbL)');
  renderLocalVectorBasemap(map);

  // Thử nạp gạch OSM mờ phía dưới; nếu offline hoặc lỗi tile, lớp vector cục bộ ở trên vẫn đầy đủ tên đường & mốc
  let tileFailed = false;
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    opacity: 0.34,
  }).addTo(map);
  tiles.on('tileerror', () => {
    if (!tileFailed) {
      tileFailed = true;
      tiles.setOpacity(0);
      el.dataset.basemap = 'local-vector-fallback';
    }
  });

  if (!sample?.geometry?.coordinates?.length) {
    status.textContent = 'Chưa có dữ liệu tuyến cho hành trình này.';
    return () => map.remove();
  }

  const coords = sample.geometry.coordinates;
  const a = coords[0];
  const b = coords[coords.length - 1];
  const isFlex = mode === 'flex';
  const startCampus = stops[0];
  const endCampus = stops[stops.length - 1];

  // Minh họa mật độ giao thông mô phỏng trên một đoạn Điện Biên Phủ / Nguyễn Đình Chiểu
  if (coords.length > 10) {
    const midStart = Math.floor(coords.length * 0.35);
    const midEnd = Math.min(coords.length, Math.floor(coords.length * 0.62));
    L.polyline(coords.slice(midStart, midEnd).map(ll), {
      color: '#e59a3c',
      weight: 10,
      opacity: 0.45,
    })
      .bindTooltip('Mật độ giao thông đông vừa · Dữ liệu mô phỏng', { sticky: true })
      .addTo(map);
  }

  const line = L.geoJSON(sample.geometry, {
    style: { color: isFlex ? '#146c54' : '#c96533', weight: 6.5, opacity: 0.96 },
  }).addTo(map);

  const fitRoute = () => map.fitBounds(line.getBounds(), { paddingTopLeft: [46, 32], paddingBottomRight: [58, 40], maxZoom: 16, animate: false });
  fitRoute();

  // Ghim phân biệt rõ CỔNG TRƯỜNG và TRẠM XE / BÃI XE ĐẠP ĐIỆN
  const pin = (lonLat, label, bg = '#173f35', permanent = true, tipOptions = {}) =>
    L.circleMarker(ll(lonLat), {
      radius: 7,
      color: '#fff',
      weight: 2.2,
      fillColor: bg,
      fillOpacity: 1,
    })
      .bindTooltip(label, { permanent, direction: 'auto', className: 'map-pin-tip', ...tipOptions })
      .addTo(map);

  const firstLabel = isFlex
    ? `${stations[startCampus].name} (${startCampus === 'E' ? '06 Phan Kế Bính' : startCampus === 'A' ? 'Đ/d 138B NĐC' : '115 TQT'})`
    : `${parking[startCampus].name} (${startCampus === 'E' ? '54 Nguyễn Văn Thủ' : '17 Phạm Ngọc Thạch'})`;
  const lastLabel = isFlex
    ? `${stations[endCampus].name} (${endCampus === 'A' ? 'Đ/d 138B NĐC' : '06 Phan Kế Bính'})`
    : `${parking[endCampus].name} (${endCampus === 'A' ? '17 Phạm Ngọc Thạch' : '54 Nguyễn Văn Thủ'})`;

  const compactStart = isFlex ? `Đón · ${startCampus}` : parking[startCampus].id;
  const compactEnd = isFlex ? `Xuống · ${endCampus}` : parking[endCampus].id;
  pin(a, compactStart, '#005e69', true, { direction: 'top', offset: [0,-14] });
  pin(b, compactEnd, '#f26f33', true, { direction: 'bottom', offset: [0,14] });
  if (stops.length === 3 && sample.stops?.[1]) {
    pin(sample.stops[1], 'Trạm FLEX V · 115 Trần Quốc Thảo', '#2d6d82', false);
  }

  // Ghim cổng trường và trạm xe tách biệt rõ tọa độ thật
  if (isFlex) {
    pin(campuses.E.gates.NVT.lonLat, 'Cổng E · 54 Nguyễn Văn Thủ', '#3a5a40', false);
    pin(campuses.A.gates.NDC.lonLat, 'Cổng A · 59C Nguyễn Đình Chiểu', '#3a5a40', false);
    pin(campuses.A.gates.PNT.lonLat, 'Cổng phụ 17 Phạm Ngọc Thạch · Bãi A-P1', '#6b5344', false);
  } else {
    pin(stations.E.lonLat, 'Trạm FLEX E · 06 Phan Kế Bính', '#2d6d82', false);
    pin(stations.A.lonLat, 'Trạm FLEX A · Đ/d 138B Nguyễn Đình Chiểu', '#2d6d82', false);
    pin(campuses.A.gates.NDC.lonLat, 'Cổng chính A · 59C Nguyễn Đình Chiểu', '#3a5a40', false);
  }
  pin([106.695948, 10.782637], 'Hồ Con Rùa', '#2f7f98', false);

  // Đoạn đi bộ nối thật giữa sảnh/cổng trường và điểm đón/bãi xe (ghi rõ đoạn nối mô phỏng)
  const walkStartCoords =
    startCampus === 'E'
      ? isFlex
        ? [campuses.E.lonLat, campuses.E.gates.NVT.lonLat, [106.699142, 10.790083], a]
        : [campuses.E.lonLat, a]
      : startCampus === 'A'
        ? isFlex
          ? [campuses.A.lonLat, campuses.A.gates.NDC.lonLat, a]
          : [campuses.A.lonLat, a]
        : [];
  const walkEndCoords =
    endCampus === 'A'
      ? isFlex
        ? [b, campuses.A.gates.NDC.lonLat, campuses.A.lonLat]
        : [b, campuses.A.lonLat]
      : endCampus === 'E'
        ? isFlex
          ? [b, [106.699142, 10.790083], campuses.E.gates.NVT.lonLat, campuses.E.lonLat]
          : [b, campuses.E.lonLat]
        : [];

  for (const seg of [walkStartCoords, walkEndCoords]) {
    if (seg.length >= 2) {
      L.polyline(seg.map(ll), { dashArray: '4 7', color: '#c95119', weight: 4 })
        .bindTooltip('Đoạn đi bộ nối tòa nhà ↔ cổng / điểm đón (mô phỏng chưa khảo sát thực địa)')
        .addTo(map);
    }
  }

  // 2 xe FLEX-01 & FLEX-02 đồng bộ chung snapshot & số chỗ trống với Card và Điện thoại
  let followBusId = null;
  const busMarkers = new Map();
  function syncFleetMarkers(nowMs = Date.now()) {
    const snap = getFlexFleetSnapshot({
      originCampus: startCampus,
      destCampus: endCampus,
      viaV: stops.includes('V'),
      nowMs,
    });
    const pickedId = typeof extra.getSelectedBusId === 'function' ? extra.getSelectedBusId() : extra.selectedBusId;
    for (const v of snap.vehicles) {
      const html = `<div class="bus-live-chip ${v.id === pickedId ? 'is-picked' : ''}"><b>${v.id}</b><small>còn ${v.freeSeats}/${v.capacity}</small></div>`;
      const tip = `${v.id} · ${v.statusLabel} (${v.currentStreet}) · Đang ngồi ${v.onboardCount}/${v.capacity} · Lượt đón ${v.pickupStationShort}: còn ${v.freeSeats}/${v.capacity} chỗ (Mô phỏng)`;
      let mk = busMarkers.get(v.id);
      const icon = L.divIcon({ className: 'bus-live-wrap', html, iconSize: [96, 26], iconAnchor: [48, 13] });
      if (!mk) {
        mk = L.marker(ll(v.lonLat), { icon, title: v.id, riseOnHover: true }).bindTooltip(tip).addTo(map);
        if (typeof extra.onBusClick === 'function') mk.on('click', () => extra.onBusClick(v.id));
        busMarkers.set(v.id, mk);
      } else {
        mk.setLatLng(ll(v.lonLat));
        mk.setIcon(icon);
        mk.setTooltipContent(tip);
      }
      mk.setZIndexOffset(v.id === pickedId ? 200 : 100);
      if (followBusId === v.id) {
        map.panTo(ll(v.lonLat), { animate: false });
      }
    }
  }
  if (isFlex) syncFleetMarkers();
  const unsubscribeFleet = isFlex ? subscribeFlexFleet(syncFleetMarkers) : () => {};

  // Gắn sự kiện thanh công cụ bản đồ
  document.querySelectorAll('[data-map-cmd]').forEach((btn) => {
    btn.onclick = () => {
      const cmd = btn.dataset.mapCmd;
      if (cmd === 'fit') {
        followBusId = null;
        fitRoute();
      } else if (cmd === 'follow-1') {
        followBusId = 'FLEX-01';
        syncFleetMarkers();
      } else if (cmd === 'follow-2') {
        followBusId = 'FLEX-02';
        syncFleetMarkers();
      }
    };
  });

  // Cập nhật link Google Maps ngoài
  const gmapsLink = document.querySelector('#gmaps-ext-link');
  if (gmapsLink) {
    gmapsLink.href = `https://www.google.com/maps/dir/${a[1]},${a[0]}/${b[1]},${b[0]}/`;
  }

  status.textContent = `Mô phỏng · Tuyến ${isFlex ? 'xe FLEX' : 'xe đạp điện'} dài ${(sample.distance / 1000).toFixed(2)} km (nét liền), nét đứt là đoạn đi bộ nối cổng trường. Lớp đường vector cục bộ luôn sẵn sàng.`;

  // Chỉ dẫn rẽ có tên đường và khoảng cách
  if (list) {
    list.replaceChildren();
    const instructions = [
      startCampus === 'E'
        ? `Từ Cổng 54 Nguyễn Văn Thủ, đi bộ tới ${firstLabel}`
        : startCampus === 'A'
          ? `Từ Cơ sở A (${isFlex ? '59C Nguyễn Đình Chiểu' : '17 Phạm Ngọc Thạch'}), ra ${firstLabel}`
          : `Đón tại ${firstLabel}`,
      ...sample.steps
        .filter((s) => s.distance > 0)
        .map(
          (s) =>
            `${(s.modifier || '').includes('left') ? 'Rẽ trái' : (s.modifier || '').includes('right') ? 'Rẽ phải' : (s.modifier || '').includes('uturn') ? 'Quay đầu' : 'Đi thẳng'} vào ${s.name || 'đường nối'} · ${Math.round(s.distance)} m`
        ),
      `Tới ${lastLabel} · ${isFlex ? 'xác nhận xuống xe rồi vào cổng trường' : 'trả xe đạp điện đúng bãi được phép rồi vào sảnh'}`,
    ];
    for (const item of instructions) {
      const li = document.createElement('li');
      li.textContent = item;
      list.append(li);
    }
  }

  const modelName = isFlex ? 'Xe FLEX' : 'Xe đạp điện';
  const existingPlayback = document.querySelector('.osm-status + .playback');
  if (existingPlayback) existingPlayback.remove();
  status.insertAdjacentHTML('afterend', scenePanel(`${modelName} chạy trên tuyến phố 3D`, `Chạy thử ${modelName}`));
  const marker = L.circleMarker(ll(a), {
    radius: 6,
    color: '#ffbd44',
    weight: 2,
    fillOpacity: 1,
    fillColor: '#1f2e35',
  });
  const stopScene = playScene(
    document.querySelector('.osm-status + .playback'),
    roadWorld(mode, sample, firstLabel, lastLabel),
    done,
    (p) => { if (!map.hasLayer(marker)) marker.addTo(map); marker.setLatLng(p); }
  );

  return () => {
    unsubscribeFleet();
    stopScene();
    map.stop();
    map.remove();
  };
}

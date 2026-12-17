import { rooms, stations, parking, campuses } from './data.js';
import { osmCorridor } from './data/osm-corridor.js';
import { makeQR } from './qr.js';
import { indoorMap } from './map.js?v=20261217-campus-link';
import { roadFor, flexJourney, scenePanel } from './journey.js?v=20261217-campus-link';
import { indoorWorld, playScene } from './scene.js?v=20261217-campus-link';
import { setSharedFlexTickets, subscribeFlexFleet, getFlexFleetSnapshot } from './flex-fleet.js';
import { advance, details, initial, slots } from './phone-flow.js?v=20261217-campus-link';

const icons = {
  route: '<circle cx="5" cy="18" r="2"/><circle cx="19" cy="6" r="2"/><path d="M7 18h9a3 3 0 000-6H8a3 3 0 010-6h9"/>',
  bus: '<rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 11h16M8 18v3m8-3v3M8 15h.01m8 0h.01M9 6h6"/>',
  ebike: '<circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M5.5 17.5 9.5 10h5l2 4.5M9.5 10 8 7h2.5M14.5 10l1.5-3.5h2.5M12 17.5l-2.5-7.5"/>',
  door: '<path d="M4 21h16M7 21V4h10v17m-4-9h.01"/>',
  pin: '<path d="M20 10c0 6-8 11-8 11s-8-5-8-11a8 8 0 1116 0z"/><circle cx="12" cy="10" r="2.5"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  back: '<path d="M19 12H5m6 6-6-6 6-6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  qr: '<rect x="3" y="3" width="6" height="6" rx="1"/><rect x="15" y="3" width="6" height="6" rx="1"/><rect x="3" y="15" width="6" height="6" rx="1"/><path d="M15 15h3v3h3m-6 3h1m5-6v1"/>',
  up: '<path d="M4 21V16h5v-5h5V6h6M16 2h5v5"/>',
};

const icon = (name) =>
  `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.route}</svg>`;
const labels = ['Điểm đến', 'Phương tiện', 'Nhận xe', 'Trên đường', 'Vào tòa', 'Hoàn tất'];
const app = document.querySelector('#phone-app');
let state = initial();
let timer = 0;
let indoorSurfaceMode = '2d'; // '2d' | '3d'
let releasePhoneMap = () => {};
let releasePhone3D = () => {};

const reqMode = new URLSearchParams(location.search).get('mode');
if (reqMode === 'ebike' || reqMode === 'scooter') state.mode = 'ebike';

function syncPhoneTickets() {
  const active =
    state.ticket && (state.ticket.status === 'held' || state.ticket.status === 'boarded') ? [state.ticket] : [];
  setSharedFlexTickets(active);
}

const button = (act, label, klass = 'primary', symbol = 'arrow') =>
  `<button type="button" class="${klass}" data-act="${act}"><span>${label}</span>${icon(symbol)}</button>`;
const roomOption = (x) => `${x.id} · ${x.purpose} (${x.floorLabel})`;
const select = (field, label, items, current) =>
  `<label class="field"><span>${label}</span><select data-field="${field}">${items
    .map(([value, text]) => `<option value="${value}" ${String(value) === String(current) ? 'selected' : ''}>${text}</option>`)
    .join('')}</select></label>`;
const point = (symbol, title, desc) =>
  `<li><span>${icon(symbol)}</span><div><strong>${title}</strong><small>${desc}</small></div></li>`;

function mountMiniStreetMap(d) {
  const el = app.querySelector('#phone-leaflet-map');
  if (!el || !globalThis.L) return () => {};
  const ll = ([lon, lat]) => [lat, lon];
  const map = L.map(el, { zoomControl: false, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false }).setView([10.7862, 106.6968], 14);
  map.attributionControl.setPrefix(false).addAttribution('© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> (ODbL)');

  // Vẽ lớp vector đường phố cục bộ + Hồ Con Rùa
  for (const park of osmCorridor.parks || []) {
    if (park.pts.length >= 3) {
      L.polygon(park.pts.map(ll), { color: '#b7d4ba', weight: 1, fillColor: '#d8ebd5', fillOpacity: 0.65, interactive: false }).addTo(map);
    }
  }
  if (osmCorridor.campusA?.turtleLakeLonLat) {
    L.polygon(osmCorridor.campusA.turtleLakeLonLat.map(ll), { color: '#3f8ea8', weight: 1.5, fillColor: '#7dc1da', fillOpacity: 0.9 })
      .bindTooltip('Hồ Con Rùa')
      .addTo(map);
  }
  const labeled = new Set();
  for (const r of osmCorridor.roads || []) {
    if (r.tier <= 3) {
      L.polyline(r.pts.map(ll), { color: '#cad6cc', weight: r.tier === 1 ? 6 : 4.5, opacity: 0.85, interactive: false }).addTo(map);
      L.polyline(r.pts.map(ll), { color: '#ffffff', weight: r.tier === 1 ? 4.2 : 3.0, opacity: 0.95, interactive: false }).addTo(map);
      if (!labeled.has(r.name) && ['Nguyễn Đình Chiểu', 'Phan Kế Bính', 'Phạm Ngọc Thạch', 'Điện Biên Phủ'].includes(r.name)) {
        labeled.add(r.name);
        const mid = r.pts[Math.floor(r.pts.length / 2)];
        L.marker(ll(mid), {
          interactive: false,
          icon: L.divIcon({ className: 'phone-street-lbl', html: `<span>${r.name}</span>`, iconSize: [90, 14], iconAnchor: [45, 7] }),
        }).addTo(map);
      }
    }
  }
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, opacity: 0.3 }).addTo(map);
  tiles.on('tileerror', () => tiles.setOpacity(0));

  const plan = flexJourney(d.from, d.to, false);
  const sample = roadFor(d.mode, d.from, d.to, plan);
  if (sample?.geometry?.coordinates?.length) {
    const line = L.geoJSON(sample.geometry, {
      style: { color: d.flex ? '#005e69' : '#f26f33', weight: 5, opacity: 0.95 },
    }).addTo(map);
    map.fitBounds(line.getBounds(), { padding: [18, 18], maxZoom: 15, animate: false });
    const a = sample.geometry.coordinates[0];
    const b = sample.geometry.coordinates.at(-1);
    L.circleMarker(ll(a), { radius: 5.5, color: '#fff', weight: 2, fillColor: '#005e69', fillOpacity: 1 })
      .bindTooltip(d.pickup)
      .addTo(map);
    L.circleMarker(ll(b), { radius: 6, color: '#fff', weight: 2, fillColor: '#f26f33', fillOpacity: 1 })
      .bindTooltip(d.drop)
      .addTo(map);
  }
  L.circleMarker(ll(campuses.E.lonLat), { radius: 4.5, color: '#1b5e49', weight: 1.5, fillColor: '#9fd0b8', fillOpacity: 0.85 })
    .bindTooltip('Tòa E · 54 Nguyễn Văn Thủ')
    .addTo(map);
  L.circleMarker(ll(campuses.A.lonLat), { radius: 4.5, color: '#1b5e49', weight: 1.5, fillColor: '#9fd0b8', fillOpacity: 0.85 })
    .bindTooltip('Tòa A · 59C Nguyễn Đình Chiểu')
    .addTo(map);

  const busMarkers = new Map();
  const updateBuses = (nowMs = Date.now()) => {
    const snap = getFlexFleetSnapshot({ originCampus: d.from, destCampus: d.to, nowMs });
    for (const v of snap.vehicles) {
      const html = `<div class="phone-bus-pin ${v.id === state.busId ? 'is-picked' : ''}">${v.id} · ${v.freeSeats}c</div>`;
      const ic = L.divIcon({ className: 'bus-live-wrap', html, iconSize: [74, 20], iconAnchor: [37, 10] });
      let mk = busMarkers.get(v.id);
      if (!mk) {
        mk = L.marker(ll(v.lonLat), { icon: ic }).bindTooltip(`${v.id} · còn ${v.freeSeats}/${v.capacity} chỗ`).addTo(map);
        busMarkers.set(v.id, mk);
      } else {
        mk.setLatLng(ll(v.lonLat));
        mk.setIcon(ic);
      }
    }
  };
  updateBuses();
  const unsub = subscribeFlexFleet(updateBuses);
  const resizeTimer = setTimeout(() => map.invalidateSize({ animate: false }), 60);
  return () => {
    unsub();
    clearTimeout(resizeTimer);
    map.stop();
    map.remove();
  };
}

// Cập nhật trực tiếp ETA & số chỗ trên khung điện thoại không remount DOM
subscribeFlexFleet((nowMs) => {
  const d = details(state);
  const snap = getFlexFleetSnapshot({ originCampus: d.from, destCampus: d.to, nowMs });
  for (const v of snap.vehicles) {
    const row = app.querySelector(`[data-phone-bus="${v.id}"]`);
    if (!row) continue;
    const titleEl = row.querySelector('strong');
    const subEl = row.querySelector('small');
    const seatEl = row.querySelector('b');
    if (titleEl) titleEl.textContent = `${v.id} · ${v.statusLabel}`;
    if (subEl) subEl.textContent = `${v.currentStreet} · Đang ngồi ${v.onboardCount}/${v.capacity} · ${v.etaText}`;
    if (seatEl) seatEl.textContent = `Còn ${v.freeSeats}/${v.capacity}`;
  }
});

const qrTile = (code, subtitle = 'Mã QR mô phỏng') => {
  let svg = '';
  try {
    svg = makeQR(code);
  } catch {}
  return `<div class="qr-box"><div class="qr-visual" aria-hidden="true">${svg || icon('qr')}</div><div><strong>${code}</strong><small>${subtitle}</small></div></div>`;
};

function streetBoxHtml() {
  return `<div class="phone-map-shell">
    <div id="phone-leaflet-map" class="phone-leaflet-map" aria-label="Bản đồ đường phố và xe FLEX"></div>
    <span class="map-demo">VECTOR + MÔ PHỎNG</span>
  </div>`;
}

function indoorSurfaceToggleHtml(d, dirMode) {
  const room = dirMode === 'from_room' ? d.origin : d.dest;
  const nav = dirMode === 'from_room' ? d.navOut : d.navIn;
  const accessLabel = nav.usedLift ? 'Thang máy' : 'Cầu thang';
  return `
    <div class="phone-surface-tabs" role="group" aria-label="Chế độ bản đồ trong nhà">
      <button type="button" data-surface="2d" class="${indoorSurfaceMode === '2d' ? 'is-on' : ''}">Mặt bằng 2D</button>
      <button type="button" data-surface="3d" class="${indoorSurfaceMode === '3d' ? 'is-on' : ''}">Mô hình 3D</button>
    </div>
    ${
      indoorSurfaceMode === '2d'
        ? `<div class="phone-indoor-wrap">${indoorMap(room, accessLabel, false, { nav, viewFloor: room.floor })}</div>`
        : `<div class="phone-3d-wrap">${scenePanel(`Mô hình 3D Cơ sở ${room.campus}`, 'Đi thử 3D', { expanded: true })}</div>`
    }`;
}

function screen(d) {
  const alreadyBoarded = d.flex ? ['boarded', 'alighted'].includes(state.booking[0]?.status) : ['riding', 'returned'].includes(state.ride?.status);
  const alreadyDropped = d.flex ? state.booking[0]?.status === 'alighted' : state.ride?.status === 'returned';

  switch (state.step) {
    case 0:
      return {
        title: 'Đi học cơ sở A ↔ E',
        desc: 'Chọn phòng đi & phòng học đích một lần, dẫn tới tận cửa.',
        main:
          streetBoxHtml() +
          `<div class="fields">
            ${select('start', 'PHÒNG XUẤT PHÁT', rooms.map((x) => [x.id, roomOption(x)]), state.origin)}
            ${select('room', 'PHÒNG ĐẾN', rooms.filter((x) => x.campus !== d.from).map((x) => [x.id, roomOption(x)]), state.dest)}
          </div>
          <p class="soft-note">Chặng 1 (${d.origin.id}): ${d.navOut.steps[0]}</p>`,
        cta: button('compare', 'Xem xe & chọn chuyến'),
      };
    case 1:
      return {
        title: 'Chọn phương tiện',
        desc: `${state.origin} → ${state.dest} (${d.dest.purpose})`,
        main: `<div class="mode-list" role="group" aria-label="Phương tiện">
          <button type="button" data-act="mode" data-value="flex" class="mode-card" aria-pressed="${d.flex}">
            <span class="mode-icon">${icon('bus')}</span>
            <span><strong>Xe buýt UEH FLEX</strong><small>2 xe chạy vòng · Còn ${d.available}/${d.capacity} chỗ đón</small></span>
            <b>18′</b>
          </button>
          <button type="button" data-act="mode" data-value="ebike" class="mode-card" aria-pressed="${!d.flex}">
            <span class="mode-icon scooter">${icon('ebike')}</span>
            <span><strong>Xe đạp điện</strong><small>${d.vehicle.id} · Pin ${d.vehicle.battery}% tại ${d.originLot.id}</small></span>
            <b>14′</b>
          </button>
        </div>
        ${
          d.flex
            ? `<div class="phone-fleet-box">
                <div class="phone-fleet-head"><span>2 XE FLEX LUÂN CHUYỂN</span><span class="sim-mini">Dữ liệu mô phỏng</span></div>
                ${d.fleet.vehicles
                  .map(
                    (v) => `<button type="button" data-act="bus" data-value="${v.id}" data-phone-bus="${v.id}" class="phone-bus-row ${d.chosenBus.id === v.id ? 'picked' : ''}">
                      <div><strong>${v.id} · ${v.statusLabel}</strong><small>${v.currentStreet} · Đang ngồi ${v.onboardCount}/${v.capacity} · ${v.etaText}</small></div>
                      <b>Còn ${v.freeSeats}/${v.capacity}</b>
                    </button>`
                  )
                  .join('')}
              </div>
              ${select('slot', 'KHUNG GIỜ ĐÓN', slots.map((x) => [x, x]), state.slot)}`
            : `<div class="option-note"><span>${icon('pin')}</span><div><strong>${d.originLot.name} → ${d.lot.name}</strong><small>${d.pickupLabel}</small></div></div>`
        }`,
        cta: button(
          'confirm',
          d.flex
            ? state.ticket && ['held', 'boarded'].includes(state.ticket.status) && state.ticket.vehicleId === d.chosenBus.id
              ? `Xem vé đã giữ (${state.ticket.code})`
              : `Giữ 1 chỗ (${d.chosenBus.id})`
            : `Tới bãi nhận ${d.vehicle.id}`
        ),
      };
    case 2:
      return {
        title: d.flex ? `Vé ${d.chosenBus.id} của bạn` : `Nhận ${d.vehicle.label}`,
        desc: d.flex
          ? `${alreadyBoarded ? 'Vé đã xác nhận' : 'Đã giữ 1 chỗ'} · ${state.slot} · ${d.pickup}`
          : `${d.vehicle.id} · Pin ${d.vehicle.battery}% · Bãi ${d.originLot.id}`,
        main:
          indoorSurfaceToggleHtml(d, 'from_room') +
          `<ol class="point-list">
            ${point('pin', `Ra ${d.navOut.gateLabel}`, d.navOut.steps[0])}
            ${point('route', `Đi tới ${d.pickup}`, d.pickupLabel)}
          </ol>
          ${qrTile(d.flex ? d.ticketCode : d.vehicle.code, d.flex ? `Xe ${d.chosenBus.id} · ${d.chosenBus.plate} (Mô phỏng)` : `Xe đạp điện ${d.vehicle.id}`)}`,
        cta: button(
          'board',
          alreadyBoarded ? 'Tiếp tục chặng trên đường' : d.flex ? 'Xác nhận vé lên xe' : 'Quét QR mở khóa xe',
          'primary',
          alreadyBoarded ? 'arrow' : d.flex ? 'check' : 'qr'
        ),
      };
    case 3:
      return {
        title: state.atDrop || alreadyDropped ? `Đã tới ${d.drop}` : 'Đang trên đường phố',
        desc: `${d.pickup} → ${d.drop} · ${d.flex ? d.chosenBus.id : d.vehicle.label}`,
        main:
          streetBoxHtml() +
          `<div class="option-note"><span>${icon(state.atDrop || alreadyDropped ? 'check' : 'pin')}</span><div><strong>${d.drop}</strong><small>${d.dropLabel}</small></div></div>
          ${
            (state.atDrop || alreadyDropped) && !d.flex
              ? select(
                  'lot',
                  'CHỌN BÃI TRẢ XE ĐẠP ĐIỆN',
                  [
                    [d.lot.id, `${d.lot.id} · Đúng bãi quy định`],
                    ['OTHER', 'Bãi ngoài cổng (không hợp lệ)'],
                  ],
                  state.notice ? 'OTHER' : d.lot.id
                )
              : ''
          }`,
        cta:
          state.atDrop || alreadyDropped
            ? button('drop', alreadyDropped ? 'Tiếp tục vào tòa nhà' : d.flex ? 'Xác nhận xuống xe' : 'Xác nhận trả xe đạp điện')
            : button('reach', 'Tới điểm trả (mô phỏng)', 'primary'),
      };
    case 4:
      return {
        title: `Vào tòa tới ${d.dest.id}`,
        desc: `${d.dest.purpose} · ${d.dest.floorLabel} Cơ sở ${d.to}`,
        main:
          indoorSurfaceToggleHtml(d, 'to_room') +
          (d.navIn.liftAvailable
            ? select(
                'access',
                'LỐI LÊN TẦNG',
                [
                    ['auto', 'Tự động chọn lối lên'],
                    ['lift', 'Thang máy'],
                  ['stairs', 'Cầu thang bộ'],
                ],
                state.access
              )
            : `<p class="soft-note">ℹ ${d.navIn.fallbackReason}</p>`) +
          `<ol class="point-list small-points">${d.navIn.steps.map((st, idx) => point(idx === d.navIn.steps.length - 1 ? 'door' : 'up', `Bước ${idx + 1}`, st)).join('')}</ol>`,
        cta: button('finish', `Đã tới ${d.dest.door}`, 'primary', 'check'),
      };
    default:
      return {
        title: `Đã tới ${d.dest.door}`,
        desc: `${d.dest.purpose} · ${d.dest.floorLabel} Cơ sở ${d.to}`,
        main: `<div class="done-mark">${icon('check')}</div><div class="done-ticket"><strong>${state.origin} → ${state.dest}</strong><p>Đi bộ · ${d.flex ? `Xe ${d.chosenBus.id}` : d.vehicle.label} · ${d.navIn.coreLabel}</p><small>Hoàn tất hành trình mô phỏng từ phòng đến phòng.</small></div>`,
        cta: button('reset', 'Đi hành trình mới'),
      };
  }
}

function syncHistory(push = false) {
  const hash = `#step-${state.step + 1}`;
  if (push && location.hash !== hash) {
    history.pushState({ step: state.step }, '', hash);
  } else if (!push) {
    history.replaceState({ step: state.step }, '', hash);
  }
}

function cleanupEmbeddedViews() {
  releasePhoneMap();
  releasePhoneMap = () => {};
  releasePhone3D();
  releasePhone3D = () => {};
}

function render(focus = false) {
  cleanupEmbeddedViews();
  syncPhoneTickets();
  const d = details(state);
  const page = screen(d);
  const group = [0, 1, 1, 2, 3, 3][state.step];
  document.querySelectorAll('[data-explain]').forEach((el, i) => el.setAttribute('aria-current', i === group ? 'step' : 'false'));
  app.innerHTML = `
    <div class="app-nav">
      ${
        state.step > 0
          ? `<button type="button" data-act="back" class="icon-button" aria-label="Quay lại bước trước">${icon('back')}</button>`
          : `<span class="app-mark">${icon('route')}</span>`
      }
      <strong>UEH Mobility</strong>
      <span class="sim-tag">MÔ PHỎNG</span>
      ${state.step > 0 && state.step < 5 ? `<button type="button" class="reset-lite" data-act="reset">Làm lại</button>` : ''}
    </div>
    <div class="app-body">
      <div class="step-head"><span>${labels[state.step]}</span><span>${String(state.step + 1).padStart(2, '0')} / 06</span></div>
      <div class="step-meter" role="progressbar" aria-label="Tiến độ" aria-valuemin="1" aria-valuemax="6" aria-valuenow="${state.step + 1}">
        ${labels.map((_, i) => `<span class="${i < state.step ? 'past' : i === state.step ? 'current' : ''}"></span>`).join('')}
      </div>
      <h2 tabindex="-1">${page.title}</h2>
      <p class="app-desc">${page.desc}</p>
      <div class="app-content">${page.main}</div>
      <div class="app-actions">
        ${state.notice ? `<p class="notice" role="alert">${state.notice}</p>` : ''}
        ${page.cta}
      </div>
    </div>`;

  if (state.step === 0 || state.step === 3) {
    releasePhoneMap = mountMiniStreetMap(d);
  }
  if ((state.step === 2 || state.step === 4) && indoorSurfaceMode === '3d') {
    const host3d = app.querySelector('.phone-3d-wrap .playback');
    if (host3d) {
      const targetRoom = state.step === 2 ? d.origin : d.dest;
      const dir = state.step === 2 ? 'from_room' : 'to_room';
      const nav = dir === 'from_room' ? d.navOut : d.navIn;
      const acc = nav.usedLift ? 'Thang máy' : 'Cầu thang';
      releasePhone3D = playScene(host3d, indoorWorld(targetRoom, d.mode, dir, acc), () => {});
    }
  }
  if (focus) app.querySelector('h2')?.focus({ preventScroll: true });
}

function advanceUI(act, value, fromPopState = false) {
  const previous = state;
  const next = advance(state, act, value);
  if (next === previous) return;
  state = next;
  if (!fromPopState && previous.step !== state.step) {
    syncHistory(true);
  }
  render(previous.step !== state.step);
  if (previous.step !== state.step || act === 'reach' || act === 'reset') clearTimeout(timer);
  if (state.step === 3 && previous.step !== 3 && !state.atDrop) {
    timer = setTimeout(() => advanceUI('reach'), 6500);
  }
  if (act === 'mode') app.querySelector(`[data-act="mode"][data-value="${state.mode}"]`)?.focus({ preventScroll: true });
  if (['slot', 'start', 'room', 'access'].includes(act)) app.querySelector(`[data-field="${act}"]`)?.focus({ preventScroll: true });
}

window.addEventListener('popstate', (ev) => {
  let targetStep = ev.state?.step;
  if (!Number.isInteger(targetStep)) {
    const m = location.hash.match(/^#step-(\d+)$/);
    if (m) targetStep = Number(m[1]) - 1;
  }
  if (Number.isInteger(targetStep) && targetStep !== state.step) {
    advanceUI('goStep', targetStep, true);
  }
});

app.addEventListener('click', (e) => {
  const surfBtn = e.target.closest('[data-surface]');
  if (surfBtn) {
    indoorSurfaceMode = surfBtn.dataset.surface;
    render(false);
    return;
  }
  const el = e.target.closest('[data-act]');
  if (!el) return;
  advanceUI(
    el.dataset.act,
    el.dataset.act === 'drop' ? app.querySelector('[data-field="lot"]')?.value : el.dataset.value
  );
});

app.addEventListener('change', (e) => {
  const field = e.target.dataset.field;
  if (field && field !== 'lot') advanceUI(field, e.target.value);
});

syncHistory(false);
render();

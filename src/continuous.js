import { stations, parking, vehicles } from './data.js';
import { osmCorridor } from './data/osm-corridor.js';
import { indoorMap } from './map.js?v=20261217-campus-link';
import { roadFor, scenePanel, flexJourney } from './journey.js?v=20261217-campus-link';
import { indoorWorld, playScene } from './scene.js?v=20261217-campus-link';
import { planCampusRoute } from './campus-nav.js?v=20261217-campus-link';

const DURATION = [5800, 2100, 8500, 2100, 5300];
const GROUP = [0, 0, 1, 2, 2];
const total = DURATION.reduce((a, b) => a + b, 0);
const clamp = (x) => Math.max(0, Math.min(1, x));

export function continuousPhase(ms) {
  let t = Math.max(0, ms);
  for (let i = 0; i < DURATION.length; i++) {
    if (t < DURATION[i]) return { i, p: t / DURATION[i], group: GROUP[i] };
    t -= DURATION[i];
  }
  return { i: 5, p: 1, group: 2 };
}

export function openContinuous({ origin, destination, mode, startMode = mode }) {
  const normMode = (m) => (m === 'flex' ? 'flex' : 'ebike');
  const modal = document.createElement('dialog');
  modal.className = 'continuous-journey';
  modal.setAttribute('aria-labelledby', 'continuous-title');
  modal.innerHTML =
    '<div class="cj-shell"><div class="cj-head"><div><span class="eyebrow">UEH MOBILITY · HÀNH TRÌNH MÔ PHỎNG</span><h2 id="continuous-title"></h2></div><button class="cj-close" type="button" aria-label="Đóng hành trình">×</button></div><div class="cj-modes" role="group" aria-label="Phương tiện mô phỏng"><button type="button" data-cj-mode="flex">Xe FLEX</button><button type="button" data-cj-mode="ebike">Xe đạp điện</button></div><ol class="cj-timeline" aria-label="Các chặng của hành trình"></ol><div class="cj-track" role="progressbar" aria-label="Tiến độ toàn hành trình" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span></div><div class="cj-screen"><div class="cj-view"></div><span class="cj-view-badge"></span></div><div class="cj-instruction" role="status" aria-live="polite"><span class="cj-kicker"></span><h3></h3><p></p></div><div class="cj-controls"><button type="button" data-cj="pause">Tạm dừng</button><button type="button" data-cj="speed" aria-label="Đổi tốc độ phát">1×</button><button type="button" data-cj="next">Qua bước</button><button type="button" data-cj="restart" hidden>Chạy lại</button></div><p class="cj-foot">Tự chuyển chặng và giữ nguyên phòng đích trong bản mô phỏng.</p></div>';
  document.body.append(modal);
  const $ = (s) => modal.querySelector(s);
  const mapView = $('.cj-view');
  const timeline = $('.cj-timeline');
  const bar = $('.cj-track');
  const pause = $('[data-cj="pause"]');
  const next = $('[data-cj="next"]');
  const restart = $('[data-cj="restart"]');
  const badge = $('.cj-view-badge');
  $('#continuous-title').textContent = `${origin.id} → ${destination.id} (${destination.purpose})`;

  let selected = normMode(startMode);
  let elapsed = 0;
  let speed = 1;
  let running = true;
  let last = 0;
  let frame = 0;
  let seen = -1;
  let noteKey = '';
  let surface = '';
  let release = () => {};
  let paint = () => {};
  const from = origin.campus;
  const to = destination.campus;
  const destinationLot = parking[to];
  const originStation = stations[from];
  const dropStation = stations[to];
  const bike = vehicles.find((v) => v.campus === from) || vehicles[0];

  function endpoints() {
    const flex = selected === 'flex';
    return {
      flex,
      pickup: flex ? originStation.name : `${parking[from].name} (${bike.id})`,
      drop: flex ? dropStation.name : destinationLot.name,
    };
  }
  function updateModes() {
    modal
      .querySelectorAll('[data-cj-mode]')
      .forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.cjMode === selected)));
  }
  function drawTimeline(group, finished) {
    const { pickup, drop } = endpoints();
    timeline.replaceChildren();
    [
      ['Ra điểm đón', `${origin.id} → ${pickup}`],
      [selected === 'flex' ? 'Đi xe FLEX' : 'Đạp xe điện', `${pickup} → ${drop}`],
      ['Vào phòng đích', `${drop} → ${destination.id}`],
    ].forEach(([name, detail], i) => {
      const li = document.createElement('li');
      li.className = finished || i < group ? 'done' : i === group ? 'current' : '';
      if (!finished && i === group) li.setAttribute('aria-current', 'step');
      const b = document.createElement('b');
      b.textContent = name;
      const s = document.createElement('small');
      s.textContent = detail;
      li.append(b, s);
      timeline.append(li);
    });
  }

  function mount(which) {
    if (which === surface) return;
    release();
    release = () => {};
    paint = () => {};
    surface = which;
    mapView.replaceChildren();
    const { pickup, drop } = endpoints();
    if (which === 'departure') {
      badge.textContent = `3D · ${origin.id} RA ĐIỂM ĐÓN`;
      mapView.innerHTML = scenePanel('Minh họa đường từ phòng ra điểm đón', 'Phát', { expanded: true });
      const host = mapView.querySelector('.playback');
      try {
        release = playScene(host, indoorWorld(origin, selected, 'from_room'), () => {});
        const seek = host.querySelector('[data-seek]');
        paint = (p) => {
          seek.value = String(Math.round(1000 * p));
          seek.oninput();
        };
      } catch {
        mapView.replaceChildren();
        const fallback = document.createElement('p');
        fallback.className = 'cj-placeholder';
        fallback.textContent = `${origin.door} → ${pickup}`;
        mapView.append(fallback);
      }
    } else if (which === 'street') {
      badge.textContent = '2D VECTOR · TUYẾN NGOÀI PHỐ';
      const plan = flexJourney(from, to, false);
      const road = roadFor(selected, from, to, plan);
      const coords = road?.geometry?.coordinates;
      if (!globalThis.L || !coords?.length) {
        const fallback = document.createElement('p');
        fallback.className = 'cj-placeholder';
        fallback.textContent = `${pickup} → ${drop} · tuyến mô phỏng`;
        mapView.append(fallback);
        return;
      }
      const el = document.createElement('div');
      el.className = 'cj-leaflet';
      el.setAttribute('aria-label', `Bản đồ từ ${pickup} tới ${drop}`);
      mapView.append(el);
      const map = L.map(el, { scrollWheelZoom: false });
      release = () => map.remove();
      const ll = ([lon, lat]) => [lat, lon];
      // Vẽ mạng đường vector cục bộ để không bao giờ bị nền trắng
      for (const r of osmCorridor.roads || []) {
        if (r.tier <= 3) {
          L.polyline(r.pts.map(ll), { color: '#ffffff', weight: r.tier === 1 ? 5 : 3.5, opacity: 0.9, interactive: false }).addTo(map);
        }
      }
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        opacity: 0.35,
        attribution: '© OpenStreetMap contributors',
      }).addTo(map);
      const line = L.geoJSON(road.geometry, { style: { color: '#16735b', weight: 6, opacity: 0.95 } }).addTo(map);
      map.fitBounds(line.getBounds(), { padding: [30, 30], maxZoom: 16 });
      for (const [p, label] of [
        [coords[0], pickup],
        [coords[coords.length - 1], drop],
      ]) {
        L.circleMarker(ll(p), { radius: 5, color: '#fff', weight: 2, fillColor: '#16735b', fillOpacity: 1 })
          .bindTooltip(label, { direction: 'auto' })
          .addTo(map);
      }
      const marker = L.circleMarker(ll(coords[0]), {
        radius: 8,
        color: '#fff',
        weight: 2,
        fillColor: '#e58248',
        fillOpacity: 1,
      }).addTo(map);
      const distances = [0];
      for (let i = 1; i < coords.length; i++) {
        distances.push(distances[i - 1] + Math.hypot(coords[i][0] - coords[i - 1][0], coords[i][1] - coords[i - 1][1]));
      }
      paint = (p) => {
        const dist = distances[distances.length - 1] * p;
        let i = 1;
        while (i < coords.length - 1 && distances[i] < dist) i++;
        const t = (dist - distances[i - 1]) / (distances[i] - distances[i - 1] || 1);
        const a = coords[i - 1];
        const b = coords[i];
        marker.setLatLng([a[1] + (b[1] - a[1]) * t, a[0] + (b[0] - a[0]) * t]);
      };
    } else {
      badge.textContent = `2D · ${destination.floorLabel.toUpperCase()} CƠ SỞ ${destination.campus}`;
      const navIn = planCampusRoute({ roomId: destination, direction: 'to_room', transportMode: selected });
      const access = navIn.usedLift ? 'Thang máy' : 'Cầu thang';
      mapView.innerHTML = indoorMap(destination, access, false, { nav: navIn, viewFloor: destination.floor });
      const svg = mapView.querySelector('svg');
      const poly = svg?.querySelector('polyline');
      if (svg && poly) {
        const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        dot.setAttribute('r', '8');
        dot.setAttribute('fill', '#e58248');
        dot.setAttribute('stroke', '#fff');
        dot.setAttribute('stroke-width', '2.5');
        svg.append(dot);
        const pts = poly
          .getAttribute('points')
          .trim()
          .split(/\s+/)
          .map((pair) => pair.split(',').map(Number));
        paint = (p) => {
          if (pts.length < 2) return;
          const idx = Math.min(pts.length - 2, Math.floor(p * (pts.length - 1)));
          const localT = p * (pts.length - 1) - idx;
          const x = pts[idx][0] + (pts[idx + 1][0] - pts[idx][0]) * localT;
          const y = pts[idx][1] + (pts[idx + 1][1] - pts[idx][1]) * localT;
          dot.setAttribute('cx', String(x));
          dot.setAttribute('cy', String(y));
        };
      }
    }
  }

  const navStart = planCampusRoute({ roomId: origin, direction: 'from_room', transportMode: selected });
  const navEnd = planCampusRoute({ roomId: destination, direction: 'to_room', transportMode: selected });

  function sync() {
    const { i, p, group } = continuousPhase(elapsed);
    const { flex, pickup, drop } = endpoints();
    const which = i < 2 ? 'departure' : i < 4 ? 'street' : 'arrival';
    if (i !== seen) {
      mount(which);
      drawTimeline(group, i === 5);
      modal.dataset.autoPhase = String(i);
      seen = i;
      next.hidden = i === 5;
      pause.hidden = i === 5;
      restart.hidden = i !== 5;
    }
    let title;
    let detail;
    let kicker;
    if (i === 0) {
      const step = p < 0.3 ? `Rời ${origin.door}` : p < 0.68 ? `Qua ${navStart.coreLabel}` : `Ra ${navStart.gateLabel}`;
      [kicker, title, detail] = ['ĐI BỘ · CHẶNG 1/3', step, `Tiếp tục tới ${pickup}.`];
    } else if (i === 1) {
      [kicker, title, detail] = [
        'NHẬN XE · CHẶNG 1/3',
        flex ? 'Giữ chỗ & xác nhận vé xe FLEX' : `Quét QR mở khóa ${bike.label}`,
        flex ? `Xe FLEX-01 · đón tại ${pickup} (Mô phỏng).` : `Mã ${bike.code} · nhận tại ${parking[from].id} (Mô phỏng).`,
      ];
    } else if (i === 2) {
      [kicker, title, detail] = [
        'TRÊN ĐƯỜNG · CHẶNG 2/3',
        flex ? 'Đang di chuyển bằng xe FLEX' : 'Đang đạp xe điện theo phố',
        `Tuyến giữa ${pickup} và ${drop}.`,
      ];
    } else if (i === 3) {
      [kicker, title, detail] = [
        'CHUYỂN SANG ĐI BỘ · CHẶNG 3/3',
        flex ? `Xuống xe tại ${drop}` : `Trả xe đúng bãi ${destinationLot.id}`,
        `Đi vào ${navEnd.gateLabel} hướng tới ${destination.door}.`,
      ];
    } else if (i === 4) {
      const step = p < 0.3 ? `Qua ${navEnd.gateLabel}` : p < 0.65 ? `Đi ${navEnd.coreLabel} lên ${destination.floorLabel}` : `Tới ${destination.door}`;
      [kicker, title, detail] = ['VÀO TÒA · CHẶNG 3/3', step, `Đích giữ nguyên: ${destination.door} (${destination.purpose}).`];
    } else {
      [kicker, title, detail] = [
        'HOÀN TẤT HÀNH TRÌNH',
        `Đã tới ${destination.door}`,
        `${destination.purpose} · ${destination.floorLabel} Cơ sở ${to}.`,
      ];
    }
    const key = `${kicker}|${title}|${detail}`;
    if (key !== noteKey) {
      $('.cj-kicker').textContent = kicker;
      $('.cj-instruction h3').textContent = title;
      $('.cj-instruction p').textContent = detail;
      noteKey = key;
    }
    const percent = Math.round(clamp(elapsed / total) * 100);
    bar.firstElementChild.style.width = `${percent}%`;
    bar.setAttribute('aria-valuenow', String(percent));
    paint(i === 0 ? p : i === 1 ? 1 : i === 2 ? p : i === 3 ? 1 : i === 4 ? p : 1);
  }
  function tick(now) {
    if (!modal.open || !running) return;
    if (last) elapsed = Math.min(total, elapsed + Math.min(now - last, 150) * speed);
    last = now;
    sync();
    if (elapsed < total) frame = requestAnimationFrame(tick);
    else running = false;
  }
  function play() {
    running = true;
    last = 0;
    pause.textContent = 'Tạm dừng';
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(tick);
  }
  function start() {
    elapsed = 0;
    seen = -1;
    noteKey = '';
    surface = '';
    updateModes();
    sync();
    play();
  }
  const prior = document.activeElement;
  modal.addEventListener(
    'close',
    () => {
      running = false;
      cancelAnimationFrame(frame);
      release();
      modal.remove();
      document.body.classList.remove('cj-open');
      prior?.focus();
    },
    { once: true }
  );
  $('.cj-close').onclick = () => modal.close();
  pause.onclick = () => {
    if (running) {
      running = false;
      cancelAnimationFrame(frame);
      pause.textContent = 'Tiếp tục';
    } else play();
  };
  next.onclick = () => {
    const { i } = continuousPhase(elapsed);
    elapsed = DURATION.slice(0, i + 1).reduce((a, b) => a + b, 0);
    sync();
  };
  restart.onclick = start;
  $('[data-cj="speed"]').onclick = (e) => {
    speed = speed === 1 ? 2 : 1;
    e.currentTarget.textContent = `${speed}×`;
  };
  modal.querySelectorAll('[data-cj-mode]').forEach((button) => {
    button.onclick = () => {
      if (selected !== button.dataset.cjMode) {
        selected = button.dataset.cjMode;
        start();
      }
    };
  });
  modal.showModal();
  document.body.classList.add('cj-open');
  start();
}

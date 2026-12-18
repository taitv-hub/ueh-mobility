// Kết nối hành trình 3 chặng liền mạch từ cửa phòng đi đến cửa phòng đích cho cả hai chiều E ↔ A.
import { bayLayouts, bayLocalToLonLat } from './bay-layout.js';
import { stations, parking, vehicles } from './data.js';
import { planCampusRoute } from './campus-nav.js?v=20261217-campus-link';

const [outbound, additions] = await Promise.all([
  import('./road-samples.js').catch(() => ({ roadSamples: {} })),
  import('./route-library.js').catch(() => ({ routes: {} })),
]);
const { roadSamples } = outbound;
const { routes } = additions;

export { flexJourney } from './flex.js';

export function roadFor(mode, from, to, plan) {
  const isFlex = mode === 'flex';
  if (isFlex) {
    const key = plan.stops.join('');
    return key === 'EA' ? roadSamples.flex : routes[key];
  }
  const original=routes[`${from}${to}-ebike`] || routes[`${from}${to}-scooter`] || roadSamples.scooter;
  const aAccess=bayLayouts.A.rideLocal.map(p=>bayLocalToLonLat('A',p));
  const eAccess=bayLayouts.E.rideLocal.map(p=>bayLocalToLonLat('E',p));
  // Replace only the obsolete final driveway, retaining the directional street route.
  const middle=original.geometry.coordinates.slice(1,-1);
  const coords=from==='E' ? [...eAccess,...middle,...aAccess.slice().reverse()] : [...aAccess,...middle,...eAccess.slice().reverse()];
  const distance=coords.slice(1).reduce((n,p,i)=>n+Math.hypot((p[0]-coords[i][0])*109354.533,(p[1]-coords[i][1])*110574),0);
  return {...original,geometry:{type:'LineString',coordinates:coords},distance:Math.round(distance),
    stops:[parking[from].lonLat,parking[to].lonLat],steps:['Ra cổng bãi và theo tuyến phố đề xuất.','Đến đúng bãi trả, xác nhận trả xe rồi đi bộ tới phòng.']};
}

export function journeyPanel(origin, destination, mode, leg, allowed, accessPref = 'auto') {
  const isFlex = mode === 'flex';
  const fromCampus = origin.campus;
  const toCampus = destination.campus;
  const bike = vehicles.find((v) => v.campus === fromCampus) || vehicles[0];
  const pickup = isFlex ? stations[fromCampus].name : `${parking[fromCampus].name} (${bike.id})`;
  const drop = isFlex ? stations[toCampus].name : parking[toCampus].name;

  const navOut = planCampusRoute({
    roomId: origin,
    direction: 'from_room',
    transportMode: isFlex ? 'flex' : 'ebike',
    accessPreference: accessPref,
  });

  const titles = [
    `1. ${origin.id} → ${pickup}`,
    `2. ${pickup} → ${drop}`,
    `3. ${drop} → ${destination.id}`,
  ];

  return `<section class="card reverse-journey">
    <div class="journey-header-row">
      <div>
        <span class="eyebrow">HÀNH TRÌNH TỪ PHÒNG ĐẾN PHÒNG</span>
        <h2>${origin.id} (${origin.purpose}) → ${destination.id} (${destination.purpose})</h2>
      </div>
      <span class="pill">${destination.floorLabel} · Cơ sở ${destination.campus}</span>
    </div>
    <div class="leg-tabs" role="tablist" aria-label="Ba chặng hành trình">
      ${titles
        .map(
          (name, i) =>
            `<button type="button" data-action="leg" data-value="${i + 1}" class="${leg === i + 1 ? 'active' : ''}" ${
              i === 2 && !allowed ? 'disabled title="Hoàn thành xác nhận xuống xe / trả xe để mở chặng vào phòng đích"' : ''
            }>${name}</button>`
        )
        .join('')}
    </div>
    ${
      leg === 1
        ? `<div class="leg-body">
            <h3>Chặng 1 · Từ ${origin.door} ra ${pickup}</h3>
            ${navOut.fallbackReason ? `<p class="core-rule-note">ℹ ${navOut.fallbackReason}</p>` : ''}
            <ol>${navOut.steps.map((s) => `<li>${s}</li>`).join('')}</ol>
            <p class="micro">${navOut.provenanceNote}</p>
            ${scenePanel('Mô phỏng 3D · Từ cửa phòng ra điểm đón', 'Đi thử từ phòng')}
            <button type="button" class="secondary" data-action="leg" data-value="2">Tới ${pickup} · Xem bản đồ đường phố →</button>
          </div>`
        : ''
    }
  </section>`;
}

export function scenePanel(label, button, { preview = '' } = {}) {
  const inferred =
    preview ||
    (/Cơ sở A|\bA\.\d/i.test(label)
      ? 'campus-a.jpg'
      : /Cơ sở E|\bE\d/i.test(label)
        ? 'campus-e.jpg'
        : /tuyến phố|FLEX|đạp điện/i.test(label)
          ? 'street.jpg'
          : '');
  const previewImg = inferred
    ? `<img class="scene-preview" src="./assets/previews/${inferred}" alt="" loading="lazy" decoding="async" onerror="this.remove()">`
    : '';
  return `<section class="playback" data-scene-preview="${inferred}"><div class="playback-head"><span class="playback-title">${label}</span></div><div class="canvas-stage">${previewImg}<span class="scene-loading" role="status">Đang tải mô hình 3D…</span><canvas aria-label="${label}"></canvas></div><div class="playback-controls"><output></output><input type="range" min="0" max="1000" value="0" data-seek aria-label="Tiến độ chạy thử"><button type="button" class="secondary" data-play>${button}</button></div></section>`;
}

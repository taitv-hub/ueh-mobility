// A damaged or missing sample must not prevent the booking UI from loading.
const [outbound, additions] = await Promise.all([
  import('./road-samples.js').catch(()=>({roadSamples:{}})),
  import('./route-library.js').catch(()=>({routes:{}}))
]);
const {roadSamples} = outbound;
const {routes} = additions;

export {flexJourney} from './flex.js';
export function roadFor(mode,from,to,plan) {
  const key=mode==='flex'?plan.stops.join(''):from+to+'-scooter';
  return key==='EA'?roadSamples.flex:routes[key];
}
export function journeyPanel(origin,destination,mode,leg,allowed) {
  const pickup=mode==='flex'?'Trạm E':'Xe XM-01';
  const drop=mode==='flex'?'Trạm A':'Cổng xe A-P1';
  const titles=['Phòng → '+pickup,pickup+' → '+drop,drop+' → '+destination.id];
  return `<section class="card reverse-journey"><h2>${origin.id} → ${destination.id}</h2>
    <div class="leg-tabs">${titles.map((name,i)=>`<button data-action="leg" data-value="${i+1}" class="${leg===i+1?'active':''}" ${i===2&&!allowed?'disabled':''}>${name}</button>`).join('')}</div>
    ${leg===1?`<h3>Đi bộ từ cửa ${origin.id}</h3><ol><li>Theo hành lang tầng ${origin.floor} tới cầu thang CT1.</li><li>Xuống tầng trệt, qua sảnh ra cổng Nguyễn Văn Thủ.</li><li>Từ cổng, đi bộ đến ${pickup} gần 06 Phan Kế Bính.</li></ol><p class="micro">Cửa, tầng, CT1 và cổng theo dữ liệu TCH. Cảnh đi bộ, độ cao và đoạn nối ngoài cổng mô phỏng.</p>${scenePanel('Đi bộ 3D','Đi thử từ phòng')}<button class="secondary" data-action="leg" data-value="2">Đến ${pickup} · mở bản đồ OSM</button>`:''}</section>`;
}
export function scenePanel(label,button) {
  return `<section class="playback"><details open><summary>${label}</summary><canvas aria-label="${label}"></canvas></details><div><output></output><input type="range" min="0" max="1000" value="0" data-seek aria-label="Tiến độ chạy thử"><button class="secondary" data-play>${button}</button></div></section>`;
}
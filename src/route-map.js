import { bayLayouts, bayLocalToLonLat } from './bay-layout.js';
import { stations, parking, campuses } from './data.js';
import { osmCorridor } from './data/osm-corridor.js';
import { getFlexFleetSnapshot, subscribeFlexFleet } from './flex-fleet.js';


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
      interactive: false, keyboard:false,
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

  if (!el || !globalThis.L) return () => {};
  el.replaceChildren();

  const map = L.map(el, { zoomSnap: 0.1, zoomControl: true, scrollWheelZoom: false, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false }).setView([10.7862, 106.6968], 15);
  map.attributionControl.setPrefix(false);
  map.attributionControl.addAttribution('© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> (ODbL)');
  renderLocalVectorBasemap(map);

  // Local vectors only: no map or location requests leave this preview.
  el.dataset.basemap = 'local-vector';

  if (!sample?.geometry?.coordinates?.length) {
    status.textContent = 'Chưa có dữ liệu tuyến cho hành trình này.';
    return () => map.remove();
  }

  const coords = sample.geometry.coordinates;
  const a = coords[0];
  const b = coords[coords.length - 1];
  const isFlex = mode === 'flex';
  const riding = ['boarded','riding'].includes(extra.trip?.status);
  const activeRide = isFlex && riding;
  const startCampus = stops[0];
  const endCampus = stops[stops.length - 1];

  if (!isFlex) {
    L.polyline(coords.map(ll), {
      interactive:false, color:'#f19b54', weight:26, opacity:0.26, lineCap:'round'
    }).addTo(map);
  }

  if (activeRide) {
    L.polyline(coords.map(ll), {color:'#fff', weight:11, interactive:false}).addTo(map);
  }
  const line = L.geoJSON(sample.geometry, {
    style: { color: activeRide ? '#156d7a' : isFlex ? '#146c54' : '#c96533',
      weight: activeRide ? 7 : 6.5, opacity: 0.96, className: activeRide ? 'ride-base-line' : '' },
  }).addTo(map);
  const travelled = activeRide ? L.polyline([],{
    color:'#bd4a18', weight:7, interactive:false, className:'ride-travelled-line'
  }).addTo(map) : null;

  const fitRoute = () => map.fitBounds(line.getBounds(), { paddingTopLeft: [62, 54], paddingBottomRight: [62, 54], maxZoom: 17, animate: false });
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

  const compactStart = isFlex ? `Đón · ${startCampus}` : parking[startCampus].id;
  const compactEnd = isFlex ? `Xuống · ${endCampus}` : parking[endCampus].id;
  const tipFor = campus => campus==='E' ? {direction:'top',offset:[0,-13]} : {direction:'bottom',offset:[0,13]};
  const startPin=pin(a, compactStart, '#005e69', true, tipFor(startCampus));
  const endPin=pin(b, compactEnd, '#f26f33', true, tipFor(endCampus));
  if(!isFlex)for(const [marker,campus]of[[startPin,startCampus],[endPin,endCampus]]){
    const snap=extra.baySnapshots?.[campus];
    if(snap)marker.bindPopup(snap.dataStatus==='unknown'?'Chưa có dữ liệu':`<b>${snap.id}</b> · ${snap.availableCount} xe sẵn sàng · ${snap.docks} chỗ trả trống`);
  }
  if (stops.length === 3 && sample.stops?.[1]) {
    pin(sample.stops[1], 'Trạm FLEX V · 115 Trần Quốc Thảo', '#2d6d82', false);
  }

  // On board, show the assigned stops and shuttle, not the walking connector pins.
  if (isFlex && !activeRide) {
    pin(campuses.E.gates.NVT.lonLat, 'Cổng E · 54 Nguyễn Văn Thủ', '#3a5a40', false);
    pin(campuses.A.gates.NDC.lonLat, 'Cổng A · 59C Nguyễn Đình Chiểu', '#3a5a40', false);
    pin(campuses.A.gates.PNT.lonLat, 'Cổng phụ 17 Phạm Ngọc Thạch', '#6b5344', false);
  } else if (!isFlex) {
    pin(stations.E.lonLat, 'Trạm FLEX E · 06 Phan Kế Bính', '#2d6d82', false);
    pin(stations.A.lonLat, 'Trạm FLEX A · Đ/d 138B Nguyễn Đình Chiểu', '#2d6d82', false);
    pin(campuses.A.gates.NDC.lonLat, 'Cổng chính A · 59C Nguyễn Đình Chiểu', '#3a5a40', false);
  }
  if (!activeRide) pin([106.695948, 10.782637], 'Hồ Con Rùa', '#2f7f98', false);

  // Đoạn đi bộ nối thật giữa sảnh/cổng trường và điểm đón/bãi xe (ghi rõ đoạn nối mô phỏng)
  const walkStartCoords =
    startCampus === 'E'
      ? isFlex
        ? [campuses.E.lonLat, campuses.E.gates.NVT.lonLat, [106.699142, 10.790083], a]
        : bayLayouts.E.walkLocal.map(p=>bayLocalToLonLat('E',p))
      : startCampus === 'A'
        ? isFlex
          ? [campuses.A.lonLat, campuses.A.gates.NDC.lonLat, a]
          : bayLayouts.A.walkLocal.map(p=>bayLocalToLonLat('A',p))
        : [];
  const walkEndCoords =
    endCampus === 'A'
      ? isFlex
        ? [b, campuses.A.gates.NDC.lonLat, campuses.A.lonLat]
        : bayLayouts.A.walkLocal.slice().reverse().map(p=>bayLocalToLonLat('A',p))
      : endCampus === 'E'
        ? isFlex
          ? [b, [106.699142, 10.790083], campuses.E.gates.NVT.lonLat, campuses.E.lonLat]
          : bayLayouts.E.walkLocal.slice().reverse().map(p=>bayLocalToLonLat('E',p))
        : [];

  for (const seg of activeRide ? [] : [walkStartCoords, walkEndCoords]) {
    if (seg.length >= 2) {
      L.polyline(seg.map(ll), { dashArray: '4 7', color: '#c95119', weight: 4 })
        .bindTooltip('Đi bộ')
        .addTo(map);
    }
  }

  // 2 xe FLEX-01 & FLEX-02 đồng bộ chung snapshot & số chỗ trống với Card và Điện thoại
  const selected = () => extra.getSelectedBusId?.() || extra.selectedBusId;
  const markers = new Map();
  let follow = false;
  let frame = 0;
  // Hide street names rather than layering them over buses, stops and controls.
  function deconflict() {
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{
      const rect=el.getBoundingClientRect();
      const reserved=[...el.parentElement.querySelectorAll('.map-pin-tip,.bus-live-chip,.ride-bus-symbol,.leaflet-control,.map-buttons')]
        .map(x=>x.getBoundingClientRect());
      for (const label of el.querySelectorAll('.street-name-chip span')) {
        const r=label.getBoundingClientRect();
        const blocked=r.left<rect.left || r.right>rect.right || r.top<rect.top || r.bottom>rect.bottom ||
          reserved.some(b=>r.right+4>b.left&&r.left-4<b.right&&r.top-4<b.bottom&&r.bottom+4>b.top);
        label.style.visibility=blocked?'hidden':'visible';
        if (!blocked) reserved.push(r);
      }
    });
  }

  // The sample scan fast-forwards to boarding. Keep this vehicle on the
  // selected route instead of showing it on the opposite leg of the live loop.
  const path=coords.map(ll);
  const lengths=[0];
  path.slice(1).forEach((point,i)=>lengths.push(lengths[i]+map.distance(path[i],point)));
  function rideProgress(now) {
    const duration = 45000;
    const elapsed = Number.isFinite(extra.trip?.boarded) ? now - extra.trip.boarded : 0;
    const progress = Math.max(0,Math.min(1,elapsed/duration));
    const d = progress * lengths.at(-1);
    let i=1;
    while(i<path.length-1&&lengths[i]<d)i++;
    const f=(d-lengths[i-1])/(lengths[i]-lengths[i-1]||1);
    const pos=path[i].map((x,j)=>path[i-1][j]+f*(x-path[i-1][j]));
    return {pos,index:i,progress,remaining:lengths.at(-1)-d};
  }
  const busIcon = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4.5" y="3" width="15" height="15" rx="3"/><path d="M5 11h14M8 18v3m8-3v3M8 15h.1m7.9 0h.1"/></svg>';
  let lastDistance = null;
  function paintRide(now) {
    const state=rideProgress(now);
    const vehicle=markers.get(extra.trip.vehicleId);
    vehicle?.setLatLng(state.pos);
    if (travelled) travelled.setLatLngs([...path.slice(0,state.index),state.pos]);
    if (status && activeRide) {
      const label = state.progress >= 1 ? 'Tới trạm' : '~'+(state.remaining/1000).toFixed(2)+' km';
      if (label!==lastDistance) {
        status.textContent=label;
        lastDistance=label;
      }
    }
    if (follow) map.panTo(state.pos,{animate:false});
    return state;
  }

  function syncFleet(now=Date.now()) {
    const rows=activeRide ? [{id:extra.trip.vehicleId}] : isFlex ? (extra.getFleet?.(now) || getFlexFleetSnapshot({
      originCampus:startCampus,destCampus:endCampus,viaV:stops.includes('V'),nowMs:now
    }).vehicles) : riding ? [{id:extra.trip.vehicleId}] : [];
    const focusId=riding ? extra.trip.vehicleId : selected();
    const positions=[];
    for (const v of [...rows].sort((a,b)=>Number(b.id===focusId)-Number(a.id===focusId))) {
      const chosen=v.id===focusId;
      const pos=(chosen&&riding)?rideProgress(now).pos:ll(v.lonLat);
      const pt=map.latLngToContainerPoint(pos);
      const close=positions.some(q=>Math.abs(pt.x-q.x)<80&&Math.abs(pt.y-q.y)<28);
      const hidden=!chosen&&(close || pt.x<31 || pt.x>el.clientWidth-31 || pt.y<14 || pt.y>el.clientHeight-14);
      positions.push(pt);
      let marker=markers.get(v.id);
      if(!marker) {
        const icon=activeRide
          ? L.divIcon({className:'bus-live-wrap',html:'<span class="ride-bus-symbol">'+busIcon+'</span>',iconSize:[36,36],iconAnchor:[18,18]})
          : L.divIcon({className:'bus-live-wrap',html:'<b class="bus-live-chip '+(chosen?'is-picked':'is-other')+'">'+v.id+'</b>',iconSize:[68,26],iconAnchor:[34,13]});
        marker=L.marker(pos,{icon,title:v.id,keyboard:isFlex&&!extra.trip,interactive:isFlex&&!extra.trip}).addTo(map);
        if (isFlex&&!extra.trip) marker.on('click',()=>extra.onBusClick?.(v.id));
        markers.set(v.id,marker);
      }
      marker.setLatLng(pos).setZIndexOffset(chosen?220:110);
      if(chosen && !activeRide) {
        const first=map.latLngToContainerPoint(ll(a)),last=map.latLngToContainerPoint(ll(b));
        const nearStart=pt.distanceTo(first)<90,nearEnd=pt.distanceTo(last)<90;
        const stopCampus=nearStart?startCampus:nearEnd?endCampus:null;
        const anchor=stopCampus==='E'?-18:stopCampus==='A'?52:13;
        const node=marker.getElement();
        if(node) node.style.marginTop=-anchor+'px';
      }
      const node=marker.getElement();
      if (node) {node.hidden=hidden;node.setAttribute('aria-label',v.id);if(activeRide)node.dataset.activeRide='true';}
      if (follow&&chosen&&!riding) map.panTo(pos,{animate:false});
    }
    if (riding) paintRide(now);
    deconflict();
  }
  syncFleet();
  let rideFrame = 0, lastRideFrame = 0;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  function advanceRide(frameTime) {
    if (frameTime - lastRideFrame >= 33) {
      lastRideFrame = frameTime;
      const {progress} = paintRide(Date.now());
      if (progress >= 1) return;
    }
    rideFrame = requestAnimationFrame(advanceRide);
  }
  if (activeRide && !reducedMotion.matches) rideFrame = requestAnimationFrame(advanceRide);
  const unsubscribe=(isFlex||riding)?subscribeFlexFleet(syncFleet):()=>{};
  const fit=el.parentElement.querySelector('[data-map-cmd="fit"]');
  const track=el.parentElement.querySelector('[data-map-cmd="follow"]');
  const stopFollow=()=>{follow=false;track?.setAttribute('aria-pressed','false');};
  if (fit) fit.onclick=()=>{stopFollow();fitRoute();syncFleet();};
  if (track) track.onclick=()=>{
    follow=!follow;
    track.setAttribute('aria-pressed',String(follow));
    if (!follow) fitRoute();
    syncFleet();
  };
  map.on('dragstart',stopFollow);
  map.on('moveend zoomend',deconflict);
  const observer=new ResizeObserver(()=>{map.invalidateSize();if(!follow)fitRoute();deconflict();});
  observer.observe(el);
  if (status && !activeRide) status.textContent='~'+(sample.distance/1000).toFixed(2)+' km';
  return ()=>{
    unsubscribe();observer.disconnect();
    map.stop();map.remove();cancelAnimationFrame(frame);cancelAnimationFrame(rideFrame);
  };
}

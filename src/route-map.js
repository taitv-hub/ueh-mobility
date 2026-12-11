import {stations,parking} from './data.js';
import {scenePanel} from './journey.js';
import {roadWorld,playScene} from './scene.js';

export function mountRoute(sample,mode,stops,done) {
  const el=document.querySelector('#osm-map'),status=document.querySelector('#osm-status'),list=document.querySelector('#road-steps');
  const map=L.map(el).setView([10.784,106.695],15);
  let tileError=false;
  const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'}).addTo(map);
  tiles.on('tileerror',()=>{if(!tileError){tileError=true;el.insertAdjacentHTML('afterend','<small class="micro">Một phần nền OSM chưa tải được. Tuyến mẫu và hướng dẫn chữ vẫn có sẵn.</small>')}});
  if(!sample?.geometry?.coordinates?.length){status.textContent='Chưa có dữ liệu tuyến cho hành trình này.';return ()=>map.remove()}
  const coords=sample.geometry.coordinates, a=coords[0], b=coords.at(-1);
  const ll=p=>[p[1],p[0]];
  const bus=mode==='flex',end=stops.at(-1),start=stops[0];
  const line=L.geoJSON(sample.geometry,{style:{color:'#16765d',weight:7,opacity:.95}}).addTo(map);
  map.fitBounds(line.getBounds(),{padding:[36,36],maxZoom:17});
  const first=bus?'Trạm '+start:'Xe điện gần '+start;
  const last=bus?'Trạm '+end:parking[end].vehicle;
  const mark=(loc,text)=>L.circleMarker(ll(loc),{radius:7,color:'#fff',weight:2,fillColor:'#173f35',fillOpacity:1}).bindTooltip(text,{permanent:true,direction:'auto'}).addTo(map);
  mark(a,first);mark(b,last);
  if(stops.length===3&&sample.stops?.[1])mark(sample.stops[1],'Trạm V');
  // Short foot connections are schematic and stop at the vehicle gate or bus stop.
  const walkStart=[a[0]+.00018,a[1]+.00010],walkEnd=[b[0]+.00021,b[1]-.00011];
  const foot=(p,q)=>L.polyline([ll(p),[q[1],p[0]],ll(q)],{dashArray:'3 7',color:'#af582e',weight:4}).bindTooltip('Đi bộ · mô phỏng').addTo(map);
  foot(walkStart,a);foot(b,walkEnd);
  status.textContent='Mô phỏng · nét liền là chặng xe theo phố ('+(sample.distance/1000).toFixed(1)+' km), nét đứt là đoạn đi bộ mẫu. Điểm ghim chưa khảo sát.';
  list.replaceChildren();
  const instructions=['Đi bộ tới '+first,...sample.steps.filter(s=>s.distance>0).map(s=>((s.modifier||'').includes('left')?'Rẽ trái':(s.modifier||'').includes('right')?'Rẽ phải':'Đi tiếp')+' · '+(s.name||'đường nối')+' · '+Math.round(s.distance)+' m'),'Đến '+last+(bus?' · xuống xe':' · trả xe tại bãi được phép')];
  for(const item of instructions){const li=document.createElement('li');li.textContent=item;list.append(li)}
  const model=bus?'Buýt FLEX':'Xe máy điện';
  status.insertAdjacentHTML('afterend',scenePanel(model+' chạy trên tuyến 3D','Chạy thử '+model));
  const marker=L.circleMarker(ll(a),{radius:5,color:'#ffbd44',fillOpacity:1,fillColor:'#202e35'}).addTo(map);
  const stop=playScene(document.querySelector('.osm-status + .playback'),roadWorld(mode,sample,first,last),done,p=>marker.setLatLng(p));
  return ()=>{stop();map.remove()};
}
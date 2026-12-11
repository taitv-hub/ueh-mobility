import {stations,parking} from './data.js';
import {indoorMap} from './map.js';
import {roadFor,scenePanel,flexJourney} from './journey.js';
import {indoorWorld,playScene} from './scene.js';

const DURATION=[5800,2100,8500,2100,5300];
const GROUP=[0,0,1,2,2];
const total=DURATION.reduce((a,b)=>a+b,0);
const clamp=(x)=>Math.max(0,Math.min(1,x));

export function continuousPhase(ms) {
  let t=Math.max(0,ms);
  for(let i=0;i<DURATION.length;i++){
    if(t<DURATION[i])return {i,p:t/DURATION[i],group:GROUP[i]};
    t-=DURATION[i];
  }
  return {i:5,p:1,group:2};
}

export function openContinuous({origin,destination,mode,startMode=mode}) {
  const modal=document.createElement('dialog');
  modal.className='continuous-journey';
  modal.setAttribute('aria-labelledby','continuous-title');
  modal.innerHTML='<div class="cj-shell"><div class="cj-head"><div><span class="eyebrow">UEH MOBILITY · MÔ PHỎNG</span><h2 id="continuous-title"></h2></div><button class="cj-close" type="button" aria-label="Đóng hành trình">×</button></div><div class="cj-modes" role="group" aria-label="Phương tiện mô phỏng"><button type="button" data-cj-mode="flex">Xe FLEX</button><button type="button" data-cj-mode="scooter">Xe máy điện</button></div><ol class="cj-timeline" aria-label="Các chặng của hành trình"></ol><div class="cj-track" role="progressbar" aria-label="Tiến độ toàn hành trình" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span></div><div class="cj-screen"><div class="cj-view"></div><span class="cj-view-badge"></span></div><div class="cj-instruction" role="status" aria-live="polite"><span class="cj-kicker"></span><h3></h3><p></p></div><div class="cj-controls"><button type="button" data-cj="pause">Tạm dừng</button><button type="button" data-cj="speed" aria-label="Đổi tốc độ phát">1×</button><button type="button" data-cj="next">Qua bước</button><button type="button" data-cj="restart" hidden>Chạy lại</button></div><p class="cj-foot">Tự chuyển chặng trong bản demo. Không đặt vé, mở khóa hay trả xe thật.</p></div>';
  document.body.append(modal);
  const $=(s)=>modal.querySelector(s);
  const mapView=$('.cj-view'), timeline=$('.cj-timeline'), bar=$('.cj-track'), pause=$('[data-cj="pause"]'),next=$('[data-cj="next"]'),restart=$('[data-cj="restart"]');
  const badge=$('.cj-view-badge');
  $('#continuous-title').textContent=origin.id+' → '+destination.id;
  let selected=startMode==='flex'?'flex':'scooter', elapsed=0, speed=1, running=true, last=0, frame=0, seen=-1, noteKey='', surface='', release=()=>{}, paint=()=>{};
  let from=origin.campus,to=destination.campus;
  let destinationLot=parking[to], originStation=stations[from], dropStation=stations[to];

  function endpoints() {
    const flex=selected==='flex';
    return {flex,pickup:flex?originStation.name:'Xe XM-01',drop:flex?dropStation.name:destinationLot.vehicle};
  }
  function updateModes(){
    modal.querySelectorAll('[data-cj-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.cjMode===selected)));
  }
  function drawTimeline(group,finished){
    const {pickup,drop}=endpoints();
    timeline.replaceChildren();
    [['Đi bộ',origin.id+' → '+pickup],[selected==='flex'?'Đi FLEX':'Chạy xe điện',pickup+' → '+drop],['Đến phòng',drop+' → '+destination.id]].forEach(([name,detail],i)=>{
      const li=document.createElement('li');li.className=finished||i<group?'done':i===group?'current':'';
      if(!finished&&i===group)li.setAttribute('aria-current','step');
      const b=document.createElement('b');b.textContent=name;
      const s=document.createElement('small');s.textContent=detail;
      li.append(b,s);timeline.append(li);
    });
  }
  function point(el, x,y){el.setAttribute('cx',x);el.setAttribute('cy',y);}

  function mount(which){
    if(which===surface)return;
    release();release=()=>{};paint=()=>{};surface=which;mapView.replaceChildren();
    const {flex,pickup,drop}=endpoints();
    if(which==='departure'){
      badge.textContent='3D · RA ĐIỂM ĐÓN';
      mapView.innerHTML=scenePanel('Minh họa đường từ phòng ra điểm đón','Phát');
      const host=mapView.querySelector('.playback');
      try{
        release=playScene(host,indoorWorld(origin,selected),()=>{});
        const seek=host.querySelector('[data-seek]');
        paint=(p)=>{seek.value=String(Math.round(1000*p));seek.oninput()};
      }catch(error){
        mapView.replaceChildren();
        const fallback=document.createElement('p');fallback.className='cj-placeholder';fallback.textContent=origin.door+' → Cầu thang CT1 → Cổng Nguyễn Văn Thủ → '+pickup;mapView.append(fallback);
      }
    } else if(which==='street'){
      badge.textContent='2D · TUYẾN NGOÀI ĐƯỜNG';
      const plan=flexJourney(from,to,false);
      const road=roadFor(selected,from,to,plan);
      const coords=road?.geometry?.coordinates;
      if(!globalThis.L||!coords?.length){
        const fallback=document.createElement('p');fallback.className='cj-placeholder';fallback.textContent=pickup+' → '+drop+' · tuyến mô phỏng';mapView.append(fallback);
        return;
      }
      const el=document.createElement('div');el.className='cj-leaflet';el.setAttribute('aria-label','Bản đồ từ '+pickup+' tới '+drop);mapView.append(el);
      const map=L.map(el,{scrollWheelZoom:false});
      release=()=>map.remove();
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'}).addTo(map);
      const line=L.geoJSON(road.geometry,{style:{color:'#19755d',weight:6,opacity:.9}}).addTo(map);
      const ll=([lon,lat])=>[lat,lon];
      map.fitBounds(line.getBounds(),{padding:[33,33],maxZoom:16});
      for(const [p,label] of [[coords[0],pickup],[coords.at(-1),drop]]){
        L.circleMarker(ll(p),{radius:5,color:'#fff',weight:2,fillColor:'#16735b',fillOpacity:1}).bindTooltip(label,{direction:'auto'}).addTo(map);
      }
      const marker=L.circleMarker(ll(coords[0]),{radius:8,color:'#fff',weight:2,fillColor:'#e58248',fillOpacity:1}).addTo(map);
      let distances=[0];for(let i=1;i<coords.length;i++){distances.push(distances[i-1]+Math.hypot(coords[i][0]-coords[i-1][0],coords[i][1]-coords[i-1][1]));}
      paint=(p)=>{
        const dist=distances.at(-1)*p;let i=1;while(i<coords.length-1&&distances[i]<dist)i++;
        const t=(dist-distances[i-1])/(distances[i]-distances[i-1]||1),a=coords[i-1],b=coords[i];
        marker.setLatLng([a[1]+(b[1]-a[1])*t,a[0]+(b[0]-a[0])*t]);
      };
    } else {
      badge.textContent='2D · TẦNG '+destination.floor;
      const access=destination.id==='E302'?'Cầu thang':'Thang máy';
      mapView.innerHTML=indoorMap(destination,access,false);
      const svg=mapView.querySelector('svg');
      const path=svg.querySelector('path[stroke-dasharray]');
      const dot=document.createElementNS('http://www.w3.org/2000/svg','circle');
      dot.setAttribute('r','9');dot.setAttribute('fill','#e58248');dot.setAttribute('stroke','#fff');dot.setAttribute('stroke-width','3');svg.append(dot);
      paint=(p)=>{const pt=path.getPointAtLength(path.getTotalLength()*p);point(dot,pt.x,pt.y);};
    }
  }

  function sync(){
    const {i,p,group}=continuousPhase(elapsed);
    const {flex,pickup,drop}=endpoints();
    const which=i<2?'departure':i<4?'street':'arrival';
    if(i!==seen){
      mount(which);
      drawTimeline(group,i===5);modal.dataset.autoPhase=String(i);seen=i;
      next.hidden=i===5;pause.hidden=i===5;restart.hidden=i!==5;
    }
    let title,detail,kicker;
    if(i===0){
      const step=p<.25?'Ra khỏi '+origin.door:p<.62?'Xuống cầu thang CT1':'Ra cổng Nguyễn Văn Thủ';
      [kicker,title,detail]=['ĐI BỘ · CHẶNG 1/3',step,'Đi bộ tiếp đến '+pickup+' tại '+originStation.address+'.'];
    }else if(i===1){
      [kicker,title,detail]=['NHẬN XE · CHẶNG 1/3',flex?'Mô phỏng giữ chỗ và quét vé FLEX':'Mô phỏng quét QR và mở khóa',flex?'Xe mẫu FLEX-01 · đón tại '+pickup+'.':'Xe mẫu XM-01 · bắt đầu lượt thuê mô phỏng.'];
    }else if(i===2){
      [kicker,title,detail]=['TRÊN ĐƯỜNG · CHẶNG 2/3',flex?'Đang đi xe FLEX':'Đang chạy xe điện','Theo tuyến giữa '+pickup+' và '+drop+'.'];
    }else if(i===3){
      [kicker,title,detail]=['CHUYỂN SANG ĐI BỘ · CHẶNG 3/3',flex?'Mô phỏng xuống xe tại '+drop:'Mô phỏng trả xe tại '+destinationLot.id,'Tiếp tục qua '+destinationLot.pedestrian+' để vào '+destinationLot.lobby+'.'];
    }else if(i===4){
      const step=p<.25?'Vào '+destinationLot.lobby:p<.6?'Lên tầng '+destination.floor:'Theo hành lang tới '+destination.door;
      [kicker,title,detail]=['ĐI BỘ · CHẶNG 3/3',step,'Điểm đến giữ nguyên: '+destination.door+' · tầng '+destination.floor+'.'];
    }else{
      [kicker,title,detail]=['HOÀN TẤT HÀNH TRÌNH','Đã tới '+destination.door,'Tầng '+destination.floor+' · cơ sở '+to+'. Đây là hành trình mô phỏng.'];
    }
    const key=kicker+'|'+title+'|'+detail;
    if(key!==noteKey){$('.cj-kicker').textContent=kicker;$('.cj-instruction h3').textContent=title;$('.cj-instruction p').textContent=detail;noteKey=key;}
    const percent=Math.round(clamp(elapsed/total)*100);
    bar.firstElementChild.style.width=percent+'%';bar.setAttribute('aria-valuenow',String(percent));
    paint(i===0?p:i===1?1:i===2?p:i===3?1:i===4?p:1);
  }
  function tick(now){
    if(!modal.open||!running)return;
    if(last)elapsed=Math.min(total,elapsed+Math.min(now-last,150)*speed);
    last=now;sync();
    if(elapsed<total)frame=requestAnimationFrame(tick);else running=false;
  }
  function play(){running=true;last=0;pause.textContent='Tạm dừng';cancelAnimationFrame(frame);frame=requestAnimationFrame(tick);}
  function start(){elapsed=0;seen=-1;noteKey='';surface='';updateModes();sync();play();}
  let prior=document.activeElement;
  modal.addEventListener('close',()=>{running=false;cancelAnimationFrame(frame);release();modal.remove();document.body.classList.remove('cj-open');prior?.focus();},{once:true});
  $('.cj-close').onclick=()=>modal.close();
  pause.onclick=()=>{if(running){running=false;cancelAnimationFrame(frame);pause.textContent='Tiếp tục';}else play();};
  next.onclick=()=>{const {i}=continuousPhase(elapsed);elapsed=DURATION.slice(0,i+1).reduce((a,b)=>a+b,0);sync();};
  restart.onclick=start;
  $('[data-cj="speed"]').onclick=(e)=>{speed=speed===1?2:1;e.currentTarget.textContent=speed+'×';};
  modal.querySelectorAll('[data-cj-mode]').forEach(button=>button.onclick=()=>{if(selected!==button.dataset.cjMode){selected=button.dataset.cjMode;start();}});
  modal.showModal();document.body.classList.add('cj-open');start();
}

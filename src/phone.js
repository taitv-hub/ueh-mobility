import {rooms} from './data.js';
import {makeQR} from './qr.js';
import {advance, details, initial, slots} from './phone-flow.js';
const icons={"route":"<circle cx=\"5\" cy=\"18\" r=\"2\"/><circle cx=\"19\" cy=\"6\" r=\"2\"/><path d=\"M7 18h9a3 3 0 000-6H8a3 3 0 010-6h9\"/>","bus":"<rect x=\"4\" y=\"3\" width=\"16\" height=\"15\" rx=\"3\"/><path d=\"M4 11h16M8 18v3m8-3v3M8 15h.01m8 0h.01M9 6h6\"/>","scooter":"<circle cx=\"5\" cy=\"17\" r=\"3\"/><circle cx=\"19\" cy=\"17\" r=\"3\"/><path d=\"M5 17h8l4-12h3m-7 12 6 .1M6 9h5\"/>","door":"<path d=\"M4 21h16M7 21V4h10v17m-4-9h.01\"/>","pin":"<path d=\"M20 10c0 6-8 11-8 11s-8-5-8-11a8 8 0 1116 0z\"/><circle cx=\"12\" cy=\"10\" r=\"2.5\"/>","arrow":"<path d=\"M4 12h15m-6-6 6 6-6 6\"/>","back":"<path d=\"M19 12H5m6 6-6-6 6-6\"/>","check":"<path d=\"m5 12 4 4L19 6\"/>","qr":"<rect x=\"3\" y=\"3\" width=\"6\" height=\"6\" rx=\"1\"/><rect x=\"15\" y=\"3\" width=\"6\" height=\"6\" rx=\"1\"/><rect x=\"3\" y=\"15\" width=\"6\" height=\"6\" rx=\"1\"/><path d=\"M15 15h3v3h3m-6 3h1m5-6v1\"/>","up":"<path d=\"M4 21V16h5v-5h5V6h6M16 2h5v5\"/>"};
const icon=name=>`<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
const labels=['Điểm đến','Phương tiện','Nhận xe','Trên đường','Vào tòa','Hoàn tất'];
const app=document.querySelector('#phone-app');
let state=initial(), timer=0;
if(new URLSearchParams(location.search).get('mode')==='scooter')state.mode='scooter';
const button=(action,label,klass='primary',symbol='arrow')=>`<button type="button" class="${klass}" data-act="${action}">${label} ${icon(symbol)}</button>`;
const roomOption=(x)=>`Phòng ${x.id} · Tầng ${x.floor}`;
const select=(field,label,items,current)=>`<label class="field"><span>${label}</span><select data-field="${field}">${items.map(([value,text])=>`<option value="${value}" ${value===current?'selected':''}>${text}</option>`).join('')}</select></label>`;
const point=(symbol,title,desc)=>`<li><span>${icon(symbol)}</span><div><strong>${title}</strong><small>${desc}</small></div></li>`;

const cityStreets=Array.from({length:10},(_,i)=>`<path d="M${20+i*40} -20l-70 225"/>`).join('')+Array.from({length:8},(_,i)=>`<path d="M-10 ${i*29-28}l390 88"/>`).join('');
function city(d,phase='plan'){
 const to=d.dest.id, from=d.origin.id;
 const moving=phase==='ride'&&!state.atDrop, reached=phase==='ride'&&state.atDrop;
 const route='M56 119H95Q113 119 113 102V93Q113 76 130 76H181Q198 76 198 59V50Q198 38 211 38H280';
 return `<div class="city-map ${moving?'is-moving':''}"><svg viewBox="0 0 340 156" role="img" aria-label="Tuyến minh họa ${from} đến ${to}">
   <defs><pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#8faaa0" opacity=".38"/></pattern></defs>
   <rect width="340" height="156" fill="#e7efe2"/><rect width="340" height="156" fill="url(#dots)"/>
   <g stroke="#fffdf5" opacity=".96" stroke-width="4" fill="none">${cityStreets}</g>
   <path d="M-10 122 Q113 178 345 130" fill="none" stroke="#bccfc1" stroke-width="13"/>
   <path d="${route}" fill="none" stroke="#fffdf5" stroke-width="11" stroke-linecap="round"/>
   <path class="city-route" d="${route}" fill="none" stroke="#24654d" stroke-width="5" stroke-linecap="round" pathLength="100"/>
   <circle cx="56" cy="119" r="7" fill="#fffcf6" stroke="#24654d" stroke-width="3"/><circle cx="280" cy="38" r="8" fill="#eef1d5" stroke="#24654d" stroke-width="3"/>
   <circle class="car" cx="${reached?280:113}" cy="${reached?38:88}" r="6" fill="#beef7b" stroke="#173e30" stroke-width="2"/>
   <g font-size="11.5" font-weight="800" fill="#183a30"><text x="19" y="144">${phase==='ride'?d.pickup:from}</text><text text-anchor="end" x="317" y="24">${phase==='ride'?d.drop:to}</text></g>
 </svg><span class="map-demo">SƠ ĐỒ MẪU</span></div>`;
}

function floorMap(d){
 return `<div class="city-map indoor"><svg viewBox="0 0 340 156" role="img" aria-label="Minh họa đường trên tầng ${d.dest.floor} tới ${d.dest.door}">
 <rect width="340" height="156" fill="#e7efe2"/>
 <g fill="#fffdf8" stroke="#9eb6a7" stroke-width="2"><rect x="20" y="29" width="300" height="96" rx="9"/><path d="M70 29v35m52-35v35m52-35v35m57-35v35m46-35v35M70 90v35m52-35v35m52-35v35m57-35v35m46-35v35M20 64h300M20 90h300"/></g>
 <rect x="232" y="30" width="44" height="33" fill="#cff09b"/>
 <path d="M54 77h201V53" stroke="#24654d" stroke-width="4" stroke-dasharray="4 5" fill="none" stroke-linecap="round"/>
 <circle cx="54" cy="77" r="6" fill="#fff" stroke="#24654d" stroke-width="3"/>
 <circle cx="255" cy="51" r="6" fill="#24654d"/>
 <text x="37" y="110" font-size="11" fill="#183a30" font-weight="750">Thang</text><text x="255" y="20" text-anchor="middle" font-size="12" fill="#183a30" font-weight="800">${d.dest.id}</text></svg><span class="map-demo">TẦNG ${d.dest.floor} · MINH HỌA</span></div>`;
}
const qrTile=code=>{
 let svg='';
 try{svg=makeQR(code);}catch{}
 return `<div class="qr-box"><div class="qr-visual" aria-hidden="true">${svg||icon('qr')}</div><div><strong>${code}</strong><small>Mã minh họa</small></div></div>`;
};
function screen(d){
 switch(state.step){
 case 0:return {
  title:'Bạn đi đâu?',desc:'Chọn phòng đích một lần, tới tận cửa.',
  main:city(d)+`<div class="fields">${select('start','ĐI TỪ',rooms.map(x=>[x.id,roomOption(x)]),state.origin)}${select('room','ĐẾN PHÒNG',rooms.filter(x=>x.campus!==d.from).map(x=>[x.id,roomOption(x)]),state.dest)}</div>`,
  cta:button('compare','Tìm đường')
 };
 case 1:return {
  title:'Chọn cách đi',desc:`${state.origin} → ${state.dest} · Thời gian minh họa`,
  main:`<div class="mode-list" role="group" aria-label="Phương tiện">
  <button type="button" data-act="mode" data-value="flex" class="mode-card" aria-pressed="${d.flex}"><span class="mode-icon">${icon('bus')}</span><span><strong>Xe FLEX</strong><small>Đi chung · Còn ${d.available} chỗ mẫu</small></span><b>32′</b></button>
  <button type="button" data-act="mode" data-value="scooter" class="mode-card" aria-pressed="${!d.flex}"><span class="mode-icon scooter">${icon('scooter')}</span><span><strong>Xe máy điện</strong><small>Tự chạy · Xe mẫu ${d.vehicle.id}</small></span><b>25′</b></button>
  </div><div class="option-note"><span>${icon('pin')}</span><div><strong>${d.pickup} → ${d.drop}</strong><small>${d.pickupLabel}</small></div></div>${d.flex?select('slot','GIỜ ĐÓN MẪU',slots.map(x=>[x,x]),state.slot):`<p class="soft-note">Xe mẫu còn ${d.vehicle.battery}% pin. Chưa mở khóa xe.</p>`}`,
  cta:button('confirm',d.flex?'Giữ một chỗ':'Tới điểm nhận xe')
 };
 case 2:return {
  title:d.flex?'Vé FLEX của bạn':'Nhận xe máy điện',desc:d.flex?`Đã giữ 1 chỗ · đón lúc ${d.slot}`:`${d.vehicle.id} · ${d.vehicle.battery}% pin · xe mẫu`,
  main:`<ol class="point-list">${point('pin','Đi bộ tới '+d.pickup,(d.flex?d.pickupLabel:d.vehicle.location)+' · vị trí mẫu')}</ol>
  ${qrTile(d.flex?d.ticketCode:d.vehicle.code)}
  <p class="soft-note">${d.flex?'Xe FLEX-01 · Biển số mẫu 59B-123.45. Bấm để diễn thử xác nhận khi lên xe.':'Bấm để mô phỏng đọc QR và mở khóa. Trình duyệt không bật camera.'}</p>`,
  cta:button('board',d.flex?'Xác nhận lên xe':'Mô phỏng quét QR', 'primary',d.flex?'check':'qr')
 };
 case 3:return {
  title:state.atDrop?(d.flex?'Đã tới '+d.drop:'Đã tới bãi '+d.drop):'Đang di chuyển',
  desc:`${d.pickup} → ${d.drop} · ${d.flex?'Xe FLEX':'Xe máy điện'}`,
  main:city(d,'ride')+`<div class="option-note"><span>${icon(state.atDrop?'check':'pin')}</span><div><strong>${d.drop}</strong><small>${d.dropLabel}</small></div></div>
  ${state.atDrop&&!d.flex?select('lot','BÃI TRẢ XE',[[d.lot.id,d.lot.id+' · Đúng bãi'],['OTHER','Bãi khác']],state.notice?'OTHER':d.lot.id):''}`,
  cta:state.atDrop?button('drop',d.flex?'Xuống xe và đi bộ':'Xác nhận trả xe'):button('reach','Mô phỏng tới điểm trả','primary')
 };
 case 4:return {
  title:'Đi tiếp vào tòa',desc:`${d.flex?'Đã xuống xe':'Đã trả xe'} · Đích vẫn là ${state.dest}`,
  main:floorMap(d)+`<ol class="point-list small-points">${point('pin',d.lot.lobby,d.flex?'Từ '+d.drop+', đi bộ tới sảnh.':'Qua '+d.lot.pedestrian+'.')}${point('up','Lên tầng '+d.dest.floor,'Đi theo chỉ dẫn ở sảnh.')}${point('door',d.dest.door,'Theo hành lang tới đúng cửa.')}</ol>`,
  cta:button('finish','Xác nhận đã tới phòng','primary','check')
 };
 default:return {
  title:'Đã tới '+d.dest.door,desc:`Cơ sở ${d.to} · Tầng ${d.dest.floor}`,
  main:`<div class="done-mark">${icon('check')}</div><div class="done-ticket"><strong>${state.origin} → ${state.dest}</strong><p>Đi bộ · ${d.flex?'Xe FLEX':'Xe máy điện'} · Vào tòa</p><small>Đã hoàn tất hành trình mô phỏng.</small></div>`,
  cta:button('reset','Thử hành trình khác')
 };
 }
}
function render(focus=false){
 const d=details(state), page=screen(d);
 const group=[0,1,1,2,3,3][state.step];
 document.querySelectorAll('[data-explain]').forEach((el,i)=>el.setAttribute('aria-current',i===group?'step':'false'));
 app.innerHTML=`<div class="app-nav">${state.step===1?`<button type="button" data-act="back" class="icon-button" aria-label="Quay lại">${icon('back')}</button>`:`<span class="app-mark">${icon('route')}</span>`}<strong>Mobility</strong><span class="sim-tag">DEMO</span>${state.step>1&&state.step<5?`<button type="button" class="reset-lite" data-act="reset">Làm lại</button>`:''}</div>
  <div class="app-body">
  <div class="step-head"><span>${labels[state.step]}</span><span>${String(state.step+1).padStart(2,'0')} / 06</span></div>
  <div class="step-meter" role="progressbar" aria-label="Tiến độ" aria-valuemin="0" aria-valuemax="6" aria-valuenow="${state.step+1}">${labels.map((_,i)=>`<span class="${i<state.step?'past':i===state.step?'current':''}"></span>`).join('')}</div>
  <h2 tabindex="-1">${page.title}</h2><p class="app-desc">${page.desc}</p>
  <div class="app-content">${page.main}</div>
  <div class="app-actions">${state.notice?`<p class="notice" role="alert">${state.notice}</p>`:''}${page.cta}</div>
  </div>`;
 if(focus)app.querySelector('h2').focus({preventScroll:true});
}
function advanceUI(action,value){
 const previous=state, next=advance(state,action,value);
 if(next===previous)return;
 state=next;render(previous.step!==state.step);
 if(previous.step!==state.step || action==='reach' || action==='reset')clearTimeout(timer);
 if(state.step===3&&previous.step!==3){
  timer=setTimeout(()=>advanceUI('reach'),6500);
 }
 if(action==='mode')app.querySelector(`[data-act="mode"][data-value="${state.mode}"]`)?.focus({preventScroll:true});
 if(['slot','start','room'].includes(action))app.querySelector(`[data-field="${action}"]`)?.focus({preventScroll:true});
}
app.addEventListener('click',e=>{
 const el=e.target.closest('[data-act]');if(!el)return;
 advanceUI(el.dataset.act,el.dataset.act==='drop'?app.querySelector('[data-field="lot"]')?.value:el.dataset.value);
});
app.addEventListener('change',e=>{const field=e.target.dataset.field;if(field&&field!=='lot')advanceUI(field,e.target.value);});
render();

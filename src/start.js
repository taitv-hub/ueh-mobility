import { translate } from './i18n.js?v=20261217-campus-link';
import { createBikeMapCanvas } from './bike-navigation-screen.js';
import { rooms, stations, parking } from './data.js';
import { STORE_KEY, restore } from './mobility.js';
import { consumeHelpHandoff } from './help-tour.js?v=20261217-campus-link';

const vi={
  bikeIntroTitle:'Xe đạp điện, tự chọn hành trình', chooseBikeOrigin:'Chọn điểm đi',
  introTitle:'Campus Link', introCopy:'Tra cứu chuyến đi và chỉ đường đến phòng học.',
  step1:'Bước 1 / 2', step2:'Bước 2 / 2', modeTitle:'Bạn muốn đi bằng gì?',
  flex:'Xe buýt UEH FLEX', flexCopy:'Xem giờ đón, chọn ghế và quét vé.',
  ebike:'Xe đạp điện', bikeCopy:'Nhận xe tại bãi và tự đi tới cơ sở kia.',
  resume:'Tiếp tục chuyến đang đi', changeMode:'Đổi phương tiện', routeTitle:'Chọn hành trình',
  routeCopy:'Chọn điểm đi và phòng đến ở cơ sở còn lại.',
  origin:'Điểm đi', destination:'Phòng đến', viewTrips:'Xem chuyến', campus:'Cơ sở',
  originPlaceholder:'Chọn điểm xuất phát', destPlaceholder:'Chọn phòng đến', chooseOrigin:'Chọn điểm đi trước',
  nodeFlex:'Trạm FLEX', nodeBike:'Bãi xe điện', noOrigin:'Chọn điểm đi để xem các phòng đến phù hợp.',
  classroom:'Phòng học', room:'Phòng', active:'Tiếp tục chuyến đang đi trước khi chọn chuyến mới.',
  disclaimer:'', docTitle:'Bắt đầu chuyến | Campus Link',
  help:'Hướng dẫn', closeTip:'Đóng', modeTip:'Chọn FLEX để đi xe buýt hoặc Xe đạp điện để tự đi. Sau đó bạn sẽ chọn điểm đi và phòng đến.',
  routeTip:'Chọn phòng hoặc trạm xuất phát. Bạn sẽ thấy danh sách phòng ở cơ sở còn lại. Bấm Xem chuyến để mở bản đồ.'
};
const en={
  bikeIntroTitle:'E-bike, your route', chooseBikeOrigin:'Choose a starting point',
  introTitle:'Campus Link', introCopy:'Find departures and get directions to your classroom.',
  step1:'Step 1 of 2', step2:'Step 2 of 2', modeTitle:'How do you want to travel?',
  flex:'UEH FLEX shuttle', flexCopy:'Check pickup times, pick a seat and scan your ticket.',
  ebike:'E-bike', bikeCopy:'Pick up a bike and ride to the other campus.',
  resume:'Continue your trip', changeMode:'Change transport', routeTitle:'Plan your route',
  routeCopy:'Pick a starting point and a room at the other campus.',
  origin:'Starting point', destination:'Destination room', viewTrips:'See trips', campus:'Campus',
  originPlaceholder:'Choose a starting point', destPlaceholder:'Choose a room', chooseOrigin:'Choose a starting point first',
  nodeFlex:'FLEX stop', nodeBike:'E-bike bay', noOrigin:'Choose a starting point to see rooms at the other campus.',
  classroom:'Classroom', room:'Room', active:'Continue your active trip before starting a new one.',
  disclaimer:'', docTitle:'Start a trip | Campus Link',
  help:'Help', closeTip:'Close', modeTip:'Pick FLEX for a shuttle or E-bike to ride yourself. Next, choose where to start and which room to visit.',
  routeTip:'Choose a room or stop to start from. The list shows rooms on the other campus. Select See trips to open the map.'
};
const copy=()=>document.documentElement.lang==='en'?en:vi;
const $=selector=>document.querySelector(selector);
const form=$('#route-form'), start=$('#start-origin'), dest=$('#start-dest');
const isMode=v=>v==='flex'||v==='ebike';
const roomMap=new Map(rooms.filter(r=>['A','E'].includes(r.campus)).map(r=>[r.id,r]));
const campusOf=id=>roomMap.get(id)?.campus || (['A','E'].includes(id)?id:null);
const otherCampus=id=>campusOf(id)==='A'?'E':campusOf(id)==='E'?'A':null;
const stateFromUrl=()=>{
  const q=new URLSearchParams(location.search);
  const mode=q.get('mode'), from=q.get('from')||'', to=q.get('to')||'';
  return { mode:isMode(mode)?mode:null, from:campusOf(from)?from:'', to:roomMap.has(to)&&roomMap.get(to).campus===otherCampus(from)?to:'' };
};
let plan=stateFromUrl();
let active;
let bikeViewer, viewerPending=false, viewerGeneration=0;
async function syncBikeViewer(){
  const section=$('#ebike-intro'),host=$('#ebike-viewer-host');
  if(!section||!host)return;
  section.hidden=plan.mode!=='ebike';
  if(section.hidden){viewerGeneration++;bikeViewer?.dispose();bikeViewer=null;return;}
  const options={lang:document.documentElement.lang,mapCanvas:createBikeMapCanvas({...plan,lang:document.documentElement.lang}),disableWebGL:new URLSearchParams(location.search).get('webgl')==='off'};
  if(bikeViewer){bikeViewer.setLanguage?.(options.lang);bikeViewer.setMapCanvas?.(options.mapCanvas);return;}
  if(viewerPending)return;
  const id=++viewerGeneration;viewerPending=true;
  try{const {mountEbikeViewer}=await import('./ebike-viewer.js');if(id!==viewerGeneration)return;bikeViewer=await mountEbikeViewer(host,options);if(id!==viewerGeneration){bikeViewer?.dispose();bikeViewer=null;}}
  catch{host.dataset.viewerState='fallback';}
  finally{viewerPending=false;if(id!==viewerGeneration&&plan.mode==='ebike')queueMicrotask(syncBikeViewer);}
}

let helpOpen=false;
try { helpOpen=consumeHelpHandoff(sessionStorage); } catch {}
function tripURL(trip,guided=false) {
  const url=new URL('./trip.html',location.href);
  const data={mode:trip.mode,from:trip.origin,to:trip.room,lang:document.documentElement.lang};
  if (guided) data.entry='guided';
  for (const [key,val] of Object.entries(data)) url.searchParams.set(key,val);
  return url;
}
function readActive() {
  try { return restore(localStorage.getItem(STORE_KEY)).trip; }
  catch { return undefined; }
}
function pick(list,text,groups) {
  const o=document.createElement('option');o.value='';o.textContent=text;o.disabled=true;list.replaceChildren(o);
  for (const [name,options] of groups) {
    const group=document.createElement('optgroup');group.label=name;
    for (const [id,label] of options) { const opt=document.createElement('option');opt.value=id;opt.textContent=label;group.append(opt); }
    list.append(group);
  }
}
function roomLabel(row,t){
  const label=t===vi?row.purpose:row.purpose==='Phòng học'?t.classroom:t.room;
  return row.id+' · '+label;
}
function updateActive(t) {
  active=readActive();
  const resume=$('#resume-journey');
  resume.hidden=!active;
  if (active) {
    resume.href=tripURL(active,true).href;
    $('#resume-route').textContent=active.origin+' → '+active.room+' · '+t[active.mode];
  }
}
function setUrl(push=false) {
  const url=new URL(location.href);
  for (const key of ['mode','from','to']) {
    if (plan[key]) url.searchParams.set(key,plan[key]);
    else url.searchParams.delete(key);
  }
  history[push?'pushState':'replaceState'](history.state,'',url);
}
function updateRouteControls() {
  const t=copy(), target=otherCampus(plan.from);
  const hint=$('#route-hint');
  form.querySelector('button[type=submit]').disabled=!!active || !target || roomMap.get(plan.to)?.campus!==target;
  hint.textContent=active?t.active:target?(t.campus+' '+campusOf(plan.from)+' → '+t.campus+' '+target):t.noOrigin;
}
function render(focus=false) {
  const t=copy();
  document.title=t.docTitle;
  for (const node of document.querySelectorAll('[data-text]')) node.textContent=t[node.dataset.text];
  $('#wizard-help').setAttribute('aria-expanded',String(helpOpen));
  $('#wizard-tip').hidden=!helpOpen;
  $('#wizard-tip-copy').textContent=plan.mode?t.routeTip:t.modeTip;
  updateActive(t);
  $('#intro').hidden=!!plan.mode;
  $('#route-setup').hidden=!plan.mode;
  if (plan.mode) {
    $('#mode-badge').textContent=t[plan.mode];
    pick(start,t.originPlaceholder,['A','E'].map(c=>{
      const stop=(plan.mode==='flex'?stations:parking)[c];
      return [t.campus+' '+c,[[c,(plan.mode==='flex'?t.nodeFlex:t.nodeBike)+' '+c+' · '+(t===en?translate(stop.shortAddress):stop.shortAddress)],
        ...[...roomMap.values()].filter(room=>room.campus===c).map(room=>[room.id,roomLabel(room,t)])]];
    }));
    start.value=plan.from;
    const target=otherCampus(plan.from);
    pick(dest,target?t.destPlaceholder:t.chooseOrigin,target?[[t.campus+' '+target,
      [...roomMap.values()].filter(room=>room.campus===target).map(room=>[room.id,roomLabel(room,t)])]]:[]);
    dest.disabled=!target;
    dest.value=plan.to;
    updateRouteControls();
  }
  syncBikeViewer();
  if (focus) {
    (plan.mode?$('#route-title'):$('#intro-title')).focus({preventScroll:true});
    window.scrollTo(0,0);
  }
}
for (const b of document.querySelectorAll('[data-mode]')) {
  b.addEventListener('click',()=>{
    plan={...plan,mode:b.dataset.mode};
    setUrl(true);
    render(true);
  });
}
document.querySelector('#choose-bike-origin')?.addEventListener('click',()=>{document.querySelector('#route-form')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});start.focus({preventScroll:true});});
$('#change-mode').addEventListener('click',()=>{
  plan={...plan,mode:null,from:'',to:''};
  setUrl(true);
  render(true);
});
start.addEventListener('change',()=>{
  const from=start.value;
  plan.from=campusOf(from)?from:'';
  if (roomMap.get(plan.to)?.campus!==otherCampus(plan.from)) plan.to='';
  setUrl();render();
});
dest.addEventListener('change',()=>{
  plan.to=roomMap.get(dest.value)?.campus===otherCampus(plan.from)?dest.value:'';
  setUrl();updateRouteControls();syncBikeViewer();
});
form.addEventListener('submit',e=>{
  e.preventDefault();
  if (readActive()) {render();$('#resume-journey').focus();return;}
  if (!plan.mode || !otherCampus(plan.from) || roomMap.get(plan.to)?.campus!==otherCampus(plan.from)) return;
  try { if (helpOpen) sessionStorage.setItem('ueh-mobility-help-handoff','1'); } catch {}
  location.assign(tripURL({mode:plan.mode,origin:plan.from,room:plan.to},true));
});
$('#wizard-help').addEventListener('click',()=>{helpOpen=!helpOpen;render();});
$('#close-tip').addEventListener('click',()=>{helpOpen=false;render();$('#wizard-help').focus();});
window.addEventListener('pageshow',()=>{updateActive(copy());if(plan.mode)updateRouteControls();});
window.addEventListener('popstate',()=>{plan=stateFromUrl();render(true);});
window.addEventListener('storage',e=>{if(e.key===STORE_KEY||e.key===null)render();});
document.addEventListener('campuslink:language',()=>render());
render();

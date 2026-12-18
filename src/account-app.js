import {accountCopy} from './account-copy.js';
import {currentProfile,signInLocal,signOutLocal,readAccounts,balanceFor,addLocalFunds,ACCOUNT_KEY,SESSION_KEY} from './account-core.js';
import {appURL,requireLocalProfile,safeAccountNext} from './account-gate.js';
import {STORE_KEY,restore} from './mobility.js';
import {roomById,parking,stations} from './data.js';

const page=document.body.dataset.accountPage;
const $=s=>document.querySelector(s);
const strings={
  vi:{active:'Chuyến đang đi',resume:'Tiếp tục chuyến',historyEmpty:'Chưa có chuyến hoàn tất.',walletEmpty:'Chưa có thay đổi số dư.',
    from:'Điểm đi',to:'Phòng đến',time:'Bắt đầu',completed:'Hoàn tất',mode:'Phương tiện',status:'Trạng thái',fare:'Phí',
    fareNone:'Chưa áp dụng phí',done:'Đã đến nơi',walking:'Đang ra điểm đón',held:'Đang giữ chỗ',boarded:'Đang đi',riding:'Đang đi',alighted:'Đang vào phòng',returned:'Đang vào phòng',
    suggested:'Chưa khởi hành',open:'Chọn hành trình',credit:'Thêm số dư',fundsUpdated:'Đã cập nhật số dư trên thiết bị.',
    storage:'Chưa lưu được trên thiết bị. Hãy thử lại.',ineligible:'Chỉ hỗ trợ hồ sơ sinh viên hoặc nhân viên.',balanceLimit:'Số dư đã đạt giới hạn trên thiết bị.',invalidAmount:'Chọn một mệnh giá có sẵn.',signout:'Đăng xuất'},
  en:{active:'Current trip',resume:'Continue trip',historyEmpty:'No completed trips yet.',walletEmpty:'No balance changes yet.',
    from:'Starting point',to:'Destination room',time:'Started',completed:'Completed',mode:'Transport',status:'Status',fare:'Fare',
    fareNone:'No fare applied',done:'Arrived',walking:'Walking to pickup',held:'Seat reserved',boarded:'On the way',riding:'On the way',alighted:'Walking to the room',returned:'Walking to the room',
    suggested:'Not started',open:'Choose route',credit:'Add funds',fundsUpdated:'Balance updated on this device.',
    storage:'Could not save on this device. Try again.',ineligible:'Only student or staff profiles are supported.',balanceLimit:'The device balance limit has been reached.',invalidAmount:'Choose an available amount.',signout:'Sign out'},
};
const lang=()=>document.documentElement.lang==='en'?'en':'vi';
const copy=()=>({...strings[lang()],...accountCopy[lang()]});
let statusKey='',funding=false,creditRequest=crypto.randomUUID();
const element=(tag,text,className='')=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(className)n.className=className;return n;};
const money=n=>new Intl.NumberFormat(lang()==='en'?'en-GB':'vi-VN',{style:'currency',currency:'VND',maximumFractionDigits:0}).format(n);
const time=n=>new Date(n).toLocaleString(lang()==='en'?'en-GB':'vi-VN',{dateStyle:'short',timeStyle:'short'});
const mode=t=>t.mode==='flex'?'UEH FLEX':lang()==='en'?'E-bike':'Xe đạp điện';
const point=t=>roomById(t.origin)?.id||((t.mode==='flex'?stations:parking)[t.origin]?.id||t.origin);

function routeLink(trip,resume=false){
  const url=appURL(resume?'trip.html':'start.html');
  for(const [k,v]of Object.entries({from:trip.origin,to:trip.room,mode:trip.mode}))url.searchParams.set(k,v);
  if(resume)url.searchParams.set('entry','guided');return url.href;
}
function tripCard(trip,{active=false,suggestion=false}={}){
  const t=copy(),card=element('details',undefined,'account-trip-card');
  card.append(element('summary',`${point(trip)} → ${trip.room} · ${mode(trip)}`));
  const list=element('dl');
  const pairs=[[t.from,point(trip)],[t.to,trip.room],[t.mode,mode(trip)],
    [t.status,suggestion?t.suggested:t[trip.status]||t.active],[t.fare,t.fareNone]];
  if(trip.created)pairs.push([t.time,time(trip.created)]);
  if(trip.completed)pairs.push([t.completed,time(trip.completed)]);
  for(const [key,value]of pairs)list.append(element('dt',key),element('dd',value));
  card.append(list);
  if(active||suggestion){const link=element('a',active?t.resume:t.open,'account-trip-link');link.href=routeLink(trip,active);card.append(link);}
  return card;
}
function render(){
  const t=copy(),session=currentProfile();
  for(const n of document.querySelectorAll('[data-copy]'))if(t[n.dataset.copy])n.textContent=t[n.dataset.copy];
  for(const a of document.querySelectorAll('a[href]')){
    const u=new URL(a.getAttribute('href'),location.href);
    if(u.origin===location.origin&&!a.getAttribute('href').startsWith('#')){u.searchParams.set('lang',lang());a.href=u.href;}
  }
  const status=$('#account-status');if(status){status.hidden=!statusKey;status.textContent=t[statusKey]||t.storage;}
  const logout=$('#account-logout');if(logout){logout.hidden=!session;logout.textContent=t.signout;}
  if(page==='login')return;
  const p=readAccounts().profiles[session?.id];if(!p)return;
  if(page==='trips'){
    const active=$('#trips-active'),history=$('#trip-list'),suggested=$('#trip-suggestions');
    let trip;try{trip=restore(localStorage.getItem(STORE_KEY)).trip;}catch{}
    active.replaceChildren();active.hidden=!trip;
    if(trip)active.append(element('h2',t.active),tripCard(trip,{active:true}));
    history.replaceChildren(...(p.trips.length?p.trips.slice().reverse().map(x=>tripCard(x)):[element('p',t.historyEmpty)]));
    suggested.replaceChildren(...[
      {origin:'E302',room:'A.201',mode:'flex'},{origin:'A.201',room:'E302',mode:'ebike'},
    ].map(x=>tripCard(x,{suggestion:true})));
  }
  if(page==='wallet'){
    $('#wallet-balance').textContent=money(balanceFor(readAccounts(),session.id));
    $('#wallet-events').replaceChildren(...(p.ledger.length?p.ledger.slice().reverse().map(row=>{
      const item=element('li',undefined,'wallet-event');item.append(element('span',t.credit),element('strong','+'+money(row.amount)),element('time',time(row.time)));return item;
    }):[element('li',t.walletEmpty)]));
  }
}

if(page==='login'||requireLocalProfile()){
  if(page==='login'){
    if(currentProfile())$('#account-role').value=currentProfile().role;
    $('#account-continue').addEventListener('click',()=>{
      const result=signInLocal($('#account-role').value);
      if(result.ok)location.assign(safeAccountNext(new URLSearchParams(location.search).get('next'),lang()));
      else{statusKey=result.error;render();}
    });
  }
  $('#account-logout')?.addEventListener('click',()=>{
    const result=signOutLocal();if(result.ok)location.assign(appURL('account.html'));else{statusKey=result.error;render();}
  });
  $('#wallet-topup')?.addEventListener('click',()=>{
    if(funding)return;funding=true;$('#wallet-topup').disabled=true;
    const result=addLocalFunds(Number($('#wallet-amount').value),creditRequest);
    statusKey=result.ok?'fundsUpdated':result.error;render();
    setTimeout(()=>{funding=false;creditRequest=crypto.randomUUID();$('#wallet-topup').disabled=false;},650);
  });
  document.addEventListener('campuslink:language',render);
  window.addEventListener('storage',event=>{if([ACCOUNT_KEY,SESSION_KEY,STORE_KEY,null].includes(event.key))render();});
  render();
}

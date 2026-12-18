// Device-only profiles. These records never authenticate a UEH identity, grant
// service access, make a payment or contact a university/operator endpoint.
import {STORE_KEY,restore} from './mobility.js';
import {roomById} from './data.js';

export const ACCOUNT_KEY='campuslink:local-accounts:v1';
export const SESSION_KEY='campuslink:local-profile:v1';
export const PROFILE_IDS={student:'DEMO-SV01',staff:'DEMO-NV01'};
export const TOPUPS=[20000,50000,100000];
const ids=Object.values(PROFILE_IDS),safeID=id=>typeof id==='string'&&/^[A-Za-z0-9:_-]{4,90}$/.test(id);
const validRoute=t=>['flex','ebike'].includes(t?.mode)&&roomById(t.room)&&
  (roomById(t.origin)||['A','E'].includes(t.origin))&&
  (roomById(t.origin)?.campus||t.origin)!==roomById(t.room).campus;
const profile=()=>({activeTrip:null,trips:[],ledger:[]});
export const blankAccounts=()=>({version:1,legacyBound:false,profiles:Object.fromEntries(ids.map(id=>[id,profile()]))});

export function normalizeAccounts(raw,now=Date.now()) {
  let input;try{input=typeof raw==='string'?JSON.parse(raw):raw;}catch{}
  const out=blankAccounts();if(input?.version!==1)return out;
  out.legacyBound=input.legacyBound===true;
  for(const id of ids){
    const p=input.profiles?.[id];if(!p)continue;
    if(p.activeTrip)out.profiles[id].activeTrip=restore(JSON.stringify(p.activeTrip),now).trip||null;
    const seen=new Set();
    out.profiles[id].trips=(Array.isArray(p.trips)?p.trips:[]).filter(t=>
      validRoute(t)&&safeID(t.id)&&!seen.has(t.id)&&seen.add(t.id)&&
      t.status==='done'&&Number.isSafeInteger(t.created)&&Number.isSafeInteger(t.completed)&&
      t.created>0&&t.completed>=t.created&&t.completed<=now+300000
    ).slice(-50).map(t=>({id:t.id,origin:t.origin,room:t.room,mode:t.mode,
      vehicleId:/^(FLEX|EB)-\d{2}$/.test(t.vehicleId)?t.vehicleId:'',
      created:t.created,completed:t.completed,status:'done',fare:null}));
    const seenTransactions=new Set();let total=0;
    out.profiles[id].ledger=(Array.isArray(p.ledger)?p.ledger:[]).filter(t=>{
      if(!safeID(t.id)||seenTransactions.has(t.id)||t.type!=='credit'||!TOPUPS.includes(t.amount)||
        !Number.isSafeInteger(t.time)||t.time>now+300000||t.time<0||total+t.amount>10000000)return false;
      seenTransactions.add(t.id);total+=t.amount;return true;
    }).slice(-500).map(t=>({id:t.id,type:'credit',amount:t.amount,time:t.time}));
  }
  return out;
}
export function readAccounts(storage=localStorage){
  try{return normalizeAccounts(storage.getItem(ACCOUNT_KEY));}catch{return blankAccounts();}
}
export function currentProfile(storage=localStorage){
  try{const id=storage.getItem(SESSION_KEY);return ids.includes(id)?{id,role:id===PROFILE_IDS.student?'student':'staff'}:null;}catch{return null;}
}
const write=(state,storage)=>storage.setItem(ACCOUNT_KEY,JSON.stringify(state));
export const balanceFor=(state,id)=>state.profiles[id]?.ledger.reduce((n,t)=>n+t.amount,0)||0;

export function signInLocal(role,storage=localStorage){
  const id=PROFILE_IDS[role];if(!id)return{ok:false,error:'ineligible'};
  try{
    const state=readAccounts(storage);
    if(!state.legacyBound){
      state.profiles[id].activeTrip=restore(storage.getItem(STORE_KEY)).trip||null;
      state.legacyBound=true;
    }
    write(state,storage);
    const active=state.profiles[id].activeTrip;
    if(active)storage.setItem(STORE_KEY,JSON.stringify(active));else storage.removeItem(STORE_KEY);
    storage.setItem(SESSION_KEY,id);
    return{ok:true,profile:{id,role}};
  }catch{return{ok:false,error:'storage'};}
}
export function rememberActiveTrip(trip,storage=localStorage){
  const session=currentProfile(storage);if(!session)return{ok:false,error:'accountRequired'};
  try{
    const state=readAccounts(storage);
    state.profiles[session.id].activeTrip=trip&&trip.status!=='done'?restore(JSON.stringify(trip)).trip||null:null;
    write(state,storage);return{ok:true};
  }catch{return{ok:false,error:'storage'};}
}
export function signOutLocal(storage=localStorage){
  try{
    const session=currentProfile(storage);
    if(session){const r=rememberActiveTrip(restore(storage.getItem(STORE_KEY)).trip||null,storage);if(!r.ok)return r;}
    storage.removeItem(SESSION_KEY);storage.removeItem(STORE_KEY);return{ok:true};
  }catch{return{ok:false,error:'storage'};}
}

export function addLocalFunds(amount,requestId,storage=localStorage,now=Date.now()){
  const session=currentProfile(storage);if(!session)return{ok:false,error:'accountRequired'};
  if(!TOPUPS.includes(amount)||!safeID(requestId))return{ok:false,error:'invalidAmount'};
  try{
    const state=readAccounts(storage),p=state.profiles[session.id];
    if(p.ledger.some(t=>t.id===requestId))return{ok:true,repeated:true,balance:balanceFor(state,session.id)};
    if(balanceFor(state,session.id)+amount>10000000)return{ok:false,error:'balanceLimit'};
    p.ledger.push({id:requestId,type:'credit',amount,time:now});
    // One write owns transaction and balance (derived from the ledger).
    write(state,storage);return{ok:true,balance:balanceFor(state,session.id)};
  }catch{return{ok:false,error:'storage'};}
}
export function finishLocalTrip(trip,storage=localStorage,now=Date.now()){
  const session=currentProfile(storage);if(!session)return{ok:false,error:'accountRequired'};
  if(!validRoute(trip)||!safeID(trip.id)||trip.status!=='done'||!Number.isSafeInteger(trip.created)||trip.created>now)return{ok:false,error:'invalidTrip'};
  try{
    const state=readAccounts(storage),p=state.profiles[session.id];
    if(p.trips.some(t=>t.id===trip.id))return{ok:true,repeated:true};
    p.trips.push({id:trip.id,origin:trip.origin,room:trip.room,mode:trip.mode,vehicleId:trip.vehicleId,
      created:trip.created,completed:now,status:'done',fare:null});
    p.trips=p.trips.slice(-50);p.activeTrip=null;
    // No fare is invented; neither FLEX nor e-bike deducts money.
    write(state,storage);return{ok:true};
  }catch{return{ok:false,error:'storage'};}
}

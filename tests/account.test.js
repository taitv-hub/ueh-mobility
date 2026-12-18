import test from 'node:test';
import assert from 'node:assert/strict';
import {ACCOUNT_KEY,SESSION_KEY,PROFILE_IDS,signInLocal,signOutLocal,currentProfile,readAccounts,
  rememberActiveTrip,addLocalFunds,finishLocalTrip,balanceFor,normalizeAccounts} from '../src/account-core.js';
import {STORE_KEY,route,selectBike,unlock,dock} from '../src/mobility.js';
const storage=()=>{const data=new Map();return{getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};};

test('Local profiles do not accept arbitrary identities, passwords or verified SSO claims',()=>{
  const s=storage();assert.equal(signInLocal('outside',s).ok,false);assert.equal(currentProfile(s),null);
  s.setItem(SESSION_KEY,'someone@ueh.edu.vn');assert.equal(currentProfile(s),null);
  signInLocal('student',s);assert.deepEqual(currentProfile(s),{id:PROFILE_IDS.student,role:'student'});
});
test('Sign out and reopen preserves the same account trip, balance and history without leaking them to another local profile',()=>{
  const s=storage(),trip=selectBike(route('E302','A.201','ebike'),'EB-01').trip;
  s.setItem(STORE_KEY,JSON.stringify(trip));signInLocal('student',s);
  addLocalFunds(20000,'credit:first',s);rememberActiveTrip(trip,s);signOutLocal(s);
  assert.equal(currentProfile(s),null);assert.equal(s.getItem(STORE_KEY),null);
  signInLocal('staff',s);assert.equal(s.getItem(STORE_KEY),null);assert.equal(balanceFor(readAccounts(s),PROFILE_IDS.staff),0);
  signOutLocal(s);signInLocal('student',s);
  assert.equal(JSON.parse(s.getItem(STORE_KEY)).id,trip.id);
  assert.equal(balanceFor(readAccounts(s),PROFILE_IDS.student),20000);
});
test('Local top-ups use allowed amounts, persist exactly once per action and retain more than100 records',()=>{
  const s=storage();assert.equal(addLocalFunds(20000,'credit:none',s).ok,false);signInLocal('student',s);
  assert.equal(addLocalFunds(1,'credit:bad',s).ok,false);
  for(let i=0;i<110;i++)assert(addLocalFunds(20000,'credit:'+i,s).ok);
  assert.equal(addLocalFunds(20000,'credit:0',s).repeated,true);
  assert.equal(balanceFor(readAccounts(s),PROFILE_IDS.student),2200000);
  signOutLocal(s);signInLocal('student',s);assert.equal(balanceFor(readAccounts(s),PROFILE_IDS.student),2200000);
});
test('Only completed trips enter history, once; neither mode invents a fare or deducts from wallet',()=>{
  const s=storage();signInLocal('student',s);addLocalFunds(50000,'credit:initial',s);
  let trip=selectBike(route('E302','A.201','ebike'),'EB-01').trip;
  assert.equal(finishLocalTrip(trip,s).ok,false);
  trip=unlock(trip,'UEH-EB-01').trip;trip=dock(trip,'A-P1').trip;trip={...trip,status:'done'};
  assert(finishLocalTrip(trip,s).ok);assert.equal(finishLocalTrip(trip,s).repeated,true);
  const p=readAccounts(s).profiles[PROFILE_IDS.student];assert.equal(p.trips.length,1);assert.equal(p.trips[0].room,'A.201');
  assert.equal(p.trips[0].fare,null);assert.equal(p.ledger.length,1);assert.equal(balanceFor(readAccounts(s),PROFILE_IDS.student),50000);
});
test('Malformed local records cannot add unsupported amounts, route markup or external accounts',()=>{
  const state=normalizeAccounts(JSON.stringify({version:1,profiles:{[PROFILE_IDS.student]:{
    ledger:[{id:'credit:bad',type:'credit',amount:999999999,time:Date.now()}],
    trips:[{id:'broken',origin:'<script>',room:'A.201',mode:'ebike',status:'done',created:1,completed:2}],
  }}}));
  assert.equal(balanceFor(state,PROFILE_IDS.student),0);assert.equal(state.profiles[PROFILE_IDS.student].trips.length,0);
  assert(!state.profiles['external']);
});

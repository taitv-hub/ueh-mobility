import {renderNetworkBeat} from './intro-network.js?v=campuslink01';
// One opt-in/replayable story. The entry point owns replay, language,
// reduced-motion and storage policy. No sound, location, tiles or model downloads.
export const storyLength=15000;
const symbol=`<svg class="ride-monogram" viewBox="0 0 126 66" fill="none" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M6 50V8h31v42M89 15v43h31V15" stroke="#005e69"/>
  <path d="M20 34h29c12 0 15-10 27-10h28" stroke="#ed6b2e"/>
  <circle cx="20" cy="34" r="6" fill="#ed6b2e"/><circle cx="104" cy="24" r="6" fill="#ed6b2e"/>
</svg>`;
const bus=`<svg viewBox="0 0 48 42"><rect x="9" y="3" width="30" height="32" rx="6"/>
  <path d="M9 22h30M12 8h24M14 35v4M34 35v4M15 28h3M30 28h3"/></svg>`;
const bike=`<svg viewBox="0 0 48 42"><circle cx="10" cy="30" r="8"/><circle cx="38" cy="30" r="8"/>
  <path d="M10 30l8-13 6 13H10M24 30l9-15m5 15L31 8h-5M13 12h7M17 12l1 5M22 3l-3 5h5l-3 5"/></svg>`;

function campusBeat(en,start) {
  const label=start?'A':'E';
  const story=start
    ? (en?['Leave A.201','Walk to FLEX stop A.']:['Từ phòng A.201','Đi bộ ra trạm FLEX A.'])
    : (en?['Find E302','From stop E, take the stairs to floor 3.']:['Đến phòng E302','Từ trạm E, đi cầu thang lên tầng 3.']);
  return `
    <section class="ride-campus ride-campus-${label.toLowerCase()}" aria-hidden="true">
      <svg class="ride-section" xmlns="http://www.w3.org/2000/svg"></svg>
      <div class="ride-heading">
        <div class="ride-kicker">${en?'CAMPUS':'CƠ SỞ'} ${label} <span>${en?'3D MODEL':'MÔ HÌNH 3D'}</span></div>
        <p>${story[0]}</p>
        <div class="ride-detail">${story[1]}</div>
      </div>
    </section>`;
}

function titleCard(en) {
  const card=document.createElement('dialog');
  card.id='mobility-intro';
  card.dataset.noTranslate='';
  card.setAttribute('aria-label',en?'CampusLink: A.201 to E302':'CampusLink: hành trình A.201 đến E302');
  card.innerHTML=`
    <section class="ride-opening" aria-hidden="true">
      ${symbol}
      <h1>CampusLink</h1>
      <p>${en?'Campus connections, door to door.':'Kết nối từ cửa phòng.'}</p>
    </section>
    ${renderNetworkBeat(en)}
    ${campusBeat(en,true)}
    <section class="ride-map" aria-hidden="true">
      <svg class="ride-paper" xmlns="http://www.w3.org/2000/svg"></svg>
      <div class="ride-wash"></div>
      <div class="ride-heading">
        <div class="ride-kicker">${en?'CAMPUS ROUTE':'TUYẾN LIÊN CƠ SỞ'} <span>A → E</span></div>
        <p>${en?'Choose a ride':'Chọn cách đi'}</p>
        <div class="ride-choices">
          <span>${bus}${en?'FLEX bus':'Xe buýt FLEX'}</span>
          <em>${en?'or':'hoặc'}</em>
          <span>${bike}${en?'E-bike':'Xe đạp điện'}</span>
        </div>
      </div>
      <div class="ride-credit">© OpenStreetMap contributors · ODbL</div>
    </section>
    ${campusBeat(en,false)}
    <div class="ride-lockup">
      <h1>CampusLink</h1>
      <p>${en?'From room to room.':'Từ phòng đến phòng.'}</p>
      <img width="1575" height="1019" src="./assets/brand/ueh-university.jpg" alt="UEH University">
    </div>
    <div class="ride-header">
      <button autofocus type="button" class="ride-skip">
        ${en?'Skip':'Bỏ qua'}
        <svg viewBox="0 0 28 28" aria-hidden="true" width="24" height="24">
          <circle cx="14" cy="14" r="12" opacity=".15"/>
          <circle cx="14" cy="14" r="12" class="ride-clock" transform="rotate(-90 14 14)"/>
          <path d="M10 10l5 4-5 4m7-8v8"/>
        </svg>
      </button>
    </div>`;
  return card;
}

function play(card,drawTrip,drawSection,en) {
  const find=s=>card.querySelector(s);
  const street=drawTrip(find('.ride-paper'),en?'Stop':'Trạm');
  const leaving=drawSection(find('.ride-campus-a svg'),'A');
  const entering=drawSection(find('.ride-campus-e svg'),'E');
  const start=document.timeline.currentTime;
  const speed='cubic-bezier(.24,.08,.69,1)';
  function cue(el,frames,delay,time,easing='cubic-bezier(.2,.7,.22,1)') {
    const a=el.animate(frames,{delay,duration:time,easing,fill:'both'});
    if(start!=null) a.startTime=start;
    return a;
  }
  function beat(s,begin,end) {
    const duration=end-begin;
    cue(find(s),[{opacity:0},{opacity:1,offset:340/duration},
      {opacity:1,offset:1-300/duration},{opacity:0}],begin,duration,'linear');
  }
  function lift(s,begin) {
    cue(find(s),[{transform:'translateY(18px)',opacity:0},{transform:'translateY(0)',opacity:1}],begin,520);
  }
  function follow({ink,length,vehicle,travel,shell},at,time) {
    if (shell) cue(shell,[{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(-22px)'}],at-110,500,'ease-in-out');
    cue(ink,[{strokeDashoffset:String(length)},{strokeDashoffset:'0'}],at,time,speed);
    cue(vehicle,travel,at,time,speed);
  }

  // Title → UEH network → A.201 to street → one FLEX example → E302 → end card.
  beat('.ride-opening',0,1980);
  cue(find('.ride-opening h1'),[{opacity:0,filter:'blur(9px)',transform:'scale(.94)'},
    {opacity:1,filter:'blur(0px)',transform:'scale(1)'}],60,960);
  lift('.ride-monogram',100);
  lift('.ride-opening p',440);
  beat('.ride-network',1720,4910);
  lift('.ride-directory',1740);
  cue(find('.ride-atlas'),[{transform:'translateY(8px) scale(.978)'},{transform:'translateY(0) scale(1)'}],
    1720,3190,'cubic-bezier(.25,.65,.7,.75)');

  beat('.ride-campus-a',4650,7530);
  lift('.ride-campus-a .ride-heading',4650);
  cue(find('.ride-campus-a svg'),[{transform:'scale(1.12)'},{transform:'scale(1)'}],4650,2880,'ease-out');
  follow(leaving,5530,1570);

  beat('.ride-map',7250,10840);
  cue(find('.ride-paper'),[{transform:'scale(1.075)'},{transform:'scale(1)'}],7250,3590,'ease-out');
  lift('.ride-map .ride-heading',7260);
  follow(street,7825,2600);
  cue(street.arrival,[{opacity:0,transform:'scale(1)'},{opacity:1,offset:.1},{opacity:0,transform:'scale(3.8)'}],10350,450,'ease-out');

  beat('.ride-campus-e',10550,13430);
  lift('.ride-campus-e .ride-heading',10560);
  cue(find('.ride-campus-e svg'),[{transform:'scale(.97)'},{transform:'scale(1.07)'}],10550,2880,'ease-in-out');
  follow(entering,11400,1510);

  cue(find('.ride-lockup'),[{opacity:0,transform:'scale(.96)'},{opacity:1,transform:'scale(1)'}],13180,500);
  lift('.ride-lockup img',13480);
  cue(find('.ride-clock'),[{strokeDashoffset:'75.4'},{strokeDashoffset:'0'}],0,storyLength,'linear');
  return cue(card,[{opacity:1},{opacity:0}],storyLength-310,310,'ease-in-out');
}

export async function playIntro({lang=document.documentElement.lang,onOpened=()=>{}}={}) {
  if (document.getElementById('mobility-intro')) return;
  const en=lang==='en';
  const card=titleCard(en);
  const before=document.activeElement;
  const cleanup=new AbortController();
  const {signal}=cleanup;
  let done, dismissed=false;
  const closed=new Promise(resolve=>{done=resolve;});
  function finish() {
    if (signal.aborted) return {dismissed};
    cleanup.abort();
    if (card.open) card.close();
    card.remove();
    if (before && before!==document.body && before.isConnected) before.focus({preventScroll:true});
    done();
  }
  const timeout=setTimeout(finish,storyLength+1750);
  signal.addEventListener('abort',()=>clearTimeout(timeout));
  try {
    document.body.append(card);
    const dismiss=()=>{dismissed=true;finish();};
    card.querySelector('.ride-skip').addEventListener('click',dismiss,{signal});
    card.addEventListener('cancel',e=>{e.preventDefault();dismiss();},{signal});
    window.addEventListener('pagehide',dismiss,{signal});
    card.showModal();
    const imports=Promise.all([import('./intro-map.js'),import('./intro-cutaway.js?v=campuslink01')]);
    const assets=await Promise.race([imports,closed]);
    if (signal.aborted) return {dismissed};
    const [{drawTrip},{drawSection}]=assets;
    const last=play(card,drawTrip,drawSection,en);
    onOpened();
    await Promise.race([last.finished,closed]);
  } catch {
    // Missing vectors or unsupported motion must never strand the visitor.
  } finally { finish(); }
  return {dismissed};
}

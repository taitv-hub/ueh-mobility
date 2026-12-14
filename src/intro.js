// Only the landing page imports this module. Direct routes, active tickets
// and anchors must remain immediately usable, even without JS or storage.
const key='ueh-mobility:intro:v1';
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
function eligible() {
  try {
    return !location.hash && window===window.top &&
      typeof HTMLDialogElement!=='undefined' && HTMLDialogElement.prototype.showModal &&
      Element.prototype.animate && !reduced.matches &&
      !sessionStorage.getItem(key) && !localStorage.getItem('ueh-mobility:demo:v1');
  } catch { return false; }
}

function titleCard(en) {
  const card=document.createElement('dialog');
  card.id='mobility-intro';
  card.dataset.noTranslate='';
  card.setAttribute('aria-label',en?'UEH Mobility, route preview':'UEH Mobility, mô phỏng hành trình');
  card.innerHTML=`
    <div class="ride-map" aria-hidden="true">
      <svg class="ride-paper" xmlns="http://www.w3.org/2000/svg"></svg>
      <div class="ride-wash"></div>
      <div class="ride-heading">
        <div class="ride-kicker">UEH FLEX <span>A → E</span></div>
        <p>${en?'Two campuses.':'Hai cơ sở.'}</p>
        <p>${en?'One journey.':'Một hành trình.'}</p>
      </div>
      <div class="ride-credit">© OpenStreetMap contributors · ODbL</div>
    </div>
    <div class="ride-end" aria-hidden="true"></div>
    <div class="ride-lockup">
      <img width="1575" height="1019" src="./assets/brand/ueh-university.jpg" alt="UEH University">
      <span>Mobility</span>
    </div>
    <div class="ride-header">
      <div class="ride-demo">${en?'Prototype':'Bản mô phỏng'}</div>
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

function play(card,drawTrip,en) {
  const find=s=>card.querySelector(s);
  const {ink,length,vehicle,travel,arrival,endpoint}=drawTrip(find('.ride-paper'),en?'Stop':'Trạm');
  const start=document.timeline.currentTime;
  const duration=4200, takeoff=360, drive=2150;
  function cue(el,frames,delay,time,easing='cubic-bezier(.2,.7,.22,1)') {
    const a=el.animate(frames,{delay,duration:time,easing,fill:'both'});
    if (start!=null) a.startTime=start;
    return a;
  }
  cue(find('.ride-paper'),[{transform:'scale(1.075)'},{transform:'scale(1)'}],0,2760,'ease-out');
  cue(find('.ride-heading'),[{transform:'translateY(13px)',opacity:0},{transform:'translateY(0)',opacity:1}],50,470);
  const speed='cubic-bezier(.24,.08,.69,1)';
  cue(ink,[{strokeDashoffset:String(length)},{strokeDashoffset:'0'}],takeoff,drive,speed);
  cue(vehicle,travel,takeoff,drive,speed);
  cue(arrival,[{opacity:0,transform:'scale(1)'},{opacity:1,offset:.1},{opacity:0,transform:'scale(3.8)'}],2460,450,'ease-out');
  const [x,y]=endpoint;
  cue(find('.ride-end'),['0px','150vmax'].map(r=>({clipPath:`circle(${r} at ${x}px ${y}px)`})),2670,565,'cubic-bezier(.55,0,.26,1)');
  cue(find('.ride-lockup'),[{opacity:0,transform:'translateY(8px) scale(.94)'},{opacity:1,transform:'translateY(0) scale(1)'}],2960,465);
  cue(find('.ride-lockup span'),[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],3110,385);
  cue(find('.ride-clock'),[{strokeDashoffset:'75.4'},{strokeDashoffset:'0'}],0,duration,'linear');
  return cue(card,[{opacity:1},{opacity:0}],duration-290,290,'ease-in-out');
}

async function run() {
  const en=document.documentElement.lang==='en';
  const card=titleCard(en);
  const before=document.activeElement;
  const cleanup=new AbortController();
  const {signal}=cleanup;
  function finish() {
    if (signal.aborted) return;
    cleanup.abort();
    if (card.open) card.close();
    card.remove();
    if (before && before!==document.body && before.isConnected) before.focus({preventScroll:true});
  }
  const timeout=setTimeout(finish,4950);
  signal.addEventListener('abort',()=>clearTimeout(timeout));
  try {
    sessionStorage.setItem(key,'1');
    document.body.append(card);
    card.querySelector('.ride-skip').addEventListener('click',finish,{signal});
    card.addEventListener('cancel',e=>{e.preventDefault();finish();},{signal});
    reduced.addEventListener('change',finish,{signal});
    window.addEventListener('pagehide',finish,{signal});
    card.showModal();
    const {drawTrip}=await import('./intro-map.js');
    if (signal.aborted) return;
    const last=play(card,drawTrip,en);
    await last.finished;
  } catch {
    // Missing local vectors or unsupported motion must not block navigation.
  } finally { finish(); }
}

if (eligible()) run();

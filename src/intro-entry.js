// Landing is the only page that auto-plays. The replay link works even if an
// earlier visit, a booking, blocked storage or the phone's motion setting
// made an automatic presentation unsuitable.
const seenKey='campuslink:intro:v1';
const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
const here=new URL(location.href);
const lang=()=>document.documentElement.lang==='en'?'en':'vi';
const video=()=>new URL('./intro.html?lang='+lang(),location.href);
let playing=false;
const hasSeen=()=>{
  try { return sessionStorage.getItem(seenKey)==='1'; }
  catch { return false; }
};
const markSeen=()=>{
  try { sessionStorage.setItem(seenKey,'1'); }
  catch { /* Safari may deny storage; the replay link still works. */ }
};
const canAnimate=()=>typeof HTMLDialogElement!=='undefined' &&
  typeof HTMLDialogElement.prototype.showModal==='function' &&
  typeof Element.prototype.animate==='function' && !motion.matches;

async function openIntro({explicit=false}={}) {
  if(playing) return;
  if(!canAnimate()) {
    if(explicit) location.assign(video());
    return;
  }
  playing=true;
  let opened=false,dismissed=false;
  try {
    const {playIntro}=await import('./intro.js?v=campuslink01');
    if (!canAnimate()) return;
    const result=await playIntro({
      lang:lang(),
      onOpened:()=>{opened=true;markSeen();}
    });
    dismissed=result?.dismissed===true;
    if(dismissed) markSeen();
  } catch { /* The normal landing and the MP4 fallback are independent. */ }
  finally {
    playing=false;
    if(explicit&&!opened&&!dismissed) location.assign(video());
  }
}

document.addEventListener('click',e=>{
  const link=e.target.closest?.('a[data-play-intro]');
  if(!link||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey) return;
  if(!canAnimate()) { link.href=video(); return; }
  e.preventDefault();
  openIntro({explicit:true});
});

const force=here.searchParams.get('intro')==='1';
if (force) {
  openIntro({explicit:true});
} else if (document.body.dataset.introAuto==='true' &&
           !location.hash && window===window.top && !hasSeen() && canAnimate()) {
  openIntro();
}

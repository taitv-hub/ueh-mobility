import {mountJourneyHelp} from './help-tour.js';

// Keep the first visit automatic and let replay leave the trip untouched.
const seenKey='campuslink:intro:v2';
const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
const here=new URL(location.href);
const lang=()=>document.documentElement.lang==='en'?'en':'vi';
let playing=false;
const hasSeen=()=>{
  try { return sessionStorage.getItem(seenKey)==='1'; }
  catch { return false; }
};
const markSeen=()=>{
  try { sessionStorage.setItem(seenKey,'1'); }
  catch { /* Storage can be blocked; replay must still work. */ }
};
const canAnimate=()=>typeof HTMLDialogElement!=='undefined' &&
  typeof HTMLDialogElement.prototype.showModal==='function' &&
  typeof Element.prototype.animate==='function';
function showGuide() {
  const button=document.querySelector('[data-help-toggle]');
  if(button?.getAttribute('aria-expanded')==='false') button.click();
}
function openVideo(first) {
  const url=new URL('./intro.html',location.href);
  url.searchParams.set('lang',lang());
  if(first) url.searchParams.set('after','guide');
  location.assign(url);
}
async function openIntro({first=false}={}) {
  if(playing) return;
  if(!canAnimate() || motion.matches) {
    if(!motion.matches || !first) openVideo(first);
    else { markSeen(); showGuide(); }
    return;
  }
  playing=true;
  let opened=false,dismissed=false;
  try {
    const {playIntro}=await import('./intro.js?v=campuslink01');
    if (motion.matches) {
      if(first) { markSeen(); showGuide(); } else openVideo(false);
      return;
    }
    const result=await playIntro({lang:lang(), onOpened:()=>{opened=true;markSeen();}});
    dismissed=result?.dismissed===true;
    if(dismissed) markSeen();
  } catch { /* Fall back to the localized video. */ }
  finally { playing=false; }
  if(!opened&&!dismissed) openVideo(first);
  else if(first && document.visibilityState!=='hidden') showGuide();
}
document.addEventListener('click',e=>{
  const link=e.target.closest?.('a[data-play-intro]');
  if(!link||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey) return;
  e.preventDefault();
  openIntro();
});
mountJourneyHelp();
const fromVideo=here.searchParams.get('intro')==='done';
if(fromVideo) {
  const first=!hasSeen();
  markSeen();
  here.searchParams.delete('intro');
  history.replaceState(history.state,'',here);
  if(first) showGuide();
} else if (here.searchParams.get('intro')==='1') {
  openIntro();
} else if (document.body.dataset.introAuto==='true' &&
           !location.hash && window===window.top && !hasSeen()) {
  openIntro({first:true});
}

import {mountJourneyHelp} from './help-tour.js?v=20261217-campus-link';

// The phone owns its inline intro. Help always requires an explicit tap.
mountJourneyHelp();
const preview=document.querySelector('.phone-entry iframe');
if(preview) {
  const syncPreview=()=>{
    const url=new URL(preview.src,location.href);
    const lang=document.documentElement.lang==='en'?'en':'vi';
    if(url.searchParams.get('lang')===lang) return;
    url.searchParams.set('lang',lang);url.searchParams.set('preview','1');preview.src=url.href;
  };
  syncPreview();
  document.addEventListener('campuslink:language',syncPreview);
}
document.addEventListener('click',e=>{
  const link=e.target.closest?.('a[data-play-intro]');
  if(!link||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey) return;
  e.preventDefault();
  const lang=document.documentElement.lang==='en'?'en':'vi';
  const frame=document.querySelector('#phone-app');
  const url=new URL('./intro.html',location.href);
  url.searchParams.set('lang',lang);
  if(frame) {url.searchParams.set('after','phone');frame.src=url.href;}
  else location.assign(url);
});

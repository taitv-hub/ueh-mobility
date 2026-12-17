// Muted, inline MP4 playback for iPhone Safari; keep native controls as fallback.
const video=document.querySelector('#intro-video');
if (video) {
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const after=new URL(location.href).searchParams.get('after');
  const first=after==='guide';
  const phone=after==='phone';
  if(phone) document.body.classList.add('embedded-intro');
  const hint=document.querySelector('.screen-hint');
  const skip=document.querySelector('#intro-skip');
  const update=()=>{
    const language=document.documentElement.lang==='en'?'en':'vi';
    const en=language==='en';
    const home=new URL(phone?'./start.html':'./',location.href);
    home.searchParams.set('lang',language);
    if(!phone) home.searchParams.set('intro','done');
    skip.href=home.href;
    skip.textContent=en?'Skip intro':'Bỏ qua intro';
    if (video.dataset.language===language) return;
    video.pause();
    video.dataset.language=language;
    video.muted=true;
    video.autoplay=!motion.matches;
    video.poster=new URL(`./assets/intro/intro-poster-${language}.jpg`,location.href).href;
    video.src=new URL(`./assets/intro/intro-${language}.mp4`,location.href).href;
    hint.hidden=true;
    if(!motion.matches) video.play().catch(error=>{
      if(error.name==='AbortError' || video.dataset.language!==language) return;
      hint.textContent=en?'Tap play if playback is blocked.':'Nếu máy chặn tự phát, bạn có thể bấm phát hoặc bỏ qua.';
      hint.hidden=false;
    });
  };
  video.addEventListener('playing',()=>{hint.hidden=true;});
  video.addEventListener('ended',()=>{if(first||phone) location.replace(skip.href);});
  update();
  new MutationObserver(update).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
}

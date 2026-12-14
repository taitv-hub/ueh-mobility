// Serve the same edit with a fully localized text track baked into each file.
// Changing site language swaps audio/visual content, not only the player label.
const video=document.querySelector('#intro-video');
if (video) {
  const update=()=>{
    const language=document.documentElement.lang==='en'?'en':'vi';
    if (video.dataset.language===language) return;
    video.pause();
    video.dataset.language=language;
    video.poster=new URL(`./assets/intro/intro-poster-${language}.jpg`,location.href).href;
    video.src=new URL(`./assets/intro/intro-${language}.mp4`,location.href).href;
    video.load();
  };
  update();
  new MutationObserver(update).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
}

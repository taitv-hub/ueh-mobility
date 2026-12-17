// Present the actual responsive journey instead of maintaining separate
// phone-only booking, fleet, scanning and navigation implementations.
const frame = document.querySelector('#phone-app');
const query = new URLSearchParams(location.search);
const direct = ['from','to','mode','demoFull'].some(k=>query.has(k));
const url = new URL(direct?'./trip.html':'./start.html',location.href);
for (const key of ['from','to','mode','demoFull']) {
  if (query.has(key)) url.searchParams.set(key,query.get(key));
}
const sync = (source, target) => {
  const lang = source?.documentElement?.lang;
  if (!lang || !target?.documentElement) return;
  if (target.documentElement.lang !== lang) {
    target.querySelector('[data-language="'+lang+'"]')?.click();
  }
};
const english = {
  open:'Open app', one:'Choose your transport first', oneNote:'UEH FLEX shuttle or e-bike',
  two:'Choose your starting point and destination', twoNote:'For example, E302 to classroom A.201',
  three:'See trips and start your journey', threeNote:'Reserve and scan a ticket, or pick up and return a bike'
};
const phoneCopy = [...document.querySelectorAll('[data-phone-copy]')].map(el=>[el,el.textContent]);
const localize = () => {
  const lang=document.documentElement.lang;
  for (const [el,vi] of phoneCopy) el.textContent=lang==='en'?english[el.dataset.phoneCopy]:vi;
};
document.addEventListener('campuslink:language',()=>{
  localize();sync(document,frame.contentDocument);
});
window.addEventListener('message',event=>{
  if(event.origin!==location.origin || event.source!==frame.contentWindow ||
    event.data?.type!=='campuslink:language' || !['vi','en'].includes(event.data.lang)) return;
  if(document.documentElement.lang!==event.data.lang)
    document.querySelector('[data-language="'+event.data.lang+'"]')?.click();
});
localize();
frame.addEventListener('load',()=>{
  const inner=frame.contentDocument;
  if (!inner?.documentElement || !inner.querySelector('#app,#intro,#intro-video')) return;
  sync(document,inner);
});
url.searchParams.set('lang',document.documentElement.lang);
if (!direct && query.get('intro') === '1') {
  const intro = new URL('./intro.html', location.href);
  intro.searchParams.set('after','phone');
  intro.searchParams.set('lang',document.documentElement.lang);
  frame.src=intro.href;
  const address = new URL(location.href);
  address.searchParams.delete('intro');
  history.replaceState(history.state,'',address);
} else frame.src=url.href;

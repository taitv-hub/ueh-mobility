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
  const lang = source.documentElement.lang;
  if (target.documentElement.lang !== lang) {
    target.querySelector('[data-language="'+lang+'"]')?.click();
  }
};
let innerObserver, outerObserver;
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
new MutationObserver(localize).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
localize();
frame.addEventListener('load',()=>{
  innerObserver?.disconnect(); outerObserver?.disconnect();
  const inner=frame.contentDocument;
  if (!inner?.querySelector('#app,#intro')) return;
  const settings = {attributes:true,attributeFilter:['lang']};
  sync(document,inner);
  innerObserver=new MutationObserver(()=>sync(inner,document));
  outerObserver=new MutationObserver(()=>sync(document,inner));
  innerObserver.observe(inner.documentElement,settings);
  outerObserver.observe(document.documentElement,settings);
});
url.searchParams.set('lang',document.documentElement.lang);
if (!direct && query.get('intro') === '1' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const intro = new URL('./intro.html', location.href);
  intro.searchParams.set('after','phone');
  intro.searchParams.set('lang',document.documentElement.lang);
  frame.src=intro.href;
  const address = new URL(location.href);
  address.searchParams.delete('intro');
  history.replaceState(history.state,'',address);
} else frame.src=url.href;

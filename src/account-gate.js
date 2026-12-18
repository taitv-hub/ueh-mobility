import {currentProfile,signOutLocal,SESSION_KEY} from './account-core.js';

export function appURL(page='start.html',lang=document.documentElement.lang){
  const url=new URL('./'+page,location.href);url.searchParams.set('lang',lang==='en'?'en':'vi');return url;
}
export function accountURL(next=location.href){
  const url=appURL('account.html');url.searchParams.set('next',new URL(next,location.href).href);return url;
}
export function safeAccountNext(value,lang='vi'){
  const base=new URL('./',location.href),allowed=['start.html','trip.html','intro.html','my-trips.html','wallet.html'];
  let target;try{target=new URL(value||'start.html',base);}catch{return appURL('start.html',lang);}
  if(target.origin!==base.origin||!allowed.some(page=>target.pathname===base.pathname+page))target=new URL('start.html',base);
  target.searchParams.set('lang',lang);return target;
}
export function mountAccountNav(){
  if(document.querySelector('.account-shortcuts,#account-logout'))return;
  const nav=document.createElement('nav');nav.className='account-shortcuts';nav.dataset.noTranslate='';
  nav.setAttribute('aria-label','Campus Link');
  const render=()=>{
    const en=document.documentElement.lang==='en';
    nav.replaceChildren();
    for(const [page,label]of[['start.html',en?'Find trips':'Tìm chuyến'],['my-trips.html',en?'Trips':'Chuyến đi'],['wallet.html',en?'Wallet':'Ví']]){
      const a=document.createElement('a');a.href=appURL(page).href;a.textContent=label;
      if(location.pathname.endsWith(page)||page==='start.html'&&location.pathname.endsWith('trip.html'))a.setAttribute('aria-current','page');
      nav.append(a);
    }
    const logout=document.createElement('button');logout.type='button';logout.textContent=en?'Sign out':'Đăng xuất';
    logout.addEventListener('click',()=>{
      const result=signOutLocal();
      if(result.ok)location.assign(accountURL());
      else{const status=document.querySelector('#account-status,.notice');if(status){status.hidden=false;status.textContent=en?'Could not save on this device. Try again.':'Chưa lưu được trên thiết bị. Hãy thử lại.';}}
    });nav.append(logout);
  };
  const header=document.querySelector('header');header?header.after(nav):document.body.prepend(nav);
  render();document.addEventListener('campuslink:language',render);
}
export function requireLocalProfile(){
  if(new URLSearchParams(location.search).get('preview')==='1')return true;
  const session=currentProfile();
  if(!session){location.replace(accountURL());return false;}
  mountAccountNav();
  window.addEventListener('storage',event=>{
    if((event.key===SESSION_KEY||event.key===null)&&currentProfile()?.id!==session.id){
      document.body.hidden=true;location.replace(accountURL());
    }
  });return true;
}

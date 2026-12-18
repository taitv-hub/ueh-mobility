// Translate the presentation layer only: route IDs, form values, tickets and the
// running journey remain in their original state. No network translation service.
import { english, terms } from './translations.js?v=20261217-campus-link';
import { mountJourneyHelp } from './help-tour.js?v=20261217-campus-link';

const normalize = s => s.replace(/\s+/g, ' ').trim();
const exact = new Map(Object.entries(english).map(([vi, en]) => [normalize(vi).toLowerCase(), en]));
const glossary = new Map(Object.entries(terms).map(([vi, en]) => [vi.toLowerCase(), en]));
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pattern = new RegExp([...glossary.keys()].sort((a,b)=>b.length-a.length).map(key=>
  (/^[\p{L}\p{N}]/u.test(key)?'(?<![\\p{L}\\p{N}])':'')+escape(key)+
  (/[\p{L}\p{N}]$/u.test(key)?'(?![\\p{L}\\p{N}])':'' )).join('|'), 'giu');
const sentenceRules = [
  [/^Nhận xe tại (.+) trong sân trước, phía trong cổng 54 Nguyễn Văn Thủ\.$/,(_,bay)=>`Pick up your bike at ${translate(bay)} in the front courtyard, inside the gate at 54 Nguyễn Văn Thủ.`],
  [/^Trả xe tại (.+) trong sân trước, rồi đi vào Sảnh công nghệ tương tác\.$/,(_,bay)=>`Return the bike at ${translate(bay)} in the front courtyard, then enter the Interactive Technology Lobby.`],
  [/^Trả xe tại (.+), ra lối bãi đề xuất rồi theo vỉa hè Phạm Ngọc Thạch về (.+)\.$/,(_,bay,gate)=>`Return the bike at ${translate(bay)}, leave through the proposed bay entrance, then follow the Phạm Ngọc Thạch pavement to ${translate(gate)}.`],
  [/^Ra vỉa hè Phạm Ngọc Thạch, theo đoạn nối đề xuất tới cổng khuôn viên và (.+)\.$/,(_,bay)=>`Follow the Phạm Ngọc Thạch pavement and proposed connection to the precinct entrance and ${translate(bay)}.`],
  [/^Bãi A ngoài trường: bố trí và cổng đề xuất theo M01, cần khảo sát xác nhận\. (.+)$/,(_,rest)=>`Off-campus Bay A: layout and gate proposed from M01; site verification required. ${translate(rest)}`],
  [/^Số thử trên thiết bị: (\d+) ô, (\d+) xe sẵn sàng, (\d+) ô trống\.$/,(_,capacity,ready,free)=>`Local simulation: ${capacity} spaces, ${ready} bikes ready, ${free} empty spaces.`],
  [/^Mở giao diện điện thoại để chọn phương tiện và tìm chuyến\.$/,()=> 'Open the phone interface to choose how to travel and find a trip.'],
  [/^Bấm Tìm chuyến để bắt đầu chọn phương tiện\.$/,()=> 'Select Find trips to choose how to travel.'],
  [/^Bước kế: Ra (.+) và xác nhận vé lên xe$/,(_,stop)=>`Next: walk to ${translate(stop)} and confirm boarding`],
  [/^Bước kế: Lên xe tại (.+) đi (.+)$/,(_,address,stop)=>`Next: board at ${address} for ${translate(stop)}`],
  [/^Bước kế: Mở khóa (.+) tại (.+)$/,(_,bike,bay)=>`Next: unlock ${bike} at ${bay}`],
  [/^Bước kế: Đạp theo tuyến phố tới (.+)$/,(_,bay)=>`Next: cycle along the route to ${bay}`],
  [/^Bước kế: Xuống tại (.+) rồi vào (.+)$/,(_,stop,room)=>`Next: alight at ${translate(stop)} and walk to ${room}`],
  [/^Bước kế: Trả đúng bãi (.+) rồi lên (.+)$/,(_,bay,room)=>`Next: return the bike at ${bay}, then find ${room}`],
  [/^Bước kế: Xem sơ đồ tầng vào (.+)$/,(_,door)=>`Next: follow the floor plan to ${translate(door)}`],
  [/^Đích đến: (.+) · (.+) Cơ sở (.+)$/,(_,door,floor,campus)=>`Destination: ${translate(door)} · ${translate(floor)}, Campus ${campus}`],
  [/^Đón: (.+) · Trả: (.+)$/,(_,from,to)=>`Pickup: ${from} · Drop-off: ${to}`],
  [/^FLEX-(\d+) · (\d+)c$/,(_,bus,seats)=>`FLEX-${bus} · ${seats} seats`],
  [/^Mã (.+) thuộc bãi Cơ sở (.+)\. Tại Cơ sở (.+), hãy dùng xe (.+)\.$/,(_,code,from,to,correct)=>`Code ${code} belongs to Campus ${from}. At Campus ${to}, use bike code ${correct}.`],
  [/^Mã (.+) thuộc bãi Cơ sở (.+), không ở Cơ sở (.+)\.$/,(_,code,from,to)=>`Code ${code} belongs to Campus ${from}, not Campus ${to}.`],
  [/^Bãi này chưa được phép trả cho hành trình tới Cơ sở (.+)\. Hãy trả đúng tại (.+)\.$/,(_,campus,bay)=>`This is not a valid return bay for Campus ${campus}. Please return the bike to ${bay}.`],
  [/^Đã trả xe tại (.+)\. Chuyển sang chỉ đường vào (.+)\.$/,(_,bay,door)=>`Bike returned at ${bay}. Follow the indoor directions to ${translate(door)}.`],
  [/^Đã mở khóa (.+)\. Đi theo lộ trình tới bãi (.+)\.$/,(_,bike,bay)=>`${translate(bike)} unlocked. Follow the route to bay ${bay}.`],
  [/^Đã xuống tại (.+)\. Xem chỉ đường vào (.+)\.$/,(_,stop,door)=>`Alighted at ${translate(stop)}. Follow the directions to ${translate(door)}.`],
  [/^Bạn đã giữ vé (.+) trên (.+); không tạo vé trùng\.$/,(_,ticket,bus)=>`You already reserved ticket ${ticket} on ${bus}; no duplicate ticket was created.`],
  [/^(Chặng \d+ \([^)]+\):) (.+)$/i,(_,prefix,instruction)=>`${prefix.replace(/Chặng/i,'Leg')} ${translate(instruction)}`],
  [/^Thang máy Cơ sở E chỉ dừng tại tầng 0, 4, 5, 6 \(không dừng tầng (\d+)\); hệ thống tự chọn cầu thang bộ hợp lệ\.$/,(_,floor)=>`The Campus E lift serves floors 0, 4, 5 and 6, but not floor ${floor}. A suitable staircase is selected automatically.`],
  [/^Tầng 7 chỉ có cầu thang bộ CT1 phục vụ\.$/,()=>`Floor 7 is served by staircase CT1 only.`],
  [/^Từ (.+) \((Tầng \d+)\), (.+) tới (.+)\.$/i,(_,door,floor,turn,core)=>`From ${translate(door)} (${translate(floor)}), ${translate(turn)} to ${translate(core)}.`],
  [/^Rời (.+) \((.+)\), (.+) tới (.+)\.$/i,(_,door,info,turn,core)=>`Leave ${translate(door)} (${translate(info)}) and ${translate(turn)} to ${translate(core)}.`],
  [/^Xuống (.+) theo vế thang về Tầng trệt \(Sảnh công nghệ tương tác\)\.$/i,(_,core)=>`Take ${translate(core)} down to the ground floor (Interactive Technology Lobby).`],
  [/^Từ (.+), đi qua sảnh trệt ra (.+) \((.+)\)\.$/i,(_,core,gate,distance)=>`From ${translate(core)}, cross the ground-floor lobby to ${translate(gate)} (${distance}).`],
  [/^Ra khỏi cổng (.+), đi bộ theo vỉa hè sang (.+) \((.+) m, đoạn nối mô phỏng\)\.$/i,(_,address,stop,distance)=>`Leave through the gate at ${address} and follow the pavement to ${translate(stop)} (${distance} m; simulated connecting path).`],
  [/^Từ (.+), đi bộ theo vỉa hè về (.+) \((.+) m, đoạn nối mô phỏng\)\.$/i,(_,stop,gate,distance)=>`From ${translate(stop)}, follow the pavement to ${translate(gate)} (${distance} m; simulated connecting path).`],
  [/^Qua sảnh trệt Cơ sở E tới (.+) \((.+)\)\.$/i,(_,core,distance)=>`Cross the Campus E ground-floor lobby to ${translate(core)} (${distance}).`],
  [/^Đi bộ theo (.+) lên (.+)\.$/i,(_,core,floor)=>`Take ${translate(core)} up to ${translate(floor)}.`],
  [/^Tại (.+), (.+) đến đúng (.+) \((.+)\)\.$/i,(_,floor,turn,door,purpose)=>`On ${translate(floor)}, ${translate(turn)} to ${translate(door)} (${translate(purpose)}).`],
  [/^Ra cổng (.+) tới ngay (.+) để nhận xe đạp điện\.$/i,(_,address,bay)=>`Leave through the gate at ${address} and pick up your e-bike at ${translate(bay)}.`],
  [/^Sau khi trả xe tại (.+), đi qua (.+) vào Sảnh công nghệ tương tác\.$/i,(_,bay,gate)=>`After returning your bike at ${translate(bay)}, go through ${translate(gate)} into the Interactive Technology Lobby.`],
  [/^Xuống xe tại (.+), đi bộ dọc vỉa hè vào (.+) \((.+)\)\.$/i,(_,stop,gate,distance)=>`Alight at ${translate(stop)} and follow the pavement to ${translate(gate)} (${distance}).`],
  [/^Trả xe đúng tại (.+), theo lối đi bộ hiên Phạm Ngọc Thạch vào khu trệt Cơ sở A\.$/i,(_,bay)=>`Return your bike at ${translate(bay)} and follow the Phạm Ngọc Thạch walkway into the Campus A ground floor.`],
  [/^Qua sảnh Tầng trệt \((.+)\), (.+) tới (.+)\.$/i,(_,height,turn,core)=>`Cross the ground-floor lobby (${height}) and ${translate(turn)} to ${translate(core)}.`],
  [/^Ra sảnh (.+), (.+) vòng theo hành lang sân thông tầng tới đúng (.+) \((.+)\)\.$/i,(_,floor,turn,door,purpose)=>`At the ${translate(floor)} lobby, ${translate(turn)}, following the atrium corridor to ${translate(door)} (${translate(purpose)}).`],
  [/^Tại Tầng trệt, (.+) ra (.+)\.$/i,(_,turn,gate)=>`On the ground floor, ${translate(turn)} to ${translate(gate)}.`],
  [/^Đi thang máy từ (.+) \((.+)\) xuống Tầng trệt \((.+)\)\.$/i,(_,floor,height,ground)=>`Take the lift from ${translate(floor)} (${height}) to the ground floor (${ground}).`],
  [/^Đi thang máy lên (.+) \((.+)\)\.$/i,(_,floor,height)=>`Take the lift up to ${translate(floor)} (${height}).`],
  [/^Theo cầu thang bộ (lên|xuống) (.+)\.$/i,(_,direction,floor)=>`Take the stairs ${direction.toLowerCase()==='lên'?'up':'down'} to ${translate(floor)}.`],
  [/^Từ cổng (.+), đi bộ sang (.+) \((.+)\)\.$/i,(_,address,stop,distance)=>`Walk from the gate at ${address} to ${translate(stop)} (${distance}).`],
  [/^Đã giữ 1 chỗ trên (.+) \(Mã vé: (.+)\)\. Số chỗ còn trên bản đồ và thẻ xe đã cập nhật\.$/,(_,bus,code)=>`Seat reserved on ${bus} (ticket ${code}). The map and bus cards now show the updated seat count.`],
  [/^Đã xác nhận lên xe (.+)\. Khi tới trạm (.+), hãy bấm Xác nhận xuống xe\.$/,(_,bus,campus)=>`Boarding confirmed on ${bus}. When you reach Stop ${campus}, select Confirm alighting.`],
  [/^Vé (.+) của bạn$/,(_,bus)=>`Your ${bus} ticket`],
];
export function translate(text, lang = 'en') {
  if (lang !== 'en' || !text?.trim()) return text;
  const en = exact.get(normalize(text).toLowerCase());
  let result = en;
  if (!result) for (const [rule, format] of sentenceRules) {
    const match = text.trim().match(rule);
    if (match) { result = format(...match); break; }
  }
  result ??= text.trim().replace(pattern, match => glossary.get(match.toLowerCase()));
  return text.match(/^\s*/)[0] + result + text.match(/\s*$/)[0];
}
export function languageFrom(url, saved) {
  const requested = new URL(url).searchParams.get('lang');
  return requested === 'en' || requested === 'vi' ? requested : saved === 'en' ? 'en' : 'vi';
}

if (typeof document !== 'undefined') {
  if (document.querySelector('.hero-actions')) mountJourneyHelp({action:'findTrip'});
  let saved;
  try { saved = localStorage.getItem('ueh-mobility-language'); } catch {}
  let language = languageFrom(location.href, saved);
  const originals = new WeakMap();
  const attrs = new WeakMap();
  const excluded = 'script,style,code,pre,textarea,[data-no-translate]';
  const toggles = document.createElement('div');
  toggles.className = 'language-switch';
  toggles.dataset.noTranslate = '';
  toggles.setAttribute('role','group');
  toggles.setAttribute('aria-label','Ngôn ngữ / Language');
  toggles.innerHTML = '<button type="button" lang="vi" data-language="vi" title="Tiếng Việt">VI</button><button type="button" lang="en" data-language="en" title="English">EN</button>';

  function syncValue(node, value, read, write, memory) {
    let record = memory.get(node);
    // Rendering or a live feed can replace an earlier translated string.
    if (!record || value !== record.shown) record = { original:value, shown:value };
    const next = translate(record.original, language);
    record.shown = next;
    memory.set(node, record);
    if (value !== next) write(next);
  }
  function visit(root) {
    if (root.nodeType === 3) {
      if (root.parentElement?.closest(excluded)) return;
      syncValue(root,root.nodeValue,null,value=>root.nodeValue=value,originals);
      return;
    }
    if (root.nodeType !== 1 && root.nodeType !== 9) return;
    if (root.nodeType === 1) {
      if ((root.matches(excluded) && root.tagName!=='TEXTAREA') || root.closest('[data-no-translate]')) return;
      for (const name of ['aria-label','title','alt','placeholder']) {
        if (!root.hasAttribute(name)) continue;
        let memory = attrs.get(root);
        if (!memory) { memory = new Map(); attrs.set(root,memory); }
        syncValue(name,root.getAttribute(name),null,value=>root.setAttribute(name,value),memory);
      }
      if(root.tagName==='TEXTAREA') return; // Localize its label, never the user's report.
    }
    for (const child of [...root.childNodes]) visit(child);
  }
  const observer = new MutationObserver(records => {
    observer.disconnect();
    for (const record of records) {
      if (record.type === 'characterData') visit(record.target);
      else if (record.type === 'attributes') visit(record.target);
      else for (const node of record.addedNodes) visit(node);
    }
    mountSwitch();
    observe();
  });
  function observe() {
    const root=document.documentElement;
    if(root?.isConnected) observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-label','title','alt','placeholder']});
  }
  window.addEventListener('pagehide',()=>observer.disconnect());
  function mountSwitch() {
    if (!toggles.isConnected) {
      const host = document.querySelector('.trip-nav-links, .nav-inner nav, .site-header .page-width');
      if (host) host.append(toggles);
    }
    for (const button of toggles.querySelectorAll('button')) button.setAttribute('aria-pressed',String(button.dataset.language === language));
  }
  function apply(next, persist = false) {
    language = next;
    observer.disconnect();
    document.documentElement.lang = next;
    visit(document.documentElement);
    mountSwitch();
    if (persist) {
      try { localStorage.setItem('ueh-mobility-language',next); } catch {}
      const url = new URL(location.href);
      url.searchParams.set('lang',next);
      history.replaceState(history.state,'',url);
    }
    observe();
    document.dispatchEvent(new CustomEvent('campuslink:language',{detail:next}));
    if(window.parent!==window) window.parent.postMessage({type:'campuslink:language',lang:next},location.origin);
  }
  toggles.addEventListener('click',event=>{
    const button = event.target.closest('[data-language]');
    if (button) apply(button.dataset.language,true);
  });
  document.addEventListener('click',event=>{
    const link = event.target.closest('a[href]');
    if (!link || link.getAttribute('href').startsWith('#')) return;
    const url = new URL(link.href,location.href);
    if (url.origin === location.origin && (url.pathname.endsWith('/') || /\/(index|start|trip|phone|intro|account|my-trips|wallet)\.html$/.test(url.pathname))) {
      url.searchParams.set('lang',language);
      link.href = url.href;
    }
  },true);
  window.addEventListener('popstate',()=>apply(languageFrom(location.href,language)));
  window.addEventListener('storage',event=>{
    if (event.key === 'ueh-mobility-language' && !new URL(location.href).searchParams.has('lang')) apply(event.newValue === 'en' ? 'en' : 'vi');
  });
  apply(language);
}

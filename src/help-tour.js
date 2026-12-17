// Opt-in guidance for the real current action. This module never dispatches journey actions.
const copy = {
  findTrip: 'Mở giao diện điện thoại để chọn phương tiện và tìm chuyến.',
  pickBus: 'Xe đã đầy. Chọn xe khác để thấy ghế trống.',
  book: 'Chọn xe, chọn ghế trống rồi bấm Giữ chỗ để nhận vé mẫu.',
  sampleTicket: 'Đối chiếu xe và ghế trên vé. Quét vé mẫu để mô phỏng lên xe ngay.',
  alight: 'Bấm Xác nhận xuống xe sau khi xe tới trạm đến.',
  beginWalk: 'Bấm Đi bộ tới bãi xe để xem đường từ phòng ra xe.',
  sampleVehicle: 'Đối chiếu mã trên xe. Quét mã mẫu để thử mở khóa, không cần camera.',
  return: 'Chọn đúng bãi, rồi bấm Xác nhận trả xe để xem đường vào phòng.',
  arriveDoor: 'Theo sơ đồ và 3D tới đúng cửa phòng, rồi bấm Đã đến cửa phòng.',
  newTrip: 'Bạn đã hoàn thành. Bấm Tìm chuyến khác để bắt đầu lại.',
};
export const helpForAction = action => copy[action] || copy.findTrip;
export function consumeHelpHandoff(storage) {
  try { const requested = storage?.getItem('ueh-mobility-help-handoff') === '1'; storage?.removeItem('ueh-mobility-help-handoff'); return requested; }
  catch { return false; }
}
let helpOpen=false;
try {
  if (typeof document==='undefined' || !document.querySelector('#wizard-help')) helpOpen=consumeHelpHandoff(globalThis.sessionStorage);
} catch {}
let cleanup = () => {};

export function mountJourneyHelp({action = 'findTrip'} = {}) {
  if (typeof document === 'undefined') return;
  cleanup();
  if (action === 'newTrip') helpOpen=false;
  const bubble = document.querySelector('[data-help-bubble]');
  const target = action === 'findTrip'
    ? document.querySelector('.phone-entry,.hero-actions a[href*="start.html"],.hero-actions a[href*="trip.html"]')
    : document.querySelector(`.primary[data-action="${action}"]`);
  if (!bubble || !target) return;
  const toggles = [...document.querySelectorAll('[data-help-toggle]')];
  const close = bubble.querySelector('[data-help-close]');
  const sync = (focus = false) => {
    bubble.hidden = !helpOpen;
    const text = bubble.querySelector('[data-help-text]');
    if (text) text.textContent = helpForAction(action);
    target.before(bubble); // Normal flow: never covers the map or the button it explains.
    toggles.forEach(button => button.setAttribute('aria-expanded',String(helpOpen)));
    if (focus && helpOpen) target.scrollIntoView({block:'center',behavior:'smooth'});
  };
  const toggle = () => { helpOpen = !helpOpen; sync(true); };
  const dismiss = () => { helpOpen = false; sync(); toggles[0]?.focus({preventScroll:true}); };
  const handoff = () => {
    if (action !== 'findTrip' || !helpOpen) return;
    try { sessionStorage.setItem('ueh-mobility-help-handoff','1'); } catch {}
  };
  toggles.forEach(button => button.addEventListener('click',toggle));
  close?.addEventListener('click',dismiss);
  target.addEventListener('click',handoff);
  sync();
  cleanup = () => { toggles.forEach(button => button.removeEventListener('click',toggle)); close?.removeEventListener('click',dismiss); target.removeEventListener('click',handoff); };
}

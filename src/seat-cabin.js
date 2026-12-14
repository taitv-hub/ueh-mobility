import { seatLayout } from './mobility.js';

const statusNames = {
  occupied:'Đã có khách', held:'Đang giữ', free:'Còn trống',
  mine:'Ghế của bạn', selected:'Đang chọn'
};

// The pilot uses a *sample* 2+2 cabin, looking toward the windshield.
// This is only a presentation of the fleet snapshot, never a second inventory.
export const seatPosition = id => /[AD]$/.test(id) ? 'Sát cửa sổ' : 'Cạnh lối đi';

function seatButton({id,kind},selected,locked) {
  const available = kind==='free' && !locked;
  const pressed = available && id===selected;
  const status = pressed ? 'selected' : kind;
  const where = seatPosition(id);
  return `<button type="button" class="seat" data-action="seat" data-value="${id}"
    data-kind="${status}" title="${where}" ${available?'aria-pressed="'+pressed+'"':'disabled'}>
    <span data-no-translate>${id}</span><span class="sr">, </span><span class="sr">${where}</span>
    <span class="sr" data-seat-state>${statusNames[status]}</span>
  </button>`;
}

export function seatGrid(bus, selected) {
  const current = bus.mine || selected;
  const windows = '<i></i><i></i><i></i>';
  return `<section class="seat-area" aria-label="Sơ đồ ghế mẫu">
    <div class="cabin-heading">
      <strong>Sơ đồ ghế mẫu</strong>
      <span class="seat-choice" role="status" aria-atomic="true">
        <span class="sr">${bus.mine?'Ghế của bạn':'Đang chọn'}</span>
        <b data-seat-id data-no-translate>${current}</b> · <span data-seat-position>${seatPosition(current)}</span>
      </span>
    </div>
    <div class="cabin-shell">
      <div class="cabin-glass">
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 14V2M3 7l5-5 5 5"/></svg>
        <span>Đầu xe</span>
      </div>
      <div class="cabin-front">
        <span class="cabin-driver">
          <svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">
            <circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="2.4"/><path d="M3 10l6.8 1.5M21 10l-6.8 1.5M12 14.5v6.8"/>
          </svg>
          <span>Tài xế</span>
        </span>
        <span class="cabin-entry">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 10H3m5-5-5 5 5 5"/></svg>
          <span>Cửa lên</span>
        </span>
      </div>
      <div class="cabin-interior">
        <div class="cabin-windows is-left" aria-hidden="true">${windows}</div>
        <div class="seat-grid" role="group" aria-label="Sơ đồ ghế mẫu">
          <span class="cabin-aisle" aria-hidden="true"><span>Lối đi</span></span>
          ${seatLayout(bus).map(s=>seatButton(s,selected,!!bus.mine)).join('')}
        </div>
        <div class="cabin-windows is-right" aria-hidden="true">${windows}</div>
      </div>
    </div>
    <div class="cabin-key">
      <span><b>A, D</b> · <span>Cửa sổ</span></span>
      <span><b>B, C</b> · <span>Lối đi</span></span>
    </div>
    <div class="seat-legend">${['free','held','occupied',bus.mine?'mine':'selected'].map(k=>
      `<span><i data-kind="${k}" aria-hidden="true"></i>${statusNames[k]}</span>`).join('')}</div>
  </section>`;
}

// Do not rebuild the map or move focus on seat changes. The current choice
// is visible for sighted users and announced once via the live status region.
export function showSeatChoice(root,id) {
  for (const button of root.querySelectorAll('.seat:not(:disabled)')) {
    const active=button.dataset.value===id;
    button.dataset.kind=active?'selected':'free';
    button.setAttribute('aria-pressed',String(active));
    button.querySelector('[data-seat-state]').textContent=statusNames[button.dataset.kind];
  }
  root.querySelector('[data-seat-id]').textContent=id;
  root.querySelector('[data-seat-position]').textContent=seatPosition(id);
}

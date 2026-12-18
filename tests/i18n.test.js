import test from 'node:test';
import assert from 'node:assert/strict';
import {translate,languageFrom} from '../src/i18n.js';
import {rooms} from '../src/data.js';
import {planCampusRoute} from '../src/campus-nav.js';

test('English localizes changing bus counts and retains IDs, addresses and ticket codes',()=>{
  assert.equal(translate('FLEX-01 · Còn 4/12'),'FLEX-01 · Available 4/12');
  assert.equal(translate('FLEX-01 · Còn 3/12'),'FLEX-01 · Available 3/12');
  assert.equal(translate('UEH-EB-02 · 17 Phạm Ngọc Thạch'),'UEH-EB-02 · 17 Phạm Ngọc Thạch');
  assert.equal(translate('Xác nhận lên xe với vé FLEX-EA-01'),'Board with ticket FLEX-EA-01');
  assert.equal(translate('Cửa phòng học A.201'),'Classroom door A.201');
});
test('Vietnamese is unchanged; explicit URLs take priority over saved preference',()=>{
  const label='Đã giữ 1 chỗ · 08:00–08:15';
  assert.equal(translate(label,'vi'),label);
  assert.equal(languageFrom('http://localhost/trip.html?lang=vi&to=A.201','en'),'vi');
  assert.equal(languageFrom('http://localhost/phone.html?lang=en#step-4','vi'),'en');
  assert.equal(languageFrom('http://localhost/','en'),'en');
  assert.equal(languageFrom('http://localhost/?lang=invalid',null),'vi');
});
test('Glossary does not replace fragments inside Vietnamese words or damage composed lift labels',()=>{
  assert.equal(translate('Lầu 2 · Thang máy (phía Bắc giếng trời nhỏ)'), 'Floor 2 · Lift (north of the small atrium)');
  assert.equal(translate('trời'), 'trời');
  assert.equal(translate('Tra cứu chuyến đi và chỉ đường đến phòng học.'),'Find departures and get directions to your classroom.');
});

test('Indoor directions for every supported room, mode and access choice have English copy',()=>{
  for (const room of rooms) for (const direction of ['to_room','from_room'])
    for (const transportMode of ['flex','ebike']) for (const accessPreference of ['auto','lift','stairs']) {
      const nav=planCampusRoute({roomId:room.id,direction,transportMode,accessPreference});
      for (const text of [...nav.steps,nav.fallbackReason||'',nav.provenanceNote||'']) {
        const english=translate(text).replace(/Công trường Quốc Tế|Nguyễn Văn Thủ|Phan Kế Bính|Nguyễn Đình Chiểu|Phạm Ngọc Thạch|Trần Quốc Thảo|Hồ Con Rùa/g,'');
        assert.doesNotMatch(english,/[À-ỹ]/u,`Untranslated instruction: ${text}`);
      }
    }
});

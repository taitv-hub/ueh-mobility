import { test } from 'node:test';
import assert from 'node:assert/strict';
import { campuses, stations, parking } from '../src/data.js';
import { streetMap } from '../src/map.js';
import { translate } from '../src/i18n.js';

test('Campus E gate and FLEX stop keep separate addresses and markers', () => {
  assert.match(campuses.E.address, /^54 Nguyễn Văn Thủ, phường Tân Định/);
  assert.equal(stations.E.shortAddress, '06 Phan Kế Bính');
  assert.equal(stations.E.campusAddress, '54 Nguyễn Văn Thủ');
  assert.notDeepEqual(campuses.E.gates.NVT.lonLat, stations.E.lonLat);
  for (const stops of [[stations.E, stations.A], [stations.A, stations.E]]) {
    const view = streetMap({ mode: 'flex', stops });
    assert.match(view, /<b>Trạm FLEX E<\/b><span class="trip-stop-address">06 Phan Kế Bính<\/span><span class="trip-stop-gate"><span>Cổng Cơ sở E:<\/span> 54 Nguyễn Văn Thủ<\/span>/);
    assert.match(view, /Trạm FLEX A<\/b><span class="trip-stop-address">Đối diện 138B Nguyễn Đình Chiểu/);
  }
  const bike = streetMap({ mode: 'ebike', stops: [parking.E, parking.A] });
  assert.match(bike, /Bãi xe đạp điện E-P1<\/b><span class="trip-stop-address">54 Nguyễn Văn Thủ/);
  assert.doesNotMatch(bike, /06 Phan Kế Bính/);
  assert.equal(translate('Cổng Cơ sở E:'), 'Campus E gate:');
  assert.equal(translate('Trạm FLEX E · 06 Phan Kế Bính'), 'FLEX Stop E · 06 Phan Kế Bính');
});

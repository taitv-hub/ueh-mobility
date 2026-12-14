// Optional UI test. Run with a local server and Playwright Chromium (see docs/PREVIEW-20261214.md).
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const root = process.env.PREVIEW_URL || 'http://127.0.0.1:4173/';
const key = 'ueh-mobility:demo:v1';
const now = Date.UTC(2026,0,1,0,1);
const results=[];
async function run(browser) {
  const page=await browser.newPage({viewport:{width:360,height:760},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://**',r=>r.abort()); // Even the embedded map works offline.
  page.setDefaultTimeout(6000);
  await page.clock.setFixedTime(now);
  const jump=async path=>{
    await page.goto(new URL(path,root).href,{waitUntil:'domcontentloaded'});
    await page.locator('.primary').waitFor();
  };
  const get=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const click=selector=>page.locator(selector).first().click();
  const act=a=>click('[data-action="'+a+'"]');
  const stage=async s=>page.locator('[data-stage="'+s+'"]').waitFor();
  const notice=()=>page.locator('.notice').textContent();
  const fits=async(v,requirePrimary=true)=>{
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,
      'Page wider than viewport '+v);
    if (!requirePrimary) return;
    const btn=page.locator('.primary');
    assert.equal(await btn.count(),1);
    const rect=await btn.boundingBox();
    if (v<=390) assert.ok(rect.y<page.viewportSize().height,'CTA outside first screen '+JSON.stringify(rect));
    assert.equal(await btn.evaluate(el=>{
      const rect=el.getBoundingClientRect();
      return [...document.querySelectorAll('.seat,.vehicles button,.pass,summary,h2')].every(n=>{
        const r=n.getBoundingClientRect();
        return !r.height || r.right<=rect.left || r.left>=rect.right || r.bottom<=rect.top || r.top>=rect.bottom;
      });
    }), true, 'CTA over a seat, card, summary, QR or heading');
  };
  for (const [width,height] of [[360,760],[390,844],[1280,840]]) {
    await page.setViewportSize({width,height});
    for (const lang of ['vi','en']) {
      await page.goto(root+'?lang='+lang);
      await fits(width,false);
      assert.equal(await page.locator('.hero-actions a[href*="start.html"]').count(),1);
      await click('.hero-actions a[href*="start.html"]');
      await click('[data-mode=flex]');
      await page.selectOption('#start-origin','E302');
      await page.selectOption('#start-dest','A.201');
      await click('#route-form button[type=submit]'); await stage('plan');
      assert.equal(await page.locator('[data-help-bubble]').isVisible(),false);
      assert.equal(await page.locator('html').getAttribute('lang'),lang);
      assert.equal(await page.locator('.seat').count(),12);
      assert.equal(await page.locator('#via').count(),0);
      assert.equal(await page.locator('[data-scene-mode]').count(),0);
      await fits(width);
      await click('[data-value=ebike]'); await fits(width);
      assert.equal(await page.locator('.seat').count(),0);
      assert.equal(await page.locator('.bay-info').count(),1);
    }
  }
  results.push('landing, mobile/desktop fit, English & Vietnamese, map and mode controls');
  await page.setViewportSize({width:390,height:844});
  await jump('trip.html?lang=vi&demoFull=FLEX-01');
  await click('[data-bus-card="FLEX-01"]');
  assert.equal(await page.locator('.seat').count(),0);
  await click('.primary');
  assert.equal(await page.locator('[data-bus-card][aria-pressed=true]').getAttribute('data-bus-card'),'FLEX-02');
  const selected=page.locator('.seat[data-kind=free]').last();
  const which=await selected.getAttribute('data-value');
  await selected.click(); await click('[data-help-toggle]');
  assert.match(await page.locator('[data-help-text]').textContent(),/Giữ chỗ/);
  await act('book'); await stage('walk');
  const held=await get();
  assert.equal(held.seat,which);
  assert.equal(held.vehicleId,'FLEX-02');
  assert.match(await page.locator('[data-help-text]').textContent(),/lên xe/);
  await click('[data-help-close]');
  assert.equal(await page.locator('.seat[data-kind=mine]').count(),1);
  await page.reload(); await stage('walk');
  assert.equal((await get()).id,held.id);
  await click('.entry-method summary');
  await page.selectOption('#boardingBus','FLEX-01');
  await act('sampleTicket'); assert.match(await notice(),/Sai xe/);
  await page.selectOption('#boardingBus',held.vehicleId);
  await page.fill('#ticketCode','mismatch');
  await act('scanTicket'); assert.match(await notice(),/không đúng/);
  await page.fill('#ticketCode',held.code); await act('scanTicket'); await stage('ride');
  await page.reload(); await stage('ride');
  await click('.flow details summary'); await act('scanRepeat');assert.match(await notice(),/đã quét/);
  await act('alight'); await stage('room');
  assert.match(await page.locator('.flow h2').textContent(),/A\.201/);
  assert.equal((await get()).id,held.id);
  await page.reload(); await stage('room');
  await click('[data-scene-mode="3d"]');
  await page.locator('.playback[data-scene-ready=true],.indoormap').first().waitFor({timeout:15000});
  const graphics=await page.locator('.playback canvas').count();
  if (graphics) {
    await click('[data-scene-mode="2d"]');
    await page.locator('.indoormap').waitFor();
  }
  assert.equal((await get()).id,held.id);
  results.push('FLEX full bus, seat, opt-in guide, hold/reload, wrong vehicle & QR, no duplicate, A.201, '+(graphics?'WebGL → 2D':'2D fallback'));
  await act('arriveDoor'); await act('newTrip');
  assert.equal(await get(),null);
  await jump('trip.html?lang=en');
  await act('book'); const fresh=await get();
  await page.clock.setFixedTime(fresh.expires+1000);
  await stage('plan');
  assert.match(await notice(),/Pickup missed/);
  assert.equal(await get(),null);
  results.push('missed pickup clears the hold, English warning');
  await jump('trip.html?lang=en&mode=ebike&from=A.201&to=E302');
  await act('beginWalk');
  await act('fault');
  assert.equal((await get()).vehicleId,'EB-04');
  await click('.entry-method summary');
  await page.fill('#vehicleCode','UEH-EB-01'); await act('unlock');
  assert.match(await notice(),/Wrong bike/);
  await act('sampleVehicle'); await stage('ride'); await page.reload(); await stage('ride');
  for (const [bay,match] of [['OTHER',/Wrong bay/],['FULL',/full/]]) {
    await page.selectOption('#lot',bay); await act('return');assert.match(await notice(),match);
    assert.equal((await get()).status,'riding');
  }
  await page.selectOption('#lot','E-P1'); await act('return'); await stage('room');
  const bike=await get();
  assert.equal(bike.room,'E302');
  assert.equal(bike.status,'returned');
  await page.goto(root+'phone.html?lang=en');
  const frame=page.frameLocator('#phone-app');
  await frame.locator('#resume-journey').click();
  await frame.locator('[data-stage=room]').waitFor();
  assert.match(await frame.locator('h1').textContent(),/A\.201 → E302/);
  await frame.locator('[data-language=vi]').click();
  await page.locator('html[lang=vi]').waitFor();
  await frame.locator('.primary').click();
  assert.equal(await get(),null);
  results.push('e-bike, fault replacement, wrong bike, wrong/full bay, valid return, E302 in phone mock');
  assert.deepEqual(errors,[]);
  console.log('PASS:',results.join('\nPASS: '));
}
(async()=>{
  const browser=await chromium.launch({
    executablePath:process.env.CHROMIUM_PATH || undefined,
    args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']
  });
  try {await run(browser);} finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

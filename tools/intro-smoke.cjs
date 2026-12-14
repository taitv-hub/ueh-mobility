// Run with node server.js in a second terminal (or set MOBILITY_ORIGIN).
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=process.env.MOBILITY_ORIGIN ?? 'http://127.0.0.1:4173';
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
  const errors=[];
  try {
    for (const [width,height,lang] of [[360,740,'en'],[1280,800,'vi'],[390,844,'vi']]) {
      const page=await browser.newPage({viewport:{width,height},isMobile:width<600,hasTouch:width<600});
      page.on('pageerror',err=>errors.push(err.message));
      // Even without third-party assets, the local intro must play and exit.
      await page.route('https://**',route=>route.abort());
      page.setDefaultTimeout(6000);
      await page.goto(root+'/?lang='+lang);
      const intro=page.locator('#mobility-intro');
      const skip=page.getByRole('button',{name:lang==='en'?'Skip':'Bỏ qua'});
      await intro.locator('.shuttle-marker').waitFor();
      assert.equal(await skip.isVisible(),true);
      const bounds=await intro.locator('.ride-heading').boundingBox();
      assert(bounds.x>0 && bounds.x+bounds.width<width && bounds.y+bounds.height<height);
      if (width===360) await skip.tap();
      else if (width===1280) await page.keyboard.press('Escape');
      else {
        await page.waitForFunction(()=>parseFloat(getComputedStyle(document.querySelector('.ride-clock')).strokeDashoffset)<54);
        const delta=await intro.evaluate(el=>{
          const line=el.querySelector('.ride-line'),vehicle=el.querySelector('.shuttle-marker');
          const len=line.getTotalLength()-parseFloat(getComputedStyle(line).strokeDashoffset);
          const p=line.getPointAtLength(len).matrixTransform(line.getScreenCTM());
          const q=new DOMPoint().matrixTransform(vehicle.getScreenCTM());
          return Math.hypot(p.x-q.x,p.y-q.y);
        });
        assert(delta<3,'Shuttle left the drawn route');
        await page.waitForFunction(()=>parseFloat(getComputedStyle(document.querySelector('.ride-lockup')).opacity)>.9);
        assert(await intro.locator('.ride-lockup img').evaluate(img=>img.complete && img.naturalWidth>0));
      }
      await intro.waitFor({state:'detached',timeout:width===390?1800:800});
      await page.reload();
      assert.equal(await intro.count(),0);
      await page.close();
    }
    const page=await browser.newPage({reducedMotion:'reduce'});
    const intro=page.locator('#mobility-intro');
    await page.route('https://**',route=>route.abort());
    await page.goto(root+'/');
    assert.equal(await intro.count(),0);
    await page.emulateMedia({reducedMotion:'no-preference'});
    for (const suffix of ['/#huong-dan','/start.html','/trip.html?mode=flex&from=A.201&to=E302']) {
      await page.goto(root+suffix);
      assert.equal(await intro.count(),0);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS: 360/390/1280, VI/EN, local streets + motion alignment, UEH mark, automatic exit, skip, Esc, re-entry, reduced motion and direct links.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

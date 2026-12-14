// Run with node server.js (or set MOBILITY_ORIGIN). Chromium phone viewport is
// not physical iOS Safari. The reduced-motion flow tests the H.264 fallback.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=process.env.MOBILITY_ORIGIN??'http://127.0.0.1:4173';
const dialog='#mobility-intro';
const seenKey='campuslink:intro:v1';
async function pin(page,t) {
  await page.evaluate(async({dialog,t})=>{
    const el=document.querySelector(dialog);
    const a=el.getAnimations({subtree:true});
    a.forEach(x=>x.pause());
    await Promise.all(a.map(x=>x.ready));
    a.forEach(x=>x.currentTime=t);
  },{dialog,t});
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
 const errors=[];
 try {
  for(const [w,h,lang] of [[360,780,'en'],[390,844,'vi'],[1280,800,'vi']]) {
    const ctx=await b.newContext({viewport:{width:w,height:h},isMobile:w<600,hasTouch:w<600});
    await ctx.route('https://**',r=>r.abort());
    // An old booking record or the already-seen 4-second intro is not a
    // reason to hide the first run of the new landing presentation.
    await ctx.addInitScript(()=> {
      localStorage.setItem('ueh-mobility:demo:v1','{}');
      sessionStorage.setItem('ueh-mobility:intro:v1','1');
    });
    const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(6000);
    await p.goto(root+'/?lang='+lang);
    const intro=p.locator(dialog);
    const skip=intro.getByRole('button',{name:lang==='en'?'Skip':'Bỏ qua'});
    await skip.waitFor();
    await p.waitForFunction(s=>document.querySelector(s)?.getAnimations({subtree:true}).length>8,dialog);
    await pin(p,1200);
    assert.match(await intro.textContent(),/CampusLink/);
    for(const selector of ['.ride-network','.ride-campus-a','.ride-map','.ride-campus-e','.ride-lockup']){
      assert.equal(await intro.locator(selector).count(),1,selector);
    }
    assert.equal(await intro.locator('image[href*="A-full.webp"]').count(),1);
    assert.equal(await intro.locator('image[href*="E-section.webp"]').count(),1);
    assert.match(await intro.locator('.network-heading').textContent(),lang==='en'?/UEH campus network/:/Hệ thống cơ sở UEH/);
    assert.match(await intro.locator('.network-index').textContent(),/UEH Nexus Nha Trang/);
    assert.doesNotMatch(await intro.textContent(),/minh họa|illustrated trip/i);
    await pin(p,9100);
    assert(await intro.locator('.shuttle-marker').count(),'shuttle missing from actual route');
    const deviation=await intro.evaluate(el=>{
      const line=el.querySelector('.ride-line'),vehicle=el.querySelector('.shuttle-marker');
      const d=line.getTotalLength()-parseFloat(getComputedStyle(line).strokeDashoffset);
      if(!Number.isFinite(d)) return Infinity;
      const a=line.getPointAtLength(d).matrixTransform(line.getScreenCTM());
      const b=new DOMPoint().matrixTransform(vehicle.getScreenCTM());
      return Math.hypot(a.x-b.x,a.y-b.y);
    });
    assert(deviation<4,'Shuttle left the route line: '+deviation);
    await pin(p,14200);
    assert(await intro.locator('.ride-lockup img').evaluate(img=>img.complete&&img.naturalWidth>0));
    if(w===1280) await p.keyboard.press('Escape'); else await skip.tap();
    await intro.waitFor({state:'detached'});
    assert.equal(await p.evaluate(key=>sessionStorage.getItem(key),seenKey),'1');
    await p.reload();
    await p.getByRole('link',{name:lang==='en'?'Watch intro':'Xem intro',exact:true}).waitFor();
    assert.equal(await intro.count(),0);
    await p.locator('[data-play-intro]:visible').click();
    await skip.waitFor();
    await skip.click();
    await intro.waitFor({state:'detached'});
    await p.goto(root+'/phone.html?lang='+lang);
    assert.equal(await intro.count(),0);
    await p.locator('[data-play-intro]:visible').click();
    await skip.waitFor();
    await skip.click();
    await intro.waitFor({state:'detached'});
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    await ctx.close();
  }
  const ctx=await b.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const p=await ctx.newPage();
  await p.goto(root+'/?lang=vi');
  assert.equal(await p.locator(dialog).count(),0);
  await p.locator('[data-play-intro]:visible').click();
  await p.waitForURL('**/intro.html?lang=vi');
  const file=p.locator('video');
  assert.equal(await file.getAttribute('playsinline'),'');
  await p.waitForFunction(()=>document.querySelector('video').readyState>=1);
  const time=await file.evaluate(v=>v.duration);
  assert(time>=12&&time<=16,time);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await ctx.close();
  const modes=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await modes.goto(root+'/?lang=vi');
  await modes.locator(dialog+' .ride-skip').tap();
  await modes.locator('[data-language="en"]:visible').first().tap();
  await modes.locator('[data-play-intro]:visible').tap();
  assert.match(await modes.locator(dialog).getAttribute('aria-label'),/A\.201 to E302/);
  assert.match(await modes.locator(dialog+' .ride-heading').first().textContent(),/Leave A\.201/);
  await modes.getByRole('button',{name:'Skip'}).tap();
  await modes.goto(root+'/intro.html?lang=vi');
  await modes.waitForFunction(()=>document.querySelector('video')?.currentSrc.endsWith('intro-vi.mp4'));
  await modes.locator('[data-language="en"]:visible').first().tap();
  await modes.waitForFunction(()=>document.querySelector('video')?.currentSrc.endsWith('intro-en.mp4'));
  assert.equal(await modes.locator('video').getAttribute('data-language'),'en');
  await modes.close();
  const direct=await b.newPage();
  for(const x of ['/#huong-dan','/start.html','/trip.html?mode=flex&from=A.201&to=E302']){
    await direct.goto(root+x);
    assert.equal(await direct.locator(dialog).count(),0);
  }
  await direct.goto(root+'/?lang=vi&intro=1');
  await direct.locator(dialog).waitFor();
  // Check automatic exit in one unmodified, real 15-second playback.
  await direct.locator(dialog).waitFor({state:'detached',timeout:19000});
  assert.deepEqual(errors,[]);
  console.log('PASS: four device/usage configurations, VI/EN, complete CampusLink timeline, bus on route, mobile replay, keyboard Skip, direct booking links, H.264 fallback, language switch on intro and MP4, and automatic exit.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

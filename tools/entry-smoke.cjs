const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const root = process.env.MOBILITY_ORIGIN ?? 'http://127.0.0.1:4173';
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
  try {
    for (const w of [320,390,1280]) {
      const ctx=await browser.newContext({viewport:{width:w,height:844},hasTouch:w<600,isMobile:w<600,reducedMotion:'reduce'});
      const page=await ctx.newPage();
      const errors=[];page.on('pageerror',e=>errors.push(e.message));
      await page.goto(root+'/?lang=vi');
      await page.locator('.hero-actions a[href*="start.html"]').click();
      await page.locator('#intro').waitFor({state:'visible'});
      assert.equal(await page.locator('#route-setup').isVisible(),false);
      assert.equal(await page.locator('#wizard-tip').isVisible(),false);
      const [actual,visible]=await page.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.clientWidth]);
      assert(actual<=visible+1,`onboarding horizontally overflows at ${w}px`);
      await page.locator('#wizard-help').click();
      assert.equal(await page.locator('#wizard-tip').isVisible(),true);
      await page.locator('#close-tip').click();
      await page.locator('[data-mode=flex]').click();
      assert.equal(await page.locator('#route-form button[type=submit]').isEnabled(),false);
      assert.equal(await page.locator('#start-dest').isEnabled(),false);
      await page.locator('#start-origin').selectOption('E302');
      const dests=await page.locator('#start-dest option:not([disabled])').evaluateAll(opts=>opts.map(o=>o.value));
      assert(dests.length>0 && dests.every(v=>v.startsWith('A.')));
      await page.locator('#start-dest').selectOption('A.201');
      await page.locator('#route-form button[type=submit]').click();
      await page.locator('[data-action=book].primary').waitFor();
      assert.match(page.url(),/\/trip\.html\?/); assert.match(page.url(),/mode=flex/);
      assert.match(page.url(),/from=E302/); assert.match(page.url(),/to=A.201/);
      await page.locator('[data-action=book].primary').click();
      await page.locator('[data-action=sampleTicket]').waitFor();
      await page.goto(root+'/start.html?lang=vi');
      await page.locator('#resume-journey').waitFor();
      await page.locator('#resume-journey').click();
      await page.locator('[data-action=sampleTicket]').waitFor();
      await page.locator('[data-action=cancel]').click();
      assert.deepEqual(errors,[]);
      await ctx.close();
    }
    const ctx=await browser.newContext({viewport:{width:1150,height:900}});
    const page=await ctx.newPage();
    await page.goto(root+'/phone.html?lang=en');
    const phone=page.frameLocator('#phone-app');
    await phone.getByRole('heading',{name:'How do you want to travel?'}).waitFor();
    await phone.locator('[data-mode=ebike]').click();
    await phone.getByRole('heading',{name:'Plan your route'}).waitFor();
    await phone.locator('#start-origin').selectOption('A.201');
    await phone.locator('#start-dest').selectOption('E302');
    await phone.getByRole('button',{name:'See trips'}).click();
    await phone.locator('[data-action=beginWalk].primary').waitFor();
    const inner=page.frames()[1].url();
    for (const q of ['mode=ebike','from=A.201','to=E302','lang=en']) assert(inner.includes(q),q);
    await ctx.close();
    console.log('PASS: guided entry 320/390/1280, FLEX booked-trip resume, and English e-bike inside the phone frame.');
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});

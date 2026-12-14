// Run on the local server to verify both directions after scanning a FLEX ticket.
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
const root=process.env.MOBILITY_ORIGIN??'http://127.0.0.1:4173';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
 try {
  for(const [w,lang,from,to] of [[320,'en','A.201','E302'],[390,'vi','E302','A.201']]){
   const ctx=await browser.newContext({viewport:{width:w,height:844},hasTouch:true,isMobile:true});
   await ctx.route('https://**',r=>r.abort());
   const p=await ctx.newPage(),errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   const t=Date.UTC(2026,11,14,2,0);
   await p.clock.setFixedTime(t);
   await p.goto(root+`/trip.html?mode=flex&from=${from}&to=${to}&lang=${lang}`);
   await p.locator('.primary[data-action=book]').click();
   await p.locator('.primary[data-action=sampleTicket]').click();
   await p.locator('[data-stage=ride] .ride-base-line').waitFor();
   const bus=p.locator('[data-active-ride=true]');
   assert.equal(await p.locator('#osm-map .bus-live-wrap').count(),1);
   assert.equal(await bus.isVisible(),true);
   assert.equal(await p.locator('.ride-map-title strong').textContent(),lang==='en'?'Your shuttle on the route':'Xe của bạn trên tuyến');
   const id=await bus.getAttribute('aria-label');
   const start=await bus.getAttribute('style');
   const first=await p.locator('#osm-status').innerText();
   await p.clock.setFixedTime(t+18000);
   await p.waitForFunction(a=>document.querySelector('[data-active-ride=true]').getAttribute('style')!==a,start);
   await p.waitForFunction(a=>document.querySelector('#osm-status').textContent!==a,first);
   const travel=await p.locator('.ride-travelled-line').getAttribute('d');
   assert(travel.length>12,travel);
   if(process.env.OUT) await p.locator('.map-card').screenshot({path:path.join(process.env.OUT,`Dang-di-FLEX-${from}.png`)});
   await p.locator('[data-map-cmd=follow]').click();
   assert.equal(await p.locator('[data-map-cmd=follow]').getAttribute('aria-pressed'),'true');
   await p.locator('[data-map-cmd=fit]').click();
   assert.equal(await p.locator('[data-map-cmd=follow]').getAttribute('aria-pressed'),'false');
   await p.reload();
   await p.locator('[data-stage=ride] .ride-base-line').waitFor();
   assert.equal(await bus.getAttribute('aria-label'),id);
   await p.locator('.primary[data-action=alight]').click();
   await p.locator('[data-stage=room] .indoormap').waitFor();
   assert.deepEqual(errors,[]);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await ctx.close();
  }
  console.log('PASS: FLEX A→E and E→A, marker progress and travelled segment, follow/fit, reload and arrival.');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

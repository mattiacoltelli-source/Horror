#!/usr/bin/env node
// Report/browser integration test. Runs without loading the game's WebGL scene.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {serve,launch}=require('./browser.cjs');
(async()=>{const out=path.resolve(process.argv[2]||''),m=JSON.parse(fs.readFileSync(path.join(out,'manifest.json'),'utf8')),server=await serve(out),browser=await launch(),errors=[];
 try{
  const context=await browser.newContext({viewport:{width:360,height:804},isMobile:true,hasTouch:true}),page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  await page.goto(server.base,{waitUntil:'networkidle'});assert.equal(await page.title(),'Horror Visual Director');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'360px report must not scroll horizontally');
  assert.equal(await page.locator('#media figure').count(),m.sheets.length);
  await page.screenshot({path:path.join(out,'report-mobile-360.png'),fullPage:false});
  // Open the largest contact sheet's actual frame and follow a local evidence link.
  if(m.frames.length){const frame=m.frames[0];await page.locator(`details:has(> #${frame.id})`).first().evaluate(n=>n.open=true);await page.locator('#'+frame.id).evaluate(n=>n.open=true);await page.locator('#'+frame.id+' img').scrollIntoViewIfNeeded();await page.waitForFunction(id=>{const i=document.querySelector('#'+id+' img');return i?.complete&&i.naturalWidth>0;},frame.id);}
  if(m.frames.some(f=>f.id==='cine-bend-08')){await page.evaluate(()=>location.hash='cine-bend-08');await page.waitForFunction(()=>document.getElementById('cine-bend-08').open&&document.getElementById('cine-bend-08').parentElement.open);}
  assert.deepEqual(errors,[]);await page.screenshot({path:path.join(out,'report-evidence-mobile-360.png'),fullPage:false});
  console.log('PASS report: 360px, bounded width, embedded sheets, original image and no JS/HTTP errors');
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

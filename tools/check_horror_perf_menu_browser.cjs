// Fast menu/identity regression without entering or simulating the 3D game.
// HPM_BASE_URL=http://127.0.0.1:8242/ node tools/check_horror_perf_menu_browser.cjs
const fs=require('node:fs'),assert=require('node:assert/strict');
let chromium;try{({chromium}=require('playwright'));}catch{({chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}
const base=process.env.HPM_BASE_URL||'http://127.0.0.1:8242/';
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const context=await browser.newContext({viewport:{width:360,height:800},hasTouch:true,isMobile:true,reducedMotion:'reduce',serviceWorkers:'block'}),page=await context.newPage(),errors=[],layouts=[];page.on('pageerror',e=>errors.push(e.message));
  await context.addInitScript(()=>{localStorage.setItem('ng_quality','mid');if(!localStorage.getItem('ng_name'))localStorage.setItem('ng_name',JSON.stringify({n:'Mattia',g:'m'}));});
  for(const per of ['mati','yana','Mattia&g=m&da=chiedi']){
   await page.goto(base+'?per='+per,{waitUntil:'domcontentloaded'});await page.locator('#perf-toggle').click();await page.waitForFunction(()=>window.__horrorPerf,null,{timeout:180000});
   for(const height of [800,640,560]){await page.setViewportSize({width:360,height});const layout=await page.evaluate(()=>{const bounds=['enter','ckpt','perf-toggle','perf-help','quality'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return{id,top:r.top,bottom:r.bottom,left:r.left,right:r.right};});const footer=document.getElementById('perf-settings').getBoundingClientRect(),main=document.querySelector('#intro .intro-inner').getBoundingClientRect(),button=document.getElementById('perf-toggle');return{bounds,footerTop:footer.top,mainBottom:main.bottom,mainTop:main.top,buttonBottom:button.getBoundingClientRect().bottom,font:parseFloat(getComputedStyle(button).fontSize),decoration:getComputedStyle(button).textDecorationLine};});assert.ok(layout.bounds.every(r=>r.top>=0&&r.bottom<=height&&r.left>=0&&r.right<=360),JSON.stringify({per,height,...layout}));assert.ok(layout.mainTop>=0&&layout.footerTop>=layout.mainBottom+8,JSON.stringify({per,height,...layout}));assert.ok(height-layout.buttonBottom<=18&&layout.font<=10&&layout.decoration==='none');layouts.push({per,width:360,height,...layout});if(per.startsWith('Mattia')&&(height===800||height===560))await page.screenshot({path:'/tmp/horror-performance-footer-'+height+'-on.png'});}
   await page.locator('#perf-toggle').click();assert.equal(await page.evaluate(()=>window.__horrorPerf===undefined&&!document.getElementById('horror-performance-monitor')),true);await page.setViewportSize({width:360,height:800});
   if(per.startsWith('Mattia'))await page.screenshot({path:'/tmp/horror-performance-footer-800-off.png'});
  }
  async function fillName(){await page.locator('#nm').fill('Perf Tester');await page.locator('#gen [data-g="f"]').click();await page.locator('#askgo').click();await page.waitForURL(u=>u.searchParams.get('per')==='Perf Tester');}
  await page.goto(base+'?chiedi=1&reset=1&perf=1',{waitUntil:'domcontentloaded'});assert.equal(await page.locator('#perf-toggle').isVisible(),false);await fillName();await page.waitForFunction(()=>window.__horrorPerf,null,{timeout:180000});assert.equal(new URL(page.url()).searchParams.get('perf'),'1');
  await page.goto(base+'?perf=1',{waitUntil:'domcontentloaded'});await page.waitForURL(u=>u.searchParams.get('per')==='Perf Tester');await page.waitForFunction(()=>window.__horrorPerf,null,{timeout:180000});assert.equal(new URL(page.url()).searchParams.get('perf'),'1');
  // Changing the name follows the CURRENT switch, not the initial page query.
  await page.locator('#perf-toggle').click();await page.locator('#notme').click();await page.waitForURL(u=>u.searchParams.get('chiedi')==='1'&&!u.searchParams.has('perf'));await fillName();assert.equal(new URL(page.url()).searchParams.has('perf'),false);
  await page.locator('#perf-toggle').click();await page.waitForFunction(()=>window.__horrorPerf,null,{timeout:180000});await page.locator('#notme').click();await page.waitForURL(u=>u.searchParams.get('chiedi')==='1'&&u.searchParams.get('perf')==='1');assert.equal(await page.locator('#ask').isVisible(),true);assert.deepEqual(errors,[]);
  const result={result:'PASS',layouts,identity:'form, stored-name redirect, button OFF/ON followed by change-name',errors,environment:'Desktop Chromium functional layout tests, not Android performance'};fs.writeFileSync('/tmp/horror-performance-menu-layout.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

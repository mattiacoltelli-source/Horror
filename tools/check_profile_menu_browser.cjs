// PROFILE_BASE_URL=http://127.0.0.1:8251/ node tools/check_profile_menu_browser.cjs
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
let chromium;try{({chromium}=require('playwright'));}catch{({chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}
const base=process.env.PROFILE_BASE_URL||'http://127.0.0.1:8251/',out=process.env.PROFILE_EVIDENCE||'/tmp/horror-profile-menu';fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const context=await browser.newContext({viewport:{width:360,height:804},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await context.addInitScript(()=>localStorage.setItem('ng_quality','low'));
  const page=await context.newPage(),errors=[],bad=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)bad.push([r.status(),r.url()]);});page.on('request',r=>requests.push(r.url()));
  const absent=async()=>{assert.equal(await page.locator('#profile-menu').count(),0);assert.equal(await page.locator('#profile-menu-style').count(),0);};
  const taps=async n=>page.locator('#intro h1').click({clickCount:n,delay:35});
  await page.goto(base+'?base=1&debug=1',{waitUntil:'networkidle',timeout:120000});await page.waitForFunction(()=>window.__g);await page.evaluate(()=>__g.hold=true);await absent();assert.equal(requests.filter(u=>u.includes('/ui/profile-menu.js')).length,0,'no hidden UI module in a normal launch');
  await taps(6);await absent();await page.waitForTimeout(600);await taps(1);await absent();await page.waitForTimeout(600);
  await taps(3);await page.locator('#ckpt').click();await page.locator('#ckpt').click();await taps(4);await absent();await page.waitForTimeout(600);
  // Real touch input, rather than invoking the menu API directly.
  const cdp=await context.newCDPSession(page),rect=await page.locator('#intro h1').boundingBox();
  // Schedule the whole gesture in Chromium. Serial protocol round trips can
  // exceed the half-second tap gap while software WebGL is busy preparing assets.
  await cdp.send('Input.synthesizeTapGesture',{x:rect.x+rect.width/2,y:rect.y+rect.height/2,tapCount:7,duration:20,tapGestureInterval:40,gestureSourceType:'touch'});
  await page.locator('#profile-menu').waitFor({state:'visible',timeout:30000});
  const profiles=await page.locator('#profile-menu a').evaluateAll(nodes=>nodes.map(a=>({name:a.textContent,key:a.dataset.profile,url:a.href})));
  assert.deepEqual(profiles.map(p=>p.name),['Alice','Elisa','Gabriele','Laya','Matilde','Rebecca','Steve','Tommy','Yana']);assert.equal(profiles.filter(p=>p.key==='mati').length,0,'Matilde and Mati share one canonical row');
  for(const p of profiles){const url=new URL(p.url);assert.equal(url.searchParams.get('per'),p.key);assert.equal([...url.searchParams].length,1,'preset URLs are clean');assert.equal(url.origin,new URL(base).origin);}
  const mobile=await page.locator('#profile-menu').evaluate(el=>{const r=el.getBoundingClientRect();return{x:r.x,right:r.right,height:r.height,viewport:innerWidth};});assert.ok(mobile.x>=0&&mobile.right<=360);await page.screenshot({path:path.join(out,'menu-mobile.png')});
  await page.keyboard.press('Shift+Tab');assert.equal(await page.evaluate(()=>document.activeElement?.dataset.profile),'yana');await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-label')),'Chiudi versioni personalizzate');
  await page.keyboard.press('Escape');await absent();await taps(7);await page.locator('#profile-menu').waitFor({state:'visible'});await page.waitForTimeout(700);await page.getByRole('button',{name:'Chiudi versioni personalizzate'}).click();await absent();
  await taps(7);await page.locator('#profile-menu').waitFor({state:'visible'});await page.waitForTimeout(700);await page.locator('#profile-menu a[data-profile="yana"]').click();await page.waitForURL(/per=yana/,{timeout:120000});await page.waitForLoadState('networkidle');
  const selected=await page.evaluate(async()=>{const p=await import('/js/personal.js');return{key:p.PKEY,name:p.P.name,f:p.P.f};});assert.deepEqual(selected,{key:'yana',name:'Yana',f:true});console.log('PASS mobile seven real taps, reset/exclusions, names, focus, close and direct Yana navigation');
  await page.goto(base+'?per=mati&g=m&nasc=1-1-90&frase=TEST&citta=Roma&perf=1',{waitUntil:'networkidle',timeout:120000});await taps(7);await page.locator('#profile-menu').waitFor({state:'visible'});
  const diagnostic=await page.locator('#profile-menu a').evaluateAll(nodes=>nodes.map(a=>a.href));for(const href of diagnostic){const url=new URL(href);assert.equal(url.searchParams.get('perf'),'1');assert.equal([...url.searchParams].length,2,'other profile details never leak into a preset');}
  await page.keyboard.press('Escape');await absent();
  await page.goto(base+'?chiedi=1&reset=1',{waitUntil:'networkidle',timeout:120000});assert.equal(await page.locator('#intro').evaluate(el=>el.classList.contains('asking')),true);await taps(7);await page.locator('#profile-menu').waitFor({state:'visible'});assert.equal(await page.locator('#profile-menu a').count(),9);await page.keyboard.press('Escape');
  // Small screen scrolling and desktop mouse use the same seven-click entry.
  await page.setViewportSize({width:320,height:568});await taps(7);await page.locator('#profile-menu').waitFor({state:'visible'});await page.locator('#profile-menu a[data-profile="yana"]').scrollIntoViewIfNeeded();const small=await page.locator('#profile-menu').evaluate(el=>({right:el.getBoundingClientRect().right,height:el.getBoundingClientRect().height,scroll:el.scrollTop}));assert.ok(small.right<=320&&small.height<=568*.8+2);assert.ok(small.scroll>0);await page.keyboard.press('Escape');
  await page.setViewportSize({width:1280,height:900});await taps(7);await page.locator('#profile-menu').waitFor({state:'visible'});await page.keyboard.press('Escape');await absent();console.log('PASS clean perf URLs, name form, 320 px scrolling, desktop mouse and style cleanup');
  // A delayed import cannot appear over a game the player has already started.
  await page.goto(base+'?base=1&debug=1',{waitUntil:'networkidle',timeout:120000});await page.evaluate(()=>__g.hold=true);let release,arrived;const pending=new Promise(resolve=>arrived=resolve);await page.route('**/js/ui/profile-menu.js',async route=>{arrived();await new Promise(resolve=>release=resolve);await route.continue();});
  await taps(7);await pending;await page.locator('#enter').click({timeout:120000});release();await page.waitForFunction(()=>__g.story?.current()==='tunnel'&&document.getElementById('intro').classList.contains('hidden'),null,{timeout:180000});await page.waitForTimeout(200);await absent();await page.unroute('**/js/ui/profile-menu.js');
  await page.evaluate(()=>{const intro=document.getElementById('intro');for(let i=0;i<7;i++)intro.click();});await absent();assert.equal(await page.evaluate(()=>__g.player.frozen),false);assert.equal(await page.locator('#profile-menu-style').count(),0);console.log('PASS late import cancellation and complete inactivity during play');
  assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);await context.close();
  // First opening while offline: the dynamic module must come from the PWA,
  // not from an earlier visit to the hidden menu in this fresh context.
  const offlineContext=await browser.newContext({viewport:{width:360,height:804},isMobile:true,hasTouch:true}),offlinePage=await offlineContext.newPage(),offlineErrors=[];
  await offlineContext.addInitScript(()=>localStorage.setItem('ng_quality','low'));offlinePage.on('pageerror',e=>offlineErrors.push(e.message));
  await offlinePage.goto(base+'?base=1',{waitUntil:'networkidle',timeout:120000});
  let cache;
  for(let attempt=0;attempt<3;attempt++){
    try{cache=await offlinePage.evaluate(async()=>{
      await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
      const sw=await(await fetch('sw.js')).text(),version=sw.match(/const SHELL_VERSION = '([^']+)'/)[1],shell=await caches.open('ng-shell-'+version);
      return{version,cached:!!await shell.match('./js/ui/profile-menu.js')};
    });break;}catch(e){if(attempt===2||!/context was destroyed|navigation|interrupted/.test(e.message))throw e;await offlinePage.waitForLoadState('networkidle');}
  }assert.equal(cache.cached,true);
  await offlineContext.setOffline(true);await offlinePage.locator('#intro h1').click({clickCount:7,delay:35});await offlinePage.locator('#profile-menu').waitFor({state:'visible',timeout:30000});assert.equal(await offlinePage.locator('#profile-menu a').count(),9);await offlinePage.keyboard.press('Escape');assert.equal(await offlinePage.locator('#profile-menu').count(),0);assert.deepEqual(offlineErrors,[]);await offlineContext.close();console.log('PASS first-use menu offline from the current PWA cache');
  const result={result:'PASS',profiles,mobile,small,selected,diagnostic,cache,errors,bad,offlineErrors,scope:'UI/functionality in software Chromium; no Android FPS measurement.'};fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

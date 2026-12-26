// HPM_BASE_URL=http://127.0.0.1:8242/ node tools/check_horror_perf_offline.cjs
// Real service worker, precache and offline reload. No Android FPS claims.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
let chromium;try{({chromium}=require('playwright'));}catch{({chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}
const base=process.env.HPM_BASE_URL||'http://127.0.0.1:8242/',out=process.env.HPM_OFFLINE_OUT||'/tmp/horror-performance-offline.json';
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const context=await browser.newContext({viewport:{width:360,height:800},hasTouch:true,isMobile:true,reducedMotion:'reduce'}),page=await context.newPage(),errors=[];
  await context.addInitScript(()=>localStorage.setItem('ng_quality','mid'));page.on('pageerror',e=>errors.push(e.message));
  const profile=process.env.HPM_OFFLINE_PROFILE||'yana',personal='&per='+encodeURIComponent(profile);
  const url=base+'?debug=1'+personal+'&start=obitorio&perf=1';
  async function play(){for(let attempt=0;attempt<3;attempt++){try{
   await page.waitForFunction(()=>window.__g&&window.__horrorPerf,null,{timeout:180000});await page.evaluate(()=>__g.hold=true);await page.locator('#enter').click({timeout:180000});await page.waitForFunction(()=>__g.story?.current()==='morgue'&&!__g.story.busy()&&__g.morgue.seep?.stats.loaded,null,{timeout:180000});return;
  }catch(e){if(attempt===2||!/context was destroyed|navigation|interrupted/.test(e.message))throw e;await page.waitForLoadState('networkidle');}}}
  await page.goto(url,{waitUntil:'networkidle',timeout:120000});await play();
  const cache=await page.evaluate(async()=>{
   const r=await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
   r.active.postMessage('WARM');const sw=await(await fetch('sw.js')).text();window.__offlineAssets=new Function('return '+sw.match(/const ASSET_FILES = (\[.*?\]);/)[1])();
   const names=await caches.keys(),shell=await caches.open(names.find(n=>n.startsWith('ng-shell-'))),modules=['catalog','core','instruments','monitor','ui'];
   return{names,expectedShell:'ng-shell-'+sw.match(/const SHELL_VERSION = '([^']+)'/)[1],modules:await Promise.all(modules.map(async f=>({id:f,cached:!!await shell.match('./js/perf/'+f+'.js')}))),skyModules:await Promise.all(['cosmic-sky-plates','cosmic-sky-image'].map(async f=>({id:f,cached:!!await shell.match('./js/world/'+f+'.js')}))),assets:__offlineAssets.length};
  });assert.ok(cache.names.includes(cache.expectedShell),'the cached shell matches the deployed source version');assert.ok(cache.modules.every(m=>m.cached));assert.ok(cache.skyModules.every(m=>m.cached),'the new 2.5D sky is cached with the shell');
  const directionCache=await page.evaluate(async()=>{const names=await caches.keys(),cache=await caches.open(names.find(n=>n.startsWith('ng-shell-')));return Promise.all(['gaze-director','narrative-dialogue'].map(async name=>({name,cached:!!await cache.match('./js/'+name+'.js')})));});assert.ok(directionCache.every(m=>m.cached),'direction and dialogue modules are available offline');
  const chapelCache=await page.evaluate(async()=>{const names=await caches.keys(),cache=await caches.open(names.find(n=>n.startsWith('ng-shell-')));return Promise.all(['events/chapel','world/impossible-chapel','world/chapel-art'].map(async name=>({name,cached:!!await cache.match('./js/'+name+'.js')})));});assert.ok(chapelCache.every(m=>m.cached),'chapel controller, geometry and artwork catalog are cached');
  // This Playwright runtime treats the async predicate's Promise as truthy,
  // even when it resolves false. Await the boolean explicitly before going offline.
  const warmDeadline=Date.now()+180000;let allAssetsCached=false;
  while(Date.now()<warmDeadline){
   allAssetsCached=await page.evaluate(async()=>{const names=await caches.keys(),cache=await caches.open(names.find(n=>n.startsWith('ng-assets-')));for(const file of __offlineAssets)if(!await cache.match(file))return false;return true;});
   if(allAssetsCached)break;await page.waitForTimeout(250);
  }
  assert.equal(allAssetsCached,true,'every listed asset must be cached before disconnecting the network');
  const bakedCache=await page.evaluate(async()=>{const sw=await(await fetch('sw.js')).text(),version=sw.match(/const ASSET_VERSION = '([^']+)'/)[1],cache=await caches.open('ng-assets-'+version),files=__offlineAssets.filter(f=>/(eye|space)-baked\//.test(f));return{count:files.length,cached:(await Promise.all(files.map(f=>cache.match(f)))).every(Boolean)};});assert.deepEqual(bakedCache,{count:23,cached:true},'all static space/eye maps are precached');
  await context.setOffline(true);await page.reload({waitUntil:'networkidle',timeout:120000});await play();await page.waitForTimeout(600);
  const smokeFlow=await page.evaluate(async()=>{const names=await caches.keys(),cache=await caches.open(names.find(n=>n.startsWith('ng-shell-')));return{cached:!!await cache.match('./js/events/drain-presence-laya.js'),variant:__g.drainPresence.variant};});
  assert.equal(smokeFlow.cached,true);assert.equal(smokeFlow.variant,'laya-flow-1','all profiles import the approved cached smoke module with the network offline');
  const diagnostic=await page.evaluate(()=>{const report=__horrorPerf.report(),land=__g.sideFold.landscape,atlas=land.group.getObjectByName('cosmo-cielo-portale').material.uniforms.uTex.value.image;return{schema:report.schema,monitorVersion:report.monitorVersion,frames:report.gameplay.frames+report.transitions.frames,reducedMotion:report.device.reducedMotion,room:__g.story.current(),overlay:!!document.getElementById('horror-performance-monitor'),skyReady:land.status.prepared,skyAtlas:[atlas.width,atlas.height]};});
  assert.equal(diagnostic.schema,1);assert.equal(diagnostic.monitorVersion,'1.1.0');assert.ok(diagnostic.frames>0);assert.equal(diagnostic.reducedMotion,true);assert.equal(diagnostic.room,'morgue');assert.equal(diagnostic.overlay,true);assert.equal(diagnostic.skyReady,true);assert.deepEqual(diagnostic.skyAtlas,[1536,640]);
  const offlineBakes=await page.evaluate(()=>{const found=new Set();__g.space.scene.traverse(o=>{for(const m of [].concat(o.material||[])){for(const value of [...Object.values(m),...Object.values(m.uniforms||{}).map(u=>u.value)])if(value?.isDataTexture&&value.image?.data)found.add(value);}});return found.size;});assert.equal(offlineBakes,20,'offline launch uses decoded cached maps, not the procedural fallback');
  // Cached source is inert when perf=1 is absent, including an offline launch.
  await page.goto(base+'?debug=1'+personal+'&start=obitorio',{waitUntil:'networkidle',timeout:120000});await page.waitForFunction(()=>window.__g,null,{timeout:180000});assert.equal(await page.evaluate(()=>window.__horrorPerf===undefined&&!document.getElementById('horror-performance-monitor')),true);
  await page.locator('#perf-toggle').click();await play();assert.equal(await page.locator('#perf-toggle').getAttribute('aria-pressed'),'true');assert.deepEqual(errors,[]);
  await page.goto(base+'?debug=1'+personal+'&start=torre&perf=1',{waitUntil:'networkidle',timeout:120000});await page.waitForFunction(()=>window.__g&&window.__horrorPerf,null,{timeout:180000});await page.evaluate(()=>__g.hold=true);await page.locator('#enter').click({timeout:180000});await page.waitForFunction(()=>__g.story?.current()==='tower'&&!__g.story.busy(),null,{timeout:180000});
  const directTower=await page.evaluate(()=>({room:__g.story.current(),checkpoint:JSON.parse(localStorage.getItem('ng_ckpt')).room,agneseReady:__g.combat.mon.children.length>0,agneseVisible:__g.combat.mon.visible,combatActive:__g.combat.active}));assert.equal(directTower.room,'tower');assert.equal(directTower.checkpoint,'tower');assert.equal(directTower.agneseReady,true);assert.equal(directTower.agneseVisible,false);assert.equal(directTower.combatActive,false);assert.deepEqual(errors,[]);
  const checkpointBeforeChapel=await page.evaluate(()=>localStorage.getItem('ng_ckpt'));
  await page.goto(base+'?debug=1'+personal+'&start=cappella',{waitUntil:'networkidle',timeout:120000});await page.waitForFunction(()=>window.__g,null,{timeout:180000});await page.evaluate(()=>__g.hold=true);await page.locator('#enter').click({timeout:180000});await page.waitForFunction(()=>__g.story?.current()==='chapel'&&!__g.story.busy(),null,{timeout:180000});await page.evaluate(()=>__g.sim(1.4,1/60));
  const offlineChapel=await page.evaluate(async()=>({profile:(await import('/js/personal.js')).PKEY,state:__g.chapel.state,visible:__g.chapel.group.visible,wardVisible:__g.ward.group.visible,checkpoint:JSON.parse(localStorage.getItem('ng_ckpt')).room,art:__g.chapel.artStatus,surfaces:__g.chapel.surfaceStatus,monument:{sun:__g.chapel.monument.sun.status,statue:__g.chapel.monument.statue.status,roses:__g.chapel.monument.roses.status,reliefs:__g.chapel.monument.reliefs.map(r=>r.status)}}));
  if(offlineChapel.art.loaded!==9){
   const evidence=await page.evaluate(async()=>{const names=await caches.keys(),cache=await caches.open(names.find(n=>n.startsWith('ng-assets-')));return Promise.all(['relief','altar','niche','sigil','fresco-procession','fresco-saint','fresco-cosmic','wailing-relief','gothic-door','ashlar-stone','aged-floor','wear-mask'].map(async name=>{const r=await cache.match('./assets/tex/chapel/'+name+'.webp');return{name,status:r?.status,mime:r?.headers.get('Content-Type'),bytes:r?(await r.arrayBuffer()).byteLength:null};}));});
   fs.writeFileSync(out+'.failure.json',JSON.stringify({offlineChapel,evidence,errors},null,2));
  }
  assert.equal(offlineChapel.profile,profile.toLowerCase());assert.equal(offlineChapel.state,'inside');assert.equal(offlineChapel.visible,true);assert.equal(offlineChapel.wardVisible,false);assert.equal(offlineChapel.checkpoint,JSON.parse(checkpointBeforeChapel).room);assert.equal(offlineChapel.art.loaded,9);assert.equal(offlineChapel.surfaces.loaded,3);assert.deepEqual(offlineChapel.surfaces.errors,[]);assert.deepEqual(offlineChapel.art.missing,[]);assert.deepEqual(offlineChapel.art.errors,[]);assert.deepEqual(errors,[]);
  assert.equal(offlineChapel.monument.sun.loaded,true);assert.equal(offlineChapel.monument.sun.error,false);
  // The sigil's destination is already prepared and cached, including a direct
  // offline chapter launch. No second loading phase is permitted at the rite.
  const passageModuleCached=await page.evaluate(async()=>{for(const n of await caches.keys())if(n.startsWith('ng-shell-')){const c=await caches.open(n);if(await c.match('./js/events/chapel-ascent.js'))return true;}return false;});assert.equal(passageModuleCached,true);
  await page.evaluate(()=>{const g=__g;g.player.pos.set(0,1.62,-839);g.player.yaw=0;g.player.pitch=0;g.sim(.1,1/60);});assert.equal(await page.locator('#act').textContent(),'ASCENDI');await page.locator('#act').click();
  const offlinePassage=await page.evaluate(()=>{const g=__g;g.sim(8,1/60);const a=g.chapel.ascent;return{phase:a.state.phase,visible:a.realm.visible,chapel:g.chapel.group.visible,ended:g.dawn.ended,moduleCached:true};});assert.equal(offlinePassage.phase,'realm');assert.equal(offlinePassage.visible,true);assert.equal(offlinePassage.chapel,false);assert.equal(offlinePassage.ended,false);
  await page.evaluate(()=>__g.sim(10,1/60));assert.equal(await page.evaluate(()=>__g.dawn.ended),true);

  assert.equal(offlineChapel.monument.statue.loaded,true);assert.equal(offlineChapel.monument.roses.loaded,true);assert.ok(offlineChapel.monument.reliefs.every(r=>r.loaded));
  await page.goto(base+'?debug=1&base=1&start=cantina',{waitUntil:'networkidle',timeout:120000});await page.waitForFunction(()=>window.__g,null,{timeout:180000});await page.evaluate(()=>__g.hold=true);await page.locator('#enter').click({timeout:180000});await page.waitForFunction(()=>__g.story?.current()==='cellar'&&!__g.story.busy()&&__g.cellar.sealedRelief?.status.loaded,null,{timeout:180000});const offlineCellar=await page.evaluate(()=>({relief:__g.cellar.sealedRelief.status,room:__g.story.current()}));assert.deepEqual(errors,[]);
  const result={result:'PASS',offline:true,offlineCellar,profile,smokeFlow,cache,chapelCache,offlineChapel,offlinePassage,bakedCache,offlineBakes,diagnostic,directTower,normalOfflineInactive:true,offlineMenuActivation:true,errors,environment:'Desktop Chromium + SwiftShader; PWA functionality, not Android performance'};fs.writeFileSync(out,JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

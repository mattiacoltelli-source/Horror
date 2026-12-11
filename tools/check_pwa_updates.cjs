// Real browser/SW upgrade lifecycle with the production worker and client code.
// Small shell fixture avoids WebGL: this tests updates, not rendering or FPS.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const {launch}=require('./visual-qa/browser.cjs'),root=path.resolve(__dirname,'..');
const legacy=file=>execFileSync('git',['show','ee4a40b:'+file],{cwd:root,encoding:'utf8'});
const oldSw=legacy('sw.js'),oldPwa=legacy('js/pwa.js');
(async()=>{
 let version=1,legacyClient=true,failShell=false,swRequests=0,recoveryRequests=0;
 const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://fixture'),file=url.pathname.replace(/^\/Horror\//,'');let body,type='text/plain';
  if(file==='sw.js'){
   swRequests++;type='text/javascript';body=legacyClient?oldSw:fs.readFileSync(path.join(root,'sw.js'),'utf8');
   body=body.replace(/const SHELL_VERSION = '[^']+';/,"const SHELL_VERSION = 'update-test-"+version+"';").replace(/const ASSET_VERSION = '[^']+';/,"const ASSET_VERSION = 'update-test-assets';").replace(/const SHELL_FILES = \[.*?\];/,"const SHELL_FILES = ['./','./index.html','./js/pwa.js','./release.txt'];").replace(/const ASSET_FILES = \[.*?\];/,'const ASSET_FILES = [];');
  }else if(file==='js/pwa.js'){type='text/javascript';body=legacyClient?oldPwa:fs.readFileSync(path.join(root,'js/pwa.js'),'utf8');}
  else if(file==='aggiorna.html'){recoveryRequests++;type='text/html';body=fs.readFileSync(path.join(root,'aggiorna.html'),'utf8');}
  else if(file==='release.txt'){if(failShell){res.writeHead(503,{'Cache-Control':'no-store'}).end('planned failure');return;}body=String(version);}
  else if(file===''||file==='index.html'){type='text/html';body='<!doctype html><meta name="viewport" content="width=device-width"><style>.hidden{display:none}</style><section id="intro">Menu</section><section id="pause" class="hidden"></section><section id="end" class="hidden"></section><div id="upd" class="hidden"><button id="updgo">AGGIORNA</button></div><script>window.fixture='+version+'</script><script type="module" src="js/pwa.js"></script>';}
  else{res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'max-age=600'}).end(body);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port+'/Horror/',browser=await launch(),errors=[];
 const results={};try{
  const context=await browser.newContext({viewport:{width:360,height:800},isMobile:true,hasTouch:true}),page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  const query='?per=laya&start=obitorio&perf=1',game=base+query,stored={ng_ckpt:JSON.stringify({room:'ward',turned:true}),ng_myself:'Laya',ng_quality:'low'};
  await page.goto(game,{waitUntil:'networkidle'});await page.waitForFunction(()=>navigator.serviceWorker.controller&&window.fixture===1);await page.waitForLoadState('networkidle');
  await page.evaluate(stored=>{for(const[k,v]of Object.entries(stored))localStorage.setItem(k,v);},stored);
  legacyClient=false;version=2;
  assert.equal(await page.evaluate(()=>fetch('release.txt').then(r=>r.text())),'1','old SW really serves its previous shell');
  await page.goto(base+'aggiorna.html'+query,{waitUntil:'domcontentloaded'});await page.waitForURL(game,{timeout:120000});await page.waitForFunction(()=>window.fixture===2);
  const saved=()=>page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),Object.keys(stored));
  assert.deepEqual(await saved(),stored);assert.equal(new URL(page.url()).search,query);assert.ok(recoveryRequests>0);
  assert.ok((await page.evaluate(()=>caches.keys())).includes('ng-shell-update-test-2'));
  results.legacyRecovery={from:'ee4a40b',to:2,queryPreserved:true,localStoragePreserved:true};console.log('PASS old cached client -> recovery link -> new shell, data and personalized URL preserved');
  await page.waitForLoadState('networkidle');await page.waitForTimeout(300);
  // The actual check callbacks must defer network checks while playing.
  await page.evaluate(()=>document.getElementById('intro').classList.add('hidden'));version=3;const previousRequests=swRequests;
  await page.evaluate(()=>{dispatchEvent(new Event('online'));dispatchEvent(new Event('focus'));});await page.waitForTimeout(350);assert.equal(swRequests,previousRequests);
  await page.evaluate(()=>{document.getElementById('intro').classList.remove('hidden');dispatchEvent(new Event('online'));});
  await page.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting);await page.locator('#upd:not(.hidden)').waitFor();
  assert.equal(await page.evaluate(()=>window.fixture),2,'waiting update must not reload gameplay');
  await page.locator('#updgo').click();await page.waitForFunction(()=>window.fixture===3);await page.waitForLoadState('networkidle');assert.deepEqual(await saved(),stored);assert.equal(page.url(),game);
  results.idleCheck={onlinePrompt:true,activePlayCheckDeferred:true,manualActivation:true};console.log('PASS prompt online check, no automatic active-play update, existing update button');
  // A partial new shell must not replace the complete current shell.
  await page.waitForTimeout(300);version=4;failShell=true;
  await page.evaluate(async()=>{window.installFailed=false;const reg=await navigator.serviceWorker.getRegistration();reg.addEventListener('updatefound',()=>{const w=reg.installing;w.addEventListener('statechange',()=>{if(w.state==='redundant')window.installFailed=true;});},{once:true});await reg.update();});
  await page.waitForFunction(()=>window.installFailed);assert.equal(await page.evaluate(()=>fetch('release.txt').then(r=>r.text())),'3');assert.equal(await page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting),false);
  failShell=false;await page.goto(base+'aggiorna.html'+query,{waitUntil:'domcontentloaded'});await page.waitForURL(game,{timeout:120000});await page.waitForFunction(()=>window.fixture===4);assert.deepEqual(await saved(),stored);
  results.failedInstall={previousShellRetained:true,recoveryRetry:true};console.log('PASS required-file failure retains old active shell; retry recovers');
  await context.setOffline(true);await page.reload({waitUntil:'networkidle'});assert.equal(await page.evaluate(()=>window.fixture),4);assert.deepEqual(await saved(),stored);await context.setOffline(false);results.offlineReload=true;await context.close();
  // Unlike the historical client, a first install must claim without a reload.
  const fresh=await browser.newContext({viewport:{width:360,height:800},isMobile:true,hasTouch:true}),first=await fresh.newPage();let navigations=0;first.on('framenavigated',frame=>{if(frame===first.mainFrame())navigations++;});first.on('pageerror',e=>errors.push(e.message));
  await first.goto(base+'?base=1',{waitUntil:'networkidle'});await first.waitForFunction(()=>navigator.serviceWorker.controller);await first.waitForTimeout(300);assert.equal(navigations,1);
  assert.equal(await first.evaluate(async()=>(await navigator.serviceWorker.getRegistration()).updateViaCache),'none');results.firstInstall={navigations,updateViaCache:'none'};await fresh.close();
  const offlineUI=await browser.newContext({viewport:{width:320,height:568},isMobile:true,hasTouch:true}),support=await offlineUI.newPage();
  await offlineUI.addInitScript(()=>Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false}));
  await support.goto(base+'aggiorna.html'+query,{waitUntil:'networkidle'});assert.match(await support.locator('#status').textContent(),/Sei offline/);assert.equal(await support.locator('#retry').isEnabled(),true);assert.equal(await support.locator('#open').getAttribute('href'),game);
  assert.equal(await support.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await support.screenshot({path:'/tmp/horror-pwa-updater-offline.png'});results.offlineRecoveryUI={retryAvailable:true,existingGameLink:true,width:320};await offlineUI.close();
  assert.deepEqual(errors,[]);results.errors=errors;results.result='PASS';results.environment='Real Chromium service workers; minimal shell fixture, not a graphics/device test.';
  fs.writeFileSync('/tmp/horror-pwa-updates.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});

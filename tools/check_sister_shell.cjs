// Fast final-shell check complementary to the full offline gameplay suite.
// Installs the real SW without starting a second WebGL game; no mock SW/cache.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {serve,launch}=require('./visual-qa/browser.cjs');
(async()=>{
 const root=path.resolve(__dirname,'..'),source=fs.readFileSync(path.join(root,'sw.js'),'utf8'),version=source.match(/const SHELL_VERSION = '([^']+)'/)[1];
 const server=await serve(root),browser=await launch();
 try{
  const context=await browser.newContext(),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/__sister-shell-check.html*',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"./vendor/three/three.module.min.js"}}</script><title>Local shell test</title>'}));
  await page.goto(server.base+'__sister-shell-check.html?per=laya');
  await page.evaluate(async()=>{await navigator.serviceWorker.register('./sw.js');await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise(r=>navigator.serviceWorker.addEventListener('controllerchange',r,{once:true}));});
  const cached=await page.evaluate(async version=>{const cache=await caches.open('ng-shell-'+version),files=['js/events/sister-presence.js','js/events/sorella.js','js/narrative-dialogue.js'];return Object.fromEntries(await Promise.all(files.map(async file=>[file,await(await cache.match('./'+file)).text()])));},version);
  for(const[file,text]of Object.entries(cached))assert.equal(text,fs.readFileSync(path.join(root,file),'utf8'),'cached bytes '+file);
  await context.setOffline(true);
  const modules=await page.evaluate(async()=>{const sister=await import('./js/events/sorella.js'),presence=await import('./js/events/sister-presence.js');return{controller:typeof sister.createSorella,refinement:typeof presence.createSisterPresence};});
  assert.deepEqual(modules,{controller:'function',refinement:'function'});assert.deepEqual(errors,[]);
  console.log(JSON.stringify({result:'PASS',shell:version,offlineModuleGraph:true,cachedFiles:Object.keys(cached),byteIdentical:true,errors}));
 }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

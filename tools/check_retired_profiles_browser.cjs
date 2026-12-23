// Real intro scripts and picker. WebGL main is omitted: no 3D code changed.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {serve,launch}=require('./visual-qa/browser.cjs');
(async()=>{
 const root=path.resolve(__dirname,'..'),out='/workspace/artifacts/horror-retired-profiles';fs.mkdirSync(out,{recursive:true});
 const server=await serve(root),browser=await launch(),result={result:'PASS',errors:[],links:[]};
 try{
  const c=await browser.newContext({viewport:{width:360,height:804},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await c.route('**/js/main.js',r=>r.fulfill({contentType:'text/javascript',body:''}));
  const p=await c.newPage();p.on('pageerror',e=>result.errors.push(e.message));
  const personal=()=>p.evaluate(async()=>{const m=await import('/js/personal.js');return{key:m.PKEY,name:m.P?.name||'',photo:m.PHOTO,altar:m.ALTAR_PHOTO,city:m.CITY,birthday:m.BDAY,versions:m.personalVersions().map(p=>p.name)};});
  for(const name of ['Steve','tommy','Laya','Laia',' STEVE ',' LAIA ']){
   await p.goto(server.base+'?per='+encodeURIComponent(name)+'&g=m&nasc=1-1-90&frase=OLD&citta=Roma&da=chiedi&perf=1&start=obitorio',{waitUntil:'networkidle'});
   const url=new URL(p.url());assert.equal(url.searchParams.get('base'),'1');assert.equal(url.searchParams.has('per'),false);assert.equal(url.searchParams.has('frase'),false);assert.equal(url.searchParams.get('perf'),'1');assert.equal(url.searchParams.get('start'),'obitorio');
   const profile=await personal();assert.equal(profile.key,'');assert.equal(profile.name,'');assert.equal(profile.photo,'');assert.equal(profile.altar,null);assert.equal(profile.birthday,'');assert.equal(profile.city,'');
   assert.equal(await p.locator('#intro').evaluate(o=>o.classList.contains('asking')),false);result.links.push(name);
  }
  await p.evaluate(()=>{localStorage.setItem('ng_name',JSON.stringify({n:'Steve',g:'m',d:'1-1-90',f:'OLD'}));localStorage.setItem('ng_ckpt','checkpoint');});
  await p.goto(server.base,{waitUntil:'networkidle'});assert.equal(await p.evaluate(()=>localStorage.getItem('ng_name')),null);assert.equal(await p.evaluate(()=>localStorage.getItem('ng_ckpt')),'checkpoint');assert.equal(await p.locator('#intro').evaluate(o=>o.classList.contains('asking')),true);
  await p.goto(server.base+'?base=1',{waitUntil:'networkidle'});
  await p.locator('#intro h1').click({clickCount:7,delay:35});await p.locator('#profile-menu').waitFor({state:'visible'});
  const names=await p.locator('#profile-menu a').allTextContents();assert.deepEqual(names,['Alice','Elisa','Gabriele','Matilde','Pelli','Rebecca','Yana']);result.profiles=names;await p.screenshot({path:path.join(out,'remaining-profiles.jpg'),type:'jpeg',quality:85});
  await p.keyboard.press('Escape');
  for(const [key,name]of [['elisa','Elisa'],['yana','Yana'],['alice','Alice'],['rebecca','Rebecca'],['gabriele','Gabriele'],['matilde','Matilde'],['mati','Matilde'],['pelli','Pelli'],['Marco','Marco']]){
   await p.goto(server.base+'?per='+key,{waitUntil:'networkidle'});assert.equal((await personal()).name,name);
  }
  assert.deepEqual(result.errors,[]);result.scope='Intro URL/storage migration, seven real picker entries, retained preset/alias and generic names; no rendering changes.';
  fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));await c.close();
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

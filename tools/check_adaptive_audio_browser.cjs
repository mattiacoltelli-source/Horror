// Audio adattivo con AudioContext reale: il grafo si costruisce, le chiamate non lanciano errori, i colpi alzano la tensione e poi decadono.
const path=require('node:path'),assert=require('node:assert/strict');
const {serve,launch}=require('./visual-qa/browser.cjs');
(async()=>{
 const server=await serve(path.resolve(__dirname,'..')),browser=await launch(),errors=[];
 try{
  const context=await browser.newContext({viewport:{width:360,height:804},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await context.addInitScript(()=>localStorage.setItem('ng_quality','low'));
  for(const q of ['','&adattivo=0']){
   const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
   await p.goto(server.base+'?base=1&debug=1&start=cantina'+q,{waitUntil:'load'});
   await p.waitForFunction(()=>window.__g,null,{timeout:120000});await p.locator('#enter').click({timeout:300000});
   await p.waitForFunction(()=>__g.audio.ready&&__g.story.current()==='cellar'&&!__g.story.busy(),null,{timeout:240000});
   const r=await p.evaluate(async()=>{const a=__g.audio,V=__g.THREE.Vector3,out={};
    out.before=a.shockLevel;a.glassHit(new V(0,1.5,-210),1);out.after=a.shockLevel;
    for(const room of['tunnel','cellar','ward','morgue','warehouse','tower','chapel','base'])a.setRoom(room);
    a.setTension(.9);a.softBeat(.4);a.setTension(0);
    await new Promise(r=>setTimeout(r,1500));out.later=a.shockLevel;return out;});
   assert.ok(r.before<.01,'nessun colpo all\'inizio');assert.ok(r.after>.4,'glassHit alza lo shock');assert.ok(r.later<r.after,'lo shock decade');
   console.log('OK',q||'adattivo',JSON.stringify(r));await p.close();
  }
  assert.deepEqual(errors,[],'console pulita');
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exit(1);});

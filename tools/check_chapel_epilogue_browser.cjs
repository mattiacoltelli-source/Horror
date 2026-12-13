// Real tower combat -> Agnese attack -> final chapel. Mobile emulation only.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {serve,launch}=require('./visual-qa/browser.cjs');
(async()=>{
 const server=await serve(path.resolve(__dirname,'..')),browser=await launch(),errors=[],results=[];
 const out=process.env.CHAPEL_EPILOGUE_OUT||'/tmp/horror-chapel-epilogue';fs.mkdirSync(out,{recursive:true});
 try{
  const context=await browser.newContext({viewport:{width:360,height:804},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await context.addInitScript(()=>localStorage.setItem('ng_quality','low'));
  const page=await context.newPage(),requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname);});page.on('request',r=>{if(r.url().includes('/assets/')&&r.url().includes('/chapel/'))requests.push(r.url());});
  for(const [id,query,prefix]of[['pistol','', 'non ti sei girat'],['unarmed','&nogun=1&turned=1','ti sei girat'],['axe','&weapon=axe','non ti sei girat']]){
   await page.goto(server.base+'?base=1&debug=1&start=torre'+query,{waitUntil:'networkidle',timeout:180000});await page.waitForFunction(()=>window.__g,null,{timeout:180000});await page.locator('#enter').click({timeout:300000});
   await page.waitForFunction(()=>__g.story.current()==='tower'&&!__g.story.busy(),null,{timeout:180000});
   const prepared=await page.evaluate(()=>({ready:__g.chapel.prepared,kind:__g.dawn.kind,checkpoint:localStorage.getItem('ng_ckpt')}));assert.equal(prepared.ready,true);assert.equal(prepared.kind,'chapel');
   requests.length=0;await page.evaluate(()=>{const g=__g;g.player.pos.set(0,1.62,-316.5);g.player.yaw=0;g.player.pitch=0;g.sim(.1,1/60);});await page.locator('#act').click();
   await page.waitForFunction(()=>__g.combat.active,null,{timeout:30000});
   const death=await page.evaluate(()=>{const g=__g;for(let i=0;i<3600&&!g.chapel.occupied;i++)g.sim(1/60,1/60);return{scareDone:g.scare.done,scareFired:g.scare.fired,occupied:g.chapel.occupied,epilogue:g.dawn.active,text:g.dawn.text};});
   assert.equal(death.scareDone,true);assert.equal(death.scareFired,true);assert.equal(death.occupied,true);assert.equal(death.epilogue,true);assert.ok(death.text.startsWith(prefix));await page.waitForFunction(()=>__g.chapel.state==='inside',null,{timeout:30000});
   const state=await page.evaluate(()=>{const g=__g;g.sim(1,1/60);return{room:g.story.current(),finale:g.chapel.finale,frozen:g.player.frozen,speed:g.player.speedMul,look:g.player.lookMul,combat:g.combat.active,armed:g.combat.armed,tower:!!g.tower?.group.visible,ward:!!g.ward?.group.visible,torch:g.lights.torch.intensity,checkpoint:localStorage.getItem('ng_ckpt'),indicator:document.getElementById('sig').style.opacity,fireHidden:document.getElementById('fire').classList.contains('hidden')};});
   assert.equal(state.room,'chapel');assert.equal(state.finale,true);assert.equal(state.frozen,false);assert.equal(state.speed,1);assert.equal(state.look,1);assert.equal(state.combat,false);assert.equal(state.armed,false);assert.equal(state.tower,false);assert.equal(state.ward,false);assert.ok(state.torch<.01);assert.equal(state.checkpoint,prepared.checkpoint);assert.equal(Number(state.indicator),0);assert.equal(state.fireHidden,true);assert.deepEqual(requests,[],'no chapel downloads when death occurs');
   if(id==='pistol'){
    for(const [name,p,yaw,pitch]of[['arrival',[.1,1.62,-803],0,.25],['nave',[0,1.62,-831],0,.5],['relief',[12.5,1.62,-831],0,.15]]){
     await page.evaluate(({p,yaw,pitch})=>{const g=__g;g.player.pos.set(...p);g.player.yaw=yaw;g.player.pitch=pitch;g.sim(.05,1/60);},{p,yaw,pitch});await page.screenshot({path:path.join(out,name+'.png')});
    }
    // The mobile movement control remains usable after combat aim mode ends.
    const z=await page.evaluate(()=>{__g.player.pos.set(0,1.62,-821);return __g.player.pos.z;});await page.keyboard.down('KeyW');await page.waitForTimeout(500);await page.keyboard.up('KeyW');assert.ok(await page.evaluate(()=>__g.player.pos.z)<z-.1);
   }
   await page.evaluate(()=>{const g=__g;g.player.pos.set(0,1.62,-839);g.player.yaw=0;g.player.pitch=0;g.sim(120,1/60);});
   assert.equal(await page.evaluate(()=>__g.dawn.ended),false,'no timed or proximity ending');assert.equal(await page.locator('#act').textContent(),'ASCENDI');
   if(id==='pistol')await page.screenshot({path:path.join(out,'sigil-action.png')});
   if(id==='unarmed')await page.keyboard.press('KeyE');else await page.locator('#act').click();
   assert.equal(await page.evaluate(()=>__g.chapel.state),'ascending');await page.evaluate(()=>__g.sim(__g.chapel.ascent.liftDuration+__g.chapel.ascent.realmDuration+.3,1/60));
   await page.waitForFunction(()=>!document.getElementById('end').classList.contains('hidden'),null,{timeout:10000});assert.ok((await page.locator('#endtext').textContent()).startsWith(prefix));assert.equal(await page.evaluate(()=>__g.dawn.ended),true);
   console.error('PASS epilogue path',id);results.push({id,prepared,death,state,sigil:'manual ascent',chapelDownloadsOnDeath:requests.length});
  }
  // The ward no longer offers the chapel before the final encounter.
  await page.goto(server.base+'?base=1&debug=1&start=reparto',{waitUntil:'networkidle',timeout:180000});await page.waitForFunction(()=>window.__g,null,{timeout:180000});await page.locator('#enter').click({timeout:300000});await page.waitForFunction(()=>__g.story.current()==='ward'&&!__g.story.busy(),null,{timeout:180000});await page.evaluate(()=>{const g=__g;g.player.pos.set(-.6,1.62,-487.5);g.player.yaw=Math.PI/2;g.sim(.1,1/60);});assert.equal(await page.evaluate(()=>!!__g.chapel?.near),false);await page.keyboard.press('KeyE');assert.equal(await page.evaluate(()=>!!__g.chapel?.occupied),false);
  assert.deepEqual(errors,[]);const result={result:'PASS',results,wardDoorInactive:true,errors,environment:'Desktop Chromium SwiftShader, vertical mobile viewport; no physical Android FPS measurement'};fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));await context.close();
 }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

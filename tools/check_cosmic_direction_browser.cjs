// DIRECTION_BASE_URL=http://127.0.0.1:8250/ node tools/check_cosmic_direction_browser.cjs
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
let chromium;try{({chromium}=require('playwright'));}catch{({chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}
const base=process.env.DIRECTION_BASE_URL||'http://127.0.0.1:8250/',out=process.env.DIRECTION_EVIDENCE||'/tmp/horror-cosmic-direction';fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const context=await browser.newContext({viewport:{width:360,height:804},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await context.addInitScript(()=>{
   localStorage.setItem('ng_quality','mid');window.__speech=[];let speaking=false;
   Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:class{constructor(text){this.text=text;}}});
   Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{get speaking(){return speaking;},pending:false,getVoices:()=>[{lang:'it-IT',localService:true},{lang:'it-IT',localService:true}],speak(u){if(speaking)throw Error('overlapping speech');speaking=true;__speech.push({text:u.text,pitch:u.pitch});},cancel(){speaking=false;}}});
  });
  const page=await context.newPage(),errors=[],bad=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('response',r=>{if(r.status()>=400)bad.push([r.status(),r.url()]);});
  await page.goto(base+'?debug=1&per=matilde&fuga=0',{waitUntil:'networkidle',timeout:120000});await page.evaluate(()=>{
   __g.hold=true;window.__lines=[];const original=__g.say.dialogue;
   __g.say.dialogue=function(text,ms,onEnd){const token=original(text,ms,onEnd);if(token)__lines.push({text,room:__g.story.current(),fold:__g.sideFold.state,bend:__g.ward?.bend?.state,bridge:__g.wh?.bridge?.state});return token;};
  });
  await page.locator('#enter').click({timeout:120000});
  const ready=async room=>{await page.waitForFunction(room=>__g.story?.current()===room&&!__g.story.busy(),room,{timeout:300000});await page.waitForFunction(()=>getComputedStyle(document.getElementById('fade')).opacity==='0',null,{timeout:240000});};
  await ready('tunnel');await page.evaluate(()=>__g.sideFold.prepare(__g.renderer));
  const portal=await page.evaluate(async()=>{
   const g=__g,{SIDE_DOORS}=await import('/js/world/tunnel.js'),z=SIDE_DOORS[0].z;
   g.player.pos.set(2.2,1.62,z);g.player.yaw=-Math.PI/2;g.player.pitch=0;g.player.update(0,0);g.sim(.1,1/60);
   g.player.pos.x=5;g.player.yaw=Math.PI/2;g.player.pitch=-1;g.player.update(0,0);g.sim(.5,1/60);
   const waiting={state:g.sideFold.state,gate:g.sideFold.gazeGate.state,yaw:g.player.yaw};for(let i=0;i<60*90&&g.sideFold.state==='explore';i++)g.sim(1/60,1/60);   // finche' l'entita' non ha finito
   const collapsed={state:g.sideFold.state,gate:g.sideFold.gazeGate.state,yaw:g.player.yaw,lines:__lines.filter(l=>l.room==='tunnel')};
   for(let i=0;i<60*15&&g.sideFold.state!=='done';i++)g.sim(1/60,1/60);return{waiting,collapsed,returned:g.sideFold.state,speech:__speech.slice()};
  });assert.equal(portal.waiting.state,'explore');assert.equal(portal.waiting.gate,'waiting');assert.equal(portal.collapsed.state,'flicker');assert.equal(portal.collapsed.yaw,portal.waiting.yaw);assert.equal(portal.collapsed.lines.length,1);assert.equal(portal.collapsed.lines[0].fold,'explore');assert.equal(portal.returned,'done');console.log('PASS portal voice before collapse and unseen timeout; camera free');

  await page.evaluate(()=>__g.story.goto('ward',true));await ready('ward');await page.waitForFunction(()=>__g.ward.bend.prepared,null,{timeout:180000});
  const bend=await page.evaluate(()=>{
   const g=__g;g.story.silence();g.player.pos.set(0,1.62,-484);g.player.yaw=Math.PI;g.player.pitch=0;g.player.update(0,0);g.sim(.4,1/60);
   const waiting={state:g.ward.bend.state,gate:g.ward.gazeGate.state,yaw:g.player.yaw};g.sim(1.4,1/60);const fallback=g.ward.bend.state;
   g.player.yaw=0;g.player.update(0,0);g.sim(16,1/60);return{waiting,fallback,done:g.ward.bend.state,lines:__lines.filter(l=>l.room==='ward')};
  });assert.equal(bend.waiting.state,'idle');assert.equal(bend.waiting.gate,'waiting');assert.equal(bend.fallback,'run');assert.equal(bend.done,'done');assert.equal(bend.lines.length,2);console.log('PASS bend wait/fallback and both Agnese sentences');
  const fast=await page.evaluate(()=>{const g=__g;g.ward.enter();g.player.pos.set(0,1.62,-484);g.player.yaw=0;g.player.update(0,0);g.sim(.3,1/60);const seen=g.ward.bend.state;g.player.pos.z=-501;g.sim(.1,1/60);return{seen,room:g.story.current(),crossed:g.ward.crossed,frozen:g.player.frozen};});assert.equal(fast.seen,'run');assert.equal(fast.room,'morgue');assert.equal(fast.crossed,true);assert.equal(fast.frozen,false);
  await page.evaluate(()=>__g.story.goto('morgue',true));await ready('morgue');
  const morgue=await page.evaluate(()=>{const g=__g;g.player.pos.set(-2,1.62,-506.6);g.player.yaw=Math.PI/2;g.player.pitch=1.1;g.player.update(0,0);g.sim(1,1/60);const ceiling=g.morgue.seep.state;g.player.pitch=0;g.player.update(0,0);g.sim(.8,1/60);const seen=g.morgue.seep.state;g.sim(11,1/60);return{ceiling,seen,done:g.morgue.seep.state,fire:g.morgue.seep.fire.flames.material.uniforms.uLevel.value};});assert.equal(morgue.ceiling,'idle');assert.equal(morgue.seen,'flow');assert.equal(morgue.done,'done');assert.equal(morgue.fire,.7);console.log('PASS fast corridor exit, actual vertical FOV and original morgue/fire');

  await page.evaluate(()=>__g.story.goto('cellar',true));await ready('cellar');
  const mirror=await page.evaluate(()=>{const g=__g;g.player.pos.set(-1.3,1.62,-210);g.player.yaw=Math.PI/2;g.player.pitch=1.1;g.player.update(0,0);g.sim(2,1/60);const ceiling=g.cellar.started;g.player.pitch=0;g.player.update(0,0);g.sim(6,1/60);const hands=g.cellar.group.children.filter(o=>o.userData.blood&&Math.abs(o.position.x+3.968)<1e-5);return{ceiling,seen:g.cellar.started,hand:hands[0].material.opacity};});assert.equal(mirror.ceiling,false);assert.equal(mirror.seen,true);assert.ok(mirror.hand>.85);console.log('PASS mirror uses real framing; imprint remains stamped');
  const overhead=await page.evaluate(()=>{
   const g=__g,p=g.cellar.gazeProbe;p.test(.2);const times=[];
   for(let i=0;i<200;i++){const start=performance.now();p.test(.2);times.push(performance.now()-start);}times.sort((a,b)=>a-b);
   return{samples:times.length,meanMs:times.reduce((a,b)=>a+b,0)/times.length,p95Ms:times[189],maxMs:times.at(-1),stats:{...g.gaze.stats},environment:'Desktop Chromium CPU wall time for real cellar visibility; not Android overhead or FPS.'};
  });
  await page.evaluate(()=>__g.story.goto('warehouse',true));await ready('warehouse');await page.waitForFunction(()=>!__g.wh.bridge.preparing,null,{timeout:120000});
  const bridge=await page.evaluate(()=>{
   const g=__g;g.story.silence();g.player.pos.set(.3,1.62,-407);g.player.yaw=Math.PI;g.player.pitch=.8;g.player.update(0,0);g.sim(.4,1/60);const waiting={state:g.wh.bridge.state,gate:g.wh.bridge.gazeGate.state};g.sim(8,1/60);const open={state:g.wh.bridge.state,lines:__lines.filter(l=>l.room==='warehouse')};
   g.wh.bridge.reset();g.player.pos.z=-407;g.sim(.4,1/60);g.player.pos.z=-403;g.sim(.2,1/60);const backedOut=g.wh.bridge.gazeGate.state;
   g.player.pos.z=-417;g.sim(.1,1/60);return{waiting,open,backedOut,fast:{done:g.wh.bridge.done,owns:g.wh.bridge.ownsController},lines:__lines.filter(l=>l.room==='warehouse')};
  });assert.equal(bridge.waiting.state,'idle');assert.equal(bridge.waiting.gate,'waiting');assert.equal(bridge.open.state,'open');assert.equal(bridge.open.lines.length,1);assert.equal(bridge.backedOut,'idle');assert.equal(bridge.fast.done,true);assert.equal(bridge.fast.owns,false);console.log('PASS bridge wait/fallback, Agnese voice, backtrack cancellation and fast skip without softlock');
  await page.evaluate(()=>__g.story.goto('tower',true));await ready('tower');await page.evaluate(()=>__g.sim(25,1/60));
  const final=await page.evaluate(async()=>{
   const g=__g,{ENDINGS,agneseEnding}=await import('/js/narrative-copy.js'),e=document.getElementById('end'),text=document.getElementById('endtext'),layouts=[];
   e.classList.remove('hidden');for(const base of[ENDINGS.A,ENDINGS.B]){text.textContent=agneseEnding(base,{door:'breath',weapon:'axe',notes:1});const r=text.getBoundingClientRect(),button=document.getElementById('again').getBoundingClientRect();layouts.push({top:r.top,bottom:r.bottom,buttonBottom:button.bottom,height:innerHeight,text:text.textContent});}e.classList.add('hidden');
   return{lines:__lines.filter(l=>l.room==='tower'),layouts,speech:__speech};
  });assert.equal(final.lines.length,3);for(const l of final.layouts){assert.ok(l.top>=0&&l.bottom<=l.height&&l.buttonBottom<=l.height,'the complete ending fits mobile without UI changes');}
  const pause=await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;return{visible:!document.getElementById('pause').classList.contains('hidden'),speaking:speechSynthesis.speaking};});assert.equal(pause.visible,true);assert.equal(pause.speaking,false);await page.locator('#resume').click();
  assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);
  const result={result:'PASS',portal,bend,fast,morgue,mirror,bridge,final,pause,overhead,errors,bad,voice:'Synthetic device-voice test double; real Android timbre and availability need listening on device.'};fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2));await page.screenshot({path:path.join(out,'tower.png'),timeout:90000});console.log(JSON.stringify(result,null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

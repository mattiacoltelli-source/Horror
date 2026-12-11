// Every preset, alias and custom name uses the same prepared final destination.
// Direct endings plus actual personalized combat; desktop mobile emulation.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {serve,launch}=require('./visual-qa/browser.cjs');
(async()=>{
 const external=process.env.CHAPEL_VERSIONS_BASE_URL||process.env.EPILOGUE_BASE_URL,server=external?{base:external.endsWith('/')?external:external+'/',close:async()=>{}}:await serve(path.resolve(__dirname,'..')),browser=await launch(),errors=[],results=[],combat=[];
 const out=process.env.CHAPEL_VERSIONS_OUT||process.env.EPILOGUE_EVIDENCE||'/tmp/horror-chapel-all-versions';fs.mkdirSync(out,{recursive:true});
 try{
  const context=await browser.newContext({viewport:{width:360,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'});await context.addInitScript(()=>localStorage.setItem('ng_quality','low'));
  const page=await context.newPage(),assets=[],outdoor=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname);});page.on('request',r=>{const p=new URL(r.url()).pathname;if(p.includes('/assets/'))assets.push(p);if(p.endsWith('/js/events/dawn.js')||p.endsWith('/assets/tex/night_bg.jpg'))outdoor.push(p);});
  await page.goto(server.base+'?base=1&debug=1',{waitUntil:'networkidle',timeout:180000});await page.waitForFunction(()=>window.__g,null,{timeout:180000});
  const profiles=await page.evaluate(async()=>{const p=await import('/js/personal.js');return p.personalVersions().map(v=>({id:v.key,query:'per='+v.key,key:v.key}));});
  const cases=[{id:'generic',query:'base=1',key:''},...profiles,{id:'mati-alias',query:'per=mati',key:'mati'},{id:'custom-male',query:'per=Marco&g=m&capelli=no',key:'marco'},{id:'custom-female',query:'per=Anna&citta=Roma',key:'anna'}];
  const open=async query=>{await page.goto(server.base+'?debug=1&'+query,{waitUntil:'networkidle',timeout:180000});await page.waitForFunction(()=>window.__g,null,{timeout:180000});assert.equal(await page.locator('#cmenu [data-room="chapel"]').count(),1);await page.locator('#enter').click({timeout:300000});};
  const enterSigil=async()=>{await page.evaluate(()=>{const g=__g;g.hold=true;g.player.pos.set(0,1.62,-839);g.player.yaw=0;g.player.pitch=-.8;g.sim(.1,1/60);});assert.equal(await page.locator('#act').textContent(),'ASCENDI');};
  const conclude=async(id,keyboard=false)=>{
   const checkpoint=await page.evaluate(()=>localStorage.getItem('ng_ckpt'));await enterSigil();await page.evaluate(()=>__g.sim(20,1/60));assert.equal(await page.evaluate(()=>__g.dawn.ended),false);
   assets.length=0;if(keyboard)await page.keyboard.press('KeyE');else await page.locator('#act').click();await page.waitForFunction(()=>Number(getComputedStyle(document.getElementById('act')).opacity)<.01);
   const vision=await page.evaluate(()=>{const g=__g;g.sim(8,1/60);return{phase:g.chapel.ascent.state.phase,chapel:g.chapel.group.visible,realm:g.chapel.ascent.realm.visible,ended:g.dawn.ended};});assert.equal(vision.phase,'realm');assert.equal(vision.chapel,false);assert.equal(vision.realm,true);assert.equal(vision.ended,false);
   if(['yana','matilde','custom-male'].includes(id))await page.screenshot({path:path.join(out,id+'-vision.png')});
   await page.evaluate(()=>__g.sim(10,1/60));await page.waitForFunction(()=>!document.getElementById('end').classList.contains('hidden'),null,{timeout:10000});
   const end=await page.evaluate(()=>({ended:__g.dawn.ended,expected:__g.dawn.text,text:document.getElementById('endtext').innerText,checkpoint:localStorage.getItem('ng_ckpt')}));assert.equal(end.ended,true);assert.equal(end.text.toLocaleLowerCase(),end.expected.toLocaleLowerCase());assert.equal(end.checkpoint,checkpoint);assert.deepEqual(assets,[],'no downloads during '+id+' passage');return{vision,text:end.text};
  };
  for(const [index,c]of cases.entries()){
   const turned=index%2===1,route=index%2?'epilogo':'cappella';await open(c.query+'&start='+route+(turned?'&turned=1':''));await page.waitForFunction(()=>__g.chapel?.state==='inside',null,{timeout:180000});
   const state=await page.evaluate(async turned=>{const g=__g,p=await import('/js/personal.js'),n=await import('/js/narrative-copy.js');g.hold=true;g.sim(.1,1/60);return{key:p.PKEY,name:p.P?.name??null,f:p.P?.f??false,room:g.story.current(),kind:g.dawn.kind,prepared:g.chapel.prepared,art:g.chapel.artStatus.loaded,text:g.dawn.text,expected:turned?n.ENDINGS.B:n.ENDINGS.A,checkpoint:localStorage.getItem('ng_ckpt')};},turned);
   assert.equal(state.key,c.key);assert.equal(state.room,'chapel');assert.equal(state.kind,'chapel');assert.equal(state.prepared,true);assert.equal(state.art,9);assert.equal(state.text,state.expected);assert.ok(state.text.startsWith((turned?'ti sei girat':'non ti sei girat')+(state.f?'a':'o')));if(state.name)assert.ok(state.text.includes(state.name));
   const end=await conclude(c.id,turned);results.push({id:c.id,route,turned,state,...end});console.log('PASS version',c.id);
  }
  // Exercise the real Agnese attack callback, retaining personalized A/B replies.
  for(const c of [{id:'yana-combat',query:'per=yana&nogun=1&turned=1'},{id:'steve-combat',query:'per=steve&weapon=axe'}]){
   await open(c.query+'&start=torre');await page.waitForFunction(()=>__g.story.current()==='tower'&&!__g.story.busy(),null,{timeout:180000});const checkpoint=await page.evaluate(()=>localStorage.getItem('ng_ckpt'));assets.length=0;
   await page.evaluate(()=>{const g=__g;g.player.pos.set(0,1.62,-316.5);g.player.yaw=0;g.player.pitch=0;g.sim(.1,1/60);});await page.locator('#act').click();await page.waitForFunction(()=>__g.combat.active,null,{timeout:30000});
   const death=await page.evaluate(async()=>{const g=__g;for(let i=0;i<4200&&!g.chapel.occupied;i++)g.sim(1/60,1/60);g.sim(1.5,1/60);const n=await import('/js/narrative-copy.js');return{scare:g.scare.done,kind:g.dawn.kind,room:g.story.current(),text:g.dawn.text,expected:n.agneseEnding(g.flags.turned?n.ENDINGS.B:n.ENDINGS.A,g.flags),checkpoint:localStorage.getItem('ng_ckpt'),free:!g.player.frozen};});
   assert.equal(death.scare,true);assert.equal(death.kind,'chapel');assert.equal(death.room,'chapel');assert.equal(death.text,death.expected);assert.equal(death.checkpoint,checkpoint);assert.equal(death.free,true);assert.deepEqual(assets,[],'chapel is prepared before '+c.id+' death');const end=await conclude(c.id);combat.push({id:c.id,death,...end});console.log('PASS combat',c.id);
  }
  assert.deepEqual(outdoor,[],'the old outdoor controller and panorama are never loaded');assert.deepEqual(errors,[]);
  const result={result:'PASS',profiles:results,combat,outdoorRequests:outdoor,errors,limitations:['Desktop Chromium SwiftShader, vertical 360x800 emulation; no physical Android FPS claim.','All presets, alias and custom-name routes complete the actual chapel ending. Two personalized routes additionally exercise tower combat and Agnese death.']};fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({result:result.result,versions:results.map(r=>r.id),combat:combat.map(r=>r.id),outdoorRequests:outdoor,errors}));await context.close();
 }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

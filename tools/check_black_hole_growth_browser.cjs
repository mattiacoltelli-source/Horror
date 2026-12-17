// Matched player-height views of the actual ascent, then the native ending.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
const {serve,launch}=require('./visual-qa/browser.cjs');
(async()=>{
 const root=path.resolve(__dirname,'..'),out='/workspace/artifacts/horror-black-hole-growth',baseline='f0d80e906681617771666d6c4c84e5cfbdffd9ad';fs.mkdirSync(out,{recursive:true});
 const old=cp.execFileSync('git',['show',baseline+':js/world/black-sun.js'],{cwd:root,encoding:'utf8'}),server=await serve(root),browser=await launch(),result={baseline,viewport:[360,804],runs:[],errors:[]};
 try{
  for(const version of ['before','after']){
   const c=await browser.newContext({viewport:{width:360,height:804},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});await c.addInitScript(()=>localStorage.setItem('ng_quality','mid'));
   await c.route('**/js/main.js',async route=>{const r=await route.fetch(),body=(await r.text()).replace('function frame(now) {','function frame(now) { if(window.__g?.hold){updateVisibleWorldMatrices(scene);renderer.render(scene,camera);requestAnimationFrame(frame);return;}');await route.fulfill({response:r,body});});
   await c.route('**/js/render/quality.js',async route=>{const r=await route.fetch(),body=(await r.text()).replace('export function createAdaptiveResolution(','function originalAdaptiveResolution(')+'\nexport function createAdaptiveResolution(...args){const a=originalAdaptiveResolution(...args);return {...a,sample:()=>null};}';await route.fulfill({response:r,body});});
   if(version==='before')await c.route('**/js/world/black-sun.js',route=>route.fulfill({contentType:'text/javascript',body:old}));
   const p=await c.newPage(),requests=[];p.on('pageerror',e=>result.errors.push(e.message));p.on('console',m=>{if(m.type()==='error')result.errors.push(m.text());});p.on('request',r=>{if(r.url().includes('/assets/'))requests.push(r.url());});
   await p.goto(server.base+'?base=1&debug=1&start=cappella&buconero=orig',{waitUntil:'networkidle',timeout:180000});await p.locator('#enter').click({timeout:300000});await p.waitForFunction(()=>__g.chapel?.state==='inside',null,{timeout:240000});
   await p.evaluate(async()=>{__g.hold=true;await __g.assets.settled();await __g.assets.trim();__g.renderer.setPixelRatio(.8);__g.player.pos.set(0,1.62,-839);__g.player.yaw=0;__g.player.pitch=.45;__g.sim(.05,1/120);});requests.length=0;
   const run={version,shots:[]};
   const step=seconds=>p.evaluate(seconds=>{for(let i=0;i<Math.round(seconds*120);i++)__g.sim(1/120,1/120);},seconds);
   const shot=async(age)=>{
    const data=await p.evaluate(()=>{const g=__g,s=g.chapel.monument.sun,f=g.chapel.monument.fracture;g.camera.position.set(0,1.62,-839);g.camera.lookAt(s.group.position);g.scene.updateMatrixWorld(true);g.renderer.render(g.scene,g.camera);return{age:g.chapel.ascent.state.age,absorption:f.absorption,radius:s.radius,scale:s.state.scale,reflection:s.reflection.radius.value,memory:{...g.renderer.info.memory},programs:g.renderer.info.programs.length,draw:{...g.renderer.info.render}};});
    await p.screenshot({path:path.join(out,version+'-'+String(age).padStart(2,'0')+'.jpg'),type:'jpeg',quality:88});run.shots.push(data);console.log(version,age,data.radius,data.absorption);return data;
   };
   const initial=await shot(0);await p.locator('#act').tap();assert.equal(await p.evaluate(()=>__g.chapel.state),'ascending');
   for(const at of [7,10,16,22,28]){await step(at-await p.evaluate(()=>__g.chapel.ascent.state.age));await shot(at);}
   assert.ok(run.shots[2].radius>initial.radius);
   if(version==='after'){
    assert.ok(run.shots[2].radius>initial.radius*1.3,'growth is visible during early absorption');assert.ok(run.shots.at(-1).radius>initial.radius*2.9,'the fed horizon is substantially larger');
    for(let i=1;i<run.shots.length;i++){assert.ok(run.shots[i].radius>=run.shots[i-1].radius);assert.equal(run.shots[i].reflection,run.shots[i].radius);assert.deepEqual(run.shots[i].memory,initial.memory);assert.equal(run.shots[i].programs,initial.programs);}
    await step(5);const safety=await p.evaluate(()=>{const g=__g,s=g.chapel.monument.sun;return{distance:g.player.pos.distanceTo(s.group.position),radius:s.radius};});assert.ok(safety.distance>safety.radius+.1,'flight remains outside the enlarged horizon');run.safety=safety;
    await step(3);assert.equal(await p.evaluate(()=>__g.chapel.ascent.state.phase),'realm');await step(10);assert.equal(await p.evaluate(()=>__g.dawn.ended),true);
    await p.evaluate(()=>__g.chapel.cancel());assert.deepEqual(await p.evaluate(()=>({scale:__g.chapel.monument.sun.state.scale,mass:__g.chapel.monument.fracture.absorption,owner:!!__g.player.motionOwner})),{scale:1,mass:0,owner:false});
   }
   assert.deepEqual(requests,[],'no in-sequence downloads');result.runs.push(run);await c.close();
  }
  assert.deepEqual(result.errors,[]);result.result='PASS';result.limitations=['Desktop Chromium SwiftShader; no physical Android FPS or VRAM measurement.','Held-clock screenshots use an identical upward camera aim at the activation point to compare size; player flight and ending are tested separately.'];fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2));
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

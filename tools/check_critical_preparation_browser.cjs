// Functional/profiling harness. Desktop timings never stand in for Android.
const fs=require('node:fs'),assert=require('node:assert/strict');
let chromium;try{({chromium}=require('playwright'));}catch{({chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}
const base=process.env.PREP_BASE_URL||'http://127.0.0.1:8242/',baseline=!!process.env.PREP_BASELINE,out=process.env.PREP_OUT||'/tmp/horror-critical-preparation';fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 const context=await browser.newContext({viewport:{width:360,height:800},isMobile:true,hasTouch:true,serviceWorkers:'block'}),page=await context.newPage(),errors=[],bad=[];
 await context.addInitScript(()=>localStorage.setItem('ng_quality','mid'));page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)bad.push([r.status(),r.url()]);});
 await page.goto(base+'?debug=1&per='+encodeURIComponent(process.env.PREP_PROFILE||'mati')+'&start=cantina&perf=1',{waitUntil:'networkidle',timeout:120000});await page.waitForFunction(()=>window.__g&&window.__horrorPerf,null,{timeout:180000});
 await page.evaluate(()=>{
  __g.hold=true;window.__prepStats={uploads:0,uploadMs:0,maxUploadMs:0,compiles:0};
  const renderer=__g.renderer,upload=renderer.initTexture,compile=renderer.compile;
  renderer.initTexture=function(...args){const start=performance.now();try{return upload.apply(this,args);}finally{const ms=performance.now()-start;__prepStats.uploads++;__prepStats.uploadMs+=ms;__prepStats.maxUploadMs=Math.max(__prepStats.maxUploadMs,ms);}};
  renderer.compile=function(...args){__prepStats.compiles++;return compile.apply(this,args);};
 });
 async function ready(room){await page.waitForFunction(room=>__g.story?.current()===room&&!__g.story.busy(),room,{timeout:240000});await page.waitForFunction(()=>getComputedStyle(document.getElementById('fade')).opacity==='0');}
 const enterAt=Date.now();await page.locator('#enter').click({timeout:180000});await ready('cellar');const cellar=await page.evaluate(()=>({bendReady:!!__g.ward.bend?.prepared,...__prepStats}));cellar.wallMs=Date.now()-enterAt;assert.ok(cellar.bendReady);await page.screenshot({path:out+'/01-cellar.png'});console.log('Cellar ready',JSON.stringify(cellar));
 await page.evaluate(()=>__g.story.goto('ward',true));await ready('ward');await page.evaluate(()=>{__g.player.pos.z=-489;__g.sim(2,1/60);});await page.waitForTimeout(100);
 const bend=await page.evaluate(()=>({active:__g.ward.bend.active,label:__horrorPerf.status().activeEffects.includes('bend')}));assert.ok(bend.active&&bend.label);
 await page.evaluate(()=>{__g.player.pos.z=-503;__g.sim(.1,1/60);});await page.waitForTimeout(100);const morgue=await page.evaluate(()=>({room:__g.story.current(),active:__g.ward.bend.active,label:__horrorPerf.status().activeEffects.includes('bend')}));assert.equal(morgue.room,'morgue');assert.equal(morgue.active,false);if(!baseline)assert.equal(morgue.label,false);
 await page.evaluate(()=>__g.story.goto('warehouse',true));await ready('warehouse');
 const warehouse=await page.evaluate(()=>({sisterLoaded:!!__g.wh.sorella.model,sisterVisible:!!__g.wh.sorella.model?.visible,agneseLoaded:__g.combat.mon.children.length>0,combatActive:__g.combat.active,agneseVisible:__g.combat.mon.visible,...__prepStats}));
 if(!baseline){assert.ok(warehouse.sisterLoaded&&warehouse.agneseLoaded);assert.ok(!warehouse.sisterVisible&&!warehouse.agneseVisible&&!warehouse.combatActive);}
 await page.waitForTimeout(300);const before=await page.evaluate(()=>({programs:__g.renderer.info.programs.length,textures:__g.renderer.info.memory.textures,...__prepStats}));
 await page.evaluate(()=>{__g.wh.openGate();__g.player.pos.set(.3,1.62,-428);__g.player.yaw=0;__g.player.update(0,0);__g.sim(.05);});await page.waitForTimeout(500);
 const preview=await page.evaluate(()=>({programs:__g.renderer.info.programs.length,textures:__g.renderer.info.memory.textures,preview:__g.tower.preview,room:__g.story.current(),...__prepStats}));assert.ok(preview.preview);assert.equal(preview.room,'warehouse');await page.screenshot({path:out+'/02-tower-preview.png'});
 if(!baseline){assert.equal(preview.programs,before.programs,'preview has no cold shader variants');assert.equal(preview.textures,before.textures,'preview has no first-use texture uploads');}
 await page.evaluate(()=>{__g.player.pos.z=-437;__g.sim(.1,1/60);});await ready('tower');assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('ng_ckpt')).room),'tower');
 await page.waitForTimeout(7200);await page.waitForFunction(()=>!__g.wh.group.visible);const settled=await page.evaluate(()=>({programs:__g.renderer.info.programs.length,textures:__g.renderer.info.memory.textures}));if(!baseline){assert.equal(settled.programs,preview.programs,'hiding the preceding room has no cold shader variants');assert.equal(settled.textures,preview.textures,'settled tower has no first-use textures');}
 await page.screenshot({path:out+'/03-tower.png'});const report=await page.evaluate(()=>__horrorPerf.report());assert.equal(report.schema,1);if(!baseline)assert.equal(report.monitorVersion,'1.1.0');assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);
 const result={result:'PASS',baseline,cellar,bend,morgue,warehouse,before,preview,settled,newProgramsAtPreview:preview.programs-before.programs,newTexturesAtPreview:preview.textures-before.textures,newProgramsAfterWarehouseLeaves:settled.programs-preview.programs,newTexturesAfterWarehouseLeaves:settled.textures-preview.textures,errors,bad,environment:'Desktop Chromium + SwiftShader. Functional/relative preparation data, NOT Android FPS.'};fs.writeFileSync(out+'/results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

// Real WebGL/profile isolation in the existing Visual Director harness.
// Desktop software rendering is not an Android performance measurement.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {serve,launch,Session}=require('./visual-qa/browser.cjs');
const out=process.env.LAYA_SMOKE_OUT||'/tmp/horror-laya-smoke-browser',root=path.resolve(__dirname,'..');
(async()=>{
 fs.mkdirSync(path.join(out,'frames'),{recursive:true});fs.mkdirSync(path.join(out,'videos'),{recursive:true});
 const server=await serve(root),browser=await launch(),manifest={frames:[],videos:[],errors:[],cases:[],limitations:['Staged game clock, actual renderer and phone layout.','Desktop Chromium/SwiftShader; Android FPS not measured.']};
 try{
  for(const entry of[{profile:'laya',quality:'high'},{profile:'yana',quality:'high'},{profile:'laya',quality:'low',reduced:true}]){
   let trialRequests=0;const measured={newContext:async options=>{const c=await browser.newContext({...options,viewport:{width:360,height:804},deviceScaleFactor:1,recordVideo:{...options.recordVideo,size:{width:360,height:804}}});c.on('request',r=>{if(new URL(r.url()).pathname.endsWith('/js/events/drain-presence-laya.js'))trialRequests++;});return c;}};
   const session=new Session(measured,server.base,out,manifest,{maxFrames:60,profile:entry.profile,inspectionQuality:entry.quality,reduced:entry.reduced}),id=entry.profile+'-'+entry.quality;
   try{
    await session.open('cinematic','tunnel');const page=session.page;
    assert.equal(trialRequests,entry.profile==='laya'?1:0,'only Laya imports the trial');
    const variant=await page.evaluate(()=>__g.drainPresence.variant||null);assert.equal(variant,entry.profile==='laya'?'laya-flow-1':null);
    await page.evaluate(()=>{__g.glassEvent.done=true;__g.glassEvent.state='done';__g.say.reset();});
    await session.pose([.1,1.62,-31.2],0,.03);await session.advance(3.1);
    assert.equal(await page.evaluate(()=>__g.drainPresence.group.getObjectByName('occhi-nel-fumo').material.opacity),0,'no eyes on the rising frame');
    await session.advance(.85);
    // Let the real frame update the visible roots before sampling manual draws.
    await session.shot(id+'-formed','laya-smoke','Fumo formato · '+id);
    const initial=await page.evaluate(()=>{
     const g=__g,d=g.drainPresence,eye=d.group.getObjectByName('occhi-nel-fumo'),cloud=d.group.getObjectByName('fumo-istanzato'),r=g.renderer;
     d.group.visible=false;r.render(g.scene,g.camera);const calls=r.info.render.calls,tri=r.info.render.triangles;
     d.group.visible=true;r.render(g.scene,g.camera);
     return{state:d.state,eye:eye.position.toArray(),opacity:eye.material.opacity,extraCalls:r.info.render.calls-calls,extraTriangles:r.info.render.triangles-tri,instances:cloud.geometry.instanceCount,grate:d.grate.position.toArray(),programs:r.info.programs.length,motion:cloud.material.uniforms.uMotion.value,time:cloud.material.uniforms.uTime.value};
    });
    assert.equal(initial.state,'formed');assert.ok(initial.opacity>.2&&initial.opacity<=.72);assert.equal(initial.instances,128);assert.equal(initial.extraCalls,2);assert.equal(initial.extraTriangles,258);
    await session.advance(.8);const moved=await page.evaluate(()=>__g.drainPresence.group.getObjectByName('occhi-nel-fumo').position.toArray());
    if(entry.profile==='laya')assert.deepEqual(moved,[.08,1.91,0]);else assert.notDeepEqual(moved,initial.eye,'the other profile retains the original eye drift');
    await session.pose([-.7,1.62,-31.2],.4,.02);await session.advance(.2);
    if(entry.profile==='laya')assert.deepEqual(await page.evaluate(()=>__g.drainPresence.group.getObjectByName('occhi-nel-fumo').position.toArray()),[.08,1.91,0]);
    await session.pose([.1,1.62,-31.2],0,.03);
    if(entry.reduced){assert.equal(initial.motion,0);assert.equal(await page.evaluate(()=>__g.drainPresence.group.getObjectByName('fumo-istanzato').material.uniforms.uTime.value),initial.time);}
    // Real pause handler, with the held inspection clock temporarily released.
    await page.evaluate(()=>{__g.hold=false;Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));});
    await page.locator('#pause').waitFor({state:'visible'});const paused=await page.evaluate(()=>__g.drainPresence.group.getObjectByName('fumo-istanzato').material.uniforms.uTime.value);await page.waitForTimeout(140);assert.equal(await page.evaluate(()=>__g.drainPresence.group.getObjectByName('fumo-istanzato').material.uniforms.uTime.value),paused);
    await page.evaluate(()=>{__g.hold=true;delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});await page.locator('#resume').click();
    await session.pose([.1,1.62,-33.5],0,.03);await session.advance(.1);await session.advance(.8);await session.shot(id+'-dissolve-early','laya-smoke','Dissoluzione iniziale · '+id);
    const early=await page.evaluate(()=>({state:__g.drainPresence.state,progress:__g.drainPresence.dissolved}));assert.equal(early.state,'dissolving');
    await session.advance(1.1);await session.shot(id+'-dissolve-late','laya-smoke','Filamenti finali · '+id);
    const late=await page.evaluate(()=>({progress:__g.drainPresence.dissolved,eye:__g.drainPresence.group.getObjectByName('occhi-nel-fumo').position.toArray()}));assert.ok(late.progress>early.progress);
    if(entry.profile==='laya')assert.deepEqual(late.eye,[.08,1.91,0]);
    await session.advance(3);assert.equal(await page.evaluate(()=>__g.drainPresence.state),'gone');
    assert.deepEqual(await page.evaluate(()=>__g.drainPresence.grate.position.toArray()),initial.grate);assert.equal(trialRequests,entry.profile==='laya'?1:0);
    manifest.cases.push({id,...entry,variant,trialRequests,initial,early,late,result:'PASS'});console.log('PASS '+id);
   }finally{await session.close();}
  }
  assert.deepEqual(manifest.errors,[]);manifest.result='PASS';fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(manifest,null,2));
  console.log('Laya smoke browser PASS: isolation, fixed eyes, reduced motion, pause, original timings and unchanged draw/triangle budget.');
 }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

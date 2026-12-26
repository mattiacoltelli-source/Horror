// Real project GLB, materials, WebGL and controller integration at 360 px.
// Acquisition-only fixed clock/quality uses the existing Visual Director;
// this is functional QA in desktop software WebGL, never Android FPS evidence.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {serve,launch,Session}=require('./visual-qa/browser.cjs');
const root=path.resolve(__dirname,'..'),out=process.env.AGNESE_BROWSER_OUT||'/tmp/horror-agnese-browser';
const caseId=c=>c.quality+'-'+c.profile+(c.reduced?'-reduced':''),selected=process.env.AGNESE_CASES?.split(',');
const matrix=[{quality:'high',profile:'yana'},{quality:'mid',profile:'mati'},{quality:'low',profile:'steve'},{quality:'mid',profile:'yana',reduced:true}].filter(c=>!selected||selected.includes(caseId(c)));
(async()=>{
 assert.ok(matrix.length,'AGNESE_CASES must select an existing case');fs.mkdirSync(path.join(out,'frames'),{recursive:true});fs.mkdirSync(path.join(out,'videos'),{recursive:true});
 const server=await serve(root),browser=await launch(),manifest={tool:'Horror Visual Director / Agnese integration QA',frames:[],videos:[],errors:[],cases:[],limitations:['Staged fixed game clock and selected quality in the inspection browser only.','Actual visibility pause and keyboard inputs exercise public handlers.','Desktop Chromium/SwiftShader; no Android frame-rate or audio-quality claims.']};
 try{
  for(const entry of matrix){
   let actorRequests=0;
   // Observe actual requests from before navigation; keep the phone viewport
   // on context creation rather than resizing a desktop frame afterwards.
   const measuredBrowser={newContext:async options=>{
    const context=await browser.newContext({...options,viewport:{width:360,height:804},deviceScaleFactor:1,recordVideo:{...options.recordVideo,size:{width:360,height:804}}});
    context.on('request',request=>{if(new URL(request.url()).pathname.endsWith('/assets/models/agnese/suor-agnese.glb'))actorRequests++;});return context;
   }};
   const id=caseId(entry),session=new Session(measuredBrowser,server.base,out,manifest,{query:{agnese:'vecchia'},maxFrames:20,profile:entry.profile,reduced:entry.reduced,inspectionQuality:entry.quality});
   try{
    await session.open('cinematic','torre');const page=session.page;
    assert.deepEqual(page.viewportSize(),{width:360,height:804});assert.equal(await page.evaluate(()=>localStorage.getItem('ng_quality')),entry.quality,'inspection quality is actually selected');
    await page.evaluate(async()=>{await __g.scare.loading;await __g.combat.prepare();});
    const initialPreparation=await page.evaluate(()=>{let mesh;__g.scare.ent.traverse(o=>{if(o.isSkinnedMesh)mesh=o;});return {scareHidden:!__g.scare.ent.visible,scareBoneTexture:!!mesh?.skeleton.boneTexture};});
    assert.deepEqual(initialPreparation,{scareHidden:true,scareBoneTexture:true},'story preparation allocates the hidden scare skeleton before first appearance');
    assert.equal(actorRequests,1,'one Agnese GLB request for independent combat/scare actors');
    // Cancel an actual pending await, including the cached-source path.
    const cancelled=await page.evaluate(async()=>{const k=__g.combat,pending=k.begin('ahead','',new __g.THREE.Vector3(0,0,-309),60,null,true);k.hideAll();await pending;return {active:k.active,visible:k.mon.visible,pending:k.starting};});
    assert.deepEqual(cancelled,{active:false,visible:false,pending:false});
    await session.pose([0,1.62,-305.5],0,0);
    await page.evaluate(async()=>{await __g.combat.begin('ahead','',new __g.THREE.Vector3(0,0,-309),60);});
    const neutralEye=await page.evaluate(()=>__g.combat.actor.mixer.getRoot().getObjectByName('eyeL').quaternion.toArray());
    await session.pose([.7,1.62,-305.5],Math.atan2(.7,3.5),0);await session.advance(.2);
    const gaze=await page.evaluate(()=>{const a=__g.combat.actor,r=a.mixer.getRoot();return {eye:r.getObjectByName('eyeL').quaternion.toArray(),state:{...a.state}};});
    assert.ok(gaze.eye.some((v,i)=>Math.abs(v-neutralEye[i])>1e-5),'the actual GLB iris bone moves');assert.ok(gaze.state.eyeYaw>0);assert.ok(Math.abs(gaze.state.eyeYaw)<=.36);
    await session.advance(2.75);
    const blink=await page.evaluate(()=>{const a=__g.combat.actor,root=a.mixer.getRoot(),lid=root.getObjectByName('lidL'),reference=lid.quaternion.toArray();let blink=false,moved=false,finite=true;for(let i=0;i<36;i++){__g.__visualStep(1/60);blink ||= a.state.blink>0;moved ||= lid.quaternion.toArray().some((v,j)=>Math.abs(v-reference[j])>1e-5);root.traverse(b=>{if(b.isBone)finite &&= [...b.position.toArray(),...b.quaternion.toArray()].every(Number.isFinite);});}return {blink,moved,finite};});
    assert.equal(blink.finite,true);if(entry.reduced){assert.equal(blink.blink,false);}else{assert.ok(blink.blink&&blink.moved,'close-range lid animation reaches the actual rig');}
    await session.shot(id+'-watch','agnese-browser','Agnese · '+id+' · osservazione');
    // Release the inspection hold during the real pause: clock stability now
    // depends on the game's own paused branch, rather than a test clock hold.
    const beforePause=await page.evaluate(()=>{__g.hold=false;Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));return {updates:__g.combat.actor.state.updates,time:__g.combat.t,ammo:__g.combat.ammo};});
    await page.locator('#pause').waitFor({state:'visible'});await page.keyboard.press('Space');await page.waitForTimeout(180);
    const paused=await page.evaluate(()=>({updates:__g.combat.actor.state.updates,time:__g.combat.t,ammo:__g.combat.ammo}));assert.deepEqual(paused,beforePause,'pause freezes the actor and blocks Space from consuming ammo');
    await page.evaluate(()=>{__g.hold=true;delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});await page.locator('#resume').click();await session.advance(.1);
    assert.ok(await page.evaluate(n=>__g.combat.actor.state.updates>n,beforePause.updates));
    await page.evaluate(()=>__g.combat.hideAll());const idleUpdates=await page.evaluate(()=>({combat:__g.combat.actor.state.updates,scare:__g.scare.actor.state.updates}));await session.advance(.25);
    assert.deepEqual(await page.evaluate(()=>({combat:__g.combat.actor.state.updates,scare:__g.scare.actor.state.updates})),idleUpdates,'both hidden actors stop updating');
    // Run the real scare just through its visible phase, then cancel before
    // the epilogue. The same instance must support another correctly reset cue.
    await page.evaluate(()=>__g.scare.trigger('ahead',''));await session.advance(.97);
    const visibleScare=await page.evaluate(()=>{const s=__g.scare;return {visible:s.ent.visible,mode:s.actor.state.mode,finite:s.model.getObjectByName('head').quaternion.toArray().every(Number.isFinite)};});
    assert.deepEqual(visibleScare,{visible:true,mode:'scare',finite:true});await session.shot(id+'-scare','agnese-browser','Agnese · '+id+' · finale');
    await session.advance(.5);const cut=await page.evaluate(()=>({visible:__g.scare.ent.visible,updates:__g.scare.actor.state.updates,light:__g.lights.override}));assert.equal(cut.visible,false);assert.equal(cut.light,0);
    await session.advance(.2);assert.equal(await page.evaluate(()=>__g.scare.actor.state.updates),cut.updates);
    await page.evaluate(()=>{__g.scare.abort();__g.scare.trigger('ahead','');});await session.advance(.97);assert.equal(await page.evaluate(()=>__g.scare.ent.visible),true);await page.evaluate(()=>__g.scare.abort());
    // The alternate ending returns all shader roots before gameplay begins.
    // Enter through the actual story preparation branch, preserving its lights.
    await page.evaluate(()=>{__g.flags.bladeEnding=true;__g.story.goto('tower',true);});await session.ready('tower');
    const prepared=await page.evaluate(()=>{
     const g=__g,b=g.tower.blade,mesh=root=>{let m;root.traverse(o=>{if(o.isSkinnedMesh)m=o;});return m;},c=mesh(g.combat.mon),s=mesh(g.scare.ent),p=mesh(b.nun);
     return {ready:b.ready,hidden:!b.nun.visible,geometryShared:c.geometry===s.geometry&&c.geometry===p.geometry,skeletonsIndependent:c.skeleton!==s.skeleton&&s.skeleton!==p.skeleton,materialShared:c.material===s.material,bladeMaterialIndependent:c.material!==p.material,mapShared:c.material.map===p.material.map,normalShared:c.material.normalMap===p.material.normalMap,palette:c.material.color.equals(p.material.color),dissolve:p.material.customProgramCacheKey(),boneTexture:!!p.skeleton.boneTexture,triangles:p.geometry.index.count/3,programs:g.renderer.info.programs.length};
    });
    for(const key of ['ready','hidden','geometryShared','skeletonsIndependent','materialShared','bladeMaterialIndependent','mapShared','normalShared','palette','boneTexture'])assert.equal(prepared[key],true,key);assert.equal(prepared.dissolve,'nun-dissolve-eclisse');assert.ok(prepared.triangles<=31998);assert.equal(actorRequests,1,'blade reuses the same parsed asset without another request');
    await page.evaluate(async()=>{__g.flags.bladeEnding=false;const b=__g.tower.blade,pending=b.start();b.abort();await pending;});assert.equal(await page.evaluate(()=>__g.tower.blade.nun.visible),false);
    await page.evaluate(async()=>{await __g.tower.blade.start();});await session.advance(2.3);assert.equal(await page.evaluate(()=>__g.tower.blade.state),'wait');await session.shot(id+'-blade','agnese-browser','Agnese · '+id+' · plasma');
    const afterFirstRender=await page.evaluate(()=>({programs:__g.renderer.info.programs.length,visible:__g.tower.blade.nun.visible}));assert.equal(afterFirstRender.visible,true);assert.equal(afterFirstRender.programs,prepared.programs,'first blade appearance has no cold shader variant');
    await page.evaluate(()=>{__g.hold=false;Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));});await page.locator('#pause').waitFor({state:'visible'});await page.keyboard.press('Space');await page.waitForTimeout(120);assert.equal(await page.evaluate(()=>__g.tower.blade.state),'wait','the blade release key also respects pause');
    await page.evaluate(()=>{__g.hold=true;delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});await page.locator('#resume').click();await page.keyboard.press('Space');assert.equal(await page.evaluate(()=>__g.tower.blade.state),'eclipse');await page.evaluate(()=>__g.tower.blade.abort());
    const stopped=await page.evaluate(()=>__g.tower.blade.actor.state.updates);await session.advance(.25);assert.equal(await page.evaluate(()=>__g.tower.blade.actor.state.updates),stopped);
    assert.equal(actorRequests,1);manifest.cases.push({id,...entry,viewport:page.viewportSize(),actorRequests,initialPreparation,gaze:gaze.state,blink,paused,visibleScare,prepared,afterFirstRender,result:'PASS'});console.log('PASS '+id);
   }finally{await session.close();}
  }
  assert.deepEqual(manifest.errors,[]);manifest.result='PASS';fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(manifest,null,2));console.log('Agnese browser PASS: '+matrix.length+' cases; '+out);
 }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

// CELLAR_BASE_URL=http://127.0.0.1:8189/ node tools/check_cellar_browser.cjs
// Uses real game/controller and WebGL in mobile Chromium; no Android FPS claim.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
let chromium;try{({chromium}=require('playwright'));}catch{({chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}
const base=process.env.CELLAR_BASE_URL||'http://127.0.0.1:8189/',out=process.env.CELLAR_EVIDENCE||'/tmp/horror-cellar-evidence';fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const context=await browser.newContext({viewport:{width:360,height:804},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:process.env.CELLAR_REDUCED==='1'?'reduce':'no-preference'});
  if(process.env.CELLAR_QUALITY)await context.addInitScript(q=>localStorage.setItem('ng_quality',q),process.env.CELLAR_QUALITY);
  const page=await context.newPage(),errors=[],bad=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',r=>{if(r.status()>=400)bad.push([r.status(),r.url()]);});page.on('request',r=>requests.push(r.url()));
  await page.goto(base+'?debug=1&start=cantina'+(process.env.CELLAR_PROFILE?'&per='+encodeURIComponent(process.env.CELLAR_PROFILE):''),{waitUntil:'networkidle',timeout:90000});
  await page.evaluate(()=>{
   const g=__g,render=g.renderer.render.bind(g.renderer);g.hold=true;
   window.__cellarPasses={loadingBakes:0,playingBakes:0,preview:0};
   g.renderer.render=function(s,c){const p=window.__cellarPasses;if(s.name==='preparazione-spazio')p[g.story?.preparing()?'loadingBakes':'playingBakes']++;if(s.name==='anteprima-spazio')p.preview++;return render(s,c);};
  });
  await page.locator('#enter').click({timeout:90000});console.log('Preparing cellar behind fade...');
  await page.waitForFunction(()=>__g.cellar?.group.visible&&!__g.story.busy(),null,{timeout:300000});
  const prepared=await page.evaluate(()=>({space:__g.space.prepared,ward:__g.ward.warmed,passes:{...__cellarPasses}}));
  const fissuresPrepared=await page.evaluate(()=>{__g.sim(.1);return{...__g.cellar.cryptFissures.status,visible:__g.cellar.cryptFissures.group.visible};});
  assert.ok(fissuresPrepared.loaded&&fissuresPrepared.prepared);assert.equal(fissuresPrepared.error,null);assert.equal(fissuresPrepared.visible,false);
  const basaltRequests=requests.filter(u=>u.endsWith('/assets/tex/crypt_basalt.webp')).length;assert.equal(basaltRequests,1);
  assert.ok(prepared.space&&prepared.ward);assert.ok(requests.some(u=>u.includes('/assets/tex/space-baked/00.rgba.gz'))||prepared.passes.loadingBakes>0,'cached panorama or procedural fallback prepared before play');assert.equal(prepared.passes.playingBakes,0);
  assert.equal(requests.filter(u=>u.includes('space_cross')).length,0,'cross backdrop is never loaded');
  console.log('Cellar ready',JSON.stringify(prepared));
  // Move near the crypt and then face the mirror. No procedural bakes during play.
  await page.evaluate(()=>{const g=__g;g.player.pos.set(3,1.62,-215.5);g.player.yaw=-Math.PI/2;g.player.pitch=0;g.sim(.05);});
  await page.keyboard.down('KeyW');await page.evaluate(()=>__g.sim(1.3,1/60));await page.keyboard.up('KeyW');
  assert.ok(await page.evaluate(()=>__g.player.pos.x)>4.5,'crypt approach remains open');
  assert.equal(await page.evaluate(()=>__g.cellar.cryptFissures.group.visible),true);
  assert.equal(requests.filter(u=>u.endsWith('/assets/tex/crypt_basalt.webp')).length,basaltRequests,'no texture loading on approach');
  await page.evaluate(()=>{const g=__g;g.player.pos.set(-2.3,1.62,-210);g.player.yaw=Math.PI/2;g.player.pitch=0;g.sim(.05);});
  await page.screenshot({path:path.join(out,'mirror.png'),timeout:90000});
  // Real glass layers: test the entire print/steam/write/clear sequence and
  // small changes of view, where centre-depth sorting used to reorder the hand.
  const imprint=await page.evaluate(()=>{
   const g=__g,C=g.cellar,T=g.THREE,mirror=g.scene.getObjectByName('specchio-cantina');
   const hands=C.group.children.filter(o=>o.userData.blood&&Math.abs(o.position.x+3.968)<1e-5&&Math.abs(o.position.z+210)<1);
   const glass=C.group.children.filter(o=>o.geometry?.type==='PlaneGeometry'&&Math.abs(o.position.x+3.98)<.03&&o.position.z===-210&&o.material.transparent);
   const shadows=glass.filter(o=>o.material.uniforms?.uA),steam=glass.find(o=>o.material.uniforms?.uM),layers=[...glass,...hands];
   const check=(ok,message)=>{if(!ok)throw Error('Mirror imprint: '+message);};check(hands.length===2&&shadows.length===2&&steam,'real mirror layers found');
   const transform=o=>[...o.position.toArray(),...o.quaternion.toArray(),...o.scale.toArray()],initial=hands.map(transform),maps=hands.map(o=>o.material.map),orders=layers.map(o=>o.renderOrder);
   const pose=(dz=0)=>{g.player.pos.set(-1.3,1.62,-210+dz);g.player.yaw=Math.atan2(2.68,dz);g.player.pitch=0;g.player.shake=0;g.player.update(0,0);g.scene.updateMatrixWorld(true);g.camera.updateMatrixWorld(true);};
   C.enter();pose();let previous=hands.map(o=>o.material.opacity),samples=0;
   const advance=seconds=>{for(let t=0;t<seconds;t+=1/60){g.sim(1/60,1/60);samples++;hands.forEach((o,i)=>{check(o.material.opacity+1e-12>=previous[i],'a printed hand faded');check(JSON.stringify(transform(o))===JSON.stringify(initial[i]),'a printed hand moved');check(o.material.map===maps[i],'hand texture changed');previous[i]=o.material.opacity;});}};
   advance(6);check(C.blood0&&hands[0].material.opacity>.89&&!C.clean,'first print is visible during steam');
   const callbacks=layers.map(o=>o.onBeforeRender),draws=[];
   layers.forEach((o,i)=>{o.onBeforeRender=function(...a){if(a[2]===g.camera)draws.push(o);callbacks[i].apply(this,a);};});
   const correct=()=>shadows.every(s=>hands.every(h=>draws.indexOf(s)<draws.indexOf(h)))&&hands.every(h=>draws.indexOf(h)<draws.indexOf(steam))&&layers.every(o=>draws.includes(o));
   const views=[];let oldOrderFailures=0;
   try{
    for(const dz of[-1,-.5,-.05,0,.05,.5,1]){
     pose(dz);draws.length=0;g.renderer.render(g.scene,g.camera);check(correct(),'unstable layer order at z offset '+dz);views.push(dz);
     // Negative control: restore only the original sorting, not an artificial
     // shader. At least one real viewpoint must expose the original conflict.
     layers.forEach(o=>o.renderOrder=0);draws.length=0;g.renderer.render(g.scene,g.camera);if(!correct())oldOrderFailures++;
     layers.forEach((o,i)=>o.renderOrder=orders[i]);
    }
   }finally{layers.forEach((o,i)=>{o.onBeforeRender=callbacks[i];o.renderOrder=orders[i];});}
   check(oldOrderFailures>0,'negative control failed to reproduce the sorting defect');pose();
   const contribution=()=>{
    const r=g.renderer,prior=r.getRenderTarget(),before=mirror.onBeforeRender,visible=hands.map(h=>h.visible),target=new T.WebGLRenderTarget(360,804,{samples:0}),a=new Uint8Array(360*804*4),b=new Uint8Array(a.length);
    // Freeze just the reflected background for the pair; no effect clock or
    // player transform advances between the visible/hidden hand samples.
    mirror.onBeforeRender=()=>{};
    try{r.setRenderTarget(target);r.render(g.scene,g.camera);r.readRenderTargetPixels(target,0,0,360,804,a);hands.forEach(h=>h.visible=false);r.render(g.scene,g.camera);r.readRenderTargetPixels(target,0,0,360,804,b);let pixels=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>3)pixels++;return pixels;}
    finally{hands.forEach((h,i)=>h.visible=visible[i]);mirror.onBeforeRender=before;r.setRenderTarget(prior);target.dispose();}
   };
   const visibleDuringSteam=contribution();check(visibleDuringSteam>100,'the hand is erased by the shadow/steam');
   const paused=hands.map(o=>o.material.opacity);C.update(0);check(hands.every((o,i)=>o.material.opacity===paused[i]),'pause changes the print');
   for(let i=0;i<2;i++){g.player.yaw=-Math.PI/2;g.player.update(0,0);advance(.6);pose();advance(.3);}
   advance(5);check(C.step>=2&&hands[1].material.opacity>.84,'second print after looking away/returning');advance(35);
   check(C.clean&&C.wr.done&&steam.material.uniforms.uM.value<.001,'steam/name sequence completes');pose();
   const visibleAfterSteam=contribution();check(visibleAfterSteam>100,'prints disappear when steam clears');
   // Explicit order must keep normal depth testing: an opaque wall in front
   // of the mirror must hide the hand as well as the reflected room.
   const occluder=new T.Mesh(new T.PlaneGeometry(3,3),new T.MeshBasicMaterial({color:0x121212}));occluder.rotation.y=Math.PI/2;occluder.position.set(-2.8,1.45,-210);g.scene.add(occluder);occluder.updateMatrixWorld(true);
   let hiddenByWall;
   try{hiddenByWall=contribution();check(hiddenByWall===0,'prints show through an opaque wall');}finally{g.scene.remove(occluder);occluder.geometry.dispose();occluder.material.dispose();}
   return{views,oldOrderFailures,samples,visibleDuringSteam,visibleAfterSteam,hiddenByWall,opacity:hands.map(o=>o.material.opacity),clean:C.clean,wordDone:C.wr.done,quality:globalThis.__quality,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches};
  });
  await page.screenshot({path:path.join(out,'mirror-imprints-stable.png'),timeout:90000});
  const reset=await page.evaluate(()=>{const g=__g;g.cellar.leave();g.sim(.2);g.cellar.enter();const hands=g.cellar.group.children.filter(o=>o.userData.blood&&Math.abs(o.position.x+3.968)<1e-5&&Math.abs(o.position.z+210)<1),opacity=hands.map(o=>o.material.opacity);g.player.pos.set(-2.3,1.62,-210);g.player.yaw=Math.PI/2;g.player.pitch=0;g.player.update(0,0);g.sim(6,1/60);return{opacity,replayed:hands[0].material.opacity,second:hands[1].material.opacity};});
  assert.deepEqual(reset.opacity,[0,0]);assert.ok(reset.replayed>.89);assert.equal(reset.second,0);console.log('Mirror imprint PASS',JSON.stringify({imprint,reset}));
  const gazeOverhead=await page.evaluate(()=>{const probe=__g.cellar.gazeProbe;if(!probe)return null;probe.test(.2);const samples=[];for(let i=0;i<200;i++){const start=performance.now();probe.test(.2);samples.push(performance.now()-start);}samples.sort((a,b)=>a-b);return{samples:samples.length,meanMs:samples.reduce((a,b)=>a+b,0)/samples.length,p95Ms:samples[189],maxMs:samples.at(-1),scope:'Desktop Chromium CPU wall time for the production mirror probe; not Android overhead or FPS.'};});
  // Deterministic scheduler probe: run the actual Reflector callback, intercept
  // only its nested draw so software GPU speed cannot distort rate assertions.
  const reflection=await page.evaluate(()=>{
   const g=__g,m=g.scene.getObjectByName('specchio-cantina'),render=g.renderer.render,now=performance.now;
   let time=1000000,n=0;g.renderer.render=function(s,c){if(c===m.camera){n++;return;}return render.call(this,s,c);};performance.now=()=>time;
   try{
    for(let i=0;i<60;i++){time=1000000+i*1000/60;m.onBeforeRender(g.renderer,g.scene,g.camera);}
    const still=n;n=0;
    for(let i=0;i<60;i++){time=1002000+i*1000/60;g.camera.position.x+=.02;g.camera.updateMatrixWorld(true);m.onBeforeRender(g.renderer,g.scene,g.camera);}
    return{still,moving:n,samples:m.getRenderTarget().samples};
   }finally{performance.now=now;g.renderer.render=render;}
  });
  assert.ok(reflection.still<=12&&reflection.still>=10);assert.ok(reflection.moving<=30&&reflection.moving>=20);assert.equal(reflection.samples,0);
  // The floor aperture always shows a bounded, star-only scene.
  await page.evaluate(()=>{const g=__g;g.player.pos.set(-.5,1.62,-211.8);g.player.yaw=0;g.player.pitch=-1;g.cellar.portal.openIt();g.sim(5,1/60);});
  await page.screenshot({path:path.join(out,'portal.png'),timeout:90000});
  const portal=await page.evaluate(()=>{
   const g=__g,p=g.space.preview;return{use:g.cellar.portal.mat.uniforms.uUse.value,draws:p.scene.children.length,points:p.scene.children[0].geometry.attributes.position.count,size:[p.target.width,p.target.height],msaa:p.target.samples,passes:{...__cellarPasses}};
  });
  assert.ok(portal.use>.999);assert.equal(portal.draws,1);assert.equal(portal.points,900);assert.ok(Math.max(...portal.size)<=256);assert.equal(portal.msaa,0);assert.equal(portal.passes.playingBakes,0);
  // Compare the optimized portal shader against its complete shading path on
  // the GPU. The fast centre must not introduce a visible cut in the glow.
  const shading=await page.evaluate(()=>{
   const g=__g,T=g.THREE,scene=new T.Scene();scene.background=new T.Color(0x393939);
   const view=new T.PerspectiveCamera(68,1,.1,20);view.position.set(-.5,1.62,-211.8);view.lookAt(-.5,0,-213.6);
   const mesh=g.cellar.portal.mesh.clone();mesh.material=mesh.material.clone();mesh.material.uniforms.uUse.value=1;mesh.material.uniforms.uOpen.value=1;mesh.material.uniforms.uRes.value=new T.Vector2(256,256);scene.add(mesh);
   const target=new T.WebGLRenderTarget(256,256,{samples:0}),previous=g.renderer.getRenderTarget(),a=new Uint8Array(256*256*4),b=new Uint8Array(a.length);
   try{g.renderer.setRenderTarget(target);g.renderer.render(scene,view);g.renderer.readRenderTargetPixels(target,0,0,256,256,a);
    mesh.material.fragmentShader=mesh.material.fragmentShader.replace('if (uUse > 0.999','if (false && uUse > 0.999');mesh.material.needsUpdate=true;
    g.renderer.render(scene,view);g.renderer.readRenderTargetPixels(target,0,0,256,256,b);
    let max=0,different=0;for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);max=Math.max(max,d);if(d>2)different++;}return{max,different};
   }finally{g.renderer.setRenderTarget(previous);mesh.material.dispose();target.dispose();}
  });assert.ok(shading.max<=2&&shading.different===0,'fast shading preserves the continuous glow');
  // Looking down far from the portal no longer renders an offscreen universe.
  const cull=await page.evaluate(()=>{const g=__g;g.player.pos.set(.4,1.62,-201.6);g.player.pitch=-1;g.player.update(0,0);const a=__cellarPasses.preview;g.sim(.2,1/60);return __cellarPasses.preview-a;});assert.equal(cull,0);
  // Actual dive, original fall and completion callback. Pause only the automatic
  // RAF tick so the deterministic checks can advance the existing state machine.
  const fall=await page.evaluate(()=>{
   const g=__g,preparing=g.story.preparing;g.story.preparing=()=>true;
   try{g.player.pos.set(-.5,1.62,-213.3);g.player.pitch=-1;g.player.yaw=0;g.player.frozen=false;g.sim(.8,1/60);
    const entered={active:g.space.active,phase:g.space.phase};g.space.update(.1);g.space.render();
    let completed=false;const done=g.space.onDone;g.space.onDone=()=>{completed=true;g.player.frozen=false;};
    for(let i=0;i<140;i++)g.space.update(.1);
    const result={entered,completed,active:g.space.active,phase:g.space.phase,speed:g.player.speedMul};g.space.onDone=done;return result;
   }finally{g.story.preparing=preparing;}
  });
  assert.equal(fall.entered.active,true);assert.equal(fall.entered.phase,'fall');assert.equal(fall.completed,true);assert.equal(fall.active,false);assert.equal(fall.phase,'idle');assert.equal(fall.speed,1);
  assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);
  const result={result:'PASS',prepared,fissuresPrepared,imprint,reset,gazeOverhead,reflection,portal,shading,cull,fall,errors,bad,performance:'Software Chromium: scheduling/render budgets verified; real Android FPS not measured.'};
  fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

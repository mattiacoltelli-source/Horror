// Native URL/menu/input and pause lifecycle; desktop SwiftShader, not Android FPS.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {serve,launch}=require('./visual-qa/browser.cjs');
(async()=>{
 const server=await serve(path.resolve(__dirname,'..')),browser=await launch(),errors=[];
 try{
  const context=await browser.newContext({viewport:{width:360,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'});
  await context.addInitScript(()=>localStorage.setItem('ng_quality','low'));
  const page=await context.newPage(),chapelRequests=[];page.on('request',r=>{if(r.url().includes('/assets/tex/chapel/'))chapelRequests.push(r.url());});page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname);});
  await page.goto(server.base+'?debug=1&base=1&start=cappella&perf=1',{waitUntil:'networkidle',timeout:180000});
  await page.waitForFunction(()=>window.__g&&window.__horrorPerf,null,{timeout:180000});
  assert.ok((await page.locator('#ckpt').textContent()).includes('cappella'));
  await page.evaluate(()=>localStorage.setItem('ng_ckpt',JSON.stringify({room:'tower',turned:false,door:null,weapon:null,noGun:false,notes:[]})));
  await page.locator('#enter').click({timeout:300000});
  await page.waitForFunction(()=>__g.chapel?.state==='inside',null,{timeout:180000});
  const entry=await page.evaluate(async()=>{__g.hold=true;const p=await import('/js/personal.js');return{room:__g.story.current(),state:__g.chapel.state,name:p.P?.name??null,quality:globalThis.__quality,lampModes:__g.lights.lamps.map(l=>l.mode),reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,checkpoint:JSON.parse(localStorage.getItem('ng_ckpt')).room,art:__g.chapel.artStatus,surfaces:__g.chapel.surfaceStatus};});
  assert.equal(entry.room,'chapel');assert.equal(entry.name,null);assert.equal(entry.quality,'low');assert.deepEqual(entry.lampModes,['steady','steady']);assert.equal(entry.reduced,true);assert.equal(entry.checkpoint,'tower');assert.equal(entry.art.loaded,9);assert.equal(entry.surfaces.loaded,3);assert.equal(entry.surfaces.errors.length,0);assert.equal(entry.art.missing.length,0);assert.equal(entry.art.errors.length,0);
  const sky=await page.evaluate(()=>{const chapel=__g.chapel.group,planet=__g.sideFold.landscape.group,copy=chapel.getObjectByName('cosmo-pianeti-nebulose'),source=planet.getObjectByName('cosmo-pianeti-nebulose'),stars=chapel.getObjectByName('cosmo-stelle');return{sharedAtlas:copy.material.map===source.material.map,sharedPlates:copy.geometry===source.geometry,sharedStars:stars.geometry===planet.getObjectByName('cosmo-stelle').geometry,independentMaterial:copy.material!==source.material,atlas:[copy.material.map.image.width,copy.material.map.image.height],depthTest:copy.material.depthTest,planets:copy.userData.celestial.planets,nebulae:copy.userData.celestial.nebulae,nebulaTriangles:copy.geometry.drawRange.count/3,outsidePlanets:source.userData.celestial.planets,outsideComplete:source.geometry.drawRange.count===Infinity};});
  assert.equal(sky.sharedAtlas,true);assert.equal(sky.sharedPlates,false);assert.equal(sky.sharedStars,true);assert.equal(sky.independentMaterial,true);assert.deepEqual(sky.atlas,[1024,512]);assert.equal(sky.depthTest,true);assert.equal(sky.planets,0);assert.equal(sky.nebulae,3);assert.equal(sky.nebulaTriangles,6);assert.equal(sky.outsidePlanets,4);assert.equal(sky.outsideComplete,true);
  // The warm pools must light the altar independently of the player's torch.
  // All pixel readbacks and temporary light overrides are confined to this test.
  const practicals=await page.evaluate(()=>{
    const g=__g,r=g.renderer,gl=r.getContext(),w=r.domElement.width,h=r.domElement.height,allPoints=g.scene.children.filter(o=>o.isPointLight);
    g.player.pos.set(0,1.62,-831);g.player.yaw=0;g.player.pitch=.22;g.player.update(0,0);g.chapel.updateView(0,0,g.camera);
    // Preserve the actual steady candle mode while isolating practical light.
    const lampStates=g.lights.lamps.map(l=>({l,mode:l.mode,modeT:l.modeT,modeT0:l.modeT0,level:l.level}));g.lights.update(0,0,-831,0);g.scene.updateMatrixWorld(true);
    // The global shot/ending lights also exist, with intensity zero. They are
    // not part of the two active practical sources and must remain untouched.
    const points=allPoints.filter(l=>l.visible&&l.intensity>0);
    const levels=points.map(l=>l.intensity),torch=g.lights.torch.intensity,target=r.getRenderTarget();
    const draw=()=>{r.render(g.scene,g.camera);const pixels=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);return pixels;};
    let lit,dark;try{r.setRenderTarget(null);g.lights.torch.intensity=0;lit=draw();points.forEach(l=>l.intensity=0);dark=draw();}finally{g.lights.torch.intensity=torch;points.forEach((l,i)=>l.intensity=levels[i]);for(const{l,...state}of lampStates)Object.assign(l,state);r.setRenderTarget(target);}
    let changed=0,warm=0;for(let i=0;i<lit.length;i+=4){const red=lit[i]-dark[i],green=lit[i+1]-dark[i+1],blue=lit[i+2]-dark[i+2];if(Math.abs(red)+Math.abs(green)+Math.abs(blue)>3){changed++;if(red>blue)warm++;}}
    return{residentPointLights:allPoints.length,activePointLights:points.length,changed,warm};
  });
  assert.equal(practicals.residentPointLights,4,'no extra light is allocated');assert.equal(practicals.activePointLights,3,'two candle sources and the reused tower light');assert.ok(practicals.changed>100,'sources visibly illuminate surfaces without the torch');assert.ok(practicals.warm>practicals.changed/2,'the local illumination stays warm');
  // A real pixel comparison guards against celestial detail showing through walls; the
  // negative control is test-only; production never reads the GPU.
  const occlusion=await page.evaluate(()=>{const g=__g;g.player.pos.set(20,1.62,-818);g.player.yaw=-.358;g.player.pitch=.965;g.player.update(0,0);g.chapel.updateView(0,0,g.camera);const mesh=g.chapel.group.getObjectByName('cosmo-pianeti-nebulose'),r=g.renderer,gl=r.getContext(),w=r.domElement.width,h=r.domElement.height,target=r.getRenderTarget(),order=mesh.renderOrder;const draw=()=>{r.render(g.scene,g.camera);const a=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a);return a;};let hidden,normal,broken;try{r.setRenderTarget(null);g.scene.updateMatrixWorld(true);mesh.visible=false;hidden=draw();mesh.visible=true;normal=draw();mesh.material.depthTest=false;mesh.renderOrder=1000;broken=draw();}finally{mesh.visible=true;mesh.material.depthTest=true;mesh.renderOrder=order;r.setRenderTarget(target);}let changed=0,negativeControl=0;for(let y=Math.floor(h*.44);y<h*.56;y++)for(let x=Math.floor(w*.42);x<w*.58;x++){const i=(y*w+x)*4,d=(a,b)=>Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);changed+=d(normal,hidden)>3;negativeControl+=d(broken,hidden)>3;}return{changed,negativeControl};});
  assert.equal(occlusion.changed,0,'opaque chapel walls hide celestial detail');assert.ok(occlusion.negativeControl>100,'fixture detects a nebula painted through the wall');
  // Use real visibility/pause listeners, rather than calling a pause helper.
  await page.evaluate(()=>{__g.hold=false;Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));});
  await page.waitForFunction(()=>!document.getElementById('pause').classList.contains('hidden'));
  const clock=await page.evaluate(()=>__g.chapel.time);await page.waitForTimeout(650);assert.equal(await page.evaluate(()=>__g.chapel.time),clock);
  await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});
  await page.locator('#resume').click();await page.waitForFunction(clock=>__g.chapel.time>clock,clock);await page.evaluate(()=>__g.hold=true);
  // The door behind cannot return to the living world. Proximity to the altar
  // never completes the ending; standing on the sigil without acting is safe.
  await page.evaluate(()=>{const g=__g;g.player.pos.set(0,1.62,-801.45);g.player.yaw=Math.PI;g.player.pitch=0;g.player.update(0,0);g.chapel.update(1/60,0);});
  assert.equal(await page.evaluate(()=>document.getElementById('act').classList.contains('hidden')),true);assert.equal(await page.evaluate(()=>getComputedStyle(document.getElementById('act')).pointerEvents),'none');assert.equal(await page.evaluate(()=>__g.chapel.exit()),false);
  await page.evaluate(()=>{const g=__g;g.player.pos.set(0,1.62,-839);g.player.yaw=0;g.player.pitch=0;g.sim(65,1/60);});
  assert.equal(await page.locator('#act').textContent(),'ASCENDI');assert.equal(await page.evaluate(()=>__g.dawn.ended),false);
  await page.screenshot({path:'/tmp/chapel-afterlife-sigil.png'});
  // Read-only performance adapter labels the annex, not a simultaneous ward effect.
  const perf=await page.evaluate(async()=>{const {readContext,eventNames,ROOMS}=await import('/js/perf/catalog.js'),g=__g,out={};readContext({story:g.story,ward:g.ward,morgue:g.morgue,cellar:g.cellar,wh:g.wh,tower:g.tower,player:g.player},out);return{room:ROOMS[out.room],events:eventNames(out.mask)};});
  assert.equal(perf.room,'chapel');assert.ok(perf.events.includes('chapel'));assert.ok(!perf.events.includes('bend'));
  await page.locator('#act').click();await page.evaluate(()=>__g.sim(17,1/60));await page.waitForFunction(()=>!document.getElementById('end').classList.contains('hidden'),null,{timeout:10000});
  assert.equal(await page.evaluate(()=>__g.dawn.ended),true);assert.ok((await page.locator('#endtext').textContent()).startsWith('non ti sei girat'));
  // The final destination preserves the last living checkpoint.
  await page.goto(server.base+'?debug=1&base=1',{waitUntil:'networkidle',timeout:180000});await page.waitForFunction(()=>window.__g&&!document.getElementById('ckpt').disabled,null,{timeout:180000});
  assert.ok((await page.locator('#cmenu [data-room="tower"]').textContent()).includes('salvato'));assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('ng_ckpt')).room),'tower');assert.equal(await page.evaluate(()=>window.__horrorPerf===undefined),true);
  // A personalized URL cannot opt into the generic-only chapter. It retains
  // the original menu and starts normally, without loading the chapel art files.
  chapelRequests.length=0;
  await page.goto(server.base+'?debug=1&per=laya&start=cappella',{waitUntil:'networkidle',timeout:180000});await page.waitForFunction(()=>window.__g,null,{timeout:180000});
  assert.equal(await page.locator('#cmenu [data-room="chapel"]').count(),0);await page.locator('#enter').click({timeout:300000});await page.waitForFunction(()=>document.getElementById('intro').classList.contains('hidden'),null,{timeout:180000});
  assert.equal(await page.evaluate(()=>__g.chapel===undefined),true);assert.equal(await page.evaluate(()=>__g.story.current()),'tunnel');assert.deepEqual(chapelRequests,[]);
  assert.deepEqual(errors,[]);
  const result={result:'PASS',entry,sky,practicals,occlusion,perf,checks:['URL direct entry','360 px','generic profile','low quality / reduced motion','two warm candle pools visible with torch off','planet-free chapel sky / outside planets preserved','sky wall occlusion with negative control','visibility pause / resume','no return to hospital','no proximity or timed ending','touch sigil / ascent / cosmic conclusion','event monitor context','living checkpoint preserved','monitor opt-in preserved','personalized chapter URL rejected / no artwork requests'],errors,environment:'Desktop Chromium + SwiftShader; no Android performance claim'};
  fs.writeFileSync('/tmp/horror-chapel-browser.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));await context.close();
 }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

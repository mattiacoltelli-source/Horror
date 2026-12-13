// Matched vertical views and underside rays during the actual absorption.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
const {serve,launch}=require('./visual-qa/browser.cjs');
(async()=>{
 const root=path.resolve(__dirname,'..'),baseline='d73efae',quality=process.env.BASE_QUALITY||'mid',profile=process.env.BASE_PROFILE||'base',out='/workspace/artifacts/horror-chapel-solid-base/'+quality+'-'+profile;
 fs.mkdirSync(out,{recursive:true});const server=await serve(root),browser=await launch(),result={baseline,quality,profile,viewport:[360,804],runs:[],errors:[]};
 try{
  for(const stage of process.env.BASE_ONLY_AFTER?['after']:['before','after']){
   const context=await browser.newContext({viewport:{width:360,height:804},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});
   await context.addInitScript(q=>localStorage.setItem('ng_quality',q),quality);
   const old=new Map();if(stage==='before')for(const f of['js/world/chapel-statue.js','js/events/chapel.js'])old.set(f,cp.execFileSync('git',['show',baseline+':'+f],{encoding:'utf8'}));
   await context.route('**/js/**',async route=>{const f=new URL(route.request().url()).pathname.slice(1);if(old.has(f)){await route.fulfill({contentType:'text/javascript',body:old.get(f)});return;}
    if(f==='js/main.js'||f==='js/render/quality.js'){const response=await route.fetch();let body=await response.text();body=f==='js/main.js'?body.replace('function frame(now) {','function frame(now) { if(window.__g?.hold){updateVisibleWorldMatrices(scene);renderer.render(scene,camera);requestAnimationFrame(frame);return;}'):body.replace('export function createAdaptiveResolution(','function originalAdaptiveResolution(')+'\nexport function createAdaptiveResolution(...args){const a=originalAdaptiveResolution(...args);return {...a,sample:()=>null};}';await route.fulfill({response,body});}else await route.continue();
   });
   const page=await context.newPage(),requests=[];page.on('pageerror',e=>result.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')result.errors.push(m.text());});page.on('response',r=>{if(r.status()>=400)result.errors.push(r.status()+' '+r.url());});page.on('request',r=>{if(r.url().includes('/assets/'))requests.push(r.url());});
   await page.goto(server.base+'?debug=1&'+(profile==='base'?'base=1':'per='+profile)+'&start=cappella',{waitUntil:'networkidle',timeout:180000});await page.waitForFunction(()=>window.__g,null,{timeout:180000});await page.locator('#enter').click({timeout:300000});await page.waitForFunction(()=>__g.chapel?.state==='inside',null,{timeout:180000});
   await page.evaluate(async()=>{__g.hold=true;await __g.assets.settled();for(let i=0;i<3;i++)await __g.assets.trim();__g.renderer.setPixelRatio(.8);});
   const run={stage,frames:[]};result.runs.push(run);
   const shot=async(id,inspection=false)=>{const s=await page.evaluate(()=>{const g=__g,r=g.renderer,a=g.chapel.ascent;g.scene.updateMatrixWorld(true);r.render(g.scene,g.camera);return{phase:a.state.phase,age:a.state.age,ambient:g.scene.children.find(o=>o.isHemisphereLight).intensity,draw:{...r.info.render},memory:{...r.info.memory},programs:r.info.programs.length};});await page.screenshot({path:path.join(out,stage+'-'+id+'.png')});run.frames.push({id,inspection,...s});return s;};
   const pose=async(p,pitch)=>page.evaluate(({p,pitch})=>{const g=__g;g.player.pos.fromArray(p);g.player.yaw=0;g.player.pitch=pitch;g.sim(.05,1/60);},{p,pitch});
   const advance=t=>page.evaluate(t=>{__g.sim(t,1/60);__g.scene.updateMatrixWorld(true);},t);
   await pose([0,1.62,-816],.25);const initial=await shot('01-nave');assert.ok(Math.abs(initial.ambient-(stage==='before'?.825:.825*1.13))<1e-8);
   await pose([0,1.62,-839],.5);await shot('02-altar');
   run.statue=await page.evaluate(()=>{const s=__g.chapel.monument.statue.group,arrays=new Set();let triangles=0,meshes=0;s.traverse(o=>{if(!o.isMesh)return;meshes++;triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;for(const a of Object.values(o.geometry.attributes))arrays.add(a.array);if(o.geometry.index)arrays.add(o.geometry.index.array);});return{meshes,triangles,typedArrayBytes:[...arrays].reduce((n,a)=>n+a.byteLength,0),base:s.getObjectByName('custode-cappuccio').userData.solidBase||null};});
   requests.length=0;await page.locator('#act').tap();assert.equal(await page.evaluate(()=>__g.chapel.state),'ascending');await page.waitForFunction(()=>Number(getComputedStyle(document.getElementById('act')).opacity)<.01);await advance(23.8);await shot('03-rising');
   run.underside=await page.evaluate(()=>{const g=__g,s=g.chapel.monument.statue.group,m=s.getObjectByName('custode-cappuccio'),front=g.chapel.monument.statue.front;front.geometry.computeBoundingBox();const y=front.geometry.boundingBox.min.y,up=new g.THREE.Vector3(0,1,0).transformDirection(s.matrixWorld),scale=new g.THREE.Vector3().setFromMatrixScale(s.matrixWorld).y;
    const rays=[[0,0],[0,2],[0,-2],[-4,.1],[4,-.5]].map(([x,z])=>{const p=new g.THREE.Vector3(x,y-.02,z).applyMatrix4(s.matrixWorld);return new g.THREE.Raycaster(p,up,0,.03*scale).intersectObject(s,true).some(h=>h.object===m);});
    g.camera.position.copy(new g.THREE.Vector3(.5,y-7,8).applyMatrix4(s.matrixWorld));g.camera.lookAt(new g.THREE.Vector3(0,y+.8,0).applyMatrix4(s.matrixWorld));return{rays,baseY:y,scale};});
   await shot('04-underside',true);assert.ok(run.underside.rays.every(v=>v===(stage==='after')),'the open underside is sealed in the same moving mesh');
   await advance(1.7);await shot('05-capture');
   await advance(35.1-await page.evaluate(()=>__g.chapel.ascent.state.age));await advance(2);const realm=await shot('06-realm');assert.equal(realm.phase,'realm');assert.equal(realm.programs,initial.programs);assert.equal(realm.memory.textures,initial.memory.textures);assert.deepEqual(requests,[]);
   await advance(8);assert.equal(await page.evaluate(()=>__g.dawn.ended),true);
   if(stage==='after'){const reset=await page.evaluate(()=>{const g=__g;g.chapel.cancel();return{scale:g.chapel.monument.sun.state.scale,age:g.chapel.monument.fracture.age,owner:!!g.player.motionOwner};});assert.deepEqual(reset,{scale:1,age:0,owner:false});run.reset=reset;}
   await context.close();console.log('PASS',stage,quality,profile);
  }
  assert.deepEqual(result.errors,[]);result.result='PASS';result.limitations=['Desktop Chromium SwiftShader, 360x804; no physical Android FPS or exact VRAM measurement.','Held-clock stages and fixed render ratio .8. The labelled underside view is a close geometry inspection, not the player path.'];const target=path.join(out,'results.json');if(process.env.BASE_ONLY_AFTER&&fs.existsSync(target)){const old=JSON.parse(fs.readFileSync(target));result.runs.unshift(...old.runs.filter(r=>r.stage==='before'));}fs.writeFileSync(target,JSON.stringify(result,null,2));
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

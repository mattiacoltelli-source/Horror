// MORGUE_BASE_URL=http://127.0.0.1:8233/ node tools/check_morgue_seep_browser.cjs
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
let chromium;try{({chromium}=require('playwright'));}catch{({chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}
const base=process.env.MORGUE_BASE_URL||'http://127.0.0.1:8233/',out=process.env.MORGUE_EVIDENCE||'/tmp/horror-morgue-seep';fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const errors=[],bad=[],images=[];let context,page;
 async function fresh(reduced=false){
  if(context)await context.close();context=await browser.newContext({viewport:{width:412,height:915},deviceScaleFactor:1,hasTouch:true,isMobile:true,reducedMotion:reduced?'reduce':'no-preference',serviceWorkers:'block'});
  await context.addInitScript(()=>localStorage.setItem('ng_quality','mid'));page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('response',r=>{if(r.status()>=400)bad.push([r.status(),r.url()]);});page.on('request',r=>{if(/\.(webp|jpg|png)(?:\?|$)/.test(r.url()))images.push(r.url());});
 }
 async function ready(room){await page.waitForFunction(room=>__g.story?.current()===room&&!__g.story.busy(),room,{timeout:180000});await page.waitForFunction(()=>getComputedStyle(document.getElementById('fade')).opacity==='0');await page.waitForLoadState('networkidle');}
 async function enter(query,room='morgue'){await page.goto(base+query,{waitUntil:'networkidle',timeout:90000});await page.evaluate(()=>__g.hold=true);await page.locator('#enter').click({timeout:90000});await ready(room);}
 async function shot(name,wide=false){if(wide)await page.setViewportSize({width:1024,height:640});await page.waitForTimeout(350);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await page.screenshot({path:path.join(out,name+'.png'),timeout:60000});if(wide)await page.setViewportSize({width:412,height:915});}
 async function detailShot(name){
  const pose=await page.evaluate(()=>{const g=__g,p={position:g.player.pos.toArray(),yaw:g.player.yaw,pitch:g.player.pitch};g.player.pos.set(-.8,1.62,-507.6);g.player.yaw=Math.PI/2;g.player.pitch=.08;g.player.update(0,0);return p;});
  await shot(name);
  await page.evaluate(p=>{__g.player.pos.fromArray(p.position);__g.player.yaw=p.yaw;__g.player.pitch=p.pitch;__g.player.update(0,0);},pose);
 }
 async function observe(){await page.evaluate(()=>{const g=__g;g.player.pos.set(-.35,1.62,-506.6);g.player.yaw=0;g.player.pitch=.08;g.sim(11,1/60);g.player.yaw=Math.PI/2;g.player.update(0,0);});}
 async function earlyLook(){
  await page.evaluate(()=>{__g.morgue.trig=-504.4;__g.player.yaw=0;__g.player.update(0,0);});
  await page.keyboard.down('KeyW');await page.evaluate(()=>__g.sim(1.3,1/60));await page.keyboard.up('KeyW');
  await page.evaluate(()=>{const g=__g;g.player.yaw=Math.atan2(4.235+g.player.pos.x,506.6+g.player.pos.z);g.player.pitch=.06;g.player.update(0,0);});
 }
 try{
  await fresh();await enter('?debug=1&per=mati&start=obitorio');await earlyLook();
  assert.equal(await page.evaluate(()=>__g.morgue.state),'walk','the player stops before the random chair threshold');
  // Hidden ward geometry prepares asynchronously even on a direct morgue
  // start. Finish that independent job before counting shaders for this effect.
  await page.waitForFunction(()=>__g.ward.loaded&&(!__g.ward.bend||__g.ward.bend.prepared),null,{timeout:180000});
  await page.evaluate(()=>__g.say('nota che aspetta la parete',7000,'note'));
  const imageCount=images.length;
  const before=await page.evaluate(()=>{const g=__g;window.__wallBefore=[];g.morgue.group.traverse(m=>{if(m.isMesh)__wallBefore.push({m,p:Array.from(m.geometry.attributes.position.array)});});return{state:g.morgue.seep.state,stats:g.morgue.seep.stats,programs:g.renderer.info.programs.length,textures:g.renderer.info.memory.textures,position:g.player.pos.toArray(),yaw:g.player.yaw,pitch:g.player.pitch};});
  await page.evaluate(()=>{window.__programsBefore=new Set(__g.renderer.info.programs.map(p=>p.id));});
  assert.equal(before.state,'idle');assert.equal(before.stats.loaded,true);assert.equal(before.stats.pools,4);assert.equal(before.stats.wallCount,5);assert.ok(before.stats.vertices<5500);await shot('01-parete-prima',true);
  await page.evaluate(()=>__g.sim(.55,1/60));assert.equal(await page.evaluate(()=>__g.morgue.seep.state),'flow','the effect starts promptly even with an active note and before the chair');
  const onset=await page.evaluate(()=>{const g=__g,fx=g.morgue.seep,p=fx.drips.geometry.attributes.position,n=fx.drips.geometry.attributes.normal;let bottom=10;for(let i=0;i<p.count;i++)if(n.getX(i)>.9)bottom=Math.min(bottom,p.getY(i));return{bottom,fire:fx.fire.flames.material.uniforms.uLevel.value};});assert.ok(onset.bottom>2.8,'the episode starts at the ceiling');await shot('01b-partenza-soffitto');
  await page.evaluate(()=>__g.sim(2,1/60));
  const middle=await page.evaluate(()=>({state:__g.morgue.seep.state,chair:__g.morgue.state,age:__g.morgue.seep.age,subtitle:Number(document.getElementById('subtitle').style.opacity)}));assert.equal(middle.state,'flow');assert.equal(middle.chair,'walk');assert.equal(middle.subtitle,0);await shot('02-parete-cede',true);await shot('02b-visuale-telefono');
  assert.equal(await page.evaluate(()=>__g.morgue.seep.fire.flames.material.uniforms.uLevel.value),0,'fire stays dark during the flow');
  await detailShot('02c-colata-da-vicino');
  await page.waitForTimeout(250);assert.equal(await page.evaluate(()=>__g.morgue.seep.age),middle.age,'a held game clock pauses the wall too');
  await page.evaluate(()=>__g.sim(3,1/60));assert.equal(await page.evaluate(()=>__g.morgue.seep.state),'flow','half-speed animation is still running after five real seconds');
  assert.equal(await page.evaluate(()=>__g.morgue.seep.fire.flames.material.uniforms.uLevel.value),0);
  await page.evaluate(()=>{const fx=__g.morgue.seep;while(fx.age<9.99-1e-8){const step=Math.min(1/60,9.99-fx.age);__g.sim(step,step);}});assert.equal(await page.evaluate(()=>__g.morgue.seep.state),'flow');assert.equal(await page.evaluate(()=>__g.morgue.seep.fire.flames.material.uniforms.uLevel.value),0,'no fire before completion');
  await page.evaluate(()=>__g.sim(.55,.01));assert.equal(await page.evaluate(()=>__g.morgue.seep.fire.flames.material.uniforms.uLevel.value),.7,'fire fades in immediately after completion');
  const after=await page.evaluate(()=>{const g=__g,changed=__wallBefore.filter(({m,p})=>p.length!==m.geometry.attributes.position.array.length||p.some((v,i)=>v!==m.geometry.attributes.position.array[i])).map(({m})=>m.name),wp=g.morgue.group.getObjectByName('scritta-qui-ti-hanno-legato').geometry.attributes.position;g.scene.updateMatrixWorld(true);g.camera.updateMatrixWorld(true);let pixelShift=0;for(const {m,p}of __wallBefore){const a=m.geometry.attributes.position;if(a.array.length!==p.length)continue;for(let i=0;i<a.count;i++){const oldPoint=new g.THREE.Vector3(p[i*3],p[i*3+1],p[i*3+2]).applyMatrix4(m.matrixWorld).project(g.camera),newPoint=new g.THREE.Vector3().fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld).project(g.camera);if(Math.abs(oldPoint.x)<.9&&Math.abs(oldPoint.y)<.9&&oldPoint.z<1)pixelShift=Math.max(pixelShift,Math.abs(oldPoint.y-newPoint.y)*innerHeight/2);}}window.__settled=wp.version;return{state:g.morgue.seep.state,age:g.morgue.seep.age,changed,pixelShift,programs:g.renderer.info.programs.length,textures:g.renderer.info.memory.textures,position:g.player.pos.toArray(),yaw:g.player.yaw,pitch:g.player.pitch,subtitle:{opacity:Number(document.getElementById('subtitle').style.opacity),text:document.getElementById('subtitle').textContent}};});
  if(after.programs!==before.programs)console.log('Unexpected new programs',await page.evaluate(()=>__g.renderer.info.programs.filter(p=>!__programsBefore.has(p.id)).map(p=>({name:p.name,keyTail:p.cacheKey.slice(-300),wardReady:__g.ward.bend?.prepared}))));
  assert.equal(after.state,'done');assert.equal(after.age,10);assert.equal(after.programs,before.programs,'the effect compiles no new shader');assert.equal(after.textures,before.textures,'the effect uploads no new texture');assert.deepEqual(after.position,before.position);assert.equal(after.yaw,before.yaw);assert.equal(after.pitch,before.pitch);assert.ok(after.changed.length>=4&&after.changed.length<=5);assert.equal(after.subtitle.opacity,1);assert.equal(after.subtitle.text,'nota che aspetta la parete');
  assert.equal(await page.evaluate(()=>__g.morgue.seep.fire.count),18);assert.ok(await page.evaluate(()=>__g.morgue.seep.fire.flames.material.uniforms.uLevel.value>0));
  assert.equal(images.length,imageCount,'no image request starts with the wall effect');
  assert.ok(after.pixelShift>7,'the original wall sags gently while the tar supplies the larger visual change');
  await page.evaluate(()=>{__g.say.reset();__g.sim(10,1/60);});assert.equal(await page.evaluate(()=>__g.morgue.group.getObjectByName('scritta-qui-ti-hanno-legato').geometry.attributes.position.version),await page.evaluate(()=>__settled));await shot('03-parete-tracce',true);
  await detailShot('03b-colata-ferma-da-vicino');
  const pose=await page.evaluate(()=>{const g=__g,p={position:g.player.pos.toArray(),yaw:g.player.yaw,pitch:g.player.pitch};g.player.pos.set(-2.2,1.62,-507.2);g.player.yaw=Math.PI/2;g.player.pitch=-.62;g.player.update(0,0);return p;});await shot('03c-accumuli-pavimento');await page.evaluate(p=>{__g.player.pos.fromArray(p.position);__g.player.yaw=p.yaw;__g.player.pitch=p.pitch;__g.player.update(0,0);},pose);
  for(const [name,z]of [['03d-colata-ingresso',-502.7],['03e-colata-fondo',-512.3]]){
    const pose=await page.evaluate(z=>{const g=__g,p={position:g.player.pos.toArray(),yaw:g.player.yaw,pitch:g.player.pitch};g.player.pos.set(-1.3,1.62,z);g.player.yaw=Math.PI/2;g.player.pitch=.12;g.player.update(0,0);return p;},z);await shot(name);await page.evaluate(p=>{__g.player.pos.fromArray(p.position);__g.player.yaw=p.yaw;__g.player.pitch=p.pitch;__g.player.update(0,0);},pose);
  }
  if(process.env.MORGUE_VISUAL_ONLY){const result={result:'PASS',before,middle,after,errors,bad};fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));return;}
  // Re-entry restores geometry and the one-shot trigger. Movement and either
  // existing door action remain available while the wall is flowing.
  await page.evaluate(()=>{__g.story.silence();__g.morgue.enter();});await earlyLook();await page.evaluate(()=>__g.sim(.8,1/60));
  const startPos=await page.evaluate(()=>__g.player.pos.toArray());await page.keyboard.down('KeyA');await page.evaluate(()=>__g.sim(.4,1/60));await page.keyboard.up('KeyA');const movement=await page.evaluate(p=>Math.hypot(__g.player.pos.x-p[0],__g.player.pos.z-p[2]),startPos);assert.ok(movement>.35,'strafe stays free at the diagonal viewing angle');assert.equal(await page.evaluate(()=>__g.player.frozen),false);
  await page.evaluate(()=>{__g.player.pos.set(-2.2,1.62,-511.95);__g.player.yaw=0;__g.sim(.1,1/60);});assert.equal(await page.evaluate(()=>__g.morgue.state),'walk','the chair beat waits while the wall is flowing');await page.locator('#act').click();await page.evaluate(()=>{__g.sim(1.4,1/60);__g.player.pos.z=-513.2;__g.sim(.05);});await ready('warehouse');
  assert.equal(await page.evaluate(()=>__g.flags.door),'red');assert.equal(await page.evaluate(()=>__g.morgue.seep.state),'idle');
  await page.evaluate(()=>__g.story.goto('morgue',true));await ready('morgue');assert.equal(await page.evaluate(()=>__g.morgue.seep.state),'idle');
  await page.evaluate(()=>{__g.player.pos.set(2.2,1.62,-511.95);__g.player.yaw=0;__g.sim(1.6,1/60);});await page.locator('#act').click();await page.evaluate(()=>{__g.sim(1.4,1/60);__g.player.pos.z=-513.2;__g.sim(.05);});await ready('warehouse');assert.equal(await page.evaluate(()=>__g.flags.door),'breath');
  assert.equal(images.length>0,true);console.log('PASS Matilde: wall, reading windows, free movement, both doors and reset');
  await fresh();await enter('?debug=1&per=yana&start=reparto&piega=0','ward');
  await page.evaluate(()=>{__g.player.pos.set(0,1.62,-498.8);__g.sim(.1);});assert.equal(await page.evaluate(()=>__g.story.current()),'morgue');assert.equal(await page.evaluate(()=>__g.morgue.seep.state),'idle');
  await observe();await page.evaluate(()=>__g.sim(11,1/60));assert.equal(await page.evaluate(()=>__g.morgue.seep.state),'done');
  const checkpoint=await page.evaluate(()=>JSON.parse(localStorage.getItem('ng_ckpt')));assert.equal(checkpoint.room,'morgue');
  await page.goto(base+'?debug=1&per=yana',{waitUntil:'networkidle',timeout:90000});await page.evaluate(()=>__g.hold=true);await page.locator('#ckpt').click();await page.locator('#cmenu button[data-room="morgue"]').click();await page.locator('#enter').click({timeout:90000});await ready('morgue');assert.equal(await page.evaluate(()=>__g.morgue.seep.state),'idle');assert.equal(await page.evaluate(()=>__g.morgue.seep.stats.wallCount),5);
  console.log('PASS Yana: seamless ward entrance and saved morgue menu');
  await fresh(true);await enter('?debug=1&base=1&start=obitorio');await observe();
  const reduced=await page.evaluate(()=>{const g=__g,w=g.morgue.group.getObjectByName('scritta-qui-ti-hanno-legato'),version=w.geometry.attributes.position.version,d=g.morgue.seep.drips.geometry.attributes.position.version;g.sim(11,1/60);return{stats:g.morgue.seep.stats,state:g.morgue.seep.state,writingFixed:w.geometry.attributes.position.version===version,dripsFixed:g.morgue.seep.drips.geometry.attributes.position.version===d};});
  assert.equal(reduced.state,'done');assert.equal(reduced.stats.reduced,true);assert.ok(reduced.writingFixed&&reduced.dripsFixed);await shot('04-movimento-ridotto');
  await enter('?debug=1&base=1&start=obitorio&colature=0');assert.equal(await page.evaluate(()=>__g.morgue.seep),null);assert.equal(await page.evaluate(()=>!!__g.morgue.group.getObjectByName('colature-qui-ti-hanno-legato')),false);
  assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);const result={result:'PASS',before,middle,after,checkpoint,reduced,errors,bad,performance:'Software mobile Chromium; real Android frame rate and subjective motion remain device checks'};fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

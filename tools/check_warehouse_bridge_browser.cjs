// BRIDGE_BASE_URL=http://127.0.0.1:8205/ node tools/check_warehouse_bridge_browser.cjs
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
let chromium;try{({chromium}=require('playwright'));}catch{({chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}
const base=process.env.BRIDGE_BASE_URL||'http://127.0.0.1:8205/',out=process.env.BRIDGE_EVIDENCE||'/tmp/horror-warehouse-bridge';fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const context=await browser.newContext({viewport:{width:412,height:915},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
  await context.addInitScript(()=>localStorage.setItem('ng_quality','mid'));
  const page=await context.newPage(),errors=[],bad=[],requests=[];
  page.on('pageerror',e=>{errors.push(e.stack||e.message);console.log('ERROR',e.stack||e.message);});page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('response',r=>{if(r.status()>=400)bad.push([r.status(),r.url()]);});page.on('request',r=>requests.push(r.url()));
  async function enter(extra=''){
   await page.goto(base+'?debug=1&per=mati&start=magazzino'+extra,{waitUntil:'networkidle',timeout:90000});
   await page.evaluate(()=>__g.hold=true);await page.locator('#enter').click({timeout:90000});
   await page.waitForFunction(()=>__g.wh.group.visible&&!__g.story.busy(),null,{timeout:180000});
   await page.waitForFunction(()=>getComputedStyle(document.getElementById('fade')).opacity==='0');
   await page.waitForLoadState('networkidle');
  }
  async function shot(name,pitch=0,yaw=0){
   await page.evaluate(({pitch,yaw})=>{const g=__g;g.player.pitch=pitch;g.player.yaw=yaw;g.sim(.05);g.renderer.setPixelRatio(1);globalThis.__lowQ=false;g.scene.traverse(o=>{if(o.userData.decor)o.visible=true;});},{pitch,yaw});
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   await page.screenshot({path:path.join(out,name+'.png'),timeout:90000});
  }
  await enter();await page.evaluate(async()=>{__g.sim(.1);await __g.wh.bridge.prepare();});await shot('01-magazzino-prima',-.1);
  const before=await page.evaluate(()=>({stats:__g.wh.bridge.stats,programs:__g.renderer.info.programs.length,images:__g.renderer.info.memory.textures,pitch:__g.player.pitch}));
  const preparedPresence=await page.evaluate(()=>{const e=__g.wh.bridge.group.userData.presence;return{loaded:e.status.loaded,error:e.status.error,visible:e.mesh.visible,age:e.age};});assert.ok(preparedPresence.loaded&&!preparedPresence.error&&!preparedPresence.visible&&preparedPresence.age===0,'presence is prepared and hidden below the closed floor');
  const imageRequests=()=>requests.filter(u=>/\.(webp|jpg|png)(?:\?|$)/.test(u)).length,loadedImages=imageRequests();
  await page.keyboard.down('KeyW');await page.evaluate(()=>__g.sim(4.3,1/60));await page.keyboard.up('KeyW');
  // The existing gaze gate may still be waiting at the ledge. Stand still
  // through its bounded fallback; do not assume a fixed-frame trigger.
  await page.evaluate(()=>{for(let i=0;i<120&&__g.wh.bridge.state==='idle';i++)__g.sim(1/60,1/60);});
  const beginning=await page.evaluate(()=>({z:__g.player.pos.z,state:__g.wh.bridge.state,pitch:__g.player.pitch,left:__g.wh.bridge.left,preparing:__g.wh.bridge.preparing,roomTime:__g.wh.bridge.roomTime,readUntil:__g.say.noteUntil,now:performance.now(),caption:document.getElementById('subtitle').textContent}));
  assert.equal(beginning.state,'opening',JSON.stringify(beginning));assert.ok(beginning.z<-406.2&&beginning.left>0);assert.equal(beginning.pitch,before.pitch);
  await shot('02-pavimento-scende',-.25);
  await page.evaluate(()=>{for(let i=0;i<120&&__g.wh.bridge.left<2.7;i++)__g.sim(1/60,1/60);});await shot('02b-pavimento-si-consuma',-.65,.7);
  await page.evaluate(()=>{for(let i=0;i<120&&__g.wh.bridge.left<4;i++)__g.sim(1/60,1/60);});await shot('02c-fratture-nel-vuoto',-.65,.7);
  await page.evaluate(()=>__g.sim(4.8,1/60));
  const open=await page.evaluate(()=>({left:__g.wh.bridge.left,right:__g.wh.bridge.right,state:__g.wh.bridge.state,sister:__g.wh.sorella.state,stats:__g.wh.bridge.stats}));
  assert.equal(open.state,'open');assert.equal(open.left,8);assert.equal(open.right,8);assert.equal(open.sister,'idle','apparitions wait for the spatial event');
  const stars=await page.evaluate(()=>{const s=__g.wh.bridge.group.getObjectByName('abisso-stelle');return{count:s.geometry.attributes.position.count,opacity:s.material.opacity,map:!!s.material.map};});
  assert.ok(stars.count<=700&&stars.opacity>.8&&!stars.map,'the void uses one static starfield and no new image');
  const sharedSky=await page.evaluate(()=>{
    const b=__g.wh.bridge.group.getObjectByName('abisso-cielo-condiviso'),outside=__g.sideFold.landscape.group.getObjectByName('cosmo-cielo-portale'),texture=b.material.uniforms.uTex.value;
    return{samePanorama:texture===outside.material.uniforms.uTex.value,visible:b.visible,brightness:b.material.uniforms.uBrightness.value,depthTest:b.material.depthTest,depthWrite:b.material.depthWrite,dimensions:[texture.image.width,texture.image.height]};
  });
  assert.ok(sharedSky.samePanorama&&sharedSky.visible&&sharedSky.depthTest&&!sharedSky.depthWrite);assert.equal(sharedSky.brightness,.85);assert.deepEqual(sharedSky.dimensions,[2048,1024]);
  const polish=await page.evaluate(()=>{const b=__g.wh.bridge,f=b.group.getObjectByName('abisso-frammenti-sospesi'),s=b.group.getObjectByName('abisso-stelle');return {...b.group.userData.detailStats,stellar:s.userData.celestial,instanceVersion:f.instanceMatrix.version,sharedMap:f.material.map===b.group.children[0].material.map,visible:f.visible};});
  assert.equal(polish.fragments,5);assert.ok(polish.sharedMap&&polish.visible&&polish.crackTriangles>0);assert.equal(polish.stellar.points,700);
  await shot('03-ponte-aperto',-.30);await shot('04-abisso-sinistro',-.80,.85);await shot('05-abisso-destro',-.75,-.85);
  await shot('05b-crepe-sulle-pareti',-.14,Math.PI/2);
  const nebula=await page.evaluate(()=>{const e=__g.wh.bridge.group.userData.presence;return{age:e.age,life:e.uniforms.uPresenceLife.value,opacity:e.mesh.material.opacity,visible:e.mesh.visible,depth:e.mesh.position.y};});assert.ok(nebula.visible&&nebula.opacity>0&&nebula.depth<-17&&nebula.life<.5,'initially a faint, distant nebula');
  const occlusion=await page.evaluate(()=>{
    const g=__g,sky=g.wh.bridge.group.getObjectByName('abisso-cielo-condiviso'),r=g.renderer,gl=r.getContext(),w=r.domElement.width,h=r.domElement.height,yaw=g.player.yaw,pitch=g.player.pitch;
    const draw=()=>{r.render(g.scene,g.camera);const pixels=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);return pixels;};
    g.player.yaw=Math.PI/2;g.player.pitch=0;g.player.update(0,0);g.scene.updateMatrixWorld(true);
    const on=draw();sky.visible=false;const off=draw();sky.visible=true;
    let changed=0;for(let y=Math.floor(h*.45);y<Math.floor(h*.9);y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;if(Math.abs(on[i]-off[i])+Math.abs(on[i+1]-off[i+1])+Math.abs(on[i+2]-off[i+2])>3)changed++;}
    g.player.yaw=yaw;g.player.pitch=pitch;g.player.update(0,0);return{changedWallPixels:changed};
  });assert.equal(occlusion.changedWallPixels,0,'the shared sky never paints over the warehouse wall');
  const after=await page.evaluate(()=>({programs:__g.renderer.info.programs.length,images:__g.renderer.info.memory.textures}));
  assert.equal(imageRequests(),loadedImages,'no image loading during the transformation');
  assert.equal(after.programs,before.programs,'no first-use shader compilation during the transformation');
  assert.equal(after.images,before.images,'no first-use texture uploads during the transformation');
  await page.evaluate(()=>{__g.player.yaw=0;__g.player.pitch=0;__g.sim(.05);});
  const cdp=await context.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:85,y:700}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:1,x:85,y:654}]});
  await page.waitForTimeout(100);const touchStart=await page.evaluate(()=>__g.player.pos.z);await page.evaluate(()=>__g.sim(2.4,1/60));
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  const middle=await page.evaluate(()=>({z:__g.player.pos.z,y:__g.player.pos.y}));assert.ok(middle.z<touchStart-2);assert.equal(middle.y,1.62);
  await shot('07-profondita',-.85,.95);
  await page.evaluate(()=>__g.player.pos.x=-.55);await shot('08-vuoto-stellato',-1.02,Math.PI/2);
  async function rawFaceShot(name){const png=await page.evaluate(()=>{const g=__g;g.renderer.setPixelRatio(1);g.scene.updateMatrixWorld(true);g.camera.updateMatrixWorld(true);g.renderer.render(g.scene,g.camera);return g.renderer.domElement.toDataURL('image/png').split(',')[1];});fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(png,'base64'));}
  const anchoring=await page.evaluate(()=>{
   const g=__g,e=g.wh.bridge.group.userData.presence,u=g.wh.bridge.group.userData.universe,yaw=g.player.yaw,pitch=g.player.pitch;
   g.scene.updateMatrixWorld(true);g.camera.updateMatrixWorld(true);const matrix=e.mesh.matrixWorld.toArray(),age=e.age,point=new g.THREE.Vector3().setFromMatrixPosition(e.mesh.matrixWorld),before=point.clone().project(g.camera);
   g.player.yaw+=.35;g.player.pitch+=.12;g.player.update(0,0);g.scene.updateMatrixWorld(true);g.camera.updateMatrixWorld(true);const after=point.clone().project(g.camera),delta=Math.max(...e.mesh.matrixWorld.toArray().map((v,i)=>Math.abs(v-matrix[i])));
   g.player.yaw=yaw;g.player.pitch=pitch;g.player.update(0,0);g.scene.updateMatrixWorld(true);
   return{worldDelta:delta,projectionShift:before.distanceTo(after),ageDelta:e.age-age,stellarParent:e.mesh.parent===u,faceStrength:e.uniforms.uFaceShadow.value};
  });
  assert.equal(anchoring.worldDelta,0);assert.equal(anchoring.ageDelta,0);assert.ok(anchoring.projectionShift>.05&&anchoring.stellarParent,'camera look changes projection while the cloud stays in the universe');assert.ok(anchoring.faceStrength>0&&anchoring.faceStrength<=.1);
  await page.evaluate(()=>__g.wh.bridge.group.userData.presence.uniforms.uFaceShadow.value=0);await rawFaceShot('08a-nube-senza-ombre');
  await page.evaluate(v=>__g.wh.bridge.group.userData.presence.uniforms.uFaceShadow.value=v,anchoring.faceStrength);await rawFaceShot('08b-nube-ombre-appena-accennate');
  const motion=await page.evaluate(()=>{const g=__g,universe=g.wh.bridge.group.userData.universe,s=g.wh.bridge.group.getObjectByName('abisso-stelle'),entity=g.wh.bridge.group.userData.presence,life=entity.uniforms.uPresenceLife.value,ev=entity.mesh.geometry.attributes.position.version,em=entity.mesh.material.version,localPose=(entity.mesh.updateMatrix(),entity.mesh.matrix.toArray()),angle=universe.rotation.y,version=s.geometry.attributes.position.version,material=s.material.version,p=g.player.pos.clone(),yaw=g.player.yaw,pitch=g.player.pitch;let min=1,max=0;for(let i=0;i<300;i++){g.sim(1/60,1/60);min=Math.min(min,s.material.color.r);max=Math.max(max,s.material.color.r);}return{angle:universe.rotation.y-angle,min,max,buffersUnchanged:version===s.geometry.attributes.position.version,materialUnchanged:material===s.material.version,presence:{lifeBefore:life,lifeAfter:entity.uniforms.uPresenceLife.value,opacity:entity.mesh.material.opacity,anchored:entity.mesh.parent===universe&&(entity.mesh.updateMatrix(),entity.mesh.matrix.toArray().every((v,i)=>Math.abs(v-localPose[i])<1e-9)),buffersUnchanged:ev===entity.mesh.geometry.attributes.position.version,materialUnchanged:em===entity.mesh.material.version},playerMoved:p.distanceTo(g.player.pos),yawChanged:g.player.yaw-yaw,pitchChanged:g.player.pitch-pitch};});
  assert.ok(motion.angle>.05&&motion.max-motion.min>.05,'visible slow rotation and light pulsation');assert.ok(motion.buffersUnchanged&&motion.materialUnchanged);assert.equal(motion.playerMoved,0);assert.equal(motion.yawChanged,0);assert.equal(motion.pitchChanged,0);
  assert.ok(motion.presence.lifeAfter>motion.presence.lifeBefore&&motion.presence.lifeAfter>.8&&motion.presence.buffersUnchanged&&motion.presence.materialUnchanged&&motion.presence.anchored,'a living silhouette gradually emerges without camera intervention or vertex uploads');
  assert.equal(await page.evaluate(()=>__g.wh.bridge.group.getObjectByName('abisso-frammenti-sospesi').instanceMatrix.version),polish.instanceVersion,'fragments need no moving instance uploads');
  await shot('09-stelle-dopo-movimento',-1.02,Math.PI/2);await page.evaluate(()=>__g.player.pos.x=.3);
  await page.evaluate(()=>{__g.player.yaw=0;__g.player.pitch=0;__g.sim(.05);});
  await page.evaluate(()=>__g.sim(.2));assert.equal(await page.evaluate(()=>__g.player.pos.z),middle.z,'release stops on the bridge');
  await page.keyboard.down('KeyD');await page.evaluate(()=>__g.sim(1.8,1/60));await page.keyboard.up('KeyD');
  const edge=await page.evaluate(()=>__g.player.pos.x);assert.ok(edge>.5&&edge<=.730001,'touch player cannot walk off the edge');
  await page.keyboard.down('KeyS');await page.evaluate(()=>__g.sim(.7,1/60));await page.keyboard.up('KeyS');assert.ok(await page.evaluate(()=>__g.player.pos.z)>middle.z+.5);
  await shot('06-sul-ponte',-.35,0);
  await page.keyboard.down('KeyW');await page.evaluate(()=>__g.sim(4.8,1/60));await page.keyboard.up('KeyW');
  await page.evaluate(()=>{for(let i=0;i<600&&__g.wh.bridge.state!=='done';i++)__g.sim(1/60,1/60);});
  const restored=await page.evaluate(()=>({state:__g.wh.bridge.state,left:__g.wh.bridge.left,controller:!__g.wh.bridge.ownsController}));
  assert.equal(restored.state,'done');assert.equal(restored.left,0);assert.ok(restored.controller);
  const aftermath=await page.evaluate(()=>{const g=__g,w=g.wh,p=g.player.pos.clone(),before={quiet:w.afterBridgeQuiet,sister:w.sorella.state,sec:w.sec,opacity:Number(document.getElementById('subtitle').style.opacity)};g.sim(2.5,1/60);return {before,after:{quiet:w.afterBridgeQuiet,sister:w.sorella.state,sec:w.sec,moved:p.distanceTo(g.player.pos)}};});
  assert.ok(aftermath.before.quiet&&aftermath.after.quiet);assert.equal(aftermath.before.sister,'idle');assert.equal(aftermath.after.sister,'idle');assert.equal(aftermath.after.sec,0);assert.equal(aftermath.after.moved,0);assert.equal(aftermath.before.opacity,0);
  const quietZ=await page.evaluate(()=>__g.player.pos.z);await page.keyboard.down('KeyS');await page.evaluate(()=>__g.sim(.45,1/60));await page.keyboard.up('KeyS');assert.ok(await page.evaluate(()=>__g.player.pos.z)>quietZ+.4,'quiet never freezes movement');
  await page.evaluate(()=>__g.sim(3.2,1/60));assert.equal(await page.evaluate(()=>__g.wh.afterBridgeQuiet),false);
  await page.evaluate(()=>{__g.player.pos.set(.3,1.62,-417);__g.player.yaw=0;__g.sim(.05);});
  await page.keyboard.down('KeyA');await page.evaluate(()=>__g.sim(3,1/60));await page.keyboard.up('KeyA');assert.ok(await page.evaluate(()=>__g.player.pos.x)<-3.8,'wall note stays reachable after crossing');
  await page.evaluate(()=>{const g=__g;g.player.pos.set(.3,1.62,-425);g.wh.take('axe');g.wh.openGate();g.sim(.2);});
  assert.equal(await page.evaluate(()=>__g.flags.weapon),'axe');assert.equal(await page.evaluate(()=>__g.wh.state),'open');
  await page.evaluate(()=>{const g=__g;g.player.pos.set(.1,1.62,-435);g.player.yaw=0;g.sim(.1);});
  await page.keyboard.down('KeyW');await page.evaluate(()=>__g.sim(1.8,1/60));await page.keyboard.up('KeyW');
  assert.equal(await page.evaluate(()=>__g.story.current()),'tower');assert.ok(await page.evaluate(()=>!__g.wh.bridge?.ownsController));
  // Let the seamless crossing finish its existing seven-second room cleanup
  // before the test uses the debug route to re-enter the previous room.
  await page.waitForFunction(()=>!__g.wh.group.visible,null,{timeout:15000});
  await page.evaluate(()=>__g.story.goto('warehouse',true));await page.waitForFunction(()=>!__g.story.busy(),null,{timeout:180000});
  assert.equal(await page.evaluate(()=>__g.wh.bridge.state),'idle');assert.equal(await page.evaluate(()=>__g.wh.bridge.left),0);
  assert.equal(await page.evaluate(()=>__g.wh.bridge.group.getObjectByName('abisso-stelle').material.opacity),0,'no stars leak through the reset floor');
  assert.equal(await page.evaluate(()=>__g.wh.bridge.group.userData.universe.rotation.y),0,'motion resets at reentry');
  assert.equal(await page.evaluate(()=>__g.wh.bridge.group.userData.presence.mesh.visible),false);assert.equal(await page.evaluate(()=>__g.wh.bridge.group.userData.presence.age),0);
  assert.equal(await page.evaluate(()=>__g.wh.bridge.group.getObjectByName('abisso-frammenti-sospesi').visible),false);
  await page.evaluate(async()=>{const g=__g,b=g.wh.bridge;await b.prepare();g.say.reset();g.player.pos.set(.3,1.62,-406.5);for(let i=0;i<720&&b.state!=='open';i++)g.sim(1/60,1/60);g.player.pos.z=-417.5;for(let i=0;i<600&&!b.done;i++)g.sim(1/60,1/60);});
  assert.equal(await page.evaluate(()=>__g.wh.afterBridgeQuiet),true);
  await page.evaluate(()=>{__g.player.pos.set(0,1.62,-425.2);__g.player.yaw=0;__g.sim(.05);});
  await page.locator('#pick button[data-w="axe"]').click();
  const actionOverride=await page.evaluate(()=>{__g.sim(.1);return{quiet:__g.wh.afterBridgeQuiet,state:__g.wh.state,weapon:__g.flags.weapon,sec:__g.wh.sec,frozen:__g.player.frozen};});
  assert.equal(actionOverride.quiet,false);assert.equal(actionOverride.state,'taken');assert.equal(actionOverride.weapon,'axe');assert.equal(actionOverride.sec,0,'a deferred sensor scare cannot interrupt the explicit weapon action');assert.equal(actionOverride.frozen,false);
  await enter('&ponte=0');assert.equal(await page.evaluate(()=>__g.wh.bridge),null);
  assert.equal(await page.evaluate(()=>__g.scene.getObjectByName('pozzo-sotto-il-ponte')!=null),false);assert.ok(await page.evaluate(()=>!__g.wh.bridge?.ownsController));
  assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);
  const result={result:'PASS',before,preparedPresence,beginning,open,stars,sharedSky,occlusion,polish,nebula,after,anchoring,motion,middle,edge,restored,aftermath,actionOverride,errors,bad,checks:['real descending floor and anchored props','bevelled rim, continuous cracks and five instanced fragments','richer starfield at the same point budget','preloaded presence pinned to the stellar frame, gaze-independent reveal and subtle shadows','rotation/pulsation without vertex uploads or camera movement','no auto pitch','touch forward, stop, strafe limit and backwards','5.5-second aftermath without automatic scares or movement locks','explicit weapon action cancels quiet and deferred automatic scares','note, weapon and tower path intact','reset and feature flag'],performance:'Software Chromium; Android FPS not measured'};
  fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

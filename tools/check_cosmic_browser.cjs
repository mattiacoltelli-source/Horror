// COSMIC_BASE_URL=http://127.0.0.1:8187/ node tools/check_cosmic_browser.cjs
// Requires an existing HTTP server, Playwright and Chromium. Writes evidence to /tmp.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
let chromium;try{({chromium}=require('playwright'));}catch{({chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}
const base=process.env.COSMIC_BASE_URL||'http://127.0.0.1:8187/';
const evidence=process.env.COSMIC_EVIDENCE||'/tmp/horror-cosmic-evidence';fs.mkdirSync(evidence,{recursive:true});
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,
    args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const context=await browser.newContext({viewport:{width:412,height:915},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
    const page=await context.newPage(),errors=[],bad=[],requests=[];
    page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    page.on('response',r=>{if(r.status()>=400)bad.push([r.status(),r.url()]);});page.on('request',r=>requests.push(r.url()));
    await page.goto(base+'?debug=1&start=piega&piega=0',{waitUntil:'networkidle',timeout:90000});
    await page.locator('#enter').click({timeout:90000});
    await page.waitForFunction(()=>window.__g?.sideFold?.landscape.status.prepared&&document.getElementById('intro').classList.contains('hidden'),null,{timeout:90000});
    const loaded=await page.evaluate(()=>window.__g.sideFold.landscape.status);
    assert.equal(loaded.loaded,true);assert.equal(loaded.error,null);
    await page.evaluate(()=>{
      const g=window.__g;g.hold=true;g.player.pos.set(.1,1.62,-4.5);g.player.yaw=-Math.PI/2;g.player.pitch=0;g.sim(.05);
    });
    const cosmicRequests=()=>requests.filter(u=>/cosmic_lava\.webp|models\/anime\//.test(u));
    assert.equal(new Set(cosmicRequests()).size,6);const preparedRequests=cosmicRequests().length;
    await page.waitForFunction(()=>getComputedStyle(document.getElementById('fade')).opacity==='0',null,{timeout:15000});
    // Both planets were visible through the real tunnel masonry. Check the
    // centre of each obstructed view, with a negative control that restores
    // the old broken depth flag only inside this synchronous test operation.
    const skyOcclusion=[];
    for(const [name,az,el]of [['monumenti',44,15],['colossi',49,9],['panorama',-24,34]]){
      await page.evaluate(({az,el})=>{const g=__g;g.player.pos.set(-.65,1.62,-4.5);g.player.yaw=-Math.PI/2-az*Math.PI/180;g.player.pitch=el*Math.PI/180;g.sim(.05);},{az,el});
      const sample=await page.evaluate(name=>{
        const g=__g,mesh=g.sideFold.landscape.group.getObjectByName(name==='panorama'?'cosmo-cielo-portale':name==='colossi'?'mare-colossi':'mare-monumenti'),renderer=g.renderer,gl=renderer.getContext(),w=renderer.domElement.width,h=renderer.domElement.height,depth=mesh.material.depthTest,order=mesh.renderOrder;
        const target=renderer.getRenderTarget();renderer.setRenderTarget(null);g.scene.updateMatrixWorld(true);
        const draw=()=>{renderer.render(g.scene,g.camera);const pixels=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);return pixels;};
        let hidden,normal,broken;
        try{mesh.visible=false;hidden=draw();mesh.visible=true;normal=draw();mesh.material.depthTest=false;mesh.renderOrder=1000;broken=draw();}
        finally{mesh.visible=true;mesh.material.depthTest=depth;mesh.renderOrder=order;renderer.setRenderTarget(target);}
        let changed=0,negativeControl=0,light=0,count=0;
        for(let y=Math.floor(h*.44);y<h*.56;y++)for(let x=Math.floor(w*.42);x<w*.58;x++){
          const i=(y*w+x)*4,d=(a,b)=>Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);
          changed+=d(normal,hidden)>3;negativeControl+=d(broken,hidden)>3;light+=hidden[i]+hidden[i+1]+hidden[i+2];count++;
        }
        return{depthTest:depth,changed,negativeControl,wallMean:light/(count*3),pixels:count};
      },name);
      assert.equal(sample.depthTest,true);assert.equal(sample.changed,0,'opaque tunnel masonry fully hides '+name);assert.ok(sample.negativeControl>100,'the fixture detects the former '+name+' leak');assert.ok(sample.wallMean>10,'the tested area contains illuminated masonry');skyOcclusion.push({name,...sample});
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await page.screenshot({path:path.join(evidence,'00-occlusion-'+name+'.png')});
    }
    await page.evaluate(()=>{const g=__g;g.player.pos.set(-.8,1.62,-2.8);g.player.yaw=-.94;g.player.pitch=-.13;g.sim(.05);});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await page.screenshot({path:path.join(evidence,'00-ingresso-esterno.png'),timeout:90000});
    await page.evaluate(()=>{const g=__g;g.player.pos.set(.1,1.62,-4.5);g.player.yaw=-Math.PI/2;g.player.pitch=0;g.sim(.05);});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await page.waitForTimeout(250);
    await page.screenshot({path:path.join(evidence,'01-dall-arco.png'),timeout:90000});
    const view=await page.evaluate(()=>{
      const g=window.__g,land=g.sideFold.landscape,floor=g.scene.getObjectByName('cosmo-soglia');floor.geometry.computeBoundingBox();
      return{state:g.sideFold.state,x:g.player.pos.x,visible:land.group.visible,
        skyImage:[land.group.getObjectByName('cosmo-cielo-portale').material.uniforms.uTex.value.image.width,land.group.getObjectByName('cosmo-cielo-portale').material.uniforms.uTex.value.image.height],
        groundImage:[land.groundTexture.image.width,land.groundTexture.image.height],groundMaterial:land.groundMaterial.type,
        lavaImage:[land.group.getObjectByName('cosmo-lava-incandescente').material.map.image.width,land.group.getObjectByName('cosmo-lava-incandescente').material.map.image.height],
        corridorFloor:{map:floor.material.map.image.src,end:floor.geometry.boundingBox.max.x,triangles:floor.geometry.index.count/3},
        calls:g.renderer.info.render.calls,triangles:g.renderer.info.render.triangles};
    });
    assert.equal(view.state,'idle');assert.ok(view.visible&&view.x<1.4);assert.deepEqual(view.skyImage,[1536,640]);
    assert.deepEqual(view.groundImage,[1024,1024]);assert.equal(view.groundMaterial,'MeshLambertMaterial');
    assert.deepEqual(view.lavaImage,[768,768]);
    assert.ok(view.corridorFloor.map.endsWith('/assets/tex/floorA_c.jpg'),'original corridor ground retained');
    assert.ok(Math.abs(view.corridorFloor.end-4)<1e-6&&view.corridorFloor.triangles<=14,'corridor overlay ends at the roof, not across the landscape');
    // Two fingers: joystick forward and a simultaneous right-hand look drag.
    const cdp=await context.newCDPSession(page);
    await page.evaluate(()=>{window.__cosmicRightMove=false;document.body.addEventListener('pointermove',e=>{if(e.clientX>300&&e.clientY<400)window.__cosmicRightMove=true;});});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:85,y:700},{id:2,x:310,y:350}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:1,x:85,y:654},{id:2,x:322,y:344}]});
    await page.waitForFunction(()=>window.__cosmicRightMove,null,{timeout:10000});
    await page.evaluate(()=>window.__g.sim(1.15));
    const before=await page.evaluate(()=>({state:__g.sideFold.state,x:__g.player.pos.x,yaw:__g.player.yaw,pitch:__g.player.pitch}));
    assert.ok(before.x>.9&&before.x<2.02);assert.equal(before.state,'idle');assert.notEqual(before.yaw,-Math.PI/2);
    assert.notEqual(before.pitch,0,'right-hand touch changes pitch');
    await page.evaluate(()=>window.__g.sim(.55));
    assert.equal(await page.evaluate(()=>window.__g.sideFold.state),'explore');
    await page.evaluate(()=>window.__g.sim(.9));
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    const entered=await page.evaluate(()=>({x:__g.player.pos.x,z:__g.player.pos.z,state:__g.sideFold.state,pitch:__g.player.pitch}));
    assert.ok(entered.x>3.3&&entered.x<4.6);assert.equal(entered.state,'explore');
    assert.equal(await page.evaluate(()=>__g.player.pos.y),1.62,'crossing the surface boundary never drops the player');
    assert.equal(entered.pitch,before.pitch,'entering the universe must not raise the view');
    await page.evaluate(()=>window.__g.sim(.2));
    assert.equal(await page.evaluate(()=>window.__g.player.pos.x),entered.x,'release stops walking');
    assert.equal(await page.evaluate(()=>window.__g.player.pitch),entered.pitch,'no automatic pitch drift while exploring');
    const pulse=await page.evaluate(()=>{
      const g=__g,land=g.sideFold.landscape,galaxy=land.group.getObjectByName('cosmo-cielo-portale'),camp=land.group.getObjectByName('cosmo-falo-lontano');
      const sample=()=>({sky:galaxy.material.uniforms.uBrightness.value,lava:land.lava.mesh.material.color.r,flames:land.lava.fire.flames.material.uniforms.uLevel.value,campfire:camp.material.opacity,ground:land.groundMaterial.color.toArray()});
      const samples=[sample()];for(let i=0;i<4;i++){g.sim(.5,1/60);samples.push(sample());}
      const renderer=g.renderer,gl=renderer.getContext(),w=renderer.domElement.width,h=renderer.domElement.height,target=renderer.getRenderTarget(),brightness=galaxy.material.uniforms.uBrightness.value;
      renderer.setRenderTarget(null);const pixels=()=>{renderer.render(g.scene,g.camera);const p=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,p);return p;};let dim,bright;
      try{land.setSkyBrightness(.2);dim=pixels();land.setSkyBrightness(.97);bright=pixels();}finally{land.setSkyBrightness(brightness);renderer.setRenderTarget(target);}
      let groundChangedPixels=0,skyChangedPixels=0;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,d=Math.abs(dim[i]-bright[i])+Math.abs(dim[i+1]-bright[i+1])+Math.abs(dim[i+2]-bright[i+2]);if(d>3){if(y<h*.25)groundChangedPixels++;else if(y>h*.55)skyChangedPixels++;}}
      return{samples,groundChangedPixels,skyChangedPixels};
    });
    assert.ok(Math.max(...pulse.samples.map(v=>v.sky))-Math.min(...pulse.samples.map(v=>v.sky))>.01,'the live sky still pulses');
    for(const v of pulse.samples){assert.equal(v.lava,.85*1.15);assert.equal(v.flames,.85);assert.equal(v.campfire,.85*.8);assert.deepEqual(v.ground,pulse.samples[0].ground);}
    assert.equal(pulse.groundChangedPixels,0,'sky brightness does not modulate the visible ground');assert.ok(pulse.skyChangedPixels>100,'the sky visibly changes');
    await page.waitForTimeout(250);
    await page.screenshot({path:path.join(evidence,'02-paesaggio.png'),timeout:90000});
    const tongues=await page.evaluate(()=>{
      const g=__g,fire=g.sideFold.landscape.lava.fire,gl=g.renderer.getContext(),w=g.renderer.domElement.width,h=g.renderer.domElement.height;
      const pixels=()=>{const a=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a);return a;};
      fire.update(8);g.renderer.render(g.scene,g.camera);const withFire={...g.renderer.info.render},a=pixels();
      fire.flames.visible=false;g.renderer.render(g.scene,g.camera);const without={...g.renderer.info.render},b=pixels();fire.flames.visible=true;
      let changed=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>2)changed++;
      return {count:fire.count,calls:withFire.calls-without.calls,triangles:withFire.triangles-without.triangles,changed};
    });
    assert.equal(tongues.count,18);assert.equal(tongues.calls,1);assert.equal(tongues.triangles,36);
    assert.ok(tongues.changed>0,'distant tongues are visible from the player camera');
    // The enriched celestial layer remains fixed in world orientation when
    // the player looks to either side. Capture through the real player camera.
    const skyDetail=await page.evaluate(()=>{
      const land=__g.sideFold.landscape,get=n=>land.group.getObjectByName(n),stars=get('cosmo-stelle'),dome=get('cosmo-cielo-portale');
      return {starOrientation:stars.quaternion.toArray(),skyOrientation:dome.quaternion.toArray(),world:['mare-monumenti','mare-colossi','mare-pianura','mare-anime-figure','mare-cenere','mare-foschia'].map(n=>{const o=get(n);return [n,!!o&&o.visible,o?.geometry.attributes.position.version];}),error:land.status.error,calls:__g.renderer.info.render.calls,triangles:__g.renderer.info.render.triangles};
    });
    for(const [n,visible,version]of skyDetail.world){assert.ok(visible,n+' present');assert.equal(version,0,n+' never re-uploaded');}
    assert.equal(skyDetail.error,null);assert.ok(skyDetail.calls<48&&skyDetail.triangles<140000,'bounded frame '+JSON.stringify(skyDetail));
    for(const [name,az,el]of [['02d-sinistra',-24,14],['02e-destra',39,14],['02f-alto',14,54]]){
      await page.evaluate(({az,el})=>{__g.player.yaw=-Math.PI/2-az*Math.PI/180;__g.player.pitch=el*Math.PI/180;__g.sim(.05);},{az,el});await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await page.screenshot({path:path.join(evidence,name+'.png')});
    }
    await page.evaluate(()=>{__g.player.yaw=-Math.PI/2-65*Math.PI/180;__g.player.pitch=25*Math.PI/180;__g.sim(.05);});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    await page.screenshot({path:path.join(evidence,'02b-lato-destro.png')});
    await page.evaluate(()=>{__g.player.yaw=-Math.PI/2+55*Math.PI/180;__g.player.pitch=35*Math.PI/180;__g.sim(.05);});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    await page.screenshot({path:path.join(evidence,'02c-campo-stellare-laterale.png')});
    assert.deepEqual(await page.evaluate(()=>__g.sideFold.landscape.group.getObjectByName('cosmo-stelle').quaternion.toArray()),skyDetail.starOrientation);
    assert.deepEqual(await page.evaluate(()=>__g.sideFold.landscape.group.getObjectByName('cosmo-cielo-portale').quaternion.toArray()),skyDetail.skyOrientation);
    await page.evaluate(pitch=>{__g.player.yaw=-Math.PI/2;__g.player.pitch=pitch;__g.sim(.05);},entered.pitch);
    // Free look leaves the galaxy fixed in the sky; it is not a screen overlay.
    const original=await page.evaluate(()=>__g.sideFold.landscape.group.getObjectByName('cosmo-cielo-portale').quaternion.toArray());
    await page.evaluate(()=>{const g=__g;g.player.yaw-=.9;g.sim(.05);});
    assert.deepEqual(await page.evaluate(()=>__g.sideFold.landscape.group.getObjectByName('cosmo-cielo-portale').quaternion.toArray()),original);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await page.screenshot({path:path.join(evidence,'03-cielo-laterale.png'),timeout:90000});
    await page.evaluate(()=>{const g=__g;g.player.yaw=-Math.PI/2+.32;g.player.pitch=-.10;g.sim(.05);});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await page.screenshot({path:path.join(evidence,'04-tronchi-lontani.png'),timeout:90000});
    // Return early through the same physical opening, then re-enter.
    await page.evaluate(pitch=>{__g.player.yaw=-Math.PI/2;__g.player.pitch=pitch;},entered.pitch);
    await page.keyboard.down('KeyS');await page.evaluate(()=>__g.sim(2.2));await page.keyboard.up('KeyS');
    const back=await page.evaluate(()=>({x:__g.player.pos.x,state:__g.sideFold.state}));
    assert.ok(back.x<1.35);assert.equal(back.state,'idle');
    await page.keyboard.down('KeyW');await page.evaluate(()=>__g.sim(2.8));await page.keyboard.up('KeyW');
    // The new short voice window and bounded gaze wait precede the same collapse.
    await page.evaluate(()=>{for(let i=0;i<1500&&__g.sideFold.state==='explore';i++)__g.sim(1/60,1/60);});
    const eventStart=await page.evaluate(()=>({x:__g.player.pos.x,state:__g.sideFold.state,yaw:__g.player.yaw}));
    assert.equal(eventStart.state,'flicker');
    await page.evaluate(()=>{for(let i=0;i<240&&__g.sideFold.state!=='dark';i++)__g.sim(1/60,1/60);__g.sim(.1);});
    const dark=await page.evaluate(()=>({state:__g.sideFold.state,black:document.getElementById('foldfade').style.opacity,lava:__g.sideFold.landscape.lava.mesh.material.color.r,flames:__g.sideFold.landscape.lava.fire.flames.material.uniforms.uLevel.value,campfire:__g.sideFold.landscape.group.getObjectByName('cosmo-falo-lontano').material.opacity}));
    assert.equal(dark.state,'dark');assert.equal(dark.black,'1');assert.equal(dark.lava,0);assert.equal(dark.flames,0);assert.equal(dark.campfire,0);
    await page.evaluate(()=>__g.sim(.6));
    const hidden=await page.evaluate(()=>({visible:__g.sideFold.landscape.group.visible,x:__g.player.pos.x,z:__g.player.pos.z,yaw:__g.player.yaw,state:__g.sideFold.state,souls:['mare-monumenti','mare-anime-figure'].map(n=>__g.sideFold.landscape.group.getObjectByName(n).material.uniforms.uSky.value)}));
    assert.deepEqual(hidden.souls,[0,0],'the sea of souls goes dark too');assert.equal(hidden.visible,false);
    // Il risucchio: dal pianeta si finisce scaraventati nel tunnel, rivolti verso il fondo.
    assert.ok(eventStart.x>2,'the collapse starts out on the planet');assert.ok(Math.abs(hidden.x-.4)<1e-8&&Math.abs(hidden.z+3.2)<1e-8,'thrown back into the tunnel');assert.ok(Math.abs(hidden.yaw-.68)<1e-8,'facing down the tunnel');
    await page.evaluate(()=>__g.sim(2));assert.equal(await page.evaluate(()=>__g.sideFold.state),'done');assert.equal(await page.evaluate(()=>__g.player.frozen),false,'controls are back');
    await page.keyboard.down('KeyW');await page.evaluate(()=>__g.sim(3.5,1/60));await page.keyboard.up('KeyW');
    const returned=await page.evaluate(()=>({x:__g.player.pos.x,z:__g.player.pos.z,state:__g.sideFold.state,visible:__g.sideFold.landscape.group.visible}));
    assert.ok(returned.x<.4&&returned.z<-3.2,'can walk again in the tunnel');assert.equal(returned.visible,false);
    // Regressione della soglia: i passi piccoli non devono restare imprigionati
    // nella fascia tra il corridoio laterale e il limite del tunnel principale.
    const clearance=[];
    for(const fps of [30,60,90,120,240])for(const offset of [-.45,0,.45])for(const angle of [-.3,0,.3]){
      await page.evaluate(({offset,angle})=>{
        const p=__g.player;p.pos.set(1.65,1.62,-4.5+offset);p.yaw=Math.PI/2+angle;p.speedNow=1.55;p.frozen=false;
      },{offset,angle});
      await page.keyboard.down('KeyW');await page.evaluate(fps=>__g.sim(1,1/fps),fps);await page.keyboard.up('KeyW');
      const x=await page.evaluate(()=>__g.player.pos.x);assert.ok(x<.3,`free exit at ${fps} Hz, offset ${offset}, angle ${angle}: ${x}`);
      clearance.push({fps,offset,angle,x});
    }
    await page.evaluate(()=>{const p=__g.player;p.pos.set(1.65,1.62,-4.5);p.yaw=-Math.PI/2;p.speedNow=1.55;});
    await page.keyboard.down('KeyS');await page.evaluate(()=>__g.sim(1,1/120));await page.keyboard.up('KeyS');
    assert.ok(await page.evaluate(()=>__g.player.pos.x)<.3,'backwards exit at 120 Hz');
    for(const x of [1.07,1.08]){
      await page.evaluate(x=>{const p=__g.player;p.pos.set(x,1.62,-3.7);p.yaw=0;p.speedNow=1.55;},x);
      await page.keyboard.down('KeyW');await page.evaluate(()=>__g.sim(1.3,1/120));await page.keyboard.up('KeyW');
      assert.ok(await page.evaluate(()=>__g.player.pos.z)<-5.5,'walking parallel to the main wall remains free');
    }
    await page.evaluate(()=>{const p=__g.player;p.pos.set(1.08,1.62,-2.5);p.yaw=-Math.PI/2;p.speedNow=1.55;});
    await page.keyboard.down('KeyW');await page.evaluate(()=>__g.sim(.5,1/60));await page.keyboard.up('KeyW');
    const wall=await page.evaluate(()=>[__g.player.pos.x,__g.player.pos.z]);
    assert.ok(Math.abs(wall[0]-1.08)<1e-8&&Math.abs(wall[1]+2.5)<1e-8,'solid wall beside the opening remains solid');
    assert.equal(cosmicRequests().length,preparedRequests,'no cosmic asset loading during traversal/effects');
    assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);
    await page.evaluate(()=>__g.sideFold.reset());assert.equal(await page.evaluate(()=>__g.sideFold.landscape.lava.mesh.material.color.r),.85*1.15,'reset restores steady surface brightness');
    const result={result:'PASS',base,loaded,skyOcclusion,view,before,entered,pulse,tongues,skyDetail,back,eventStart,dark,hidden,returned,clearance,errors,bad,
      checks:['visible before entry','assets preloaded','same touch controls','two simultaneous pointers','two-three steps','stop','look','back out','original flicker/blackout/return','no runtime asset fetches','no JS errors'],
      performance:'software Chromium; real Android FPS not measured'};
    fs.writeFileSync(path.join(evidence,'results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

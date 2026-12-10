const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {serve,launch,Session}=require('./visual-qa/browser.cjs');
(async()=>{
 const root=path.resolve(__dirname,'..'),out='/tmp/horror-chapel-monumental-check';for(const dir of['frames','videos'])fs.mkdirSync(path.join(out,dir),{recursive:true});
 const manifest={frames:[],videos:[],errors:[]},server=await serve(root),browser=await launch(),s=new Session(browser,server.base,out,manifest,{maxFrames:5,profile:'base',inspectionQuality:'mid'});
 try{
  await s.open('cinematic','reparto');assert.equal(await s.page.evaluate(()=>__g.chapel.enter()),true);await s.advance(1.3);
  const initial=await s.page.evaluate(()=>{const g=__g,m=g.chapel.monument,box=new g.THREE.Box3().setFromObject(m.statue.group);return{quality:globalThis.__quality,statue:m.statue.status,statueHeight:box.max.y-box.min.y,candles:m.candles.count,live:m.candles.flames.count,roses:m.roses.status,reliefs:m.reliefs.map(r=>r.status),water:m.water.meshes.map(o=>o.userData.reflection),lights:g.scene.children.filter(o=>o.isPointLight&&o.visible&&o.intensity>0).length};});
  assert.equal(initial.quality,'mid');assert.equal(initial.statue.loaded,true);assert.equal(initial.statue.animated,false);assert.ok(initial.statueHeight>30);assert.ok(initial.candles>250&&initial.candles<350);assert.equal(initial.roses.loaded,true);assert.ok(initial.reliefs.every(r=>r.loaded));assert.equal(initial.lights,2);
  await s.pose([15,1.62,-839],0,-.30);await s.advance(.1);
  await s.shot('reflection-presence','monument-test','Presenza nel riflesso');
  const pixels=await s.page.evaluate(()=>{
    const g=__g,r=g.renderer,gl=r.getContext(),w=r.domElement.width,h=r.domElement.height,target=r.getRenderTarget(),water=g.chapel.monument.water.meshes;
    const black=new g.THREE.DataTexture(new Uint8Array([0,0,0,255]),1,1);black.needsUpdate=true;
    const draw=()=>{g.scene.updateMatrixWorld(true);r.render(g.scene,g.camera);const pixels=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);return pixels;};
    const different=(a,b)=>{let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>2)n++;return n;};
    let reflection,ghost,columns,bases;const tex=water.map(m=>m.material.uniforms.uSky.value),columnPositions=water.map(m=>m.material.uniforms.uColumns.value.map(v=>v.clone()));
    try{
      r.setRenderTarget(null);const normal=draw();water[2].material.uniforms.uGhost.value=0;ghost=different(normal,draw());water[2].material.uniforms.uGhost.value=1;
      water.forEach(m=>m.material.uniforms.uSky.value=black);reflection=different(normal,draw());
      water.forEach((m,i)=>m.material.uniforms.uSky.value=tex[i]);
      g.player.pos.set(19,1.62,-815);g.player.yaw=.695;g.player.pitch=-.25;g.player.update(0,0);const withColumns=draw();
      water.forEach(m=>m.material.uniforms.uBaseReflection.value=0);bases=different(withColumns,draw());water.forEach(m=>m.material.uniforms.uBaseReflection.value=1);
      water.forEach(m=>m.material.uniforms.uColumns.value.forEach(v=>v.set(500,500,.01)));columns=different(withColumns,draw());
    }finally{water.forEach((m,i)=>{m.material.uniforms.uBaseReflection.value=1;m.material.uniforms.uSky.value=tex[i];m.material.uniforms.uColumns.value.forEach((v,j)=>v.copy(columnPositions[i][j]));});water[2].material.uniforms.uGhost.value=1;r.setRenderTarget(target);black.dispose();}
    return{reflection,ghost,columns,bases,buffer:[w,h]};
  });
  fs.writeFileSync(path.join(out,'pixels.json'),JSON.stringify(pixels));console.log('Reflection evidence',JSON.stringify(pixels));
  assert.ok(pixels.reflection>100,'the shared star panorama contributes actual reflected pixels');assert.ok(pixels.ghost>15,'a visible presence belongs to the reflection alone');assert.ok(pixels.columns>100,'nearby columns have actual reflected silhouettes');
  assert.ok(pixels.bases>100,'stepped bases contribute real reflected pixels');
  const before=await s.page.evaluate(()=>{const m=__g.chapel.monument;return{matrix:m.candles.flames.instanceMatrix.version,front:m.statue.front.matrix.toArray(),quaternion:m.statue.front.quaternion.toArray(),count:m.candles.flames.count};});
  await s.advance(12);
  const after=await s.page.evaluate(()=>{const m=__g.chapel.monument;return{matrix:m.candles.flames.instanceMatrix.version,front:m.statue.front.matrix.toArray(),quaternion:m.statue.front.quaternion.toArray(),extinction:m.candles.flames.material.uniforms.uE.value};});
  assert.equal(after.matrix,before.matrix);assert.deepEqual(after.front,before.front);assert.deepEqual(after.quaternion,before.quaternion);assert.ok(after.extinction>10);
  await s.page.evaluate(()=>{__g.chapel.resetArt();globalThis.__lowQ=true;});await s.advance(.02);
  const trimmed=await s.page.evaluate(()=>{const m=__g.chapel.monument;return{candles:m.candles.flames.count,water:m.water.meshes.map(o=>o.material.uniforms.uColumnCount.value),extinction:m.candles.extinguishing};});assert.ok(trimmed.candles>=200&&trimmed.candles<before.count);assert.ok(trimmed.water.every(n=>n===2));
  // Return, then inspect the generic cellar wall with its actual lights.
  await s.pose([0,1.62,-801.45],Math.PI,0);await s.advance(.02);await s.page.locator('#act').click();await s.page.evaluate(()=>{let n=0;while(__g.chapel.occupied&&n++<100)__g.__visualStep(1/60);});
  await s.goto('cellar');assert.equal(await s.page.evaluate(()=>__g.cellar.sealedRelief.status.loaded),true);await s.pose([2,1.62,-204.8],-Math.PI/2,.04);await s.advance(.05);await s.shot('cellar-sealed-relief','monument-test','Bassorilievo nella cantina');
  assert.deepEqual(manifest.errors,[]);
  // Every public preset remains excluded from the generic-only chapter. Only
  // menu initialization is swept here; it does not pretend to replay nine games.
  const profiles=['alice','elisa','gabriele','laya','matilde','mati','rebecca','steve','tommy','yana'],page=s.page;
  for(const key of profiles){await page.goto(server.base+'?per='+key+'&debug=1',{waitUntil:'networkidle',timeout:180000});await page.waitForFunction(()=>window.__g,null,{timeout:180000});assert.equal(await page.locator('#cmenu [data-room="chapel"]').count(),0,key);}
  const result={result:'PASS',initial,pixels,trimmed,profiles,checks:['mid quality','real reflected pixels','reflection-only presence','statue stays completely still','candle matrices unchanged','progressive extinction','adaptive instance/ray budget trim without compile','generic cellar relief ready before play','all preset chapter menus'],errors:manifest.errors,limitations:['Desktop Chromium SwiftShader; no physical Android claim.','Profile sweep checks menus, not ten full playthroughs.']};fs.writeFileSync('/tmp/horror-chapel-monumental-check.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }finally{await s.close();await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

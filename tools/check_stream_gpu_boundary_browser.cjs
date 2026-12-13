// Actual exploration thresholds: network look-ahead must not upload/compile
// hidden rooms. Production shader diagnostics are off; debug only exposes QA.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {serve,launch}=require('./visual-qa/browser.cjs');
(async()=>{
 const root=path.resolve(__dirname,'..'),out='/workspace/artifacts/horror-fluidity';fs.mkdirSync(out,{recursive:true});
 const server=await serve(root),browser=await launch(),result={result:'PASS',viewport:[360,804],errors:[],thresholds:[],environment:'Desktop Chromium SwiftShader; explicit preparation calls and functional checks, not Android FPS.'};
 try{
  const c=await browser.newContext({viewport:{width:360,height:804},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await c.addInitScript(()=>localStorage.setItem('ng_quality','mid'));
  const p=await c.newPage();p.on('pageerror',e=>result.errors.push(e.message));
  await p.goto(server.base+'?debug=1&base=1&start=porta',{waitUntil:'networkidle',timeout:180000});
  await p.evaluate(()=>{__g.hold=true;__g.renderer.setPixelRatio(.35);__g.renderer.debug.checkShaderErrors=false;});
  await p.locator('#enter').click({timeout:240000});
  await p.waitForFunction(()=>__g.story.current()==='tunnel'&&!__g.story.busy()&&document.getElementById('intro').classList.contains('hidden'),null,{timeout:240000});
  await p.evaluate(()=>{window.__gpuCalls=[];for(const name of ['initTexture','compileAsync','compile']){const native=__g.renderer[name];__g.renderer[name]=function(...args){__gpuCalls.push(name);return native.apply(this,args);};}});
  const threshold=async(room,z,next)=>{
   await p.evaluate(z=>{__gpuCalls.length=0;__g.player.pos.set(.1,1.62,z);__g.sim(1/120,1/120);},z);
   await p.waitForFunction(id=>__g.assets.peek(id)&&!__g.assets.isPreparing(),next,{timeout:120000});
   await p.evaluate(id=>__g.assets.load(id),next);
   const data=await p.evaluate(({room,next})=>({room,next,calls:[...__gpuCalls],created:__g.assets.stats().rooms.filter(r=>r.created).map(r=>r.id)}),{room,next});
   assert.deepEqual(data.calls,[],'look-ahead must leave GPU preparation to the opaque transition');result.thresholds.push(data);
  };
  await threshold('tunnel',-18.02,'cellar');
  assert.equal(await p.evaluate(()=>!!__g.ward),false,'cellar look-ahead cannot recursively build the medical wing');
  await p.evaluate(()=>__g.story.goto('cellar',true));
  await p.waitForFunction(()=>__g.story.current()==='cellar'&&!__g.story.busy(),null,{timeout:240000});
  result.cellarReady=await p.evaluate(()=>!!__g.ward&&!!__g.morgue);
  assert.equal(result.cellarReady,true,'contiguous medical rooms still prepare before cellar exploration');
  // Both offscreen passes are already prepared when their actual draw runs.
  const variants=await p.evaluate(()=>{const g=__g;g.player.pos.set(-1.3,1.62,-210);g.player.yaw=Math.PI/2;g.player.pitch=.02;g.player.update(0,0);g.scene.updateMatrixWorld(true);const before=g.renderer.info.programs.length,start=performance.now();g.renderer.render(g.scene,g.camera);return{before,after:g.renderer.info.programs.length,renderCallMs:performance.now()-start};});
  assert.equal(variants.after,variants.before,'mirror first gameplay view has no cold shader variant');result.mirror=variants;
  await p.evaluate(()=>__g.story.goto('morgue',true));
  await p.waitForFunction(()=>__g.story.current()==='morgue'&&!__g.story.busy(),null,{timeout:240000});
  await threshold('morgue',-505.02,'warehouse');
  assert.equal(await p.evaluate(()=>__g.wh.escape.prepared),false,'warehouse look-ahead leaves preparation under its transition');
  assert.deepEqual(result.errors,[]);
  fs.writeFileSync(path.join(out,'stream-gpu-boundary.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
  await c.close();
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

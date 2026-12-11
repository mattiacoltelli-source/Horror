// Repeatable desktop render-loop comparison; never an Android benchmark.
const fs=require('node:fs'),path=require('node:path'),{serve,launch}=require('./browser.cjs');
(async()=>{
 const arg=(k,d)=>process.argv.includes(k)?process.argv[process.argv.indexOf(k)+1]:d,root=path.resolve(arg('--root',path.join(__dirname,'../..'))),out=path.resolve(arg('--out','/tmp/chapel-benchmark.json')),quality=arg('--quality','low'),judgement=process.argv.includes('--judgement');
 const server=await serve(root),browser=await launch(),errors=[];try{
  const context=await browser.newContext({viewport:{width:360,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await context.addInitScript(quality=>{localStorage.setItem('ng_quality',quality);},quality);
  await context.route('**/js/main.js',async route=>{const response=await route.fetch(),body=(await response.text()).replace('function frame(now) {','function frame(now) { if(window.__g?.hold){requestAnimationFrame(frame);return;}');await route.fulfill({response,body});});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(server.base+'?base=1&debug=1&start=cappella',{waitUntil:'networkidle',timeout:180000});await page.waitForFunction(()=>window.__g,null,{timeout:180000});await page.locator('#enter').click({timeout:300000});await page.waitForFunction(()=>__g.chapel?.state==='inside',null,{timeout:180000});
  await page.evaluate(quality=>{__g.hold=true;__g.renderer.setPixelRatio({high:1.5,mid:1.15,low:.8}[quality]);},quality);
  const measurements=[];
  for(const [name,p,yaw,pitch]of [['nave',[.1,1.62,-803],0,.22],['altar',[0,1.62,-831],0,.55],['water',[8,1.62,-827],-.5,-.6]]){
   const data=await page.evaluate(async({p,yaw,pitch,judgement})=>{
    const g=__g;g.player.pos.fromArray(p);g.player.yaw=yaw;g.player.pitch=pitch;g.player.update(0,0);g.chapel.resetArt?.();g.chapel.updateView(0,0,g.camera);if(judgement){for(let i=0;i<2400;i++){g.chapel.update(.05,i*.05);const s=g.chapel.monument.sun;if(s.state.phase==='judgement'&&s.wave.scale.x>20)break;}}g.scene.updateMatrixWorld(true);
    let frames=[],submissions=[],last=null,index=0;const r=g.renderer;
    await new Promise(resolve=>{const tick=now=>{g.chapel.update(1/60,index/60);g.lights.update(0,index/60,g.player.pos.z,g.player.pos.x);const start=performance.now();r.render(g.scene,g.camera);const duration=performance.now()-start;if(index>20&&last!==null){frames.push(now-last);submissions.push(duration);}last=now;if(++index<101)requestAnimationFrame(tick);else resolve();};requestAnimationFrame(tick);});
    const stat=a=>{a.sort((x,y)=>x-y);return{mean:a.reduce((x,y)=>x+y,0)/a.length,p50:a[Math.floor(a.length*.5)],p95:a[Math.floor(a.length*.95)],max:a[a.length-1]};};const frame=stat(frames);let triangles=0,meshes=0;g.chapel.group.traverse(o=>{if(o.isMesh){meshes++;triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);}});
    return{frames:frames.length,fps:1000/frame.mean,frameMs:frame,cpuSubmissionMs:stat(submissions),draw:r.info.render.calls,renderedTriangles:r.info.render.triangles,residentTriangles:triangles,meshes,memory:{...r.info.memory},programs:r.info.programs.length,buffer:[r.domElement.width,r.domElement.height],ratio:r.getPixelRatio()};
   },{p,yaw,pitch,judgement});measurements.push({name,position:p,yaw,pitch,...data});
  }
  const result={quality,judgement,viewport:[360,800],root,measurements,errors,limitations:['Desktop Chromium SwiftShader; not Android FPS.','Fixed ratio, static camera, held narrative. 80 measured rAF intervals after 21 warmup frames per pose.','CPU submission includes no synchronous GPU completion call. renderer.info.memory counts objects, not GPU bytes.']};fs.writeFileSync(out,JSON.stringify(result,null,2));console.log(JSON.stringify(result));if(errors.length)process.exitCode=1;
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

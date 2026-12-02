// MORGUE_BASE_URL=http://127.0.0.1:8241/ node tools/check_morgue_lamp_browser.cjs
// Real GLB, real renderer: both opaque scenery and late transparent effects
// behind the glass must be rejected by the lamp's depth, from three angles.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),cp=require('node:child_process');
let chromium;try{({chromium}=require('playwright'));}catch{({chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}
const base=process.env.MORGUE_BASE_URL||'http://127.0.0.1:8241/',out=process.env.MORGUE_EVIDENCE||'/tmp/horror-morgue-lamp';fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 const context=await browser.newContext({viewport:{width:412,height:915},hasTouch:true,isMobile:true,serviceWorkers:'block'}),page=await context.newPage(),errors=[],bad=[];
 await context.addInitScript(()=>localStorage.setItem('ng_quality','mid'));page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('response',r=>{if(r.status()>=400)bad.push([r.status(),r.url()]);});
 await page.goto(base+'?debug=1&per=mati&start=obitorio',{waitUntil:'networkidle',timeout:120000});await page.evaluate(()=>__g.hold=true);await page.locator('#enter').click({timeout:180000});
 await page.waitForFunction(()=>__g.story?.current()==='morgue'&&!__g.story.busy()&&__g.morgue.group.getObjectByName('lampada-obitorio'),null,{timeout:180000});await page.waitForFunction(()=>getComputedStyle(document.getElementById('fade')).opacity==='0');
 const material=await page.evaluate(()=>{
  const g=__g,lamp=g.morgue.group.getObjectByName('lampada-obitorio');window.__lamp=lamp;lamp.traverse(m=>{if(m.isMesh&&m.material.name==='hanging_industrial_lamp_glass')window.__diffuser=m;});
  const m=__diffuser.material;g.morgue.trig=-504.4;g.player.pos.set(0,1.62,-503.2);g.player.yaw=Math.atan2(4.205,3.4);g.player.pitch=.06;g.player.update(0,0);g.sim(6,1/60);g.say.reset();
  return{transmission:m.transmission,opacity:m.opacity,transparent:m.transparent,depthWrite:m.depthWrite,depthTest:m.depthTest,roughness:m.roughness,vertices:__diffuser.geometry.attributes.position.count,triangles:__diffuser.geometry.index.count/3,state:g.morgue.seep.state};
 });
 assert.equal(material.transmission,0);assert.equal(material.opacity,1);assert.equal(material.transparent,false);assert.ok(material.depthWrite&&material.depthTest);assert.equal(material.vertices,329,'the shipped diffuser geometry is retained');assert.equal(material.triangles,398);assert.equal(material.state,'done');
 async function shot(name){await page.waitForTimeout(350);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const file=path.join(out,name+'.png');await page.screenshot({path:file,timeout:60000});return file;}
 async function pose(x,y,z){return page.evaluate(([x,y,z])=>{
  const g=__g,target=new g.THREE.Vector3(0,1.82,-508);g.player.pos.set(x,y,z);const d=target.clone().sub(g.player.pos);g.player.yaw=Math.atan2(-d.x,-d.z);g.player.pitch=Math.atan2(d.y,Math.hypot(d.x,d.z));g.player.update(0,0);g.scene.updateMatrixWorld(true);g.camera.updateMatrixWorld(true);
  const ray=new g.THREE.Raycaster(),mask=[];
  for(let py=250;py<760;py+=3)for(let px=24;px<388;px+=3){ray.setFromCamera(new g.THREE.Vector2((px+.5)/innerWidth*2-1,1-(py+.5)/innerHeight*2),g.camera);const hit=ray.intersectObject(__lamp,true)[0];if(hit?.object===__diffuser)mask.push([px,py]);}
  const hits=new Set(mask.map(([x,y])=>x+','+y)),inside=mask.filter(([x,y])=>[-6,0,6].every(dx=>[-6,0,6].every(dy=>hits.has((x+dx)+','+(y+dy)))));
  window.__lampMask=inside;return inside;
 },[x,y,z]);}
 function magenta(file,mask){return JSON.parse(cp.execFileSync('python3',['-c',"import json,sys; from PIL import Image; im=Image.open(sys.argv[1]).convert('RGB'); pts=json.load(sys.stdin); n=sum(1 for x,y in pts if (lambda p:p[0]>p[1]+30 and p[2]>p[1]+30)(im.getpixel((x,y)))); print(json.dumps({'samples':len(pts),'leaks':n}))",file],{input:JSON.stringify(mask),encoding:'utf8'}));}
 await pose(1.35,1.62,-507.6);await shot('01-lampada-opaca');
 // Restore only the old glass settings as a control: the magenta backdrop must
 // be visible through it, proving the test can detect the reported regression.
 await page.evaluate(async()=>{window.__fixedGlass=__diffuser.material;const m=__fixedGlass.clone();m.transmission=0;m.transparent=true;m.opacity=.45;m.depthWrite=false;m.roughness=.1;m.needsUpdate=true;__diffuser.material=m;await __g.renderer.compileAsync(__g.morgue.group,__g.camera,__g.scene);});await shot('00-vetro-originale');
 await page.evaluate(()=>{const g=__g,d=g.camera.getWorldDirection(new g.THREE.Vector3()),p=new g.THREE.Mesh(new g.THREE.PlaneGeometry(4,4),new g.THREE.MeshBasicMaterial({color:0xff00ff,toneMapped:false,fog:false,depthWrite:true}));p.name='qa-lamp-background';p.position.set(0,1.82,-508).addScaledVector(d,.7);p.quaternion.copy(g.camera.quaternion);p.renderOrder=9;g.scene.add(p);window.__probe=p;});
 const control=magenta(await shot('02-controllo-trasmissione'),await page.evaluate(()=>__lampMask));console.log('Control',JSON.stringify(control));assert.ok(control.leaks>control.samples*.25,'the original clear glass exposes the probe');
 await page.evaluate(()=>{const old=__diffuser.material;__diffuser.material=__fixedGlass;old.dispose();});
 const results=[];
 for(const [name,x,y,z]of [['frontale',1.35,1.62,-507.6],['laterale',1.2,1.62,-508.65],['diagonale',.85,1.62,-507.0]]){
  const mask=await pose(x,y,z);assert.ok(mask.length>100,'glass is in view: '+name);
  await page.evaluate(()=>{const g=__g;__probe.position.set(0,1.82,-508).addScaledVector(g.camera.getWorldDirection(new g.THREE.Vector3()),.7);__probe.quaternion.copy(g.camera.quaternion);});
  for(const transparent of [false,true]){
   await page.evaluate(v=>{__probe.material.transparent=v;__probe.material.depthWrite=!v;__probe.material.needsUpdate=true;},transparent);
   const check=magenta(await shot('03-'+name+(transparent?'-effetti':'-sfondo')),mask);assert.equal(check.leaks,0,name+': nothing behind the diffuser is visible');results.push({name,transparent,...check});
  }
 }
 await page.evaluate(()=>{__g.scene.remove(__probe);__probe.geometry.dispose();__probe.material.dispose();});await pose(1.35,1.62,-507.6);await shot('04-lampada-finale');
 const fixed=await page.evaluate(()=>({frozen:!!__g.player.frozen,fire:__g.morgue.seep.fire.count}));assert.equal(fixed.frozen,false);assert.equal(fixed.fire,18);assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);
 const result={result:'PASS',material,control,results,errors,bad};fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

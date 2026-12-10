#!/usr/bin/env node
// Real camera/lights and native annex controller; generated media stays ignored.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
const {serve,launch,Session}=require('./browser.cjs'),catalog=require('./catalog.cjs');
(async()=>{
 const args=process.argv.slice(2),arg=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
 const root=path.resolve(arg('--root',path.join(__dirname,'../..'))),out=path.resolve(arg('--out',path.join(__dirname,'output','chapel-'+Date.now())));
 if(arg('--profile','base')!=='base')throw Error('La cappella impossibile è riservata alla versione generica: usa --profile base.');
 if(fs.existsSync(path.join(out,'manifest.json')))throw Error('Acquisition exists');for(const d of['frames','videos'])fs.mkdirSync(path.join(out,d),{recursive:true});
 const manifest={schemaVersion:1,tool:'Horror Visual Director',catalogVersion:catalog.version,created:new Date().toISOString(),commit:cp.execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),dirty:!!cp.execFileSync('git',['-C',root,'status','--porcelain'],{encoding:'utf8'}).trim(),seed:catalog.seed,frames:[],videos:[],errors:[],tours:[],limitations:['Inspection poses in actual game lights. Desktop software WebGL, not Android FPS.','Static 2.5D reliefs: authored shading is part of the original images.'],observedByHumanOrAgent:false};
 const server=await serve(root),browser=await launch(),s=new Session(browser,server.base,out,manifest,{maxFrames:30,profile:arg('--profile','base'),reduced:args.includes('--reduced'),inspectionQuality:arg('--quality','high')});
 try{
  await s.open('cinematic','reparto');await s.pose([-.6,1.62,-487.5],Math.PI/2,0);
  await s.shot('chapel-hospital-door','chapel-entry','Piccola porta nel reparto');
  const before=await s.page.evaluate(()=>{const R=__g.ward;return{time:R.t,state:R.state,bend:R.bend.t,far:__g.camera.far,fov:__g.camera.fov};});
  assert.equal(await s.page.evaluate(()=>__g.chapel.enter()),true);await s.advance(1.3);
  assert.equal(await s.page.evaluate(()=>__g.chapel.state),'inside');
  for(const[id,p,yaw,pitch]of[
   ['entrance',[.1,1.62,-803],0,.12],['sky',[.1,1.62,-803],0,.92],
   ['left-columns',[.1,1.62,-814],Math.PI/2,.55],['altar',[0,1.62,-831],0,.22],
   ['altar-close',[0,1.62,-852.3],0,.63],['behind-altar',[14,1.62,-866],.7,.3],
   ['relief',[0,1.62,-831],0,.55],['altar-hands',[0,1.62,-847],0,.23],
   ['left-niche',[-5,1.62,-817],1.23,.74],['right-niche',[5,1.62,-843],-1.23,.74],
   ['sigil',[.1,1.62,-828],0,-.48],
   ['sky-near',[.1,1.62,-814],0,1.15],['sky-middle',[0,1.62,-836],Math.PI/2,1.15],
   ['sky-altar',[0,1.62,-852],0,1.15],
   ['stone-foot',[-9,1.62,-810],Math.PI/2,-.20],['stone-shaft',[-9,1.62,-810],Math.PI/2,.65],
   ['procession',[-12,1.62,-829.5],Math.PI/2,.20],['procession-close',[-18,1.62,-829.5],Math.PI/2,.35],
   ['saint',[15,1.62,-816.5],-Math.PI/2,.35],['floor-aged',[.1,1.62,-819],0,-.8],
   ['soot',[-16,1.62,-839],Math.PI/2,.7],
   ['cosmic-fresco',[12,1.62,-840.5],-Math.PI/2,.24],['wailing-relief',[16,1.62,-861],-Math.PI/2,.4],
   ['gothic-door',[.1,1.62,-802.5],Math.PI,-.12],
   ['sky-blue',[0,1.62,-836],-.576,1.15],['sky-gas',[0,1.62,-836],-2.722,.9],
   ['human-door',[.1,1.62,-804],Math.PI,.10],
  ]){await s.pose(p,yaw,pitch);await s.advance(.05);await s.shot('chapel-'+id,'chapel-room',id,{event:'chapel',eventTime:s.simTime});}
  await s.advance(3);
  const suspended=await s.page.evaluate(()=>({time:__g.ward.t,state:__g.ward.state,bend:__g.ward.bend.t,wardVisible:__g.ward.group.visible,chapelVisible:__g.chapel.group.visible,art:__g.chapel.artStatus,surfaces:__g.chapel.surfaceStatus}));
  assert.equal(suspended.time,before.time);assert.equal(suspended.state,before.state);assert.equal(suspended.bend,before.bend);assert.equal(suspended.wardVisible,false);assert.equal(suspended.chapelVisible,true);assert.equal(suspended.art.loaded,suspended.art.expected);assert.equal(suspended.art.errors.length,0);if(suspended.surfaces){assert.equal(suspended.surfaces.loaded,suspended.surfaces.expected);assert.equal(suspended.surfaces.errors.length,0);}
  manifest.budget=await s.page.evaluate(()=>{let triangles=0,meshes=0,points=0;__g.chapel.group.traverse(o=>{if(o.isMesh){meshes++;triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);}if(o.isPoints)points+=o.geometry.attributes.position.count;});return{triangles,meshes,points,memory:{...__g.renderer.info.memory},programs:__g.renderer.info.programs.length,art:__g.chapel.artStatus,surfaces:__g.chapel.surfaceStatus};});
  await s.pose([0,1.62,-801.45],Math.PI,0);await s.advance(.02);assert.equal(await s.page.locator('#act').isVisible(),true);await s.page.locator('#act').click();
  // Stop on the first returned tick: the next tick legitimately resumes the ward.
  await s.page.evaluate(()=>{let n=0;while(__g.chapel.occupied&&n++<100)__g.__visualStep(1/60);});
  const restored=await s.page.evaluate(()=>({active:__g.chapel.occupied,wardVisible:__g.ward.group.visible,time:__g.ward.t,state:__g.ward.state,bend:__g.ward.bend.t,far:__g.camera.far,fov:__g.camera.fov,pos:__g.player.pos.toArray(),checkpoint:JSON.parse(localStorage.getItem('ng_ckpt')).room}));
  assert.equal(restored.active,false);assert.equal(restored.wardVisible,true);assert.equal(restored.time,before.time);assert.equal(restored.state,before.state);assert.equal(restored.bend,before.bend);assert.equal(restored.far,before.far);assert.equal(restored.fov,before.fov);assert.equal(restored.checkpoint,'ward');
  await s.shot('chapel-returned','chapel-return','Ritorno allo stesso reparto');
  manifest.validation={result:'PASS',before,suspended,restored};manifest.tours.push({mode:'chapel',status:'complete'});
 }finally{await s.close();await browser.close();await server.close();s.save();}
 cp.execFileSync('python3',[path.join(__dirname,'media.py'),out],{stdio:'inherit'});console.log(JSON.stringify({out,validation:manifest.validation,budget:manifest.budget,errors:manifest.errors}));if(manifest.errors.length)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});

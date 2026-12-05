#!/usr/bin/env node
// Repeatable character inspection, using the real game's camera, lights and GLB.
// Debug staging is confined to this local tool. No public game hooks are added.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const {serve,launch,Session}=require('./browser.cjs');
const catalog=require('./catalog.cjs');
async function main(){
 const argv=process.argv.slice(2),arg=(key,fallback)=>argv.includes(key)?argv[argv.indexOf(key)+1]:fallback;
 const root=path.resolve(arg('--root',path.join(__dirname,'../..'))),out=path.resolve(arg('--out',path.join(__dirname,'output','agnese-'+Date.now())));
 if(fs.existsSync(path.join(out,'manifest.json')))throw Error('Acquisition exists');
 fs.mkdirSync(path.join(out,'frames'),{recursive:true});fs.mkdirSync(path.join(out,'videos'),{recursive:true});
 const options={maxFrames:130,profile:arg('--profile','base'),reduced:argv.includes('--reduced')};
 const manifest={schemaVersion:1,tool:'Horror Visual Director',catalogVersion:catalog.version,created:new Date().toISOString(),commit:cp.execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),dirty:cp.execFileSync('git',['-C',root,'status','--porcelain'],{encoding:'utf8'}).trim().length>0,assetSha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'assets/models/agnese/suor-agnese.glb'))).digest('hex'),options,seed:catalog.seed,frames:[],videos:[],errors:[],tours:[],limitations:['Debug inspection using real game lights and unchanged camera projection. Close-up poses are inspection poses, not guaranteed gameplay framing.','Desktop software WebGL, not Android FPS. Silent sampled footage; no audio quality rating.'],observedByHumanOrAgent:false};
 const server=await serve(root),browser=await launch(),s=new Session(browser,server.base,out,manifest,options);
 manifest.browser=browser.version();manifest.driverHashes=Object.fromEntries(['agnese.cjs','browser.cjs'].map(file=>[file,crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,file))).digest('hex')]));
 try{
  await s.open('cinematic','torre');
  // Place the combat actor in the existing tower; preserve its native material,
  // scale and room lights. Hold gameplay only while inspecting anatomy.
  await s.pose([0,1.62,-303],0,0);
  await s.page.evaluate(async()=>{await __g.combat.begin('ahead','',new __g.THREE.Vector3(0,0,-309),60,null,true);});
  await s.advance(.1);await s.page.evaluate(()=>{__g.combat.active=false;});
  for(const [id,p,yaw,pitch] of [
   ['distant',[0,1.62,-300.5],0,0],['full',[0,1.62,-305.5],0,-.12],
   ['face',[0,1.62,-307.7],0,.13],['profile',[1.1,1.62,-308.9],Math.PI/2,.12],
   ['hands',[0,1.62,-307.35],0,-.45],['feet',[0,1.62,-306.5],0,-.55],
  ]){await s.pose(p,yaw,pitch);await s.shot('agnese-'+id,'agnese-anatomy',id,{event:'agnese-anatomy',eventTime:0});}
  manifest.characterBudget=await s.page.evaluate(()=>{
   const meshes=[];__g.combat.mon.traverse(o=>{if(o.isMesh)meshes.push({triangles:(o.geometry.index?.count||o.geometry.attributes.position.count)/3,vertices:o.geometry.attributes.position.count,bones:o.skeleton?.bones.length||0,materials:[].concat(o.material).length});});
   return{meshes,memory:{...__g.renderer.info.memory},programs:__g.renderer.info.programs.length};
  });
  await s.page.evaluate(()=>__g.combat.hideAll());
  if(argv.includes('--anatomy'))manifest.tours.push({mode:'character-anatomy',status:'complete'});
  else if(argv.includes('--feet')){
   await s.pose([0,1.62,-305.5],0,-.6);
   await s.page.evaluate(async()=>{await __g.combat.begin('ahead','',new __g.THREE.Vector3(0,0,-309),60,null,true);__g.combat.canLower=true;__g.combat.calm={end(){}};__g.combat.lower();});
   let previous=0;
   for(const t of[0,.1,.2,.3,.4,.5,.65,.8,1,1.2,1.5]){await s.advance(t-previous);previous=t;await s.shot('agnese-feet-walk-'+String(t).replace('.','_'),'agnese-feet-walk','Piedi · '+t+' s',{event:'agnese-feet-walk',eventTime:t});}
   manifest.tours.push({mode:'character-feet',status:'complete'});
  }
  else if(argv.includes('--details')){
   await s.pose([0,1.62,-306.5],0,.04);
   await s.page.evaluate(async()=>{await __g.combat.begin('ahead','',new __g.THREE.Vector3(0,0,-309),60,null,true);});
   let previous=0;
   for(const t of[0,.12,.24,.4,.7,1,1.35,1.7,2.1,2.6,3,3.15,3.25,3.5,4]){
    if(t>=.24)await s.pose([.55,1.62,-306.5],Math.atan2(.55,2.5),.04);
    await s.advance(t-previous);previous=t;
    await s.shot('agnese-gaze-'+String(t).replace('.','_'),'agnese-gaze','Osservazione · '+t+' s',{event:'agnese-gaze',eventTime:t,actor:await s.page.evaluate(()=>__g.combat.actor?{...__g.combat.actor.state}:null)});
   }
   await s.page.evaluate(()=>{__g.combat.canLower=true;__g.combat.calm={end(){}};__g.combat.lower();});
   previous=0;
   for(const t of[0,.1,.2,.3,.4,.5,.65,.8,1,1.2,1.5]){await s.advance(t-previous);previous=t;await s.shot('agnese-walk-'+String(t).replace('.','_'),'agnese-walk','Avvicinamento · '+t+' s',{event:'agnese-walk',eventTime:t});}
   await s.page.evaluate(()=>{__g.combat.hideAll();__g.scare.abort?.();__g.scare.trigger('ahead','');});
   previous=0;
   for(const t of[0,.94,.96,1.02,1.08,1.14,1.22,1.32,1.38,1.5,2.6]){await s.advance(t-previous);previous=t;await s.shot('agnese-scare-'+String(t).replace('.','_'),'agnese-scare','Finale · '+t+' s',{event:'agnese-scare',eventTime:t});}
   manifest.tours.push({mode:'character-detail',status:'complete'});
  }else{
  // Native combat path and the deliberate gaze signature are sampled at a
  // denser cadence; player position is fixed, never moved by the capture tool.
  await s.pose([0,1.62,-315],Math.PI,0);
  await s.page.evaluate(async()=>{await __g.combat.begin('ahead','',new __g.THREE.Vector3(0,0,-301),21,null,true);});
  let prev=0;
  for(const t of [0,.2,.4,.7,1,1.3,1.7,2.1,2.6,3.2,4.4,4.7,5,5.4,6,8,10,12,16,20,21,21.2,21.4,21.6,21.8,22,22.2,22.4,22.6]){
   await s.advance(t-prev);prev=t;await s.shot('agnese-motion-'+String(t).replace('.','_'),'agnese-motion','Agnese · '+t+' s',{event:'agnese-motion',eventTime:t});
  }
  manifest.tours.push({mode:'character',status:'complete'});
  }
 }finally{await s.close();await browser.close();await server.close();s.save();}
 cp.execFileSync('python3',[path.join(__dirname,'media.py'),out],{stdio:'inherit'});
 console.log('Report:',out,'Frames:',manifest.frames.length,'Errors:',manifest.errors.length);if(manifest.errors.length)process.exitCode=1;
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});

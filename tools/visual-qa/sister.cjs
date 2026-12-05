#!/usr/bin/env node
// Real warehouse lights/camera, fixed poses and a chronological native encounter.
// All staging lives in this offline inspection tool, never in the public game.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const {serve,launch,Session}=require('./browser.cjs'),catalog=require('./catalog.cjs');
async function main(){
 const args=process.argv.slice(2),arg=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
 const root=path.resolve(arg('--root',path.join(__dirname,'../..'))),out=path.resolve(arg('--out',path.join(__dirname,'output','sister-'+Date.now())));
 if(fs.existsSync(path.join(out,'manifest.json')))throw Error('Acquisition already exists');
 for(const d of ['frames','videos'])fs.mkdirSync(path.join(out,d),{recursive:true});
 const options={maxFrames:100,profile:arg('--profile','laya'),reduced:args.includes('--reduced'),inspectionQuality:arg('--quality','high')};
 const manifest={schemaVersion:1,tool:'Horror Visual Director',catalogVersion:catalog.version,created:new Date().toISOString(),commit:cp.execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),dirty:!!cp.execFileSync('git',['-C',root,'status','--porcelain'],{encoding:'utf8'}).trim(),assetSha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'assets/models/sorella.glb'))).digest('hex'),options,seed:catalog.seed,frames:[],videos:[],errors:[],tours:[],limitations:['Anatomy poses are inspection positions in the real warehouse, with its native lighting and projection.','Chronological event capture advances the actual game clock; sampled silent video is not a realtime Android measurement.'],observedByHumanOrAgent:false};
 const server=await serve(root),browser=await launch();
 if(args.includes('--mobile')){const context=browser.newContext.bind(browser);browser.newContext=o=>context({...o,viewport:{width:360,height:804},deviceScaleFactor:1});}
 const s=new Session(browser,server.base,out,manifest,options);
 try{
  await s.open('cinematic','magazzino');
  await s.page.evaluate(async()=>{const S=__g.wh.sorella;await S.load();S.state='off';S.model.position.set(-2,0,-422.5);S.model.rotation.y=0;S.model.visible=true;S.mixer.setTime(0);S.presence?.pose?.('inspect',0);});
  for(const [id,p,yaw,pitch] of[
   ['full',[-2,1.62,-419.2],0,-.17],['face',[-2,1.62,-421.25],0,0],
   ['profile',[-.7,1.62,-422.15],Math.PI/2,0],['hands',[-2,1.62,-420.8],0,-.5],
  ]){await s.pose(p,yaw,pitch);await s.shot('sister-'+id,'sister-anatomy',id,{event:'sister-anatomy',eventTime:0});}
  manifest.characterBudget=await s.page.evaluate(()=>{
   const S=__g.wh.sorella,meshes=[];S.model.traverse(o=>{if(o.isMesh)meshes.push({name:o.name,material:o.material.name,triangles:(o.geometry.index?.count||o.geometry.attributes.position.count)/3,vertices:o.geometry.attributes.position.count,bones:o.skeleton?.bones.length||0,maps:['map','normalMap','emissiveMap'].filter(k=>!!o.material[k])});});return{meshes,sprites:S.sp.length,memory:{...__g.renderer.info.memory},programs:__g.renderer.info.programs.length,variant:S.presence?.variant||'original'};
  });
  if(!args.includes('--anatomy')){
   await s.goto('warehouse');await s.pose([.1,1.62,-407],0,-.65);await s.advance(9);await s.pose([.1,1.62,-420],Math.atan2(3.5,7.5),0);
   let t=0,last=-1,previous='',index=0;
   while(t<=25){
    const state=await s.page.evaluate(()=>{const S=__g.wh.sorella;return{state:S.state,t:S.t,gap:S.gap,presence:S.presence?.phase||null};});
    const dense=['dash','fade'].includes(state.state)||(state.state==='gap'&&state.gap-state.t<.4);
    if(state.state!==previous||t-last>=(dense?.05:.6)){
     await s.shot('sister-motion-'+String(index++).padStart(2,'0'),'sister-motion',`${t.toFixed(2)} s · ${state.state} · ${state.presence||''}`,{event:'sister',eventTime:+t.toFixed(2),actor:state});last=t;previous=state.state;
    }
    if(state.state==='done')break;await s.advance(.05);t+=.05;
   }
  }
  if(args.includes('--verify')){
   const assert=require('node:assert/strict');
   const before=await s.page.evaluate(()=>{const S=__g.wh.sorella;return{state:S.state,visible:S.model.visible,variant:S.presence?.variant,recognized:S.recognizedAt,stats:{...__g.gaze.stats},programs:__g.renderer.info.programs.length};});
   assert.equal(before.state,'done');assert.equal(before.visible,false);assert.equal(before.variant,'laya-sister-1');assert.ok(before.recognized>=0);
   const phases=new Set(manifest.frames.map(f=>f.actor?.presence));for(const p of ['recognize','reach','behind','frozen','approach'])assert.ok(phases.has(p),'captured phase '+p);
   await s.page.evaluate(()=>{const S=__g.wh.sorella;S.reset();S.ambush();});await s.advance(.1);await s.shot('sister-reset','sister-validation','Reset / fallback arma');await s.advance(3);
   assert.equal(await s.page.evaluate(()=>__g.wh.sorella.state),'done');
   assert.equal(await s.page.evaluate(()=>__g.lights?.override??null),null);
   manifest.validation={result:'PASS',nativeEncounter:before,phases:[...phases].filter(Boolean),resetWeaponFallback:true,errors:manifest.errors};
  }
  manifest.tours.push({mode:'sister-character',status:'complete'});
 }finally{await s.close();await browser.close();await server.close();s.save();}
 cp.execFileSync('python3',[path.join(__dirname,'media.py'),out],{stdio:'inherit'});
 console.log(JSON.stringify({out,frames:manifest.frames.length,errors:manifest.errors,budget:manifest.characterBudget}));if(manifest.errors.length)process.exitCode=1;
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});

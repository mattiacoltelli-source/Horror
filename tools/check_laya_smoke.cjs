// node --experimental-vm-modules tools/check_laya_smoke.cjs
// Real encounter/refiner with real Three objects, plus shared profile activation.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),cp=require('node:child_process'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),root=path.resolve(__dirname,'..');
(async()=>{
 const T=await import(pathToFileURL(path.join(root,'vendor/three/three.module.min.js')));
 const gradient={addColorStop(){}},drawing=new Proxy({createImageData(w,h){return{data:new Uint8ClampedArray(w*h*4)};},createRadialGradient(){return gradient;}},{get:(o,k)=>o[k]??(()=>{})});
 const context=vm.createContext({console,document:{createElement:()=>({getContext:()=>drawing})}}),cache=new Map();
 const three=new vm.SyntheticModule(Object.keys(T),function(){for(const[k,v]of Object.entries(T))this.setExport(k,v);},{context});
 async function load(file){if(cache.has(file))return cache.get(file);const m=new vm.SourceTextModule(fs.readFileSync(file,'utf8'),{context,identifier:file});cache.set(file,m);await m.link(s=>s==='three'?three:load(path.resolve(path.dirname(file),s)));return m;}
 const base=await load(path.join(root,'js/events/drain-presence.js')),trial=await load(path.join(root,'js/events/drain-presence-laya.js'));await base.evaluate();await trial.evaluate();
 function make(refine=false,reduced=false){
  let active=true,sounds=0,stops=0;const player={pos:new T.Vector3(.1,1.62,-30),forward:new T.Vector3(0,0,-1)},scene=new T.Scene(),tunnel=new T.Group();scene.add(tunnel);
  const d=base.namespace.createDrainPresence({scene,tunnel,player,reduced,glass:{done:true},lights:{lamps:[{},{},{},{}],lamp(){}},isActive:()=>active,audio:{wind(){sounds++;return{stop(){stops++;}};}}});
  if(refine)trial.namespace.refineLayaDrain(d);
  return{d,player,scene,tunnel,off(){active=false;},counts:()=>({sounds,stops})};
 }
 const old=make(),next=make(true),cloud=d=>d.group.getObjectByName('fumo-istanzato'),eyes=d=>d.group.getObjectByName('occhi-nel-fumo');
 assert.deepEqual(next.d.metrics,old.d.metrics);assert.equal(cloud(next.d).geometry.instanceCount,128);
 for(const[name,attribute]of Object.entries(cloud(old.d).geometry.attributes))assert.deepEqual(cloud(next.d).geometry.attributes[name].array,attribute.array,name+' remains identical');
 assert.equal(cloud(next.d).material.fragmentShader,cloud(old.d).material.fragmentShader);assert.equal(cloud(next.d).material.uniforms.uMap.value,cloud(old.d).material.uniforms.uMap.value,'same shared alpha stamp');
 assert.equal(next.d.group.children.length,2);assert.equal(next.d.grate.parent,next.tunnel);assert.deepEqual(next.d.grate.position.toArray(),old.d.grate.position.toArray());
 const wrapped=next.d.update;assert.equal(trial.namespace.refineLayaDrain(next.d),next.d);assert.equal(next.d.update,wrapped,'idempotent refinement');
 let compiled=0;await next.d.prepare({initTexture(){},async compileAsync(){compiled++;}},new T.PerspectiveCamera());assert.equal(compiled,1);assert.equal(next.d.group.visible,false);
 const shader={uniforms:{},fragmentShader:'#include <map_fragment>\nvoid main(){}'};eyes(next.d).material.onBeforeCompile(shader,{});assert.ok(shader.uniforms.uLayaEyeLoss);assert.ok(shader.fragmentShader.includes('vMapUv.x'));
 const eyeWorld=new T.Vector3();
 const traces=[];
 for(const reduced of[false,true])for(const fps of[5,30,60,120]){
  const a=make(false,reduced),b=make(true,reduced),eye=eyes(b.d);let observed=0,formed=0;
  for(let i=0;i<15*fps&&a.d.state!=='gone';i++){
   if(i>4*fps){a.player.pos.z-=1.55/fps;b.player.pos.z-=1.55/fps;}
   a.d.update(1/fps);b.d.update(1/fps);
   assert.equal(b.d.state,a.d.state);assert.equal(b.d.formed,a.d.formed);assert.equal(b.d.dissolved,a.d.dissolved);assert.equal(b.d.group.visible,a.d.group.visible);
   if(b.d.formed<1)assert.equal(eye.material.opacity,0,'no early red eyes');
   if(b.d.group.visible){
    eye.getWorldPosition(eyeWorld);assert.ok(eyeWorld.distanceTo(new T.Vector3(.38,1.91,-45))<1e-10,'eyes remain anchored in world space');
    if(b.d.state==='formed'&&eye.material.opacity>.2)formed++;
    observed++;
   }
  }
  assert.equal(b.d.state,'gone');assert.ok(formed>0&&observed>0);assert.deepEqual(b.counts(),a.counts());assert.ok(Math.hypot(b.player.pos.x-.3,b.player.pos.z+45)>6);
  traces.push({fps,reduced,formedFrames:formed});
 }
 const stable=make(true);stable.d.update(3.2);stable.d.update(.8);const before=eyes(stable.d).position.toArray();stable.player.pos.x=-1;stable.player.forward.set(1,0,0);stable.d.update(.5);assert.deepEqual(eyes(stable.d).position.toArray(),before);
 stable.off();stable.d.update(.1);assert.equal(stable.d.group.visible,false);assert.equal(stable.counts().stops,1);
 const backward=make(true);backward.d.update(3.2);backward.player.pos.z=-34;backward.d.update(.1);const progress=backward.d.dissolved;backward.player.pos.z=-30;backward.d.update(.1);assert.ok(backward.d.dissolved>=progress);backward.d.update(4);assert.equal(backward.d.state,'gone');
 const reduced=make(true,true);reduced.d.update(3.2);reduced.d.update(1);const u=cloud(reduced.d).material.uniforms;const t=u.uTime.value;reduced.d.update(.6);assert.equal(u.uMotion.value,0);assert.equal(u.uTime.value,t);
 // The existing controller and its shared helpers are untouched.
 for(const file of['js/events/drain-presence.js','js/world/mist-texture.js','js/world/drain-grate.js','js/personal.js','js/render/quality.js'])assert.deepEqual(fs.readFileSync(path.join(root,file)),cp.execFileSync('git',['show','a556a100c95afbf9b5fffc6334d7f099e09922b1:'+file],{cwd:root,maxBuffer:2e6}),file+' stays byte-identical');
 const approved=cp.execFileSync('git',['show','2a9caaac99d1d8f1bbe1b51f2046d5056bf7ca02:js/events/drain-presence-laya.js'],{cwd:root,encoding:'utf8'}),current=fs.readFileSync(path.join(root,'js/events/drain-presence-laya.js'),'utf8');
 const code=s=>s.replace(/^\/\/.*\n/gm,'');assert.equal(code(current),code(approved),'shader and animation code remain identical to the approved Laya version');
 const main=fs.readFileSync(path.join(root,'js/main.js'),'utf8'),gate=main.slice(main.indexOf('const drainFlowReady ='),main.indexOf('// porta laterale',main.indexOf('const drainFlowReady =')));
 const profiles=['','?per=laya','?per=Laya','?per=yana','?per=elisa','?per=alice','?per=rebecca','?per=steve','?per=mati','?per=matilde','?per=tommy','?per=gabriele','?per=Anna'];
 for(const query of profiles){
  const pc=vm.createContext({console,location:{search:query},URLSearchParams}),personal=new vm.SourceTextModule(fs.readFileSync(path.join(root,'js/personal.js'),'utf8'),{context:pc});await personal.link(()=>{throw Error('unexpected personal import');});await personal.evaluate();
  let imports=0,refinements=0;const promise=new Function('PKEY','drainPresence','load',gate.replace('import(','load(')+';return drainFlowReady;')(personal.namespace.PKEY,{},async name=>{imports++;assert.equal(name,'./events/drain-presence-laya.js');return{refineLayaDrain(){refinements++;}};});await promise;
  assert.equal(imports,1,query);assert.equal(refinements,1,query);
 }
 console.log(JSON.stringify({result:'PASS',profiles:profiles.length,traces,instances:128,draws:next.d.metrics.maxDrawCalls,eyesAnchored:true,legacyByteIdentical:true,reducedMotion:true,unchangedTiming:true,approvedCodeIdentical:true,activation:'all profiles'}));
})().catch(error=>{console.error(error);process.exitCode=1;});

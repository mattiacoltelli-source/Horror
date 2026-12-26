// Controller contracts only. Actual GLB/bones and rendered motion have separate
// character and Visual Director checks; these fixtures isolate cancellation.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {pathToFileURL}=require('node:url'),root=path.resolve(__dirname,'..');
(async()=>{
 const THREE=await import(pathToFileURL(path.join(root,'vendor/three/three.module.min.js')));
 const noop=()=>{},audio=new Proxy({}, {get:()=>noop});
 const gradient={addColorStop:noop},drawing={createRadialGradient:()=>gradient,fillRect:noop,createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:noop};
 const classes={add:noop,remove:noop,toggle:noop},fire=new EventTarget();fire.classList=classes;let paused=false;
 const document={createElement:()=>({getContext:()=>drawing}),getElementById:id=>id==='pause'?{classList:{contains:()=>!paused}}:fire};
 const fixture=()=>{const scene=new THREE.Group(),mesh=new THREE.Mesh(new THREE.BoxGeometry(.4,2,.2),new THREE.MeshStandardMaterial({color:0x426658}));scene.add(mesh);return {scene,animations:[]};};
 class GLTFLoader{load(url,done){done(fixture());}loadAsync(){return Promise.resolve(fixture());}}
 const presence=({container})=>{const state={active:false,updates:0,resets:[]};return {state,mixer:{},reset(mode='watch',signature=true){state.active=true;state.resets.push({mode,signature});},update(dt,mode){assert.ok(container.visible,'hidden actors never update');assert.ok(state.active);state.updates++;state.mode=mode;},stop(){state.active=false;}};};
 const player=()=>({pos:new THREE.Vector3(0,1.62,-315),forward:new THREE.Vector3(0,0,1),box:[-7,7,-318,-300],yaw:0,pitch:0,speedNow:0,addShake:noop});
 const lights=()=>({override:null,lamps:[{},{}],lamp:noop,torchKill:noop,torchStutter:noop,setLamps:noop,grade:noop});
 function factory(file,name,extra={}){
  const context=vm.createContext({THREE,console,URLSearchParams,location:{search:'?onda=vecchia'},document,performance:{now:()=>0},matchMedia:()=>({matches:false}),navigator:{},
   setTimeout(){throw Error('character controller must use the game clock');},addEventListener:noop,removeEventListener:noop,GLTFLoader,grimeNun:noop,P:null,whisperTurn:noop,
   createHands:()=>null,createAgneseSmoke:()=>new Proxy({mesh:new THREE.Group(),ready:Promise.resolve(),update:noop,stop:noop,reset:noop},{get:(o,k)=>k in o?o[k]:noop}),getNoiseTexture:()=>null,createEclipseFx:()=>null,CHARGE:3.5,HUSH:.35,createSmokeBurst:()=>new Proxy({mesh:new THREE.Group(),ready:Promise.resolve()},{get:(o,k)=>k in o?o[k]:noop}),loadBoss:()=>Promise.resolve(fixture()),createBossPresence:presence,bladeCut:{available:true,starts:0,t:0,on:false,start(){this.starts++;this.on=true;},stop(){this.on=false;}},...extra});
  const source=fs.readFileSync(path.join(root,file),'utf8').replace(/^import .*;$/gm,'').replace(/\bexport /g,'');
  return vm.runInContext(source+'\n'+name,context,{filename:file});
 }
 // A cancelled async begin must never resurrect the model or take movement.
 let resolveCombat;const pendingCombat=new Promise(resolve=>resolveCombat=resolve),p=player(),camera=new THREE.PerspectiveCamera(68);camera.position.copy(p.pos);
 const combat=factory('js/events/combat.js','createCombat',{loadBoss:()=>pendingCombat})({scene:new THREE.Scene(),camera,player:p,audio,lights:lights(),instab:{set:noop,push:noop},say:noop,flash:new THREE.PointLight(),scare:{trigger:noop},ui:{show:noop,cool:noop,aimAll:noop}});
 const beginning=combat.begin('ahead','ending',new THREE.Vector3(0,0,-301));assert.equal(combat.active,false);assert.equal(combat.starting,true);
 combat.hideAll();resolveCombat(fixture());await beginning;assert.equal(combat.active,false);assert.equal(combat.mon.visible,false);assert.equal(combat.actor.state.active,false);assert.equal(p.speedMul,1);
 await combat.begin('ahead','ending',new THREE.Vector3(0,0,-301));assert.equal(combat.active,true);assert.equal(combat.mon.visible,true);assert.equal(combat.actor.state.resets.at(-1).signature,true);
 combat.startFlicker({x:4,z:-309});for(let i=0;i<40;i++)combat.update(1/60,i/60);
 assert.equal(combat.actor.state.resets.at(-1).signature,false,'teleports do not repeat the signature');
 combat.hideAll();const updates=combat.actor.state.updates;for(let i=0;i<60;i++)combat.update(1/60,i/60);assert.equal(combat.actor.state.updates,updates);assert.equal(combat.actor.state.active,false);
 // The scare is reusable; idle and post-cut frames never tick its skeleton.
 let finishes=0;const sp=player(),sc=lights(),scamera=new THREE.PerspectiveCamera(68);scamera.position.copy(sp.pos);
 const scare=factory('js/events/scare.js','createScare')({scene:new THREE.Scene(),camera:scamera,player:sp,audio,lights:sc,instab:{set:noop},finish:()=>finishes++});await scare.loading;
 scare.update(1);assert.equal(scare.actor.state.updates,0);scare.trigger('ahead','A');scare.update(.95);assert.equal(scare.ent.visible,true);assert.equal(scare.actor.state.resets.at(-1).mode,'scare');
 scare.update(.45);assert.equal(scare.ent.visible,false);assert.equal(sc.override,0);const cutUpdates=scare.actor.state.updates;scare.update(.1);assert.equal(scare.actor.state.updates,cutUpdates);assert.equal(sc.override,0);
 scare.update(1.2);assert.equal(finishes,1);assert.equal(scare.active,false);scare.update(4);assert.equal(finishes,1);
 scare.trigger('behind','B');assert.equal(scare.fired,false);scare.update(.95);assert.equal(scare.ent.visible,true);scare.abort();assert.equal(scare.active,false);assert.equal(scare.ent.visible,false);assert.equal(scare.actor.state.active,false);assert.equal(scamera.fov,68);assert.equal(sp.frozen,false);
 // The Abbess: same scene, but the kill is one sword cut that splits the frozen frame, then black, then the ending — once.
 {let ends=0;const ap=player(),al=lights(),ac=new THREE.PerspectiveCamera(68),cut={available:true,starts:0,t:0,on:false,start(){this.starts++;this.on=true;},stop(){this.on=false;}},sounds=[];ac.position.copy(ap.pos);
  const abbess=factory('js/events/scare.js','createScare',{bladeCut:cut,loadBoss:()=>Promise.resolve({...fixture(),abbess:true})})({scene:new THREE.Scene(),camera:ac,player:ap,audio:new Proxy({}, {get:(_,k)=>k==='sword'?v=>sounds.push(v):noop}),lights:al,instab:{set:noop},finish:()=>ends++});await abbess.loading;
  abbess.trigger('ahead','A');for(let i=0;i<54;i++)abbess.update(1/60);assert.equal(abbess.ent.visible,false,'dark first');assert.deepEqual(sounds,['draw']);
  for(let i=0;i<20;i++)abbess.update(1/60);assert.equal(abbess.ent.visible,true);assert.equal(cut.starts,0);for(let i=0;i<20;i++)abbess.update(1/60);assert.equal(cut.starts,1);assert.equal(cut.on,true);assert.deepEqual(sounds,['draw','cut']);
  for(let i=0;i<60;i++)abbess.update(1/60);assert.equal(cut.on,false);assert.equal(abbess.ent.visible,false);assert.equal(al.override,0);assert.equal(ends,0);for(let i=0;i<120;i++)abbess.update(1/60);assert.equal(ends,1);assert.equal(cut.starts,1);
  abbess.trigger('ahead','B');for(let i=0;i<90;i++)abbess.update(1/60);assert.equal(cut.on,true);abbess.abort();assert.equal(cut.on,false,'abort removes the split frame');assert.equal(abbess.active,false);assert.equal(ac.fov,68);assert.equal(ap.frozen,false);}
 // Abort during the blade's await releases listeners/light and stays aborted.
 let resolveBlade;const pendingBlade=new Promise(resolve=>resolveBlade=resolve),keys=new Set(),bp=player(),bcamera=new THREE.PerspectiveCamera(68),warm=new THREE.PointLight(0xdd8844,12);bcamera.position.copy(bp.pos);let bladeFinishes=0;
 const blade=factory('js/events/lightblade.js','createLightBlade',{loadBoss:()=>pendingBlade,addEventListener:(type,fn)=>keys.add(fn),removeEventListener:(type,fn)=>keys.delete(fn)})({group:new THREE.Group(),camera:bcamera,player:bp,audio,say:noop,warm,finish:()=>bladeFinishes++,z0:-300,text:'alternate'});
 const starting=blade.start();blade.abort();resolveBlade(fixture());await starting;assert.equal(blade.active,false);assert.equal(blade.nun.visible,false);assert.equal(blade.actor.state.active,false);assert.equal(keys.size,0);assert.equal(warm.intensity,12);
 const roots=await blade.prepare();assert.ok(roots.includes(blade.nun));assert.equal(blade.nun.visible,false);
 await blade.start();let body;blade.nun.traverse(o=>{if(o.isMesh)body=o;});assert.equal(body.material.color.getHex(),0x426658,'blade keeps the same material palette');
 for(let i=0;i<180;i++)blade.update(1/60);assert.equal(blade.state,'wait');paused=true;fire.dispatchEvent(new Event('pointerdown'));assert.equal(blade.state,'wait','pause blocks the alternate ending release too');paused=false;fire.dispatchEvent(new Event('pointerdown'));for(let i=0;i<1200;i++)blade.update(1/60);
 assert.equal(blade.state,'done');assert.equal(bladeFinishes,1);assert.equal(blade.active,false);assert.equal(blade.nun.visible,false);assert.equal(blade.actor.state.active,false);assert.equal(keys.size,0);assert.equal(warm.intensity,12);
 // Tower cues follow simulation time, retain the original delays, cancel on
 // leave, and reset on re-entry. No wall-clock timer exists in this fixture.
 const tp=player(),tl=lights(),tcamera=new THREE.PerspectiveCamera(68),towerScene=new THREE.Scene(),towerCombat={active:false,starting:false,prepare:async()=>[],hideAll(){this.active=this.starting=false;},begin(){this.begins++;},begins:0};towerScene.fog=new THREE.FogExp2();let spoken=0;
 const bladeStub={active:false,abort:noop,load:noop,prepare:async()=>[],start:noop};
 const tower=factory('js/events/tower.js','createTower',{createBakedLighting:()=>({install(){},ready:Promise.resolve()}),createBelfry:()=>({group:new THREE.Group(),fixtures:[],ready:Promise.resolve(),update(){}}),createLightBlade:()=>bladeStub,buildRoom:()=>({group:new THREE.Group(),bounds:[-7,7,-318,-300]}),decorTower:()=>new THREE.Group(),createBedroom:()=>({update:noop,light:{release:noop}}),addRoundLamps:()=>[{},{}],patchDecals:noop,burnDecals:noop,aged:noop,addObjectContactShadow:noop,addAtmosphere:noop,addExtras:noop,pedestal:noop,unseenMover:()=>noop,turnToward:noop,ENDINGS:{A:'A',B:'B',BLADE:'alternate'},agneseEnding:v=>v})({scene:towerScene,mats:{},player:tp,camera:tcamera,audio,lights:tl,instab:{set:noop},say:()=>spoken++,flags:{},scare:{abort:noop},finish:noop,warm:new THREE.PointLight(),actBtn:{classList:classes},combat:towerCombat});
 tower.enter();tower.open();tower.update(1,1);assert.equal(spoken,0);assert.equal(towerCombat.begins,0);
 // No update while paused: arbitrary other activity cannot advance these cues.
 await Promise.resolve();assert.equal(tower.fightDelay,1);tower.update(.11,1.11);assert.equal(spoken,1);assert.equal(towerCombat.begins,0);tower.leave();tower.update(20,21.11);assert.equal(towerCombat.begins,0);
 tower.enter();tower.open();tower.update(1.59,1.59);assert.equal(towerCombat.begins,0);tower.update(.02,1.61);assert.equal(towerCombat.begins,1);tower.update(10,11.61);assert.equal(towerCombat.begins,1);
 console.log('Agnese lifecycle PASS: async begin/abort, no hidden actor work, one-off signature, reusable scare, post-cut silence, blade palette/end/cleanup, tower game-clock delays and leave/re-entry cancellation.');
})().catch(error=>{console.error(error);process.exitCode=1;});

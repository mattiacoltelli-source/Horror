// node --experimental-vm-modules tools/check_gaze_director.cjs
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),root=path.resolve(__dirname,'..');
(async()=>{
 const T=await import(pathToFileURL(path.join(root,'vendor/three/three.module.min.js'))),context=vm.createContext({console});
 const three=new vm.SyntheticModule(Object.keys(T),function(){for(const k of Object.keys(T))this.setExport(k,T[k]);},{context});
 const mod=new vm.SourceTextModule(fs.readFileSync(path.join(root,'js/gaze-director.js'),'utf8'),{context});await mod.link(()=>three);await mod.evaluate();
 const camera=new T.PerspectiveCamera(68,360/804,.05,60),director=mod.namespace.createGazeDirector(camera),target=new T.Vector3(0,0,-6),occluders=new T.Group();
 const wall=new T.Mesh(new T.BoxGeometry(2,2,.2),new T.MeshBasicMaterial());wall.position.z=-3;occluders.add(wall);occluders.updateMatrixWorld(true);
 const p=director.probe({target,maxDistance:10,occluders:[occluders]});assert.equal(p.test(.2),false,'real opaque geometry occludes the target');wall.visible=false;assert.equal(p.test(.2),true,'hidden geometry cannot occlude');
 wall.visible=true;wall.material.transparent=true;p.reset();assert.equal(p.test(.2),true,'transparent effects are not opaque obstacles');wall.material.transparent=false;p.reset();
 camera.rotation.y=Math.PI;assert.equal(p.test(.2),false,'behind the viewer');camera.rotation.y=0;camera.rotation.x=Math.PI/3;assert.equal(p.test(.2),false,'vertical view matters');camera.rotation.x=0;wall.visible=false;
 target.x=2;assert.equal(p.test(.2),false,'portrait horizontal FOV is narrower than a horizontal dot cone');camera.aspect=16/9;camera.updateProjectionMatrix();assert.equal(p.test(.2),true,'actual desktop FOV is respected');camera.aspect=360/804;camera.updateProjectionMatrix();
 target.set(0,0,-11);assert.equal(p.test(.2),false,'range');target.set(0,0,-6);
  p.reset();assert.equal(p.test(.01),true);const rays=director.stats.rays;camera.rotation.x=Math.PI/2;assert.equal(p.test(.01),false,'a fast vertical turn revokes cached visibility without waiting');assert.equal(director.stats.rays,rays,'revocation does not add raycasts');camera.rotation.x=0;
 let cues=0;const g=director.gate({probe:p,maxWait:1.5,cue:()=>cues++});
 camera.rotation.y=Math.PI;g.reset();for(let i=0;i<70;i++)assert.equal(g.update(1/60,true),false);assert.equal(cues,1);let fired=0;for(let i=0;i<60;i++)if(g.update(1/60,true))fired++;assert.equal(fired,1);assert.equal(g.state,'fired','unseen event has a bounded fallback');
 for(let i=0;i<120;i++)assert.equal(g.update(1/60,true),false,'no duplicate');
 g.reset();camera.rotation.y=0;assert.equal(g.update(.05,true),false);camera.rotation.y=Math.PI;assert.equal(g.update(.09,true),false,'final fresh sample prevents a cached visibility false positive');
 g.reset();camera.rotation.y=0;assert.equal(g.update(.05,true),false);assert.equal(g.update(.08,true),true,'short stable gaze triggers before the timeout');
 g.reset();camera.rotation.y=Math.PI;g.update(.7,true);g.update(.1,false);assert.equal(g.state,'idle','walking out cancels the pending event');assert.equal(g.update(.1,true),false,'return starts a new bounded wait');
 g.reset();for(let i=0;i<120;i++)g.update(1/60,true,true);assert.equal(g.state,'skipped','an incompatible event is not forced into an overlap');
 g.reset();assert.equal(g.update(0,true),false,'pause cannot start an event');
 p.reset();const before={...director.stats};for(let i=0;i<600;i++)p.test(1/60);assert.ok(director.stats.checks-before.checks<=51,'bounded checks at five Hz');
 const snapshot=JSON.stringify({p:camera.position,q:camera.quaternion,fov:camera.fov});p.test(.2);assert.equal(JSON.stringify({p:camera.position,q:camera.quaternion,fov:camera.fov}),snapshot,'visibility cannot change the camera');
 console.log('Gaze PASS: real FOV/range/opaque occlusion, hidden/transparent exclusions, dwell, fresh commit, timeout, cancellation, reset, duplicates, pause, five-Hz bound and camera freedom.');
})().catch(e=>{console.error(e);process.exitCode=1;});

// node tools/check_scene_preparation.cjs
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
(async()=>{
 const root=path.resolve(__dirname,'..'),THREE=await import(pathToFileURL(path.join(root,'vendor/three/three.module.min.js')).href);
 const source=fs.readFileSync(path.join(root,'js/render/scene.js'),'utf8');
 const {updateVisibleWorldMatrices:update,createScenePreparation:prepare}=new Function(source.replaceAll('export ', '')+';return {updateVisibleWorldMatrices,createScenePreparation};')();
 const scene=new THREE.Scene(),active=new THREE.Group(),inactive=new THREE.Group(),camera=new THREE.PerspectiveCamera(),light=new THREE.PointLight();
 scene.add(active,inactive,camera);active.add(light);inactive.visible=false;
 const geo=new THREE.BoxGeometry(1,1,1),map=new THREE.Texture({width:4,height:4,complete:true}),unloaded=new THREE.Texture({complete:false,width:4,height:4});
 const rt=new THREE.WebGLRenderTarget(4,4),material=new THREE.MeshStandardMaterial({map,normalMap:map,roughnessMap:unloaded});
 const moving=new THREE.Mesh(geo,material),hiddenChild=new THREE.Mesh(geo,material),off=new THREE.Mesh(geo,material);active.add(moving,hiddenChild);inactive.add(off);hiddenChild.visible=false;
 const glassLayer=new THREE.Mesh(geo,material);glassLayer.layers.set(1);active.add(glassLayer);
 scene.updateMatrixWorld(true);active.position.set(3,1,-200);active.rotation.y=.3;moving.position.set(2,.3,-4);hiddenChild.position.set(-1,1,2);inactive.position.z=-500;
 let inactiveUpdates=0;const native=inactive.updateMatrixWorld.bind(inactive);inactive.updateMatrixWorld=(...a)=>{inactiveUpdates++;native(...a);};
 update(scene);assert.equal(inactiveUpdates,0,'Le stanze inattive non aggiornano le matrici');
 const expected=[moving,hiddenChild,camera,light].map(o=>o.matrixWorld.toArray());
 scene.updateMatrixWorld(true);assert.deepEqual([moving,hiddenChild,camera,light].map(o=>o.matrixWorld.toArray()),expected,'Matrici uguali al percorso nativo, inclusi i figli invisibili degli specchi');
 inactive.visible=true;update(scene);assert.equal(off.matrixWorld.elements[14],-500,'Anteprime e rientri aggiornano subito le nuove coordinate');inactive.visible=false;
 const uploaded=[],compiled=[],views=[],parents=[moving.parent,hiddenChild.parent,off.parent];let release;
 const renderer={initTexture:t=>uploaded.push(t),compileAsync:(subset,cam,target)=>{
  assert.equal(Object.getPrototypeOf(target),scene);assert.equal(cam,camera);
  const batch=[];subset.traverse(o=>batch.push(o));assert.ok(batch.length<=4,'driver batches contain at most four objects');compiled.push(...batch);
  const lights=[];target.traverseVisible(o=>{if(o.isLight)lights.push(o);});views.push(lights);
  let extraLights=0;subset.traverseVisible(o=>{if(o.isLight)extraLights++;});assert.equal(extraLights,0,'Lights are never counted twice');
  return new Promise(resolve=>release=resolve);
 }};
 const until=async predicate=>{for(let i=0;i<200&&!predicate();i++)await new Promise(r=>setTimeout(r,0));assert.ok(predicate(),'bounded preparation reaches the expected stage');};
 moving.material.uniforms={reflection:{value:rt.texture}};
 const run=prepare(renderer,scene,camera),first=run();assert.equal(first,run(),'Identical concurrent snapshots share one job');
 assert.equal(compiled.length,0,'Shader submission yields before work');active.visible=false;
 await until(()=>compiled.length===1);assert.equal(compiled[0],moving);assert.deepEqual(views[0],[light],'Delayed compilation keeps the caller light snapshot after visibility is restored');
 assert.deepEqual(uploaded,[map]);assert.deepEqual([moving.parent,hiddenChild.parent,off.parent],parents,'Preparation never reparents objects');
 assert.ok(geo.boundingSphere&&geo.boundingBox,'Bounds are prepared before first visible rendering');release();await first;
 active.visible=true;compiled.length=0;uploaded.length=0;unloaded.image.complete=true;hiddenChild.visible=true;
 const second=run();await until(()=>compiled.length===1);assert.equal(compiled[0],hiddenChild,'An object already prepared in the same conditions is not submitted again');release();await second;assert.deepEqual(uploaded,[unloaded],'Late images receive preparation on the next visit');
 // A different request during a job must be queued, not silently discarded.
 compiled.length=0;views.length=0;material.needsUpdate=true;   // new material version: both must be submitted again
 const third=run();active.visible=false;inactive.visible=true;const fourth=run();assert.notEqual(third,fourth,'Different object/light snapshots retain both jobs');
 await until(()=>compiled.length===2);release();await third;await until(()=>compiled.length===3);assert.equal(compiled[2],off);assert.deepEqual(views[0],[light]);assert.deepEqual(views[1],[]);release();await fourth;
 // Evicting a texture must invalidate the warm-up cache even if its version
 // is unchanged; revisits upload it cooperatively before the next reveal.
 inactive.visible=false;active.visible=true;hiddenChild.visible=false;compiled.length=0;uploaded.length=0;map.dispose();geo.dispose();
 const revisit=run();await until(()=>compiled.length===1);assert.equal(compiled[0],moving,'an evicted geometry is prepared again');release();await revisit;assert.deepEqual(uploaded,[map],'disposed texture is prepared again without a new version');
 // All batches reach the driver before the first one completes: phones link programs on several threads.
 {const crowd=new THREE.Group(),releases=[],seen=[];for(let i=0;i<10;i++)crowd.add(new THREE.Mesh(geo,new THREE.MeshBasicMaterial()));
  let drawn=0;const parallel=prepare({initTexture(){},compileAsync(subset){let n=0;subset.traverse(()=>n++);seen.push(n);return new Promise(r=>releases.push(r));}},scene,camera,{firstDraw:(r,s,c,batch)=>drawn+=batch.length});
  const job=parallel({roots:[crowd]});await until(()=>seen.length===3);assert.deepEqual(seen,[4,4,2]);assert.equal(drawn,0,'no draw before its program is linked');releases.forEach(r=>r());await job;assert.equal(drawn,10);
  await parallel({roots:[crowd]});assert.equal(seen.length,3);assert.equal(drawn,10,'a settled group costs nothing the second time');}
 inactive.visible=false;assert.equal(scene.children.includes(inactive),true);assert.equal(inactive.visible,false);
 // Compile the actual offscreen variant without holding the target binding
 // across a driver wait; the main loop can draw between preparation slices.
 const screen={name:'live frame'},offscreen=new THREE.WebGLRenderTarget(8,8);let current=screen,finishTarget,submitted=false;
 const targeted=prepare({initTexture(){},getRenderTarget:()=>current,setRenderTarget:t=>{current=t;},compileAsync(){
  assert.equal(current,offscreen,'reflection shader submission uses the real render target');submitted=true;
  return new Promise(resolve=>finishTarget=resolve);
 }},scene,camera,{renderTarget:offscreen});
 const targetJob=targeted();await until(()=>submitted);assert.equal(current,screen,'live target restored before asynchronous shader completion');finishTarget();await targetJob;
 assert.equal(current,screen);assert.equal(moving.parent,active);
 console.log('Scene PASS: matrices, bounded shader submissions, light snapshots, queued variants, image versions, bounds, offscreen shader variants, target restoration and untouched parenting.');
})().catch(e=>{console.error(e.message);process.exit(1);});

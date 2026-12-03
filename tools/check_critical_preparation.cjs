// Verify cooperative preparation against the actual pre-change bend geometry.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),root=path.resolve(__dirname,'..');
(async()=>{
 const THREE=await import(pathToFileURL(path.join(root,'vendor/three/three.module.min.js')));
 const load=(source,extra={})=>new Function('THREE','yieldPreparation',source.replace(/^import .*;$/gm,'').replace(/\bexport /g,'')+';return createBend;')(THREE,extra.yieldPreparation);
 const before=load(cp.execFileSync('git',['show','82137d4:js/world/bend.js'],{cwd:root,encoding:'utf8'})),after=load(fs.readFileSync(path.join(root,'js/world/bend.js'),'utf8'),{yieldPreparation:()=>{yields++;return Promise.resolve();}});let yields=0,compiles=0;
 const setup=make=>{const group=new THREE.Group(),mesh=new THREE.Mesh(new THREE.BoxGeometry(3,2,18,8,4,36),new THREE.MeshStandardMaterial());mesh.position.set(.4,1,-9);group.add(mesh);const bend=make({group,z0:0,camera:new THREE.PerspectiveCamera(),lights:{},compile:async()=>{compiles++;}});return{group,mesh,bend};};
 const old=setup(before),next=setup(after);old.bend.refresh();const original=next.mesh.geometry;
 const hiddenPiece=new THREE.Mesh(new THREE.BoxGeometry(1,1,3),new THREE.MeshBasicMaterial());hiddenPiece.visible=false;next.group.add(hiddenPiece);
 const first=next.bend.prepare();assert.equal(next.bend.prepare(),first,'concurrent geometry jobs share one promise');assert.equal(next.bend.refresh(),0,'sync fallback cannot rebake an in-flight mesh');assert.equal(next.mesh.geometry,original,'partial work never replaces the live geometry');await first;
 assert.ok(yields>10);assert.equal(compiles,1);assert.equal(next.bend.prepared,true);
 for(const [name,a]of Object.entries(old.mesh.geometry.attributes))assert.deepEqual(next.mesh.geometry.attributes[name].array,a.array,'bit-identical final geometry: '+name);
 await next.bend.prepare();assert.equal(compiles,1,'ready geometry is not compiled again');
 hiddenPiece.visible=true;await next.bend.prepare();assert.equal(hiddenPiece.userData.bent,true,'a newly visible piece receives geometry preparation');assert.equal(compiles,2);
 const extra=new THREE.Mesh(new THREE.BoxGeometry(1,1,2),new THREE.MeshBasicMaterial());next.group.add(extra);await next.bend.prepare();assert.equal(compiles,3,'late geometry receives one new preparation');assert.equal(extra.userData.bent,true);
 // Capture real texture versions, sharing and hidden-root selection. One
 // upload per scheduled continuation, without making a root visible.
 const sceneSource=fs.readFileSync(path.join(root,'js/render/scene.js'),'utf8'),tasks=[],uploaded=[],compiled=[];
 const prepare=new Function('setTimeout',sceneSource.replace(/\bexport /g,'')+';return createScenePreparation;')((fn)=>tasks.push(fn));
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(),hidden=new THREE.Group();hidden.visible=false;scene.add(hidden);
 for(let i=0;i<8;i++)hidden.add(new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial({map:new THREE.Texture({width:4,height:4})})));
 hidden.children[7].visible=false;
 const renderer={initTexture:t=>uploaded.push(t),compileAsync(subset){subset.traverse(o=>compiled.push(o));return Promise.resolve();}};
 const run=prepare(renderer,scene,camera);
 const finish=async job=>{
  let done=false;job.then(()=>done=true);
  for(let i=0;i<1000&&!done;i++){
   await Promise.resolve();
   if(tasks.length){const before=uploaded.length;tasks.shift()();await Promise.resolve();assert.ok(uploaded.length-before<=1,'one upload per continuation');}
  }
  assert.ok(done,'bounded scheduled preparation completes');
 };
 const job=run({roots:[hidden]});assert.equal(uploaded.length,0);assert.equal(compiled.length,0);assert.equal(hidden.visible,false);
 await finish(job);assert.equal(compiled.length,7);assert.equal(uploaded.length,7);await run();assert.equal(uploaded.length,7);assert.equal(hidden.visible,false);
 const actor=new THREE.SkinnedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial()),bone=new THREE.Bone();actor.add(bone);actor.bind(new THREE.Skeleton([bone]));actor.visible=false;
 const actorJob=run({extraRoots:[actor]});assert.ok(actor.skeleton.boneTexture,'bone texture allocated before first appearance');assert.equal(actor.visible,false);await finish(actorJob);assert.equal(uploaded.length,8);const boneTexture=actor.skeleton.boneTexture;await finish(run({extraRoots:[actor]}));assert.equal(actor.skeleton.boneTexture,boneTexture);assert.equal(uploaded.length,8,'unchanged skeleton texture is not uploaded twice');
 const storySource=fs.readFileSync(path.join(root,'js/story.js'),'utf8').replace(/^import .*;$/gm,'').replace(/\bexport /g,'');
 const makeStory=new Function('document','ROOM_LINES','personalRoom','stopWhispers',storySource+';return createStory;')({getElementById:()=>({style:{}})},{},()=>{},()=>{});
 const tower={group:{visible:false},ready:Promise.resolve()},warehouse={group:{visible:true}};let complete,views=[];
 const story=makeStory({getTower:()=>tower,getWh:()=>warehouse,getWard:()=>null,prepare:()=>{views.push([tower.group.visible,warehouse.group.visible]);return new Promise(resolve=>complete=resolve);}});
 const warming=story.warm('tower');await Promise.resolve();assert.deepEqual(views,[[true,false]],'compile includes the tower after the preceding room disappears');assert.equal(tower.group.visible,false,'preview visibility is restored before yielding');assert.equal(warehouse.group.visible,true);complete();for(let i=0;i<4;i++)await Promise.resolve();assert.deepEqual(views,[[true,false],[true,true]],'compile also includes both rooms and their actual lights');assert.equal(tower.group.visible,false);assert.equal(warehouse.group.visible,true);complete();await warming;await story.warm('unknown');
 console.log(JSON.stringify({result:'PASS',yieldSlices:yields,geometry:'bit-identical to 82137d4',uploads:8,uploadsPerContinuation:1,concurrentPreparation:'deduplicated',hiddenRoots:'stay hidden',skeleton:'prepared once before appearance',preview:'both-room light snapshot, restored before yielding'}));
})().catch(e=>{console.error(e);process.exitCode=1;});

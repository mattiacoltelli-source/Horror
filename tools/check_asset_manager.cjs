// Real Three resources: lazy creation, shared ownership, cooperative eviction,
// loading barriers, interrupted deletion and cached revisits.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const root=path.resolve(__dirname,'..'),THREE=await import(path.join(root,'vendor/three/three.module.min.js'));
 const {createAssetManager:create,cloneAssetModel}=new Function(fs.readFileSync(path.join(root,'js/asset-manager.js'),'utf8').replaceAll('export ','')+';return {createAssetManager,cloneAssetModel};')();
 const rig=new THREE.Group(),joint=new THREE.Bone(),skin=new THREE.SkinnedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial());skin.add(joint);rig.add(skin);skin.bind(new THREE.Skeleton([joint]));rig.updateMatrixWorld(true);
 const cloned=cloneAssetModel(rig),copy=cloned.children[0];assert.notEqual(copy.skeleton,skin.skeleton);assert.equal(copy.skeleton.bones[0],copy.children[0]);assert.notEqual(copy.skeleton.bones[0],joint);assert.equal(copy.geometry,skin.geometry);assert.equal(copy.material,skin.material);copy.skeleton.bones[0].position.y=3;assert.equal(joint.position.y,0,'rigged prop clone cannot point at/mutate source bones');
 const scene=new THREE.Scene(),lm=new THREE.LoadingManager();let created=0,invalidated=0;
 const m=create({scene,loadingManager:lm}),shared=new THREE.Texture({width:4,height:4}),unique=new THREE.Texture({width:4,height:4}),rt=new THREE.WebGLRenderTarget(4,4);
 const dispose=new Map();for(const t of [shared,unique,rt.texture])t.addEventListener('dispose',()=>dispose.set(t,(dispose.get(t)||0)+1));
 const make=(tex,extra=0)=>{created++;const group=new THREE.Group();group.visible=false;scene.add(group);group.add(new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial({map:tex})));for(let i=0;i<extra;i++)group.add(new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial()));return{group,state:{choice:'red'},invalidate(){invalidated++;}};};
 m.register('a',()=>{const r=make(unique,40);r.group.add(new THREE.Mesh(new THREE.BoxGeometry(),new THREE.ShaderMaterial({uniforms:{sky:{value:shared},reflection:{value:rt.texture}}})));return r;});
 m.register('b',()=>make(shared));m.register('unused',()=>make(unique));
 assert.equal(created,0);const a=m.get('a'),b=m.get('b');assert.equal(created,2);assert.equal(m.get('a'),a);m.keep(['b']);b.group.visible=true;
 a.group.visible=true;await m.trim();assert.equal(dispose.size,0,'preceding visible preview is retained');a.group.visible=false;
 let unlock;const hold=m.protect(()=>new Promise(r=>unlock=r));await m.trim();assert.equal(dispose.size,0,'in-flight warm-up pins resources');unlock();await hold;
 await m.trim();assert.equal(dispose.get(unique),1);assert.equal(dispose.get(shared),undefined,'live shared panorama survives');assert.equal(dispose.get(rt.texture),undefined,'render target belongs to its controller');assert.equal(m.stats().rooms.find(r=>r.id==='a').resident,false);
 assert.equal(m.get('a'),a,'CPU controller/data is reused');assert.equal(invalidated,1);assert.equal(a.state.choice,'red');m.keep(['a']);a.group.visible=true;b.group.visible=false;await m.trim();assert.equal(dispose.get(shared),undefined,'shared uniform texture is protected by the restored room');
 a.group.visible=false;m.keep([]);await m.trim();assert.equal(dispose.get(unique),2,'reuploaded resources can retire again');assert.equal(dispose.get(shared),1);
 lm.itemStart('slow');let done=false;const loading=m.load('b').then(()=>done=true);await new Promise(r=>setTimeout(r,10));assert.equal(done,false);lm.itemError('slow');lm.itemEnd('slow');await loading;assert.equal(done,true,'failed optional load releases the barrier');assert.equal(m.stats().pending,0);
 let loads=0;const [asset1,asset2]=await Promise.all([m.cached('lamp',async()=>{loads++;return{};}),m.cached('lamp',()=>{throw Error('duplicate');})]);assert.equal(loads,1);assert.equal(asset1,asset2);
 await m.cached('broken',()=>Promise.reject(Error('missing'))).catch(()=>{});await m.cached('broken',async()=>{loads++;});assert.equal(loads,2,'failed cache entries allow retry');
 let finishWarm;const warming=m.prefetch('a',()=>new Promise(r=>finishWarm=r));while(!finishWarm)await new Promise(r=>setTimeout(r,0));let joined=false;const joining=m.load('a').then(()=>joined=true);await new Promise(r=>setTimeout(r,5));assert.equal(joined,false,'entry joins an in-flight look-ahead job');finishWarm();await warming;await joining;
 const pf=m.prefetch('a');assert.equal(m.prefetch('a'),pf,'duplicate queued prefetch is shared');await pf;assert.equal(created,2,'no unrelated factory has run');
 // A new room/prepare lease between deletion slices cancels the stale plan.
 const stage=new THREE.Scene();let resume,yields=0;const slow=create({scene:stage,idle:()=>{yields++;return new Promise(r=>resume=r);}});const g=new THREE.Group();g.visible=false;stage.add(g);let deleted=0;
 for(let i=0;i<30;i++){const geo=new THREE.BoxGeometry();geo.addEventListener('dispose',()=>deleted++);g.add(new THREE.Mesh(geo,new THREE.MeshBasicMaterial()));}
 slow.register('retired',()=>({group:g}));slow.get('retired');const trimming=slow.trim();assert.ok(yields>0);const partial=deleted;slow.keep(['retired']);resume();await trimming;assert.equal(deleted,partial,'room requested during a yield stops further deletion');assert.equal(slow.stats().rooms[0].resident,true,'interrupted retirement can be prepared again');
 console.log('Asset manager PASS: lazy factories, load/error barriers, shared textures/uniforms, visible previews, preparation leases, bounded deletion, interrupted eviction and state-preserving revisits.');
})().catch(error=>{console.error(error);process.exitCode=1;});

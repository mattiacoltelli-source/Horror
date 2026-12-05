// node --experimental-vm-modules tools/check_sister_presence.cjs
// Real shipped skeleton, mesh and clips. Image decoding alone is omitted;
// the complementary Playwright inspection uses the original packed textures.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {pathToFileURL}=require('node:url'),root=path.resolve(__dirname,'..');
(async()=>{
 const THREE=await import(pathToFileURL(path.join(root,'vendor/three/three.module.min.js'))),context=vm.createContext({console,TextDecoder,TextEncoder,URL,ArrayBuffer,Uint8Array,DataView,performance,setTimeout,clearTimeout,self:{URL}});
 const synthetic=v=>new vm.SyntheticModule(Object.keys(v),function(){for(const[k,x]of Object.entries(v))this.setExport(k,x);},{context});
 const three=synthetic(THREE),utils=new vm.SourceTextModule(fs.readFileSync(path.join(root,'vendor/three/utils/BufferGeometryUtils.js'),'utf8'),{context});await utils.link(()=>three);await utils.evaluate();
 const loader=new vm.SourceTextModule(fs.readFileSync(path.join(root,'vendor/three/loaders/GLTFLoader.js'),'utf8'),{context});await loader.link(n=>n==='three'?three:utils);await loader.evaluate();
 const bytes=fs.readFileSync(path.join(root,'assets/models/sorella.glb'));
 assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),'599292cec0d16dd567a073d0f44b54c5a50b71866c15146cc99288d6d5223f9b','shared GLB unchanged');
 const size=bytes.readUInt32LE(12),g=JSON.parse(bytes.subarray(20,20+size)),bin=bytes.subarray(28+size);
 delete g.images;delete g.textures;for(const m of g.materials){delete m.normalTexture;delete m.emissiveTexture;delete m.pbrMetallicRoughness.baseColorTexture;}
 let json=Buffer.from(JSON.stringify(g));json=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);const header=Buffer.alloc(20);header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+bin.length,8);header.writeUInt32LE(json.length,12);header.writeUInt32LE(0x4e4f534a,16);const bh=Buffer.alloc(8);bh.writeUInt32LE(bin.length);bh.writeUInt32LE(0x004e4942,4);const raw=Buffer.concat([header,json,bh,bin]);
 const parse=()=>new Promise((res,rej)=>new loader.namespace.GLTFLoader().parse(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'',res,rej));
 const module=new vm.SourceTextModule(fs.readFileSync(path.join(root,'js/events/sister-presence.js'),'utf8'),{context});await module.link(()=>three);await module.evaluate();const create=module.namespace.createSisterPresence;
 const original=await parse(),refined=await parse(),meshes=[];refined.scene.traverse(o=>{if(o.isMesh)meshes.push(o);});
 const geometry=meshes.map(o=>({mesh:o,indices:o.geometry.index.array.slice(),positions:o.geometry.attributes.position.array.slice(),uvs:o.geometry.attributes.uv.array.slice(),weights:o.geometry.attributes.skinWeight.array.slice(),joints:o.geometry.attributes.skinIndex.array.slice(),map:o.material.map}));
 const skin=meshes.find(o=>o.material.name==='skin_game').material,actor=create({root:refined.scene,skin});
 assert.equal(create({root:refined.scene,skin}),actor,'refinement cannot run twice');
 let triangles=0,maxDisplacement=0;
 for(const r of geometry){const g=r.mesh.geometry;triangles+=g.index.count/3;assert.deepEqual(g.index.array,r.indices);assert.deepEqual(g.attributes.uv.array,r.uvs);assert.equal(r.mesh.material.map,r.map);
  for(let i=0;i<r.positions.length/3;i++)if(r.positions[i*3+1]<1.38||r.mesh.material.name!=='skin_game')for(let k=0;k<4;k++){assert.equal(g.attributes.skinIndex.getComponent(i,k),r.joints[i*4+k]);assert.equal(g.attributes.skinWeight.getComponent(i,k),r.weights[i*4+k]);}
  assert.ok([...g.attributes.position.array,...g.attributes.normal.array].every(Number.isFinite));
  for(let i=0;i<r.positions.length;i+=3)maxDisplacement=Math.max(maxDisplacement,Math.hypot(g.attributes.position.array[i]-r.positions[i],g.attributes.position.array[i+1]-r.positions[i+1],g.attributes.position.array[i+2]-r.positions[i+2]));
 }
 assert.equal(meshes.length,6);assert.equal(triangles,19828);assert.ok(maxDisplacement<.14,'bounded head/jaw refinement: '+maxDisplacement);assert.equal(skin.emissiveIntensity,.025);
 actor.reveal(0,9);assert.ok(skin.color.r>.4,'distant silhouette remains readable');actor.reveal(0,1.5);assert.ok(Math.abs(skin.color.r-.16)<1e-6,'close approach preserves the subdued face');actor.reset();
 const bones=new Map();refined.scene.traverse(b=>{if(b.isBone)bones.set(b.name,b);});assert.equal(bones.size,42);
 actor.pose('inspect',0);refined.scene.updateMatrixWorld(true);
 const skinFixture=geometry.find(r=>r.mesh.material.name==='skin_game'),jawPoint=new THREE.Vector3();let jawMin=Infinity,jawMax=-Infinity,jawCount=0;
 for(let i=0;i<skinFixture.positions.length/3;i++)if(skinFixture.positions[i*3+1]<1.515&&skinFixture.positions[i*3+2]>.38){skinFixture.mesh.getVertexPosition(i,jawPoint);jawMin=Math.min(jawMin,jawPoint.y);jawMax=Math.max(jawMax,jawPoint.y);jawCount++;}
 assert.ok(jawCount>150);assert.ok(jawMin>1.50&&jawMax-jawMin<.06,'the entire closed jaw, including its top ring, stays attached: '+[jawMin,jawMax]);
 for(const n of ['head','jaw','handL','handR','uparmL','f0aL','f4bR'])assert.ok(bones.has(n),'actual sanitized bone '+n);
 const mixer=new THREE.AnimationMixer(refined.scene);mixer.clipAction(refined.animations.find(c=>c.name==='Idle')).play();
 const pose=(t,recognized=.4,mode='show')=>{mixer.setTime(t);actor.pose(mode,t,recognized);refined.scene.updateMatrixWorld(true);};
 pose(.1,-1);assert.equal(actor.phase,'lowered');const lowered=bones.get('head').quaternion.clone();
 pose(1.2);assert.equal(actor.phase,'recognize');assert.ok(lowered.angleTo(bones.get('head').quaternion)>.04);
 pose(3);assert.equal(actor.phase,'reach');const reached=bones.get('handL').matrixWorld.clone();
 pose(5.5);assert.equal(actor.phase,'behind');assert.ok(reached.elements.some((v,i)=>Math.abs(v-bones.get('handL').matrixWorld.elements[i])>.001));
 pose(6.7);assert.equal(actor.phase,'frozen');pose(.2,.4,'dash');assert.equal(actor.phase,'approach');
 pose(3);const q=bones.get('head').quaternion.clone();pose(3);assert.ok(q.angleTo(bones.get('head').quaternion)<1e-6,'deterministic with mixer pose, no additive drift');
 for(let i=0;i<800;i++)pose(i/60);for(const b of bones.values()){assert.ok(Math.abs(b.quaternion.length()-1)<1e-5);assert.ok([...b.matrixWorld.elements].every(Number.isFinite));}
 assert.ok(!actor.readyToFade(2,.4,8,false));assert.ok(actor.readyToFade(8,.4,8,false));assert.ok(actor.readyToFade(12,-1,20,false),'timeout while looking away');assert.ok(actor.readyToFade(.2,-1,3,false),'fast player proximity');assert.ok(actor.readyToFade(3,-1,10,true),'late arrival fallback');
 actor.reset();assert.equal(actor.phase,'lowered');
 // Character refinement is gated by canonical profile, not a local-storage
 // preference that could leak the trial into another person's shared link.
 const source=fs.readFileSync(path.join(root,'js/events/sorella.js'),'utf8');assert.match(source,/if\(PKEY==='laya'\)/);
 const originalPositions=[];original.scene.traverse(o=>{if(o.isMesh)originalPositions.push(Array.from(o.geometry.attributes.position.array));});assert.deepEqual(originalPositions,geometry.map(r=>Array.from(r.positions)),'separate default instance remains untouched');
 const reduced=await parse(),reducedActor=create({root:reduced.scene,skin:null,reduced:true});let head;reduced.scene.traverse(b=>{if(b.name==='head')head=b;});const reducedMixer=new THREE.AnimationMixer(reduced.scene);reducedMixer.clipAction(reduced.animations.find(c=>c.name==='Idle')).play();for(let i=0;i<420;i++){reducedMixer.update(1/60);reducedActor.pose('show',i/60,.4);}assert.equal(reducedActor.phase,'frozen');assert.ok(head.quaternion.length()>.99999);
 const canvas={width:64,height:64,getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})},document={createElement:()=>canvas};
 const makeController=new Function('THREE','GLTFLoader','P','PKEY','createSisterPresence','document','navigator','matchMedia',source.replace(/^import .*;$/gm,'').replace(/\bexport\s+/g,'')+';return createSorella;');
 const profiles=['','laya','Laya','alice','elisa','yana','rebecca','steve','tommy','gabriele','matilde','mati','Anna'];
 let defaultGeometry;
 for(const profile of profiles){
  const gltf=await parse(),player={pos:new THREE.Vector3(.1,1.62,-420),addShake(){}},camera=new THREE.PerspectiveCamera();camera.position.copy(player.pos);camera.lookAt(-3.4,1.4,-427.5);
  const group=new THREE.Group(),lights={lamps:[],lamp(){},torchStutter(){}},audio={scare(){}},key=profile.toLowerCase();
  const factory=makeController(THREE,class{load(url,cb){assert.equal(url,'assets/models/sorella.glb');cb(gltf);}},profile?{hairHex:0x14100c}:null,key,create,document,{vibrate(){}},()=>({matches:false}));
  const S=factory({group,player,camera,lights,audio,instab:{set(){}},zMin:-427.5,zMax:-401.5});await S.load();S.reset();
  assert.equal(!!S.presence,key==='laya','canonical trial selection: '+profile);
  if(key!=='laya'){const skin=gltf.scene.getObjectByName('lo_skin');defaultGeometry??=skin.geometry.attributes.position.array.slice();assert.deepEqual(skin.geometry.attributes.position.array,defaultGeometry,'all other profiles retain source geometry');}
  for(let i=0;i<120;i++)S.update(1/60);
  if(key==='laya'){
   assert.equal(S.state,'show');assert.ok(S.recognizedAt>=0);const snapshot=bones=>bones.map(b=>b.quaternion.toArray());const bs=[];S.model.traverse(b=>{if(b.isBone)bs.push(b);});const before=snapshot(bs);S.update(0);assert.deepEqual(snapshot(bs),before,'dt0 freezes all character bones');S.update(1/60,false);assert.deepEqual(snapshot(bs),before,'disabled warehouse does no animation work');
   for(let i=0;i<1500&&S.state!=='done';i++)S.update(1/60);assert.equal(S.state,'done','stationary observer completes');
   S.reset();S.ambush();for(let i=0;i<240&&S.state!=='done';i++)S.update(1/60);assert.equal(S.state,'done','weapon fallback always completes');assert.equal(lights.override,null);
   S.reset();player.pos.z=-420;camera.lookAt(0,1.6,-400);for(let i=0;i<1500&&S.state!=='done';i++)S.update(1/60);assert.equal(S.state,'done','looking away has bounded fallback');
   S.reset();player.pos.z=-420;S.update(1/60);player.pos.set(-3.4,1.62,-425);camera.position.copy(player.pos);S.update(1/60);assert.equal(S.state,'fade','fast approach leaves no late apparition');
   S.reset();assert.equal(S.state,'idle');assert.equal(S.model.visible,false);assert.ok(S.sp.every(p=>!p.visible),'reset hides every halo');
  }
 }
 const samples=new Float64Array(2000);for(let i=0;i<2500;i++){mixer.update(1/60);const start=performance.now();actor.pose('show',i/60,.4);if(i>=500)samples[i-500]=performance.now()-start;}const sum=samples.reduce((a,b)=>a+b,0);samples.sort();
 console.log(JSON.stringify({result:'PASS',source:'actual shipped GLB/GLTFLoader, images omitted only in CPU test',triangles,meshes:meshes.length,bones:bones.size,maxVertexDisplacement:maxDisplacement,extraTextureImages:0,profiles,cpuPoseOnly:{environment:'desktop Node; excludes renderer/GPU/Android',meanMs:sum/samples.length,p95Ms:samples[1899]},checks:['Laya gate in actual controller','unchanged original GLB/default instances','UVs/weights/indices','finite normals','actual rig gesture phases','no pose drift','stationary/fast/away fallbacks','weapon ambush','dt0/disabled','reset','reduced motion']}));
})().catch(e=>{console.error(e);process.exitCode=1;});

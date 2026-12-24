// node --experimental-vm-modules tools/check_agnese_character.cjs
// Actual shipped GLB geometry/skin/clips through the project's GLTFLoader.
// Only image decoding is omitted in this CPU test; browser QA covers its maps.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),cp=require('node:child_process'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),root=path.resolve(__dirname,'..');
const asset='assets/models/agnese/suor-agnese.glb',baseline='0aa1b4f532ee90ae04222088594e52058377f4b1';
function parseGlb(bytes){const size=bytes.readUInt32LE(12);return{json:JSON.parse(bytes.subarray(20,20+size)),bin:bytes.subarray(28+size,28+size+bytes.readUInt32LE(20+size))};}
function imageBytes(gltf,image){const v=gltf.json.bufferViews[image.bufferView];return gltf.bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength);}
function geometryOnlyGlb(gltf){
 const g=structuredClone(gltf.json);delete g.images;delete g.textures;
 for(const m of g.materials){delete m.normalTexture;delete m.occlusionTexture;delete m.emissiveTexture;delete m.pbrMetallicRoughness.baseColorTexture;delete m.pbrMetallicRoughness.metallicRoughnessTexture;}
 let json=Buffer.from(JSON.stringify(g));json=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
 const h=Buffer.alloc(20);h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(28+json.length+gltf.bin.length,8);h.writeUInt32LE(json.length,12);h.writeUInt32LE(0x4e4f534a,16);
 const bh=Buffer.alloc(8);bh.writeUInt32LE(gltf.bin.length);bh.writeUInt32LE(0x004e4942,4);return Buffer.concat([h,json,bh,gltf.bin]);
}
(async()=>{
 const THREE=await import(pathToFileURL(path.join(root,'vendor/three/three.module.min.js')));
 const before=parseGlb(cp.execFileSync('git',['show',baseline+':'+asset],{cwd:root,maxBuffer:8*1024*1024})),bytes=fs.readFileSync(path.join(root,asset)),after=parseGlb(bytes);
 const primitive=after.json.meshes[0].primitives[0],index=after.json.accessors[primitive.indices],verts=after.json.accessors[primitive.attributes.POSITION];
 assert.equal(after.json.meshes.length,1);assert.equal(after.json.meshes[0].primitives.length,1);assert.equal(after.json.materials.length,1,'one draw and one PBR material');
 assert.ok(index.count/3<=31998);assert.equal(verts.count,22759);assert.ok(bytes.length<4*1024*1024,'bounded asset size');
 assert.deepEqual(after.json.animations,before.json.animations,'original authored clips unchanged');assert.ok(after.json.skins[0].joints.length<=32);
 assert.equal(after.json.images.length,3);
 // Revisione 4: normale e rugosita' restano identiche; solo l'atlante base e' ricotto (tools/bake_agnese.py). Confronto con Buffer.compare: un deepEqual su buffer da centinaia di KB esaurirebbe la memoria nel diff.
 for(const i of [0,2])assert.equal(Buffer.compare(imageBytes(after,after.json.images[i]),imageBytes(before,before.json.images[i])),0,'packed image '+i+' remains byte-identical');
 {const atlas=imageBytes(after,after.json.images[1]);assert.equal(after.json.images[1].mimeType,'image/jpeg');assert.deepEqual([...atlas.subarray(0,2)],[0xff,0xd8],'JPEG atlas');assert.ok(atlas.length<900*1024,'bounded atlas ('+atlas.length+' B)');
  let w=0,h=0;for(let o=2;o<atlas.length-9;){if(atlas[o]!==0xff){o++;continue;}const m=atlas[o+1];if(m>=0xc0&&m<=0xc2){h=atlas.readUInt16BE(o+5);w=atlas.readUInt16BE(o+7);break;}o+=2+atlas.readUInt16BE(o+2);}assert.deepEqual([w,h],[2048,2048],'atlas size unchanged');
  assert.equal(after.json.extras.agneseCharacter.revision,4);}
 // La mesh, lo skin e le UV della revisione 3 sono invariati: impronta SHA-256 dei buffer geometrici (calcolata prima della cottura dell'atlante)
 {const sz={5121:1,5123:2,5125:4,5126:4},nc={SCALAR:1,VEC2:2,VEC3:3,VEC4:4},h=require('node:crypto').createHash('sha256');
  for(const ai of [primitive.attributes.POSITION,primitive.attributes.NORMAL,primitive.attributes.TEXCOORD_0,primitive.attributes.JOINTS_0,primitive.attributes.WEIGHTS_0,primitive.indices]){const a=after.json.accessors[ai],v=after.json.bufferViews[a.bufferView],len=a.count*nc[a.type]*sz[a.componentType],o=(v.byteOffset||0)+(a.byteOffset||0);assert.ok(!v.byteStride||v.byteStride===nc[a.type]*sz[a.componentType],'packed accessor');h.update(after.bin.subarray(o,o+len));}
  assert.equal(h.digest('hex'),'5a8bf6dde2b2a629206cc41dd5ec776e38262c88ec1c64373872a9debdff727e','geometry, skin weights and UVs unchanged by the texture bake');}
 const names=after.json.nodes.map(n=>n.name);for(const n of ['eye.L','eye.R','lid.L','lid.R','finger1.L','finger4.R'])assert.ok(names.includes(n),n+' exists');
 const colors=after.json.accessors[primitive.attributes.COLOR_0];assert.ok(colors.normalized,'compact normalized vertex palette');assert.equal(colors.count,verts.count);assert.equal(colors.componentType,5121);assert.ok(['VEC3','VEC4'].includes(colors.type));
 assert.ok(after.json.extras.agneseCharacter.maskRemoved);assert.ok(!after.json.materials[0].emissiveTexture,'no emissive eye map');assert.equal(after.json.textures.length,before.json.textures.length,'no additional texture objects or image assets');

 const context=vm.createContext({console,TextDecoder,TextEncoder,URL,ArrayBuffer,Uint8Array,DataView,performance,setTimeout,clearTimeout,self:{URL}});
 const synthetic=values=>new vm.SyntheticModule(Object.keys(values),function(){for(const[k,v]of Object.entries(values))this.setExport(k,v);},{context});
 const three=synthetic(THREE),utils=new vm.SourceTextModule(fs.readFileSync(path.join(root,'vendor/three/utils/BufferGeometryUtils.js'),'utf8'),{context});
 await utils.link(()=>three);await utils.evaluate();
 const loader=new vm.SourceTextModule(fs.readFileSync(path.join(root,'vendor/three/loaders/GLTFLoader.js'),'utf8'),{context});await loader.link(name=>name==='three'?three:utils);await loader.evaluate();
 const raw=geometryOnlyGlb(after),array=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
 const gltf=await new Promise((resolve,reject)=>new loader.namespace.GLTFLoader().parse(array,'',resolve,reject));
 let mesh;gltf.scene.traverse(o=>{if(o.isSkinnedMesh)mesh=o;});assert.ok(mesh);mesh.material.map=new THREE.Texture({width:2048,height:2048});
 let loads=0;const module=new vm.SourceTextModule(fs.readFileSync(path.join(root,'js/world/agnese-presence.js'),'utf8'),{context});
 // Le mani: modulo vero e modello vero delle mani del muro (senza immagini). La mesh del personaggio si alleggerisce solo a runtime, il GLB resta intatto.
 const palmFile=fs.readFileSync(path.join(root,'assets/models/wall_hand.glb')),palm=await new Promise((resolve,reject)=>new loader.namespace.GLTFLoader().parse(palmFile.buffer.slice(palmFile.byteOffset,palmFile.byteOffset+palmFile.byteLength),'',resolve,reject));
 const handsModule=new vm.SourceTextModule(fs.readFileSync(path.join(root,'js/world/agnese-hands.js'),'utf8'),{context});await handsModule.link(name=>name==='three'?three:synthetic({handWave:(t,ph,speed=1,offset=0)=>Math.sin(t*speed+ph+offset)*.6,loadWallHand:async()=>({scene:palm.scene,map:new THREE.Texture(),normalMap:new THREE.Texture()})}));
 const trianglesBefore=mesh.geometry.index.count/3;
 await module.link(name=>name==='three'?three:name==='./agnese-hands.js'?handsModule:synthetic({GLTFLoader:class{async loadAsync(url){assert.equal(url,asset);loads++;return gltf;}}}));await module.evaluate();
 const {loadAgnese,createAgnesePresence}=module.namespace;
 const instances=await Promise.all([loadAgnese(),loadAgnese(),loadAgnese()]);assert.equal(loads,1,'one parse/load promise for all appearances');
 const skins=instances.map(g=>{let m;g.scene.traverse(o=>{if(o.isSkinnedMesh)m=o;});return m;});
 for(let i=1;i<3;i++){assert.notEqual(instances[0].scene,instances[i].scene);assert.equal(skins[0].geometry,skins[i].geometry);assert.equal(skins[0].material,skins[i].material);assert.equal(skins[0].material.map,skins[i].material.map);assert.notEqual(skins[0].skeleton,skins[i].skeleton);assert.notEqual(skins[0].skeleton.bones[0],skins[i].skeleton.bones[0]);}
 {const g=instances[0].scene,wrists=[];assert.ok(mesh.geometry.index.count/3<trianglesBefore-8000,'old hands and forearms removed');g.updateMatrixWorld(true);
  for(const side of ['L','R']){const hand=g.getObjectByName('mano'+side);assert.ok(hand,'hand '+side);assert.equal(hand.parent.name,'hand'+side);const parts=[];hand.traverse(o=>{if(o.isSkinnedMesh)parts.push(o);});assert.equal(parts.filter(o=>o.visible).length,1,'one draw per hand');assert.ok(parts.every(o=>o.skeleton.bones.every(b=>{let p=b;while(p&&p!==hand)p=p.parent;return p===hand;})),'each hand owns its bones');
   const at=n=>{let b=null;hand.traverse(o=>{if(o.isBone&&o.name===n)b=o;});return b.getWorldPosition(new THREE.Vector3());},w=at('wrist'),tip=at('middle3');wrists.push(w);assert.ok(tip.y<w.y-.12,'fingers point down');assert.ok(at('index1').z>at('pinky1').z,'index and thumb in front');}
  assert.ok(wrists[0].x<-.3&&wrists[1].x>.1,'one hand per side');}
 const bone0=skins[0].skeleton.bones[0],bone1=skins[1].skeleton.bones[0],q1=bone1.quaternion.clone();bone0.rotateX(.1);assert.ok(bone1.quaternion.equals(q1),'independent actor pose');

 async function setup(reduced=false,audio){const loaded=await loadAgnese(),container=new THREE.Group(),view=new THREE.PerspectiveCamera();container.add(loaded.scene);view.position.set(3,1.73,3);const actor=createAgnesePresence({root:loaded.scene,animations:loaded.animations,container,view,audio,reduced});return{...loaded,container,view,actor};}
 const f=await setup(),actor=f.actor,step=(seconds,mode='watch')=>{for(let i=0;i<Math.round(seconds*60);i++)actor.update(1/60,mode);};
 const rest=new Map();f.scene.traverse(b=>{if(b.isBone)rest.set(b.name,[b.position.clone(),b.quaternion.clone(),b.scale.clone()]);});
 actor.reset('watch');actor.update(.1);
 assert.ok(actor.state.eyeYaw>.1,'eyes react first');assert.equal(actor.state.headYaw,0);assert.equal(f.container.rotation.y,0,'body waits');
 assert.ok(!f.scene.getObjectByName('eyeL').quaternion.equals(rest.get('eyeL')[1]),'loaded iris bone, not just diagnostic state, tracks the player');
 assert.ok(!f.scene.getObjectByName('finger1L').quaternion.equals(rest.get('finger1L')[1]),'loaded finger bone has restrained tension');
 step(.5);assert.ok(actor.state.headYaw>0,'head follows eyes');assert.equal(f.container.rotation.y,0);
 step(.9);assert.ok(f.container.rotation.y>0,'body responds after the acknowledgement');
 assert.ok(Math.abs(actor.state.eyeYaw)<=.36);assert.ok(Math.abs(actor.state.headYaw)<=.27);assert.ok(Math.abs(actor.state.headTilt)<=.055);
 const paused=JSON.stringify(actor.state);actor.update(0);assert.equal(JSON.stringify(actor.state),paused,'paused clock is unchanged');actor.update(NaN);assert.equal(JSON.stringify(actor.state),paused);
 step(1.7);let blink=false,lidMoved=false;for(let i=0;i<60;i++){actor.update(1/60);blink ||= actor.state.blink>0;lidMoved ||= !f.scene.getObjectByName('lidL').quaternion.equals(rest.get('lidL')[1]);}assert.ok(blink,'close-range irregular blink');assert.ok(lidMoved,'loaded upper lid actually moves');
 step(9);assert.equal(Math.abs(actor.state.headTilt),0,'acknowledgement is not a periodic wobble');
 f.scene.traverse(b=>{if(b.isBone){assert.ok(Number.isFinite(b.position.length()));assert.ok(Math.abs(b.quaternion.length()-1)<1e-5,'no quaternion drift');}});
 actor.stop();const stopped=JSON.stringify(actor.state);step(2);assert.equal(JSON.stringify(actor.state),stopped,'inactive actor does no work');
 f.scene.traverse(b=>{if(b.isBone){const[p,q,s]=rest.get(b.name);assert.ok(b.position.equals(p));assert.ok(b.quaternion.equals(q));assert.ok(b.scale.equals(s));}});
 actor.reset('watch',false);step(2);assert.equal(Math.abs(actor.state.headTilt),0,'teleport reset does not replay the signature');

 const r=await setup(true);r.actor.reset('watch');for(let i=0;i<420;i++)r.actor.update(1/60);
 assert.equal(r.actor.state.blink,0);assert.equal(r.actor.state.headTilt,0,'reduced motion omits ornamental tilt/blinks');
 assert.ok(Math.abs(r.actor.state.headYaw)<=.27,'necessary gaze remains bounded');

 {// carica finale: le braccia si alzano verso la gola, l'avambraccio resta attaccato al gomito, le mani si stringono solo nello spavento
  const g=await setup();g.view.position.set(0,1.62,3);g.actor.reset('watch',false);for(let i=0;i<30;i++)g.actor.update(1/60,'watch');
  const at=(o)=>o.getWorldPosition(new THREE.Vector3()),hand=['L','R'].map(k=>g.scene.getObjectByName('mano'+k)),arm=['L','R'].map(k=>g.scene.getObjectByName('arm'+k)),elbow=h=>h.localToWorld(new THREE.Vector3(0,-h.userData.elbow,0));
  g.scene.updateMatrixWorld(true);const low=hand.map(at),reach=hand.map((h,i)=>elbow(h).distanceTo(at(arm[i])));assert.ok(low.every(p=>p.y<1.05),'arms hang at rest');assert.equal(g.actor.state.reach,0);
  g.actor.reset('rush',false);for(let i=0;i<30;i++)g.actor.update(1/60,'rush');g.scene.updateMatrixWorld(true);
  hand.forEach((h,i)=>{const p=at(h);assert.ok(p.y>1.2&&p.z>low[i].z+.2,'hand raised towards the throat: '+p.toArray());assert.ok(Math.abs(elbow(h).distanceTo(at(arm[i]))-reach[i])<.012,'forearm stays in the cuff');});
  assert.equal(g.actor.state.reach,1);assert.equal(g.actor.state.grip,0);
  g.actor.reset('scare');for(let i=0;i<30;i++)g.actor.update(1/60,'scare');assert.equal(g.actor.state.grip,1,'hands close in the final scare');
  g.actor.reset('watch',false);g.actor.update(1/60,'watch');g.scene.updateMatrixWorld(true);assert.ok(hand.every(h=>at(h).y<1.05),'arms go back down');g.actor.stop();
  const sleeve={L:0,R:0},J=mesh.geometry.attributes.skinIndex,P=mesh.geometry.attributes.position,names=mesh.skeleton.bones.map(b=>b.name.replaceAll('.',''));for(let v=0;v<P.count;v++)for(const k of ['L','R'])if(names[J.getX(v)]==='arm'+k&&P.getY(v)>1.2)sleeve[k]++;assert.ok(sleeve.L>50&&sleeve.R>50,'sleeves follow the arms '+JSON.stringify(sleeve));}

 let sounds=0,stops=0;const a=await setup(false,{ambienceAllowed:true,agneseCloth:()=>{sounds++;return{stop(){stops++;}};}});
 a.actor.reset('watch');for(let i=0;i<600;i++)a.actor.update(1/60);assert.equal(sounds,1,'one quiet cloth cue per acknowledgement, no loop');a.actor.stop();assert.equal(stops,1,'stop cancels owned cue');
 a.actor.reset('watch',false);for(let i=0;i<180;i++)a.actor.update(1/60);assert.equal(sounds,1,'teleports do not repeat cloth cue');a.actor.stop();

 const w=await setup();w.view.position.set(0,1.73,20);w.actor.reset('approach',false);
 const left=w.scene.getObjectByName('footL'),world=new THREE.Vector3();let last=null,planted=0,maxSlip=0;
 const ankles=['L','R'].map(side=>{const foot=w.scene.getObjectByName('foot'+side),leg=w.scene.getObjectByName('leg'+side);return{foot,leg,authoredPosition:foot.position.clone(),authoredScale:leg.scale.clone()};});
 let maxAnkleTranslation=0,minLegScale=Infinity,maxLegScale=0;
 for(let i=0;i<240;i++){
   w.container.position.z+=.75/60;w.actor.update(1/60,'approach');w.scene.updateMatrixWorld(true);left.getWorldPosition(world);
   // A planted shoe is insufficient if the rigid shin no longer reaches it.
   // This protects the detached-shoe regression observed in the visual tour:
   // only the leg may solve the reach; the authored ankle pivot never moves.
   for(const a of ankles){
     const shift=a.foot.position.distanceTo(a.authoredPosition);maxAnkleTranslation=Math.max(maxAnkleTranslation,shift);assert.ok(shift<1e-6,'shoe remains attached to its authored ankle, '+a.foot.name+': '+shift);
     const scale=a.leg.scale.y/a.authoredScale.y;minLegScale=Math.min(minLegScale,scale);maxLegScale=Math.max(maxLegScale,scale);assert.ok(scale>=.90-1e-6&&scale<=1.08+1e-6,'bounded single-segment reach: '+scale);
     assert.ok(Math.abs(a.leg.scale.x/a.authoredScale.x-1)<1e-6&&Math.abs(a.leg.scale.z/a.authoredScale.z-1)<1e-6,'reach does not inflate leg width');
     for(const bone of[a.foot,a.leg]){assert.ok([...bone.position.toArray(),...bone.quaternion.toArray(),...bone.scale.toArray(),...bone.matrixWorld.elements].every(Number.isFinite),'finite walking transforms');assert.ok(Math.abs(bone.quaternion.length()-1)<1e-5,'unit walking rotation');}
   }
   const phase=(w.actor.state.distance/.58)%1;
   if(w.actor.state.walk>.995&&phase>.07&&phase<.55){if(last!==null){maxSlip=Math.max(maxSlip,Math.abs(world.z-last));planted++;}last=world.z;}else last=null;
 }
 assert.ok(planted>40,'sample actual stance frames');assert.ok(maxSlip<.003,'world-space stance stays planted: '+maxSlip);
 const distance=w.actor.state.distance;w.container.position.z+=4;w.actor.update(1/60,'approach');assert.equal(w.actor.state.distance,distance,'a teleport is not counted as a stride');
 const yaw=w.container.rotation.y;w.view.position.x=8;w.actor.update(.1,'scare');assert.equal(w.container.rotation.y,yaw,'scare preserves its composed root direction');w.actor.update(.1,'dissolve');assert.equal(w.container.rotation.y,yaw);
 w.actor.stop();r.actor.stop();actor.stop();
 const inactiveWalkState=JSON.stringify(w.actor.state),inactiveWalkBones=ankles.map(a=>[a.foot.position.toArray(),a.leg.scale.toArray(),a.foot.quaternion.toArray(),a.leg.quaternion.toArray()]);
 for(let i=0;i<120;i++)w.actor.update(1/60,'approach');assert.equal(JSON.stringify(w.actor.state),inactiveWalkState,'stopped walking actor performs no hidden clock or animation work');
 assert.deepEqual(ankles.map(a=>[a.foot.position.toArray(),a.leg.scale.toArray(),a.foot.quaternion.toArray(),a.leg.quaternion.toArray()]),inactiveWalkBones,'stopped leg and ankle transforms stay unchanged');
 // Informative CPU-only microbenchmark. Never a timing assertion, GPU metric,
 // frame-rate estimate or claim about Android hardware. Warm JIT and clip paths
 // before sampling, use one preallocated buffer, and sort only after the loop.
 const cpu={environment:'Desktop Node '+process.version+'; CPU actor.update only, no rendering/image decoding/GPU/Android conclusions',samplesPerMode:1500,limitations:'performance.now samples include process scheduling; no cause is assigned to timing outliers. Aggregate process CPU time is also reported.'};
 for(const mode of ['watch','approach']){
  const b=await setup();b.view.position.set(0,1.73,50);b.actor.reset(mode,false);
  const tick=()=>{if(mode==='approach')b.container.position.z+=.75/60;b.actor.update(1/60,mode);};for(let i=0;i<300;i++)tick();
  const samples=new Float64Array(1500),cpuStart=process.cpuUsage();let sum=0;
  for(let i=0;i<samples.length;i++){if(mode==='approach')b.container.position.z+=.75/60;const began=performance.now();b.actor.update(1/60,mode);const elapsed=performance.now()-began;samples[i]=elapsed;sum+=elapsed;}
  const used=process.cpuUsage(cpuStart);samples.sort();cpu[mode]={meanMs:+(sum/samples.length).toFixed(5),p95Ms:+samples[Math.ceil(samples.length*.95)-1].toFixed(5),maxMs:+samples[samples.length-1].toFixed(5),processCpuMeanMs:+((used.user+used.system)/1000/samples.length).toFixed(5)};b.actor.stop();
 }
 console.log(JSON.stringify({result:'PASS',source:'actual shipped GLB and project GLTFLoader (CPU geometry; image decoding omitted)',triangles:index.count/3,draws:1,bones:after.json.skins[0].joints.length,textureImages:"normal+roughness identical; base atlas rebaked (rev 4)",assetBytes:bytes.length,sharedLoad:loads,independentSkeletons:3,plantedFrames:planted,maxFootSlipPerFrame:maxSlip,ankleRegression:{maxLocalTranslation:maxAnkleTranslation,minRelativeLegScale:minLegScale,maxRelativeLegScale:maxLegScale},cpuMicrobenchmark:cpu,checks:['eye/head/body order','bounded gaze','single acknowledgement','close blink','reduced motion','dt0 pause','stop/reset/rest pose','distance-driven feet','attached ankles and bounded leg reach','no inactive walking work','teleport rejection','fixed scare/dissolve yaw']}));
})().catch(error=>{console.error(error);process.exitCode=1;});

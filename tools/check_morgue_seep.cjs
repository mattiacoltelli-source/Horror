// node --experimental-vm-modules tools/check_morgue_seep.cjs
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),root=path.resolve(__dirname,'..');
(async()=>{
 const THREE=await import(pathToFileURL(path.join(root,'vendor/three/three.module.min.js')));
 const raw=require('node:child_process').execFileSync('python3',['-c',"from PIL import Image; import sys; im=Image.open(sys.argv[1]).convert('RGBA'); im.thumbnail((256,256)); sys.stdout.buffer.write(im.width.to_bytes(4,'little')+im.height.to_bytes(4,'little')+im.tobytes())",path.join(root,'assets/tex/morgue_charred_melt.webp')]);
 const image={width:raw.readUInt32LE(0),height:raw.readUInt32LE(4),data:new Uint8Array(raw.subarray(8))};let failImage=false;
 class TextureLoader{load(url,done,progress,fail){assert.equal(url,'assets/tex/morgue_charred_melt.webp');queueMicrotask(()=>failImage?fail():done(new THREE.Texture(image)));}}
 const context=vm.createContext({console}),three=new vm.SyntheticModule(Object.keys(THREE),function(){for(const[k,v]of Object.entries(THREE))this.setExport(k,k==='TextureLoader'?TextureLoader:v);},{context});
 const source=new vm.SourceTextModule(fs.readFileSync(path.join(root,'js/world/morgue-seep.js'),'utf8'),{context});const fireModule=new vm.SourceTextModule(fs.readFileSync(path.join(root,'js/world/fire-tongues.js'),'utf8'),{context});await fireModule.link(()=>three);await source.link(name=>name==='three'?three:fireModule);await source.evaluate();
 // Real wall geometry/UVs from the shipped GLB, including its rotated hierarchy.
 const bytes=fs.readFileSync(path.join(root,'assets/models/mg_wall.glb')),length=bytes.readUInt32LE(12),gltf=JSON.parse(bytes.subarray(20,20+length)),binary=bytes.subarray(28+length);
 const attribute=(id)=>{const a=gltf.accessors[id],v=gltf.bufferViews[a.bufferView],n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type],Type={5126:Float32Array,5123:Uint16Array,5125:Uint32Array}[a.componentType];return new THREE.BufferAttribute(new Type(binary.buffer,binary.byteOffset+(v.byteOffset||0)+(a.byteOffset||0),a.count*n).slice(),n);};
 const primitive=gltf.meshes[0].primitives[0],geo=new THREE.BufferGeometry();for(const[k,v]of Object.entries(primitive.attributes))geo.setAttribute({POSITION:'position',NORMAL:'normal',TEXCOORD_0:'uv'}[k],attribute(v));geo.setIndex(attribute(primitive.indices));
 const plaster=new THREE.Texture({width:512,height:512}),material=new THREE.MeshStandardMaterial({map:plaster,color:0x808080}),original=geo.attributes.position.array.slice();
 const setup=async(reduced=false,make=source.namespace.createMorgueSeep)=>{
  const group=new THREE.Group(),fx=make({group,z:-506.6,reduced}),panels=[];
  for(let i=0;i<5;i++){
   const root=new THREE.Group(),src=new THREE.Group(),mesh=new THREE.Mesh(geo,material);src.quaternion.fromArray(gltf.nodes[1].rotation);src.add(mesh);root.add(src);root.position.set(-4.385,0,-501.5-i*3);root.rotation.y=Math.PI/2;group.add(root);fx.attachWall(root);panels.push(mesh);
  }
  const writing=new THREE.Mesh(new THREE.PlaneGeometry(6,1.7),new THREE.MeshStandardMaterial({transparent:true}));writing.position.set(-4.22,2.1,-506.6);writing.rotation.y=Math.PI/2;group.add(writing);fx.attachWriting(writing);
  await fx.ready;return{group,fx,panels,writing};
 };
 const pos=new THREE.Vector3(-1,1.62,-506.6),forward=new THREE.Vector3(-1,.1,0).normalize();
 for(const fps of [10,30,60]){
  const{fx,panels,writing}=await setup();assert.equal(fx.stats.wallCount,5);assert.ok(fx.stats.vertices+fx.stats.effectVertices<8000);assert.equal(fx.stats.extraDraws,2);assert.ok(fx.stats.dripTriangles<4100);assert.ok(fx.stats.texturePixels<1000000);assert.equal(fx.stats.loaded,true);assert.equal(fx.stats.pools,4);
  assert.notEqual(fx.drips.material.map,plaster,'tar has its own detailed alpha coating; the green plaster remains below');
  assert.ok(fx.drips.material.normalMap?.isDataTexture,'folds respond to the existing flashlight');assert.equal(fx.drips.material.map.colorSpace,THREE.SRGBColorSpace);
  let transparent=0,opaque=0;for(let i=3;i<image.data.length;i+=4){if(image.data[i]<16)transparent++;if(image.data[i]>240)opaque++;}assert.ok(transparent>opaque*.6&&opaque>image.width*image.height*.15,'the atlas contains irregular negative space and substantial opaque material');
  assert.equal(fx.drips.material.side,THREE.FrontSide,'each surface renders once');
  const drip=fx.drips.geometry,dp=drip.attributes.position;
  const components=[],seen=new Set(),adj=Array.from({length:dp.count},()=>[]);for(let i=0;i<drip.index.count;i+=3){const a=drip.index.getX(i),b=drip.index.getX(i+1),c=drip.index.getX(i+2);adj[a].push(b,c);adj[b].push(a,c);adj[c].push(a,b);}
  for(let i=0;i<dp.count;i++){if(seen.has(i))continue;const pending=[i],part=[];seen.add(i);while(pending.length){const v=pending.pop();part.push(v);for(const n of adj[v])if(!seen.has(n)){seen.add(n);pending.push(n);}}components.push(part);}
  assert.equal(components.length,7,'three wall spans and four floor accumulations share a draw');
  const wall=components.slice(0,3).flat(),pools=components.slice(3);
  assert.ok(Math.max(...wall.map(i=>dp.getZ(i)))-Math.min(...wall.map(i=>dp.getZ(i)))>14.6,'the coating spans almost the entire fifteen-metre wall');
  assert.ok(wall.every(i=>Math.abs(dp.getY(i)-3.02)<1e-5),'all columns start at the ceiling seam');
  const fire=fx.fire.flames;assert.equal(fire.geometry.instanceCount,18);assert.ok(fire.material.isShaderMaterial&&!fire.material.map);assert.equal(fire.material.uniforms.uLevel.value,0);assert.equal(fire.visible,true,'off flames are still compiled during room preparation');
  assert.equal(fire.material.uniforms.uBurstHeight.value,.035,'residue cannot create metre-high lava bursts');
  assert.equal(fire.material.uniforms.uSway.value,.018);assert.ok([...fire.geometry.attributes.aOnset.array].slice(-3).every(t=>t>=4),'floor embers wait for the downward flow');
  for(let i=0;i<drip.index.count;i+=3){const id=drip.index.getX(i),a=new THREE.Vector3().fromBufferAttribute(dp,id),b=new THREE.Vector3().fromBufferAttribute(dp,drip.index.getX(i+1)),c=new THREE.Vector3().fromBufferAttribute(dp,drip.index.getX(i+2)),n=new THREE.Vector3().fromBufferAttribute(drip.attributes.normal,id);assert.ok(b.sub(a).cross(c.sub(a)).dot(n)>=-1e-7,'wall and pool fronts never face away from the room');}
  assert.equal(panels[0].geometry,geo);assert.equal(panels[4].geometry,geo);assert.notEqual(panels[1].geometry,geo);assert.equal(panels[1].material,panels[2].material);assert.notEqual(panels[1].material,material);
  for(const args of [[pos,forward,false],[new THREE.Vector3(2,1.62,-501),forward,true],[pos,forward.clone().negate(),true]]){fx.update(1,...args);assert.equal(fx.state,'idle');}
  fx.update(.2,pos,forward);fx.update(.2,pos,forward);assert.equal(fx.active,true,'a brief deliberate look starts the effect');const stable=fx.age;fx.update(0,pos,forward);assert.equal(fx.age,stable,'a paused game clock never advances the effect');
  const pool=pools[0],alpha=()=>pool.reduce((a,i)=>a+drip.attributes.color.getW(i),0)/pool.length;
  assert.equal(alpha(),0,'pools wait for the downward flow');fx.update(1.8,pos,forward);assert.equal(alpha(),0,'there is no immediate opaque floor patch');fx.update(2,pos,forward);
  assert.ok(Math.min(...wall.map(i=>dp.getY(i)))>1.5,'at two seconds the descending silhouette is still high on the wall');
  const atTwo=wall.map(i=>dp.getY(i));fx.update(4,pos,forward);assert.ok(alpha()>0&&alpha()<.5,'floor material accumulates only near the end of the downward flow');
  assert.ok(wall.every((i,j)=>dp.getY(i)<=atTwo[j]+1e-6),'every coating vertex moves downwards, never upwards');
  assert.equal(fire.material.uniforms.uLevel.value,0,'all residue stays dark while the wall is flowing');const fireClock=fire.material.uniforms.uTime.value;fx.update(0,pos,forward);assert.equal(fire.material.uniforms.uTime.value,fireClock,'pause stops flame motion too');
  for(let i=0;i<6*fps;i++)fx.update(1/fps,pos,forward);assert.equal(fx.state,'done');assert.equal(fx.age,10);
  let displacement=0;
  for(const mesh of [panels[1],panels[2],panels[3],writing])for(const a of Object.values(mesh.geometry.attributes))for(const v of a.array)assert.ok(Number.isFinite(v));
  const wp=writing.geometry.attributes.position,was=wp.version;for(let i=0;i<wp.count;i++)displacement=Math.max(displacement,Math.abs(wp.getY(i)-(1.7/2-Math.floor(i/19)*1.7/8)));
  assert.ok(displacement>.10&&displacement<.19,'the substrate sags gently beneath the thicker coating');assert.equal(fx.drips.material.opacity,1,'opaque islands keep the char black rather than tinting the wall grey');
  assert.equal(alpha(),1,'settled accumulations finish their gradual reveal');
  for(const ids of pools)for(const i of ids){assert.ok(dp.getY(i)>=.014&&dp.getY(i)<.06,'puddles rest immediately above the existing floor');assert.ok(dp.getX(i)>-4.25&&dp.getX(i)<-3,'puddles stay against the wall, clear of the centre path');}
  assert.ok(components[0].some(i=>dp.getX(i)>-4.20),'the coating has shallow relief in front of selected letters');
  assert.ok(fx.drips.renderOrder>writing.renderOrder,'opaque tar can partly obscure the inscription without replacing personalized text');
  for(const mesh of [panels[1],panels[2],panels[3]]){
   const p=mesh.geometry.attributes.position,n=mesh.geometry.attributes.normal;
   for(let i=0;i<p.count;i+=3){const a=new THREE.Vector3().fromBufferAttribute(p,i),b=new THREE.Vector3().fromBufferAttribute(p,i+1),c=new THREE.Vector3().fromBufferAttribute(p,i+2),normal=new THREE.Vector3().fromBufferAttribute(n,i);assert.ok(b.sub(a).cross(c.sub(a)).dot(normal)>-1e-7,'the stronger sag never folds a wall triangle');}
  }
  const fireClockDone=fire.material.uniforms.uTime.value;fx.update(30,pos,forward);assert.equal(wp.version,was,'a settled wall stops uploading buffers');assert.ok(fire.material.uniforms.uTime.value>fireClockDone,'residual flames stay alive after the wall settles without uploading vertices');fx.reset();assert.equal(fx.state,'idle');assert.equal(fx.drips.material.opacity,0);assert.equal(fire.material.uniforms.uLevel.value,0);assert.equal(fire.material.uniforms.uTime.value,0);
  for(let i=0;i<wp.count;i++)assert.ok(Math.abs(wp.getY(i)-(1.7/2-Math.floor(i/19)*1.7/8))<1e-6,'re-entry restores the inscription');
 }
 const oldModule=new vm.SourceTextModule(require('node:child_process').execFileSync('git',['show','8b36d42:js/world/morgue-seep.js'],{cwd:root,encoding:'utf8'}),{context});await oldModule.link(name=>name==='three'?three:fireModule);await oldModule.evaluate();
 const old=await setup(false,oldModule.namespace.createMorgueSeep),slow=await setup();old.fx.update(.35,pos,forward);old.fx.update(5,pos,forward);slow.fx.update(.35,pos,forward);
 const settled=old.fx.drips.geometry.attributes.position,now=slow.fx.drips.geometry.attributes.position,normal=slow.fx.drips.geometry.attributes.normal;
 let previous=now.array.slice();
 for(const t of [1,2,4,6,7.6,9.2,10]){
  slow.fx.update(t-slow.fx.age,pos,forward);
  for(let i=0;i<now.count;i++)if(normal.getX(i)>.9)assert.ok(now.getY(i)<=previous[i*3+1]+1e-6,'flow always descends, including delayed releases');
  if(t===4){
   const progress=[];for(let i=0;i<now.count;i++)if(normal.getX(i)>.9&&settled.getY(i)<1.5)progress.push((3.02-now.getY(i))/(3.02-settled.getY(i)));
   assert.ok(Math.max(...progress)-Math.min(...progress)>.08,'independent strands have visibly different progress instead of one scaled sheet');
  }
  if(t===7.6)assert.equal(slow.fx.active,true,'flow retains the existing ten-second duration');
  previous=now.array.slice();
 }
 for(const name of ['position','normal','uv','color'])assert.deepEqual(slow.fx.drips.geometry.attributes[name].array,old.fx.drips.geometry.attributes[name].array,'settled design is unchanged: '+name);
 assert.deepEqual(slow.writing.geometry.attributes.position.array,old.writing.geometry.attributes.position.array,'the final inscription and substrate are unchanged');
 assert.deepEqual(slow.fx.fire.anchors.array,old.fx.fire.anchors.array);
 assert.equal(slow.fx.age,10);assert.equal(slow.fx.state,'done');
 assert.equal(slow.fx.fire.flames.material.uniforms.uLevel.value,0,'no fire is revealed before the wall settles');
 slow.fx.update(0,pos,forward);assert.equal(slow.fx.fire.flames.material.uniforms.uLevel.value,0,'pause also stops the reveal');slow.fx.update(.2,pos,forward);
 const glow=slow.fx.fire.flames.material.uniforms.uLevel.value;assert.ok(glow>0&&glow<.7,'fire begins a short fade only after completion');slow.fx.update(.2,pos,forward);assert.equal(slow.fx.fire.flames.material.uniforms.uLevel.value,.7);
 slow.fx.reset();slow.fx.update(10,pos,forward);assert.equal(slow.fx.fire.flames.material.uniforms.uLevel.value,0,'re-entry resets the delayed fire');slow.fx.update(.4,pos,forward);assert.equal(slow.fx.fire.flames.material.uniforms.uLevel.value,.7);
 const{fx,panels,writing}=await setup(true),versions=panels.map(m=>m.geometry.attributes.position.version),w=writing.geometry.attributes.position.version,d=fx.drips.geometry.attributes.position.version;
 fx.update(.6,pos,forward);fx.update(2,pos,forward);assert.equal(fx.drips.material.emissiveIntensity,.3,'glints remain constant, with no light pulse');fx.update(10,pos,forward);assert.equal(fx.state,'done');assert.ok(fx.drips.material.opacity>0);assert.deepEqual(panels.map(m=>m.geometry.attributes.position.version),versions);assert.equal(writing.geometry.attributes.position.version,w);assert.equal(fx.drips.geometry.attributes.position.version,d,'reduced motion only fades fixed stains');assert.equal(fx.fire.flames.material.uniforms.uMotion.value,0);assert.equal(fx.fire.flames.material.uniforms.uTime.value,0,'reduced-motion fire has no oscillation or moving sparks');
 assert.deepEqual(geo.attributes.position.array,original,'the source used by every other wall remains byte-identical');assert.equal(material.vertexColors,false);
 failImage=true;const failed=await setup();assert.equal(await failed.fx.ready,false);assert.equal(failed.fx.stats.loaded,false);failed.fx.update(20,pos,forward);assert.equal(failed.fx.state,'idle');assert.equal(failed.fx.fire.flames.visible,false);assert.equal(failed.fx.drips.visible,false,'missing coating never starts an invisible episode or blocks the room');
 console.log('Morgue coating PASS: staggered monotone flow with the exact legacy settled design, ten-second lifetime, fire dark throughout flow then fading after completion, pause/reset, real GLB, two batches, gaze/room gate, frozen geometry, failed image and reduced motion.');
})().catch(e=>{console.error(e);process.exitCode=1;});

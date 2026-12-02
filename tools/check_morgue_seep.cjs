// node --experimental-vm-modules tools/check_morgue_seep.cjs
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),root=path.resolve(__dirname,'..');
(async()=>{
 const THREE=await import(pathToFileURL(path.join(root,'vendor/three/three.module.min.js')));
 const context=vm.createContext({console}),three=new vm.SyntheticModule(Object.keys(THREE),function(){for(const[k,v]of Object.entries(THREE))this.setExport(k,v);},{context});
 const source=new vm.SourceTextModule(fs.readFileSync(path.join(root,'js/world/morgue-seep.js'),'utf8'),{context});await source.link(()=>three);await source.evaluate();
 // Real wall geometry/UVs from the shipped GLB, including its rotated hierarchy.
 const bytes=fs.readFileSync(path.join(root,'assets/models/mg_wall.glb')),length=bytes.readUInt32LE(12),gltf=JSON.parse(bytes.subarray(20,20+length)),binary=bytes.subarray(28+length);
 const attribute=(id)=>{const a=gltf.accessors[id],v=gltf.bufferViews[a.bufferView],n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type],Type={5126:Float32Array,5123:Uint16Array,5125:Uint32Array}[a.componentType];return new THREE.BufferAttribute(new Type(binary.buffer,binary.byteOffset+(v.byteOffset||0)+(a.byteOffset||0),a.count*n).slice(),n);};
 const primitive=gltf.meshes[0].primitives[0],geo=new THREE.BufferGeometry();for(const[k,v]of Object.entries(primitive.attributes))geo.setAttribute({POSITION:'position',NORMAL:'normal',TEXCOORD_0:'uv'}[k],attribute(v));geo.setIndex(attribute(primitive.indices));
 const plaster=new THREE.Texture({width:512,height:512}),material=new THREE.MeshStandardMaterial({map:plaster,color:0x808080}),original=geo.attributes.position.array.slice();
 const setup=(reduced=false)=>{
  const group=new THREE.Group(),fx=source.namespace.createMorgueSeep({group,z:-506.6,reduced}),panels=[];
  for(let i=0;i<5;i++){
   const root=new THREE.Group(),src=new THREE.Group(),mesh=new THREE.Mesh(geo,material);src.quaternion.fromArray(gltf.nodes[1].rotation);src.add(mesh);root.add(src);root.position.set(-4.385,0,-501.5-i*3);root.rotation.y=Math.PI/2;group.add(root);fx.attachWall(root);panels.push(mesh);
  }
  const writing=new THREE.Mesh(new THREE.PlaneGeometry(6,1.7),new THREE.MeshStandardMaterial({transparent:true}));writing.position.set(-4.22,2.1,-506.6);writing.rotation.y=Math.PI/2;group.add(writing);fx.attachWriting(writing);
  return{group,fx,panels,writing};
 };
 const pos=new THREE.Vector3(-1,1.62,-506.6),forward=new THREE.Vector3(-1,.1,0).normalize();
 for(const fps of [10,30,60]){
  const{fx,panels,writing}=setup();assert.equal(fx.stats.wallCount,3);assert.ok(fx.stats.vertices+fx.stats.effectVertices<6000);assert.equal(fx.stats.extraDraws,1);assert.ok(fx.stats.dripTriangles<1600);assert.ok(fx.stats.texturePixels<=262144);assert.equal(fx.stats.continuous,true);
  const mask=fx.drips.material.alphaMap.image;let left=0,right=0,mirror=0,total=0;
  for(let y=0;y<mask.height;y++)for(let x=0;x<mask.width;x++){const a=mask.data[(y*mask.width+x)*4+1];if(x<mask.width/2)left+=a;else right+=a;total+=a;mirror+=Math.abs(a-mask.data[(y*mask.width+mask.width-1-x)*4+1]);}
  assert.ok(left>right*1.3&&mirror/total>.5,'the runoff field has an unequal mass distribution, without mirrored strands');
  assert.equal(fx.drips.material.map,plaster,'the upper tongues carry the original green plaster');assert.equal(fx.drips.material.alphaMap.channel,1);assert.equal(fx.drips.material.emissiveMap.channel,1);
  assert.ok([...fx.drips.geometry.attributes.uv.array].some(v=>v>.1),'source GLB UVs have been projected onto the plaster');
  assert.equal(fx.drips.material.side,THREE.FrontSide,'transparent strips render once, rather than a double-sided second pass');
  const drip=fx.drips.geometry,dp=drip.attributes.position;
  const connected=new Set([0]),adj=Array.from({length:dp.count},()=>[]);for(let i=0;i<drip.index.count;i+=3){const a=drip.index.getX(i),b=drip.index.getX(i+1),c=drip.index.getX(i+2);adj[a].push(b,c);adj[b].push(a,c);adj[c].push(a,b);}const pending=[0];while(pending.length)for(const n of adj[pending.pop()])if(!connected.has(n)){connected.add(n);pending.push(n);}assert.equal(connected.size,dp.count,'the effect uses one connected surface instead of separate hanging pieces');
  for(let i=0;i<drip.index.count;i+=3){const a=new THREE.Vector3().fromBufferAttribute(dp,drip.index.getX(i)),b=new THREE.Vector3().fromBufferAttribute(dp,drip.index.getX(i+1)),c=new THREE.Vector3().fromBufferAttribute(dp,drip.index.getX(i+2));assert.ok(b.sub(a).cross(c.sub(a)).x>0,'every strip faces into the morgue');}
  assert.equal(panels[0].geometry,geo);assert.equal(panels[4].geometry,geo);assert.notEqual(panels[1].geometry,geo);assert.equal(panels[1].material,panels[2].material);assert.notEqual(panels[1].material,material);
  for(const args of [[pos,forward,false],[new THREE.Vector3(2,1.62,-501),forward,true],[pos,forward.clone().negate(),true]]){fx.update(1,...args);assert.equal(fx.state,'idle');}
  fx.update(.2,pos,forward);fx.update(.2,pos,forward);assert.equal(fx.active,true,'a brief deliberate look starts the effect');const stable=fx.age;fx.update(0,pos,forward);assert.equal(fx.age,stable,'a paused game clock never advances the effect');
  fx.update(1.8,pos,forward);assert.ok(fx.drips.material.emissiveIntensity>.15&&fx.drips.material.emissiveIntensity<.4,'small hot pockets briefly suggest heat');
  for(let i=0;i<6*fps;i++)fx.update(1/fps,pos,forward);assert.equal(fx.state,'done');assert.equal(fx.age,5);
  let displacement=0;
  for(const mesh of [panels[1],panels[2],panels[3],writing])for(const a of Object.values(mesh.geometry.attributes))for(const v of a.array)assert.ok(Number.isFinite(v));
  const wp=writing.geometry.attributes.position,was=wp.version;for(let i=0;i<wp.count;i++)displacement=Math.max(displacement,Math.abs(wp.getY(i)-(1.7/2-Math.floor(i/19)*1.7/8)));
  assert.ok(displacement>.28&&displacement<.46,'the sag is visible from a normal room distance');assert.ok(fx.drips.material.opacity>.4&&fx.drips.material.opacity<.7,'soft translucent runoff blends with the wall');
  assert.equal(fx.drips.material.emissiveIntensity,0,'only char remains at the end');
  let high=0,bulged=0;for(let i=0;i<dp.count;i++){if(dp.getY(i)>2.85)high++;if(dp.getX(i)<-4.237&&dp.getX(i)>-4.26)bulged++;assert.ok(dp.getX(i)<-4.22,'the inscription stays in front of the melted plaster');}assert.ok(high>10&&bulged>10,'runoff and accumulations cover the upper wall');
  for(const mesh of [panels[1],panels[2],panels[3]]){
   const p=mesh.geometry.attributes.position,n=mesh.geometry.attributes.normal;
   for(let i=0;i<p.count;i+=3){const a=new THREE.Vector3().fromBufferAttribute(p,i),b=new THREE.Vector3().fromBufferAttribute(p,i+1),c=new THREE.Vector3().fromBufferAttribute(p,i+2),normal=new THREE.Vector3().fromBufferAttribute(n,i);assert.ok(b.sub(a).cross(c.sub(a)).dot(normal)>-1e-7,'the stronger sag never folds a wall triangle');}
  }
  fx.update(30,pos,forward);assert.equal(wp.version,was,'a settled wall stops uploading buffers');fx.reset();assert.equal(fx.state,'idle');assert.equal(fx.drips.material.opacity,0);
  for(let i=0;i<wp.count;i++)assert.ok(Math.abs(wp.getY(i)-(1.7/2-Math.floor(i/19)*1.7/8))<1e-6,'re-entry restores the inscription');
 }
 const{fx,panels,writing}=setup(true),versions=panels.map(m=>m.geometry.attributes.position.version),w=writing.geometry.attributes.position.version,d=fx.drips.geometry.attributes.position.version;
 fx.update(.6,pos,forward);fx.update(2,pos,forward);assert.equal(fx.drips.material.emissiveIntensity,0,'reduced motion has no ember pulse');fx.update(5,pos,forward);assert.equal(fx.state,'done');assert.ok(fx.drips.material.opacity>0);assert.deepEqual(panels.map(m=>m.geometry.attributes.position.version),versions);assert.equal(writing.geometry.attributes.position.version,w);assert.equal(fx.drips.geometry.attributes.position.version,d,'reduced motion only fades fixed stains');
 assert.deepEqual(geo.attributes.position.array,original,'the source used by every other wall remains byte-identical');assert.equal(material.vertexColors,false);
 console.log('Morgue seep PASS: real GLB, isolated surfaces, visible sag without folded triangles, prompt gaze/room gate, frozen finish, reset and reduced motion.');
})().catch(e=>{console.error(e);process.exitCode=1;});

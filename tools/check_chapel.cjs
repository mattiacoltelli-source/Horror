// node --experimental-vm-modules tools/check_chapel.cjs
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),root=path.resolve(__dirname,'..');
(async()=>{
 const THREE=await import(pathToFileURL(path.join(root,'vendor/three/three.module.min.js'))),sharedTexture=new THREE.Texture();
 const mats=Object.fromEntries(['stone','floorB','rust'].map(n=>[n,new THREE.MeshLambertMaterial({map:new THREE.Texture()})]));
 async function fixture(fail=null,empty=false,options={}){
  const urls=[],canvas={getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})},context=vm.createContext({console,performance,TextDecoder,TextEncoder,ArrayBuffer,Uint8Array,document:{createElement:()=>canvas}});
  const synthetic=v=>new vm.SyntheticModule(Object.keys(v),function(){for(const[k,x]of Object.entries(v))this.setExport(k,x);},{context});
  class TextureLoader extends THREE.Loader{load(url,onload,progress,onerror){urls.push(url);assert.ok(fs.existsSync(path.join(root,url)),url);const texture=new THREE.Texture();Promise.resolve().then(()=>fail&&url.includes(fail)?onerror?.(Error('test asset failure')):onload?.(texture));return texture;}loadAsync(url){return new Promise((resolve,reject)=>this.load(url,resolve,null,reject));}}
  const three=synthetic({...THREE,TextureLoader});
  const utils=new vm.SourceTextModule(fs.readFileSync(path.join(root,'vendor/three/utils/BufferGeometryUtils.js'),'utf8'),{context});await utils.link(()=>three);await utils.evaluate();
  const loaderSource=new vm.SourceTextModule(fs.readFileSync(path.join(root,'vendor/three/loaders/GLTFLoader.js'),'utf8'),{context});await loaderSource.link(name=>name==='three'?three:utils);await loaderSource.evaluate();
  const ActualLoader=loaderSource.namespace.GLTFLoader;
  class LocalLoader extends ActualLoader{async loadAsync(url){urls.push(url);const buffer=fs.readFileSync(path.join(root,url));return this.parseAsync(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength),'');}}
  const loader=synthetic({GLTFLoader:LocalLoader}),sky=synthetic({sharedSpaceSky:()=>({target:{texture:sharedTexture},ready:Promise.resolve(false)}),spaceSkyMaterial:()=>new THREE.ShaderMaterial({uniforms:{uBrightness:{value:1}}})}),mural=synthetic({weatherMuralEdges:mesh=>mesh});
  const modules=new Map();
  async function load(file){
   if(modules.has(file))return modules.get(file);
   const m=new vm.SourceTextModule(fs.readFileSync(file,'utf8'),{context,identifier:file});modules.set(file,m);
   await m.link(async(name,from)=>{
    if(name==='three')return three;if(name.includes('GLTFLoader'))return loader;if(name.includes('BufferGeometryUtils'))return utils;if(name.includes('shared-space-sky'))return sky;if(name.includes('painted-mural'))return mural;
    if(empty&&name.includes('chapel-art'))return synthetic({CHAPEL_ART:{},CHAPEL_SURFACES:{}});
    return load(path.resolve(path.dirname(from.identifier),name));
   });return m;
  }
  const world=await load(path.join(root,'js/world/impossible-chapel.js'));await world.evaluate();const view=world.namespace.createChapelView({mats,...options});await view.ready;
  const stars=modules.get(path.join(root,'js/world/cosmic-stars.js'));
  return{world,view,urls,context,three,utils,stars};
 }
 const primary=await fixture(null,true),{world,view,context,three,utils,stars}=primary;
 let triangles=0,draws=0;view.group.traverse(o=>{if(o.isMesh){draws++;triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);for(const attr of Object.values(o.geometry.attributes))assert.ok([...attr.array].every(Number.isFinite),'finite '+o.name);}});
 assert.ok(triangles<70000,'bounded triangle count: '+triangles);assert.ok(draws<=40);assert.equal(view.columns.length,10);assert.equal(view.artStatus.missing.length,9);assert.equal(view.artStatus.loaded,0);
 const flameMesh=view.group.getObjectByName('cappella-fiammelle'),flameMatrix=new THREE.Matrix4(),flamePosition=new THREE.Vector3();assert.ok(flameMesh.count>=200&&flameMesh.count<400,'hundreds of bounded instances');
 for(const [x,y,z]of world.namespace.CHAPEL_PRACTICAL_LIGHTS){let nearby=0;for(let i=0;i<flameMesh.count;i++){flameMesh.getMatrixAt(i,flameMatrix);flamePosition.setFromMatrixPosition(flameMatrix);if(flamePosition.distanceTo(new THREE.Vector3(x,y,z))<1.6)nearby++;}assert.ok(nearby>0,'every practical light has actual candle geometry nearby');}
 const artView=async(fail,options={})=>{const f=await fixture(fail,false,options);return{...f.view,urls:f.urls};};
 const art=await artView(false),niches=[];let artTriangles=0,artMeshes=0;art.group.traverse(o=>{if(o.isMesh){artMeshes++;artTriangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);}if(o.name==='cappella-arte-niche')niches.push(o);});
 assert.equal(art.artStatus.loaded,9);assert.equal(art.artStatus.errors.length,0);assert.equal(art.artStatus.missing.length,0);assert.equal(niches.length,4);assert.ok(niches.every(n=>n.material===niches[0].material));assert.ok(artTriangles<70000);assert.ok(artMeshes<=40);
 const spire=art.group.getObjectByName('cappella-spire'),p=spire.geometry.attributes.position,rgba=spire.geometry.attributes.color;
 assert.equal(rgba.itemSize,4);assert.equal(spire.material.map,art.group.getObjectByName('cappella-stone').material.map);assert.equal(art.surfaceStatus.loaded,3);assert.equal(art.surfaceStatus.errors.length,0);assert.equal(spire.material.transparent,true);assert.equal(spire.material.depthWrite,false);
 assert.ok(art.group.userData.columns.height>400);assert.ok(art.group.userData.columns.fadeEnd<205);
 let opaqueJoin=false,invisibleEnd=false;
 for(let i=0;i<p.count;i++){const y=p.getY(i),a=rgba.getW(i);assert.ok(a>=0&&a<=1);if(y===74){assert.equal(a,1);opaqueJoin=true;}if(y>191){assert.equal(a,0);invisibleEnd=true;}}
 assert.ok(opaqueJoin&&invisibleEnd);for(let i=0;i<p.count;i+=3)assert.ok(Math.max(p.getY(i),p.getY(i+1),p.getY(i+2))-Math.min(p.getY(i),p.getY(i+1),p.getY(i+2))>.01,'no horizontal cap');
 const failed=await artView('niche');assert.equal(failed.artStatus.loaded,8);failed.group.traverse(o=>{if(o.name==='cappella-arte-niche')assert.equal(o.material.visible,false);});
 const badSurface=await artView('ashlar-stone');assert.equal(badSurface.surfaceStatus.loaded,2);assert.equal(badSurface.group.getObjectByName('cappella-stone').material.map,mats.stone.map);assert.equal(badSurface.group.getObjectByName('cappella-spire').material.map,mats.stone.map);
 const brokenRose=await artView('rose-atlas');assert.equal(brokenRose.monument.roses.status.error,true);assert.ok(brokenRose.monument.roses.panes.every(o=>!o.visible));
 assert.equal(art.monument.statue.status.loaded,true);assert.equal(art.monument.statue.status.animated,false);assert.equal(art.monument.reliefs.every(r=>r.status.loaded),true);
 const statueBox=new THREE.Box3().setFromObject(art.monument.statue.group),statueSize=statueBox.getSize(new THREE.Vector3());assert.ok(statueSize.y>31&&statueSize.y<33);assert.ok(statueSize.z>5,'sculpture has front and rear volume');assert.ok(statueSize.x/statueSize.y<.5,'full-figure proportions');assert.equal(art.monument.statue.group.getObjectByName('custode-volto-low'),undefined,'unused LOD removed before preparation');
 const version=art.monument.candles.flames.instanceMatrix.version;art.group.visible=true;art.update(1,1,new THREE.PerspectiveCamera());assert.equal(art.monument.candles.flames.instanceMatrix.version,version,'candle animation never uploads matrices');
 art.monument.candles.extinguish();art.monument.candles.update(10);assert.equal(art.monument.candles.extinguishing,true);art.resetArt();assert.equal(art.monument.candles.extinguishing,false);assert.equal(art.monument.water.time,0);
 art.group.visible=false;art.update(10,20,new THREE.PerspectiveCamera());assert.equal(art.monument.water.time,0,'hidden room does no animation work');
 assert.equal(art.monument.water.meshes.length,3);assert.ok(art.monument.water.meshes.every(m=>m.material.uniforms.uSky.value===sharedTexture&&!m.material.depthWrite));
 let lightsAdded=0;art.group.traverse(o=>{if(o.isLight)lightsAdded++;});assert.equal(lightsAdded,0,'all new candle and window illumination is simulated');
 art.group.updateMatrixWorld(true);const wall=art.group.getObjectByName('cappella-stone'),ray=new THREE.Raycaster(new THREE.Vector3(-18,28,-829.5),new THREE.Vector3(-1,0,0),0,8);assert.equal(ray.intersectObject(wall).length,0,'rose is cut through the wall');ray.ray.origin.y=15;assert.ok(ray.intersectObject(wall).length>0,'wall below window remains solid');
 const platesModule=new vm.SourceTextModule(fs.readFileSync(path.join(root,'js/world/cosmic-sky-plates.js'),'utf8'),{context});await platesModule.link(()=>three);await platesModule.evaluate();
 const planet=new THREE.Group(),planetStars=stars.namespace.createCosmicStars({}),planetMap=new THREE.Texture(),planetPlates=platesModule.namespace.createCosmicSkyPlates(planetMap),planetDome=new THREE.Mesh();planetDome.name='cosmo-cielo-portale';planetDome.rotation.x=.4;planet.add(planetStars,planetPlates,planetDome);
 const shared=await artView(false,{planetSky:{group:planet,ready:Promise.resolve(true)}}),copy=shared.group.getObjectByName('cosmo-pianeti-nebulose'),starCopy=shared.group.getObjectByName('cosmo-stelle');
 assert.notEqual(copy.geometry,planetPlates.geometry);assert.equal(copy.geometry.drawRange.count,36);assert.equal(copy.userData.celestial.planets,0);assert.equal(planetPlates.userData.celestial.planets,4);assert.equal(planetPlates.geometry.drawRange.count,Infinity,'outside planets remain in the original batch');
 // Only the first six (or three) atlas quads contain the nebulae; discs come last.
 for(let i=0;i<copy.geometry.drawRange.count;i++)assert.ok(copy.geometry.attributes.uv.getY(copy.geometry.index.getX(i))<=.5,'no planet cell can reach the chapel draw');
 assert.deepEqual(Array.from(copy.geometry.attributes.position.array),Array.from(planetPlates.geometry.attributes.position.array),'nebula positions stay identical');
 const lowPlanet=new THREE.Group();lowPlanet.add(platesModule.namespace.createCosmicSkyPlates(planetMap,{lowQuality:true}));const lowView=await artView(false,{lowQuality:true,planetSky:{group:lowPlanet,ready:Promise.resolve(true)}});assert.equal(lowView.group.getObjectByName('cosmo-pianeti-nebulose').geometry.drawRange.count,18,'low quality keeps its three nebulae');
 let lowTriangles=0;lowView.group.traverse(o=>{if(o.isMesh)lowTriangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);});assert.ok(lowTriangles<artTriangles*.8);assert.ok(lowView.monument.candles.count>=200&&lowView.monument.candles.count<art.monument.candles.count);assert.ok(lowView.monument.water.meshes.every(m=>m.material.uniforms.uColumnCount.value===2));
 assert.equal(copy.material.map,planetMap);assert.notEqual(copy.material,planetPlates.material);assert.equal(planetPlates.parent,planet);assert.equal(starCopy.geometry,planetStars.geometry);assert.equal(starCopy.material.onBeforeCompile,planetStars.material.onBeforeCompile);assert.equal(starCopy.material.customProgramCacheKey,planetStars.material.customProgramCacheKey);
 assert.ok(shared.group.getObjectByName('cappella-cielo-condiviso').quaternion.angleTo(planetDome.quaternion)<1e-7);planetPlates.material.color.setScalar(.1);assert.equal(copy.material.color.r,.85,'planet blackout cannot extinguish the chapel sky');
 const old={x:0,z:-852.5},blocked=view.move(0,-853.2,old);assert.equal(blocked[1],old.z,'altar platform is solid');assert.equal(view.move(13,-855,{x:13,z:-852.5})[1],-855,'side aisle remains open');assert.equal(view.move(0,-900,{x:0,z:-870})[1],view.bounds[2]);
 const c=view.columns[0];assert.equal(view.move(c[0],c[1],{x:c[0]+3,z:c[1]})[0],c[0]+3,'column has collision');
 const event=new vm.SourceTextModule(fs.readFileSync(path.join(root,'js/events/chapel.js'),'utf8'),{context});await event.link(n=>n==='three'?three:world);await event.evaluate();
 const scene=new THREE.Scene(),parent=new THREE.Group(),other=new THREE.Group(),retired={group:new THREE.Group(),gone:true},hemi=new THREE.HemisphereLight(0x2c4a44,0x08100e,.4),camera=new THREE.PerspectiveCamera(73,.5,.05,40);scene.add(parent,other,hemi,camera,retired.group);other.visible=false;scene.fog=new THREE.FogExp2(0x050a08,.05);scene.background=new THREE.Color(0x050a08);const fog=scene.fog;
 const box=[-1.55,1.55,-514,-480.6],move=()=>null,player={pos:new THREE.Vector3(-.6,1.62,-487.5),yaw:Math.PI/2,pitch:.1,box,constrainMove:move,forward:new THREE.Vector3(-1,0,0),frozen:false,speedNow:0};
 const actBtn={textContent:'',classList:{hidden:true,add(){this.hidden=true;},remove(){this.hidden=false;}}},fade={style:{opacity:'0'}},subtitle={style:{opacity:'1'}},audio={stopMotif(){},duck(){},ambientCue(kind,p){assert.equal(kind,'vent');assert.equal(p.length,3);sounds++;return{stop(){stops++;}};}};let busy=false,prepares=0,sounds=0,stops=0;
 const bendMap=v=>v;const lights={mapPoint:bendMap,lamps:[{x:0,y:2.38,z:-490,mode:'pulse',t:8.1}],override:null,setLamps(list){this.lamps=list.map(([x,y,z])=>({x,y,z,mode:'on',t:0}));},grade({fog,hemi:h}){scene.fog.color.setHex(fog);scene.background.setHex(fog);hemi.color.setHex(h[0]);hemi.groundColor.setHex(h[1]);hemi.intensity=h[2];}};
 const C=event.namespace.createChapelVisit({view,scene,camera,player,lights,audio,getCellar:()=>retired,story:{busy:()=>busy},prepare:async()=>{prepares++;},actBtn,fade,subtitle});assert.equal(C.enter(),false,'cannot enter unprepared scene');await Promise.all([C.prepare(),C.prepare()]);assert.equal(prepares,1,'deduplicated warmup');
 C.watchParent(.1,true);assert.equal(C.near,true);const pose=player.pos.clone(),parentYaw=player.yaw;
 C.act();assert.equal(C.state,'entering');const frozen=JSON.stringify([C.state,player.pos.toArray(),fade.style]);C.update(0,0);assert.equal(JSON.stringify([C.state,player.pos.toArray(),fade.style]),frozen,'pause does not advance transition');
 const step=(seconds)=>{for(let i=0;i<Math.round(seconds*60);i++)C.update(1/60,i/60);};step(1.3);assert.equal(C.state,'inside');assert.equal(parent.visible,false);assert.equal(C.group.visible,true);assert.equal(lights.mapPoint,null,'parent bend cannot move chapel lights');assert.equal(Number(subtitle.style.opacity),0);assert.equal(camera.far,240);assert.notEqual(player.box,box);assert.equal(lights.lamps.length,2,'two fixed candle sources keep both pools active');
 player.pos.z=-840;step(15);step(15);assert.equal(sounds,1,'one ambient cue, no loop/backlog');
 player.pos.set(0,1.62,-801.45);player.forward.set(0,0,-1);C.act();assert.equal(C.state,'inside','stale prompt cannot activate while looking away');player.forward.set(0,0,1);C.update(.1,30);assert.equal(C.near,true);C.act();step(1.27);
 assert.equal(C.state,'idle');assert.equal(C.occupied,false);assert.equal(C.group.visible,false);assert.equal(parent.visible,true);assert.equal(other.visible,false);assert.equal(retired.group.visible,false,'retired seamless preview must not be resurrected');assert.equal(scene.fog,fog);assert.equal(hemi.intensity,.4);assert.equal(hemi.color.getHex(),0x2c4a44);assert.equal(hemi.groundColor.getHex(),0x08100e);assert.equal(camera.fov,73);assert.equal(camera.far,40);assert.ok(player.pos.equals(pose));assert.equal(player.yaw,parentYaw);assert.equal(player.box,box);assert.equal(player.constrainMove,move);assert.equal(lights.mapPoint,bendMap);assert.equal(lights.lamps[0].mode,'pulse');assert.equal(lights.lamps[0].t,8.1);assert.equal(Number(subtitle.style.opacity),1);assert.ok(stops>=1);
 C.watchParent(.1,true);assert.equal(C.near,false,'return debounce prevents accidental immediate re-entry');C.watchParent(1,true);player.forward.set(-1,0,0);C.watchParent(.1,true);C.act();step(1.3);assert.equal(C.state,'inside');
 // A debug/direct room switch owns the destination: cancellation may not
 // resurrect the old ward or restore its caption/lights over the new room.
 parent.visible=false;other.visible=true;busy=true;C.update(.02,0);assert.equal(C.occupied,false);assert.equal(parent.visible,false);assert.equal(other.visible,true);assert.equal(C.group.visible,false);assert.equal(player.constrainMove,move);
 console.log(JSON.stringify({result:'PASS',triangles,draws,artTriangles,artMeshes,artLoaded:art.artStatus.loaded,lowTriangles,lowCandles:lowView.monument.candles.count,columns:view.columns.length,checks:['finite geometry','actual asset files / shared geometry and textures','static statue / instanced candles / shared niche texture','bounded high/low geometry / real window holes / shared reflection panorama','failed art fallback','altar/column/room collisions','warmup deduplication','entry/return','pause','parent visibility/pose/FOV/fog/lamps/caption restoration','one owned sound','debounce','stale action rejection','external transition cancellation']}));
})().catch(error=>{console.error(error);process.exitCode=1;});

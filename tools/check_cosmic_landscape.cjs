// node --experimental-vm-modules tools/check_cosmic_landscape.cjs
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),crypto=require('node:crypto');
const cp=require('node:child_process');
const root=path.resolve(__dirname,'..');
(async()=>{
  const THREE=await import(pathToFileURL(path.join(root,'vendor/three/three.module.min.js')));
  const requested=[];let embeddedImages=0;
  class TextureLoader {
    load(url,done) {
      const embedded=url.startsWith('data:image/webp;base64,');
      if(embedded){embeddedImages++;assert.ok(url.length<140000,'bounded baked sky atlas');}else{assert.ok(fs.statSync(path.join(root,url)).size>1000,'asset must be in repository');requested.push(url);}
      const t=new THREE.Texture({width:url.includes('galaxy')?1500:1024,height:embedded?512:url.includes('galaxy')?768:1024,complete:true});
      queueMicrotask(()=>done(t));return t;
    }
  }
  const bakedRequests=[];
  const context=vm.createContext({console,Response,Blob,DecompressionStream,fetch:async url=>{bakedRequests.push(url);return new Response(fs.readFileSync(path.join(root,url)));}}),exports={...THREE,TextureLoader};
  const three=new vm.SyntheticModule(Object.keys(exports),function(){for(const[k,v]of Object.entries(exports))this.setExport(k,v);},{context});
  const cache=new Map();
  async function moduleAt(file) {
    if(cache.has(file))return cache.get(file);
    const m=new vm.SourceTextModule(fs.readFileSync(file,'utf8'),{context,identifier:file});cache.set(file,m);
    await m.link(specifier=>specifier==='three'?three:moduleAt(path.resolve(path.dirname(file),specifier)));return m;
  }
  const module=await moduleAt(path.join(root,'js/world/cosmic-landscape.js'));await module.evaluate();
  const landscape=module.namespace.createCosmicLandscape({x:1.4,z:-4.5,uvScale:[1.6,1.6]});
  assert.equal(await landscape.ready,true);assert.equal(landscape.status.loaded,true);
  assert.deepEqual(requested,['assets/tex/cosmic_ground.webp','assets/tex/cosmic_lava.webp']);
  assert.deepEqual(bakedRequests,['assets/tex/space-baked/00.rgba.gz']);assert.equal(landscape.status.sharedSky,true);
  let triangles=0,draws=0;
  landscape.group.traverseVisible(o=>{
    if(o.isMesh){triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3*(o.geometry.isInstancedBufferGeometry?o.geometry.instanceCount:1);draws++;}
    else if(o.isPoints)draws++;
    if(o.geometry)for(const v of o.geometry.attributes.position.array)assert.ok(Number.isFinite(v));
  });
  assert.equal(draws,8);assert.ok(triangles<9000);assert.equal(embeddedImages,1);
  const plates=landscape.group.getObjectByName('cosmo-pianeti-nebulose');assert.equal(plates.geometry.index.count/3,20);assert.equal(plates.userData.celestial.planets,4);assert.equal(plates.userData.celestial.nebulae,6);
  assert.equal(plates.material.isMeshBasicMaterial,true);assert.equal(plates.material.side,THREE.FrontSide);assert.equal(plates.material.depthWrite,false);assert.equal(plates.material.depthTest,true,'tunnel masonry must occlude every new sky plate');assert.equal(plates.material.fog,false);
  const pp=plates.geometry.attributes.position,pt=plates.geometry.attributes.uv;
  for(let i=0;i<pp.count;i+=4){const a=new THREE.Vector3().fromBufferAttribute(pp,i),b=new THREE.Vector3().fromBufferAttribute(pp,i+1),c=new THREE.Vector3().fromBufferAttribute(pp,i+2);assert.ok(b.sub(a).cross(c.sub(a)).dot(a)<0,'each 2.5D face points inward');}
  for(const n of pt.array)assert.ok(n>=0&&n<=1,'atlas UVs remain in their static cells');
  const platesModule=await moduleAt(path.join(root,'js/world/cosmic-sky-plates.js')),lowPlates=platesModule.namespace.createCosmicSkyPlates(plates.material.map,{lowQuality:true});assert.equal(lowPlates.geometry.index.count/3,14);assert.equal(lowPlates.userData.celestial.nebulae,3);
  const stars=landscape.group.getObjectByName('cosmo-stelle');
  assert.equal(stars.geometry.attributes.position.count,3500);assert.equal(stars.material.map,null,'sky detail adds no texture');
  assert.equal(stars.material.blending,THREE.AdditiveBlending);assert.ok(stars.userData.celestial.clusters>0);
  assert.equal(stars.userData.celestial.distantGalaxies,5);
  const stellarShader={vertexShader:THREE.ShaderLib.points.vertexShader,fragmentShader:THREE.ShaderLib.points.fragmentShader};
  stars.material.onBeforeCompile(stellarShader);
  assert.ok(stellarShader.vertexShader.includes('size * aSize')&&stellarShader.fragmentShader.includes('gl_PointCoord'));
  let warm=0,cool=0,galaxies=0,big=0;
  const st=stars.geometry.attributes;
  for(let i=0;i<st.position.count;i++){
    assert.ok(Math.abs(Math.hypot(st.position.getX(i),st.position.getY(i),st.position.getZ(i))-46)<1e-4);
    if(st.color.getX(i)>st.color.getZ(i))warm++;if(st.color.getZ(i)>st.color.getX(i))cool++;
    if(st.aGlyph.getX(i)===1)galaxies++;if(st.aSize.getX(i)>5)big++;
  }
  assert.ok(warm>100&&cool>100&&big>10);assert.equal(galaxies,5);
  const starModule=await moduleAt(path.join(root,'js/world/cosmic-stars.js'));
  const lowStars=starModule.namespace.createCosmicStars({lowQuality:true});
  assert.equal(lowStars.geometry.attributes.position.count,1400);assert.equal(lowStars.userData.celestial.distantGalaxies,3);
  assert.equal(landscape.lava.fire.count,18,'bounded distant flames');
  const flames=landscape.lava.fire.flames;
  assert.equal(flames.material.uniforms.uBurstHeight.value,.95,'the shared fire retains the original lava peak');
  assert.deepEqual(Object.keys(flames.material.defines),[],'morgue reveal logic stays disabled on the planet');
  assert.equal(flames.geometry.attributes.aOnset,undefined);
  assert.equal(flames.material.uniforms.uHeightScale.value,.9,'all flame heights, including peaks, reduced by exactly ten percent');
  assert.equal(flames.material.depthWrite,false);assert.equal(flames.material.map,undefined,'no extra flame asset');
  assert.ok(flames.geometry.attributes.aShape.getY(0)!==flames.geometry.attributes.aShape.getY(1),'uneven tongues');
  for(let i=0;i<18;i++){assert.ok(flames.geometry.attributes.aShape.getX(i)>=.459);assert.ok(flames.geometry.attributes.aShape.getY(i)>=.399,'taller tongues remain readable at hill distance');}
  // Real geometric relief with normals for the existing vertex-lighting path;
  // the complete player footprint stays flat and free of rocks.
  assert.ok(landscape.groundMaterial.isMeshLambertMaterial&&landscape.groundMaterial.vertexColors);
  assert.equal(landscape.groundMaterial.map,landscape.groundTexture);
  assert.ok(!landscape.groundMaterial.normalMap&&!landscape.groundMaterial.roughnessMap);
  const shader={fragmentShader:THREE.ShaderLib.lambert.fragmentShader};
  landscape.groundMaterial.onBeforeCompile(shader);
  assert.ok(shader.fragmentShader.includes('outgoingLight += diffuseColor.rgb'),'starlight reuses sampled albedo');
  assert.equal((shader.fragmentShader.match(/#include <opaque_fragment>/g)||[]).length,1,'valid shader insertion point');
  for(const name of ['cosmo-terreno','cosmo-massi']) {
    const g=landscape.group.getObjectByName(name).geometry,n=g.attributes.normal;
    assert.equal(n.count,g.attributes.position.count);
    for(let i=0;i<n.count;i++)assert.ok(Math.abs(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))-1)<1e-5,'valid geometric normals');
  }
  for(let x=1.8;x<=8.4;x+=.1)for(const offset of [-.82,-.5,0,.5,.82])assert.ok(Math.abs(landscape.height(x,-4.5+offset)+.02)<1e-8,'player footprint stays flat');
  const terrainPositions=landscape.group.getObjectByName('cosmo-terreno').geometry.attributes.position;let guardVertices=0;
  for(let i=0;i<terrainPositions.count;i++)if(terrainPositions.getX(i)<10.4&&Math.abs(terrainPositions.getZ(i)+4.5)<=.840001){
    assert.ok(Math.abs(terrainPositions.getY(i)+.02)<1e-6,'rendered walking strip is flat too');
    if(Math.abs(Math.abs(terrainPositions.getZ(i)+4.5)-.84)<1e-6)guardVertices++;
  }
  assert.ok(guardVertices>0,'explicit edge rows protect the full footprint');
  const banks=[];for(let x=3;x<9;x+=.25)banks.push(landscape.height(x,-3),landscape.height(x,-6));
  assert.ok(Math.max(...banks)-Math.min(...banks)>.03,'small real relief along the banks');
  const rocks=landscape.group.getObjectByName('cosmo-massi').geometry.attributes.position;
  for(let i=0;i<rocks.count;i++)if(rocks.getX(i)<=8.72)assert.ok(Math.abs(rocks.getZ(i)+4.5)>.82,'keep rocks beyond the full reachable player footprint');
  const lava=landscape.group.getObjectByName('cosmo-lava-incandescente'),lavaPositions=lava.geometry.attributes.position;
  assert.ok(lava.material.isMeshBasicMaterial&&lava.material.alphaTest>0&&!lava.material.depthWrite);
  assert.ok(lavaPositions.count>0,'real terrain geometry carries the lava overlay');
  for(let i=0;i<lavaPositions.count;i++)if(lavaPositions.getX(i)<10.4)assert.ok(Math.abs(lavaPositions.getZ(i)+4.5)>.84,'lava stays outside the playable strip');
  const ground=landscape.group.getObjectByName('cosmo-terreno');ground.updateMatrixWorld(true);
  const detailModule=await moduleAt(path.join(root,'js/world/cosmic-details.js'));
  const deadwood=detailModule.namespace.createCosmicDeadwood({terrainGeometry:ground.geometry,x:1.4,z:-4.5});deadwood.computeBoundingBox();
  assert.ok(deadwood.boundingBox.min.x>20,'all trunks and roots remain in the distance, beyond the whole playable area');
  assert.ok(deadwood.attributes.position.count/3<1000,'static deadwood triangle budget');deadwood.dispose();
  const dome=landscape.group.getObjectByName('cosmo-cielo-portale');
  assert.equal(dome.material.side,THREE.BackSide);assert.equal(dome.material.depthTest,true);assert.equal(dome.material.depthWrite,false);assert.equal(dome.material.uniforms.uTex.value.image.width,2048);
  const sharedModule=await moduleAt(path.join(root,'js/world/shared-space-sky.js'));
  assert.equal(sharedModule.namespace.sharedSpaceSky().target.texture,dome.material.uniforms.uTex.value,'both worlds share one texture object');
  const otherMaterial=sharedModule.namespace.spaceSkyMaterial(dome.material.uniforms.uTex.value);
  otherMaterial.uniforms.uBrightness.value=.42;assert.equal(dome.material.uniforms.uBrightness.value,1,'brightness uniforms are instance-local');
  assert.equal(stars.visible,true,'existing fine star points remain as detail and decoding fallback');
  const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0);
  const fireAnchors=landscape.lava.fire.anchors;
  for(let i=0;i<fireAnchors.count;i++){
    const x=fireAnchors.getX(i),z=fireAnchors.getZ(i);assert.ok(x>20,'flames stay beyond the walking area');
    ray.set(new THREE.Vector3(x,100,z),down);const hit=ray.intersectObject(ground)[0];
    assert.ok(hit&&Math.abs(fireAnchors.getY(i)-hit.point.y-.013)<1e-5,'each flame rests on its actual terrain triangle');
  }
  const boulderModule=await moduleAt(path.join(root,'js/world/cosmic-boulders.js'));
  const models=boulderModule.namespace.createCosmicBoulders({terrainGeometry:ground.geometry,x:1.4,z:-4.5,groundTint:()=>1,uvScale:[1.6,1.6]});
  for(const model of models){
    model.computeBoundingBox();
    assert.ok(model.boundingBox.max.y-model.boundingBox.min.y>.35,'boulders have real vertical volume');
    const p=model.attributes.position,tex=model.attributes.uv,edges=new Map();
    const key=i=>[p.getX(i),p.getY(i),p.getZ(i)].map(n=>n.toFixed(6)).join(',');
    for(let i=0;i<p.count;i+=3){
      for(let j=0;j<3;j++){
        const pair=[key(i+j),key(i+(j+1)%3)].sort().join('|');edges.set(pair,(edges.get(pair)||0)+1);
      }
      const area=(tex.getX(i+1)-tex.getX(i))*(tex.getY(i+2)-tex.getY(i))-(tex.getY(i+1)-tex.getY(i))*(tex.getX(i+2)-tex.getX(i));
      assert.ok(Math.abs(area)>1e-8,'face UVs retain area even on vertical rock sides');
    }
    for(const uses of edges.values())assert.equal(uses,2,'rock surfaces are closed, without cracks between triangles');
    const center=model.boundingBox.getCenter(new THREE.Vector3());
    ray.set(new THREE.Vector3(center.x,100,center.z),down);
    assert.ok(model.boundingBox.min.y<ray.intersectObject(ground)[0].point.y,'rock base is embedded in the rendered terrain');
    model.dispose();
  }
  for(let i=0;i<lavaPositions.count;i+=Math.max(1,Math.floor(lavaPositions.count/25))){
    // Triangle centroids avoid precision ambiguity at shared edges.
    const k=Math.floor(i/3)*3,p=new THREE.Vector3();
    for(let j=0;j<3;j++)p.add(new THREE.Vector3().fromBufferAttribute(lavaPositions,k+j));p.divideScalar(3);
    ray.set(new THREE.Vector3(p.x,p.y+5,p.z),down);
    const hit=ray.intersectObject(ground)[0];assert.ok(hit&&Math.abs(p.y-hit.point.y-.006)<1e-5,'lava conforms to rendered triangles instead of floating or flickering');
  }
  const camera=new THREE.PerspectiveCamera(),scene=new THREE.Scene(),sky=landscape.group.getObjectByName('cosmo-cielo-infinito');
  scene.add(landscape.group);camera.position.set(4,1.62,-4.5);landscape.followCamera(camera);
  assert.ok(sky.position.distanceTo(camera.position)<1e-8);
  const original=dome.quaternion.clone();camera.rotation.set(.3,1.8,0);landscape.followCamera(camera);
  assert.ok(dome.quaternion.angleTo(original)<1e-7,'look must not rotate the celestial plate');
  assert.equal(stars.geometry.attributes.position.version,0,'static stars never upload moving buffers');
  assert.equal(plates.geometry.attributes.position.version,0,'new sky detail never uploads moving buffers');
  landscape.setSurfaceBrightness(.85);
  const groundColour=landscape.groundMaterial.color.toArray(),matVersion=dome.material.version;
  for(const light of [.73,.97,.2,0]){
    landscape.setSkyBrightness(light);assert.equal(dome.material.uniforms.uBrightness.value,light);assert.equal(dome.material.version,matVersion);
    assert.equal(lava.material.color.r,.85*1.15,'sky modulation leaves lava at its fixed mean');assert.equal(flames.material.uniforms.uLevel.value,.85);
    assert.deepEqual(landscape.groundMaterial.color.toArray(),groundColour,'terrain and rock tint remain steady');
    assert.equal(landscape.group.getObjectByName('cosmo-falo-lontano').material.opacity,.85*.8,'campfire is independent of sky pulses');
  }
  landscape.setSurfaceBrightness(0);assert.equal(lava.material.color.r,0,'the final blackout explicitly extinguishes lava');
  assert.equal(flames.visible,false,'flames respect the final blackout');
  assert.equal(dome.material.uniforms.uBrightness.value,0,'shared sky follows blackout without altering the portal instance');
  assert.equal(plates.material.color.r,0,'new planets and nebulae follow the same blackout');
  const campfire=landscape.group.getObjectByName('cosmo-falo-lontano');assert.ok(campfire.position.x>20&&campfire.position.z>-4.5+8,'campfire is distant and outside the lane');assert.equal(campfire.material.opacity,0,'fire follows the existing blackout');assert.equal(campfire.material.map,null,'fire adds no texture download');
  let uploads=0,compiles=0;
  const renderer={initTexture(){uploads++;},async compileAsync(group,c,s){assert.equal(group,landscape.group);assert.equal(c,camera);assert.equal(s,scene);compiles++;}};
  await Promise.all([landscape.prepare(renderer,scene,camera),landscape.prepare(renderer,scene,camera)]);
  assert.equal(uploads,4);assert.equal(compiles,1);assert.equal(landscape.status.prepared,true);
  // Guard legacy movement/reset outside the explicit gaze/voice timing hooks;
  // exploration look is controlled only by the player.
  const side=require('./direction_baseline.cjs').side(fs.readFileSync(path.join(root,'js/events/side-fold.js'),'utf8')).replace('sky(0); surface(0);','sky(0);').replace('sky(0.85); surface(.85);','sky(0.85);');
  const digest=s=>crypto.createHash('sha256').update(s).digest('hex');
  // The only allowed change in this block is removal of the old observation
  // caption. Its complete movement, lighting, timing and state machine remain
  // covered by the normalized byte hash.
  const movement=side.slice(side.indexOf('  // movimento: dal tunnel'),side.indexOf('  F.applyCamera')).replace(" say?.('Un altro mondo.', 2600);",'');
  assert.equal(digest(movement),'b79eb19e02d8e87acbcfae28ce97fb69b70d5927bb190d589427035c3f9f2f34');
  assert.equal(digest(side.slice(side.indexOf('  F.reset ='),side.indexOf('  // animazioni leggere'))),'8c354af9c943e4dfdca5a8079db57db18f7a4aee1211ecdf28a3121144729815');
  const baseline='3286f8ab369e0919f2f3a4acad1474a218ea615e';
  const old=cp.execFileSync('git',['show',baseline+':js/world/cosmic-details.js'],{cwd:root,encoding:'utf8'});
  const current=fs.readFileSync(path.join(root,'js/world/cosmic-details.js'),'utf8');
  assert.equal(current.slice(0,current.indexOf('export function createCosmicSkyAccent')),old.slice(0,old.indexOf('export function createCosmicSkyAccent')),'deadwood and ground details are unchanged');
  // Later approved images: tunnel/morgue artwork, Agnese and the separate chapel.
  // The planet's assets, controls, renderer and lava stay on their original guard.
  const normalizedSide=side.replace("  const surface = (v) => landscape.setSurfaceBrightness(v);\n  surface(.85); // Lava and campfire keep the former mean, independent of sky pulses.\n",'');
  assert.equal(normalizedSide,cp.execFileSync('git',['show','651c6bb:js/events/side-fold.js'],{cwd:root,encoding:'utf8'}),'only independent surface brightness hooks change in the event');
  assert.equal(cp.execFileSync('git',['diff','3a11b3e','--','assets/','js/player/','js/render/','js/world/cosmic-lava.js',':!assets/models/agnese/suor-agnese.glb',':!assets/tex/chapel/'],{cwd:root,encoding:'utf8'}),'','planet assets, controls, renderer and lava remain unchanged');
  console.log(JSON.stringify({result:'PASS',triangles,draws,boulders:models.length,assets:requested,embeddedImages,sky:'one shared portal panorama plus existing fine stars and 2.5D planets/clouds',walkingLane:'flat and clear',rocks:'closed volumes, embedded bases, face-projected texture',lava:'fitted to terrain, outside walking strip, follows blackout',panorama:'2048x1024, shared texture object, fixed world orientation',preparation:'four uploads, one compilation',stateMachine:'unchanged'}));
})().catch(e=>{console.error(e);process.exitCode=1;});

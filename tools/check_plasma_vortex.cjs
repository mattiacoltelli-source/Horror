// node --experimental-vm-modules tools/check_plasma_vortex.cjs
// Real controller/Three objects; the browser tour separately covers the nun GLB
// and shader compilation. Here verify lifecycle, reduced motion and budgets.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),root=path.resolve(__dirname,'..');
(async()=>{
  const THREE=await import(pathToFileURL(path.join(root,'vendor/three/three.module.min.js')));
  for(const reduced of [false,true]){
    let clock=0,finished=0;const keys=new Set(),fire=new EventTarget();fire.classList={toggle(){}};
    const gradient={addColorStop(){}},drawing={createRadialGradient:()=>gradient,fillRect(){}};
    const context=vm.createContext({console,performance:{now:()=>clock*1000},matchMedia:()=>({matches:reduced}),
      document:{createElement:()=>({getContext:()=>drawing}),getElementById:()=>fire},
      addEventListener:(type,fn)=>keys.add(fn),removeEventListener:(type,fn)=>keys.delete(fn)});
    const namespace=values=>new vm.SyntheticModule(Object.keys(values),function(){for(const[k,v]of Object.entries(values))this.setExport(k,v);},{context});
    const module=new vm.SourceTextModule(fs.readFileSync(path.join(root,'js/events/lightblade.js'),'utf8'),{context});
    // Il fumo della dissolvenza e' quello vero; atlante e texture sono finti (qui non c'e' immagine).
    const tex=()=>new THREE.Texture(),smokeStub=namespace({SMOKE_VERT:'',SMOKE_FRAG_ATLAS:'',getMistTexture:tex,getNoiseTexture:tex,loadSmokeLookTextures:async()=>({atlas:tex()})});
    const burst=new vm.SourceTextModule(fs.readFileSync(path.join(root,'js/world/smoke-burst.js'),'utf8'),{context});await burst.link(name=>name==='three'?namespace(THREE):smokeStub);
    await module.link(name=>name==='three'?namespace(THREE):name.endsWith('smoke-burst.js')?burst:name.endsWith('drain-presence-flow.js')?smokeStub:name.endsWith('agnese-presence.js')?namespace({loadAgnese:async()=>{},createAgnesePresence(){}}):namespace({GLTFLoader:class{}}));await module.evaluate();
    const group=new THREE.Group(),camera=new THREE.PerspectiveCamera(),player={pos:new THREE.Vector3(0,1.62,-302),yaw:0,pitch:0},warm=new THREE.PointLight(0xdd8844,12);
    camera.position.copy(player.pos);
    const blade=module.namespace.createLightBlade({group,camera,player,warm,audio:{},say(){},finish:()=>finished++,z0:-300,text:'ending'});
    const core=camera.getObjectByName('plasma-nucleo'),sparks=camera.getObjectByName('plasma-scintille'),bolt=group.getObjectByName('plasma-proiettile');
    assert.equal(core.geometry.index.count/3,1064);assert.equal(bolt.geometry.index.count/3,720);assert.equal(sparks.geometry.attributes.position.count,26);
    assert.equal(core.material.blending,THREE.NormalBlending);assert.ok(!/sampler|texture2D|n3\(|for\s*\(/.test(core.material.fragmentShader));
    let lights=0;for(const g of [group,camera])g.traverse(o=>{if(o.isLight)lights++;});assert.equal(lights,0,'reuse the supplied light');
    // Keep asset loading out of this CPU test; the real model is in cinematic QA.
    blade.load=()=>Promise.resolve();await blade.start();
    const step=seconds=>{for(let i=0;i<Math.round(seconds*60);i++){clock+=1/60;blade.update(1/60);}};
    step(.4);const t=core.material.uniforms.uT.value,positions=Array.from(sparks.geometry.attributes.position.array);
    step(.4);if(reduced){assert.equal(core.material.uniforms.uT.value,0);assert.deepEqual(Array.from(sparks.geometry.attributes.position.array),positions);}else{assert.ok(core.material.uniforms.uT.value>t);assert.notDeepEqual(Array.from(sparks.geometry.attributes.position.array),positions);}
    step(2.5);assert.equal(blade.state,'wait');fire.dispatchEvent(new Event('pointerdown'));assert.equal(blade.state,'charge');step(.6);assert.equal(blade.state,'bolt');
    const smoke=group.getObjectByName('agnese-dissolvenza');assert.equal(smoke.visible,false,'niente fumo prima del colpo');step(2.2);assert.equal(blade.nun.visible,true,'si consuma, non sparisce di colpo');
    assert.equal(smoke.visible,!reduced);if(!reduced){const P=smoke.geometry.attributes.iPos.array,A=smoke.geometry.attributes.iA.array;assert.ok([...P,...A].every(Number.isFinite));assert.ok([...A].some((v,i)=>i%4===0&&v>0&&v<1),'volute vive');}
    step(4);assert.equal(blade.nun.visible,false,'consumata del tutto');step(8.8);assert.equal(smoke.visible,false);assert.equal(blade.state,'done');assert.equal(blade.active,false);assert.equal(finished,1);assert.equal(keys.size,0);assert.equal(warm.intensity,12);assert.equal(warm.color.getHex(),0xdd8844);
    assert.equal(core.parent.visible,false);assert.equal(bolt.parent.visible,false);
    await blade.start();step(.2);blade.abort();assert.equal(blade.active,false);assert.equal(keys.size,0);assert.equal(core.parent.visible,false);assert.equal(warm.intensity,12);
  }
  console.log('Plasma vortex PASS: unchanged mesh/particle/light budgets, animated/static reduced-motion currents, charge/bolt/impact/ending, one finish and complete abort cleanup.');
})().catch(error=>{console.error(error);process.exitCode=1;});

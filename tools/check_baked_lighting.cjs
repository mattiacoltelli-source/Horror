// Real atlas data and material hooks; no WebGL/FPS claims in this CPU test.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
(async()=>{
 const root=path.resolve(__dirname,'..'),T=await import('file://'+root+'/vendor/three/three.module.min.js');
 const context=vm.createContext({console,performance,setTimeout,Uint8Array}),three=new vm.SyntheticModule(Object.keys(T),function(){for(const k of Object.keys(T))this.setExport(k,T[k]);},{context});
 const yields=new vm.SyntheticModule(['yieldPreparation'],function(){this.setExport('yieldPreparation',()=>new Promise(r=>setTimeout(r,0)));},{context});
 const mod=new vm.SourceTextModule(fs.readFileSync(root+'/js/world/baked-lighting.js','utf8'),{context});await mod.link(n=>n==='three'?three:yields);await mod.evaluate();const {createBakedLighting,segmentOccluded}=mod.namespace;
 const config={bounds:[-2,2,-10,0],height:3,lamps:[[0,2.7,-5]],occluders:[[-.5,0,-6,.5,1.4,-5.7]],quality:'low'};
 assert.equal(segmentOccluded([0,.025,-7],[0,2.7,-5],config.occluders),true);assert.equal(segmentOccluded([1.5,.025,-7],[0,2.7,-5],config.occluders),false);
 const group=new T.Group(),material=new T.MeshLambertMaterial(),mesh=new T.Mesh(new T.BoxGeometry(),material);group.add(mesh);const f=createBakedLighting({...config,root:group});f.install(group);await f.ready;
 assert.ok(f.status.prepared&&f.status.bytes===24*24*6*4);assert.equal(f.texture.generateMipmaps,false);assert.notEqual(mesh.material,material);assert.equal(material.bakedLightingMap,undefined,'shared room source untouched');assert.equal(mesh.material.bakedLightingMap,f.texture);const once=mesh.material;f.install(group);assert.equal(mesh.material,once);
 const pixel=(x,z)=>{const n=f.status.size[0],ix=Math.floor((x+2)/4*n),iy=Math.floor((z+10)/10*n);return f.texture.image.data[(iy*n+ix)*4];};
 const clear=createBakedLighting({...config,occluders:[],root:new T.Group()});await clear.ready;const at=(field,x,z)=>{const n=field.status.size[0];return field.texture.image.data[(Math.floor((z+10)/10*n)*n+Math.floor((x+2)/4*n))*4];};
 assert.ok(pixel(0,-7)<at(clear,0,-7)*.7,'static obstacle casts a baked shadow');assert.ok(at(clear,0,-5)>at(clear,0,-9),'localized illumination falls off');
 const lamps=[{x:0,y:2.7,z:-5,level:.8}];f.sync(lamps,0xff8844);assert.equal(f.levels.value.x,.8);lamps[0].level=0;f.sync(lamps,0xff8844);assert.equal(f.levels.value.x,0,'blackout removes baked contribution too');group.position.z=30;lamps[0].z=25;lamps[0].level=1;f.sync(lamps,0xff8844);assert.equal(f.levels.value.x,1,'seamless preview offset retains lighting coordinates');group.visible=false;f.sync(lamps,0xff8844);assert.equal(f.levels.value.length(),0,'hidden rooms have no stale energy');
 const high=createBakedLighting({...config,root:new T.Group(),quality:'high'});await high.ready;assert.ok(high.status.bytes>f.status.bytes);assert.equal(high.status.fixtures,1);
 console.log(JSON.stringify({result:'PASS',low:f.status,high:high.status,checks:['occlusion negative control','falloff','source materials unchanged','shared atlas / no duplicate patch','blackout sync','preview translation','hidden room','quality memory budget']}));
})().catch(e=>{console.error(e);process.exitCode=1;});

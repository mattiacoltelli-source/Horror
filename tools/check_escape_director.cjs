const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
(async()=>{
 const root=path.resolve(__dirname,'..'),T=await import('file://'+root+'/vendor/three/three.module.min.js'),context=vm.createContext({console}),three=new vm.SyntheticModule(Object.keys(T),function(){for(const[k,v]of Object.entries(T))this.setExport(k,v);},{context});
 const m=new vm.SourceTextModule(fs.readFileSync(root+'/js/events/escape-director.js','utf8'),{context});await m.link(()=>three);await m.evaluate();const measurements=[];
 for(const reduced of[false,true]){
  const camera=new T.PerspectiveCamera(68,.448,.05,36),player={pos:new T.Vector3(0,1.62,-413.75),forward:new T.Vector3(),speedNow:0},art={obstacle:{position:new T.Vector3(-.52,6.83,-416)},rightObstacle:{position:new T.Vector3(.52,6.83,-418.75)}},d=m.namespace.createEscapeDirector({camera,player,art,z0:-400,reduced}),dt=1/120;
  d.start();let early=null,late=null,maxTurn=0;
  for(let i=0;i<300;i++){const t=i*dt,q=camera.quaternion.clone();d.update({stage:{id:'revelation',duration:5.5},elapsed:t*2.2,realAge:t},dt);maxTurn=Math.max(maxTurn,q.angleTo(camera.quaternion)/dt);if(i===66)early=player.pitch;if(i===246)late=player.pitch;assert.ok(camera.quaternion.toArray().every(Number.isFinite));}
  assert.ok(early<-.3,'void shot points off the walkway');assert.ok(late>.2,'the next shot reaches the breaking roof');assert.ok(maxTurn<(reduced?1.35:2.2),'bounded automatic angular speed '+maxTurn);
  d.beginFall();for(let i=0;i<816;i++){const t=i*dt;player.pos.set(2.6,-5.2*t*t,-414);d.fall({deathAge:t},dt);assert.ok(camera.quaternion.toArray().every(Number.isFinite));assert.ok(camera.fov>=67.9&&camera.fov<=81);}
  assert.ok(Math.abs(player.pitch+.12)<.08,'last shot leaves the architecture for the cosmos');measurements.push({reduced,earlyPitch:early,latePitch:late,maxAngularRadiansPerSecond:maxTurn,finalPitch:player.pitch});
 }
 console.log(JSON.stringify({result:'PASS',measurements,checks:['automatic void-to-roof composition','finite camera poses','bounded turn rate / reduced motion','controlled cosmic fall framing']}));
})().catch(e=>{console.error(e);process.exitCode=1;});

const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
(async()=>{
 const root=path.resolve(__dirname,'..'),context=vm.createContext({console}),cache=new Map();
 async function load(file){if(cache.has(file))return cache.get(file);const m=new vm.SourceTextModule(fs.readFileSync(file,'utf8'),{context,identifier:file});cache.set(file,m);await m.link(s=>load(path.resolve(path.dirname(file),s)));return m;}
 const module=await load(root+'/js/events/escape-motion.js');await module.evaluate();
 const {createEscapeMotion}=module.namespace,{ESCAPE_STAGES,escapeRate,createEscapeState}=cache.get(root+'/js/events/hybrid-escape-state.js').namespace;
 const z0=-400,eye=1.62,near=(a,b,label)=>assert.ok(Math.abs(a-b)<1e-8,label+': '+a+' / '+b),runs=[];
 for(const response of[.5,2.4,3.1])for(const hz of[15,30,60,120]){
  const pose={x:.1,y:eye,z:z0-6.2},motion=createEscapeMotion({z0});motion.reset();let realTime=0,maximumSpeed=0,minimumRight=Infinity,maximumLeft=-Infinity,previous=null;
  for(const stage of ESCAPE_STAGES){
   const from={...pose},before={...motion.velocity};motion.enter(stage,pose);motion.sample(stage,0,pose);
   if(previous){for(const axis of['x','y','z']){near(pose[axis],from[axis],stage.id+' entry position '+axis);near(motion.velocity[axis],before[axis],stage.id+' entry velocity '+axis);}}
   const duration=stage.duration/escapeRate(stage),length=stage.action?response:duration,end={x:stage.lane??0,z:z0-stage.z};
   // Include rendered poses and dense independent clearance samples. Sparse
   // frame checks alone could miss crossing a joint before the lane is safe.
   const times=new Set([0,length]);for(let t=1/hz;t<length;t+=1/hz)times.add(t);for(let t=.001;t<length;t+=.001)times.add(t);
   let lastZ=pose.z;
   for(const time of [...times].sort((a,b)=>a-b)){
    motion.sample(stage,time*escapeRate(stage),pose);maximumSpeed=Math.max(maximumSpeed,motion.speed);
    for(const axis of['x','z'])assert.ok(pose[axis]>=Math.min(from[axis],end[axis])-1e-8&&pose[axis]<=Math.max(from[axis],end[axis])+1e-8,'bounded '+stage.id+' '+axis);
    assert.ok(pose.z<=lastZ+1e-8,'forward route never reverses');lastZ=pose.z;
    assert.ok(Object.values(pose).every(Number.isFinite)&&Object.values(motion.velocity).every(Number.isFinite),'finite motion');
    if(stage.id==='past-left-debris'&&pose.z<z0-15.5){minimumRight=Math.min(minimumRight,pose.x);assert.ok(pose.x>=.25,'right action clears the left joint');}
    if(stage.id==='past-right-debris'&&pose.z<z0-18.3){maximumLeft=Math.max(maximumLeft,pose.x);assert.ok(pose.x<=-.25,'left action clears the right joint');}
    if(stage.id==='under-beam'&&pose.z<z0-8.95&&pose.z>z0-9.4)assert.ok(pose.y<=1.12,'full crouch before passing beam');
    if(stage.height&&pose.z<z0-(stage.id==='first-flight'?11.3:20.5)&&pose.z>z0-(stage.id==='first-flight'?12.2:21.8))assert.ok(pose.y>eye+.25,'jump remains above the real broken floor');
   }
   if(!stage.action){near(pose.x,end.x,stage.id+' endpoint x');near(pose.z,end.z,stage.id+' endpoint z');if(stage.id!=='under-beam')near(pose.y,eye,stage.id+' endpoint y');}
   if(stage.height){near(motion.velocity.y,0,'jump landing velocity');motion.sample(stage,0,{...from});near(motion.velocity.y,0,'jump takeoff velocity');motion.sample(stage,length*escapeRate(stage),pose);}
   if(!stage.action&&stage.id!=='landing'){
    const probe={...from};motion.sample(stage,stage.duration*.85,probe);assert.ok(motion.velocity.z<-.01,stage.id+' keeps travelling through its stage');motion.sample(stage,length*escapeRate(stage),pose);
   }
   realTime+=length;previous=stage;
  }
  near(pose.z,z0-23,'same final destination');near(pose.y,eye,'standing landing');near(pose.x,0,'central landing');
  runs.push({hz,response,seconds:realTime,maxSpeed:maximumSpeed,rightClearance:minimumRight,leftClearance:maximumLeft});
 }
 for(const response of[.5,2.4,3.1]){const subset=runs.filter(r=>r.response===response);assert.ok(Math.max(...subset.map(r=>r.seconds))-Math.min(...subset.map(r=>r.seconds))<1e-8,'frame rate independent route duration');}
 // Drive the real state machine, including exact action submission times.
 // This detects discarded frame remainders and sampling the next phase before
 // the previous endpoint, which otherwise look correct at a fixed frame rate.
 function partitionRun(parts,response){
  const pose={x:.1,y:eye,z:z0-6.2},motion=createEscapeMotion({z0}),samples=[];
  const state=createEscapeState({onStage(stage){motion.enter(stage,pose);},onStep(dt,s){motion.sample(s.stage,s.elapsed,pose);}});state.start();
  let frame=0,realTime=0,nextProbe=.2;
  while(state.state==='running'&&frame<10000){
   let left=parts[frame++%parts.length];
   while(left>1e-9&&state.state==='running'){
    if(state.stage.action&&state.elapsed>=response-1e-9){assert.ok(state.submit(state.stage.action,'motion-check'));continue;}
    const untilAction=state.stage.action?Math.max(0,response-state.elapsed):Infinity;
    const used=Math.min(left,untilAction,Math.max(0,nextProbe-realTime));
    if(used<1e-9){samples.push([state.index,state.age,pose.x,pose.y,pose.z,motion.speed]);nextProbe+=.2;continue;}
    state.step(used);realTime+=used;left-=used;
   }
  }
  assert.equal(state.state,'complete');assert.equal(state.actions.length,5);
  return{realTime,age:state.age,marks:{...state.marks},pose:{...pose},samples};
 }
 const partition=[];for(const response of[.5,2.4,3.1]){
  const a=partitionRun([1/30],response),b=partitionRun([1/120,1/20],response);
  near(a.age,b.age,'partitioned architectural age');for(const axis of['x','y','z'])near(a.pose[axis],b.pose[axis],'partitioned endpoint '+axis);
  for(const id of Object.keys(a.marks))near(a.marks[id],b.marks[id],'partitioned stage mark '+id);
  assert.equal(a.samples.length,b.samples.length);for(let i=0;i<a.samples.length;i++)for(let k=0;k<a.samples[i].length;k++)near(a.samples[i][k],b.samples[i][k],'partitioned interior pose '+i+'/'+k);
  partition.push({response,commonInteriorPoses:a.samples.length});
 }
 console.log(JSON.stringify({result:'PASS',runs,partition,checks:['full stage travel without stationary tails','continuous boundary position / velocity','zero slope jump takeoff / landing','15/30/60/120 Hz with early, late and grace-period actions','monotone bounded route','both joint clearance thresholds','beam head clearance','real floor gap height','same endpoints / action timing','real state machine timestep partition invariance']}));
})().catch(error=>{console.error(error);process.exitCode=1;});

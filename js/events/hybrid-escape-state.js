// The corridor owns travel. Only explicit actions advance a cue; looking or
// moving the ordinary joystick can never silently complete a dodge.
export const ESCAPE_STAGES=[
 {id:'warning',duration:4.5,z:7.1},
 {id:'approach',duration:2.8,z:8.0},
 {id:'duck',duration:3,z:8.08,action:'duck'},
 {id:'under-beam',duration:1.15,z:9.7},
 {id:'approach-gap',duration:2.8,z:10.70},
 {id:'jump',duration:3,z:10.75,action:'jump'},
 {id:'first-flight',duration:1.25,z:12.80,height:.88},
 {id:'revelation',duration:5.5,z:13.75},
 {id:'impossible-run',duration:3.2,z:14.8},
 {id:'avoid-right',duration:3,z:14.9,action:'right'},
 {id:'past-left-debris',duration:1.3,z:16.8,lane:.58},
 {id:'approach-left',duration:2.2,z:17.0,lane:.58},
 {id:'avoid-left',duration:3,z:17.2,action:'left',lane:.58},
 {id:'past-right-debris',duration:1.4,z:19.2,lane:-.58},
 {id:'last-run',duration:3,z:19.9,lane:-.58},
 {id:'last-jump',duration:3,z:20.0,action:'jump',lane:-.58},
 {id:'last-flight',duration:1.4,z:22.3,height:1,lane:-.58},
 {id:'landing',duration:3.2,z:23.0,lane:0},
];
export const ESCAPE_INDEX=Object.fromEntries(ESCAPE_STAGES.map((s,i)=>[s.id,i]));
export const ESCAPE_ACTIONS=ESCAPE_STAGES.filter(s=>s.action).length;
// Architectural age stays authored: the existing fractures and impacts remain
// synchronized as the cinematic accelerates; button windows use real seconds.
export const escapeRate=stage=>stage.action?1:stage.id==='warning'||stage.id==='revelation'||stage.id==='landing'?2.2:3.2;
export const ESCAPE_FALL_SECONDS=6.8;
export function escapeProgress(state,id){const i=ESCAPE_INDEX[id];return state.index<i?0:state.index>i?1:Math.min(1,state.elapsed/ESCAPE_STAGES[i].duration);}
export function createEscapeState({onStage=()=>{},onAction=()=>{},onFail=()=>{},onDeath=()=>{},onFinish=()=>{},onStep=()=>{}}={}){
 const s={state:'idle',index:0,elapsed:0,age:0,realAge:0,deathAge:0,retryAge:0,failures:0,actions:[],marks:{},paused:false,checkpoint:null};
 const stage=()=>ESCAPE_STAGES[s.index];
 const enter=()=>{s.marks[stage().id]=s.age;if(stage().action)s.checkpoint={index:s.index,age:s.age,actions:s.actions.slice(),marks:{...s.marks}};onStage(stage(),s);};
 const advance=()=>{if(++s.index>=ESCAPE_STAGES.length){s.state='complete';s.index=ESCAPE_STAGES.length-1;s.elapsed=stage().duration;onFinish(s);return;}s.elapsed=0;enter();};
 Object.assign(s,{
  start(){s.state='running';s.index=s.elapsed=s.age=s.realAge=s.deathAge=s.retryAge=s.failures=0;s.actions=[];s.marks={};s.paused=false;s.checkpoint=null;enter();},
  cancel(){s.state='idle';s.paused=false;},
  submit(action,source='button'){
   if(s.state!=='running'||s.paused||!stage().action||stage().action!==action)return false;
   const result={index:s.index,action,source,age:s.age};s.actions.push(result);onAction(result,s);advance();return true;
  },
  fail(reason='miss'){if(s.state!=='running'||!s.checkpoint)return false;s.state='falling';s.deathAge=0;s.failures++;onFail(reason,s);return true;},
  step(dt){
   if(s.paused||!Number.isFinite(dt)||dt<=0||s.state==='idle'||s.state==='complete'||s.state==='dead')return;
   // Preserve the fraction of a rendered frame left at a stage boundary.
   // Travel samples the exact endpoint before enter() captures the next pose.
   let left=dt;
   while(left>1e-9&&s.state==='running'){
    const rate=escapeRate(stage()),end=stage().duration+(stage().action ? .2:0),used=Math.min(left,Math.max(0,(end-s.elapsed)/rate));
    s.realAge+=used;s.elapsed+=used*rate;s.age+=used*rate;left-=used;onStep(used,s);
    if(s.elapsed>=end-1e-9){if(stage().action)s.fail('miss');else advance();}else break;
   }
   if(s.state==='falling'&&left>0){const used=Math.min(left,ESCAPE_FALL_SECONDS-s.deathAge);s.realAge+=used;s.deathAge+=used;s.age+=used*1.6;if(s.deathAge>=ESCAPE_FALL_SECONDS-1e-9){s.state='dead';onDeath(s);}}
  },
 });Object.defineProperty(s,'stage',{get:stage});return s;
}

// Input/clock ownership is independent of renderer speed. Four real actions,
// with local snapshots and no writes to the story's weapon/ending flags.
export const ESCAPE_STAGES=[
 {id:'warning',duration:4.5,z:7.1},
 {id:'approach',duration:2.3,z:8.0},
 {id:'duck',duration:1.4,z:8.1,action:'duck'},
 {id:'under-beam',duration:.75,z:9.7},
 {id:'approach-gap',duration:2.4,z:10.70},
 {id:'jump',duration:1.4,z:10.75,action:'jump'},
 {id:'first-flight',duration:1.15,z:12.80,height:.88},
 {id:'revelation',duration:3.5,z:13.8},
 {id:'impossible-run',duration:3.5,z:16.2},
 {id:'avoid',duration:1.4,z:16.6,action:'avoid'},
 {id:'past-debris',duration:.85,z:17.4},
 {id:'last-run',duration:4.3,z:19.90},
 {id:'last-jump',duration:1.4,z:20.00,action:'jump'},
 {id:'last-flight',duration:1.3,z:22.3,height:1.0},
 {id:'landing',duration:2.5,z:23.0},
];
export function createEscapeState({onStage=()=>{},onAction=()=>{},onFail=()=>{},onRetry=()=>{},onFinish=()=>{}}={}){
 const s={state:'idle',index:0,elapsed:0,age:0,retryAge:0,failures:0,actions:[],paused:false,checkpoint:null};
 const stage=()=>ESCAPE_STAGES[s.index];
 const enter=()=>{if(stage().action)s.checkpoint={index:s.index,age:s.age,actions:s.actions.slice()};onStage(stage(),s);};
 const advance=()=>{if(++s.index>=ESCAPE_STAGES.length){s.state='complete';s.index=ESCAPE_STAGES.length-1;s.elapsed=stage().duration;onFinish(s);return;}s.elapsed=0;enter();};
 Object.assign(s,{
  start(){s.state='running';s.index=s.elapsed=s.age=s.retryAge=s.failures=0;s.actions=[];s.paused=false;s.checkpoint=null;enter();},
  cancel(){s.state='idle';s.paused=false;},
  submit(action,source='button'){
   if(s.state!=='running'||s.paused||!stage().action||stage().action!==action)return false;
   const result={index:s.index,action,source,age:s.age};s.actions.push(result);onAction(result,s);advance();return true;
  },
  fail(reason='miss'){
   if(s.state!=='running'||!s.checkpoint)return false;
   s.state='retry';s.retryAge=0;s.failures++;onFail(reason,s);return true;
  },
  step(dt,safeSide=0){
   if(s.paused||!Number.isFinite(dt)||dt<=0||s.state==='idle'||s.state==='complete')return;
   if(s.state==='retry'){
    s.retryAge+=dt;if(s.retryAge>=.9){const c=s.checkpoint;s.index=c.index;s.age=c.age;s.elapsed=0;s.actions=c.actions.slice();s.state='running';onRetry(c,s);enter();}return;
   }
   if(stage().action==='avoid'&&safeSide>.26){s.submit('avoid','position');return;}
   const rate=s.failures>=2&&stage().action ? .72:1,delta=dt*rate;s.elapsed+=delta;s.age+=delta;
   if(s.elapsed>=stage().duration+(stage().action ? .12 : 0)){if(stage().action)s.fail('miss');else advance();}
  },
 });Object.defineProperty(s,'stage',{get:stage});return s;
}

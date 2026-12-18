// The corridor owns travel. Only explicit actions advance a cue; looking or
// moving the ordinary joystick can never silently complete a dodge.
// Corsa: le scene d'autore (avvertimento, rivelazione, voli) restano filmate; il resto e' in tempo reale.
// - action: finestra a tempo (swipe su = salta, giu' = abbassati); il giocatore continua a correre, se la finestra scade cade.
// - run: tratto libero a corsie (swipe sinistra/destra); gli ostacoli si evitano con la posizione, non con un pulsante.
// - open: secondi (di fase) prima dei quali l'azione non vale ancora; un comando anticipato resta in attesa per BUFFER secondi.
// - mark:false: il segno temporale per l'animazione dell'ostacolo lo mette il gioco quando il giocatore arriva al punto d'innesco.
export const ESCAPE_STAGES=[
 {id:'warning',duration:4.5,z:7.1},
 {id:'approach',duration:2.8,z:8.0},
 {id:'duck',duration:1.1,z:8.5,action:'duck'},
 {id:'under-beam',duration:1.6,z:9.7},
 {id:'approach-gap',duration:1.2,z:10.7,action:'jump'},
 {id:'first-flight',duration:1.25,z:12.80,height:.88},
 {id:'revelation',duration:5.5,z:13.5},
 {id:'impossible-run',duration:1.5,z:15.0,run:true},
 {id:'approach-left',duration:2.4,z:17.1,run:true,mark:false},
 {id:'last-run',duration:1.5,z:20.0,action:'jump',run:true,open:1.0},
 {id:'last-flight',duration:1.4,z:22.3,height:1},
 {id:'landing',duration:3.2,z:23.0},
];
export const ESCAPE_INDEX=Object.fromEntries(ESCAPE_STAGES.map((s,i)=>[s.id,i]));
export const ESCAPE_ACTIONS=ESCAPE_STAGES.filter(s=>s.action).length;
// Architectural age stays authored: the existing fractures and impacts remain
// synchronized as the cinematic accelerates; button windows use real seconds.
export const escapeRate=stage=>stage.action||stage.run?1:stage.id==='warning'||stage.id==='revelation'||stage.id==='landing'?2.2:3.2;
export const ESCAPE_BUFFER=.8;   // un comando dato in anticipo resta in coda fino a 0,8 s
export const ESCAPE_GRACE=.7;    // secondi in piu' dopo la fine della finestra prima che l'azione mancata sia una caduta
export const ESCAPE_FALL_SECONDS=6.8;   // durata dell'animazione di caduta (in secondi d'autore)
export const ESCAPE_FALL_REAL=3;        // quanto dura davvero: l'animazione scorre piu' veloce
const FALL_SPEED=ESCAPE_FALL_SECONDS/ESCAPE_FALL_REAL;
export function escapeProgress(state,id){const i=ESCAPE_INDEX[id];return state.index<i?0:state.index>i?1:Math.min(1,state.elapsed/ESCAPE_STAGES[i].duration);}
export function createEscapeState({onStage=()=>{},onAction=()=>{},onFail=()=>{},onDeath=()=>{},onFinish=()=>{},onStep=()=>{}}={}){
 const s={state:'idle',index:0,elapsed:0,age:0,realAge:0,deathAge:0,retryAge:0,failures:0,actions:[],marks:{},paused:false,checkpoint:null,pending:null};
 const stage=()=>ESCAPE_STAGES[s.index];
 const enter=()=>{if(stage().mark!==false)s.marks[stage().id]=s.age;if(stage().action)s.checkpoint={index:s.index,age:s.age,actions:s.actions.slice(),marks:{...s.marks}};onStage(stage(),s);};
 const advance=()=>{if(++s.index>=ESCAPE_STAGES.length){s.state='complete';s.index=ESCAPE_STAGES.length-1;s.elapsed=stage().duration;onFinish(s);return;}s.elapsed=0;enter();};
 Object.assign(s,{
  start(){s.state='running';s.index=s.elapsed=s.age=s.realAge=s.deathAge=s.retryAge=s.failures=0;s.actions=[];s.marks={};s.paused=false;s.checkpoint=null;s.pending=null;enter();},
  // il segno d'animazione di un ostacolo (stage con mark:false) lo fissa il gioco quando il giocatore raggiunge il punto d'innesco
  setMark(id,age=s.age){if(s.marks[id]===undefined)s.marks[id]=age;return s.marks[id];},
  cancel(){s.state='idle';s.paused=false;},
  submit(action,source='button'){
   if(s.state!=='running'||s.paused)return false;
   if(!stage().action||stage().action!==action||s.elapsed<(stage().open||0)){s.pending={action,source,t:s.realAge};return false;}
   s.pending=null;const result={index:s.index,action,source,age:s.age};s.actions.push(result);onAction(result,s);advance();return true;
  },
  fail(reason='miss'){if(s.state!=='running')return false;s.state='falling';s.deathAge=0;s.failures++;onFail(reason,s);return true;},
  step(dt){
   if(s.paused||!Number.isFinite(dt)||dt<=0||s.state==='idle'||s.state==='complete'||s.state==='dead')return;
   // Preserve the fraction of a rendered frame left at a stage boundary.
   // Travel samples the exact endpoint before enter() captures the next pose.
   let left=dt;
   while(left>1e-9&&s.state==='running'){
    const rate=escapeRate(stage()),end=stage().duration+(stage().action ? ESCAPE_GRACE:0),used=Math.min(left,Math.max(0,(end-s.elapsed)/rate));
    s.realAge+=used;s.elapsed+=used*rate;s.age+=used*rate;left-=used;onStep(used,s);
    if(s.elapsed>=end-1e-9){if(stage().action)s.fail('miss');else advance();}else break;
   }
   if(s.pending&&s.state==='running'){const q=s.pending;if(s.realAge-q.t>ESCAPE_BUFFER)s.pending=null;else if(stage().action===q.action&&s.elapsed>=(stage().open||0)){s.pending=null;s.submit(q.action,q.source);}}
   if(s.state==='falling'&&left>0){const used=Math.min(left,(ESCAPE_FALL_SECONDS-s.deathAge)/FALL_SPEED);s.realAge+=used;s.deathAge+=used*FALL_SPEED;s.age+=used*FALL_SPEED*1.6;left-=used;if(s.deathAge>=ESCAPE_FALL_SECONDS-1e-9){s.state='dead';onDeath(s);}}
  },
 });Object.defineProperty(s,'stage',{get:stage});return s;
}

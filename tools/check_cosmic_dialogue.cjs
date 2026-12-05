// node tools/check_cosmic_dialogue.cjs
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),root=path.resolve(__dirname,'..');
const source=f=>fs.readFileSync(path.join(root,f),'utf8').replace(/^import .*;$/gm,'').replace(/\bexport\s+/g,'');
const copy=new Function('P','PKEY','CITY',source('js/narrative-copy.js')+';return COSMIC_DIALOGUE;')(null,'','');
const narration=new Function('performance',source('js/narration.js')+';return createNarration;')({now:()=>0});
const factory=new Function('COSMIC_DIALOGUE',source('js/narrative-dialogue.js')+';return createCosmicDialogue;')(copy);
function harness(){
 let room='tunnel',blocked=true,live=0,stops=0;const spoken=[],visible=[];
 const element={style:{},classList:{toggle(){}},set textContent(v){this.text=v;visible.push(v);},get textContent(){return this.text;}};
 const say=narration({element,blocked:()=>blocked}),state={story:{current:()=>room,busy:()=>false},sideFold:{state:'explore',group:{visible:true},t:5.1},flags:{}};
 const director=factory({say,audio:{stopMotif(){}},speak(text,actor){assert.equal(live,0,'voices never overlap');live++;spoken.push([text,actor]);return{stop(){if(live){live--;stops++;}}};}});
 const step=(seconds,dt=.05)=>{for(let t=0;t<seconds-1e-8;t+=dt){director.update(dt,state);say.update(dt);}};
 return{say,state,element,director,spoken,visible,step,get live(){return live;},get stops(){return stops;},room(name){room=name;},block(v){blocked=v;}};
}
{
 const h=harness();h.say('registro conservato',7000,'note');h.step(1);assert.equal(h.spoken.length,1);assert.equal(h.element.textContent,copy.portal[0]);h.step(5);assert.equal(h.live,0);h.step(20);assert.equal(h.spoken.length,1,'once per session');h.block(false);h.step(.5);assert.equal(h.element.textContent,'registro conservato','queued register survives a dialogue');
}
{
 const h=harness();h.room('ward');h.state.ward={state:'after',bend:{state:'run',t:6},crossed:false};h.step(10);assert.deepEqual(h.spoken.map(x=>x[0]),copy.fracture,'both sentences survive the subtitle gap');assert.equal(h.live,0);assert.ok(h.stops===2);
 h.state.ward.bend.state='done';h.step(10);assert.equal(h.spoken.length,2);
}
{
 const h=harness();h.step(.1);assert.equal(h.live,1);h.room('morgue');h.step(.1);assert.equal(h.live,0);assert.equal(Number(h.element.style.opacity),0,'no old dialogue after room change');
}
{
 const h=harness();h.step(.1);h.say('girati.',2000,'urgent');assert.equal(h.live,0,'urgent scare stops the voice synchronously');h.step(10);assert.equal(h.spoken.length,1,'interrupted voice never resumes behind urgency');
}
{
 const h=harness();h.step(.1);const text=h.element.textContent;h.state.paused=true;h.director.update(0,h.state);h.say.update(0);assert.equal(h.element.textContent,text);h.state.paused=false;h.state.sideFold.state='flicker';h.step(.1);assert.equal(h.live,0,'collapse has silence');
}
{
 const h=harness();h.room('warehouse');h.state.wh={state:'walk',bridge:{state:'open',time:2}};h.step(.1);assert.equal(h.spoken[0][0],copy.bridge[0]);h.state.wh.state='taken';h.step(.1);assert.equal(h.live,0,'explicit weapon action retains priority');
}
{
 const h=harness();h.room('tower');h.state.tower={opened:false};h.block(false);h.step(23);assert.deepEqual(h.spoken.map(x=>x[0]),copy.agnese);h.state.tower.opened=true;h.state.scare={active:true};h.step(.1);assert.equal(h.live,0);
}
// The Laya trial reuses the sister voice, with a window that closes before
// she notices something behind the player. Other profiles have no new cue.
{
 const h=harness();h.room('warehouse');h.state.wh={state:'walk',sorella:{state:'show',t:1.2,recognizedAt:.4,presence:{variant:'laya-sister-1',phase:'recognize'}}};
 h.step(.1);assert.deepEqual(h.spoken,[[copy.sister[0],'sister']]);
 h.state.wh.sorella.presence.phase='behind';h.step(.1);assert.equal(h.live,0,'visual turn retains silence');
 h.state.wh.sorella.presence.phase='reach';h.step(1);assert.equal(h.spoken.length,1,'no replay after cancelled cue');
}
{
 const h=harness();h.room('warehouse');h.state.wh={state:'walk',sorella:{state:'show',t:1.2,recognizedAt:.4}};
 h.step(8);assert.equal(h.spoken.length,0,'default sister keeps existing sound direction');
 h.state.wh.sorella.presence={variant:'laya-sister-1',phase:'reach'};h.say('nota attiva',60000,'urgent');h.step(1);
 h.state.wh.sorella.state='gap';h.say.reset();h.step(5);assert.equal(h.spoken.length,0,'missed voice expires, no late backlog');
}
// The outer director must not retry a musical cue after its spoken replacement.
{
 const createDirector=new Function('createCosmicDialogue',source('js/narrative-director.js')+';return createNarrativeDirector;')(factory);
 const element={style:{},classList:{toggle(){}}};let director,attempts=0;
 const say=narration({element,blocked:()=>director?.quiet()||false}),s={story:{current:()=> 'tunnel',busy:()=>false},sideFold:{enabled:true,group:{visible:true},state:'explore',t:2.3,departurePending:true}};
 director=createDirector({read:()=>s,say,audio:{motif(){attempts++;},stopMotif(){}}});
 for(let i=0;i<150;i++){director.update(.05);say.update(.05);s.sideFold.t+=.05;}
 assert.equal(attempts,0,'no short motif fragment between the portal voice and collapse');
}
// A suppressed line expires with its actual visual context.
{
 const h=harness();h.room('ward');h.state.ward={state:'after',bend:{state:'run',t:6}};h.say('urgenza attiva',60000,'urgent');h.step(1);h.state.ward.bend.state='done';h.step(4);h.say.reset();h.step(3);assert.equal(h.spoken.length,0,'a missed fracture voice cannot appear long after the anomaly');
}
// Device speech selection is tested without making real OS/network calls.
{
 let speaking=false,cancels=0;const utterances=[];
 const synth={pending:false,get speaking(){return speaking;},getVoices:()=>[{lang:'it-IT',localService:false}],speak(u){speaking=true;utterances.push(u);},cancel(){speaking=false;cancels++;}};
 const factory=new Function('window','SpeechSynthesisUtterance',source('js/personal.js').slice(source('js/personal.js').indexOf('function whisperLine'),source('js/personal.js').indexOf('// Scheduled by'))+';return whisperLine;');
 const speak=factory({speechSynthesis:synth},function(text){this.text=text;});assert.equal(speak('prova','sister'),null,'no remote-only voice');synth.getVoices=()=>[{lang:'it-IT',localService:true}];const handle=speak('prova','sister');assert.ok(handle);assert.equal(speak('altra','agnese'),null,'no queued overlap');handle.stop();handle.stop();assert.equal(cancels,1);assert.equal(utterances.length,1);
}
console.log('Cosmic dialogue PASS: four contextual voices, sequential captions, preserved notes, cancellation/urgency, pause, actions, one-shot, local-only voice and offline text fallback.');

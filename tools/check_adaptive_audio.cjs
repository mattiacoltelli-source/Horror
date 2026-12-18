// Direttore della tensione e strato adattivo: logica pura con audio finto (nessun browser).
const path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),imp=f=>import(pathToFileURL(path.join(root,f)).href);
(async()=>{
 const {createTensionDirector}=await imp('js/audio/tension.js'),{createTensionLayer}=await imp('js/audio/tension-layer.js');
 const mk=(over={})=>{const calls={tension:[],rooms:[],beats:[]},audio={ready:true,ambienceAllowed:true,shockLevel:0,setTension:v=>calls.tension.push(v),setRoom:r=>calls.rooms.push(r),softBeat:l=>calls.beats.push(l),...over};
  const player={speedNow:0,frozen:false},st={room:'ward',busy:false},story={current:()=>st.room,busy:()=>st.busy},combat={active:false};
  return {calls,audio,player,st,combat,d:createTensionDirector({player,audio,story,combat})};};
 const run=(x,sec,quiet=false)=>{for(let i=0;i<sec*60;i++)x.d.update(1/60,quiet);};
 const last=x=>x.calls.tension[x.calls.tension.length-1];
 // sale con l'immobilita' e con i colpi, mai oltre 1
 let x=mk();run(x,2);const early=last(x);run(x,30);assert.ok(last(x)>early+.05,'fermo a lungo: la tensione sale');assert.ok(last(x)<=1);
 x.audio.shockLevel=1;x.combat.active=true;run(x,10);assert.ok(last(x)>.7&&last(x)<=1,'combattimento + colpo: tensione alta');
 assert.ok(x.calls.beats.length>3,'battito sopra la soglia');
 // scende piano quando passa tutto
 x.audio.shockLevel=0;x.combat.active=false;x.player.speedNow=1;run(x,40);assert.ok(last(x)<.3,'scende col tempo');
 // scene protette: zero tensione e nessun battito
 x=mk();x.combat.active=true;x.audio.shockLevel=1;run(x,5);const before=x.calls.beats.length;
 x.st.busy=true;run(x,3);assert.equal(last(x),0,'story occupata: strato spento');
 x.st.busy=false;x.audio.ambienceAllowed=false;run(x,3);assert.equal(last(x),0,'audio abbassato (silenzio protetto): spento');
 x.audio.ambienceAllowed=true;run(x,1,true);assert.equal(last(x),0,'quiet: spento');
 const b2=x.calls.beats.length;x.st.busy=true;run(x,6);assert.equal(x.calls.beats.length,b2,'nessun battito nelle scene protette');
 // stanza applicata al cambio e riapplicata ogni secondo
 x=mk();run(x,3.2);assert.equal(x.calls.rooms[0],'ward');assert.ok(x.calls.rooms.length>=3,'riapplicata');x.st.room='morgue';run(x,.1);assert.equal(x.calls.rooms.at(-1),'morgue');
 // disattivato
 const off=createTensionDirector({player:{speedNow:0},audio:{ready:true,ambienceAllowed:true,setTension(){throw new Error('no');}},story:{current:()=>'ward',busy:()=>false},enabled:false});off.update(1);
 // stanza sconosciuta (cappella): base 0, nessun errore
 x=mk();x.st.room='chapel';run(x,5);assert.ok(last(x)<.01);
 // strato: costruisce il grafo e `set` non fa nulla di inutile
 const nodes=[],stub=()=>{const n={connect(){return n;},disconnect(){},start(){},stop(){},frequency:{value:0,setTargetAtTime(){},setValueAtTime(){},exponentialRampToValueAtTime(){}},gain:{value:0,calls:0,setTargetAtTime(){n.gain.calls++;},setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},playbackRate:{value:1},Q:{value:0},detune:{value:0}};nodes.push(n);return n;};
 const ctx={currentTime:1,createGain:stub,createOscillator:stub,createBiquadFilter:stub,createBufferSource:stub};
 const layer=createTensionLayer(ctx,{},{connect(){}});const gains=nodes.filter(n=>n.gain&&n.gain.setTargetAtTime);
 const total=()=>gains.reduce((a,n)=>a+n.gain.calls,0);
 layer.set(0,1);const c0=total();layer.set(0,1);assert.equal(total(),c0,'set ripetuto a 0: nessuna automazione');
 layer.set(.8,1);assert.ok(total()>c0,'set > 0 automatizza');layer.set(.8,0);layer.beat(.3);
 console.log('OK adaptive audio');
})().catch(e=>{console.error(e);process.exit(1);});

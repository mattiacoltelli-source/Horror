// node tools/check_narrative_pacing.cjs
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'../js/narrative-pacing.js'),'utf8').replace(/\bexport\s+/g,'');
const {createAftermathPause}=new Function(source+';return {createAftermathPause};')();
for(const fps of [5,10,30,60,120]){
 const p=createAftermathPause(),bridge={state:'idle',busy:false,done:false};
 p.update(20,bridge);assert.equal(p.active,false,'idle exploration is never delayed');
 for(const state of ['opening','open','restoring']){Object.assign(bridge,{state,busy:true});p.update(1/fps,bridge);assert.equal(p.active,false);}
 Object.assign(bridge,{state:'done',busy:false,done:true});p.update(1/fps,bridge);assert.equal(p.remaining,5.5);
 for(let i=0;i<5*fps;i++)p.update(1/fps,bridge);assert.ok(p.active&&Math.abs(p.remaining-.5)<1e-8);
 p.update(.51,bridge);assert.equal(p.active,false);p.update(30,bridge);assert.equal(p.active,false,'a completed bridge never rearms the pause');
}
const p=createAftermathPause(),busy={state:'restoring',busy:true,done:false},done={state:'done',busy:false,done:true};
p.update(.1,done);assert.equal(p.active,false,'shortcut entry beyond the bridge adds no pause');
p.update(.1,busy);p.update(.1,done);const stopped=p.remaining;
assert.equal(p.remaining,stopped,'wall-clock time alone does not advance game-clock pacing');
p.update(0,done);assert.equal(p.remaining,stopped);p.cancel();assert.equal(p.active,false,'an explicit action immediately ends quiet');
p.update(1,done);assert.equal(p.active,false);
for(const mode of ['disabled','leave','reset']){
 p.update(.1,busy);p.update(.1,done);assert.equal(p.active,true);
 if(mode==='disabled')p.update(.1,null);else if(mode==='leave')p.update(.1,done,false);else p.reset();
 assert.equal(p.active,false);p.update(.1,done);assert.equal(p.active,false);
}
console.log('Narrative pacing PASS: 5.5 game seconds, frame rates, shortcuts, action cancellation, reset and disabled bridge.');

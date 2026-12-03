// node tools/check_narrative_director.cjs
// Read existing event state; never create, move or reactivate a visual effect.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const source = fs.readFileSync(path.join(__dirname, '../js/narrative-director.js'), 'utf8').replace(/^import .*;$/gm,'').replace(/\bexport\s+/g, '');
const dialogueSource=fs.readFileSync(path.join(__dirname,'../js/narrative-dialogue.js'),'utf8').replace(/^import .*;$/gm,'').replace(/\bexport\s+/g,'');
const createCosmicDialogue=new Function('COSMIC_DIALOGUE',dialogueSource+';return createCosmicDialogue;')({});
const { narrativeQuiet, createNarrativeDirector } = new Function('createCosmicDialogue',source + ';return {narrativeQuiet,createNarrativeDirector};')(createCosmicDialogue);
let current = 'tunnel';
const state = { story: { current: () => current, busy: () => false }, drainPresence: { state: 'wait', group: { visible: false } }, glassEvent: { state: 'idle' }, doorEvent: { state: 'idle' },
  sideFold: { enabled: true, group: { visible: true }, state: 'idle', t: 0 }, flags: {}, ward: { state: 'walk' }, cellar: {}, wh: {}, tower: {} };
const quiet = () => !!narrativeQuiet(state);
assert.equal(quiet(), false, 'an inactive drain must not suppress the starting tunnel');
state.drainPresence.holdNarration = true; assert.equal(quiet(), true); state.drainPresence.holdNarration = false; assert.equal(quiet(), false);
for (const phase of ['walk0', 'stare', 'silence', 'slam', 'vanish']) { state.glassEvent.state = phase; assert.equal(quiet(), true, phase); }
state.glassEvent.state = 'done'; assert.equal(quiet(), false);
for (const phase of ['explore', 'flicker', 'dark', 'exit']) { state.sideFold.state = phase; assert.equal(quiet(), true, phase); }
state.sideFold.enabled = false; assert.equal(quiet(), false, 'disabled side anomaly cannot silence narration');
state.sideFold.enabled = true; state.sideFold.state = 'idle';
for (const phase of ['hush', 'burst', 'void', 'dark', 'turned', 'ignored']) { state.doorEvent.state = phase; assert.equal(quiet(), true, phase); }
state.doorEvent.state = 'lit'; assert.equal(quiet(), false, 'the crowd register keeps its established reading window'); state.doorEvent.state = 'over';

current = 'ward'; state.ward.bend = null; assert.equal(quiet(), false, 'piega=0 is supported');
state.ward.bend = { state: 'run', t: 5 }; assert.equal(quiet(), true);
state.ward.bend.state = 'done'; assert.equal(quiet(), false);
state.ward.state = 'beat'; assert.equal(quiet(), true); state.ward.state = 'after';
current = 'morgue'; state.morgue = {seep:{active:false}}; assert.equal(quiet(),false);
state.morgue.state = 'beat'; assert.equal(quiet(),true,'a deferred chair beat also preserves the suspended reading');state.morgue.state = 'after';assert.equal(quiet(),false);
state.morgue.seep.active = true; assert.equal(quiet(),true,'the wall keeps its observation window');
state.morgue.seep = null; assert.equal(quiet(),false,'colature=0 does not hold narration');
current = 'cellar'; state.cellar.dbg = { runT: -1, dm: 8, dotv: 0 }; assert.equal(quiet(), false);
state.cellar.dbg.runT = .4; assert.equal(quiet(), true); state.cellar.dbg.runT = -1;
state.cellar.started = true; state.cellar.clean = false; state.cellar.dbg.dm = 2; state.cellar.dbg.dotv = .9; assert.equal(quiet(), true);
state.cellar.clean = true; assert.equal(quiet(), false);
state.cellar.keypad = { padOn: true }; assert.equal(quiet(), true); state.cellar.keypad.padOn = false;
state.cellar.shrine = { entered: true, inside: false };
assert.equal(quiet(), false, 'leaving a previously visited poster shrine releases narration');
state.player = { pos: { x: 5, y: 1.62, z: -213 }, forward: { x: 0, y: 0, z: -1 } };
state.cellar.holdNarration = true; state.cellar.dbg.runT = .4;
assert.equal(quiet(), false, 'frozen mirror/apparition state cannot silence a visited annex');
state.cellar.keypad.padOn = true; assert.equal(quiet(), true, 'an open keypad remains protected even in an annex');
state.cellar.keypad.padOn = false; state.cellar.holdNarration = false; state.cellar.dbg.runT = -1; state.player.pos.x = .1;

current = 'warehouse'; state.wh.bridge = null; assert.equal(quiet(), false, 'ponte=0 is supported');
state.wh.bridge = { holdNarration: true }; assert.equal(quiet(), true); state.wh.bridge.holdNarration = false;
state.wh.afterBridgeQuiet = true; assert.equal(quiet(),true,'the aftermath protects silence and reading');state.wh.afterBridgeQuiet=false;
for (const phase of ['show', 'fade', 'gap', 'dash']) { state.wh.sorella = { state: phase }; assert.equal(quiet(), true, phase); }
state.wh.sorella.state = 'done'; assert.equal(quiet(), false);
state.wh.sorella = { state: 'show', t: 2, rv: 0, model: { position: { x: .1, z: -203 } } };
assert.equal(quiet(), false, 'a distant, unseen sister cannot permanently block room notes');
state.player.forward.z = 1; assert.equal(quiet(), true, 'looking at the sister protects her revelation');
state.player.forward.z = -1; state.wh.sorella.rv = .4; assert.equal(quiet(), true, 'her existing light flash remains protected');
state.wh.sorella = { state: 'done' };
current = 'tower'; state.flags.bladeEnding = true; assert.equal(quiet(), true); state.flags.bladeEnding = false;
state.tower.opened = true; assert.equal(quiet(), true); state.tower.opened = false;
state.dawn = { active: true, t: 4 }; assert.equal(quiet(), true); state.dawn.t = 9; assert.equal(quiet(), false); state.dawn.t = 13; assert.equal(quiet(), true); state.dawn.active = false;
state.scare = { active: true, done: true }; state.dawn.active = true; state.dawn.t = 9;
assert.equal(quiet(), false, 'completed standard scare cannot suppress the epilogue reading window');
state.dawn.active = false; state.scare.active = false;
for (const flag of ['paused', 'ended']) { state[flag] = true; assert.equal(quiet(), true); state[flag] = false; }

let accepted = false, stops = 0, resets = 0;
const attempts = [], director = createNarrativeDirector({ read: () => state, audio: { motif(name, options) { attempts.push([name, options.key]); return accepted ? { stop() {} } : null; }, stopMotif() { stops++; } }, say: { reset() { resets++; } } });
current = 'tunnel'; state.sideFold.state = 'explore'; state.sideFold.t = 3;
director.update(.05); director.update(.05); assert.equal(attempts.length, 2, 'rejected audio gate does not consume the event');
accepted = true; director.update(.05); for (let i = 0; i < 100; i++) director.update(.05);
assert.equal(attempts.length, 3, 'an accepted event cannot repeat every frame');
state.sideFold.state = 'flicker'; const before = attempts.length; director.update(1); assert.equal(attempts.length, before);
current = 'ward'; state.ward.bend = { state: 'run', t: 5.1 }; director.update(.05);
current = 'warehouse'; state.wh.bridge = { state: 'open', group: { userData: { presence: { age: 5 } } } }; director.update(.05);
state.wh.bridge.state = 'idle'; state.wh.sorella = { state: 'show', t: 1 }; director.update(.05);
current = 'tower'; director.update(3);
assert.deepEqual(attempts.slice(-4).map(c => c[0]), ['fracture', 'bridge', 'sister', 'agnese']);
current='tunnel';state.sideFold.state='done';state.drainPresence={state:'rising',t:3,group:{visible:true}};
const smokeStart=attempts.length;director.update(.05);assert.equal(attempts.length,smokeStart);
state.drainPresence.state='formed';state.drainPresence.t=.8;director.update(.05);assert.equal(attempts.length,smokeStart,'no motif before the eyes have fully emerged');
state.drainPresence.t=1;state.glassEvent.state='slam';director.update(.05);assert.equal(attempts.length,smokeStart,'glass impact keeps priority');
state.glassEvent.state='done';accepted=false;director.update(.05);assert.equal(attempts.length,smokeStart+1);
state.drainPresence.state='dissolving';director.update(.05);assert.equal(attempts.length,smokeStart+1,'a rejected smoke cue is not queued into dissolution');
state.drainPresence.state='formed';accepted=true;director.update(.05);assert.equal(attempts.at(-1)[0],'smoke');
const heardSmoke=attempts.length;for(let i=0;i<50;i++)director.update(.05);assert.equal(attempts.length,heardSmoke,'smoke motif plays once');
current='warehouse';state.wh.afterBridgeQuiet=true;state.wh.bridge.state='open';state.wh.bridge.group={userData:{presence:{age:8}}};const quietAttempts=attempts.length,quietStops=stops;director.update(.1);assert.equal(attempts.length,quietAttempts);assert.ok(stops>quietStops,'aftermath stops the motif too');state.wh.afterBridgeQuiet=false;
const snapshot = JSON.stringify(state); director.update(.05); assert.equal(JSON.stringify(state), snapshot, 'director cannot mutate the visual state machine');
state.dawn.active = true; state.dawn.t = 0; director.update(.05); director.update(.05);
assert.equal(resets, 1, 'epilogue clears previous text once'); assert.ok(stops > 0);
console.log('Narrative director PASS: actual states, aftermath quiet, six motif cues, settled eyes, retry/dedup and visual-state immutability.');

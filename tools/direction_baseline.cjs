// Bounded normalization for the explicit narrative/gaze request. Older scope
// guards still compare every unrelated byte with their production baselines.
exports.main=s=>s
 .replace('import { P, PKEY, stopWhispers, whisperLine }', 'import { P, PKEY, stopWhispers }')
 .replace("import { createGazeDirector } from './gaze-director.js';\n",'')
 .replace('const gaze = createGazeDirector(camera);\n','')
 .replace('  whisperLine.prepare();\n','')
 .replace('instab, gaze, getSpace','instab, getSpace')
 .replace('renderer, gaze, prepare','renderer, prepare')
 .replaceAll('flags, gaze, actBtn','flags, actBtn')
 .replace('space, gaze, actBtn','space, actBtn')
 .replace('audio, say, speak: whisperLine,','audio, say,')
 .replace('  window.__g.gaze=gaze;\n','');
exports.cellar=s=>s
 .replace('actBtn, onSave, gaze })','actBtn, onSave })')
 .replace(/  const mirrorLook=gaze[^\n]*\n/,'')
 .replace(/  \/\/ The frame surrounds[^\n]*\n  \/\/ cover its centre[^\n]*\n  const mirrorLook=C.gazeProbe=[^\n]*\n/,'')
 .replace('    mirrorLook?.reset();\n','')
 .replace('    mirrorLook?.prepare();\n','')
 .replace(' && (!mirrorLook||mirrorLook.test(dt,true))','');
exports.side=s=>s
 .replace('instab, getSpace, gaze })','instab, getSpace })')
 .replace(/  const collapseLook=gaze[^\n]*\n  const collapseGate=[^\n]*\n/,'')
 .replaceAll(' F.departurePending=false; collapseGate?.reset();','')
 .replace("      if (P.x > XD + 3.2 || F.t > 9) F.departurePending=true;\n      if(F.departurePending)collapseGate?.update(dt,true);\n      // The short voice fits before the collapse; the player remains free to leave.\n      if(F.departurePending&&(!collapseGate||(F.t>6.3&&collapseGate.state==='fired')))", '      if (P.x > XD + 3.2 || F.t > 9)')
 .replace('  const resetFold=F.reset;F.reset=()=>{F.departurePending=false;collapseGate?.reset();resetFold();};\n','');

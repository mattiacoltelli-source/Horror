#!/usr/bin/env node
// Combine disjoint/retried acquisitions without altering their original manifests.
// Later input wins for a stable frame ID; superseded shots stay in source folders.
const fs=require('node:fs'),path=require('node:path');
function combine(sources,destination){
 const out=path.resolve(destination);if(fs.existsSync(path.join(out,'manifest.json')))throw Error('Destination already contains an acquisition');
 fs.mkdirSync(path.join(out,'frames'),{recursive:true});fs.mkdirSync(path.join(out,'videos'),{recursive:true});
 let result;const frames=new Map(),history=[];
 for(let index=0;index<sources.length;index++){
  const root=path.resolve(sources[index]),m=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'),'utf8'));
  if(result&&(result.commit!==m.commit||result.seed!==m.seed||result.options.profile!==m.options.profile))throw Error('Cannot combine different source commits, seeds or profiles');
  if(!result)result={...m,frames:[],videos:[],tours:[],errors:[],clips:[],sheets:[],sessions:[],eventCoverage:[],acquisitionMetadata:[]};
  const session=id=>id?`${index}/${id}`:null;
  for(const f of m.frames){if(frames.has(f.id))history.push({id:f.id,replacedSource:frames.get(f.id).acquisition,newSource:index});fs.copyFileSync(path.join(root,f.file),path.join(out,f.file),fs.constants.COPYFILE_FICLONE);frames.set(f.id,{...f,session:session(f.session),acquisition:index});}
  for(const v of m.videos){const file=`videos/run-${index}-${path.basename(v.file)}`;fs.copyFileSync(path.join(root,v.file),path.join(out,file),fs.constants.COPYFILE_FICLONE);result.videos.push({...v,session:session(v.session),file,acquisition:index});}
  result.sessions.push(...(m.sessions||[]).map(s=>({...s,id:session(s.id)})));result.eventCoverage.push(...(m.eventCoverage||[]).map(e=>({...e,acquisition:index})));
  result.acquisitionMetadata.push({name:path.basename(root),driverHashes:m.driverHashes,plan:m.plan,options:m.options});
  if(m.gameplay)result.gameplay=m.gameplay;
  result.tours.push(...m.tours.map(t=>({...t,acquisition:index})));result.errors.push(...m.errors.map(e=>({...e,acquisition:index})));
 }
 const all=[...frames.values()],native=all.filter(f=>f.mode==='gameplay');let last=null;
 result.omittedGameplayFrames=[];
 result.frames=all.filter(f=>{if(f.mode!=='gameplay')return true;const keep=!last||f===native.at(-1)||f.label!==last.label||JSON.stringify(f.effects)!==JSON.stringify(last.effects)||Math.hypot(f.position[0]-last.position[0],f.position[2]-last.position[2])>=2.5||Math.abs(f.yaw-last.yaw)>.15||Math.abs(f.pitch-last.pitch)>.1||f.wallTime-last.wallTime>=20;if(keep)last=f;else result.omittedGameplayFrames.push(f.id);return keep;});
 result.selection={nativeRecorded:native.length,nativeRetained:native.length-result.omittedGameplayFrames.length,rule:'Keep label/phase/view changes, 2.5m movement, 20s holds and the final frame; full continuous video retained. Originals remain in source acquisitions.'};
 result.acquisitions=sources.map(s=>path.basename(s));result.superseded=history;result.observedByHumanOrAgent=false;result.created=new Date().toISOString();
 if(result.frames.length>800)throw Error('Combined frame budget exceeds 800');fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify(result,null,2));return result;
}
if(require.main===module){const [out,...sources]=process.argv.slice(2);if(!out||!sources.length)throw Error('node combine.cjs OUTPUT INPUT_A [INPUT_B ...]');const m=combine(sources,out);console.log('Combined',m.frames.length,'frames;',m.superseded.length,'superseded shots explicitly recorded');}module.exports={combine};

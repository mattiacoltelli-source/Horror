// Passive hooks are installed only by ?perf=1. Never reset renderer.info or
// change autoReset: Three.js uses its frame counter for rendering resources.
export function createInstruments({renderer,manager,core,now=()=>performance.now()}){
 const cleanups=[];let disposed=false,armed=false,lastPrograms=null,shaderCalls=0;
 const info=renderer?.info,originalUpdate=info?.update;
 const sample={calls:0,triangles:0,geometries:null,textures:null,programs:null,pixelRatio:null,requestedPixelRatio:null,width:null,height:null};
 const size={x:0,y:0,set(x,y){this.x=x;this.y=y;return this;}};
 const trackedUpdate=function(count,mode,instances){const before=info.render.triangles,result=originalUpdate.call(this,count,mode,instances);sample.calls++;sample.triangles+=info.render.triangles-before;core.self.wrappedDrawCalls++;return result;};
 function disarm(){if(armed&&info.update===trackedUpdate)info.update=originalUpdate;armed=false;}
 function complete(t,state){
  if(!armed)return;disarm();
  sample.geometries=Number.isFinite(info.memory?.geometries)?info.memory.geometries:null;sample.textures=Number.isFinite(info.memory?.textures)?info.memory.textures:null;
  sample.programs=Array.isArray(info.programs)?info.programs.length:null;
  sample.width=renderer.domElement?.width??null;sample.height=renderer.domElement?.height??null;
  renderer.getSize?.(size);sample.requestedPixelRatio=renderer.getPixelRatio?.()??null;sample.pixelRatio=size.x>0&&sample.width!==null?sample.width/size.x:null;
  core.sampleGraphics(t,sample,state);
  if(lastPrograms!==null&&sample.programs>lastPrograms)core.addEvidence('program-count',t,t,'new renderer programs observed',sample.programs-lastPrograms);lastPrograms=sample.programs;
 }
 function arm(){if(disposed||armed||typeof originalUpdate!=='function')return;sample.calls=sample.triangles=0;info.update=trackedUpdate;armed=true;}
 for(const name of ['compile','compileAsync']){
  const original=renderer?.[name];if(typeof original!=='function')continue;core.supported.compilation=true;
  const wrapper=function(a,b,c){const start=now();shaderCalls++;let value;try{value=original.call(this,a,b,c);}catch(error){shaderCalls--;if(!disposed)core.addEvidence('shader-call',start,now(),name+' rejected');throw error;}
   if(value&&typeof value.then==='function')value.then(()=>{shaderCalls--;if(!disposed)core.addEvidence('shader-call',start,now(),name+' fulfilled (wall time, not GPU time)');},()=>{shaderCalls--;if(!disposed)core.addEvidence('shader-call',start,now(),name+' rejected');});
   else{shaderCalls--;if(!disposed)core.addEvidence('shader-call',start,now(),name+' synchronous call');}return value;
  };renderer[name]=wrapper;cleanups.push(()=>{if(renderer[name]===wrapper)renderer[name]=original;});
 }
 // URLs are transient lookup keys only. Reports retain asset category, never
 // query strings, photo/profile paths, names, origin, or arbitrary page text.
 const pending=new Map();let unmatched=0;
 const category=url=>/\.(glb|gltf)(?:[?#]|$)/i.test(url)?'model':/\.(png|jpe?g|webp)(?:[?#]|$)/i.test(url)?'image':/\.(mp3|wav|ogg)(?:[?#]|$)/i.test(url)?'audio':/\.js(?:[?#]|$)/i.test(url)?'script':'resource';
 for(const name of ['itemStart','itemEnd','itemError']){
  const original=manager?.[name];if(typeof original!=='function')continue;core.supported.loadingManager=true;
  const wrapper=function(url){
   if(name==='itemStart'){if(pending.size<128){const entry=pending.get(url);if(entry)entry.count++;else pending.set(url,{start:now(),kind:category(url),count:1});}}
   else if(name==='itemEnd'){const entry=pending.get(url);if(entry){if(--entry.count===0){pending.delete(url);core.addEvidence('loader',entry.start,now(),entry.kind);}}else unmatched++;}
   else core.addEvidence('load-error',now(),now(),category(url));
   return original.call(this,url);
  };manager[name]=wrapper;cleanups.push(()=>{if(manager[name]===wrapper)manager[name]=original;});
 }
 return{arm,complete,disarm,get pendingLoads(){return pending.size;},get activeShaderCalls(){return shaderCalls;},get armed(){return armed;},get coverage(){return{pendingObservedLoads:pending.size,activeShaderCalls:shaderCalls,unmatchedCompletions:unmatched,scope:'DefaultLoadingManager starts observed after monitor installation; partial coverage'};},dispose(){disposed=true;disarm();for(const clean of cleanups)clean();pending.clear();}};
}

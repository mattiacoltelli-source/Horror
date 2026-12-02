import {createPerformanceCore,encodeReport,LIMITS} from './core.js';
import {readContext,ROOM_LABELS,eventNames} from './catalog.js';
import {createInstruments} from './instruments.js';
import {createMonitorUI} from './ui.js';
export const STORAGE_KEY='horror_perf_last_v1';
export function createHorrorPerformanceMonitor({renderer,manager,read}){
 const clock=()=>performance.now(),core=createPerformanceCore(),source={},context={},live={},observers=[],listeners=[];
 let disposed=false,raf=0,nextGraphics=0,nextUI=0,hidden=document.hidden,frozen=false,blurred=false,contextLost=false,panel=false,operation=false,previousPaused=false,previousEnded=false,lastSaved=-Infinity,writes=0,storageError=null;
 const instruments=createInstruments({renderer,manager,core,now:clock});
 const ua=navigator.userAgentData;
 const device={platform:ua?.platform||navigator.platform||null,mobile:ua?.mobile??null,brands:ua?.brands?.slice(0,4).map(v=>({brand:String(v.brand).slice(0,48),version:String(v.version).slice(0,24)}))??null,userAgent:ua?null:String(navigator.userAgent||'').slice(0,512),hardwareConcurrency:Number.isFinite(navigator.hardwareConcurrency)?navigator.hardwareConcurrency:null,deviceMemoryGiB:Number.isFinite(navigator.deviceMemory)?navigator.deviceMemory:null,viewport:{width:innerWidth,height:innerHeight},devicePixelRatio:globalThis.devicePixelRatio??null,webgl2:renderer?.capabilities?.isWebGL2??null,reducedMotion:globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??null};
 function report(){const t=clock(),r=core.report(t,device);r.loadingCoverage=instruments.coverage;r.persistence={writes,error:storageError};return r;}
 function json(last=false){const start=clock(),r=last?readLast():report();if(!r)throw Error('Nessuna sessione salvata');const text=encodeReport(r);core.self.serializationWallMs+=clock()-start;return text;}
 function readLast(){try{const text=localStorage.getItem(STORAGE_KEY);if(!text||text.length>LIMITS.jsonChars)return null;const r=JSON.parse(text);return r?.schema===1&&r.monitor==='Horror Performance Monitor'&&r.gameplay&&r.transitions&&r.overhead&&r.limits&&Array.isArray(r.gameplay.distribution)&&Array.isArray(r.limits.distributionMs)&&['rooms','events','episodes','timeline','resolution','evidence','exclusions'].every(k=>Array.isArray(r[k])&&r[k].length<=512)?r:null;}catch{return null;}}
 function save(){
  if(!core.hasSamples()||clock()-lastSaved<2000)return false;
  try{const text=json(),start=clock();localStorage.setItem(STORAGE_KEY,text);core.self.storageWallMs+=clock()-start;lastSaved=clock();writes++;return true;}catch(error){storageError=error?.name||'storage unavailable';return false;}
 }
 const suspend=(reason)=>{core.breakFrame(clock(),reason);instruments.disarm();};
 async function copy(last=false){const text=json(last);try{if(!navigator.clipboard?.writeText)throw Error('clipboard unavailable');await navigator.clipboard.writeText(text);ui.status('Report copiato.');}catch{ui.fallback(text);let done=false;try{done=document.execCommand('copy');}catch{}ui.status(done?'Report copiato.':'Seleziona il testo e copialo manualmente.');}return text;}
 async function act(name,last){operation=true;suspend('diagnostic-ui');try{
  if(name==='copy')await copy(last);
  else if(name==='export'){const text=json(last),url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='horror-performance-session.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);ui.status('JSON esportato.');}
  else{const text=json(last);if(navigator.share){const file=typeof File==='function'?new File([text],'horror-performance-session.json',{type:'application/json'}):null;try{await navigator.share(file&&navigator.canShare?.({files:[file]})?{files:[file],title:'Horror Performance Monitor'}:{title:'Horror Performance Monitor',text});ui.status('Report condiviso.');}catch(error){if(error.name==='AbortError')ui.status('Condivisione annullata.');else{await copy(last);ui.status('Condivisione non disponibile: usa il report copiato o Esporta JSON.');}}}else{await copy(last);ui.status('Web Share non disponibile: usa il report copiato o Esporta JSON.');}}
 }catch(error){ui.status('Operazione non riuscita: '+(error.name||'errore'));}finally{operation=false;core.breakFrame(clock(),'diagnostic-ui');}}
 const ui=createMonitorUI({report,last:readLast,panel(v){panel=v;suspend('diagnostic-ui');if(!v)save();},copy:last=>act('copy',last),export:last=>act('export',last),share:last=>act('share',last)});
 function listen(target,name,handler,options){target.addEventListener(name,handler,options);listeners.push(()=>target.removeEventListener(name,handler,options));}
 listen(document.getElementById('enter')||document,'click',()=>core.start(clock(),'enter-click'),{capture:true,once:true});
 listen(document,'visibilitychange',()=>{hidden=document.hidden;suspend(hidden?'hidden':'visibility-resume');if(hidden)save();});
 listen(document,'freeze',()=>{frozen=true;suspend('app-freeze');save();});listen(document,'resume',()=>{frozen=false;suspend('app-resume');});
 listen(window,'blur',()=>{blurred=true;suspend('window-blur');save();});listen(window,'focus',()=>{blurred=false;suspend('window-focus');});
 listen(window,'pagehide',()=>{frozen=true;suspend('pagehide');save();});listen(window,'pageshow',()=>{frozen=false;suspend('pageshow');});
 if(renderer.domElement){listen(renderer.domElement,'webglcontextlost',()=>{contextLost=true;suspend('context-lost');save();});listen(renderer.domElement,'webglcontextrestored',()=>{contextLost=false;suspend('context-restored');});}
 function observe(type,callback){
  if(typeof PerformanceObserver!=='function'||!PerformanceObserver.supportedEntryTypes?.includes(type))return false;
  try{const observer=new PerformanceObserver(list=>{if(disposed||previousEnded)return;const start=clock();for(const e of list.getEntries())callback(e);core.self.observerCallbacks++;core.self.observerWallMs+=clock()-start;});observer.observe({type,buffered:true});observers.push(observer);return true;}catch{return false;}
 }
 core.supported.longTasks=observe('longtask',e=>core.addEvidence('long-task',e.startTime,e.startTime+e.duration,'PerformanceLongTaskTiming (main thread, not GPU)'));
 core.supported.resources=observe('resource',e=>{
  if(e.name.includes('/js/perf/'))return;
  // Only a category is retained. No resource URL, path, query or profile image
  // name can escape into a report, even for custom personalized sessions.
  const kind=/\.(glb|gltf)(?:[?#]|$)/i.test(e.name)?'model':/\.(webp|png|jpe?g)(?:[?#]|$)/i.test(e.name)?'image':/\.(mp3|wav|ogg)(?:[?#]|$)/i.test(e.name)?'audio':/\.js(?:[?#]|$)/i.test(e.name)?'script':'resource';
  core.addEvidence('resource',e.startTime,e.responseEnd||e.startTime+e.duration,kind,Number.isFinite(e.transferSize)&&e.transferSize>0?e.transferSize:null);
 });
 function frame(){
  if(disposed)return;const start=clock(),t=start;read(source);readContext(source,context);
  const reason=hidden?'hidden':frozen?'app-freeze':blurred?'window-blur':contextLost?'context-lost':panel||operation?'diagnostic-ui':null;
  if(instruments.armed){if(reason||context.paused||!context.started||context.ended)instruments.disarm();else{instruments.complete(t,context);nextGraphics=t+500;}}
  context.pendingLoads=instruments.pendingLoads;context.activeShaderCalls=instruments.activeShaderCalls;
  core.frame(t,context,reason);
  if(context.started&&!context.paused&&!context.ended&&!reason&&t>=nextGraphics){instruments.arm();nextGraphics=t+500;}
  let updatedUI=false;
  if(t>=nextUI&&!hidden){
   core.live(t,live);if(reason||context.paused||!context.started||context.phase||context.ended)live.fps=live.lastFrameMs=live.meanFrameMs=live.p95Ms=live.p99Ms=live.fps1Low=null;
   const label=context.ended?'Terminata':reason||context.paused?'Misura sospesa':!context.started?'Prima della partita':context.phase?'Transizione / preparazione':ROOM_LABELS[context.room];
   // At most twice a second. Only these low-rate paths allocate display strings.
   ui.update(live,core.graphics,context,label,eventNames(context.mask).join(', '),core.longTaskCount());nextUI=t+500;core.self.uiUpdates++;updatedUI=true;
  }
  if(context.ended&&!previousEnded){instruments.dispose();for(const observer of observers)observer.disconnect();}
  if(context.paused&&!previousPaused||context.ended&&!previousEnded)save();previousPaused=context.paused;previousEnded=context.ended;
  const elapsed=clock()-start;core.self.callbacks++;core.self.callbackWallMs+=elapsed;core.self.maxCallbackWallMs=Math.max(core.self.maxCallbackWallMs,elapsed);
  if(!context.ended||!updatedUI)raf=requestAnimationFrame(frame);
 }
 raf=requestAnimationFrame(frame);
 return{report,last:readLast,copy:()=>act('copy',false),export:()=>act('export',false),share:()=>act('share',false),save,
  status:()=>({started:context.started??false,room:context.room,activeEffects:eventNames(context.mask||0),writes,disposed,graphicsSampling:instruments.armed}),
  dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(raf);instruments.dispose();for(const observer of observers)observer.disconnect();for(const remove of listeners)remove();ui.destroy();}
 };
}

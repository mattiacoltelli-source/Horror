import {ROOMS,ROOM_LABELS,EVENTS,eventNames} from './catalog.js';
export const LIMITS=Object.freeze({episodes:160,events:256,evidence:192,resolution:96,exclusions:96,liveFrames:1200,jsonChars:190000});
const round=v=>Number.isFinite(v)?Math.round(v*1000)/1000:null;
const BINS=2501;
const bin=v=>v<200?Math.floor(v*4):v<1000?800+Math.floor(v-200):v<10000?1600+Math.floor((v-1000)/10):2500;
const bounds=(b,max)=>{const range=b<800?[b/4,(b+1)/4]:b<1600?[200+b-800,201+b-800]:b<2500?[1000+(b-1600)*10,1010+(b-1600)*10]:[10000,max];range[1]=Math.min(range[1],max);return range;};
class Stats {
 constructor(){this.count=0;this.ms=0;this.max=0;this.slow=0;this.significant=0;this.severe=0;this.episodes=0;this.bins=new Uint32Array(BINS);this.sums=new Float64Array(BINS);this.distribution=new Uint32Array(7);}
 add(v){this.count++;this.ms+=v;this.max=Math.max(this.max,v);this.slow+=v>33.3;this.significant+=v>50;this.severe+=v>100;const b=bin(v);this.bins[b]++;this.sums[b]+=v;this.distribution[v<=16.7?0:v<=25?1:v<=33.3?2:v<=50?3:v<=100?4:v<=250?5:6]++;}
 report(){
  const n=this.count;if(!n)return{frames:0,measuredMs:0,fps:null,meanFrameMs:null,p95Ms:null,p99Ms:null,fps1Low:null,slowFrames:0,significantFrames:0,severeFrames:0,episodes:this.episodes,distribution:Array.from(this.distribution)};
  const percentile=q=>{const target=Math.ceil(n*q);let seen=0;for(let i=0;i<BINS;i++){seen+=this.bins[i];if(seen>=target)return bounds(i,this.max);}return[null,null];};
  const p95=percentile(.95),p99=percentile(.99);let left=Math.ceil(n*.01),sum=0,sumLow=0,sumHigh=0,partialOverflow=false;const tail=left;
  for(let i=BINS-1;i>=0&&left>0;i--)if(this.bins[i]){const k=Math.min(left,this.bins[i]);sum+=this.sums[i]/this.bins[i]*k;if(k===this.bins[i]){sumLow+=this.sums[i];sumHigh+=this.sums[i];}else{const range=bounds(i,this.max);sumLow+=range[0]*k;sumHigh+=range[1]*k;partialOverflow=i===2500;}left-=k;}
  return{frames:n,measuredMs:round(this.ms),fps:round(n*1000/this.ms),meanFrameMs:round(this.ms/n),maxFrameMs:round(this.max),p95Ms:round(p95[1]),p99Ms:round(p99[1]),p95RangeMs:p95,p99RangeMs:p99,fps1Low:partialOverflow?null:round(tail*1000/sum),fps1LowRange:[round(tail*1000/sumHigh),sumLow>0?round(tail*1000/sumLow):null],percentileMethod:'bounded histogram; upper edge for P95/P99; within-bin mean for slowest 1%',slowFrames:this.slow,significantFrames:this.significant,severeFrames:this.severe,episodes:this.episodes,distribution:Array.from(this.distribution)};
 }
}
class Ring {
 constructor(capacity,create){this.items=Array.from({length:capacity},create);this.capacity=capacity;this.count=0;this.next=0;this.dropped=0;}
 take(){const item=this.items[this.next];this.next=(this.next+1)%this.capacity;if(this.count===this.capacity)this.dropped++;else this.count++;return item;}
 list(){const start=(this.next-this.count+this.capacity)%this.capacity;return Array.from({length:this.count},(_,i)=>this.items[(start+i)%this.capacity]);}
}
export function createPerformanceCore(){
 const gameplay=new Stats(),transitions=new Stats(),rooms=ROOMS.map(()=>new Stats()),events=EVENTS.map(()=>new Stats());
 const episodes=new Ring(LIMITS.episodes,()=>({})),spans=new Ring(LIMITS.events,()=>({})),evidence=new Ring(LIMITS.evidence,()=>({})),resolution=new Ring(LIMITS.resolution,()=>({})),exclusions=new Ring(LIMITS.exclusions,()=>({}));
 const eventStart=new Float64Array(EVENTS.length).fill(-1),eventRoom=new Uint8Array(EVENTS.length),liveDt=new Float64Array(LIMITS.liveFrames),liveAt=new Float64Array(LIMITS.liveFrames),liveScratch=new Float64Array(LIMITS.liveFrames);
 let origin=null,originSource=null,last=null,mask=0,previousMask=0,previousRoom=-1,previousPhase=0,episode=null,excluded=null,ended=false,liveNext=0,liveCount=0,graphicsAt=null,lastFrameMs=null,endAt=null;
 const graphics={calls:null,triangles:null,geometries:null,textures:null,programs:null,pixelRatio:null,width:null,height:null};
 const self={callbacks:0,callbackWallMs:0,maxCallbackWallMs:0,uiUpdates:0,sampledGraphicsFrames:0,wrappedDrawCalls:0,serializationWallMs:0,storageWallMs:0,observerCallbacks:0,observerWallMs:0,typedBufferBytes:(2+ROOMS.length+EVENTS.length)*(BINS*12+28)+3*LIMITS.liveFrames*8+EVENTS.length*9};
 const supported={longTasks:false,resources:false,loadingManager:false,compilation:false};let longCount=0,longMs=0;
 const relative=t=>origin===null?null:round(t-origin);
 const finishEpisode=()=>{episode=null;};
 const closeEvent=(i,t,reason)=>{const entry=spans.take();entry.id=i;entry.start=eventStart[i];entry.end=t;entry.room=eventRoom[i];entry.reason=reason;eventStart[i]=-1;};
 function observe(t,s){
  let changed=(mask^s.mask)>>>0;
  while(changed){const i=31-Math.clz32(changed&-changed);if(s.mask&(1<<i)){eventStart[i]=t;eventRoom[i]=s.room;}else if(eventStart[i]>=0)closeEvent(i,t,'state-observed');changed=(changed&(changed-1))>>>0;}
  mask=s.mask;
 }
 const api={self,supported,graphics,hasSamples:()=>gameplay.count+transitions.count>0,longTaskCount:()=>supported.longTasks?longCount:null,
  start(t,source='observed-enter'){if(origin===null){origin=t;originSource=source;last=null;}},
  // Called immediately on visibility/lifecycle changes, not after a giant rAF gap.
  breakFrame(t,reason){last=null;finishEpisode();if(excluded&&excluded.reason!==reason){excluded.end=t;excluded=null;}if(!excluded){excluded=exclusions.take();excluded.start=t;excluded.end=null;excluded.reason=reason;}},
  addEvidence(type,start,end,detail=null,amount=null){const e=evidence.take();e.type=type;e.start=start;e.end=end;e.detail=detail;e.amount=Number.isFinite(amount)?amount:null;e.excluded=origin===null||end<origin;for(const x of exclusions.items)if(x.start!==undefined&&start>=x.start&&end<=(x.end??Infinity))e.excluded=true;if(type==='long-task'&&!e.excluded){longCount++;longMs+=end-start;}},
  sampleGraphics(t,g,s){
   Object.assign(graphics,g);graphicsAt=t;self.sampledGraphicsFrames++;
   const lastResolution=resolution.count?resolution.items[(resolution.next-1+resolution.capacity)%resolution.capacity]:null;
   if(!lastResolution||lastResolution.pixelRatio!==g.pixelRatio||lastResolution.width!==g.width||lastResolution.height!==g.height||lastResolution.quality!==s.quality||lastResolution.trimmed!==s.trimmed){const e=resolution.take();Object.assign(e,{at:t,pixelRatio:g.pixelRatio,width:g.width,height:g.height,quality:s.quality,trimmed:s.trimmed});}
  },
  frame(t,s,reason=null){
   if(origin===null&&(s.entering||s.started))api.start(t);
   if(origin===null)return;
   if(ended){api.breakFrame(t,'ended');return;}
   observe(t,s);
   if(s.ended&&!ended){ended=true;endAt=t;for(let i=0;i<EVENTS.length;i++)if(eventStart[i]>=0)closeEvent(i,t,'session-end');mask=0;}
   reason=reason||(s.ended?'ended':!s.started?'startup':s.paused?'pause':null);
   if(reason){api.breakFrame(t,reason);previousMask=s.mask;previousRoom=s.room;previousPhase=s.phase;return;}
   if(excluded){excluded.end=t;excluded=null;}
   if(last===null){last=t;previousMask=s.mask;previousRoom=s.room;previousPhase=s.phase;return;}
   const dt=t-last,start=last;last=t;if(!(dt>0&&Number.isFinite(dt)))return;
   const phase=s.phase||previousPhase?1:0,associated=(s.mask|previousMask)>>>0;previousMask=s.mask;previousPhase=s.phase;
   if(!phase)lastFrameMs=dt;
   const totals=phase?transitions:gameplay;totals.add(dt);if(!phase)rooms[s.room].add(dt);
   let bits=associated;while(bits){const i=31-Math.clz32(bits&-bits);if(!phase)events[i].add(dt);bits=(bits&(bits-1))>>>0;}
   if(!phase){liveDt[liveNext]=dt;liveAt[liveNext]=t;liveNext=(liveNext+1)%liveDt.length;liveCount=Math.min(liveCount+1,liveDt.length);}
   if(previousRoom!==s.room)finishEpisode();previousRoom=s.room;
   if(dt>33.3){
    if(!episode||episode.phase!==phase||start-episode.end>200){
     episode=episodes.take();Object.assign(episode,{start,end:t,room:s.room,phase,mask:0,slowFrames:0,significantFrames:0,severeFrames:0,slowFrameMs:0,maxFrameMs:0,x:null,y:null,z:null,calls:null,triangles:null,graphicsAgeMs:null,quality:null,pixelRatio:null,pendingLoads:null,activeShaderCalls:null});totals.episodes++;if(!phase)rooms[s.room].episodes++;
    }
    let added=(associated&~episode.mask)>>>0;while(added){const i=31-Math.clz32(added&-added);if(!phase)events[i].episodes++;added=(added&(added-1))>>>0;}
    episode.mask=(episode.mask|associated)>>>0;episode.end=t;episode.slowFrames++;episode.significantFrames+=dt>50;episode.severeFrames+=dt>100;episode.slowFrameMs+=dt;
    if(dt>episode.maxFrameMs){episode.maxFrameMs=dt;episode.x=s.x;episode.y=s.y;episode.z=s.z;episode.pendingLoads=s.pendingLoads??null;episode.activeShaderCalls=s.activeShaderCalls??null;episode.quality=s.quality;episode.pixelRatio=graphics.pixelRatio;episode.calls=graphics.calls;episode.triangles=graphics.triangles;episode.graphicsAgeMs=graphicsAt===null?null:t-graphicsAt;}
   }else if(episode&&t-episode.end>=200)finishEpisode();
  },
  live(t,out={}){let n=0,sum=0;for(let i=0;i<liveCount;i++)if(t-liveAt[i]<=5000){liveScratch[n++]=liveDt[i];sum+=liveDt[i];}if(!n)return Object.assign(out,{frames:0,fps:null,lastFrameMs:null,meanFrameMs:null,p95Ms:null,p99Ms:null,fps1Low:null});const sorted=liveScratch.subarray(0,n);sorted.sort();const tail=Math.ceil(n*.01);let slow=0;for(let i=n-tail;i<n;i++)slow+=sorted[i];return Object.assign(out,{frames:n,fps:n*1000/sum,lastFrameMs,meanFrameMs:sum/n,p95Ms:sorted[Math.ceil(n*.95)-1],p99Ms:sorted[Math.ceil(n*.99)-1],fps1Low:tail*1000/slow});},
  report(t,device={}){
   const stored=evidence.list().filter(e=>origin!==null&&e.end>=origin);
   const stats=(s)=>s.report();
   const report={schema:1,monitor:'Horror Performance Monitor',monitorVersion:'1.1.0',eventStatsScope:'gameplay only; preparation/transition evidence remains in the episode timeline',frameClock:'performance.now at monitor rAF callback, after the game callback; cadence is not GPU presentation time',timeOrigin:originSource,elapsedMs:origin===null?0:relative(endAt??t),sessionEnded:ended,device,
    availability:{raf:typeof requestAnimationFrame==='function',...supported,gpuTime:false,visibleGeometryCount:false},
    gameplay:stats(gameplay),transitions:stats(transitions),
    rooms:rooms.map((s,i)=>({id:ROOMS[i],label:ROOM_LABELS[i],...stats(s)})).filter(s=>s.frames),
    events:events.map((s,i)=>({id:EVENTS[i][0],label:EVENTS[i][1],...stats(s)})).filter(s=>s.frames),
    episodes:episodes.list().map(e=>({timeMs:relative(e.start),endMs:relative(e.end),durationMs:round(e.end-e.start),slowFrameMs:round(e.slowFrameMs),room:ROOMS[e.room],phase:e.phase?'transition':'gameplay',effects:eventNames(e.mask),position:[round(e.x),round(e.y),round(e.z)],maxFrameMs:round(e.maxFrameMs),severity:e.maxFrameMs>100?'grave':e.maxFrameMs>50?'significativo':'rallentamento',slowFrames:e.slowFrames,significantFrames:e.significantFrames,severeFrames:e.severeFrames,graphics:{drawCalls:e.calls,triangles:e.triangles,sampleAgeMs:round(e.graphicsAgeMs)},quality:e.quality,pixelRatio:e.pixelRatio,observedOperations:{pendingLoads:e.pendingLoads,activeShaderCalls:e.activeShaderCalls},evidence:stored.filter(v=>!v.excluded&&v.start<e.end&&v.end>=e.start).slice(-12).map(v=>({type:v.type,startMs:relative(v.start),durationMs:round(v.end-v.start),detail:v.detail,amount:v.amount})),cause:'not-determined'})),
    timeline:spans.list().filter(e=>origin!==null&&e.end>=origin).map(e=>({id:EVENTS[e.id][0],startMs:relative(e.start),endMs:relative(e.end),room:ROOMS[e.room],reason:e.reason})).concat(EVENTS.flatMap((e,i)=>eventStart[i]>=0?[{id:e[0],startMs:relative(eventStart[i]),endMs:null,room:ROOMS[eventRoom[i]],reason:'active'}]:[])),
    activeEffects:EVENTS.filter((_,i)=>eventStart[i]>=0).map((e)=>e[0]),
    evidence:stored.map(e=>({type:e.type,startMs:relative(e.start),durationMs:round(e.end-e.start),detail:e.detail,amount:e.amount,excluded:e.excluded})),
    longTasks:{supported:supported.longTasks,count:supported.longTasks?longCount:null,totalMs:supported.longTasks?round(longMs):null,scope:'since enter, excluding entries wholly inside known excluded intervals'},
    resolution:resolution.list().map(e=>({timeMs:relative(e.at),pixelRatio:e.pixelRatio,width:e.width,height:e.height,quality:e.quality,trimmed:e.trimmed})),
    exclusions:exclusions.list().map(e=>({startMs:relative(e.start),endMs:relative(e.end??t),reason:e.reason})),
    graphics:{...graphics,sampleAgeMs:graphicsAt===null?null:round(t-graphicsAt),scope:'sampled complete rAF interval, including nested passes; memory counts are resident allocations, not visible objects'},
    overhead:{...self,meanCallbackWallMs:self.callbacks?round(self.callbackWallMs/self.callbacks):null,scope:'elapsed JS handler/observer/serialization wall time, not an OS CPU counter; draw-hook cost and asynchronous layout/compositing/GPU excluded'},
    limits:{...LIMITS,histogram:'0.25 ms below 200; 1 ms below 1000; 10 ms below 10000; overflow bounded by observed maximum',distributionMs:['<=16.7','16.7–25','25–33.3','33.3–50','50–100','100–250','>250'],dropped:{episodes:episodes.dropped,events:spans.dropped,evidence:evidence.dropped,resolution:resolution.dropped,exclusions:exclusions.dropped}},
    interpretation:'Temporal associations, not causes. Transition/preparation rAF cadence is separate from gameplay FPS. First frames after pause/visibility/freeze are excluded. Event boundaries are observed once per rAF; shorter intra-frame events may be missed. No player names, profile, text, URL, date or choices are collected.'};
   return report;
  }
 };
 return api;
}
export function encodeReport(report){
 // Preserve aggregates and the most recent timeline if a report reaches the
 // hard cap. No unbounded raw frame stream is serialized or persisted.
 let json=JSON.stringify(report);let truncated=0;
 while(json.length>LIMITS.jsonChars){let changed=false;for(const key of ['evidence','timeline','exclusions','resolution','episodes'])if(report[key]?.length>8){report[key]=report[key].slice(Math.ceil(report[key].length/4));changed=true;truncated++;break;}if(!changed)throw Error('Diagnostic report exceeds its hard cap');report.limits.exportTruncations=truncated;json=JSON.stringify(report);}
 return json;
}

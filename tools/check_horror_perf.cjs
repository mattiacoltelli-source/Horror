// node --experimental-vm-modules tools/check_horror_perf.cjs
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),root=path.resolve(__dirname,'..');
async function load(file,extra={}){const context=vm.createContext({console,...extra}),cache=new Map();async function at(file){if(cache.has(file))return cache.get(file);const m=new vm.SourceTextModule(fs.readFileSync(file,'utf8'),{context,identifier:file});cache.set(file,m);await m.link(s=>at(path.resolve(path.dirname(file),s)));return m;}const m=await at(path.join(root,file));await m.evaluate();return m.namespace;}
(async()=>{
 const {createPerformanceCore,encodeReport,LIMITS}=await load('js/perf/core.js'),{readContext,EVENTS}=await load('js/perf/catalog.js');
 const state=()=>({entering:true,started:true,ended:false,paused:false,room:4,mask:1<<11,phase:0,x:1,y:1.62,z:-506,quality:'mid',trimmed:false});
 let c=createPerformanceCore(),s=state();c.frame(0,s);c.sampleGraphics(0,{calls:20,triangles:1234,pixelRatio:.8,width:288,height:640,textures:10,geometries:20},s);
 for(let t=10;t<=1000;t+=10)c.frame(t,s);let r=c.report(1000);assert.equal(r.gameplay.frames,100);assert.equal(r.gameplay.fps,100);assert.ok(r.gameplay.p95RangeMs[0]<=10&&r.gameplay.p95RangeMs[1]>=10);assert.equal(r.gameplay.fps1Low,100);assert.equal(r.longTasks.count,null);assert.equal(r.availability.gpuTime,false);
 // A partially selected overflow bucket cannot yield an exact slowest-1% mean.
 c=createPerformanceCore();s=state();c.frame(0,s);let overflowTime=0;for(let i=0;i<1000;i++)c.frame(overflowTime+=i<20?10001+i:10,s);r=c.report(overflowTime);assert.equal(r.gameplay.fps1Low,null);assert.ok(r.gameplay.fps1LowRange[0]<=r.gameplay.fps1LowRange[1]);assert.ok(r.gameplay.p99Ms<=r.gameplay.maxFrameMs);
 // Raw thresholds are exact, not rounded histogram bucket thresholds.
 c=createPerformanceCore();s=state();c.frame(0,s);let t=0;for(const dt of [33.3,33.31,50,50.01,100,100.01]){t+=dt;c.frame(t,s);}r=c.report(t);assert.equal(r.gameplay.slowFrames,5);assert.equal(r.gameplay.significantFrames,3);assert.equal(r.gameplay.severeFrames,1);assert.equal(r.episodes.length,1);assert.equal(r.episodes[0].severity,'grave');assert.equal(r.episodes[0].cause,'not-determined');
 s.mask|=1<<12;t+=110;c.frame(t,s);r=c.report(t);assert.ok(r.episodes[0].effects.includes('morgue-melt')&&r.episodes[0].effects.includes('morgue-fire'));assert.equal(r.events.find(e=>e.id==='morgue-fire').episodes,1);
 s.mask=0;for(let i=0;i<30;i++){t+=10;c.frame(t,s);}s.mask=1<<11;t+=120;c.frame(t,s);r=c.report(t);assert.equal(r.episodes.length,2,'healthy gap separates episodes');assert.ok(r.timeline.some(e=>e.id==='morgue-melt'&&e.endMs!==null));
 // The first resumed frame cannot become a five-second pause-induced stall.
 const frames=r.gameplay.frames;c.breakFrame(t+1,'hidden');s.paused=true;c.frame(t+5000,s);s.paused=false;c.frame(t+5010,s);c.frame(t+5020,s);r=c.report(t+5020);assert.equal(r.gameplay.frames,frames+1);assert.equal(r.gameplay.maxFrameMs,120);assert.ok(r.exclusions.length>=1);
 // Loading/transition cadence stays out of exploration FPS and room ranking.
 c=createPerformanceCore();s=state();c.frame(0,s);s.phase=1;s.mask=1<<20;c.frame(200,s);c.frame(400,s);r=c.report(400);assert.equal(r.gameplay.frames,0);assert.equal(r.transitions.frames,2);assert.equal(r.rooms.length,0);assert.equal(r.episodes[0].phase,'transition');assert.equal(r.events.length,0,'preparation frames do not pollute effect gameplay statistics');
 c.supported.longTasks=true;c.addEvidence('long-task',10,170,'main thread');r=c.report(400);assert.equal(r.longTasks.count,1);assert.equal(r.episodes[0].evidence[0].type,'long-task');c.breakFrame(450,'pause');c.addEvidence('long-task',500,600,'main thread');assert.equal(c.report(700).longTasks.count,1);
 // Bounded rings preserve aggregate statistics even after timeline eviction.
 c=createPerformanceCore();s=state();c.frame(0,s);t=0;for(let i=0;i<300;i++){t+=120;c.frame(t,s);s.mask^=1<<12;c.frame(t+=250,s);c.breakFrame(t,'pause');c.frame(t+=1,s);}r=c.report(t);assert.ok(r.episodes.length<=LIMITS.episodes);assert.ok(r.limits.dropped.episodes>0);const text=encodeReport(r);assert.ok(text.length<=LIMITS.jsonChars);assert.equal(JSON.parse(text).monitor,'Horror Performance Monitor');
 // End is final even if an old visual object remains visible in the scene.
 s.ended=true;c.frame(t+1,s);c.frame(t+500,s);r=c.report(t+500);assert.deepEqual(Array.from(r.activeEffects),[]);
 // Effect adapter only reads state; disabled effects stay disabled and overlaps
 // remain distinct. All serialized labels/IDs are fixed, independent of profile.
 const input={started:true,quality:'high',story:{current:()=> 'morgue',busy:()=>false,preparing:()=>false},player:{pos:{x:1,y:1.62,z:-506}},morgue:{group:{visible:true},seep:{active:true,fire:{flames:{visible:true,material:{uniforms:{uLevel:{value:.7}}}}}}},sideFold:{enabled:false,group:{visible:true},state:'explore'}};
 const before=JSON.stringify(input);let out={};readContext(input,out);assert.equal(out.room,4);assert.ok(out.mask&(1<<11));assert.ok(out.mask&(1<<12));assert.equal(out.mask&(1<<4),0);assert.equal(JSON.stringify(input),before);
 const visible={group:{visible:true}},flames={flames:{visible:true,material:{uniforms:{uLevel:{value:.7}}}}};
 const cases=[
  ['glass',{glassEvent:{state:'show'}}],['smoke',{drainPresence:{...visible,state:'rise'}}],
  ['crowd',{hall:{...visible,active:true}}],['crowd-fog',{hall:{...visible,active:true,fog:{mesh:{visible:true}}}}],
  ['cosmic-door',{sideFold:{...visible,enabled:true,state:'explore'}}],['cosmic-fire',{sideFold:{...visible,enabled:true,state:'explore',landscape:{lava:{fire:flames}}}}],
  ['mirror',{cellar:{...visible,dbg:{mv:true}}}],['steam',{cellar:{...visible,wr:{},clean:false}}],
  ['crypt-fractures',{cellar:{...visible,cryptFissures:visible}}],['space-fall',{space:{active:true}}],
  ['bend',{story:{current:()=> 'ward',busy:()=>false},ward:{...visible,bend:{state:'run',active:true}}}],['morgue-melt',{morgue:{...visible,seep:{active:true}}}],
  ['morgue-fire',{morgue:{...visible,seep:{fire:flames}}}],['abyss',{wh:{...visible,bridge:{done:false,state:'open'}}}],
  ['nebula',{wh:{...visible,bridge:{done:false,group:{userData:{presence:{mesh:{visible:true}},universe:{visible:true}}}}}}],
  ['sister',{wh:{...visible,sorella:{state:'show'}}}],['agnese',{combat:{active:true,mon:{visible:true}}}],
  ['combat',{combat:{active:true}}],['final-scare',{scare:{active:true,done:false}}],['epilogue',{dawn:{active:true,ended:false}}],
  ['transition',{story:{current:()=> 'tunnel',busy:()=>true}}],['preparation',{story:{current:()=> 'tunnel',busy:()=>false,preparing:()=>true}}],
  ['cellar-apparition',{cellar:{...visible,holdNarration:true}}],['spotlight',{wh:{...visible,sec:1}}],
  ['chair',{tower:{...visible,chMove:true}}],['tower-door',{tower:{...visible,opened:true}}],
  ['blade',{tower:{...visible,blade:{active:true}}}],['portal-window',{cellar:{...visible,portal:{open:true,u:.5}}}]
 ];
 for(const [id,fields] of cases){const src={started:true,story:{current:()=> 'tunnel',busy:()=>false},player:{pos:{x:0,y:1.62,z:0}},...fields},dst={};readContext(src,dst);assert.ok(dst.mask&(1<<EVENTS.findIndex(e=>e[0]===id)),'adapter observes '+id);}
 const standalone={};readContext({...input,dawn:{active:true},chapel:{occupied:true,state:'inside',group:{visible:true}}},standalone);assert.ok(standalone.mask&(1<<28),'standalone streamed chapel is classified without a ward');assert.equal(standalone.phase,0);
 readContext({...input,ward:{...visible,crossed:true,bend:{state:'run',active:false}}},out);assert.equal(out.mask&(1<<10),0,'no bend label after entering the morgue');
 const personal=fs.readFileSync(path.join(root,'js/personal.js'),'utf8');
 for(const query of ['?base=1','?per=mati','?per=matilde','?per=yana','?per=alice','?per=laya','?per=elisa','?per=rebecca','?per=steve','?per=tommy','?per=gabriele','?per=PRIVATE_NICK&date=PRIVATE_DATE&frase=PRIVATE_PHRASE','?per=<script>']){
  const context=vm.createContext({URLSearchParams,location:{search:query}}),m=new vm.SourceTextModule(personal,{context});await m.link(()=>{throw Error('unexpected import');});await m.evaluate();input.profile=m.namespace.P;out={};readContext(input,out);const core=createPerformanceCore();core.frame(0,out);core.frame(125,out);const report=JSON.stringify(core.report(125));for(const privateValue of ['PRIVATE_NICK','PRIVATE_DATE','PRIVATE_PHRASE',m.namespace.P?.name].filter(Boolean))assert.ok(!report.includes(privateValue),'no profile text in report');
 }
 // Wrappers preserve renderer state, counters, this, thrown errors and promise
 // identity. Two nested/reset passes are accumulated in one sampled interval.
 const {createInstruments}=await load('js/perf/instruments.js');let time=10;const core=createPerformanceCore(),st=state(),promise=Promise.resolve('ready');
 const info={autoReset:true,render:{calls:0,triangles:0},memory:{geometries:4,textures:5},programs:[],update(count,mode,instances){assert.equal(this,info);this.render.calls++;this.render.triangles+=count*instances;}};
 const renderer={info,domElement:{width:288,height:640},getSize(v){return v.set(360,800);},getPixelRatio:()=>.8,compile(){assert.equal(this,renderer);return 17;},compileAsync(){assert.equal(this,renderer);return promise;}};
 const oldUpdate=info.update,oldCompile=renderer.compile,oldAsync=renderer.compileAsync,inst=createInstruments({renderer,core,now:()=>time});inst.arm();info.update(4,0,2);info.render.calls=info.render.triangles=0;info.update(5,0,1);inst.complete(20,st);assert.equal(core.graphics.calls,2);assert.equal(core.graphics.triangles,13);assert.equal(core.graphics.pixelRatio,.8);assert.equal(info.autoReset,true);assert.equal(info.update,oldUpdate);assert.equal(renderer.compile(),17);assert.equal(renderer.compileAsync(),promise);await promise;inst.dispose();assert.equal(renderer.compile,oldCompile);assert.equal(renderer.compileAsync,oldAsync);assert.equal(info.update,oldUpdate);
 // Execute the actual menu bootstrap, substituting only its asynchronous import.
 // This verifies opt-in, cancellation races and failure recovery without WebGL.
 const main=fs.readFileSync(path.join(root,'js/main.js'),'utf8'),menuSource=main.slice(main.indexOf('// Diagnostics are lazy:'));
 assert.ok(menuSource.includes("import('./perf/monitor.js')"));
 const boot=new Function('q','$','window','location','history','URL','started','entering','ended','renderer','THREE','loadMonitor',menuSource.replace("import('./perf/monitor.js')",'loadMonitor()'));
 function menu(query='',playing=false){
  const q=new URLSearchParams(query),location={href:'https://example.test/Horror/?'+q+'#same'},writes=[],button={attributes:{},setAttribute(k,v){this.attributes[k]=v;},addEventListener(k,fn){this[k]=fn;}},help={},window={};let resolve,reject,loads=0,made=0,released=0;
  const pending=new Promise((yes,no)=>{resolve=yes;reject=no;}),module={createHorrorPerformanceMonitor(){made++;return{dispose(){released++;}};}};
  boot(q,id=>id==='perf-toggle'?button:help,window,location,{state:{preserved:true},replaceState(state,title,url){writes.push([state,url]);location.href=url;}},URL,playing,false,false,{}, {DefaultLoadingManager:{}},()=>{loads++;return pending;});
  return{q,location,writes,button,help,window,resolve:()=>resolve(module),reject:()=>reject(Error('test unavailable')),get loads(){return loads;},get made(){return made;},get released(){return released;}};
 }
 const settle=()=>new Promise(resolve=>setImmediate(resolve));
 let h=menu('per=yana&door=red&start=obitorio');assert.equal(h.loads,0);assert.equal(h.button.attributes['aria-pressed'],'false');assert.equal(h.writes.length,0);
 h.button.click();h.button.click();h.resolve();await settle();assert.equal(h.made,0,'cancel while import is pending');assert.equal(h.window.__horrorPerf,undefined);
 h.button.click();await settle();assert.equal(h.made,1);assert.equal(h.q.get('perf'),'1');assert.equal(new URL(h.location.href).hash,'#same');assert.equal(h.q.get('start'),'obitorio');assert.equal(h.q.get('per'),'yana');assert.equal(h.writes[0][0].preserved,true);
 h.button.click();assert.equal(h.released,1);assert.equal(h.q.has('perf'),false);assert.equal(h.window.__horrorPerf,undefined);
 h=menu('perf=1');h.resolve();await settle();assert.equal(h.made,1,'URL activation remains supported');assert.equal(h.button.attributes['aria-pressed'],'true');assert.equal(h.writes.length,0);
 h=menu();h.button.click();h.reject();await settle();assert.equal(h.made,0);assert.equal(h.q.has('perf'),false);assert.equal(h.button.attributes['aria-pressed'],'false');assert.match(h.help.textContent,/riprovare/);
 h=menu('',true);h.button.click();assert.equal(h.loads,0,'menu control cannot modify a running game');
 console.log('Horror Perf PASS: thresholds, histogram/1% low, overlap, episode grouping, lifecycle, transitions, evidence, caps, profiles/privacy, renderer hook semantics and disposal.');
})().catch(e=>{console.error(e);process.exitCode=1;});

// Sequential controlled before/after: identical portrait view and fixed low
// resolution. Shipped JS is overlaid from git, assets are the same local files.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const {serve,launch}=require('./visual-qa/browser.cjs');
(async()=>{
 const root=path.resolve(__dirname,'..'),before=process.env.STREAM_BEFORE||'2174373',out=process.env.STREAM_BENCH_OUT||'/tmp/horror-room-streaming-bench';fs.mkdirSync(out,{recursive:true});
 const files=['js/main.js','js/story.js','js/render/scene.js','js/events/cellar.js','js/events/chapel-epilogue.js','js/events/chapel.js','js/events/ward.js','js/events/notes.js','js/perf/catalog.js'];
 const original=new Map(files.map(file=>[file,cp.execFileSync('git',['show',before+':'+file],{cwd:root,encoding:'utf8'})]));
 const server=await serve(root),browser=await launch(),result={reference:before,viewport:[360,800],quality:'low',ratio:.8,samples:120,environment:'Desktop Chromium / SwiftShader; sequential static-view RAF samples, not a physical Android result',runs:[],errors:[]};
 try{
  for(const version of ['before','after']){
   const context=await browser.newContext({viewport:{width:360,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});await context.addInitScript(()=>localStorage.setItem('ng_quality','low'));
   await context.route('**/js/**',async route=>{const file=new URL(route.request().url()).pathname.slice(1);let source=version==='before'?original.get(file):null;
    if(file==='js/render/quality.js'){source=fs.readFileSync(path.join(root,file),'utf8').replace('export function createAdaptiveResolution(','function originalAdaptiveResolution(')+'\nexport function createAdaptiveResolution(...args){const a=originalAdaptiveResolution(...args);return {...a,sample:()=>null};}\n';}
    if(source!=null)await route.fulfill({contentType:'text/javascript',body:source});else await route.continue();
   });
   const p=await context.newPage(),requests=[];p.on('pageerror',e=>result.errors.push(version+': '+e.message));p.on('console',m=>{if(m.type()==='error')result.errors.push(version+': '+m.text());});p.on('request',r=>{if(r.url().includes('/assets/'))requests.push(r.url().replace(server.base,''));});
   await p.goto(server.base+'?base=1&debug=1',{waitUntil:'networkidle',timeout:180000});await p.locator('#enter').click({timeout:180000});await p.waitForFunction(()=>__g.story?.current()==='tunnel'&&document.getElementById('intro').classList.contains('hidden'),null,{timeout:240000});await p.waitForLoadState('networkidle');
   await p.evaluate(()=>{const g=__g;g.hold=true;g.renderer.setPixelRatio(.8);g.player.pos.set(.1,1.62,-2);g.player.yaw=0;g.player.pitch=0;g.player.update(0,0);g.lights.lamps.forEach(l=>{l.mode='steady';l.dip=0;});g.lights.update(0,0,-2,.1);});
   await p.evaluate(()=>new Promise(resolve=>{let n=0;const frame=()=>++n===12?resolve():requestAnimationFrame(frame);requestAnimationFrame(frame);}));
   const sample=await p.evaluate(()=>new Promise(resolve=>{const values=[];let last;const frame=t=>{if(last)values.push(t-last);last=t;if(values.length<120){requestAnimationFrame(frame);return;}const sorted=[...values].sort((a,b)=>a-b),g=__g,r=g.renderer;resolve({intervalsMs:values,fps:120000/values.reduce((a,b)=>a+b,0),p50Ms:sorted[59],p95Ms:sorted[113],maxMs:sorted[119],memory:{...r.info.memory},draw:{...r.info.render},programs:r.info.programs.length,ratio:r.getPixelRatio(),created:['cellar','ward','morgue','wh','tower','chapel'].filter(k=>!!g[k]),assets:g.assets?.stats()});};requestAnimationFrame(frame);}));
   await p.screenshot({path:path.join(out,version+'-controlled.png')});result.runs.push({version,requests:requests.length,...sample});console.log(version,JSON.stringify({requests:requests.length,fps:sample.fps,p95Ms:sample.p95Ms,memory:sample.memory,calls:sample.draw.calls}));await context.close();
  }
  if(result.errors.length)throw Error(JSON.stringify(result.errors));fs.writeFileSync(path.join(out,'benchmark.json'),JSON.stringify(result,null,2));
 }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

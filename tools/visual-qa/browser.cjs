const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
// Reuse system FFmpeg; Playwright otherwise asks for an unnecessary download.
// Keep its binary registry inside ignored tool output, never in the game.
if(!process.env.PLAYWRIGHT_BROWSERS_PATH){
 const cache=path.join(__dirname,'output','.browser-runtime');process.env.PLAYWRIGHT_BROWSERS_PATH=cache;
 const registry=(()=>{try{return path.resolve(path.dirname(require.resolve('playwright/package.json')),'../playwright-core/browsers.json');}catch{return '/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core/browsers.json';}})();
 const revision=JSON.parse(fs.readFileSync(registry,'utf8')).browsers.find(b=>b.name==='ffmpeg').revision;
 const dir=path.join(cache,'ffmpeg-'+revision);fs.mkdirSync(dir,{recursive:true});const target=path.join(dir,'ffmpeg-linux');if(!fs.existsSync(target))fs.symlinkSync(process.env.FFMPEG_PATH||'/usr/bin/ffmpeg',target);
}
let chromium;try{({chromium}=require('playwright'));}catch{({chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}
const catalog=require('./catalog.cjs');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.glb':'model/gltf-binary','.gz':'application/gzip','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.wasm':'application/wasm'};
async function serve(root){
 const server=http.createServer((req,res)=>{let file;try{file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://local').pathname));}catch{res.writeHead(400).end();return;}
  if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}if(fs.existsSync(file)&&fs.statSync(file).isDirectory())file=path.join(file,'index.html');
  fs.stat(file,(error,stat)=>{if(error||!stat.isFile()){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res);});});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));return{base:`http://127.0.0.1:${server.address().port}/`,close:()=>new Promise(r=>server.close(r))};
}
class Session{
 constructor(browser,base,out,manifest,options={}){Object.assign(this,{browser,base,out,manifest,options});this.simTime=0;this.closed=false;}
 async open(mode,start='tunnel'){
  this.mode=mode;const staged=mode!=='gameplay';
  this.manifest.sessions??=[];this.id=mode+'-'+this.manifest.sessions.length;this.manifest.sessions.push({id:this.id,mode,start,staged});
  this.context=await this.browser.newContext({viewport:staged?catalog.detailViewport:catalog.viewport,deviceScaleFactor:1.5,isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:this.options.reduced?'reduce':'no-preference',recordVideo:{dir:path.join(this.out,'videos'),size:staged?catalog.detailViewport:catalog.viewport}});
  await this.context.addInitScript(({seed,quality})=>{let s=seed>>>0;Math.random=()=>{s+=0x6D2B79F5;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};localStorage.clear();localStorage.setItem('ng_quality',quality);},{seed:catalog.seed,quality:staged?(this.options.inspectionQuality||'high'):(this.options.gameplayQuality||'mid')});
  // Acquisition-only fixed resolution: disk sources and normal gameplay are unchanged.
  // Same chosen quality, but disable adaptive sampling only in staged inspection contexts.
  if(staged)await this.context.route('**/js/render/quality.js',async route=>{const response=await route.fetch();let body=await response.text();body=body.replace('export function createAdaptiveResolution(','function originalAdaptiveResolution(');body+='\nexport function createAdaptiveResolution(...args){const adaptive=originalAdaptiveResolution(...args);return {...adaptive,sample:()=>null};}\n';await route.fulfill({response,body});});
  if(staged)await this.context.route('**/js/main.js',async route=>{const response=await route.fetch();const body=(await response.text()).replace('function frame(now) {','function frame(now) {\n if(window.__g?.hold && !window.__visualCapture){requestAnimationFrame(frame);return;} window.__visualCapture=false;').replace('if (space?.active) { time += dt;','if (space?.active) { if(window.__g?.hold){space.render();return;} time += dt;').replace('window.__g.gaze=gaze;','window.__g.gaze=gaze; window.__g.__visualStep=dt=>{if(space?.active){time+=dt;player.update(dt,time);space.update(dt);narrativeStep(dt);audio.setListener(camera);}else tick(dt);};');await route.fulfill({response,body});});
  if(staged)await this.context.route('**/js/events/tv.js',async route=>{const response=await route.fetch();const body=(await response.text()).replace('return T;','(globalThis.__visualActors??={}).tv=T; return T;');await route.fulfill({response,body});});
  this.page=await this.context.newPage();this.video=this.page.video();this.started=Date.now();
  this.page.on('pageerror',e=>{this.manifest.errors.push({mode,message:e.message});this.save();console.error('PAGE ERROR',e.message);});
  this.page.on('console',message=>{if(message.type()==='error'){this.manifest.errors.push({mode,console:message.text()});this.save();console.error('CONSOLE ERROR',message.text());}});
  this.page.on('response',r=>{if(r.status()>=400)this.manifest.errors.push({mode,status:r.status(),url:new URL(r.url()).pathname});});
  const q=new URLSearchParams({debug:'1',...(this.options.profile&&this.options.profile!=='base'?{per:this.options.profile}:{base:'1'}),...(this.options.query||{}),...(start!=='tunnel'?{start}:{})});
  console.log('OPEN',mode,start);await this.page.goto(this.base+'?'+q,{waitUntil:'networkidle',timeout:180000});
  await this.page.waitForFunction(()=>window.__g,null,{timeout:180000});
  if(staged)await this.page.evaluate(()=>{if(typeof __g.__visualStep!=='function')throw Error('Unsupported inspection clock hook');__g.hold=true;});
  console.log('ENTER',mode);await this.page.locator('#enter').click({timeout:300000});
  const room={cantina:'cellar',reparto:'ward',obitorio:'morgue',magazzino:'warehouse',torre:'tower',epilogo:'epilogue'}[start]||'tunnel';
  if(room!=='epilogue')await this.ready(room);else await this.page.waitForFunction(()=>__g.dawn?.active);
  return this;
 }
 async ready(room){await this.page.waitForFunction(room=>__g.story?.current()===room&&!__g.story.busy(),room,{timeout:300000});await this.page.waitForFunction(()=>getComputedStyle(document.getElementById('fade')).opacity==='0',null,{timeout:30000});await this.page.waitForLoadState('networkidle',{timeout:180000});}
 async goto(room){await this.page.waitForFunction(()=>!__g.story.busy(),null,{timeout:300000});await this.page.evaluate(room=>{if(room!=='tunnel'){__g.door.state='over';__g.glassEvent.state='done';__g.glassEvent.done=true;__g.flags.bladeEnding=false;const target=({cellar:__g.cellar,ward:__g.ward,morgue:__g.morgue,warehouse:__g.wh,tower:__g.tower})[room];if(target?.group){target.group.position.set(0,0,0);target.preview=false;}}__g.story.goto(room,true);},room);await this.ready(room);}
 async pose(pos,yaw=0,pitch=0){if(this.mode==='gameplay')throw Error('Pose writes prohibited in gameplay');await this.page.evaluate(({pos,yaw,pitch})=>{const g=__g;g.player.pos.fromArray(pos);g.player.yaw=yaw;g.player.pitch=pitch;g.player.update(0,0);g.sideFold?.applyCamera?.();},{pos,yaw,pitch});}
 async advance(seconds){if(this.mode==='gameplay')throw Error('Sim clock prohibited in gameplay');const ticks=Math.round(seconds*60);await this.page.evaluate(ticks=>{for(let i=0;i<ticks;i++)__g.__visualStep(1/60);},ticks);this.simTime+=ticks/60;}
 async state(){return this.page.evaluate(()=>{const g=__g,p=g.player,c=g.space?.active?g.space.camera:g.camera,r=g.renderer;return{room:g.story.current(),position:p.pos.toArray(),yaw:p.yaw,pitch:p.pitch,camera:{position:c.position.toArray(),quaternion:c.quaternion.toArray(),fov:c.fov,aspect:c.aspect,near:c.near,far:c.far},effects:{glass:g.glassEvent?.state,smoke:g.drainPresence?.state,planet:g.sideFold?.state,crowd:g.door?.state,mirror:g.cellar?.step,tv:globalThis.__visualActors?.tv?.state,space:!!g.space?.active,bend:g.ward?.bend?.state,melt:g.morgue?.seep?.state,bridge:g.wh?.bridge?.state,sister:g.wh?.sorella?.state,combat:g.combat?.active,scare:g.scare?.active,blade:g.tower?.blade?.state,dawn:g.dawn?.active},effectClocks:{glass:g.glassEvent?.t,smoke:g.drainPresence?.t,planet:g.sideFold?.t,space:g.space?.t,bend:g.ward?.bend?.t,melt:g.morgue?.seep?.age,bridge:g.wh?.bridge?.time,sister:g.wh?.sorella?.t,combat:g.combat?.t,scare:g.scare?.t,dawn:g.dawn?.t},ratio:r.getPixelRatio(),buffer:[r.domElement.width,r.domElement.height],draw:r.info.render.calls,triangles:r.info.render.triangles,subtitle:document.getElementById('subtitle')?.textContent,subtitleOpacity:getComputedStyle(document.getElementById('subtitle')).opacity,storyFlags:{turned:!!g.flags.turned,door:g.flags.door||null,mirror:!!g.flags.mirror,weapon:g.flags.weapon||null,noGun:!!g.flags.noGun,filmDoorOpen:!!g.flags.filmDoorOpen,bladeEnding:!!g.flags.bladeEnding},webgl:r.getContext().getParameter(r.getContext().VERSION)};});}
 async shot(id,group,label,extra={}){
  if(this.manifest.frames.some(f=>f.id===id))throw Error('Duplicate frame ID '+id);
  if(this.manifest.frames.length>=this.options.maxFrames)throw Error('Frame budget exceeded');
  await this.page.evaluate(()=>{window.__visualCapture=true;return new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
  const state=await this.state(),file=`frames/${id}.jpg`;await this.page.screenshot({path:path.join(this.out,file),type:'jpeg',quality:92,timeout:90000});
  const frame={id,session:this.id,mode:this.mode,group,label,file,simTime:this.mode==='gameplay'?null:this.simTime,wallTime:(Date.now()-this.started)/1000,provenance:this.mode==='gameplay'?'native-input':'debug-inspection',viewport:this.page.viewportSize(),...state,...extra};this.manifest.frames.push(frame);this.save();return frame;
 }
 save(){fs.writeFileSync(path.join(this.out,'manifest.json'),JSON.stringify(this.manifest,null,2));}
 async close(){if(this.closed)return;this.closed=true;await this.context?.close();if(this.video){const file=await this.video.path();this.manifest.videos.push({session:this.id,mode:this.mode,file:path.relative(this.out,file),silent:true,staged:this.mode!=='gameplay'});}this.save();}
}
async function launch(){return chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});}
module.exports={Session,serve,launch};

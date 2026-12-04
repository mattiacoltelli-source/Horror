#!/usr/bin/env node
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const {serve,launch,Session}=require('./browser.cjs'),tours=require('./tours.cjs'),catalog=require('./catalog.cjs');
function args(argv){const out={mode:'all',profile:'base',gameplayQuality:'mid',maxFrames:700};for(let i=0;i<argv.length;i++){const a=argv[i];if(a==='--reduced')out.reduced=true;else if(a.startsWith('--')){const key=a.slice(2).replace(/-([a-z])/g,(_,c)=>c.toUpperCase());if(!['mode','profile','out','maxFrames','only','shot','root','base','candidate','review','gameplayQuality'].includes(key))throw Error('Unknown option '+a);if(!argv[i+1]||argv[i+1].startsWith('--'))throw Error('Missing value for '+a);out[key]=argv[++i];}else throw Error('Unknown argument '+a);}if(!['all','art','cinematic','gameplay'].includes(out.mode))throw Error('Unknown mode');if(!['high','mid','low'].includes(out.gameplayQuality))throw Error('Invalid gameplay quality');if(out.only){const valid=out.mode==='art'?catalog.rooms.map(r=>r.id):out.mode==='cinematic'?catalog.effects.map(e=>e.id):[];if(!out.only.split(',').every(id=>valid.includes(id)))throw Error('Invalid subset for '+out.mode);}if(out.shot&&out.mode!=='art')throw Error('--shot requires --mode art');out.maxFrames=Number(out.maxFrames);if(!Number.isInteger(out.maxFrames)||out.maxFrames<1||out.maxFrames>800)throw Error('Frame budget must be 1..800');return out;}
async function main(){
 const options=args(process.argv.slice(2)),root=path.resolve(options.root||path.join(__dirname,'../..')),out=path.resolve(options.out||path.join(__dirname,'output',new Date().toISOString().replace(/[:.]/g,'-')));
 if(fs.existsSync(path.join(out,'manifest.json')))throw Error('Refusing to overwrite an existing acquisition: '+out);
 fs.mkdirSync(path.join(out,'frames'),{recursive:true});fs.mkdirSync(path.join(out,'videos'),{recursive:true});
 const git=(...a)=>cp.execFileSync('git',['-C',root,...a],{encoding:'utf8'}).trim();
 const manifest={schemaVersion:1,tool:'Horror Visual Director',catalogVersion:catalog.version,created:new Date().toISOString(),commit:git('rev-parse','HEAD'),dirty:git('status','--porcelain').length>0,options:{...options,root:undefined,out:undefined},seed:catalog.seed,frames:[],videos:[],errors:[],tours:[],limitations:['Desktop Chromium WebGL via SwiftShader; no real Android device or performance conclusions.','Playwright recordings are silent. No sound quality or audio synchronization rating inferred.','Art and cinematic footage uses debug staging and a fixed inspection quality in browser only.','Gameplay uses native input and unchanged adaptive quality.','Procedural randomness is seeded; asset completion, rasterization, wall-clock timers and GPU differences are not fully deterministic.'],observedByHumanOrAgent:false};
 manifest.plan=catalog;manifest.driverHashes=Object.fromEntries(['browser.cjs','catalog.cjs','tours.cjs','run.cjs'].map(file=>[file,crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,file))).digest('hex')]));
 const server=options.base?null:await serve(root),base=options.base||server.base,browser=await launch();manifest.browser=browser.version();
 try{
  const jobs=(options.mode==='all'?['art','cinematic','gameplay']:[options.mode]).map(mode=>({mode,only:options.only}));
  if((options.mode==='all'||options.mode==='cinematic')&&!options.only){const index=jobs.findIndex(j=>j.mode==='cinematic');jobs.splice(index,0,{mode:'cinematic',only:'smoke',start:'tunnel'});jobs.splice(index+2,0,{mode:'cinematic',only:'blade',start:'torre'});}
  for(const job of jobs){const {mode,only}=job;
   const session=new Session(browser,base,out,manifest,options),began=Date.now();
   try{await session.open(mode,job.start||(mode==='art'?(only?(catalog.rooms.find(r=>r.id===only)?.start||'piega'):'piega'):'tunnel'));await tours[mode](session,only);manifest.tours.push({mode,subset:only||'all',status:'complete',wallSeconds:(Date.now()-began)/1000});}
   catch(e){manifest.tours.push({mode,status:'incomplete',reason:e.message,wallSeconds:(Date.now()-began)/1000});manifest.errors.push({mode,message:e.stack});console.error(mode,e.message);process.exitCode=1;}
   finally{await session.close();}
  }
 }finally{await browser.close();await server?.close();fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify(manifest,null,2));}
 cp.execFileSync('python3',[path.join(__dirname,'media.py'),out,...(options.review?['--review',path.resolve(options.review)]:[])],{stdio:'inherit'});
 console.log('Report:',path.join(out,'index.html'));console.log('Frames:',manifest.frames.length,'Errors:',manifest.errors.length);if(manifest.errors.length)process.exitCode=1;
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});module.exports={args};

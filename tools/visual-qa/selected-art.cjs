#!/usr/bin/env node
// Targeted portrait comparison: real materials/lights, held debug inspection.
// Screenshots and video stay outside the deployed game.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const arg=(k,d)=>process.argv.includes(k)?process.argv[process.argv.indexOf(k)+1]:d;
const root=path.resolve(arg('--root',path.join(__dirname,'../..'))),out=path.resolve(arg('--out','/tmp/horror-selected-art-'+Date.now())),quality=arg('--quality','mid');
const selected=new Set(arg('--shot','').split(',').filter(Boolean));
const {serve,launch,Session}=require(root+'/tools/visual-qa/browser.cjs'),catalog=require(root+'/tools/visual-qa/catalog.cjs');catalog.detailViewport={width:360,height:804};
(async()=>{
 if(!['low','mid','high'].includes(quality))throw Error('Use --quality low, mid or high');
 if(fs.existsSync(path.join(out,'manifest.json')))throw Error('Acquisition exists');
 for(const d of ['frames','videos'])fs.mkdirSync(path.join(out,d),{recursive:true});
 const manifest={schemaVersion:1,tool:'Horror Visual Director',catalogVersion:catalog.version,created:new Date().toISOString(),commit:cp.execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),dirty:!!cp.execFileSync('git',['-C',root,'status','--porcelain'],{encoding:'utf8'}).trim(),options:{quality,profile:arg('--profile','base')},seed:catalog.seed,frames:[],videos:[],errors:[],tours:[],limitations:['Fixed portrait inspection at original exposure, not native playthrough or Android performance.']};
 const server=await serve(root),browser=await launch(),s=new Session(browser,server.base,out,manifest,{maxFrames:40,profile:arg('--profile','base'),inspectionQuality:quality});
 try{
 await s.open('art','piega');
 const capture=async(id,p,yaw,pitch,room)=>{await s.pose(p,yaw,pitch);await s.page.evaluate(()=>{__g.lights.update(0,0,__g.player.pos.z,__g.player.pos.x);});if(!selected.size||selected.has(id))await s.shot(id,'selected-art-polish',id,{environment:room});};
 for(const [room,ids] of [['tunnel',['arco','murales-fumo','porta']],['ward',['orizzonte-1','letto']],['warehouse',['murale-corridoio','murale-demone']],['tower',['murale-occhi','murale-volti','murale-suora','trono','angelo']]]){
  if(room!=='tunnel')await s.goto(room);
  const entry=catalog.rooms.find(r=>r.id===room);
  for(const id of ids){const detail=entry.details.find(d=>d[0]===id);if(detail)await capture(room+'-'+id,detail[1],...detail[2],room);else {const pose=catalog.panorama.find(p=>p.id===id);await capture(room+'-'+id,entry.pos,pose.yaw,pose.pitch,room);}}
  if(room==='ward')await capture('ward-near-tiles',[0,1.62,-488],Math.PI/2,0,'ward');
  console.log('CAPTURE',room);
 }
 await s.page.evaluate(async()=>{__g.combat?.hideAll();await __g.dawn.start((await import('/js/narrative-copy.js')).ENDINGS.A);});await s.advance(1.4);
 for(const [id,p,yaw,pitch] of [['entry',[0,1.62,-803],0,.22],['altar',[0,1.62,-831],0,.55],['face',[0,1.62,-839],0,1.0],['hands',[0,1.62,-837],0,.8],['altar-close',[0,1.62,-852.3],0,.63],['procession',[-12,1.62,-829.5],Math.PI/2,.2],['saint',[15,1.62,-816.5],-Math.PI/2,.35],['sigil',[0,1.62,-839],0,-.8]])await capture('chapel-'+id,p,yaw,pitch,'chapel');
 manifest.resources=await s.page.evaluate(()=>({memory:{...__g.renderer.info.memory},programs:__g.renderer.info.programs.length,lights:__g.scene.children.filter(o=>o.isLight).map(o=>o.type)}));
 manifest.tours.push({mode:'selected-art-polish',status:selected.size?'partial':'complete'});
 }finally{await s.close();await browser.close();await server.close();}
 cp.execFileSync('python3',[root+'/tools/visual-qa/media.py',out,'--no-clips'],{stdio:'inherit'});console.log(JSON.stringify({out,frames:manifest.frames.length,errors:manifest.errors,resources:manifest.resources}));if(manifest.errors.length)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;});

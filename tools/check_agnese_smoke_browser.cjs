// Fumo che si stacca da suor Agnese: nascita, risalita, spegnimento al teletrasporto, disattivazione (?fumoagnese=0). QA funzionale in WebGL software, non misura gli FPS.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {serve,launch,Session}=require('./visual-qa/browser.cjs');
const root=path.resolve(__dirname,'..'),out=process.env.AGNESE_SMOKE_OUT||'/tmp/horror-agnese-smoke';
(async()=>{
 fs.mkdirSync(path.join(out,'frames'),{recursive:true});fs.mkdirSync(path.join(out,'videos'),{recursive:true});
 const server=await serve(root),browser=await launch(),manifest={tool:'Agnese smoke QA',frames:[],videos:[],errors:[],cases:[],limitations:[]};
 try{
  const session=new Session(browser,server.base,out,manifest,{maxFrames:12,profile:process.env.SMOKE_PROFILE||'yana',inspectionQuality:'mid'});
  await session.open('cinematic','torre');const page=session.page;page.on('console',m=>{if(m.type()!=='log')console.log('CONSOLE',m.type(),m.text().slice(0,400));});
  await page.evaluate(async()=>{await __g.scare.loading;await __g.combat.prepare();});
  await session.pose([0,1.62,-305.5],0,0);
  await page.evaluate(async()=>{await __g.combat.begin('ahead','',new __g.THREE.Vector3(0,0,-309),60,null,true);});
  await session.advance(.25);const w0=await page.evaluate(()=>__g.combat.smoke.live);console.log('live at 0.25s (pre-riscaldamento)',w0);assert.ok(w0>=25,'il fumo c\'e\' subito, senza attesa');await session.shot('smoke-0s','agnese-smoke','appena compare');
  await session.advance(3.65);
  const a=await page.evaluate(()=>{const s=__g.combat.smoke;return {has:!!s?.mesh,live:s.live,vis:s.mesh.visible,inScene:!!s.mesh.parent};});
  console.log('after 3.9s',JSON.stringify(a));
  assert.ok(a.has&&a.inScene&&a.live>10&&a.vis,'il fumo nasce e sale');
  for(const v of (process.env.SMOKE_BASES||'.1').split(',')){await page.evaluate(x=>{__g.combat.smoke.base=x},+v);await session.advance(.03);await session.shot('smoke-b'+v,'agnese-smoke','base '+v);}
  await session.advance(3);
  const b=await page.evaluate(()=>{const s=__g.combat.smoke;let hi=0;const p=s.mesh.geometry.attributes.iPos.array,A=s.mesh.geometry.attributes.iA.array;for(let i=0;i<p.length/3;i++)if(A[i*4+1]>0)hi=Math.max(hi,p[i*3+1]);return {live:s.live,maxY:hi,errors:window.__errs||[]};});
  console.log('after 7s',JSON.stringify(b));assert.ok(b.maxY>1.2,'le volute salgono');
  await page.evaluate(()=>__g.combat.hideAll());await session.advance(.3);
  const c=await page.evaluate(()=>({live:__g.combat.smoke.live,vis:__g.combat.smoke.mesh.visible}));
  console.log('after hide',JSON.stringify(c));assert.deepEqual(c,{live:0,vis:false},'fine scontro: nessun fumo');
  console.log('manifest errors',JSON.stringify(manifest.errors).slice(0,300));
  assert.equal(manifest.errors.length,0,'nessun errore in console');
  console.log('OK');
 }finally{await browser.close();await server.close?.();}
})().catch(e=>{console.error(e);process.exit(1);});

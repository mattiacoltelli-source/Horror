// Register coda after the two standard endings + «ti porto via.» in the dark after Agnese's strike.
const path=require('node:path'),assert=require('node:assert/strict');
const {serve,launch}=require('./visual-qa/browser.cjs');
(async()=>{
 const server=await serve(path.resolve(__dirname,'..')),browser=await launch(),errors=[];
 try{
  const context=await browser.newContext({viewport:{width:360,height:804},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await context.addInitScript(()=>localStorage.setItem('ng_quality','low'));
  await context.route('**/js/main.js',async route=>{const r=await route.fetch(),b=(await r.text()).replace('function finish(msg, fast = false, light = false, room = null) {','window.__finish=(...a)=>finish(...a);function finish(msg, fast = false, light = false, room = null) {');await route.fulfill({response:r,body:b});});
  const open=async q=>{const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});await p.goto(server.base+'?base=1&debug=1'+q,{waitUntil:'networkidle',timeout:180000});await p.waitForFunction(()=>window.__g&&window.__finish,null,{timeout:180000});return p;};
  // coda: A, B, blade, empty
  for(const [id,text,coda] of [['A','non ti sei girato.\n«x»\n\nnon avevi mai capito',true],['B','ti sei girato.\n«x»\n\nnon ricordavi',true],['blade','Agnese è scomparsa nella luce.\nfuori non c’è più nessuno\na dirti di non girarti.',false],['death','',false]]){
   const p=await open('');await p.evaluate(t=>window.__finish(t,true),text);
   await p.waitForFunction(()=>!document.getElementById('end').classList.contains('hidden'),null,{timeout:10000});
   const early=await p.evaluate(()=>({again:document.getElementById('again').className,spans:[...document.querySelectorAll('#endcoda span')].map(s=>s.className)}));
   if(coda){
    assert.match(early.again,/wait/,id+': RIPROVA waits for the coda');
    await p.waitForFunction(()=>[...document.querySelectorAll('#endcoda span')].length===3&&[...document.querySelectorAll('#endcoda span')].every(s=>s.classList.contains('on'))&&!document.getElementById('again').classList.contains('wait'),null,{timeout:15000});
    const t=await p.evaluate(()=>[...document.querySelectorAll('#endcoda span')].map(s=>s.textContent));
    assert.deepEqual(t,['il cancello era chiuso da dentro.','nel verbale ho lasciato vuoto il nome.','era il mio.']);
    if(id==='A')await p.screenshot({path:'/tmp/horror-coda-A.png'});
   }else{
    assert.equal(await p.evaluate(()=>document.querySelectorAll('#endcoda span').length),0,id+': no coda');
    assert.doesNotMatch(early.again,/wait/,id+': RIPROVA immediate');
   }
   console.log('OK coda',id);await p.close();
  }
  // «ti porto via.» in the black after the strike, before the chapel
  const p=await open('&start=torre');await p.locator('#enter').click({timeout:300000});
  await p.waitForFunction(()=>__g.story.current()==='tower'&&!__g.story.busy(),null,{timeout:180000});
  await p.evaluate(()=>{const g=__g;g.player.pos.set(0,1.62,-316.5);g.player.yaw=0;g.player.pitch=0;g.sim(.1,1/60);});await p.locator('#act').click();
  await p.waitForFunction(()=>__g.combat.active,null,{timeout:30000});
  const r=await p.evaluate(()=>{const g=__g;let seen='',at=-1;for(let i=0;i<3600&&!g.chapel.occupied;i++){g.sim(1/60,1/60);const el=document.getElementById('subtitle');if(g.scare.cut&&at<0){at=i;}if(g.scare.cut&&el.textContent==='ti porto via.'&&+el.style.opacity>0){seen=el.textContent;break;}}return{seen,cut:g.scare.cut};});
  assert.equal(r.seen,'ti porto via.');console.log('OK ti porto via. dopo il colpo');
  await p.evaluate(()=>{const g=__g;for(let i=0;i<3600&&!g.chapel.occupied;i++)g.sim(1/60,1/60);});
  assert.equal(await p.evaluate(()=>__g.chapel.occupied),true,'still reaches the chapel');
  assert.deepEqual(errors,[],'console senza errori');console.log('OK console senza errori');console.log('\nTUTTO OK');
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

// Fuga del magazzino a corsie (swipe/tastiera): gioco perfetto, nessun comando, corsia sbagliata, inciampo, comando anticipato.
// Chromium software a clock fisso: nessuna misura di fps reale su telefono. Ogni scenario riparte da una pagina nuova (la morte chiude la storia).
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{serve,launch}=require('./visual-qa/browser.cjs');
const Z0=-400;   // z del punto 0 del magazzino (la fuga parte a d=7)
const expert=`function(a){const s=a.state,d=${Z0}-a.player.pos.z,P=a.pressed,id=s.stage.id,once=(k,f)=>{if(!P[k]){P[k]=1;f();}};
 if(id==='duck')once('duck',()=>a.key('ArrowDown'));
 if(id==='approach-gap')once('jump1',()=>a.key('ArrowUp'));
 if(id==='impossible-run')once('right',()=>a.key('KeyD'));
 if(id==='approach-left'&&d>16.9)once('left',()=>{a.key('KeyA');a.key('KeyA');});
 if(id==='last-run'&&s.elapsed>1.05)once('jump2',()=>a.key('ArrowUp'));}`;
const centre=`function(a){const s=a.state,P=a.pressed,id=s.stage.id,once=(k,f)=>{if(!P[k]){P[k]=1;f();}};
 if(id==='duck')once('duck',()=>a.key('ArrowDown'));if(id==='approach-gap')once('j',()=>a.key('ArrowUp'));if(id==='last-run'&&s.elapsed>1.05)once('j2',()=>a.key('ArrowUp'));}`;
// salta tardi (a dopo la macerie centrale): inciampa, ma il gioco e' recuperabile
const stumble=`function(a){const s=a.state,d=${Z0}-a.player.pos.z,P=a.pressed,id=s.stage.id,once=(k,f)=>{if(!P[k]){P[k]=1;f();}};
 if(id==='duck')once('duck',()=>a.key('ArrowDown'));
 if(id==='approach-gap'&&s.elapsed>1.05)once('jump1',()=>a.key('ArrowUp'));
 if(id==='impossible-run')once('right',()=>a.key('KeyD'));
 if(id==='approach-left'&&d>16.9)once('left',()=>{a.key('KeyA');a.key('KeyA');});
 if(id==='last-run'&&s.elapsed>1.05)once('jump2',()=>a.key('ArrowUp'));}`;
// un solo errore (resta a destra: prende il giunto destro): sbalzato nella corsia libera, sopravvive
const oneHit=expert.replace("if(id==='approach-left'&&d>16.9)once('left',()=>{a.key('KeyA');a.key('KeyA');});","");
// comando anticipato: salta .35 s prima che la finestra si apra, deve restare in coda ed entrare appena la finestra si apre
// in ritardo: ogni azione arriva ~0,3 s dopo la vecchia fine della finestra (duck 1,1 s, salto 1,2 s, ultimo salto 1,5 s): ora si perdona
const late=expert.replace("if(id==='duck')once('duck',()=>a.key('ArrowDown'));","if(id==='duck'&&s.elapsed>1.4)once('duck',()=>a.key('ArrowDown'));").replace("if(id==='approach-gap')once('jump1',()=>a.key('ArrowUp'));","if(id==='approach-gap'&&s.elapsed>1.5)once('jump1',()=>a.key('ArrowUp'));").replace("if(id==='last-run'&&s.elapsed>1.05)once('jump2',()=>a.key('ArrowUp'));","if(id==='last-run'&&s.elapsed>1.8)once('jump2',()=>a.key('ArrowUp'));");
const early=expert.replace("if(id==='last-run'&&s.elapsed>1.05)once('jump2',()=>a.key('ArrowUp'));","if(id==='last-run'&&s.elapsed>.65)once('jump2',()=>a.key('ArrowUp'));");
(async()=>{
 const out=process.env.ESCAPE_OUT||'/tmp/escape-run';fs.mkdirSync(out,{recursive:true});
 const server=await serve(path.resolve(__dirname,'..')),browser=await launch(),errors=[],summary={};
 async function open(){
  const c=await browser.newContext({viewport:{width:360,height:804},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});await c.addInitScript(()=>localStorage.setItem('ng_quality','mid'));
  const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  await p.goto(server.base+'?debug=1&base=1&start=magazzino',{waitUntil:'networkidle',timeout:180000});await p.locator('#enter').click({timeout:300000});
  await p.waitForFunction(()=>__g.story.current()==='warehouse'&&!__g.story.busy()&&__g.wh.escape?.prepared,null,{timeout:240000});
  await p.evaluate(async()=>{__g.hold=true;await __g.assets.settled();await __g.assets.trim();__g.renderer.setPixelRatio(.8);});
  // bot: start(policy) poi advance(secondi, soloAl) fa avanzare il gioco a 60 Hz decidendo i comandi a ogni fotogramma
  await p.evaluate(()=>{
   const g=__g,e=g.wh.escape,m=e.state,key=code=>{dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true,cancelable:true}));dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));};
   const bot=window.__bot={t:0,log:[],trace:[],fn:null,pressed:{},lastStage:'',minChase:5,maxSetback:0,events:{}};
   bot.start=src=>{e.reset();g.wh.bridge.reset();g.player.pos.set(.1,1.62,-407);g.player.yaw=0;g.player.pitch=-.10;g.player.update(0,0);e.start();Object.assign(bot,{t:0,log:[],trace:[],pressed:{},lastStage:'',minChase:5,maxSetback:0});bot.fn=new Function('return ('+src+')')();};
   bot.advance=sec=>{const dt=1/60;for(let i=0;i<Math.round(sec*60)&&(m.state==='running'||m.state==='falling');i++){bot.fn({key,state:m,player:g.player,escape:e,pressed:bot.pressed});g.sim(dt,dt);bot.t+=dt;
    if(m.stage.id!==bot.lastStage){bot.lastStage=m.stage.id;bot.log.push([m.stage.id,+bot.t.toFixed(2)]);}
    if(m.state==='running'){bot.minChase=Math.min(bot.minChase,e.run.chase);bot.maxSetback=Math.max(bot.maxSetback,e.run.setback);}}
    return{state:m.state,stage:m.stage.id,t:+bot.t.toFixed(2),reason:e.failReason,failIndex:e.failIndex,actions:m.actions.map(a=>a.action),log:bot.log,minChase:+bot.minChase.toFixed(2),maxSetback:+bot.maxSetback.toFixed(2),x:+g.player.pos.x.toFixed(2),d:+(-400-g.player.pos.z).toFixed(2),completed:e.completed,dead:e.dead};};
  });
  return{c,p};
 }
 const adv=(p,s)=>p.evaluate(s=>__bot.advance(s),s);
 const shot=async(p,id)=>{await p.evaluate(()=>{const g=__g;g.scene.updateMatrixWorld(true);g.renderer.render(g.scene,g.camera);});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await p.screenshot({path:path.join(out,id+'.jpg'),type:'jpeg',quality:86});};
 try{
  // 1) istantanee (giocatore che inciampa nella prima macerie) poi gioco perfetto
  let {c,p}=await open();let r;
  await p.evaluate(src=>__bot.start(src),stumble);
  await adv(p,1.5);await shot(p,'01-avviso');
  for(let i=0;i<60;i++){r=await adv(p,.05);if(r.d>=8.2||r.state!=='running')break;}
  await adv(p,.35);await shot(p,'02-avviso-macerie');
  await adv(p,.7);await shot(p,'03-macerie-cadono');
  for(let i=0;i<120;i++){r=await adv(p,.05);if(r.stage==='impossible-run'||r.state!=='running')break;}
  await adv(p,.25);await shot(p,'04-avviso-giunto');
  await adv(p,.55);await shot(p,'05-giunto-cade');
  await adv(p,.5);await shot(p,'06-giunto-a-terra');
  for(let i=0;i<120;i++){r=await adv(p,.05);if(r.stage==='approach-left'||r.state!=='running')break;}
  await adv(p,.7);await shot(p,'07-giunto-destro');
  for(let i=0;i<120;i++){r=await adv(p,.05);if(r.stage==='last-run'||r.state!=='running')break;}
  await adv(p,.7);await shot(p,'08-corsa-finale');
  await adv(p,30);await c.close();
  ({c,p}=await open());await p.evaluate(src=>__bot.start(src),expert);
  const word=()=>p.evaluate(()=>document.querySelector('.escape-turn span').textContent);
  for(let i=0;i<600;i++){r=await adv(p,.05);if(r.state!=='running'||r.d>=15.0)break;}
  const w1=await word();console.log('guida a 15 m:',w1,JSON.stringify(r.x));assert.equal(w1,'RESTA QUI · POI SCORRI A SINISTRA');
  for(let i=0;i<600;i++){r=await adv(p,.05);if(r.state!=='running'||r.d>=16.75)break;}
  const w2=await word();console.log('guida a 16,75 m:',w2);assert.equal(w2,'SCORRI A SINISTRA');
  r=await adv(p,20);console.log('esperto',JSON.stringify(r));summary.expert=r;
  assert.equal(r.state,'complete');assert.deepEqual(r.actions,['duck','jump','jump']);assert.ok(r.minChase>=4.9,'giocatore esperto non inciampa');
  await c.close();
  // 2) nessun comando
  ({c,p}=await open());await p.evaluate(src=>__bot.start(src),'function(a){}');r=await adv(p,30);console.log('fermo',JSON.stringify(r));summary.idle=r;
  assert.ok(r.dead&&r.reason==='miss');assert.ok(r.t<9,'caduta e fine entro ~9 s totali');
  // dopo la morte si ricomincia da solo dall'ingresso del magazzino, senza schermata di fine, e si puo' rigiocare tutto
  await p.waitForFunction(()=>__g.story.current()==='warehouse'&&!__g.story.busy()&&!__g.wh.escape.dead&&__g.wh.escape.state.state==='idle',null,{timeout:60000});
  const back=await p.evaluate(()=>({end:!document.getElementById('end').classList.contains('hidden'),z:__g.player.pos.z,cinematic:document.body.classList.contains('escape-cinematic'),active:__g.wh.escape.active,fade:getComputedStyle(document.getElementById('fade')).opacity,vis:__g.wh.escape.group.visible}));
  console.log('rinascita',JSON.stringify(back));assert.equal(back.end,false);assert.ok(Math.abs(back.z-(-401.6))<.2);assert.equal(back.cinematic,false);assert.equal(back.active,false);assert.equal(back.vis,false);
  await p.evaluate(src=>__bot.start(src),expert);r=await adv(p,40);console.log('rigiocata',JSON.stringify(r).slice(0,160));summary.replay=r;assert.equal(r.state,'complete');await c.close();
  // 3) corsia centrale: muore (giunto sinistro) -- con le macerie saltate
  ({c,p}=await open());await p.evaluate(src=>__bot.start(src),centre);
  for(let i=0;i<400;i++){r=await adv(p,.05);if(r.state!=='running'||(r.stage==='impossible-run'&&r.d>14.4))break;}
  const guide=await p.evaluate(()=>{const l=document.querySelector('.escape-lanes');return{hidden:l.classList.contains('hidden'),cells:[...l.querySelectorAll('.escape-cells i')].map(i=>i.className),turn:l.querySelector('.escape-turn').dataset.dir,word:l.querySelector('.escape-turn span').textContent};});
  console.log('guida',JSON.stringify(guide));assert.equal(guide.hidden,false);assert.equal(guide.word,'SCORRI A DESTRA');assert.ok(guide.cells[0].includes('x')&&guide.cells[1].includes('x')&&!guide.cells[2].includes('x'));
  await shot(p,'09-guida-corsia');
  r=await adv(p,40);console.log('centro',JSON.stringify(r));summary.centre=r;
  assert.ok(r.dead&&r.reason==='crushed','due colpi ravvicinati = caduta');await c.close();
  // 4) inciampo: recuperabile
  ({c,p}=await open());await p.evaluate(src=>__bot.start(src),stumble);r=await adv(p,40);console.log('inciampo',JSON.stringify(r));summary.stumble=r;
  assert.ok(r.minChase<3,'inciampo toglie margine');assert.ok(r.maxSetback>.3,'inciampo ti fa arretrare');assert.ok(r.state==='complete'||r.reason==='crushed');await c.close();
  // 4b) un solo colpo: si sopravvive
  ({c,p}=await open());await p.evaluate(src=>__bot.start(src),oneHit);r=await adv(p,40);console.log('un-colpo',JSON.stringify(r).slice(0,200));summary.oneHit=r;assert.equal(r.state,'complete');assert.ok(r.minChase<2.5&&r.minChase>0);await c.close();
  // 5) comando anticipato (buffer)
  ({c,p}=await open());await p.evaluate(src=>__bot.start(src),early);r=await adv(p,40);console.log('anticipato',JSON.stringify(r));summary.early=r;
  assert.equal(r.state,'complete');await c.close();
  // 6) azioni in ritardo (oltre la vecchia finestra): si passa lo stesso
  ({c,p}=await open());await p.evaluate(src=>__bot.start(src),late);r=await adv(p,40);console.log('in-ritardo',JSON.stringify(r).slice(0,200));summary.late=r;
  assert.equal(r.state,'complete');assert.deepEqual(r.actions,['duck','jump','jump']);await c.close();
  assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'summary.json'),JSON.stringify(summary,null,1));console.log('tutto ok');
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

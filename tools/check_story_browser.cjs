// CASI=finale-generica,finale-gabriele,finale-yana,testi,fuga node tools/check_story_browser.cjs
// La storia nelle versioni vere: la maschera di Agnese si apre in tutte (e poi si arriva alla cappella), le parole della sorella
// nella cappella, i testi del registro interi dentro uno schermo piccolo. Nessuna misura di FPS.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {serve,launch}=require('./visual-qa/browser.cjs');
const out=process.env.STORIA_OUT||'/tmp/horror-storia';fs.mkdirSync(out,{recursive:true});
const CASES={'finale-generica':'','finale-gabriele':'&per=gabriele','finale-yana':'&per=yana&turned=1','testi':'&per=rebecca','fuga':'&per=alice'};
const wanted=(process.env.CASI||Object.keys(CASES).join()).split(',');
(async()=>{
 const server=await serve(path.resolve(__dirname,'..')),browser=await launch();
 try{for(const id of wanted){
  assert.ok(id in CASES,id);const errors=[],context=await browser.newContext({viewport:{width:360,height:740},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await context.addInitScript(()=>localStorage.setItem('ng_quality','low'));
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(server.base+'?base=1&debug=1&start='+(id==='fuga'?'magazzino':'torre')+CASES[id],{timeout:90000});
  await page.waitForFunction(()=>window.__g&&!document.getElementById('enter').disabled,null,{timeout:90000});await page.evaluate(()=>{__g.hold=true;__g.renderer.setPixelRatio(.3);});
  await page.locator('#enter').click();await page.waitForFunction(r=>__g.story.current()===r&&!__g.story.busy(),id==='fuga'?'warehouse':'tower',{timeout:90000});
  if(id==='fuga'){   // appena finita la corsa sul vuoto Agnese parla, e la frase resta intera
   const r=await page.evaluate(()=>{const g=__g,w=g.wh,e=document.getElementById('subtitle');g.story.silence();g.player.pos.set(.1,1.62,-407);const started=w.escape.start();g.sim(1,1/60);w.escape.completed=true;w.escape.cancel();w.bridge.finishManual();
    let shown=0,text='';for(let i=0;i<60*8;i++){g.sim(1/60,1/60);if(/L’hai vista/.test(e.textContent)&&+e.style.opacity===1){text=e.textContent;shown+=1/60;}}return{started,text,shown};});
   assert.equal(r.started,true);assert.equal(r.text,'L’hai vista. Adesso capisci perché non potevo lasciarti uscire?');assert.ok(r.shown>4,'letta per intero: '+r.shown);
  }else if(id==='testi'){
   const fit=await page.evaluate(async()=>{
    const n=await import('/js/narrative-copy.js'),e=document.getElementById('subtitle'),bad=[],show=(k,t,note)=>{e.className=note?'note':'';e.textContent=t;const r=e.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(e);const w=range.getBoundingClientRect();if(w.left<4||w.right>innerWidth-4||r.top<innerHeight*.28||r.bottom>innerHeight)bad.push([k,Math.round(w.left),Math.round(w.right),Math.round(r.top),Math.round(r.bottom)]);};
    for(const[k,l]of Object.entries(n.ROOM_LINES))show(k,l.join('\n'),true);show('foglio',n.NOTE_TEXT[1],true);for(const[k,l]of Object.entries(n.COSMIC_DIALOGUE))l.forEach(t=>show(k,t));
    e.className='';e.textContent='';return{bad,keys:Object.keys(n.ROOM_LINES).length};});
   assert.deepEqual(fit.bad,[],'ogni testo sta nello schermo');assert.equal(fit.keys,7);
  }else{
   const duel=await page.evaluate(async()=>{
    const g=__g;g.player.pos.set(0,1.62,-315);g.player.yaw=0;g.sim(.2,.05);await g.combat.prepare();await g.scare.loading;
    const E=g.scare.eclisse,ui=()=>document.getElementById('eclisse-ui'),send=(k,x,y)=>ui()?.dispatchEvent(new PointerEvent(k,{pointerId:7,clientX:x,clientY:y,bubbles:true}));
    if(!E?.ready)return{ready:false};g.scare.trigger('ahead','x');let step=0,mask='',said='',fit=true;
    for(let i=0;i<3600&&!g.chapel.occupied;i++){g.sim(1/60,1/60);
     if(E.active&&E.phase==='presa'&&!step){step=1;send('pointerdown',180,600);}
     if(E.active&&E.phase==='taglio'&&step!==E.step+2){step=E.step+2;const l=ui().querySelector('line'),[a,b,c,d]=['x1','y1','x2','y2'].map(k=>+l.getAttribute(k));send('pointerup',0,0);send('pointerdown',a,b);for(let q=1;q<=10;q++)send('pointermove',a+(c-a)*q/10,b+(d-b)*q/10);send('pointerup',c,d);}
     if(E.active&&E.phase==='maschera'&&!mask){const p=ui().querySelector('p');mask=p.textContent;fit=p.scrollWidth<=innerWidth&&p.getBoundingClientRect().height<30;}
     if(g.scare.cut&&/porto via/.test(document.getElementById('subtitle').textContent))said='ti porto via.';}
    return{ready:true,mask,fit,said,chapel:g.chapel.occupied,ui:!!ui()};});
   assert.deepEqual(duel,{ready:true,mask:'mi sono girata anch’io.',fit:true,said:'ti porto via.',chapel:true,ui:false},id);
   const lines=await page.evaluate(()=>{const g=__g,e=document.getElementById('subtitle'),seen=[];let angel='';for(let i=0;i<60*24;i++){g.sim(1/60,1/60);const t=+e.style.opacity>.5?e.textContent:'';if(t&&seen.at(-1)!==t){seen.push(t);if(/te lo dissi io/.test(t))angel=g.chapel.monument.angel.phase;}}return{seen,angel};});
   assert.deepEqual(lines.seen,['le candele sono contate.','quando l’ultima si spegne,\narrivano i sedici.','non andare via.\naspetta.','«non girarti»:\nte lo dissi io, quella notte.'],id);console.log('  angelo durante la frase:',lines.angel);
  }
  assert.deepEqual(errors,[],id+': console');console.log('OK',id);await context.close();
 }}finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

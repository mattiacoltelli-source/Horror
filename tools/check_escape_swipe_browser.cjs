// Swipe vero (touch via CDP) che parte sopra il pulsante SALTA: deve cambiare corsia senza far saltare.
const path=require('node:path'),assert=require('node:assert/strict'),{serve,launch}=require('./visual-qa/browser.cjs');
(async()=>{
 const server=await serve(path.resolve(__dirname,'..')),browser=await launch(),errors=[];
 try{
  const c=await browser.newContext({viewport:{width:360,height:804},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});await c.addInitScript(()=>localStorage.setItem('ng_quality','mid'));
  const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await p.goto(server.base+'?debug=1&base=1&start=magazzino',{waitUntil:'networkidle',timeout:180000});await p.locator('#enter').click({timeout:300000});
  await p.waitForFunction(()=>__g.story.current()==='warehouse'&&!__g.story.busy()&&__g.wh.escape?.prepared,null,{timeout:240000});
  await p.evaluate(async()=>{__g.hold=true;await __g.assets.settled();__g.renderer.setPixelRatio(.8);});
  // porta la fuga fino all'ultimo salto, in corsia destra, senza saltare
  await p.evaluate(()=>{const g=__g,e=g.wh.escape,m=e.state;e.reset();g.wh.bridge.reset();g.player.pos.set(.1,1.62,-407);g.player.update(0,0);e.start();
   const key=code=>dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true,cancelable:true}));let done=false;
   for(let i=0;i<60*60&&m.state==='running'&&m.stage.id!=='last-run';i++){const id=m.stage.id,d=-400-g.player.pos.z;
    if(id==='duck'&&!done)key('ArrowDown');if(id==='approach-gap')key('ArrowUp');if(id==='impossible-run')key('KeyD');if(id==='approach-left'&&d>16.9){key('KeyA');key('KeyA');}
    g.sim(1/60,1/60);}
   e.run.lane.reset(.62);});
  const st=await p.evaluate(()=>({stage:__g.wh.escape.state.stage.id,lane:__g.wh.escape.run.lane.index,actions:__g.wh.escape.state.actions.length,padVisible:!document.querySelector('.escape-pad').classList.contains('hidden')}));
  console.log('prima',JSON.stringify(st));assert.equal(st.stage,'last-run');assert.equal(st.lane,2);assert.ok(st.padVisible);
  const b=await p.locator('#escape-qte').boundingBox(),cdp=await c.newCDPSession(p),x0=b.x+b.width/2,y0=b.y+b.height/2;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x0,y:y0}]});
  for(const dx of[20,45,70,95])await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x0-dx,y:y0}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForTimeout(150);
  const after=await p.evaluate(()=>({lane:__g.wh.escape.run.lane.index,actions:__g.wh.escape.state.actions.length,state:__g.wh.escape.state.state}));
  console.log('dopo lo swipe dal pulsante',JSON.stringify(after));
  assert.equal(after.lane,0,'swipe a sinistra dal pulsante: due corsie');assert.equal(after.actions,st.actions,'lo swipe non e\' un salto');assert.equal(after.state,'running');
  // un tap sul pulsante salta ancora (dopo la finestra: aspetta che si apra)
  await p.evaluate(()=>{const g=__g;for(let i=0;i<70&&g.wh.escape.state.elapsed<1.05;i++)g.sim(1/60,1/60);});
  await p.locator('#escape-qte').tap();await p.waitForTimeout(150);
  const tap=await p.evaluate(()=>({actions:__g.wh.escape.state.actions.length}));console.log('tap',JSON.stringify(tap));assert.equal(tap.actions,st.actions+1,'il tap sul pulsante salta');
  assert.deepEqual(errors,[]);console.log('tutto ok');
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

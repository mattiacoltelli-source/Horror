// NARRATIVE_BASE_URL=http://127.0.0.1:8211/ node tools/check_narrative_windows_browser.cjs
// Small real-scene probes for the normal intro and observation-only windows.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const base = process.env.NARRATIVE_BASE_URL || 'http://127.0.0.1:8211/', out = process.env.NARRATIVE_WINDOWS_EVIDENCE || '/tmp/horror-narrative-windows';
fs.mkdirSync(out, { recursive: true });
(async () => {
 const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
 try {
  const errors = [], bad = [];
  const makePage = async viewport => {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
    await context.addInitScript(() => localStorage.setItem('ng_quality', 'mid'));
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('response', r => { if (r.status() >= 400) bad.push([r.status(), r.url()]); });
    return page;
  };
  let page = await makePage({width:412,height:915});
  await page.goto(base + '?debug=1&base=1&fuga=0', { waitUntil: 'networkidle', timeout: 90000 });
  await page.evaluate(() => __g.hold = true); await page.locator('#enter').click({ timeout: 90000 });
  await page.waitForFunction(() => document.getElementById('intro').classList.contains('hidden'), null, { timeout: 180000 });
  const intro = await page.evaluate(() => { __g.sim(20); const e = document.getElementById('subtitle'); return { text: e.textContent, opacity: Number(e.style.opacity), breathExperiment: __g.breath }; });
  assert.equal(intro.opacity, 1); assert.ok(intro.text.startsWith('registro notturno')); assert.equal(intro.breathExperiment, null, 'rejected experiment remains disabled');
  const cosmic = await page.evaluate(() => {
    const g = __g, e = document.getElementById('subtitle'); g.say.reset(); g.player.pos.set(2.2, 1.62, -4.5); g.player.yaw = -Math.PI / 2; g.sim(.05);
    const explore = g.sideFold.state; g.say('nota dopo il cielo', 7000, 'note'); for (let i = 0; i < 60 * 90 && g.sideFold.state === 'explore'; i++) g.sim(1 / 60, 1 / 60);   // finche' l'entita' non ha finito
    const flicker = { state: g.sideFold.state, opacity: Number(e.style.opacity) };
    for (let i = 0; i < 60 * 15 && g.sideFold.state !== 'done'; i++) g.sim(1 / 60, 1 / 60); g.sim(.4); return { explore, flicker, returned: { state: g.sideFold.state, text: e.textContent, opacity: Number(e.style.opacity), remaining: g.say.noteUntil - performance.now() } };
  });
  assert.equal(cosmic.explore, 'explore'); assert.equal(cosmic.flicker.state, 'flicker'); assert.equal(cosmic.flicker.opacity, 0);
  assert.equal(cosmic.returned.state, 'done'); assert.equal(cosmic.returned.text, 'nota dopo il cielo'); assert.equal(cosmic.returned.opacity, 1); assert.ok(cosmic.returned.remaining > 6000);
  const smoke=await page.evaluate(()=>{
    const g=__g,d=g.drainPresence,original=g.audio.motif,attempts=[];g.audio.resetMotifs();
    g.audio.motif=function(name,options){const handle=original.call(this,name,options);attempts.push({name,accepted:!!handle,state:d.state,t:d.t,eyes:d.group.getObjectByName('occhi-nel-fumo').material.opacity});return handle;};
    try{
      g.glassEvent.done=true;g.glassEvent.state='done';if(g.glassEvent.entity)g.glassEvent.entity.visible=false;
      g.player.pos.set(.1,1.62,-30);g.player.yaw=0;g.player.pitch=.03;g.say.reset();g.sim(3.1,1/60);
      const risingEyes=d.group.getObjectByName('occhi-nel-fumo').material.opacity;g.sim(1.2,1/60);
      return {risingEyes,attempts};
    }finally{g.audio.motif=original;}
  });
  assert.equal(smoke.risingEyes,0);assert.equal(smoke.attempts.filter(a=>a.name==='smoke'&&a.accepted).length,1);
  assert.ok(smoke.attempts.filter(a=>a.name==='smoke').every(a=>a.state==='formed'&&a.t>.9&&a.eyes>.2),'the real smoke motif waits for the completed eyes');
  const hall = await page.evaluate(() => { __g.player.pos.set(.1, 1.62, -38); __g.sim(.05); return { state: __g.door.state, opacity: Number(document.getElementById('subtitle').style.opacity) }; });
  assert.equal(hall.state, 'hush'); assert.equal(hall.opacity, 0, 'hall arrival removes the stale tunnel note');
  // Match the supported room-shortcut setup before jumping forward: an active
  // hall scene is intentionally allowed to keep issuing its urgent prompts.
  await page.evaluate(() => { __g.door.state = 'over'; __g.hall.active = false; __g.story.goto('warehouse', true); });
  await page.waitForFunction(() => __g.story.current() === 'warehouse' && !__g.story.busy(), null, { timeout: 300000 });
  await page.waitForLoadState('networkidle');
  await page.evaluate(async () => { __g.sim(.1); await __g.wh.bridge.prepare(); });
  const bridge = await page.evaluate(async () => {
    const g = __g, e = document.getElementById('subtitle'), b = g.wh.bridge; g.say.reset(); g.say('nota prima del ponte', 7000, 'note'); g.sim(12.4);
    const initialReleased = { hold: b.holdNarration, text: e.textContent, opacity: Number(e.style.opacity) };
    g.story.silence(); g.player.pos.set(.1, 1.62, -406.5);
    // Let newly scanned props finish compilation and the real gaze gate open
    // before introducing the next note; a synchronous sim cannot yield GPU jobs.
    for(let i=0;i<100&&b.state==='idle';i++){g.sim(.05,1/60);await b.prepare();}
    g.say('nota dopo il ponte', 7000, 'note'); g.sim(5, 1 / 60);
    const opened = { state: b.state, hold: b.holdNarration, opacity: Number(e.style.opacity), gate:b.gazeGate?.state, preparing:b.preparing, note:g.say.noteUntil-performance.now(), text:e.textContent };
    g.player.pos.z = -402; g.sim(5.2, 1 / 60);
    const restored={state:b.state,hold:b.holdNarration,quiet:g.wh.afterBridgeQuiet,opacity:Number(e.style.opacity),text:e.textContent,note:e.classList.contains('note')};
    g.sim(5.6,1/60);
    for(let i=0;i<200&&(e.textContent!=='nota dopo il ponte'||Number(e.style.opacity)!==1);i++)g.sim(.05,1/60);
    return { initialReleased, opened, restored, resumed:{quiet:g.wh.afterBridgeQuiet,text:e.textContent,opacity:Number(e.style.opacity)} };
  });
  assert.equal(bridge.initialReleased.hold, false); assert.equal(bridge.initialReleased.text, 'nota prima del ponte'); assert.equal(bridge.initialReleased.opacity, 1);
  assert.equal(bridge.opened.state, 'open',JSON.stringify(bridge)); assert.equal(bridge.opened.hold, true); assert.equal(bridge.opened.opacity, 0);
  assert.equal(bridge.restored.state, 'done'); assert.equal(bridge.restored.hold, false);assert.equal(bridge.restored.quiet,true);assert.ok(bridge.restored.opacity===0||(!bridge.restored.note&&bridge.restored.text==='L’hai vista. Adesso capisci perché non potevo lasciarti uscire?'),'quiet aftermath hides the note while allowing its protected contextual voice');
  assert.equal(bridge.resumed.quiet,false);assert.equal(bridge.resumed.text,'nota dopo il ponte');assert.equal(bridge.resumed.opacity,1);
  console.log('PASS normal intro, cosmic observation, smoke cue and aftermath reading windows');
  await page.evaluate(() => { Object.assign(__g.flags,{noGun:true,turned:false,bladeEnding:false,door:'breath',weapon:null,notes:0}); __g.story.goto('tower', true); });
  await page.waitForFunction(() => __g.story.current() === 'tower' && !__g.story.busy(), null, { timeout: 180000 });
  await page.evaluate(() => { __g.player.pos.set(.1, 1.62, -315.5); __g.player.yaw = 0; __g.sim(.05); __g.tower.open(); __g.sim(1.7,1/60); });
  await page.waitForFunction(() => __g.combat.active && __g.combat.M, null, { timeout: 30000 });
  const standard = await page.evaluate(() => {
    const g = __g, e = document.getElementById('subtitle');
    for (let i = 0; i < 1800 && !g.dawn.active; i++) g.sim(1 / 60, 1 / 60);
    const entered = g.dawn.active; g.sim(Math.max(0, 9 - g.dawn.t), 1 / 60);
    return { entered, scareActive: g.scare.active, scareDone: g.scare.done, text: e.textContent, opacity: Number(e.style.opacity), t: g.dawn.t, kind:g.dawn.kind, room:g.story.current() };
  });
  assert.equal(standard.entered, true); assert.equal(standard.scareActive, false); assert.equal(standard.scareDone, true);
  assert.equal(standard.kind,'chapel');assert.equal(standard.room,'chapel');assert.ok(standard.opacity===0||/candele|si spegne/.test(standard.text),'previous hospital captions remain hidden after death');
  await page.evaluate(()=>__g.sim(32,1/60));assert.equal(await page.evaluate(()=>__g.dawn.ended),false);
  await page.evaluate(()=>{const g=__g;g.player.pos.set(0,1.62,-839);g.player.yaw=0;g.player.pitch=0;g.sim(90,1/60);});await page.locator('#act').click();await page.evaluate(()=>__g.sim(__g.chapel.ascent.liftDuration+__g.chapel.ascent.realmDuration+.3,1/60));
  await page.waitForFunction(()=>!document.getElementById('end').classList.contains('hidden'),null,{timeout:10000});
  await page.waitForFunction(()=>Number(getComputedStyle(document.getElementById('end')).opacity)>.98);
  const endingA=await page.evaluate(()=>({text:document.getElementById('endtext').textContent,label:document.getElementById('endsub').textContent}));
  assert.ok(endingA.text.startsWith('non ti sei girato')&&endingA.text.includes('respiro è passato')&&endingA.text.includes('lasciato l’arma'));assert.equal(endingA.label,'finale 1 di 2');
  await page.screenshot({path:path.join(out,'01-finale-A-scelte.png')});
  await page.context().close();
  page = await makePage({width:360,height:640});
  await page.goto(base+'?debug=1&per=yana&start=torre&turned=1&door=red&weapon=axe',{waitUntil:'networkidle',timeout:90000});
  await page.evaluate(()=>__g.hold=true);await page.locator('#enter').click({timeout:90000});
  await page.waitForFunction(()=>__g.story?.current()==='tower'&&!__g.story.busy(),null,{timeout:180000});
  await page.evaluate(()=>{const g=__g;g.notes.restore([1]);g.player.pos.set(.1,1.62,-315.5);g.player.yaw=0;g.sim(.05);g.tower.open();g.sim(1.7,1/60);});
  await page.waitForFunction(()=>__g.combat.active&&__g.combat.M,null,{timeout:30000});
  await page.evaluate(()=>{const g=__g;g.player.yaw=Math.PI;for(let i=0;i<4800&&!g.dawn.active;i++)g.sim(1/60,1/60);});
  assert.equal(await page.evaluate(()=>__g.dawn.active),true);
  assert.equal(await page.evaluate(()=>__g.dawn.kind),'chapel');
  await page.evaluate(()=>{const g=__g;g.sim(2,1/60);g.player.pos.set(0,1.62,-839);g.player.yaw=0;g.player.pitch=0;g.sim(120,1/60);});await page.locator('#act').click();await page.evaluate(()=>__g.sim(__g.chapel.ascent.liftDuration+__g.chapel.ascent.realmDuration+.3,1/60));
  await page.waitForFunction(()=>!document.getElementById('end').classList.contains('hidden'),null,{timeout:10000});
  await page.waitForFunction(()=>Number(getComputedStyle(document.getElementById('end')).opacity)>.98);
  const endingB=await page.evaluate(()=>({text:document.getElementById('endtext').textContent,label:document.getElementById('endsub').textContent,flags:{...__g.flags}}));
  assert.ok(endingB.text.startsWith('ti sei girata')&&endingB.text.includes('Non ti hanno voluto')&&endingB.text.includes('ascia è rimasta')&&endingB.text.includes('arrivata fino alla mia firma'));assert.equal(endingB.label,'finale 2 di 2');
  const endBounds=await page.locator('#end .intro-inner').boundingBox();assert.ok(endBounds.y>=0&&endBounds.y+endBounds.height<=640,'the longest reply fits a small portrait display');
  await page.screenshot({path:path.join(out,'02-finale-B-yana-compatto.png')});
  assert.deepEqual(errors, []); assert.deepEqual(bad, []);
  const result = { result: 'PASS', intro, cosmic, smoke, hall, bridge, standard, endingA, endingB, endBounds, errors, bad, performance: 'software mobile Chromium; no real Android FPS claim' };
  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(result, null, 2)); console.log(JSON.stringify(result, null, 2));
 } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });

// PROFILE_BASE_URL=http://127.0.0.1:8378/ node tools/check_profile_menu_taps_browser.cjs
// Focused input regression: real index/gesture/profile module, with the unrelated
// WebGL bootstrap withheld only in this test context. No test hooks in the game.
const assert=require('node:assert/strict');
let chromium;try{({chromium}=require('playwright'));}catch{({chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}
const base=process.env.PROFILE_BASE_URL||'http://127.0.0.1:8378/';
(async()=>{
  const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  try{
    for(const fallback of [false,true]){
      const context=await browser.newContext({viewport:{width:360,height:804},isMobile:true,hasTouch:true,serviceWorkers:'block'});
      await context.route('**/js/main.js',route=>route.fulfill({contentType:'text/javascript',body:''}));
      if(fallback)await context.addInitScript(()=>HTMLDialogElement.prototype.showModal=undefined);
      const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
      const open=async()=>{await page.goto(base+'?base=1',{waitUntil:'networkidle'});const r=await page.locator('#intro h1').boundingBox();for(let i=0;i<7;i++)await page.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);await page.locator('#profile-menu').waitFor({state:'visible'});};
      const unchanged=async()=>{assert.equal(new URL(page.url()).search,'?base=1');assert.equal(await page.locator('#profile-menu').count(),1);};
      const touch=async locator=>{const r=await locator.boundingBox();await page.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);};
      await open();
      // Eight taps, then a longer burst: every extra touch extends the quiet gap.
      for(let i=0;i<5;i++){await touch(page.locator('#profile-menu a').first());await page.waitForTimeout(200);await unchanged();}
      await touch(page.getByRole('button',{name:'Chiudi versioni personalizzate'}));await unchanged();
      await page.touchscreen.tap(2,2);await unchanged();
      await page.waitForTimeout(720);await touch(page.locator('[data-profile="yana"]'));await page.waitForURL(/per=yana/);
      assert.equal(new URL(page.url()).searchParams.get('per'),'yana');

      // A press that began during the guard cannot activate on a late release.
      await open();const r=await page.locator('[data-profile="alice"]').boundingBox();
      await page.mouse.move(r.x+r.width/2,r.y+r.height/2);await page.mouse.down();await page.waitForTimeout(800);await page.mouse.up();await unchanged();
      await page.waitForTimeout(720);await page.getByRole('button',{name:'Chiudi versioni personalizzate'}).click();
      assert.equal(await page.locator('#profile-menu').count(),0);assert.equal(await page.locator('#profile-menu-style').count(),0);assert.equal(await page.locator('#profile-menu-backdrop').count(),0);

      // Keyboard activation and Escape remain immediate on a freshly opened menu.
      await open();await page.locator('[data-profile="alice"]').focus();await page.keyboard.press('Enter');await page.waitForURL(/per=alice/);
      await open();await page.keyboard.press('Escape');assert.equal(await page.locator('#profile-menu').count(),0);
      assert.deepEqual(errors,[]);await context.close();
      console.log('PASS '+(fallback?'fallback':'native')+': extra rapid touches, quiet-gap extension, close/backdrop guard, long press, deliberate selection, keyboard/Escape, cleanup, no JS errors');
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

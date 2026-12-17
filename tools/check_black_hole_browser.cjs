// Controllo mirato del buco nero realistico (lente + polvere): attivo in tutte le versioni, disattivabile con ?buconero=orig.
// Verifica: presenza/assenza, nucleo nero invariato, assorbimento (crescita + intensita'), qualita' bassa, nessun errore in console.
const path=require('node:path'),assert=require('node:assert/strict');
const {serve,launch}=require('./visual-qa/browser.cjs');
(async()=>{
 const server=await serve(path.resolve(__dirname,'..')),browser=await launch(),errors=[];
 try{
  for(const [name,query,quality,expectLens]of[['standard','',  'high',true],['standard-orig','&buconero=orig','high',false],['alice','&per=alice','high',true],['alice-low','&per=alice','low',true],['alice-orig','&per=alice&buconero=orig','high',false],['forzato','&buconero=new','high',true]]){
   const context=await browser.newContext({viewport:{width:360,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});await context.addInitScript(q=>localStorage.setItem('ng_quality',q),quality);
   const page=await context.newPage();page.on('pageerror',e=>errors.push(name+': '+e.message));page.on('console',m=>{if(m.type()==='error')errors.push(name+': '+m.text());});
   await page.goto(server.base+'?base=1&debug=1&start=cappella'+query,{waitUntil:'networkidle',timeout:180000});await page.waitForFunction(()=>window.__g,null,{timeout:180000});await page.locator('#enter').click({timeout:300000});await page.waitForFunction(()=>__g.chapel?.state==='inside',null,{timeout:180000});
   const r=await page.evaluate(()=>{const g=__g,s=g.chapel.monument.sun;g.hold=true;const out={lens:!!s.lens,dust:!!s.dust,haloVisible:s.halo.visible,discVisible:s.disc.visible,coreColor:s.core.material.color.getHex(),radius0:s.radius};
    if(s.lens){out.steps=s.lens.material.defines.STEPS;out.dustCount=s.dust.points.geometry.attributes.position.count;const b0=s.lens.uniforms.uBright.value,sp0=s.lens.uniforms.uSpeed.value;s.setAbsorption(1);out.brightUp=s.lens.uniforms.uBright.value>b0;out.speedUp=s.lens.uniforms.uSpeed.value>sp0;out.radius1=s.radius;s.setAbsorption(0);out.radiusBack=s.radius;
     for(let i=0;i<5;i++)g.sim(.1,1/60);out.update='ok';}
    return out;});
   assert.equal(r.lens,expectLens,name+': lente');assert.equal(r.dust,expectLens,name+': polvere');assert.equal(r.coreColor,0,name+': nucleo nero');
   if(expectLens){assert.equal(r.haloVisible,false);assert.equal(r.discVisible,false);assert.equal(r.steps,quality==='low'?56:110,name+': passi');assert.equal(r.dustCount,quality==='low'?28:64,name+': particelle');assert.ok(r.brightUp&&r.speedUp,name+': intensita' + ' con assorbimento');assert.ok(r.radius1>r.radius0*2.5,name+': crescita');assert.ok(Math.abs(r.radiusBack-r.radius0)<1e-6,name+': ritorno');}
   else{assert.equal(r.haloVisible,true);assert.equal(r.discVisible,true);}
   console.log('ok',name,JSON.stringify(r));await context.close();
  }
  assert.deepEqual(errors,[],errors.join('\n'));console.log('check_black_hole_browser: tutto ok');
 }finally{await browser.close();server.close?.();}
})().catch(e=>{console.error(e);process.exit(1);});

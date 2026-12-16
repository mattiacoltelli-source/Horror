const {chromium}=require('playwright');
const S=process.argv[2], url=process.argv[3]||'http://localhost:8123/labs/fumo/index.html';
(async()=>{
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});
const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push('PAGEERR '+e.message));p.on('console',m=>{if(m.type()==='error'||(m.type()==='warning'&&!/GL Driver|KHR_parallel/.test(m.text())))errs.push(m.type()+' '+m.text())});
await p.goto(url);
await p.waitForFunction(()=>window.__ready,null,{timeout:60000}).catch(e=>errs.push('NOT READY'));
await p.waitForTimeout(3000);
await p.screenshot({path:S+'/lab1.png'});
console.log(JSON.stringify(await p.evaluate(()=>{const a=__creatureLab.app;return {cap:a.B&&a.B.capabilities,stats:a.statsNow()}})));
console.log('errs',JSON.stringify(errs.slice(0,8)));
await b.close();})();

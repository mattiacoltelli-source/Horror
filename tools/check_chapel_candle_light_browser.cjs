// Pixel evidence of light RECEIVED BY SURFACES at every authored candle group.
// Test-only GPU readback; actual flame/wax/halo meshes and all real lights hidden.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {serve,launch,Session}=require('./visual-qa/browser.cjs');
(async()=>{
 const out='/tmp/horror-candle-light-check';for(const dir of['frames','videos'])fs.mkdirSync(path.join(out,dir),{recursive:true});
 const server=await serve(path.resolve(__dirname,'..')),browser=await launch(),manifest={frames:[],videos:[],errors:[]},s=new Session(browser,server.base,out,manifest,{maxFrames:2,profile:'base',inspectionQuality:'low'});
 try{
  await s.open('cinematic','reparto');await s.page.evaluate(()=>__g.prepareRoom('chapel'));assert.equal(await s.page.evaluate(()=>__g.chapel.enter()),true);await s.advance(1.3);
  const result=await s.page.evaluate(async()=>{
   const g=__g,c=g.chapel.monument.candles,f=c.bounce,r=g.renderer,gl=r.getContext(),w=r.domElement.width,h=r.domElement.height,rows=[];
   const {CHAPEL_CANDLES}=await import('/js/world/chapel-candles.js');
   c.wax.visible=c.flames.visible=c.glows.visible=false;g.chapel.monument.water.meshes.forEach(m=>m.visible=false);g.chapel.group.getObjectByName('cappella-cielo').visible=false;g.lights.override=0;g.lights.lamps.forEach(l=>l.base=0);
   const pose=(x,y,z,pitch=-.55)=>{g.player.pos.set(x,y,z);g.player.yaw=0;g.player.pitch=pitch;g.player.update(0,0);g.chapel.updateView(0,0,g.camera);g.lights.update(0,0,z,x);g.scene.updateMatrixWorld(true);};
   const draw=enabled=>{f.enabled.value=enabled;r.render(g.scene,g.camera);const pixels=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);return pixels;};
   const diff=(on,off,lo=0,hi=Math.floor(h*.55))=>{let changed=0,warm=0,redSum=0;for(let y=lo;y<hi;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,red=on[i]-off[i],green=on[i+1]-off[i+1],blue=on[i+2]-off[i+2];if(Math.abs(red)+Math.abs(green)+Math.abs(blue)>6){changed++;redSum+=red;if(red>blue&&green>=blue)warm++;}}return{changed,warm,meanRedIncrease:changed?redSum/changed:0};};
   for(let index=0;index<CHAPEL_CANDLES.length;index++){
    const[x,z,n,base=0]=CHAPEL_CANDLES[index];pose(x,base+1.62,z+3);const on=draw(1),off=draw(0);rows.push({index,x,z,base,...diff(on,off),drawCalls:r.info.render.calls});
   }
   pose(0,20,-822,0);const high=diff(draw(1),draw(0),Math.floor(h*.65),h);f.enabled.value=1;
   return{groups:rows,upperUnchanged:high.changed,field:{sources:f.count,size:f.size,bytes:f.bytes,textureVersion:f.texture.version},pointLights:g.scene.children.filter(o=>o.isPointLight&&o.visible&&o.intensity>0).length,buffer:[w,h]};
  });
  for(const row of result.groups){assert.ok(row.changed>150,JSON.stringify(row));assert.ok(row.warm>row.changed*.8,JSON.stringify(row));assert.ok(row.meanRedIncrease>3,JSON.stringify(row));}
  assert.equal(result.groups.length,29);assert.equal(result.pointLights,0);assert.equal(result.upperUnchanged,0);assert.deepEqual(manifest.errors,[]);
  const output={result:'PASS',...result,errors:manifest.errors,limitations:['Desktop Chromium SwiftShader; no physical Android FPS.','Only the baked contribution is toggled; flame/wax/halo meshes, real lights, sky and water are hidden to prove surface lighting.']};fs.writeFileSync('/tmp/horror-candle-light-check.json',JSON.stringify(output,null,2));console.log(JSON.stringify(output));
 }finally{await s.close();await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

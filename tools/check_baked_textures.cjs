const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
(async()=>{
 const source=fs.readFileSync(path.join(__dirname,'../js/world/baked-texture.js'),'utf8'),{bakedData,fillBakedTexture}=new Function(source.replaceAll('export ','')+';return {bakedData,fillBakedTexture};')(),nativeFetch=global.fetch,nativeDecoder=global.DecompressionStream;
 const raw=Uint8Array.from([1,2,3,0,9,10,11,255]),requests=[];
 try{
  global.fetch=async url=>{requests.push(url);return url==='missing'?new Response('',{status:404}):new Response(url==='corrupt'?new Uint8Array([0,1,2]):zlib.gzipSync(raw));};
  const entry={url:'valid',w:2,h:1},first=bakedData(entry);assert.equal(first,bakedData(entry),'concurrent loads share decoded immutable data');assert.deepEqual(await first,raw);assert.equal(requests.length,1);
  const texture={isRenderTargetTexture:true,flipY:true};assert.equal(await fillBakedTexture(texture,entry),true);assert.equal(texture.isDataTexture,true);assert.equal(texture.isRenderTargetTexture,false);assert.equal(texture.flipY,false);assert.deepEqual(texture.image.data,raw);assert.equal(requests.length,1);
  for(const entry of[{url:'missing',w:2,h:1},{url:'corrupt',w:2,h:1},{url:'wrong-size',w:3,h:1}]){const original={isRenderTargetTexture:true,image:{width:entry.w,height:entry.h}};assert.equal(await fillBakedTexture(original,entry),false);assert.equal(original.isRenderTargetTexture,true,'failed cache retains original procedural render target');assert.equal(original.needsUpdate,undefined);}
  global.DecompressionStream=undefined;const before=requests.length;assert.equal(await bakedData({url:'old-browser',w:2,h:1}),null);assert.equal(requests.length,before,'unsupported browsers do not fetch cached maps');
 }finally{global.fetch=nativeFetch;global.DecompressionStream=nativeDecoder;}
 console.log('Baked textures PASS: exact transparent RGB/alpha, native decoding, shared loads, missing/corrupt/size failures and old-browser fallback.');
})().catch(e=>{console.error(e.message);process.exitCode=1;});

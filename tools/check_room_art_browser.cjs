// Actual shipped GLBs and renderer, mobile portrait. No diagnostic game hooks
// or test meshes are shipped; the existing Visual Director stages the views.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {serve,launch,Session}=require('./visual-qa/browser.cjs');
(async()=>{
  const root=path.resolve(__dirname,'..'),out=path.resolve(process.env.ROOM_ART_EVIDENCE||'/tmp/horror-room-art');
  fs.mkdirSync(path.join(out,'frames'),{recursive:true});fs.mkdirSync(path.join(out,'videos'),{recursive:true});
  const server=await serve(root),browser=await launch(),manifest={frames:[],videos:[],errors:[]};
  const s=new Session(browser,server.base,out,manifest,{profile:'mati',maxFrames:20});
  try{
    await s.open('art','magazzino');
    await s.page.waitForFunction(()=>['ascia-carrello','pistola-carrello','munizioni-carrello'].every(n=>__g.wh.group.getObjectByName(n)));
    const support=await s.page.evaluate(async()=>{
      const {visiblePropBounds}=await import('/js/world/cart-display.js'),g=__g,T=g.THREE;
      g.wh.group.updateMatrixWorld(true);let cart;g.wh.group.traverse(o=>{if(o.isMesh&&o.name==='tool_cart')cart=o;});
      if(!cart)throw Error('cart mesh missing');
      return ['ascia-carrello','pistola-carrello','munizioni-carrello'].map(name=>{
        const o=g.wh.group.getObjectByName(name),b=visiblePropBounds(o),c=b.getCenter(new T.Vector3()),size=b.getSize(new T.Vector3());
        const ray=new T.Raycaster(new T.Vector3(c.x,2,c.z),new T.Vector3(0,-1,0));
        const deck=ray.intersectObject(cart,true).find(h=>h.point.y>.85&&h.point.y<.94);
        const cornerGaps=[];
        for(const x of [b.min.x,b.max.x])for(const z of [b.min.z,b.max.z]){
          ray.ray.origin.set(x,2,z);const hit=ray.intersectObject(cart,true).find(h=>h.point.y>.85&&h.point.y<.94);
          cornerGaps.push(hit?b.min.y-hit.point.y:null);
        }
        return{name,size:size.toArray(),bottom:b.min.y,deck:deck?.point.y,gap:deck?b.min.y-deck.point.y:null,cornerGaps};
      });
    });
    for(const prop of support){assert.notEqual(prop.gap,null,prop.name+' has a supporting deck');assert.ok(prop.gap>=-.001&&prop.gap<.003,prop.name+' rests on wood');}
    for(const prop of support)for(const gap of prop.cornerGaps){assert.notEqual(gap,null,prop.name+' footprint stays inside the wooden deck');assert.ok(gap>=-.001&&gap<.003);}
    assert.ok(support[0].size[1]<.06,'axe lies flat');assert.ok(support[1].size[1]<.05,'pistol lies flat');
    assert.ok(Math.max(...support[1].size)<.4,'pistol is no longer 59 cm long');
    for(const [id,pos,yaw,pitch] of [
      ['cart-front',[0,1.62,-425.75],0,-.65],
      ['cart-right',[.85,1.62,-426.1],1.2,-.55],
      ['cart-left',[-.85,1.62,-426.2],-1.15,-.55]
    ]){await s.pose(pos,yaw,pitch);await s.shot(id,'cart','Carrello: '+id);}
    const lamps=async(room,name)=>s.page.evaluate(({room,name})=>{
      const group=({warehouse:__g.wh,morgue:__g.morgue,tower:__g.tower})[room].group,rows=[];
      group.traverse(mesh=>{if(!mesh.isMesh)return;for(const m of [].concat(mesh.material))if(m.name==='hanging_industrial_lamp_glass')rows.push({transparent:m.transparent,opacity:m.opacity,transmission:m.transmission,depthWrite:m.depthWrite,triangles:mesh.geometry.index.count/3});});
      return rows;
    },{room,name});
    const lampChecks={warehouse:await lamps('warehouse')};
    await s.goto('tower');lampChecks.tower=await lamps('tower');
    await s.goto('morgue');lampChecks.morgue=await lamps('morgue');
    for(const [room,rows]of Object.entries(lampChecks)){assert.ok(rows.length,room+' fixtures loaded');for(const m of rows){assert.equal(m.transparent,false);assert.equal(m.opacity,1);assert.equal(m.transmission,0);assert.ok(m.depthWrite);assert.equal(m.triangles,398);}}
    await s.page.setViewportSize({width:360,height:804});await s.pose([1.35,1.62,-507.6],1.2,.15);await s.shot('lamp-mobile-360','lamp','Lampada opaca a 360 px');
    // Both existing choices must remain selectable after the display-only pose change.
    await s.goto('warehouse');
    for(const weapon of ['axe','pistol']){
      await s.page.evaluate(weapon=>{__g.wh.enter();__g.player.pos.set(0,1.62,-425);__g.wh.take(weapon);},weapon);
      assert.equal(await s.page.evaluate(()=>__g.flags.weapon),weapon);
    }
    assert.deepEqual(manifest.errors,[]);
    const result={result:'PASS',support,lampChecks,weaponChoices:['axe','pistol'],mobileWidth:360,errors:manifest.errors,performance:'Desktop software WebGL; no Android FPS measured'};
    fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
  }finally{await s.close();await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

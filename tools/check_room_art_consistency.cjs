// node --experimental-vm-modules tools/check_room_art_consistency.cjs
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
(async () => {
  const THREE = await import(pathToFileURL(path.join(root, 'vendor/three/three.module.min.js')));
  const noop = () => {}, gradient = { addColorStop: noop };
  const ctx = new Proxy({}, { get: (_, k) => k.startsWith('create') ? () => gradient : noop, set: () => true });
  const context = vm.createContext({ console, document: { createElement: () => ({ getContext: () => ctx }) } });
  const three = new vm.SyntheticModule(Object.keys(THREE), function () { for (const [k,v] of Object.entries(THREE)) this.setExport(k,v); }, { context });
  const cache = new Map();
  async function load(file) {
    if (cache.has(file)) return cache.get(file);
    const mod = new vm.SourceTextModule(fs.readFileSync(file, 'utf8'), { context }); cache.set(file, mod);
    await mod.link(name => name === 'three' ? three : load(path.resolve(path.dirname(file), name))); return mod;
  }
  const rooms = await load(path.join(root, 'js/world/rooms.js')); await rooms.evaluate();
  const mats = Object.fromEntries(['brick','stone','floorA'].map(k => [k, new THREE.MeshBasicMaterial()]));
  const room = rooms.namespace.buildRoom(mats, { z0: 0, w: 8, l: 20, h: 4.4, seed: 23, sideDoor: { side: 1, z: -11, w: 1.2, h: 2.3, panel: 'secret' } });
  const corners = new Map(); let shared = 0;
  for (const group of [room.group, room.sidePanels.secret]) for (const mesh of group.children) {
    const a = mesh.geometry.attributes;
    for (let i=0; i<a.position.count; i++) {
      const key = [...Array.from(a.position.array.slice(i*3,i*3+3)), ...a.normal.array.slice(i*3,i*3+3)].map(v=>v.toFixed(5)).join(',');
      const value = [...a.uv.array.slice(i*2,i*2+2), ...a.color.array.slice(i*3,i*3+3)];
      if (corners.has(key)) { assert.deepEqual(value, corners.get(key), 'adjacent panels share UV and colour, including the hidden door'); shared++; }
      corners.set(key, value);
    }
  }
  assert.ok(shared > 80);
  // A T junction at the hidden door has no middle vertex in the adjacent full
  // height quad. Its interpolated colour must still match the panel's edge.
  const edge=[];
  for(const group of [room.group,room.sidePanels.secret])for(const mesh of group.children){
    const a=mesh.geometry.attributes;
    for(let i=0;i<a.position.count;i++)if(Math.abs(a.position.getX(i)-4)<1e-5&&Math.abs(a.position.getZ(i)+10.4)<1e-5&&a.normal.getX(i)===-1)edge.push({y:a.position.getY(i),color:a.color.getX(i)});
  }
  const bottom=edge.find(v=>Math.abs(v.y)<1e-5),top=edge.find(v=>Math.abs(v.y-4.4)<1e-5),middle=edge.find(v=>Math.abs(v.y-2.3)<1e-5);
  assert.ok(bottom&&middle&&top);assert.ok(Math.abs(middle.color-(bottom.color+(top.color-bottom.color)*2.3/4.4))<1e-6,'hidden panel has no interpolated brightness seam');
  assert.deepEqual(Array.from(room.bounds), [-3.5,3.5,-19.4,-.4]);

  const lamp = await load(path.join(root, 'js/world/lamp-diffuser.js')); await lamp.evaluate();
  const glass = new THREE.MeshPhysicalMaterial({ transmission: .9, transparent: true, opacity: .4, roughness: .1, emissive: 0x443322, emissiveMap: new THREE.Texture() });
  glass.name = 'hanging_industrial_lamp_glass';
  const metal = new THREE.MeshStandardMaterial(), fixture = new THREE.Group(), geometry = new THREE.BoxGeometry();
  fixture.add(new THREE.Mesh(geometry, glass), new THREE.Mesh(geometry, [metal, glass]));
  lamp.namespace.sealLampDiffuser(fixture);
  const sealed = fixture.children[0].material;
  assert.equal(fixture.children[1].material[1], sealed); assert.equal(fixture.children[1].material[0], metal);
  assert.equal(sealed.transmission,0); assert.equal(sealed.transparent,false); assert.equal(sealed.opacity,1);
  assert.ok(sealed.depthWrite && sealed.depthTest); assert.equal(sealed.roughness,.65);
  assert.equal(sealed.emissiveMap,glass.emissiveMap); assert.deepEqual(sealed.emissive,glass.emissive);
  assert.equal(glass.opacity,.4); assert.equal(fixture.children[0].geometry,geometry);

  const cart = await load(path.join(root, 'js/world/cart-display.js')); await cart.evaluate();
  const prop = new THREE.Group(), gun = new THREE.Mesh(new THREE.BoxGeometry(.30,.20,.03), metal), alternate = new THREE.Group();
  alternate.visible = false; alternate.add(new THREE.Mesh(new THREE.BoxGeometry(10,10,10),metal)); prop.add(gun,alternate);
  const gunGeometry = gun.geometry;
  cart.namespace.placeCartDisplay(prop, { length:.3, x:.1, z:-426.44, pitch:-Math.PI/2, yaw:.45 });
  const bounds = cart.namespace.visiblePropBounds(prop), size = bounds.getSize(new THREE.Vector3());
  assert.ok(Math.abs(bounds.min.y - (cart.namespace.CART_DECK_Y+.001)) < 1e-6);
  assert.ok(Math.abs(size.y-.03)<1e-6, 'the gun lies flat rather than tilting with its heading');
  assert.ok(Math.abs(bounds.getCenter(new THREE.Vector3()).x-.1)<1e-6);
  assert.equal(gun.geometry,gunGeometry, 'placement preserves mesh');

  const atmos = await load(path.join(root, 'js/world/atmos.js')); await atmos.evaluate();
  const options = { xl:-7,xr:7,z0:-300,z1:-318,h:8.5,seed:31,stains:10,puddles:5 };
  const old = new THREE.Group(), next = new THREE.Group();
  atmos.namespace.addAtmosphere(old,options);
  atmos.namespace.addAtmosphere(next,{...options,stainSources:{2:{z:-308,top:5.45,height:3.8},3:{z:-304.5,top:3.05,height:2.6}}});
  assert.equal(old.children.length,next.children.length);
  for(let i=0;i<old.children.length;i++) if(i!==2 && i!==3) {
    assert.deepEqual(old.children[i].position,next.children[i].position,'unrelated stains/puddles keep their deterministic placement');
    assert.equal(old.children[i].geometry.attributes.position.count,next.children[i].geometry.attributes.position.count);
  }
  assert.equal(next.children.filter(o=>o.name==='umidita-impianto').length,2);
  assert.ok(next.children[3].position.y<2);
  console.log('Room art consistency PASS: continuous walls/secret panel, unchanged bounds, shared opaque diffuser, flat supported display props, same atmosphere budget and deterministic unrelated decor.');
})().catch(error => { console.error(error); process.exitCode = 1; });

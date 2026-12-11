// node --experimental-vm-modules tools/check_selected_visual_polish.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');

(async () => {
  const THREE = await import(pathToFileURL(path.join(root, 'vendor/three/three.module.min.js')));
  const source = fs.readFileSync(path.join(root, 'js/world/weapon-metal.js'), 'utf8');
  const finish = new Function(source.replace('export ', '') + ';return finishWeaponMetal;')();
  const map = new THREE.Texture(), packed = new THREE.Texture(), normal = new THREE.Texture();
  const original = new THREE.MeshStandardMaterial({ map, metalnessMap: packed, roughnessMap: packed, normalMap: normal });
  const group = new THREE.Group(), mesh = new THREE.Mesh(new THREE.BoxGeometry(), original);
  const second = mesh.clone(), hidden = mesh.clone(); hidden.visible = false;
  group.add(mesh, second, hidden);
  finish(group);
  assert.notEqual(mesh.material, original);
  assert.equal(mesh.material, second.material, 'one clone per authored material');
  assert.equal(hidden.material, original, 'hidden alternate meshes are untouched');
  for (const key of ['map', 'metalnessMap', 'roughnessMap', 'normalMap']) assert.equal(mesh.material[key], original[key], key + ' preserved');
  assert.deepEqual(mesh.material.color, original.color, 'base colour and handle texture remain authored');
  assert.equal(original.onBeforeCompile, THREE.Material.prototype.onBeforeCompile, 'other instances are untouched');
  const shader = { fragmentShader: '#include <metalnessmap_fragment>' };
  mesh.material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /metalnessFactor/);
  assert.doesNotMatch(shader.fragmentShader, /texture2D|sampler/, 'the tint reuses the already computed metal mask');

  let pixels;
  const canvas = { width: 0, height: 0, getContext: () => ({ createImageData: (w,h) => ({ data: new Uint8ClampedArray(w*h*4) }), putImageData: d => { pixels = d.data; } }) };
  const context = vm.createContext({ document: { createElement: () => canvas }, console });
  const three = new vm.SyntheticModule(Object.keys(THREE), function () { for (const [k,v] of Object.entries(THREE)) this.setExport(k,v); }, { context });
  const blood = new vm.SyntheticModule(['writingDecals'], function () { this.setExport('writingDecals', () => [new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial())]); }, { context });
  const module = new vm.SourceTextModule(fs.readFileSync(path.join(root, 'js/world/painted-mural.js'), 'utf8'), { context });
  await module.link(name => name === 'three' ? three : blood); await module.evaluate();
  const tunnel = module.namespace.addInfernalMural(new THREE.Group());
  const mural = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial());
  module.namespace.weatherMuralEdges(mural);
  assert.equal(mural.material.alphaMap,tunnel.material.alphaMap,'all painted plaster shares one atlas');
  const alpha=(x,y)=>pixels[(y*256+x)*4+1];
  for(let tile=0;tile<4;tile++){
    const ox=tile%2*128,oy=Math.floor(tile/2)*128;
    assert.equal(alpha(ox,oy+64),0);assert.equal(alpha(ox+127,oy+64),0);
    assert.equal(alpha(ox+64,oy+64),255,'central artwork stays opaque');
    assert.ok(new Set(Array.from({length:128},(_,y)=>alpha(ox+8,oy+y))).size>10,'asymmetric plaster losses');
  }
  assert.equal(mural.material.alphaMap.channel,1,'artwork UVs remain independent of mask atlas');
  const geo=mural.geometry,maskUv=geo.attributes.uv1;
  assert.equal(maskUv.count,geo.attributes.uv.count);
  assert.ok(geo.attributes.position.count<=289,'bounded static plaster detail');
  for(let i=0;i<maskUv.count;i++){
    assert.ok(Number.isFinite(maskUv.getX(i))&&Number.isFinite(maskUv.getY(i)));
    assert.ok(Math.abs(geo.attributes.position.getZ(i))<=.0031,'surface stays within existing wall offset');
  }
  const shaderM={fragmentShader:'#include <alphamap_fragment>\n#include <emissivemap_fragment>'};
  mural.material.onBeforeCompile(shaderM);
  assert.equal((shaderM.fragmentShader.match(/texture2D/g)||[]).length,1,'pigment wear reuses alpha sample');
  const geometry=mural.geometry;module.namespace.weatherMuralEdges(mural);assert.equal(mural.geometry,geometry,'idempotent preparation');
  console.log('Selected visual polish PASS: preserved metal maps and handles; shared plaster atlas, independent art UVs, detailed centres, bounded static geometry and one existing alpha lookup.');
})().catch(error => { console.error(error); process.exitCode = 1; });

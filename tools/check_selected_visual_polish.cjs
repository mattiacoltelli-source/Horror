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
  assert.equal(mural.material.alphaMap, tunnel.material.alphaMap, 'tower reuses the existing 128px edge mask');
  const alpha = (x,y) => pixels[(y*128+x)*4];
  assert.equal(alpha(0,64),0); assert.equal(alpha(64,64),255);
  assert.ok(new Set(Array.from({ length: 128 },(_,y) => alpha(8,y))).size > 10, 'the border is chipped rather than a uniform rectangle');
  assert.equal(mural.geometry.attributes.position.count,4, 'weathering adds no geometry');
  console.log('Selected visual polish PASS: masked metal tint preserves handles/maps and shared instances; one existing mural mask, detailed centre and no extra geometry.');
})().catch(error => { console.error(error); process.exitCode = 1; });

// Bounded normalization of readiness/preparation edits, for historical guards.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),base='3f69536',cache=new Map();
const old=file=>{if(!cache.has(file))cache.set(file,cp.execFileSync('git',['show',base+':'+file],{cwd:root,encoding:'utf8'}));return cache.get(file);};
const section=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
// Main's original environment declaration has no readiness variable.
function main(s){
 const o=old('js/main.js');s=s.replace('setAnisotropy, materialsReady','setAnisotropy').replace('decorTunnel, decorReady','decorTunnel').replace('hall.prepare(renderer, camera, [dust.pts])','hall.prepare(renderer, camera)');
 s=s.replace(/const environmentReady = [\s\S]*?(?=const lights =)/,section(o,"new THREE.TextureLoader().load('assets/tex/bath_bg.jpg'",'const lights ='));
 s=s.replace('const initialResources = [];\n','');
 s=s.replace(/function place\([\s\S]*?(?=\/\/ lampade a gabbia)/,section(o,'function place(','// lampade a gabbia'));
 s=s.replace('  // Finish existing startup resources before taking shader/light snapshots.\n','').replace(/  await Promise.all\(\[environmentReady[^\n]*\n/,'');return s;
}
exports.main=main;exports.base=base;exports.old=old;
exports.normalize=(file,s)=>{
 if(file==='js/main.js')return main(s);
 const o=old(file);
 if(file==='js/render/scene.js')return s.slice(0,s.indexOf('// Keep driver work bounded'))+o.slice(o.indexOf('export function createScenePreparation'));
 if(file==='js/world/materials.js')return s.replace('const pendingImages = [];\nexport const materialsReady = () => Promise.all(pendingImages);\n','').replace(/  let done;\n[\s\S]*?  const t = loader.load\(url, done, undefined, done\);/,'  const t = loader.load(url);');
 if(file==='js/world/decor.js'){
  const a=s.indexOf('const pendingDecor'),b=s.indexOf('const manhole',a);return s.slice(0,a)+section(o,'const add =','const manhole')+s.slice(b);
 }
 if(file==='js/events/hall.js'){
  s=s.replace('decorHall, decorReady','decorHall').replace("import { createScenePreparation } from '../render/scene.js';\n",'');
  const a=s.indexOf('  const resources = [];'),b=s.indexOf('\n  // la sala:',a);s=s.slice(0,a)+section(o,'  H.prepare =','\n  // la sala:')+s.slice(b);
  s=s.replace('resources.push(Promise.all(TYPES.map','Promise.all(TYPES.map').replace(/(    H.geos =[^\n]*\n)  \}\)\);/,'$1  });');
  s=s.replace("resources.push(new Promise(resolve => new GLTFLoader().load('assets/models/slamp1.glb', (g) => { lampAnchors.forEach", "new GLTFLoader().load('assets/models/slamp1.glb', (g) => lampAnchors.forEach").replace('  }); resolve(); }, undefined, () => resolve())));','  }));');return s;
 }
 if(file==='js/events/door.js')return s.replace('E.ready = new Promise(resolve => new GLTFLoader().load','new GLTFLoader().load').replace('    resolve();\n  }, undefined, (e) => { console.warn(\'door.glb\', e); resolve(); }));',"  }, undefined, (e) => console.warn('door.glb', e));");
 if(file==='js/events/ward.js'){
  const a=s.indexOf('  let warming = null;'),b=s.indexOf('  R.onPreview =',a);s=s.slice(0,a)+section(o,'  R.warm =','  R.onPreview =')+s.slice(b);
  s=s.replace(/    \/\/ Bake geometry early;[^\n]*\n    \/\/ actual preview\/room lights[^\n]*\n/,'');
  s=s.replace(/    R.bend = createBend\([^\n]*\n/,section(o,'    R.bend = createBend','    if (R.loaded)'));return s;
 }
 if(file==='js/events/space.js'){
  s=s.replace('createGiantEye, preloadEyeTextures','createGiantEye').replace("import { SPACE_BAKES } from '../world/space-bakes.js';\n",'').replace("import { fillBakedTexture } from '../world/baked-texture.js';\n",'');
  const a=s.indexOf('    const cached = SPACE_BAKES['),b=s.indexOf('\n  };',a);s=s.slice(0,a)+"    jobs.push({ rt, mat, w, h, strips, done: 0 }); return rt.texture;"+s.slice(b);
  s=s.replace(/  S.ready =[^\n]*\n/,'').replace('    await S.ready;\n','').replace('    await S.eye.ready;\n','').replace('    S.compiled = S.prepared = true;','    if (renderer.compileAsync) await renderer.compileAsync(scene, sc);\n    else renderer.compile(scene, sc);\n    S.compiled = S.prepared = true;');return s;
 }
 if(file==='js/world/giant-eye.js'){
  s=s.replace("import { EYE_BAKES } from './eye-bakes.js';\nimport { bakedData, fillBakedTexture } from './baked-texture.js';\n\nexport const preloadEyeTextures = () => Promise.all(EYE_BAKES.map(bakedData));\n",'');
  const a=s.indexOf('function eyeTextures('),b=s.indexOf('  const rnd =',a);s=s.slice(0,a)+section(o,'function eyeTextures(','  const rnd =')+s.slice(b);
  s=s.replace(/  E.ready = Promise.all\(\[M.ready,[^\n]*\n/,section(o,'  new THREE.TextureLoader().load(irisUrl','  E.dispose ='));return s;
 }
 return s;
};

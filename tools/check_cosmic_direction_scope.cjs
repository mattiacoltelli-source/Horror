const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict'),normalize=require('./direction_baseline.cjs'),preparation=require('./android_preparation_baseline.cjs');
const root=path.resolve(__dirname,'..'),base='5ff2c22',git=(...args)=>cp.execFileSync('git',args,{cwd:root,encoding:'utf8'}),read=f=>fs.readFileSync(path.join(root,f),'utf8');
for(const [file,fn]of[['js/main.js',normalize.main],['js/events/cellar.js',normalize.cellar],['js/events/side-fold.js',normalize.side]])assert.equal(fn(file==='js/main.js'?preparation.main(read(file)):read(file)),git('show',base+':'+file),'only explicit gaze/voice hooks: '+file);
const changed=git('diff','--name-only',base,'--','assets/','vendor/','icons/','css/','index.html','manifest.webmanifest','js/world/','js/player/','js/render/','js/pwa.js','js/story.js','js/events/combat.js','js/events/tower.js','js/events/scare.js','js/events/sorella.js','js/events/glass.js','js/events/drain-presence.js').trim().split('\n').filter(Boolean);
const cached=f=>/^assets\/tex\/(eye|space)-baked\/\d+\.rgba\.gz$/.test(f)||['js/world/baked-texture.js','js/world/eye-bakes.js','js/world/space-bakes.js'].includes(f);
for(const file of changed){
 if(cached(file))continue;
 const source=file==='index.html'?read(file).replace(/<!-- archivio profili:[\s\S]*?<!-- fine archivio profili -->\n\n/,''):preparation.normalize(file,read(file));
 assert.equal(source,git('show',base+':'+file),'Only approved readiness/cache edits; original visual/gameplay code preserved: '+file);
}
for(const file of['js/gaze-director.js','js/narrative-dialogue.js']){
 const s=read(file);assert.ok(!/new THREE\.(?:Mesh|.*Geometry|.*Texture)|fetch\(|\.setPixelRatio\(|camera\.(?:rotation|quaternion|fov)\s*=|\.lookAt\(|setTimeout\(/.test(s),'no new visuals, loading, camera control, quality change or wall-clock event timers');
}
console.log('Cosmic direction scope PASS: bounded hooks; existing art/shaders, lights, controls, quality, UI, transitions and endings preserved; approved preparation/cache changes only.');

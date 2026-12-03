const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict'),normalize=require('./direction_baseline.cjs');
const root=path.resolve(__dirname,'..'),base='5ff2c22',git=(...args)=>cp.execFileSync('git',args,{cwd:root,encoding:'utf8'}),read=f=>fs.readFileSync(path.join(root,f),'utf8');
for(const [file,fn]of[['js/main.js',normalize.main],['js/events/cellar.js',normalize.cellar],['js/events/side-fold.js',normalize.side]])assert.equal(fn(read(file)),git('show',base+':'+file),'only explicit gaze/voice hooks: '+file);
assert.equal(git('diff',base,'--','assets/','vendor/','icons/','css/','index.html','manifest.webmanifest','js/world/','js/player/','js/render/','js/pwa.js','js/story.js','js/events/combat.js','js/events/tower.js','js/events/scare.js','js/events/sorella.js','js/events/glass.js','js/events/drain-presence.js'),'','no art, light, animation, movement, UI, quality, story transitions, ending mechanics or peripheral apparition changes');
for(const file of['js/gaze-director.js','js/narrative-dialogue.js']){
 const s=read(file);assert.ok(!/new THREE\.(?:Mesh|.*Geometry|.*Texture)|fetch\(|\.setPixelRatio\(|camera\.(?:rotation|quaternion|fov)\s*=|\.lookAt\(|setTimeout\(/.test(s),'no new visuals, loading, camera control, quality change or wall-clock event timers');
}
console.log('Cosmic direction scope PASS: bounded hooks; all assets, visuals, lights, controls, quality, UI, transitions and ending mechanics byte-identical to production.');

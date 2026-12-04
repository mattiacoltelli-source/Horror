#!/usr/bin/env node
// Integration acceptance criteria for a completed combined review.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),catalog=require('./catalog.cjs');
const out=path.resolve(process.argv[2]||''),m=JSON.parse(fs.readFileSync(path.join(out,'manifest.json'),'utf8'));
assert.equal(m.schemaVersion,1);assert.ok(m.frames.length>0&&m.frames.length<=800);assert.equal(new Set(m.frames.map(f=>f.id)).size,m.frames.length);
for(const f of m.frames){assert.ok(f.position.length===3&&f.position.every(Number.isFinite),f.id);assert.ok(f.camera.quaternion.every(Number.isFinite),f.id);assert.ok(fs.statSync(path.join(out,f.file)).size>500,f.id);}
for(const r of catalog.rooms)assert.ok(m.frames.some(f=>f.environment===r.id),'missing room '+r.id);
for(const e of catalog.effects)assert.ok(m.frames.some(f=>f.event===e.id),'missing effect '+e.id);
const phases=(id,key=id)=>new Set(m.frames.filter(f=>f.event===id).map(f=>f.effects[key]));
for(const [id,required] of Object.entries({glass:['walk0','contact','slam','done'],smoke:['rising','formed','dissolving','gone'],bend:['run','done'],melt:['flow','done'],bridge:['opening','open','restoring','done'],sister:['show','fade','gap','dash','done'],blade:['come','wait','charge','bolt','wave','after','done']}))for(const phase of required)assert.ok(phases(id).has(phase),id+' missing actual phase '+phase);
for(const step of [1,2,3,4])assert.ok(phases('mirror-identity','mirror').has(step),'mirror identity missing return '+step);assert.ok(phases('tv').has('on')&&phases('tv').has('done'),'TV activation missing');const bust=m.frames.filter(f=>f.event==='bust');assert.equal(bust.length,2);assert.ok(bust[0].objectPose.slice(0,3).some((v,i)=>Math.abs(v-bust[1].objectPose[i])>.01),'bust did not turn naturally');assert.ok(phases('space').has(true));assert.ok(phases('agnese','combat').has(true));
assert.equal(m.gameplay?.complete,true,'native gameplay must reach the ending');assert.equal(m.gameplay.teleports,0);assert.equal(m.gameplay.simulationOverrides,0);
for(const room of ['tunnel','cellar','ward','morgue','warehouse','tower'])assert.ok(m.frames.some(f=>f.mode==='gameplay'&&f.room===room),'native route misses '+room);
for(const v of m.videos){const data=JSON.parse(cp.execFileSync('ffprobe',['-v','error','-show_entries','format=duration:stream=width,height','-of','json',path.join(out,v.file)],{encoding:'utf8'}));assert.ok(Number(data.format.duration)>0,v.file);assert.ok(data.streams.some(s=>s.width>0&&s.height>s.width),v.file+' must contain portrait footage');}
console.log(`PASS acquisition: ${m.frames.length} frames; ${catalog.rooms.length} spaces; ${catalog.effects.length} effects; native ending; valid portrait videos and actual phase coverage`);

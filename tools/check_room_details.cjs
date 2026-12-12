// Relocation must preserve every authored decal/rat in every room and profile.
// Compare against the shipped eager implementation rather than regenerating
// expectations from the new lazy implementation.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),before=cp.execFileSync('git',['show','2174373:js/main.js'],{cwd:root,encoding:'utf8'}),source=fs.readFileSync(path.join(root,'js/world/room-details.js'),'utf8').replace(/^import .*;$/gm,'').replace('export function','function');
const block=before.slice(before.indexOf('  // topi: vicino'),before.indexOf('  doorEvent ??= createDoorEvent'));
const cases=[null,...['laya','elisa','yana','matilde','steve'].map(name=>({name,key:name}))];
for(const P of cases){
 const make=()=>{const writes=[],ratList=[],walls=[],mural=[],groups=Object.fromEntries(['tunnel','hall','cellar','morgue','warehouse','tower'].map(id=>[id,{id}]));return{writes,ratList,walls,mural,groups,writingDecals:(g,list)=>list.map(d=>{const mesh={d:{...d},group:g.id};writes.push(mesh);return mesh;}),rats:{add:(g,d)=>ratList.push({group:g.id,d})}};};
 const old=make(),next=make(),PKEY=P?.key||'',WALL_TEXT={t1:'NON GUARDARE',t3:'CHI È',c2:'NON SEI SOLO',w4:'NON ERA\nUN GUASTO',o:'SORELLA',h:'ASCOLTA',m:'DA DENTRO'},bloodText=t=>({aspect:t.length*.2+1});
 const args=['P','PKEY','WALL_TEXT','bloodText','writingDecals','rats','scene','cellar','morgue','wh','tower','hall','mats','window','notes','createNotes','gl','Z_END','RIBS','addInfernalMural','weatherMuralEdges','createMorgueWall','camera','player','audio','story','say','instab','flags'];
 const mark=m=>{m.edge=true;},mural=target=>g=>target.mural.push(g.id),wall=target=>(g,_,opt)=>target.walls.push({group:g.id,opt});
 new Function(...args,"const combat={},$=()=>({});\n"+block)(P,PKEY,WALL_TEXT,bloodText,old.writingDecals,old.rats,old.groups.tunnel,...['cellar','morgue','warehouse','tower','hall'].map(id=>({group:old.groups[id]})),{},{},null,()=>({}),{load(){}},-50,[-1,-5,-10,-20,-30,-40],mural(old),mark,wall(old),{},{},{},{},()=>{},{},{});
 const decorate=new Function('P','PKEY','WALL_TEXT','bloodText','writingDecals','GLTFLoader','Z_END','RIBS','addInfernalMural','weatherMuralEdges','createMorgueWall',source+';return decorateRoom;')(P,PKEY,WALL_TEXT,bloodText,next.writingDecals,class{load(){}},-50,[-1,-5,-10,-20,-30,-40],mural(next),mark,wall(next));
 for(const id of Object.keys(next.groups))decorate(id,next.groups[id],{mats:{},rats:next.rats,room:{}});
 const normalize=value=>JSON.parse(JSON.stringify(value,(_,v)=>typeof v==='number'?Math.round(v*1e8)/1e8:v));
 const sorted=list=>normalize(list).map(v=>JSON.stringify(v)).sort();
 assert.deepEqual(sorted(next.writes),sorted(old.writes),PKEY+' paintings and narrative decals');assert.deepEqual(sorted(next.ratList),sorted(old.ratList));assert.deepEqual(next.mural,old.mural);assert.deepEqual(next.walls,old.walls);
}
console.log('Room details PASS: authored paintings, weathering, glyph sizing, personalized clues, morgue wall and rats match shipped composition in six profiles.');

// Names/gender/legacy Ukrainian passages must match every preset and custom link.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const root=path.resolve(__dirname,'..'),queries=['base=1',...['elisa','yana','alice','rebecca','laya','steve','tommy','gabriele','matilde','mati'].map(p=>'per='+p),'per=Marco&g=m','per=Giulia&g=f'],results=[];
 for(const query of queries){const c=vm.createContext({URLSearchParams,location:{search:'?'+query}}),cache=new Map();async function load(file){if(cache.has(file))return cache.get(file);const m=new vm.SourceTextModule(fs.readFileSync(file,'utf8'),{context:c,identifier:file});cache.set(file,m);await m.link(s=>load(path.resolve(path.dirname(file),s)));return m;}const m=await load(path.join(root,'js/narrative-copy.js'));await m.evaluate();const p=cache.get(path.join(root,'js/personal.js')).namespace.P,w=m.namespace.WALL_TEXT,n=p?.name.toUpperCase();
  assert.equal(w.o,n?n+',\nQUI TI HANNO '+(p.f===false?'LEGATO':'LEGATA'):'QUI TI HANNO\nLEGATO');
  assert.equal(w.t3,n?'NON È LA TUA\nFACCIA, '+n:'NON È LA TUA\nFACCIA');
  assert.equal(w.h,query==='per=yana'?'ТЕБЕ\nЧЕКАЛИ,\nЯНО':n?'TI STAVANO\nASPETTANDO,\n'+n:'TI STAVANO\nASPETTANDO');assert.match(m.namespace.ROOM_LINES.warehouse.join(' '),/secondo incendio.*chiuso da dentro/);results.push({query,morgue:w.o,hall:w.h});
 }console.log(JSON.stringify({result:'PASS',profiles:results}));
})().catch(e=>{console.error(e);process.exitCode=1;});

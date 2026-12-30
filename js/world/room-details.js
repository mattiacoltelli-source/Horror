// Authored props, paintings and clues are attached when their room is created.
// This keeps the same composition and personalized copy without eagerly loading
// the artwork of every later chapter from main.js.
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/three/loaders/GLTFLoader.js';
import { P, PKEY } from '../personal.js';
import { WALL_TEXT } from '../narrative-copy.js';
import { writingDecals } from './blood.js';
import { bloodText } from './bloodfont.js';
import { DISTRICT } from './district-door.js';
import { addInfernalMural, addPacmanMural, addWorldsMural, weatherMuralEdges } from './painted-mural.js';
import { createMorgueWall } from './morgue-wall.js';
import { RIBS, Z_END } from './tunnel.js';
import { ORGAN } from './organ-door.js';

export function decorateRoom(id, group, { mats, rats, room } = {}) {
  const WZ=-400,CZ=-200,MZ=-500,TZ=-300;
  const pic=(n,aspect,x,y,z,wall,w,rot)=>({img:'assets/tex/pic_'+n+'.webp',aspect,p:[x,y,z],wall,w,rot,a:1,plain:true});
  const paint=list=>writingDecals(group,list),fresco=list=>paint(list).forEach(weatherMuralEdges);
  const rat=opt=>rats.add(group,opt);
  // Resolve only the glyphs required by this room, preserving their old sizing.
  const HGT={t1:1.2,t3:1.3,c2:1.8,w4:1.5,o:1.15,h:1.6,m:1.5};
  const originals={t3:[2.361,3.3],c2:[1.36,2.4],w4:[2.552,5],o:[2.902,4.6],h:[1.774,2.65],m:[2.174,3.7]};
  const widths={};
  const spec=k=>!P&&originals[k]?{img:'assets/tex/wr_std_'+k+'.png',aspect:originals[k][0]}:{text:WALL_TEXT[k],aspect:bloodText(WALL_TEXT[k]).aspect};
  const width=k=>widths[k]??=(!P&&originals[k]?originals[k][1]:HGT[k]*(P?1.35:1)*spec(k).aspect*(k==='t1'&&!P?1.15:1));
  const fit=(a,b,k,thick,maxW)=>({z:(a+b)/2,w:Math.min(maxW??width(k),Math.abs(a-b)-thick-.5)});
  const sg='assets/tex/wr_sigil.png';
  if(id==='tunnel'){
    rat({x:1,z:-9.5,ry:.4,hide:[[1.12,-10.4],[1.2,-18.3]]});
    addInfernalMural(group);
    if (DISTRICT.on) addWorldsMural(group);   // di fronte ai due archi
    for(const[k,a,b]of [['t1',RIBS[1],RIBS[2]],   // col budello nella parete la seconda scritta va una campata prima
      ['t3',RIBS[ORGAN.on?3:4],RIBS[ORGAN.on?4:5]]]){const s=fit(a,b,k,.5);paint([{...spec(k),p:[-1.38,1.5-(s.w/spec(k).aspect)/2,s.z],wall:'+x',w:s.w}]);}
    paint([{img:sg,aspect:.844,p:[1.38,1.45,-36.6],wall:'-x',w:1.1},{img:'assets/tex/sym_house.png',aspect:.9042,dry:true,p:[-1.38,1.1,-7],wall:'+x',w:.62,rot:-.04}]);
    addPacmanMural(group);   // il Pac-Man che inghiotte le anime (la sala della folla chiedera' di ridisegnarlo)
    if(PKEY==='elisa'||PKEY==='yana'){const T=PKEY==='elisa'?'PAGLIACCINA\nSEXY':'Я ТЕБЕ\nБАЧУ',ta=bloodText(T).aspect;paint([{text:T,aspect:ta,p:[1.38,PKEY==='elisa'?1.6:1.4,-42.4],wall:'-x',w:Math.min((PKEY==='elisa'?.75:.7)*ta,PKEY==='elisa'?2.2:1.7)}]);}
  }
  if(id==='hall'){
    const hz=Z_END-.35;
    if(room?.cathedral){   // la scritta sta sulla muratura chiara che chiude il primo arco, ai due lati
      for(const m of paint([-1,1].map(s=>({...spec('h'),p:[s*6.12,1.9,hz-2],wall:s<0?'+x':'-x',w:2.3})))){   // sangue fresco e pieno: deve leggersi nel buio
        const k=m.material;m.material=new THREE.MeshBasicMaterial({map:k.map,color:new THREE.Color(.42,.025,.02),transparent:true,depthWrite:false});k.dispose();   // senza riflessi: la torcia non la sbianca
      }
    }else{
      fresco([{...pic('mural_ritual',1.8534,5.97,2.6,-56.95,'-x',4.7,0),a:.94,glow:.14}]);
      const hs=fit(hz,hz-3.15,'h',0,width('h')+1);paint([{...spec('h'),p:[-5.99,1.7,hs.z],wall:'+x',w:hs.w},{...spec('h'),p:[5.99,1.7,hs.z],wall:'-x',w:hs.w}]);
    }
  }
  if(id==='cellar'){
    rat({x:2.2,z:-204.5,ry:2.2,hide:[[3.6,-205.6],[3.75,-208]]});rat({x:-2.4,z:-215,ry:.9,hide:[[-3.7,-218],[-3.65,-222.8]]});
    paint([{img:'assets/tex/pic_drawing.jpg',aspect:1.004,p:[3.96,1.5,CZ-4.5],wall:'-x',w:.9,rot:.04,a:1,plain:true},pic('drawing2',1.442,3.96,1.5,CZ-5.9,'-x',1,-.03)]);
    paint([{...pic('mural_angels',1,-3.94,2.2,CZ-5.5,'+x',3,0),a:.94,glow:.2},{...pic('mural_door',1.8018,0,2.22,CZ-23.985,'+z',8,0),a:.96,glow:.16}]);
    const s=fit(CZ-13,CZ-18,'c2',.9);paint([{...spec('c2'),p:[-3.96,1.7,s.z],wall:'+x',w:s.w},{img:sg,aspect:.844,p:[-3.96,1.6,CZ-20.5],wall:'+x',w:1.6}]);
  }
  if(id==='morgue'){
    rat({x:-3.95,z:-509.5,ry:-1.9,hide:[[-4.05,-511.6],[-4.05,-513.9]]});rat({x:3.95,z:-509.8,ry:1.9,hide:[[4.05,-511.4],[4.1,-513.2]]});
    paint([pic('anatomy',.755,4.22,1.5,MZ-1.8,'-x',.6,.02),pic('charcoal',.756,4.22,1.5,MZ-3,'-x',.55,-.02),pic('family',1.287,4.22,1.5,MZ-4.4,'-x',.75,.02)]);
    createMorgueWall(group,mats,{x:4.255,z:MZ-8.4});
    const text=paint([{...spec('o'),p:[-4.22,2.1,MZ-6.6],wall:'+x',w:Math.min(width('o'),6)}])[0];room.seep?.attachWriting(text);
    paint([{img:'assets/tex/sym_face.png',aspect:1.0278,dry:true,p:[-4.22,1.7,MZ-10.5],wall:'+x',w:.8,rot:.03}]);
  }
  if(id==='warehouse'){
    rat({x:-2.6,z:-416,ry:5,hide:[[-5,-417.2],[-5.4,-421]]});rat({x:2.8,z:-420,ry:1,hide:[[5,-421.5],[5.3,-424.4]]});rat({x:-1.2,z:-428,ry:3.3,hide:[[-4.2,-430.5],[-5.2,-431.4]]});
    new GLTFLoader().load('assets/models/hs_bed.glb',g=>{const o=g.scene,b=new THREE.Box3().setFromObject(o),sz=b.getSize(new THREE.Vector3());o.scale.setScalar(2/Math.max(sz.x,sz.z));b.setFromObject(o);const c=b.getCenter(new THREE.Vector3());o.position.sub(new THREE.Vector3(c.x,b.min.y,c.z));o.traverse(m=>{if(m.isMesh){m.material.color?.multiplyScalar(.42).lerp(new THREE.Color(.3,.22,.17),.15);m.material.roughness=Math.max(.6,m.material.roughness??.7);}});const h=new THREE.Group();h.add(o);h.position.set(-5.3,0,WZ-12.6);h.rotation.y=(sz.x>sz.z?Math.PI/2:0)+.03;group.add(h);},undefined,e=>console.warn('Warehouse bed',e));
    fresco([{...pic('mural_corridor',1.2959,-5.96,3,WZ-18.6,'+x',4.7,0),a:.94}]);
    paint([{img:'assets/tex/pic_burn_figure.webp',aspect:.4879,p:[5.96,.93,WZ-19.4],wall:'-x',w:.89,rot:0,a:1,plain:true}]);
    fresco([{...pic('mural_demon',1.1765,5.94,3.2,WZ-12.6,'-x',4.7,0),a:.94},{...pic('mural_fire',1.2373,-5.94,4.4,WZ-24.6,'+x',3.2,0),a:.94,glow:.2},{...pic('mural_skull',1,5.94,3.4,WZ-24.6,'-x',2.8,0),a:.94,glow:.2}]);
    paint([pic('corridor',1.369,-5.96,1.5,WZ-11.4,'+x',.85,.02),pic('window',1.233,-5.96,1.5,WZ-12.55,'+x',.85,-.02),pic('saint',.789,-5.96,1.5,WZ-13.65,'+x',.62,.02)]);
    const s=fit(WZ-21.6,WZ-27.6,'m',.9,width('m'));paint([{...spec('m'),p:[-5.96,1.6,s.z],wall:'+x',w:s.w},{img:sg,aspect:.844,p:[5.96,1.9,WZ-6.6],wall:'-x',w:1.7}]);
  }
  if(id==='tower'){
    rat({x:-2.6,z:-309,ry:2.6,hide:[[-6,-309.6],[-6.4,-312]]});
    fresco([{...pic('mural_angel',1.808,-3,3.6,TZ-17.97,'+z',3.6,0),a:.94,glow:1},{...pic('mural_throne',1.012,2.5,3.6,TZ-17.97,'+z',2.6,0),a:.8,glow:.08}]);
    // Lettere al centro dell'intonaco: sotto di loro l'immagine tiene lo spazio delle colature.
    const bloodLayout={hangComma:true},t=spec('w4').text&&bloodText(WALL_TEXT.w4,bloodLayout),s=t?{text:WALL_TEXT.w4,bloodLayout,aspect:t.aspect}:spec('w4');
    const w=Math.min(4.2,s.aspect*2.4),middle=t?t.middle+.01:.26;
    const writing=paint([{...s,p:[0,4.26-(.5-middle)*w/s.aspect,TZ-.05],wall:'-z',w,glow:.05}])[0];writing.name='scritta-torre-non-sei-solo';
    writing.material.color.setRGB(3,.5,.4);   // sui conci scuri il sangue deve restare leggibile
  }
}

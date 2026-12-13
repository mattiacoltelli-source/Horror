import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';
import { sharedSpaceSky, spaceSkyMaterial } from './shared-space-sky.js';
import { createCosmicStars } from './cosmic-stars.js';
import { CHAPEL_ART, CHAPEL_SURFACES } from './chapel-art.js';
import { weatherMuralEdges } from './painted-mural.js';
import { createChapelCandles, CHAPEL_CANDLE_FIXTURES } from './chapel-candles.js';
import { chapelWindowWall, createChapelRoses } from './chapel-roses.js';
import { createChapelWater } from './chapel-water.js';
import { createChapelStatue } from './chapel-statue.js';
import { createSculptedRelief } from './sculpted-relief.js';
import { createRitualLectern } from './ritual-lectern.js';
import { createColumnSouls } from './column-souls.js';
import { CHAPEL_SIDE_WINDOWS,chapelGlassCourseCut } from './chapel-window-layout.js';
import { createCursedWindow } from './cursed-window.js';
import { createSealedConfessional } from './architectural-reliquaries.js';
import { createChapelFracture } from './chapel-fracture.js';
import { artifactTexture } from './artifact-textures.js';
import { sculpturalBacking, reliefGeometry, installRitualIncisions } from './architectural-art.js';
import { createBlackSun } from './black-sun.js';
import { installLocalLensing } from './local-lensing.js';
export { CHAPEL_CANDLES, CHAPEL_PRACTICAL_LIGHTS, CHAPEL_CANDLE_FIXTURES } from './chapel-candles.js';

export const CHAPEL = { z0:-800, width:44, length:72, columnHeight:480, altar:[-12,12,-865,-853], sigil:[0,1.62,-839], entry:[0,1.05,-800.12] };
export function createChapelView({mats,reduced=false,lowQuality=false,planetSky}) {
  const group=new THREE.Group();group.name='cappella-impossibile';group.visible=false;
  const fracture=createChapelFracture({parent:group,low:lowQuality,reduced});
  const batches={stone:[],spire:[],floor:[],metal:[],cloth:[],plinth:[]},columns=[];
  const loader=new THREE.TextureLoader(),jobs=[],surfaceStatus={loaded:0,expected:3,missing:[],errors:[]};
  const surfaceTexture=(name,fallback,srgb=true)=>{
    const url=CHAPEL_SURFACES[name];if(!url){surfaceStatus.missing.push(name);return fallback;}
    let done;const job=new Promise(resolve=>done=resolve),tex=loader.load(url,()=>{surfaceStatus.loaded++;done();},undefined,()=>{surfaceStatus.errors.push(name);done();});
    tex.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;tex.anisotropy=lowQuality?1:2;
    if(name!=='wear')tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
    jobs.push(job);return tex;
  };
  const agedStone=surfaceTexture('stone',mats.stone.map),agedFloor=surfaceTexture('floor',mats.floorB.map),wearTexture=surfaceTexture('wear',null,false);
  group.userData.columns={height:CHAPEL.columnHeight,opaqueTop:74,fadeStart:96,fadeEnd:190,openEnded:true,staticWeathering:true};
  const artLayout=[
    ['relief',26,26*720/1456,0,23,-871.85,0,false],
    ['altar',13.7,13.7*832/1248,0,4.6,-854.43,0,false],
    ['sigil',16,16,CHAPEL.sigil[0],.012,CHAPEL.sigil[2],0,true],
    ['procession',11.7,11.7*720/1456,-21.96,4.2,-829.5,Math.PI/2,false,true],
    ['saint',3.4,6.6,21.96,4.65,-816.5,-Math.PI/2,false,true],
    ['cosmic',10,10*848/1264,21.96,4.8,-840.5,-Math.PI/2,false,true],
    ['wailing',4.3,4.3*1248/832,21.97,4.4,-861,-Math.PI/2,false],
    ['door',1.04,2.08,0,1.04,-800.115,Math.PI,false],
  ];
  for(const side of[-1,1])for(const z of[-823,-849])artLayout.push(['niche',8,8*1264/848,side*21.97,18,z,-side*Math.PI/2,false]);
  let seed=1717;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const grain=(x,y,z)=>{const n=Math.sin(x*12.9898+y*7.151+z*37.719)*43758.5453;return n-Math.floor(n);};
  const weather=(g)=>{
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      p.setXYZ(i,x+(grain(x,y,z)-.5)*.045,y+(grain(y,z,x)-.5)*.035,z+(grain(z,x,y)-.5)*.045);
    }
    g.computeVertexNormals();g.userData.ancientStone=true;return g;
  };
  const add=(kind,g,x,y,z,shade=1,ry=0)=>{
    g.rotateY(ry);g.translate(x,y,z);const p=g.attributes.position,c=[];
    for(let i=0;i<p.count;i++){
      const height=p.getY(i),aged=g.userData.ancientStone;
      const fade=1-(aged ? .62 : .86)*THREE.MathUtils.smoothstep(height,18,aged?140:96);
      const speck=aged ? .78+.22*grain(p.getX(i)*.8,height*.07,p.getZ(i)*.8) : 1;
      const damp=aged?(1-THREE.MathUtils.smoothstep(height,.5,4.2))*(.15+.16*grain(p.getX(i),0,p.getZ(i))):0;
      const contact=g.userData.custodianContact&&g.attributes.normal.getY(i)>.7?1-.76*Math.exp(-((p.getX(i)/5.8)**2+((p.getZ(i)+861.5)/2.4)**2)*1.8):1;
      c.push(shade*fade*speck*(1-damp)*contact,shade*fade*speck*(aged ? .95 : .98)*(1-damp*.6)*contact,shade*fade*speck*(aged ? .86 : .96)*(1-damp*.9)*contact);
      if(kind==='spire')c.push(1-THREE.MathUtils.smoothstep(height,96,190));
    }
    g.setAttribute('color',new THREE.Float32BufferAttribute(c,kind==='spire'?4:3));
    if(g.attributes.uv&&(kind==='stone'||kind==='spire'||kind==='floor'||kind==='plinth')){
      const uv=g.attributes.uv,n=g.attributes.normal,repeatMetres=kind==='floor'?2.5:6;
      for(let i=0;i<uv.count;i++){
        const horizontal=Math.abs(n.getY(i))>.7;
        const u=g.userData.shaft?uv.getX(i):g.type==='CylinderGeometry'&&!horizontal?uv.getX(i):(horizontal||Math.abs(n.getZ(i))>.7?p.getX(i):p.getZ(i))/repeatMetres;
        uv.setXY(i,u,horizontal?-p.getZ(i)/repeatMetres:p.getY(i)/repeatMetres);
      }
    }
    const movingShaft=g.userData.shaft&&fracture.selectedColumn(x,z),columnBase=g.userData.riftColumnBase,wall=g.userData.riftWall;
    const baked=g.index?g.toNonIndexed():g;if(baked!==g)g.dispose();
    if(movingShaft){const remaining=fracture.column(baked,kind,x,z);if(remaining)batches[kind].push(remaining);}
    else if(columnBase)fracture.columnBase(baked,kind,...columnBase);
    else fracture.architecture(baked,kind,x,y,z,wall);
  };
  const box=(kind,x,y,z,w,h,d,shade=1,aged=false,tag=null)=>{const g=new THREE.BoxGeometry(w,h,d);if(Array.isArray(tag))g.userData.riftColumnBase=tag;else if(tag)g.userData.riftWall=tag;if(aged)weather(g);g.computeBoundingBox();add(kind,g,x,y,z,shade);};
  // Open stone drums: irregular bevelled joints replace the old pipe-like rings.
  // The upper section is a single merged alpha batch, fully faded before the
  // existing camera far plane. No cap, moving vertex or column frame loop.
  const profile=[1.45];
  for(const h of[7.2,16.3,29.8,48.5])profile.push(h-.09,h,h+.11);
  profile.push(74,108,148,190,CHAPEL.columnHeight);
  const shaft=(x,z,minY,maxY)=>{
    const levels=profile.filter(h=>h>=minY&&h<=maxY),p=[],uv=[],indices=[],sides=12;
    for(let i=0;i<levels.length;i++)for(let j=0;j<=sides;j++){
      const h=levels[i],q=j%sides,a=q/sides*Math.PI*2;
      const joint=[7.2,16.3,29.8,48.5].includes(h),r=(1.12-.13*THREE.MathUtils.smoothstep(h,1.45,108))*(joint ? .961 : 1);
      const scallop=1+.075*Math.cos(a*6)+.025*Math.sin(q*7.3+x*.9+z*.5);
      const rough=i===0||i===levels.length-1?0:.025*Math.sin(q*3.1+h*.22+x);
      p.push(Math.sin(a)*r*scallop+.025*Math.sin(h*.05+x),h+rough,Math.cos(a)*r*scallop+.025*Math.sin(h*.04+z));uv.push(j/sides,(h+rough)/6);
      if(i<levels.length-1&&j<sides){const a=i*(sides+1)+j,b=a+sides+1;indices.push(a,a+1,b,a+1,b+1,b);}
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
    const n=g.attributes.normal,v=new THREE.Vector3();
    for(let i=0;i<levels.length;i++){const a=i*(sides+1),b=a+sides;v.set(n.getX(a)+n.getX(b),n.getY(a)+n.getY(b),n.getZ(a)+n.getZ(b)).normalize();n.setXYZ(a,v.x,v.y,v.z);n.setXYZ(b,v.x,v.y,v.z);}
    g.userData.shaft=true;g.userData.ancientStone=true;return g;
  };
  // Flat playable surface; large individual slabs communicate the giant scale.
  const floorTiles=[];
  for(let ix=0;ix<8;ix++)for(let iz=0;iz<16;iz++){
    const x=-19.25+ix*5.5,z=-802.25-iz*4.5;
    floorTiles.push({x,z,shade:.63+random()*.15});
  }
  batches.floor.push(fracture.buildFloor(floorTiles));
  for(const side of[-1,1]){const g=chapelWindowWall(side);g.userData.riftWall=side<0?'left':'right';add('stone',g,side*23.2,0,-836,.45);}
  box('stone',0,24,-872.6,45,48,1.2,.40,false,'rear');
  // A normal hospital doorway in a monumental entrance wall is the scale anchor.
  box('stone',-11.78,20,-799.4,22.44,40,1.2,.52,false,'front');box('stone',11.78,20,-799.4,22.44,40,1.2,.52,false,'front');
  box('stone',0,21.1,-799.4,1.12,37.8,1.2,.52,false,'front');
  for(const side of[-1,1])for(const y of[1.1,10.5,26.5,39.8]){
    const cuts=CHAPEL_SIDE_WINDOWS.filter(w=>w.side===side).map(w=>chapelGlassCourseCut(w,y)).filter(Boolean).sort((a,b)=>a[0]-b[0]);
    let from=-872;for(const[lo,hi]of[...cuts,[-800,-800]]){if(lo>from)box('stone',side*21.9,y,(from+lo)/2,.34,y===1.1?1.8:.38,lo-from,.73);from=hi;}
  }
  for(const x of[-12.5,12.5])for(const z of[-810,-823,-836,-849,-864]){
    const radius=1.12;columns.push([x,z,radius+ .38]);
    box('stone',x,.55,z,3.15,1.1,3.15,.85,true,[x,z]);box('stone',x,1.28,z,2.7,.35,2.7,.77,true,[x,z]);
    add('stone',shaft(x,z,1.45,74),x,0,z,.79);add('spire',shaft(x,z,74,CHAPEL.columnHeight),x,0,z,.79);
    for(const y of[1.6,2.15]){const ring=weather(new THREE.CylinderGeometry(1.27,1.32,.18,12));ring.userData.riftColumnBase=[x,z];add('stone',ring,x,y,z,.70);}
  }
  // The actual altar table is eight metres high, not only its backdrop.
  for(const f of CHAPEL_CANDLE_FIXTURES){
    if(f.mount==='floor')continue;
    if(f.mount==='bracket'){
      if(f.side){
        box('metal',f.side*21.99,f.base-.18,f.z,.05,.36,.15,.65);
        box('metal',f.side*21.87,f.base-.07,f.z,.26,.07,.07,.65);
      }else{
        box('metal',f.x,f.base-.18,-871.99,.15,.36,.05,.65);
        box('metal',f.x,f.base-.07,(f.z-871.99)/2,.07,.07,f.z+871.99,.65);
      }
    }
    const radius=f.mount==='plinth'?.14:f.n>1?.23:.18,depth=f.mount==='plinth'?.045:.07;
    add('metal',new THREE.CylinderGeometry(radius,radius*.7,depth,lowQuality?6:8),f.x,f.base-depth/2,f.z,.65);
  }
  box('stone',0,.22,-859,24,.44,12,.73);
  box('stone',0,3.7,-859,21,6.8,9,.50);box('stone',0,7.85,-859,23.5,1.5,11,.83);
  for(const x of[-10.6,10.6])box('stone',x,4,-853.98,1.15,7.2,.36,.83);
  box('stone',0,10.0,-869,28,1.0,2,.61);
  for(const x of[-13.5,13.5])box('stone',x,18,-869,1.8,34,2.5,.70);
  box('stone',0,34.6,-869,29,1.6,3,.70);
  // The new plinth stays entirely inside the original altar collision box.
  // A subdivided top carries a baked contact shadow, merged into the stone batch.
  for(const[y,w,h,d,shade]of[[9,15.4,.8,6.6,.68],[10.3,14.4,1.8,6,.58],[11.75,15,1.1,6.6,.73]]){
    const g=weather(new THREE.BoxGeometry(w,h,d,lowQuality?4:8,1,4));
    g.userData.custodianContact=y>11;add('plinth',g,0,y,-861.6,shade);
  }
  group.userData.custodianPlinth={bounds:[-7.7,7.7,-864.9,-858.3],bottom:8.6,top:12.3,contactBaked:true};
  // Heavy, static drapery: no cloth simulation and no per-frame vertices.
  const cloth=new THREE.PlaneGeometry(2.8,23,20,20),cp=cloth.attributes.position;
  for(let i=0;i<cp.count;i++){const x=cp.getX(i),y=cp.getY(i),fall=(11.5-y)/23;cp.setXYZ(i,x,y-Math.pow(fall,6)*(.35+.4*Math.sin(x*5+.6)),.27*Math.sin(x*5.1)+.08*Math.sin(x*10.4+fall));}
  // Keep the central carved face unobstructed; a single hanging strip is off-axis.
  cloth.computeVertexNormals();add('cloth',cloth,11.3,22,-867.35,.8);
  const door=new THREE.Group();door.name='porta-umana-cappella';group.add(door);
  box('metal',0,1.04,-800.04,1.04,2.08,.12,.55);
  for(const x of[-.58,.58])box('metal',x,1.08,-800.14,.11,2.2,.13,.8);
  box('metal',0,2.2,-800.14,1.27,.1,.13,.8);
  // A few uneven chips, beyond the centre of the walking path.
  for(let i=0;i<26;i++){const x=(i%2?1:-1)*(15+random()*5.6),z=-804-random()*64;const g=new THREE.IcosahedronGeometry(.2+random()*.38,0);g.scale(1,.24,1.2);add('stone',g,x,.025,z,.42+random()*.2,random()*6.28);}
  // Shallow stone reveals anchor the authored reliefs to the architecture.
  // Both mouldings join the existing static stone batch: no extra draw or light.
  for(const[name,w,h,x,y,z,ry,floor,painted]of artLayout){
    if(floor||painted||name==='door'||!CHAPEL_ART[name])continue;
    const rim=Math.min(.32,w*.022);
    for(const[inset,t,depth,shade]of[[0,rim,.14,.36],[rim*.7,rim*.35,.23,.65]]){
      const local=(lx,ly,bw,bh)=>{const g=new THREE.BoxGeometry(bw,bh,depth);g.translate(lx,ly,depth/2);add('stone',g,x,y,z,shade,ry);};
      const ww=w-inset*2,hh=h-inset*2;
      local(-ww/2+t/2,0,t,hh);local(ww/2-t/2,0,t,hh);
      local(0,-hh/2+t/2,ww,t);local(0,hh/2-t/2,ww,t);
    }
  }
  const surface=(source,color)=>new THREE.MeshLambertMaterial({map:source.map,color,vertexColors:true});
  const materials={stone:surface({map:agedStone},0xb3b6b9),floor:surface({map:agedFloor},0xd0c8b8),metal:surface(mats.rust,0x51433a),wax:new THREE.MeshLambertMaterial({color:0xc2b295,vertexColors:true}),cloth:new THREE.MeshLambertMaterial({color:0x582128,vertexColors:true,side:THREE.DoubleSide})};
  materials.plinth=new THREE.MeshLambertMaterial({map:agedStone,color:0x9b9386,vertexColors:true,emissive:0x6a5237,emissiveMap:agedStone,emissiveIntensity:.62});
  materials.plinth.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;');};
  materials.plinth.customProgramCacheKey=()=> 'chapel-plinth-static-bounce-1';
  materials.spire=surface({map:agedStone},0xb3b6b9);materials.spire.transparent=true;materials.spire.depthWrite=false;
  fracture.bind(materials);
  for(const[k,pieces]of Object.entries(batches)){if(!pieces.length){const g=new THREE.BufferGeometry();for(const[a,n]of Object.entries({position:3,normal:3,uv:2,color:k==='spire'?4:3}))g.setAttribute(a,new THREE.Float32BufferAttribute([],n));pieces.push(g);}const geo=mergeGeometries(pieces);for(const g of pieces)g.dispose();geo.computeBoundingSphere();const mesh=new THREE.Mesh(geo,materials[k]);mesh.name='cappella-'+k;group.add(mesh);}
  let wearMesh=null;
  if(wearTexture){
    const pieces=[];
    for(const side of[-1,1])for(const[z,w,h]of[[-808,6.5,9.7],[-839,7.2,6.6],[-861,5.7,8.8]]){
      const g=new THREE.PlaneGeometry(w,h,4,6),uv=g.attributes.uv,colours=[];
      for(let i=0;i<uv.count;i++){const u=uv.getX(i),v=uv.getY(i),edge=Math.min(u,1-u)*2;uv.setXY(i,side<0?u:1-u,.28+v*.72);colours.push(1,1,1,Math.min(1,edge*8)*THREE.MathUtils.smoothstep(v,0,.18));}
      g.setAttribute('color',new THREE.Float32BufferAttribute(colours,4));g.rotateY(-side*Math.PI/2);g.translate(side*21.95,10.43-h/2,z);pieces.push(g.index?g.toNonIndexed():g);if(g.index)g.dispose();
    }
    const geo=mergeGeometries(pieces);for(const g of pieces)g.dispose();geo.computeBoundingSphere();
    wearMesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({alphaMap:wearTexture,color:0x100b06,vertexColors:true,transparent:true,opacity:.27,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));wearMesh.name='cappella-fuliggine';group.add(wearMesh);
  }
  const skyGroup=new THREE.Group();skyGroup.name='cappella-cielo';group.add(skyGroup);
  // A distant burning world hangs in the air beside the nave. It is alive: smoke and clouds flow, the fires flicker, the horned giants breathe and sway in slow motion, their eyes
  // pulse and embers rise. One plane with a small shader (the artwork is the base layer), one Points draw; it dissolves as the chapel is swallowed.
  const hangMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,fog:false,uniforms:{uMap:{value:null},uT:{value:0},uOp:{value:.92}},
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 vUv;uniform sampler2D uMap;uniform float uT,uOp;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    float fbm(vec2 p){return .5*n(p)+.25*n(p*2.03+7.)+.125*n(p*4.1+13.);}
    vec2 demon(vec2 q,vec2 c,vec2 r,float ph,float amp){vec2 d=(q-c)/r;float g=exp(-dot(d,d));return(d*r*sin(uT*.45+ph)*.55+vec2(sin(uT*.3+ph*1.7)*.8,sin(uT*.37+ph)*.5)*r*.35)*g*amp;}
    void main(){
      vec2 q=vec2(vUv.x,1.-vUv.y);
      vec3 c0=texture2D(uMap,vUv).rgb;
      float fire=smoothstep(.1,.45,c0.r-c0.b*.9)*smoothstep(.3,.65,c0.r);
      float fl=fbm(vec2(q.x*13.,q.y*8.+uT*1.5));
      vec2 w=(vec2(fbm(q*3.+vec2(0.,-uT*.05)),fbm(q*4.5+vec2(uT*.03,-uT*.11)))-.5)*.018*(.6+1.6*smoothstep(.65,.15,q.y));
      w.y-=fire*(fl-.35)*.012;
      w+=demon(q,vec2(.27,.38),vec2(.14,.24),0.,.045)+demon(q,vec2(.78,.36),vec2(.14,.24),2.1,.045)+demon(q,vec2(.47,.5),vec2(.1,.14),4.2,.05);
      vec4 tx=texture2D(uMap,vec2(vUv.x+w.x,vUv.y-w.y));
      vec3 col=tx.rgb;
      float f2=smoothstep(.1,.45,col.r-col.b*.9)*smoothstep(.3,.65,col.r);
      col*=1.+f2*(fl-.35)*1.9;
      col+=vec3(1.,.42,.08)*f2*pow(fbm(vec2(q.x*9.+3.,q.y*5.+uT*.9)),2.)*.45;
      float pul=.55+.45*sin(uT*1.1);
      col+=vec3(1.,.4,.08)*(exp(-dot((q-vec2(.303,.21))/.012,(q-vec2(.303,.21))/.012))+exp(-dot((q-vec2(.727,.227))/.012,(q-vec2(.727,.227))/.012))+exp(-dot((q-vec2(.483,.337))/.01,(q-vec2(.483,.337))/.01)))*pul*1.6;
      float ec=length(q-vec2(.5,.163));col+=vec3(.9,.5,.3)*exp(-pow((ec-.138)/.02,2.))*(.12+.1*sin(uT*.7+fbm(q*20.)*6.))*smoothstep(.0,.2,tx.a);
      gl_FragColor=vec4(col,tx.a*uOp);}`});
  new THREE.TextureLoader().load('assets/tex/portal_world.webp',t=>{t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;hangMat.uniforms.uMap.value=t;});
  const hang=new THREE.Mesh(new THREE.PlaneGeometry(9,9),hangMat);hang.name='cappella-mondo-sospeso';hang.position.set(-6.5,7.2,-851);hang.rotation.y=.26;hang.frustumCulled=false;hang.renderOrder=3;group.add(hang);
  const emberN=lowQuality?36:72,emberSeed=new Float32Array(emberN*3);{let sd=41;const r=()=>((sd=sd*16807%2147483647)/2147483647);for(let i=0;i<emberN*3;i++)emberSeed[i]=r();}
  const emberMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false,uniforms:{uT:{value:0},uOp:{value:1}},
    vertexShader:'attribute vec3 seed;uniform float uT;varying float vA;void main(){float life=fract(seed.z+uT*(.035+seed.y*.05));float x=(seed.x-.5)*7.+sin(uT*.6+seed.y*20.)*.25*life;float y=-1.6+life*5.2;vA=sin(life*3.14159)*(.5+.5*seed.y);vec4 mv=modelViewMatrix*vec4(x,y,.05,1.);gl_PointSize=clamp(46./-mv.z*(.5+seed.x),1.,5.);gl_Position=projectionMatrix*mv;}',
    fragmentShader:'varying float vA;uniform float uOp;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(vec3(1.,.5,.15)*vA*uOp*(1.-d*2.),1.);}'});
  const emberGeo=new THREE.BufferGeometry();emberGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(emberN*3),3));emberGeo.setAttribute('seed',new THREE.BufferAttribute(emberSeed,3));
  const embers=new THREE.Points(emberGeo,emberMat);embers.frustumCulled=false;embers.renderOrder=4;hang.add(embers);
  // Lift the shared constellation into the opening above the forty-metre walls.
  // A fixed orientation only: the sky never follows the player's look rotation.
  skyGroup.rotation.z=.7;
  const panorama=sharedSpaceSky(),skyMat=spaceSkyMaterial(panorama.target.texture);skyMat.uniforms.uBrightness.value=.85;
  const sky=new THREE.Mesh(new THREE.SphereGeometry(205,24,16),skyMat);sky.name='cappella-cielo-condiviso';sky.renderOrder=-13;sky.frustumCulled=false;sky.rotation.y=-.6;skyGroup.add(sky);
  // Same panorama, stars and nebulae as the first tunnel's planet, without discs.
  // Keep the atlas shared; a local draw range must not hide the outside planets.
  // Push sky detail beyond the walls/columns: it must never paint over masonry.
  const sourceStars=planetSky?.group.getObjectByName('cosmo-stelle'),sourcePlates=planetSky?.group.getObjectByName('cosmo-pianeti-nebulose'),sourceDome=planetSky?.group.getObjectByName('cosmo-cielo-portale');
  const stars=sourceStars?sourceStars.clone(false):createCosmicStars({lowQuality});
  if(sourceStars){stars.material=sourceStars.material.clone();stars.material.onBeforeCompile=sourceStars.material.onBeforeCompile;stars.material.customProgramCacheKey=sourceStars.material.customProgramCacheKey;}
  stars.material.color.setScalar(.85);stars.scale.setScalar(4.35);skyGroup.add(stars);
  if(sourceDome)sky.quaternion.copy(sourceDome.quaternion);
  if(sourcePlates){
    const plates=sourcePlates.clone(false);plates.geometry=sourcePlates.geometry.clone();
    // The existing batch stores nebulae first and the four planets last.
    plates.geometry.setDrawRange(0,sourcePlates.userData.celestial.nebulae*6);plates.userData.celestial.planets=0;
    plates.material=sourcePlates.material.clone();plates.material.color.setScalar(.85);plates.scale.setScalar(4.35);skyGroup.add(plates);jobs.push(planetSky.ready.then(()=>{plates.visible=sourcePlates.visible;}));
  }
  const artifactStone=new THREE.MeshStandardMaterial({map:agedStone,color:0x777b79,roughness:.98,metalness:0});
  const artStatus={loaded:0,expected:9,missing:[],errors:[]},artMaterials=new Map();jobs.push(panorama.ready.then(ok=>{sky.visible=ok;}));
  const panel=(name,w,h,x,y,z,ry=0,floor=false,painted=false)=>{
    const url=CHAPEL_ART[name];if(!url){if(!artStatus.missing.includes(name))artStatus.missing.push(name);return;}
    let mat=artMaterials.get(name);
    if(!mat){
      let done;const job=new Promise(resolve=>done=resolve),tex=loader.load(url,()=>{artStatus.loaded++;done();},undefined,()=>{artStatus.errors.push(name);const failed=artMaterials.get(name);if(failed)failed.visible=false;done();});tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=lowQuality?1:2;
      if(name==='saint'){tex.repeat.set(.58,.75);tex.offset.set(.22,.12);}
      if(name==='door'){tex.repeat.set(.8,1);tex.offset.set(.1,0);}
      if(floor){
        mat=new THREE.MeshLambertMaterial({map:tex,color:0xa7a29a,bumpMap:lowQuality?null:tex,bumpScale:.018,emissive:0x67615a,emissiveIntensity:.9,alphaTest:.42,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
        installRitualIncisions(mat);
      }else if(name==='altar'||name==='wailing'){
        const bump=artifactTexture(name==='altar'?'altar-bump':'souls-bump',false);
        mat=new THREE.MeshStandardMaterial({map:tex,bumpMap:bump.texture,bumpScale:name==='altar'?.022:.025,color:0xc2c4bd,roughness:.97,metalness:0});
        if(name==='wailing'){mat.emissive.setRGB(.035,.032,.027);mat.emissiveIntensity=.75;mat.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance*=sampledDiffuseColor.rgb;');};mat.customProgramCacheKey=()=> 'relief-starlight-1';}
        jobs.push(bump.ready.then(ok=>{if(!ok){mat.bumpMap=null;mat.needsUpdate=true;}}));
      }else mat=new THREE.MeshLambertMaterial({map:tex,color:0xffffff,transparent:painted,opacity:painted ? .91 : 1,depthWrite:!painted});
      if(name==='altar'){
        // Static candle bounce on the carved front. A sparse vertex field
        // confines the warmth to the lip and two sides, leaving the central
        // recess dark. Uses the existing artwork lookup, no extra sampler.
        mat.emissive.setHex(0x88502a);mat.emissiveIntensity=.30;
        mat.onBeforeCompile=shader=>{
          shader.vertexShader='attribute float altarAccent;varying float vAltarAccent;\n'+shader.vertexShader;
          shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vAltarAccent=altarAccent;');
          shader.fragmentShader='varying float vAltarAccent;\n'+shader.fragmentShader;
          shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
            totalEmissiveRadiance*=sampledDiffuseColor.rgb*vAltarAccent;`);
        };
        mat.customProgramCacheKey=()=> 'chapel-altar-votive-accent-1';
      }
      artMaterials.set(name,mat);jobs.push(job);
    }
    const geometry=(name==='altar'||name==='wailing')?reliefGeometry(w,h,name==='altar'):new THREE.PlaneGeometry(w,h);
    if(name==='altar'){
      const uv=geometry.attributes.uv,accents=[];
      for(let i=0;i<uv.count;i++){
        const u=uv.getX(i),v=uv.getY(i),edge=Math.exp(-(((u-.16)/.20)**2))+Math.exp(-(((u-.84)/.20)**2)),lip=Math.exp(-(((v-.93)/.16)**2));
        const figure=Math.exp(-(((u-.5)/.20)**2+((v-.52)/.32)**2));accents.push(.18+.48*Math.min(1,edge)+.24*lip+.16*figure);
      }
      geometry.setAttribute('altarAccent',new THREE.Float32BufferAttribute(accents,1));
    }
    const mesh=new THREE.Mesh(geometry,mat);mesh.position.set(x,y,z);mesh.rotation.set(floor?-Math.PI/2:0,ry,0);mesh.name='cappella-arte-'+name;group.add(mesh);
    if(name==='altar'||name==='wailing')sculpturalBacking({parent:group,mesh,w,h,material:artifactStone,altar:name==='altar'});
    if(name==='sigil'){const rim=new THREE.Mesh(new THREE.CylinderGeometry(7.60,7.64,.025,64,1,true),artifactStone);rim.position.set(x,-.004,z);rim.name='bordo-sigillo-incassato';group.add(rim);mesh.userData.setRitualActivity=level=>{mat.userData.ritualActivity.value=level;};fracture.floorArtwork(mesh,true);fracture.floorArtwork(rim);}
    if(painted)weatherMuralEdges(mesh);
  };
  for(const placement of artLayout)panel(...placement);
  const quality=lowQuality?'low':globalThis.__quality==='mid'?'mid':'high';
  const candles=createChapelCandles({parent:group,quality,columnBases:columns,baseHalf:1.575});
  fracture.attachCandles(candles);
  const roses=createChapelRoses({parent:group,stoneMaterial:materials.stone,low:lowQuality});
  const statue=createChapelStatue({parent:group,low:lowQuality});
  const sun=createBlackSun({parent:group,quality,reduced});
  const inverseSky=new THREE.Quaternion().multiplyQuaternions(skyGroup.quaternion,sky.quaternion).invert();
  const lensing=sun.lensing=installLocalLensing({material:skyMat,position:sun.group.position,radius:sun.reflection.radius,inverseSky,low:lowQuality});sun.trim=()=>lensing.trim();
  const reliefs=[
    createSculptedRelief({parent:group,name:'sealed-hands',x:-9.3,y:3.7,z:-854.24,height:4.7,frameMaterial:materials.stone,integrated:true,low:lowQuality}),
    createSculptedRelief({parent:group,name:'sculpted-wailing',x:-21.94,y:2,z:-813.7,height:3.2,rotation:Math.PI/2,frameMaterial:materials.stone,integrated:true,low:lowQuality}),
    // Above the base and ahead of the column rings, which used to cut through
    // the sculpture. The two votives remain on the existing plinth below it.
    createSculptedRelief({parent:group,name:'sculpted-wailing',x:12.5,y:2.75,z:-834.54,height:2.4,frameMaterial:materials.stone,integrated:true,low:lowQuality}),
  ];
  const lectern=createRitualLectern({parent:group,stoneMap:agedStone});
  const confessional=createSealedConfessional({parent:group,low:lowQuality});
  const souls=createColumnSouls({parent:group,stoneMap:agedStone,low:lowQuality});
  const stainedWindows=CHAPEL_SIDE_WINDOWS.map(spec=>createCursedWindow({parent:group,spec,stoneMaterial:materials.stone}));
  const stainedWindow=stainedWindows[0];
  const skyQuaternion=skyGroup.quaternion.clone().multiply(sky.quaternion).invert();
  const skyRotation=new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(skyQuaternion));
  const water=createChapelWater({parent:group,texture:panorama.target.texture,skyRotation,bounce:candles.bounce,blackHole:sun.reflection,low:lowQuality,reduced});
  let detailTrimmed=lowQuality;
  jobs.push(roses.ready,statue.ready,sun.ready,lectern.ready,confessional.ready,souls.ready,...stainedWindows.map(w=>w.ready),...reliefs.map(r=>r.ready));
  const ready=Promise.all(jobs).then(()=>{
    if(surfaceStatus.errors.includes('stone'))materials.stone.map=materials.spire.map=materials.plinth.map=materials.plinth.emissiveMap=mats.stone.map;
    if(surfaceStatus.errors.includes('floor'))materials.floor.map=mats.floorB.map;
    if(surfaceStatus.errors.includes('wear')&&wearMesh)wearMesh.visible=false;
    // These are chapel-owned materials. Shared cellar relief resources remain
    // untouched: integrated chapel reliefs already use their own joined copy.
    for(const[k,mesh]of Object.entries(fracture.meshByKind))mesh.material.map=materials[k].map;
    for(const material of [materials.stone,materials.floor,materials.plinth,materials.metal,materials.cloth,artifactStone,candles.wax.material,...fracture.materials,...lectern.materials,...confessional.materials,...souls.materials,...artMaterials.values()])candles.bounce.install(material);
    for(const relief of reliefs)relief.group.traverse(o=>{if(o.isMesh)candles.bounce.install(o.material);});
    fracture.attachScene({statue:statue.group,sky:skyGroup,sun:sun.group,water});
  });
  const result={group,ready,artStatus,surfaceStatus,columns,bounds:[-21.6,21.6,-871.6,-801],altar:CHAPEL.altar,prepared:false,monument:{statue,roses,candles,water,reliefs,sun,lectern,confessional,souls,stainedWindow,stainedWindows,fracture},
    resetArt(){water.reset();sun.reset();candles.setLevel(1);fracture.reset();},
    update(dt,time,camera){
      if(!group.visible)return;skyGroup.position.copy(camera.position);
      if(globalThis.__lowQ&&!detailTrimmed){candles.trim();water.trim();sun.trim();detailTrimmed=true;}
      lensing.update(camera);sun.update(dt,camera);candles.setLevel(sun.state.level);stainedWindows.forEach(w=>w.update(time));
      water.update(dt);
      {const k=1-Math.min(1,Math.max(0,fracture.age/3));hang.visible=k>.01;hangMat.uniforms.uOp.value=.92*k*(.92+.08*Math.sin(time*.8));hangMat.uniforms.uT.value=time;emberMat.uniforms.uT.value=time;emberMat.uniforms.uOp.value=k;hang.position.y=7.2+Math.sin(time*.55)*.18;hang.rotation.z=Math.sin(time*.4)*.012;}
    },
    move:null,
  };
  const resolved=new Float64Array(2),radius=.34;
  const valid=(xx,zz)=>{
    if(lectern.blocks(xx,zz)||confessional.blocks(xx,zz))return false;
    if(xx>21.53&&Math.abs(zz+861)<2.30)return false; // raised stone relief at the right apse wall
    for(const[cx,cz,r]of columns)if(Math.hypot(xx-cx,zz-cz)<r+radius)return false;
    const a=CHAPEL.altar;return !(xx>a[0]-radius&&xx<a[1]+radius&&zz>a[2]-radius&&zz<a[3]+radius);
  };
  result.move=(x,z,old)=>{
    x=THREE.MathUtils.clamp(x,result.bounds[0],result.bounds[1]);z=THREE.MathUtils.clamp(z,result.bounds[2],result.bounds[3]);
    resolved[0]=valid(x,old.z)?x:old.x;resolved[1]=valid(resolved[0],z)?z:old.z;return resolved;
  };
  return result;
}

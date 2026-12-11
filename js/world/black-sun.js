import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';

export const BLACK_SUN={position:[0,55.8,-859],diameter:15.2,coreRadius:3.58};
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
// One opaque sphere, one/two textured warped annuli, and four batched effects.
// Animation lives in vertex shaders. No framebuffer copy, shadow or simulation.
export function createBlackSun({parent,quality='high',reduced=false}){
 const low=quality==='low',group=new THREE.Group();group.name='sole-nero';group.position.set(...BLACK_SUN.position);parent.add(group);
 const time={value:0},beat={value:.35},near={value:0},burst={value:0},status={loaded:false,error:false};
 const uniforms={uTime:time,uBeat:beat,uNear:near,uBurst:burst};
 const core=new THREE.Mesh(new THREE.SphereGeometry(BLACK_SUN.coreRadius,low?32:48,low?20:24),new THREE.MeshBasicMaterial({color:0x000000,fog:false,toneMapped:false}));core.name='sole-nero-nucleo';group.add(core);
 const ringShape=new THREE.RingGeometry(BLACK_SUN.coreRadius*1.003,BLACK_SUN.diameter*.5,low?48:72,low?2:4),p=ringShape.attributes.position,uv=ringShape.attributes.uv;
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),r=Math.hypot(x,y),a=Math.atan2(y,x);p.setZ(i,Math.sin(a*7+r)*.32*smooth((r-3.6)/2));uv.setXY(i,x/BLACK_SUN.diameter+.5,y/BLACK_SUN.diameter+.5);}ringShape.computeBoundingSphere();
 const coronaMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,blending:THREE.NormalBlending,toneMapped:false,
  uniforms:{...uniforms,uMap:{value:null},uHasMap:{value:0},uLayer:{value:0}},
  vertexShader:`uniform float uTime,uBurst;varying vec2 vUv;void main(){vUv=uv;vec3 p=position;float a=atan(p.y,p.x),r=length(p.xy);p.z+=sin(a*9.+uTime*.8+r*2.)*.18*smoothstep(3.6,6.,r);p.xy*=1.+.012*sin(a*5.+uTime*.7)+uBurst*.018;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
  fragmentShader:`uniform sampler2D uMap;uniform float uTime,uBeat,uBurst,uNear,uHasMap,uLayer;varying vec2 vUv;
   void main(){vec2 p=vUv-.5;float r=length(p),a=atan(p.y,p.x),turn=uLayer*(.14+uTime*.008);p=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*p;
    p*=1.+.009*sin(a*13.-uTime*.9+r*15.);vec4 t=texture2D(uMap,p+.5);
    if(uHasMap<.5){float k=exp(-pow((r-.246)*25.,2.))*(.6+.4*sin(a*19.+uTime));t=vec4(1.,.15,.008,k);}
    // Chroma rejection is a second guard against a matte in a failed decode.
    float chroma=max(t.r-max(t.g*.65,t.b),0.);float alpha=t.a*smoothstep(.008,.08,chroma);if(alpha<.012)discard;
    gl_FragColor=vec4(t.rgb*vec3(1.,.78,.42)*(.82+uBeat*.5+uBurst*1.65+uNear*.16),alpha*(uLayer>.5?.34:.95));
    #include <colorspace_fragment>
   }`});
 const corona=new THREE.Mesh(ringShape,coronaMat);corona.name='sole-nero-corona';corona.rotation.x=.94;corona.renderOrder=2;group.add(corona);
 const backMat=coronaMat.clone();backMat.blending=THREE.AdditiveBlending;for(const k of Object.keys(uniforms))backMat.uniforms[k]=uniforms[k];backMat.uniforms.uLayer.value=1;
 const back=new THREE.Mesh(ringShape,backMat);back.name='sole-nero-corona-profonda';back.rotation.set(1.1,.42,.2);back.position.z=-.42;back.renderOrder=1;back.visible=!low;group.add(back);
 const pieces=[new THREE.TorusGeometry(1,.006,3,low?48:64)];
 for(let i=0;i<(low?12:24);i++){const a=i/(low?12:24)*Math.PI*2,g=new THREE.BoxGeometry(.012,i%3===0?.08:.04,.01);g.translate(0,1.035,0);g.rotateZ(a);pieces.push(g);}
 const ritualGeo=mergeGeometries(pieces);pieces.forEach(g=>g.dispose());
 const ringData=new Float32Array([.021,.18,.52,5.25,-.016,-.43,-.58,6.55,.011,.64,.19,7.5]);ritualGeo.setAttribute('ritual',new THREE.InstancedBufferAttribute(ringData,4));
 const ritualMat=new THREE.ShaderMaterial({toneMapped:false,uniforms,
  vertexShader:`attribute vec4 ritual;uniform float uTime,uBurst;varying float vPhase;
   void main(){float a=uTime*ritual.x*(1.+uBurst*4.),x=ritual.y+a*.7,y=ritual.z+a;vec3 p=position*ritual.w;p.xy=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xy;p.yz=mat2(cos(x),-sin(x),sin(x),cos(x))*p.yz;p.xz=mat2(cos(y),-sin(y),sin(y),cos(y))*p.xz;vPhase=ritual.w;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
  fragmentShader:`uniform float uBeat,uBurst;varying float vPhase;void main(){gl_FragColor=vec4(vec3(.74,.16,.012)*(.8+uBeat*.6+uBurst*1.5),1.);
   #include <colorspace_fragment>
  }`});
 const rings=new THREE.InstancedMesh(ritualGeo,ritualMat,3);rings.name='sole-nero-anelli-rituali';rings.count=low?2:3;rings.boundingSphere=new THREE.Sphere(new THREE.Vector3(),8.2);group.add(rings);
 let seed=98473;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const rockCount=low?12:quality==='mid'?20:28,rockGeo=new THREE.IcosahedronGeometry(1,0),rockData=[];
 for(let i=0;i<rockCount;i++)rockData.push(random()*6.283,5.6+random()*3.5,(random()>.5?1:-1)*(.025+random()*.04),.12+random()*.27);
 rockGeo.setAttribute('orbit',new THREE.InstancedBufferAttribute(new Float32Array(rockData),4));
 const rockMat=new THREE.ShaderMaterial({uniforms,toneMapped:false,
  vertexShader:`attribute vec4 orbit;uniform float uTime,uBurst;varying float vShade;void main(){float a=orbit.x+uTime*orbit.z*(1.+uBurst*.5);vec3 p=position*orbit.w;float t=uTime*.16+orbit.x;p.xy=mat2(cos(t),-sin(t),sin(t),cos(t))*p.xy;p+=vec3(cos(a)*orbit.y,sin(a*1.31+orbit.x)*2.1,sin(a)*orbit.y*.43);vShade=.16+.64*max(0.,dot(normal,normalize(vec3(-.2,.7,1.))));gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
  fragmentShader:`uniform float uBeat,uBurst;varying float vShade;void main(){gl_FragColor=vec4(vec3(.055,.032,.025)*vShade+vec3(.12,.019,.002)*vShade*(uBeat+uBurst),1.);
   #include <colorspace_fragment>
  }`});
 const rocks=new THREE.InstancedMesh(rockGeo,rockMat,rockCount);rocks.name='sole-nero-frammenti';rocks.boundingSphere=new THREE.Sphere(new THREE.Vector3(),10.2);group.add(rocks);
 const particleCount=low?64:quality==='mid'?120:220,particleGeo=new THREE.BufferGeometry(),seeds=[];
 for(let i=0;i<particleCount;i++)seeds.push(random(),random(),random());particleGeo.setAttribute('position',new THREE.Float32BufferAttribute(seeds,3));
 const pointMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,uniforms:{...uniforms,uPixels:{value:480}},
  vertexShader:`uniform float uTime,uNear,uBurst,uPixels;varying float vAlpha;void main(){float f=fract(position.x+uTime*(.055+uNear*.035)),r=3.5+(1.-f)*8.,a=position.y*6.283+uTime*.15+f*2.;vec3 p=vec3(cos(a)*r,sin(a)*r,(position.z-.5)*5.*(1.-f));vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp((.045+position.z*.06)*(1.+uNear+uBurst)*uPixels/max(1.,-v.z),1.,6.);vAlpha=sin(f*3.14159)*(.3+position.z*.5);}`,
  fragmentShader:`uniform float uBurst;varying float vAlpha;void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;gl_FragColor=vec4(vec3(1.,.28,.025)*(1.+uBurst),pow(1.-d,2.)*vAlpha);}`});
 const particles=new THREE.Points(particleGeo,pointMat);particles.name='sole-nero-particelle';particleGeo.boundingSphere=new THREE.Sphere(new THREE.Vector3(),12.5);group.add(particles);
 const boltCount=low?2:quality==='mid'?3:5,boltGeo=new THREE.BufferGeometry(),bolts=[];
 for(let i=0;i<boltCount;i++)for(let j=0;j<14;j++)for(const k of[j,j+1])bolts.push(k/14,i*1.29+.3,i);
 boltGeo.setAttribute('position',new THREE.Float32BufferAttribute(bolts,3));boltGeo.boundingSphere=new THREE.Sphere(new THREE.Vector3(),13);
 const boltMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,uniforms,
  vertexShader:`uniform float uTime,uBurst;varying float vBolt;void main(){float t=${reduced?'0.':'floor(uTime*3.)'},f=position.x,a=position.y+sin(t*.71+position.z)*.4;float r=3.6+f*(5.+uBurst*2.);a+=sin(f*51.+t*13.+position.z)*.065*f+sin(f*23.+t)*.08;vec3 p=vec3(cos(a)*r,sin(a)*r,sin(f*13.+position.y)*.65);vBolt=position.z;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
  fragmentShader:`uniform float uTime,uBurst;varying float vBolt;void main(){float on=${reduced?'.23':'step(.78,fract(uTime*.39+vBolt*.217))'};float a=max(on,uBurst*.85);if(a<.03)discard;gl_FragColor=vec4(vec3(1.,.35,.055)*(1.+uBurst),a*.82);}`});
 const lightning=new THREE.LineSegments(boltGeo,boltMat);lightning.name='sole-nero-fulmini';group.add(lightning);
 const waveProgress={value:0},waveMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,blending:THREE.AdditiveBlending,toneMapped:false,uniforms:{uProgress:waveProgress,uTime:time},
  vertexShader:`attribute float waveRim;uniform float uTime;varying vec2 vUv;varying float vRim;void main(){vUv=uv;vRim=waveRim;vec3 p=position;p.y*=1.+.18*sin(uv.x*37.+uTime*2.);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
  fragmentShader:`uniform float uProgress,uTime;varying vec2 vUv;varying float vRim;void main(){float r=length(vUv-.5)*2.;float floorGlow=smoothstep(.90,.96,r)*(1.-smoothstep(.97,1.,r));float curtain=pow(max(0.,1.-vUv.y),1.6)*(.62+.38*sin(vUv.x*81.+uTime*3.));float a=mix(floorGlow*.85,curtain*.5,vRim)*(1.-uProgress);gl_FragColor=vec4(vec3(1.,.075,.006)*2.,a);}`});
 const floorWave=new THREE.RingGeometry(.9,1,low?64:96);floorWave.rotateX(-Math.PI/2);floorWave.setAttribute('waveRim',new THREE.Float32BufferAttribute(new Float32Array(floorWave.attributes.position.count),1));
 const rimWave=new THREE.CylinderGeometry(1,.97,2.1,low?64:96,1,true);rimWave.translate(0,1.05,0);rimWave.setAttribute('waveRim',new THREE.Float32BufferAttribute(new Float32Array(rimWave.attributes.position.count).fill(1),1));
 const waveGeo=mergeGeometries([floorWave,rimWave]);floorWave.dispose();rimWave.dispose();
 const wave=new THREE.Mesh(waveGeo,waveMat);wave.name='sole-nero-onda-giudizio';wave.position.set(0,-BLACK_SUN.position[1]+.18,0);wave.visible=false;group.add(wave);
 const ready=new THREE.TextureLoader().loadAsync('assets/tex/chapel/black-sun-corona'+(low||quality==='mid'?'-low':'')+'.webp').then(map=>{
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=1;coronaMat.map=backMat.map=map;coronaMat.uniforms.uMap.value=backMat.uniforms.uMap.value=map;coronaMat.uniforms.uHasMap.value=backMat.uniforms.uHasMap.value=1;status.loaded=true;
 }).catch(error=>{status.error=true;console.warn('Corona del Sole Nero: alone di riserva',error);});
 let age=0,nextWave=20+random()*10,waveStart=-1,struck=false,nextArc=3+random()*3,trimmed=low;
 const state={enabled:true,age:0,judgement:0,level:1,radiance:0,proximity:0,waveSerial:0,arcSerial:0,phase:'quiet'};
 const result={group,core,corona,back,rings,rocks,particles,lightning,wave,uniforms,status,ready,state,
  reset(){age=0;nextWave=20+random()*10;waveStart=-1;struck=false;time.value=0;beat.value=.35;burst.value=0;wave.visible=false;Object.assign(state,{age:0,judgement:0,level:1,radiance:0,proximity:0,waveSerial:0,arcSerial:0,phase:'quiet'});nextArc=3+random()*3;},
  trim(){if(trimmed)return;trimmed=true;back.visible=false;rings.count=2;rocks.count=Math.min(rocks.count,12);particleGeo.setDrawRange(0,64);boltGeo.setDrawRange(0,56);},
  update(dt,camera){
   if(!state.enabled){state.level=1;state.radiance=0;return;}
   if(!(dt>0)||!Number.isFinite(dt))return;
   age+=dt;state.age=age;near.value=smooth(1-Math.hypot(camera.position.x,camera.position.z-BLACK_SUN.position[2])/65);state.proximity=near.value;
   time.value=age*(reduced?.24:1);const h=(age*(.66+near.value*.24)+Math.sin(age*.17)*.09)%1;
   beat.value=(reduced?.28:.12)+Math.exp(-(((h-.12)/.065)**2))*.7+Math.exp(-(((h-.31)/.08)**2))*.32;
   if(age>=nextWave&&waveStart<0){waveStart=age;nextWave=age+20+random()*10;struck=false;}
   let charge=0,shock=0,recover=0;const w=waveStart<0?-1:age-waveStart;
   if(w>=0){charge=smooth(w/3.2);shock=smooth((w-3.2)/2.8);recover=smooth((w-6)/2.8);if(w>=3.2&&!struck){struck=true;state.waveSerial++;}if(w>=8.8)waveStart=-1;}
   const active=w>=0&&w<8.8;burst.value=active?charge*(1-recover)*(reduced?.48:1):0;state.judgement=burst.value;
   state.phase=!active?'quiet':w<3.2?'charge':w<6?'judgement':'recover';
   state.level=!active||w<2.8?1:w<3.6?1-smooth((w-2.8)/.8):w<5.7?0:smooth((w-5.7)/2.2);
   state.radiance=(.38+beat.value*.28+near.value*.16+burst.value*1.5);wave.visible=active&&w>=3.2&&w<6;
   if(wave.visible){const radius=1+shock*77;wave.scale.set(radius,1,radius);waveProgress.value=shock;}
   if(age>=nextArc){state.arcSerial++;nextArc=age+3+random()*5;}
  }
 };
 return result;
}

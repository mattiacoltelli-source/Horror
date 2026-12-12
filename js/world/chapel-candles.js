import * as THREE from 'three';
import { createCandleBounce } from './candle-bounce.js';

// Hand-composed clusters. Steady throughout the visit.
// Altar groups occupy exposed
// ledges; their old positions would be buried inside the raised statue plinth.
// Small lateral brackets or candles BELOW the artwork; no shelf crosses a panel.
export const CHAPEL_CANDLE_FIXTURES=[
  {id:'left-relief-a',x:-21.75,z:-814.98,base:1.95,side:-1,mount:'bracket',n:1},
  {id:'left-relief-b',x:-21.75,z:-812.42,base:1.95,side:-1,mount:'bracket',n:1},
  {id:'right-relief-a',x:21.75,z:-863.2,base:1.95,side:1,mount:'bracket',n:1},
  {id:'right-relief-b',x:21.75,z:-858.8,base:1.95,side:1,mount:'bracket',n:1},
  {id:'high-relief-base',x:-10.5,z:-871.7,base:14.65,side:0,mount:'bracket',n:2,spreadX:.055,spreadZ:.02},
  {id:'column-base-a',x:11.43,z:-834.95,base:1.485,mount:'plinth',n:1},
  {id:'column-base-b',x:13.57,z:-834.95,base:1.485,mount:'plinth',n:1},
  {id:'procession-floor',x:-21.45,z:-829.5,base:0,mount:'floor',n:2,spreadX:.05,spreadZ:.23},
  {id:'saint-floor',x:21.45,z:-816.5,base:0,mount:'floor',n:2,spreadX:.05,spreadZ:.23},
  {id:'confessional-left',x:-21.75,z:-809.85,base:1.45,side:-1,mount:'bracket',n:1},
  {id:'confessional-right',x:-21.75,z:-807.35,base:1.45,side:-1,mount:'bracket',n:1},
  {id:'cosmic-floor',x:21.45,z:-840.5,base:0,mount:'floor',n:2,spreadX:.05,spreadZ:.23},
];
export const CHAPEL_SCONCES=CHAPEL_CANDLE_FIXTURES.filter(f=>f.mount==='bracket');
const ORIGINAL_CANDLES=[[-4.8,-805,18],[4.2,-816,15],[-13.8,-850,24],[-3,-849.5,42],[-10.4,-810,14],[14.9,-811.1,12],[-14.8,-823.8,20],[10.4,-823,15],[-10.4,-837,18],[14.9,-835.5,17],[-14.9,-849.2,25],[10.6,-848.7,23],[-15.1,-864.2,20],[14.9,-863.5,16],[-6.3,-856.5,16,8.6],[7.2,-856.3,12,8.6],[9.7,-861.4,9,8.6],[-8,-850,17],[9,-851,14]];
export const CHAPEL_CANDLES=[...ORIGINAL_CANDLES,...CHAPEL_CANDLE_FIXTURES.map(f=>[f.x,f.z,f.n,f.base,f.spreadX||0,f.spreadZ||0])];
export const CHAPEL_PRACTICAL_LIGHTS=[CHAPEL_CANDLES[0],CHAPEL_CANDLES[3]].map(([x,z])=>[x,1.1,z]);

export function createChapelCandles({parent,quality='high',columnBases=[],baseHalf=1.575}){
  const level={value:1},factor=quality==='low'?.65:quality==='mid'?.82:1,placements=[];let seed=5817;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let group=0;group<CHAPEL_CANDLES.length;group++){
    const [cx,cz,n,base=0,spreadX=group===3?1.65:.82,spreadZ=group===3?.9:.7]=CHAPEL_CANDLES[group];
    const fixture=CHAPEL_CANDLE_FIXTURES[group-ORIGINAL_CANDLES.length],votive=fixture?.mount==='floor';
    for(let i=0;i<Math.round(n*factor);i++){
      const angle=random()*6.283,dist=Math.sqrt(random());
      let x=cx+Math.cos(angle)*dist*spreadX,z=cz+Math.sin(angle)*dist*spreadZ;
      if(base===0)for(const[bx,bz]of columnBases){const dx=x-bx,dz=z-bz,reach=baseHalf+.16;if(Math.abs(dx)<reach&&Math.abs(dz)<reach){if(Math.abs(dx)>Math.abs(dz))x=bx+(dx>=0?reach:-reach);else z=bz+(dz>=0?reach:-reach);}}
      const height=(votive?.18:fixture?.30:.11)+Math.pow(random(),1.7)*(votive?.25:fixture?.30:.53),width=.65+random()*.9,phase=random()*6.283;random(); // preserve the authored scatter sequence
      placements.push([x,base,z,height,width,phase,group,true,i/Math.round(n*factor),fixture?1.4:1]);
    }
  }
  // Keep every cluster represented when the existing adaptive controller asks
  // to trim detail. Changing instance counts needs no shader compilation/upload.
  placements.sort((a,b)=>a[8]-b[8]);
  const profile=quality==='low'?[[.047,0],[.035,.10],[.030,.99],[0,.955]]:[[.052,0],[.041,.035],[.034,.40],[.031,.85],[.030,.99],[0,.955]];
  const geo=new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),quality==='low'?6:8),p=geo.attributes.position,colors=[];
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),radial=p.getX(i)**2+p.getZ(i)**2,a=radial>1e-8?Math.atan2(p.getZ(i),p.getX(i)):0;if(y>.8&&radial>1e-8)p.setY(i,y+Math.sin(a*3+1.4)*.02+Math.sin(a*5)*.012);
    const v=y>.95?.29:y<.10?.46:.82;colors.push(v,v*.89,v*.73);
  }
  geo.computeVertexNormals();geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const waxMaterial=new THREE.MeshLambertMaterial({color:0x9b896d,vertexColors:true,emissive:0x6a3819,emissiveIntensity:.42});
  waxMaterial.onBeforeCompile=shader=>{
    shader.uniforms.uChapelCandleLevel=level;
    shader.vertexShader='attribute vec3 waxWear;varying float vWaxGlow;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      float wa=dot(position.xz,position.xz)>.0000001?atan(position.z,position.x):0.,wy=position.y;
      vWaxGlow=.10+.90*wy*wy;
      float run=pow(max(0.,cos(wa*3.+waxWear.x)),10.)*waxWear.y;
      float drip=smoothstep(.15,.43,wy)*(1.-smoothstep(.72,.96,wy));
      transformed.xz*=1.+run*drip*.34+(1.-smoothstep(.025,.11,wy))*(.10+waxWear.z*.35);
      if(wy>.84)transformed.y-=pow(max(0.,sin(wa*2.+waxWear.x)),6.)*.07;
    `);
    shader.fragmentShader='uniform float uChapelCandleLevel;varying float vWaxGlow;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance *= vWaxGlow * vColor.rgb * uChapelCandleLevel;');
  };waxMaterial.customProgramCacheKey=()=> 'chapel-steady-wax-3';
  const wax=new THREE.InstancedMesh(geo,waxMaterial,placements.length);wax.name='cappella-cera-rituale';
  const flameGeo=new THREE.PlaneGeometry(1,1),brightness=[],matrix=new THREE.Matrix4(),rotation=new THREE.Quaternion(),position=new THREE.Vector3(),scale=new THREE.Vector3();
  const flameMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,toneMapped:false,
    uniforms:{uLevel:level,uMinimum:{value:new THREE.Vector2(...(quality==='low'?[.0019,.0042]:quality==='mid'?[.0014,.0032]:[.0011,.0026]))}},
    vertexShader:`attribute float candleLight;uniform vec2 uMinimum;varying vec2 vUv;varying float vLight;
      void main(){vUv=uv;vLight=candleLight;
        vec4 c=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);vec2 size=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));if(size.y>0.)size=max(size,abs(c.z)*uMinimum);
        vec2 p=position.xy*size;
        gl_Position=projectionMatrix*(c+vec4(p,0.,0.));}`,
    fragmentShader:`uniform float uLevel;varying vec2 vUv;varying float vLight;
      void main(){float h=vUv.y,w=.40*pow(max(0.,1.-h),.72)*smoothstep(0.,.20,h)+.008,edge=abs(vUv.x-.5)/w;
        float a=(1.-smoothstep(.48,1.,edge))*smoothstep(0.,.06,h)*(1.-smoothstep(.93,1.,h));if(a<.018)discard;
        float core=(1.-smoothstep(.10,.73,edge))*(1.-smoothstep(.35,.8,h));gl_FragColor=vec4(mix(vec3(.94,.24,.028),vec3(1.,.84,.49),core),a*vLight*uLevel);
        #include <colorspace_fragment>
      }`});
  const flames=new THREE.InstancedMesh(flameGeo,flameMat,placements.length);flames.name='cappella-fiammelle';
  const wear=[];
  for(let i=0;i<placements.length;i++){
    const [x,y,z,h,r,phase,cluster,lit]=placements[i];rotation.setFromAxisAngle(THREE.Object3D.DEFAULT_UP,phase);position.set(x,y,z);scale.set(r,h,r);matrix.compose(position,rotation,scale);wax.setMatrixAt(i,matrix);const age=random();wax.setColorAt(i,new THREE.Color(.70+age*.25,.65+age*.27,.54+age*.29));wear.push(phase,.45+age*.55,age);
    const fh=.065+random()*.05,wick=h*(.955-Math.pow(Math.max(0,Math.sin(phase)),6)*.07)+Math.min(.006,h*.02);matrix.makeScale(.025+random()*.02,fh,1);matrix.setPosition(x,y+wick+fh/2,z);flames.setMatrixAt(i,matrix);brightness.push(.80+.14*Math.sin(phase+i*.11));random();
  }
  geo.setAttribute('waxWear',new THREE.InstancedBufferAttribute(new Float32Array(wear),3));geo.computeBoundingSphere();geo.boundingSphere.radius+=.03;
  flameGeo.setAttribute('candleLight',new THREE.InstancedBufferAttribute(new Float32Array(brightness),1));wax.computeBoundingSphere();flames.computeBoundingSphere();parent.add(wax,flames);
  // One small floor halo per candle, still a single instanced draw. No texture,
  // new light, timer or per-frame update. Draw before water to keep it submerged.
  const glowGeo=new THREE.PlaneGeometry(1,1),powers=[];
  const glowMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{uLevel:level},
    vertexShader:`attribute float glowPower;varying vec2 vUv;varying float vPower;void main(){vUv=uv;vPower=glowPower;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float uLevel;varying vec2 vUv;varying float vPower;void main(){float d=length((vUv-.5)*2.);if(d>1.)discard;gl_FragColor=vec4(vec3(.24,.09,.019),pow(1.-d,1.65)*.20*vPower*uLevel);
      #include <colorspace_fragment>
    }`});
  const glows=new THREE.InstancedMesh(glowGeo,glowMat,placements.length);glows.name='cappella-bagliori-cera';glows.renderOrder=-2;rotation.setFromAxisAngle(new THREE.Vector3(1,0,0),-Math.PI/2);
  placements.forEach(([x,y,z,h],i)=>{const size=.55+.23*Math.sqrt(h/.64);matrix.compose(position.set(x,y+.008,z),rotation,scale.set(size,size,1));glows.setMatrixAt(i,matrix);powers.push(.72+.28*h/.64);});glowGeo.setAttribute('glowPower',new THREE.InstancedBufferAttribute(new Float32Array(powers),1));glows.computeBoundingSphere();parent.add(glows);
  const bounce=createCandleBounce(placements,quality);
  return{count:placements.length,wax,flames,glows,bounce,level,steady:true,setLevel(value){const was=level.value>.001;level.value=bounce.enabled.value=Math.max(0,Math.min(1,value));if(was!==(level.value>.001))flames.visible=glows.visible=level.value>.001;},trim(){if(quality!=='low')wax.count=flames.count=glows.count=Math.max(200,Math.round(placements.length*.65));}};
}

// Closed, bevelled stone courses in one static batch. The opening is unchanged.
import * as THREE from 'three';
import { artifactTexture } from './artifact-textures.js';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';

const hash=(x,y,z,seed)=>{const n=Math.sin(x*127.1+y*311.7+z*74.7+seed)*43758.5453;return n-Math.floor(n);};
export function createWornArch({stone,side,wallX,centerZ,radius,spring,seed,reference=false,stones=null}) {   // stones: riquadri di pietre intere (px su 1024) dentro la mappa di `stone`, uno per concio
  const group=new THREE.Group();group.name='arco-pietra-consumata';
  const skin=reference?artifactTexture('gothic-arch'):null,bump=reference?artifactTexture('arch-bump',false):null;
  let course=0;   // conci vicini, pietre diverse
  const parts=[],innerParts=[],matrix=new THREE.Matrix4().set(0,0,side,side*(wallX-.09),0,1,0,0,-side,0,0,centerZ,0,0,0,1);
  const add=(shape,depth,shade,offset=0,bevel=.012,region='arch')=>{
    const geometry=new THREE.ExtrudeGeometry(shape,{depth,steps:1,bevelEnabled:bevel>0,bevelSegments:1,bevelSize:bevel,bevelThickness:bevel,curveSegments:2});
    const p=geometry.attributes.position,front=[],along=[];
    for(let i=0;i<p.count;i++)along.push(region==='arch'?Math.atan2(Math.max(0,p.getY(i)-spring),p.getX(i)):p.getY(i));
    const lo=Math.min(...along),hi=Math.max(...along),patch=Math.floor(hash(lo,hi,depth,seed)*4);
    for(let i=0;i<p.count;i++)front.push(Math.abs(geometry.attributes.normal.getZ(i))>.7);
    // Equal positions share the same erosion, including duplicate face vertices.
    for(let i=0;i<p.count;i++){
      const x=Math.round(p.getX(i)*1e6)/1e6,y=Math.round(p.getY(i)*1e6)/1e6,z=Math.round(p.getZ(i)*1e6)/1e6;
      const wear=bevel?0.003:0;
      if(reference){
        let u,v;
        if(region==='jamb'){const f=Math.max(0,Math.min(1,(Math.abs(x)-radius)/.36));u=x<0?.26-.18*f:.74+.18*f;v=.065+.43*Math.max(0,y)/spring;}
        else if(region==='capital'){const f=Math.max(0,Math.min(1,(Math.abs(x)-radius)/.43));u=x<0?.28-.23*f:.72+.23*f;v=.495+.075*Math.max(0,Math.min(1,(y-(spring-.11))/.25));}
        else{const a=Math.atan2(Math.max(0,y-spring),x),r=Math.hypot(x,y-spring),f=Math.max(0,Math.min(1,(r-radius)/.38));u=.5+Math.cos(a)*(.235+.195*f);v=.55+Math.sin(a)*(.225+.145*f);}
        if(front[i])geometry.attributes.uv.setXY(i,u,v);
        else{const a=Math.max(0,Math.min(1,(along[i]-lo)/Math.max(.001,hi-lo))),d=Math.max(0,Math.min(1,z/depth));geometry.attributes.uv.setXY(i,.10+.095*d,.13+patch*.065+.045*a);}
      }
      p.setXYZ(i,x+wear*Math.sin(y*31+z*17+seed),y+wear*Math.sin(x*23+z*29+seed),z+offset+wear*Math.sin(x*19+y*37+seed));
    }
    geometry.applyMatrix4(matrix);geometry.computeVertexNormals();
    const normal=geometry.attributes.normal,uv=geometry.attributes.uv,color=[];
    const pick=stones&&!reference?(k=>n=>stones[(seed*5+k*7+n*11)%stones.length])(course++):null,box=pick?(geometry.computeBoundingBox(),geometry.boundingBox):null;
    // 330 px di pietra per metro; i pezzi piu' grandi della pietra la coprono tutta
    const at=(q,a,b,axisA,axisB)=>[(q[0]+(q[2]-q[0])*(a-box.min[axisA])/Math.max(box.max[axisA]-box.min[axisA],(q[2]-q[0])/330))/1024,1-(q[3]-(q[3]-q[1])*(b-box.min[axisB])/Math.max(box.max[axisB]-box.min[axisB],(q[3]-q[1])/330))/1024];
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),nx=Math.abs(normal.getX(i)),ny=Math.abs(normal.getY(i)),nz=Math.abs(normal.getZ(i));
      if(pick)uv.setXY(i,...(nx>=ny&&nx>=nz?at(pick(1),z,y,'z','y'):ny>=nz?at(pick(2),x,z,'x','z'):at(pick(3),x,y,'x','y')));
      else if(!reference&&nx>=ny&&nx>=nz)uv.setXY(i,z/1.15,y/1.15);else if(!reference&&ny>=nz)uv.setXY(i,x/1.15,z/1.15);else if(!reference)uv.setXY(i,x/1.15,y/1.15);
      const damp=.58+.42*Math.min(1,Math.max(0,y)/1.15),grain=.86+.14*hash(x,y,z,seed),v=shade*damp*grain;
      color.push(v*.96,v*.98,v);
    }
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
    if(!reference){parts.push(geometry);return;}
    // The supplied picture describes the facade. Recessed stone uses
    // a complete stone patch across each course; facade projection stretched one pixel.
    for(const face of[true,false]){
      const out=new THREE.BufferGeometry();
      for(const key of['position','normal','uv','color']){const a=geometry.attributes[key],values=[];for(let i=0;i<p.count;i+=3){if(front[i]!==face)continue;for(let j=i;j<i+3;j++)for(let k=0;k<a.itemSize;k++)values.push(a.array[j*a.itemSize+k]);}out.setAttribute(key,new THREE.Float32BufferAttribute(values,a.itemSize));}
      if(out.attributes.position.count)(face?parts:innerParts).push(out);else out.dispose();
    }geometry.dispose();
  };
  const polygon=points=>{const s=new THREE.Shape();points.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();return s;};
  const rectangle=(x0,y0,x1,y1)=>polygon([[x0,y0],[x1,y0],[x1,y1],[x0,y1]]);
  const wedge=(start,end,inner,outer)=>{
    const points=[],steps=Math.max(2,Math.ceil((end-start)/.08));
    for(let i=0;i<=steps;i++){const a=start+(end-start)*i/steps;points.push([outer*Math.cos(a),spring+outer*Math.sin(a)]);}
    for(let i=steps;i>=0;i--){const a=start+(end-start)*i/steps;points.push([inner*Math.cos(a),spring+inner*Math.sin(a)]);}
    return polygon(points);
  };
  // Overlap the wall opening by 4 mm: the previous larger stone profile left
  // the brick/lining rim exposed as a bright strip below the arch and pillars.
  // The recessed backing also closes this seam between individual stones.
  add(wedge(0,Math.PI,radius-.004,radius+.38),.055,.19,.025,0);
  for(const sign of [-1,1]){
    const a=sign*(radius-.004),b=sign*(radius+.39);
    add(rectangle(Math.min(a,b),.008,Math.max(a,b),spring+.02),.055,.19,.025,0,'jamb');
    let y=0,row=0;
    while(y<spring-.01){
      const h=Math.min(.30+.10*hash(sign,row,0,seed),spring-y),width=.31+.035*hash(sign,row,1,seed);
      const inner=sign*(radius+.002),outer=sign*(radius+width);
      add(rectangle(Math.min(inner,outer),y+.009,Math.max(inner,outer),y+h-.009),.49+.018*hash(sign,row,2,seed),.64+.09*hash(sign,row,3,seed),0,.012,'jamb');
      y+=h;row++;
    }
    const inner=sign*(radius+.002),outer=sign*(radius+.43);
    add(rectangle(Math.min(inner,outer),spring-(reference?.11:.045),Math.max(inner,outer),spring+(reference?.14:.075)),.52,.68,0,.012,'capital');
  }
  const count=13;
  for(let i=0;i<count;i++){
    const key=i===(count-1)/2,outer=radius+.32+(key ? .065 : .018*hash(i,0,0,seed));
    add(wedge(i/count*Math.PI+.010,(i+1)/count*Math.PI-.010,radius+.002,outer),key ? .535 : .495,.65+.08*hash(i,1,0,seed));
  }
  const geometry=mergeGeometries(parts);for(const part of parts)part.dispose();geometry.computeBoundingSphere();
  const material=stone.clone();material.vertexColors=true;material.color.setRGB(.48,.45,.41);material.roughness=1;material.normalScale?.set(1.25,1.25);
  if(stones){material.onBeforeCompile=stone.onBeforeCompile;material.customProgramCacheKey=stone.customProgramCacheKey;material.color.copy(stone.color).multiplyScalar(1.2);material.normalScale.setScalar(.9);}
  if(reference){material.map=skin.texture;material.normalMap=null;material.roughnessMap=null;material.aoMap=null;material.bumpMap=bump.texture;material.bumpScale=.004;material.alphaTest=.35;material.color.setRGB(.86,.82,.75);}
  group.ready=reference?Promise.all([skin.ready,bump.ready]).then(([ok,normal])=>{if(!ok){material.map=stone.map;material.alphaTest=0;material.color.setRGB(.48,.45,.41);}if(!normal)material.bumpMap=null;material.needsUpdate=true;}):Promise.resolve();
  const mesh=new THREE.Mesh(geometry,material);mesh.name='conci-arco-consumati';group.userData.arch={openingWidth:radius*2,openingHeight:spring+radius,depth:.535,suppliedCarvings:reference};group.add(mesh);
  if(reference&&innerParts.length){
    const innerGeometry=mergeGeometries(innerParts);innerParts.forEach(g=>g.dispose());innerGeometry.computeBoundingSphere();
    const innerMaterial=material.clone();innerMaterial.vertexColors=true;innerMaterial.alphaTest=0;innerMaterial.color.setRGB(.66,.65,.60);innerMaterial.roughness=1;innerMaterial.bumpScale=.003;
    const inner=new THREE.Mesh(innerGeometry,innerMaterial);inner.name='intradosso-conci-pietra-raccordati';group.add(inner);
  }
  return group;
}

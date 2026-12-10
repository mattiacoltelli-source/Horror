import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';

export const CHAPEL_ROSES=[[-1,-829.5,28,7.2],[1,-841.5,28.5,7.2]];
// Wall shell with actual openings. The sky can be seen through missing sectors;
// a bright image pasted over an opaque wall cannot stand in for broken glass.
export function chapelWindowWall(side){
  const shape=new THREE.Shape();shape.moveTo(-36,0);shape.lineTo(36,0);shape.lineTo(36,40);shape.lineTo(-36,40);shape.closePath();
  for(const [s,z,y,r]of CHAPEL_ROSES)if(s===side){const hole=new THREE.Path();hole.absellipse(side*(z+836),y,r,r,0,Math.PI*2,true);shape.holes.push(hole);}
  const g=new THREE.ExtrudeGeometry(shape,{depth:1.2,bevelEnabled:false,curveSegments:32});g.rotateY(-side*Math.PI/2);return g;
}

export function createChapelRoses({parent,stoneMaterial,low=false}){
  const status={loaded:false,error:false},loader=new THREE.TextureLoader();let done;
  const ready=new Promise(resolve=>done=resolve),atlas=loader.load('assets/tex/chapel/rose-atlas.webp',()=>{status.loaded=true;done();},undefined,()=>{status.error=true;for(const m of panes)m.visible=false;done();});atlas.colorSpace=THREE.SRGBColorSpace;atlas.anisotropy=low?1:2;
  const panes=[],stoneParts=[],projections=[],fractureEdges=[];
  CHAPEL_ROSES.forEach(([side,z,y,r],index)=>{
    const p=[],uv=[],indices=[],segments=low?32:64,rings=low?5:7;
    for(let ring=0;ring<=rings;ring++)for(let j=0;j<=segments;j++){
      const norm=ring/rings,a=j/segments*Math.PI*2+.024*Math.sin(j*3.7+ring*1.3)*Math.sin(norm*Math.PI),rr=norm*r*(1+.025*Math.sin(j*4.1+ring)*Math.sin(norm*Math.PI)),px=Math.cos(a)*rr,py=Math.sin(a)*rr;p.push(px,py,0);uv.push((px/(r*2)+.5)*.5+index*.5,py/(r*2)+.5);
    }
    const broken=(x,y)=>{const a=(Math.atan2(y,x)+Math.PI*2)%(Math.PI*2),rr=Math.hypot(x,y)/r,rough=.045*Math.sin(rr*29.+a*7)+.035*Math.cos(rr*47.);
      return index===0?(rr>.27&&a>1.26+rough&&a<1.60-rough):((rr>.19&&a>.39+rough&&a<.91-rough)||(rr>.36&&a>3.64+rough&&a<4.35-rough));};
    for(let ring=0;ring<rings;ring++)for(let j=0;j<segments;j++){
      const a=ring*(segments+1)+j,b=a+segments+1;
      for(const tri of[[a,a+1,b],[a+1,b+1,b]]){const cx=tri.reduce((sum,id)=>sum+p[id*3],0)/3,cy=tri.reduce((sum,id)=>sum+p[id*3+1],0)/3;if(!broken(cx,cy))indices.push(...tri);}
    }
    // Only exposed fracture boundaries: one merged line batch, no wireframe.
    const edges=new Map();for(let i=0;i<indices.length;i+=3)for(const[a,b]of[[indices[i],indices[i+1]],[indices[i+1],indices[i+2]],[indices[i+2],indices[i]]]){const k=Math.min(a,b)+':'+Math.max(a,b),old=edges.get(k);if(old)old.count++;else edges.set(k,{a,b,count:1});}
    for(const{a,b,count}of edges.values())if(count===1&&Math.min(Math.hypot(p[a*3],p[a*3+1]),Math.hypot(p[b*3],p[b*3+1]))<r*.96){
      for(const id of[a,b])fractureEdges.push(side*21.94,y+p[id*3+1],z+side*p[id*3]);
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
    const mat=new THREE.MeshBasicMaterial({map:atlas,color:index===0?0x847b70:0x71808b,side:THREE.DoubleSide,toneMapped:true});
    const pane=new THREE.Mesh(g,mat);pane.name='cappella-rosone-'+index;pane.position.set(side*21.97,y,z);pane.rotation.y=-side*Math.PI/2;pane.userData.brokenSectors=index===0?1:2;parent.add(pane);panes.push(pane);
    for(const [rr,tube]of [[r+.12,.30],[r-.18,.10]]){
      const rim=new THREE.TorusGeometry(rr,tube,low?3:5,low?40:64);rim.rotateY(-side*Math.PI/2);rim.translate(side*21.89,y,z);stoneParts.push(rim);
    }
    // Narrow stone mullions have real thickness and remain visible in profile.
    for(let j=0;j<10;j++){
      const a=j/10*Math.PI*2,len=r*1.04,cx=Math.cos(a)*r*.49,cy=Math.sin(a)*r*.49,bar=new THREE.BoxGeometry(.11,len,.17);bar.rotateZ(a-Math.PI/2);bar.translate(cx,cy,0);bar.rotateY(-side*Math.PI/2);bar.translate(side*21.86,y,z);stoneParts.push(bar);
    }
    // Fixed, fragmented colour cast. One merged additive batch, no lights.
    for(let j=0;j<13;j++){
      const a=j*.83+index,radius=1.1+(j%4)*.63,cx=side*(15.8-Math.cos(a)*2.5),cz=z+Math.sin(a)*5.5,patch=new THREE.CircleGeometry(radius,5);patch.scale(1,.53,1);patch.rotateX(-Math.PI/2);patch.translate(cx,.009,cz);
      const count=patch.attributes.position.count,color=new THREE.Color(index===0?0x6a2b20:0x294552),colors=[];for(let i=0;i<count;i++)colors.push(color.r,color.g,color.b,i===0?1:0);patch.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));projections.push(patch);
    }
  });
  const frame=new THREE.Mesh(mergeGeometries(stoneParts),stoneMaterial);frame.name='cappella-trafori-rosoni';parent.add(frame);stoneParts.forEach(g=>g.dispose());
  const edgeGeometry=new THREE.BufferGeometry();edgeGeometry.setAttribute('position',new THREE.Float32BufferAttribute(fractureEdges,3));
  const edges=new THREE.LineSegments(edgeGeometry,new THREE.LineBasicMaterial({color:0x555a5a}));edges.name='cappella-fratture-vetro';parent.add(edges);
  const cast=new THREE.Mesh(mergeGeometries(projections),new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.11,depthWrite:false,blending:THREE.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));cast.name='cappella-luce-vetrate';parent.add(cast);projections.forEach(g=>g.dispose());
  return{ready,status,panes};
}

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
  const panes=[],stoneParts=[],projections=[];
  CHAPEL_ROSES.forEach(([side,z,y,r],index)=>{
    const p=[],uv=[],indices=[],segments=low?32:64,rings=low?3:4;
    for(let ring=0;ring<=rings;ring++)for(let j=0;j<=segments;j++){
      const a=j/segments*Math.PI*2,rr=ring/rings*r,px=Math.cos(a)*rr,py=Math.sin(a)*rr;p.push(px,py,0);uv.push((px/(r*2)+.5)*.5+index*.5,py/(r*2)+.5);
      if(ring<rings&&j<segments){const sector=j/segments*64,radial=ring/rings;const missing=index===0?(radial>.35&&sector>=13&&sector<=15):((radial>0&&sector>=4&&sector<=9)||(radial>.35&&sector>=37&&sector<=44));if(!missing){const a0=ring*(segments+1)+j,b=a0+segments+1;indices.push(a0,a0+1,b,a0+1,b+1,b);}}
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
    const mat=new THREE.MeshBasicMaterial({map:atlas,color:index===0?0x756d62:0x64717b,side:THREE.DoubleSide,toneMapped:true});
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
  const cast=new THREE.Mesh(mergeGeometries(projections),new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.11,depthWrite:false,blending:THREE.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));cast.name='cappella-luce-vetrate';parent.add(cast);projections.forEach(g=>g.dispose());
  return{ready,status,panes};
}

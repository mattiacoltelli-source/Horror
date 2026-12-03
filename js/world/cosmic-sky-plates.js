// Baked 2.5D celestial detail: one static batch, one atlas, no lighting or
// procedural work per pixel/frame. Planes keep their orientation in the sky.
import * as THREE from 'three';

export function createCosmicSkyPlates(map,{lowQuality=false}={}){
  const positions=[],uv=[],colours=[],indices=[];
  const radial=new THREE.Vector3(),right=new THREE.Vector3(),up=new THREE.Vector3(),point=new THREE.Vector3();
  const plate=(cell,azimuth,elevation,width,height,tint,roll=0)=>{
    const az=azimuth*Math.PI/180,el=elevation*Math.PI/180,r=roll*Math.PI/180;
    radial.set(Math.cos(el)*Math.cos(az),Math.sin(el),Math.cos(el)*Math.sin(az));
    right.set(-Math.sin(az),0,Math.cos(az));up.crossVectors(right,radial);
    const cr=Math.cos(r),sr=Math.sin(r),start=positions.length/3;
    for(const [x,y,u,v]of [[-1,-1,0,0],[1,-1,1,0],[-1,1,0,1],[1,1,1,1]]){
      const xx=x*width/2,yy=y*height/2;
      point.copy(radial).multiplyScalar(42).addScaledVector(right,xx*cr-yy*sr).addScaledVector(up,xx*sr+yy*cr);
      positions.push(point.x,point.y,point.z);colours.push(...tint);
      uv.push(((cell%4)+u)/4,(1-Math.floor(cell/4)+v)/2);
    }
    indices.push(start,start+1,start+2,start+1,start+3,start+2);
  };
  const clouds=[
    [4,-38,30,31,15,[.72,.76,.93],-26],
    [5,14,54,38,19,[.65,.78,.85],18],
    [6,91,32,31,14,[.7,.58,.55],-31],
    [7,169,41,38,18,[.69,.64,.80],28],
    [5,-116,48,29,19,[.57,.70,.78],-36],
    [4,-175,65,25,14,[.57,.59,.72],12]
  ];
  for(let i=0;i<clouds.length;i++)if(!lowQuality||i%2===0)plate(...clouds[i]);
  // Draw planets last within the batch so their night sides occlude stars and
  // nebulae. Unequal phases and elevations avoid an ornamental row of discs.
  plate(0,-24,34,10.5,10.5,[.82,.88,1]);
  plate(1,39,26,6.6,6.6,[.9,.86,.81]);
  plate(2,-131,23,4.7,4.7,[.60,.70,.78]);
  plate(3,142,51,3.8,3.8,[.68,.64,.60]);
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  geometry.setIndex(indices);geometry.computeBoundingSphere();
  const material=new THREE.MeshBasicMaterial({map,vertexColors:true,transparent:true,opacity:1,alphaTest:.003,depthWrite:false,depthTest:false,fog:false,toneMapped:false});
  const mesh=new THREE.Mesh(geometry,material);mesh.name='cosmo-pianeti-nebulose';mesh.renderOrder=-9;
  mesh.userData.celestial={planets:4,nebulae:lowQuality?3:6,atlasWidth:1024,atlasHeight:512,static:true};
  return mesh;
}

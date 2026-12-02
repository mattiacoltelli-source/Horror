// A local, one-shot sag of the existing wall. All weights and buffers are
// prepared at construction/load time; only five seconds upload vertex data.
import * as THREE from 'three';

const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const SAG = .45;
const strokes = [
  [-2.05, 2.38, 1.65, .16, .10], [-1.32, 2.17, 1.24, .11, .55],
  [-.73, 2.49, 1.82, .14, .27], [-.10, 2.29, 1.45, .22, .76],
  [.55, 2.43, 1.94, .13, .38], [1.19, 2.18, 1.31, .18, .91],
  [1.93, 2.34, 1.59, .12, .19],
];
const skins = [
  [-2.10,2.98,1.35,.83,.03],[-1.18,2.94,1.95,.94,.18],
  [-.17,2.99,2.25,1.10,0],[.94,2.92,1.65,.87,.27],[1.94,2.97,1.90,.82,.12],
];

// Subdivide once, retaining the GLB's UV atlas, normals and bevels. The shared
// source geometry and materials used by the other walls are never mutated.
function subdivide(source) {
  const result = new THREE.BufferGeometry(), arrays = {}, names = Object.keys(source.attributes);
  for (const name of names) arrays[name] = [];
  const n = source.index?.count ?? source.attributes.position.count;
  const point = (i) => source.index ? source.index.getX(i) : i;
  const weights = [[1,0,0],[0,1,0],[0,0,1],[.5,.5,0],[0,.5,.5],[.5,0,.5]];
  for (let i = 0; i < n; i += 3) {
    const ids = [point(i), point(i + 1), point(i + 2)];
    for (const j of [0,3,5,3,1,4,5,4,2,3,4,5]) for (const name of names) {
      const a = source.attributes[name], out = arrays[name], w = weights[j];
      for (let k = 0; k < a.itemSize; k++) out.push(ids.reduce((v, id, q) => v + a.getComponent(id, k) * w[q], 0));
    }
  }
  for (const name of names) result.setAttribute(name, new THREE.Float32BufferAttribute(arrays[name], source.attributes[name].itemSize));
  return result;
}

function dripTexture() {
  // Two small deterministic masks share UV1. The original GLB paint keeps UV0;
  // the overlay is lit with the existing lightweight Lambert shading.
  const size=256,data=new Uint8Array(size*size*4),mask=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const t=1-(y+.5)/size,u=((x%128)+.5)/128,s=u*2-1,k=(y*size+x)*4;
    let hash=(Math.imul(x+41,374761393)+Math.imul(y+17,668265263))>>>0;
    hash=Math.imul(hash^(hash>>>13),1274126177)>>>0;const noise=(hash&255)/255;
    if(x<128){
      const width=.96-.62*smooth(t)+.055*Math.sin(t*12)+.018*Math.sin(t*29);
      const end=.96-.07*Math.abs(s)+.025*Math.sin(s*9);
      const edge=Math.min(width-Math.abs(s),(end-t)*1.3);
      const alpha=smooth(edge*32)*smooth(t/.045);
      const heat=(1-smooth(edge*20))*smooth((t-.05)/.12);
      const crackle=noise>.94?.42:1;
      data[k]=heat*165*crackle;data[k+1]=heat*43*crackle;data[k+2]=heat*5*crackle;data[k+3]=255;
      mask[k]=mask[k+1]=mask[k+2]=255*alpha;mask[k+3]=255;
    }else{
      const tip=t>.87?Math.sqrt(Math.max(0,1-((t-.87)/.13)**2)):1;
      const width=(.34+.3*Math.exp(-(((t-.86)/.13)**2))+.24*(1-smooth(t/.35))+.025*Math.sin(t*18))*tip;
      const alpha=smooth((width-Math.abs(s))*17)*smooth(t/.055);
      data[k]=data[k+1]=data[k+2]=0;data[k+3]=255;
      mask[k]=mask[k+1]=mask[k+2]=255*alpha;mask[k+3]=255;
    }
  }
  const make=(pixels,srgb)=>{const t=new THREE.DataTexture(pixels,size,size,THREE.RGBAFormat);if(srgb)t.colorSpace=THREE.SRGBColorSpace;t.channel=1;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.needsUpdate=true;return t;};
  return{heat:make(data,true),mask:make(mask,false)};
}

export function createMorgueSeep({ group, x = -4.235, z, reduced = false }) {
  const surfaces = [], materials = new Map(), attached = new WeakSet(),sourceUV=[];
  let state = 'idle', age = 0, dwell = 0, wallCount = 0;
  const local = new THREE.Vector3(), origin = new THREE.Vector3(), inverse = new THREE.Matrix4();
  const field = (y, zz) => {
    const dz = zz - z, side = 1 - smooth((Math.abs(dz) - 1.8) / 1.15);
    // The longer bottom falloff keeps the stronger sag monotone: no folding
    // triangles or gaps at the floor, bevels or neighbouring module seams.
    const height = smooth(y / 1.05) * (1 - smooth((y - 2.85) / .15));
    return side * height * (.56 + .23*Math.cos(dz*2.9+(y-1.6)*.85) + .21*Math.cos(dz*5.7-y*.75));
  };
  const register = (mesh, writing = false) => {
    if (attached.has(mesh)) return;
    attached.add(mesh); mesh.updateWorldMatrix(true, false); group.updateWorldMatrix(true, false);
    const transform = new THREE.Matrix4().copy(group.matrixWorld).invert().multiply(mesh.matrixWorld);
    inverse.copy(transform).invert();
    const down = new THREE.Vector3(0, -1, 0).applyMatrix4(inverse).sub(origin.set(0,0,0).applyMatrix4(inverse));
    const geo = writing ? new THREE.PlaneGeometry(mesh.geometry.parameters.width, mesh.geometry.parameters.height, 18, 8) : subdivide(mesh.geometry);
    mesh.geometry = geo;
    const pos = geo.attributes.position, base = pos.array.slice(), weight = new Float32Array(pos.count), delays=new Float32Array(pos.count),scorch=new Float32Array(pos.count);
    pos.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < pos.count; i++) {
      local.fromBufferAttribute(pos,i).applyMatrix4(transform);weight[i]=field(local.y,local.z);
      delays[i]=.8*(1-smooth((local.y-.4)/2.6));scorch[i]=smooth((local.y-1)/1.6)*(1-smooth((Math.abs(local.z-z)-1.8)/1.15));
    }
    let colors = null, baseColors = null;
    if (!writing) {
      baseColors = geo.attributes.color?.array.slice() ?? new Float32Array(pos.count * 3).fill(1);
      colors = new THREE.BufferAttribute(baseColors.slice(), 3).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('color', colors);
      if (!materials.has(mesh.material)) { const mat = mesh.material.clone(); mat.vertexColors = true; materials.set(mesh.material, mat); }
      mesh.material = materials.get(mesh.material);
    }
    geo.computeBoundingBox(); geo.boundingBox.expandByScalar(SAG); geo.computeBoundingSphere(); geo.boundingSphere.radius += SAG;
    surfaces.push({pos,base,weight,down,colors,baseColors,delays,scorch});
  };
  const p=[],uv=[],sourcePoints=[],normals=[],colors=[],index=[],dripBases=[];
  const ribbon=([dz,top,length,width,delay],s,skin,shadow=false)=>{
    const start=p.length/3,columns=skin?4:1,rows=skin?12:8;
    for(let j=0;j<=rows;j++)for(let c=0;c<=columns;c++){
      const f=j/rows,u=c/columns,bend=Math.sin(f*3.8+s)*.04*f;
      const span=(skin?width*(.91+.06*Math.sin(f*6+s)):width*(1.1-.6*f))*(shadow?1.08:1);
      const anchor=shadow?x-.042:skin?x-.035:x,bulge=skin&&!shadow?.036*Math.sin(Math.PI*u)*(.4+.6*f)+.008*smooth((f-.72)/.28):0;
      const front=skin?Math.min(x+.008,anchor+bulge):x,root=Math.min(2.994,top);
      const zz=z+dz+bend+(u-.5)*span+(shadow?.025:0);
      p.push(front,root-length*f,zz);uv.push((skin?.02:.52)+(skin&&s%2?1-u:u)*.46,.01+(1-f)*.98);sourcePoints.push([root-.78*f,zz]);
      const slope=skin&&!shadow?.036*Math.PI*Math.cos(Math.PI*u)*(.4+.6*f)/width:0,n=Math.hypot(1,slope);normals.push(1/n,0,-slope/n);
      const edgeScorch=smooth((Math.abs(u-.5)*2-.35)/.55),shade=shadow?.015:skin?1-.72*edgeScorch-.25*smooth((f-.55)/.45):.035;
      colors.push(shade,shade*(skin?.96:.92),shade*(skin?.90:.85),shadow?.22:skin?.9:1);
      dripBases.push([anchor,front,root,length*f,delay]);
    }
    for(let j=0;j<rows;j++)for(let c=0;c<columns;c++){
      const a=start+j*(columns+1)+c,b=a+columns+1;index.push(a,a+1,b,a+1,b+1,b);
    }
  };
  // Soft contact shadows are part of the same batch, behind the curled skin;
  // they use neither shadow maps nor another rendering pass.
  skins.forEach((s,i)=>ribbon(s,i,true,true));strokes.forEach((s,i)=>ribbon(s,i,false));skins.forEach((s,i)=>ribbon(s,i,true));
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(p,3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(uv.length),2));geometry.setAttribute('uv1',new THREE.Float32BufferAttribute(uv,2));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,4)); geometry.setIndex(index); geometry.computeBoundingSphere();
  // Keep the invisible mesh available to the existing room warmup. No texture
  // creation, shader switches, new objects or lights occur at the trigger.
  const texture=dripTexture();
  const drips = new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({alphaMap:texture.mask,emissiveMap:texture.heat,emissive:0xff8030,emissiveIntensity:0,vertexColors:true,transparent:true,opacity:0,depthWrite:false,alphaTest:.01}));
  drips.name = 'colature-qui-ti-hanno-legato'; drips.renderOrder = 1; group.add(drips);
  const learnPlaster=(root)=>{
    root.traverse(m=>{
      if(!m.isMesh)return;
      if(!drips.material.map){drips.material.map=m.material.map;drips.material.color.copy(m.material.color);drips.material.needsUpdate=true;}
      const transform=new THREE.Matrix4().copy(group.matrixWorld).invert().multiply(m.matrixWorld),g=m.geometry,a=g.attributes.position,b=g.attributes.uv;
      for(let i=0;i<(g.index?.count??a.count);i+=3){
        const ids=[0,1,2].map(j=>g.index?g.index.getX(i+j):i+j),p=ids.map(j=>new THREE.Vector3().fromBufferAttribute(a,j).applyMatrix4(transform));
        const n=new THREE.Vector3().subVectors(p[1],p[0]).cross(new THREE.Vector3().subVectors(p[2],p[0]));
        if(Math.min(...p.map(v=>v.y))<1.5||n.x<1||n.x/n.length()<.995)continue;
        sourceUV.push({p,uv:ids.map(j=>[b.getX(j),b.getY(j)])});
      }
    });
    const target=geometry.attributes.uv;
    for(let i=0;i<sourcePoints.length;i++){
      const[y,zz]=sourcePoints[i];
      for(const{p,uv}of sourceUV){
        const ay=p[1].y-p[0].y,az=p[1].z-p[0].z,by=p[2].y-p[0].y,bz=p[2].z-p[0].z,dy=y-p[0].y,dz=zz-p[0].z,det=ay*bz-by*az;
        if(Math.abs(det)<1e-8)continue;const b=(dy*bz-by*dz)/det,c=(ay*dz-dy*az)/det,a=1-b-c;
        if(Math.min(a,b,c)<-1e-5)continue;
        target.setXY(i,a*uv[0][0]+b*uv[1][0]+c*uv[2][0],a*uv[0][1]+b*uv[1][1]+c*uv[2][1]);break;
      }
    }
    target.needsUpdate=true;
  };
  const setAmount = (time) => {
    for (const s of surfaces) {
      for (let i = 0; i < s.pos.count; i++) {
        const k=i*3,amount=smooth((time-s.delays[i])/(5-s.delays[i])),distance=SAG*s.weight[i]*amount;
        s.pos.array[k] = s.base[k] + s.down.x * distance; s.pos.array[k+1] = s.base[k+1] + s.down.y * distance; s.pos.array[k+2] = s.base[k+2] + s.down.z * distance;
        if (s.colors) for (let c = 0; c < 3; c++) s.colors.array[k+c] = s.baseColors[k+c] * (1-(.32*s.weight[i]+.16*s.scorch[i])*amount);
      }
      s.pos.needsUpdate = true; if (s.colors) s.colors.needsUpdate = true;
    }
  };
  const setDrips = (time) => {
    if (reduced) return;
    const a = geometry.attributes.position;
    for(let i=0;i<a.count;i++){const[anchor,front,top,depth,delay]=dripBases[i],growth=.012+.988*smooth((time-delay)/(5-delay));a.setX(i,anchor+(front-anchor)*growth);a.setY(i,top-depth*growth);}
    a.needsUpdate = true;
  };
  const reset = () => { state = 'idle'; age = dwell = 0; setAmount(0); setDrips(0); drips.material.opacity = 0;drips.material.emissiveIntensity=0; };
  reset();
  return {
    drips,
    get state() { return state; }, get age() { return age; }, get active() { return state === 'flow'; },
    get stats() { return {wallCount,vertices:surfaces.reduce((n,s)=>n+s.pos.count,0),effectVertices:p.length/3,skins:skins.length,dripTriangles:index.length/3,extraDraws:1,texturePixels:2*256*256,reusedPlaster:!!drips.material.map,reduced}; },
    attachWall(root) {
      root.updateWorldMatrix(true,true); group.updateWorldMatrix(true,false);
      const box = new THREE.Box3().setFromObject(root);
      if (box.max.z < z - 2.95 || box.min.z > z + 2.95) return;
      wallCount++;
      learnPlaster(root);
      if (!reduced) root.traverse((m) => { if (m.isMesh) register(m); });
    },
    attachWriting(mesh) { if (!mesh) return; mesh.name = 'scritta-qui-ti-hanno-legato'; mesh.renderOrder = 2; if (!reduced) register(mesh, true); },
    reset,
    update(dt, pos, forward, allowed = true) {
      if (state === 'done') return;
      if (state === 'idle') {
        const dx = x - pos.x, dy = 1.95 - pos.y, dz = z - pos.z, distance = Math.hypot(dx,dy,dz);
        const looking = distance < 7.2 && distance > .15 && (forward.x*dx+forward.y*dy+forward.z*dz)/distance > .86;
        dwell = allowed && wallCount && looking ? dwell + Math.max(0,dt) : 0;
        if (dwell < .35) return;
        state = 'flow'; age = 0;
      }
      age = Math.min(5, age + Math.max(0,dt));
      if (!reduced) { setAmount(age); setDrips(age); }
      drips.material.opacity = .86 * smooth(age/1.25);
      drips.material.emissiveIntensity=reduced?0:.45*Math.sin(Math.PI*age/5)**2;
      if (age >= 5) {state = 'done';drips.material.emissiveIntensity=0;}
    },
  };
}

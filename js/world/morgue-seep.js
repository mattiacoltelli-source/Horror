// Local runoff on one continuous surface. Geometry, masks, source UVs and
// arrival times are prepared once; the five-second episode only updates buffers.
import * as THREE from 'three';
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const SAG=.45,WIDTH=5.6,Y0=.30,HEIGHT=2.694,TW=512,TH=256;

// Unequal sources, branches and shared junctions. Radius is carried in z while
// the curve's x/y describe the wall: these paths are never repeated as sprites.
const RUNOFF=[
 [[-1.35,2.97,.25],[-1.24,2.66,.32],[-1.32,2.25,.19],[-1.28,1.80,.18],[-1.22,1.40,.105],[-1.25,1.03,.07],[-1.20,.65,.065]],
 [[-1.95,2.85,.065],[-1.70,2.60,.08],[-1.30,2.40,.15]],
 [[-1.28,1.90,.07],[-.98,1.65,.045],[-.94,1.35,.035],[-.95,1.04,.03]],
 [[.58,2.86,.14],[.60,2.50,.18],[.68,2.15,.13],[.72,1.75,.09],[.73,1.43,.07],[.74,1.04,.04]],
 [[1.10,2.60,.06],[.92,2.40,.07],[.66,2.20,.13]],
 [[1.75,2.80,.06],[1.79,2.20,.075],[1.76,1.92,.045]],
 [[.71,1.80,.035],[.45,1.60,.025],[.44,1.0,.02],[.45,.65,.02]],
 [[-2.43,2.57,.05],[-2.38,2.30,.075],[-2.41,2.08,.035]],
];
function flowField(){
  const field=new Float32Array(TW*TH);
  const segment=(a,b)=>{
    const r=Math.max(a.z,b.z),loX=Math.max(0,Math.floor((Math.min(a.x,b.x)-r+WIDTH/2)/WIDTH*TW)),hiX=Math.min(TW-1,Math.ceil((Math.max(a.x,b.x)+r+WIDTH/2)/WIDTH*TW));
    const loY=Math.max(0,Math.floor((Math.min(a.y,b.y)-r-Y0)/HEIGHT*TH)),hiY=Math.min(TH-1,Math.ceil((Math.max(a.y,b.y)+r-Y0)/HEIGHT*TH));
    const dx=b.x-a.x,dy=b.y-a.y,length=dx*dx+dy*dy;
    for(let y=loY;y<=hiY;y++)for(let x=loX;x<=hiX;x++){
      const px=(x+.5)/TW*WIDTH-WIDTH/2,py=Y0+(y+.5)/TH*HEIGHT,t=length?clamp(((px-a.x)*dx+(py-a.y)*dy)/length):0;
      const rr=Math.max(.012,a.z+(b.z-a.z)*t),distance=((px-a.x-dx*t)**2+(py-a.y-dy*t)**2)/(rr*rr),value=Math.max(0,1-distance),k=y*TW+x;
      if(value>field[k])field[k]=value;
    }
  };
  for(const path of RUNOFF){const points=new THREE.CatmullRomCurve3(path.map(p=>new THREE.Vector3(...p))).getPoints(32);for(let i=1;i<points.length;i++)segment(points[i-1],points[i]);}
  // Small side channels share the main stain rather than forming another row.
  let seed=3819;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<7;i++){
    const left=i<5,x=(left?-1.35:.65)+(random()-.5)*.8,y=2.1+random()*.65,len=.24+random()*.72,drift=(random()-.5)*.23;
    const a=new THREE.Vector3(x,y,.017+random()*.02),b=new THREE.Vector3(x+drift,y-len,.012+random()*.012);segment(a,b);
  }
  const mask=new Uint8Array(field.length*4),heat=new Uint8Array(mask.length);
  for(let y=0;y<TH;y++)for(let x=0;x<TW;x++){
    const k=y*TW+x,s=x/TW*WIDTH-WIDTH/2,h=Y0+y/TH*HEIGHT;
    let hash=(Math.imul(x+41,374761393)+Math.imul(y+17,668265263))>>>0;hash=Math.imul(hash^(hash>>>13),1274126177)>>>0;const noise=(hash&255)/255;
    const alpha=smooth((field[k]+(noise-.5)*.035-.015)/.6),hot=Math.exp(-((s+1.5)**2/.22+(h-2.66)**2/.14))+.5*Math.exp(-((s-.62)**2/.12+(h-2.55)**2/.09));
    const ember=(1-smooth(field[k]/.55))*hot*(noise>.7?1:.08);
    mask[k*4]=mask[k*4+1]=mask[k*4+2]=255*alpha;mask[k*4+3]=255;
    heat[k*4]=210*ember;heat[k*4+1]=47*ember;heat[k*4+2]=5*ember;heat[k*4+3]=255;
  }
  const texture=(data,srgb)=>{const t=new THREE.DataTexture(data,TW,TH,THREE.RGBAFormat);if(srgb)t.colorSpace=THREE.SRGBColorSpace;t.channel=1;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.needsUpdate=true;return t;};
  const sample=(data,x,y)=>{
    const xx=clamp((x+WIDTH/2)/WIDTH)*(TW-1),yy=clamp((y-Y0)/HEIGHT)*(TH-1),ix=Math.floor(xx),iy=Math.floor(yy),fx=xx-ix,fy=yy-iy;
    const at=(a,b)=>data[Math.min(TH-1,b)*TW+Math.min(TW-1,a)];
    return(at(ix,iy)*(1-fx)+at(ix+1,iy)*fx)*(1-fy)+(at(ix,iy+1)*(1-fx)+at(ix+1,iy+1)*fx)*fy;
  };
  return{field,sample,mask:texture(mask,false),heat:texture(heat,true)};
}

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

export function createMorgueSeep({group,x=-4.235,z,reduced=false}){
  const surfaces=[],materials=new Map(),attached=new WeakSet(),sourceUV=[],flow=flowField();
  let state='idle',age=0,dwell=0,wallCount=0,plasterAnchor=null;
  const local=new THREE.Vector3(),origin=new THREE.Vector3(),inverse=new THREE.Matrix4();
  const lobe=dz=>Math.min(1,Math.exp(-(((dz+1.23)/.78)**2))+.55*Math.exp(-(((dz-.53)/.48)**2))+.12*Math.exp(-(((dz-1.7)/.26)**2)));
  const field=(y,zz)=>smooth(y/1.05)*(1-smooth((y-2.85)/.15))*lobe(zz-z);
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
      delays[i]=.8*(1-smooth((local.y-.4)/2.6));scorch[i]=smooth((local.y-1.2)/1.6)*lobe(local.z-z);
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
  const p=[],uv=[],normals=[],colors=[],index=[],sourcePoints=[],sheet=[];
  const columns=36,rows=20,volume=(s,y)=>.032*smooth(flow.sample(flow.field,s,y));
  for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
    const u=i/columns,v=j/rows,s=(u-.5)*WIDTH,y=Y0+v*HEIGHT,strength=flow.sample(flow.field,s,y);
    const bump=volume(s,y),drag=.09*smooth(strength)*smooth(y/.8)*(1-smooth((y-2.8)/.2));
    const gy=(volume(s,y+.04)-volume(s,y-.04))/.08,gz=(volume(s+.04,y)-volume(s-.04,y))/.08,normal=Math.hypot(1,gy,gz);
    const delay=.12+(2.994-y)*.62+.65*smooth((s+.4)/1.6)+.09*Math.sin(s*1.7+y*.8)**2;
    const scorch=.14*Math.exp(-((s+1.3)**2/.4+(y-2.75)**2/.3)),shade=.96-scorch,anchor=x-.035;
    p.push(anchor+bump,y-drag,z+s);uv.push(u,v);normals.push(1/normal,-gy/normal,-gz/normal);colors.push(shade,shade*.97,shade*.92,1);
    sourcePoints.push([1.66+v*1.32,z+s]);sheet.push({x:anchor,y,z:z+s,bump,drag,gy,gz,delay});
  }
  for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){const a=j*(columns+1)+i,b=a+columns+1;index.push(a,b,a+1,a+1,b,b+1);}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(p,3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3).setUsage(THREE.DynamicDrawUsage));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,4).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(uv.length),2));geometry.setAttribute('uv1',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(index);geometry.computeBoundingSphere();geometry.boundingSphere.radius+=.18;
  const drips=new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({alphaMap:flow.mask,emissiveMap:flow.heat,emissive:0xff8030,emissiveIntensity:0,vertexColors:true,transparent:true,opacity:0,depthWrite:false,alphaTest:.002}));
  drips.name='colature-qui-ti-hanno-legato';drips.renderOrder=1;group.add(drips);
  const learnPlaster=(root)=>{
    if(plasterAnchor===null)plasterAnchor=new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3()).z;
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
      const[y,worldZ]=sourcePoints[i],zz=plasterAnchor+(worldZ-z)*.48;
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
    if(reduced)return;
    const a=geometry.attributes.position,n=geometry.attributes.normal,c=geometry.attributes.color;
    for(let i=0;i<sheet.length;i++){
      const v=sheet[i],progress=smooth((time-v.delay*.45)/(5-v.delay*.45)),visible=smooth((time-v.delay)/1.35);
      a.setXYZ(i,v.x+v.bump*progress,v.y-v.drag*progress,v.z);
      const nx=1,ny=-v.gy*progress,nz=-v.gz*progress,length=Math.hypot(nx,ny,nz);
      n.setXYZ(i,nx/length,ny/length,nz/length);c.setW(i,visible);
    }
    a.needsUpdate=n.needsUpdate=c.needsUpdate=true;
  };
  const reset = () => { state = 'idle'; age = dwell = 0; setAmount(0); setDrips(0); drips.material.opacity = 0;drips.material.emissiveIntensity=0; };
  reset();
  return {
    drips,
    get state() { return state; }, get age() { return age; }, get active() { return state === 'flow'; },
    get stats() { return {wallCount,vertices:surfaces.reduce((n,s)=>n+s.pos.count,0),effectVertices:sheet.length,continuous:true,dripTriangles:index.length/3,extraDraws:1,texturePixels:2*TW*TH,reusedPlaster:!!drips.material.map,reduced}; },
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
      drips.material.opacity = reduced?.6*smooth(age/3):.6;
      drips.material.emissiveIntensity=reduced?0:.28*Math.sin(Math.PI*age/5)**2;
      if (age >= 5) {state = 'done';drips.material.emissiveIntensity=0;}
    },
  };
}

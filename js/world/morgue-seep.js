// Local charred coating: one transparent atlas, shallow relief and floor
// accumulations in a single draw. Image decoding/normal generation happen before
// the room is revealed; the ten-second episode only updates existing buffers.
import * as THREE from 'three';
import { createFireTongues } from './fire-tongues.js';
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const SAG=.18,Y0=-.06,HEIGHT=3.08,CEILING=3.02;
const ATLAS='assets/tex/morgue_charred_melt.webp',NORMAL_WIDTH=512;

// Read once, at preparation time. The small CPU height field also supplies the
// relief, so silhouettes, lighting and the textured folds agree spatially.
function readCoating(image){
  let width,height,data;
  if(image.data){({width,height,data}=image);} // deterministic CPU fixture
  else{
    width=Math.min(NORMAL_WIDTH,image.width);height=Math.round(image.height*width/image.width);
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,width,height);
    data=ctx.getImageData(0,0,width,height).data;
  }
  const heightField=new Float32Array(width*height),normal=new Uint8Array(width*height*4);
  for(let i=0;i<heightField.length;i++){
    const k=i*4,luma=(data[k]*.2126+data[k+1]*.7152+data[k+2]*.0722)/255;
    heightField[i]=data[k+3]/255*(.35+.5*Math.sqrt(luma));
  }
  const at=(x,y)=>heightField[Math.max(0,Math.min(height-1,y))*width+Math.max(0,Math.min(width-1,x))];
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const nx=-(at(x+1,y)-at(x-1,y))*1.3,ny=(at(x,y+1)-at(x,y-1))*1.3,length=Math.hypot(nx,ny,1),k=((height-1-y)*width+x)*4;
    normal[k]=(nx/length*.5+.5)*255;normal[k+1]=(ny/length*.5+.5)*255;normal[k+2]=(1/length*.5+.5)*255;normal[k+3]=255;
  }
  const texture=new THREE.DataTexture(normal,width,height,THREE.RGBAFormat);
  texture.generateMipmaps=true;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.needsUpdate=true;
  const sample=(u,v)=>{
    const x=clamp(u)*(width-1),y=(1-clamp(v))*(height-1),ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;
    return(at(ix,iy)*(1-fx)+at(ix+1,iy)*fx)*(1-fy)+(at(ix,iy+1)*(1-fx)+at(ix+1,iy+1)*fx)*fy;
  };
  // Anchor the upper crust to the ceiling seam rather than displaying the
  // transparent headroom of the atlas as a floating rectangular wall decal.
  const tops=new Float32Array(width).fill(1);
  for(let x=0;x<width;x++)for(let y=0;y<height*.44;y++)if(data[(y*width+x)*4+3]>127){tops[x]=1-(y+.5)/height;break;}
  const top=u=>{const x=clamp(u)*(width-1),i=Math.floor(x),f=x-i;return tops[i]*(1-f)+tops[Math.min(width-1,i+1)]*f;};
  return{texture,sample,top,pixels:width*height};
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

export function createMorgueSeep({group,x=-4.205,z,wallNear=z+6.44,wallFar=z-8.24,reduced=false}){
  const surfaces=[],materials=new Map(),attached=new WeakSet();
  let state='idle',age=0,dwell=0,fireTime=0,residueAge=0,wallCount=0,loaded=false,texturePixels=0;
  const local=new THREE.Vector3(),origin=new THREE.Vector3(),inverse=new THREE.Matrix4();
  const lobe=dz=>Math.min(1,Math.exp(-(((dz+1.85)/.72)**2))+.4*Math.exp(-(((dz-1.1)/.48)**2)));
  const field=(y,zz)=>smooth(y/1.05)*(1-smooth((y-2.85)/.15))*lobe(zz-z);
  const register=(mesh,writing=false)=>{
    if(attached.has(mesh))return;
    attached.add(mesh);mesh.updateWorldMatrix(true,false);group.updateWorldMatrix(true,false);
    const transform=new THREE.Matrix4().copy(group.matrixWorld).invert().multiply(mesh.matrixWorld);
    inverse.copy(transform).invert();
    const down=new THREE.Vector3(0,-1,0).applyMatrix4(inverse).sub(origin.set(0,0,0).applyMatrix4(inverse));
    const geo=writing?new THREE.PlaneGeometry(mesh.geometry.parameters.width,mesh.geometry.parameters.height,18,8):subdivide(mesh.geometry);
    mesh.geometry=geo;
    const pos=geo.attributes.position,base=pos.array.slice(),weight=new Float32Array(pos.count),delays=new Float32Array(pos.count),scorch=new Float32Array(pos.count);
    pos.setUsage(THREE.DynamicDrawUsage);
    for(let i=0;i<pos.count;i++){
      local.fromBufferAttribute(pos,i).applyMatrix4(transform);weight[i]=field(local.y,local.z);
      delays[i]=.8*(1-smooth((local.y-.4)/2.6));scorch[i]=smooth((local.y-1.2)/1.6)*lobe(local.z-z);
    }
    let colors=null,baseColors=null;
    if(!writing){
      baseColors=geo.attributes.color?.array.slice()??new Float32Array(pos.count*3).fill(1);
      colors=new THREE.BufferAttribute(baseColors.slice(),3).setUsage(THREE.DynamicDrawUsage);geo.setAttribute('color',colors);
      if(!materials.has(mesh.material)){const mat=mesh.material.clone();mat.vertexColors=true;materials.set(mesh.material,mat);}
      mesh.material=materials.get(mesh.material);
    }
    geo.computeBoundingBox();geo.boundingBox.expandByScalar(SAG);geo.computeBoundingSphere();geo.boundingSphere.radius+=SAG;
    surfaces.push({pos,base,weight,down,colors,baseColors,delays,scorch});
  };
  const p=[],uv=[],normals=[],colors=[],index=[],sheet=[],span=wallNear-wallFar;
  const flowChannels=[],flowChannelByZ=new Map();
  // Neighbouring strands share a smooth timing field, not a random delay per
  // vertex. A small creep precedes each heavier release. All curves are
  // monotone and meet the original pose at five flow seconds (ten real ones).
  // Profiles are prepared once; each column evaluates its curve only once/frame.
  const flowChannel=zz=>{
    const key=zz.toFixed(5);
    if(flowChannelByZ.has(key))return flowChannelByZ.get(key);
    const dz=zz-z,a=.5+.5*Math.sin(dz*.71+Math.sin(dz*.31+1.4)*1.6),b=.5+.5*Math.sin(dz*1.83+.8);
    const channel={delay:.04+.72*a,first:.16+.16*b,knee:.26+.11*a,release:.39+.17*b,progress:0};
    flowChannels.push(channel);flowChannelByZ.set(key,channel);return channel;
  };
  // Wall/front occupies the top 74% of the atlas; the separated bottom islands
  // are laid horizontally. Unequal, partly overlapping spans vary the same
  // atlas instead of stretching one repeat across the full fifteen-metre wall.
  const addSurface=({columns,rows,pool=false,cx=x,cz=z,width,depth=HEIGHT,u0=0,u1=1,v0=.265,v1=1,flip=false,shade=1})=>{
    const offset=sheet.length;
    for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
      const u=i/columns,v=j/rows,s=(u-.5)*width;
      const xx=pool?cx+(v-.5)*depth:cx,yy=pool?.015:Y0+v*depth,zz=cz+s;
      const tu=flip?u0+u*(u1-u0):u1-u*(u1-u0),tv=v0+v*(v1-v0);
      p.push(xx,yy,zz);uv.push(tu,tv);normals.push(pool?0:1,pool?1:0,0);colors.push(shade,shade,shade,reduced?1:0);
      sheet.push({x:xx,y:yy,z:zz,cx,cz,pool,u:tu,v:tv,relief:0,delay:3.75,flow:pool?null:flowChannel(zz)});
    }
    for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
      const a=offset+j*(columns+1)+i,b=a+columns+1;
      if(pool)index.push(a,a+1,b,a+1,b+1,b);else index.push(a,b,a+1,a+1,b,b+1);
    }
  };
  const boundaries=[0,.32,.68,1],panels=[];
  for(let i=0;i<3;i++){
    const near=wallNear-span*boundaries[i]+(i?.10:0),far=wallNear-span*boundaries[i+1]-(i<2?.10:0),cz=(near+far)/2,width=near-far;
    panels.push({cz,width});addSurface({columns:i===1?32:26,rows:20,cz,width,flip:i!==1,u0:i===2?.07:0,u1:i===0?.91:1,shade:i===1?1:.84});
  }
  for(let i=0;i<3;i++)addSurface({columns:14,rows:6,pool:true,cx:i===1?-3.67:-3.81,cz:panels[i].cz+(i===1?-.7:.55),width:i===1?3.3:2.6,depth:i===1?1.04:.75,u0:.30,u1:1,v0:0,v1:.247,flip:i===0});
  addSurface({columns:8,rows:4,pool:true,cx:-3.84,cz:z+1.35,width:1.25,depth:.68,u0:0,u1:.285,v0:0,v1:.247});
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(p,3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,4).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(index);geometry.computeBoundingSphere();geometry.boundingSphere.radius+=.35;
  const material=new THREE.MeshPhongMaterial({color:0xb0aaa2,specular:0x1d1b18,shininess:42,normalScale:new THREE.Vector2(.5,.5),emissive:0x24201b,emissiveIntensity:.3,vertexColors:true,transparent:true,opacity:0,depthWrite:false,alphaTest:.008});
  const drips=new THREE.Mesh(geometry,material);drips.name='colature-qui-ti-hanno-legato';drips.renderOrder=3;group.add(drips);
  const fireAnchors=[],firePhases=[],fireShapes=[],fireOnsets=[];
  const hot=(zz,y,w,h,onset,outset=.06)=>{fireAnchors.push(x+outset,y,zz);fireShapes.push(w,h);firePhases.push(firePhases.length*2.39996);fireOnsets.push(onset);};
  // Isolated burns and uneven pairs sit on opaque folds of the three atlas
  // spans. Unequal gaps, heights and arrival times avoid a row of candles.
  for(const [along,y,w,h,onset] of [
    [.10,2.77,.125,.13,.85],[.145,2.14,.09,.18,2.2],
    [.405,2.59,.105,.155,1.35],[.43,1.83,.135,.14,2.85],
    [.735,2.36,.095,.175,1.85],[.91,2.68,.115,.16,1.1],
    [.066,2.86,.05,.024,.32],[.128,2.42,.09,.033,1.55],
    [.29,2.74,.07,.042,.97],[.397,2.67,.10,.026,1.14],
    [.414,2.89,.06,.035,.43],[.571,2.65,.08,.028,1.16],
    [.753,1.96,.11,.041,2.9],[.78,2.54,.055,.022,1.58],
    [.918,2.82,.095,.037,.66]
  ])hot(wallNear-along*span,y,w,h,onset);
  hot(panels[0].cz+.28,.035,.15,.025,4.0,.25);
  hot(panels[1].cz-1.22,.035,.10,.04,4.28,.46);
  hot(panels[2].cz+.70,.035,.18,.03,4.12,.31);
  const fire=createFireTongues({anchors:fireAnchors,phases:firePhases,shapes:fireShapes,onsets:fireOnsets,reduced,heightScale:1,burstHeight:.035,sway:.018,hideWhenDark:false,name:'braci-parete-obitorio'});
  fire.flames.renderOrder=4;group.add(fire.flames);fire.setBrightness(0);fire.setAge(0);
  const setAmount=time=>{
    for(const s of surfaces){
      for(let i=0;i<s.pos.count;i++){
        const k=i*3,amount=smooth((time-s.delays[i])/(5-s.delays[i])),distance=SAG*s.weight[i]*amount;
        s.pos.array[k]=s.base[k]+s.down.x*distance;s.pos.array[k+1]=s.base[k+1]+s.down.y*distance;s.pos.array[k+2]=s.base[k+2]+s.down.z*distance;
        if(s.colors)for(let c=0;c<3;c++)s.colors.array[k+c]=s.baseColors[k+c]*(1-(.24*s.weight[i]+.18*s.scorch[i])*amount);
      }
      s.pos.needsUpdate=true;if(s.colors)s.colors.needsUpdate=true;
    }
  };
  const setDrips=time=>{
    const a=geometry.attributes.position,c=geometry.attributes.color;
    for(let i=0;i<flowChannels.length;i++){
      const channel=flowChannels[i];
      const u=clamp((time-channel.delay)/(5-channel.delay));
      channel.progress=.14*u+.86*(channel.first*smooth(u/channel.knee)+(1-channel.first)*smooth((u-channel.release)/(1-channel.release)));
    }
    for(let i=0;i<sheet.length;i++){
      const v=sheet[i],progress=reduced?1:v.pool?smooth((time-v.delay)/(5-v.delay)):v.flow.progress,visible=reduced?1:(v.pool?progress:smooth(time/.45));
      if(v.pool){
        const spread=.55+.45*progress;
        a.setXYZ(i,v.cx+(v.x-v.cx)*spread,v.y+v.relief*progress,v.cz+(v.z-v.cz)*spread);
      }else{
        // Every column starts at the ceiling: its entire silhouette lengthens
        // downwards, rather than fading already-extended strips into place.
        a.setXYZ(i,v.x+v.relief*progress,CEILING+(v.y-CEILING)*progress,v.z);
      }
      c.setW(i,visible);
    }
    a.needsUpdate=c.needsUpdate=true;
  };
  const reset=()=>{state='idle';age=dwell=fireTime=residueAge=0;if(!reduced){setAmount(0);setDrips(0);}material.opacity=0;fire.setAge(0);fire.setBrightness(0);fire.flames.visible=drips.visible;fire.update(0);};
  // A missing/undecodable image disables this optional coating, never the room.
  const ready=new Promise(resolve=>{
    const fail=()=>{drips.visible=fire.flames.visible=false;resolve(false);};
    try{
      new THREE.TextureLoader().load(ATLAS,texture=>{
        try{
          const coating=readCoating(texture.image);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=globalThis.__lowQ?1:2;
          material.map=material.emissiveMap=texture;material.normalMap=coating.texture;material.needsUpdate=true;
          texturePixels=texture.image.width*texture.image.height+coating.pixels;
          const uv=geometry.attributes.uv;
          for(let i=0;i<sheet.length;i++){
            const v=sheet[i];if(!v.pool)v.v=.265+(v.v-.265)/.735*(coating.top(v.u)-.265);
            v.relief=coating.sample(v.u,v.v)*(v.pool?.045:.085);uv.setXY(i,v.u,v.v);
          }
          uv.needsUpdate=true;
          setDrips(0);loaded=true;resolve(true);
        }catch{texture.dispose();fail();}
      },undefined,fail);
    }catch{fail();}
  });
  reset();
  return{
    drips,fire,ready,
    get state(){return state;},get age(){return age;},get active(){return state==='flow';},
    get stats(){return{wallCount,vertices:surfaces.reduce((n,s)=>n+s.pos.count,0),effectVertices:sheet.length,dripTriangles:index.length/3,extraDraws:2,texturePixels,pools:4,flames:6,embers:12,wallLength:span,loaded,reduced};},
    attachWall(root){
      root.updateWorldMatrix(true,true);group.updateWorldMatrix(true,false);
      const box=new THREE.Box3().setFromObject(root);if(box.max.z<wallFar||box.min.z>wallNear)return;
      wallCount++;if(!reduced&&box.max.z>=z-2.95&&box.min.z<=z+2.95)root.traverse(m=>{if(m.isMesh)register(m);});
    },
    attachWriting(mesh){if(!mesh)return;mesh.name='scritta-qui-ti-hanno-legato';mesh.renderOrder=2;if(!reduced)register(mesh,true);},
    reset,
    update(dt,pos,forward,allowed=true){
      if(!loaded)return;
      if(state!=='idle'&&!reduced){fireTime+=Math.max(0,dt);fire.update(fireTime);}
      if(state==='done'){
        if(residueAge<.4){residueAge=Math.min(.4,residueAge+Math.max(0,dt));fire.setBrightness(.7*smooth(residueAge/.4));}
        return;
      }
      if(state==='idle'){
        const dx=x-pos.x,dy=1.95-pos.y,dz=z-pos.z,distance=Math.hypot(dx,dy,dz);
        const looking=distance<7.2&&distance>.15&&(forward.x*dx+forward.y*dy+forward.z*dz)/distance>.86;
        dwell=allowed&&wallCount&&looking?dwell+Math.max(0,dt):0;
        if(dwell<.35)return;state='flow';age=0;
      }
      age=Math.min(10,age+Math.max(0,dt));
      const flowAge=age*.5;
      if(!reduced){setAmount(flowAge);setDrips(flowAge);}
      material.opacity=reduced?smooth(flowAge/3):1;
      fire.setAge(flowAge); // Residual fire starts only once the wall has settled.
      if(age>=10)state='done';
    },
  };
}

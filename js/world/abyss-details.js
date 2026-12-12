// Static detail for the existing bridge: one shared rim/crack draw, one
// starfield and five instanced fragments. No new texture, light or simulation.
import * as THREE from 'three';
import { Builder } from './tunnel.js';
import { createStellarMaterial } from './cosmic-stars.js';

const noise=(x,z)=>{const v=Math.sin(x*12.9898+z*7.233)*43758.5453;return v-Math.floor(v);};

export function addAbyssRim(builder,{width,start,end,halfWidth,breaks=[]}){
  const thickness=.22,low=[.006,.007,.010],upper=[.062,.073,.090],middle=[.029,.033,.039];
  const face=(points,uv,colours,wanted)=>{
    const p=points.map(a=>new THREE.Vector3(...a));
    const normal=p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).normalize();
    if(normal.dot(new THREE.Vector3(...wanted))<0)normal.negate();
    builder.quad('edge',points,uv,colours,normal.toArray());
  };
  const edge=(a,b,normal)=>{
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]),steps=Math.ceil(length/.7);
    const row=t=>{
      const x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t,n=noise(x,z),chip=.013+n*.015;
      return {top:[x,0,z],bevel:[x-normal[0]*chip,-.022-n*.022,z-normal[2]*chip],bottom:[x-normal[0]*.012,-thickness,z-normal[2]*.012],n};
    };
    for(let i=0;i<steps;i++){
      const a0=row(i/steps),a1=row((i+1)/steps),uv=(p,s)=>[s/1.6,p[1]/1.6];
      const colour=(rgb,n)=>rgb.map(v=>v*(.76+.30*n));
      face([a0.top,a1.top,a1.bevel,a0.bevel],[uv(a0.top,i*length/steps),uv(a1.top,(i+1)*length/steps),uv(a1.bevel,(i+1)*length/steps),uv(a0.bevel,i*length/steps)],
        [colour(upper,a0.n),colour(upper,a1.n),colour(middle,a1.n),colour(middle,a0.n)],normal);
      face([a0.bevel,a1.bevel,a1.bottom,a0.bottom],[uv(a0.bevel,i*length/steps),uv(a1.bevel,(i+1)*length/steps),uv(a1.bottom,(i+1)*length/steps),uv(a0.bottom,i*length/steps)],
        [colour(middle,a0.n),colour(middle,a1.n),low,low],normal);
    }
  };
  for(const[x,n]of[[-width/2,1],[width/2,-1]])edge([x,start],[x,end],[n,0,0]);
  for(const[z,n]of[[start,-1],[end,1]])for(const[a,b]of[[-width/2,-halfWidth],[halfWidth,width/2]])edge([a,z],[b,z],[0,0,n]);
  if(!breaks.length){
  for(const[x,n]of[[-halfWidth,-1],[halfWidth,1]])edge([x,start],[x,end],[n,0,0]);
  const under=[[-halfWidth,-thickness,start],[halfWidth,-thickness,start],[halfWidth,-thickness,end],[-halfWidth,-thickness,end]];
  builder.quad('edge',under,under.map(p=>[p[0]/1.6,p[2]/1.6]),under.map(()=>low),[0,-1,0]);
  }else{
    // The bottom of the surviving walkway must have the same real openings
    // as its top. A single uncut underside used to span the jump gaps.
    for(const [x,n,rowIndex]of[[-halfWidth,-1,0],[halfWidth,1,breaks[0].points.length-1]]){
      let from=start;
      for(const gap of breaks){const row=gap.points[rowIndex];edge([x,from],[x,row[1]],[n,0,0]);from=row[2];}
      edge([x,from],[x,end],[n,0,0]);
    }
    for(const gap of breaks)for(let i=0;i<gap.points.length-1;i++){
      const a=gap.points[i],b=gap.points[i+1];edge([a[0],a[1]],[b[0],b[1]],[0,0,-1]);edge([b[0],b[2]],[a[0],a[2]],[0,0,1]);
    }
    for(let i=0;i<breaks[0].points.length-1;i++){
      const x0=breaks[0].points[i][0],x1=breaks[0].points[i+1][0];let za=start,zb=start;
      const under=(a,b)=>{const points=[[x0,-thickness,za],[x1,-thickness,zb],[x1,-thickness,b],[x0,-thickness,a]];builder.quad('edge',points,points.map(p=>[p[0]/1.6,p[2]/1.6]),points.map(()=>low),[0,-1,0]);};
      for(const gap of breaks){under(gap.points[i][1],gap.points[i+1][1]);za=gap.points[i][2];zb=gap.points[i+1][2];}
      under(end,end);
    }
  }
}

export function addAbyssCracks(builder,{width,start,end}){
  // Thin tapered ribbons sit just in front of the existing masonry. Floor
  // roots remain outside the moving wings, so they never float over a hole.
  const ribbon=(path,normal,baseWidth)=>{
    const n=new THREE.Vector3(...normal),points=path.map(p=>new THREE.Vector3(...p));
    for(let i=0;i<points.length-1;i++){
      const a=points[i],b=points[i+1],side=b.clone().sub(a).cross(n).normalize();
      const wa=baseWidth*(1-i/(points.length-.2)),wb=baseWidth*(1-(i+1)/(points.length-.2));
      const corners=[a.clone().addScaledVector(side,wa),b.clone().addScaledVector(side,wb),b.clone().addScaledVector(side,-wb),a.clone().addScaledVector(side,-wa)].map(v=>v.toArray());
      const uv=corners.map(p=>normal[1]?[p[0]/1.6,p[2]/1.6]:[p[2]/1.6,p[1]/1.6]);
      const c=[.012,.011,.010];builder.quad('edge',corners,uv,corners.map(()=>c),normal);
    }
  };
  for(const side of [-1,1])for(const[z,dir]of[[start+.24,1],[end-.24,-1]]){
    const x=side*(width/2-.009),sign=side*dir;
    const wall=[[x,.009,z],[x,.22,z+.075*sign],[x,.47,z-.10*sign],[x,.68,z-.055*sign],[x,.94,z+.065*sign],[x,1.12,z+.025*sign]];
    ribbon(wall,[-side,0,0],.020);
    ribbon([wall[2],[x,.59,z+.12*sign],[x,.73,z+.17*sign]],[-side,0,0],.010);
    ribbon([[x,.007,z],[side*(width/2-.34),.007,z+dir*.06],[side*(width/2-.69),.007,z+dir*.015],[side*(width/2-1.02),.007,z-dir*.16]],[0,1,0],.016);
  }
}

export function createAbyssStars({lowQuality=false}={}){
  const count=lowQuality?350:700,positions=[],colours=[],sizes=[],glyphs=[];
  const clusters=[[-2.65,-.70],[.45,-.90],[1.85,-.60]],distant=lowQuality?1:2;
  let seed=1793;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<count;i++){
    let az,ny,size,kind=0;
    if(i%4===0){const[a,e]=clusters[Math.floor(random()*clusters.length)];az=a+(random()+random()-1)*.25;ny=Math.sin(e+(random()+random()-1)*.16);}
    else{az=random()*Math.PI*2;ny=-.15-.85*random();}
    if(i>=count-distant){az=[-2.35,-.65][i-(count-distant)];ny=-.70;}
    const radius=14+18*random(),r=Math.sqrt(1-ny*ny),light=.24+.68*Math.pow(random(),3),t=random();
    const rgb=t<.10?[1,.88,.70]:t<.34?[.83,.68,1]:[.70,.85,1];
    size=.60+Math.pow(random(),3)*.80;
    if(i%43===0)size=2.6+random();
    if(i>=count-distant){size=14+random()*4;kind=1;}
    positions.push(radius*r*Math.cos(az),-.9+radius*ny,radius*r*Math.sin(az));
    colours.push(...rgb.map(v=>v*(kind?.10:light)));sizes.push(size);glyphs.push(kind,random()*Math.PI);
  }
  const geometry=new THREE.BufferGeometry();
  for(const[name,array,n]of[['position',positions,3],['color',colours,3],['aSize',sizes,1],['aGlyph',glyphs,2]])geometry.setAttribute(name,new THREE.Float32BufferAttribute(array,n));
  geometry.computeBoundingSphere();
  const stars=new THREE.Points(geometry,createStellarMaterial({size:2.4,opacity:0}));stars.name='abisso-stelle';
  stars.userData.celestial={points:count,clusters:clusters.length,distantGalaxies:distant};return stars;
}

export function createAbyssFragments(map,{lowQuality=false}={}){
  const b=new Builder(),polygon=[[-.56,-.32],[-.32,-.51],[.48,-.17],[.22,.42],[-.44,.14]],top=polygon.map(([x,z])=>[x,0,z]),bottom=polygon.map(([x,z])=>[x,-.22*(.72+.28*noise(x,z)),z]);
  // An asymmetric broken slab with an uneven underside, sixteen triangles.
  const bucket=b.bucket('stone');
  const triangle=(p,n,c,uv)=>{const a=new THREE.Vector3(...p[0]),cross=new THREE.Vector3(...p[1]).sub(a).cross(new THREE.Vector3(...p[2]).sub(a));const order=cross.dot(new THREE.Vector3(...n))>=0?[0,1,2]:[0,2,1];for(const i of order){bucket.p.push(...p[i]);bucket.n.push(...n);bucket.u.push(...uv[i]);bucket.c.push(...c);}};
  for(let i=1;i<polygon.length-1;i++){
    for(const[row,n,c]of[[top,[0,1,0],[.12,.14,.17]],[bottom,[0,-1,0],[.008,.010,.014]]]){
      const p=[row[0],row[i],row[i+1]];triangle(p,n,c,p.map(a=>[a[0]/1.6,a[2]/1.6]));
    }
  }
  for(let i=0;i<polygon.length;i++){
    const j=(i+1)%polygon.length,dx=polygon[j][0]-polygon[i][0],dz=polygon[j][1]-polygon[i][1],n=new THREE.Vector3(dz,0,-dx).normalize().toArray();
    b.quad('stone',[top[i],top[j],bottom[j],bottom[i]],[[0,0],[1,0],[1,.22],[0,.22]],[[.055,.058,.065],[.05,.052,.059],[.01,.012,.017],[.01,.012,.017]],n);
  }
  const geometry=b.build({stone:null}).children[0].geometry,material=new THREE.MeshBasicMaterial({map,vertexColors:true,fog:false,toneMapped:false});
  const fragments=new THREE.InstancedMesh(geometry,material,lowQuality?3:5),pose=new THREE.Object3D();
  const placements=[[-4.4,-2.65,0,1,.62,.10,-.3,.16],[4,-3.6,.2,1.1,.68,-.18,.6,-.12],[-6.3,-5.6,-4.8,.86,.61,.22,-.8,.18],[7.5,-7.8,-2.2,.69,.50,-.25,.4,.2],[-8.5,-10.2,3.8,.52,.42,.18,-.2,-.12]];
  for(let i=0;i<fragments.count;i++){
    const[x,y,z,sx,sz,rx,ry,rz]=placements[i];pose.position.set(x,y,z);pose.scale.set(sx,.68+i*.07,sz);pose.rotation.set(rx,ry,rz);pose.updateMatrix();fragments.setMatrixAt(i,pose.matrix);
  }
  fragments.instanceMatrix.needsUpdate=true;fragments.computeBoundingSphere();fragments.name='abisso-frammenti-sospesi';fragments.visible=false;return fragments;
}

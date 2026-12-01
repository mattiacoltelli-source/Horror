// Static celestial detail in the existing single Points draw. No texture,
// simulation, time uniform or per-frame buffer update is needed.
import * as THREE from 'three';

export function createCosmicStars({lowQuality=false}={}){
  const count=lowQuality?1400:3500,positions=[],colours=[],sizes=[],glyphs=[];
  let seed=3817;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const radians=d=>d*Math.PI/180;
  const direction=(az,el)=>new THREE.Vector3(Math.cos(el)*Math.cos(az),Math.sin(el),Math.cos(el)*Math.sin(az));
  const clusters=[[-55,35],[90,48],[-145,29],[156,57],[18,72]];
  const galaxies=[[-52,53],[107,24],[168,42],[-142,19],[73,68]],distant=lowQuality?3:5;
  for(let i=0;i<count;i++){
    let d,size,colour,kind=0;
    const rotation=random()*Math.PI;
    if(i>=count-distant){
      const [az,el]=galaxies[i-(count-distant)];d=direction(radians(az),radians(el));
      size=11+random()*7;colour=[.14,.16,.20];kind=1;
    }else{
      if(i%6===0){
        const [az,el]=clusters[Math.floor(random()*clusters.length)];
        d=direction(radians(az)+(random()+random()+random()-1.5)*.18,radians(el)+(random()+random()+random()-1.5)*.12);
      }else{
        const az=random()*Math.PI*2,y=-.04+random()*1.04,r=Math.sqrt(1-y*y);d=new THREE.Vector3(r*Math.cos(az),y,r*Math.sin(az));
      }
      let light=.16+Math.pow(random(),5)*.64;size=.55+Math.pow(random(),3)*1.3;
      if(i%173===0){size=5.5+random()*3;light=.8+random()*.2;}
      else if(i%41===0){size=2.6+random()*1.5;light=.45+random()*.30;}
      const temperature=random();
      const rgb=temperature<.18?[1,.77+random()*.14,.55+random()*.16]:temperature<.36?[.65+random()*.12,.81+random()*.12,1]:[.91+random()*.09,.94+random()*.06,1];
      colour=rgb.map(v=>v*light);
    }
    positions.push(d.x*46,d.y*46,d.z*46);colours.push(...colour);sizes.push(size);glyphs.push(kind,rotation);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  geometry.setAttribute('aSize',new THREE.Float32BufferAttribute(sizes,1));
  geometry.setAttribute('aGlyph',new THREE.Float32BufferAttribute(glyphs,2));
  const stars=new THREE.Points(geometry,createStellarMaterial());stars.frustumCulled=false;stars.renderOrder=-12;stars.name='cosmo-stelle';
  stars.userData.celestial={points:count,clusters:clusters.length,distantGalaxies:distant};
  return stars;
}

// Shared by the original planet sky and the warehouse's smaller starfield.
export function createStellarMaterial({size=1.25,opacity=1}={}){
  const material=new THREE.PointsMaterial({size,opacity,sizeAttenuation:false,vertexColors:true,transparent:true,alphaTest:.003,blending:THREE.AdditiveBlending,depthWrite:false,fog:false,toneMapped:false});
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float aSize;attribute vec2 aGlyph;varying vec3 vCelestial;')
      .replace('gl_PointSize = size;','gl_PointSize = size * aSize;\nvCelestial = vec3(aGlyph, gl_PointSize);');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vCelestial;')
      .replace('#include <map_particle_fragment>',`#include <map_particle_fragment>
        vec2 q=gl_PointCoord-.5;float mask;
        if(vCelestial.x>.5){
          float c=cos(vCelestial.y),s=sin(vCelestial.y);vec2 p=mat2(c,-s,s,c)*q;
          float r=dot(p*vec2(2.2,6.0),p*vec2(2.2,6.0));
          mask=exp(-r*6.0)*.75+exp(-r*1.1)*.20;
        }else if(vCelestial.z<2.2){mask=1.0;}
        else{
          float r=dot(q,q);
          mask=min(1.0,exp(-r*65.0)+exp(-r*13.0)*.14
            +exp(-abs(q.x)*65.0-abs(q.y)*7.0)*.12+exp(-abs(q.y)*65.0-abs(q.x)*7.0)*.12);
        }
        diffuseColor.a*=mask;`);
  };
  material.customProgramCacheKey=()=> 'cosmic-static-stellar-detail-v1';
  return material;
}

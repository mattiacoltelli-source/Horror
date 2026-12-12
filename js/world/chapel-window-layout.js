import * as THREE from 'three';
import { WINDOW_PROFILES } from './chapel-window-profiles.js';

// Matching silhouettes are used by the glazing, deep reveals and wall shell.
// Rear bays flank the apse. Two distinct front bays sit above the low reliefs.
export const CHAPEL_SIDE_WINDOWS=[
 {id:'cursed',texture:'cursed-glass',side:-1,x:-22.28,y:10.8,z:-859,width:20/3,height:20,energy:.54},
 {id:'angel',texture:'angel-glass',side:1,x:22.28,y:10.8,z:-859,width:20*465/1024,height:20,energy:.32},
 {id:'chained',texture:'chained-angel-glass',side:-1,x:-22.28,y:10.8,z:-811.5,width:20*385/1024,height:20,energy:.36},
 {id:'procession',texture:'procession-glass',side:1,x:22.28,y:10.8,z:-811.5,width:20*385/1024,height:20,energy:.36},
];
export function chapelGlassShape(spec,inset=0,wall=false){
 const points=WINDOW_PROFILES[spec.id],shape=new THREE.Shape(),w=spec.width-2*inset,h=spec.height-2*inset;
 points.forEach(([u,v],i)=>{const x=u*w+(wall?spec.side*(spec.z+836):0),y=inset+v*h+(wall?spec.y:0);i?shape.lineTo(x,y):shape.moveTo(x,y);});shape.closePath();return shape;
}
// Where a raised horizontal course meets the curved reveal, stop it at the
// actual outer arch rather than leaving a rectangular gap around the bay.
export function chapelGlassCourseCut(spec,height,halfHeight=.20){
 const points=WINDOW_PROFILES[spec.id].map(([u,v])=>[u*(spec.width+.44),spec.y-.22+v*(spec.height+.44)]),cross=[];
 for(const y of[height-halfHeight,height,height+halfHeight])for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length];if((a[1]<=y&&b[1]>y)||(b[1]<=y&&a[1]>y))cross.push(spec.z+spec.side*(a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1])));
 }
 return cross.length?[Math.min(...cross)-.035,Math.max(...cross)+.035]:null;
}

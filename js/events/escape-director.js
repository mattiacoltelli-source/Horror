import * as THREE from 'three';

const smooth=(a,b,t)=>THREE.MathUtils.smoothstep(t,a,b);
// One continuous first-person rig. Shots use the real, prepared architecture;
// no render target, camera cut, extra scene or screen-space effect is needed.
export function createEscapeDirector({camera,player,art,z0,reduced=false}){
 const target=new THREE.Vector3(),delta=new THREE.Vector3(),q=new THREE.Quaternion(),current=new THREE.Quaternion(),deathStart=new THREE.Quaternion(),cosmic=new THREE.Quaternion(),e=new THREE.Euler(0,0,0,'YXZ');
 const aim=(x,y,z)=>{target.set(x,y,z0-z);delta.copy(target).sub(camera.position);q.setFromEuler(e.set(Math.atan2(delta.y,Math.hypot(delta.x,delta.z)),Math.atan2(-delta.x,-delta.z),0));};
 const apply=(dt,roll,fov)=>{const angle=current.angleTo(q),blend=Math.min(1-Math.exp(-dt*(reduced?4:5.5)),(reduced?1.1:1.9)*dt/Math.max(.001,angle));current.slerp(q,blend);e.setFromQuaternion(current,'YXZ');player.pitch=e.x;player.yaw=e.y;e.z=reduced?0:roll;camera.quaternion.setFromEuler(e);player.forward.set(0,0,-1).applyQuaternion(camera.quaternion);if(Math.abs(camera.fov-fov)>.02){camera.fov=fov;camera.updateProjectionMatrix();}};
 return{
  start(){current.copy(camera.quaternion);},
  beginFall(){deathStart.copy(camera.quaternion);},
  update(s,dt){
   const id=s.stage.id,u=Math.min(1,s.elapsed/s.stage.duration),running=!s.stage.action&&!s.stage.height;
   camera.position.copy(player.pos);
   if(!reduced&&running)camera.position.y+=Math.sin(s.realAge*12)*.005*Math.min(1,player.speedNow/2);
   switch(id){
    case 'warning':aim(0,5.9,9.15);break;
    case 'approach':aim(0,2.4,10.4);break;
    case 'duck':aim(0,.95,10.8);break;
    case 'under-beam':aim(0,.9,12.4);break;
    case 'approach-gap':case 'jump':aim(0,-.8,12.3);break;
    case 'first-flight':{const v=smooth(.3,1,u);aim(-1.3*(1-v),THREE.MathUtils.lerp(-1.5,1.3,v),13.6);break;}
    case 'revelation':{const v=smooth(.10,.72,u);aim(THREE.MathUtils.lerp(-2.8,-.52,v),THREE.MathUtils.lerp(-4,6.6,v),15.9);break;}
    case 'impossible-run':aim(-.52,art.obstacle.position.y+.45,16);break;
    case 'avoid-right':case 'past-left-debris':aim(.7,1.2,19);break;
    case 'approach-left':aim(.52,art.rightObstacle.position.y+.45,18.75);break;
    case 'avoid-left':case 'past-right-debris':aim(-.7,1.2,21.5);break;
    case 'last-run':case 'last-jump':aim(-.3,-1.2,21.4);break;
    case 'last-flight':aim(-.25,THREE.MathUtils.lerp(-2.4,1.35,smooth(.25,1,u)),24);break;
    default:aim(0,1.55,27);break;
   }
   const bank=id==='past-left-debris'?-.02*Math.sin(u*Math.PI):id==='past-right-debris'?.02*Math.sin(u*Math.PI):0;
   // A stable lens avoids five repeated zoom/brake pulses at the QTE cuts.
   const fov=reduced?68:76;
   apply(dt,bank,camera.fov+(fov-camera.fov)*(1-Math.exp(-dt*8)));
  },
  fall(s,dt){
   camera.position.copy(player.pos);const t=s.deathAge;
   aim(0,1,15);q.slerp(cosmic.setFromEuler(e.set(-.12,.28,0)),smooth(3.4,6.4,t));
   if(t<.7)q.slerpQuaternions(deathStart,q,smooth(0,.7,t));
   apply(dt,.10*Math.sin(t*.8)*(1-smooth(3.8,6,t)),reduced?68:80-8*smooth(1.5,5,t));
  },
 };
}

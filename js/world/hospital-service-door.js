// Only the two static service doors in the ward. Narrative doors elsewhere keep
// their own models, sounds and openings. One-metre leaf, two metres high: the
// supplied image's 1:2 ratio fits without stretching or a second window/handle.
import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';
import { artifactTexture } from './artifact-textures.js';
let template;
export function hospitalServiceDoor(){
 if(template)return template;
 const group=new THREE.Group();group.name='porta-servizio-ospedale';
 const colour=artifactTexture('hospital-door'),bump=artifactTexture('door-bump',false);
 const paint=new THREE.MeshStandardMaterial({map:colour.texture,bumpMap:bump.texture,bumpScale:.0018,roughness:.93,metalness:.18,color:0xd9d8c9});
 const edge=new THREE.MeshStandardMaterial({color:0x474b43,roughness:.94,metalness:.38});
 const hardware=new THREE.MeshStandardMaterial({color:0x5c5145,roughness:.72,metalness:.68});
 const glass=new THREE.MeshStandardMaterial({map:colour.texture,roughness:.48,metalness:.06,color:0x838d86});
 const parts=[];
 const front=(x0,y0,x1,y1,z=.03)=>{
  const g=new THREE.PlaneGeometry(x1-x0,y1-y0);g.translate((x0+x1)/2,(y0+y1)/2,z);
  const a=g.attributes.position,t=g.attributes.uv;for(let i=0;i<a.count;i++)t.setXY(i,a.getX(i),a.getY(i)/2);parts.push(g);
 };
 // A real recess matching the single wire-glass aperture in the cleaned image.
 const hole={x0:.342,x1:.658,y0:1.272,y1:1.445};
 front(0,0,1,hole.y0);front(0,hole.y1,1,2);front(0,hole.y0,hole.x0,hole.y1);front(hole.x1,hole.y0,1,hole.y1);
 const backFace=new THREE.PlaneGeometry(1,2);backFace.rotateY(Math.PI);backFace.translate(.5,1,-.014);parts.push(backFace);
 const surface=new THREE.Mesh(mergeGeometries(parts),paint);surface.name='lamiera-porta-servizio';group.add(surface);parts.forEach(g=>g.dispose());
 const paneG=new THREE.PlaneGeometry(hole.x1-hole.x0,hole.y1-hole.y0);paneG.translate((hole.x0+hole.x1)/2,(hole.y0+hole.y1)/2,.009);
 const pa=paneG.attributes.position,pu=paneG.attributes.uv;for(let i=0;i<pa.count;i++)pu.setXY(i,pa.getX(i),pa.getY(i)/2);
 const pane=new THREE.Mesh(paneG,glass);pane.name='unica-finestra-retinata';group.add(pane);
 const shell=[];
 const box=(x,y,z,w,h,d)=>{const g=new THREE.BoxGeometry(w,h,d);g.translate(x,y,z);shell.push(g);};
 // The backing and returns give depth in the open door's side view.
 box(.5,1,-.005,1,2,.014);box(.5,.015,.008,1,.03,.044);box(.5,1.985,.008,1,.03,.044);box(.015,1,.008,.03,2,.044);box(.985,1,.008,.03,2,.044);
 for(const x of [hole.x0,hole.x1])box(x,(hole.y0+hole.y1)/2,.019,.012,hole.y1-hole.y0+.024,.022);
 for(const y of [hole.y0,hole.y1])box((hole.x0+hole.x1)/2,y,.019,hole.x1-hole.x0+.024,.012,.022);
 const back=new THREE.Mesh(mergeGeometries(shell),edge);back.name='spessore-porta-servizio';group.add(back);shell.forEach(g=>g.dispose());
 const metal=[];
 for(const side of [-1,1]){
  const pull=new THREE.CylinderGeometry(.0105,.0105,.25,8);pull.translate(.844,1.02,side*.074);metal.push(pull);
  for(const y of [.91,1.13]){const support=new THREE.CylinderGeometry(.0105,.0105,.044,8);support.rotateX(Math.PI/2);support.translate(.844,y,side*.052);metal.push(support);}
  const lock=new THREE.CylinderGeometry(.021,.021,.012,10);lock.rotateX(Math.PI/2);lock.translate(.844,.81,side*.036);metal.push(lock);
 }
 const pulls=new THREE.Mesh(mergeGeometries(metal),hardware);pulls.name='maniglie-verticali-servizio';pulls.userData.verticalPulls=2;group.add(pulls);metal.forEach(g=>g.dispose());
 group.userData.serviceDoor={width:1,height:2,depth:.058,windows:1,verticalPulls:2,horizontalHandles:0,narrative:false};
 template={group,ready:Promise.all([colour.ready,bump.ready]).then(()=>{if(!bump.loaded){paint.bumpMap=null;paint.needsUpdate=true;}return group;})};return template;
}

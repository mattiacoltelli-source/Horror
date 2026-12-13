// A temporary one-pixel, unlit draw uploads vertex/index/instance buffers that
// compileAsync alone does not initialize. Never runs during the cinematic.
import * as THREE from 'three';
import { yieldPreparation } from './scene.js';
export async function prepareEscapeBuffers(renderer,camera,roots){
 if(!renderer?.setRenderTarget||!camera)return;
 const target=new THREE.WebGLRenderTarget(1,1,{depthBuffer:false,stencilBuffer:false}),meshMaterial=new THREE.MeshBasicMaterial({depthTest:false,depthWrite:false}),pointMaterial=new THREE.PointsMaterial({size:1,depthTest:false,depthWrite:false});
 const warmScene=new THREE.Scene();warmScene.matrixWorldAutoUpdate=false;
 const warmCamera=camera.clone(false);warmCamera.matrixWorldAutoUpdate=false;warmCamera.matrixWorld.copy(camera.matrixWorld);warmCamera.matrixWorldInverse.copy(camera.matrixWorldInverse);
 const unique=new Set();for(const root of roots.filter(Boolean))root.traverse(o=>{if(o.isMesh||o.isPoints)unique.add(o);});const objects=[...unique],noop=()=>{};
 try{
  for(let i=0;i<objects.length;i+=4){
   await yieldPreparation();const oldTarget=renderer.getRenderTarget(),viewport=renderer.getViewport(new THREE.Vector4()),scissor=renderer.getScissor(new THREE.Vector4()),scissorTest=renderer.getScissorTest(),autoClear=renderer.autoClear,snapshots=[];
   try{
    // Render the actual instances so Three owns/disposes their GPU buffers.
    // No parent changes; every temporary flag is restored before yielding.
    warmScene.children=objects.slice(i,i+4);
    for(const o of warmScene.children){const g=o.geometry;snapshots.push({o,material:o.material,children:o.children,visible:o.visible,cull:o.frustumCulled,before:o.onBeforeRender,after:o.onAfterRender,start:g.drawRange.start,count:g.drawRange.count});o.material=o.isPoints?pointMaterial:meshMaterial;o.children=[];o.visible=true;o.frustumCulled=false;o.onBeforeRender=o.onAfterRender=noop;g.setDrawRange(0,g.index?.count??g.attributes.position.count);}
    renderer.setRenderTarget(target);renderer.setViewport(0,0,1,1);renderer.setScissorTest(false);renderer.autoClear=true;renderer.render(warmScene,warmCamera);
   }finally{
    for(const s of snapshots){const o=s.o;o.material=s.material;o.children=s.children;o.visible=s.visible;o.frustumCulled=s.cull;o.onBeforeRender=s.before;o.onAfterRender=s.after;o.geometry.setDrawRange(s.start,s.count);}renderer.setRenderTarget(oldTarget);renderer.setViewport(viewport);renderer.setScissor(scissor);renderer.setScissorTest(scissorTest);renderer.autoClear=autoClear;
   }
  }
 }finally{target.dispose();meshMaterial.dispose();pointMaterial.dispose();}
}

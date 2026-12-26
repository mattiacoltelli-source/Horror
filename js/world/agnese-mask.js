// La maschera d'acciaio della Badessa sul volto di suor Agnese (sala della folla: e' lei che trovi dietro di te se ti giri).
// Si monta su una copia sola del modello, agganciata all'osso della testa e centrata sugli occhi: dai fori si vedono i suoi, che ti seguono.
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/three/loaders/GLTFLoader.js';

const EYES = new THREE.Vector3(0, .1267, .101), GAP = .068;   // centro e distanza degli occhi nel file della maschera
let source;
export async function mountMask(root) {
  source ??= new GLTFLoader().loadAsync('assets/models/badessa/maschera.glb').catch((e) => { source = null; throw e; });
  const g = await source, bone = {}; root.traverse((o) => { if (o.isBone) bone[o.name.replaceAll('.', '')] = o; }); if (!bone.head || !bone.eyeL || !bone.eyeR) throw new Error('ossa del volto');
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), l = bone.eyeL.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv), r = bone.eyeR.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv), k = l.distanceTo(r) / GAP;
  const mask = g.scene.getObjectByName('maschera').clone(); mask.name = 'maschera'; mask.frustumCulled = false; mask.material.envMapIntensity = .15;
  mask.scale.set(k * FIT.w, k * FIT.h, k * FIT.d); mask.position.copy(l).add(r).multiplyScalar(.5).sub(EYES.clone().multiply(mask.scale)); mask.position.y += FIT.y * k; mask.position.z += FIT.z * k;
  root.add(mask); mask.updateMatrixWorld(true); bone.head.attach(mask); return mask;
}
export const FIT = { w: 1.1, h: 1.1, d: .9, y: 0, z: .025 };   // aggiustamento sul suo viso: un filo piu' larga, meno curva, staccata dalla pelle

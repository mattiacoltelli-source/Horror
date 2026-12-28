// L'OCCHIO SOPRA LA CAMPANA. Sta in cima alla torre, socchiuso: una fessura di brace nel buio. Quando alzi lo sguardo si spalanca e ti fissa,
// ti segue mentre cammini e batte le palpebre solo quando non lo guardi. Quando lei ti disarma, l'ultima cosa che vedi e' lui.
import * as THREE from 'three';
import { createEye } from '../world/watching-eye.js';

export function createTowerEye({ group, camera, player, audio, combat, z0 }) {
  const REST = .3;   // le palpebre quando aspetta: socchiuse, mai chiuse
  const E = { open: false, eye: null }, at = new THREE.Vector3(1.5, 8.3, z0 - 13.4), holder = new THREE.Group(), aim = new THREE.Object3D(), v = new THREE.Vector3();
  holder.name = 'occhio-della-torre'; holder.position.copy(at); group.add(holder); aim.position.copy(at);
  let seen = 0, clock = 0, since = 0;
  const face = (p) => { aim.position.copy(at); aim.lookAt(p); };   // +Z del gruppo verso chi guarda
  E.ready = createEye({ R: .8 }).then((eye) => { E.eye = eye; holder.add(eye.group); face(v.set(0, 1.6, z0 - 2)); holder.quaternion.copy(aim.quaternion); eye.update(1, { clock: 0, lid: REST, blinks: false }); })
    .catch((error) => console.warn('occhio della torre', error));   // senza, la torre funziona lo stesso
  E.reset = () => { E.open = false; seen = since = 0; E.eye?.update(1, { clock, lid: REST, blinks: false }); };
  E.update = (dt) => {
    if (!E.eye) return;
    clock += dt;
    camera.updateMatrixWorld();
    v.copy(at).project(camera);
    const looking = v.z < 1 && Math.abs(v.x) < .75 && Math.abs(v.y) < .7, fighting = combat?.state === 'fight' || combat?.state === 'disarm';
    seen = looking && player.pitch > .2 ? seen + dt : 0;   // serve alzare lo sguardo: non basta che entri nell'inquadratura
    if (!E.open && (seen > .5 || combat?.state === 'disarm')) { E.open = true; audio.heartbeat?.(.8); }
    if (E.open) since += dt;
    // mentre lei ti strappa l'arma, la testa va indietro: su, verso di lui
    if (combat?.state === 'disarm') {
      const dx = at.x - player.pos.x, dy = at.y - player.pos.y, dz = at.z - player.pos.z, k = Math.min(1, dt * 7);
      player.yaw += Math.atan2(Math.sin(Math.atan2(-dx, -dz) - player.yaw), Math.cos(Math.atan2(-dx, -dz) - player.yaw)) * k;
      player.pitch += (Math.min(1.15, Math.atan2(dy, Math.hypot(dx, dz))) - player.pitch) * k;
    }
    face(player.pos); holder.quaternion.slerp(aim.quaternion, Math.min(1, dt * (E.open ? 1.6 : .1)));   // si gira piano, in ritardo
    // le palpebre battono solo se non lo guardi; in combattimento non le chiude piu'
    E.eye.update(dt, { clock, camera, lid: E.open ? null : REST, blinks: E.open && !looking && !fighting, k: combat?.state === 'disarm' ? 1 : fighting ? .35 : 0, move: 'idle' });
  };
  return E;
}

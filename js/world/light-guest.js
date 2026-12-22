// Le luci di scena devono restare sempre le stesse di numero: se cambiano, ogni materiale visibile cambia shader nello stesso fotogramma (scatti di 200-300 ms su telefono)
// e il caricamento deve compilare due varianti di tutto. Una lampada locale prende quindi in prestito una luce comune ("warm" o "flash") quando e' libera.
import * as THREE from 'three';

export function createLightGuest(slot, { color, distance, decay, parent, position }) {
  const home = slot.userData.home ??= { color: slot.color.getHex(), distance: slot.distance, decay: slot.decay }, at = new THREE.Vector3(); let level = 0;
  const guest = {
    get intensity() { return level; },
    set intensity(v) {
      level = v;
      if (slot.userData.guest !== guest) { if (v <= 0 || slot.intensity > .05) return; slot.userData.guest = guest; slot.color.setHex(color); slot.distance = distance; slot.decay = decay; }
      parent.updateWorldMatrix(true, false); slot.position.copy(at.copy(position).applyMatrix4(parent.matrixWorld)); slot.intensity = v;
    },
    release() { if (slot.userData.guest === guest) reclaimLight(slot); },
  };
  return guest;
}
// il proprietario riprende la sua luce con colore e portata originali
export function reclaimLight(slot) {
  if (!slot?.userData.guest) return; const h = slot.userData.home;
  slot.userData.guest = null; slot.color.setHex(h.color); slot.distance = h.distance; slot.decay = h.decay; slot.intensity = 0;
}

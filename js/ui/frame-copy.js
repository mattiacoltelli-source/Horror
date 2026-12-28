// L'IMMAGINE APPENA DISEGNATA, COME TEXTURE. I filtri a schermo (sfasamento dei colori, onde, taglio, duello) lavorano su una copia di quello che c'e' gia' sullo schermo.
// Mai disegnare la scena su un'altra texture: lo spazio colore cambia la variante di OGNI shader, e il telefono si ferma a ricompilarli tutti (2,9 s all'ingresso della sala; torre preparata due volte).
import * as THREE from 'three';

export function createFrameCopy(renderer) {
  let shot = null; const size = new THREE.Vector2();
  return {
    // chi chiama ha appena disegnato a schermo
    take() {
      renderer.getDrawingBufferSize(size);
      if (!shot || shot.image.width !== size.x || shot.image.height !== size.y) { shot?.dispose(); shot = new THREE.FramebufferTexture(size.x, size.y); shot.minFilter = shot.magFilter = THREE.LinearFilter; }
      renderer.copyFramebufferToTexture(shot); return shot;
    },
    size, free() { shot?.dispose(); shot = null; },
  };
}

// La copia e' gia' "sviluppata" (ACES + sRGB). Chi vuole ragionare sulla luce vera, e rimettere poi <tonemapping_fragment> e <colorspace_fragment>, torna indietro con untone(): andata e ritorno danno la stessa immagine.
// Va in un materiale con toneMapped: true (usa toneMappingExposure).
export const UNTONE = `
  vec3 untone(vec3 c) {
    c = mix(pow(c * .9478672986 + .0521327014, vec3(2.4)), c * .0773993808, vec3(lessThanEqual(c, vec3(.04045))));
    #ifdef TONE_MAPPING
      c = clamp(mat3(.643038, .059269, .005962, .311187, .931436, .063929, .045775, .009295, .930118) * c, 0.0, .995);
      vec3 qa = 1.0 - .983729 * c, qb = .0245786 - .432951 * c, qc = -(.000090537 + .238081 * c);
      c = (-qb + sqrt(max(qb * qb - 4.0 * qa * qc, 0.0))) / (2.0 * qa);
      c -= .003255 * (1.0 - smoothstep(0.0, .03, c));   // il nero resta nero (la curva ACES non passa per lo zero)
      c = max(mat3(1.764741, -.147028, -.036337, -.675778, 1.160252, -.162436, -.088963, -.013224, 1.198773) * c, 0.0) * .6 / toneMappingExposure;
    #endif
    return c;
  }`;

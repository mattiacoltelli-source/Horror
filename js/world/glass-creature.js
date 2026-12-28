// LA CREATURA DEL VETRO: una marionetta piatta ritagliata dalla vista di fronte (assets/tex/creatura_vetro.webp) e montata a pezzi.
// Dietro il vetro si legge come una sagoma: cammina, inclina troppo la testa, si abbassa alla tua altezza, appoggia le mani.
// Guarda in +Z, coi piedi in y = 0, alta H metri.
import * as THREE from 'three';

const W = 277, HP = 652, H = 2.45, S = H / HP, MID = 139;   // misure del ritaglio, in punti dell'immagine
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const mirror = (poly) => poly.map(([x, y]) => [W - x, y]).reverse();
const UP = [[48, 132], [80, 128], [82, 185], [58, 234], [48, 247], [36, 251], [24, 245], [20, 232], [28, 188]];
const FORE = [[18, 236], [26, 224], [38, 220], [52, 225], [62, 236], [52, 300], [48, 422], [0, 422], [0, 300]];
const LEG = [[70, 296], [110, 300], [139, 338], [139, 652], [28, 652], [28, 450], [58, 420], [62, 340]];
const HEAD = [[76, 0], [202, 0], [202, 94], [160, 104], [154, 130], [124, 130], [118, 104], [76, 94]];
const TORSO = [[58, 118], [124, 108], [154, 108], [219, 118], [216, 165], [198, 200], [194, 265], [212, 330], [180, 348], [139, 356], [98, 348], [65, 330], [83, 265], [79, 200], [61, 165]];

export function createGlassCreature() {
  const group = new THREE.Group(); group.name = 'creatura-del-vetro';
  const material = new THREE.MeshBasicMaterial({ alphaTest: .45, toneMapped: false, color: new THREE.Color(.02, .02, .02) });
  // un pezzo: il suo contorno sull'immagine, ruota attorno al giunto
  const part = (poly, joint, z, parent = group, from = null) => {
    const g = new THREE.ShapeGeometry(new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2((x - joint[0]) * S, (joint[1] - y) * S))));
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) / S + joint[0]) / W, 1 - (joint[1] - p.getY(i) / S) / HP);
    const pivot = new THREE.Group(), mesh = new THREE.Mesh(g, material); mesh.position.z = z; mesh.frustumCulled = false; pivot.add(mesh); parent.add(pivot);
    const o = from || [MID, HP]; pivot.position.set((joint[0] - o[0]) * S, (o[1] - joint[1]) * S, 0); pivot.userData.home = pivot.position.clone();
    return pivot;
  };
  const legs = [part(LEG, [105, 330], -.03), part(mirror(LEG), [W - 105, 330], -.03)];
  const hips = [MID, 330], torso = part(TORSO, hips, 0);
  const head = part(HEAD, [MID, 118], .02, torso, hips);
  const arms = [[UP, FORE, [66, 146], [36, 238], -1], [mirror(UP), mirror(FORE), [W - 66, 146], [W - 36, 238], 1]].map(([u, f, shoulder, elbow, side]) => {
    const upper = part(u, shoulder, .04, torso, hips), fore = part(f, elbow, .06, upper, shoulder);
    return { upper, fore, side };
  });
  // gli occhi: si accendono solo quando ti e' addosso
  const eyeM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .75, .35), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  for (const [x, y, r] of [[122, 65, 3.4], [156, 65, 3.4], [119, 47, 2], [159, 47, 2]]) { const e = new THREE.Mesh(new THREE.CircleGeometry(r * S, 10), eyeM); e.position.set((x - MID) * S, (118 - y) * S, .08); head.add(e); }
  const ready = new THREE.TextureLoader().loadAsync(new URL('../../assets/tex/creatura_vetro.webp', import.meta.url).href)
    .then((t) => { t.colorSpace = THREE.SRGBColorSpace; material.map = t; material.needsUpdate = true; return true; }).catch((e) => { console.warn('creatura del vetro', e); return false; });

  let walk = 0, press = 0, tilt = 0;
  return {
    group, ready, material,
    // walking: cammina; staring: fissa e inclina la testa; pressing: si abbassa e appoggia le mani; light 0..1: quanto se ne vedono i dettagli
    update(dt, { time = 0, walking = false, staring = false, pressing = false, light = 0, eyes = 0 } = {}) {
      walk += ((walking ? 1 : 0) - walk) * Math.min(1, dt * 4);
      press += ((pressing ? 1 : 0) - press) * Math.min(1, dt * 3.2);
      const want = staring ? .55 : pressing ? .3 : .06;
      tilt += (want - tilt) * Math.min(1, dt * (staring ? 1.6 : 9));   // sale piano, torna di scatto
      const p = smoothstep(press, 0, 1), step = time * 4.2, br = Math.sin(time * 1.4);
      const drop = .46 * p;   // si accovaccia fino ai tuoi occhi
      torso.position.copy(torso.userData.home); torso.position.y += -drop + walk * Math.abs(Math.sin(step)) * .035 + br * .008;
      torso.rotation.z = walk * Math.sin(step) * .045 + br * .006;
      legs.forEach((leg, i) => { const lift = walk * Math.max(0, Math.sin(step + i * Math.PI)), side = i ? 1 : -1;
        leg.position.copy(leg.userData.home); leg.position.y += -drop + lift * .11; leg.scale.set(1 + .08 * p, 1 - drop / (leg.userData.home.y) - lift * .03, 1); leg.position.y += lift * .02; leg.rotation.z = side * .05 * p; });
      head.rotation.z = tilt + Math.sin(time * .7) * .03 + (pressing && Math.sin(time * 31) > .96 ? .08 : 0);
      head.scale.setScalar(1 + .2 * p);
      head.position.copy(head.userData.home); head.position.y -= .06 * p;
      for (const { upper, fore, side } of arms) {
        const swing = walk * Math.sin(step + (side > 0 ? 0 : Math.PI)) * .09;
        // a braccia appoggiate (p = 1): gomiti bassi, avambracci in su, palmi dove il vetro prende le impronte
        upper.rotation.z = -side * .06 * p + side * .03 * (1 - p) + swing + side * br * .012;
        fore.rotation.z = side * 3.08 * p + swing * .6;
        fore.scale.setScalar(1 + .12 * p);
      }
      material.color.setRGB(.012 + .55 * light, .012 + .5 * light, .012 + .46 * light);
      eyeM.opacity = clamp(eyes, 0, 1) * lerp(.7, 1, Math.random());
    },
  };
}

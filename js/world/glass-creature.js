// LA CREATURA DEL VETRO: modello 3D con corna, costole e artigli, senza animazioni registrate.
// I piedi sono fissati al pavimento in coordinate mondo: restano dove si posano finche' non fanno il passo dopo (niente scivolate).
// Guarda in +Z, coi piedi in y = 0.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const UP = V(0, 1, 0);
const L = { thigh: .6, shin: .6, upper: .52, fore: .54, hip: 1.22 };

const vert = `varying vec3 vN, vV, vP;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -mv.xyz; vP = position; gl_Position = projectionMatrix * mv; }`;
const frag = `uniform float uLight; varying vec3 vN, vV, vP;
void main(){
  vec3 n = normalize(vN), v = normalize(vV);
  float rim = pow(1. - clamp(abs(dot(n, v)), 0., 1.), 2.5), key = max(dot(n, normalize(vec3(-.45, .65, .6))), 0.);
  vec3 col = vec3(.006, .006, .007)
    + vec3(.30, .25, .17) * rim * (.25 + .5 * uLight)          // controluce: il volume si legge sul bordo
    + vec3(.20, .16, .14) * key * key * uLight * uLight;        // pelle e ossa, solo quando e' vicino
  gl_FragColor = vec4(col, 1.);
}`;

// solido affusolato lungo +Y, lungo 1, con i raggi dati dal basso verso l'alto e le estremita' tonde
function tapered(radii, seg = 18) {
  const n = radii.length - 1, pts = [new THREE.Vector2(.0001, -radii[0] * .6)];
  radii.forEach((r, i) => pts.push(new THREE.Vector2(r, i / n)));
  pts.push(new THREE.Vector2(.0001, 1 + radii[n] * .6));
  const smooth = new THREE.SplineCurve(pts).getPoints(pts.length * 4).map((p) => new THREE.Vector2(Math.max(.0001, p.x), p.y));
  return new THREE.LatheGeometry(smooth, seg);
}
// corno: tubo lungo una curva, che si assottiglia fino alla punta
function horn(points, r0, seg = 22) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => V(...p))), g = new THREE.TubeGeometry(curve, seg, r0, 9, false);
  const p = g.attributes.position, c = V(), v = V();
  for (let i = 0; i <= seg; i++) {
    curve.getPointAt(i / seg, c);
    const k = lerp(1, .04, (i / seg) ** .9);
    for (let j = 0; j <= 9; j++) { const n = i * 10 + j; v.fromBufferAttribute(p, n).sub(c).multiplyScalar(k).add(c); p.setXYZ(n, v.x, v.y, v.z); }
  }
  g.computeVertexNormals();
  return g;
}
// mette un solido "lungo +Y" fra due punti
function span(mesh, a, b) {
  const d = span.d.subVectors(b, a), len = d.length();
  mesh.position.copy(a); mesh.quaternion.setFromUnitVectors(UP, d.divideScalar(len || 1)); mesh.scale.y = len;
}
span.d = V();
// gomito / ginocchio: la catena a due ossa che arriva da root a target piegandosi verso pole
function ik(root, target, a, b, pole, mid, end) {
  const dir = ik.dir.subVectors(target, root), d = clamp(dir.length(), Math.abs(a - b) + .02, a + b - .004);
  dir.normalize();
  const cos = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), perp = ik.perp.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
  mid.copy(root).addScaledVector(dir, a * cos).addScaledVector(perp, a * Math.sqrt(1 - cos * cos));
  end.copy(root).addScaledVector(dir, d);
}
ik.dir = V(); ik.perp = V();

export function createGlassCreature() {
  const group = new THREE.Group(); group.name = 'creatura-del-vetro';
  const material = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { uLight: { value: 0 } } });
  const add = (geo, parent = group, mat = material) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; parent.add(m); return m; };
  const ball = new THREE.SphereGeometry(1, 20, 14);
  const orb = (r, parent, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => { const m = add(ball, parent); m.position.set(x, y, z); m.scale.set(r * sx, r * sy, r * sz); return m; };
  const spike = (parent, pos, dir, len, r) => { const m = add(horn([[0, 0, 0], [0, len * .55, 0], [0, len, -len * .18]], r, 8), parent); m.position.set(...pos); m.quaternion.setFromUnitVectors(UP, V(...dir).normalize()); return m; };

  // --- busto (perno alle anche) ---
  const torso = new THREE.Group(); group.add(torso);
  const trunk = add(tapered([.13, .105, .068, .082, .145, .185, .175, .07]), torso); trunk.scale.set(1, .6, .7);
  orb(.14, torso, 0, .02, 0, 1.05, .62, .72);   // bacino
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {   // costole sporgenti
    const y = .26 + i * .065, w = .115 + Math.min(i, 3) * .025;
    add(horn([[0, y + .025, .11], [s * w * .8, y + .03, .11], [s * (w + .035), y, .02], [s * w, y - .045, -.06]], .017, 14), torso);
  }
  for (let i = 0; i < 9; i++) spike(torso, [0, .08 + i * .065, -.075 - Math.sin(i / 8 * 2.6) * .045], [0, .5, -1], .05 + Math.sin(i / 8 * 3.1) * .06, .019);
  for (const s of [-1, 1]) {   // spalle ossute, con le punte
    orb(.082, torso, s * .24, .53, -.01, 1, .9, .9);
    add(tapered([.045, .028, .045], 10), torso).scale.set(1, 1, .8);
    span(torso.children.at(-1), V(s * .03, .56, .02), V(s * .23, .545, 0));   // clavicola
    spike(torso, [s * .25, .57, -.03], [s * .9, .8, -.3], .13, .028);
    spike(torso, [s * .2, .55, -.07], [s * .35, .8, -.7], .09, .022);
  }

  // --- collo e testa ---
  const neck = add(tapered([.062, .042, .04, .048]));
  const head = new THREE.Group(); group.add(head);
  orb(.098, head, 0, .045, -.008, .95, 1.08, 1.12);                                  // cranio
  orb(.062, head, 0, -.005, .07, 1.05, .85, 1);                                       // muso
  for (const s of [-1, 1]) {
    orb(.036, head, s * .058, .052, .068, 1.1, .55, .9);                             // arcata
    add(horn([[s * .055, .09, -.01], [s * .15, .15, -.035], [s * .185, .255, -.02], [s * .135, .335, .025]], .042), head);   // corna grandi
    add(horn([[s * .08, .02, -.03], [s * .15, .015, -.085], [s * .2, .075, -.12]], .022, 12), head);
    add(horn([[s * .05, -.045, .03], [s * .068, -.13, .055], [s * .026, -.185, .11]], .021, 14), head);   // rami della mandibola
    for (let i = 0; i < 3; i++) {
      spike(head, [s * (.014 + i * .018), -.032, .118 - i * .016], [0, -1, .1], .034 - i * .006, .0075);   // denti
      spike(head, [s * (.012 + i * .016), -.165 + i * .012, .105 - i * .018], [0, 1, .05], .03 - i * .005, .007);
    }
  }
  orb(.026, head, 0, -.183, .108, 1.25, .8, .9);                                       // mento, la bocca resta aperta
  for (let i = 0; i < 5; i++) spike(head, [0, .14 - i * .012, .045 - i * .045], [0, 1, -.35 - i * .25], .085 - i * .007, .022);   // cresta
  const eyeM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .72, .3), transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  for (const [x, y, z, r] of [[.037, .028, .112, .0125], [-.037, .028, .112, .0125], [.058, .083, .082, .007], [-.058, .083, .082, .007]]) orb(1, head, x, y, z).material = eyeM, head.children.at(-1).scale.setScalar(r);

  // --- braccia e mani ---
  const hand = (s) => {
    const h = new THREE.Group(); group.add(h);
    orb(.047, h, 0, .05, 0, 1.05, 1.35, .48);
    const fingers = [[-.036, -.34, .13], [-.013, -.11, .17], [.012, .08, .175], [.035, .3, .145], [s * -.045, s * -1.0, .1]];
    for (const [x, a, len] of fingers) {
      const base = V(x, Math.abs(a) > .9 ? .035 : .085, 0), dir = V(Math.sin(a), Math.cos(a), 0);
      const mid = base.clone().addScaledVector(dir, len * .62).add(V(0, 0, .014)), tip = mid.clone().addScaledVector(dir, len * .5).add(V(0, 0, -.012));
      span(add(tapered([.0135, .009, .0115], 8), h), base, mid);
      add(horn([mid.toArray(), mid.clone().lerp(tip, .55).add(V(0, 0, .01)).toArray(), tip.toArray()], .0105, 8), h);
    }
    return h;
  };
  const arms = [-1, 1].map((s) => ({
    s, upper: add(tapered([.052, .046, .03, .034])), fore: add(tapered([.036, .05, .03, .022])), elbow: add(ball), spur: add(horn([[0, 0, 0], [0, .08, 0], [0, .15, -.03]], .022, 8)), hand: hand(s),
  }));
  for (const a of arms) a.elbow.scale.setScalar(.038);

  // --- gambe (il piede sta in coordinate mondo) ---
  const foot = (s) => {
    const f = new THREE.Group(); group.add(f);
    orb(.046, f, 0, .032, .02, 1, .65, 1.5);
    for (const [x, a] of [[-.035, -.45], [0, 0], [.035, .45]]) add(horn([[x * .5, .035, .045], [x + Math.sin(a) * .06, .03, .13], [x + Math.sin(a) * .1, .004, .19]], .02, 10), f);
    add(horn([[0, .05, -.02], [0, .04, -.07], [0, .006, -.11]], .016, 8), f);
    return f;
  };
  const legs = [-1, 1].map((s) => ({
    s, thigh: add(tapered([.072, .082, .044, .04])), shin: add(tapered([.043, .056, .028, .024])), pastern: add(tapered([.028, .022, .028], 12)), knee: add(ball), hock: add(ball), foot: foot(s),
    at: V(), from: V(), w: 1, yaw: 0, yawFrom: 0,
  }));
  for (const l of legs) { l.knee.scale.setScalar(.05); l.hock.scale.setScalar(.033); }

  const hip = V(), root = V(), knee = V(), end = V(), target = V(), pole = V(), wp = V(), wq = new THREE.Quaternion(), last = V(), vel = V(), home = V(), tmp = V(), chest = V(), neckTop = V(), dir = V(), a = V(), b = V();
  const basis = new THREE.Matrix4(), x = V(), y = V(), z = V(), qDown = new THREE.Quaternion(), qPress = new THREE.Quaternion();
  const orient = (q, up, front) => { y.copy(up).normalize(); z.copy(front).addScaledVector(y, -front.dot(y)).normalize(); x.crossVectors(y, z); return q.setFromRotationMatrix(basis.makeBasis(x, y, z)); };
  let fresh = true, press = 0, tilt = 0, sink = 0, lean = .14, bob = 0, side = 0;

  return {
    group, material, ready: Promise.resolve(true),
    reset() { fresh = true; press = tilt = sink = 0; lean = .14; },
    // staring: fissa e inclina la testa; pressing: si abbassa e appoggia le mani; light 0..1: quanto si vedono i dettagli.
    // Cammina da sola quando il gruppo si sposta. Ritorna true nel fotogramma in cui posa un piede.
    update(dt, { time = 0, staring = false, pressing = false, light = 0, eyes = 0 } = {}) {
      group.updateWorldMatrix(true, false);
      group.getWorldPosition(wp); group.getWorldQuaternion(wq);
      const yaw = Math.atan2(2 * (wq.w * wq.y + wq.x * wq.z), 1 - 2 * (wq.y * wq.y + wq.x * wq.x));
      if (fresh || last.distanceTo(wp) > .7) {   // apparsa o spostata di colpo: piedi sotto di se'
        for (const l of legs) { l.at.set(l.s * .17, 0, l.s * .04).applyQuaternion(wq).add(wp); l.w = 1; l.yaw = yaw + l.s * .12; }
        last.copy(wp); vel.set(0, 0, 0); fresh = false;
      }
      if (dt > 0) vel.lerp(tmp.subVectors(wp, last).setY(0).divideScalar(dt), Math.min(1, dt * 10));
      last.copy(wp);
      const speed = vel.length(), moving = speed > .15, swinging = legs.find((l) => l.w < 1);
      let planted = false;
      if (!swinging) {   // un piede alla volta: parte quello rimasto piu' indietro
        let pick = null, worst = moving ? .24 : .1;
        for (const l of legs) { home.set(l.s * .16, 0, 0).applyQuaternion(wq).add(wp); const e = Math.hypot(home.x - l.at.x, home.z - l.at.z); if (e > worst) { worst = e; pick = l; } }
        if (pick) { pick.from.copy(pick.at); pick.w = 0; pick.yawFrom = pick.yaw; }
      }
      for (const l of legs) {
        if (l.w >= 1) continue;
        const dur = moving ? clamp(.42 - speed * .08, .24, .4) : .34;
        l.w = Math.min(1, l.w + dt / dur);
        home.set(l.s * .16, 0, 0).applyQuaternion(wq).add(wp).addScaledVector(vel, (1 - l.w) * dur + .2);
        const e = smoothstep(l.w, 0, 1);
        l.at.lerpVectors(l.from, home, e); l.at.y = Math.sin(Math.PI * l.w) * (moving ? .17 : .08);
        const to = yaw + l.s * .12; l.yaw = l.yawFrom + Math.atan2(Math.sin(to - l.yawFrom), Math.cos(to - l.yawFrom)) * e;
        if (l.w >= 1) { l.at.y = 0; planted = true; }
      }

      press += ((pressing ? 1 : 0) - press) * Math.min(1, dt * 3);
      const p = smoothstep(press, 0, 1), br = Math.sin(time * 1.5);
      tilt += ((staring ? .5 : pressing ? .28 : .05) - tilt) * Math.min(1, dt * (staring ? 1.5 : 8));   // sale piano, torna di scatto
      const lift = Math.max(...legs.map((l) => l.at.y)), stance = legs.find((l) => l.w >= 1);
      bob += ((moving ? lift * .22 - .025 : 0) - bob) * Math.min(1, dt * 14);
      side += ((moving && stance && swinging ? stance.s * .035 : 0) - side) * Math.min(1, dt * 7);
      sink += (p * .38 - sink) * Math.min(1, dt * 8);
      lean += ((moving ? .26 : lerp(.14, .24, p)) - lean) * Math.min(1, dt * 3);
      hip.set(side, L.hip - sink + bob + br * .006, -.04 - p * .03);
      torso.position.copy(hip); torso.rotation.set(lean + br * .012, moving ? (legs[1].at.z - legs[0].at.z) * Math.cos(yaw) * .12 : 0, -side * 1.4);
      torso.updateMatrix();

      for (const l of legs) {
        root.set(hip.x + l.s * .11, hip.y, hip.z);
        target.copy(l.at); group.worldToLocal(target);
        l.foot.position.copy(target); l.foot.rotation.set(l.w < 1 ? Math.sin(Math.PI * l.w) * .45 : 0, l.yaw - yaw, 0);
        dir.set(Math.sin(l.yaw - yaw), 0, Math.cos(l.yaw - yaw));
        a.copy(target).addScaledVector(dir, -.11); a.y += .23;   // il garretto: dietro e sopra il piede
        ik(root, a, L.thigh, L.shin, pole.set(l.s * .16, 0, 1), knee, end);
        span(l.thigh, root, knee); span(l.shin, knee, end); span(l.pastern, end, b.set(target.x, target.y + .035, target.z));
        l.knee.position.copy(knee); l.hock.position.copy(end);
      }

      // collo e testa: la testa guarda avanti anche col busto piegato
      chest.set(0, .58, -.02).applyMatrix4(torso.matrix);
      neckTop.set(0, .8 - p * .03, .07 + p * .08).applyMatrix4(torso.matrix);
      span(neck, chest, neckTop);
      head.position.copy(neckTop);
      head.rotation.set(.05 + (moving ? .12 : -.02) * (1 - p), Math.sin(time * .5) * .05, tilt + (pressing && Math.sin(time * 29) > .965 ? .1 : 0));
      head.scale.setScalar(1.08 + .1 * p);

      for (const arm of arms) {
        const s = arm.s, other = legs[s < 0 ? 1 : 0];
        root.set(s * .26, .52, -.01).applyMatrix4(torso.matrix);
        // braccia lunghe che pendono, oscillano in opposizione alle gambe
        const fwd = moving ? clamp(other.foot.position.z, -.35, .35) : 0;
        target.set(root.x + s * .09, root.y - .93 + br * .012, root.z + .07 + fwd * .6);
        a.set(s > 0 ? .28 : -.33, 1.4, .43);   // sul vetro: dove restano le impronte
        const reach = smoothstep(press, s > 0 ? 0 : .12, s > 0 ? .85 : 1);   // una mano arriva prima dell'altra
        target.lerp(a, reach); target.z += Math.sin(Math.PI * reach) * .06;
        ik(root, target, L.upper, L.fore, pole.set(s * (.3 + p * .25), -.15 - p * 1.3, -1 + p * .8), knee, end);
        span(arm.upper, root, knee); span(arm.fore, knee, end);
        arm.elbow.position.copy(knee);
        arm.spur.position.copy(knee); arm.spur.quaternion.setFromUnitVectors(UP, tmp.set(s * .5, -.3, -1).normalize());
        arm.hand.position.copy(end);
        orient(qDown, dir.subVectors(end, knee), tmp.set(-s, 0, .35));
        orient(qPress, b.set(s * .22, 1, .02), tmp.set(0, 0, 1));
        arm.hand.quaternion.slerpQuaternions(qDown, qPress, reach);
      }
      material.uniforms.uLight.value = light;
      eyeM.opacity = clamp(eyes, 0, 1) * (.8 + .2 * Math.random());
      return planted;
    },
  };
}

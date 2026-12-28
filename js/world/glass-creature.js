// LA CREATURA DEL VETRO: mesh 3D a pelle continua ricavata dalle viste della creatura (assets/models/creatura_vetro.bin),
// con scheletro animato da codice. I piedi sono fissati al pavimento in coordinate mondo: restano dove si posano
// finche' non fanno il passo dopo (niente scivolate). Guarda in +Z, coi piedi in y = 0.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { clamp, lerp, smoothstep } = THREE.MathUtils;

const vert = `attribute vec2 uvF, uvB, uvS, facing; varying vec2 vF, vB, vS, vFacing; varying vec3 vN, vV;
#include <common>
#include <skinning_pars_vertex>
void main(){
  vF = uvF; vB = uvB; vS = uvS; vFacing = facing;
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vN = normalMatrix * objectNormal;
  vec4 mv = modelViewMatrix * vec4(transformed, 1.); vV = -mv.xyz; gl_Position = projectionMatrix * mv;
}`;
const frag = `uniform sampler2D map; uniform float uLight; varying vec2 vF, vB, vS, vFacing; varying vec3 vN, vV;
void main(){
  vec3 n = normalize(vN), v = normalize(vV), tex = mix(texture2D(map, vB).rgb, texture2D(map, vF).rgb, smoothstep(-.3, .3, vFacing.y));
  tex = mix(tex, texture2D(map, vS).rgb, smoothstep(.55, .85, abs(vFacing.x)));   // i fianchi dalla foto di profilo
  float rim = pow(1. - clamp(abs(dot(n, v)), 0., 1.), 2.5), key = max(dot(n, normalize(vec3(-.45, .65, .6))), 0.);
  gl_FragColor = vec4(tex * (.025 + uLight * uLight * 2.2 * (.25 + .75 * key))   // pelle e ossa, solo quando e' vicino
    + vec3(.30, .25, .17) * rim * (.12 + .35 * uLight), 1.);                     // controluce sul bordo
  #include <colorspace_fragment>
}`;
// gomito / ginocchio: la catena a due ossa che arriva da root a target piegandosi verso pole
function ik(root, target, a, b, pole, mid, end) {
  const dir = ik.dir.subVectors(target, root), d = clamp(dir.length(), Math.abs(a - b) + .02, a + b - .004);
  dir.normalize();
  const cos = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), perp = ik.perp.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
  mid.copy(root).addScaledVector(dir, a * cos).addScaledVector(perp, a * Math.sqrt(1 - cos * cos));
  end.copy(root).addScaledVector(dir, d);
}
ik.dir = V(); ik.perp = V();


// base ortonormale: Y lungo l'osso, Z il piu' possibile verso "front"
const basis = new THREE.Matrix4(), bx = V(), by = V(), bz = V();
function orient(q, up, front) {
  by.copy(up).normalize(); bz.copy(front).addScaledVector(by, -front.dot(by)).normalize(); bx.crossVectors(by, bz);
  return q.setFromRotationMatrix(basis.makeBasis(bx, by, bz));
}

function geometryFrom(buffer) {
  const headLen = new DataView(buffer).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headLen)));
  let at = 4 + headLen;
  const q = new Int16Array(buffer.slice(at, at + meta.verts * 6)); at += meta.verts * 6;
  const skin = new Uint8Array(buffer, at, meta.verts * 3); at += meta.verts * 3; at += at % 2;
  const index = new Uint16Array(buffer.slice(at, at + meta.tris * 6));
  const pos = Float32Array.from(q, (v) => v * meta.unit), si = new Uint16Array(meta.verts * 4), sw = new Float32Array(meta.verts * 4);
  const uvF = new Float32Array(meta.verts * 2), uvB = new Float32Array(meta.verts * 2), uvS = new Float32Array(meta.verts * 2), facing = new Float32Array(meta.verts * 2);
  const { cx, floor, m, crop: [x0, y0, x1, y1], side: [sx0, sx1], z0 } = meta.tex, w = x1 - x0, h = y1 - y0, all = 2 * w + sx1 - sx0;   // fronte | schiena | lato
  const g = new THREE.BufferGeometry(); g.setIndex(new THREE.BufferAttribute(index, 1)); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.computeVertexNormals();
  for (let i = 0; i < meta.verts; i++) {
    si[i * 4] = skin[i * 3]; si[i * 4 + 1] = skin[i * 3 + 1]; sw[i * 4] = skin[i * 3 + 2] / 255; sw[i * 4 + 1] = 1 - sw[i * 4];
    const u = (cx + pos[i * 3] / m - x0) / all, v = 1 - (floor - pos[i * 3 + 1] / m - y0) / h;
    uvF[i * 2] = u; uvF[i * 2 + 1] = v; uvB[i * 2] = (w + cx - pos[i * 3] / m - x0) / all; uvB[i * 2 + 1] = v;   // da dietro e' speculare
    uvS[i * 2] = (2 * w + z0 - pos[i * 3 + 2] / m - sx0) / all; uvS[i * 2 + 1] = v;
    facing[i * 2] = g.attributes.normal.getX(i); facing[i * 2 + 1] = g.attributes.normal.getZ(i);
  }
  for (const [name, data, n] of [['skinIndex', si, 4], ['skinWeight', sw, 4], ['uvF', uvF, 2], ['uvB', uvB, 2], ['uvS', uvS, 2], ['facing', facing, 2]]) g.setAttribute(name, new THREE.BufferAttribute(data, n));
  return { geometry: g, meta };
}

export function createGlassCreature() {
  const group = new THREE.Group(); group.name = 'creatura-del-vetro';
  const material = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { uLight: { value: 0 }, map: { value: null } } });
  const eyeM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .72, .3), transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const feet = [-1, 1].map((s) => ({ s, at: V(), from: V(), w: 1, yaw: 0, yawFrom: 0 }));
  let rig = null;

  const load = async () => {
    const url = (p) => new URL(p, import.meta.url).href;
    const [buffer, map] = await Promise.all([
      fetch(url('../../assets/models/creatura_vetro.bin')).then((r) => { if (!r.ok) throw new Error('mesh ' + r.status); return r.arrayBuffer(); }),
      new THREE.TextureLoader().loadAsync(url('../../assets/tex/creatura_vetro.webp')),
    ]);
    const { geometry, meta } = geometryFrom(buffer);
    map.colorSpace = THREE.SRGBColorSpace; material.uniforms.map.value = map;
    const J = Object.fromEntries(Object.entries(meta.joints).map(([k, p]) => [k, V(...p)]));
    const mesh = new THREE.SkinnedMesh(geometry, material); mesh.frustumCulled = false; group.add(mesh);
    const bones = meta.bones.map((name) => { const b = new THREE.Bone(); b.name = name; b.matrixAutoUpdate = false; mesh.add(b); return b; });
    mesh.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
    const eyes = meta.eyes.map(([x, y, z, r]) => { const e = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), eyeM); e.userData.rest = V(x, y, z); e.frustumCulled = false; group.add(e); return e; });
    group.traverse((c) => { c.layers.mask = group.layers.mask; });   // la mesh arriva dopo: stesso livello del gruppo

    // ogni osso: da un giunto al successivo, con la sua posa di partenza
    const bone = (name, from, to, front) => {
      const A = J[from], d = V().subVectors(J[to], A), q = orient(new THREE.Quaternion(), d, front);
      const unbind = new THREE.Matrix4().makeRotationFromQuaternion(q.clone().invert()).multiply(new THREE.Matrix4().makeTranslation(-A.x, -A.y, -A.z));
      return { name, b: bones[meta.bones.indexOf(name)], len: d.length(), dir: d.clone().normalize(), q, unbind };
    };
    const F = V(0, 0, 1), U = V(0, 1, 0), B = {};
    for (const x of [bone('torso', 'hips', 'chest', F), bone('neck', 'neck', 'head', F), bone('head', 'head', 'crown', F)]) B[x.name] = x;
    for (const [n, s] of [['L', -1], ['R', 1]]) for (const x of [
      bone('upper' + n, 'shoulder' + n, 'elbow' + n, F), bone('fore' + n, 'elbow' + n, 'wrist' + n, F), bone('hand' + n, 'wrist' + n, 'tip' + n, F),
      bone('thigh' + n, 'hip' + n, 'knee' + n, F), bone('shin' + n, 'knee' + n, 'hock' + n, F), bone('pastern' + n, 'hock' + n, 'ankle' + n, F), bone('foot' + n, 'ankle' + n, 'toe' + n, U),
    ]) B[x.name] = x;
    rig = { J, B, eyes };
    return true;
  };
  const ready = load().catch((e) => { console.warn('creatura del vetro', e); return false; });

  const s1 = V(1, 1, 1), sq = new THREE.Quaternion(), tm = new THREE.Matrix4(), pq = new THREE.Quaternion(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  // porta l'osso in A, puntato lungo dir; stretch per arrivare esattamente al giunto dopo
  const place = (x, A, dir, front, len = null, quat = null) => {
    const q = quat || orient(pq, dir, front);
    x.b.matrix.compose(A, q, s1.set(1, len === null ? 1 : len / x.len, 1)).multiply(x.unbind);
    x.b.matrixWorldNeedsUpdate = true;
  };
  const hip = V(), root = V(), knee = V(), end = V(), target = V(), pole = V(), wp = V(), wq = new THREE.Quaternion(), last = V(), vel = V(), home = V(), tmp = V(), a = V(), b = V(), c = V(), dir = V(), front = V(), hipsAt = V(), torsoM = new THREE.Matrix4(), torsoQ = new THREE.Quaternion(), eu = new THREE.Euler();
  let fresh = true, press = 0, tilt = 0, sink = 0, lean = 0, bob = 0, side = 0;

  return {
    group, material, ready, feet,
    reset() { fresh = true; press = tilt = sink = lean = 0; },
    // staring: fissa e inclina la testa; pressing: si abbassa e appoggia le mani; light 0..1: quanto si vedono i dettagli.
    // Cammina da sola quando il gruppo si sposta. Ritorna true nel fotogramma in cui posa un piede.
    update(dt, { time = 0, staring = false, pressing = false, light = 0, eyes = 0 } = {}) {
      group.updateWorldMatrix(true, false);
      group.getWorldPosition(wp); group.getWorldQuaternion(wq);
      const yaw = Math.atan2(2 * (wq.w * wq.y + wq.x * wq.z), 1 - 2 * (wq.y * wq.y + wq.x * wq.x));
      if (fresh || last.distanceTo(wp) > .7) {   // apparsa o spostata di colpo: piedi sotto di se'
        for (const l of feet) { l.at.set(l.s * .22, 0, l.s * .04).applyQuaternion(wq).add(wp); l.w = 1; l.yaw = yaw + l.s * .06; }
        last.copy(wp); vel.set(0, 0, 0); fresh = false;
      }
      if (dt > 0) vel.lerp(tmp.subVectors(wp, last).setY(0).divideScalar(dt), Math.min(1, dt * 10));
      last.copy(wp);
      const speed = vel.length(), moving = speed > .15, swinging = feet.find((l) => l.w < 1);
      let planted = false;
      if (!swinging) {   // un piede alla volta: parte quello rimasto piu' indietro
        let pick = null, worst = moving ? .24 : .1;
        for (const l of feet) { home.set(l.s * .21, 0, 0).applyQuaternion(wq).add(wp); const e = Math.hypot(home.x - l.at.x, home.z - l.at.z); if (e > worst) { worst = e; pick = l; } }
        if (pick) { pick.from.copy(pick.at); pick.w = 0; pick.yawFrom = pick.yaw; }
      }
      for (const l of feet) {
        if (l.w >= 1) continue;
        const dur = moving ? clamp(.75 - speed * .25, .3, .65) : .45;   // passo lento, piede che si solleva con calma
        l.w = Math.min(1, l.w + dt / dur);
        home.set(l.s * .21, 0, 0).applyQuaternion(wq).add(wp).addScaledVector(vel, (1 - l.w) * dur + .2);
        const e = smoothstep(l.w, 0, 1);
        l.at.lerpVectors(l.from, home, e); l.at.y = Math.sin(Math.PI * l.w) * (moving ? .17 : .08);
        const to = yaw + l.s * .06; l.yaw = l.yawFrom + Math.atan2(Math.sin(to - l.yawFrom), Math.cos(to - l.yawFrom)) * e;
        if (l.w >= 1) { l.at.y = 0; planted = true; }
      }

      if (!rig) return planted;
      const { J, B } = rig;

      press += ((pressing ? 1 : 0) - press) * Math.min(1, dt * 3);
      const p = smoothstep(press, 0, 1), br = Math.sin(time * 1.5);
      tilt += ((staring ? .5 : pressing ? .28 : 0) - tilt) * Math.min(1, dt * (staring ? 1.5 : 8));   // sale piano, torna di scatto
      const lift = Math.max(...feet.map((l) => l.at.y)), stance = feet.find((l) => l.w >= 1);
      bob += ((moving ? lift * .22 - .04 : 0) - bob) * Math.min(1, dt * 14);
      side += ((moving && stance && swinging ? stance.s * .035 : 0) - side) * Math.min(1, dt * 7);
      sink += (p * .46 - sink) * Math.min(1, dt * 8);
      lean += ((moving ? .17 : p * .14) - lean) * Math.min(1, dt * 3);

      // busto
      hipsAt.copy(J.hips); hipsAt.x += side; hipsAt.y += bob - sink + br * .006; hipsAt.z -= p * .04;
      const twist = moving ? (feet[1].at.distanceTo(wp) - feet[0].at.distanceTo(wp)) * .15 : 0;
      torsoQ.setFromEuler(eu.set(lean + br * .012, twist, -side * 1.2));
      torsoM.compose(hipsAt, torsoQ, s1.set(1, 1, 1)).multiply(tm.makeTranslation(-J.hips.x, -J.hips.y, -J.hips.z));
      B.torso.b.matrix.copy(torsoM).premultiply(tm.identity()); B.torso.b.matrixWorldNeedsUpdate = true;

      // collo e testa: la testa resta a guardare avanti anche col busto piegato
      a.copy(J.neck).applyMatrix4(torsoM);
      dir.subVectors(J.head, J.neck); dir.z += p * .03; dir.applyAxisAngle(tmp.set(1, 0, 0), lean * .5);
      place(B.neck, a, dir, front.set(0, 0, 1));
      b.copy(a).add(dir);
      eu.set((moving ? .1 : 0) * (1 - p) - p * .04, Math.sin(time * .5) * .06, tilt + (pressing && Math.sin(time * 29) > .965 ? .1 : 0));
      sq.setFromEuler(eu);
      c.copy(B.head.dir).applyQuaternion(sq); front.set(0, 0, 1).applyQuaternion(sq);
      place(B.head, b, c, front);
      for (const e of rig.eyes) e.position.copy(e.userData.rest).applyMatrix4(B.head.b.matrix);

      for (const [n, s] of [['L', -1], ['R', 1]]) {
        // gamba: il piede sta dove e' piantato, l'anca e il ginocchio lo seguono
        const l = feet[s < 0 ? 0 : 1], ankle = J['ankle' + n], fy = l.yaw - yaw;
        target.copy(l.at); group.worldToLocal(target); target.y += ankle.y;
        a.subVectors(J['hock' + n], ankle).applyAxisAngle(tmp.set(0, 1, 0), fy).add(target);   // il garretto, dietro e sopra il piede
        root.subVectors(J['hip' + n], J.hips).add(hipsAt);
        ik(root, a, B['thigh' + n].len, B['shin' + n].len, pole.set(s * .14, 0, 1), knee, end);
        place(B['thigh' + n], root, dir.subVectors(knee, root), front.set(0, 0, 1), dir.length());
        place(B['shin' + n], knee, dir.subVectors(end, knee), front, dir.length());
        place(B['pastern' + n], end, dir.subVectors(target, end), front, dir.length());
        dir.copy(B['foot' + n].dir).applyAxisAngle(tmp.set(0, 1, 0), fy);
        if (l.w < 1) dir.y -= Math.sin(Math.PI * l.w) * .5;   // le dita pendono mentre il piede e' in aria
        place(B['foot' + n], target, dir, front.set(0, 1, 0));

        // braccio: pende e oscilla in opposizione alle gambe, oppure sale sul vetro
        const other = feet[s < 0 ? 1 : 0];
        let fwd = 0; if (moving) { tmp.copy(other.at); group.worldToLocal(tmp); fwd = clamp(tmp.z, -.35, .35); }
        root.copy(J['shoulder' + n]).applyMatrix4(torsoM);
        target.set(root.x + s * .24, root.y - .6 + br * .012, root.z + .06 + fwd * .55);
        a.set(s > 0 ? .5 : -.5, 1.55, .42);   // dove restano le impronte
        const reach = smoothstep(press, s > 0 ? 0 : .12, s > 0 ? .85 : 1);   // una mano arriva prima dell'altra
        target.lerp(a, reach); target.z += Math.sin(Math.PI * reach) * .06;
        ik(root, target, B['upper' + n].len, B['fore' + n].len, pole.set(s * (.4 + p * .3), -p * 1.2, -1 + p * .8), knee, end);
        place(B['upper' + n], root, dir.subVectors(knee, root), front.set(0, 0, 1), dir.length());
        place(B['fore' + n], knee, dir.subVectors(end, knee), front, dir.length());
        orient(qa, dir, tmp.set(0, 0, 1));
        orient(qb, c.set(s * .18, 1, .03), tmp.set(0, 0, 1));
        place(B['hand' + n], end, null, null, null, qa.slerp(qb, reach));
      }
      material.uniforms.uLight.value = light;
      eyeM.opacity = clamp(eyes, 0, 1) * (.8 + .2 * Math.random());
      return planted;
    },
  };
}

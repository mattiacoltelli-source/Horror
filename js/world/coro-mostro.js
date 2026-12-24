// IL CORO (dalla foto): un nucleo di mani intrecciate, arti grossi e muscolosi che puntano a terra e ai muri, braccia che cercano.
// Le mani sono il modello a 17 ossa del gioco, messo in posa e fissato; gli arti sono modellati qui. Stessa pelle per tutto.
// Dita: due pose per mano (morph), a gruppi alternati. Le 13 membra a terra e sui muri camminano (spalla-gomito-polso); le braccia alte ruotano dalla spalla.
import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';
import { createHandKit } from './coro-hands.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), lerp = THREE.MathUtils.lerp, sm = THREE.MathUtils.smoothstep;

// lite: mani di media definizione anche dove si guarda (nel gioco); pause: lascia respirare il telefono mentre la costruisce
export async function createMostro({ base = 'assets/', low = false, lite = false, halfWidth = 1.1, pause = async () => {} } = {}) {
  const kit = await createHandKit(base), { rnd, pick } = kit;
  const tile = await new THREE.TextureLoader().loadAsync(base + 'tex/coro_pelle.webp');
  tile.colorSpace = THREE.SRGBColorSpace; tile.wrapS = tile.wrapT = THREE.RepeatWrapping; tile.anisotropy = 4;

  // pelle: stessa grana e stesso colore su mani e arti (proiettata sui tre assi), lucida appena, rilievo dai pori
  const skin = (name, map) => {
    const m = new THREE.MeshStandardMaterial({ name, map, normalMap: map ? kit.normalMap : null, vertexColors: true, roughness: .50, metalness: 0 });
    m.onBeforeCompile = (s) => {
      s.uniforms.uSkin = { value: tile };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aP;\nvarying vec3 vP;varying vec3 vN_;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = aP; vN_ = normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uSkin;varying vec3 vP;varying vec3 vN_;
vec3 tri(float k){vec3 w=pow(abs(normalize(vN_)),vec3(4.));w/=w.x+w.y+w.z;return texture2D(uSkin,vP.zy*k).rgb*w.x+texture2D(uSkin,vP.xz*k).rgb*w.y+texture2D(uSkin,vP.xy*k).rgb*w.z;}`)
        .replace('#include <map_fragment>', `
  vec3 sk = tri(2.3); float big = tri(.57).g;
  float detail = 1.;
  #ifdef USE_MAP
    detail = clamp(dot(texture2D(map, vMapUv).rgb, vec3(.3,.59,.11)) / HANDMEAN, .45, 1.45);
  #endif
  vec3 flesh = sk * vec3(.70, .43, .41) * mix(1., detail, .75);
  flesh = mix(flesh, flesh * vec3(.95, .55, .66), smoothstep(.40, .27, big));   // lividi violacei
  flesh *= .50 + .90 * smoothstep(.24, .54, tri(1.15).g);
  diffuseColor.rgb *= flesh;`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { vec3 p_ = -vViewPosition, sx = dFdx(p_), sy = dFdy(p_), r1 = cross(sy, normal), r2 = cross(normal, sx); float h = tri(5.5).g, det = dot(sx, r1);
    normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2) * .022); }`);
      s.fragmentShader = `#define HANDMEAN ${kit.handMean.toFixed(3)}\n` + s.fragmentShader;
    };
    m.customProgramCacheKey = () => name; return m;
  };
  const handMat = skin('coro-mani', kit.map), limbMat = skin('coro-arti', null);

  const group = new THREE.Group(); group.name = 'il-coro';
  const C = V(0, 1.12, -.12), R = V(.50, .54, .46);
  const torso = new THREE.Group(); torso.position.copy(C); group.add(torso);   // tutto cio' che pende sulle gambe
  const body = new THREE.Group(); torso.add(body);
  const addMesh = (parent, geos, mat, origin) => {
    if (!geos.length) return null; const g = mergeGeometries(geos); geos.forEach((x) => x.dispose());
    g.morphTargetsRelative = true;   // l'unione perde questa impostazione: senza, le mani vengono risucchiate verso il perno
    g.translate(-origin.x, -origin.y, -origin.z); g.computeBoundingSphere(); g.boundingSphere.radius += .15;
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  // ombra cotta: buio verso il cuore e sotto
  const ao = (p) => { const d = Math.hypot((p.x - C.x) / R.x, (p.y - C.y) / R.y, (p.z - C.z) / R.z); return (.30 + .70 * sm(d, .75, 1.35)) * (.55 + .45 * sm(p.y, 0, .8)); };

  const flex = [];   // mesh con le dita che si muovono
  const handGeo = (lod, pos, dir, back, size, mirror, pose, shadeFn, soft, group_) => {
    const g = kit.hand(lod, pos, dir, back, size, mirror, pose, shadeFn, soft);
    for (let k = 0; k < 2; k++) if (k !== group_) g.morphAttributes.position[k].array.fill(0);
    return g;
  };

  // il moncone dietro il polso curva ed entra nella carne (verso `into`): dritto, spuntava come un polso tagliato
  const tuck = (g, W, dir, into, size) => {
    const P = g.attributes.position, p = V(0, 0, 0), f = dir.clone().normalize(), t = into.clone().sub(W), deep = t.length(); t.normalize();
    const A = Math.max(1e-4, Math.acos(THREE.MathUtils.clamp(-f.dot(t), -1, 1))), side = t.clone().addScaledVector(f, -t.dot(f)).normalize(), ax = side.clone().cross(f), L = .03 * size, stretch = Math.max(1, (deep - L * .6) / (.025 * size));
    for (let i = 0; i < P.count; i++) {
      const s = -p.fromBufferAttribute(P, i).sub(W).dot(f); if (s <= 0) continue;
      const a = A * Math.min(1, s / L), r = L / A;
      p.addScaledVector(f, s).applyAxisAngle(ax, a).multiplyScalar(1 - .2 * Math.min(1, s / L) - .75 * sm(s, L, .053 * size)).addScaledVector(f, -r * Math.sin(a)).addScaledVector(side, r * (1 - Math.cos(a))).addScaledVector(t, Math.max(0, s - L) * stretch).add(W);
      P.setXYZ(i, p.x, p.y, p.z);
    }
    g.computeVertexNormals(); g.attributes.aP.copy(P); return g;
  };

  // --- arti: spalla, gomito, polso; la carne si gonfia sui muscoli e si stringe su gomito e polso
  const limbPath = (S, E, W) => {
    const path = new THREE.CurvePath(), a = S.clone().lerp(E, .78), b = E.clone().lerp(W, .22);
    path.add(new THREE.LineCurve3(S, a)); path.add(new THREE.QuadraticBezierCurve3(a, E, b)); path.add(new THREE.LineCurve3(b, W)); return path;
  };
  const limbGeo = (S, E, W, r, wristR, twist) => {
    const N = 34, M = 16, path = limbPath(S, E, W);
    const uE = S.distanceTo(E) / (S.distanceTo(E) + E.distanceTo(W));
    // CurvePath.getPoint e' gia' proporzionale alla lunghezza (getPointAt no): assi trasportati lungo la curva, senza torsioni
    const pts = Array.from({ length: N + 1 }, (_, i) => path.getPoint(i / N)), frames = { normals: [], binormals: [] };
    let nrm = null; for (let i = 0; i <= N; i++) { const tg = pts[Math.min(N, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
      nrm ??= Math.abs(tg.y) < .9 ? V(0, 1, 0) : V(1, 0, 0); nrm = nrm.clone().addScaledVector(tg, -nrm.dot(tg)).normalize(); frames.normals.push(nrm); frames.binormals.push(tg.clone().cross(nrm)); }
    const P = [], col = [], ix = [], p = V(0, 0, 0), bell = (u, c, w) => Math.exp(-(((u - c) / w) ** 2));
    for (let i = 0; i <= N; i++) {
      const u = i / N, c = pts[i], upper = u < uE;
      let rad = upper ? lerp(r * 1.05, r * .62, sm(u, uE * .55, uE)) : lerp(r * .62, wristR, sm(u, uE, 1));
      for (let j = 0; j <= M; j++) {
        const t = j / M * Math.PI * 2, side = (k) => .5 + .5 * Math.cos(t - k);
        const m = .70 * bell(u, uE * .50, uE * .26) * side(twist) ** 2      // bicipite
          + .45 * bell(u, uE * .68, uE * .22) * side(twist + 3.0) ** 2       // tricipite
          + .55 * bell(u, uE + (1 - uE) * .24, (1 - uE) * .20) * side(twist + 1.2) ** 2   // avambraccio
          + .30 * bell(u, uE, .035) * side(twist + 3.14) ** 3;              // punta del gomito
        const groove = Math.pow(Math.abs(Math.sin(t * 2.5 + u * 7 + twist + Math.sin(u * 13) * .7)), .35);   // solchi tra i fasci
        const vein = Math.pow(1 - Math.abs(Math.sin(t * 1.5 - u * 17 + twist * 2 + Math.sin(u * 31) * .9)), 14);
        const rr = rad * (1 + m - .20 * (1 - groove) + .07 * vein);
        p.copy(c).addScaledVector(frames.normals[i], Math.cos(t) * rr).addScaledVector(frames.binormals[i], Math.sin(t) * rr);
        p.y = Math.max(p.y, .012);
        P.push(p.x, p.y, p.z); const k = (.30 + .70 * groove) * ao(p) * (1 - .25 * vein); col.push(k, k * (1 - .08 * vein), k * (1 + .12 * vein));
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const q = i * (M + 1) + j; ix.push(q, q + 1, q + M + 1, q + 1, q + M + 2, q + M + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(ix); g.computeVertexNormals();
    g.setAttribute('aP', g.attributes.position.clone()); g.userData = { N, M, uE }; return g;
  };

  // --- ossa degli arti che camminano: 0 braccio, 1 avambraccio, 2 mano (ognuno mosso per conto suo, pelle sfumata al gomito)
  const weigh = (g, fn) => {
    const n = g.attributes.position.count, I = new Uint16Array(n * 4), Wt = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const [a, b, k] = fn(i); I.set([a, b, 0, 0], i * 4); Wt.set([1 - k, k, 0, 0], i * 4); }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(Wt, 4)); return g;
  };
  const rigid = (g, bone) => weigh(g, () => [bone, bone, 0]);
  const skinned = (geos, mat, skeleton) => {
    const g = mergeGeometries(geos); geos.forEach((x) => x.dispose()); g.morphTargetsRelative = true;
    const m = new THREE.SkinnedMesh(g, mat); m.castShadow = m.receiveShadow = true; group.add(m); m.boundingSphere = new THREE.Sphere(V(0, 1.1, 0), 2.6); m.updateMatrixWorld(true); m.bind(skeleton, m.matrixWorld); return m;
  };

  const limbs = [], gait = [];
  const M4 = new THREE.Matrix4(), fx = V(0, 0, 0), fy = V(0, 0, 0), fz = V(0, 0, 0);
  const frame = (d, pole) => { fx.copy(d).normalize(); fy.copy(pole).addScaledVector(fx, -pole.dot(fx)).normalize(); fz.crossVectors(fx, fy); return new THREE.Quaternion().setFromRotationMatrix(M4.makeBasis(fx, fy, fz)); };
  const limb = async (kind, S, E, W, { r = .10, size = 1.6, dir, back, pose, mirror = rnd() < .5, grips = 4 } = {}) => {
    const walks = kind !== 'arm', wristR = .030 * size;
    const tube = limbGeo(S, E, W, r, wristR, rnd() * 6.28);
    const hands = [], gr = limbs.length % 2;
    await pause();
    hands.push(handGeo(!low && !lite && W.z > .3 ? 'mano-vicina' : 'mano-lontana', W, dir, back, size * 1.12, mirror, pose, ao, .25, gr));
    tuck(hands[0], W, dir, W.clone().lerp(E, .15), size); if (walks) rigid(hands[0], 2);
    const path = limbPath(S, E, W), uE = S.distanceTo(E) / (S.distanceTo(E) + E.distanceTo(W));
    for (let i = 0; i < grips; i++) {   // mani piccole aggrappate all'arto
      const first = rnd() < .65, k = .15 + rnd() * .7, u = first ? k * uE : uE + k * (1 - uE), mid = path.getPoint(u), axis = path.getPoint(u + .02).sub(path.getPoint(u - .02)).normalize();
      const out = V(rnd() - .5, rnd() * .4, rnd() * .9).addScaledVector(axis, -axis.dot(V(0, 0, 1)) * .5).addScaledVector(axis, 0); out.addScaledVector(axis, -out.dot(axis)).normalize();
      const around = new THREE.Vector3().crossVectors(axis, out).multiplyScalar(rnd() < .5 ? 1 : -1);
      const at = mid.clone().addScaledVector(out, r * (first ? 1.05 : .72)).addScaledVector(around, -.07);
      const sz = 1.05 + rnd() * .3, g = handGeo('mano-folla', at, around.addScaledVector(out, -.25).normalize(), out, sz, rnd() < .5, pick(['stretta', 'artiglio', 'stretta']), ao, 1, gr);
      tuck(g, at, around, mid, sz);
      hands.push(walks ? rigid(g, first ? 0 : 1) : g);
    }
    const ph = rnd() * 6.28, side = Math.sign(S.x) || 1;
    if (!walks) {
      const pivot = new THREE.Group(); pivot.position.copy(S).sub(C); torso.add(pivot);
      addMesh(pivot, [tube], limbMat, S); flex.push(addMesh(pivot, hands, handMat, S));
      limbs.push({ kind, pivot, side, ph }); return;
    }
    const { N, M } = tube.userData;
    weigh(tube, (i) => { const u = Math.floor(i / (M + 1)) / N; return u < uE + .09 ? [0, 1, sm(u, uE - .09, uE + .09)] : [1, 2, sm(u, .93, 1) * .7]; });
    const bones = [S, E, W].map((p) => { const bn = new THREE.Bone(); bn.position.copy(p); group.add(bn); bn.updateMatrixWorld(true); return bn; });
    const skeleton = new THREE.Skeleton(bones);
    skinned([tube], limbMat, skeleton);
    const mesh = skinned(hands, handMat, skeleton); flex.push(mesh);
    const axis = W.clone().sub(S).normalize(), pole = E.clone().sub(S); pole.addScaledVector(axis, -pole.dot(axis)).normalize();
    const n = kind === 'wall' ? V(-Math.sign(W.x), 0, 0) : V(0, 1, 0), fwd = dir.clone().addScaledVector(n, -dir.dot(n)).normalize();
    limbs.push({ kind, side, ph });
    gait.push({ kind, side, mesh, bones, S: S.clone(), home: W.clone(), pole, n, tiltAxis: n.clone().cross(fwd), L1: S.distanceTo(E), L2: E.distanceTo(W),
      rest: [frame(E.clone().sub(S), pole).invert(), frame(W.clone().sub(E), pole).invert()], foot: W.clone(), from: W.clone(), to: W.clone(), p: 1, dur: .4, lift: .15, jit: Math.random() });
  };

  const w = halfWidth - .035;
  // gambe: [spalla, gomito, polso]; le mani appoggiate a terra, dita in fuori
  for (const [i, [S, E, Wp]] of [[[-.30, .85, .15], [-.66, .80, .55], [-.55, .10, .88]], [[.26, .80, .18], [.50, .72, .72], [.22, .10, 1.02]], [[-.40, .80, -.05], [-.96, .86, .22], [-.90, .11, .50]],
    [[.42, .86, -.02], [.98, .92, .20], [.86, .11, .58]], [[-.38, .80, -.30], [-.90, .76, -.34], [-.82, .10, -.08]], [[.38, .78, -.30], [.92, .72, -.40], [.88, .10, -.12]],
    [[-.25, .80, -.40], [-.55, .84, -.90], [-.50, .10, -1.10]], [[.22, .78, -.42], [.52, .76, -.95], [.62, .10, -1.00]], [[-.08, .70, .25], [-.20, .48, .62], [-.14, .09, .70]],
  ].entries()) { const s = V(...S), e = V(...E), t = V(...Wp), dir = V(t.x - s.x, 0, t.z - s.z).normalize(); dir.y = -.30;
    await limb('leg', s, e, t, { r: i < 4 ? .118 : .10, size: i < 2 || i === 3 ? 1.75 : 1.45, dir, back: V(0, 1, 0), pose: pick(['artiglio', 'artiglio', 'aperta']) }); }
  // braccia contro i muri: il palmo si appoggia, le dita si allargano verso di te
  for (const [S, E, Wp, n] of [[[-.40, 1.30, .05], [-.80, 1.78, .25], [-w, 1.45, .62], 1], [[.40, 1.36, 0], [.78, 1.92, .12], [w, 1.74, .42], -1], [[.42, 1.05, -.2], [.82, 1.50, -.55], [w, 1.02, -.34], -1], [[-.40, 1.08, -.22], [-.84, 1.56, -.50], [-w, 1.10, -.36], 1]])
    await limb('wall', V(...S), V(...E), V(...Wp), { r: .092, size: 1.5, dir: V(0, .25, .97), back: V(n, 0, 0), pose: 'aperta', mirror: n > 0, grips: 3 });
  // braccia alte e tese, che cercano
  for (const [i, [S, E, Wp]] of [[[-.25, 1.52, -.05], [-.62, 2.02, -.05], [-.78, 2.02, .48]], [[.10, 1.60, 0], [.02, 2.10, .12], [.30, 2.18, .55]], [[.34, 1.42, .2], [.74, 1.55, .50], [.55, 1.38, .98]],
    [[-.36, 1.22, .24], [-.72, 1.20, .62], [-.42, 1.02, 1.02]], [[-.05, 1.55, -.25], [-.18, 2.12, -.55], [-.05, 2.28, -.18]]].entries()) { const t = V(...Wp), e = V(...E), dir = t.clone().sub(e).normalize().add(V(0, -.55, .15)).normalize();
      await limb('arm', V(...S), e, t, { r: i < 4 ? .095 : .075, size: 1.45, dir, back: V(0, .9, .35), pose: i % 2 ? 'cerca' : 'artiglio', grips: 3 }); }
  // due gruppi che si alternano: sinistra/destra e davanti/dietro sfasati (prima le 9 a terra, poi le 4 sui muri)
  [0, 1, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1, 0].forEach((grp, i) => { gait[i].grp = grp; });

  // --- nucleo: carne sotto, poi mani che la stringono e braccia sottili che si accavallano
  const core = new THREE.SphereGeometry(1, 72, 54); { const P = core.attributes.position, col = [], p = V(0, 0, 0);
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); const n = Math.sin(p.x * 9 + p.y * 5) * Math.sin(p.y * 8 - p.z * 6) * Math.sin(p.z * 10 + p.x * 4); p.multiply(R).multiplyScalar(.74 + .12 * n).add(C); P.setXYZ(i, p.x, p.y, p.z); const k = .20 + .18 * n; col.push(k, k, k); }
    core.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); core.computeVertexNormals(); core.setAttribute('aP', core.attributes.position.clone()); }
  addMesh(body, [core], limbMat, C);

  const surf = (u, t, k) => { const s = Math.sqrt(1 - u * u); return V(C.x + Math.cos(t) * s * R.x * k, C.y + u * R.y * k, C.z + Math.sin(t) * s * R.z * k); };
  const coreHands = [], count = low ? 70 : 100;
  for (let i = 0; i < count; i++) {
    if (i % 6 === 0) await pause();
    const u = 1 - 2 * (i + .5) / count, t = i * 2.39996, p = surf(u, t, .94 + rnd() * .16), out = p.clone().sub(C).divide(R).divide(R).normalize();
    const dir = V(rnd() - .5, rnd() - .5, rnd() - .5).addScaledVector(out, 0); dir.addScaledVector(out, -dir.dot(out)).normalize().addScaledVector(out, -.18).normalize();
    p.addScaledVector(dir, -.09);
    const sz = 1.25 + rnd() * .45;
    coreHands.push(tuck(handGeo(out.z > .6 ? 'mano-lontana' : 'mano-folla', p, dir, out, sz, rnd() < .5, pick(['stretta', 'stretta', 'artiglio', 'molle']), ao, 1, i % 2), p, dir, p.clone().addScaledVector(out, -.12), sz));
  }
  const arms = [];
  for (let i = 0; i < 9; i++) {   // avambracci che si incrociano davanti al nucleo
    const u0 = -.7 + rnd() * 1.4, t0 = (i % 2 ? .1 : 3.0) + (rnd() - .5) * .5, u1 = u0 + (rnd() - .5) * .7, t1 = 1.57 + (rnd() - .5) * .9;
    const S = surf(u0, t0, .92), E = surf((u0 + u1) / 2, (t0 + t1) / 2, 1.20), W = surf(u1, t1, 1.19);
    arms.push(limbGeo(S, E, W, .062, .034, rnd() * 6.28));
    const dir = W.clone().sub(E).normalize(), out = W.clone().sub(C).normalize(); dir.addScaledVector(out, -.35).normalize();
    await pause();
    const sz = 1.35 + rnd() * .3;
    coreHands.push(tuck(handGeo(low || lite ? 'mano-lontana' : 'mano-vicina', W, dir, out, sz, i % 2 === 0, pick(['stretta', 'artiglio', 'molle']), ao, .6, i % 2), W, dir, W.clone().lerp(E, .3), sz));
  }
  addMesh(body, arms, limbMat, C);
  flex.push(addMesh(body, coreHands, handMat, C));

  let triangles = 0; group.traverse((o) => { if (o.isMesh) triangles += o.geometry.index.count / 3; });

  // --- camminata: la mano appoggiata resta ferma dov'e' (coordinate del corridoio), il corpo le passa sopra; quando resta troppo indietro si alza e va avanti
  const api = { onStep: null };
  const s0 = V(0, 0, 0), goal = V(0, 0, 0), d = V(0, 0, 0), pole = V(0, 0, 0), elbow = V(0, 0, 0), wrist = V(0, 0, 0), qa = new THREE.Quaternion(), qy = new THREE.Quaternion();
  let at = 0, vz = 0, bob = 0, bobV = 0, sway = 0, fidget = 2;
  const plant = (z) => { at = z; vz = 0; bob = bobV = sway = 0; for (const l of gait) { l.foot.copy(l.home); l.foot.z += z + (l.jit - .5) * .08; l.p = 1; } };
  const step = (l, to, dur, lift) => { l.from.copy(l.foot); l.to.copy(to); l.p = 0; l.dur = dur; l.lift = lift; };
  const walk = (dt, z) => {
    if (Math.abs(z - at) > .25) plant(z);   // spostato al buio: le mani si ritrovano gia' a posto
    if (dt <= 0) return;
    vz += ((z - at) / dt - vz) * Math.min(1, dt * 8); at = z;
    const speed = Math.abs(vz), moving = speed > .04;
    let air = 0;
    for (const l of gait) {
      if (l.p >= 1) continue;
      l.p = Math.min(1, l.p + dt / l.dur);
      const k = l.p * l.p * (3 - 2 * l.p);
      l.foot.lerpVectors(l.from, l.to, k).addScaledVector(l.n, l.lift * Math.sin(Math.PI * Math.pow(l.p, .8)));   // si stacca svelta, ricade di peso
      if (l.p < 1) air++; else { bobV -= .075; api.onStep?.(l); }
    }
    // chi e' rimasto piu' indietro parte per primo; l'altro gruppo aspetta che quello in volo stia per atterrare
    const due = [];
    for (const l of gait) {
      if (l.p < 1) continue;
      const dz = z + l.home.z - l.foot.z, off = Math.hypot(l.home.x - l.foot.x, l.home.y - l.foot.y, dz);
      const late = moving ? dz * Math.sign(vz) - (.16 + .08 * l.jit) : off - .12;
      if (late > 0 || off > .42) due.push([Math.max(late, off - .42), l]);
    }
    due.sort((a, b) => b[0] - a[0]);
    for (const [, l] of due) {
      if (air >= 4 || gait.some((o) => o.p < .62 && o.grp !== l.grp)) continue;
      const dur = THREE.MathUtils.clamp(.64 - speed * .42, .28, .64) * (.85 + .3 * l.jit);
      goal.copy(l.home); goal.z += z + vz * dur + THREE.MathUtils.clamp(vz * .65, -.24, .24) + (Math.random() - .5) * .05;
      if (l.kind === 'leg') goal.x += (Math.random() - .5) * .06;
      step(l, goal, dur, (l.kind === 'leg' ? .22 : .15) * (.8 + .5 * Math.random())); air++;
    }
    // da fermo ogni tanto una mano si alza e tasta piu' in la'
    if (!moving && !air && (fidget -= dt) < 0) {
      const l = gait[Math.floor(Math.random() * gait.length)];
      goal.copy(l.home); goal.z += z + (Math.random() - .5) * .14; if (l.kind === 'leg') goal.x += (Math.random() - .5) * .14;
      step(l, goal, .6 + Math.random() * .3, .2); fidget = 1.4 + Math.random() * 2.6;
    }
  };
  // gomito e polso di ogni arto: la spalla segue il busto, la mano sta dove e' appoggiata
  const solve = (lunge) => {
    gait.forEach((l, i) => {
      s0.copy(l.S).sub(C).applyQuaternion(torso.quaternion).add(torso.position);
      goal.copy(l.foot); goal.z -= at;
      if (i < 2) { goal.y += .46 * lunge; goal.z += .28 * lunge; }   // nello scatto le due davanti si alzano verso di te
      d.copy(goal).sub(s0); const reach = THREE.MathUtils.clamp(d.length(), Math.abs(l.L1 - l.L2) + .03, (l.L1 + l.L2) * .998); d.normalize();
      pole.copy(l.pole).applyQuaternion(torso.quaternion); pole.addScaledVector(d, -pole.dot(d)).normalize();
      const cos = THREE.MathUtils.clamp((l.L1 * l.L1 + reach * reach - l.L2 * l.L2) / (2 * l.L1 * reach), -1, 1);
      elbow.copy(s0).addScaledVector(d, l.L1 * cos).addScaledVector(pole, l.L1 * Math.sqrt(1 - cos * cos));
      wrist.copy(s0).addScaledVector(d, reach);
      const [b0, b1, b2] = l.bones;
      b0.position.copy(s0); b0.quaternion.copy(frame(fx.copy(elbow).sub(s0).clone(), pole)).multiply(l.rest[0]);
      b1.position.copy(elbow).add(goal).sub(wrist);   // tutto steso: l'avambraccio si allunga di un pelo, la mano non scivola
      b1.quaternion.copy(frame(fx.copy(wrist).sub(elbow).clone(), pole)).multiply(l.rest[1]);
      // polso: in volo le dita pendono, prima di toccare si aprono in su, poi il palmo si stende
      const air = l.p < 1 ? Math.sin(Math.PI * l.p) : 0, tilt = air * (1.15 * (1 - l.p) - .4 * l.p) + (i < 2 ? -.5 * lunge : 0);
      b2.position.copy(goal); b2.quaternion.setFromAxisAngle(l.tiltAxis, tilt).multiply(qy.setFromAxisAngle(l.n, air * (l.jit - .5) * .3));
      l.reach = reach / (l.L1 + l.L2); l.gap = wrist.distanceTo(goal);   // quanto si e' allungato
    });
  };

  // t, dt: secondi; z: dove sta la creatura nel corridoio; anger: 0..1; lunge: 0..1 lo scatto
  const update = (t, dt, { z = 0, anger = 0, lunge = 0 } = {}) => {
    group.position.z = z; walk(dt, z);
    const a = 1 + anger * 2;
    // il busto: si abbassa quando le mani picchiano a terra, si butta sul lato che regge, si piega nel verso in cui va
    let lean = 0, air = 0; for (const l of gait) if (l.p < 1) { air++; lean -= l.side * Math.sin(Math.PI * l.p); }
    for (let left = Math.min(dt, .1); left > 0; left -= .016) { const h = Math.min(left, .016); bobV += ((-.012 * air - bob) * 70 - bobV * 9) * h; bob += bobV * h; }
    sway += (THREE.MathUtils.clamp(lean * .03, -.06, .06) - sway) * Math.min(1, dt * 5);
    torso.position.set(C.x + sway, C.y + bob + Math.sin(t * 1.3) * .008, C.z + lunge * .22);
    torso.rotation.set(THREE.MathUtils.clamp(vz * .14, -.1, .1) + lunge * .12 + bobV * .12, Math.sin(t * .47) * .02 + sway * .5, -sway * .9);
    flex.forEach((m, i) => {
      const own = gait.find((l) => l.mesh === m), curl = own && own.p < 1 ? Math.sin(Math.PI * own.p) * .9 : 0;
      m.morphTargetInfluences[0] = Math.max(0, kit.wave(t, i * 1.7, a) * (own ? .35 : .9) + anger * .2 + lunge + curl);
      m.morphTargetInfluences[1] = Math.max(0, kit.wave(t, i * 1.7 + 3.1, a) * (own ? .35 : .9) + anger * .2 + lunge + curl);
    });
    const br = Math.sin(t * 1.3) * .018 + Math.sin(t * 3.1) * .006;
    body.scale.set(1 + br, 1 - br * .7, 1 + br);
    for (const l of limbs) {
      if (!l.pivot) continue;
      const w_ = kit.wave(t, l.ph, a * .8);
      l.pivot.rotation.set(w_ * .07 + lunge * .34 - bobV * .5, kit.wave(t, l.ph + 2, a) * .09 + sway * .8, l.side * (w_ * .03 - lunge * .08) + sway * .6);
      l.pivot.scale.setScalar(1 + lunge * .22);
    }
    solve(lunge);
  };
  plant(0); update(0, 0, {});
  return Object.assign(api, { group, update, plant, gait, stats: { triangles, limbs: limbs.length } });
}

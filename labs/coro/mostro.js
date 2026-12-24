// IL CORO (dalla foto): un nucleo di mani intrecciate, arti grossi e muscolosi che puntano a terra e ai muri, braccia che cercano.
// Le mani sono il modello a 17 ossa del gioco, messo in posa e fissato; gli arti sono modellati qui. Stessa pelle per tutto.
// Dita: due pose per mano (morph), a gruppi alternati. Arti: ognuno ruota dalla sua spalla.
import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';
import { createHandKit } from './kit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), lerp = THREE.MathUtils.lerp, sm = THREE.MathUtils.smoothstep;

export async function createMostro({ base = '../../assets/', low = false, halfWidth = 1.1 } = {}) {
  const kit = await createHandKit(base), { rnd, pick } = kit;
  const tile = await new THREE.TextureLoader().loadAsync(new URL('./pelle.webp', import.meta.url).href);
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
  const body = new THREE.Group(); body.position.copy(C); group.add(body);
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

  // --- arti: spalla, gomito, polso; la carne si gonfia sui muscoli e si stringe su gomito e polso
  const limbGeo = (S, E, W, r, wristR, twist) => {
    const N = 34, M = 16, path = new THREE.CurvePath(), a = S.clone().lerp(E, .78), b = E.clone().lerp(W, .22);
    path.add(new THREE.LineCurve3(S, a)); path.add(new THREE.QuadraticBezierCurve3(a, E, b)); path.add(new THREE.LineCurve3(b, W));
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
    g.setAttribute('aP', g.attributes.position.clone()); return g;
  };

  const limbs = [];
  const limb = (kind, S, E, W, { r = .10, size = 1.6, dir, back, pose, mirror = rnd() < .5, grips = 4 } = {}) => {
    const pivot = new THREE.Group(); pivot.position.copy(S); group.add(pivot);
    const wristR = .030 * size;
    addMesh(pivot, [limbGeo(S, E, W, r, wristR, rnd() * 6.28)], limbMat, S);
    const hands = [], gr = limbs.length % 2;
    hands.push(handGeo(!low && W.z > .3 ? 'mano-vicina' : 'mano-lontana', W, dir, back, size * 1.12, mirror, pose, ao, .25, gr));
    for (let i = 0; i < grips; i++) {   // mani piccole aggrappate all'arto
      const first = rnd() < .65, k = .15 + rnd() * .7, a = first ? S : E, b = first ? E : W, axis = b.clone().sub(a).normalize();
      const out = V(rnd() - .5, rnd() * .4, rnd() * .9).addScaledVector(axis, -axis.dot(V(0, 0, 1)) * .5).addScaledVector(axis, 0); out.addScaledVector(axis, -out.dot(axis)).normalize();
      const around = new THREE.Vector3().crossVectors(axis, out).multiplyScalar(rnd() < .5 ? 1 : -1);
      const at = a.clone().lerp(b, k).addScaledVector(out, r * (first ? 1.05 : .72)).addScaledVector(around, -.07);
      hands.push(handGeo('mano-folla', at, around.addScaledVector(out, -.25).normalize(), out, 1.05 + rnd() * .3, rnd() < .5, pick(['stretta', 'artiglio', 'stretta']), ao, 1, gr));
    }
    const m = addMesh(pivot, hands, handMat, S); flex.push(m);
    limbs.push({ kind, pivot, side: Math.sign(S.x) || 1, ph: rnd() * 6.28 });
  };

  const w = halfWidth - .035;
  // gambe: [spalla, gomito, polso]; le mani appoggiate a terra, dita in fuori
  [[[-.30, .85, .15], [-.66, .80, .55], [-.55, .10, .88]], [[.26, .80, .18], [.50, .72, .72], [.22, .10, 1.02]], [[-.40, .80, -.05], [-.96, .86, .22], [-.90, .11, .50]],
    [[.42, .86, -.02], [.98, .92, .20], [.86, .11, .58]], [[-.38, .80, -.30], [-.90, .76, -.34], [-.82, .10, -.08]], [[.38, .78, -.30], [.92, .72, -.40], [.88, .10, -.12]],
    [[-.25, .80, -.40], [-.55, .84, -.90], [-.50, .10, -1.10]], [[.22, .78, -.42], [.52, .76, -.95], [.62, .10, -1.00]], [[-.08, .70, .25], [-.20, .48, .62], [-.14, .09, .70]],
  ].forEach(([S, E, Wp], i) => { const s = V(...S), e = V(...E), t = V(...Wp), dir = V(t.x - s.x, 0, t.z - s.z).normalize(); dir.y = -.30;
    limb('leg', s, e, t, { r: i < 4 ? .118 : .10, size: i < 2 || i === 3 ? 1.75 : 1.45, dir, back: V(0, 1, 0), pose: pick(['artiglio', 'artiglio', 'aperta']) }); });
  // braccia contro i muri: il palmo si appoggia, le dita si allargano verso di te
  [[[-.40, 1.30, .05], [-.80, 1.78, .25], [-w, 1.45, .62], 1], [[.40, 1.36, 0], [.78, 1.92, .12], [w, 1.74, .42], -1], [[.42, 1.05, -.2], [.82, 1.50, -.55], [w, 1.02, -.34], -1], [[-.40, 1.08, -.22], [-.84, 1.56, -.50], [-w, 1.10, -.36], 1]]
    .forEach(([S, E, Wp, n]) => limb('wall', V(...S), V(...E), V(...Wp), { r: .092, size: 1.5, dir: V(0, .25, .97), back: V(n, 0, 0), pose: 'aperta', mirror: n > 0, grips: 3 }));
  // braccia alte e tese, che cercano
  [[[-.25, 1.52, -.05], [-.62, 2.02, -.05], [-.78, 2.02, .48]], [[.10, 1.60, 0], [.02, 2.10, .12], [.30, 2.18, .55]], [[.34, 1.42, .2], [.74, 1.55, .50], [.55, 1.38, .98]],
    [[-.36, 1.22, .24], [-.72, 1.20, .62], [-.42, 1.02, 1.02]], [[-.05, 1.55, -.25], [-.18, 2.12, -.55], [-.05, 2.28, -.18]]]
    .forEach(([S, E, Wp], i) => { const t = V(...Wp), e = V(...E), dir = t.clone().sub(e).normalize().add(V(0, -.55, .15)).normalize();
      limb('arm', V(...S), e, t, { r: i < 4 ? .095 : .075, size: 1.45, dir, back: V(0, .9, .35), pose: i % 2 ? 'cerca' : 'artiglio', grips: 3 }); });

  // --- nucleo: carne sotto, poi mani che la stringono e braccia sottili che si accavallano
  const core = new THREE.SphereGeometry(1, 72, 54); { const P = core.attributes.position, col = [], p = V(0, 0, 0);
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); const n = Math.sin(p.x * 9 + p.y * 5) * Math.sin(p.y * 8 - p.z * 6) * Math.sin(p.z * 10 + p.x * 4); p.multiply(R).multiplyScalar(.74 + .12 * n).add(C); P.setXYZ(i, p.x, p.y, p.z); const k = .20 + .18 * n; col.push(k, k, k); }
    core.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); core.computeVertexNormals(); core.setAttribute('aP', core.attributes.position.clone()); }
  addMesh(body, [core], limbMat, C);

  const surf = (u, t, k) => { const s = Math.sqrt(1 - u * u); return V(C.x + Math.cos(t) * s * R.x * k, C.y + u * R.y * k, C.z + Math.sin(t) * s * R.z * k); };
  const coreHands = [], count = low ? 70 : 100;
  for (let i = 0; i < count; i++) {
    const u = 1 - 2 * (i + .5) / count, t = i * 2.39996, p = surf(u, t, .94 + rnd() * .16), out = p.clone().sub(C).divide(R).divide(R).normalize();
    const dir = V(rnd() - .5, rnd() - .5, rnd() - .5).addScaledVector(out, 0); dir.addScaledVector(out, -dir.dot(out)).normalize().addScaledVector(out, -.18).normalize();
    p.addScaledVector(dir, -.09);
    coreHands.push(handGeo(out.z > .6 ? 'mano-lontana' : 'mano-folla', p, dir, out, 1.25 + rnd() * .45, rnd() < .5, pick(['stretta', 'stretta', 'artiglio', 'molle']), ao, 1, i % 2));
  }
  const arms = [];
  for (let i = 0; i < 9; i++) {   // avambracci che si incrociano davanti al nucleo
    const u0 = -.7 + rnd() * 1.4, t0 = (i % 2 ? .1 : 3.0) + (rnd() - .5) * .5, u1 = u0 + (rnd() - .5) * .7, t1 = 1.57 + (rnd() - .5) * .9;
    const S = surf(u0, t0, .92), E = surf((u0 + u1) / 2, (t0 + t1) / 2, 1.20), W = surf(u1, t1, 1.19);
    arms.push(limbGeo(S, E, W, .062, .034, rnd() * 6.28));
    const dir = W.clone().sub(E).normalize(), out = W.clone().sub(C).normalize(); dir.addScaledVector(out, -.35).normalize();
    coreHands.push(handGeo(low ? 'mano-lontana' : 'mano-vicina', W, dir, out, 1.35 + rnd() * .3, i % 2 === 0, pick(['stretta', 'artiglio', 'molle']), ao, .6, i % 2));
  }
  addMesh(body, arms, limbMat, C);
  flex.push(addMesh(body, coreHands, handMat, C));

  let triangles = 0; group.traverse((o) => { if (o.isMesh) triangles += o.geometry.index.count / 3; });

  // t: secondi; anger: 0..1; step: 0..1 fase del passo (avanza); lunge: 0..1 lo scatto
  const update = (t, { anger = 0, step = 0, lunge = 0 } = {}) => {
    const a = 1 + anger * 2;
    flex.forEach((m, i) => { m.morphTargetInfluences[0] = Math.max(0, kit.wave(t, i * 1.7, a) * .9 + anger * .2 + lunge); m.morphTargetInfluences[1] = Math.max(0, kit.wave(t, i * 1.7 + 3.1, a) * .9 + anger * .2 + lunge); });
    const br = Math.sin(t * 1.3) * .018 + Math.sin(t * 3.1) * .006;
    body.scale.set(1 + br, 1 - br * .7, 1 + br); body.rotation.z = Math.sin(t * .47) * .02;
    limbs.forEach((l, i) => {
      const w_ = kit.wave(t, l.ph, a * .8), r = l.pivot.rotation;
      if (l.kind === 'arm') r.set(w_ * .07 + lunge * .34, kit.wave(t, l.ph + 2, a) * .09, l.side * (w_ * .03 - lunge * .08));
      else if (l.kind === 'leg') { const s = step > 0 ? Math.max(0, Math.sin(step * Math.PI * 2 + (i % 2) * Math.PI)) : 0; r.set(-s * .16, 0, l.side * s * .05); }
      else r.set(w_ * .012, 0, 0);
      l.pivot.scale.setScalar(l.kind === 'arm' ? 1 + lunge * .22 : 1);
    });
  };
  update(0);
  return { group, update, stats: { triangles, limbs: limbs.length } };
}

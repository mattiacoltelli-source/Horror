// L'ECLISSE — l'onda del finale alternativo (per ora solo in prova con ?onda=eclisse).
// Carica: la stanza si spegne, la polvere entra a spirale e nasce una sfera nera con la corona che brucia. Silenzio. Lancio con una scia a vortice e crepe di luce
// sul pavimento. Nel petto risucchia tutto, poi esplode in un anello; lei si riempie di crepe e vola via in cenere.
// Le immagini hanno il fondo nero: in somma di luce il nero sparisce. Nessuna luce in piu': usa la "warm" della torre.
import * as THREE from 'three';

export const CHARGE = 1.6, HUSH = .45, IMPLODE = .45, BLAST = 1.2;
const DISC = .336, RING = .547;   // dove sta il bordo del disco (e dell'anello) dentro l'immagine
const { clamp, lerp, smoothstep: ss } = THREE.MathUtils;

const V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const shader = (uniforms, fragmentShader, extra = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: V, fragmentShader, transparent: true, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, ...extra });

const ORB = `uniform sampler2D uMap; uniform float uT, uPow, uA; varying vec2 vUv;
  vec2 rot(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
  void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x + .0001);
    float w = smoothstep(.34, .5, r) * (.035 * sin(a * 7.0 + uT * 3.1) + .022 * sin(a * 13.0 - uT * 4.7));   // la corona ribolle
    vec3 c = max(texture2D(uMap, rot(p, uT * .23) * (1.0 - w) * .5 + .5).rgb, texture2D(uMap, rot(p, -uT * .37) * (1.0 + w * 1.4) * .5 + .5).rgb * .85);
    float core = 1.0 - smoothstep(.322, .34, r);
    gl_FragColor = vec4(c * uPow * (1.0 - smoothstep(.82, 1.0, r)) * uA, core * uA); }`;
const TEX = 'uniform sampler2D uMap; uniform float uA; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(uMap, vUv).rgb * uA, 1.0); }';
const CRACK = `uniform sampler2D uMap; uniform float uA, uOpen, uT; varying vec2 vUv;
  void main(){ float r = length(vUv - .5) * 2.0;   // si aprono dal centro e corrono verso fuori
    float m = 1.0 - smoothstep(uOpen * 1.15 - .12, uOpen * 1.15, r), tip = smoothstep(uOpen * 1.15 - .3, uOpen * 1.15 - .06, r);
    vec3 c = texture2D(uMap, vUv).rgb * (1.0 + tip * 1.2) * (.88 + .12 * sin(uT * 9.0 - r * 14.0));
    gl_FragColor = vec4(c * m * uA * (1.0 - smoothstep(.75, 1.0, r)), 1.0); }`;
const RIBBON = `uniform sampler2D uMap; uniform float uA; varying vec2 vUv;
  void main(){ vec3 c = texture2D(uMap, vec2(mix(.08, .93, vUv.x), mix(.22, .8, vUv.y))).rgb;
    gl_FragColor = vec4(c * uA * smoothstep(0.0, .3, vUv.x) * smoothstep(0.0, .2, vUv.y) * smoothstep(1.0, .8, vUv.y), 1.0); }`;

const dot = () => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 31);
  r.addColorStop(0, '#fff'); r.addColorStop(.35, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };

function points(n, size, map) {
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)).setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ map, size, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }));
  p.visible = false; p.frustumCulled = false; p.renderOrder = 13; return p;
}
const put = (p, i, x, y, z, k, warm = 1) => { p.geometry.attributes.position.setXYZ(i, x, y, z); p.geometry.attributes.color.setXYZ(i, k, k * lerp(.62, .86, warm), k * lerp(.3, .62, warm)); };
const flush = (p) => { p.geometry.attributes.position.needsUpdate = p.geometry.attributes.color.needsUpdate = true; };

export function createEclipseFx({ group, camera, audio, player, warm, reduced = false }) {
  const F = { active: false, t: 0 };
  const loader = new THREE.TextureLoader(), loads = [];
  const tex = (n) => { let t; loads.push(new Promise((done) => { t = loader.load(`./assets/tex/eclisse/${n}.jpg`, done, undefined, done); })); t.anisotropy = 4; return t; };   // colori presi cosi' come sono (niente conversioni)
  const maps = { orb: tex('sfera'), ring: tex('anello'), crack: tex('crepe'), trail: tex('scia') }, spot = dot();
  F.ready = Promise.all(loads); F.maps = maps;

  const quad = (mat, parent, order) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); m.visible = false; m.frustumCulled = false; m.renderOrder = order; parent.add(m); return m; };
  const orbMat = (depthTest) => shader({ uMap: { value: maps.orb }, uT: { value: 0 }, uPow: { value: 1 }, uA: { value: 1 } }, ORB, { depthTest, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const sized = (m, R) => m.scale.setScalar(R / DISC);   // R = raggio del disco nero

  // la piccola eclisse tenuta in mano, in attesa
  const handOrb = F.handOrb = quad(orbMat(false), camera, 12); handOrb.name = 'eclisse-mano';
  const orb = quad(orbMat(false), group, 14);
  // il buio che cala nella stanza e il lampo (davanti alla camera)
  const screen = (color, order, blending) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false, toneMapped: false, blending })); m.position.z = -.3; m.visible = false; m.frustumCulled = false; m.renderOrder = order; camera.add(m); return m; };
  const dark = screen(0x000000, 6, THREE.NormalBlending), flash = screen(0xfff1d6, 16, THREE.NormalBlending);
  // la scia: tre nastri avvolti attorno alla traiettoria
  const NS = 36, strands = [0, 1, 2].map(() => {
    const g = new THREE.BufferGeometry(), uv = new Float32Array(NS * 4), idx = [];
    for (let i = 0; i < NS; i++) { uv.set([i / (NS - 1), 0, i / (NS - 1), 1], i * 4); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NS * 6), 3)).setAttribute('uv', new THREE.BufferAttribute(uv, 2)).setIndex(idx);
    const m = new THREE.Mesh(g, shader({ uMap: { value: maps.trail }, uA: { value: 0 } }, RIBBON, { depthTest: false })); m.visible = false; m.frustumCulled = false; m.renderOrder = 11; group.add(m); return m;
  });
  // anelli d'urto (di fronte) e a terra
  const rings = [0, 1].map(() => quad(shader({ uMap: { value: maps.ring }, uA: { value: 0 } }, TEX, { depthTest: false }), group, 12));
  const floorRing = quad(shader({ uMap: { value: maps.ring }, uA: { value: 0 } }, TEX), group, 9); floorRing.rotation.x = -Math.PI / 2;
  // crepe di luce: tre lungo il volo, una grande sotto di lei
  const cracks = [0, 1, 2, 3].map((i) => { const m = quad(shader({ uMap: { value: maps.crack }, uA: { value: 0 }, uOpen: { value: 0 }, uT: { value: 0 } }, CRACK, { polygonOffset: true, polygonOffsetFactor: -2 }), group, 8); m.rotation.x = -Math.PI / 2; m.rotation.z = i * 1.9; return m; });
  const born = [-1, -1, -1, -1];
  // polvere che entra nella sfera, cenere che sale da lei
  const NM = reduced ? 50 : 130, NA = reduced ? 80 : 260, motes = points(NM, .007, spot), ash = points(NA, .075, spot); group.add(motes, ash);
  const mseed = Array.from({ length: NM }, () => [Math.random(), Math.random() * 6.283, Math.random() * 2 - 1, .6 + Math.random()]);
  const aseed = Array.from({ length: NA }, () => ({ a: Math.random() * 6.283, r: Math.sqrt(Math.random()) * .36, y: Math.random() * 1.9, v: .45 + Math.random() * .8, p: Math.random() * 6.283, d: Math.random() }));
  F.roots = [orb, dark, flash, ...strands, ...rings, floorRing, ...cracks, motes, ash];

  const S = new THREE.Vector3(), T = new THREE.Vector3(), H = new THREE.Vector3(), C = new THREE.Vector3(), tmp = new THREE.Vector3(), dir = new THREE.Vector3(), n1 = new THREE.Vector3(), n2 = new THREE.Vector3(), eye = new THREE.Vector3(), side = new THREE.Vector3(), tan = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), ashAt = new THREE.Vector3();
  let t = 0, clock = 0, dur = .8, phase = 'idle', ashT = -1;

  // punto della traiettoria (0 = mano, 1 = petto), con un arco cosi' il volo si vede anche da dietro
  const path = (f, out) => { out.lerpVectors(S, T, f); const s = Math.sin(Math.PI * f); out.x += n1.x * s * .38; out.y += s * .16; out.z += n1.z * s * .38; return out; };
  const face = (m) => m.quaternion.copy(camera.quaternion);
  const mote = (center, radius, speed, k, pull) => {
    for (let i = 0; i < NM; i++) { const [p0, ang, h, sp] = mseed[i], ph = (p0 + clock * speed * sp) % 1, r = radius * Math.pow(1 - ph, pull), an = ang + ph * 5.0, hr = Math.sqrt(1 - h * h);
      tmp.set(Math.cos(an) * hr * r, h * r * .8, Math.sin(an) * hr * r).add(center); put(motes, i, tmp.x, tmp.y, tmp.z, k * ss(ph, 0, .25) * (1 - ss(ph, .85, 1)), (i % 3) / 2); }
    flush(motes); motes.visible = k > 0;
  };
  const trail = (head, alpha) => {
    eye.setFromMatrixPosition(camera.matrixWorld);
    const tail = Math.max(0, head - .72);
    strands.forEach((m, s) => {
      const pos = m.geometry.attributes.position;
      for (let i = 0; i < NS; i++) {
        const u = i / (NS - 1), f = lerp(tail, head, u), loose = 1 - u, an = f * 17 - clock * 13 + s * 2.094, rad = .025 + .2 * loose * Math.min(1, u * 4 + .3);
        const at = (ff, out) => { path(ff, out); const aa = ff * 17 - clock * 13 + s * 2.094; return out.addScaledVector(n1, Math.cos(aa) * rad).addScaledVector(n2, Math.sin(aa) * rad); };
        at(f, a); at(f + .012, b); tan.subVectors(b, a); tmp.subVectors(eye, a); const near = clamp((tmp.length() - .4) / 2.2, .12, 1);
        side.crossVectors(tan, tmp).normalize().multiplyScalar((.05 + .17 * loose + .02 * Math.sin(an * 2)) * near);
        pos.setXYZ(i * 2, a.x + side.x, a.y + side.y, a.z + side.z); pos.setXYZ(i * 2 + 1, a.x - side.x, a.y - side.y, a.z - side.z);
      }
      pos.needsUpdate = true; m.material.uniforms.uA.value = alpha; m.visible = alpha > .01;
    });
  };
  const crack = (i, at, size) => { born[i] = clock; const m = cracks[i]; m.position.set(at.x, .018 + i * .002, at.z); m.scale.setScalar(size / 2); m.visible = true; };
  const updateCracks = () => cracks.forEach((m, i) => {
    if (born[i] < 0) return; const k = clock - born[i], big = i === 3, u = m.material.uniforms;
    u.uOpen.value = 1 - Math.pow(1 - clamp(k / (big ? .9 : .45), 0, 1), 2.2); u.uA.value = (big ? 1 : .75) * (1 - ss(k, big ? 2.4 : .9, big ? 6 : 3)); u.uT.value = clock;
    if (k > 6.2) { m.visible = false; born[i] = -1; }
  });
  const updateAsh = (dt) => {
    if (ashT < 0) return; ashT += dt;
    for (let i = 0; i < NA; i++) { const p = aseed[i], k = ashT - .35 - p.d * 1.1 - Math.abs(p.y - 1.3) * 1.3, life = 2.4;
      if (k < 0 || k > life) { put(ash, i, 0, -9, 0, 0); continue; }
      put(ash, i, ashAt.x + Math.cos(p.a) * p.r + Math.sin(k * 2.3 + p.p) * .12 * k, p.y + p.v * k * (.5 + .35 * k), ashAt.z + Math.sin(p.a) * p.r + Math.cos(k * 1.9 + p.p) * .12 * k, ss(k, 0, .12) * (1 - ss(k, .5, life)) * .95, 1 - ss(k, .2, 1.4));
    }
    flush(ash); ash.visible = ashT < 6; if (ashT >= 6) ashT = -1;
  };

  F.hold = (time, on) => { handOrb.visible = on; if (!on) return; const u = handOrb.material.uniforms; u.uT.value = time; u.uPow.value = .95 + .1 * Math.sin(time * 5); sized(handOrb, .0145 * (1 + .04 * Math.sin(time * 3.4))); };
  F.start = () => { F.active = true; phase = 'charge'; t = 0; ashT = -1; born.fill(-1); audio.swell?.(CHARGE, .9); };

  // restituisce 'launch', 'impact' (lei e' colpita) o 'done'; per il resto del tempo solo disegna
  F.update = (dt, target) => {
    clock += dt; let ev = null;
    updateCracks(); updateAsh(dt);
    if (phase === 'idle') return ev;
    t += dt; camera.updateMatrixWorld(true);
    const u = orb.material.uniforms; u.uT.value = clock * (phase === 'hush' ? .3 : 1);
    if (phase === 'charge' || phase === 'hush') {
      C.set(0, -.065, -.55); camera.localToWorld(C); face(orb); orb.position.copy(C); orb.visible = true; dark.visible = true;
      if (phase === 'charge') {
        const k = clamp(t / CHARGE, 0, 1), e = ss(k, 0, 1);
        sized(orb, lerp(.008, .058, e) * (1 + .05 * k * Math.sin(clock * 23))); u.uPow.value = .7 + .65 * e; u.uA.value = ss(k, 0, .15);
        dark.material.opacity = .52 * e; mote(C, .55, 1.1 + k, .9 * ss(k, 0, .2) * (1 - ss(k, .85, 1)), 1.4);
        warm.position.copy(C); warm.intensity = 2 + 11 * e * (1 + .07 * Math.sin(clock * 31)); warm.color.setHex(0xffd9a0);
        flash.visible = false;
        if (k >= 1) { phase = 'hush'; t = 0; motes.visible = false; audio.duck?.(.08, .15); }
      } else {   // silenzio: tutto si ferma, la sfera si stringe
        const k = clamp(t / HUSH, 0, 1); sized(orb, .058 * (1 - .24 * ss(k, 0, 1))); u.uPow.value = 1.35 - .5 * k; dark.material.opacity = .52 + .2 * k; warm.intensity = lerp(13, 4, k);
        if (k >= 1) {
          phase = 'flight'; t = 0; S.copy(C); T.set(target.x, 1.32, target.z); dur = clamp(S.distanceTo(T) / 9.5, .65, 1.05); ev = 'launch';
          dir.subVectors(T, S).normalize(); n1.set(-dir.z, 0, dir.x).normalize(); n2.crossVectors(dir, n1).normalize();
          born.fill(-1); audio.duck?.(1, .25); audio.swell?.(dur, 1); player.addShake?.(reduced ? 0 : .5);
        }
      }
      return ev;
    }
    if (phase === 'flight') {
      T.set(target.x, 1.32, target.z); const k = clamp(t / dur, 0, 1), e = Math.pow(k, 1.45);
      path(e, H); orb.position.copy(H); face(orb); sized(orb, lerp(.044, .27, Math.pow(k, .7))); u.uPow.value = 1.25; trail(e, .95 * ss(k, 0, .15));
      dark.material.opacity = .72 - .14 * k; warm.position.copy(H); warm.intensity = 14 + 2 * Math.sin(clock * 47);
      [.3, .55, .78].forEach((f, i) => { if (born[i] < 0 && e >= f) { path(f, tmp); crack(i, tmp, 1.5 + i * .35); } });
      if (k >= 1) { phase = 'implode'; t = 0; C.copy(T); audio.doorBang?.(T, .8); audio.duck?.(.15, .12); }
      return ev;
    }
    if (phase === 'implode') {
      const k = clamp(t / IMPLODE, 0, 1);
      orb.position.copy(C); face(orb); sized(orb, lerp(.27, .1, ss(k, 0, 1)) * (1 + .08 * Math.sin(clock * 55))); u.uPow.value = 1.2 + 1.1 * k; trail(1 + k * .25, .9 * (1 - k));
      dark.material.opacity = .58 + .22 * k; mote(C, 2.6, 2.6, 1 - ss(k, .8, 1), 1.1); warm.position.set(C.x, 1.4, C.z + .5); warm.intensity = 9 + 8 * k;
      if (k >= 1) {
        phase = 'blast'; t = 0; ev = 'impact'; motes.visible = false; strands.forEach((m) => { m.visible = false; });
        ashAt.set(target.x, 0, target.z); ashT = 0; crack(3, ashAt, 6.5); floorRing.position.set(C.x, .03, C.z);
        audio.duck?.(1, .1); audio.doorBang?.(C, 1.5); audio.glassHit?.(C, .9); audio.swell?.(1.6, 1);
      }
      return ev;
    }
    if (phase === 'blast') {
      const k = clamp(t / BLAST, 0, 1), e = 1 - Math.pow(1 - k, 2.6);
      rings.forEach((m, i) => { const kk = clamp((t - i * .16) / (BLAST - i * .16), 0, 1), ee = 1 - Math.pow(1 - kk, 2.6); m.visible = kk > 0 && kk < 1; m.position.copy(C); face(m); m.rotateZ(i * 1.3 + kk * (i ? -.5 : .35)); m.scale.setScalar((.18 + (i ? 3.4 : 5.6) * ee) / RING); m.material.uniforms.uA.value = (i ? .7 : 1) * Math.pow(1 - kk, 1.5); });
      floorRing.visible = k < 1; floorRing.scale.setScalar((.2 + 4.6 * e) / RING); floorRing.material.uniforms.uA.value = .8 * Math.pow(1 - k, 1.3);
      orb.visible = k < .18; if (orb.visible) { sized(orb, .1 + 3 * k); u.uA.value = 1 - k / .18; u.uPow.value = 2.4; }
      flash.visible = true; flash.material.opacity = (reduced ? .15 : .42) * ss(t, 0, .06) * (1 - ss(t, .08, .6));
      dark.material.opacity = .8 * (1 - ss(k, 0, .75)); warm.position.set(C.x, 1.6, C.z + .8); warm.intensity = 20 * Math.pow(1 - k, 1.4) + 1.5;
      if (k >= 1) { phase = 'idle'; orb.visible = dark.visible = flash.visible = floorRing.visible = false; rings.forEach((m) => { m.visible = false; }); ev = 'done'; }
      return ev;
    }
    return ev;
  };

  F.stop = () => {
    F.active = false; phase = 'idle'; ashT = -1; born.fill(-1);
    for (const o of F.roots) o.visible = false;
    handOrb.visible = false; dark.material.opacity = flash.material.opacity = 0;
  };
  return F;
}

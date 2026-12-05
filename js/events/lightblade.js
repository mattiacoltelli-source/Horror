// FINALE ALTERNATIVO — L'ONDA DI PLASMA: si arriva nella torre dal portale della cripta con un nucleo di plasma in mano (accumulato attraversando le stelle).
// Suor Agnese compare in fondo alla stanza e avanza piano. Quando vuoi premi ONDA: il nucleo si carica, poi una sfera d'urto bianca esplode da te e attraversa la stanza.
// Dove passa, la suora evapora come un'ombra (fumo nero che sale, figura che si allunga e si assottiglia). Poi il finale.
// Nessuna luce in piu' nella scena: il nucleo e l'onda illuminano usando la luce "warm" della torre (numero di luci invariato, nessuna ricompilazione).
import * as THREE from 'three';
import { loadAgnese, createAgnesePresence } from '../world/agnese-presence.js';

const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 2, 64, 64, 62);
  r.addColorStop(0, 'rgba(230,233,229,1)'); r.addColorStop(0.25, 'rgba(128,149,164,.55)'); r.addColorStop(1, 'rgba(89,103,116,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const smokeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(8,8,10,.9)'); r.addColorStop(0.5, 'rgba(10,10,14,.45)'); r.addColorStop(1, 'rgba(10,10,14,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();

export function createLightBlade({ group, camera, player, audio, say, warm, finish, z0, text }) {
  const B = { active: false, state: 'idle', t: 0, ready: false };
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
  const top = (m) => { m.renderOrder = 12; m.frustumCulled = false; return m; };
  // ---- il nucleo di plasma in mano (figlio della camera) ----
  const hand = new THREE.Group(); hand.visible = false; camera.add(hand);
  const coreMat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.NormalBlending, fog: false,
    uniforms: { uT: { value: 0 }, uK: { value: 0 } },
    vertexShader: 'varying vec3 vN, vV, vP; void main() { vP = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    // Interlaced currents wrap the existing sphere: no raymarching, texture,
    // extra shell or octave noise. The surface remains spherical in flight.
    fragmentShader: `varying vec3 vN, vV, vP; uniform float uT, uK;
      void main() {
        vec3 p=normalize(vP);float facing=max(0.0,dot(normalize(vN),normalize(vV))),rim=1.0-facing;
        float angle=atan(p.y,p.x+.0001),radius=length(p.xy);
        float warp=sin(p.x*8.0+p.z*6.0+uT*2.0)*.75+sin(p.y*11.0-p.z*4.0-uT*1.6)*.5;
        float spiral=angle*9.0-radius*24.0+p.z*8.0-uT*7.0+warp;
        float counterflow=angle*5.0+radius*33.0-p.z*5.0+uT*5.0+warp*1.3;
        float threads=pow(.5+.5*sin(spiral),6.0)*(.55+.45*sin(counterflow));
        threads+=pow(.5+.5*sin(angle*13.0-radius*18.0+warp-uT*4.2),14.0)*.3;
        float charge=clamp(uK,0.0,1.2);
        vec3 col=mix(vec3(.018,.085,.16),vec3(.07,.27,.39),pow(facing,.4));
        col+=vec3(.20,.48,.65)*threads*(.7+.3*charge)+vec3(.18,.40,.50)*pow(facing,6.0)*(.4+.4*charge);
        col+=vec3(.06,.21,.28)*rim*rim;
        col*=.82+.18*charge;gl_FragColor=vec4(min(col,vec3(.90,.95,1.0)),.94);
      }` });
  const core = top(new THREE.Mesh(new THREE.SphereGeometry(0.022, 28, 20), coreMat)); core.name='plasma-nucleo';hand.add(core);
  const halo = top(new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color:0x9ac4d2, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, fog: false, opacity: 0.25 }))); halo.scale.setScalar(0.15); hand.add(halo);
  // scintille attorno al nucleo
  const NS = 26, sparkPos = new Float32Array(NS * 3), sparkSeed = Array.from({ length: NS }, () => [Math.random() * 6.28, Math.random() * 6.28, 0.024 + Math.random() * 0.015, 0.8 + Math.random() * 1.3]);
  const sparks = top(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(sparkPos, 3)), new THREE.PointsMaterial({ map: glowTex, color: 0x9ac4d2, size: 0.009, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, fog: false }))); hand.add(sparks);
  sparks.name='plasma-scintille';
  const rest = new THREE.Vector3(0.075, -0.115, -0.36),chargedPose=new THREE.Vector3(0,-.04,-.42),lightPose=new THREE.Vector3();
  let charge = 0;
  const setPose = (k) => {
    if(reduced)k=0;
    hand.position.copy(rest); hand.position.y += Math.sin(k * 1.9) * 0.006; hand.position.x += Math.sin(k * 1.3) * 0.003;
    hand.position.lerp(chargedPose, Math.min(1, charge * 0.7));
    core.scale.setScalar((1 + 0.06 * Math.sin(k * 7) + charge * 1.5)); halo.scale.setScalar(0.15 + 0.015 * Math.sin(k * 5) + charge * 0.4);
    coreMat.uniforms.uT.value = k; coreMat.uniforms.uK.value = charge;
    for (let i = 0; i < NS; i++) { const [a, b, r, sp] = sparkSeed[i], rr = r * (1 + charge * 1.8), t = k * sp; sparkPos[i * 3] = Math.cos(a + t) * rr; sparkPos[i * 3 + 1] = Math.sin(b + t * 1.3) * rr; sparkPos[i * 3 + 2] = Math.sin(a + t) * rr * 0.8; }
    sparks.geometry.attributes.position.needsUpdate = true;
  };
  // lampo bianco a schermo intero (figlio della camera)
  const flash = top(new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ color: 0xc0c6c5, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false, toneMapped: false }))); flash.position.z = -0.3; camera.add(flash);
  // ---- la sfera d'urto (nel mondo) ----
  const waveMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uFade: { value: 0 }, uT: { value: 0 } },
    vertexShader: 'varying vec3 vN, vV, vP; void main() { vP = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `varying vec3 vN, vV, vP; uniform float uFade, uT;
      void main() { float fr = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6);
        float band = 0.5 + 0.5 * sin(vP.y * 16.0 + uT * 14.0) * sin(vP.x * 11.0 - uT * 9.0);
        vec3 col = vec3(0.55, 0.59, 0.61) * (0.12 + 0.72 * fr) + vec3(0.25, 0.34, 0.4) * fr * band * 0.5;
        gl_FragColor = vec4(col, (0.12 + 0.85 * fr) * uFade); }` });
  const wave = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 28), waveMat); wave.visible = false; wave.frustumCulled = false; wave.renderOrder = 8; group.add(wave);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x8d9ba4, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, toneMapped: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1.0, 96), ringMat); ring.rotation.x = -Math.PI / 2; ring.visible = false; ring.frustumCulled = false; group.add(ring);
  // ---- il proiettile di plasma: parte dalla mano, vola verso la suora lasciando una scia, esplode sul suo petto ----
  const boltMat = coreMat.clone(); boltMat.depthTest = true; boltMat.uniforms = { uT: { value: 0 }, uK: { value: 1.2 } };
  const bolt = new THREE.Group(); bolt.visible = false; group.add(bolt);
  const boltCore = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 16), boltMat);boltCore.name='plasma-proiettile';boltCore.renderOrder = 12; boltCore.frustumCulled = false; bolt.add(boltCore);
  const boltHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color:0x9ac4d2, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.32 })); boltHalo.scale.setScalar(1.1); boltHalo.renderOrder = 12; boltHalo.frustumCulled = false; bolt.add(boltHalo);
  const NT = 22, trailPos = new Float32Array(NT * 3);
  const trail = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(trailPos, 3)), new THREE.PointsMaterial({ map: glowTex, color: 0x9fb1bf, size: 0.16, sizeAttenuation: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0 })); trail.frustumCulled = false; trail.renderOrder = 11; bolt.add(trail);
  // esplosione: alone + scintille radiali sul punto d'impatto
  const burst = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0 })); burst.visible = false; burst.renderOrder = 12; burst.frustumCulled = false; group.add(burst);
  const NB = 48, bPos = new Float32Array(NB * 3), bVel = Array.from({ length: NB }, () => new THREE.Vector3());
  const bursts = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(bPos, 3)), new THREE.PointsMaterial({ map: glowTex, color: 0xb3b7b2, size: 0.12, sizeAttenuation: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0 })); bursts.visible = false; bursts.frustumCulled = false; bursts.renderOrder = 12; group.add(bursts);
  const bStart = new THREE.Vector3(), bTarget = new THREE.Vector3(), bDir = new THREE.Vector3(); let bDur = 0.7, hot = -1;
  // ---- morphing: la suora si scioglie in una spirale di fumo, dai piedi alla testa, con un bordo di plasma che la consuma ----
  const DIS = { uDis: { value: 0 }, uC: { value: new THREE.Vector3() }, uImp: { value: new THREE.Vector3(0, 1.3, 0) }, uTop: { value: 1.95 } };
  const patchDissolve = (mt) => {
    mt.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, DIS);
      sh.vertexShader = 'uniform float uDis, uTop; uniform vec3 uC, uImp; varying float vP; varying vec3 vW;\nfloat dh(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }\n' + sh.vertexShader.replace('#include <skinning_vertex>', `#include <skinning_vertex>
        { vec4 wp = modelMatrix * vec4(transformed, 1.0); float h = clamp(wp.y / uTop, 0.0, 1.2);
          float n = dh(floor(wp.xyz * 14.0)) * 0.5 + dh(floor(wp.xyz * 5.0)) * 0.5;
          float fp = uDis * 1.55 - h + (n - 0.5) * 0.3 * min(1.0, uDis * 6.0); float p = uDis > 0.002 ? clamp(fp / 0.42, 0.0, 1.0) : 0.0; vP = p; p = p * p * (3.0 - 2.0 * p);
          vec2 d = wp.xz - uC.xz; float r = length(d), a = atan(d.y, d.x) + p * (2.2 + h * 4.0) * (0.5 + n);
          r *= 1.0 - 0.55 * p; wp.x = uC.x + cos(a) * r; wp.z = uC.z + sin(a) * r;
          wp.y += p * p * (0.35 + h * 1.1 + n * 0.5);
          wp.xyz = mix(wp.xyz, uImp + (wp.xyz - uImp) * 0.5, p * 0.35 * (1.0 - h * 0.5));
          vW = wp.xyz; transformed = (inverse(modelMatrix) * wp).xyz; }`);
      sh.fragmentShader = 'varying float vP; varying vec3 vW;\nfloat fh(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }\n' + sh.fragmentShader
        .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
          float fn = fh(floor(vW * 38.0)) * 0.6 + fh(floor(vW * 15.0)) * 0.4;
          if (vP > 0.02 && vP + (fn - 0.5) * 0.5 > 0.92) discard;`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          { float ed = smoothstep(0.0, 0.1, vP) * (1.0 - smoothstep(0.35, 0.8, vP)); totalEmissiveRadiance += vec3(0.22, 0.29, 0.32) * ed * 0.8; diffuseColor.rgb *= 1.0 - 0.7 * smoothstep(0.3, 0.9, vP); }`);
    };
    mt.customProgramCacheKey = () => 'nun-dissolve';
  };
  // ---- la suora ----
  const nun = new THREE.Group(); nun.visible = false; group.add(nun); B.nun = nun; let actor = null, model = null, mats = [], startGeneration = 0;
  const matColors = [];
  B.load = () => B.loading ||= loadAgnese().then((g) => {
    const m = g.scene; m.traverse((o) => { if (!o.isMesh) return; o.frustumCulled = false; for (const mt of [].concat(o.material)) mt.envMapIntensity = 0.15; });
    m.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(m), c = b.getCenter(new THREE.Vector3()), sc = 1.95 / Math.max(0.001, b.max.y - b.min.y);
    m.scale.setScalar(sc); m.position.set(-c.x * sc, -b.min.y * sc, -c.z * sc);
    m.traverse((o) => { if (o.isMesh) { o.material = [].concat(o.material).map((mt) => { const k = mt.clone(); k.transparent = true; patchDissolve(k); mats.push(k); matColors.push(k.color.clone()); return k; }); if (o.material.length === 1) o.material = o.material[0]; } });
    nun.add(m); model = m; actor = B.actor = createAgnesePresence({root:m,animations:g.animations,container:nun,view:camera,audio}); actor.stop(); B.ready = true;
  }).catch((e) => { console.warn('onda di plasma: modello della suora non disponibile', e); B.failed = true; });
  B.prepare = async () => { await B.load(); return [nun,hand,bolt,wave,ring,burst,bursts,flash,smoke.pts]; };
  // ---- fumo d'ombra ----
  const N = 70, smoke = { pos: new Float32Array(N * 3), vel: [], life: new Float32Array(N), pts: null };
  { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(smoke.pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: smokeTex, color: 0x000000, size: 0.8, sizeAttenuation: true, transparent: true, depthWrite: false, opacity: 0, fog: false })); pts.frustumCulled = false; pts.visible = false; group.add(pts); smoke.pts = pts;
    for (let i = 0; i < N; i++) smoke.vel.push(new THREE.Vector3()); }

  const dir = new THREE.Vector3(), btn = () => document.getElementById('fire');
  let onKey = null, saved = null, waveO = new THREE.Vector3(), nunDist = 99, dis = -1, away = new THREE.Vector3();
  const release = () => {
    if (document.getElementById('pause')?.classList?.contains?.('hidden') === false) return;
    if (B.state !== 'wait') return;
    B.state = 'charge'; B.t = 0; audio.swell?.(1.4, 0.5); showBtn(false);
  };
  const showBtn = (on) => { const b = btn(); if (!b) return; b.textContent = 'ONDA'; b.classList.toggle('hidden', !on); };
  B.start = async () => {
    if (B.active) return; const generation = ++startGeneration; B.active = true; B.state = 'loading'; B.t = 0; tAll = 0; dis = -1; B.hit = B.said = false; charge = 0; hand.visible = true; halo.material.opacity = .25; setPose(0);
    saved = { c: warm.color.getHex(), i: warm.intensity }; warm.color.setHex(0x9ca9b0);
    onKey = (e) => { if (e.code === 'Space') release(); }; addEventListener('keydown', onKey);
    const b = btn(); if (b) { B.onBtn = (e) => { e.preventDefault(); release(); }; b.addEventListener('pointerdown', B.onBtn); }
    await B.load();
    if (!B.active || generation !== startGeneration) return;
    if (B.failed) { B.state = 'end'; B.t = 2.5; return; }
    nun.position.set(0, 0, player.pos.z - 9.5); nun.rotation.set(0, Math.atan2(player.pos.x-nun.position.x,player.pos.z-nun.position.z), 0); nun.visible = true; for (let i=0;i<mats.length;i++) { mats[i].opacity = 1; mats[i].color.copy(matColors[i]); } DIS.uDis.value = 0;
    nun.scale.set(1, 1, 1); actor?.reset('approach');
    audio.swell?.(3, 0.5); B.state = 'come'; B.t = 0;
  };
  B.lightUp = (k) => { lightPose.set(.1,-.1,-.5); camera.localToWorld(lightPose); warm.position.copy(lightPose); warm.intensity = 9.5 * k * (1 + Math.sin(performance.now() * 0.02) * 0.05); };
  let tAll = 0;
  // la visuale si gira piano verso la suora, cosi' si vede il colpo partire e arrivare
  const aim = (dt, rate) => { const dx = nun.position.x - player.pos.x, dz = nun.position.z - player.pos.z; const ty = Math.atan2(-dx, -dz); let d = ty - player.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); player.yaw += d * Math.min(1, dt * rate); player.pitch += (0.05 - player.pitch) * Math.min(1, dt * rate); };
  const startDissolve = () => {
    dis = 0; audio.whisper?.(1.6, 0.18); smoke.pts.visible = true; smoke.pts.material.opacity = 0.8;
    away.set(nun.position.x - player.pos.x, 0, nun.position.z - player.pos.z).normalize();
    for (let i = 0; i < N; i++) { const a = Math.random() * 6.28, r = Math.random() * 0.35;
      smoke.pos[i * 3] = nun.position.x + Math.cos(a) * r; smoke.pos[i * 3 + 1] = 0.2 + Math.random() * 1.7; smoke.pos[i * 3 + 2] = nun.position.z + Math.sin(a) * r;
      smoke.vel[i].set((Math.random() - 0.5) * 0.35 + away.x * 0.4, 0.5 + Math.random() * 0.9, (Math.random() - 0.5) * 0.35 + away.z * 0.4); }
  };
  B.update = (dt) => {
    if (!B.active) return; tAll += dt; B.t += dt;
    B.nunX = nun.position.x; B.nunZ = nun.position.z; const st = B.state;
    setPose(tAll);
    if (st === 'loading') { B.lightUp(0.7); return; }
    if (st === 'come' || st === 'wait') {
      dir.set(player.pos.x - nun.position.x, 0, player.pos.z - nun.position.z); const d = dir.length(); dir.normalize(); nunDist = d;
      if (d > 2.4 && B.t > 1.2) { const sp = Math.min(0.95, (d - 2.4) * 0.6 + 0.35); nun.position.addScaledVector(dir, sp * dt); }
      if (nun.visible) actor?.update(dt,d>2.4&&B.t>1.2?'approach':'watch');
      if (st === 'come' && B.t > 2.2) B.state = 'wait';
      showBtn(B.state === 'wait'); B.lightUp(0.8); return;
    }
    if (nun.visible) actor?.update(dt,dis>=0?'dissolve':'watch');
    if (st === 'charge') {
      charge = Math.min(1, B.t / 0.55); B.lightUp(0.8 + charge * 2.4);
      flash.material.opacity = Math.max(0, (charge - 0.7) / 0.3) * 0.25;
      aim(dt, 4);
      if (B.t >= 0.55) { B.state = 'bolt'; B.t = 0; camera.updateMatrixWorld(true); hand.getWorldPosition(bStart); bTarget.set(nun.position.x, 1.3, nun.position.z); bDur = THREE.MathUtils.clamp(bStart.distanceTo(bTarget) / 8, 0.75, 1.1); bolt.visible = true; hand.visible = false; bolt.position.copy(bStart); player.addShake?.(0.5); audio.swell?.(1.2, 0.6); audio.scare?.(); }
      return;
    }
    if (st === 'bolt') {
      aim(dt, 3); bTarget.set(nun.position.x, 1.3, nun.position.z); charge = Math.max(0, charge - dt * 3);
      const k = Math.min(1, B.t / bDur), e = Math.pow(k, 1.7);
      bDir.copy(bTarget).sub(bStart).normalize(); bolt.position.lerpVectors(bStart, bTarget, e); boltMat.uniforms.uT.value = reduced?0:tAll * 1.5;
      const sc = 0.7 + 0.5 * k; boltCore.scale.setScalar(sc); boltHalo.scale.setScalar(1.0 + 0.5 * k + 0.1 * Math.sin(tAll * 40));
      // Grow the trail only through space already travelled. A full two-metre
      // trail at launch crossed the camera and stacked large additive sprites.
      const trailStep = Math.min(0.07 + 0.05 * k, bStart.distanceTo(bolt.position) / (NT + 1));
      trail.material.opacity = 0.42 * Math.min(1, k * 5);
      for (let i = 0; i < NT; i++) { const back = i * trailStep, j = (i / NT) * 0.1; trailPos[i * 3] = -bDir.x * back + (Math.random() - 0.5) * j; trailPos[i * 3 + 1] = -bDir.y * back + (Math.random() - 0.5) * j; trailPos[i * 3 + 2] = -bDir.z * back + (Math.random() - 0.5) * j; }
      trail.geometry.attributes.position.needsUpdate = true;
      warm.position.copy(bolt.position); warm.intensity = 10.5 + Math.sin(tAll * 50) * 1.4; flash.material.opacity = Math.max(0, flash.material.opacity - dt * 3);
      if (k >= 1) {   // impatto sul petto della suora
        B.state = 'wave'; B.t = 0; B.hit = true; bolt.visible = false; waveO.copy(bTarget); wave.position.copy(waveO); ring.position.set(waveO.x, 0.03, waveO.z); wave.visible = ring.visible = true;
        burst.position.copy(waveO); burst.visible = true; bursts.visible = true; hot = 0;
        for (let i = 0; i < NB; i++) { bPos[i * 3] = waveO.x; bPos[i * 3 + 1] = waveO.y; bPos[i * 3 + 2] = waveO.z; const a = Math.random() * 6.28, u = Math.random() * 2 - 1, s2 = Math.sqrt(1 - u * u), sp = 2 + Math.random() * 4; bVel[i].set(Math.cos(a) * s2 * sp, u * sp, Math.sin(a) * s2 * sp); }
        startDissolve(); flash.material.opacity = 0.45; player.addShake?.(1.1); audio.swell?.(1.6, 0.8);
      }
      return;
    }
    if (st === 'wave') {
      const k = Math.min(1, B.t / 1.1), e = 1 - Math.pow(1 - k, 2.4), r = 0.2 + 6.5 * e;
      wave.scale.setScalar(r); waveMat.uniforms.uFade.value = Math.pow(1 - k, 1.3); waveMat.uniforms.uT.value = tAll; ring.scale.setScalar(r); ringMat.opacity = 0.55 * Math.pow(1 - k, 1.2);
      flash.material.opacity = Math.max(0, flash.material.opacity - dt * 2.4); burst.material.opacity = 0.6 * Math.pow(1 - k, 1.5); burst.scale.setScalar(1.2 + 3.2 * e);
      bursts.material.opacity = 0.7 * (1 - k); for (let i = 0; i < NB; i++) { bPos[i * 3] += bVel[i].x * dt; bPos[i * 3 + 1] += bVel[i].y * dt - dt * dt * 4; bPos[i * 3 + 2] += bVel[i].z * dt; bVel[i].multiplyScalar(1 - dt * 2); } bursts.geometry.attributes.position.needsUpdate = true;
      warm.position.set(waveO.x, 1.6, waveO.z + 0.8); warm.intensity = 11 * (1 - k) + 1;
      if (B.t >= 1.1) { wave.visible = ring.visible = burst.visible = bursts.visible = false; B.state = 'after'; B.t = 0; }
    }
    if (dis >= 0) {   // la suora si scioglie: spirale di fumo dai piedi alla testa, bordo di plasma, particelle nere che salgono
      dis += dt; const k = Math.min(1, dis / 2.9); DIS.uDis.value = k * k * (3 - 2 * k) * 0.35 + k * 0.65; DIS.uC.value.set(nun.position.x, 0, nun.position.z); DIS.uImp.value.copy(waveO);
      const h = Math.max(0, 1 - dis / 0.35); for (let i=0;i<mats.length;i++) mats[i].color.copy(matColors[i]).multiplyScalar(1 + 0.2 * h);
      nun.position.addScaledVector(away, dt * 0.15 * (1 - k)); nun.rotation.y += dt * (0.3 + k * 0.6);
      for (let i = 0; i < N; i++) { smoke.pos[i * 3] += smoke.vel[i].x * dt; smoke.pos[i * 3 + 1] += smoke.vel[i].y * dt; smoke.pos[i * 3 + 2] += smoke.vel[i].z * dt; }
      smoke.pts.geometry.attributes.position.needsUpdate = true; smoke.pts.material.opacity = 0.8 * (1 - Math.max(0, (k - 0.6) / 0.4));
      if (dis >= 3.2) { nun.visible = false; actor?.stop(); smoke.pts.visible = false; dis = -2; DIS.uDis.value = 0; }
    }
    if (st === 'wave' || st === 'after' || st === 'end') hand.visible = false;
    if (st === 'after') { flash.material.opacity = Math.max(0, flash.material.opacity - dt * 2); charge = Math.max(0, charge - dt * 1.5); B.lightUp(0.6);
      if (dis === -2) { B.state = 'end'; B.t = 0; } }
    if (st === 'end') {
      const k = Math.min(1, B.t / 1.6); hand.visible = false; charge = Math.max(0, charge - dt); halo.material.opacity = 0.25 * (1 - k); B.lightUp(1 - k);
      if (B.t > 0.5 && !B.said) { B.said = true; }
      if (B.t >= 3.2) B.finish();
    }
  };
  const cleanup = () => { actor?.stop(); nun.visible = false; smoke.pts.visible = false; hand.visible = false; showBtn(false); wave.visible = ring.visible = bolt.visible = burst.visible = bursts.visible = false; flash.material.opacity = 0; if (onKey) removeEventListener('keydown', onKey); const b = btn(); if (b && B.onBtn) b.removeEventListener('pointerdown', B.onBtn); if (saved) { warm.color.setHex(saved.c); warm.intensity = saved.i; } };
  B.finish = () => { if (!B.active) return; ++startGeneration; B.active = false; B.state = 'done'; cleanup(); finish?.(text); };
  B.abort = () => { ++startGeneration; if (!B.active) return; B.active = false; B.state = 'idle'; dis = -1; cleanup(); };
  return B;
}

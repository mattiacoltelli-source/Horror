import { createBakedLighting } from '../world/baked-lighting.js';
import { addRoundLamps } from '../world/round-lamps.js';
// STANZA 2 — LA CANTINA: lo specchio impossibile (EVENTO 2) e l'apparizione improvvisa (EVENTO 3, primo spavento).
// Specchio: planare reale (Reflector) a bassa risoluzione, renderizzato solo se in vista. La figura "dietro di te" esiste
// solo mentre guardi lo specchio: ogni volta che distogli lo sguardo e torni, è più vicina.
import * as THREE from 'three';
import { aged } from '../world/aged.js';
import { GLTFLoader } from '../../vendor/three/loaders/GLTFLoader.js';
import { Reflector } from '../../vendor/three/Reflector.js';
import { buildRoom } from '../world/rooms.js';
import { bloodDecals, writingDecals } from '../world/blood.js';
import { bloodText } from '../world/bloodfont.js';
import { decorCellar } from '../world/decor.js';
import { redLight } from '../world/redlight.js';
import { addExtras, pedestal, turnToward } from '../world/extra.js';
import { unseenMover } from './ambient.js';
import { addAtmosphere } from '../world/atmos.js';
import { WARD } from './ward.js';
import { P as PROF, PKEY, whisperName } from '../personal.js';
import { createFingerWriter } from '../world/fingerwrite.js';
import { rgbPulse } from '../ui/rgbshift.js';
import { createTorch } from './torch.js';
import { createMirrorFrame } from '../world/mirror-frame.js';
import { createBurntRoom } from '../world/burnt-room.js';
import { createChapel } from '../world/chapel.js';
import { createKeypad } from './keypad.js';
import { createPortal } from '../world/portal.js';
import { createPortalPlasma } from '../world/portal-plasma.js';
import { createPortalVortex } from '../world/portal-vortex.js';
import { FILM_DOOR } from '../world/film-shrine.js';
import { createFilmShrineEvent } from './film-shrine.js';
import { createReflectionSubstitute } from '../world/reflection-substitute.js';
import { createScenePreparation } from '../render/scene.js';
import { createCryptFissures } from '../world/crypt-fissures.js';
import { addObjectContactShadow } from '../world/contact-shadows.js';
import { createSculptedRelief } from '../world/sculpted-relief.js';

export const CELLAR = { z0: -200, w: 8, l: 24, h: 4.4 };
const MIRROR = new THREE.Vector3(-3.98, 1.45, -210);
const DIST = [7, 4.6, 2.6, 1.3, 0.7];

export function createCellar({ scene, mats, player, camera, renderer, audio, lights, instab, say, hall, flags, story, flash, warm, space, actBtn, onSave, gaze }) {
  const C = { group: new THREE.Group(), state: 'idle', step: -1, gaze: 0, away: 0, started: false, apDone: false };
  C.group.visible = false; scene.add(C.group);
  const room = buildRoom(mats, { z0: CELLAR.z0, w: CELLAR.w, l: CELLAR.l, h: CELLAR.h, wall: 'cwall', floor: 'cfloor', ceil: 'cceil', ceilingShade: .38, pillarEvery: 5, pillar: 'arched', dark: 0.85, seed: 23, exit: { w: 2, h: 2.5 }, sideDoors: [{ side: 1, z: CELLAR.z0 - 15.5, w: 2.0, h: 3.1, reflectionPanel: 'chapel' }, FILM_DOOR] });
  C.group.add(room.group); decorCellar(C.group, CELLAR.z0); const chapel = createChapel({ group: C.group, mats, slot: warm, zc: CELLAR.z0 - 15.5, P: PROF }); C.bounds = [room.bounds[0], room.bounds[1], CELLAR.z0 - CELLAR.l + 1.4, CELLAR.z0 - 0.6];
  const sealedRelief=C.sealedRelief=!PKEY?createSculptedRelief({parent:C.group,x:3.935,y:1.75,z:-204.8,height:2.1,rotation:-Math.PI/2,frameMaterial:mats.stone}):null;
  const chapelWall = room.sidePanels.chapel; chapelWall.name = 'muro-cripta-solo-specchio';
  const cryptFissures=C.cryptFissures=createCryptFissures({group:C.group,x:CELLAR.w/2,z:CELLAR.z0-15.5});
  chapelWall.visible = false; C.group.add(chapelWall);
  const withClosedChapelReflection = createReflectionSubstitute({ room: chapel.group, substitute: chapelWall });
  const portal = C.portal = createPortal({ group: C.group, x: -0.5, z: CELLAR.z0 - 13.6 });   // in mezzo al salone: bisogna girarsi, guardarlo ed entrare di proposito
  C.keypad = createKeypad({ group: C.group, player, audio, say, actBtn, flags, x: CELLAR.w / 2, y: 1.32, z: CELLAR.z0 - 20.7, onOpen: () => { portal.openIt(); audio.swell?.(3.2, 0.5); } });   // muro destro, sotto la luce rossa, a ~4 m dall'arco della cripta
  C.shrine = createFilmShrineEvent({ group: C.group, mats, panel: room.sidePanels.film, player, flags, audio, say, actBtn, onSave });
  // la lampadina del santuario non ha una luce sua: usa la luce "warm" della scena (libera in cantina), cosi' in cantina ci sono 7 luci invece di 10
  if (warm && C.shrine.light) { const sl = C.shrine.light, slPos = new THREE.Vector3(); C.group.updateMatrixWorld(true); sl.getWorldPosition(slPos); sl.parent?.remove(sl); let cur = 0;
    C.shrine.light = { get intensity() { return cur; }, set intensity(v) { if (v === cur) return; cur = v; warm.userData.guest = null; if (v > 0) { warm.color.setHex(0xe5a266); warm.distance = 4.1; warm.decay = 1.5; warm.position.copy(slPos); warm.intensity = v; } else { warm.intensity = 0; warm.color.setHex(0xff9a50); warm.distance = 15; warm.decay = 1.7; } } }; }
  const shrineMove = (x, z) => C.group.visible && !C.gone ? (chapel.constrainMove(x, z, C.bounds, player.pos) ?? C.shrine.move(x, z, C.bounds)) : null;

  { const T = 'NON DIGITARE\n150390', ta = bloodText(T).aspect, w = Math.min(2.0, 0.62 * ta) * 1.12;
    const warning = writingDecals(C.group, [{ text: T, aspect: ta, p: [CELLAR.w / 2 - 0.012, 3.04 - w / ta / 2, CELLAR.z0 - 22.3], wall: '-x', w, dry: false }])[0];
    warning.name = 'avvertimento-non-digitare'; }   // 12% piu' grande, interamente sotto il tubo inferiore a 3,2 m
  const red = redLight(C.group, { x: CELLAR.w / 2 - 0.1, y: 2.5, z: CELLAR.z0 - 19.5, dir: 1 });   // luce rossa d'emergenza vicino all'uscita
  // specchio
  const mw = 1.7, mh = 2.4;
  // lo specchio mostra un ALTRO ambiente: la cantina bruciata (scena minuscola, js/world/burnt-room.js), vista con la parallasse giusta come un vero riflesso.
  // Il riflesso mantiene la parallasse, con frequenza limitata quando la camera e' ferma.
  const burnt = createBurntRoom({ z0: CELLAR.z0, w: CELLAR.w, l: CELLAR.l, h: CELLAR.h });
  C.assetRoots=[burnt.scene];
  const mirror = new Reflector(new THREE.PlaneGeometry(mw, mh), { textureWidth: globalThis.__quality === 'low' ? 160 : 240, textureHeight: globalThis.__quality === 'low' ? 240 : 352, color: new THREE.Color(0x929490), clipBias: 0.003, multisample: 0 });
  mirror.name = 'specchio-cantina'; mirror.position.copy(MIRROR); mirror.rotation.y = Math.PI / 2; C.group.add(mirror);
  mirror.camera.userData.planarReflection = true;
  const prepareMirror = createScenePreparation(renderer, burnt.scene, mirror.camera, { renderTarget: mirror.getRenderTarget() });
  { const orig = mirror.onBeforeRender; let lastT = -Infinity; const pos = new THREE.Vector3(), quat = new THREE.Quaternion();
    mirror.onBeforeRender = function (...a) {
      const nowT = performance.now(), cam = a[2];
      const moving = pos.distanceToSquared(cam.position) > 0.0001 || quat.angleTo(cam.quaternion) > 0.003;
      if (nowT - lastT < 1000 / (moving ? 30 : 12)) return;
      lastT = nowT; pos.copy(cam.position); quat.copy(cam.quaternion);
      burnt.update(nowT / 1000);
      const sil = [fig, far1, runM]; burnt.scene.add(...sil);   // le sagome degli eventi (dietro di te, ai margini) compaiono anche nello specchio bruciato
      a[1] = burnt.scene;
      try { orig.apply(this, a); } finally { C.group.add(...sil); }
    }; }
  const frame = createMirrorFrame({ hx: mw / 2, hy: mh / 2 }); frame.position.copy(MIRROR); frame.position.x += 0.006; frame.rotation.y = Math.PI / 2; C.group.add(frame);   // cornice barocca di legno e oro consumato

  // The frame surrounds the target aperture; its ornate, hollow mesh cannot
  // cover its centre and must not cost a triangle query on every glance.
  const mirrorLook=C.gazeProbe=gaze?.probe({target:MIRROR,maxDistance:6.5,radius:.2,occluders:[C.group],ignore:[frame]});
  // nello specchio: mai un modello visibile. Un'ombra scura che compare e scompare (vedo / non vedo) e impronte di sangue
  // che affiorano dall'interno del vetro. L'ombra usa la stessa sagoma nera della folla.
  const fig = hall.silhouette(0); fig.visible = false; C.group.add(fig); C.figReady = true;
  const mdecals = bloodDecals(C.group, [
    { k: 'A', p: [MIRROR.x + 0.012, 1.55, MIRROR.z + 0.28], wall: '+x', h: 0.62, rot: 0.15, flip: true, a: 0.0 },
    { k: 'C', p: [MIRROR.x + 0.012, 1.18, MIRROR.z - 0.34], wall: '+x', h: 0.56, rot: -0.2, a: 0.0 },
  ]); mdecals_fix(); const mdTarget = [0, 0, 0];
  // Stable glass layers: shadows, blood, then steam; centre-depth sorting can swap them as the camera moves.
  function mdecals_fix() { mdecals.forEach((m) => { m.renderOrder = 1; const mat = new THREE.MeshBasicMaterial({ map: m.material.map, transparent: true, opacity: 0, color: new THREE.Color(0.62, 0.42, 0.42), depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); m.material = mat; }); }
  const wash = (lv, P, d) => { if (!flash) return; flash.color.setHex(0xffcf9a); flash.position.set(P.x - d.x * 3.2, 2.3, P.z - d.z * 3.2 + 1.2); flash.intensity = lv; };
  // PRESENZA: una massa scura INDEFINITA nel vetro (nebbia di ombra, senza testa né braccia): bordi che si sfilacciano, si sposta
  // lentamente, a tratti si addensa. Si capisce che c'è "qualcosa", non cosa. Nessuna figura riconoscibile.
  const NOISE = `float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.03+1.7;a*=.5;}return v;}`;
  const presMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    uniforms: { uT: { value: 0 }, uA: { value: 0 }, uC: { value: new THREE.Vector2(0.5, 0.42) }, uS: { value: new THREE.Vector2(0.2, 0.34) }, uSeed: { value: Math.random() * 20 }, uHz: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `precision highp float; varying vec2 vUv; uniform float uT, uA, uSeed, uHz; uniform vec2 uC, uS;\n${NOISE}
      void main(){
        vec2 p = (vUv - uC) / uS;
        p.x += 0.55 * (fbm(vec2(p.y * 0.9 + uSeed, uT * 0.22)) - 0.5);                       // la massa ondeggia di lato
        p.y += 0.25 * (fbm(vec2(p.x * 1.1 - uSeed, uT * 0.17)) - 0.5);
        float core = exp(-pow(p.x * 1.05, 2.0)) * smoothstep(-1.15, -0.35, p.y) * (1.0 - smoothstep(0.35, 1.25, p.y));   // alta e vaga
        float cloud = fbm(vUv * vec2(3.2, 2.2) + vec2(uT * 0.09, -uT * 0.13) + uSeed);
        float a = core * smoothstep(0.05, 0.55, cloud + core * 0.55);
        a = pow(a, 0.9) * uA;
        // velo pallido dietro la massa: l'ombra deve stagliarsi su qualcosa (il riflesso è troppo buio da solo)
        float hz = uHz * uA * (0.1 + 0.17 * fbm(vUv * 3.0 + uT * 0.05)) * smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.7, vUv.y);
        float m = clamp(a, 0.0, 1.0);
        gl_FragColor = vec4(mix(vec3(0.62, 0.68, 0.66), vec3(0.004, 0.005, 0.005), m), clamp(max(hz, m * 0.94), 0.0, 0.95));
      }` });
  const mkPres = () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(mw, mh), presMat()); m.rotation.y = Math.PI / 2; m.position.set(MIRROR.x + 0.017, MIRROR.y, MIRROR.z); C.group.add(m); return m; };
  const shFar = mkPres(), shNear = mkPres();
  shFar.material.uniforms.uS.value.set(0.12, 0.24); shFar.material.uniforms.uHz.value = 0;   // l'occhiata di sbieco: solo ombra, senza velo chiaro shNear.material.uniforms.uS.value.set(0.2, 0.36);
  // CONDENSA + SEGNI: qualcuno respira sul vetro dall'altra parte (chiazza di vapore che pulsa) e poi lo attraversa con le dita
  // (tre solchi che puliscono il vapore dall'alto in basso).
  const blankTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blankTex.needsUpdate = true;   // versione personalizzata: il nome scritto col dito (js/world/fingerwrite.js) arriva qui come maschera
  const fogMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5,
    uniforms: { uT: { value: 0 }, uM: { value: 0 }, uW: { value: 0 }, uB: { value: new THREE.Vector2(0.47, 0.52) }, uMask: { value: blankTex }, uR: { value: 0.36 }, uTip: { value: new THREE.Vector3() } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `precision highp float; varying vec2 vUv; uniform float uT, uM, uW; uniform vec2 uB; uniform sampler2D uMask; uniform vec3 uTip; uniform float uR;\n${NOISE}
      void main(){
        vec2 d = (vUv - uB) * vec2(1.0, 1.35);
        float edge = fbm(vUv * 6.0 + vec2(0.0, uT * 0.05)) - 0.5;
        float m = smoothstep(uR + edge * 0.18, 0.02, length(d)) * uM;
        float lines = 0.0;
        for (int i = 0; i < 3; i++) {
          float fi = float(i);
          float x = uB.x + (fi - 1.0) * 0.085 + 0.016 * sin(vUv.y * 9.0 + fi * 2.1) + 0.02 * (fbm(vec2(vUv.y * 3.0, fi * 4.0)) - 0.5);
          float top = 0.84 - fi * 0.03, bot = 0.16 + fi * 0.045;
          float reach = top - (top - bot) * uW;                                        // il dito scende con uW
          float inside = step(reach, vUv.y) * step(vUv.y, top);
          float w = 0.013 + 0.005 * fbm(vec2(vUv.y * 8.0, fi));
          lines = max(lines, smoothstep(w, w * 0.35, abs(vUv.x - x)) * inside);
        }
        float lip = 0.0;                                                               // bordo più chiaro dove il vapore è stato spinto
        for (int i = 0; i < 3; i++) { float fi = float(i); float x = uB.x + (fi - 1.0) * 0.085 + 0.016 * sin(vUv.y * 9.0 + fi * 2.1) + 0.02 * (fbm(vec2(vUv.y * 3.0, fi * 4.0)) - 0.5); lip = max(lip, smoothstep(0.03, 0.012, abs(abs(vUv.x - x) - 0.026)) * step(0.16, vUv.y)); }
        float mk = texture2D(uMask, vUv).r, mb = texture2D(uMask, vUv, 2.2).r;       // scritta ditata: vapore pulito dove il dito e' passato, bordo piu' chiaro dove e' stato spinto
        lines = max(lines, mk); float lipM = clamp((mb - mk) * 1.8, 0.0, 1.0);
        float a = m * (1.0 - lines * 0.95) * (0.55 + 0.45 * fbm(vUv * 14.0));
        vec3 col = vec3(0.74, 0.8, 0.78);
        float tip = smoothstep(0.045, 0.0, length((vUv - uTip.xy) * vec2(1.7, 2.4))) * uTip.z;   // la punta del dito dall'altra parte del vetro: macchia scura e morbida
        col = mix(col, vec3(0.03, 0.04, 0.045), tip);
        gl_FragColor = vec4(col, clamp(max(a * 0.34 + lip * m * uW * 0.16 + lipM * m * 0.22, tip * 0.5 * uM), 0.0, 0.55));
      }` });
  const fogM = new THREE.Mesh(new THREE.PlaneGeometry(mw, mh), fogMat); fogM.renderOrder = 2; fogM.rotation.y = Math.PI / 2; fogM.position.set(MIRROR.x + 0.019, MIRROR.y, MIRROR.z); C.group.add(fogM);
  // UOMO NELL'ANGOLO: dopo lo specchio, in fondo alla cantina, un uomo grosso di spalle fissa l'angolo. Lo vedi solo nel guizzo della luce;
  // poi la luce si spegne e, quando torna, non c'è più. Nessun suono.
  const corner = hall.silhouette(5); corner.visible = false; corner.position.set(CELLAR.w / 2 - 0.75, 0, CELLAR.z0 - 21.6); corner.rotation.y = Math.PI / 2; C.group.add(corner); let cornerT = -1, cornerDone = false;
  // PARTICOLARE: in fondo alla stanza, nel riflesso, una piccola sagoma sotto una luce lontana che si accende e si spegne: compare, sparisce,
  // ricompare un po' più in là. Solo mentre guardi lo specchio. Niente suono, niente scatto.
  const far1 = hall.silhouette(5); far1.material = far1.material.clone(); far1.material.transparent = true; far1.material.opacity = 0.58; far1.material.depthWrite = false; far1.scale.setScalar(0.5); far1.visible = false; far1.rotation.y = -Math.PI / 2; C.group.add(far1);
  // SAGOMA CHE CORRE sul muro di fronte allo specchio (vera geometria: si vede nel riflesso, e a volte con la coda dell'occhio)
  const runM = hall.silhouette(1); runM.material = runM.material.clone(); runM.material.transparent = true; runM.material.opacity = 0.32; runM.material.depthWrite = false; runM.scale.setScalar(0.5); runM.visible = false; C.group.add(runM); let runT = -1, runDone = false;
  // velo di luce pallida nello specchio durante l'occhiata: l'ombra deve stagliarsi su qualcosa di più chiaro del riflesso buio
  const mistC = document.createElement('canvas'); mistC.width = 128; mistC.height = 192; { const g = mistC.getContext('2d'); const gr = g.createRadialGradient(64, 90, 4, 64, 96, 100); gr.addColorStop(0, 'rgba(210,225,220,.95)'); gr.addColorStop(.55, 'rgba(170,190,185,.45)'); gr.addColorStop(1, 'rgba(150,170,165,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 192); }
  const mist = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.4), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(mistC), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  mist.rotation.y = Math.PI / 2; mist.position.set(MIRROR.x + 0.015, MIRROR.y, MIRROR.z); C.group.add(mist);
  const noise = (t) => Math.sin(t * 13.1) * Math.sin(t * 7.3 + 1.7) + Math.sin(t * 29.0) * 0.5;

  // lampade, oggetti di scena
  const loader = new GLTFLoader(), lampPos = [[0, 3.75, CELLAR.z0 - 6], [0, 3.75, CELLAR.z0 - 18]];
  C.baked=createBakedLighting({root:C.group,bounds:[-CELLAR.w/2,CELLAR.w/2,CELLAR.z0-CELLAR.l,CELLAR.z0],height:CELLAR.h,lamps:lampPos,color:0x9db8ff,occluders:room.pillars.map(([x,z])=>[x-.45,0,z-.45,x+.45,CELLAR.h,z+.45])});C.baked.install(room.group);lights.registerBaked?.(C.baked);C.ready=room.ready.then(()=>{C.baked.install(room.group);torch.light.bind([room.group,chapel.group]);});
  addRoundLamps(C.group, lampPos, CELLAR.h);
  const prop = (url, h, x, z, ry) => loader.load(url, (g) => { const o = g.scene; const b = new THREE.Box3().setFromObject(o); o.scale.multiplyScalar(h / (b.max.y - b.min.y)); b.setFromObject(o); const c = b.getCenter(new THREE.Vector3()); o.position.sub(new THREE.Vector3(c.x - x, b.min.y, c.z - z)); o.rotation.y = ry; if (/cabinet|stool/.test(url)) aged(o, 0.6); C.group.add(o); addObjectContactShadow(C.group,o,{strength:h<.2?.16:.23}); });
  prop('assets/models/can.glb', 0.12, -2.6, CELLAR.z0 - 3, 0.5); prop('assets/models/tank.glb', 0.55, 3.1, CELLAR.z0 - 12.5, 0.4); prop('assets/models/rim.glb', 0.5, 2.4, CELLAR.z0 - 4.2, 1.2);
  prop('assets/models/stool.glb', 0.46, -2.2, CELLAR.z0 - 8.4, 0.3); prop('assets/models/cabinet.glb', 1.1, 3.4, CELLAR.z0 - 17, -Math.PI / 2);
  // atmosfera: fasci freddi sotto le lampade, pozzanghere, colature (non sul muro dello specchio)
  addAtmosphere(C.group, { xl: -CELLAR.w / 2, xr: CELLAR.w / 2, z0: CELLAR.z0, z1: CELLAR.z0 - CELLAR.l, h: CELLAR.h, seed: 3, lamps: lampPos, shaft: 0x9db8ff, shaftOpacity: 0.07, noPuddleNearEnd: 8, stains: 8, puddles: 5, avoid: [{ side: -1, z0: CELLAR.z0 - 8, z1: CELLAR.z0 - 12 }] });
  // extra: l'orologio di fronte allo specchio (si vede nel riflesso), il busto sul mobile, un gnomo fuori posto vicino all'ingresso
  addExtras(C.group, [['x_clock', 2.15, 3.7, 0, CELLAR.z0 - 7.5, -Math.PI / 2], ['x_bust', 0.52, 3.4, 1.1, CELLAR.z0 - 17, -Math.PI / 2 - 0.5, 1, 0, (g) => { C.bust = g; }], ['x_gnome', 0.6, -3.4, 0, CELLAR.z0 - 2.2, 0.7, 0.07], ['bin', 0.85, -3.2, 0, CELLAR.z0 - 18.6, 0.4, 0.4], ['x_basket', 0.3, -3.2, 0, CELLAR.z0 - 21.2, 0.8, 0.12], ['rim', 0.5, 3.3, 0, CELLAR.z0 - 21.6, 0.3, 0.5], ['stool', 0.46, 1.1, 0, CELLAR.z0 - 14.9, 0.6, 0.5, -Math.PI / 2], ['can', 0.12, -1.6, 0, CELLAR.z0 - 4.6, 1.4, 0.5], ['x_gnome', 0.45, 3.4, 0, CELLAR.z0 - 9.4, -2.6, 0.07]]);

  // porta d'uscita in fondo
  const exitDoor = new THREE.Group(); exitDoor.position.set(0, 0, CELLAR.z0 - CELLAR.l + 0.15); C.group.add(exitDoor);
  // soglia: copre i ~25 cm tra il pavimento di questa stanza e quello della successiva (altrimenti si vede il vuoto)
  { const sl = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.02, 0.7), new THREE.MeshStandardMaterial({ color: 0x2c2a28, roughness: 0.95, metalness: 0 })); sl.position.set(0, 0.0, CELLAR.z0 - CELLAR.l - 0.05); C.group.add(sl); }
  let exL = null, exR = null, exCap = null, exT = 0;
  loader.load('assets/models/door.glb', (g) => { const m = g.scene; exL = m.getObjectByName('large_castle_door_left'); exR = m.getObjectByName('large_castle_door_right'); exL?.rotation.set(0, 0, 0); exR?.rotation.set(0, 0, 0); m.rotation.y = Math.PI; exitDoor.add(m); });
  { // l'oltre-porta è buio: sagoma ad arco nera davanti al muro, dietro i battenti (si vede solo oscurità, mai il muro)
    const sh = new THREE.Shape(); sh.moveTo(-0.95, 0); sh.lineTo(0.95, 0); sh.lineTo(0.95, 1.92); sh.absarc(0, 1.92, 0.95, 0, Math.PI, false); sh.lineTo(-0.95, 0);
    const cap = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    cap.position.set(0, 0, CELLAR.z0 - CELLAR.l + 0.05); cap.rotation.y = 0; C.group.add(cap); exCap = cap;
  }


  const torch = createTorch({ group: C.group, player, camera, audio, x: 1.9, z: CELLAR.z0 - 15.2, yaw: -2.2, roll: 0.5, turn: 0.5 });   // a terra, nel corridoio libero verso l'uscita
  // apparizione: la sagoma nera attraversa il fondo in mezzo secondo
  const shade = hall.silhouette(0); shade.visible = false; C.group.add(shade);
  let ap = -1;

  // portale: ci si CADE dentro (nessun tasto, nessun caricamento): passando sul buco si precipita; il buco mostra lo spazio, la caduta conserva l'orientamento relativo al portale
  C.onPortal = () => { const go = () => { flags.bladeEnding = true; story.goto('tower', true); }; if (space && new URLSearchParams(location.search).get('spazio') !== '0') space.start(go, { camPos: camera.position.clone(), camQuat: camera.quaternion.clone(), portalC: new THREE.Vector3(portal.x, 0, portal.z) }); else { player.frozen = false; go(); } };
  // la finestra sullo spazio si disegna DOPO l'aggiornamento del giocatore (stessa camera del fotogramma): cosi' le stelle restano fisse mentre ci si gira
  C.drawWindow = () => { if (C.winWant === undefined) return; const dt = C.winWant; C.winWant = undefined; if (space && !space.active && space.drawWindow(dt, camera.position, camera.quaternion, portalC)) { portal.mat.uniforms.uSpace.value = space.win.tex; portal.mat.uniforms.uRes.value = space.win.res; } };
  C.enterPortal = () => {};   // compatibilita': non serve piu' un tasto
  const portalC = new THREE.Vector3(portal.x, 0, portal.z), fwdTmp = new THREE.Vector3(); let plasma = null, vortex = null; const vortexOff = new URLSearchParams(location.search).get('vortice') === '0' || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;   // ?vortice=0 lo spegne
  C.enter = () => {
    mirrorLook?.reset();
    torch.reset(); chapel.stamped = false; C.gone = false; C.portalUsed = false; C.dive = null; portal.close(); portal.mat.uniforms.uUse.value = 0; C.portalNear = false; C.keypad.reset(); C.warmWard = false; C.exitStarted = false; if (exCap) exCap.visible = true; if (exL) { exL.rotation.y = 0; exR.rotation.y = 0; } C.group.position.z = 0; C.bounds[2] = CELLAR.z0 - CELLAR.l + 1.4; if (C.bx) { C.bounds[0] = C.bx[0]; C.bounds[1] = C.bx[1]; }
    C.group.visible = true; C.state = 'play'; C.step = -1; C.gaze = 0; C.away = 0; C.started = false; C.apDone = false; flags.mirror = false; C.glanced = false; cornerDone = false; cornerT = -1; corner.visible = false; runDone = false; runT = -1; runM.visible = false; C.near0 = false; C.gl = undefined; C.blood0 = false; C.since = 0; C.tt = 0; mdTarget[0] = mdTarget[1] = mdTarget[2] = 0; mdecals.forEach((m) => (m.material.opacity = 0)); fig.visible = false; shFar.material.uniforms.uA.value = 0; mist.material.opacity = 0; shNear.material.uniforms.uA.value = 0; fogMat.uniforms.uM.value = 0; fogMat.uniforms.uW.value = 0; fogMat.uniforms.uMask.value = blankTex; fogMat.uniforms.uTip.value.set(0, 0, 0); fogMat.uniforms.uR.value = 0.36; fogMat.uniforms.uB.value.set(0.47, 0.52); C.wr = null; C.wName = false; C.b1 = C.b2 = C.sw = C.sw2 = C.clean = false; C.farT = -1; C.farN = 0; far1.visible = false;
    player.box = C.bounds; player.pos.set(0.4, 1.62, CELLAR.z0 - 1.6); player.yaw = 0; player.pitch = 0; player.frozen = false;
    player.constrainMove = shrineMove; C.shrine.reset();
    lights.setLamps(lampPos, 2.1, 0x9db8ff); lights.grade({ fog: 0x03050c, hemi: [0x22336a, 0x0a0a14, 0.42] }); scene.fog.density = 0.04; audio.duck(1, 1); instab.set(0.1, 6);
  };

  const mc = new THREE.Vector3(), fw = new THREE.Vector3(), tmp = new THREE.Vector3(), d = new THREE.Vector3();
  // il busto sul mobile, quando non lo guardi, si volta verso di te
  const bustMove = unseenMover({ camera, getObj: () => C.bust, max: 3, gap: 7, move: (n) => { turnToward(C.bust, player.pos, n); audio.shuffle?.(0.5, 0.22); } });
  C.update = (dt) => {
    C.shrine.update(dt, C.group.visible && !C.gone && !story.busy());
    if (C.group.visible) { red.update(dt); bustMove(dt); torch.update(dt); chapel.update(dt); cryptFissures.update(dt,player.pos); if (!chapel.stamped && Math.hypot(player.pos.x - 4, player.pos.z - (CELLAR.z0 - 15.5)) < 9) { chapel.stamped = true; chapel.stamp(); } }
    if (!C.group.visible || C.gone) return;
    // Le visite laterali sono facoltative: lo specchio aspetta nella cantina.
    if (player.pos.x > 4.2) { mirror.visible = false; if (flash) flash.intensity = 0; return; }
    const P = player.pos;
    C.keypad.update(dt, !C.gone && !story.busy() && !C.shrine.near);
    portal.update(dt, C.tt || 0);
    if (portal.open && !C.portalUsed && new URLSearchParams(location.search).get('plasma') !== '0') { const pd = Math.hypot(portal.x - P.x, portal.z - P.z); if (pd < 14) { if (!plasma) { plasma = createPortalPlasma(renderer); portal.setPlasma(plasma.texture); } plasma.update(dt, C.tt || 0, 3 * Math.min(1, portal.u * 1.1));
      if (!vortexOff) { if (!vortex) { vortex = createPortalVortex(renderer, globalThis.__lowQ ? 96 : 128, globalThis.__lowQ ? 10 : 18); portal.setVortex(vortex.texture); } vortex.update(dt, C.tt || 0); } } }
    {   // finestra sullo spazio nel buco (solo se il portale e' aperto, vicino e davanti a chi guarda) + caduta dentro il buco
      const dx = portal.x - P.x, dz = portal.z - P.z, dist = Math.hypot(dx, dz); let use = 0;
      if (portal.open && portal.u > 0.05 && space && !space.active && !C.portalUsed) { camera.getWorldDirection(fwdTmp); const vis = dist < 9 && ((fwdTmp.x * dx + fwdTmp.z * dz) / Math.max(0.001, dist) > 0.15 || fwdTmp.y < -0.5);
        if (vis) { use = 1; C.winWant = dt; } }
      portal.mat.uniforms.uUse.value += (use * Math.min(1, portal.u * 1.2) - portal.mat.uniforms.uUse.value) * Math.min(1, dt * 4);
      if (!C.portalUsed && !C.dive && portal.open && portal.u > 0.8 && !player.frozen && dist < 0.55) { C.portalUsed = true; C.dive = { t: 0, x: player.pos.x, z: player.pos.z, y: player.pos.y, pitch: player.pitch }; player.frozen = true; audio.swell?.(1.4, 0.7); }
      if (C.dive) { const D = C.dive; D.t += dt; const k = Math.min(1, D.t / 0.5);   // 0,5 s di caduta nel buco con la stanza ancora visibile: scivola verso il centro, la visuale si abbassa
        player.pos.x += (portal.x - player.pos.x) * Math.min(1, dt * 6); player.pos.z += (portal.z - player.pos.z) * Math.min(1, dt * 6); player.pos.y = D.y - 9 * D.t * D.t; player.pitch += (-1.15 - player.pitch) * Math.min(1, dt * 7);
        if (player.pos.y < -0.25 || D.t > 0.7) { C.dive = null; C.onPortal(); } }
    }
    if (!C.warmWard && P.z < CELLAR.z0 - 13) { C.warmWard = true; story.warm?.('ward'); }   // a meta' cantina si precompila il reparto
    // --- specchio ---
    d.set(MIRROR.x - P.x, 0, MIRROR.z - P.z); const dm = d.length(); d.normalize();
    fw.set(player.forward.x, 0, player.forward.z).normalize();
    const dotv = fw.dot(d), looking = dotv > 0.82 && dm < 6.5 && (!mirrorLook||mirrorLook.test(dt,true)), turnedAway = dotv < 0.6 || dm > 8;
    mirror.visible = dm < 11 && dotv > -0.2;                              // niente render se non serve
    C.tt = (C.tt || 0) + dt;
    // 1) PRIMA OCCHIATA, DI SBIECO E DA LONTANO: qualcosa si muove dietro di te nel riflesso, un'ombra, per un attimo
    if (!C.glanced && !C.started && dm > 3.5 && dm < 11 && dotv > 0.4 && dotv < 0.97 && mirror.visible && C.tt > 3) { C.glanced = true; C.gl = 0; audio.whisper(1.0, 0.1); instab.push(0.5, 5); lights.lamp(0, 'flicker', 1.0); lights.lamp(1, 'flicker', 1.0); }   // la luce ha un guizzo: l'ombra si staglia sui mattoni
    if (C.gl !== undefined && C.gl >= 0) {
      C.gl += dt; const k = C.gl / 0.9;                          // ombra VELOCE: meno di un secondo
      const px = P.x, pz = P.z, side = new THREE.Vector3(-d.z, 0, d.x);
      fig.position.set(px - d.x * 5.2 + side.x * THREE.MathUtils.lerp(-3.4, 3.2, k), 0, pz - d.z * 5.2 + side.z * THREE.MathUtils.lerp(-3.4, 3.2, k));
      fig.rotation.y = Math.atan2(d.x, d.z); fig.visible = k < 1 && noise(C.tt) > -0.7; 
      shFar.material.uniforms.uC.value.set(THREE.MathUtils.lerp(0.97, 0.78, Math.min(1, k)), 0.4);   // attraversa lo specchio in meno di un secondo
      shFar.material.uniforms.uA.value = k < 1 ? 0.5 * Math.sin(Math.min(1, k) * Math.PI) ** 0.5 * (noise(C.tt * 2) > -0.6 ? 1 : 0.5) : 0;
      fig.visible = false;
      if (k >= 1) { fig.visible = false; C.gl = -1; wash(0, P, d); shFar.material.uniforms.uA.value = 0; mist.material.opacity = 0; }
    }
    if (looking) {
      C.away = 0; C.stepped = false; C.gaze += dt;
      if (!C.started && C.gaze > 1.1) { C.started = true; C.step = 0; C.since = 0; instab.push(0.5, 8); }
    } else {
      C.gaze = 0;
      if (turnedAway) {
        C.away += dt;
        // distogli lo sguardo e torni: è più vicina
        if (C.started && !C.stepped && C.away > 0.3 && C.step < 4) { C.step++; C.stepped = true; audio.whisper(1.6, 0.18 + C.step * 0.06); instab.push(0.5 + C.step * 0.13, 6); }
      }
    }
    // appena ti avvicini allo specchio: una sagoma nera corre lungo il muro di fronte (riflessa nello specchio)
    if (!runDone && !C.started && dm < 5.2 && dotv > 0.75 && mirror.visible && (C.gl === undefined || C.gl < 0)) { runDone = true; runT = 0; audio.dash(0.9); instab.push(0.8, 6); }
    if (runT >= 0) {
      runT += dt; const k = Math.min(1, runT / 1.15);
      runM.visible = true; runM.position.set(CELLAR.w / 2 - 0.7, Math.abs(Math.sin(runT * 18)) * 0.07, THREE.MathUtils.lerp(MIRROR.z + 3.0, MIRROR.z + 0.4, k));   // solo ai margini dell'immagine
      runM.rotation.set(0.2, Math.PI, Math.sin(runT * 18) * 0.05);
      if (k >= 1) { runM.visible = false; runT = -1; if (flash) flash.intensity = 0; }
    }
    C.dbg = { runDone, runT, dm, dotv, mv: mirror.visible, tt: C.tt };
    // 2) DA VICINO: dopo ~2 s l'impronta di sangue affiora dall'interno del vetro; poi, a ogni ritorno, qualcosa in più
    if (C.started && looking) C.since += dt;
    if (C.started && !C.near0) { C.near0 = true; lights.lamp(0, 'flicker', 0.9); lights.lamp(1, 'flicker', 0.9); audio.whisper(1.2, 0.16); }
    if (C.started && C.since > 2 && !C.blood0) { C.blood0 = true; mdTarget[0] = 0.9; audio.whisper(1.8, 0.22); lights.lamp(0, 'flicker', 0.5); instab.push(0.8, 6); }
    if (C.step >= 2) mdTarget[1] = 0.85; if (C.step >= 3) mdTarget[2] = 0.7;
    mdecals.forEach((m, i) => { if (i < 2) m.material.opacity += (mdTarget[i] - m.material.opacity) * Math.min(1, dt * 2.2); });
    // DA VICINO, in sequenza (il tempo conta solo mentre guardi): 1) massa d'ombra vaga dietro la spalla · 2) impronta di sangue ·
    // 3) il vetro si appanna (respiro dall'altra parte) due volte · 4) tre dita lo attraversano e lasciano solchi nel vapore
    const shadowOn = looking && C.started && C.step >= 0 && C.state === 'play';
    { const st = Math.max(0, C.step);
      const base = (shadowOn && !C.clean) ? (C.since > 0.35 ? 0.85 + 0.25 * st : 0) : 0;
      const flick = 0.62 + 0.38 * Math.sin(C.tt * 2.3) * Math.sin(C.tt * 0.7 + 1) + 0.2 * noise(C.tt * 0.8);   // vedo / non vedo: si addensa e si dirada
      const target = Math.max(0, Math.min(1.25, base * (0.7 + flick * 0.6)));
      const U = shNear.material.uniforms; U.uA.value += (target - U.uA.value) * Math.min(1, dt * 2.4); U.uT.value = C.tt;
      U.uC.value.set(0.64 - 0.05 * st + Math.sin(C.tt * 0.31) * 0.03, 0.42);                       // dietro la tua spalla, via via più al centro
      U.uS.value.set(0.17 + 0.035 * st, 0.34 + 0.02 * st);
      shFar.material.uniforms.uT.value = C.tt;
      // vapore
      const F = fogMat.uniforms; F.uT.value = C.tt;
      if (shadowOn && C.since > 2.0 && !C.b1) { C.b1 = true; C.b1t = 0; audio.whisper(1.6, 0.14); }
      if (shadowOn && C.since > 2.0 && !C.b2) { C.b2 = true; C.b2t = 0; audio.whisper(1.8, 0.18); instab.push(0.85, 6); }
      let mt = 0;
      if (C.b1) { C.b1t += dt; mt = Math.max(mt, 0.8 * Math.sin(Math.min(1, C.b1t / 2.4) * Math.PI) ** 0.8); }
      if (C.b2) { C.b2t += dt; mt = Math.max(mt, 1.0 * Math.min(1, C.b2t / 0.35)); }
      if (C.sw && (C.wr && C.wr.done && C.wr.hold > 4.5)) { mt = 0; if (!C.clean) { C.clean = true; C.farT = 0; } }          // finita la scena: via vapore, solchi e massa. Resta solo la mano.
      F.uM.value += (mt - F.uM.value) * Math.min(1, dt * (mt === 0 ? 1.1 : 3));
      if (C.b2 && C.b2t > 0.3 && !C.sw) { C.sw = true; C.swt = 0; audio.squeak(1.6); lights.lamp(0, 'flicker', 0.7); }
      if (C.sw) { C.swt += dt; F.uW.value = 0; if (C.swt > 0.3 && !C.sw2) { C.sw2 = true; audio.whisper(1.4, 0.2); } }
      // versione personalizzata: invece dei tre solchi, qualcuno scrive il suo nome nel vapore (il tempo avanza solo mentre guardi)
      if (C.sw && !C.wr) { C.wr = createFingerWriter(PROF ? PROF.name : 'TI VEDO', 384, 542, { cx: 0.47, cy: 0.76, start: 0.2, onStroke: (s) => { if (s.first) audio.squeak(Math.min(0.42, 0.2 + s.dur * 0.5), MIRROR); } }); F.uMask.value = C.wr.tex; F.uR.value = 0.5; F.uB.value.set(0.47, 0.64); }   // la scritta sta ad altezza d'occhi, sopra l'impronta della mano
      if (C.wr) { const r = C.wr.update(dt, shadowOn); F.uTip.value.set(r.tipU, r.tipV, 0); if (r.done && !C.wName) { C.wName = true; whisperName(); lights.lamp(0, 'flicker', 0.8); instab.push(0.9, 6); } }
    }
    if (C.farT >= 0 && shadowOn) {
      C.farT += dt; const cyc = 7.5, ph = C.farT % cyc, n = Math.floor(C.farT / cyc);
      const vis = n < 3 && ph > 1.2 && ph < 2.3 && Math.sin(C.farT * 29) > -0.2;   // un'occhiata: meno di un secondo, a tratti             // un piccolo "tremolio" a metà (la lampadina)
      if (vis && !far1.visible) far1.position.set(CELLAR.w / 2 - 0.9, 0, MIRROR.z + [-2.0, 1.9, -1.6][n % 3]);   // ai margini dell'immagine, mai al centro
      far1.visible = vis;
      if (flash) { flash.color.setHex(0xffd9a8); flash.position.set(CELLAR.w / 2 - 3.2, 2.4, far1.position.z + 0.4); flash.intensity = vis ? 6 : (ph > 1.0 && ph < 2.5 ? 1.2 : 0); }   // una luce lontana che sfarfalla: la sagoma si vede solo quando è accesa 
    } else if (far1.visible || (flash && C.farT >= 0 && flash.intensity > 0 && !shadowOn)) { far1.visible = false; if (flash && C.farT >= 0) flash.intensity = 0; }
    // (il vecchio modello 3D nel riflesso è disattivato: troppo definito)
    fig.visible = false;
    if (shadowOn && C.step >= 2) { C.late = (C.late || 0) + dt; if (C.late > 1.4 && !flags.mirror) { flags.mirror = true; lights.lamp(0, 'flicker', 1.4); lights.lamp(1, 'flicker', 1.4); audio.whisper(2.6, 0.4); say('ci sei anche tu.', 4500); instab.set(1, 6); rgbPulse(1); player.addShake(0.35); } } else if (!shadowOn) C.late = 0;
    if (!cornerDone && C.started && P.z < CELLAR.z0 - 11.5 && P.z > CELLAR.z0 - 14) { cornerDone = true; cornerT = 0; lights.lamp(1, 'flicker', 1.6); instab.push(0.7, 6); }
    if (cornerT >= 0) {
      cornerT += dt;
      if (cornerT > 0.3 && cornerT < 1.7) corner.visible = true;
      if (cornerT >= 1.7 && corner.visible) { corner.visible = false; lights.lamp(1, 'off'); }
      if (cornerT > 2.9) { lights.lamp(1, 'on'); cornerT = -1; }
    }
    // --- apparizione (spavento) ---
    if (!C.apDone && P.z < CELLAR.z0 - 14.2 && (Math.abs(player.forward.z) > 0.35 || P.z < CELLAR.z0 - 17.2)) {   // parte quando guardi lungo la stanza (avanti o indietro), non mentre guardi il muro di lato; se non lo fai, parte comunque poco dopo
      C.apDone = true; ap = 0; C.apBack = player.forward.z > 0.25; shade.visible = true;   // sagoma davanti a te se guardi avanti; se ti sei girato a guardare indietro, passa dietro (davanti alla porta d'ingresso)
      audio.dash(0.5); audio.sfx?.('demon_growl', { level: 0.34, fade: 0.2 }); player.addShake(0.7); lights.torchStutter(0.3); instab.set(1, 8); try { navigator.vibrate?.([60, 30, 90]); } catch (_) {}
    }
    if (ap >= 0) {
      ap += dt; const k = Math.min(1, ap / 0.45);
      shade.position.set(THREE.MathUtils.lerp(-3.2, 3.2, k), 0, C.apBack ? CELLAR.z0 - 1.6 : CELLAR.z0 - 20.2); shade.rotation.y = Math.PI / 2;
      if (ap > 0.5) { shade.visible = false; ap = -1; }
    }
    // --- uscita ---
    // uscita senza stacco: la porta si apre da sola mentre ti avvicini e oltre si vede il reparto; attraversata la soglia sei nel corridoio
    if (C.apDone && P.z < CELLAR.z0 - CELLAR.l + 9 && C.state === 'play') {
      if (!C.exitStarted) { C.exitStarted = true; exT = 0; if (exCap) exCap.visible = false; C.bx = [C.bounds[0], C.bounds[1]]; story.preview('ward', (CELLAR.z0 - CELLAR.l) - WARD.z0); audio.squeak?.(1.4, new THREE.Vector3(0, 1, CELLAR.z0 - CELLAR.l)); }
      { const B = C.bounds, zf = CELLAR.z0 - CELLAR.l; if (P.z < zf + 1.4) { B[0] = -0.8; B[1] = 0.8; B[2] = zf - 3; } else { if (C.bx) { B[0] = C.bx[0]; B[1] = C.bx[1]; } B[2] = Math.abs(P.x) < 0.75 ? zf - 3 : zf + 1.4; } }   // si passa solo dal varco; corridoio continuo da 1,4 m prima della soglia (il limite non scatta piu' sotto i piedi)
      exT += dt; const a = Math.min(1.5, exT * 0.55); if (exL) exL.rotation.y = a; if (exR) exR.rotation.y = -a;
    }
    if (C.exitStarted && P.z < CELLAR.z0 - CELLAR.l - 0.7 && C.state === 'play') { C.state = 'leaving'; story.cross('cellar', 'ward', (CELLAR.z0 - CELLAR.l) - WARD.z0); }
  };
  C.prepare = async () => {
    await C.baked.ready; await C.ready; await torch.light.prepare(renderer, scene, camera);
    await frame.ready;
    await sealedRelief?.ready;
    if (space) {
      await space.preview.prepare();
      if (new URLSearchParams(location.search).get('spazio') !== '0') await space.preload();
    }
    await story.warm?.('ward'); C.warmWard = true;
    await cryptFissures.prepare(renderer,scene,camera);
    // Anche gli shader del piccolo mondo riflesso devono essere pronti prima
    // della prima occhiata, anziche' compilarsi davanti allo specchio.
    const sil = [fig, far1, runM]; burnt.scene.add(...sil);
    let ready;
    try { ready = prepareMirror(); }
    finally { C.group.add(...sil); }
    await ready;
    player.update(0, 0); camera.updateMatrixWorld(true); mirror.updateMatrixWorld(true);
    mirror.onBeforeRender(renderer, scene, camera);
    mirrorLook?.prepare();
  };
  C.leave = () => { chapel.light.release(); C.keypad.reset(); C.shrine.leave(); if (player.constrainMove === shrineMove) player.constrainMove = null; C.group.visible = false; mirror.visible = false; };
  // Read-only cue for the narrative track; the apparitions retain their clocks.
  Object.defineProperty(C, 'holdNarration', { get: () => player.pos.x <= 4.2 && (ap >= 0 || cornerT >= 0) });
  return C;
}

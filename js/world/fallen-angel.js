// L'angelo caduto, sopra il muro di fondo della cappella, davanti al sole nero. Una sola comparsa per visita: affiora quando lo sguardo
// e' su quel punto, si forma lentamente dal fumo, resta 5 secondi e si disfa di nuovo nel fumo. Tre piani ritagliati (corpo + 2 ali) rivolti verso chi guarda: regge solo da lontano.
// Banco di prova: labs/angelo; texture: tools/angel/cutout.py. Il fumo e' lo stesso di suor Agnese (agnese-smoke.js).
import * as THREE from 'three';
import { SMOKE_VERT, SMOKE_FRAG_ATLAS } from './agnese-smoke.js';
import { getMistTexture } from './mist-texture.js';
import { getNoiseTexture } from '../events/drain-presence-flow.js';
import { loadSmokeLookTextures } from '../events/smoke-look.js';

const WAIT = 4, STAY = 5, IN = 4, OUT = 6;   // secondi: attesa dall'ingresso, permanenza, comparsa, dissolvenza
const WINGS = [[-.2, -.12], [-.34, -.05]];      // ali spalancate: [rotazione alla spalla, caduta della punta]
const PUFFS = 56;

export function createFallenAngel({ parent, position = [0, 59.6, -872.3], height = 12.8, reduced = false }) {
  const group = new THREE.Group(); group.name = 'angelo-caduto'; group.position.set(...position); group.rotation.order = 'YXZ'; parent.add(group);
  const loader = new THREE.TextureLoader(), status = { loaded: 0, errors: [] }, jobs = [];
  const load = (name) => { let done; jobs.push(new Promise((r) => { done = r; }));
    const t = loader.load(`assets/tex/angelo/${name}.webp`, () => { status.loaded++; done(); }, undefined, () => { status.errors.push(name); group.visible = false; done(); });
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; return t; };
  const time = { value: 0 }, show = { value: 0 }, noise = getNoiseTexture();
  const material = (map, u) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    uniforms: { map: { value: map }, uBend: u.bend, uCurl: u.curl, uShow: show, uNoise: { value: noise }, uWing: { value: u.wing } },
    vertexShader: `uniform float uBend,uCurl,uWing;varying vec2 vUv;
      void main(){vUv=uv;vec3 p=position;
        if(uWing>0.){float d=clamp(-p.x/uWing,0.,1.);float a=uBend*smoothstep(0.,.25,d)+uCurl*d*d;float c=cos(a),s=sin(a);p.xy=mat2(c,s,-s,c)*p.xy;}
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform sampler2D map,uNoise;uniform float uShow,uWing;varying vec2 vUv;
      void main(){vec4 t=texture2D(map,vUv);if(t.a<.04)discard;
        float up=texture2D(map,vUv+vec2(0.,.007)).a,l=texture2D(map,vUv+vec2(-.005,.004)).a,r=texture2D(map,vUv+vec2(.005,.004)).a;
        float rim=clamp(1.-min(up,min(l,r)),0.,1.);
        float eat=smoothstep(-.35,.35,uShow*1.7-.35-texture2D(uNoise,vUv*1.7).r*.999);   // si forma e si consuma a chiazze morbide
        gl_FragColor=vec4(t.rgb*(uWing>0.?.036:.046)*vec3(.88,.92,1.)+vec3(.041,.046,.058)*rim*.55,t.a*eat);
        #include <colorspace_fragment>
      }` });
  const mesh = (geometry, mat, order) => { const m = new THREE.Mesh(geometry, mat); m.renderOrder = order; m.frustumCulled = false; return m; };

  // alone freddo dietro la figura: la stacca dal cielo scuro
  const halo = mesh(new THREE.PlaneGeometry(height * 2.3, height * 1.7), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uShow: show },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float uShow;varying vec2 vUv;void main(){float g=max(0.,1.-length(vUv*2.-1.));gl_FragColor=vec4(vec3(.30,.34,.44)*g*g*.11*uShow,1.);
      #include <colorspace_fragment>
    }` }), 20);
  halo.position.set(0, height * .6, -.6); group.add(halo);

  // immagine del corpo 756x1344: piedi a y=1285, spalle a y=330. Ali 1024x1024: attacco in (915,500), punta verso -x.
  const k = height / 1250, bodyG = new THREE.PlaneGeometry(756 * k, 1344 * k); bodyG.translate(0, (1285 - 672) * k, 0);
  group.add(mesh(bodyG, material(load('body'), { bend: { value: 0 }, curl: { value: 0 }, wing: 0 }), 22));
  const W = height * .82, wk = W / 870;
  const wing = (name, side) => { const g = new THREE.PlaneGeometry(1024 * wk, 1024 * wk, 32, 8); g.translate((512 - 915) * wk, (500 - 512) * wk, 0);
    const u = { bend: { value: 0 }, curl: { value: 0 }, wing: W }, root = new THREE.Group();
    root.position.set(-side * height * .052, (1285 - 330) * k, -.25); root.scale.x = side; root.add(mesh(g, material(load(name), u), 21)); group.add(root); return u; };
  const wings = [wing('wing_b', 1), wing('wing_a', -1)];

  wings.forEach((u, i) => { u.bend.value = WINGS[i][0]; u.curl.value = WINGS[i][1]; });
  group.visible = false;

  // ---- fumo dell'uscita: volute istanziate (una draw call), nate sulla figura e spinte in fuori e in alto
  const smokeG = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1);
  smokeG.index = quad.index; smokeG.setAttribute('position', quad.attributes.position);
  const iPos = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 3), 3), iA = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4), iB = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 2), 2), vel = new Float32Array(PUFFS * 4);
  smokeG.setAttribute('iPos', iPos); smokeG.setAttribute('iA', iA); smokeG.setAttribute('iB', iB); smokeG.instanceCount = PUFFS;
  const su = { uFwd: { value: new THREE.Vector3(0, 0, -1) }, uLight: { value: new THREE.Vector3(0, 0, .75) }, uAtlas: { value: null }, uTex: { value: getMistTexture() }, uNoise: { value: noise }, uTime: time, uOpacity: { value: 1.8 } };
  const smoke = mesh(smokeG, new THREE.ShaderMaterial({ uniforms: su, vertexShader: SMOKE_VERT, fragmentShader: SMOKE_FRAG_ATLAS, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }), 23);
  smoke.name = 'angelo-fumo'; smoke.visible = false; parent.add(smoke);
  jobs.push(loadSmokeLookTextures().then((t) => { su.uAtlas.value = t?.atlas || null; }).catch(() => {}));
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const burst = (spread, strength) => {   // spread = secondi in cui nascono le volute
    su.uOpacity.value = strength;
    for (let i = 0; i < PUFFS; i++) {
      const x = (rnd() - .5) * height * (i % 2 ? 1.2 : .3), y = height * (i % 2 ? .5 + rnd() * .35 : rnd() * .95);   // meta' sulle ali, meta' sul corpo
      iPos.setXYZ(i, position[0] + x, position[1] + y, position[2] + .6 + rnd());
      const life = 3.5 + rnd() * 2.5;
      iA.setXYZW(i, -rnd() * spread / life, height * (.2 + rnd() * .14), (rnd() - .5) * 1.3, 1 + rnd() * .5); iB.setXY(i, rnd(), 0);
      vel.set([x * (.03 + rnd() * .05), .15 + rnd() * .55, height * (.02 + rnd() * .035), life], i * 4);   // deriva x, salita, crescita, durata
    }
    iB.needsUpdate = true; smoke.visible = !reduced && !!su.uAtlas.value;
  };
  const drift = (dt) => {
    let live = 0;
    for (let i = 0; i < PUFFS; i++) {
      const life = Math.min(1, iA.getX(i) + dt / vel[i * 4 + 3]); if (life < 1) live++;
      iA.setX(i, life); if (life <= 0) continue;   // non ancora nata
      iA.setY(i, iA.getY(i) + vel[i * 4 + 2] * dt * (1 - life));
      iPos.setXY(i, iPos.getX(i) + vel[i * 4] * dt, iPos.getY(i) + vel[i * 4 + 1] * dt);
    }
    iPos.needsUpdate = iA.needsUpdate = true; if (!live) smoke.visible = false;
  };

  const center = new THREE.Vector3(), ndc = new THREE.Vector3();
  let phase = 'waiting', t = 0, hidden = false;   // waiting -> present -> vanishing -> gone
  const go = (next) => { phase = next; t = 0; };
  return {
    group, smoke, status, ready: Promise.all(jobs),
    get phase() { return phase; }, get show() { return show.value; },
    reset() { go('waiting'); hidden = false; show.value = 0; group.visible = smoke.visible = false; },
    setHidden(value) { hidden = !!value; },
    update(dt, camera) {
      if (!(dt > 0) || status.errors.length) return;
      if (!reduced) time.value += dt;
      t += dt;
      if (hidden) { if (phase === 'present' || phase === 'vanishing') go('gone'); group.visible = smoke.visible = false; show.value = 0; return; }
      const dx = camera.position.x - position[0], dz = camera.position.z - position[2], up = Math.atan2(position[1] + height * .5 - camera.position.y, Math.hypot(dx, dz));
      group.rotation.set(Math.min(.9, up * .7), Math.atan2(dx, dz), 0);
      if (smoke.visible) { camera.getWorldDirection(su.uFwd.value); drift(dt); }
      if (phase === 'waiting') {
        if (t < WAIT) return;
        camera.updateMatrixWorld();
        ndc.copy(center.set(position[0], position[1] + height * .55, position[2])).project(camera);
        if (ndc.z < 1 && Math.abs(ndc.x) < .8 && Math.abs(ndc.y) < .9) { go('present'); group.visible = true; burst(IN * .6, 1.1); }
      } else if (phase === 'present') {
        show.value = THREE.MathUtils.smoothstep(t, 0, IN);
        if (t >= IN + STAY) { go('vanishing'); burst(OUT * .65, 1.7); }
      } else if (phase === 'vanishing') {
        show.value = 1 - THREE.MathUtils.smoothstep(t, 0, OUT);
        if (!show.value) { go('gone'); group.visible = false; }
      }
    },
  };
}

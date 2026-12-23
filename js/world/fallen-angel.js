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
const PUFFS = 56, SPOTS = 28;   // SPOTS: punti in cui nascono le volute, gli stessi per il fumo e per la figura (si forma e si disfa dove passa il fumo)
// punti (pixel delle texture) ben dentro la sagoma: le volute di fumo nascono solo da qui. Se cambiano le immagini vanno ricampionati.
const BODY_PTS = [[282,684],[480,1272],[390,78],[510,414],[270,1014],[252,318],[546,726],[486,948],[276,1272],[336,498],[420,264],[336,852],[444,1110],[534,570],[420,654],[216,564]];
const WING_PTS = [[[582,504],[924,498],[258,462],[756,750],[444,336],[402,606],[750,420],[612,324],[780,582],[552,654],[330,366],[666,582],[294,570],[492,438],[870,642],[486,546],[822,492],[624,420],[702,498],[366,516]], [[702,498],[222,492],[462,306],[786,756],[462,606],[924,498],[276,294],[630,666],[636,336],[522,456],[366,426],[816,606],[336,552],[810,456],[594,546],[720,396],[264,396],[708,600],[624,438],[366,330]]];

export function createFallenAngel({ parent, position = [0, 59.6, -872.3], height = 12.8, reduced = false }) {
  const group = new THREE.Group(); group.name = 'angelo-caduto'; group.position.set(...position); group.rotation.order = 'YXZ'; parent.add(group);
  const loader = new THREE.TextureLoader(), status = { loaded: 0, errors: [] }, jobs = [];
  const load = (name) => { let done; jobs.push(new Promise((r) => { done = r; }));
    const t = loader.load(`assets/tex/angelo/${name}.webp`, () => { status.loaded++; done(); }, undefined, () => { status.errors.push(name); group.visible = false; done(); });
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; return t; };
  const time = { value: 0 }, show = { value: 0 }, noise = getNoiseTexture();
  const spots = { value: Array.from({ length: SPOTS }, () => new THREE.Vector3()) }, clock = { value: -1 }, mode = { value: 1 }, R = height * .5;
  const material = (map, u) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    uniforms: { map: { value: map }, uBend: u.bend, uCurl: u.curl, uNoise: { value: noise }, uWing: { value: u.wing }, uOff: { value: u.off }, uSpot: spots, uT: clock, uMode: mode },
    vertexShader: `uniform float uBend,uCurl,uWing;uniform vec3 uOff;varying vec2 vUv,vQ;
      void main(){vUv=uv;vec3 p=position;
        if(uWing>0.){float d=clamp(-p.x/uWing,0.,1.);float a=uBend*smoothstep(0.,.25,d)+uCurl*d*d;float c=cos(a),s=sin(a);p.xy=mat2(c,s,-s,c)*p.xy;}
        vQ=vec2(p.x*uOff.z+uOff.x,p.y+uOff.y)/${R.toFixed(3)};   // posizione sulla figura intera (corpo e ali insieme)
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform sampler2D map,uNoise;uniform float uWing,uT,uMode;uniform vec3 uSpot[${SPOTS}];varying vec2 vUv,vQ;
      void main(){vec4 t=texture2D(map,vUv);if(t.a<.04)discard;
        float up=texture2D(map,vUv+vec2(0.,.007)).a,l=texture2D(map,vUv+vec2(-.005,.004)).a,r=texture2D(map,vUv+vec2(.005,.004)).a;
        float rim=clamp(1.-min(up,min(l,r)),0.,1.);
        // ogni voluta ha un punto e un istante: li' la figura si forma (o si disfa), con il fumo nero sul fronte
        float field=1e3;for(int i=0;i<${SPOTS};i++)field=min(field,uSpot[i].z+length(vQ-uSpot[i].xy)*1.5);
        field+=(texture2D(uNoise,vQ*.9+vec2(0.,uT*.03)).r-.45)*1.3;
        float eat=uMode>1.5?1.-smoothstep(field+.15,field+1.3,uT):smoothstep(field+.25,field+1.5,uT);
        float front=exp(-pow((uT-field-.55)/.85,2.)),wisp=smoothstep(.3,.7,texture2D(uNoise,vQ*1.9+vec2(0.,-uT*.08)).r)*front;
        vec3 c=t.rgb*(uWing>0.?.036:.046)*vec3(.88,.92,1.)+vec3(.041,.046,.058)*rim*.55;
        gl_FragColor=vec4(mix(c,vec3(.0015,.0015,.0025),min(1.,wisp*1.25)),t.a*eat);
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
  const body = mesh(bodyG, material(load('body'), { bend: { value: 0 }, curl: { value: 0 }, wing: 0, off: new THREE.Vector3(0, 0, 1) }), 22); group.add(body);
  const W = height * .82, wk = W / 870;
  const wing = (name, side) => { const g = new THREE.PlaneGeometry(1024 * wk, 1024 * wk, 32, 8); g.translate((512 - 915) * wk, (500 - 512) * wk, 0);
    const u = { bend: { value: 0 }, curl: { value: 0 }, wing: W, off: new THREE.Vector3(-side * height * .052, (1285 - 330) * k, side) }, root = new THREE.Group(), m = mesh(g, material(load(name), u), 21); u.mesh = m;
    root.position.set(-side * height * .052, (1285 - 330) * k, -.25); root.scale.x = side; root.add(m); group.add(root); return u; };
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
  // un punto della sagoma in coordinate di scena: stessa piega delle ali dello shader
  const anchor = new THREE.Vector3(), pick = (i) => {
    const n = WING_PTS[0].length + WING_PTS[1].length + BODY_PTS.length, j = (i * 23) % n;   // 23: alterna corpo e ali
    const side = j < 20 ? 0 : j < 40 ? 1 : -1;
    if (side < 0) { const [x, y] = BODY_PTS[j - 40]; anchor.set((x - 378) * k, (1285 - y) * k, 0); return anchor.applyMatrix4(body.matrixWorld); }
    const [x, y] = WING_PTS[side][j % 20], u = wings[side], vx = (x - 915) * wk, vy = (500 - y) * wk, d = THREE.MathUtils.clamp(-vx / W, 0, 1);
    const a = u.bend.value * THREE.MathUtils.smoothstep(d, 0, .25) + u.curl.value * d * d, c = Math.cos(a), sn = Math.sin(a);
    return anchor.set(c * vx - sn * vy, sn * vx + c * vy, 0).applyMatrix4(u.mesh.matrixWorld);
  };
  // span = secondi in cui l'effetto attraversa la figura. Comparsa (1): dal petto alle punte delle ali; scomparsa (2): dalle punte al petto
  const local = new THREE.Vector3(), chest = [0, height * .55 / R];
  const burst = (kind, span, strength) => {
    su.uOpacity.value = strength; mode.value = kind; clock.value = 0;
    group.updateWorldMatrix(true, true);
    const at = [], far = [];
    for (let i = 0; i < SPOTS; i++) {
      const p = pick(i * 2 + (i % 2)).clone(); at.push(p); group.worldToLocal(local.copy(p));
      spots.value[i].set(local.x / R, local.y / R, 0); far.push(Math.hypot(local.x / R - chest[0], local.y / R - chest[1]));
    }
    const max = Math.max(...far);
    for (let i = 0; i < SPOTS; i++) spots.value[i].z = (kind === 1 ? far[i] / max : 1 - far[i] / max) * span * .8 + ((i * .618) % 1) * span * .2;
    for (let i = 0; i < PUFFS; i++) {
      const j = i % SPOTS, p = at[j], x = p.x - position[0], life = 3 + rnd() * 2;
      iPos.setXYZ(i, p.x + (rnd() - .5) * height * .07, p.y + (rnd() - .5) * height * .07, p.z + .4);
      iA.setXYZW(i, -Math.max(0, spots.value[j].z + rnd() * .45 - .15) / life, height * (.19 + rnd() * .07), (rnd() - .5) * 1.3, 1 + rnd() * .3); iB.setXY(i, rnd(), 0);
      vel.set([x * (.008 + rnd() * .012), .05 + rnd() * .2, height * (.006 + rnd() * .012), life], i * 4);   // deriva x, salita, crescita, durata: restano sulla sagoma
    }
    iPos.needsUpdate = iA.needsUpdate = iB.needsUpdate = true; smoke.visible = !reduced && !!su.uAtlas.value;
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
    reset() { go('waiting'); hidden = false; show.value = 0; clock.value = -1; group.visible = smoke.visible = false; },
    setHidden(value) { hidden = !!value; },
    update(dt, camera) {
      if (!(dt > 0) || status.errors.length) return;
      if (!reduced) time.value += dt;
      t += dt; if (phase === 'present' || phase === 'vanishing') clock.value += dt;
      if (hidden) { if (phase === 'present' || phase === 'vanishing') go('gone'); group.visible = smoke.visible = false; show.value = 0; return; }
      const dx = camera.position.x - position[0], dz = camera.position.z - position[2], up = Math.atan2(position[1] + height * .5 - camera.position.y, Math.hypot(dx, dz));
      group.rotation.set(Math.min(.9, up * .7), Math.atan2(dx, dz), 0);
      if (smoke.visible) { camera.getWorldDirection(su.uFwd.value); drift(dt); }
      if (phase === 'waiting') {
        if (t < WAIT) return;
        camera.updateMatrixWorld();
        ndc.copy(center.set(position[0], position[1] + height * .55, position[2])).project(camera);
        if (ndc.z < 1 && Math.abs(ndc.x) < .8 && Math.abs(ndc.y) < .9) { go('present'); group.visible = true; burst(1, 1.9, 1.6); }
      } else if (phase === 'present') {
        show.value = THREE.MathUtils.smoothstep(t, 0, IN);
        if (t >= IN + STAY) { go('vanishing'); burst(2, 3.2, 2); }
      } else if (phase === 'vanishing') {
        show.value = 1 - THREE.MathUtils.smoothstep(t, 0, OUT);
        if (!show.value) { go('gone'); group.visible = false; }
      }
    },
  };
}

// LA PIETRA CHE SI SPACCA — le bruciature del combattimento e la frattura finale. Il colore viene da una foto di pietra rotta; in una seconda
// immagine ci sono le fenditure (R), la distanza dal centro misurata camminando lungo le crepe (G) e il fondo delle spaccature larghe (B):
// cosi' la crepa corre lungo i rami invece di comparire ingrandendosi, e la brace sta in fondo, non sopra.
import * as THREE from 'three';
import { getSmokeAtlas } from './hall-smoke-atlas.js';

const tex = (n) => new URL(`../../assets/tex/${n}`, import.meta.url).href;
// punti sulle fenditure (x, y nell'immagine da -.5 a .5, distanza lungo la crepa): li' saltano le schegge e sbuffa la polvere
const PTS = [[-.013,.046,.05],[-.016,-.064,.08],[.056,.031,.1],[.057,-.064,.11],[-.079,-.092,.16],[.016,.108,.17],[.083,-.137,.21],[-.078,.146,.21],[-.185,.004,.23],[.103,.15,.24],[.003,-.19,.25],[.191,.095,.27],[-.152,.094,.29],[.188,-.074,.3],[.152,-.184,.31],[-.212,.064,.32],[.173,-.005,.33],[-.158,-.135,.33],[.098,-.26,.33],[-.059,-.24,.35],[.04,.208,.35],[-.18,-.202,.36],[-.18,.224,.38],[-.013,.255,.4],[.241,-.022,.4],[-.238,.182,.4],[-.233,-.253,.45],[-.212,.286,.47],[-.26,-.188,.47],[.16,.246,.48],[.227,.277,.48],[.053,.303,.49],[-.094,.32,.51],[.263,-.184,.72]];
// la spaccatura grande avanza a tre strappi: [secondi, quanto e' arrivata]
const RUN = [[0, 0], [.16, .28], [.66, .31], [.84, .56], [1.36, .6], [1.6, .88], [2.6, 1]];
const JOLTS = [0, 2, 4];   // segmenti di RUN che sono uno strappo

const clamp = (v) => Math.max(0, Math.min(1, v));
const runAt = (t) => {
  if (t <= 0) return 0;
  for (let i = 1; i < RUN.length; i++) if (t < RUN[i][0]) { const [a, x] = RUN[i - 1], [b, y] = RUN[i]; return x + (y - x) * (1 - (1 - (t - a) / (b - a)) ** 3); }
  return 1;
};

export function createHallRift({ parent, lowQuality = false, reduced = false, onJolt = null }) {
  const loader = new THREE.TextureLoader(), waits = [];
  const load = (n, srgb) => { let done; waits.push(new Promise((r) => { done = r; })); const t = loader.load(tex(n), () => done(), undefined, () => done()); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const color = load('hall_rift.webp', true), data = load('hall_rift_data.webp', false);
  const live = new Set(); let time = 0, big = null, keep = null;

  const material = () => {
    const u = { uData: { value: data }, uReveal: { value: 0 }, uHeat: { value: 0 }, uTime: { value: 0 }, uSeam: { value: .035 } };
    const m = new THREE.MeshStandardMaterial({ map: color, roughness: 1, metalness: 0, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    m.userData.u = u;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', `uniform sampler2D uData; uniform float uReveal, uHeat, uTime, uSeam;
          float riftHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float riftNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(riftHash(i), riftHash(i + vec2(1.0, 0.0)), f.x), mix(riftHash(i + vec2(0.0, 1.0)), riftHash(i + 1.0), f.x), f.y); }
          void main() {`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 rift = texture2D(uData, vMapUv).rgb;
          float front = uReveal * 1.1 - rift.g, gap = rift.r, on = smoothstep(0.0, .02, front);
          float lum = dot(diffuseColor.rgb, vec3(.299, .587, .114));                        // la foto: serve anche a lasciare i sassi davanti alla brace
          diffuseColor.rgb = max(vec3(0.0), (diffuseColor.rgb - .02) * 1.35) * vec3(.82, .74, .68) * (1.0 - .9 * gap);   // pietra del pavimento, fenditure nere
          diffuseColor.a *= on * mix(gap, 1.0, smoothstep(.02, .2, front));                 // prima corre la crepa, poi la pietra attorno si rompe`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float breathe = .7 + .3 * sin(uTime * 1.9 + rift.g * 11.0) * sin(uTime * .83 + vMapUv.x * 9.0);
          float hollow = 1.0 - smoothstep(.006, .07, lum);                                  // solo il buio vero tra un sasso e l'altro
          float n1 = riftNoise(vMapUv * 46.0 + vec2(uTime * .22, -uTime * .13)), n2 = riftNoise(vMapUv * 115.0 - vec2(uTime * .3, uTime * .17));
          float coals = smoothstep(.42, .86, n1 * .65 + n2 * .35);                          // braci a grumi, con il nero in mezzo: si legge il fondo
          float core = smoothstep(.62, 1.0, rift.b) * hollow;                               // mai fino al bordo: le pareti restano buie
          totalEmissiveRadiance += (vec3(.05, .002, .0) + mix(vec3(.3, .012, .001), vec3(.85, .17, .012), coals * coals) * coals) * core * breathe * uHeat;
          totalEmissiveRadiance += vec3(1.0, .055, .004) * uSeam * gap * hollow * breathe * uHeat;   // un filo di rosso nelle crepe (piu' acceso nelle piccole, che senno' si perdono)
          totalEmissiveRadiance += vec3(1.1, .24, .035) * smoothstep(.06, 0.0, front) * on * gap * step(uReveal, .995);   // la punta che avanza`);
    };
    m.customProgramCacheKey = () => 'hall-rift';
    return m;
  };
  const decal = (x, y, z, sx, sy, spin) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material());
    mesh.rotation.set(-Math.PI / 2, 0, spin); mesh.position.set(x, y, z); mesh.scale.set(sx, sy, 1); mesh.renderOrder = 6; mesh.updateMatrix();
    parent.add(mesh); live.add(mesh); return mesh;
  };

  // ---- schegge: saltano dal punto in cui passa la crepa, ricadono, restano a terra
  const nRock = reduced ? 0 : lowQuality ? 20 : PTS.length;
  const rockGeo = new THREE.DodecahedronGeometry(1, 0), rockMat = new THREE.MeshStandardMaterial({ color: 0x6f645a, roughness: 1, flatShading: true, transparent: true });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, Math.max(1, nRock)); rocks.visible = false; rocks.frustumCulled = false; rocks.renderOrder = 6; parent.add(rocks);
  const R = [], M = new THREE.Matrix4(), Qr = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // ---- polvere e fumo: sbuffi volumetrici (lo stesso fumo della sala), dal basso
  const nDust = lowQuality ? 40 : 72;
  const atlas = getSmokeAtlas({ low: lowQuality }), quad = new THREE.PlaneGeometry(1, 1), dustGeo = new THREE.InstancedBufferGeometry();
  dustGeo.index = quad.index; dustGeo.setAttribute('position', quad.attributes.position);
  const iPos = new THREE.InstancedBufferAttribute(new Float32Array(nDust * 3), 3), iA = new THREE.InstancedBufferAttribute(new Float32Array(nDust * 4), 4);
  dustGeo.setAttribute('iPos', iPos); dustGeo.setAttribute('iA', iA); dustGeo.instanceCount = nDust;
  const dustU = { uAtlas: { value: atlas.texture }, uFade: { value: 1 } };
  const dustMat = new THREE.ShaderMaterial({ uniforms: dustU, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 iPos; attribute vec4 iA; varying vec2 vUv; varying vec3 vP;   // iA: eta' 0..1, grandezza, seme, tono
      void main() {
        float a = iA.x, s = iA.y * (.45 + .9 * sqrt(a)), r = iA.z * 6.283 + a * (iA.z - .5) * 1.6, c = cos(r), sn = sin(r);
        vec4 mv = modelViewMatrix * vec4(iPos, 1.0); mv.xy += mat2(c, sn, -sn, c) * position.xy * s;
        gl_Position = projectionMatrix * mv; vUv = uv; vP = vec3(a, iA.z, iA.w);
      }`,
    fragmentShader: `uniform sampler2D uAtlas; uniform float uFade; varying vec2 vUv; varying vec3 vP;
      void main() {
        float id = floor(vP.y * 3.999);
        vec4 t = texture2D(uAtlas, (vec2(mod(id, 2.0), floor(id / 2.0)) + clamp(vUv, .012, .988)) * .5);
        float a = t.a * smoothstep(0.0, .1, vP.x) * pow(1.0 - vP.x, 1.3) * .5 * uFade;
        if (vP.x <= 0.0 || vP.x >= 1.0 || a < .004) discard;
        vec3 col = mix(vec3(.012, .01, .01), vec3(.085, .072, .062), t.r) + vec3(.09, .006, .0) * vP.z * (1.0 - vP.x);
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const dust = new THREE.Mesh(dustGeo, dustMat); dust.visible = false; dust.frustumCulled = false; dust.renderOrder = 7; parent.add(dust);
  const D = Array.from({ length: nDust }, () => ({ a: 1, life: 1, vx: 0, vy: 0, vz: 0 })); let dn = 0;
  const puff = (at, size, life, up, tone) => {
    const i = dn++ % nDust, d = D[i]; d.a = 0; d.life = life; d.vx = (rnd() - .5) * .35; d.vy = up * (.6 + .8 * rnd()); d.vz = (rnd() - .5) * .35;
    iPos.setXYZ(i, at.x, at.y + size * .12, at.z); iA.setXYZW(i, 0, size, rnd(), tone); dust.visible = true;
  };

  const local = (mesh, p, out) => out.set(p[0], -p[1], 0).applyMatrix4(mesh.matrix);
  const stopBits = () => { R.length = 0; rocks.visible = false; dust.visible = false; D.forEach((d, i) => { d.a = 1; iA.setX(i, 1); }); iA.needsUpdate = true; };

  return {
    ready: Promise.all(waits),
    // bruciatura di un colpo schivato: una piccola spaccatura, ognuna girata in modo diverso
    mark(i, x, z) { dustU.uFade.value = 1; const big_ = 1.5 + .35 * ((i * .618) % 1), m = decal(x, .028 + i * .0006, z, i % 2 ? big_ : big_ * .82, i % 2 ? big_ * .7 : big_, i * 2.31 + .4); m.userData.rift = { t: 0 }; m.material.userData.u.uSeam.value = .34; if (!reduced) for (let k = 0; k < 3; k++) puff(local(m, PTS[k * 3], P), .45, 1.4 + rnd(), .25, 0); return m; },
    // la frattura finale: parte dal centro dopo `wait` secondi
    big(x, z, size, wait = .5) {
      stopBits(); rockMat.opacity = dustU.uFade.value = 1;
      big = decal(x, .022, z, size, size * .86, .56);
      big.userData.rift = { t: -wait, next: 0, jolt: 0, smoke: 0 }; return big;
    },
    remove(mesh) { if (!mesh) return; live.delete(mesh); parent.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); if (mesh === big) { big = null; stopBits(); } },
    fade(k) { rockMat.opacity = Math.max(0, rockMat.opacity - k); dustU.uFade.value = Math.max(0, dustU.uFade.value - k); if (rockMat.opacity <= 0) rocks.visible = false; },
    update(dt) {
      time += dt;
      for (const m of live) {
        const s = m.userData.rift, u = m.material.userData.u; s.t += dt; u.uTime.value = time;
        if (m !== big) { u.uReveal.value = 1 - (1 - clamp(s.t / .75)) ** 3; u.uHeat.value = clamp(s.t / .4) * (.55 + .45 * Math.exp(-s.t * .9)); continue; }
        const r = runAt(s.t); u.uReveal.value = r; u.uHeat.value = clamp(s.t / 1.8) * (1 + .5 * Math.exp(-((s.t - 2.3) ** 2) * 3));
        m.material.opacity = 1;
        while (s.jolt < JOLTS.length && s.t >= RUN[JOLTS[s.jolt]][0]) { onJolt?.(s.jolt); s.jolt++; }
        while (s.next < PTS.length && s.t > 0 && r * 1.1 >= PTS[s.next][2]) {
          const k = s.next++, p = local(m, PTS[k], P);
          if (!reduced) puff(p, .55 + .6 * rnd(), 1.6 + 1.4 * rnd(), .35, .35);
          if (k < nRock) {
            const away = Math.atan2(p.z - m.position.z, p.x - m.position.x) + (rnd() - .5), v = .2 + .8 * rnd(), size = .018 + .075 * rnd() * rnd();
            R.push({ x: p.x, y: .03, z: p.z, vx: Math.cos(away) * v, vy: 1.1 + 2.3 * rnd() * (1 - PTS[k][2]), vz: Math.sin(away) * v, size, rx: rnd() * 6, ry: rnd() * 6, spin: (rnd() - .5) * 14, bounced: false });
            rocks.visible = true;
          }
        }
        s.smoke -= dt;
        if (!reduced && s.t > 2.4 && s.smoke <= 0 && dustU.uFade.value > .5) { s.smoke = .3; puff(local(m, PTS[Math.floor(rnd() * 12)], P), .5 + .4 * rnd(), 2.6 + rnd(), .28, 1); }   // fili di fumo dal fondo
      }
      R.forEach((b, i) => {
        if (b.vy !== 0 || b.y > b.size * .6) {
          b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.rx += b.spin * dt; b.ry += b.spin * .6 * dt;
          if (b.y < b.size * .6) { b.y = b.size * .6; if (!b.bounced) { b.bounced = true; b.vy *= -.28; b.vx *= .45; b.vz *= .45; b.spin *= .4; } else { b.vy = 0; b.spin = 0; } }
        }
        M.compose(S.set(b.x, b.y, b.z), Qr.setFromEuler(E.set(b.rx, b.ry, 0)), P.set(b.size * 1.3, b.size * .7, b.size)); rocks.setMatrixAt(i, M);
      });
      rocks.count = R.length; if (R.length) rocks.instanceMatrix.needsUpdate = true;
      if (dust.visible) {
        let alive = 0;
        D.forEach((d, i) => {
          if (d.a >= 1) return; d.a = Math.min(1, d.a + dt / d.life); if (d.a < 1) alive++;
          iA.setX(i, d.a); iPos.setXYZ(i, iPos.getX(i) + d.vx * dt, iPos.getY(i) + d.vy * dt * (1 - d.a * .6), iPos.getZ(i) + d.vz * dt);
        });
        iPos.needsUpdate = iA.needsUpdate = true; if (!alive) dust.visible = false;
      }
    },
    // shader e immagini pronti prima che serva: nessun inciampo al primo colpo
    async warm(renderer, camera, scene) {
      await Promise.all(waits); atlas.bake(renderer);
      for (const t of [color, data]) renderer.initTexture?.(t);
      // il campione resta (nascosto): se si buttasse via il materiale, lo shader appena preparato sparirebbe con lui
      if (!keep) { keep = decal(0, 0, -3, 1, 1, 0); live.delete(keep); }
      const was = [rocks.visible, dust.visible, rocks.count]; keep.visible = rocks.visible = dust.visible = true; rocks.count = 1; rocks.setMatrixAt(0, M.identity());
      try { renderer.compile(scene, camera); } finally { keep.visible = false; [rocks.visible, dust.visible, rocks.count] = was; }
    },
    dispose() { for (const m of [...live]) this.remove(m); if (keep) this.remove(keep); keep = null; parent.remove(rocks, dust); rockGeo.dispose(); rockMat.dispose(); rocks.dispose(); dustGeo.dispose(); quad.dispose(); dustMat.dispose(); color.dispose(); data.dispose(); },
  };
}

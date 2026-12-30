// LA NUBE DELLA SALA (per ora solo Alice; ?nube=1 altrove, ?nube=0 per la folla di prima).
// Un'unica massa di fumo nero volumetrico con dentro gli occhi delle creature, al posto delle figure separate. La regia resta quella del portale: le creature
// esistono ancora (percorsi, chi attacca, chi si sporge, risucchio), qui diventano i lobi della nube e i loro occhi restano dentro.
// La nube riempie mezzo schermo: si calcola a risoluzione ridotta in un bersaglio suo e si stende sopra la scena con un quad.
import * as THREE from 'three';
import { noise3D } from './smoke-volume.js';
import { loadSmokeLookTextures } from './smoke-look.js';

const N = 11, f = (v) => v.toFixed(3);
const VERT = `varying vec3 vP; uniform vec3 uMin, uMax;
  void main() { vP = mix(uMin, uMax, position + .5); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`;
const FRAG = `precision highp sampler3D;
  uniform sampler3D uN; uniform vec3 uMin, uMax, uPortal; uniform float uTime, uGlow, uMother, uPull; uniform vec3 uMouth, uFrom;
  uniform vec4 uB[${N}], uS[${N}]; varying vec3 vP;
  float smin(float a, float b, float k) { float h = clamp(.5 + .5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
  float ell(vec3 p, vec3 R) { return (length(p / R) - 1.0) * min(R.x, min(R.y, R.z)); }
  float cap(vec3 p, vec3 a, vec3 b, float ra, float rb) { vec3 ab = b - a; float h = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0); return length(p - a - ab * h) - mix(ra, rb, h); }
  // distanza dalla massa (senza rumore); hot = quanto si e' vicini a chi sta per colpire
  float shape(vec3 p, out float hot) {
    float d = 9.0; hot = 0.0;
    for (int i = 0; i < ${N}; i++) {
      vec4 b = uB[i]; if (b.w < .01) continue;
      vec4 s = uS[i]; vec3 q = p - b.xyz; float k = (.35 + .65 * b.w) * (1.0 - .6 * smoothstep(.3, 1.0, s.w));
      if (s.w > .001) {   // strappata: una scia che si tende fino alla bocca e si assottiglia
        vec3 tip = mix(b.xyz, uMouth, smoothstep(0.0, .45, s.w));
        d = smin(d, cap(p, b.xyz + vec3(0.0, .8 * s.y, 0.0), tip, .85 * k + .1, .3), .8);
      }
      if (dot(q.xz, q.xz) > 7.0) continue;
      float e = ell(q - vec3(0.0, .35 * s.y, 0.0), vec3(1.05 * s.x, 1.55 * s.y, .9) * k);
      e = smin(e, ell(q - vec3(.25 * sin(uTime * .23 + float(i) * 2.1), 2.0 * s.y, -.1), vec3(.65, .9, .6) * k), .7);     // la colonna che si alza e ondeggia
      d = smin(d, e, .75);
      if (s.z > .01) hot = max(hot, s.z * clamp(1.0 - length(q * vec3(1.0, .7, 1.0)) / 2.0, 0.0, 1.0));
    }
    if (uMother > .01) d = smin(d, ell(p - uPortal - vec3(0.0, 1.2, 1.6), vec3(4.2, 4.4, 1.5) * uMother), 1.2);   // la massa madre che sovrasta
    return d;
  }
  // vortice: il disegno del fumo ruota attorno all'asse verso la bocca (le sagome no, altrimenti diventano anelli)
  vec3 swirl(vec3 p) {
    if (uPull < .001) return p;
    vec3 ax = normalize(uMouth - uFrom), r = p - uMouth; float along = dot(r, ax); vec3 perp = r - ax * along; float dm = length(r);
    float ang = uPull * (2.6 / (1.0 + dm * .2)) + uTime * 1.6 * uPull / (1.0 + dm * .15), c = cos(ang), sn = sin(ang);
    return uMouth + ax * along + perp * c + cross(ax, perp) * sn;
  }
  vec3 warp(vec3 p, out vec3 n1) {
    float t = uTime;
    n1 = texture(uN, p * vec3(.11, .09, .11) + vec3(t * .006, -t * .016, t * .009)).rgb - .5;
    return p + n1 * (1.5 - .7 * uPull);
  }
  void main() {
    vec3 ro = cameraPosition, rd = normalize(vP - ro), inv = 1.0 / rd, a0 = (uMin - ro) * inv, a1 = (uMax - ro) * inv;
    vec3 lo = min(a0, a1), hi = max(a0, a1);
    float t0 = max(0.0, max(lo.x, max(lo.y, lo.z))), t1 = min(hi.x, min(hi.y, hi.z));
    if (uPull > .001) t1 = min(t1, length(uMouth - ro) + .7);                  // oltre la bocca non si vede: il fumo ci entra
    if (t1 <= t0) discard;
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    vec3 C = vec3(0.0), toP, n1; float T = 1.0, t = t0 + .16 * j, hot;
    for (int i = 0; i < STEPS + 24; i++) {
      if ((i >= STEPS && uPull < .001) || t > t1 || T < .03) break;
      vec3 p = ro + rd * t, w = warp(p, n1); float d = shape(w, hot);
      if (d > .55) { t += max(.3, (d - .4) * .85); continue; }
      vec3 flow = uPull > .001 ? normalize(uMouth - p) * uTime * 1.1 * uPull : vec3(0.0);          // il rumore corre verso la bocca: filamenti che entrano
      vec3 ws = swirl(w);
      vec3 n2 = texture(uN, (ws - flow) * .46 + n1 * .7 + vec3(-uTime * .022, -uTime * .048, uTime * .016)).rgb - .5;
      vec3 w2 = ws + n2 * .7;
      float n = texture(uN, (w2 - flow * 1.3) * .74 + vec3(uTime * .035, -uTime * .1, uTime * .028)).a;
      float dens = smoothstep(.22, -.22, d + (n - .5) * (1.5 + 1.7 * uPull) + n2.x * (.5 + .9 * uPull));
      float ridge = 1.0 - abs(2.0 * n - 1.0); ridge *= ridge; ridge *= ridge;
      dens += ridge * ridge * smoothstep(.55, .08, d) * smoothstep(-.15, .1, d) * .5;      // filamenti che si staccano
      dens *= mix(1.0, 2.0, smoothstep(.0, -.35, d)) * mix(.35, 1.35, smoothstep(.3, .72, n));
      dens *= smoothstep(.7, 2.4, t) * smoothstep(.0, .45, p.y);
      if (uPull > .001) {
        vec3 r = p - uMouth; float dm = length(r);
        float arm = .5 + .5 * sin(atan(r.y, r.x) * 3.0 + dm * .65 - uTime * 6.0 + n2.x * 4.0);   // bracci a spirale
        dens *= mix(1.0, .45 + 1.25 * arm * arm, uPull * smoothstep(12.0, 3.0, dm)) * smoothstep(.35, 1.6, dm);
      }                             // mai un muro addosso alla camera
      float stp = .17 + .006 * t - .06 * uPull;
      if (dens > .006) {
        float a = 1.0 - exp(-dens * stp * 8.0);
        toP = uPortal - p; float dist = length(toP); toP /= dist;
        float nb = clamp(.45 - d * 1.6 + (n - .46) * 2.6 + n2.y * 1.8, 0.0, 1.0);                          // ombra propria: scura dentro, chiara ai margini (senza ripassare sulle forme)
        float fwd = max(0.0, dot(rd, toP)), thin = 1.0 - clamp(dens * .8, 0.0, 1.0);
        vec3 col = vec3(.0016, .0018, .0028)
          + vec3(.085, .072, .13) * uGlow * (1.0 - nb) * (.04 + 1.6 * thin * thin * thin) * (.35 + 1.3 * fwd * fwd) * exp(-dist / 13.0)   // controluce del portale
          + vec3(.04, .046, .062) * smoothstep(.05, .5, n2.y + (p.y - 2.6) * .07) * (.12 + 1.2 * thin * thin)                            // luce fredda dall'alto
          + vec3(.1, .05, .19) * uPull * exp(-length(p - uMouth) * .55)                     // il bagliore dentro la gola
          + vec3(.55, .07, .02) * hot * hot * smoothstep(.45, .75, n + n2.z * .3) * 1.4;                                      // brace dove sta per colpire
        C += T * a * col; T *= 1.0 - a;
      }
      t += stp;
    }
    gl_FragColor = vec4(C, 1.0 - T);
  }`;

const COMP_VERT = 'uniform float uZ; varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, uZ, 1.0); }';
const COMP_FRAG = `uniform sampler2D uTex; varying vec2 vUv;
  void main() {
    vec4 c = texture2D(uTex, vUv); if (c.a < .004) discard;
    gl_FragColor = vec4(c.rgb / c.a, c.a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// capillari: la rete di vene del mostro del tunnel, appena accennata dentro ogni fantasma (specchiata, col suo ramo e il suo battito)
const VEIN_VERT = `attribute vec4 iPos; attribute vec4 iS; varying vec2 vUv; varying float vA, vSeed;
  void main() {
    vec4 mv = viewMatrix * vec4(iPos.xyz, 1.0); mv.xy += position.xy * iS.xy;
    gl_Position = projectionMatrix * mv; vUv = vec2(iS.z > 0.0 ? uv.x : 1.0 - uv.x, uv.y); vSeed = iS.w;
    vA = iPos.w * smoothstep(.8, 2.5, -mv.z);
  }`;
const VEIN_FRAG = `uniform sampler2D uVein; uniform float uTime; varying vec2 vUv; varying float vA, vSeed;
  void main() {
    vec3 v = texture2D(uVein, vUv).rgb; float dm = v.r * .1333, s = v.g, fk = floor(v.b * 7.0 + .5);
    float pw = max(length(fwidth(vUv * vec2(1.6, 2.1))), 1e-4), hw = max(.0032 * (1.0 - .5 * s), pw * .25);
    float line = (1.0 - smoothstep(hw - pw * .4, hw + pw * .45, dm)) * min(1.0, .003 / hw + .2);     // da lontano resta un'ombra, non una riga accesa
    float some = step(.5, fract(vSeed * 7.3 + fk * .381));                                            // non tutti i rami: ogni fantasma i suoi
    float beat = pow(.5 + .5 * sin(uTime * (1.1 + .5 * fract(vSeed * 3.7)) - s * 4.0 + vSeed * 20.0), 3.0);
    vec2 e = (vUv - .5) * vec2(2.2, 2.0); float soft = 1.0 - smoothstep(.45, 1.0, length(e));
    float a = line * some * soft * vA * (.07 + .33 * beat);
    if (a < .004) discard;
    gl_FragColor = vec4(mix(vec3(.13, .006, .01), vec3(.4, .035, .022), beat), a);
    #include <colorspace_fragment>
  }`;

export function installHallCloud(A, { group, low = false } = {}) {
  if (!A?.debug || A.cloud) return A;
  const C = A.debug.C.filter((c) => c.tier > 0).slice(0, N);
  const B = Array.from({ length: N }, () => new THREE.Vector4()), S = Array.from({ length: N }, () => new THREE.Vector4());
  const noise = noise3D();
  const uniforms = { uN: { value: noise }, uMin: { value: new THREE.Vector3() }, uMax: { value: new THREE.Vector3(1, 1, 1) }, uPortal: { value: new THREE.Vector3(0, 2.65, -87.5) },
    uTime: { value: 0 }, uGlow: { value: 0 }, uMother: { value: 0 }, uPull: { value: 0 }, uMouth: { value: new THREE.Vector3() }, uFrom: { value: new THREE.Vector3() }, uB: { value: B }, uS: { value: S } };
  const volMat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, depthTest: false, blending: THREE.NoBlending, defines: { STEPS: low ? 30 : 44 } });
  const vol = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), volMat); vol.frustumCulled = false;
  const volScene = new THREE.Scene(); volScene.add(vol);
  const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false });
  const SCALE = low ? .3 : .4, size = new THREE.Vector2(), clear = new THREE.Color();
  const compU = { uTex: { value: rt.texture }, uZ: { value: .99 } };
  const comp = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: compU, vertexShader: COMP_VERT, fragmentShader: COMP_FRAG, transparent: true, depthWrite: false, depthTest: true }));
  comp.name = 'nube-della-sala'; comp.frustumCulled = false; comp.renderOrder = 2.5; comp.visible = false; group.add(comp);
  const centre = new THREE.Vector3();
  const draw = (renderer, camera) => {
    renderer.getDrawingBufferSize(size);
    const w = Math.max(2, Math.round(size.x * SCALE)), h = Math.max(2, Math.round(size.y * SCALE));
    if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
    const prev = renderer.getRenderTarget(), alpha = renderer.getClearAlpha(), auto = renderer.autoClear; renderer.getClearColor(clear);
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.autoClear = true; renderer.render(volScene, camera);
    renderer.setRenderTarget(prev); renderer.setClearColor(clear, alpha); renderer.autoClear = auto;
  };
  comp.onBeforeRender = (renderer, scene, camera) => draw(renderer, camera);

  const plane = new THREE.PlaneGeometry(1, 1), vg = new THREE.InstancedBufferGeometry(); vg.index = plane.index; vg.setAttribute('position', plane.attributes.position); vg.setAttribute('uv', plane.attributes.uv);
  const vPos = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), vS = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
  vPos.setUsage(THREE.DynamicDrawUsage); vS.setUsage(THREE.DynamicDrawUsage); vg.setAttribute('iPos', vPos); vg.setAttribute('iS', vS); vg.instanceCount = C.length;
  const veinU = { uVein: { value: null }, uTime: uniforms.uTime };
  const veins = new THREE.Mesh(vg, new THREE.ShaderMaterial({ uniforms: veinU, vertexShader: VEIN_VERT, fragmentShader: VEIN_FRAG, transparent: true, depthWrite: false, depthTest: true }));
  veins.name = 'capillari-della-nube'; veins.frustumCulled = false; veins.renderOrder = 6.4; veins.visible = false; group.add(veins);

  // le figure di prima non si disegnano piu': restano i loro occhi (gli stessi di prima, non uno di piu'), il portale, la nebbia e gli attacchi
  const hide = () => { for (const m of [A.debug.meshes.smoke, A.debug.meshes.spriteFace, ...(A.debug.vfx?.meshes || [])]) m.material.visible = false; };
  const off = () => { comp.visible = veins.visible = false; };
  const update = () => {
    hide();
    const combat = group.getObjectByName('combattimento'); if (combat) combat.renderOrder = 10;   // i colpi passano davanti alla nube
    if (!A.live || !A.started || A.done) return off();
    const tc = A.t + A.held, sucking = A.suckEnd > 0; let pulled = 0, n = 0;
    let sum = 0, x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    C.forEach((c, i) => {
      const k = sucking && c.suck ? Math.max(0, Math.min(1, (tc - c.suck.t0) / c.suck.T)) : 0; if (sucking && c.suck) { pulled += k; n++; }
      const v = c.dead ? 0 : Math.min(1, c.vis || 0) * (1 - (c.spread || 0)) * (1 - Math.max(0, (k - .85) / .15)), sx = c.sx || 1, sy = c.sy || 1;
      B[i].set(c.pos[0], c.pos[1], c.pos[2], v); S[i].set(sx, sy, Math.min(1, (c.lean || 0) / 1.6), k); sum += v;
      if (v < .01) return;
      x0 = Math.min(x0, c.pos[0] - 2.0); x1 = Math.max(x1, c.pos[0] + 2.0); y0 = Math.min(y0, c.pos[1] - 1.9); y1 = Math.max(y1, c.pos[1] + 4.4); z0 = Math.min(z0, c.pos[2] - 1.4); z1 = Math.max(z1, c.pos[2] + 1.4);
    });
    const progress = n ? pulled / n : (sucking ? 1 : 0);
    const mother = Math.min(1, sum / 3.5) * (1 - Math.max(0, Math.min(1, (progress - .2) / .7))); uniforms.uMother.value = mother;
    if (sum < .05 && mother < .02) return off();
    const M = A.debug.uniforms.uMouthW?.value, pull = sucking && M ? Math.min(1, (tc - A.pullFrom) / 1.2) : 0; uniforms.uPull.value = Math.max(0, pull);
    const P = uniforms.uPortal.value, hole = group.getObjectByName('portale-della-sala'); if (hole) P.copy(hole.position);
    x0 = Math.min(x0, P.x - 4.8); x1 = Math.max(x1, P.x + 4.8); y0 = Math.min(y0, P.y - 2.8); y1 = Math.max(y1, P.y + 6.0); z0 = Math.min(z0, P.z + .1); z1 = Math.max(z1, P.z + 3.4);
    let lx = 5.6, ly = 10.5, lz = P.z + .1;
    if (uniforms.uPull.value > 0) {
      uniforms.uMouth.value.copy(M); uniforms.uFrom.value.set((x0 + x1) / 2, Math.min(2.5, (y0 + y1) / 2), (z0 + z1) / 2);
      x0 = Math.min(x0, M.x - 2); x1 = Math.max(x1, M.x + 2); y0 = Math.min(y0, M.y - 2); y1 = Math.max(y1, M.y + 2); z0 = Math.min(z0, M.z - 2); z1 = Math.max(z1, M.z + 2); lx = 14; ly = 32; lz = z0;
    }
    uniforms.uMin.value.set(Math.max(-lx, x0), Math.max(0, y0), Math.max(lz, z0)); uniforms.uMax.value.set(Math.min(lx, x1), Math.min(ly, y1), z1);
    uniforms.uTime.value = A.debug.uniforms.uTime.value; uniforms.uGlow.value = .25 + .75 * (A.debug.portalU.uOpen.value || 0);
    comp.visible = true;
    C.forEach((c, i) => {
      const sx = c.sx || 1, sy = c.sy || 1, a = B[i].w * Math.min(1, c.eye ?? 1) * (1 - Math.min(1, S[i].w * 2));
      vPos.setXYZW(i, c.pos[0], c.pos[1] + .35 * sy, c.pos[2] + .2, Math.max(0, a - .2) * 1.25);
      vS.setXYZW(i, 1.7 * sx, 2.4 * sy, i % 2 ? 1 : -1, (i * .618) % 1);
    });
    vPos.needsUpdate = vS.needsUpdate = true; veins.visible = !!veinU.uVein.value;
  };
  // la profondita' del quad e' quella della faccia vicina della nube: colonne davanti la coprono, il pavimento non la taglia a meta'
  const place = (camera) => {
    if (!camera || !comp.visible) return;
    const near = Math.max(1.5, camera.position.z - uniforms.uMax.value.z);
    centre.set(0, 0, -near).applyMatrix4(camera.projectionMatrix); compU.uZ.value = Math.min(.9999, centre.z);
  };

  // gli stessi occhi di prima (uno per creatura), solo piu' grandi e accesi: dentro la nube si devono leggere
  const em = A.debug.meshes.eyes2.material;
  if (em.vertexShader.includes('W = sep * 8.4') && em.vertexShader.includes('vDis = E.y;')) {
    em.vertexShader = em.vertexShader.replace('W = sep * 8.4', 'W = sep * 8.4 * 1.65').replace('vDis = E.y;', 'vDis = E.y; vAlpha = min(1.0, E.x * .93) * vis * (1.0 - smoothstep(.22, .72, loose)) * smoothstep(.5, 1.4, depth) * 1.9; vEm0 = mix(vEm0, vec3(.8, .05, .02), .75); vEm1 = mix(vEm1, vec3(1.0, .3, .08), .75); vRage = max(vRage, .55);');
    em.needsUpdate = true;
  }

  const run = A.update, prepare = A.prepare, release = A.release;
  A.update = (dt, camera) => { run(dt, camera); update(); place(camera); };
  const absorb = A.absorb;
  A.absorb = (o) => { A.pullFrom = A.t + A.held; return absorb(o); };
  A.release = () => { release(); off(); };
  A.prepare = async (renderer, camera) => {
    await prepare(renderer, camera); hide();
    try { const t = await loadSmokeLookTextures(); if (t) { veinU.uVein.value = t.veins; renderer.initTexture?.(t.veins); } } catch (e) { console.warn('Hall cloud veins unavailable', e?.message || e); }
    try { renderer.initTexture?.(noise); draw(renderer, camera); await renderer.compileAsync?.(comp, camera, group.parent || group); } catch (e) { console.warn('Hall cloud warm-up skipped', e?.message || e); }
  };
  A.cloud = { comp, veins, rt, uniforms, scale: SCALE };
  return A;
}

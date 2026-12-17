// Adapter dei parametri del laboratorio per il mostro di fumo (createFlowDrain). Non modifica i moduli originali: come fanno upgradeTunnel*,
// aggiunge delle patch alle stringhe degli shader DELL'ISTANZA che gli viene passata (le altre istanze, e il gioco, non cambiano) e pilota delle uniform.
// Con i valori di default ogni patch e' neutra: il mostro resta identico all'originale.
//
//   const tuner = await tuneFlowDrain(drain);        // aspetta che look e occhi siano pronti, poi applica le patch (una volta)
//   tuner.update(dt, params, ctx);                    // ogni frame, dopo drain.update(dt)
//   tuner.report(params)                              // cosa e' stato applicato e cosa no (dichiarato, mai finto)
//   tuner.dispose()
//
// 'params' e' l'oggetto piatto di creature-config.js ({ 'smoke.density': 1, ... }).
import * as THREE from 'three';
import { FLOW_SMOKE_SCHEMA, HALL_CROWD_SCHEMA, SMOKE_VORTEX_SCHEMA, defaultsOf } from './creature-config.js';

const swap = (src, a, b, all = false) => { if (!src.includes(a)) throw new Error('patch non applicabile: ' + a.slice(0, 56)); return all ? src.split(a).join(b) : src.replace(a, b); };

// ---- colori: i valori di default usano le costanti esatte del gioco, quelli personalizzati vengono derivati dalla tinta scelta ----
const ORIG = { ember0: [.93, .34, .08], ember1: [1, .42, .1], veinDark: [.8, .07, .03], crackGlow: [.8, .06, .02], dense: [.052, .057, .068] };
const DEF = defaultsOf(FLOW_SMOKE_SCHEMA);
const hex3 = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
// colori dei capillari: tono medio, caldo e base scura; il colore secondario (mix>0) sostituisce toni medio e base (la brace che si spegne)
function veinColors(hex, hex2, mix) {
  const vp = emberPair(hex, DEF['fx.veins.color']); if (!(mix > 0)) return vp;
  const c2 = hex3(hex2), L = (a, b) => a.map((v, i) => v + (b[i] - v) * mix);
  return [L(vp[0], c2), vp[1], L(vp[2], c2)];
}
function emberPair(hex, defHex) {   // [tono medio, tono caldo, base scura]
  if (hex === defHex) return [ORIG.ember0, ORIG.ember1, ORIG.veinDark];
  const c0 = hex3(hex), m = Math.max(...c0, 1e-3), c1 = c0.map((v) => v * .15 + (v / m) * .85);
  return [c0, c1, c0.map((v) => v * .62)];
}

// Capillari (venature sottili dentro il corpo): stesse patch per il mostro del tunnel e per la folla. Tutti i nuovi uniform sono neutri ai valori di default.
const VEIN_DECL = 'uniform float uLabVTh, uLabVAct, uLabVSp, uLabVGlow, uLabVDepth, uLabVTail, uLabVPD, uLabVFlick, uLabVSoft, uLabVTaper, uLabVLow, uLabVHigh, uLabVScale, uLabVVar, uLabVWave;';
const VEIN_UNIFORMS = () => ({ uLabVTh: { value: 1 }, uLabVAct: { value: 0 }, uLabVSp: { value: 1 }, uLabVGlow: { value: 1 }, uLabVDepth: { value: 1 }, uLabVTail: { value: 1 }, uLabVPD: { value: .7 }, uLabVFlick: { value: 1 }, uLabVSoft: { value: 1 }, uLabVTaper: { value: 1 }, uLabVLow: { value: 0 }, uLabVHigh: { value: 0 }, uLabVScale: { value: 1 }, uLabVVar: { value: 0 }, uLabVWave: { value: 1 } });
function patchCapillaries(f) {
  f = swap(f, 'max(.0055 * (1.0 - .45 * s), .68 * pw), aa = max(.0023, .3 * pw)', 'max(.0055 * uLabVTh * (1.0 - .45 * s * uLabVTaper), .68 * pw), aa = max(.0023 * uLabVSoft, .3 * pw)');
  f = swap(f, 'smoothstep(.68, .92, .5 + .5 * cos(6.2832 * t / per + fk * .7854 + .6))', 'smoothstep(.68 - uLabVAct, .92 - uLabVAct * .6, .5 + .5 * cos(6.2832 * t / per + fk * .7854 + .6))');
  f = swap(f, 'float r = fract(t * (.1 + .012 * fk) - s * 1.7 + fk * .37);', 'float r = fract(t * uLabVSp * (.1 + .012 * fk) - s * 1.7 * uLabVWave + fk * .37);');
  f = swap(f, 'pow(1.0 - r, 3.0)', 'pow(1.0 - r, 3.0 / uLabVTail)');
  f = swap(f, 'dz = (P.z - zv) / .55;', 'dz = (P.z - zv) / (.55 * uLabVDepth);');
  f = swap(f, 'exp(-dz * dz) * irr * (.3 + .7 * pk)', 'exp(-dz * dz) * mix(1.0, irr, uLabVFlick) * (1.0 - uLabVPD + uLabVPD * pk)');
  f = swap(f, 'float ends = smoothstep(.08, .25, P.y) * (1.0 - smoothstep(1.98, 2.06, P.y));', 'float ends = smoothstep(.08 + uLabVLow, .25 + uLabVLow, P.y) * (1.0 - smoothstep(1.98 + uLabVHigh, 2.06 + uLabVHigh, P.y));');
  f = swap(f, 'vec2 vu = vec2((P.x + .8) / 1.6, P.y / 2.1);', 'vec2 vu = vec2((P.x / uLabVScale + .8) / 1.6, (1.05 + (P.y - 1.05) / uLabVScale) / 2.1);');
  f = swap(f, 'float dm = vt.r * .1333;', 'float dm = vt.r * .1333 * uLabVScale;');
  f = swap(f, 'vcol = min(ember(ci * 1.4) * ci * 1.35, vec3(1.0));', 'vcol = min(ember(ci * 1.4) * ci * 1.35 * uLabVGlow * (1.0 + uLabVVar * .35 * vec3(sin(fk * 1.7), sin(fk * 2.9 + 1.0), sin(fk * 4.1 + 2.0))), vec3(1.0));');
  return f;
}
// Parametri dei capillari -> uniform (U = uniform del materiale del fumo; P = parametri; ids = prefisso: 'fx.veins.' o 'look.veins.')
function setVeinUniforms(U, P, k) {
  U.uLabVTh.value = P[k + 'thickness']; U.uLabVAct.value = (P[k + 'sectors'] - 1) * .5; U.uLabVSp.value = P[k + 'pulse']; U.uLabVGlow.value = P[k + 'glow']; U.uLabVDepth.value = P[k + 'depth'];
  U.uLabVTail.value = P[k + 'tail']; U.uLabVPD.value = P[k + 'pulseDepth']; U.uLabVFlick.value = P[k + 'flicker']; U.uLabVSoft.value = P[k + 'soft']; U.uLabVTaper.value = P[k + 'taper'];
  U.uLabVLow.value = P[k + 'cutLow']; U.uLabVHigh.value = -P[k + 'cutHigh']; U.uLabVScale.value = P[k + 'scale']; U.uLabVVar.value = P[k + 'variety']; U.uLabVWave.value = P[k + 'wave'];
}

const VERT_DECL = `uniform float uLabTS, uLabTV, uLabTA, uLabVort, uLabPuff, uLabQty, uLabDisp, uLabLayers, uLabFloat, uLabFloatR, uLabIrr, uLabVein, uLabStreak, uLabStreakLen, uLabTrail, uLabTrailLife, uLabDetA, uLabDetR, uLabPulseA, uLabPulseR, uLabBreathA, uLabBreathR, uLabTwistA, uLabTwistR, uLabPartR;
      uniform vec3 uLabMass, uLabFlow, uLabParts;
      vec3 turb0(vec3 p, float t);`;
const FRAG_DECL = `uniform float uLabDens, uLabOp, uLabLight, uLabContrast, uLabCav, uLabSwirl, uLabSecMix, uLabVol, uLabDbg;
  ${VEIN_DECL}
  uniform vec3 uLabDense, uLabSecond, uLabV0, uLabV1, uLabVH; uniform vec3 uLabLD[3]; uniform vec3 uLabLC[3];`;
const CRACK_DECL = `uniform vec3 uLabE0, uLabE1, uLabC0, uLabC1, uLabCH; uniform float uLabEyeSize, uLabEyeInt, uLabEyeRate, uLabCrk, uLabEyeOn;`;

function patchSmoke(material) {
  let vs = material.vertexShader, fs = material.fragmentShader;
  // turbolenza: scala spaziale, velocita' e ampiezza (la funzione originale resta com'e', rinominata turb0)
  vs = swap(vs, 'vec3 turb(vec3 p, float t) {', 'vec3 turb(vec3 p, float t) { return turb0(p * uLabTS, t * uLabTV) * uLabTA; }\nvec3 turb0(vec3 p, float t) {');
  vs = swap(vs, '#include <fog_pars_vertex>', '#include <fog_pars_vertex>\n      ' + VERT_DECL);
  vs = swap(vs, 'p += vec3(sin(orb) * .13,', 'p += uLabVort * vec3(sin(orb) * .13,');
  vs = swap(vs, 'uTime * (.11 + .07 * fract(phase * 1.7))', 'uTime * uLabDetR * (.11 + .07 * fract(phase * 1.7))');
  vs = swap(vs, '(.26 * rise * sepa)', '(.26 * uLabDetA * rise * sepa)');
  vs = swap(vs, '3.80000', 'uLabTrailLife', true);
  vs = swap(vs, 'aspect = 3.2 + 3.0 * flow;', 'aspect = (3.2 + 3.0 * flow) * uLabStreakLen;');
  vs = swap(vs, '        // ceneri: il fumo sciolto sale', `        // ---- laboratorio: trasformazioni del corpo (neutre ai valori di default) ----
        if (kind < .5) {
          vec3 c0 = vec3(uLat, 0.0, uHist[0]); vec3 q = p - c0;
          float tw = uLabTwistA * sin(uTime * uLabTwistR + h * 3.0) * (.4 + h);
          float ct = cos(tw), st = sin(tw); q.xz = vec2(ct * q.x - st * q.z, st * q.x + ct * q.z);
          float hd = smoothstep(.62, .9, h), tr = smoothstep(.2, .45, h) * (1.0 - smoothstep(.55, .8, h)), lg = 1.0 - smoothstep(.15, .4, h);
          q.x += hd * uLabParts.x * sin(uTime * uLabPartR + 1.0) + tr * uLabParts.y * sin(uTime * uLabPartR * .73 + 2.1) + lg * uLabParts.z * sin(uTime * uLabPartR * 1.31 + 4.2);
          q.z += hd * uLabParts.x * cos(uTime * uLabPartR * .83) + tr * uLabParts.y * cos(uTime * uLabPartR * .61 + 1.3) + lg * uLabParts.z * cos(uTime * uLabPartR * 1.17 + .5);
          float bs = 1.0 + uLabBreathA * sin(uTime * uLabBreathR * 6.2832) + uLabPulseA * sin(uTime * uLabPulseR * 6.2832);
          q *= uLabMass * bs;
          q.xz += vec2(sin(phase * 7.1 + uTime * .2), cos(phase * 5.3 - uTime * .17)) * uLabDisp * (.25 + .75 * nz) * (.3 + h);
          float lay = fract(phase * .317 + aB.w * .173);
          q.z += (floor(lay * 3.0) - 1.0) * uLabLayers * .22;
          p = c0 + q;
          p += turb0(p * .7, uTime * .6) * uLabIrr * (.5 + .5 * sin(uTime * .9 + phase * .4));
          p.y += uLabFloat * sin(uTime * uLabFloatR + h * 1.7 + phase * .05) * (.3 + h);
          p.xz += uLabFlow.xz * (h * h * 1.2 + .1 * h);
          alpha *= mix(1.0, .45 + 1.1 * lay, uLabLayers);
        }
        if (kind > 1.5) alpha *= uLabStreak; else if (kind > .5) alpha *= uLabTrail;
        // ceneri: il fumo sciolto sale`);
  vs = swap(vs, 'vVn = smoothstep(.9, 1.0, uForm) * (1.0 - smoothstep(.0, .25, uDissolve));', 'vVn = smoothstep(.9, 1.0, uForm) * (1.0 - smoothstep(.0, .25, uDissolve)) * uLabVein;');
  vs = swap(vs, '- vec3(uLat, 0.0, hist(.22));', '- vec3(uLat, 0.0, hist(.22)); vB.xy /= max(uLabMass.xy, vec2(.2));');
  vs = swap(vs, 'vec2 quad = position.xy * vec2(aspect * (1.0 + spread * .85), 1.0 + spread * .4) * scale * 1.12', 'vec2 quad = position.xy * vec2(aspect * (1.0 + spread * .85), 1.0 + spread * .4) * scale * uLabPuff * 1.12');
  vs = swap(vs, 'gl_Position = projectionMatrix * mvPosition;', 'gl_Position = projectionMatrix * mvPosition; if (fract(phase * 8.713 + aB.w * .311 + nz) > uLabQty) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');

  fs = swap(fs, 'varying vec2 vUv; varying float vAlpha, vErode, vSeed, vTint, vEmb, vCore, vTile, vVn; varying vec3 vB;', 'varying vec2 vUv; varying float vAlpha, vErode, vSeed, vTint, vEmb, vCore, vTile, vVn; varying vec3 vB;\n  ' + FRAG_DECL);
  fs = swap(fs, 'vec3 ember(float i) { return mix(vec3(.93, .34, .08), vec3(1.0, .42, .1), smoothstep(.1, .6, i)); }', 'vec3 ember(float i) { return mix(uLabV0, uLabV1, smoothstep(.1, .6, i)); }');
  fs = swap(fs, '.7 * sin(t * .43 + vSeed * 17.0));', '.7 * sin(t * .43 + vSeed * 17.0)) * uLabSwirl;');
  fs = swap(fs, 'float er = smoothstep(vErode - .28, vErode + .22, c * .8 + m * .45), a = m * er;', 'float er = smoothstep(vErode + uLabCav - .28, vErode + uLabCav + .22, c * .8 + m * .45), a = m * er;');
  fs = swap(fs, 'float va = vAlpha * 1.77 *', 'float va = vAlpha * uLabDens * 1.77 *');
  fs = swap(fs, 'vec3 dark = vec3(.052, .057, .068), lightc = mix(vec3(dot(uColor, vec3(.333))), uColor, .45) * (2.094 * vTint);', 'vec3 dark = uLabDense, lightc = mix(vec3(dot(uColor, vec3(.333))), uColor, .45) * (2.094 * uLabLight * vTint);');
  fs = swap(fs, 'L = smoothstep(.26, 1.05, L); L = L * (1.25 - .25 * L);', 'L = smoothstep(.26, 1.05, L); L = L * (1.25 - .25 * L); L = clamp((L - .5) * uLabContrast + .5, 0.0, 1.0);');
  fs = swap(fs, 'vec3 col = mix(dark, lightc, L);', `vec3 col = mix(dark, lightc, L);
    col = mix(col, uLabSecond * (.35 + 1.4 * L) * vTint, uLabSecMix * smoothstep(.35, .75, c) * (1.0 - .5 * vCore));
    { vec3 np = normalize(vB - vec3(0.0, 1.0, 0.0)), acc = vec3(0.0);   // luce volumetrica finta: il lato rivolto alla luce si schiarisce
      for (int i = 0; i < 3; i++) { float lt = .5 + .5 * dot(np, uLabLD[i]); acc += uLabLC[i] * lt * lt; }
      col += acc * uLabVol * (.25 + m) * (.4 + .6 * L); }
    col = mix(col, mix(vec3(1.0, .45, .1), vec3(.1, .5, 1.0), clamp(vB.z * .9 + .5, 0.0, 1.0)), uLabDbg);`);
  fs = swap(fs, 'float aF = min(1.0, a * va);', 'float aF = min(1.0, a * va * uLabOp);');
  fs = patchCapillaries(fs);
  fs = swap(fs, 'vec3 hot = mix(vec3(.8, .07, .03), vec3(1.0, .42, .1), smoothstep(.25, .8, ci * 1.4));', 'vec3 hot = mix(uLabVH, uLabV1, smoothstep(.25, .8, ci * 1.4));');
  return [vs, fs];
}

function patchCracks(material) {
  let fs = material.fragmentShader;
  fs = swap(fs, 'uniform sampler2D uEye, uCrk, uNoise; uniform float uTime, uRage, uDis, uMid; varying vec2 vUv; varying float vAlpha; varying float vTw;', 'uniform sampler2D uEye, uCrk, uNoise; uniform float uTime, uRage, uDis, uMid; varying vec2 vUv; varying float vAlpha; varying float vTw;\n  ' + CRACK_DECL);
  fs = swap(fs, 'vec3 ember(float i) { return mix(vec3(.93, .34, .08), vec3(1.0, .42, .1), smoothstep(.1, .6, i)); }', 'vec3 ember(float i) { return mix(uLabC0, uLabC1, smoothstep(.1, .6, i)); }');
  fs = swap(fs, 'e.rgb = ember(e.r * 1.4) * e.r;', 'e.rgb = mix(uLabE0, uLabE1, smoothstep(.1, .6, e.r * 1.4)) * e.r; e.a *= uLabEyeOn;');
  fs = swap(fs, 'vec4 e = texture2D(uEye, (cO + dv / .836) / vec2(768.0, 460.0));', 'vec4 e = texture2D(uEye, (cO + dv / (.836 * uLabEyeSize)) / vec2(768.0, 460.0));');
  fs = swap(fs, 'e.rgb * e.a * eyeGain * eyeEnv * .8 * uMid * 1.5', 'e.rgb * e.a * eyeGain * eyeEnv * .8 * uMid * 1.5 * uLabEyeInt');
  fs = swap(fs, 't * .95', 't * .95 * uLabEyeRate', true);
  fs = swap(fs, 'vec3 crack = (hot * ci + vec3(.8, .06, .02) * glow * irr * 1.4) * vis;', 'vec3 crack = (hot * ci + uLabCH * glow * irr * 1.4) * vis * uLabCrk;');
  return fs;
}

const f1 = (v = 1) => ({ value: v });
const v3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) });
const col3 = (a) => ({ value: new THREE.Vector3(a[0], a[1], a[2]) });

export async function tuneFlowDrain(drain, { timeout = 8000 } = {}) {
  const t0 = performance.now();
  while ((!drain.smokeLook || !drain.crackEyes) && performance.now() - t0 < timeout) await new Promise((r) => setTimeout(r, 50));
  const cloud = drain.group.getObjectByName('fumo-istanzato'), smokeMat = cloud?.material, crackMesh = drain.crackEyes;
  const cap = { smoke: false, eyes: false, errors: [] };
  const S = {   // uniform dello shader del fumo
    uLabTS: f1(), uLabTV: f1(), uLabTA: f1(), uLabVort: f1(), uLabPuff: f1(), uLabQty: f1(), uLabDisp: f1(), uLabLayers: f1(), uLabFloat: f1(0), uLabFloatR: f1(.5), uLabIrr: f1(0), uLabVein: f1(),
    uLabStreak: f1(), uLabStreakLen: f1(), uLabTrail: f1(), uLabTrailLife: f1(3.8), uLabDetA: f1(), uLabDetR: f1(), uLabPulseA: f1(0), uLabPulseR: f1(1.2), uLabBreathA: f1(0), uLabBreathR: f1(.25),
    uLabTwistA: f1(0), uLabTwistR: f1(.3), uLabPartR: f1(.6), uLabMass: v3(1, 1, 1), uLabFlow: v3(), uLabParts: v3(),
    uLabDens: f1(), uLabOp: f1(), uLabLight: f1(), uLabContrast: f1(), uLabCav: f1(0), uLabSwirl: f1(), uLabSecMix: f1(0), uLabVol: f1(0), uLabDbg: f1(0), ...VEIN_UNIFORMS(),
    uLabDense: col3(ORIG.dense), uLabSecond: col3(hex3(DEF['look.second'])), uLabV0: col3(ORIG.ember0), uLabV1: col3(ORIG.ember1), uLabVH: col3(ORIG.veinDark),
    uLabLD: { value: [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0)] }, uLabLC: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
  };
  const C = { uLabE0: col3(ORIG.ember0), uLabE1: col3(ORIG.ember1), uLabC0: col3(ORIG.ember0), uLabC1: col3(ORIG.ember1), uLabCH: col3(ORIG.crackGlow), uLabEyeSize: f1(), uLabEyeInt: f1(), uLabEyeRate: f1(), uLabCrk: f1(), uLabEyeOn: f1() };
  if (smokeMat && drain.smokeLook) {
    try { const [vs, fs] = patchSmoke(smokeMat); Object.assign(smokeMat.uniforms, S); smokeMat.vertexShader = vs; smokeMat.fragmentShader = fs; smokeMat.needsUpdate = true; cap.smoke = true; }
    catch (e) { cap.errors.push(e.message); }
  } else cap.errors.push('look del fumo non disponibile (texture non caricate): controlli del fumo disattivati');
  const clock = { t: 0, eyeFloor: 0 }, orig = crackMesh?.onBeforeRender;
  if (crackMesh) {
    try {
      crackMesh.material.fragmentShader = patchCracks(crackMesh.material); Object.assign(crackMesh.material.uniforms, C); crackMesh.material.needsUpdate = true;
      crackMesh.onBeforeRender = function () {   // il tempo degli occhi segue quello del laboratorio (pausa e velocita'); 'sempre aperti' alza il minimo dell'opacita'
        orig.apply(this, arguments);
        const u = crackMesh.material.uniforms; u.uTime.value = clock.t;
        if (clock.eyeFloor > 0 && drain.state === 'formed') u.uOp.value = Math.max(u.uOp.value, clock.eyeFloor * (1 - Math.min(1, drain.dissolved * 3)));
      };
      cap.eyes = true;
    } catch (e) { cap.errors.push(e.message); }
  } else cap.errors.push('occhi non disponibili: controlli degli occhi disattivati');
  drain.tune = drain.tune || { emit: 1 };   // frequenza di emissione delle scie (letta dal motore, 1 = originale)

  const U = smokeMat?.uniforms, flat = drain.debug?.uniforms, tmpC = new THREE.Color();
  const col = (target, hex) => { const [r, g, b] = hex3(hex); target.value.set(r, g, b); };
  let manual = false, st = { disint: 0, agg: 0 };
  const sync = (P, ctx) => {
    const t = clock.t, T = (id) => P[id];
    if (cap.smoke) {
      const aggr = T('anim.aggr.on') ? T('anim.aggr.amp') : 0;
      S.uLabTS.value = T('smoke.turbScale'); S.uLabTV.value = T('smoke.speed') * (1 + .8 * aggr); S.uLabTA.value = T('smoke.turbulence') * (1 + .9 * aggr);
      S.uLabVort.value = S.uLabSwirl.value = T('smoke.vortex'); S.uLabPuff.value = T('smoke.puffSize'); S.uLabQty.value = T('smoke.count') / 100;
      S.uLabDisp.value = T('smoke.dispersion'); S.uLabLayers.value = T('smoke.layers');
      const w = T('smoke.mass'); S.uLabMass.value.set(w * T('smoke.expansion'), w, w * T('smoke.depth'));
      const a = T('smoke.flowAngle') * Math.PI / 180, F = T('smoke.flowForce'); S.uLabFlow.value.set(Math.cos(a) * F, 0, Math.sin(a) * F);
      S.uLabDens.value = T('smoke.density'); S.uLabOp.value = T('smoke.opacity');
      const fl = T('anim.float.on'); S.uLabFloat.value = fl ? T('anim.float.amp') : 0; S.uLabFloatR.value = T('anim.float.rate');
      S.uLabIrr.value = T('anim.irregular.on') ? T('anim.irregular.amp') : 0;
      S.uLabPulseA.value = T('anim.pulse.on') ? T('anim.pulse.amp') : 0; S.uLabPulseR.value = T('anim.pulse.rate');
      S.uLabBreathA.value = T('anim.breath.on') ? T('anim.breath.amp') : 0; S.uLabBreathR.value = T('anim.breath.rate');
      S.uLabTwistA.value = T('anim.twist.on') ? T('anim.twist.amp') : 0; S.uLabTwistR.value = T('anim.twist.rate');
      S.uLabDetA.value = T('anim.detach.on') ? T('anim.detach.amount') : 0; S.uLabDetR.value = T('anim.detach.rate');
      const pp = T('anim.parts.on'); S.uLabParts.value.set(pp ? T('anim.parts.head') : 0, pp ? T('anim.parts.torso') : 0, pp ? T('anim.parts.legs') : 0); S.uLabPartR.value = T('anim.parts.rate');
      S.uLabVein.value = T('fx.veins.on') ? T('fx.veins.intensity') : 0; setVeinUniforms(S, Object.fromEntries(Object.keys(DEF).filter((i) => i.startsWith('fx.veins.')).map((i) => [i, T(i)])), 'fx.veins.');
      S.uLabStreak.value = T('fx.streaks.on') ? T('fx.streaks.amount') : 0; S.uLabStreakLen.value = T('fx.streaks.length');
      S.uLabTrail.value = T('fx.trails.on') ? T('fx.trails.amount') : 0; S.uLabTrailLife.value = Math.min(3.8 * T('fx.trails.life'), ((cloud.geometry.instanceCount > 144 ? 32 : 16) / (6 * Math.max(.01, T('smoke.emission')))) * .95);   // le masse non devono essere riusate prima di finire
      S.uLabCav.value = T('fx.cavities.on') ? T('fx.cavities.amount') * .45 : 0;
      S.uLabLight.value = T('look.light'); S.uLabContrast.value = T('look.contrast'); S.uLabSecMix.value = T('look.secondMix');
      S.uLabVol.value = T('fx.volumetric.on') ? T('fx.volumetric.intensity') : 0; S.uLabDbg.value = ctx?.depthTint ? 1 : 0;
      col(S.uLabSecond, T('look.second'));
      if (T('look.dense') === DEF['look.dense']) S.uLabDense.value.set(...ORIG.dense); else { tmpC.set(T('look.dense')); S.uLabDense.value.set(tmpC.r, tmpC.g, tmpC.b); }   // (Color.set converte da sRGB a lineare)
      const vp = veinColors(T('fx.veins.color'), T('fx.veins.color2'), T('fx.veins.color2mix')); S.uLabV0.value.set(...vp[0]); S.uLabV1.value.set(...vp[1]); S.uLabVH.value.set(...vp[2]);
      tmpC.set(T('look.main')); U.uColor.value.copy(tmpC).multiplyScalar(.8);   // come l'originale: 0x7d8e96 x .8
      const L = ctx?.lights;
      for (let i = 0; i < 3; i++) { const l = L?.[i]; if (l) { S.uLabLD.value[i].copy(l.dir); S.uLabLC.value[i].set(l.color.x, l.color.y, l.color.z); } else S.uLabLC.value[i].set(0, 0, 0); }
    }
    if (cap.eyes) {
      const ep = emberPair(T('look.eyes.color'), DEF['look.eyes.color']), vp = emberPair(T('fx.veins.color'), DEF['fx.veins.color']);
      // le crepe seguono il colore delle venature; con fx.cracks.mix > 0 tendono al loro colore (stesso schema degli occhi nella folla)
      const km = T('fx.cracks.mix') || 0, kp = km > 0 ? emberPair(T('fx.cracks.color'), DEF['fx.cracks.color']) : vp, L = (a, b) => a.map((v, i) => v + (b[i] - v) * km);
      const kH = (T('fx.veins.color') === DEF['fx.veins.color']) ? ORIG.crackGlow : vp[2], kk = km > 0 ? L(kH, (T('fx.cracks.color') === DEF['fx.cracks.color']) ? ORIG.crackGlow : kp[2]) : kH;
      C.uLabE0.value.set(...ep[0]); C.uLabE1.value.set(...ep[1]); C.uLabC0.value.set(...(km > 0 ? L(vp[0], kp[0]) : vp[0])); C.uLabC1.value.set(...(km > 0 ? L(vp[1], kp[1]) : vp[1]));
      C.uLabCH.value.set(...kk);
      C.uLabEyeSize.value = T('look.eyes.size'); C.uLabEyeInt.value = T('look.eyes.intensity'); C.uLabEyeRate.value = T('look.eyes.rate');
      C.uLabCrk.value = T('fx.cracks.on') ? T('fx.cracks.intensity') : 0; C.uLabEyeOn.value = T('look.eyes.on') ? 1 : 0;
      clock.eyeFloor = T('look.eyes.on') && T('look.eyes.always') ? .56 : 0;
      crackMesh.userData.forceRage = T('look.eyes.on') && T('look.rage.manual') ? T('look.rage.value') : undefined;
    }
    drain.tune.emit = T('smoke.emission');
  };
  const API = {
    capabilities: cap, uniforms: S, eyeUniforms: C,
    apply(P, ctx) { sync(P, ctx); },
    // dopo drain.update(dt): comportamenti che pilotano i valori che il motore ha appena scritto
    update(dt, P, ctx) {
      clock.t += dt; sync(P, ctx);
      let dis = P['smoke.fade'];
      if (P['anim.dissolve.on']) dis = Math.max(dis, P['anim.dissolve.amount'] * (.5 - .5 * Math.cos(clock.t * 6.2832 / P['anim.dissolve.period'])));
      if (drain.state === 'formed' && (dis > 0 || manual)) { drain.dissolved = dis; manual = dis > 0; }
      if (!cap.smoke || !flat) return;
      flat.uDissolve.value = Math.max(flat.uDissolve.value, drain.dissolved);
      let loose = flat.uLoose.value, speed = flat.uSpeed.value;
      if (P['anim.disint.on']) loose = Math.max(loose, P['anim.disint.amount'] * (P['anim.disint.cycle'] ? .5 - .5 * Math.cos(clock.t * 6.2832 / P['anim.disint.period']) : 1));
      if (P['anim.aggr.on']) { const a = P['anim.aggr.amp']; loose = Math.max(loose, a * (.35 + .3 * Math.sin(clock.t * 2.3) * Math.sin(clock.t * 1.1))); speed = Math.max(speed, a * (1.4 + 1.2 * Math.sin(clock.t * 3.1) * Math.sin(clock.t * 1.7 + 1))); }
      flat.uLoose.value = loose; flat.uSpeed.value = speed;
    },
    get clock() { return clock.t; },
    // cosa e' stato applicato e cosa no: i parametri 'lab' non esistono nel motore di gioco; i controlli senza capability sono elencati
    report(P) {
      const applied = [], unsupported = [];
      for (const p of FLOW_SMOKE_SCHEMA) {
        const group = p.id.startsWith('look.eyes') || p.id.startsWith('look.rage') || p.id.startsWith('fx.cracks.') ? 'eyes' : 'smoke';
        if (p.support !== 'game') unsupported.push({ id: p.id, reason: 'non ancora supportato dal motore di gioco (solo laboratorio)' });
        else if (!cap[group]) unsupported.push({ id: p.id, reason: 'risorse non disponibili in questa istanza' });
        else applied.push(p.id);
      }
      return { applied, unsupported, errors: cap.errors.slice() };
    },
    dispose() { if (crackMesh && orig) crackMesh.onBeforeRender = orig; },
  };
  sync(defaultsOf(FLOW_SMOKE_SCHEMA), null);
  return API;
}

// ======================= folla della sala (createHallPortal) =======================
// Stessa idea del mostro del tunnel: nessuna modifica al modulo del gioco. Le patch riguardano solo gli shader dell'istanza ricevuta e sono neutre ai valori di default;
// gli aspetti individuali (una piccola DataTexture, 5 texel per figura) vengono riscalati a partire da una copia dei valori originali.
const HALL_VERT_DECL = 'uniform float uLabTA, uLabTV, uLabInner, uLabPuff, uLabAlpha, uLabQty, uLabLight, uLabSmokeMix, uLabVeinMix, uLabVReach, uLabV2Mix; uniform vec3 uLabSmoke, uLabVeinCol, uLabVeinCol2;';
const HALL_FRAG_DECL = VEIN_DECL;
const HALL_EYE_DECL = 'uniform float uLabEyeSize, uLabEyeMix; uniform vec3 uLabEyeCol;';
const HALL_CRACK_DECL = 'uniform float uLabKMix; uniform vec3 uLabK0, uLabK1, uLabKH;';
function patchHallSmoke(src) {
  let v = src;
  v = swap(v, 'uniform float uTime, uMassT, uGlow, uSprite, uDens, uHorns; uniform vec4 uPortal;', 'uniform float uTime, uMassT, uGlow, uSprite, uDens, uHorns; uniform vec4 uPortal;\n      ' + HALL_VERT_DECL);
  v = swap(v, 'turb(p * .9 + vec3(phase), tq * 2.4) * ((.13', 'turb(p * .9 + vec3(phase), tq * 2.4 * uLabTV) * uLabTA * ((.13');
  v = swap(v, '.2 * sepa) * mon * mk', '.2 * sepa) * uLabInner * mon * mk');
  v = swap(v, 'scale = min(scale, depth * .3);', 'scale = min(scale * uLabPuff, depth * .3);');
  v = swap(v, 'alpha *= smoothstep(.5, 1.9, depth) * uDens *', 'alpha *= smoothstep(.5, 1.9, depth) * uLabAlpha * uDens *');
  v = swap(v, 'if (cull > .5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);', 'if (kind < .5 && fract(phase * 8.713 + aB.z * 5.31) > uLabQty) cull = 1.0;\n        if (cull > .5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
  v = swap(v, 'vec3 base = L0.rgb * (.5 + .8 * lit) * (.8 + .4 * fract(phase * 7.3));', 'vec3 base = mix(L0.rgb, uLabSmoke, uLabSmokeMix) * uLabLight * (.5 + .8 * lit) * (.8 + .4 * fract(phase * 7.3));');
  { const o = v.replace(/\(1\.0 - smoothstep\(([\d.]+), ([\d.]+), dc\)\)/, (m, a, b) => `(1.0 - smoothstep(${a} * uLabVReach, ${b} * uLabVReach, dc))`); if (o === v) throw new Error('patch non applicabile: distanza delle venature'); v = o; }   // la distanza di fade dei capillari e' un parametro di CROWD_LOOK
  v = swap(v, 'vPal = vCol; vEm0 = L1.rgb; vEm1 = L2.rgb; vTm = L4.xy;', 'vPal = vCol; vEm0 = mix(mix(L1.rgb, uLabVeinCol * .5, uLabVeinMix), uLabVeinCol2, uLabV2Mix); vEm1 = mix(L2.rgb, uLabVeinCol, uLabVeinMix); vTm = L4.xy;');
  return v;
}
// fragment shader del fumo: nella sala lo assegna A.prepare() (hallLookFrag), dopo l'adapter, quindi la patch si applica a ogni assegnazione
function patchHallFrag(src) {
  let f = src;
  f = swap(f, 'uniform float uTime; uniform vec4 uPortal; uniform vec2 uAx;', 'uniform float uTime; uniform vec4 uPortal; uniform vec2 uAx;\n  ' + HALL_FRAG_DECL);
  f = patchCapillaries(f);
  return f;
}
function patchHallEyes(src) {
  let v = src;
  v = swap(v, 'uniform sampler2D uState, uLook; uniform float uTime, uSprite, uFog; uniform vec4 uPortal;', 'uniform sampler2D uState, uLook; uniform float uTime, uSprite, uFog; uniform vec4 uPortal;\n      ' + HALL_EYE_DECL);
  v = swap(v, 'W = sep * 8.4, H = W * .599;', 'W = sep * 8.4 * uLabEyeSize, H = W * .599;');
  v = swap(v, 'vEm0 = L1.rgb; vEm1 = L2.rgb; vMid = L2.w; vTm = L4.xy;', 'vEm0 = mix(L1.rgb, uLabEyeCol * .5, uLabEyeMix); vEm1 = mix(L2.rgb, uLabEyeCol, uLabEyeMix); vMid = L2.w; vTm = L4.xy;');
  return v;
}
const HALL_DEF = defaultsOf(HALL_CROWD_SCHEMA);
const lin3 = (hex) => { const c = new THREE.Color().set(hex); return [c.r, c.g, c.b]; };
const SMOKE_SCALE = .15;   // CROWD_LOOK.smoke: il fumo delle tavolozze e' moltiplicato per questo valore

// Opzioni da passare a createHallPortal({ ..., look }) per i parametri che si applicano solo alla creazione (il seme degli aspetti).
export function hallCrowdCreateOptions(params = {}) { return { look: { seed: Math.round(params['look.seed'] ?? HALL_DEF['look.seed']) } }; }

export function tuneHallCrowd(A) {
  const D = A?.debug;
  if (!D?.uniforms || !D.look || !D.meshes?.smoke || !D.meshes?.eyes2) throw new Error('tuneHallCrowd: istanza di createHallPortal non valida');
  const cap = { smoke: false, eyes: false, capillaries: false, errors: [] };
  const sm = D.meshes.smoke.material, ey = D.meshes.eyes2.material, U = sm.uniforms, EU = ey.uniforms, mesh = D.meshes;
  const f1 = (v = 1) => ({ value: v });
  try {
    const vs = patchHallSmoke(sm.vertexShader);
    Object.assign(U, { uLabTA: f1(), uLabTV: f1(), uLabInner: f1(), uLabPuff: f1(), uLabAlpha: f1(), uLabQty: f1(), uLabLight: f1(), uLabSmokeMix: f1(0), uLabVeinMix: f1(0), uLabVReach: f1(), ...VEIN_UNIFORMS(), uLabVeinCol2: { value: new THREE.Vector3() }, uLabV2Mix: f1(0), uLabSmoke: { value: new THREE.Vector3() }, uLabVeinCol: { value: new THREE.Vector3() } });
    sm.vertexShader = vs; sm.needsUpdate = true; cap.smoke = true;
    // il fragment shader con i capillari lo imposta A.prepare() dopo di noi: intercetto l'assegnazione (e, se e' gia' stato assegnato, lo patcho adesso)
    let fsrc = sm.fragmentShader;
    const fpatch = (src) => { if (src.includes('uLabVTh') || !src.includes('uVein')) return src; try { const o = patchHallFrag(src); cap.capillaries = true; return o; } catch (e) { cap.errors.push(e.message); return src; } };
    fsrc = fpatch(fsrc);
    Object.defineProperty(sm, 'fragmentShader', { configurable: true, enumerable: true, get: () => fsrc, set: (v) => { fsrc = fpatch(v); } });
  } catch (e) { cap.errors.push(e.message); }
  try {
    const vs = patchHallEyes(ey.vertexShader);
    Object.assign(EU, { uLabEyeSize: f1(), uLabEyeMix: f1(0), uLabEyeCol: { value: new THREE.Vector3() } });
    // crepe con colore proprio (neutro con look.cracks.mix = 0): si patcha il fragment shader delle fratture
    let fs = ey.fragmentShader;
    fs = swap(fs, 'uniform vec4 uPortal; uniform vec2 uAx;', 'uniform vec4 uPortal; uniform vec2 uAx; ' + HALL_CRACK_DECL);
    fs = swap(fs, 'vec3 hot = ember(ci);', 'vec3 hot = mix(ember(ci), mix(uLabK0, uLabK1, smoothstep(.1, .6, ci)), uLabKMix);');
    fs = swap(fs, 'vec3 crack = (hot * ci + vec3(.8, .06, .02) * glow * irr * 1.4) * vis;', 'vec3 crack = (hot * ci + mix(vec3(.8, .06, .02), uLabKH, uLabKMix) * glow * irr * 1.4) * vis;');
    Object.assign(EU, { uLabKMix: f1(0), uLabK0: { value: new THREE.Vector3() }, uLabK1: { value: new THREE.Vector3() }, uLabKH: { value: new THREE.Vector3() } });
    ey.fragmentShader = fs;
    ey.vertexShader = vs; ey.needsUpdate = true; cap.eyes = true;
  } catch (e) { cap.errors.push(e.message); }
  const lookTex = U.uLook.value, data = D.look, base = Float32Array.from(data), rows = base.length / 20;
  const monRow = (r) => base[r * 20 + 7] > 0, baseHorns = U.uHorns.value;
  const mean = (col, only) => { let sum = 0, n = 0; for (let r = 0; r < rows; r++) if (!only || monRow(r)) { sum += base[r * 20 + col]; n++; } return n ? sum / n : 1; };
  const means = { dens: mean(3), w: mean(12, true), h: mean(13, true), sway: mean(14), swayF: mean(15), rate: mean(16) };
  let lastKey = '';
  const saved = { sprite: { u: null, vis: null }, eyes: { vis: [] } };
  function rewrite(P) {
    const key = [P['smoke.density'], P['smoke.width'], P['smoke.height'], P['smoke.variety'], P['look.veins.intensity'], P['look.eyes.intensity'], P['anim.rate'], P['anim.sway'], P['anim.swayRate'], P['anim.rage']].join('|');
    if (key === lastKey) return; lastKey = key;
    const k = P['smoke.variety'], spread = (v, m) => (k === 1 ? v : Math.max(0, m + (v - m) * k));
    for (let r = 0; r < rows; r++) {
      const o = r * 20, mon = monRow(r);
      data[o + 3] = spread(base[o + 3], means.dens) * P['smoke.density'];
      data[o + 7] = base[o + 7] * P['look.veins.intensity'];
      data[o + 11] = base[o + 11] * P['look.eyes.intensity'];
      data[o + 12] = mon ? spread(base[o + 12], means.w) * P['smoke.width'] : base[o + 12];
      data[o + 13] = mon ? spread(base[o + 13], means.h) * P['smoke.height'] : base[o + 13];
      data[o + 14] = spread(base[o + 14], means.sway) * P['anim.sway'];
      data[o + 15] = spread(base[o + 15], means.swayF) * P['anim.swayRate'];
      data[o + 16] = spread(base[o + 16], means.rate) * P['anim.rate'];
      data[o + 18] = base[o + 18] + (1 - base[o + 18]) * P['anim.rage'];
    }
    lookTex.needsUpdate = true;
  }
  function apply(P) {
    P = { ...HALL_DEF, ...P };
    if (cap.smoke) {
      rewrite(P);
      U.uLabTA.value = P['smoke.turbulence']; U.uLabTV.value = P['smoke.turbSpeed']; U.uLabInner.value = P['smoke.inner'];
      U.uLabPuff.value = P['smoke.puffSize']; U.uLabAlpha.value = P['smoke.opacity']; U.uLabQty.value = P['smoke.count'] / 100; U.uLabLight.value = P['look.light'];
      const sc = lin3(P['look.smoke.color']); U.uLabSmoke.value.set(sc[0] * SMOKE_SCALE, sc[1] * SMOKE_SCALE, sc[2] * SMOKE_SCALE); U.uLabSmokeMix.value = P['look.smoke.mix'];
      U.uLabVeinCol.value.set(...lin3(P['look.veins.color'])); U.uLabVeinMix.value = P['look.veins.mix'];
      U.uLabVReach.value = P['look.veins.reach']; setVeinUniforms(U, P, 'look.veins.'); U.uLabVeinCol2.value.set(...lin3(P['look.veins.color2'])); U.uLabV2Mix.value = P['look.veins.color2mix'];
      U.uHorns.value = !P['fx.horns.on'] ? 0 : P['fx.horns.only'] ? 3 : baseHorns;
    }
    if (cap.eyes) { EU.uLabEyeSize.value = P['look.eyes.size']; EU.uLabEyeCol.value.set(...lin3(P['look.eyes.color'])); EU.uLabEyeMix.value = P['look.eyes.mix'];
      const kc = lin3(P['look.cracks.color']); EU.uLabKMix.value = P['look.cracks.mix']; EU.uLabK0.value.set(kc[0] * .5, kc[1] * .5, kc[2] * .5); EU.uLabK1.value.set(...kc); EU.uLabKH.value.set(kc[0] * .62, kc[1] * .62, kc[2] * .62); }
    // interruttori di visibilita': il gioco accende e spegne questi oggetti da solo (enable/release/fine), qui si ricorda lo stato e lo si impone solo finche' sono OFF
    const running = A.live && !A.done;
    const sf = mesh.spriteFace;
    if (!P['fx.face.on']) { if (U.uSprite.value !== 0) { saved.sprite.u = U.uSprite.value; U.uSprite.value = 0; } if (sf.visible) { saved.sprite.vis = true; sf.visible = false; } }
    else if (saved.sprite.u !== null || saved.sprite.vis !== null) { if (saved.sprite.u !== null) U.uSprite.value = saved.sprite.u; if (saved.sprite.vis !== null) sf.visible = running; saved.sprite.u = saved.sprite.vis = null; }
    const eyeMeshes = [mesh.eyes, mesh.eyes2];
    if (!P['fx.eyes.on']) { eyeMeshes.forEach((m, i) => { if (m.visible) { saved.eyes.vis[i] = true; m.visible = false; } }); }
    else if (saved.eyes.vis.some(Boolean)) { eyeMeshes.forEach((m, i) => { if (saved.eyes.vis[i]) m.visible = running; }); saved.eyes.vis = []; }
  }
  const API = {
    capabilities: cap, uniforms: U, eyeUniforms: EU, apply,
    update(dt, P) { apply(P); },
    report() {
      const applied = [], unsupported = [];
      for (const p of HALL_CROWD_SCHEMA) {
        if (p.support !== 'game') unsupported.push({ id: p.id, reason: 'non ancora supportato dal motore di gioco (solo laboratorio)' });
        else if ((p.id.startsWith('look.eyes') || p.id.startsWith('look.cracks')) && !cap.eyes) unsupported.push({ id: p.id, reason: 'shader degli occhi non patchabile in questa istanza' });
        else if (/^look\.veins\.(thickness|sectors|pulse|glow|depth|scale|taper|soft|cutLow|cutHigh|variety|pulseDepth|tail|wave|flicker)$/.test(p.id) && A.ready && !cap.capillaries) unsupported.push({ id: p.id, reason: 'shader del fumo con i capillari non disponibile (texture non caricate)' });
        else if (!p.id.startsWith('look.eyes') && !p.id.startsWith('look.cracks') && !p.id.startsWith('fx.') && !cap.smoke) unsupported.push({ id: p.id, reason: 'shader del fumo non patchabile in questa istanza' });
        else applied.push(p.id);
      }
      return { applied, unsupported, errors: cap.errors.slice() };
    },
    dispose() { /* nessuna risorsa propria: texture e materiali sono della creatura */ },
  };
  apply(HALL_DEF);
  return API;
}

// ======================= tornado di fumo (createSmokeVortex) =======================
// Stesso schema delle altre due creature: patch agli shader dell'istanza ricevuta, neutre ai valori di default. Larghezza, altezza, velocita' del fumo e rotazione
// passano da A.tune / A.rotK (letti dal modulo del gioco: le figure orbitano alla stessa larghezza del vortice); il resto e' nello shader.
const VORTEX_DEF = defaultsOf(SMOKE_VORTEX_SCHEMA);
const VORTEX_SMOKE_GAIN = .13;   // createSmokeVortex({ gain }): la tavolozza del fumo e' moltiplicata per questo valore
function patchVortexCommon(v) {   // VORTEX_GLSL: lo stesso testo e' incluso nei due vertex shader (fumo e occhi)
  v = swap(v, 'uniform vec3 uC, uSig, uCam; uniform vec2 uLean;', 'uniform vec3 uC, uSig, uCam; uniform vec2 uLean; uniform float uLabTA, uLabTwist, uLabLean;');
  v = swap(v, 'p.xz += uLean * (h * h) * uH * .3;', 'p.xz += uLean * uLabLean * (h * h) * uH * .3;');
  v = swap(v, 'h * 2.4 - uCol * h * 3.0;', 'h * 2.4 * uLabTwist - uCol * h * 3.0;');
  v = swap(v, 'tq * .6) * (.25 + .5 * h);', 'tq * .6) * uLabTA * (.25 + .5 * h);');
  v = swap(v, 'tq * 1.3) * (.1 + .22 * h);', 'tq * 1.3) * uLabTA * (.1 + .22 * h);');
  return v;
}
function patchVortexSmoke(src) {
  let v = patchVortexCommon(src);
  v = swap(v, 'uniform vec3 uEm0v, uEm1v;', 'uniform vec3 uEm0v, uEm1v; uniform float uLabAlpha, uLabQty, uLabPuff, uLabLight, uLabVeinMix, uLabV2Mix; uniform vec3 uLabVeinCol, uLabVeinCol2;');
  v = swap(v, 'scale = min(scale, depth * .3);', 'scale = min((kind > .5 && kind < 1.5) ? scale : scale * uLabPuff, depth * .3);');
  v = swap(v, 'if (kind < .5) alpha *= mix(.65, 1.0, uEng);', 'if (kind < .5) alpha *= mix(.65, 1.0, uEng) * uLabAlpha;');
  v = swap(v, 'vPal = uSmoke * (.5 + .8 * lit)', 'vPal = uSmoke * uLabLight * (.5 + .8 * lit)');
  v = swap(v, 'gl_Position = projectionMatrix * mvPosition;', 'gl_Position = projectionMatrix * mvPosition;\n    if (kind < .5 && aP.w > uLabQty) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
  v = swap(v, 'vEm0 = uEm0v; vEm1 = uEm1v; vTm = vec2(.8', 'vEm0 = mix(mix(uEm0v, uLabVeinCol * .5, uLabVeinMix), uLabVeinCol2, uLabV2Mix); vEm1 = mix(uEm1v, uLabVeinCol, uLabVeinMix); vTm = vec2(.8');
  return v;
}
function patchVortexEyes(src) {
  let v = patchVortexCommon(src);
  v = swap(v, 'uniform vec3 uEm0v, uEm1v;', 'uniform vec3 uEm0v, uEm1v; uniform float uLabEyeSize, uLabEyeInt, uLabEyeMix, uLabEyeQty; uniform vec3 uLabEyeCol;');
  v = swap(v, 'W = sep * 8.4, H = W * .599;', 'W = sep * 8.4 * uLabEyeSize, H = W * .599;');
  v = swap(v, 'vEm0 = uEm0v; vEm1 = uEm1v; vMid = .36;', 'vEm0 = mix(uEm0v, uLabEyeCol * .5, uLabEyeMix); vEm1 = mix(uEm1v, uLabEyeCol, uLabEyeMix); vMid = .36;');
  v = swap(v, 'vAlpha = clamp(vis, 0.0, 1.0) * fog *', 'vAlpha = clamp(vis, 0.0, 1.0) * uLabEyeInt * fog *');
  v = swap(v, 'vis = mix(vis, 1.0, uAll) * (1.0 - uHush) * uEyes * uGrow;', 'vis = mix(vis, 1.0, uAll) * (1.0 - uHush) * uEyes * uGrow * step(aE.y, uLabEyeQty);');
  return v;
}

export function tuneSmokeVortex(A) {
  const D = A?.debug;
  if (!D?.shared || !D.smokeMat || !D.eyeMat || !D.eyeU || !A.tune) throw new Error('tuneSmokeVortex: istanza di createSmokeVortex non valida');
  const cap = { smoke: false, eyes: false, capillaries: false, errors: [] };
  const sm = D.smokeMat, ey = D.eyeMat, U = sm.uniforms, EU = ey.uniforms, f1 = (v = 1) => ({ value: v });
  const baseSmoke = U.uSmoke.value.clone();
  try {
    const vs = patchVortexSmoke(sm.vertexShader);
    Object.assign(U, { uLabTA: f1(), uLabTwist: f1(), uLabLean: f1(), uLabAlpha: f1(), uLabQty: f1(), uLabPuff: f1(), uLabLight: f1(), uLabVeinMix: f1(0), uLabV2Mix: f1(0), uLabDens: f1(), ...VEIN_UNIFORMS(),
      uLabVeinCol: { value: new THREE.Vector3() }, uLabVeinCol2: { value: new THREE.Vector3() } });
    sm.vertexShader = vs; sm.needsUpdate = true; cap.smoke = true;
    // il fragment shader con i capillari lo imposta A.prepare() dopo di noi: intercetto l'assegnazione (e, se e' gia' stato assegnato, lo patcho adesso)
    let fsrc = sm.fragmentShader;
    const fpatch = (src) => {
      if (src.includes('uLabVTh') || !src.includes('uVein')) return src;
      try {
        let o = patchHallFrag(src);
        o = swap(o, 'uniform float uLabVTh,', 'uniform float uLabDens; uniform float uLabVTh,');
        o = swap(o, 'float va = vAlpha * 1.77 *', 'float va = vAlpha * uLabDens * 1.77 *');
        cap.capillaries = true; return o;
      } catch (e) { cap.errors.push(e.message); return src; }
    };
    fsrc = fpatch(fsrc);
    Object.defineProperty(sm, 'fragmentShader', { configurable: true, enumerable: true, get: () => fsrc, set: (v) => { fsrc = fpatch(v); } });
  } catch (e) { cap.errors.push(e.message); }
  try {
    const vs = patchVortexEyes(ey.vertexShader);
    Object.assign(EU, { uLabTA: f1(), uLabTwist: f1(), uLabLean: f1(), uLabEyeSize: f1(), uLabEyeInt: f1(), uLabEyeMix: f1(0), uLabEyeQty: f1(), uLabEyeCol: { value: new THREE.Vector3() } });
    let fs = ey.fragmentShader;
    fs = swap(fs, 'uniform vec4 uPortal; uniform vec2 uAx;', 'uniform vec4 uPortal; uniform vec2 uAx; ' + HALL_CRACK_DECL);
    fs = swap(fs, 'vec3 hot = ember(ci);', 'vec3 hot = mix(ember(ci), mix(uLabK0, uLabK1, smoothstep(.1, .6, ci)), uLabKMix);');
    fs = swap(fs, 'vec3 crack = (hot * ci + vec3(.8, .06, .02) * glow * irr * 1.4) * vis;', 'vec3 crack = (hot * ci + mix(vec3(.8, .06, .02), uLabKH, uLabKMix) * glow * irr * 1.4) * vis;');
    Object.assign(EU, { uLabKMix: f1(0), uLabK0: { value: new THREE.Vector3() }, uLabK1: { value: new THREE.Vector3() }, uLabKH: { value: new THREE.Vector3() } });
    ey.fragmentShader = fs; ey.vertexShader = vs; ey.needsUpdate = true; cap.eyes = true;
  } catch (e) { cap.errors.push(e.message); }
  let eyesHidden = false;
  function apply(P) {
    P = { ...VORTEX_DEF, ...P };
    A.tune.radius = P['vortex.radius']; A.tune.height = P['vortex.height']; A.tune.rise = P['anim.rise']; A.rotK = P['anim.spin'];
    if (cap.smoke) {
      U.uLabTA.value = EU.uLabTA.value = P['smoke.turbulence']; U.uLabTwist.value = EU.uLabTwist.value = P['vortex.twist']; U.uLabLean.value = EU.uLabLean.value = P['vortex.lean'];
      U.uLabAlpha.value = P['smoke.opacity']; U.uLabDens.value = P['smoke.density']; U.uLabPuff.value = P['smoke.puffSize']; U.uLabQty.value = P['smoke.count'] / 100; U.uLabLight.value = P['look.light'];
      const sc = lin3(P['look.smoke.color']), k = P['look.smoke.mix'];
      U.uSmoke.value.set(baseSmoke.x + (sc[0] * VORTEX_SMOKE_GAIN - baseSmoke.x) * k, baseSmoke.y + (sc[1] * VORTEX_SMOKE_GAIN - baseSmoke.y) * k, baseSmoke.z + (sc[2] * VORTEX_SMOKE_GAIN - baseSmoke.z) * k);
      U.uLabVeinCol.value.set(...lin3(P['look.veins.color'])); U.uLabVeinMix.value = P['look.veins.mix']; setVeinUniforms(U, P, 'look.veins.');
      U.uLabVeinCol2.value.set(...lin3(P['look.veins.color2'])); U.uLabV2Mix.value = P['look.veins.color2mix'];
    }
    if (cap.eyes) {
      EU.uLabEyeSize.value = P['look.eyes.size']; EU.uLabEyeInt.value = P['look.eyes.intensity']; EU.uLabEyeCol.value.set(...lin3(P['look.eyes.color'])); EU.uLabEyeMix.value = P['look.eyes.mix'];
      EU.uLabEyeQty.value = P['fx.eyes.free'] / 100;
      const kc = lin3(P['look.cracks.color']); EU.uLabKMix.value = P['look.cracks.mix']; EU.uLabK0.value.set(kc[0] * .5, kc[1] * .5, kc[2] * .5); EU.uLabK1.value.set(...kc); EU.uLabKH.value.set(kc[0] * .62, kc[1] * .62, kc[2] * .62);
    }
    // A.prepare() accende la mesh degli occhi dopo il caricamento delle texture: si impone lo stato solo finche' l'interruttore e' OFF
    if (!P['fx.eyes.on']) { D.eyes.visible = false; eyesHidden = true; } else if (eyesHidden) { eyesHidden = false; D.eyes.visible = !!A.eyesTex; }
  }
  const API = {
    capabilities: cap, uniforms: U, eyeUniforms: EU, apply,
    // dopo A.update(dt, camera): il modulo riscrive questi valori a ogni passo, qui si scalano una volta sola
    update(dt, P) {
      apply(P);
      D.shared.uMonB.value.forEach((m) => { m.y *= P['monsters.scale'] ?? 1; });
      U.uVeinAmt.value *= P['look.veins.intensity'] ?? 1;
    },
    report() {
      const applied = [], unsupported = [];
      for (const p of SMOKE_VORTEX_SCHEMA) {
        if (p.support !== 'game') unsupported.push({ id: p.id, reason: 'non ancora supportato dal motore di gioco (solo laboratorio)' });
        else if ((p.id.startsWith('look.eyes') || p.id.startsWith('look.cracks') || p.id === 'fx.eyes.free') && !cap.eyes) unsupported.push({ id: p.id, reason: 'shader degli occhi non patchabile in questa istanza' });
        else if (/^look\.veins\.(thickness|sectors|pulse|glow|depth|scale|taper|soft|cutLow|cutHigh|variety|pulseDepth|tail|wave|flicker)$/.test(p.id) && A.ready && !cap.capillaries) unsupported.push({ id: p.id, reason: 'shader del fumo con i capillari non disponibile (texture non caricate)' });
        else if (!p.id.startsWith('look.eyes') && !p.id.startsWith('look.cracks') && !p.id.startsWith('fx.') && !cap.smoke) unsupported.push({ id: p.id, reason: 'shader del fumo non patchabile in questa istanza' });
        else applied.push(p.id);
      }
      return { applied, unsupported, errors: cap.errors.slice() };
    },
    dispose() { /* nessuna risorsa propria */ },
  };
  apply(VORTEX_DEF);
  return API;
}

// Applica una configurazione importata (documento JSON del laboratorio) a una creatura del gioco gia' creata. Restituisce il rapporto di applicazione.
// flow-smoke: istanza di createFlowDrain · hall-crowd: istanza di createHallPortal (il seme degli aspetti si passa alla creazione: hallCrowdCreateOptions).
export async function applyCreatureConfig(drain, doc) {
  const { parseConfig } = await import('./creature-config.js');
  const cfg = parseConfig(doc);
  if (!cfg.ok) return { ok: false, error: cfg.error };
  if (cfg.creature === 'hall-crowd') {
    const tuner = tuneHallCrowd(drain); tuner.apply(cfg.params);
    drain.tuner = tuner; drain.tuneParams = cfg.params;   // il gioco chiama drain.tuner.update(dt, drain.tuneParams) dopo drain.update(dt, camera)
    return { ok: true, ...tuner.report(cfg.params), warnings: cfg.warnings, unknown: cfg.unknown };
  }
  if (cfg.creature === 'smoke-vortex') {
    const tuner = tuneSmokeVortex(drain); tuner.apply(cfg.params);
    drain.tuner = tuner; drain.tuneParams = cfg.params;   // il gioco chiama drain.tuner.update(dt, drain.tuneParams) dopo A.update(dt, camera)
    return { ok: true, ...tuner.report(cfg.params), warnings: cfg.warnings, unknown: cfg.unknown };
  }
  if (cfg.creature !== 'flow-smoke') return { ok: false, error: 'adapter non disponibile per: ' + cfg.creature };
  const tuner = await tuneFlowDrain(drain); tuner.apply(cfg.params, null);
  drain.tuner = tuner; drain.tuneParams = cfg.params;   // il gioco chiama drain.tuner.update(dt, drain.tuneParams) dopo drain.update(dt)
  return { ok: true, ...tuner.report(cfg.params), warnings: cfg.warnings, unknown: cfg.unknown };
}

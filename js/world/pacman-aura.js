// Fumo che il Pac-Man emana, in due strati (un solo THREE.Points, particelle nel mondo, nessuna allocazione per frame):
//  - AURA: sbuffi scuri e molto trasparenti che trasudano dal corpo e salgono lenti (come la foschia del sigillo della cappella: dice quanto e' forte). Mai davanti alla bocca.
//  - VORTICE: quando risucchia, davanti alla bocca si forma un turbinio (tipo buco nero): bracci di fumo che girano attorno all'asse della bocca, sempre piu' veloci e stretti, e spariscono dentro.
import * as THREE from 'three';

const VERT = `
  attribute float aSize, aAlpha, aTone; varying float vA, vT; uniform float uScale;
  void main() { vA = aAlpha; vT = aTone; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(aSize * uScale / max(.15, -mv.z), 1., 260.); }`;
const FRAG = `
  varying float vA, vT; uniform float uDark, uMix; uniform vec3 uCol;
  float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  void main() {
    vec2 q = gl_PointCoord - .5; float d = length(q) * 2.; if (d > 1.) discard;
    float soft = pow(1. - d, 1.5) * (.75 + .25 * h(floor(gl_PointCoord * 7.)));
    vec3 base = vT > 2.5 ? vec3(.8, .09, .025) : vT > 1.5 ? vec3(uDark) + vec3(.025, .004, .003) : mix(vec3(.11, .105, .125), vec3(.2, .19, .21), vT);
    if (vT < 2.5) base = vT > 1.5 ? base + uCol * .06 * uMix : mix(base, uCol * (base.g / .15), uMix);   // uMix 0 = fumo originale; 1 = colore scelto (aura, vortice, nebbiolina; i filamenti scuri prendono solo una punta di colore)
    gl_FragColor = vec4(base, (vT > 1.5 ? (1. - smoothstep(.35, 1., d)) : soft) * vA);
  }`;

const smooth = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
export function createPacmanAura({ lowQuality = false } = {}) {
  const NA = lowQuality ? 40 : 80, NV = lowQuality ? 90 : 180, ND = lowQuality ? 46 : 96, NS = lowQuality ? 10 : 16, MS = lowQuality ? 14 : 22, NB = NA + NV + ND, N = NB + NS * MS, K = lowQuality ? 6 : 8;
  const pos = new Float32Array(N * 3), size = new Float32Array(N), alpha = new Float32Array(N), tone = new Float32Array(N);
  const P = Array.from({ length: N }, () => ({ live: false, s: 0, dur: 1, v: [0, 0, 0], ph: 0, sz: 1, x: 0, y: 0, z: 0, a0: 0, r0: 0, th0: 0, sp: 1 }));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSize', new THREE.BufferAttribute(size, 1)); g.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1)); g.setAttribute('aTone', new THREE.BufferAttribute(tone, 1));
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uScale: { value: 400 }, uDark: { value: .016 }, uMix: { value: 0 }, uCol: { value: new THREE.Vector3(1, 1, 1) } }, transparent: true, depthWrite: false, fog: false });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.visible = false; pts.name = 'pacman-fumo-nero'; pts.renderOrder = 6;
  const A = { points: pts, count: 0, vortex: 0, look: { alpha: 1, vortex: 1, turns: 1, size: 1, len: 1, speed: 1, haze: .35, fil: 1, filLen: 1, filThin: 1, filDark: .85, filA: .3 }, spots: [] }; let nextA = 0, nextV = NA, nextD = NA + NV, accA = 0, accV = 0, accD = 0, nextS = 0; const S = Array.from({ length: NS }, () => ({ live: false, s: 0, dur: 1, ox: 0, oy: 0, oz: 0, nx: 0, ny: 1, nz: 0, ph: 0, len: 1, ax: 0, az: 0, bx: 0, bz: 0 })), accS = [0, 0, 0, 0, 0, 0];
  const ax = new THREE.Vector3(1, 0, 0), u1 = new THREE.Vector3(), u2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  // center/radius: corpo; level 0..1: aura; axis: asse della bocca (vettore unitario); mouth: punto di risucchio; suck 0..1: forza del vortice
  A.update = (dt, camera, center, radius, level, axis, mouth, suck = 0, dis = 0) => {
    const uh = (typeof innerHeight === 'number' ? innerHeight : 800) * Math.min(2, (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1));
    mat.uniforms.uScale.value = uh * .5 / Math.tan(camera.fov * Math.PI / 360);
    if (axis) { ax.copy(axis).normalize(); u1.crossVectors(ax, UP); if (u1.lengthSq() < 1e-4) u1.set(0, 0, 1); u1.normalize(); u2.crossVectors(ax, u1).normalize(); }
    accA += dt * NA / 4.2 * level * Math.min(1, A.look.alpha);
    while (accA >= 1) {
      accA -= 1; const p = P[nextA]; nextA = (nextA + 1) % NA;
      let nx = Math.random() * 2 - 1, ny = Math.random() * 2 - 1, nz = Math.random() * 2 - 1; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      if (axis && nx * ax.x + ny * ax.y + nz * ax.z > .35) continue;   // mai davanti alla bocca: deve restare vuota
      p.kind = 0; p.live = true; p.s = 0; p.dur = 3.2 + Math.random() * 2.4; p.ph = Math.random() * 6.28; p.sz = radius * (.45 + Math.random() * .4);
      p.x = center.x + nx * radius * 1.04; p.y = center.y + ny * radius * 1.04; p.z = center.z + nz * radius * 1.04;
      p.v[0] = nx * radius * .16; p.v[1] = ny * radius * .05 + radius * .24; p.v[2] = nz * radius * .16;
    }
    // vortice: un braccio = K sbuffi sulla stessa spirale, uno dietro l'altro (si legge come una scia curva)
    if (mouth && suck > .02) accV += dt * (NV / K) / 1.9 * suck * Math.min(1.6, A.look.vortex);
    while (accV >= 1) {
      accV -= 1; const dur = (1.5 + Math.random() * 1.1) / A.look.speed, a0 = radius * A.look.len * (.9 + Math.random() * 5.2), r0 = radius * (.5 + Math.random() * 1.1) * (.45 + a0 / (radius * 2.8)), th0 = Math.random() * 6.2832, sz = radius * A.look.size * (.5 + Math.random() * .35), dir = 1;
      for (let i = 0; i < K; i++) { const p = P[nextV]; nextV = nextV + 1 >= NA + NV ? NA : nextV + 1; p.kind = 1; p.live = true; p.s = -i * .022; p.dur = dur; p.a0 = a0; p.r0 = r0; p.th0 = th0; p.sz = sz * (1 - .07 * i); p.sp = dir; }
    }
    // scioglimento: mentre il corpo si erode (stesso fronte dello shader: dall'alto verso il basso) ne escono sbuffi neri che si gonfiano, salgono e si sfaldano
    if (dis > .01 && dis < .8) {
      accD += dt * ND / 1.7 * Math.sin(Math.PI * Math.min(1, dis * 1.05)) * 1.35;
      while (accD >= 1) {
        accD -= 1; const p = P[nextD]; nextD = nextD + 1 >= NB ? NA + NV : nextD + 1;
        let nx = Math.random() * 2 - 1, ny = Math.random() * 2 - 1, nz = Math.random() * 2 - 1; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        if (ny * .5 + .5 + (Math.random() - .5) * .5 < 1 - dis * 1.7) { continue; }   // dove la roccia sta ancora intera non esce nulla
        p.kind = 2; p.live = true; p.s = 0; p.dur = 1.1 + Math.random() * .8; p.ph = Math.random() * 6.28; p.sz = radius * (.7 + Math.random() * .7);
        p.x = center.x + nx * radius * .98; p.y = center.y + ny * radius * .98; p.z = center.z + nz * radius * .98;
        p.v[0] = nx * radius * .14; p.v[1] = ny * radius * .05 + radius * .42; p.v[2] = nz * radius * .14;
      }
    }
    let n = 0, nv = 0;
    for (let i = 0; i < NB; i++) {
      const p = P[i]; tone[i] = 0; if (!p.live) { alpha[i] = 0; size[i] = 0; continue; }
      p.s += dt / p.dur; if (p.s >= 1) { p.live = false; alpha[i] = 0; size[i] = 0; continue; }
      if (p.kind === 1) {
        if (p.s < 0) { alpha[i] = 0; size[i] = 0; continue; }
        const s = p.s, e = Math.pow(s, 1.35), w = 1 - e, a = p.a0 * w * w, r = p.r0 * Math.pow(w, 1.25) + radius * .04, th = p.th0 + (5 * s + 12 * s * s * s) * A.look.turns;   // gira piu' forte man mano che si stringe
        pos[i * 3] = mouth.x + ax.x * a + (u1.x * Math.cos(th) + u2.x * Math.sin(th)) * r;
        pos[i * 3 + 1] = mouth.y + ax.y * a + (u1.y * Math.cos(th) + u2.y * Math.sin(th)) * r;
        pos[i * 3 + 2] = mouth.z + ax.z * a + (u1.z * Math.cos(th) + u2.z * Math.sin(th)) * r;
        size[i] = p.sz * (1.15 - .75 * s); alpha[i] = .3 * A.look.vortex * smooth(s * 5) * (1 - smooth((s - .62) / .38)); n++; nv++; continue;
      }
      if (p.kind === 2) {
        const s = p.s, w = Math.sin(p.ph + s * 3) * radius * .07;
        p.x += (p.v[0] * (1 - s * .6) + w) * dt; p.y += p.v[1] * dt * (1 - s * .35); p.z += (p.v[2] * (1 - s * .6) + Math.cos(p.ph * 1.7 + s * 2.5) * radius * .07) * dt;
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; size[i] = p.sz * (.7 + 1.3 * Math.sqrt(s));   // si gonfia mentre si spande
        tone[i] = 1; alpha[i] = .75 * A.look.haze * smooth(s * 7) * Math.pow(1 - s, 1.55); n++; continue;
      }
      n++;
      const s = p.s, w = Math.sin(p.ph + s * 5) * radius * .05;
      p.x += (p.v[0] + w) * dt; p.y += p.v[1] * dt * (1 - s * .5); p.z += (p.v[2] + Math.cos(p.ph * 1.3 + s * 4) * radius * .05) * dt;
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; size[i] = p.sz * (.6 + 1.1 * s);
      alpha[i] = .3 * A.look.alpha * smooth(s * 6) * (1 - smooth((s - .45) / .55));
    }
    // filamenti: dai punti che stanno bruciando salgono sottili fili di fumo scuro ondulato,; ognuno e' una fila di puntini che segue lo stesso percorso uno dopo l'altro
    if (!A.debugDark) mat.uniforms.uDark.value = .004 + .09 * (1 - Math.min(1, A.look.filDark));
    const sp = A.spots, cL = A.look;
    for (let k = 0; k < sp.length && k < 6; k++) {
      const q = sp[k]; if (!q || q.g < .04 || dis <= 0 || dis >= 1.02) continue;
      accS[k] += dt * 1.05 * cL.fil * q.g * (1 - Math.max(0, (dis - .75) / .27));
      while (accS[k] >= 1) {
        accS[k] -= 1; const o = S[nextS]; if (o.live) continue; nextS = (nextS + 1) % NS;
        let tx = q.x + (Math.random() - .5) * .8, ty = q.y + (Math.random() - .5) * .8, tz = q.z + (Math.random() - .5) * .8; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
        o.live = true; o.s = 0; o.dur = (1.7 + Math.random() * 1.1) / Math.max(.4, cL.fil * .5 + .5); o.ph = Math.random() * 6.28; o.len = .7 + Math.random() * .6;
        o.ox = center.x + tx * radius * .97; o.oy = center.y + ty * radius * .97; o.oz = center.z + tz * radius * .97; o.nx = tx; o.ny = ty; o.nz = tz;
        const al = Math.hypot(tz, tx) || 1; o.ax = tz / al; o.az = -tx / al; o.bx = -ty * tx / al; o.bz = -ty * tz / al;   // due assi perpendicolari alla normale per l'ondulazione
      }
    }
    for (let j = 0; j < NS; j++) {
      const o = S[j], b = NB + j * MS;
      if (!o.live) { for (let i = 0; i < MS; i++) { alpha[b + i] = 0; size[b + i] = 0; } continue; }
      o.s += dt / o.dur; if (o.s >= 1 + MS * .017 * cL.filLen * 1.3) { o.live = false; for (let i = 0; i < MS; i++) { alpha[b + i] = 0; size[b + i] = 0; } continue; }
      const dl = .017 * cL.filLen * o.len;
      for (let i = 0; i < MS; i++) {
        const t = o.s - i * dl, I = b + i;
        if (t < 0 || t > 1) { alpha[I] = 0; size[I] = 0; continue; }
        const rise = radius * 1.7 * Math.pow(t, .85) * o.len, out = radius * .2 * t, w1 = Math.sin(o.ph + t * 7) * radius * .2 * Math.pow(t, .7), w2 = Math.cos(o.ph * 1.3 + t * 5) * radius * .13 * Math.pow(t, .7);
        pos[I * 3] = o.ox + o.nx * out + o.ax * w1 + o.bx * w2; pos[I * 3 + 1] = o.oy + o.ny * out + rise + (Math.cos(o.ph + t * 9) * .03 * radius) * 0; pos[I * 3 + 2] = o.oz + o.nz * out + o.az * w1 + o.bz * w2;
        size[I] = Math.max(radius * .085 * cL.filThin, dl * radius * 3.4) * (1 + .5 * t) * (1 - .45 * i / MS);
        alpha[I] = .95 * cL.filA * smooth(t * 8) * (1 - smooth((t - .5) / .5)) * (1 - .5 * i / MS);   // solo filo di fumo, molto trasparente: niente brace in testa
        tone[I] = 2; n++;
      }
    }
    A.count = n; A.vortex = nv; g.attributes.position.needsUpdate = g.attributes.aSize.needsUpdate = g.attributes.aAlpha.needsUpdate = g.attributes.aTone.needsUpdate = true;
  };
  // colore del fumo (rgb 0..1 gia' moltiplicato per la luminosita'); k = 0 originale, 1 colore scelto
  A.setColor = (r, g, b, k = 1) => { mat.uniforms.uCol.value.set(r, g, b); mat.uniforms.uMix.value = k; };
  A.clear = () => { for (const p of P) p.live = false; for (const o of S) o.live = false; accS.fill(0); A.spots = []; tone.fill(0); accA = accV = 0; A.count = 0; A.vortex = 0; alpha.fill(0); size.fill(0); g.attributes.aAlpha.needsUpdate = g.attributes.aSize.needsUpdate = true; pts.visible = false; };
  A.dispose = () => { g.dispose(); mat.dispose(); };
  return A;
}

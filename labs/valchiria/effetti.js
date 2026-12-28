// Effetti dell'ascia runica: scia viola e rossa, lampi, scintille, crepe, buco nero e anello a terra.
// createRuneFx(valchiria) -> { group, update(dt, camera) }. Vanno a tempo con la mossa in corso; group sta nella stessa scena, senza trasformazioni diverse da quelle del personaggio.
import * as THREE from 'three';

const { smoothstep, clamp, lerp } = THREE.MathUtils, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI2 = Math.PI * 2;
const win = (t, a, b, c, d) => smoothstep(t, a, b) * (1 - smoothstep(t, c, d));
const PURPLE = new THREE.Color(.62, .16, 1), PINK = new THREE.Color(1, .22, .8), RED = new THREE.Color(1, .1, .07), WHITE = new THREE.Color(1, .82, 1);
const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide };
const VERT = 'varying vec2 vU;void main(){vU=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const NOISE = 'float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}';

// quando succede cosa, mossa per mossa. trail: [quando, forza, colore vicino alla lama, colore della coda, quanto dura, larghezza]
const TIMES = {
  slash: { trail: (t) => [win(t, .66, .74, .92, 1.04), .55, PINK, PURPLE, .3, .55] },
  chop: { trail: (t) => [win(t, 1.1, 1.18, 1.34, 1.42), 1, RED, PURPLE, .42, .7], glow: (t) => .8 * win(t, .3, 1, 1.4, 2.2), hit: 1.34, cracks: (t) => win(t, 1.34, 1.38, 1.9, 2.8) * .8 },
  spin: { trail: (t) => [win(t, .62, .78, 1.4, 1.62), .9, PINK, PURPLE, .5, .6], glow: (t) => .6 * win(t, .3, .7, 1.5, 2.2) },
  charge: { trail: (t) => (t < 2.9 ? [win(t, 2.27, 2.36, 2.6, 2.76), 1.25, RED, PURPLE, .5, .85] : [win(t, 3.08, 3.2, 3.5, 3.7), .8, RED, PURPLE, .5, .9]), glow: (t) => win(t, .3, 1.1, 3.4, 4.2), red: (t) => win(t, 1.25, 1.6, 3.5, 4), arm: (t) => win(t, .55, 1, 3.3, 3.8), bolts: (t) => win(t, .8, 1.3, 2.5, 2.8) },
  slam: { trail: (t) => [win(t, 1.72, 1.79, 1.95, 2.02), 1.1, RED, PURPLE, .4, .75], glow: (t) => win(t, .4, 1.1, 3.6, 4.4), bolts: (t) => .6 * win(t, 1, 1.4, 1.8, 1.95), hit: 1.95, hole: (t) => win(t, 1.97, 2.2, 2.75, 2.98), ring: (t) => [clamp((t - 2.72) / .55, 0, 1), win(t, 2.7, 2.85, 3.5, 4.3)], cracks: (t) => win(t, 1.95, 2, 3.6, 4.6) },
};

export function createRuneFx(v) {
  const group = new THREE.Group(); group.name = 'effetti-rune'; const time = { value: 0 };

  // ---- scia: le ultime posizioni del filo, unite da una curva morbida
  const KEEP = 34, SUB = 3, ROWS = (KEEP - 1) * SUB + 1, tp = new Float32Array(ROWS * 6), ta = new Float32Array(ROWS * 4), ti = [], hist = [];
  for (let i = 0; i < ROWS - 1; i++) { const a = i * 2; ti.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setAttribute('q', new THREE.BufferAttribute(ta, 2)); const tk = new Float32Array(ROWS * 2); tg.setAttribute('k', new THREE.BufferAttribute(tk, 1)); tg.setIndex(ti);
  const near = { value: new THREE.Color() }, far = { value: new THREE.Color() }, ribbon = new THREE.Mesh(tg, new THREE.ShaderMaterial({ ...add, uniforms: { near, far, time }, vertexShader: 'attribute vec2 q;attribute float k;varying vec2 vQ;varying float vK;void main(){vQ=q;vK=k;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 near,far;uniform float time;varying vec2 vQ;varying float vK;${NOISE}void main(){float u=vQ.x,a=clamp(vQ.y,0.,1.),live=1.-a;
      float w=mix(.62,.1,pow(a,.75)),c=mix(.72,.9,a),d=(u-c)/w,body=exp(-d*d*2.2)*smoothstep(0.,.12,u)*smoothstep(1.,.93,u);
      float st=.45+.75*n(vec2(u*26.,a*5.-time*3.))*n(vec2(u*61.,a*3.))*1.7,core=exp(-pow((u-mix(.86,.92,a))/mix(.07,.02,a),2.))*1.3;
      vec3 col=mix(near,far,smoothstep(.12,.62,a+.18*(n(vec2(u*9.,a*4.))-.5)));float g=(body*st*.85+core)*pow(live,1.35)*vK;gl_FragColor=vec4(col*g+vec3(1.,.8,1.)*pow(core*live,2.)*vK*.45,1.);}` }));
  ribbon.frustumCulled = false; group.add(ribbon);
  const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  // vista di taglio la scia sparirebbe: si allarga verso chi guarda quel tanto che manca
  const wide = V(), run = V(), see = V(), face = V(), trail = (dt, inner, outer, k, life) => {
    if (hist.length && dt > 0) { run.copy(outer).sub(hist[0].p[1]); if (run.lengthSq() > 1e-6) { run.normalize(); see.copy(eye).sub(outer).normalize(); wide.copy(outer).sub(inner); const L = wide.length(), shown = wide.clone().addScaledVector(see, -wide.dot(see)); shown.addScaledVector(run, -shown.dot(run)); face.crossVectors(run, see).normalize().multiplyScalar(L * .62 ); if (face.y > 0) face.negate(); inner.lerp(run.copy(outer).sub(face), 1 - smoothstep(shown.length() / L, .15, .6)); } }
    for (const s of hist) s.age += dt / life; if (dt > 0) { hist.unshift({ p: [inner.clone(), outer.clone()], k, age: 0 }); if (hist.length > KEEP) hist.pop(); }
    let any = 0; for (const s of hist) any = Math.max(any, s.k * (1 - s.age)); ribbon.visible = any > .01 && hist.length > 3; if (!ribbon.visible) return;
    for (let i = 0; i < ROWS; i++) { const f = Math.min(KEEP - 2, Math.floor(i / SUB)), t = i / SUB - f, at = (n) => hist[clamp(n, 0, hist.length - 1)], [a, b, c, d] = [at(f - 1), at(f), at(f + 1), at(f + 2)], k_ = lerp(b.k, c.k, t), age = lerp(b.age, c.age, t);
      for (let e = 0; e < 2; e++) { for (const [j, n] of [[0, 'x'], [1, 'y'], [2, 'z']]) tp[i * 6 + e * 3 + j] = cr(a.p[e][n], b.p[e][n], c.p[e][n], d.p[e][n], t); ta[i * 4 + e * 2] = e; ta[i * 4 + e * 2 + 1] = age; tk[i * 2 + e] = k_; } }
    for (const n of ['position', 'q', 'k']) tg.attributes[n].needsUpdate = true;
  };

  // ---- aloni e luce
  const c = document.createElement('canvas'); c.width = c.height = 64; { const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.18, 'rgba(255,255,255,.45)'); g.addColorStop(.5, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
  const soft = new THREE.CanvasTexture(c), halo = () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); s.visible = false; group.add(s); return s; };
  const gem = halo(), blade = halo(), arm = [halo(), halo(), halo()], flash = halo(), light = new THREE.PointLight(0xa040ff, 0, 4.5, 1.7); group.add(light);
  const shine = (s, p, color, k, size) => { s.visible = k > .01; if (s.visible) { s.position.copy(p); s.material.color.copy(color).multiplyScalar(k); s.scale.setScalar(size); } };

  // ---- lampi: spezzate rifatte di continuo, rivolte verso la camera
  const NB = 7, SEG = 7, bolts = Array.from({ length: NB }, () => { const g = new THREE.BufferGeometry(), ix = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG + 1) * 6), 3)); for (let i = 0; i < SEG; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(ix); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ ...add })); m.frustumCulled = false; m.visible = false; group.add(m); return { m, wait: 0 }; });
  const eye = V(), side = V(), dir = V(), pt = V(), jag = (m, a, b, amp, w) => { const p = m.geometry.attributes.position; side.crossVectors(dir.copy(b).sub(a), pt.copy(eye).sub(a)).normalize(); for (let i = 0; i <= SEG; i++) { const u = i / SEG, k = i && i < SEG ? amp : 0, ww = w * Math.sin((.12 + .88 * (1 - u)) * Math.PI / 2); pt.copy(a).lerp(b, u).add(V((Math.random() - .5) * k, (Math.random() - .5) * k, (Math.random() - .5) * k)); p.setXYZ(i * 2, pt.x + side.x * ww, pt.y + side.y * ww, pt.z + side.z * ww); p.setXYZ(i * 2 + 1, pt.x - side.x * ww, pt.y - side.y * ww, pt.z - side.z * ww); } p.needsUpdate = true; };

  // ---- scintille
  const NS = 110, sp = new Float32Array(NS * 3), sc = new Float32Array(NS * 4), sg = new THREE.BufferGeometry(), S = Array.from({ length: NS }, () => ({ p: V(0, -9, 0), v: V(), life: 0, max: 1, g: 0, c: PINK })); let nextS = 0, drip = 0;
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('col', new THREE.BufferAttribute(sc, 4));
  const points = new THREE.Points(sg, new THREE.ShaderMaterial({ ...add, uniforms: { px: { value: 1 } }, vertexShader: 'uniform float px;attribute vec4 col;varying vec4 vC;void main(){vC=col;vec4 m=modelViewMatrix*vec4(position,1.);gl_PointSize=clamp(col.a*px/-m.z,1.5,40.);gl_Position=projectionMatrix*m;}', fragmentShader: 'varying vec4 vC;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC.rgb*(exp(-r*r*5.)+exp(-r*r*40.)*1.2)*step(r,1.),1.);}' })); points.frustumCulled = false; group.add(points);
  const spark = (p, vel, life, g, col) => { const s = S[nextS = (nextS + 1) % NS]; s.p.copy(p); s.v.copy(vel); s.life = s.max = life; s.g = g; s.c = col; };

  // ---- crepe: un disegno ramificato, scuro sul pavimento e acceso nel fondo
  const cracks = new THREE.Group(); cracks.visible = false; group.add(cracks); let crackGlow;
  { const draw = (w, style, blur) => { let seed = 8; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, k = document.createElement('canvas'); k.width = k.height = 512; const x = k.getContext('2d'); x.translate(256, 256); x.strokeStyle = x.shadowColor = style; x.shadowBlur = blur; x.lineCap = 'round';
      const go = (px, py, a, len, wide, depth) => { for (let i = 0; i < len; i++) { a += (r() - .5) * .95; const s = 12 + r() * 16, nx = px + Math.cos(a) * s, ny = py + Math.sin(a) * s; x.lineWidth = Math.max(.6, wide * (1 - i / len)) * w; x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke(); px = nx; py = ny; if (depth && r() < .55) go(px, py, a + (r() < .5 ? -1 : 1) * (.5 + r() * .7), 2 + r() * 4, wide * .55, depth - 1); } };
      for (let i = 0; i < 11; i++) go(0, 0, i / 11 * PI2 + r() * .4, 6 + r() * 5, 5.5, 2); const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; return t; };
    const plane = new THREE.PlaneGeometry(2.5, 2.5).rotateX(-Math.PI / 2), dark = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: draw(1, '#060407', 0), transparent: true, depthWrite: false, opacity: .9 })); crackGlow = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ ...add, map: draw(.4, '#c050ff', 14) })); dark.position.y = .006; crackGlow.position.y = .009; dark.renderOrder = -2; crackGlow.renderOrder = -1; cracks.add(dark, crackGlow); cracks.userData.dark = dark; }

  // ---- buco nero: sfera che copre tutto, anello di luce attorno, disco che gira inclinato
  const hole = new THREE.Group(), hk = { value: 0 }; hole.visible = false; group.add(hole); const RH = .19;
  hole.add(new THREE.Mesh(new THREE.SphereGeometry(RH, 32, 20), new THREE.MeshBasicMaterial({ color: 0 })));
  const lens = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...add, depthTest: false, uniforms: { time, hk }, vertexShader: VERT, fragmentShader: `uniform float time,hk;varying vec2 vU;${NOISE}void main(){float r=length(vU),a=atan(vU.y,vU.x),w=n(vec2(a*2.5+sin(a)*2.,r*9.-time*1.5));
      float ring=exp(-pow((r-.208)/.013,2.))*1.5,soft=smoothstep(.19,.21,r)*exp(-(r-.2)*7.)*(.25+.45*w);vec3 c=mix(vec3(.75,.25,1.),vec3(1.,.2,.2),smoothstep(-.6,.8,sin(a+time*.7)+vU.y));
      float ray=pow(max(0.,1.-abs(vU.x*.35+vU.y-.0)*9.),3.)*exp(-r*2.6)*.35*smoothstep(.2,.26,r);gl_FragColor=vec4((c*(ring+soft)+vec3(1.,.75,1.)*ring*.55+vec3(.5,.25,1.)*ray)*hk*smoothstep(1.,.6,r),1.);}` })); hole.add(lens); lens.renderOrder = 3;
  const disk = new THREE.Mesh(new THREE.RingGeometry(RH * 1.1, .95, 96, 4), new THREE.ShaderMaterial({ ...add, uniforms: { time, hk }, vertexShader: 'varying vec2 vU;void main(){vU=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform float time,hk;varying vec2 vU;${NOISE}void main(){float r=length(vU),a=atan(vU.y,vU.x),s=a+3.5/(r+.25)-time*(2.6/(r+.3));vec2 p=vec2(cos(s),sin(s))*2.2;
      float f=n(p+vec2(r*24.,0.))*.6+n(p*2.3+vec2(r*52.,3.))*.5,g=smoothstep(.21,.27,r)*pow(max(0.,1.-(r-.22)/.72),1.7)*(.22+1.35*f*f),ln=exp(-pow((r-.36)/.016,2.))+exp(-pow((r-.52)/.012,2.))*.8+exp(-pow((r-.72)/.01,2.))*.5;
      vec3 c=mix(vec3(1.,.32,.2),vec3(.55,.2,1.),smoothstep(.3,.75,r+.25*sin(a*2.-time)));gl_FragColor=vec4((c*(g*1.5+ln*(.3+.6*f))+vec3(1.,.8,.75)*pow(g,3.)*.35)*hk,1.);}` })); disk.rotation.set(-Math.PI / 2 + .24, .12, 0); hole.add(disk);

  // ---- anello che si allarga sul pavimento
  const rr = { value: 0 }, rk = { value: 0 }, ring = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...add, uniforms: { time, rr, rk }, vertexShader: VERT, fragmentShader: `uniform float time,rr,rk;varying vec2 vU;${NOISE}void main(){float r=length(vU)*2.3,a=atan(vU.y,vU.x);vec2 q=vec2(cos(a),sin(a));float w=n(q*3.+vec2(time*.8,-time*.5))*.7+n(q*8.-vec2(time*1.3,0.))*.5,d=r-rr-(w-.6)*.07;
      float line=exp(-pow(d/.022,2.))*1.5+exp(-pow((d+.07)/.012,2.))*.7*w+exp(-pow((d-.055)/.01,2.))*.6*w,flame=exp(-abs(d)*11.)*(.25+.6*w)+smoothstep(.0,-.9,d)*step(d,0.)*0.+exp(-pow(max(0.,-d)/.45,2.))*step(d,0.)*.16*w;
      vec3 c=mix(vec3(.62,.2,1.),vec3(1.,.22,.12),smoothstep(-.4,.7,sin(a*2.+time*1.2)+w*.8-.3));gl_FragColor=vec4((c*(line+flame)+vec3(1.,.85,.95)*pow(line,2.)*.25)*rk*smoothstep(2.3,2.05,r),1.);}` })); ring.position.y = .02; ring.visible = false; group.add(ring);

  const tip = V(), heel = V(), top = V(), hand = V(), elbow = V(), center = V(), impact = V(), a = V(), b = V(), tint = new THREE.Color(); let was = '', wasT = 0, stay = null, flashK = 0;
  const strike = () => { impact.copy(v.point(.33, .2, a)); impact.y = 0; stay = v.current; flashK = 1; for (let i = 0; i < 46; i++) { const an = Math.random() * PI2, s = .5 + Math.random() * 2.2; spark(a.set(impact.x, .05, impact.z), b.set(Math.cos(an) * s, .8 + Math.random() * 2.6, Math.sin(an) * s), .35 + Math.random() * .6, 6, Math.random() < .3 ? WHITE : Math.random() < .5 ? PINK : PURPLE); } };
  return { group,
    update(dt, camera) {
      time.value += dt; const move = v.current, t = v.t, m = TIMES[move] || {}, jump = move !== was || t < wasT - .2; if (jump) { hist.forEach((s) => { s.k = 0; }); stay = null; }
      if (m.hit && t >= m.hit && (wasT < m.hit || jump) && t < m.hit + .3) strike(); was = move; wasT = t;
      if (camera) group.worldToLocal(camera.getWorldPosition(eye));
      const glow = m.glow ? m.glow(t) : 0, red = m.red ? m.red(t) : 0, flick = .88 + .12 * Math.sin(time.value * 31) * Math.sin(time.value * 17.3); tint.copy(PURPLE).lerp(RED, red * .85);
      v.point(.33, .215, tip); v.point(.42, .02, top); v.point(.18, .05, heel); v.point(.3, .08, center); v.glow(a.set(1, 1 - red * .55, 1 - red * .45) && new THREE.Color(1 + red * .5, 1 - red * .5, 1 - red * .4), 1.3 + .15 * Math.sin(time.value * 2) + glow * 2.6 * flick);
      const [k, force, colA, colB, life, wide] = m.trail ? m.trail(t) : [0, 0, PINK, PURPLE, .3, .6]; near.value.copy(colA); far.value.copy(colB); trail(dt, a.copy(tip).lerp(v.point(.05, 0, b), wide), tip.clone().add(b.copy(tip).sub(v.point(.1, 0, elbow)).multiplyScalar(.05)), k * force, life);
      shine(gem, top, tint, .35 + glow * .75 * flick, .22 + glow * .25); shine(blade, center, tint, glow * .32 * flick * (m.hit && t > m.hit ? .35 : 1), .9); flashK = Math.max(0, flashK - dt * 3.2); shine(flash, a.copy(impact).setY(.12), PINK, flashK * flashK * .8, 1.3);
      const burn = m.arm ? m.arm(t) : 0; v.bone('handR', hand); v.bone('farmR', elbow); arm.forEach((s, i) => shine(s, a.copy(hand).lerp(elbow, i * .38), tint, burn * (.8 - i * .2) * flick, .3 - i * .04));
      // lampi attorno all'ascia e all'avambraccio
      const zap = m.bolts ? m.bolts(t) : 0; bolts.forEach((q, i) => { q.m.visible = zap > .05 && Math.random() < .35 + zap * .55; if (!q.m.visible) return; if ((q.wait -= dt) <= 0) { q.wait = .03 + Math.random() * .05; q.m.material.color.copy(i % 3 ? tint : WHITE).multiplyScalar(.6 + zap * .7);
        if (i < 5) { a.copy(i % 2 ? tip : top).lerp(center, Math.random()); b.copy(a).add(V((Math.random() - .5) * .55, (Math.random() - .3) * .5, (Math.random() - .5) * .55)); } else { a.copy(hand).lerp(elbow, Math.random() * .5); b.copy(a).lerp(center, .7).add(V((Math.random() - .5) * .15, (Math.random() - .5) * .15, .06)); } jag(q.m, a, b, .1, .005 + zap * .004); } });
      // scintille: qualcuna cade sempre dall'ascia accesa
      drip += dt * (2 + glow * 46 + k * 60); while (drip > 1) { drip -= 1; a.copy(tip).lerp(heel, Math.random()); spark(a, b.set((Math.random() - .5) * .5, .1 + Math.random() * .5, (Math.random() - .5) * .5), .35 + Math.random() * .5, .4, Math.random() < .5 && red > .3 ? RED : Math.random() < .5 ? PINK : PURPLE); }
      const pull = m.hole ? m.hole(t) : 0;
      S.forEach((s, i) => { if (s.life > 0) { s.life -= dt; s.v.y -= s.g * dt; if (pull > .05) { a.copy(hole.position).sub(s.p); const l = Math.max(.15, a.length()); s.v.addScaledVector(a, 9 * pull * dt / l); } s.p.addScaledVector(s.v, dt); if (s.p.y < .01) { s.p.y = .01; s.v.y *= -.3; s.v.x *= .7; s.v.z *= .7; } } const u = Math.max(0, s.life / s.max); sp.set([s.p.x, s.p.y, s.p.z], i * 3); sc.set([s.c.r * u, s.c.g * u, s.c.b * u, u > 0 ? .022 + .02 * (i % 3) : 0], i * 4); });
      sg.attributes.position.needsUpdate = sg.attributes.col.needsUpdate = true; points.material.uniforms.px.value = (typeof innerHeight === 'number' ? innerHeight * Math.min(2, devicePixelRatio || 1) : 900) * 1.6;
      const ck = stay === move && m.cracks ? m.cracks(t) : 0; cracks.visible = ck > .01; if (cracks.visible) { cracks.position.set(impact.x, 0, impact.z); const gr = clamp((t - m.hit) * 9, .25, 1) * (move === 'slam' ? 1 : .6); cracks.scale.setScalar(gr); cracks.userData.dark.material.opacity = ck * .9; crackGlow.material.color.copy(PINK).multiplyScalar(ck * (.14 + .8 * Math.exp(-(t - m.hit) * 2) + (m.ring ? m.ring(t)[1] * .16 : 0))); }
      hole.visible = pull > .01 && stay === move; if (hole.visible) { hole.position.set(impact.x + .04, .36, impact.z + .12); hole.scale.setScalar(.12 + .88 * pull); hk.value = Math.min(1.1, pull * 3); if (camera) { camera.getWorldQuaternion(lens.quaternion); hole.updateWorldMatrix(true, false); } }
      const [grow, rkk] = m.ring && stay === move ? m.ring(t) : [0, 0]; ring.visible = rkk > .01; if (ring.visible) { ring.position.set(impact.x, .02, impact.z); rr.value = .2 + 1.25 * (1 - (1 - grow) ** 3) + .12 * clamp((t - 3.3) / 1, 0, 1); rk.value = rkk; }
      light.color.copy(tint).lerp(PINK, flashK * .5); light.position.copy(hole.visible ? hole.position : rkk > .05 ? a.copy(impact).setY(.35) : flashK > .1 ? a.copy(impact).setY(.3) : center); light.intensity = .06 + glow * 1.1 * flick + flashK * 3.2 + pull * 3 + rkk * 1.6 + k * force * 1.1;
    } };
}

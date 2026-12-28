// Effetti delle mosse del Voidblade: scia del fendente, fulmine sulla lama, buco nero davanti alla punta, crepe dell'evocazione.
// createVoidFx(scene, knight) -> { update(dt, move, t) }. Sono solo effetti a schermo: non stanno nel .glb.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, { smoothstep, clamp } = THREE.MathUtils;
const window_ = (t, a, b, c, d) => smoothstep(t, a, b) * (1 - smoothstep(t, c, d));
const additive = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

export function createVoidFx(scene, knight) {
  // scie: le ultime posizioni di un tratto della lama (una per il cavaliere, una per l'avatar)
  const N = 14;
  const ribbon = () => {
    const g = new THREE.BufferGeometry(), tp = new Float32Array(N * 6), tc = new Float32Array(N * 6), ix = [], hist = [];
    for (let i = 0; i < N - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute('position', new THREE.BufferAttribute(tp, 3)); g.setAttribute('color', new THREE.BufferAttribute(tc, 3)); g.setIndex(ix);
    const mesh = new THREE.Mesh(g, Object.assign(additive(0xffffff), { vertexColors: true })); mesh.frustumCulled = false; scene.add(mesh);
    return { clear: () => { hist.length = 0; }, draw(a, b, on) { hist.unshift([a.clone(), b.clone()]); hist.length = Math.min(hist.length, N); mesh.visible = on > .001;
      for (let i = 0; i < N; i++) { const [p, q] = hist[Math.min(i, hist.length - 1)], k = on * (1 - i / (N - 1)) ** 1.5; tp.set([p.x, p.y, p.z, q.x, q.y, q.z], i * 6); tc.set([.03 * k, 0, .004 * k, .17 * k, .008 * k, .022 * k], i * 6); }
      g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; } };
  };
  const trail = ribbon(), big = ribbon();
  // fulmine: spezzata rifatta di continuo dal cielo alla punta
  const bolts = Array.from({ length: 4 }, (_, i) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), additive(i ? 0xff2a48 : 0xffd8dc)); m.frustumCulled = false; scene.add(m); return m; });
  const boltLight = new THREE.PointLight(0xff2a48, 0, 7, 1.6); scene.add(boltLight);
  const jagged = (a, b, n, jit) => Array.from({ length: n + 1 }, (_, i) => { const p = a.clone().lerp(b, i / n); if (i && i < n) p.add(V((Math.random() - .5) * jit, (Math.random() - .5) * jit * .4, (Math.random() - .5) * jit)); return p; });
  const shape = (mesh, pts, r) => { mesh.geometry.dispose(); const path = new THREE.CurvePath(); for (let i = 0; i < pts.length - 1; i++) path.add(new THREE.LineCurve3(pts[i], pts[i + 1])); mesh.geometry = new THREE.TubeGeometry(path, (pts.length - 1) * 2, r, 3, false); };
  // buco nero: sfera, anello di accrescimento e detriti
  const hole = new THREE.Group(); scene.add(hole);
  hole.add(new THREE.Mesh(new THREE.SphereGeometry(.2, 24, 16), new THREE.MeshBasicMaterial({ color: 0x000000 })));
  const ringU = { uT: { value: 0 } };
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.ShaderMaterial({ uniforms: ringU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vU;void main(){vU=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float uT;varying vec2 vU;void main(){float r=length(vU),a=atan(vU.y,vU.x);float s=.55+.45*sin(a*3.-uT*7.+r*26.)*sin(a*5.-uT*4.-r*14.);
      float g=exp(-pow((r-.31)/.035,2.))*1.6+smoothstep(.95,.33,r)*smoothstep(.27,.34,r)*s;gl_FragColor=vec4(vec3(1.,.07,.13)*g*.55+vec3(1.,.7,.65)*pow(g,4.)*.03,1.);}` }));
  hole.add(ring);
  const rocks = Array.from({ length: 14 }, (_, i) => { const m = new THREE.Mesh(new THREE.TetrahedronGeometry(.025 + (i % 4) * .008), new THREE.MeshStandardMaterial({ color: 0x2a1a1e, emissive: 0x30040a, flatShading: true })); scene.add(m); return m; });
  const holeLight = new THREE.PointLight(0xff2a48, 0, 5, 1.6); hole.add(holeLight);
  // crepe a terra
  const cracks = new THREE.Group(); scene.add(cracks); const crackMat = additive(0xff2a48);
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 9; i++) {
    let a = i / 9 * PI * 2 + rnd() * .4, p = V(0, .006, 0); const pts = [p.clone()];
    for (let k = 0; k < 5; k++) { a += (rnd() - .5) * 1.1; p.add(V(Math.cos(a) * (.1 + rnd() * .12), 0, Math.sin(a) * (.1 + rnd() * .12))); pts.push(p.clone()); }
    for (let k = 0; k < 5; k++) { const d = pts[k + 1].clone().sub(pts[k]), m = new THREE.Mesh(new THREE.PlaneGeometry(d.length() * 1.05, .022 * (1 - k / 5) + .004), crackMat); m.position.copy(pts[k]).add(pts[k + 1]).multiplyScalar(.5); m.rotation.set(-PI / 2, 0, -Math.atan2(d.z, d.x)); cracks.add(m); }
  }
  // il vortice nella mano sinistra dell'avatar
  const palm = hole.clone(true); palm.remove(palm.children[palm.children.length - 1]); scene.add(palm);
  const flare = new THREE.Mesh(new THREE.ConeGeometry(.32, .55, 18, 1, true).translate(0, .275, 0), additive(0x60081a)); flare.visible = false; scene.add(flare);
  const tip = V(), base = V(), at = V(), impact = V(); let time = 0, prevT = 0, prevMove = '';
  return {
    update(dt, move, t, titan) {
      time += dt; ringU.uT.value = time; if (move !== prevMove || t < prevT) { trail.clear(); big.clear(); } prevMove = move; prevT = t;
      knight.group.updateMatrixWorld(true); knight.tip(tip); knight.tip(base, .8);
      const swing = move === 'slash' ? window_(t, .6, .68, 1.0, 1.35) : move === 'slam' ? window_(t, .82, .86, 1.0, 1.25) : 0;
      trail.draw(base, tip, swing);
      const tall = titan?.group.visible; if (tall) { titan.group.updateMatrixWorld(true); big.draw(titan.tip(V(), .72), titan.tip(V(), 1.13), swing * .38); } else big.draw(tip, tip, 0);
      const zap = move === 'lightning' ? window_(t, .85, .95, 2.1, 2.4) : 0, flick = Math.random();
      for (const [i, m] of bolts.entries()) {
        m.visible = zap > .05 && (i === 0 || flick > .2 * i); if (!m.visible) continue;
        if (i < 2) shape(m, jagged(V(tip.x + .3, 7, tip.z - .4), tip, 11, i ? .7 : .4), (i ? .008 : .018) * zap);
        else { const from = knight.tip(V(), .2 + Math.random() * .9); shape(m, jagged(from, from.clone().add(V((Math.random() - .5) * 1.2, (Math.random() - .3) * .8, (Math.random() - .5) * .8)), 5, .2), .006 * zap); }
      }
      boltLight.intensity = zap * (8 + flick * 14); boltLight.position.copy(tip);
      const pull = move === 'blackhole' ? window_(t, .75, 1.3, 2.4, 2.9) : 0;
      hole.visible = pull > .01; knight.tip(at, 1.7); hole.position.copy(at); hole.scale.setScalar(.15 + pull * .4); ring.rotation.set(-.35, .15, -time * .8); holeLight.intensity = pull * 6;
      palm.visible = !!(tall && pull > .01); if (palm.visible) { titan.hand.getWorldPosition(palm.position).add(V(0, .05, .35)); palm.scale.setScalar(pull * 1.7); }
      rocks.forEach((m, i) => { m.visible = hole.visible; const k = (time * .45 + i / 14) % 1, a = i * 2.4 + time * 2 + k * 5, r = (1 - k) * .85 + .2; m.position.set(Math.cos(a) * r, Math.sin(i * 3.1) * .3 * (1 - k), Math.sin(a) * r * .6).add(at); m.rotation.set(a, a * 1.3, 0); m.scale.setScalar(pull); });
      const crack = move === 'summon' ? window_(t, .9, 1.2, 3.0, 3.8) : 0, hit = move === 'slam' ? window_(t, .95, 1.0, 2.0, 2.7) : 0;
      cracks.visible = crack > .01 || hit > .01; crackMat.opacity = Math.max(crack, hit);
      if (hit > .01) { if (t < 1.9) { if (tall) titan.tip(impact); else knight.tip(impact); cracks.position.set(impact.x, 0, impact.z); }   // le crepe restano dov'e' caduto il colpo
        cracks.scale.setScalar((tall ? 2 : 1) * clamp((t - .95) * 8, .2, 1)); }
      else if (crack > .01) { knight.bones.handL.getWorldPosition(impact); cracks.position.set(impact.x, 0, impact.z); cracks.scale.setScalar(clamp((t - .9) * 2.5, .2, 1)); }
      // sassi che saltano e vampata nel punto dello schianto
      const burst = move === 'slam' ? clamp((t - .97) / .9, 0, 1) : 0, flying = burst > 0 && burst < 1;
      if (flying) rocks.forEach((m, i) => { const a = i * 2.4, r = (.2 + burst * (1 + (i % 3) * .4)) * (tall ? 1.4 : .7); m.visible = true; m.position.set(impact.x + Math.cos(a) * r, Math.max(.03, Math.sin(burst * PI) * (.4 + (i % 4) * .22) * (tall ? 1.4 : .8)), impact.z + Math.sin(a) * r); m.rotation.set(burst * 7 + i, i, 0); m.scale.setScalar((tall ? 3.2 : 1.6) * (1 - burst * .5)); });
      flare.visible = flying && burst < .5; if (flare.visible) { flare.position.set(impact.x, .02, impact.z); flare.scale.setScalar((tall ? 2 : 1) * (.3 + burst * 2)); flare.material.opacity = (1 - burst * 2) * .7; }
    },
  };
}

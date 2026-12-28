// Scintille, sangue e suoni dell'arena. Tutto procedurale: nessun file da scaricare.
import * as THREE from 'three';

export function createSparks(scene, N = 110) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(.0075, .0075, 1), new THREE.MeshBasicMaterial({ fog: false }), N); mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(mesh);
  const list = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, hot: true })), o = new THREE.Object3D(), c = new THREE.Color(); let next = 0;
  const flash = new THREE.PointLight(0xffc27a, 0, 5, 1.8); scene.add(flash); o.scale.setScalar(0); o.updateMatrix(); for (let i = 0; i < N; i++) { mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, c.set(0xffffff)); }
  const put = (at, vx, vy, vz, life, hot) => { const s = list[next]; next = (next + 1) % N; s.p.copy(at); s.v.set(vx, vy, vz); s.life = s.max = life; s.hot = hot; }, r = (k) => (Math.random() - .5) * 2 * k;
  return {
    metal(at, n) { flash.position.copy(at); flash.intensity = 7; for (let i = 0; i < n; i++) { const k = 1 + Math.random() * 4; put(at, r(k), Math.random() * k * .9, r(k), .18 + Math.random() * .4, true); } },
    blood(at, yaw, n) { for (let i = 0; i < n; i++) { const k = .6 + Math.random() * 2.4; put(at, Math.sin(yaw) * k + r(.9), .2 + Math.random() * 1.7, Math.cos(yaw) * k + r(.9), .4 + Math.random() * .5, false); } },
    update(dt) {
      flash.intensity *= Math.exp(-dt * 22); if (!dt) return; let any = false;
      list.forEach((s, i) => { if (s.life <= 0) return; any = true; s.life -= dt; s.v.y -= 9 * dt; s.p.addScaledVector(s.v, dt); if (s.p.y < .012) { s.p.y = .012; s.v.multiplyScalar(s.hot ? .5 : 0); s.v.y *= -.5; }
        const k = Math.max(0, s.life / s.max); o.position.copy(s.p); o.lookAt(s.p.x + s.v.x, s.p.y + s.v.y + 1e-4, s.p.z + s.v.z); o.scale.set(k > 0 ? (s.hot ? .6 + k * .5 : 1.1) : 0, k > 0 ? (s.hot ? .6 + k * .5 : 1.1) : 0, k > 0 ? .012 + s.v.length() * (s.hot ? .022 : .014) : 0); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
        mesh.setColorAt(i, s.hot ? c.setRGB(2.4 * k + .5, 1.3 * k * k + .12, .5 * k * k * k) : c.setRGB(.11, .004, .004)); });
      if (any) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    },
  };
}

export function createSounds() {
  let ctx = null, out = null, noise = null, on = true;
  const env = (node, t, peak, dur) => { const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + dur); node.connect(g).connect(out); };
  const hiss = (t, dur, f0, f1, Q_, peak) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.Q.value = Q_; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); s.connect(f); env(f, t, peak, dur); s.start(t, Math.random()); s.stop(t + dur + .05); };
  const tone = (t, type, f0, f1, dur, peak) => { const s = ctx.createOscillator(); s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(f1, t + dur); env(s, t, peak, dur); s.start(t); s.stop(t + dur + .05); };
  const ready = () => on && ctx?.state === 'running';
  return {
    unlock() { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; if (!ctx) { ctx = new AC(); out = ctx.createGain(); out.gain.value = .5; const comp = ctx.createDynamicsCompressor(); out.connect(comp).connect(ctx.destination); noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } if (ctx.state !== 'running') ctx.resume(); },
    toggle() { on = !on; return on; },
    swing(wait, hard) { if (ready()) hiss(ctx.currentTime + wait, hard ? .34 : .24, hard ? 260 : 480, hard ? 900 : 1500, 1.1, hard ? .5 : .34); },
    clang(hard) { if (!ready()) return; const t = ctx.currentTime, b = (hard ? 640 : 880) * (.92 + Math.random() * .16); for (const [m, p, d] of [[1, .16, .9], [1.52, .12, .7], [2.31, .1, .5], [3.47, .07, .35], [5.1, .05, .2]]) tone(t, 'triangle', b * m, b * m * .992, d, p); hiss(t, .09, 5200, 2600, .7, .5); },
    thud(hard) { if (!ready()) return; const t = ctx.currentTime; tone(t, 'sine', hard ? 130 : 165, 46, hard ? .3 : .2, .8); hiss(t, .13, 900, 260, .8, .45); },
  };
}

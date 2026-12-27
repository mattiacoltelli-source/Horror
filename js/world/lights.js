// Torcia del giocatore + pool fisso di 2 luci puntiformi che seguono le lampade vicine
// (numero di luci costante: nessuna ricompilazione shader, buono per mobile).
import * as THREE from 'three';
import { LAMPS } from './tunnel.js';

export function createLights(scene, camera) {
  const hemi = new THREE.HemisphereLight(0x1a2230, 0x0a0806, 0.35); scene.add(hemi);

  const torch = new THREE.SpotLight(0xfff1d6, 32, 26, 0.55, 1, 1.8);
  // Recess the virtual source: near walls no longer sit in the singular,
  // overbright end of the falloff. Keep the existing light/shadow budget.
  torch.position.set(0.12, -0.1, 0.55);
  torch.target.position.set(0, 0, -4);
  camera.add(torch, torch.target);
  scene.add(camera);

  const pool = [0, 1].map(() => {
    const l = new THREE.PointLight(0xaec8ff, 0, 11, 1.8);
    scene.add(l);
    return l;
  });

  const mk = (x, y, z, i) => ({ x, y, z, i, base: 1, flick: 0, kill: false, level: 1, t: Math.random() * 10 });
  let lamps = LAMPS.map((z, i) => mk(0, 2.95, z, i));
  const bakedFields=new Set();
  const dummy = new THREE.Vector3();
  let fading = null, curColor = 0xaec8ff, poolGain = 1, flashlightOn = true, torchLevel = 1, battery = 1, killT = 0, stutterT = 0, nextStutter = 25 + Math.random() * 25;

  const api = {
    override: null,
    torch,
    lamps,
    registerBaked(field) { bakedFields.add(field); return field; },
    setTorch(v) { flashlightOn = v; },
    // tinta della stanza: colore di nebbia/fondo e luce ambiente (ogni stanza ha il suo colore)
    // over: secondi di sfumatura (varchi senza stacco: la tinta non deve scattare sulla soglia); density: nebbia da raggiungere insieme
    grade({ fog, hemi: h, density, over = 0 }) {
      fading = null;
      if (over > 0 && scene.fog && fog != null && h) { fading = { t: 0, over, d0: scene.fog.density, d1: density ?? scene.fog.density, sky: !!scene.background?.isColor, c: [[scene.fog.color, fog], [hemi.color, h[0]], [hemi.groundColor, h[1]]].map(([c, to]) => [c, c.clone(), new THREE.Color(to)]), i0: hemi.intensity, i1: h[2] }; return; }
      if (density != null) scene.fog.density = density;
      if (fog != null) { scene.fog.color.setHex(fog); if (scene.background?.isColor) scene.background.setHex(fog); } if (h) { hemi.color.setHex(h[0]); hemi.groundColor.setHex(h[1]); hemi.intensity = h[2]; }
    },
    // cambia stanza: nuove posizioni delle lampade [[x,y,z],...]
    setLamps(list, gain = 1, color = 0xaec8ff) { lamps = list.map(([x, y, z], i) => mk(x, y, z, i)); api.lamps = lamps; poolGain = gain; curColor = color; pool.forEach((l) => l.color.setHex(color)); },
    // lampada in piu' per l'anteprima di una stanza vista da un varco (la sua luce vera, prima di entrarci); sparisce al prossimo setLamps
    addLamp(x, y, z, color = null) { const L = mk(x, y, z, lamps.length); L.mode = 'pulse'; L.col = color; lamps.push(L); return L; },
    dropLamp(L) { const i = lamps.indexOf(L); if (i >= 0) lamps.splice(i, 1); },
    // la torcia si spegne per `dur` secondi (poi torna, un po' più debole)
    torchKill(dur, drain = 0.12) { killT = dur; battery = Math.max(0.45, battery - drain); },
    torchStutter(dur = 0.4) { stutterT = dur; },
    // steady is reserved for sources that must never flicker (chapel candles).
    // Other lamp modes retain their existing random filament behaviour.
    lamp(i, mode, dur = 1) { const L = lamps[i]; if (!L) return; L.mode = mode; L.modeT = dur; L.modeT0 = dur; },
    update(dt, t, playerZ, px = 0) {
      if (fading) { const f = fading; f.t += dt; const k = Math.min(1, f.t / f.over), e = k * k * (3 - 2 * k); for (const [c, a, b] of f.c) c.lerpColors(a, b, e); if (f.sky && scene.background?.isColor) scene.background.copy(scene.fog.color); scene.fog.density = f.d0 + (f.d1 - f.d0) * e; hemi.intensity = f.i0 + (f.i1 - f.i0) * e; if (k >= 1) fading = null; }
      // batteria: cala lentamente (mai sotto 0.45: non si resta al buio per sempre) e dà rari singhiozzi
      battery = Math.max(0.45, battery - dt * 0.0011);
      nextStutter -= dt * (1.6 - battery);
      if (nextStutter <= 0) { stutterT = 0.15 + Math.random() * 0.35; nextStutter = 30 + Math.random() * 40; }
      let live = flashlightOn ? battery : 0;
      if (killT > 0) { killT -= dt; live = 0; }
      if (stutterT > 0) { stutterT -= dt; live *= Math.random() > 0.55 ? 0.15 : 0.9; }
      torchLevel += (live - torchLevel) * Math.min(1, dt * (live < torchLevel ? 22 : 9));
      // lieve instabilità della torcia
      const jit = 1 + Math.sin(t * 37) * 0.012 + (Math.random() - 0.5) * 0.015;
      torch.intensity = api.override != null ? api.override : 32 * torchLevel * jit;

      for (const L of lamps) {
        L.t += dt;
        let k = 1;
        if (L.mode === 'off') k = 0;
        else if (L.mode === 'steady') k = 1;
        else if (L.mode === 'ext') k = L.ext ?? 0;   // livello deciso da un evento (portale della sala, versione Alice)
        else if (L.mode === 'flicker') {
          L.modeT -= dt;
          k = (Math.sin(L.t * 60) > 0.2 ? 1 : 0.05) * (Math.random() > 0.15 ? 1 : 0);
          if (L.modeT <= 0) L.mode = 'on';
        } else if (L.mode === 'dim') {
          k = 0.66 + 0.04 * Math.sin(L.t * 2.3 + L.i * 1.7);   // due terzi della luce: lampioni accesi ma deboli
        } else if (L.mode === 'pulse') {
          // lampadina che respira: onda lenta + tremolio, ogni tanto un calo breve (filamento che cede)
          if (L.dip > 0) { L.dip -= dt; k = 0.12 + Math.random() * 0.1; }
          else { k = 0.62 + 0.26 * Math.sin(L.t * 1.9 + L.i * 2.1) + 0.07 * Math.sin(L.t * 7.3 + L.i) + 0.03 * Math.sin(L.t * 51); if (Math.random() < dt * 0.22) L.dip = 0.07 + Math.random() * 0.16; }
        } else {
          // lampade vecchie: leggero ronzio, rari sfarfallii casuali
          k = 0.9 + Math.sin(L.t * 3.1 + L.i) * 0.03;
          if (Math.random() < 0.0008) { L.mode = 'flicker'; L.modeT = 0.25 + Math.random() * 0.4; }
        }
        if (L.broken && L.mode !== 'off') {   // lampione guasto: a raffiche si spegne e riparte
          L.bt = (L.bt ?? 1) - dt;
          if (L.bt <= 0) { L.burst = !L.burst; L.bt = L.burst ? .2 + Math.random() * .9 : (.7 + Math.random() * 2.6) / L.broken; }
          if (L.burst) k *= Math.sin(L.t * 47) + Math.random() > .55 ? 1.05 : .05;
        }
        L.level = k;
      }
      // assegna le 2 luci alle lampade più vicine al giocatore
      const order = [...lamps].sort((a, b) => Math.hypot(a.x - px, a.z - playerZ) - Math.hypot(b.x - px, b.z - playerZ));
      for (let i = 0; i < pool.length; i++) {
        const L = order[i];
        if (L) {
          // Lower the virtual fill below the fixture, compensating its power
          // so the floor keeps its original illumination. Darker medical-room
          // ceilings soften the upward spill. No shadow maps or new lights.
          const drop=Math.min(.45,Math.max(0,L.y)*.2),height=L.y-drop;
          pool[i].position.set(L.x,height,L.z); api.mapPoint?.(pool[i].position);
          const gain=L.y>0?Math.pow(height/L.y,1.8):1;
          pool[i].intensity=14*poolGain*L.level*gain*(L.base??1);pool[i].color.setHex(L.col??curColor);
        } else pool[i].intensity = 0;
      }
      for (const L of lamps) if (L.mesh) { L.mesh.userData.setGlow?.(L.level); }
      for (const field of bakedFields) field.sync(lamps,curColor);
    },
  };
  return api;
}

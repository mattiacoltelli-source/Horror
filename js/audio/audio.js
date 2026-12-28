// Audio procedurale (Web Audio): nessun file da scaricare, avvio dopo il tap dell'utente.
// Ambiente: rumore a bassa frequenza + ronzio elettrico + gocce; eventi: passi, battito, impatto sul vetro.
import * as THREE from 'three';
import { createAmbientCue } from './ambience.js';
import { createHallPressure } from './hall.js';
import { createMemoryMotif } from './motif.js';
import { createBlackSunAudio } from './black-sun.js';
import { createCollapseAudio } from './collapse.js';
import { createSmokeBreathAudio } from './smoke-breath.js';
import { createPortalAudio } from './hall-portal.js';
import { createPacmanAudio } from './pacman.js';
import { createVortexAudio } from './vortex.js';
import { createTensionLayer } from './tension-layer.js';

// Acustica per stanza: quanto riverbero, quanto scuro e quanto grave l'ambiente. Chiave sconosciuta = profilo di base.
const ROOMS = {
  base: { send: 0.35, verb: 2400, amb: 220 },
  tunnel: { send: 0.32, verb: 2100, amb: 200 },
  cellar: { send: 0.42, verb: 1800, amb: 190 },
  ward: { send: 0.3, verb: 3800, amb: 260 },
  morgue: { send: 0.27, verb: 4200, amb: 250 },
  warehouse: { send: 0.5, verb: 2200, amb: 170 },
  tower: { send: 0.45, verb: 1500, amb: 150 },
};

const vib = (p) => { try { navigator.vibrate?.(p); } catch (_) {} };   // solo Android; altrove non fa nulla

export function createAudio() {
  let ctx = null, master, amb, hum, accents, verb, verbSend, drips = null, noiseBuf, ok = false, duckLevel = 1;
  let motifScore = null, silenced = false, paused = false, tensionLayer = null, ambLP = null, reverbLP = null, shockAmp = 0, shockAt = -99, tensionAt = -99, tensionOn = false;
  const sfxBuf = {};   // suoni registrati (mp3 corti, mono): { nome: AudioBuffer }, caricati dopo il primo tocco
  const A = {
    get ready() { return ok; },
    // per chi posa suoni propri nel mondo (prova ?presenza=1)
    bus() { return ok && !silenced && !paused ? { ctx, out: master, verb: verbSend } : null; },
    get ambienceAllowed() { return ok && duckLevel > 0.5; },
    blackSun(position){return ok?createBlackSunAudio(ctx,noiseBuf,master,verbSend,position):null;},
    collapseScene(position){return ok?createCollapseAudio(ctx,noiseBuf,master,verbSend,position):null;},
    vortex(){return ok&&!silenced&&!paused?createVortexAudio(ctx,noiseBuf,master,verbSend):null;},
    portalHall(position){return ok&&!silenced&&!paused?createPortalAudio(ctx,noiseBuf,master,verbSend,position):null;},
    pacman(position){return ok&&!silenced&&!paused?createPacmanAudio(ctx,noiseBuf,master,verbSend,position):null;},
    smokeBreath(position){return ok&&!silenced&&!paused?createSmokeBreathAudio(ctx,noiseBuf,master,verbSend,position):null;},
    // A single short cloth movement, reserved for Agnese's acknowledgement.
    // Remains silent during protected/ducked scenes and never loops.
    agneseCloth(position) {
      if (!A.ambienceAllowed || silenced || paused) return null;
      const t=ctx.currentTime,s=ctx.createBufferSource(),bp=ctx.createBiquadFilter(),g=ctx.createGain(),pan=ctx.createPanner();
      s.buffer=noiseBuf;s.playbackRate.value=.68;bp.type='bandpass';bp.frequency.value=740;bp.Q.value=.55;
      pan.panningModel='equalpower';pan.refDistance=1.5;pan.rolloffFactor=1.4;pan.positionX.value=position.x;pan.positionY.value=1.2;pan.positionZ.value=position.z;
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.035,t+.09);g.gain.exponentialRampToValueAtTime(.0001,t+.43);
      s.connect(bp);bp.connect(g);g.connect(pan);pan.connect(accents);
      let live=true;s.onended=()=>{live=false;for(const node of[s,bp,g,pan])node.disconnect();};s.start(t,.3,.45);
      return {stop(){if(!live)return;live=false;try{s.stop();}catch(_){}}};
    },
    ambientCue(kind, position) { return A.ambienceAllowed ? createAmbientCue(ctx, noiseBuf, accents, kind, position) : null; },
    hallPressure() { return ok ? createHallPressure(ctx, noiseBuf, master, verbSend, () => steps) : null; },
    // Acustica della stanza e strato di tensione (pilotati da tension.js)
    setRoom(name) {
      if (!ok || !ambLP) return; const r = ROOMS[name] || ROOMS.base, t = ctx.currentTime;
      verbSend.gain.setTargetAtTime(r.send, t, 1.2); reverbLP.frequency.setTargetAtTime(r.verb, t, 1.2); ambLP.frequency.setTargetAtTime(r.amb, t, 1.2);
    },
    setTension(v) { if (!ok) return; tensionAt = ctx.currentTime; tensionOn = v > 0; if (!paused && !silenced) tensionLayer?.set(v, duckLevel > 0.5 ? 1 : 0); else tensionLayer?.set(0, 0); },
    softBeat(level) { if (ok && !paused && !silenced && duckLevel > 0.5) tensionLayer?.beat(level); },
    shock(a = 0.5) { if (!ok) return; shockAmp = Math.min(1, A.shockLevel + a); shockAt = ctx.currentTime; },
    get shockLevel() { return ok ? shockAmp * Math.exp(-Math.max(0, ctx.currentTime - shockAt) / 7) : 0; },
    // Cellula narrativa a tre note: portal/fracture/bridge/sister/agnese.
    // key evita ripetizioni nella partita; level puo' solo attenuare (0..1).
    motif(cue, options) { return motifScore?.play(cue, options) ?? null; },
    stopMotif() { motifScore?.stop(); },
    resetMotifs() { motifScore?.reset(); },
    async start() {
      if (ctx) { await ctx.resume?.(); paused = false; return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        ctx = new AC({ latencyHint: 'interactive' });
        await ctx.resume();
        paused = false;
        build();
        ok = true;
        loadSteps(); loadSfx();
      } catch (e) { console.warn('audio non disponibile', e); }
    },
    // suono registrato: A.sfx('nome', { level, loop, fade }) -> { setLevel(l, tc), stop(tc) } oppure null se non e' ancora caricato
    sfx(name, { level = 0.5, loop = false, fade = 0.4, to = null } = {}) {
      const b = sfxBuf[name]; if (!ok || !b) return null; const t = ctx.currentTime, src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = b; src.loop = loop; g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(level, t, fade / 3); src.connect(g); g.connect(to || master); if (!to) g.connect(verbSend); src.start(t);
      let dead = false; src.onended = () => { dead = true; try { g.disconnect(); } catch (_) {} };
      return { setLevel(l, tc = 0.5) { if (!dead) g.gain.setTargetAtTime(l, ctx.currentTime, tc / 3); }, stop(tc = 0.4) { if (dead) return; const n = ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0, n, tc / 3); try { src.stop(n + tc * 1.5 + 0.1); } catch (_) {} } };
    },
    suspend() { paused = true; motifScore?.stop(0); ctx?.suspend?.(); },
    resume() { paused = false; ctx?.resume?.(); },
    setListener(cam) {
      if (!ok) return;
      const L = ctx.listener, p = cam.position;
      const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
      if (L.positionX) {
        L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z;
        L.forwardX.value = fw.x; L.forwardY.value = fw.y; L.forwardZ.value = fw.z;
        L.upX.value = up.x; L.upY.value = up.y; L.upZ.value = up.z;
      } else { L.setPosition?.(p.x, p.y, p.z); L.setOrientation?.(fw.x, fw.y, fw.z, up.x, up.y, up.z); }
    },
    // abbassa ambiente + ronzio (silenzio di tensione)
    duck(level, time = 1) {
      if (!ok) return; const t = ctx.currentTime;
      duckLevel = level;
      if (level <= .5) motifScore?.stop();
      amb.gain.cancelScheduledValues(t); amb.gain.setTargetAtTime(0.5 * level, t, time / 3);
      hum.gain.cancelScheduledValues(t); hum.gain.setTargetAtTime(0.035 * level, t, time / 3);
      accents.gain.cancelScheduledValues(t); accents.gain.setTargetAtTime(level, t, time / 3);
      dripOn = level > 0.5;
    },
    step(speed = 1) {
      if (!ok) return; const t = ctx.currentTime;
      if (steps.length) {
        // campione reale (CC0): variazione di campione, intonazione e lato; leggermente ovattato e con coda di riverbero
        let i; do { i = Math.floor(Math.random() * steps.length); } while (i === lastStep && steps.length > 1); lastStep = i;
        const src = ctx.createBufferSource(); src.buffer = steps[i]; src.playbackRate.value = 0.9 + Math.random() * 0.14;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
        const g = ctx.createGain(); g.gain.value = 0.34 * (0.7 + 0.3 * speed) * (0.9 + Math.random() * 0.2);
        const pn = ctx.createStereoPanner(); pn.pan.value = (stepSide = -stepSide) * 0.12;
        src.connect(lp); lp.connect(g); g.connect(pn); pn.connect(master);
        const rs = ctx.createGain(); rs.gain.value = 0.55; g.connect(rs); rs.connect(verbSend);
        src.start(t);
        // corpo: tonfo del tallone, che dà peso al passo su un pavimento di pietra
        const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine';
        o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.14);
        og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.16 * (0.6 + 0.4 * speed), t + 0.008); og.gain.exponentialRampToValueAtTime(0.0006, t + 0.2);
        o.connect(og); og.connect(master); o.start(t); o.stop(t + 0.25);
        return;
      }
      const g = ctx.createGain(); g.gain.value = 0;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 240 + Math.random() * 140; f.Q.value = 0.9;
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.3;
      s.connect(f); f.connect(g); g.connect(master); g.connect(verbSend);
      const v = 0.22 * (0.6 + speed * 0.4);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.18);
      s.start(t, Math.random() * 1.5, 0.25);
      // grana di ghiaia
      const g2 = ctx.createGain(); const f2 = ctx.createBiquadFilter(); f2.type = 'highpass'; f2.frequency.value = 2500;
      const s2 = ctx.createBufferSource(); s2.buffer = noiseBuf; s2.connect(f2); f2.connect(g2); g2.connect(master);
      g2.gain.setValueAtTime(0, t + 0.01); g2.gain.linearRampToValueAtTime(0.05, t + 0.02); g2.gain.exponentialRampToValueAtTime(0.0005, t + 0.12);
      s2.start(t, Math.random() * 1.5, 0.2);
    },
    heartbeat(level = 0.5) {
      if (!ok) return; const t = ctx.currentTime;
      for (const [dt, v] of [[0, 1], [0.22, 0.7]]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(70, t + dt); o.frequency.exponentialRampToValueAtTime(38, t + dt + 0.12);
        g.gain.setValueAtTime(0, t + dt); g.gain.linearRampToValueAtTime(0.28 * level * v, t + dt + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0005, t + dt + 0.2);
        o.connect(g); g.connect(master); o.start(t + dt); o.stop(t + dt + 0.25);
      }
    },
    // swell sub-basso che precede un evento
    swell(dur = 3, level = 0.5) {
      if (!ok) return; const t = ctx.currentTime;
      motifScore?.block(dur + .7);
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = 38; o2.type = 'sine'; o2.frequency.value = 40.6;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22 * level, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.6);
      o.connect(g); o2.connect(g); g.connect(master); o.start(t); o2.start(t); o.stop(t + dur + 0.7); o2.stop(t + dur + 0.7);
    },
    // impatto sul vetro (pos: THREE.Vector3). 2 colpi ravvicinati.
    glassHit(pos, power = 1) {
      vib([50, 20, 70 * Math.min(1.5, power)]);
      if (!ok) return; A.shock(0.5); const t = ctx.currentTime;
      motifScore?.block(2.5);
      const pan = ctx.createPanner(); pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 2.5; pan.rolloffFactor = 0.8;
      pan.positionX.value = pos.x; pan.positionY.value = pos.y; pan.positionZ.value = pos.z;
      const out = ctx.createGain(); out.gain.value = 1; out.connect(pan); pan.connect(master); pan.connect(verbSend);
      // DUE PALME PIATTE sul vetro: tonfo sordo + schiocco della pelle (niente gong, niente note metalliche) + un filo di vibrazione della lastra
      const sn = (f, q, t0, dur, amp, dec) => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; const g = ctx.createGain();
        g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(amp, t0 + 0.001); g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur); s.connect(bp); bp.connect(g); g.connect(out); s.start(t0, Math.random(), dur + 0.05); };
      const hit = (t0, p) => {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(150, t0); o.frequency.exponentialRampToValueAtTime(70, t0 + 0.14);
        g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.9 * p, t0 + 0.003); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.45); o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + 0.5);
        sn(1300, 0.9, t0, 0.11, 0.55 * p, 0.012); sn(380, 0.8, t0, 0.2, 0.5 * p, 0.04);
        for (const [fr, a] of [[262, 1], [417, 0.6], [655, 0.35]]) { const oo = ctx.createOscillator(), gg = ctx.createGain(); oo.type = 'sine'; oo.frequency.value = fr * (0.99 + Math.random() * 0.02); gg.gain.setValueAtTime(0, t0); gg.gain.linearRampToValueAtTime(0.03 * a * p, t0 + 0.003); gg.gain.exponentialRampToValueAtTime(0.0004, t0 + 0.9); oo.connect(gg); gg.connect(out); oo.start(t0); oo.stop(t0 + 0.95); }
      };
      hit(t, power); hit(t + 0.08, power * 0.8);
      // il filo di vibrazione: la lastra "risponde" per un secondo e mezzo, molto piano
      for (const [fr, a] of [[186, 1], [231, 0.8], [372, 0.5], [468, 0.45], [702, 0.25], [935, 0.15]]) { const oo = ctx.createOscillator(), gg = ctx.createGain(); oo.type = 'sine'; oo.frequency.value = fr * (0.995 + Math.random() * 0.01); gg.gain.setValueAtTime(0, t + 0.05); gg.gain.linearRampToValueAtTime(0.022 * a * power, t + 0.08); gg.gain.exponentialRampToValueAtTime(0.0003, t + 1.7); oo.connect(gg); gg.connect(out); oo.start(t + 0.05); oo.stop(t + 1.75); }
    },
    // portone di ferro che sbatte contro i muri
    doorBang(pos, power = 1) {
      vib([Math.round(70 * power), 40, Math.round(110 * power)]);
      if (!ok) return; A.shock(0.5); const t = ctx.currentTime;
      motifScore?.block(3);
      const pan = ctx.createPanner(); pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 3; pan.rolloffFactor = 0.7;
      pan.positionX.value = pos.x; pan.positionY.value = pos.y; pan.positionZ.value = pos.z;
      const out = ctx.createGain(); out.connect(pan); pan.connect(master);
      const rv = ctx.createGain(); rv.gain.value = 1.6; pan.connect(rv); rv.connect(verbSend);
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.5);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.0 * power, t + 0.005); g.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 1.2);
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 650; f.Q.value = 0.6;
      const g2 = ctx.createGain(); g2.gain.setValueAtTime(0, t); g2.gain.linearRampToValueAtTime(0.9 * power, t + 0.003); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      s.connect(f); f.connect(g2); g2.connect(out); s.start(t, Math.random(), 0.4);
      for (const [fr, d] of [[143, 1.9], [231, 1.6], [389, 1.3], [611, 1.0], [947, 0.7]]) {
        const oo = ctx.createOscillator(), gg = ctx.createGain(); oo.type = 'triangle'; oo.frequency.value = fr * (0.985 + Math.random() * 0.03);
        gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.075 * power, t + 0.004); gg.gain.exponentialRampToValueAtTime(0.0004, t + d);
        oo.connect(gg); gg.connect(out); oo.start(t); oo.stop(t + d + 0.1);
      }
      // secondo impatto più morbido (rimbalzo dei battenti)
      const t2 = t + 0.34, o2 = ctx.createOscillator(), g3 = ctx.createGain(); o2.type = 'sine'; o2.frequency.setValueAtTime(70, t2); o2.frequency.exponentialRampToValueAtTime(32, t2 + 0.3);
      g3.gain.setValueAtTime(0, t2); g3.gain.linearRampToValueAtTime(0.5 * power, t2 + 0.005); g3.gain.exponentialRampToValueAtTime(0.001, t2 + 0.6);
      o2.connect(g3); g3.connect(out); o2.start(t2); o2.stop(t2 + 0.7);
    },
    // respiro spaziale: ritorna un controller {setPos, setLevel, stop}
    breath() {
      if (!ok) return null;
      const pan = ctx.createPanner(); pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 1.2; pan.rolloffFactor = 1;
      const out = ctx.createGain(); out.gain.value = 0; out.connect(pan); pan.connect(master);
      const rv = ctx.createGain(); rv.gain.value = 0.5; pan.connect(rv); rv.connect(verbSend);
      let alive = true;
      const once = () => {
        if (!alive) return; const t = ctx.currentTime, inh = 1.0 + Math.random() * 0.25, exh = 1.5 + Math.random() * 0.4;
        const mk = (t0, dur, f0, f1, peak) => {
          const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.9 + Math.random() * 0.2;
          const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.1; bp.frequency.setValueAtTime(f0, t0); bp.frequency.linearRampToValueAtTime(f1, t0 + dur);
          const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
          const g = ctx.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(peak, t0 + dur * 0.55); g.gain.linearRampToValueAtTime(0, t0 + dur);
          // leggero tremolio rauco
          const lf = ctx.createOscillator(), lg = ctx.createGain(); lf.frequency.value = 18 + Math.random() * 8; lg.gain.value = peak * 0.35; lf.connect(lg); lg.connect(g.gain); lf.start(t0); lf.stop(t0 + dur);
          s.connect(bp); bp.connect(lp); lp.connect(g); g.connect(out); s.start(t0, Math.random() * 1.2, dur + 0.1);
        };
        mk(t, inh, 900, 1400, 0.55); mk(t + inh + 0.12, exh, 800, 500, 0.8);
        setTimeout(once, (inh + exh + 0.9 + Math.random() * 0.8) * 1000);
      };
      once();
      return {
        setPos(x, y, z) { pan.positionX.value = x; pan.positionY.value = y; pan.positionZ.value = z; },
        setLevel(v, tc = 0.5) { out.gain.setTargetAtTime(v, ctx.currentTime, tc); },
        stop() { alive = false; out.gain.setTargetAtTime(0, ctx.currentTime, 0.3); },
      };
    },
    // JUMP SCARE (organico, niente toni elettrici): colpo del corpo + ruggito di rumore formantico + respiro a scatto
    scare() {
      if (!ok) return; A.shock(0.7); const t = ctx.currentTime;
      silenced = false; motifScore?.block(3.5);
      master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(0.95, t);
      // colpo sub
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine';
      o.frequency.setValueAtTime(62, t); o.frequency.exponentialRampToValueAtTime(24, t + 0.9);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.95, t + 0.005); g.gain.exponentialRampToValueAtTime(0.001, t + 1.0);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 1.1);
      // impatto del corpo: rumore filtrato in basso (niente sibilo)
      const s1 = ctx.createBufferSource(); s1.buffer = noiseBuf; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 0.4;
      const g1 = ctx.createGain(); g1.gain.setValueAtTime(0, t); g1.gain.linearRampToValueAtTime(0.9, t + 0.004); g1.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      s1.connect(lp); lp.connect(g1); g1.connect(master); g1.connect(verbSend); s1.start(t, 0.3, 0.5);
      // ruggito: rumore → due formanti che scendono, modulato in ampiezza (raucedine ~26 Hz)
      const s2 = ctx.createBufferSource(); s2.buffer = noiseBuf; s2.loop = true;
      const mix = ctx.createGain(); mix.gain.value = 1;
      for (const [f0, f1, q, v] of [[820, 430, 7, 1], [1550, 980, 8, 0.7], [2600, 1700, 6, 0.3]]) {
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q; bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + 0.95);
        const gv = ctx.createGain(); gv.gain.value = v; s2.connect(bp); bp.connect(gv); gv.connect(mix);
      }
      const am = ctx.createGain(); am.gain.value = 0.55; const lf = ctx.createOscillator(), lg = ctx.createGain(); lf.frequency.value = 26; lg.gain.value = 0.45; lf.connect(lg); lg.connect(am.gain);
      const env = ctx.createGain(); env.gain.setValueAtTime(0, t + 0.02); env.gain.linearRampToValueAtTime(1.15, t + 0.08); env.gain.setValueAtTime(1.0, t + 0.45); env.gain.exponentialRampToValueAtTime(0.001, t + 1.15);
      const sh = ctx.createWaveShaper(), cv = new Float32Array(256); for (let i = 0; i < 256; i++) cv[i] = Math.tanh((i / 128 - 1) * 2.2); sh.curve = cv;
      mix.connect(am); am.connect(sh); sh.connect(env); env.connect(master); env.connect(verbSend);
      s2.start(t, 0.5); lf.start(t); s2.stop(t + 1.2); lf.stop(t + 1.2);
    },
    // KATANA. draw: la lama che esce dal fodero (fruscio d'acciaio che sale, poi un filo di risonanza). cut: fendente (aria + taglio secco + corpo grave). swing: colpo a vuoto, solo aria. sheath: la lama rientra nel fodero e la guardia batte
    sword(kind = 'draw') {
      if (!ok) return; const out = kind === 'cut' ? master : A.comp;   // la lama esce nel silenzio (master a zero): passa accanto
      const t = ctx.currentTime, noise = (type, f0, f1, q, a, peak, d, at = 0) => {
        const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t + at); f.frequency.exponentialRampToValueAtTime(f1, t + at + d);
        g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(peak, t + at + a); g.gain.exponentialRampToValueAtTime(.0006, t + at + d); s.connect(f); f.connect(g); g.connect(out); g.connect(verbSend); s.start(t + at, Math.random() * .4); s.stop(t + at + d + .05); };
      const ring = (fs, v, d, at = 0) => fs.forEach((f, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(v / (1 + i * .8), t + at + .012); g.gain.exponentialRampToValueAtTime(.0004, t + at + d / (1 + i * .35)); o.connect(g); g.connect(out); g.connect(verbSend); o.start(t + at); o.stop(t + at + d + .05); });
      if (kind === 'draw') { noise('bandpass', 2300, 6400, 3.2, .16, .3, .5); noise('highpass', 5200, 8200, .7, .24, .07, .55); ring([2417, 3911, 5630, 7348], .022, 1.5, .34); }
      else if (kind === 'swing') { noise('bandpass', 700, 4200, 1.2, .07, .34, .24); noise('highpass', 3600, 6000, .8, .05, .09, .2, .04); }
      else if (kind === 'sheath') { noise('bandpass', 5200, 1900, 3, .1, .12, .8); noise('bandpass', 1500, 700, 2.4, .003, .3, .09, .84); ring([2417, 3911], .01, .5, .84); }
      else { silenced = false; motifScore?.block(3.5); master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(.95, t); noise('bandpass', 900, 5200, 1.1, .05, .85, .2); noise('highpass', 3800, 6500, .8, .004, .5, .14, .06); noise('lowpass', 900, 160, .6, .006, 1, .42, .07); ring([1873, 3127, 4690], .05, 1.1, .06);
        const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(78, t + .06); o.frequency.exponentialRampToValueAtTime(25, t + .8); g.gain.setValueAtTime(0, t + .06); g.gain.linearRampToValueAtTime(.9, t + .066); g.gain.exponentialRampToValueAtTime(.001, t + .95); o.connect(g); g.connect(master); o.start(t + .06); o.stop(t + 1); }
    },
    // ECLISSE (duello a tempo fermo): vanno dritti al compressore, cosi' si sentono anche con tutto il resto muto
    eclisse(kind) {
      if (!ok) return null; const t = ctx.currentTime, out = A.comp;
      const env = (g, peak, a, d, at) => { g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(peak, t + at + a); g.gain.exponentialRampToValueAtTime(.0006, t + at + d); };
      const tone = (type, f0, f1, peak, a, d, at = 0) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + at); o.frequency.exponentialRampToValueAtTime(f1, t + at + d); env(g, peak, a, d, at); o.connect(g); g.connect(out); o.start(t + at); o.stop(t + at + d + .05); };
      const hiss = (type, f0, f1, q, peak, a, d, at = 0) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t + at); f.frequency.exponentialRampToValueAtTime(f1, t + at + d); env(g, peak, a, d, at); s.connect(f); f.connect(g); g.connect(out); s.start(t + at); s.stop(t + at + d + .05); };
      if (kind === 'rallenta') { tone('sawtooth', 210, 36, .1, .1, 2.6); hiss('lowpass', 2600, 90, .7, .32, .05, 2.6); for (const at of [.35, .62, 1.55, 1.82]) tone('sine', 66, 34, .75, .012, .28, at); }
      if (kind === 'fermo') { tone('sine', 64, 26, .95, .008, 1.9); hiss('highpass', 6000, 9500, .7, .1, .004, .5); tone('sine', 2960, 2948, .022, .25, 3.6, .1); }
      if (kind === 'presa') { hiss('bandpass', 1800, 5600, 4, .34, .02, .36); tone('sine', 1740, 1728, .06, .004, 1.2); }
      if (kind === 'taglio') { hiss('bandpass', 1100, 7000, 1.2, .85, .02, .27); tone('triangle', 3120, 3060, .08, .004, .9, .06); tone('sine', 92, 30, .85, .005, .55, .07); }
      if (kind === 'maschera') { [0, .05, .13, .25].forEach((at, i) => hiss('highpass', 2800 + i * 800, 5200, .8, .55 - i * .09, .002, .1, at)); tone('sine', 120, 28, .9, .004, 1.2); tone('sine', 4100, 4070, .034, .01, 1.7, .1); }
      // dietro la maschera: un respiro dal fondo, unghie sull'acciaio, lo strappo, l'aria risucchiata, la presa
      if (kind === 'respiro') { hiss('bandpass', 260, 520, 2.2, .30, .9, 1.7); tone('sine', 52, 38, .42, .5, 2.4); tone('sine', 233, 220, .03, .8, 2.6); }
      if (kind === 'dita') { [0, .07, .13, .2].forEach((at, i) => hiss('bandpass', 3400 - i * 340, 2300, 7, .34, .002, .09, at)); hiss('bandpass', 2100, 3300, 9, .12, .1, .5, .22); }
      if (kind === 'strappo') { hiss('highpass', 2500, 4800, .8, .5, .002, .16); hiss('bandpass', 520, 190, 1.4, .5, .01, .34); tone('sine', 104, 34, .8, .004, .5); tone('triangle', 1480, 1120, .07, .003, .7); }
      if (kind === 'escono') { hiss('bandpass', 180, 2600, .9, .8, .7, .95); tone('sine', 34, 82, .5, .6, .85); }
      if (kind === 'afferra') { tone('sine', 96, 24, 1, .004, 1.1); hiss('lowpass', 1500, 120, .7, .75, .004, .7); hiss('bandpass', 900, 160, .8, .55, .3, 1, .1); }
      if (kind === 'bordone') {   // resta finche' il tempo e' fermo
        const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.2, t + 1.4); g.connect(out);
        const oscs = [43.6, 44.3, 87.9].map((f, i) => { const o = ctx.createOscillator(), v = ctx.createGain(); o.type = i < 2 ? 'sine' : 'triangle'; o.frequency.value = f; v.gain.value = i < 2 ? 1 : .18; o.connect(v); v.connect(g); o.start(t); return o; });
        return { stop() { const n = ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0, n, .08); for (const o of oscs) o.stop(n + .5); } };
      }
      return null;
    },
    // luce della sala: clack + ronzio breve
    lightOn() {
      if (!ok) return; const t = ctx.currentTime;
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.18);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      o.connect(g); g.connect(master); g.connect(verbSend); o.start(t); o.stop(t + 0.35);
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.8;
      const g2 = ctx.createGain(); g2.gain.setValueAtTime(0, t); g2.gain.linearRampToValueAtTime(0.28, t + 0.002); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      s.connect(f); f.connect(g2); g2.connect(master); s.start(t, 0.4, 0.2);
    },
    // passi di una folla nel buio: tanti passi lontani, morbidi, sparsi nel tempo
    shuffle(dur = 3, level = 0.4) {
      if (!ok || !steps.length) return; const t = ctx.currentTime, n = Math.round(dur * 7);
      for (let i = 0; i < n; i++) {
        const t0 = t + Math.random() * dur, src = ctx.createBufferSource(); src.buffer = steps[Math.floor(Math.random() * steps.length)]; src.playbackRate.value = 0.7 + Math.random() * 0.25;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 800 + Math.random() * 500;
        const g = ctx.createGain(); g.gain.value = level * (0.25 + Math.random() * 0.5); const pn = ctx.createStereoPanner(); pn.pan.value = (Math.random() - 0.5) * 1.6;
        src.connect(lp); lp.connect(g); g.connect(pn); pn.connect(master); const rs = ctx.createGain(); rs.gain.value = 0.8; g.connect(rs); rs.connect(verbSend); src.start(t0);
      }
    },
    // taglio netto: tutto muto
    cut(time = 0.04) { if (!ok) return; silenced = true; motifScore?.stop(0); master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(0, ctx.currentTime, time); },
    unmute() { if (!ok) return; silenced = false; master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(0.9, ctx.currentTime, 0.2); },
    // passaggio fulmineo di una presenza da sinistra a destra: spostamento d'aria + tonfo sordo
    dash(dur = 0.5) {
      if (!ok) return; const t = ctx.currentTime;
      motifScore?.block(dur + .9);
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.4; bp.frequency.setValueAtTime(380, t); bp.frequency.exponentialRampToValueAtTime(1500, t + dur * 0.45); bp.frequency.exponentialRampToValueAtTime(450, t + dur);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + dur * 0.4); g.gain.linearRampToValueAtTime(0, t + dur + 0.1);
      const pn = ctx.createStereoPanner(); pn.pan.setValueAtTime(-0.95, t); pn.pan.linearRampToValueAtTime(0.95, t + dur);
      s.connect(bp); bp.connect(g); g.connect(pn); pn.connect(master); const rs = ctx.createGain(); rs.gain.value = 0.7; pn.connect(rs); rs.connect(verbSend);
      s.start(t); s.stop(t + dur + 0.2);
      const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(70, t + dur * 0.4); o.frequency.exponentialRampToValueAtTime(28, t + dur * 0.4 + 0.5);
      og.gain.setValueAtTime(0, t + dur * 0.4); og.gain.linearRampToValueAtTime(0.9, t + dur * 0.4 + 0.01); og.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.4 + 0.7);
      o.connect(og); og.connect(master); o.start(t + dur * 0.4); o.stop(t + dur * 0.4 + 0.8);
    },
    // sussurro senza parole (rumore aspirato filtrato), per i momenti dello specchio
    whisper(dur = 2.2, level = 0.35) {
      if (!ok) return; const t = ctx.currentTime;
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 3; bp.frequency.setValueAtTime(1900, t); bp.frequency.linearRampToValueAtTime(1300, t + dur);
      const am = ctx.createGain(); am.gain.value = 0.5; const lf = ctx.createOscillator(), lg = ctx.createGain(); lf.frequency.value = 6.5; lg.gain.value = 0.5; lf.connect(lg); lg.connect(am.gain);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + dur * 0.4); g.gain.linearRampToValueAtTime(0, t + dur);
      s.connect(bp); bp.connect(am); am.connect(g); g.connect(master); g.connect(verbSend); s.start(t); lf.start(t); s.stop(t + dur + 0.1); lf.stop(t + dur + 0.1);
    },
    // COLPO DI PISTOLA: schiocco + corpo + tonfo + coda di riverbero lunga; poi fischio nelle orecchie
    shot(power = 1) {
      if (!ok) return; A.shock(0.35); const t = ctx.currentTime;
      motifScore?.block(3.4);
      const nz = (dur, ftype, f, q, peak, dec, st = Math.random()) => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; const fl = ctx.createBiquadFilter(); fl.type = ftype; fl.frequency.value = f; fl.Q.value = q; const g = ctx.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak * power, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0008, t + dec); s.connect(fl); fl.connect(g); g.connect(master); g.connect(verbSend); s.start(t, st, dur); };
      nz(0.12, 'highpass', 1800, 0.5, 1.0, 0.07);       // schiocco
      nz(0.3, 'lowpass', 900, 0.6, 0.95, 0.2);          // corpo
      const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.22);
      og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.95 * power, t + 0.003); og.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(og); og.connect(master); o.start(t); o.stop(t + 0.35);
      const rv = ctx.createGain(); rv.gain.value = 1.3 * power; og.connect(rv); rv.connect(verbSend);
      // bossolo che rimbalza
      for (const [dt, f] of [[0.28, 3300], [0.36, 2700], [0.41, 3900]]) { const c = ctx.createOscillator(), cg = ctx.createGain(); c.type = 'triangle'; c.frequency.value = f; cg.gain.setValueAtTime(0, t + dt); cg.gain.linearRampToValueAtTime(0.05, t + dt + 0.002); cg.gain.exponentialRampToValueAtTime(0.0004, t + dt + 0.13); c.connect(cg); cg.connect(master); c.start(t + dt); c.stop(t + dt + 0.15); }
      // acufene: si accumula con i colpi
      this._ring = Math.min(1, (this._ring || 0) + 0.28);
      const r = ctx.createOscillator(), rg = ctx.createGain(); r.type = 'sine'; r.frequency.value = 4100; rg.gain.setValueAtTime(0.012 * this._ring, t + 0.05); rg.gain.exponentialRampToValueAtTime(0.0003, t + 3.2); r.connect(rg); rg.connect(master); r.start(t + 0.05); r.stop(t + 3.3);
    },
    // otturatore bloccato: click a vuoto
    dry() {
      if (!ok) return; const t = ctx.currentTime;
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2400; const g = ctx.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.4, t + 0.001); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.05); s.connect(hp); hp.connect(g); g.connect(master); s.start(t, Math.random(), 0.08);
    },
    // arma che cade sul pavimento di pietra, rimbalza
    clatter() {
      if (!ok) return; const t = ctx.currentTime;
      for (const [dt, v] of [[0, 1], [0.16, 0.6], [0.27, 0.35], [0.34, 0.2]]) {
        const s = ctx.createBufferSource(); s.buffer = noiseBuf; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 1.2; const g = ctx.createGain();
        g.gain.setValueAtTime(0, t + dt); g.gain.linearRampToValueAtTime(0.7 * v, t + dt + 0.002); g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.12); s.connect(bp); bp.connect(g); g.connect(master); g.connect(verbSend); s.start(t + dt, Math.random(), 0.2);
        for (const fr of [820, 1730, 2900]) { const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'triangle'; o.frequency.value = fr * (0.97 + Math.random() * 0.06); og.gain.setValueAtTime(0, t + dt); og.gain.linearRampToValueAtTime(0.06 * v, t + dt + 0.002); og.gain.exponentialRampToValueAtTime(0.0004, t + dt + 0.5); o.connect(og); og.connect(master); o.start(t + dt); o.stop(t + dt + 0.55); }
      }
    },
    // battito di cuore (due tonfi bassi): quando premi ENTRA
    heartbeat() {
      if (!ok) return; const t = ctx.currentTime;
      [[0, 1], [0.34, 0.75]].forEach(([dt, v]) => {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(78, t + dt); o.frequency.exponentialRampToValueAtTime(42, t + dt + 0.18);
        g.gain.setValueAtTime(0, t + dt); g.gain.linearRampToValueAtTime(0.5 * v, t + dt + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.3); o.connect(g); g.connect(master); o.start(t + dt); o.stop(t + dt + 0.35);
      });
    },
    // fendente d'ascia nell'aria: rumore filtrato che sale e scende, breve e secco
    swish() {
      if (!ok) return; const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noiseBuf; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.4; bp.frequency.setValueAtTime(500, t); bp.frequency.exponentialRampToValueAtTime(2600, t + 0.16); bp.frequency.exponentialRampToValueAtTime(700, t + 0.34); const g = ctx.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.32, t + 0.12); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4); s.connect(bp); bp.connect(g); g.connect(master); s.start(t);
      const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(90, t + 0.15); o.frequency.exponentialRampToValueAtTime(45, t + 0.4); og.gain.setValueAtTime(0, t + 0.15); og.gain.linearRampToValueAtTime(0.12, t + 0.2); og.gain.exponentialRampToValueAtTime(0.001, t + 0.45); o.connect(og); og.connect(master); o.start(t + 0.15); o.stop(t + 0.5);   // il colpo a vuoto, un tonfo di aria
    },
    // fruscio di carta (un foglio che viene letto): rumore filtrato, breve
    rustle() {
      vib(18);
      if (!ok) return; const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noiseBuf; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(2600, t); bp.frequency.linearRampToValueAtTime(1500, t + 0.35); bp.Q.value = 0.8; const g = ctx.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.1, t + 0.04); g.gain.linearRampToValueAtTime(0.05, t + 0.14); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.4); s.connect(bp); bp.connect(g); g.connect(master); s.start(t);
    },
    // topo che scappa: un breve trillo, poi raffica di unghiette sul pavimento (clic acuti a ~20 Hz) con posizione 3D
    scurry(pos, dur = 0.9) {
      if (!ok) return; const t = ctx.currentTime, out = ctx.createGain(); out.gain.value = 1;
      const pn = ctx.createPanner(); pn.panningModel = 'HRTF'; pn.refDistance = 1.2; pn.positionX.value = pos.x; pn.positionY.value = 0.15; pn.positionZ.value = pos.z; out.connect(pn); pn.connect(master); pn.connect(verbSend);
      const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(5200, t); o.frequency.exponentialRampToValueAtTime(3300, t + 0.11); og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.05, t + 0.01); og.gain.exponentialRampToValueAtTime(0.0008, t + 0.12); o.connect(og); og.connect(out); o.start(t); o.stop(t + 0.14);
      for (let k = 0; k < Math.round(dur * 20); k++) { const tt = t + 0.05 + k * 0.05 + Math.random() * 0.012, s = ctx.createBufferSource(); s.buffer = noiseBuf; const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 3800 + Math.random() * 1800; hp.Q.value = 1.8; const g = ctx.createGain();
        g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(0.05 * (1 - k / (dur * 24)), tt + 0.002); g.gain.exponentialRampToValueAtTime(0.0008, tt + 0.016); s.connect(hp); hp.connect(g); g.connect(out); s.start(tt, Math.random()); s.stop(tt + 0.02); }
    },
    // statica di una TV che si accende: click, poi rumore bianco filtrato (con posizione 3D), poi click di spegnimento
    // l'audio del filmato, come esce dall'altoparlante piccolo di una vecchia TV
    tvVoice(pos) {
      const b = sfxBuf.tv_agnese; if (!ok || !b) return; const t = ctx.currentTime, s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), pn = ctx.createPanner();
      motifScore?.block(b.duration + .2);
      s.buffer = b; hp.type = 'highpass'; hp.frequency.value = 180; lp.type = 'lowpass'; lp.frequency.value = 4200; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.3, t + .08);
      pn.panningModel = 'HRTF'; pn.refDistance = 1.5; pn.positionX.value = pos.x; pn.positionY.value = pos.y; pn.positionZ.value = pos.z;
      s.connect(hp); hp.connect(lp); lp.connect(g); g.connect(pn); pn.connect(master); pn.connect(verbSend); s.start(t);
    },
    tvStatic(dur = 3, pos = null, level = 1) {
      vib([20, 40, 20]);
      if (!ok) return; const t = ctx.currentTime, out = ctx.createGain(); out.gain.value = 1;
      motifScore?.block(dur + .2);
      if (pos) { const pn = ctx.createPanner(); pn.panningModel = 'HRTF'; pn.refDistance = 1.5; pn.positionX.value = pos.x; pn.positionY.value = pos.y ?? 0.5; pn.positionZ.value = pos.z; out.connect(pn); pn.connect(master); pn.connect(verbSend); } else out.connect(master);
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 0.6; const g = ctx.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.11 * level, t + 0.05); g.gain.setValueAtTime(0.11 * level, t + dur - 0.1); g.gain.linearRampToValueAtTime(0, t + dur); s.connect(bp); bp.connect(g); g.connect(out); s.start(t); s.stop(t + dur + 0.05);
      const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine'; o.frequency.value = 15734; og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.012 * level, t + 0.2); og.gain.setValueAtTime(0.012 * level, t + dur - 0.1); og.gain.linearRampToValueAtTime(0, t + dur); o.connect(og); og.connect(out); o.start(t); o.stop(t + dur + 0.05);   // ronzio da tubo catodico
      for (const tt of [0, dur - 0.04]) { const c = ctx.createOscillator(), cg = ctx.createGain(); c.type = 'square'; c.frequency.value = 180; cg.gain.setValueAtTime(0.09 * level, t + tt); cg.gain.exponentialRampToValueAtTime(0.0008, t + tt + 0.05); c.connect(cg); cg.connect(out); c.start(t + tt); c.stop(t + tt + 0.06); }
    },
    // TASTIERINO: bip a due toni (come i tastierini veri, righe/colonne DTMF) con un piccolo clic di plastica; ogni cifra ha la sua coppia di frequenze
    keypad(digit = '5') {
      if (!ok) return; const t = ctx.currentTime, rows = [697, 770, 852, 941], cols = [1209, 1336, 1477], d = /^\d$/.test(digit) ? +digit : 5, idx = d === 0 ? 10 : d - 1;
      const fr = rows[Math.floor(idx / 3)], fc = cols[idx % 3];
      for (const [f, v] of [[fr, 0.06], [fc, 0.06]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.setValueAtTime(v, t + 0.05); g.gain.linearRampToValueAtTime(0, t + 0.075); o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.09); }
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 2600; hp.Q.value = 1.2; const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.1, t); g2.gain.exponentialRampToValueAtTime(0.0008, t + 0.02); s.connect(hp); hp.connect(g2); g2.connect(master); s.start(t); s.stop(t + 0.03);
    },
    // codice esatto: due bip che salgono; sbagliato: due bip bassi
    keypadOk() { if (!ok) return; const t = ctx.currentTime; [[880, 0], [1320, 0.11], [1760, 0.22]].forEach(([f, dt]) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(0, t + dt); g.gain.linearRampToValueAtTime(0.035, t + dt + 0.004); g.gain.linearRampToValueAtTime(0, t + dt + 0.09); o.connect(g); g.connect(master); o.start(t + dt); o.stop(t + dt + 0.1); }); },
    keypadBad() { if (!ok) return; const t = ctx.currentTime; [0, 0.17].forEach((dt) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'square'; o.frequency.value = 196; g.gain.setValueAtTime(0, t + dt); g.gain.linearRampToValueAtTime(0.045, t + dt + 0.004); g.gain.setValueAtTime(0.045, t + dt + 0.1); g.gain.linearRampToValueAtTime(0, t + dt + 0.13); o.connect(g); g.connect(master); o.start(t + dt); o.stop(t + dt + 0.14); }); },
    // CADUTA NELLO SPAZIO (durata dur): fruscio sordo che si apre, due toni bassi che salgono piano e, alla fine, un risucchio che cresce
    space(dur = 10, level = 1) {
      if (!ok) return; const t = ctx.currentTime;
      motifScore?.block(dur + .6);
      const out=ctx.createGain(),sources=[],nodes=[out];out.gain.value=Math.max(0,Math.min(1,level));out.connect(master);
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(140, t); lp.frequency.linearRampToValueAtTime(520, t + dur * 0.85); lp.frequency.linearRampToValueAtTime(2400, t + dur);
      const ng = ctx.createGain(); ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(0.18, t + Math.min(2.5,dur*.45)); ng.gain.linearRampToValueAtTime(0.3, t + dur * 0.9); ng.gain.linearRampToValueAtTime(0, t + dur + 0.5);
      s.connect(lp); lp.connect(ng); ng.connect(out);sources.push(s);nodes.push(s,lp,ng); s.start(t); s.stop(t + dur + 0.6);
      for (const [f0, f1, v] of [[46, 82, 0.2], [46.9, 83.5, 0.16], [92, 220, 0.05]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.min(3,dur*.5)); g.gain.linearRampToValueAtTime(v * 1.6, t + dur * 0.9); g.gain.linearRampToValueAtTime(0, t + dur + 0.5); o.connect(g); g.connect(out);sources.push(o);nodes.push(o,g); o.start(t); o.stop(t + dur + 0.6); }
      let live=true;s.onended=()=>{live=false;for(const node of nodes)node.disconnect();};
      return {stop(fade=.2){if(!live)return;live=false;const n=ctx.currentTime;out.gain.cancelScheduledValues(n);out.gain.setTargetAtTime(0,n,Math.max(.01,fade/3));for(const source of sources)source.stop(n+fade+.02);}};
    },
    // oggetto piccolo di metallo che cade su piastrelle: 3 tintinnii acuti, sempre piu' brevi e deboli
    tinkle() {
      if (!ok) return; const t = ctx.currentTime;
      [[0, 1, 4300], [0.13, 0.55, 3700], [0.22, 0.3, 4600], [0.27, 0.16, 3900]].forEach(([dt, v, f]) => {
        const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f * (0.97 + Math.random() * 0.06);
        og.gain.setValueAtTime(0, t + dt); og.gain.linearRampToValueAtTime(0.16 * v, t + dt + 0.002); og.gain.exponentialRampToValueAtTime(0.0008, t + dt + 0.22); o.connect(og); og.connect(master); o.start(t + dt); o.stop(t + dt + 0.25);
        const s = ctx.createBufferSource(); s.buffer = noiseBuf; const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3000; const g = ctx.createGain();
        g.gain.setValueAtTime(0, t + dt); g.gain.linearRampToValueAtTime(0.22 * v, t + dt + 0.001); g.gain.exponentialRampToValueAtTime(0.0008, t + dt + 0.05); s.connect(hp); hp.connect(g); g.connect(master); s.start(t + dt);
      });
    },
    // passo pesante e lento (il mostro): tonfo + sfregamento, con posizione 3D
    heavyStep(pos, power = 1) {
      if (power >= 0.9) vib(26);
      if (!ok) return; const t = ctx.currentTime;
      const pan = ctx.createPanner(); pan.panningModel = 'HRTF'; pan.refDistance = 2; pan.positionX.value = pos.x; pan.positionY.value = 0.3; pan.positionZ.value = pos.z; pan.connect(master); const rs = ctx.createGain(); rs.gain.value = 0.7; pan.connect(rs); rs.connect(verbSend);
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(85, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.2); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.8 * power, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28); o.connect(g); g.connect(pan); o.start(t); o.stop(t + 0.3);
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; const g2 = ctx.createGain(); g2.gain.setValueAtTime(0, t); g2.gain.linearRampToValueAtTime(0.5 * power, t + 0.01); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.3); s.connect(lp); lp.connect(g2); g2.connect(pan); s.start(t, Math.random(), 0.35);
    },
    // cigolio metallico di ruote/telaio che si bloccano: sega filtrata con pitch che scende e vibrato lento, + grana
    squeak(dur = 0.7, pos = null) {
      if (!ok) return; const t = ctx.currentTime;
      const out = ctx.createGain(); out.gain.value = 1;
      if (pos) { const pn = ctx.createPanner(); pn.panningModel = 'HRTF'; pn.refDistance = 2; pn.positionX.value = pos.x; pn.positionY.value = 0.6; pn.positionZ.value = pos.z; out.connect(pn); pn.connect(master); pn.connect(verbSend); } else { out.connect(master); out.connect(verbSend); }
      for (const [f0, f1, v] of [[1180, 760, 1], [1790, 1150, 0.5]]) {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f1 * 1.04, t + dur * 0.55); o.frequency.exponentialRampToValueAtTime(f1 * 0.8, t + dur);
        const lf = ctx.createOscillator(), lg = ctx.createGain(); lf.frequency.value = 9; lg.gain.value = 38; lf.connect(lg); lg.connect(o.frequency);
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 6;
        const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07 * v, t + 0.05); g.gain.setValueAtTime(0.07 * v, t + dur * 0.7); g.gain.linearRampToValueAtTime(0, t + dur);
        o.connect(bp); bp.connect(g); g.connect(out); o.start(t); lf.start(t); o.stop(t + dur + 0.05); lf.stop(t + dur + 0.05);
      }
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 2600; hp.Q.value = 2; const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0, t); g2.gain.linearRampToValueAtTime(0.03, t + 0.08); g2.gain.linearRampToValueAtTime(0, t + dur); s.connect(hp); hp.connect(g2); g2.connect(out); s.start(t); s.stop(t + dur + 0.05);
    },
    // VENTO + silenzio dell'aperto: rumore filtrato con raffiche lente, molto basso; ritorna un controller {stop}
    wind(level = 0.5) {
      if (!ok) return null; const t = ctx.currentTime;
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.playbackRate.value = 0.6;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 0.7;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 260; bp.Q.value = 0.5;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16 * level, t + 4);
      const lf = ctx.createOscillator(), lg = ctx.createGain(); lf.frequency.value = 0.11; lg.gain.value = 0.07 * level; lf.connect(lg); lg.connect(g.gain);
      const lf2 = ctx.createOscillator(), lg2 = ctx.createGain(); lf2.frequency.value = 0.07; lg2.gain.value = 140; lf2.connect(lg2); lg2.connect(lp.frequency);
      s.connect(lp); lp.connect(bp); bp.connect(g); g.connect(master); g.connect(verbSend); s.start(t); lf.start(t); lf2.start(t);
      return { stop(tc = 1.2) { const n = ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0, n, tc); setTimeout(() => { try { s.stop(); lf.stop(); lf2.stop(); } catch (_) {} }, 6000); } };
    },
    // CAMPANA LONTANA: i parziali di una campana vera (rapporti ~ 0,5 · 1 · 1,2 · 1,5 · 2 · 2,5 · 3 · 4), ognuno con la sua durata (i bassi durano, gli acuti svaniscono subito),
    // ogni parziale doppio e appena scordato (il "battito" tipico del bronzo), colpo iniziale smorzato. Filtrata e con molto riverbero: sembra fuori, lontano, non nella stanza.
    bell(level = 0.5, base = 196) {
      if (!ok) return; const t = ctx.currentTime + 0.02, out = ctx.createGain(); out.gain.value = 0.17 * level;
      motifScore?.block(12);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1050; lp.Q.value = 0.3; const lp2 = ctx.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 2200; const pn = ctx.createStereoPanner(); pn.pan.value = (Math.random() - 0.5) * 1.2;
      out.connect(lp); lp.connect(lp2); lp2.connect(pn); pn.connect(master); const vs = ctx.createGain(); vs.gain.value = 2.2; lp2.connect(vs); vs.connect(verbSend);
      // rapporti di una campana vera (non armonici), attacco leggermente morbido, ogni parziale con un suo piccolo vibrato/battimento e una sua durata
      const P = [[0.5, 1.0, 11, 0.5], [1, 0.85, 9, 0.7], [1.183, 0.6, 7, 0.9], [1.506, 0.4, 5.2, 1.1], [2, 0.42, 4.2, 0.8], [2.514, 0.2, 3, 1.3], [2.662, 0.16, 2.6, 0.6], [3.011, 0.14, 2.0, 1.0], [4.166, 0.07, 1.2, 1.5]];
      for (const [r, a2, d, bt] of P) for (const k of [0, 1]) {
        const o = ctx.createOscillator(), g = ctx.createGain(), f = base * r * (1 + (Math.random() - 0.5) * 0.002) * (k ? 1.0027 + Math.random() * 0.002 : 1); o.type = 'sine'; o.frequency.value = f;
        const at = 0.006 + 0.012 * r; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a2 * 0.5, t + at); g.gain.exponentialRampToValueAtTime(0.0008, t + d * (0.85 + Math.random() * 0.3));
        const lf = ctx.createOscillator(), lg = ctx.createGain(); lf.frequency.value = bt * (0.8 + Math.random() * 0.4); lg.gain.value = a2 * 0.5 * 0.28; lf.connect(lg); lg.connect(g.gain); lf.start(t); lf.stop(t + d + 0.1);   // il suono "respira"
        o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.1);
      }
      // colpo del batacchio: rumore scuro, breve, con un po' di corpo; piu' un velo di bronzo che vibra (rumore stretto che svanisce piano)
      const nb = ctx.createBufferSource(); nb.buffer = noiseBuf; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = base * 3.2; bp.Q.value = 0.9; const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.38, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.11); nb.connect(bp); bp.connect(ng); ng.connect(out); nb.start(t); nb.stop(t + 0.25);
      const wb = ctx.createBufferSource(); wb.buffer = noiseBuf; wb.playbackRate.value = 0.5; const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = base * 2.0; wf.Q.value = 14; const wg = ctx.createGain();
      wg.gain.setValueAtTime(0.0, t); wg.gain.linearRampToValueAtTime(0.05, t + 0.05); wg.gain.exponentialRampToValueAtTime(0.0005, t + 3.2); wb.connect(wf); wf.connect(wg); wg.connect(out); wb.start(t); wb.stop(t + 3.4);
    },
    // SOTTOFONDO DELLA SALA DELLA FOLLA: un bordone basso e dissonante (due toni quasi uguali che battono), un velo di rumore scuro e un sibilo acuto lontano;
    // Il livello lo decide chi lo usa; con gaps:false anche i silenzi seguono la regia della sala.
    crowdDrone(level = 0.5, { gaps = true } = {}) {
      if (!ok) return null; const t = ctx.currentTime, out = ctx.createGain(); out.gain.setValueAtTime(0, t); out.connect(master); out.connect(verbSend);
      const mk = (type, f, g) => { const o = ctx.createOscillator(), gn = ctx.createGain(); o.type = type; o.frequency.value = f; gn.gain.value = g; o.connect(gn); gn.connect(out); o.start(t); return { o, gn }; };
      const A = mk('sine', 46, 0.5), B = mk('sine', 48.7, 0.45), C = mk('triangle', 92.4, 0.12), D = mk('sine', 1830, 0.0035), E = mk('sine', 1871, 0.003);
      const lf = ctx.createOscillator(), lg = ctx.createGain(); lf.frequency.value = 0.09; lg.gain.value = 3; lf.connect(lg); lg.connect(C.o.frequency); lf.start(t);   // il tono medio vacilla piano
      const ns = ctx.createBufferSource(); ns.buffer = noiseBuf; ns.loop = true; ns.playbackRate.value = 0.4; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 210; lp.Q.value = 0.8; const ng = ctx.createGain(); ng.gain.value = 0.22;
      ns.connect(lp); lp.connect(ng); ng.connect(out); ns.start(t);
      const fl = sfxBuf.crowd_drone ? (() => { const sr = ctx.createBufferSource(), fg = ctx.createGain(); sr.buffer = sfxBuf.crowd_drone; sr.loop = true; fg.gain.value = 1.4; sr.connect(fg); fg.connect(out); sr.start(t); return sr; })() : null;   // sotto il drone sintetico: la registrazione "approaching threat"
      let lv = 0, gap = false, alive = true;
      const apply = (tc = 1.5) => { const n = ctx.currentTime; out.gain.cancelScheduledValues(n); out.gain.setTargetAtTime(gap ? 0 : lv * level * 0.5, n, tc); };
      const loop = () => { if (!alive) return; setTimeout(() => { if (!alive) return; gap = true; apply(0.35); setTimeout(() => { gap = false; apply(1.6); loop(); }, 1400 + Math.random() * 1800); }, 5000 + Math.random() * 6000); };
      if (gaps) loop();
      return {
        setLevel(l, tc = 1.5) { lv = l; apply(tc); },
        stop(tc = 1) { alive = false; const n = ctx.currentTime; out.gain.cancelScheduledValues(n); out.gain.setTargetAtTime(0, n, tc); setTimeout(() => { try { fl?.stop(); } catch (_) {} try { [A, B, C, D, E].forEach((x) => x.o.stop()); lf.stop(); ns.stop(); } catch (_) {} }, tc * 5000 + 500); },
      };
    },
    // gocce
    _drip(pan = 0) {
      if (!ok) return; const t = ctx.currentTime;
      const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner();
      o.type = 'sine'; const f0 = 1400 + Math.random() * 900;
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.55, t + 0.07);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.06, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0004, t + 0.18);
      p.pan.value = pan; o.connect(g); g.connect(p); p.connect(master); p.connect(verbSend); o.start(t); o.stop(t + 0.2);
    },
  };

  let dripOn = true, steps = [], lastStep = -1, stepSide = 1;
  async function loadSfx() {
    for (const n of ['crowd_drone', 'demon_growl', 'fire_swoosh', 'tv_agnese']) {
      try { const r = await fetch(`assets/audio/${n}.mp3`); if (!r.ok) throw new Error(r.status); sfxBuf[n] = await ctx.decodeAudioData(await r.arrayBuffer()); } catch (e) { console.warn('suono non caricato', n, e); }
    }
  }
  async function loadSteps() {
    try {
      const bufs = await Promise.all([0, 1, 2, 3, 4].map(async (i) => {
        const r = await fetch(`assets/audio/step${i}.mp3`); if (!r.ok) throw new Error(r.status);
        return ctx.decodeAudioData(await r.arrayBuffer());
      }));
      steps = bufs;
    } catch (e) { console.warn('passi: uso la sintesi', e); steps = []; }
  }
  function build() {
    const sr = ctx.sampleRate;
    // buffer di rumore bianco condiviso
    noiseBuf = ctx.createBuffer(1, sr * 2, sr);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    const comp = ctx.createDynamicsCompressor(); A.comp = comp; comp.threshold.value = -14; comp.ratio.value = 5;
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(comp); comp.connect(ctx.destination);
    motifScore = createMemoryMotif(ctx, master, () => ok && !paused && !silenced && duckLevel > .5);

    // riverbero sintetico: impulso di rumore con decadimento (≈2.6 s), filtrato
    const len = Math.floor(sr * 2.6), ir = ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) { const a = ir.getChannelData(c); for (let i = 0; i < len; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    verb = ctx.createConvolver(); verb.buffer = ir;
    const vf = ctx.createBiquadFilter(); vf.type = 'lowpass'; vf.frequency.value = 2400; reverbLP = vf;
    verbSend = ctx.createGain(); verbSend.gain.value = 0.35;
    verbSend.connect(vf); vf.connect(verb); verb.connect(master);
    // Gli accenti discreti seguono gli stessi silenzi dell'ambiente principale.
    accents = ctx.createGain(); accents.gain.value = 1; accents.connect(master);
    const accentWet = ctx.createGain(); accentWet.gain.value = 0.45; accents.connect(accentWet); accentWet.connect(verbSend);

    // ambiente: rumore marrone filtrato con lenta modulazione
    const ab = ctx.createBuffer(1, sr * 6, sr), ad = ab.getChannelData(0); let last = 0;
    for (let i = 0; i < ad.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; ad[i] = last * 3.5; }
    const as = ctx.createBufferSource(); as.buffer = ab; as.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
    amb = ctx.createGain(); amb.gain.value = 0.5;
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 70; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
    as.connect(lp); lp.connect(amb); amb.connect(master); as.start(); ambLP = lp;
    tensionLayer = createTensionLayer(ctx, noiseBuf, master);
    // se nessuno aggiorna la tensione (cappella, spazio, finale) lo strato si spegne e l'acustica torna neutra
    setInterval(() => { if (tensionOn && ctx.currentTime - tensionAt > 0.7) { tensionOn = false; tensionLayer.set(0, 0); A.setRoom('base'); } }, 500);

    // ronzio elettrico 50/100/150 Hz
    hum = ctx.createGain(); hum.gain.value = 0.035; hum.connect(master);
    for (const [f, v] of [[50, 1], [100, 0.6], [150, 0.25]]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
      const g = ctx.createGain(); g.gain.value = v * 0.5;
      const bp = ctx.createBiquadFilter(); bp.type = 'lowpass'; bp.frequency.value = 400;
      o.connect(bp); bp.connect(g); g.connect(hum); o.start();
    }

    // gocce a intervalli irregolari
    (function loop() {
      setTimeout(() => { if (dripOn && ctx.state === 'running') A._drip((Math.random() - 0.5) * 1.6); loop(); }, 2500 + Math.random() * 6500);
    })();
  }
  return A;
}

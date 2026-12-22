// La TV del magazzino: quando ti avvicini e la guardi si accende da sola: statica, poi suor Agnese che avanza nel corridoio
// fino a riempire lo schermo; poi si spegne. Una volta sola per partita. Lo schermo è un piano con canvas a bassa risoluzione sopra lo schermo spento del modello.
// La luce è soffusa: un alone morbido sul pavimento davanti e uno piccolo attorno allo schermo, che tremolano col segnale (niente righe nette).
import * as THREE from 'three';
import { PHOTO } from '../personal.js';

const radial = (stops, w = 128, h = 128) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); stops.forEach(([o, a]) => r.addColorStop(o, `rgba(255,255,255,${a})`)); g.fillStyle = r; g.fillRect(0, 0, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };

export function createTv({ camera, audio }) {
  const T = { g: null, state: 'idle', t: 0, seen: 0, plane: null, glow: null, floor: null, acc: 0, pos: new THREE.Vector3() };
  const W = 64, H = 48, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const cx = cv.getContext('2d'), img = cx.createImageData(W, H);
  const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.LinearFilter; tex.colorSpace = THREE.SRGBColorSpace;
  // statica fioca e morbida (schermo vecchio, poco luminoso), con bordi scuri e una fascia di rullaggio; smear: 0..1 = posizione della macchia scura che attraversa
  const noise = (smear, roll) => {
    const d = img.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = x / (W - 1) - 0.5, v = y / (H - 1) - 0.5;
      const e = Math.max(Math.abs(u), Math.abs(v)) * 2, ee = Math.min(1, Math.max(0, (e - 0.8) / 0.2));
      let k = 1 - ee * ee * (3 - 2 * ee) * 0.4 - (u * u + v * v) * 0.25;       // schermo pieno: si scurisce solo un filo sul bordo, come un tubo catodico
      k *= 0.82 + 0.18 * Math.sin((y / H) * 6.28 * 14 + roll * 3);             // linee di scansione appena percettibili
      k *= 1 + 0.35 * Math.exp(-(((y / H) - roll % 1.2 + 0.1) ** 2) / 0.012);   // fascia chiara che scorre
      let n = (34 + Math.random() * 120) * Math.max(0, k);
      if (smear != null) {                                                       // macchia scura sfocata, senza forma: passa da sinistra a destra in un attimo
        const sx = -0.25 + smear * 1.5, dx = (x / W) - sx, m = Math.exp(-(dx * dx) / 0.012) * Math.exp(-((v + 0.05 + (Math.random() - 0.5) * 0.1) ** 2) / 0.16);
        n *= 1 - 0.93 * m;
      }
      const i = (y * W + x) * 4; d[i] = n * 0.86; d[i + 1] = n * 0.97; d[i + 2] = n * 1.08; d[i + 3] = 255;
    }
    cx.putImageData(img, 0, 0); tex.needsUpdate = true;
  };
  // LA FOTO: dopo la statica, per ~1,8 s compare la propria foto col volto bruciato, se esiste, in bianco e nero sporco, tremolante, con un'ombra che ci passa sopra.
  // E' una sola immagine ferma su un canvas 128x96: nessun costo in piu'.
  const PW = 128, PH = 96, pcv = document.createElement('canvas'); pcv.width = PW; pcv.height = PH; const pg = pcv.getContext('2d');
  const ptex = new THREE.CanvasTexture(pcv); ptex.magFilter = THREE.LinearFilter; ptex.colorSpace = THREE.SRGBColorSpace;
  let photo = null;
  if (PHOTO) { const img0 = new Image(); img0.onload = () => { photo = img0; }; img0.src = 'assets/tex/' + PHOTO; }
  const drawPhoto = (t) => {
    pg.fillStyle = '#05080a'; pg.fillRect(0, 0, PW, PH);
    if (photo) { const hh = PH - 4, ww = hh * photo.width / photo.height, jx = (Math.random() - 0.5) * 3, jy = (Math.random() - 0.5) * 2; pg.save(); pg.filter = 'grayscale(1) contrast(1.25) brightness(0.9)'; pg.drawImage(photo, (PW - ww) / 2 + jx, 2 + jy, ww, hh); pg.restore(); }
    pg.fillStyle = 'rgba(70,110,130,0.18)'; pg.fillRect(0, 0, PW, PH);                                       // tinta fredda
    const sh = 0.5 + 0.5 * Math.sin(t * 5.0); pg.fillStyle = `rgba(0,0,0,${0.35 * sh})`; pg.fillRect(((t * 0.55) % 1.4 - 0.2) * PW, 0, PW * 0.16, PH);   // ombra che passa
    for (let i = 0; i < 90; i++) { const v = 90 + Math.random() * 150; pg.fillStyle = `rgba(${v},${v},${v},0.22)`; pg.fillRect(Math.random() * PW, Math.random() * PH, 1, 1); }   // grana
    for (let y = 0; y < PH; y += 3) { pg.fillStyle = 'rgba(0,0,0,0.22)'; pg.fillRect(0, y, PW, 1); }          // linee di scansione
    if (Math.random() < 0.18) { pg.fillStyle = 'rgba(200,220,230,0.16)'; pg.fillRect(0, Math.random() * PH, PW, 2 + Math.random() * 4); }   // disturbo orizzontale
    ptex.needsUpdate = true;
  };
  // SUOR AGNESE: il filmato (5 s) e' una tavola di 8x8 fotogrammi, non un <video>: nessun codec o permesso di riproduzione, funziona offline e costa un solo canvas 240x180.
  const NUN = { w: 240, h: 180, cols: 8, n: 64, fps: 12.6, dur: 5.04 }, ncv = document.createElement('canvas'); ncv.width = NUN.w; ncv.height = NUN.h; const ng = ncv.getContext('2d');
  const ntex = new THREE.CanvasTexture(ncv); ntex.colorSpace = THREE.SRGBColorSpace; ntex.generateMipmaps = false; ntex.minFilter = THREE.LinearFilter;
  let nun = null;   // finche' (o se) la tavola non arriva, la TV mostra solo la statica come prima
  const sheet = new Image(); sheet.onload = () => { if (globalThis.createImageBitmap) createImageBitmap(sheet).then((b) => { nun = b; }, () => { nun = sheet; }); else nun = sheet; }; sheet.src = 'assets/tex/tv_agnese.webp';
  const drawNun = (t) => {
    const { w, h, cols, n, fps } = NUN, i = Math.min(n - 1, Math.max(0, Math.floor(t * fps))), sx = (i % cols) * w, sy = Math.floor(i / cols) * h;
    ng.globalAlpha = 1; ng.drawImage(nun, sx, sy, w, h, 0, 0, w, h);
    if (Math.random() < 0.3) { const y = Math.random() * h * 0.9, b = 5 + Math.random() * 14; ng.drawImage(nun, sx, sy + y, w, Math.min(b, h - y), (Math.random() - 0.5) * 22, y, w, Math.min(b, h - y)); }   // righe agganciate male
    ng.fillStyle = 'rgba(0,0,0,0.2)'; for (let y = 0; y < h; y += 3) ng.fillRect(0, y, w, 1);                    // linee di scansione
    for (let k = 0; k < 170; k++) { const v = 90 + Math.random() * 150; ng.fillStyle = `rgba(${v},${v},${v},0.2)`; ng.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }   // grana
    const roll = ((t * 0.42) % 1.3 - 0.15) * h; ng.fillStyle = 'rgba(190,215,230,0.07)'; ng.fillRect(0, roll, w, h * 0.13);       // fascia chiara che scorre
    ntex.needsUpdate = true;
  };
  // g: gruppo dell'oggetto (centrato su x,z con la base a terra, davanti = +z)
  T.attach = (g, { sw = 0.315, sh = 0.24, x = 0.006, y = 0.266, z = 0.1825 } = {}) => {
    T.g = g;
    T.plane = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: true })); T.plane.position.set(x, y, z); T.plane.visible = false; g.add(T.plane);
    const soft = (map, size, pos, rotX) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), new THREE.MeshBasicMaterial({ map, color: 0x8fa8d8, blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.position.set(...pos); if (rotX) m.rotation.x = rotX; m.visible = false; g.add(m); return m; };
    T.floor = soft(radial([[0, 0.55], [0.35, 0.28], [0.7, 0.08], [1, 0]], 128, 128), [2.4, 1.9], [x, 0.012, z + 0.95], -Math.PI / 2);    // alone sul pavimento davanti
    T.glow = soft(radial([[0, 0.5], [0.3, 0.22], [0.7, 0.05], [1, 0]], 128, 128), [0.9, 0.8], [x, y, z + 0.12], 0);                         // bagliore attorno allo schermo (piano, non una riga)
  };
  const p = new THREE.Vector3(), f = new THREE.Vector3(), d = new THREE.Vector3();
  T.reset = () => { T.state = 'idle'; T.t = 0; T.seen = 0; [T.plane, T.glow, T.floor].forEach((m) => { if (m) m.visible = false; }); };
  T.update = (dt, enabled = true) => {
    if (!T.g || !enabled || T.state === 'done') return;
    T.g.getWorldPosition(p); camera.getWorldDirection(f); d.copy(p).sub(camera.position); const dist = d.length(); d.normalize();
    if (T.state === 'idle') { if (dist < 6 && dist > 1.2 && d.dot(f) > 0.6) T.seen += dt; else T.seen = Math.max(0, T.seen - dt); if (T.seen > 0.6) { T.state = 'on'; T.t = 0; T.acc = 0; [T.plane, T.glow, T.floor].forEach((m) => { m.visible = true; }); noise(null, 0); T.cut = nun ? (photo ? 3.9 : 1.6) : Infinity; T.end = nun ? T.cut + NUN.dur + 0.4 : 3.9; T.pos.set(p.x, 0.5, p.z); T.plane.material.map = tex; audio.tvStatic(nun ? T.cut : T.end, T.pos, 1); } return; }
    T.t += dt; T.acc += dt;
    // TEMPI: 0-1,6 s statica, 1,6-3,4 s la foto (solo se il profilo ne ha una), 0,5 s statica, poi suor Agnese avanza per 5 s, un ultimo strappo di statica e si spegne
    const showPhoto = !!photo && T.t > 1.6 && T.t < 3.4, showNun = !!nun && T.t > T.cut && T.t < T.cut + NUN.dur, map = showNun ? ntex : showPhoto ? ptex : tex;
    if (T.plane.material.map !== map) { T.plane.material.map = map; T.acc = 1; if (showPhoto) audio.swell?.(1.2, 0.18); if (showNun) audio.tvVoice?.(T.pos); else if (T.t > T.cut) audio.tvStatic(T.end - T.t, T.pos, 1); }
    if (T.acc > 0.06) { T.acc = 0; if (showNun) drawNun(T.t - T.cut); else if (showPhoto) drawPhoto(T.t); else noise(null, T.t); }
    // tremolio della luce col segnale, accensione e spegnimento morbidi
    const fade = Math.min(1, T.t / 0.25) * Math.min(1, Math.max(0, (T.end - T.t) / 0.2)), fl = 0.8 + Math.random() * 0.2 - (map !== tex && Math.random() < 0.2 ? 0.3 : 0);
    T.floor.material.opacity = 0.34 * fl * fade; T.glow.material.opacity = 0.3 * fl * fade;
    if (T.t > T.end) { T.state = 'done'; [T.plane, T.glow, T.floor].forEach((m) => { m.visible = false; }); }
  };
  return T;
}

// Il kit del villaggio: case a graticcio, patibolo, lanterne, botti, casse, carro. Misure in metri.
// createKit({ base }) -> { materials, ready, builder() }. Un builder raccoglie i pezzi e finish() li fonde per materiale.
import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';

const V3 = THREE.Vector3, { PI } = Math;
export const rng = (seed) => () => { seed = (seed * 16807 + 11) % 2147483647; return seed / 2147483647; };

export const NOISE = `float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`;
// la foto delle fiamme fatta salire: due letture sfasate che si sostituiscono, piu' un tremolio
export const FLAME = `vec3 flames(sampler2D m, vec2 uv, float seed, float t, float wide){
    float a=vn(vec2(uv.x*3.+seed*9.,uv.y*3.-t*2.1)), b=vn(vec2(uv.x*8.+seed*3.,uv.y*7.-t*4.3));
    vec2 d=vec2((a-.5)*.16+(b-.5)*.07,(b-.5)*.08)*(.2+uv.y);
    float u0=fract(seed*7.31)*(1.-wide), x=fract(seed*3.7)<.5?uv.x:1.-uv.x; vec3 c=vec3(0.);
    for(int i=0;i<2;i++){ float p=fract(t*.62+seed+float(i)*.5), w=1.-abs(2.*p-1.);
      c+=texture2D(m,clamp(vec2(u0+float(i)*.11*(1.-wide)+x*wide,uv.y*(1.-.04*sin(t*7.+seed*40.))-p*.2+.06)+d,.003,.997)).rgb*w; }
    return c; }`;

// bronzo vecchio dipinto al volo: fondo bruno, chiazze e colature di verderame, fuliggine, graffi, butterature e qualche incrinatura
function patina() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'), r = rng(29);
  g.fillStyle = '#2e261c'; g.fillRect(0, 0, 1024, 512);
  const blot = (x, y, rad, color) => { for (const dx of [-1024, 0, 1024]) { const gr = g.createRadialGradient(x + dx, y, 0, x + dx, y, rad); gr.addColorStop(0, `rgba(${color})`); gr.addColorStop(1, `rgba(${color.replace(/[^,]+$/, '0')})`); g.fillStyle = gr; g.fillRect(x + dx - rad, y - rad, rad * 2, rad * 2); } };
  // ruggine bruna e verderame spento: nuvole di tante macchie sfumate, che si impastano
  for (let i = 0; i < 70; i++) { const x = r() * 1024, y = r() * 512, spread = 24 + r() * 80, tone = i % 3 === 0 ? '112,58,26,.24' : i % 3 === 1 ? '52,100,86,.32' : '92,128,108,.22';
    for (let k = 0; k < 90; k++) blot(x + (r() - .5) * spread * 2, y + (r() - .5) * spread * 1.3, 4 + r() * 22, tone); }
  // croste chiare di ossido, a grumi
  for (let i = 0; i < 26; i++) { const x = r() * 1024, y = r() * 512; for (let k = 0; k < 40; k++) blot(x + (r() - .5) * 60, y + (r() - .5) * 34, 2 + r() * 7, '128,156,134,.4'); }
  for (let i = 0; i < 150; i++) blot(r() * 1024, r() * 512, 14 + r() * 60, '8,6,4,.5');
  for (let i = 0; i < 220; i++) { const x = r() * 1024, y = r() * 420, l = 30 + r() * 160; g.fillStyle = r() < .4 ? 'rgba(84,104,90,.13)' : 'rgba(6,4,3,.24)'; g.fillRect(x, y, 1 + r() * 4, l); }
  g.lineWidth = 1.2; for (let i = 0; i < 260; i++) { const x = r() * 1024, y = r() * 512; g.strokeStyle = 'rgba(150,126,88,.32)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 46, y + (r() - .5) * 14); g.stroke(); }
  for (let i = 0; i < 5200; i++) { g.fillStyle = r() < .82 ? 'rgba(6,5,3,.6)' : 'rgba(128,132,112,.25)'; g.fillRect(r() * 1024, r() * 512, 1 + r() * 2.6, 1 + r() * 2.6); }
  for (let i = 0; i < 9; i++) { let x = r() * 1024, y = 260 + r() * 250; g.strokeStyle = 'rgba(3,2,1,.9)'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 9; k++) { x += (r() - .5) * 34; y -= 6 + r() * 20; g.lineTo(x, y); } g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

export function createKit({ base = new URL('.', import.meta.url).href } = {}) {
  const loader = new THREE.TextureLoader(), jobs = [];
  const tex = (name, srgb = true, wrap = true, ext = 'jpg') => {
    let done; jobs.push(new Promise((res) => { done = res; }));
    const t = loader.load(`${base}tex/${name}.${ext}`, done, undefined, done);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  };
  const std = (name, o = {}, normal = true) => new THREE.MeshStandardMaterial({ map: tex(name), normalMap: normal ? tex(name + '_n', false) : null, roughness: .92, metalness: 0, ...o });
  const glass = tex('finestra', true, false);
  // dettagli ritagliati, con la trasparenza
  const cut = (name, o = {}) => { const t = tex(name, true, false, 'webp'); return new THREE.MeshStandardMaterial({ map: t, alphaTest: .5, side: THREE.DoubleSide, roughness: .85, metalness: 0, ...o }); };
  // tile = quanti metri copre una ripetizione
  const materials = {
    ciottoli: std('ciottoli', { roughness: .62, color: 0xaeb1b8, envMapIntensity: .75 }),
    lastre: std('blocchi', { roughness: .66, color: 0xaeb0b4 }),
    pietra: std('pietre', { color: 0xb4b0aa }),
    intonaco: std('intonaco', { color: 0x8d877c }),
    trave: std('travi', { color: 0xb09a86, roughness: .86 }),
    assi: std('assi', { color: 0xc4b8aa, roughness: .8 }),
    ardesia: std('ardesia', { color: 0x9aa3ae, roughness: .58, metalness: .08 }),
    porta: std('porta', { color: 0xc8bfb4, roughness: .8 }),
    finestra: new THREE.MeshStandardMaterial({ map: glass, emissiveMap: tex('finestra_e', true, false), emissive: 0xffffff, emissiveIntensity: 1.9, roughness: .35, metalness: .1 }),
    buia: new THREE.MeshStandardMaterial({ map: glass, color: 0x6c7482, roughness: .18, metalness: .35 }),
    ferro: new THREE.MeshStandardMaterial({ color: 0x23211f, roughness: .5, metalness: .7 }),
    corda: new THREE.MeshStandardMaterial({ color: 0x77664a, roughness: .95 }),
    iuta: new THREE.MeshStandardMaterial({ color: 0x2f281f, roughness: 1, flatShading: true }),
    tela: new THREE.MeshStandardMaterial({ color: 0x3a3430, roughness: 1, side: THREE.DoubleSide }),
    fiamma: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.45, .55), toneMapped: true }),
    bando: cut('bando', { color: 0xb9ac98 }),
    insegna: cut('insegna', { color: 0xe6ddd2, metalness: .15, roughness: .65 }),
    stendardo: cut('stendardo', { color: 0xd8c8c0 }),
  };
  const like = (from, o) => { const m = materials[from].clone(); m.setValues(o); return m; };
  const wall = tex('muro'), wallN = tex('muro_n', false), arso = tex('legno_arso'), arsoN = tex('legno_arso_n', false);
  const clock = { value: 0 }, blaze = { value: 1 }, fireMap = tex('fiamme', true, false), coals = tex('braci');
  // le braci respirano: a chiazze si accendono e si smorzano (nello spazio del mondo, piu' vive vicino a terra)
  const breathe = (material, chunk, apply) => {
    material.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = clock;
      sh.vertexShader = 'varying vec3 vEw;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vEw=(modelMatrix*vec4(transformed,1.)).xyz;');
      sh.fragmentShader = `uniform float uTime; varying vec3 vEw; ${NOISE}\n` + sh.fragmentShader.replace(chunk, `${chunk}
        float br=vn(vec2(vEw.x+vEw.y*.7,vEw.z-vEw.y*.4)*2.1+vec2(uTime*.13,-uTime*.09)); br=smoothstep(.12,.66,br)*(.82+.18*sin(uTime*1.9+br*23.)); ${apply}`);
    };
    return material;
  };
  // fuliggine sui muri passati dal fuoco: grigiore, chiazze nere e colature (coordinate del mondo)
  const sooty = (material, amount) => {
    material.onBeforeCompile = (sh) => {
      sh.uniforms.uSoot = { value: amount };
      sh.vertexShader = 'varying vec3 vEw;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vEw=(modelMatrix*vec4(transformed,1.)).xyz;');
      sh.fragmentShader = `uniform float uSoot; varying vec3 vEw; ${NOISE}\n` + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        vec2 sp=vec2(vEw.x+vEw.z,vEw.y);
        float patchy=vn(sp*.8)*.6+vn(sp*2.3+7.)*.28+vn(sp*6.5+3.)*.12;
        float streak=vn(vec2(sp.x*4.5,sp.y*.4+vn(sp*1.5)*.6));
        float soot=clamp(smoothstep(.4,.72,patchy)+smoothstep(.55,.9,streak)*.55,0.,1.);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.3,.59,.11))),.65*uSoot);
        diffuseColor.rgb*=mix(1.,mix(.86,.13,soot),uSoot);`);
    };
    return material;
  };
  // lingua nera lasciata sul muro sopra un'apertura da cui e' uscito il fuoco
  const licked = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, uniforms: THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    vertexShader: `attribute float aSeed; attribute float aK; varying vec2 vUv; varying float vS; varying float vK;
      #include <fog_pars_vertex>
      void main(){ vUv=uv; vS=aSeed; vK=aK; vec4 mvPosition=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `varying vec2 vUv; varying float vS; varying float vK; ${NOISE}
      #include <fog_pars_fragment>
      void main(){ float wob=vn(vec2(vUv.x*5.+vS*11.,vUv.y*3.))-.5, x=abs((vUv.x-.5)*2.+wob*.7*(.3+vUv.y)), w=mix(.72,1.,vUv.y);
        float a=smoothstep(w,w*.2,x)*smoothstep(1.,.3,vUv.y+wob*.3)*smoothstep(0.,.12,vUv.y)*(.6+.8*vn(vUv*vec2(9.,4.)+vS*23.));
        gl_FragColor=vec4(.004,.003,.002,clamp(a,0.,1.)*vK);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }` });
  // finestra o porta sfondata: nessun disegno piatto. Dietro il vano c'e' una stanza bruciata finta (si segue lo sguardo fino a
  // pavimento, pareti, soffitto e a una trave caduta nel mezzo), cosi' la prospettiva cambia muovendosi. Telaio e montanti sono legni veri
  const opening = (door) => {
    const m = new THREE.ShaderMaterial({ fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uMap: { value: fireMap }, uTime: clock, uFlames: blaze, uDoor: { value: door } },
      vertexShader: `attribute float aSeed; attribute vec2 aSize; varying vec2 vUv; varying float vS; varying vec2 vSize; varying vec3 vW; varying vec3 vN;
        #include <fog_pars_vertex>
        void main(){ vUv=uv; vS=aSeed; vSize=aSize; vW=(modelMatrix*vec4(position,1.)).xyz; vN=mat3(modelMatrix)*normal; vec4 mvPosition=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D uMap; uniform float uTime; uniform float uDoor; uniform float uFlames; varying vec2 vUv; varying float vS; varying vec2 vSize; varying vec3 vW; varying vec3 vN; ${NOISE} ${FLAME}
        #include <fog_pars_fragment>
        void main(){ float flick=.82+.18*vn(vec2(uTime*5.+vS*30.,vS*7.));
          vec3 n=normalize(vN), t=normalize(cross(vec3(0.,1.,0.),n)), V=normalize(vW-cameraPosition);
          vec3 d=vec3(dot(V,t),V.y,max(-dot(V,n),.02)), o=vec3((vUv.x-.5)*vSize.x,vUv.y*vSize.y,0.);
          float W=vSize.x*.5+.5, lo=mix(-.6,0.,uDoor), hi=vSize.y+.45, D=2.1;
          vec3 wall=vec3(d.x>0.?W:-W,d.y>0.?hi:lo,D), dd=mix(vec3(-1.),vec3(1.),step(0.,d))*max(abs(d),vec3(1e-4)), k=(wall-o)/dd;
          float far=min(k.x,min(k.y,k.z)); vec3 h=o+d*far; float up=max(h.y-lo,0.), lift=exp(-up*1.15), c1;
          vec3 c;
          if(far==k.y && d.y<0.){ c1=smoothstep(.48,.86,vn(h.xz*4.+vS*17.+vec2(0.,uTime*.12))); c=vec3(.035,.009,.002)+vec3(.8,.2,.022)*c1; }
          else if(far==k.y){ float joist=step(fract(h.x*1.9+vS*3.),.32); c=vec3(.085,.022,.004)*(.25+1.2*vn(h.xz*2.6+vS*5.))*(1.-.93*joist); }
          else { vec2 q=far==k.z?h.xy:h.zy+vec2(3.1,0.);
            float soot=vn(q*2.1+vS*13.)*.65+vn(q*6.3+vS*29.)*.35;
            c=vec3(.27,.068,.01)*lift*(.15+1.5*smoothstep(.25,.8,soot))+vec3(.005,.002,.001);
            c+=vec3(.6,.14,.012)*smoothstep(.5,.0,up-.12)*smoothstep(.4,.85,vn(q*vec2(6.,9.)+vS*19.+vec2(0.,uTime*.2)));
            c*=1.-.9*step(abs(h.y-lo-.9-vS*.6-(vS-.5)*q.x*1.6),.075)*step(k.z,far+1e-3);   // un travetto contro il muro di fondo
            if(far==k.x) c*=.55; }
          c+=flames(uMap,vec2(h.x/(2.*W)+.5,up/(hi-lo)*1.3),vS,uTime,.55)*1.25*uFlames*step(k.z,far+1e-3);
          // la trave caduta a meta' stanza: nera, con il riverbero sotto
          float mid=(D*.42)/dd.z; if(mid<far){ vec3 m=o+d*mid; float off=m.y-lo-.75-vS*.55-m.x*(vS-.5)*1.5;
            if(abs(off)<.07) c=vec3(.006,.003,.002)+vec3(.16,.038,.004)*smoothstep(.0,-.07,off); }
          // vicino al vano si e' in ombra: da' lo spessore del muro
          c*=(.18+.82*smoothstep(.0,.55,h.z))*flick;
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }` });
    return m;
  };
  Object.assign(materials, {
    carbone: new THREE.MeshStandardMaterial({ map: arso, normalMap: arsoN, color: 0xb4aea8, roughness: .84, side: THREE.DoubleSide }),
    ardente: breathe(new THREE.MeshStandardMaterial({ map: tex('trave_ardente'), emissiveMap: tex('trave_ardente_e'), emissive: 0xffffff, emissiveIntensity: 2.2, color: 0x8a827c, roughness: .85 }), '#include <emissivemap_fragment>', 'totalEmissiveRadiance*=br;'),
    brace: breathe(new THREE.MeshBasicMaterial({ map: coals, color: new THREE.Color(1.5, 1.35, 1.25) }), '#include <map_fragment>', 'diffuseColor.rgb*=mix(vec3(.11,.1,.1),vec3(1.),br);'),
    trave_f: like('trave', { color: 0x80746a }),
    pietra_b: sooty(like('pietra', { color: 0xa29a92 }), .6),
    fuliggine: licked,
    maceria: new THREE.MeshStandardMaterial({ map: tex('macerie'), normalMap: tex('macerie_n', false), color: 0xaaa29a, roughness: .88 }),
    intonaco_b: sooty(new THREE.MeshStandardMaterial({ map: wall, normalMap: wallN, color: 0x746e68, roughness: .95, side: THREE.DoubleSide }), 1),
    ardesia_b: like('ardesia', { color: 0x666a72, side: THREE.DoubleSide }),
    rogo: opening(0), rogo_porta: opening(1),
    vuota: new THREE.MeshStandardMaterial({ color: 0x070605, roughness: 1 }),
    bronzo: (() => { const t = patina(); return new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 2.4, color: 0xa6a29a, roughness: .9, metalness: .3, envMapIntensity: .25, side: THREE.DoubleSide, vertexColors: true }); })(),
    // per il quartiere di notte: aperture chiuse (vetri a piombo, scuri, portoni) e legno dei carri con la venatura
    sbarrata: like('buia', { color: 0x7d8590 }),
    porta_arsa: like('porta', { color: 0x8c7a6c, roughness: .9 }),
    legno_carro: like('trave', { color: 0xb48a66, roughness: .93, envMapIntensity: .35 }),
    legno_bruciato: like('trave', { color: 0x46403c, roughness: .95, envMapIntensity: .25, side: THREE.DoubleSide }),   // annerito, ma si vede ancora che e' legno
  });
  // sotto il fuoco ogni materiale prende la sua versione bruciata
  // case ancora in piedi ma passate dal fuoco: annerite, con le fiamme dietro finestre e porte
  const SCORCH = { pietra: 'pietra_b', intonaco: 'intonaco_b', trave: 'trave_f', assi: 'trave_f', ardesia: 'ardesia_b', tela: 'carbone', finestra: 'rogo', buia: 'vuota', porta: 'rogo_porta' };
  const BURNT = { trave: 'carbone', assi: 'carbone', tela: 'carbone', iuta: 'carbone', corda: 'carbone', porta: 'carbone', pietra: 'pietra_b', intonaco: 'intonaco_b', ardesia: 'ardesia_b', lastre: 'maceria' };
  const TILE = { pietra_b: 2.4, maceria: 2.6, intonaco_b: 2.8, carbone: 1.25, legno_carro: 1.3, legno_bruciato: 1.3, ardente: 1.3, brace: .9, trave_f: 1.5, ardesia_b: 2.4, ciottoli: 2.3, lastre: 2.4, pietra: 2.4, intonaco: 3.2, trave: 1.5, assi: 2.6, ardesia: 2.4 };

  function builder() {
    const parts = {}, lights = [], stack = [new THREE.Matrix4()], top = () => stack[stack.length - 1];
    let skin = null;
    const put = (mat, g) => { mat = skin?.[mat] ?? mat; if (g.index) { const n = g.toNonIndexed(); g.dispose(); g = n; } g.applyMatrix4(top()); (parts[mat] ??= []).push(g); };
    const B = {
      lights,
      burnt(fn) { const prev = skin; skin = BURNT; fn(); skin = prev; },
      scorched(fn, over) { const prev = skin; skin = { ...SCORCH, ...over }; fn(); skin = prev; },
      world(x, y, z) { return new V3(x, y, z).applyMatrix4(top()); },
      // come at(), ma con un'inclinazione qualsiasi
      place(x, y, z, rx, ry, rz, fn) { const m = new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new V3(1, 1, 1)); stack.push(top().clone().multiply(m)); fn(); stack.pop(); },
      // entra in un sistema di riferimento spostato e girato
      at(x, y, z, ry, fn) { const m = new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), ry), new V3(1, 1, 1)); stack.push(top().clone().multiply(m)); fn(); stack.pop(); },
      // scatola con le coordinate della texture in metri; `swap` gira la venatura, altrimenti le travi seguono il lato lungo
      box(mat, sx, sy, sz, x, y, z, { rx = 0, ry = 0, rz = 0, swap, flipV = false, off } = {}) {
        const g = new THREE.BoxGeometry(sx, sy, sz), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, t = TILE[skin?.[mat] ?? mat] || TILE[mat] || 1;
        const ou = off ? off[0] : ((x * 7.31 + z * 3.17) % 1 + 1) % 1, ov = off ? off[1] : ((y * 5.77 + x * 1.93) % 1 + 1) % 1;
        for (let i = 0; i < p.count; i++) {
          const ax = Math.abs(n.getX(i)) > .5, ay = Math.abs(n.getY(i)) > .5;
          let u = ax ? p.getZ(i) : p.getX(i), v = ay ? p.getZ(i) : p.getY(i);
          const su = swap ?? ((mat === 'trave' || mat === 'legno_carro' || mat === 'legno_bruciato') && (ax ? sz : sx) > (ay ? sz : sy));
          if (su) [u, v] = [v, u];
          if (flipV) v = -v;
          uv.setXY(i, u / t + ou, v / t + ov);
        }
        if (rz) g.rotateZ(rz); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); g.translate(x, y, z); put(mat, g);
      },
      // un pannello piatto con la texture intera (porta, finestra)
      card(mat, w, h, x, y, z) {
        const g = new THREE.PlaneGeometry(w, h); g.translate(x, y, z);
        // ogni apertura in fiamme ha un suo seme, cosi' non ardono tutte uguali
        const name = skin?.[mat] ?? mat, fire = name.startsWith('rogo');
        const shut = name === 'sbarrata' || name === 'porta_arsa';
        if (fire || shut || name === 'vuota') {
          const p = new V3(x, y, z).applyMatrix4(top()), s = Math.abs(Math.sin(p.x * 12.9 + p.y * 78.2 + p.z * 37.7) * 43758.5) % 1, all = (v) => new THREE.BufferAttribute(new Float32Array(4).fill(v), 1);
          if (fire) { g.setAttribute('aSeed', all(s)); g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array([w, h, w, h, w, h, w, h]), 2)); }
          const up = Math.min(1.5, h * 1.35), mark = new THREE.PlaneGeometry(w * 1.7, up); mark.translate(x, y + h / 2 - .22 + up / 2, z + .07);
          mark.setAttribute('aSeed', all(s)); mark.setAttribute('aK', all(fire ? .74 : .72)); put('fuliggine', mark);
          if (shut) B.close(name, w, h, x, y, z, s);
          if (fire) B.broken(name === 'rogo_porta', w, h, x, y, z, s);
        }
        put(mat, g);
      },
      // apertura sfondata: stipiti arsi, un montante spezzato e quel che resta della traversa (sulla porta un'asse di traverso)
      broken(door, w, h, x, y, z, s) {
        const q = (k) => (s * k) % 1, wood = 'legno_bruciato', e = .08;
        for (const side of [-1, 1]) B.box(wood, e, h, .1, x + side * (w / 2 - e / 2), y, z + .04, { rz: (q(side > 0 ? 3 : 7) - .5) * .024 });
        B.box(wood, w, e, .1, x, y + h / 2 - e / 2, z + .042);
        if (door) { B.box(wood, w * 1.06, .17, .05, x, y - h * .14 + (q(11) - .5) * .2, z + .075, { rz: .27 + (q(13) - .5) * .2 }); return; }
        B.box(wood, w + .05, e * 1.1, .14, x, y - h / 2 + e / 2, z + .058);
        const bx = x + (q(17) - .5) * w * .2, top = y + h / 2 - e, bot = y - h / 2 + e, cut = bot + (top - bot) * (.28 + .32 * q(19));
        B.box(wood, .05, cut - bot, .045, bx, (cut + bot) / 2, z + .024, { rz: (q(21) - .5) * .05 });
        if (q(23) > .3) { const len = (top - cut) * (.4 + .35 * q(29)); B.box(wood, .05, len, .045, bx + .015, top - len / 2, z + .024, { rz: (q(31) - .5) * .4 }); }
        const ty = y + h * .07, half = w / 2 - e;
        if (q(37) > .55) B.box(wood, half * 2, .045, .04, x, ty, z + .03, { rz: (q(41) - .5) * .09 });
        else { B.box(wood, half * .75, .045, .04, x - half * .62, ty - .02, z + .03, { rz: -.14 * q(43) - .03 }); B.box(wood, half * .34, .045, .04, x + half * .83, ty, z + .03, { rz: .1 }); }
      },
      // davanti a un'apertura chiusa: scuri accostati, oppure assi inchiodate di traverso
      close(name, w, h, x, y, z, s) {
        const q = (k) => (s * k) % 1, board = (by, tilt, k) => B.box('legno_carro', w * 1.22, .12, .035, x + (q(k) - .5) * .08, by, z + .035 + k * .0007, { rz: tilt });
        if (name === 'porta_arsa') { if (q(7) > .4) board(y + h * .12, (q(11) - .5) * .5, 3); if (q(13) > .6) board(y - h * .22, (q(17) - .5) * .4, 19); return; }
        if (s < .42) {
          for (const side of [-1, 1]) {
            const leaf = new THREE.PlaneGeometry(w / 2 - .02, h), uv = leaf.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, .12 + uv.getX(i) * .4 + (side > 0 ? .36 : 0), .08 + uv.getY(i) * .5);
            leaf.translate(x + side * w / 4, y, z + .018); put('porta_arsa', leaf);
            for (const by of [-.3, .3]) B.box('ferro', w * .34, .045, .02, x + side * w * .31, y + by * h, z + .03);
          }
          if (q(23) > .5) board(y + (q(29) - .5) * h * .4, (q(31) - .5) * .7, 5);
        } else {
          board(y + h * .2, (q(13) - .5) * .55, 5); board(y - h * .17, (q(37) - .5) * -.55, 23);
          if (q(41) > .62) board(y, .85 * (q(43) < .5 ? 1 : -1), 41);
        }
      },
      shape(mat, g, x = 0, y = 0, z = 0) { g.translate(x, y, z); put(mat, g); },
      // trave fra due punti (nel piano che si vuole)
      strut(a, b, s = .14, mat = 'trave') {
        const A = new V3(...a), d = new V3(...b).sub(A), len = d.length(), g = new THREE.BoxGeometry(s, len, s), uv = g.attributes.uv, t = TILE[mat] || 1;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * s / t + (A.x % 1), uv.getY(i) * len / t);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.clone().normalize())); g.translate(A.x + d.x / 2, A.y + d.y / 2, A.z + d.z / 2); put(mat, g);
      },
      // timpano: triangolo largo w, alto h, spesso d, con la faccia davanti in z = 0
      gable(mat, w, h, d, x, y, z, ry = 0) {
        const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath();
        const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }), uv = g.attributes.uv, t = TILE[mat] || 1;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / t, uv.getY(i) / t);
        g.translate(0, 0, -d); if (ry) g.rotateY(ry); g.translate(x, y, z); put(mat, g);
      },
      lantern(x, y, z, lit = true) {
        for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.box('ferro', .025, .36, .025, x + dx * .11, y, z + dz * .11);
        B.box('ferro', .28, .04, .28, x, y - .2, z); B.box('ferro', .3, .03, .3, x, y + .19, z);
        const cap = new THREE.ConeGeometry(.23, .16, 4); cap.rotateY(PI / 4); B.shape('ferro', cap, x, y + .28, z);
        B.box('ferro', .025, .14, .025, x, y + .42, z);
        if (lit) { B.box('fiamma', .09, .16, .09, x, y - .04, z); lights.push(new V3(x, y, z).applyMatrix4(top())); }
      },
      // braccio a muro (sporge verso +z) con la lanterna appesa
      sconce(x, y, z, reach = .8, lit = true) {
        B.box('trave', .12, .12, reach, x, y + .5, z + reach / 2); B.strut([x, y - .15, z + .03], [x, y + .46, z + reach * .65], .09);
        B.lantern(x, y, z + reach - .08, lit);
      },
      lampPost(x, z, turn = 0) {
        B.at(x, 0, z, turn, () => { B.box('pietra', .42, .3, .42, 0, .15, 0); B.box('trave', .2, 3.5, .2, 0, 1.9, 0); B.box('trave', .85, .13, .13, .4, 3.42, 0); B.strut([.08, 2.85, 0], [.55, 3.36, 0], .1); B.lantern(.72, 2.93, 0); });
      },
      barrel(x, y, z, s = 1, lying = false) {
        const pts = [[0, 0], [.27, 0], [.33, .18], [.36, .45], [.33, .72], [.27, .9], [0, .9]].map(([r, h]) => new THREE.Vector2(r * s, h * s));
        const g = new THREE.LatheGeometry(pts, 14), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.6, uv.getY(i) * .7);
        const rings = [.14, .34, .56, .76].map((h) => { const r = (h < .2 || h > .7 ? .325 : .357) * s; const t = new THREE.TorusGeometry(r, .016 * s, 4, 16); t.rotateX(PI / 2); t.translate(0, h * s, 0); return t; });
        for (const [mat, list] of [['trave', [g]], ['ferro', rings]]) for (const q of list) { if (lying) { q.translate(0, -.45 * s, 0); q.rotateZ(PI / 2); q.translate(0, .36 * s, 0); } B.shape(mat, q, x, y, z); }
      },
      crate(x, y, z, s = .7, turn = 0) {
        B.at(x, y, z, turn, () => {
          B.box('assi', s, s, s, 0, s / 2, 0);
          const e = s / 2, t = s * .1;
          for (const a of [-e, e]) { for (const b of [-e, e]) B.box('trave', t, s + .01, t, a, e, b); for (const h of [t / 2, s - t / 2]) { B.box('trave', s + .02, t, t, 0, h, a); B.box('trave', t, t, s + .02, a, h, 0); } B.strut([-e, t, a * 1.02], [e, s - t, a * 1.02], t * .7); }
        });
      },
      sack(x, y, z, s = 1) {
        const g = new THREE.SphereGeometry(.33 * s, 14, 10), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const px = p.getX(i), py = p.getY(i), pz = p.getZ(i), k = 1 + .17 * Math.sin(px * 17 + pz * 13) * Math.cos(py * 14) + .09 * Math.sin((px - pz) * 29), low = py < 0 ? 1.16 : 1 - .45 * (py / (.33 * s)) ** 3; p.setXYZ(i, px * k * low, Math.max(py * .95, -.2 * s), pz * k * low * .9); }
        g.computeVertexNormals(); B.shape('iuta', g, x, y + .2 * s, z);
        const neck = new THREE.CylinderGeometry(.11 * s, .05 * s, .15 * s, 9); B.shape('iuta', neck, x, y + .55 * s, z); const tie = new THREE.TorusGeometry(.065 * s, .016, 4, 10); tie.rotateX(PI / 2); B.shape('corda', tie, x, y + .5 * s, z);
      },
      coil(x, y, z) { for (let i = 0; i < 3; i++) { const t = new THREE.TorusGeometry(.24 - i * .025, .026, 5, 20); t.rotateX(PI / 2); B.shape('corda', t, x + i * .012, y + .03 + i * .04, z - i * .008); } },
      cart(x, z, turn = 0) {
        B.at(x, 0, z, turn, () => {
          B.box('assi', 2.0, .09, 1.15, 0, .72, 0);
          for (const s of [-1, 1]) { B.box('assi', 2.0, .34, .07, 0, .93, s * .56); B.box('trave', 2.3, .1, .1, .15, .66, s * .45); B.box('trave', 1.3, .09, .09, 1.85, .5, s * .42, { rz: -.3 });
            const w = new THREE.TorusGeometry(.55, .06, 6, 22); B.shape('trave', w, -.25, .6, s * .72); const hub = new THREE.CylinderGeometry(.1, .1, .16, 8); hub.rotateX(PI / 2); B.shape('ferro', hub, -.25, .6, s * .72);
            for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2; B.strut([-.25, .6, s * .72], [-.25 + Math.cos(a) * .53, .6 + Math.sin(a) * .53, s * .72], .055); } }
          B.box('assi', .07, .34, 1.15, -.98, .93, 0);
        });
      },

      // ------------------------------------------------------------ parete a graticcio: x lungo la parete, y da 0 a h, +z verso fuori
      timber(w, h, { windows = 0, seed = 1, lit = .45 } = {}) {
        const r = rng(seed), bays = Math.max(2, Math.round(w / 1.15)), bw = w / bays, pz = .045;
        B.box('trave', w + .04, .2, .12, 0, .1, pz); B.box('trave', w + .04, .2, .12, 0, h - .1, pz);
        for (let i = 0; i <= bays; i++) B.box('trave', i === 0 || i === bays ? .22 : .14, h, .1, -w / 2 + i * bw, h / 2, pz);
        const chosen = new Set(); let guard = 0; while (chosen.size < Math.min(windows, bays) && guard++ < 40) chosen.add(Math.floor(r() * bays));
        for (let i = 0; i < bays; i++) {
          const x0 = -w / 2 + i * bw + .07, x1 = x0 + bw - .14, cx = (x0 + x1) / 2;
          if (chosen.has(i)) {
            const s = Math.min(bw - .1, 1.05), wy = h * .56;
            B.card(r() < lit ? 'finestra' : 'buia', s, s * 1.06, cx, wy, .06);
            B.box('trave', s + .18, .09, .2, cx, wy - s * .57, .1); B.box('trave', bw - .1, .1, .12, cx, wy + s * .6, pz);
            if (r() < .55) for (const q of [-1, 1]) B.box('assi', s * .3, s * 1.02, .05, cx + q * s * .66, wy, .13, { swap: true });
            B.strut([x0, .2, pz], [x1, wy - s * .66, pz], .08); B.strut([x1, .2, pz], [x0, wy - s * .66, pz], .08);
          } else {
            const k = Math.floor(r() * 4);
            if (k === 0) { B.strut([x0, .18, pz], [x1, h - .18, pz], .1); B.strut([x1, .18, pz], [x0, h - .18, pz], .1); }
            else if (k === 1) { B.strut([x0, .18, pz], [x1, h * .62, pz], .11); B.box('trave', bw - .1, .11, .09, cx, h * .62, pz); }
            else if (k === 2) { B.strut([x1, .18, pz], [x0, h - .18, pz], .11); }
            else B.box('trave', bw - .1, .12, .09, cx, h * .48, pz);
          }
        }
      },

      // ------------------------------------------------------------ casa intera: facciata in z = 0 verso +z, profonda d
      house({ w = 6, d = 5, floors = 2, roof = 'gable', seed = 1, jetty = .32, door = 0, walk = 1.15, sides = [], chimney = true, awning = false, lamp = false, lit = .42, holes = 0 } = {}) {
        const r = rng(seed * 97 + 13), G = 2.9, F = 2.55, stone = .06;
        // una falda del tetto; con i buchi diventa una scacchiera di lastre sopra le travi nude
        const slab = (sx, sz, cx, cy, cz, opt) => {
          if (!holes) return B.box('ardesia', sx, .13, sz, cx, cy, cz, opt);
          const nx = Math.max(3, Math.round(sx / 1.25)), nz = Math.max(3, Math.round(sz / 1.25)), cw = sx / nx, cd = sz / nz, rz = opt.rz || 0, rx = opt.rx || 0;
          const at = (u, v, lift = 0) => [cx + u * Math.cos(rz), cy + u * Math.sin(rz) - v * Math.sin(rx) + lift, cz + v * Math.cos(rx)];
          for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
            const [x, y, z] = at(-sx / 2 + (i + .5) * cw, -sz / 2 + (j + .5) * cd);
            if (r() > holes) B.box('ardesia', cw + .01, .13, cd + .01, x, y, z, opt);
            else if (r() < .5) B.box('brace', .12 + r() * .3, .05, .08, x + (r() - .5) * cw, y - .06, z + (r() - .5) * cd, opt);
          }
          // correnti e listelli che restano sotto
          if (rz) for (let j = 0; j <= nz; j++) B.strut(at(-sx / 2, -sz / 2 + j * cd, -.09), at(sx / 2, -sz / 2 + j * cd, -.09), .11);
          else for (let i = 0; i <= nx; i++) B.strut(at(-sx / 2 + i * cw, -sz / 2, -.09), at(-sx / 2 + i * cw, sz / 2, -.09), .11);
        };
        // piano terra in pietra
        B.box('pietra', w - .1, G, d, 0, G / 2, -d / 2 - stone);
        B.box('pietra', w, .45, .16, 0, .22, -.02);
        const dx = door * (w / 2 - 1.1);
        B.card('porta', 1.18, 2.3, dx, 1.2, -stone + .012);
        for (const s of [-1, 1]) B.box('trave', .17, 2.45, .2, dx + s * .68, 1.22, 0); B.box('trave', 1.7, .2, .22, dx, 2.48, 0);
        B.box('lastre', 1.7, .16, .5, dx, .08, .2);
        for (const x of [-w * .32, w * .32, 0]) if (Math.abs(x - dx) > 1.35 && w > 3.6) { B.card(r() < lit ? 'finestra' : 'buia', .95, 1.0, x, 1.65, -stone + .012); B.box('trave', 1.14, .1, .2, x, 1.11, 0); B.box('trave', 1.14, .12, .14, x, 2.2, 0); }
        // piani a sbalzo
        let y = G;
        for (let f = 1; f <= floors; f++) {
          const z = jetty * f, depth = d + z;
          B.box('intonaco', w - .06, F, depth - .05, 0, y + F / 2, z - depth / 2 - .025);
          B.box('trave', w + .06, .24, .3, 0, y + .02, z - .06);
          for (let x = -w / 2 + .18; x <= w / 2 - .1; x += (w - .36) / Math.max(2, Math.round(w / 1.5))) { B.strut([x, y - .62, z - jetty + .02], [x, y - .08, z - .06], .13); B.box('trave', .13, .15, .34, x, y - .12, z - .15); }
          B.at(0, y, z, 0, () => B.timber(w, F, { windows: 1 + Math.floor(r() * 2.2), seed: seed * 31 + f, lit }));
          for (const s of sides) B.at(s * w / 2, y, (z - d) / 2, s * PI / 2, () => B.timber(depth, F, { windows: 1, seed: seed * 53 + f + s, lit }));
          y += F;
        }
        const front = jetty * floors, depth = d + front, o = .42;
        if (roof === 'gable') {
          const h = w * .66, a = Math.atan2(h, w / 2), L = Math.hypot(w / 2, h) + .55;
          if (!holes) B.gable('intonaco', w - .1, h - .06, depth - .1, 0, y, front - .03);
          else { B.gable('intonaco', w - .1, h - .06, .2, 0, y, front - .03); B.gable('intonaco', w - .1, h - .06, .2, 0, y, -d + .25); B.box('vuota', w - .2, .06, depth - .2, 0, y + .03, front - depth / 2); for (let i = 0; i < 9; i++) B.box('brace', .2 + r() * .5, .06, .15 + r() * .3, (r() - .5) * w * .7, y + .08, front - r() * depth); }
          B.at(0, y, front, 0, () => {
            B.box('trave', w, .2, .12, 0, .1, .02); B.box('trave', .15, h * .9, .1, 0, h * .45, .02);
            for (const s of [-1, 1]) { B.strut([s * w * .25, .1, .02], [s * w * .25, h * .48, .02], .13); B.strut([s * w * .4, .2, .02], [s * w * .02, h * .55, .02], .11); }
            B.box('trave', w * .5, .15, .11, 0, h * .5, .02);
            B.card(r() < lit ? 'finestra' : 'buia', .72, .8, -w * .12, h * .26, .03);
          });
          for (const s of [-1, 1]) {
            const cx = s * Math.cos(a) * L / 2, cy = y + h + .16 - Math.sin(a) * L / 2, cz = front + o - (depth + o * 2) / 2;
            slab(L, depth + o * 2, cx, cy, cz, { rz: -s * a, swap: true, flipV: s > 0 });
            B.strut([0, y + h + .12, front + o - .04], [s * Math.cos(a) * L, y + h + .12 - Math.sin(a) * L, front + o - .04], .17);
          }
          B.box('trave', .18, .18, depth + o * 2, 0, y + h + .24, front + o - (depth + o * 2) / 2);
          if (chimney) B.chimney(w * .24 * (r() < .5 ? -1 : 1), y + h * .45, -d * .45, h * .8);
        } else {
          const h = Math.min(3.4, depth * .55), half = depth / 2, a = Math.atan2(h, half), L = Math.hypot(half, h) + .55, mid = front - half;
          for (const s of [-1, 1]) {
            slab(w + .5, L, 0, y + h + .16 - Math.sin(a) * L / 2, mid + s * Math.cos(a) * L / 2, { rx: s * a, flipV: s > 0 });
            B.gable('intonaco', depth - .1, h - .05, .2, s * (w / 2 - .03), y, mid, s * PI / 2);
            B.at(s * w / 2, y, mid, s * PI / 2, () => { B.box('trave', depth, .18, .1, 0, .09, .03); B.box('trave', .14, h * .9, .1, 0, h * .45, .03); B.strut([-half * .9, .1, .03], [0, h * .8, .03], .11); B.strut([half * .9, .1, .03], [0, h * .8, .03], .11); });
          }
          B.box('trave', w + .5, .17, .17, 0, y + h + .24, mid);
          // abbaino sul davanti
          const ax = w * (r() - .5) * .35, az = front - half * .42, ay = y + h * .34;
          B.box('intonaco', 1.3, 1.15, 1.4, ax, ay + .4, az - .35);
          B.card(r() < lit ? 'finestra' : 'buia', .72, .78, ax, ay + .48, az + .36);
          for (const s of [-1, 1]) { B.box('trave', .13, 1.2, .1, ax + s * .6, ay + .42, az + .36); B.box('ardesia', 1.05, .09, 1.75, ax + s * .4, ay + 1.3, az - .3, { rz: -s * .72, swap: true, flipV: s > 0 }); }
          B.gable('intonaco', 1.3, .62, .12, ax, ay + .98, az + .35);
          if (chimney) B.chimney(w * .3 * (r() < .5 ? -1 : 1), y + h * .5, mid - .5, h * .75);
        }
        // marciapiede e cordolo
        if (walk) { B.box('lastre', w, .15, walk, 0, .075, walk / 2 - .05); for (let x = -w / 2 + .35; x < w / 2; x += .72) B.box('pietra', .68, .2, .2, x, .1, walk - .02); }
        if (awning) { B.box('tela', 2.9, .06, 1.35, -dx * .2 - 1.2, 2.62, .65, { rx: .28 }); for (const s of [-1, 1]) B.box('trave', .09, 2.45, .09, -dx * .2 - 1.2 + s * 1.35, 1.22, 1.25); }
        if (lamp) B.sconce(lamp * (w / 2 - .45), 2.55, .02, .8);
      },
      chimney(x, y, z, h) { B.box('pietra', .7, h, .62, x, y + h / 2, z); B.box('lastre', .9, .16, .82, x, y + h + .06, z); for (const s of [-1, 1]) B.box('pietra', .2, .3, .2, x + s * .17, y + h + .28, z); (B.smoke ??= []).push(new V3(x, y + h + .45, z).applyMatrix4(top())); },

      // ------------------------------------------------------------ patibolo: palco 6,2 x 4,6 m, scala davanti a destra (+z)
      gallows() {
        const W = 6.2, D = 4.6, H = 1.2;
        B.box('assi', W, .12, D, 0, H - .06, 0);
        for (const s of [-1, 1]) { B.box('trave', W + .1, .2, .16, 0, H - .2, s * (D / 2 - .06)); B.box('trave', .16, .2, D, s * (W / 2 - .06), H - .2, 0); }
        const xs = [-W / 2 + .18, -W / 6, W / 6, W / 2 - .18];
        for (const z of [-D / 2 + .18, 0, D / 2 - .18]) for (const x of xs) B.box('trave', .2, H - .1, .2, x, (H - .1) / 2, z);
        for (const z of [-D / 2 + .18, D / 2 - .18]) for (let i = 0; i < 3; i++) { if (z > 0 && i === 2) continue; B.strut([xs[i], .1, z], [xs[i + 1], H - .28, z], .11); B.strut([xs[i + 1], .1, z], [xs[i], H - .28, z], .11); }
        for (const s of [-1, 1]) {
          const x = s * 2.05;
          B.box('trave', .27, 3.55, .27, x, H + 1.775, -.55);
          B.strut([x, H, .62], [x, H + 1.25, -.5], .17); B.strut([x, H, -1.72], [x, H + 1.25, -.6], .17); B.strut([x - s * .95, H + .02, -.55], [x, H + 1.05, -.55], .15);
          B.strut([x, H + 2.65, -.55], [x - s * .85, H + 3.42, -.55], .15);
          for (let k = 0; k < 4; k++) B.box('corda', .31, .045, .31, x, H + 3.05 + k * .06, -.55);
        }
        B.box('trave', 4.9, .26, .24, 0, H + 3.58, -.55);
        // scala
        const sx = 1.85, steps = 6;
        for (let i = 0; i < steps; i++) { const y = H - (i + 1) * H / (steps + 1); B.box('assi', 1.35, .09, .36, sx, y, D / 2 + .16 + i * .3); }
        for (const s of [-1, 1]) B.strut([sx + s * .72, H - .08, D / 2], [sx + s * .72, .08, D / 2 + steps * .3 + .2], .15);
      },

      finish({ cast = true } = {}) {
        const group = new THREE.Group();
        for (const [k, list] of Object.entries(parts)) {
          const g = mergeGeometries(list); list.forEach((x) => x.dispose());
          const m = new THREE.Mesh(g, materials[k]); m.name = k; const glows = k === 'fiamma' || k === 'brace' || k === 'fuliggine' || k.startsWith('rogo'); m.castShadow = cast && !glows; m.receiveShadow = !glows; group.add(m); delete parts[k];
        }
        return group;
      },
    };
    return B;
  }

  // cappio appeso: l'origine e' il punto in cui e' legato
  function noose(length = 1.45, burnt = false) {
    const pts = [new V3(0, 0, 0), new V3(.01, -length * .5, 0), new V3(0, -length, 0)];
    for (let i = 1; i <= 12; i++) { const a = i / 12 * PI * 2; pts.push(new V3(Math.sin(a) * .15, -length - .2 + Math.cos(a) * .2, 0)); }
    const rope = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, .022, 5), knot = new THREE.CylinderGeometry(.05, .06, .24, 8); knot.translate(0, -length + .06, 0);
    const a = rope.toNonIndexed(), b = knot.toNonIndexed(), m = new THREE.Mesh(mergeGeometries([a, b]), burnt ? like('corda', { color: 0x6a5940 }) : materials.corda); m.name = 'cappio'; m.castShadow = true;
    [rope, knot, a, b].forEach((g) => g.dispose()); return m;
  }

  // stendardo appeso: l'origine e' al centro del bastone, cosi' puo' ondeggiare
  function banner(h = 3) { const w = h * 431 / 1024, g = new THREE.PlaneGeometry(w, h, 4, 12); g.translate(0, -h / 2 + h * .03, 0); const m = new THREE.Mesh(g, materials.stendardo); m.name = 'stendardo'; m.castShadow = true; return m; }
  // insegna con il braccio di ferro: l'attacco al muro e' a sinistra, nell'origine
  function sign(w = 1.4) { const h = w * 750 / 768, g = new THREE.PlaneGeometry(w, h); g.translate(w / 2, -h * .3, 0); const m = new THREE.Mesh(g, materials.insegna); m.name = 'insegna'; m.castShadow = true; return m; }

  // un pezzo da solo, per il catalogo o per un altro gioco
  function piece(name, opts) {
    const B = builder(), group = new THREE.Group();
    if (name === 'patibolo') { B.gallows(); for (const x of [-.75, .65]) { const n = noose(); n.position.set(x, 4.66, -.55); group.add(n); } }
    else if (name === 'casa') B.house(opts);
    else if (name === 'stendardo') group.add(banner());
    else if (name === 'insegna') group.add(sign());
    else if (name === 'bando') B.card('bando', .56, .76, 0, .4, 0);
    else if (name === 'lampione') B.lampPost(0, 0);
    else if (name === 'carro') B.cart(0, 0);
    else if (name === 'botte') B.barrel(0, 0, 0);
    else if (name === 'cassa') B.crate(0, 0, 0);
    group.add(B.finish()); return group;
  }

  return { materials, fireMap, tick: (t) => { clock.value = t; }, setFlames: (v) => { blaze.value = v ? 1 : 0; }, ready: Promise.all(jobs), builder, noose, banner, sign, piece, tex };
}

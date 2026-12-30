// PORTALE SU UN'ALTRA REALTA': un arco nel muro destro del tunnel e, in fondo al suo spessore, un altro mondo (una scena a parte, con il suo cielo,
// le sue luci e la sua nebbia). Si entra camminando, senza nero e senza caricamenti; di la', voltandosi, nello stesso arco si vede il tunnel.
// Si disegna prima il mondo oltre il vano (tagliato sul piano del portale), si azzera la profondita' e si disegna quello in cui si e', con un tappo
// invisibile nel vano che scrive solo la profondita': li' dentro resta l'altro mondo. Niente texture intermedie, quindi nessuno shader si ricompila.
// Il mondo lo da' load() -> { scene, camera, arrive: {x, z}, mask, exposure, speed, update(dt, camera), move(x, z), floor(x, z), enter(), leave(), near(level) }
import * as THREE from 'three';
import { W } from '../world/tunnel.js';
import { createWornArch } from '../world/worn-arch.js';
import { TILES } from '../world/materials.js';
import { dampWall } from '../world/tunnel-stone.js';

const DEPTH = 1.2, EYE = 1.62;

// la forma del vano: [z, y] attorno al centro, da terra a terra
const profile = (hw, spring, n = 14) => { const p = [[-hw, 0], [-hw, spring]]; for (let i = 1; i < n; i++) { const a = Math.PI - (i / n) * Math.PI; p.push([hw * Math.cos(a), spring + hw * Math.sin(a)]); } p.push([hw, spring], [hw, 0]); return p; };
// il tappo invisibile: face = -1 guarda verso -x, +1 verso +x
export function portalMask(door, x, z, face) {
  const shape = new THREE.Shape(profile(door.w / 2, door.spring).map(([u, y]) => new THREE.Vector2(u, y)));
  const mask = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ colorWrite: false }));
  mask.rotation.y = face * Math.PI / 2; mask.position.set(x, 0, z); mask.renderOrder = -1000; mask.frustumCulled = false;
  return mask;
}

export function createRealmPortal({ renderer, scene, tunnel, mats, player, camera, audio, door, load }) {
  const z0 = door.z, hw = door.w / 2, plane = W + DEPTH, outline = profile(hw, door.spring, 6);
  const group = new THREE.Group(); group.name = 'portale-realta'; group.visible = false; scene.add(group);

  // ---- lo spessore dell'arco, fatto come quello del pianeta: mezzo metro di pietra, poi la pelle del muro del tunnel; in fondo il vano sull'altro mondo ----
  const lining = (xa, xb, tu, tv) => {
    const pos = [], uv = [], col = [], path = profile(hw - .004, door.spring);
    let s = 0;
    for (let i = 0; i + 1 < path.length; i++) {
      const [za, ya] = path[i], [zb, yb] = path[i + 1], len = Math.hypot(zb - za, yb - ya);
      const a = [xa, ya, z0 + za], b = [xb, ya, z0 + za], c = [xb, yb, z0 + zb], d = [xa, yb, z0 + zb];
      for (const [p, x, v] of [[a, xa, s], [b, xb, s], [c, xb, s + len], [a, xa, s], [c, xb, s + len], [d, xa, s + len]]) { pos.push(...p); uv.push(x / tu, v / tv); col.push(.8, .8, .8); }
      s += len;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
  };
  const stone = mats.stone.clone(); stone.color.setRGB(.35, .34, .33); stone.side = THREE.DoubleSide;
  const brick = dampWall(new THREE.MeshLambertMaterial({ map: mats.brick.map, vertexColors: true, color: mats.brick.color.clone().multiplyScalar(1.05), side: THREE.DoubleSide }), 'x');
  group.add(new THREE.Mesh(lining(W - .09, W + .51, ...TILES.brick), stone), new THREE.Mesh(lining(W + .5, plane, ...TILES.tmuro), brick));
  { const g = new THREE.PlaneGeometry(DEPTH + .09, door.w); g.rotateX(-Math.PI / 2); const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 2, p.getZ(i) / 2);
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(p.count * 3).fill(.6), 3)); const floor = new THREE.Mesh(g, mats.floorA); floor.position.set(W + (DEPTH - .09) / 2, .002, z0); group.add(floor); }
  const arch = createWornArch({ stone: mats.stone, side: 1, wallX: W, centerZ: z0, radius: hw, spring: door.spring, seed: 31, reference: true }); group.add(arch);
  group.add(portalMask(door, plane, z0, -1));

  // ---- l'altro mondo ----
  // dopo il fuoco: il vano murato e annerito, con le fughe ancora incandescenti che si spengono
  const seal = new THREE.Group(), cool = { uK: { value: 0 }, uMap: { value: mats.brick.map } }; seal.visible = false; seal.position.set(plane - .05, 0, z0); seal.rotation.y = -Math.PI / 2; group.add(seal);
  {
    const g = new THREE.ShapeGeometry(new THREE.Shape(profile(hw, door.spring).map(([u, y]) => new THREE.Vector2(u, y))), 6), p = g.attributes.position, uv = g.attributes.uv, c = []; for (let i = 0; i < p.count; i++) { uv.setXY(i, p.getX(i) / TILES.tmuro[0], p.getY(i) / TILES.tmuro[1]); c.push(.2, .19, .18); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); const glow = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: cool, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: 'varying vec2 vP,vU; void main(){ vP=position.xy; vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform sampler2D uMap; uniform float uK; varying vec2 vP,vU; float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        void main(){   // brillano i punti piu' incavati della pietra vera, a chiazze che si spengono una dopo l'altra
          float l=dot(texture2D(uMap,vU).rgb,vec3(.33)), m=dot(texture2D(uMap,vU,4.).rgb,vec3(.33)), deep=smoothstep(.03,.34,(m-l)/(m+.02)), v=n(vP*2.3)*.6+n(vP*6.1)*.4, k=smoothstep(.25,1.,uK*1.45-v*.75-.12*abs(vP.y-.9));
          gl_FragColor=vec4(mix(vec3(.34,.022,.002),vec3(1.1,.27,.03),k*k)*k*(deep*.75+.035),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` })); glow.renderOrder = 3; seal.add(new THREE.Mesh(g, brick), glow);
  }

  let realm = null, inside = false, sealed = false, mapped = 0, shift = 0, speed = 1;
  const view = new THREE.PerspectiveCamera(68, 1, .05, 220), probe = new THREE.PerspectiveCamera();
  const plug = () => tunnel.userData.plugs?.[door.index];
  const ready = load().then((r) => {
    realm = r; mapped = r.arrive.x - plane; shift = r.arrive.z - z0;
    group.visible = true; if (plug()) plug().visible = false;
  }).catch((e) => { console.warn('portale: l\'altro mondo non si e\' caricato', e); });   // senza, il muro resta chiuso

  // dove si vede il vano sullo schermo (-1..1); null = da nessuna parte
  const v = new THREE.Vector3();
  const screenBox = (cam, x, z) => {
    let ax = 1, ay = 1, bx = -1, by = -1, behind = 0;
    for (const [u, y] of outline) {
      v.set(x, y, z + u).applyMatrix4(cam.matrixWorldInverse); if (v.z > -cam.near) { behind++; continue; }
      v.applyMatrix4(cam.projectionMatrix); ax = Math.min(ax, v.x); ay = Math.min(ay, v.y); bx = Math.max(bx, v.x); by = Math.max(by, v.y);
    }
    return behind === outline.length ? null : behind ? [-1, -1, 1, 1] : [ax, ay, bx, by];
  };
  const cross = (a, b) => { if (!a || !b) return null; const r = [Math.max(a[0], b[0], -1), Math.max(a[1], b[1], -1), Math.min(a[2], b[2], 1), Math.min(a[3], b[3], 1)]; return r[0] < r[2] && r[1] < r[3] ? r : null; };
  const size = new THREE.Vector2();
  const scissor = ([ax, ay, bx, by]) => { renderer.getSize(size); const x = Math.max(0, Math.floor((ax + 1) / 2 * size.x) - 2), y = Math.max(0, Math.floor((ay + 1) / 2 * size.y) - 2); renderer.setScissor(x, y, Math.ceil((bx + 1) / 2 * size.x) + 2 - x, Math.ceil((by + 1) / 2 * size.y) + 2 - y); renderer.setScissorTest(true); };
  // piano vicino obliquo: si disegna solo quello che sta oltre il piano del portale (keep = +1: x > at; -1: x < at)
  const n = new THREE.Vector3(), o = new THREE.Vector3(), C = new THREE.Vector4(), Q = new THREE.Vector4();
  const clip = (cam, at, keep) => {
    n.set(keep, 0, 0).transformDirection(cam.matrixWorldInverse); o.set(at, 0, 0).applyMatrix4(cam.matrixWorldInverse); C.set(n.x, n.y, n.z, -o.dot(n));
    const m = cam.projectionMatrix.elements; Q.set((Math.sign(C.x) + m[8]) / m[0], (Math.sign(C.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]); C.multiplyScalar(2 / C.dot(Q));
    m[2] = C.x; m[6] = C.y; m[10] = C.z + 1; m[14] = C.w;
  };
  const toRealm = () => {
    view.fov = camera.fov; view.aspect = camera.aspect; view.updateProjectionMatrix();
    view.position.set(camera.position.x + mapped, camera.position.y, camera.position.z + shift); view.quaternion.copy(camera.quaternion); view.updateMatrixWorld(true);
  };
  const drawRealm = (dt) => { const e = renderer.toneMappingExposure; renderer.toneMappingExposure = realm.exposure; renderer.render(realm.scene, view); renderer.toneMappingExposure = e; };

  // ---- passare da una parte all'altra ----
  const lim = W - .32;
  const passage = (x, z) => {   // nel tunnel: si entra solo dal vano, e dentro si resta fra le sue pareti
    if (!group.visible || !tunnel.visible || Math.abs(z - z0) > 1.5) return null;
    const within = player.pos.x > lim - .02 && Math.abs(player.pos.z - z0) <= .56;
    if ((Math.abs(z - z0) < .62 || within) && x > lim - .05) return [Math.min(sealed ? plane - .45 : plane, x), Math.max(z0 - .5, Math.min(z0 + .5, z))];
    return null;
  };
  player.passage = passage;
  const move = (x, z) => realm.move(x, z, player.pos.x, player.pos.z);
  const place = (x, z) => { camera.position.x += x - player.pos.x; camera.position.z += z - player.pos.z; player.pos.x = x; player.pos.z = z; };
  const through = () => {
    if (!inside) {
      inside = true; place(realm.arrive.x + .14, player.pos.z + shift); speed = player.speedMul; player.speedMul = speed * realm.speed; player.passage = move;
      audio.duck?.(.08, 1); realm.enter();
    } else {
      inside = false; place(plane - .14, player.pos.z - shift); player.pos.y = EYE; player.speedMul = speed; player.passage = passage;
      audio.duck?.(1, 1.2); realm.leave();
    }
    camera.updateMatrixWorld(true);
  };

  // spedito fuori: ci si ritrova nel tunnel, davanti all'arco murato. Quel mondo non c'e' piu'
  const expel = () => {
    inside = false; sealed = true; player.pos.set(.05, EYE, z0 + .35); player.yaw = -Math.PI / 2 - .12; player.pitch = -.05; player.speedNow = 0; player.speedMul = speed; player.passage = passage; player.addShake?.(1.1);
    seal.visible = true; cool.uK.value = 1; audio.duck?.(1, 1.6); realm.leave(); realm.near(0); camera.position.copy(player.pos); camera.updateMatrixWorld(true);
  };

  const R = {
    get inside() { return inside; }, get sealed() { return sealed; }, get ready() { return ready; }, get realm() { return realm; }, group,
    arch, lining: [stone, brick],
    // com'e' di la', da appena oltre l'arco: per l'immagine nel velo
    portrait(aspect) {
      if (!realm) return; view.fov = 66; view.aspect = aspect; view.updateProjectionMatrix(); view.position.set(realm.arrive.x + 1, EYE, realm.arrive.z); view.rotation.set(0, -Math.PI / 2, 0); view.updateMatrixWorld(true);
      realm.mask.visible = false; realm.update(0, view); drawRealm(0);
    },
    // di la': un punto a terra verso l'arco, a pochi passi da chi guarda (per i suoni che arrivano dal tunnel)
    behind(out) {
      const dx = realm.arrive.x - player.pos.x, dz = realm.arrive.z - player.pos.z, k = Math.min(1, 4 / (Math.hypot(dx, dz) || 1));
      return out.set(player.pos.x + dx * k, .2, player.pos.z + dz * k);
    },
    // texture e shader dell'altro mondo pronti prima di cominciare
    async prepare() {
      await ready; if (!realm) return; await arch.ready; realm.warm?.(true); seal.visible = true; renderer.compile(seal, camera, scene); seal.visible = false;
      for (const yaw of [-Math.PI / 2, Math.PI / 2]) {
        view.position.set(realm.arrive.x + 1, EYE, realm.arrive.z); view.rotation.set(0, yaw, 0); view.updateMatrixWorld(true);
        realm.update(0, view); drawRealm(0);
      }
      realm.warm?.(false);
    },
    // a ogni passo di gioco: nel tunnel (active) si controlla il passaggio e si fa vivere il mondo oltre il vano
    update(dt, active = true) {
      if (!realm) return;
      if (sealed) { if (cool.uK.value > 0) cool.uK.value = Math.max(0, cool.uK.value - dt / 26); return; }
      if (inside) {
        if (realm.expelled) { expel(); return; }
        const dx = player.pos.x - realm.arrive.x;   // solo dal davanti: dietro al rudere (dalla piazza) non succede niente
        if (dx < .07 && dx > -.3 && Math.abs(player.pos.z - realm.arrive.z) < .6) { through(); return; }
        player.pos.y = EYE + realm.floor(player.pos.x, player.pos.z); return;
      }
      if (!active || !tunnel.visible) { realm.near(0); return; }
      if (plug()) plug().visible = false;
      if (player.pos.x > plane - .07 && Math.abs(player.pos.z - z0) < .6) through();
    },
    // ---- di la': disegna tutto lui ----
    render(dt) {
      view.fov = camera.fov; view.aspect = camera.aspect; view.updateProjectionMatrix(); view.position.copy(camera.position); view.quaternion.copy(camera.quaternion); view.updateMatrixWorld(true);
      realm.update(dt, view);
      const box = view.position.x > realm.arrive.x ? cross(screenBox(view, realm.arrive.x, realm.arrive.z), [-1, -1, 1, 1]) : null;
      renderer.autoClear = false; renderer.setScissorTest(false); renderer.clear();
      if (box) {   // il tunnel nel vano dell'arco
        const at = camera.position.clone(), bg = scene.background;
        camera.position.x -= mapped; camera.position.z -= shift; camera.updateMatrixWorld(true); const proj = camera.projectionMatrix.clone();
        clip(camera, plane, -1); scissor(box); scene.background = null; renderer.render(scene, camera);
        camera.position.copy(at); camera.projectionMatrix.copy(proj); camera.updateMatrixWorld(true); scene.background = bg; renderer.setScissorTest(false); renderer.clearDepth();
      }
      realm.mask.visible = !!box;
      drawRealm(dt); renderer.autoClear = true;
    },
    // ---- nel tunnel: prima del disegno normale (begin) e subito dopo (end) ----
    begin(dt) {
      if (!realm || sealed || !group.visible || !tunnel.visible) return;
      const d = camera.position.z - z0; realm.near(Math.max(0, 1 - Math.hypot(W - camera.position.x, d) / 4.5));
      if (camera.position.x >= plane || Math.abs(d) > 9) return;
      camera.updateMatrixWorld(true);
      const behind = camera.position.x < W - .1 ? screenBox(camera, W - .09, z0) : [-1, -1, 1, 1], box = cross(screenBox(camera, plane, z0), behind);
      if (!box) return;
      toRealm(); probe.copy(view); probe.position.x = Math.max(probe.position.x, realm.arrive.x + 1); probe.updateMatrixWorld(true);   // l'aria e le luci sono quelle di la'
      realm.update(dt, probe, view); clip(view, realm.arrive.x, 1);
      realm.mask.visible = false; R.saved = scene.background;
      renderer.autoClear = false; renderer.setScissorTest(false); renderer.clear(); scissor(box); drawRealm(dt); renderer.setScissorTest(false); renderer.clearDepth();
      scene.background = null;
    },
    end() { if (R.saved === undefined) return; scene.background = R.saved; R.saved = undefined; renderer.autoClear = true; },
  };
  return R;
}

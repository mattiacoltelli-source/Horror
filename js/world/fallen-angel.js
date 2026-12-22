// L'angelo caduto, sospeso sopra il muro di fondo della cappella, davanti al sole nero. Tre piani ritagliati (corpo + 2 ali)
// sempre rivolti verso chi guarda: regge solo da lontano. Le ali non si animano mai: la posa cambia solo mentre e' fuori campo
// (chiuse -> mezze -> spalancate). Banco di prova: labs/angelo; texture: tools/angel/cutout.py.
import * as THREE from 'three';

// [rotazione alla spalla, caduta della punta] per ala sinistra e destra; positivo = scende
export const ANGEL_POSES = [['raccolte', [1.05, .25], [.98, .3]], ['spezzate', [.42, .62], [-.3, -.08]], ['aperte', [-.2, -.12], [-.34, -.05]]];
const SEEN = 1.2, AWAY = .5;   // secondi: quanto va guardato, e quanto deve restare fuori campo, prima di cambiare

export function createFallenAngel({ parent, position = [0, 58, -872.3], height = 16, reduced = false }) {
  const group = new THREE.Group(); group.name = 'angelo-caduto'; group.position.set(...position); group.rotation.order = 'YXZ'; parent.add(group);
  const loader = new THREE.TextureLoader(), status = { loaded: 0, errors: [] }, jobs = [];
  const load = (name) => { let done; jobs.push(new Promise((r) => { done = r; }));
    const t = loader.load(`assets/tex/angelo/${name}.webp`, () => { status.loaded++; done(); }, undefined, () => { status.errors.push(name); group.visible = false; done(); });
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; return t; };
  const time = { value: 0 }, show = { value: 1 };
  const material = (map, u) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    uniforms: { map: { value: map }, uBend: u.bend, uCurl: u.curl, uShow: show, uTime: time, uWing: { value: u.wing } },
    vertexShader: `uniform float uBend,uCurl,uWing;varying vec2 vUv;
      void main(){vUv=uv;vec3 p=position;
        if(uWing>0.){float d=clamp(-p.x/uWing,0.,1.);float a=uBend*smoothstep(0.,.25,d)+uCurl*d*d;float c=cos(a),s=sin(a);p.xy=mat2(c,s,-s,c)*p.xy;}
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform sampler2D map;uniform float uShow,uWing;varying vec2 vUv;
      void main(){vec4 t=texture2D(map,vUv);if(t.a<.04)discard;
        float up=texture2D(map,vUv+vec2(0.,.007)).a,l=texture2D(map,vUv+vec2(-.005,.004)).a,r=texture2D(map,vUv+vec2(.005,.004)).a;
        float rim=clamp(1.-min(up,min(l,r)),0.,1.);
        gl_FragColor=vec4(t.rgb*(uWing>0.?.30:.38)*vec3(.88,.92,1.)+vec3(.34,.38,.48)*rim*.55,t.a*uShow);
        #include <colorspace_fragment>
      }` });
  const mesh = (geometry, mat, order) => { const m = new THREE.Mesh(geometry, mat); m.renderOrder = order; m.frustumCulled = false; return m; };

  // alone freddo dietro la figura: la stacca dal cielo scuro
  const halo = mesh(new THREE.PlaneGeometry(height * 2.3, height * 1.7), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uShow: show },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float uShow;varying vec2 vUv;void main(){float g=max(0.,1.-length(vUv*2.-1.));gl_FragColor=vec4(vec3(.30,.34,.44)*g*g*.7*uShow,1.);
      #include <colorspace_fragment>
    }` }), 20);
  halo.position.set(0, height * .6, -.6); group.add(halo);

  // immagine del corpo 756x1344: piedi a y=1285, spalle a y=330. Ali 1024x1024: attacco in (915,500), punta verso -x.
  const k = height / 1250, bodyG = new THREE.PlaneGeometry(756 * k, 1344 * k); bodyG.translate(0, (1285 - 672) * k, 0);
  group.add(mesh(bodyG, material(load('body'), { bend: { value: 0 }, curl: { value: 0 }, wing: 0 }), 22));
  const W = height * .82, wk = W / 870;
  const wing = (name, side) => { const g = new THREE.PlaneGeometry(1024 * wk, 1024 * wk, 32, 8); g.translate((512 - 915) * wk, (500 - 512) * wk, 0);
    const u = { bend: { value: 0 }, curl: { value: 0 }, wing: W }, root = new THREE.Group();
    root.position.set(-side * height * .052, (1285 - 330) * k, -.25); root.scale.x = side; root.add(mesh(g, material(load(name), u), 21)); group.add(root); return u; };
  const wings = [wing('wing_b', 1), wing('wing_a', -1)];

  const frustum = new THREE.Frustum(), matrix = new THREE.Matrix4(), sphere = new THREE.Sphere(new THREE.Vector3(), height * .55);
  let pose = 0, seen = 0, away = 0, hidden = false;
  const apply = () => { wings.forEach((u, i) => { u.bend.value = ANGEL_POSES[pose][i + 1][0]; u.curl.value = ANGEL_POSES[pose][i + 1][1]; }); };
  apply();
  return {
    group, status, ready: Promise.all(jobs),
    get pose() { return pose; }, get poseName() { return ANGEL_POSES[pose][0]; }, get show() { return show.value; },
    reset() { pose = 0; seen = away = 0; hidden = false; show.value = 1; apply(); },
    setHidden(value) { hidden = !!value; },
    update(dt, camera) {
      if (!(dt > 0)) return;
      if (!reduced) time.value += dt;
      show.value = THREE.MathUtils.clamp(show.value + dt * (hidden ? -1.6 : .8), 0, 1);
      const dx = camera.position.x - position[0], dz = camera.position.z - position[2], up = Math.atan2(position[1] + height * .5 - camera.position.y, Math.hypot(dx, dz));
      group.rotation.set(Math.min(.9, up * .7), Math.atan2(dx, dz), 0);
      // un ondeggiare appena percettibile: non apre e non chiude le ali
      wings.forEach((u, i) => { u.bend.value = ANGEL_POSES[pose][i + 1][0] + Math.sin(time.value * .55 + i * 1.7) * .012; });
      if (hidden || pose === ANGEL_POSES.length - 1) return;
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      sphere.center.set(position[0], position[1] + height * .55, position[2]);
      if (frustum.intersectsSphere(sphere)) { seen += dt; away = 0; return; }
      if (seen < SEEN) return;
      away += dt; if (away >= AWAY) { pose++; seen = away = 0; apply(); }
    },
  };
}

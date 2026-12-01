// A local, one-shot sag of the existing wall. All weights and buffers are
// prepared at construction/load time; only five seconds upload vertex data.
import * as THREE from 'three';

const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const SAG = .45;
const strokes = [
  [-2.05, 2.38, 1.65, .16, .10], [-1.32, 2.17, 1.24, .11, .55],
  [-.73, 2.49, 1.82, .14, .27], [-.10, 2.29, 1.45, .22, .76],
  [.55, 2.43, 1.94, .13, .38], [1.19, 2.18, 1.31, .18, .91],
  [1.93, 2.34, 1.59, .12, .19],
];

// Subdivide once, retaining the GLB's UV atlas, normals and bevels. The shared
// source geometry and materials used by the other walls are never mutated.
function subdivide(source) {
  const result = new THREE.BufferGeometry(), arrays = {}, names = Object.keys(source.attributes);
  for (const name of names) arrays[name] = [];
  const n = source.index?.count ?? source.attributes.position.count;
  const point = (i) => source.index ? source.index.getX(i) : i;
  const weights = [[1,0,0],[0,1,0],[0,0,1],[.5,.5,0],[0,.5,.5],[.5,0,.5]];
  for (let i = 0; i < n; i += 3) {
    const ids = [point(i), point(i + 1), point(i + 2)];
    for (const j of [0,3,5,3,1,4,5,4,2,3,4,5]) for (const name of names) {
      const a = source.attributes[name], out = arrays[name], w = weights[j];
      for (let k = 0; k < a.itemSize; k++) out.push(ids.reduce((v, id, q) => v + a.getComponent(id, k) * w[q], 0));
    }
  }
  for (const name of names) result.setAttribute(name, new THREE.Float32BufferAttribute(arrays[name], source.attributes[name].itemSize));
  return result;
}

function dripTexture() {
  const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 256;
  const c = canvas.getContext('2d');
  const edge = c.createLinearGradient(0, 0, 64, 0);
  edge.addColorStop(0, 'transparent'); edge.addColorStop(.24, 'rgba(0,0,0,.18)');
  edge.addColorStop(.48, 'rgba(0,0,0,.9)'); edge.addColorStop(.67, 'rgba(0,0,0,.35)'); edge.addColorStop(1, 'transparent');
  c.fillStyle = edge; c.fillRect(0, 0, 64, 256);
  c.globalCompositeOperation = 'destination-in';
  const tip = c.createLinearGradient(0, 0, 0, 256);
  tip.addColorStop(0, 'transparent'); tip.addColorStop(.07, '#fff'); tip.addColorStop(.86, '#fff'); tip.addColorStop(1, 'transparent');
  c.fillStyle = tip; c.fillRect(0, 0, 64, 256);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createMorgueSeep({ group, x = -4.235, z, reduced = false }) {
  const surfaces = [], materials = new Map(), attached = new WeakSet();
  let state = 'idle', age = 0, dwell = 0, wallCount = 0;
  const local = new THREE.Vector3(), origin = new THREE.Vector3(), inverse = new THREE.Matrix4();
  const field = (y, zz) => {
    const dz = zz - z, side = 1 - smooth((Math.abs(dz) - 1.8) / 1.15);
    // The longer bottom falloff keeps the stronger sag monotone: no folding
    // triangles or gaps at the floor, bevels or neighbouring module seams.
    const height = smooth(y / 1.05) * (1 - smooth((y - 2.35) / .55));
    return side * height * (.62 + .22 * Math.cos(dz * 2.8) + .16 * Math.cos(dz * 5.3 + .8));
  };
  const register = (mesh, writing = false) => {
    if (attached.has(mesh)) return;
    attached.add(mesh); mesh.updateWorldMatrix(true, false); group.updateWorldMatrix(true, false);
    const transform = new THREE.Matrix4().copy(group.matrixWorld).invert().multiply(mesh.matrixWorld);
    inverse.copy(transform).invert();
    const down = new THREE.Vector3(0, -1, 0).applyMatrix4(inverse).sub(origin.set(0,0,0).applyMatrix4(inverse));
    const geo = writing ? new THREE.PlaneGeometry(mesh.geometry.parameters.width, mesh.geometry.parameters.height, 18, 8) : subdivide(mesh.geometry);
    mesh.geometry = geo;
    const pos = geo.attributes.position, base = pos.array.slice(), weight = new Float32Array(pos.count);
    pos.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < pos.count; i++) { local.fromBufferAttribute(pos, i).applyMatrix4(transform); weight[i] = field(local.y, local.z); }
    let colors = null, baseColors = null;
    if (!writing) {
      baseColors = geo.attributes.color?.array.slice() ?? new Float32Array(pos.count * 3).fill(1);
      colors = new THREE.BufferAttribute(baseColors.slice(), 3).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('color', colors);
      if (!materials.has(mesh.material)) { const mat = mesh.material.clone(); mat.vertexColors = true; materials.set(mesh.material, mat); }
      mesh.material = materials.get(mesh.material);
    }
    geo.computeBoundingBox(); geo.boundingBox.expandByScalar(SAG); geo.computeBoundingSphere(); geo.boundingSphere.radius += SAG;
    surfaces.push({pos, base, weight, down, colors, baseColors});
  };
  const p = [], uv = [], index = [], dripBases = [];
  for (let s = 0; s < strokes.length; s++) {
    const [dz, top, length, width, delay] = strokes[s], start = p.length / 3;
    for (let j = 0; j <= 8; j++) for (const side of [-1, 1]) {
      const f = j / 8, bend = Math.sin(f * 3.8 + s) * .04 * f;
      p.push(x, top - length * f, z + dz + bend + side * width * (.55 - .3 * f)); uv.push(side < 0 ? 0 : 1, 1 - f);
      dripBases.push([top, length * f, delay]);
    }
    for (let j = 0; j < 8; j++) { const a = start + j * 2; index.push(a,a+1,a+2,a+1,a+3,a+2); }
  }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(p,3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2)); geometry.setIndex(index); geometry.computeBoundingSphere();
  // Keep the invisible mesh available to the existing room warmup. No texture
  // creation, shader switches, new objects or lights occur at the trigger.
  const drips = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({map:dripTexture(),transparent:true,opacity:0,depthWrite:false,alphaTest:.005}));
  drips.name = 'colature-qui-ti-hanno-legato'; drips.renderOrder = 1; group.add(drips);
  const setAmount = (amount) => {
    for (const s of surfaces) {
      for (let i = 0; i < s.pos.count; i++) {
        const k = i * 3, distance = SAG * s.weight[i] * amount;
        s.pos.array[k] = s.base[k] + s.down.x * distance; s.pos.array[k+1] = s.base[k+1] + s.down.y * distance; s.pos.array[k+2] = s.base[k+2] + s.down.z * distance;
        if (s.colors) for (let c = 0; c < 3; c++) s.colors.array[k+c] = s.baseColors[k+c] * (1 - .32 * s.weight[i] * amount);
      }
      s.pos.needsUpdate = true; if (s.colors) s.colors.needsUpdate = true;
    }
  };
  const setDrips = (time) => {
    if (reduced) return;
    const a = geometry.attributes.position;
    for (let i = 0; i < a.count; i++) { const [top, depth, delay] = dripBases[i]; a.setY(i,top-depth*(.006+.994*smooth((time-delay)/(5-delay)))); }
    a.needsUpdate = true;
  };
  const reset = () => { state = 'idle'; age = dwell = 0; setAmount(0); setDrips(0); drips.material.opacity = 0; };
  reset();
  return {
    drips,
    get state() { return state; }, get age() { return age; }, get active() { return state === 'flow'; },
    get stats() { return {wallCount, vertices:surfaces.reduce((n,s)=>n+s.pos.count,0), dripTriangles:index.length/3, extraDraws:1, texturePixels:64*256, reduced}; },
    attachWall(root) {
      root.updateWorldMatrix(true,true); group.updateWorldMatrix(true,false);
      const box = new THREE.Box3().setFromObject(root);
      if (box.max.z < z - 2.95 || box.min.z > z + 2.95) return;
      wallCount++;
      if (!reduced) root.traverse((m) => { if (m.isMesh) register(m); });
    },
    attachWriting(mesh) { if (!mesh) return; mesh.name = 'scritta-qui-ti-hanno-legato'; mesh.renderOrder = 2; if (!reduced) register(mesh, true); },
    reset,
    update(dt, pos, forward, allowed = true) {
      if (state === 'done') return;
      if (state === 'idle') {
        const dx = x - pos.x, dy = 1.95 - pos.y, dz = z - pos.z, distance = Math.hypot(dx,dy,dz);
        const looking = distance < 7.2 && distance > .15 && (forward.x*dx+forward.y*dy+forward.z*dz)/distance > .86;
        dwell = allowed && wallCount && looking ? dwell + Math.max(0,dt) : 0;
        if (dwell < .35) return;
        state = 'flow'; age = 0;
      }
      age = Math.min(5, age + Math.max(0,dt));
      if (!reduced) { setAmount(smooth(age/5)); setDrips(age); }
      drips.material.opacity = .82 * smooth(age/1.5);
      if (age >= 5) state = 'done';
    },
  };
}

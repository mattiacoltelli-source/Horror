// Stanze rettangolari procedurali (pavimento, soffitto, muri a pannelli, pilastri, vano porta opzionale).
// Stessa tecnica del tunnel: 1 mesh per materiale, UV in metri, colore vertice per umidità e variazione.
import * as THREE from 'three';
import { createRuinedPillars } from './ruined-pillars.js';
import { createCellarPillars } from './cellar-pillars.js';
import { Builder, gray } from './tunnel.js';
import { TILES } from './materials.js';

export function buildRoom(mats, o) {
  const { cx = 0, z0, w, l, h, wall = 'brick', floor = 'floorA', ceil = 'brick', ceilingShade = .22, pillarEvery = 0, pillar = 'stone', door = null, dark = 1, seed = 7 } = o;
  let sd = seed; const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
  const B = new Builder(), ceilingBuilder=o.separateCeiling?new Builder():B, xl = cx - w / 2, xr = cx + w / 2, z1 = z0 - l;
  const [wu, wv] = TILES[wall], [fu, fv] = TILES[floor], [cu, cv] = TILES[ceil];
  // Same mortar phase and shared corner values across construction panels.
  // Bake quiet, room-scale variation instead of unrelated rectangular tints.
  // Linear height interpolation also matches unsplit neighbours alongside
  // lintels/secret panels; a clamped curve would expose their rectangular edge.
  const wallColor = (x, y, z, base) => gray((o.wallShade ?? 1) * (base + .025 * Math.sin(x * .31 + z * .23) * Math.cos(z * .17 - x * .11)) * dark * (.5 + .5 * y / h));
  // Continuous world UVs and shared corner colours: adjacent panels must not
  // look like separate photographs. Large, quiet variations are baked once.
  const floorColor = (x, z) => {
    const variation = Math.sin(x * .37 + z * .19) * Math.cos(z * .29 - x * .13);
    const edge = 1 - Math.min(1, Math.max(0, Math.min(x-xl, xr-x, z0-z, z-z1)) / 1.4);
    return gray((.45 + .025 * variation) * (1 - .08 * edge) * dark);
  };

  // pavimento e soffitto a pannelli
  for (let x = xl; x < xr - 0.01; x += 4) for (let z = z0; z > z1 + 0.01; z -= 4) {
    const xe = Math.min(x + 4, xr), ze = Math.max(z - 4, z1);
    rnd(); rnd(); rnd();   // preserve the existing wall/panel seed sequence
    B.quad(floor, [[x, 0, z], [xe, 0, z], [xe, 0, ze], [x, 0, ze]],
      [[x / fu, -z / fv], [xe / fu, -z / fv], [xe / fu, -ze / fv], [x / fu, -ze / fv]],
      [floorColor(x,z), floorColor(xe,z), floorColor(xe,ze), floorColor(x,ze)], [0, 1, 0]);
    ceilingBuilder.quad(ceil, [[x, h, z], [xe, h, z], [xe, h, ze], [x, h, ze]],
      [[x / cu, -z / cv], [xe / cu, -z / cv], [xe / cu, -ze / cv], [x / cu, -ze / cv]], [gray(ceilingShade * dark), gray(ceilingShade * dark), gray(ceilingShade * dark), gray(ceilingShade * dark)], [0, -1, 0]);
  }
  // muri laterali
  // sideDoor / sideDoors: { side: 1 (destro) | -1 (sinistro), z, w, h }.
  // panel: nome facoltativo della faccia da restituire separata, per una porta nascosta.
  // reflectionPanel: stessa faccia solo per lo specchio, senza cambiare i colori del muro reale.
  const panels = {};
  const wallQ = (x, nx) => { const holes = (o.sideDoors || (o.sideDoor ? [o.sideDoor] : []))
      .filter((d) => d.side === -nx).sort((a, b) => b.z - a.z);
    for (let z = z0; z > z1 + 0.01; z -= 4) {
      const ze = Math.max(z - 4, z1);
      rnd(); rnd(); rnd(); // keep downstream procedural seeds unchanged
      const U = (zz) => -zz / wu + .3;
      const matching = holes.filter((d) => d.z + d.w / 2 > ze && d.z - d.w / 2 < z);
      const seg = (za, zb, ya, yb, target = B) => { if (za <= zb || yb <= ya) return; target.quad(wall, [[x, ya, za], [x, ya, zb], [x, yb, zb], [x, yb, za]], [[U(za), ya / wv], [U(zb), ya / wv], [U(zb), yb / wv], [U(za), yb / wv]], [wallColor(x,ya,za,.8), wallColor(x,ya,zb,.8), wallColor(x,yb,zb,.8), wallColor(x,yb,za,.8)], [nx, 0, 0]); };
      let cursor = z;
      for (const hole of matching) {
        const ha = Math.min(hole.z + hole.w / 2, z), hb = Math.max(hole.z - hole.w / 2, ze);
        if (ha <= hb) continue;
        const bottom=hole.bottom||0;
        seg(cursor, ha, 0, h);seg(ha,hb,0,bottom);seg(ha, hb, hole.h, h);
        // Un pannello segreto conserva UV e colori esatti del muro originale.
        const panelName = hole.panel || hole.reflectionPanel;
        if (panelName) seg(ha, hb, bottom, hole.h, panels[panelName] ??= new Builder());
        cursor = hb;
      }
      seg(cursor, ze, 0, h);
    } };
  const inset = o.wallInset ?? 0;   // muratura vera davanti (stone-walls.js): la parete piatta arretra e resta come fondo scuro delle fughe
  wallQ(xl - inset, 1); wallQ(xr + inset, -1);
  // pareti di testa (la prima con il vano porta)
  const endWall = (z, nz, opening) => { for (let x = xl; x < xr - 0.01; x += 1) {   // pannelli da 1 m: il vano porta (2 m) resta esatto
    const xe = Math.min(x + 1, xr), U = (xx) => xx / wu + 0.3;
    rnd();
    const seg = (a, b, y) => { if (b <= a) return; B.quad(wall, [[a, y, z], [b, y, z], [b, h, z], [a, h, z]], [[U(a), y / wv], [U(b), y / wv], [U(b), h / wv], [U(a), h / wv]], [wallColor(a,y,z,.65), wallColor(b,y,z,.65), wallColor(b,h,z,.65), wallColor(a,h,z,.65)], [0, 0, nz]); };
    const at = opening?.x ?? cx, left = at - (opening?.w || 0) / 2, right = at + (opening?.w || 0) / 2;
    if (opening && xe > left && x < right) { seg(x, Math.max(x, left), 0); seg(Math.max(x, left), Math.min(xe, right), opening.h); seg(Math.min(xe, right), xe, 0); }
    else seg(x, xe, 0);
  } };
  endWall(z0 + inset - (o.entryInset ?? 0), -1, door);   // entryInset: sposta la parete d'ingresso verso l'interno (es. stanza segreta dietro un muro: evita il z-fighting con la faccia del muro che la copre)
  if (!o.openEnd) endWall(z1 - inset, 1, o.exit || null);   // exit: varco d'uscita in fondo   // openEnd: niente parete di fondo (si continua in un'altra stanza)
  // pilastri in pietra lungo i muri
  const pillars = [];
  if (pillarEvery) for (let z = z0 - pillarEvery * 0.6; z > z1 + 1; z -= pillarEvery) for (const sx of [-1, 1]) {
    const x = cx + sx * (w / 2 - 0.5), r = 0.45; pillars.push([x, z]); if (pillar === 'ruined' || pillar === 'arched' || pillar === 'none') continue;
    const quad = (P, UVs, N) => B.quad(pillar, P, UVs, [gray(.45 * dark), gray(.45 * dark), gray(.45 * dark), gray(.45 * dark)], N);
    for (const [ax, az, bx, bz, nx, nz] of [[x - r, z + r, x + r, z + r, 0, 1], [x + r, z + r, x + r, z - r, 1, 0], [x + r, z - r, x - r, z - r, 0, -1], [x - r, z - r, x - r, z + r, -1, 0]])
      { const metric = pillar !== 'stone', [pu, pv] = TILES[pillar], u0 = metric ? (z * .37 + sx * .21 + nx * .3 + nz * .11) : 0, du = metric ? 2 * r / pu : 1, v0 = metric ? z * .13 : 0, dv = h / (metric ? pv : 1.8);   // intonaco: misure reali e ogni faccia diversa
        quad([[ax, 0, az], [bx, 0, bz], [bx, h, bz], [ax, h, az]], [[u0, v0], [u0 + du, v0], [u0 + du, v0 + dv], [u0, v0 + dv]], [nx, 0, nz]); }
  }
  const group = B.build(mats), ruined = pillar === 'ruined' ? createRuinedPillars({ mats, pillars, h, cx, dark, tile: TILES.plaster }) : null; if (ruined) group.add(ruined);   // pilastri veri: mattoni, intonaco spesso, detriti
  if (pillar === 'arched') group.add(createCellarPillars({ material: mats.cpillar, pillars, h, cx, dark, tile: TILES.cpillar }));
  const ceiling=o.separateCeiling?ceilingBuilder.build(mats).children[0]:null;
  if(ceiling){ceiling.name='soffitto-separato';group.add(ceiling);}
  const sidePanels = Object.fromEntries(Object.entries(panels).map(([key, b]) => [key, b.build(mats)]));
  return { ready: ruined?.userData.ready ?? (pillar === 'arched' ? Promise.resolve() : undefined), group, bounds: [xl + 0.5, xr - 0.5, z1 + 0.6, z0 - 0.4], pillars, sidePanels, ceiling };
}

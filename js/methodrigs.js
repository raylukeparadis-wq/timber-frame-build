// Hardware for the quadrant and axle rigs (methods.js). Parts fixed to the bent (quadrants, axle
// brackets) ride in the bent's pivot frame (x, u - uP, v - vP); the rest is drawn in the world: cables
// from the bottom of the quadrants along the slab to the equalizing bar (which travels out as the bent
// rises), the tackle to the winch on its slab eye plate (compact layout), and the axles in their saddles.
import * as THREE from 'three';
import { MAT, boxMesh, rod, setRod } from './scene3d.js?v=20261226b';
import { METHODS } from './methods.js?v=20261226b';
import { GEAR, SNATCH } from './planner.js?v=20261226b';
import { jambLayout } from './supports.js?v=20261226b';

const ARC_SEG = 10, D2R = Math.PI / 180;

export function buildMethodRigs(scene) {
  const R = { g: new THREE.Group(), onBent: new THREE.Group(), arcs: [], ropes: [], brackets: [], axles: [], saddles: [] };
  for (let k = 0; k < 2 * ARC_SEG; k++) { const r = rod(MAT.steel, 1.4); R.arcs.push(r); R.onBent.add(r); }
  for (let k = 0; k < 5; k++) { const b = boxMesh([-0.5, -0.5, 0], [0.5, 0.5, 1], MAT.steel2); R.brackets.push(b); R.onBent.add(b); }
  for (let k = 0; k < 5; k++) R.ropes.push(rod(MAT.rope, 0.6));
  for (let k = 0; k < 3; k++) R.axles.push(rod(MAT.steel, 2.5));
  for (let k = 0; k < 3; k++) R.saddles.push(boxMesh([-4, -4, 0], [4, 4, 1], MAT.steel2));
  R.bar = rod(MAT.steel, 1.6);
  R.winch = boxMesh([-10, -8, 0], [10, 8, 16], MAT.dark);
  R.plate = boxMesh([-8, -8, 0], [8, 8, 0.8], MAT.steel);
  R.snatch = boxMesh([-2, -2.5, 0.8], [2, 2.5, 6], MAT.red);
  R.fall = rod(MAT.rope, 0.5);
  for (const m of [...R.ropes, ...R.axles, ...R.saddles, R.bar, R.winch, R.plate, R.snatch, R.fall]) R.g.add(m);
  R.onBent.visible = false;
  scene.add(R.g);
  hideMethod(R);
  return R;
}

export function hideMethod(R) {
  for (const m of R.g.children) m.visible = false;
  R.onBent.visible = false;
}

// x positions for the quadrants, axles and saddles: the outer door posts if the bent has them,
// otherwise just inside the corner posts; a centre axle only where a post stands on the centre line.
function layout(b, m) {
  const J = jambLayout(b);
  return { qx: m.axleZ ? J.jx - 8 : b.postX - 14, ...J };
}

// a: { model, b, p, mp, obj, th, pz, brackets, cw }
export function drawMethod(R, a) {
  hideMethod(R);
  const { model, b, p, mp, obj, th } = a, m = METHODS[mp.key], piv = mp.piv, s = p.s, sill = model.building.sill;
  const L = layout(b, m);
  if (R.onBent.parent !== obj.outer) obj.outer.add(R.onBent);
  R.onBent.visible = true;
  // quadrants on the bent, centred on the pivot, on its underside: (du, dv) = R(-sin q, -cos q)
  [-1, 1].forEach((k, side) => {
    for (let j = 0; j < ARC_SEG; j++) {
      const P = q => [k * L.qx, -m.R * Math.sin(q), -m.R * Math.cos(q)];
      setRod(R.arcs[side * ARC_SEG + j], P(j / ARC_SEG * 90 * D2R), P((j + 1) / ARC_SEG * 90 * D2R));
    }
  });
  // axle brackets from the axle to the bent's face (hidden once the bent is plumb and they come off)
  const face = b.vRange[0] - piv.vP;
  const bx = m.axleZ ? [-L.jx, L.jx, ...(L.centre ? [-6, 6] : [])] : [];
  R.brackets.forEach((br, k) => {
    br.visible = !!(a.brackets && k < bx.length);
    if (br.visible) { br.scale.set(1.5, 8, face); br.position.set(bx[k], 0, 0); }
  });
  // cables: from the bottom of each quadrant, level and inboard along the slab, to the equalizer and winch
  // compact layout: the bar starts GEAR.eq0 out and travels out as the cable pays off the quadrant
  const zr = sill + a.pz - m.R, yE = piv.py + s * (GEAR.eq0[mp.key] + m.R * th), yW = piv.py + s * GEAR.plate[mp.key];
  const bot = [-1, 1].map(k => [k * L.qx, piv.py, zr]), E = [[-20, yE, zr], [20, yE, zr]];
  setRod(R.ropes[0], bot[0], E[0]); setRod(R.ropes[1], bot[1], E[1]);
  setRod(R.bar, E[0], E[1]);
  setRod(R.ropes[2], [0, yE, zr], [0, yW, 12]);
  R.winch.visible = R.plate.visible = true;
  R.plate.position.set(0, yW, 0);
  R.snatch.visible = R.fall.visible = !!mp.snatch;
  if (mp.snatch) {                                  // P1: snatch block on the plate, winch turned back toward the rig, off the centre line
    const wy = yW - s * (SNATCH.from + SNATCH.to) / 2;
    R.winch.position.set(SNATCH.off, wy, 0); R.winch.rotation.z = Math.PI / 2;
    R.snatch.position.set(8, yW, 0);
    setRod(R.fall, [8, yW, 3.5], [SNATCH.off - 8, wy, 8]);
  } else { R.winch.position.set(0, yW + s * 12, 0); R.winch.rotation.z = 0; }
  if (m.axleZ) {
    const out = L.corner ? 2 : 8;                                   // at the corner posts the shaft stops inside them
    const ax = sill + piv.pz0, shafts = [[-(L.jx + out), -(L.jx - 27)], [L.jx - 27, L.jx + out], ...(L.centre ? [[-10, 10]] : [])];
    shafts.forEach(([x0, x1], k) => setRod(R.axles[k], [x0, piv.py, ax], [x1, piv.py, ax]));
    const sx = [-(L.jx - 22), L.jx - 22, ...(L.centre ? [0] : [])];
    sx.forEach((x, k) => { const sd = R.saddles[k]; sd.visible = true; sd.scale.set(1, 1, ax - 2.6); sd.position.set(x, piv.py, 0); });
  }
}

// The two foot rigs at the corner post feet (the quadrant method turns on them like the tripod).
export function showFeet(rigs, sill, postX, yf, s) {
  rigs.side.forEach((d, k) => {
    d.foot.visible = true;
    d.foot.position.set((k ? 1 : -1) * postX, yf, sill);
    d.foot.scale.set(1, s, 1);
  });
}

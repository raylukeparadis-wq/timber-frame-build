// Hardware for the quadrant, axle and counterweight methods (methods.js). Parts fixed to the bent
// (quadrants, axle brackets, the counterweight arm, platform and drums) ride in the bent's pivot
// frame (x, u - uP, v - vP); the rest is drawn in the world: cables from the bottom of the
// quadrants inboard along the slab to the equalizing bar and the slab winch, the three axles and
// their capped saddles, and the counterweight's landing pad in its pit outside the door.
import * as THREE from 'three';
import { MAT, boxMesh, rod, setRod } from './scene3d.js?v=20261222c';
import { METHODS, pullsAt } from './methods.js?v=20261222c';
import { jambLayout } from './supports.js?v=20261222c';

const ARC_SEG = 10, D2R = Math.PI / 180;
const SHELL = new THREE.MeshLambertMaterial({ color: 0xd81b8c, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
const WATER = new THREE.MeshLambertMaterial({ color: 0x2f6fb5, side: THREE.DoubleSide });
const TIMBER = new THREE.MeshLambertMaterial({ color: 0xb5835a, side: THREE.DoubleSide });
const CYL = new THREE.CylinderGeometry(1, 1, 1, 20);
CYL.rotateX(Math.PI / 2);                                   // axis along z (through the bent)

export function buildMethodRigs(scene) {
  const R = { g: new THREE.Group(), onBent: new THREE.Group(), cwg: new THREE.Group(), arcs: [], ropes: [],
              brackets: [], axles: [], saddles: [], water: [] };
  for (let k = 0; k < 2 * ARC_SEG; k++) { const r = rod(MAT.steel, 1.4); R.arcs.push(r); R.onBent.add(r); }
  for (let k = 0; k < 5; k++) { const b = boxMesh([-0.5, -0.5, 0], [0.5, 0.5, 1], MAT.steel2); R.brackets.push(b); R.onBent.add(b); }
  for (let k = 0; k < 5; k++) R.ropes.push(rod(MAT.rope, 0.6));
  for (let k = 0; k < 3; k++) R.axles.push(rod(MAT.steel, 2.5));
  for (let k = 0; k < 3; k++) R.saddles.push(boxMesh([-4, -4, 0], [4, 4, 1], MAT.steel2));
  R.bar = rod(MAT.steel, 1.6);
  R.winch = boxMesh([-10, -8, 0], [10, 8, 16], MAT.dark);
  R.plate = boxMesh([-8, -8, 0], [8, 8, 0.8], MAT.steel);
  R.pit = boxMesh([-32, -27, 0.05], [32, 27, 0.6], MAT.alarm);             // off the slab: flashes red
  // slide track: two C6 channel tracks, carriages, struts, crossbar, tie brackets
  R.tracks = [0, 1].map(() => boxMesh([-3, -0.5, 0], [3, 0.5, 2], MAT.steel));
  R.carr = [0, 1].map(() => boxMesh([-5, -9, 2], [5, 9, 6], MAT.steel2));
  R.struts = [0, 1].map(() => rod(MAT.dark, 2));
  R.tieBr = [0, 1].map(() => boxMesh([-4, -4, -4], [4, 4, 4], MAT.steel2));
  R.cross = rod(MAT.steel, 1.5);
  R.holds = [0, 1].map(() => rod(MAT.steel2, 2));            // holding struts at the switch
  R.guy = [0, 1].map(() => rod(MAT.rope, 0.5));              // guys outside the end wall, at plumb
  // counterweight, in the axle's frame: 6x10 arm on the centre post's outer face, platform, drums
  R.cwg.matrixAutoUpdate = false;
  R.cwg.add(boxMesh([-3, -108, 23], [3, -12, 33], TIMBER));
  for (const y of [-66, -102]) R.cwg.add(boxMesh([-24, y - 1.75, 33], [24, y + 1.75, 36.5], TIMBER));
  R.cwg.add(boxMesh([-24, -108, 36.5], [24, -60, 38], TIMBER));
  R.cwg.add(boxMesh([-24, -108, 38], [24, -106.5, 50], TIMBER));
  for (const x of [-24, 22.5]) R.cwg.add(boxMesh([x, -108, 38], [x + 1.5, -60, 46], TIMBER));
  for (const x of [-12, 12]) for (const y of [-72, -96]) {
    const shell = new THREE.Mesh(CYL, SHELL), w = new THREE.Mesh(CYL, WATER);
    shell.scale.set(11.25, 11.25, 34.5); shell.position.set(x, y, 38 + 17.25);
    w.scale.set(10.8, 10.8, 1); w.position.set(x, y, 38.5); w.userData.y = y;
    R.cwg.add(shell, w); R.water.push(w);
  }
  for (const m of [...R.ropes, ...R.axles, ...R.saddles, R.bar, R.winch, R.plate, R.pit, ...R.tracks, ...R.carr,
                   ...R.struts, ...R.tieBr, R.cross, ...R.holds, ...R.guy]) R.g.add(m);
  R.onBent.add(R.cwg);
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
  if (m.strut) return drawSlide(R, a, m, sill);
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
  const zr = sill + a.pz - m.R, yE = piv.py + s * 70, yW = piv.py + s * 150;
  const bot = [-1, 1].map(k => [k * L.qx, piv.py, zr]), E = [[-20, yE, zr], [20, yE, zr]];
  setRod(R.ropes[0], bot[0], E[0]); setRod(R.ropes[1], bot[1], E[1]);
  setRod(R.bar, E[0], E[1]);
  setRod(R.ropes[2], [0, yE, zr], [0, yW, 12]);
  R.winch.visible = R.plate.visible = true;
  R.winch.position.set(0, yW + s * 12, 0);
  R.plate.position.set(0, yW, 0);
  if (m.axleZ) {
    const out = L.corner ? 2 : 8;                                   // at the corner posts the shaft stops inside them
    const ax = sill + piv.pz0, shafts = [[-(L.jx + out), -(L.jx - 27)], [L.jx - 27, L.jx + out], ...(L.centre ? [[-10, 10]] : [])];
    shafts.forEach(([x0, x1], k) => setRod(R.axles[k], [x0, piv.py, ax], [x1, piv.py, ax]));
    const sx = [-(L.jx - 22), L.jx - 22, ...(L.centre ? [0] : [])];
    sx.forEach((x, k) => { const sd = R.saddles[k]; sd.visible = true; sd.scale.set(1, 1, ax - 2.6); sd.position.set(x, piv.py, 0); });
  }
  // counterweight: rides the bent until the arm lands, then stays on its pad
  R.cwg.visible = false;
  if (m.cw && a.cw) {
    const d = th / D2R, landed = d >= mp.land, q = pullsAt(mp, Math.min(th, (mp.land - 0.01) * D2R));
    R.cwg.visible = true;
    if (landed) {
      const t = mp.land * D2R, c = Math.cos(t), sn = Math.sin(t);
      R.cwg.matrix.set(1, 0, 0, 0, 0, s * c, -s * sn, piv.py, 0, sn, c, sill + piv.pz0, 0, 0, 0, 1);
      if (R.cwg.parent !== R.g) R.g.add(R.cwg);
    } else {
      R.cwg.matrix.identity();
      if (R.cwg.parent !== R.onBent) R.onBent.add(R.cwg);
    }
    const fill = landed ? 0 : q.water / m.cw.water[0];
    for (const w of R.water) { w.visible = fill > 0.01; w.scale.z = Math.max(33.5 * fill, 0.01); w.position.z = 38.5 + w.scale.z / 2; }
    const t = mp.land * D2R, tipY = piv.py + s * (m.tip[0] * Math.cos(t) - m.tip[1] * Math.sin(t));
    R.pit.visible = true;
    R.pit.position.set(0, tipY, 0);
  }
  R.cwg.matrixWorldNeedsUpdate = true;
}

// Slide track: tracks on the slab, carriages, struts up to the tie brackets, crossbar, rope to the winch.
function drawSlide(R, a, m, sill) {
  const { mp, th, p } = a, q = pullsAt(mp, th).slide, s = p.s, py = mp.piv.py, zt = sill + mp.zTrack;
  const y0 = py + s * (mp.outMin - 14), y1 = py + s * (mp.outMax + 16);
  // moving the struts at the switch: bracket and carriage go from the tie to the post bracket
  const rp = a.repin, P = rp != null ? mp.swP[0].map((v, k) => v + (mp.swP[1][k] - v) * rp) : q.P;
  const yc = rp != null ? py + s * (mp.swOut[0] + (mp.swOut[1] - mp.swOut[0]) * rp) : q.cy;
  const onPost = rp != null ? rp > 0.5 : q.stage === 2, px = a.b.postX - 7;
  [-1, 1].forEach((k, j) => {
    const x = k * mp.bx, tr = R.tracks[j];
    tr.visible = true; tr.scale.set(1, Math.abs(y1 - y0), 1); tr.position.set(x, (y0 + y1) / 2, 0);
    R.carr[j].visible = true; R.carr[j].position.set(x, yc, 0);
    const top = [onPost ? k * px : x, P[0], sill + P[1]];
    setRod(R.struts[j], [x, yc, zt], top);
    R.tieBr[j].visible = true; R.tieBr[j].position.set(...top);
    if (a.hold && mp.hold) setRod(R.holds[j], [k * px, mp.hold.anchor[0], sill + mp.hold.anchor[1]], [k * px, mp.hold.top[0], sill + mp.hold.top[1]]);
    if (a.guy) setRod(R.guy[j], [k * a.b.postX, a.p.yf - s * 10, sill + a.b.tieU1 + a.pz], [k * (a.b.postX + 20), a.p.yf - s * 150, 0]);
  });
  setRod(R.cross, [-mp.bx, yc, zt], [mp.bx, yc, zt]);
  const yw = py + s * 20;
  setRod(R.ropes[2], [0, yc, zt], [0, yw, 12]);
  R.winch.visible = R.plate.visible = true;
  R.winch.position.set(0, yw - s * 14, 0); R.plate.position.set(0, yw, 0);
}

// The two foot rigs at the corner post feet (the quadrant method turns on them like the tripod).
export function showFeet(rigs, sill, postX, yf, s) {
  rigs.side.forEach((d, k) => {
    d.foot.visible = true;
    d.foot.position.set((k ? 1 : -1) * postX, yf, sill);
    d.foot.scale.set(1, s, 1);
  });
}

// Temporary rigging drawn around the bent being raised: cants, track, sleds and struts on the
// side sills, foot rigs at the post feet, the tripod and pad, the spreader on a lifting bent's
// queen tops, ropes and guys; and, for a bent whose queens go up later, the foot rigs on its
// tie, the queen sleeves, lifting caps, foot-hoist spreader and slab cribbing.
import { MAT, boxMesh, rod, setRod } from './scene3d.js?v=20261222c';
import { RIG } from './planner.js?v=20261222c';
import { PIN_U } from './model.js?v=20261222c';
import * as THREE from 'three';

export function buildRigs(scene) {
  const r = { g: new THREE.Group(), side: [], lines: [], guys: [] };
  for (let k = 0; k < 2; k++) {
    const s = { cant: boxMesh([0, 0, 0], [1, 1, 1], MAT.cant), track: boxMesh([0, 0, 0], [1, 1, 1], MAT.uhmw),
                stop: boxMesh([-5, -1.5, 0], [5, 1.5, 3.6], MAT.red), sled: boxMesh([-6, -9, 0], [6, 9, 1.7], MAT.steel),
                strut: rod(MAT.dark, 1.2), foot: new THREE.Group() };
    for (const [a, b] of [[[-10.5, -12, -30], [-5.6, 10, 0]], [[5.6, -12, -30], [10.5, 10, 0]],
                          [[-9.4, -13, 0], [-5.9, 9.7, 14]], [[5.9, -13, 0], [9.4, 9.7, 14]]])
      s.foot.add(boxMesh(a, b, MAT.steel2));
    s.foot.add(boxMesh([-11.5, -12.1, 6], [11.5, -10.9, 7], MAT.steel2));
    for (const m of [s.cant, s.track, s.stop, s.sled, s.strut, s.foot]) r.g.add(m);
    r.side.push(s);
  }
  r.legs = [rod(MAT.cant, 3), rod(MAT.cant, 3), rod(MAT.cant, 2.4)];
  r.head = boxMesh([-6, -6, -4], [6, 6, 4], MAT.steel);
  r.pad = boxMesh([0, 0, 0], [1, 1, 1], MAT.pad);
  r.spreader = boxMesh([-84, -3, 0], [84, 3, 6], MAT.steel);
  r.block = boxMesh([-3, -3, -7], [3, 3, 0], MAT.dark);
  r.winch = boxMesh([-10, -8, 0], [10, 8, 16], MAT.dark);
  r.winch2 = boxMesh([-10, -8, 0], [10, 8, 16], MAT.dark);
  r.spreader2 = boxMesh([-84, -3, 0], [84, 3, 6], MAT.steel);
  // clamp plates, one on each face of each queen top, holding a spreader down (4 per spreader)
  r.clamps = Array.from({ length: 8 }, () => boxMesh([-2.5, -0.25, -12], [2.5, 0.25, 6], MAT.steel2));
  r.anchors = Array.from({ length: 4 }, () => boxMesh([-8, -8, 0], [8, 8, 3], MAT.alarm));   // guy anchors off the slab
  // sled pull: a rope from each sled's front eye over a turning block at the cant's hinge end, down to
  // a floor block, inboard along the slab to the equalizing pulley, then a 3:1 tackle to the winch
  r.pull = { ropes: Array.from({ length: 7 }, () => rod(MAT.rope, 0.5)),
             turn: [0, 1].map(() => boxMesh([-3, -3, 0], [3, 3, 6], MAT.dark)),
             floor: [0, 1].map(() => boxMesh([-5, -5, 0], [5, 5, 4], MAT.steel)),
             eq: boxMesh([-4, -4, 0], [4, 4, 6], MAT.dark), blk: boxMesh([-3, -3, 0], [3, 3, 5], MAT.dark),
             winch: boxMesh([-10, -8, 0], [10, 8, 16], MAT.dark), plate: boxMesh([-8, -8, 0], [8, 8, 0.8], MAT.steel) };
  r.block2 = boxMesh([-3, -3, -7], [3, 3, 0], MAT.dark);
  for (let k = 0; k < 10; k++) r.lines.push(rod(MAT.rope, 0.7));
  for (let k = 0; k < 4; k++) r.guys.push(rod(MAT.guy, 0.5));
  for (const m of [...r.legs, r.head, r.pad, r.spreader, r.block, r.winch, r.winch2, r.spreader2, r.block2,
                   ...r.lines, ...r.guys, ...r.clamps, ...r.anchors, ...pullParts(r)]) r.g.add(m);
  scene.add(r.g);
  hideAll(r);
  return r;
}

export function hideAll(r) {
  for (const s of r.side) for (const m of [s.cant, s.track, s.stop, s.sled, s.strut, s.foot]) m.visible = false;
  for (const m of [...r.legs, r.head, r.pad, r.spreader, r.block, r.winch, r.winch2, r.spreader2, r.block2,
                   ...r.lines, ...r.guys, ...r.clamps, ...r.anchors, ...pullParts(r)]) m.visible = false;
}

const place = (m, a, b) => {
  m.visible = true;
  m.scale.set(Math.abs(b[0] - a[0]) || 0.01, Math.abs(b[1] - a[1]) || 0.01, Math.abs(b[2] - a[2]) || 0.01);
  m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
};

// Slide base on both side sills for a bent: cants from 14" behind the hinge to cantLen,
// sleds at sledB, struts to strutTops (world points, one per side) when given.
export function drawSlide(r, sill, postX, yf, s, cantLen, sledB, strutTops, stopB, foot, footY = yf) {
  r.side.forEach((d, k) => {
    const x = (k ? 1 : -1) * postX, ya = yf + s * RIG.cantY0, yb = yf + s * cantLen;
    place(d.cant, [x - 5, Math.min(ya, yb), sill], [x + 5, Math.max(ya, yb), sill + RIG.cantH]);
    const ta = yf + s * 20, tb = yf + s * (cantLen - 2);
    place(d.track, [x - 4, Math.min(ta, tb), sill + RIG.cantH], [x + 4, Math.max(ta, tb), sill + RIG.cantH + 0.35]);
    d.stop.visible = stopB != null;
    if (stopB != null) d.stop.position.set(x, yf + s * (stopB - 10.5), sill + RIG.cantH + 0.35);
    d.sled.visible = sledB != null;
    if (sledB != null) d.sled.position.set(x, yf + s * sledB, sill + RIG.cantH + 0.35);
    if (strutTops && sledB != null) setRod(d.strut, [x, yf + s * sledB, sill + RIG.hb], strutTops[k]);
    else d.strut.visible = false;
    d.foot.visible = !!foot;
    if (foot) { d.foot.position.set(x, footY, sill); d.foot.scale.set(1, s, 1); }
  });
  if (sledB != null) drawSledPull(r, sill, postX, yf, s, sledB);
}

const pullParts = r => [...r.pull.ropes, ...r.pull.turn, ...r.pull.floor, r.pull.eq, r.pull.blk, r.pull.winch, r.pull.plate];

// The sled pull, all on the slab: sled eye -> turning block on the cant end -> floor block -> equalizer -> 3:1 -> winch
function drawSledPull(r, sill, postX, yf, s, sledB) {
  const P = r.pull, zc = sill + RIG.cantH + 2, yT = yf + s * 16, yE = yf + s * 90, yW = yf + s * 160;
  const eq = [0, yE, 3];
  [-1, 1].forEach((k, j) => {
    const x = k * postX, eye = [x, yf + s * (sledB - 9), zc], turn = [x - k * 4, yT, zc], fl = [x - k * 13, yT, 2];
    setRod(P.ropes[j * 3], eye, turn);
    setRod(P.ropes[j * 3 + 1], turn, fl);
    setRod(P.ropes[j * 3 + 2], fl, eq);
    P.turn[j].visible = true; P.turn[j].position.set(x - k * 2, yT, sill + RIG.cantH);
    P.floor[j].visible = true; P.floor[j].position.set(x - k * 13, yT, 0);
  });
  P.eq.visible = P.blk.visible = P.winch.visible = P.plate.visible = true;
  P.eq.position.set(0, yE, 0);
  P.blk.position.set(0, yW - s * 20, 0);
  setRod(P.ropes[6], [0, yE, 3], [0, yW - s * 20, 3]);
  P.winch.position.set(0, yW, 0);
  P.plate.position.set(0, yW - s * 20, 0);
}

export function drawTripod(r, sill, t, slab = 0) {
  const head = [0, t.head[0], sill + t.head[1]];
  t.feet.forEach((f, k) => setRod(r.legs[k], [f[0], f[1], slab], head));
  r.head.visible = true;
  r.head.position.set(...head);
  const ys = t.feet.map(f => f[1]);
  place(r.pad, [-48, Math.min(...ys) - 12, slab - 6], [48, Math.max(...ys) + 12, slab + 0.2]);
  return head;
}

// Steel spreader seated on a standing bent's queen tops (the queens' top tenons through holes in it),
// clamped to each queen by a plate on either face, with its upper block; second set for a far bent.
export function drawSpreader(r, sill, bent, second = false) {
  const sp = second ? r.spreader2 : r.spreader, bl = second ? r.block2 : r.block;
  const z = sill + (bent.queens.length ? Math.max(...bent.queens.map(q => q.u1)) : bent.tieU1);   // the queens' shoulders
  sp.visible = bl.visible = true;
  sp.position.set(0, bent.y, z);
  bl.position.set(0, bent.y, z);
  bent.queens.forEach((q, k) => {
    const half = (q.v1 - q.v0) / 2 + 0.25;
    [-1, 1].forEach((f, j) => {
      const c = r.clamps[(second ? 4 : 0) + k * 2 + j];
      if (!c) return;
      c.visible = true;
      c.position.set((q.x0 + q.x1) / 2, bent.y + f * half, z);
    });
  });
  return [0, bent.y, z - 3];
}

export function setLines(r, list) {
  r.lines.forEach((m, k) => {
    const l = list[k];
    if (!l) { m.visible = false; return; }
    m.material = MAT[l[2]] || MAT.rope;
    setRod(m, l[0], l[1]);
  });
}

export function setGuys(r, list) { r.guys.forEach((m, k) => setRod(m, list[k] && list[k][0], list[k] && list[k][1])); }

// Unit rigs of a deferred bent: foot rigs on its tie (bent frame), sleeves, caps and the
// foot-hoist spreader with its stirrups (unit frame), cribs on the slab (world).
export function buildUnitRigs(obj, bent, up) {
  const U = RIG.unit, tie = new THREE.Group(), onUnit = new THREE.Group(), spr = new THREE.Group();
  const qw = bent.queens[0].x1 - bent.queens[0].x0, T = bent.tieV[1] - bent.tieV[0], v0 = bent.queens[0].v0;
  const tu = bent.tieU1 - PIN_U;
  for (const q of bent.queens) {
    const x = (q.x0 + q.x1) / 2;
    for (const sg of [-1, 1]) {
      const xa = x + sg * (qw / 2 + 0.9), xb = x + sg * (qw / 2 + 4.4);
      tie.add(boxMesh([Math.min(xa, xb) - 0.3, tu, up.vp - 11], [Math.max(xa, xb) + 5 * (sg > 0), tu + 0.5, up.vp + 13.5], MAT.steel2));
      tie.add(boxMesh([Math.min(xa, xb), tu + 0.5, up.vp - 9.7], [Math.max(xa, xb), tu + 14.8, up.vp - 8.5], MAT.steel2));
      tie.add(boxMesh([Math.min(xa, xb), tu + 0.5, up.vp + 3.4], [Math.max(xa, xb), tu + 14.8, up.vp + 4.6], MAT.steel2));
    }
    tie.add(boxMesh([x - qw / 2 - 12.5, tu + 6, up.vp + 11], [x + qw / 2 + 15, tu + 7, up.vp + 12], MAT.steel2));
    const qu = up.q0 - PIN_U;
    onUnit.add(boxMesh([x - qw / 2 - 0.5, qu, v0 - 0.6], [x + qw / 2 + 0.5, qu + 12, v0 + T + 0.5], MAT.steel));
    onUnit.add(boxMesh([x - qw / 2 - 0.5, bent.queenTop - 10 - PIN_U, v0 - 0.5], [x + qw / 2 + 0.5, bent.queenTop + 0.5 - PIN_U, v0 + T + 0.5], MAT.steel));
    spr.add(boxMesh([x - 3.4, qu + 0.25, v0 + T + 0.5], [x + 3.4, qu + 6.75, v0 + T + 8], MAT.steel));
  }
  const xs = bent.queens.map(q => (q.x0 + q.x1) / 2), qu = up.q0 - PIN_U;
  spr.add(boxMesh([Math.min(...xs) - 10, qu + 0.5, v0 + T + 3.5], [Math.max(...xs) + 10, qu + 6.5, v0 + T + 7.5], MAT.cant));
  obj.inner.add(tie);
  obj.unit.add(onUnit, spr);
  tie.visible = onUnit.visible = spr.visible = false;
  return { tie, onUnit, spr };
}

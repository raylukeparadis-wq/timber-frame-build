// Temporary rigging drawn around the bent being raised: foot rigs at the post feet, ropes, slings
// and guys (the lines list the timeline sets each frame).
import { MAT, boxMesh, rod, setRod } from './scene3d.js?v=20261228a';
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

const pullParts = r => [...r.pull.ropes, ...r.pull.turn, ...r.pull.floor, r.pull.eq, r.pull.blk, r.pull.winch, r.pull.plate];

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

// 3D for the tilt method and the post hinges: the brackets on the standing bent a tilted bent leans
// on (corner beds, arms, knee struts, clamps, the eyelet arm and tension rod; world), the ratchet straps,
// the tie splice plates with their purple bolts (on the tie, so they move with it), and the post hinges
// (strut channels and roller trolleys under the tie, the carriage and J-slot uprights; in the bent's frame).
import * as THREE from 'three';
import { MAT, boxMesh, rod, setRod } from './scene3d.js?v=20261228a';
import { PIN_U } from './model.js?v=20261228a';
import { brackets, PH } from './tiltgeom.js?v=20261228a';

const PURPLE = new THREE.MeshLambertMaterial({ color: 0x7b3fb5 });
const PLATE = new THREE.MeshLambertMaterial({ color: 0x5d6470 });
const STRAP = new THREE.MeshLambertMaterial({ color: 0xe0a020 });

// a world quad [[y, z] x 4] across x0..x1 as a box (rectangles; the long edge sets the slope)
function quadBox(x0, x1, poly, mat) {
  const [p0, p1, , p3] = poly, e1 = [p1[0] - p0[0], p1[1] - p0[1]], e2 = [p3[0] - p0[0], p3[1] - p0[1]];
  const L1 = Math.hypot(...e1), L2 = Math.hypot(...e2), [ea, la, lb] = L1 >= L2 ? [e1, L1, L2] : [e2, L2, L1];
  const g = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.2, x1 - x0), la, Math.max(0.3, lb)), mat);
  const cy = poly.reduce((a, q) => a + q[0], 0) / 4, cz = poly.reduce((a, q) => a + q[1], 0) / 4;
  g.position.set((x0 + x1) / 2, cy, cz);
  g.rotation.x = Math.atan2(ea[1], ea[0]);
  return g;
}

// brackets for tilted bent i: groups by part, in the world (z from the slab)
export function buildTiltRig(scene, model, i, p) {
  const B = model.bents, b = B[i], nb = B[p.nb], sill = model.building.sill;
  const br = brackets(model, b, p, nb, true), g = { root: new THREE.Group(), beds: new THREE.Group(), clamps: new THREE.Group(), eyelet: new THREE.Group() };
  for (const o of br.list) {
    const poly = o.poly.map(([y, z]) => [y, z + sill]);
    const grp = o.kind === 'eyelet' ? g.eyelet : o.kind === 'clamp' ? g.clamps : g.beds;
    grp.add(quadBox(o.x0, o.x1, poly, o.kind === 'clamp' || o.name === 'eyelet clamp' || o.name === 'tension rod clamp' ? MAT.steel : o.kind === 'bed' ? MAT.uhmw : MAT.steel2));
  }
  g.root.add(g.beds, g.clamps, g.eyelet);
  g.straps = [0, 1, 2, 3].map(() => { const r = rod(STRAP, 0.6); g.root.add(r); return r; });
  scene.add(g.root);
  g.root.visible = false;
  g.br = br; g.i = i;
  return g;
}

// tie splice plates on the left tie half (so they follow it), ⅜" × 7" × 36" both faces, eight ¾" bolts
export function addSplice(obj, b) {
  const ties = b.members.filter(m => m.kind === 'tie').sort((a, c) => a.x0 - c.x0);
  if (ties.length < 2) return null;
  const t = ties[0], x = t.x1, uc = (t.u0 + t.u1) / 2 - PIN_U, h = Math.min(7, t.u1 - t.u0 - 1), grp = new THREE.Group();
  for (const [v0, v1] of [[t.v0 - 0.375, t.v0], [t.v1, t.v1 + 0.375]]) grp.add(boxMesh([x - 18, uc - h / 2, v0], [x + 18, uc + h / 2, v1], PLATE));
  for (const dx of [-14, -6, 6, 14]) for (const du of [-1.6, 1.6]) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.375, 0.375, t.v1 - t.v0 + 2.2, 10), PURPLE);
    r.rotation.x = Math.PI / 2; r.position.set(x + dx, uc + du, (t.v0 + t.v1) / 2); grp.add(r);
  }
  obj.meshes[t.id].add(grp);
  grp.visible = false;
  return grp;
}

// post hinges in the bent's frame: per queen a fixed part (two strut channels under the tie) and a rolling
// part (four trolleys, the carriage and two J-slot uprights); one more on the collar for the king post
export function addHinges(obj, b) {
  const qs = b.queens, T = b.tieU0 - PIN_U, tv = b.tieV, Pv = tv[1] + PH.vOff, out = { q: [], kp: null };
  const hinge = (x, u0, uTop, vA, vB, under) => {
    const fixed = new THREE.Group(), roll = new THREE.Group();
    if (under) for (const vc of [vA + 1.4, vB - 1.4]) {
      fixed.add(boxMesh([x - 14, u0 - 1.625, vc - 0.8125], [x + 19, u0, vc + 0.8125], MAT.steel2));
      for (const dx of [-3.5, 3.5]) roll.add(boxMesh([x + dx - 1, u0 - 1.3, vc - 0.45], [x + dx + 1, u0 - 0.6, vc + 0.45], MAT.dark));
    }
    const cu = under ? u0 - 2.4 : u0;
    roll.add(boxMesh([x - 6, cu - 0.375, vA - 0.5], [x + 6, cu, Pv + 2], PLATE));
    for (const sx of [-1, 1]) roll.add(boxMesh([x + sx * 5.2 - 0.19, cu, Pv - 8], [x + sx * 5.2 + 0.19, uTop + 15, Pv + 8.5], MAT.steel));
    obj.inner.add(fixed, roll); fixed.visible = roll.visible = false;
    return { fixed, roll };
  };
  for (const q of qs) out.q.push(hinge((q.x0 + q.x1) / 2, T, b.tieU1 - PIN_U, tv[0], tv[1], true));
  if (b.kingpost && b.collar) { const c = b.collar; out.kp = hinge(0, c.u1 - PIN_U, c.u1 - PIN_U, c.v0, c.v1, false); }
  return out;
}

// pose every frame: st.tilt (brackets) and each bent's post hinges and plates
export function drawTilt(TR, objs, st, model) {
  for (const g of TR) {
    const on = st.tilt && st.tilt.i === g.i;
    g.root.visible = !!on;
    if (!on) continue;
    g.beds.visible = st.tilt.beds; g.clamps.visible = st.tilt.clamps; g.eyelet.visible = st.tilt.eyelet;
    const b = model.bents[g.i], sill = model.building.sill;
    const xs = [-b.postX + 30, b.postX - 30];
    g.straps.forEach((r, k) => { if (!st.tilt.straps || k > 1) { r.visible = false; return; }
      const bed = g.br.list.filter(o => o.kind === 'bed')[k]; if (!bed) { r.visible = false; return; }
      const [y, z] = bed.poly[2]; setRod(r, [xs[k], g.br.face, sill + z + 30], [xs[k] * 0.98, y, sill + z + 2]); });
  }
  objs.forEach((o, i) => {
    const bs = st.bents[i];
    if (o.splice) o.splice.visible = !!(st.tilt && st.tilt.i === i ? st.tilt.plates : bs.shown.size && o.bent.members.filter(m => m.kind === 'tie').every(m => bs.shown.has(m.id)));
    if (!o.hinges) return;
    const ph = bs.ph;
    o.hinges.q.forEach((h, k) => { const on = !!(ph && ph.on[k]); h.fixed.visible = h.roll.visible = on; h.roll.position.x = on ? (ph.roll[k] || 0) : 0; });
    if (o.hinges.kp) o.hinges.kp.fixed.visible = o.hinges.kp.roll.visible = !!(ph && ph.kp);
  });
}

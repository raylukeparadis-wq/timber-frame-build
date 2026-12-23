// The carts, timber blocks and foot rigs where they were put in the bent assembly puzzle, drawn
// under a bent while it is framed flat: each on the slab up to the bent's underside, turned as it
// was in the puzzle; an end cart with its outrigger arm carries saddles past the tie.
import * as THREE from 'three';
import { MAT, boxMesh } from './scene3d.js?v=20261222c';
import { TYPES, SADDLES } from './asm-check.js?v=20261222c';

const cartMat = new THREE.MeshLambertMaterial({ color: 0xe0a020, side: THREE.DoubleSide });

// in the bent's pivot frame (x, u - uP, v - vP), like the carts; rebuilt when the layout changes
export function orderSupports(obj, b, sups, piv, pz0, sill) {
  const key = JSON.stringify(sups);
  if (obj.osup && obj.osup.userData.key === key) return obj.osup;
  if (obj.osup) obj.outer.remove(obj.osup);
  const g = new THREE.Group(), top = b.vRange[0] - piv.vP, floor = -sill - pz0, tu = (b.tieU0 + b.tieU1) / 2;
  // parked ones are still in the tray; ones on a bench (below the bent's lowest piece) hold the bench, not the frame
  const lo = Math.min(...b.members.map(m => (m.brace ? Math.min(m.a[1], m.b[1]) : m.u0)));
  for (const sp of sups.filter(q => !q.parked && q.u >= lo - 8)) {
    const T = TYPES[sp.type], one = new THREE.Group(), mat = sp.type === 'block' ? MAT.crib : sp.type === 'foot' ? MAT.steel : cartMat;
    one.add(boxMesh([-T.w / 2, -T.l / 2, floor], [T.w / 2, T.l / 2, top - 0.2], mat));
    if (sp.type === 'end' && sp.arm !== false && b.hasQueens) {
      const far = b.tieU1 + SADDLES[1] - tu;
      one.add(boxMesh([-2, T.l / 2, top - 7], [2, far + 4, top - 3], MAT.steel));
      for (const d of SADDLES) { const o = b.tieU1 + d - tu; one.add(boxMesh([-6, o - 4, top - 3], [6, o + 4, top - 0.2], MAT.steel)); }
    }
    one.position.set(sp.x, sp.u - piv.uP, 0);
    one.rotation.z = sp.ang * Math.PI / 180;
    g.add(one);
  }
  g.userData.key = key;
  obj.outer.add(g);
  obj.osup = g;
  return g;
}

// Draws the tie carts, their outrigger arms and saddles under a bent while it is framed flat,
// on the 6-3/4" sleeper runway, in the bent's pivot frame so they sit right under it. Where the
// supports are is in supports.js.
import * as THREE from 'three';
import { MAT, boxMesh } from './scene3d.js';
import { CART } from './supports.js';

// Carts, outrigger arms and saddles in the bent's pivot frame (x, u - uP, v - vP); flat, the
// frame's z is v, so the deck sits at the bent's underside and the wheels on the runway.
export function buildCarts(obj, b, regions, piv, pz0, sill) {
  // the end carts, their arms and saddles ride in their own group so they can roll along u
  const g = new THREE.Group(), ends = new THREE.Group(), top = b.vRange[0] - piv.vP, floor = -sill - pz0 + CART.runway;
  g.add(ends);
  g.userData.ends = ends;
  const cartMat = new THREE.MeshLambertMaterial({ color: 0xe0a020, side: THREE.DoubleSide });
  for (const r of regions) {
    const into = r.end ? ends : g;
    if (r.kind === 'cart') {
      into.add(boxMesh([r.x0, r.u0 - piv.uP, floor + 4], [r.x1, r.u1 - piv.uP, top - 0.2], cartMat));
      for (const ex of [r.x0 + 3, r.x1 - 3]) for (const eu of [r.u0 + 4, r.u1 - 4])
        into.add(boxMesh([ex - 2, eu - piv.uP - 5, floor], [ex + 2, eu - piv.uP + 5, floor + 10], MAT.dark));
    }
    if (r.kind === 'saddle') into.add(boxMesh([r.x0, r.u0 - piv.uP, top - 3], [r.x1, r.u1 - piv.uP, top - 0.2], MAT.steel));
  }
  for (const r of regions.filter(q => q.id === 'cL' || q.id === 'cR')) {
    const x = (r.x0 + r.x1) / 2, u1 = b.tieU1 + CART.arm;
    ends.add(boxMesh([x - 2, r.u1 - piv.uP, top - 7], [x + 2, u1 - piv.uP, top - 3], MAT.steel));
    ends.add(boxMesh([x - 2, u1 - piv.uP - 4, floor], [x + 2, u1 - piv.uP, top - 7], MAT.steel));
  }
  const ex = Math.max(...regions.filter(q => q.kind === 'cart').map(q => Math.abs(q.x1)));
  g.add(boxMesh([-ex - 18, b.tieU0 - 40 - piv.uP, floor - CART.runway], [ex + 18, b.tieU1 + CART.arm + 40 - piv.uP, floor], MAT.crib));
  g.visible = false;
  obj.outer.add(g);
  return g;
}

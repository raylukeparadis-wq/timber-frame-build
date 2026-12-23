// Draws the tie carts, their outrigger arms and saddles under a bent while it is framed flat,
// on the 6-3/4" sleeper runway, in the bent's pivot frame so they sit right under it. Where the
// supports are is in supports.js.
import * as THREE from 'three';
import { MAT, boxMesh } from './scene3d.js?v=20261222c';
import { CART, homePose, doorBlocks } from './supports.js?v=20261222c';

// Carts, outrigger arms and saddles in the bent's pivot frame (x, u - uP, v - vP); flat, the
// frame's z is v, so the deck sits at the bent's underside and the wheels on the runway.
export function buildCarts(obj, b, regions, piv, pz0, sill, p) {
  const g = new THREE.Group(), top = b.vRange[0] - piv.vP, floor = -sill - pz0 + CART.runway;
  const cartMat = new THREE.MeshLambertMaterial({ color: 0xe0a020, side: THREE.DoubleSide });
  const tu = (b.tieU0 + b.tieU1) / 2, h = CART.len / 2, hw = CART.end.w / 2;
  const cart = (grp, x0, x1, u0, u1) => {
    grp.add(boxMesh([x0, u0, floor + 4], [x1, u1, top - 0.2], cartMat));
    for (const ex of [x0 + 3, x1 - 3]) for (const eu of [u0 + 4, u1 - 4]) grp.add(boxMesh([ex - 2, eu - 5, floor], [ex + 2, eu + 5, floor + 10], MAT.dark));
  };
  cart(g, -CART.centre.w / 2, CART.centre.w / 2, tu - h - piv.uP, tu + h - piv.uP);
  // each end cart, with its outrigger arm, leg and saddles, about its own centre
  const ends = [-1, 1].map(sx => {
    const grp = new THREE.Group(), armEnd = b.tieU1 + CART.arm - tu;
    cart(grp, -hw, hw, -h, h);
    grp.add(boxMesh([-2, h, top - 7], [2, armEnd, top - 3], MAT.steel));
    grp.add(boxMesh([-2, armEnd - 4, floor], [2, armEnd, top - 7], MAT.steel));
    for (const d of CART.saddles) { const o = b.tieU1 + d - tu; grp.add(boxMesh([-6, o - 4, top - 3], [6, o + 4, top - 0.2], MAT.steel)); }
    g.add(grp);
    return { grp, sx };
  });
  // timber blocks, cut to height, on the slab under the outer door posts
  const blk = new THREE.Group();
  for (const r of (p ? doorBlocks(b, p) : [])) blk.add(boxMesh([r.x0, r.u0 - piv.uP, floor - CART.runway], [r.x1, r.u1 - piv.uP, top - 0.2], MAT.crib));
  g.add(blk);
  g.userData.pose = pose => {
    blk.visible = !!pose.blk;
    for (const { grp, sx } of ends) {
      grp.position.set(sx * pose.cx, tu + pose.du - piv.uP, 0);
      grp.rotation.z = sx * pose.ang * Math.PI / 180;
    }
  };
  g.userData.pose(homePose(b));
  const ex = Math.max(...regions.filter(q => q.kind === 'cart').map(q => Math.abs(q.x1))) + 50;
  g.add(boxMesh([-ex - 18, b.tieU0 - 90 - piv.uP, floor - CART.runway], [ex + 18, b.tieU1 + CART.arm + 40 - piv.uP, floor], MAT.crib));
  g.visible = false;
  obj.outer.add(g);
  return g;
}

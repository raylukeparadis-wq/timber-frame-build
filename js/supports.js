// Where a bent rests while it is framed flat, as places in its own plane (x across, u up the
// posts): the 36" centre cart under the tie splice, a 24" end cart 72" each side, the outrigger
// saddles on the end carts' 84" arms (35" and 70" out, for the queens and collar), and, by
// method, the foot rigs at the corner post feet or the axle brackets on the door posts.
// No three.js here, so the planner and the tests can use it.

export const CART = { centre: { w: 36, rating: null, label: 'centre cart' },
                      end: { w: 24, x: 72, rating: 4000, label: 'end cart' },
                      len: 40, arm: 84, saddles: [35, 70], runway: 6.75, twoPerson: 300 };

// outer door posts (if any), else just inside the corner posts; centre post on the line or not
export function jambLayout(b) {
  const xp = b.members.filter(q => q.kind === 'post' && q.role !== 'corner').map(q => (q.x0 + q.x1) / 2);
  const outer = xp.filter(x => Math.abs(x) > 24).map(Math.abs);
  // with no door posts the brackets clamp the corner posts, on their inside faces
  return { jx: outer.length ? Math.max(...outer) : b.postX - 8, centre: xp.some(x => Math.abs(x) < 12), corner: !outer.length };
}

// How far the end carts (and their outrigger trestles) sit forward, toward the queen end, until
// the corner posts are on: far enough that they still catch the tie's front edge by 4".
export function endCartShift(b) {
  return Math.max(0, (b.tieU1 - 4) - ((b.tieU0 + b.tieU1) / 2 - CART.len / 2));
}

// Places the bent rests on: [{ id, label, kind, x0, x1, u0, u1, rating }]; `shift` moves the end
// carts and their saddles toward the queen end.
export function supportRegions(b, p, shift = 0) {
  const tu = (b.tieU0 + b.tieU1) / 2, R = [], h = CART.len / 2;
  // the end carts go under the queens, so the outrigger saddles carry them; 72" out with no queens
  const qx = b.queens.length ? Math.max(...b.queens.map(q => Math.abs((q.x0 + q.x1) / 2))) : CART.end.x;
  const ex = Math.max(qx, CART.centre.w / 2 + CART.end.w / 2 + 6);
  R.push({ id: 'cC', label: 'centre cart', kind: 'cart', x0: -CART.centre.w / 2, x1: CART.centre.w / 2, u0: tu - h, u1: tu + h, rating: null });
  for (const [id, sx] of [['cL', -1], ['cR', 1]]) {
    const x = sx * ex;
    R.push({ id, label: `${sx < 0 ? 'left' : 'right'} end cart`, kind: 'cart', x0: x - CART.end.w / 2, x1: x + CART.end.w / 2,
             u0: tu - h + shift, u1: tu + h + shift, rating: CART.end.rating, end: true });
    for (const d of CART.saddles) R.push({ id: `${id}s${d}`, cart: id, label: 'outrigger saddle', kind: 'saddle',
                                           x0: x - 6, x1: x + 6, u0: b.tieU1 + d - 4 + shift, u1: b.tieU1 + d + 4 + shift, end: true });
  }
  const axle = p.mp && p.mp.piv.vP;
  if (axle) {
    const L = jambLayout(b), uP = p.mp.piv.uP;
    for (const x of [-L.jx, L.jx, ...(L.centre ? [0] : [])])
      R.push({ id: `br${Math.round(x)}`, label: 'axle bracket', kind: 'bracket', x0: x - 7, x1: x + 7, u0: uP - 8, u1: uP + 8 });
  } else {
    for (const sx of [-1, 1]) R.push({ id: `ft${sx}`, label: 'foot rig', kind: 'foot', x0: sx * b.postX - 7, x1: sx * b.postX + 7, u0: -2, u1: 14 });
  }
  return R;
}


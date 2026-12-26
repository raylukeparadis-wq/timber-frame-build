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

// Where the end carts stand: { du, cx, ang } - rolled du along u from their place under the tie,
// cx out from the centre line, turned ang degrees (left cart turns the other way). They turn on
// their swivel-lock wheels.
export function endCartX(b) {
  const qx = b.queens.length ? Math.max(...b.queens.map(q => Math.abs((q.x0 + q.x1) / 2))) : CART.end.x;
  return Math.max(qx, CART.centre.w / 2 + CART.end.w / 2 + 6);
}
const tieMid = b => (b.tieU0 + b.tieU1) / 2;
export const homePose = b => ({ du: 0, cx: endCartX(b), ang: 0 });
// forward, toward the queen end, still catching the tie's front edge by 4"
export const forwardPose = b => ({ du: Math.max(0, (b.tieU1 - 4) - (tieMid(b) - CART.len / 2)), cx: endCartX(b), ang: 0 });
// rolled back under a line of low pieces (girts, door post ties, headers) at u
export const linePose = (b, u) => ({ du: u - tieMid(b), cx: endCartX(b), ang: 0 });
// turned 45 degrees under the corner where each outer door post meets its header
export function cornerPose(b) {
  const L = jambLayout(b), hs = b.members.filter(m => m.kind === 'header');
  if (L.corner || !hs.length) return null;
  const hu = hs.reduce((a, m) => a + (m.u0 + m.u1) / 2, 0) / hs.length;
  return { du: hu - tieMid(b), cx: L.jx, ang: 45 };
}

// Timber blocks, cut to height, one under each outer door post near its foot: they hold the door
// posts once the end carts straighten and roll home under the tie. Not needed where axle brackets
// already hold the door posts, nor on a bent without outer door posts.
export function doorBlocks(b, p) {
  if ((p.mp && p.mp.piv.vP) || jambLayout(b).corner) return [];
  return b.members.filter(m => m.kind === 'post' && m.role !== 'corner' && Math.abs((m.x0 + m.x1) / 2) > 24).map(m => {
    const x = (m.x0 + m.x1) / 2, u = Math.max(m.u0, 0) + 18;
    return { id: `bk${Math.round(x)}`, label: 'timber block', kind: 'block', post: m.id, side: x < 0 ? 'left' : 'right',
             x0: x - 5, x1: x + 5, u0: u - 6, u1: u + 6, rating: null };
  });
}

// A timber block, cut to height, under the king post's head while the bent is framed flat: the
// king post stands on the collar by one tenon, so its far end needs something under it.
export function kingBlock(b) {
  const k = b.kingpost;
  if (!k) return [];
  const u = k.u1 - 10;
  return [{ id: 'kpB', label: 'king post block', kind: 'block', post: k.id, x0: -6, x1: 6, u0: u - 5, u1: u + 5, rating: null }];
}

// Places the bent rests on: [{ id, label, kind, x0, x1, u0, u1, rating, rot }]; the end carts and
// their saddles stand where `pose` puts them (a turned cart carries `rot`: centre, half sizes, angle).
// The side sills: lying flat, each corner (outer) post lies along the side wall's sill, which
// carries it the whole length; so a corner post always has its sill under it.
export function sillRegions(b) {
  return b.members.filter(m => m.kind === 'post' && m.role === 'corner').map(m => ({
    id: `sill${m.x0 < 0 ? 'L' : 'R'}`, label: `${m.x0 < 0 ? 'left' : 'right'} side sill`, kind: 'sill',
    x0: m.x0, x1: m.x1, u0: Math.max(m.u0, 0), u1: m.u1, rating: null }));
}

export function supportRegions(b, p, pose = homePose(b)) {
  const tu = tieMid(b), R = [], h = CART.len / 2;
  R.push({ id: 'cC', label: 'centre cart', kind: 'cart', x0: -CART.centre.w / 2, x1: CART.centre.w / 2, u0: tu - h, u1: tu + h, rating: null });
  for (const [id, sx] of [['cL', -1], ['cR', 1]]) {
    const cx = sx * pose.cx, cu = tu + pose.du, a = sx * pose.ang * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a);
    const place = (hw, hl, off) => {                    // a hw x hl patch, off along the cart's length from its centre
      const px = cx - sn * off, pu = cu + c * off, ex = Math.abs(c) * hw + Math.abs(sn) * hl, eu = Math.abs(sn) * hw + Math.abs(c) * hl;
      return { x0: px - ex, x1: px + ex, u0: pu - eu, u1: pu + eu, rot: a ? { cx: px, cu: pu, hw, hl, a } : null };
    };
    R.push({ id, label: `${sx < 0 ? 'left' : 'right'} end cart`, kind: 'cart', rating: CART.end.rating, end: true, ...place(CART.end.w / 2, h, 0) });
    for (const d of CART.saddles) R.push({ id: `${id}s${d}`, cart: id, label: 'outrigger saddle', kind: 'saddle', end: true,
                                           ...place(6, 4, b.tieU1 + d - tu) });
  }
  const axle = p.mp && p.mp.piv.vP;
  if (axle) {
    const L = jambLayout(b), uP = p.mp.piv.uP;
    for (const x of [-L.jx, L.jx, ...(L.centre ? [0] : [])])
      R.push({ id: `br${Math.round(x)}`, label: 'axle bracket', kind: 'bracket', x0: x - 7, x1: x + 7, u0: uP - 8, u1: uP + 8 });
  } else {
    for (const sx of [-1, 1]) R.push({ id: `ft${sx}`, label: 'foot rig', kind: 'foot', x0: sx * b.postX - 7, x1: sx * b.postX + 7, u0: -2, u1: 14 });
  }
  if (pose.blk) R.push(...doorBlocks(b, p));
  R.push(...kingBlock(b));
  R.push(...sillRegions(b));
  return R;
}

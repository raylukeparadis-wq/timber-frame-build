// Joints of a bent, found from the design itself: wherever a member's end runs into another
// member (a tie into a post, a header into a door post, a collar into a queen, a girt into an
// interior post, a queen's foot into the tie, a brace's ends) there is a tenon on the one and a
// mortise in the other. Tenons are 1-1/2" thick on the member's centre plane. No three.js here,
// so the planner and the tests can use it.
import { PIN_U } from './model.js?v=20261222c';

const boxOf = m => ({ x0: m.x0, x1: m.x1, u0: m.u0 - (m.tenonDown || 0), u1: m.u1 + (m.tenonUp || 0), v0: m.v0, v1: m.v1 });
const reach = B => (B.x1 - B.x0 > B.u1 - B.u0 ? { ...B, x0: B.x0 - 0.6, x1: B.x1 + 0.6 } : { ...B, u0: B.u0 - 0.6, u1: B.u1 + 0.6 });
const inside = (lo, hi, a, b) => a >= lo - 0.01 && a <= hi + 0.01 && (b === undefined || (b >= lo - 0.01 && b <= hi + 0.01));

// Joints of one bent: [{ owner, recv, tenon: [a, b], mortise: [a, b] }] boxes in bent coords
// (x, u - PIN_U, v), or brace ends { owner, recv, end: 'a' | 'b' }.
export function findJoints(bent) {
  const boxes = bent.members.filter(m => !m.brace), out = [];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    // each box reaches 0.6" past its ends, so a piece cut to the face of another (no tenon drawn)
    // still counts as joined; its tenon is then taken as 3" into the other piece
    const P = boxes[i], Q = boxes[j], lng = M => M.x1 - M.x0 > M.u1 - M.u0;
    if (P.kind === Q.kind && lng(P) === lng(Q) && P.kind !== 'post') continue;   // two halves butting: a splice, not a tenon
    const A = reach(boxOf(P)), B = reach(boxOf(Q));
    const O = { x0: Math.max(A.x0, B.x0), x1: Math.min(A.x1, B.x1), u0: Math.max(A.u0, B.u0), u1: Math.min(A.u1, B.u1),
                v0: Math.max(A.v0, B.v0), v1: Math.min(A.v1, B.v1) };
    if (O.x1 - O.x0 < 0.5 || O.u1 - O.u0 < 0.5 || O.v1 - O.v0 < 0.5) continue;
    // a member "ends" in the overlap when one of its ends, along its length, lies inside it
    const ends = M => (M.x1 - M.x0 > M.u1 - M.u0)
      ? inside(O.x0, O.x1, M.x0) || inside(O.x0, O.x1, M.x1)
      : inside(O.u0, O.u1, M.u0) || inside(O.u0, O.u1, M.u1);
    let owner = null, recv = null;
    if (ends(A) && !ends(B)) { owner = boxes[i]; recv = boxes[j]; }
    else if (ends(B) && !ends(A)) { owner = boxes[j]; recv = boxes[i]; }
    else if (ends(A)) {                       // both end there (a queen foot on a tie): the shorter one owns it
      const len = M => Math.max(M.x1 - M.x0, M.u1 - M.u0);
      [owner, recv] = len(A) <= len(B) ? [boxes[i], boxes[j]] : [boxes[j], boxes[i]];
      // ...except a post standing under the tie (a door post under the tie splice): its tenon goes
      // up into the tie, however long the tie half is
      const post = [P, Q].find(M => M.kind === 'post'), tie = [P, Q].find(M => M.kind === 'tie');
      if (post && tie && Math.abs(post.u1 - tie.u0) <= 1.5) { owner = post; recv = tie; }
    }
    if (!owner) continue;
    const vc = (owner.v0 + owner.v1) / 2, long = owner.x1 - owner.x0 > owner.u1 - owner.u0;
    const t0 = Math.max(O.v0, vc - 0.75), t1 = Math.min(O.v1, vc + 0.75);
    const inset = long ? [0, 0.75] : [0.75, 0];              // narrow the tenon across its width
    const ob = boxOf(owner), rb = boxOf(recv), ax = long ? ['x0', 'x1'] : ['u0', 'u1'];
    if (Math.min(ob[ax[1]], rb[ax[1]]) - Math.max(ob[ax[0]], rb[ax[0]]) < 1) {   // cut to the face: 3" tenon into it
      const hi = (rb[ax[0]] + rb[ax[1]]) / 2 > (ob[ax[0]] + ob[ax[1]]) / 2;
      if (hi) { O[ax[0]] = ob[ax[1]]; O[ax[1]] = Math.min(ob[ax[1]] + 3, rb[ax[1]]); }
      else { O[ax[1]] = ob[ax[0]]; O[ax[0]] = Math.max(ob[ax[0]] - 3, rb[ax[0]]); }
    }
    const a = [O.x0 + inset[0], O.u0 + inset[1] - PIN_U, t0], b = [O.x1 - inset[0], O.u1 - inset[1] - PIN_U, t1];
    out.push({ owner, recv, tenon: [a, b], mortise: [a.map((q, k) => q - (k === 2 ? 0.15 : 0.1)), b.map((q, k) => q + (k === 2 ? 0.15 : 0.1))] });
  }
  for (const m of bent.members.filter(q => q.brace)) for (const end of ['a', 'b']) {
    const p = m[end], recv = boxes.find(q => { const B = boxOf(q); return inside(B.x0, B.x1, p[0]) && inside(B.u0, B.u1, p[1]); });
    if (recv) out.push({ owner: m, recv, end });
  }
  return out;
}


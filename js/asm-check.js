// Checks for the bent assembly planner (assemble.html): names for every piece, which way a piece
// (or several together) has to slide to close its joints with what is already in place, and
// what holds each placed piece up. No three.js here.
// The joint rules are the viewer's (assembly.js):
//   box joint, moving the tenon's piece: along its length, the way the tenon points
//   box joint, moving the mortised piece: the other way
//   brace, moving the brace: along its own line, or square to the mortised piece's face
//   brace, moving the piece its end goes into: square to that piece's face, toward the brace
import { checkSupport } from './assembly.js?v=20261222c';
import { sillRegions } from './supports.js?v=20261222c';
import { PIN_U } from './model.js?v=20261222c';

// A bent's fingerprint: its pieces, by id, kind and place. An order saved for a bent is only used
// while the bent still has these same pieces (a design change renumbers them).
export function bentSig(b) {
  const r = v => Math.round(v || 0);
  const s = b.members.map(m => `${m.id}:${m.kind}:${m.brace ? m.a.map(r) + '/' + m.b.map(r) : [m.x0, m.x1, m.u0, m.u1].map(r)}`).sort().join('|');
  let h = 5381; for (let k = 0; k < s.length; k++) h = (h * 33 + s.charCodeAt(k)) >>> 0;
  return h.toString(36);
}

// ---- names -------------------------------------------------------------------------------
const midX = m => (m.brace ? (m.a[0] + m.b[0]) / 2 : (m.x0 + m.x1) / 2);
const sideOf = m => (midX(m) < 0 ? 'left' : 'right');

// a door post tie: a girt whose ends go into a corner post and a door post
export function isDoorTie(m, joints) {
  if (m.kind !== 'girt') return false;
  const into = joints.filter(j => j.owner === m && j.recv.kind === 'post').map(j => j.recv);
  return into.some(p => p.role === 'corner') && into.some(p => p.role !== 'corner');
}

export function nameAll(b, joints) {
  const headers = b.members.some(m => m.kind === 'header');
  const ties = b.members.filter(m => m.kind === 'tie').length;
  const name = m => {
    const s = sideOf(m);
    if (m.brace) return m.group === 'qbraces' ? `${s} queen brace` : `${s} post brace`;
    switch (m.kind) {
      case 'post':
        if (m.role === 'corner') return `${s} corner post`;
        if (Math.abs(midX(m)) < 12) return headers ? 'centre door post' : 'centre post';
        return headers ? `${s} outer door post` : `${s} interior post`;
      case 'tie': return ties > 1 ? `${s} tie half` : 'tie';
      case 'header': return `${s} door header`;
      case 'girt': {
        if (!isDoorTie(m, joints)) return `${s} girt`;
        // two door post ties on a side: the higher one is the upper tie
        const lower = b.members.some(q => q !== m && q.kind === 'girt' && sideOf(q) === s && q.u0 < m.u0 && isDoorTie(q, joints));
        return lower ? `${s} upper door post tie` : `${s} door post tie`;
      }
      case 'queen': return `${s} queen`;
      case 'collar': return 'collar';
      case 'kingpost': return 'king post';
      default: return `${s} ${m.kind}`;
    }
  };
  const out = {}, seen = {};
  for (const m of b.members) {
    const n = name(m);
    seen[n] = (seen[n] || 0) + 1;
    out[m.id] = seen[n] > 1 ? `${n} ${seen[n]}` : n;
  }
  return out;
}

// ---- joints, corrected ---------------------------------------------------------------------
// The viewer's joint finder gives a joint to the shorter of two pieces that both end in it. Where a
// tall door post stands under the tie splice, the tie half comes out shorter and gets the tenon,
// sideways into the post. A post whose top meets the underside of the tie has its tenon going up
// into the tie, so those are turned round here.
export function fixJoints(raw) {
  return raw.map(j => {
    if (j.end || j.owner.kind !== 'tie' || j.recv.kind !== 'post') return j;
    const post = j.recv, tie = j.owner;
    if (Math.abs(post.u1 - tie.u0) > 1.5) return j;
    const up = post.tenonUp || 3;
    const x0 = Math.max(post.x0, tie.x0) + 0.75, x1 = Math.min(post.x1, tie.x1) - 0.75, vc = (post.v0 + post.v1) / 2;
    const a = [x0, post.u1 - PIN_U, vc - 0.75], b = [x1, post.u1 + up - PIN_U, vc + 0.75];
    return { owner: post, recv: tie, tenon: [a, b], mortise: [a.map((q, k) => q - (k === 2 ? 0.15 : 0.1)), b.map((q, k) => q + (k === 2 ? 0.15 : 0.1))] };
  });
}

// ---- which way a piece slides ---------------------------------------------------------------
function jointDir(j) {
  const o = j.owner, long = o.x1 - o.x0 > o.u1 - o.u0 ? 0 : 1;
  const oc = long ? (o.u0 + o.u1) / 2 : (o.x0 + o.x1) / 2;
  const tc = long ? (j.tenon[0][1] + j.tenon[1][1]) / 2 + PIN_U : (j.tenon[0][0] + j.tenon[1][0]) / 2;
  const len = long ? j.tenon[1][1] - j.tenon[0][1] : j.tenon[1][0] - j.tenon[0][0];
  return { axis: long, dir: Math.sign(tc - oc) || 1, len };
}

function travel(j, moverIsOwner) {
  if (j.end) {
    const B = j.owner, E = B[j.end], O = B[j.end === 'a' ? 'b' : 'a'];
    const r = j.recv, k = r.x1 - r.x0 > r.u1 - r.u0 ? 1 : 0;
    const face = [0, 0]; face[k] = Math.sign(E[k] - O[k]) || 1;
    if (moverIsOwner) {
      const dx = E[0] - O[0], du = E[1] - O[1], L = Math.hypot(dx, du) || 1;
      return { vs: [[dx / L, du / L], face], d: 7 };
    }
    return { vs: [[-face[0], -face[1]]], d: 7 };
  }
  const d = jointDir(j), v = [0, 0];
  v[d.axis] = moverIsOwner ? d.dir : -d.dir;
  return { vs: [v], d: d.len + 4 };
}

export function dirWord(v) {
  if (Math.abs(v[0]) > 0.9) return v[0] > 0 ? 'sideways to the right →' : 'sideways to the left ←';
  if (Math.abs(v[1]) > 0.9) return v[1] > 0 ? 'along the posts toward the tie ↑' : 'along the posts toward the feet ↓';
  return 'along the brace line ↗';
}

// Moving `ids` together against the placed pieces: { ok, free, vec, dist, rows } where each row
// is one joint closed: { mover, fixed, ownerMoves, opts: [unit vectors] }. ok with no rows means
// nothing it joins is placed yet (it is just set in place).
export function moveCheck(ids, placed, joints) {
  const rows = [], same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-3;
  let cand = null, dist = 0;
  for (const j of joints) {
    const mo = ids.has(j.owner.id), mr = ids.has(j.recv.id);
    if (mo === mr) continue;
    if (!(mo ? placed.has(j.recv.id) : placed.has(j.owner.id))) continue;
    const t = travel(j, mo);
    rows.push({ j, mover: mo ? j.owner : j.recv, fixed: mo ? j.recv : j.owner, ownerMoves: mo, opts: t.vs });
    cand = cand ? cand.filter(c => t.vs.some(v => same(c, v))) : t.vs;
    dist = Math.max(dist, t.d);
  }
  if (!rows.length) return { ok: true, free: true, vec: null, dist: 0, rows };
  if (!cand.length) return { ok: false, rows };
  return { ok: true, vec: cand[0], dist: Math.round(Math.max(dist, 8)), rows };
}

// pieces that still go in by themselves after this, or can't any more
export function deadEnds(b, placed, joints) {
  return b.members.filter(m => !placed.has(m.id) && !moveCheck(new Set([m.id]), placed, joints).ok).map(m => m.id);
}

// ---- support ---------------------------------------------------------------------------------
// supports: [{ id, type, x, u, ang }] -> regions the viewer's support check reads
export const TYPES = {
  centre: { w: 36, l: 40, rating: null, label: 'centre cart', kind: 'cart' },
  end: { w: 24, l: 40, rating: 4000, label: 'end cart', kind: 'cart' },
  block: { w: 10, l: 12, rating: null, label: 'timber block', kind: 'block' },
  foot: { w: 14, l: 16, rating: null, label: 'foot rig', kind: 'foot' },
};
export const SADDLES = [35, 70];           // outrigger saddles on an end cart's arm, past the tie

export function patch(cx, cu, hw, hl, angDeg) {
  const a = angDeg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const ex = Math.abs(c) * hw + Math.abs(s) * hl, eu = Math.abs(s) * hw + Math.abs(c) * hl;
  return { x0: cx - ex, x1: cx + ex, u0: cu - eu, u1: cu + eu, rot: a ? { cx, cu, hw, hl, a } : null };
}

// where a saddle sits: along the cart's length from its centre (off measured at the cart's start spot)
export function saddleAt(sp, off) {
  const a = sp.ang * Math.PI / 180;
  return [sp.x - Math.sin(a) * off, sp.u + Math.cos(a) * off];
}

export function regionsOf(b, supports) {
  const tu = (b.tieU0 + b.tieU1) / 2, R = [...sillRegions(b)];        // the corner posts lie on the side sills
  for (const sp of supports) {
    if (sp.parked) continue;                                          // waiting in the tray: holds nothing
    const T = TYPES[sp.type];
    R.push({ id: sp.id, label: sp.label || T.label, kind: T.kind, rating: T.rating, ...patch(sp.x, sp.u, T.w / 2, T.l / 2, sp.ang) });
    if (sp.type === 'end' && sp.arm !== false && b.hasQueens)
      for (const d of SADDLES) {
        const [px, pu] = saddleAt(sp, b.tieU1 + d - tu);
        R.push({ id: `${sp.id}s${d}`, cart: sp.id, label: 'outrigger saddle', kind: 'saddle', ...patch(px, pu, 6, 4, sp.ang) });
      }
  }
  return R;
}

// the viewer's check, with door post ties held by their tenons like braces
export function supportCheck(b, placed, joints, regions, front) {
  const sup = checkSupport(b, placed, joints, regions, front);
  for (const m of b.members) {
    if (!placed.has(m.id) || sup.st.get(m.id) !== 'none') continue;
    if (m.brace) { sup.st.set(m.id, 'span'); continue; }                   // a brace never needs support
    if (!isDoorTie(m, joints)) continue;
    if (joints.some(j => (j.owner === m && placed.has(j.recv.id)) || (j.recv === m && placed.has(j.owner.id)))) sup.st.set(m.id, 'span');
  }
  return sup;
}

// the default: the three carts in their home spots under the tie
export function defaultSupports(b) {
  const tu = (b.tieU0 + b.tieU1) / 2;
  const qx = b.queens.length ? Math.max(...b.queens.map(q => Math.abs((q.x0 + q.x1) / 2))) : 72;
  const ex = Math.max(qx, 36 / 2 + 24 / 2 + 6);
  return [{ id: 'cC', type: 'centre', x: 0, u: tu, ang: 0, label: 'centre cart' },
          { id: 'cL', type: 'end', x: -ex, u: tu, ang: 0, label: 'left end cart' },
          { id: 'cR', type: 'end', x: ex, u: tu, ang: 0, label: 'right end cart' },
          ...(b.kingpost ? [{ id: 'kpB', type: 'block', x: 0, u: b.kingpost.u1 - 10, ang: 0, label: 'king post block' }] : [])];
}

// what changed between two support layouts, in words
export function supportChanges(a, b) {
  const byA = Object.fromEntries(a.map(s => [s.id, s])), out = [];
  for (const s of b) {
    const o = byA[s.id];
    if (!o) { out.push(`${s.label} added`); continue; }
    const d = Math.round(Math.hypot(s.x - o.x, s.u - o.u)), t = Math.round(s.ang - o.ang);
    if (d || t) out.push(`${s.label}${d ? ` moved ${d}"` : ''}${t ? `${d ? ',' : ''} turned ${t > 0 ? '+' : ''}${t}°` : ''}`);
  }
  const ids = new Set(b.map(s => s.id));
  for (const s of a) if (!ids.has(s.id)) out.push(`${s.label} taken away`);
  return out;
}

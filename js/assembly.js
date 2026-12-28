// Framing a bent flat: the order the pieces go together, which way each one slides home onto
// its tenons, and, after each step, what every piece rests on and what each cart carries.
// Order: the tie first, then whatever can slide onto tenons already in place from one side only
// (never a piece that would leave a later piece needing to go in from two sides at once).
// A piece with no such joint is set in from above. Braces swing in from their open side.
// Support: a piece is held if it rests on a cart, an outrigger saddle, a foot rig or an axle
// bracket, or if it spans between two held pieces by its joints (a girt, header, collar or
// brace). Posts and queens must rest on something. The one allowed exception: the front bent's
// corner posts, put on by two people while the door posts are held (up to CART.twoPerson lb).
import { findJoints } from './joints.js?v=20261228a';
import { CART } from './supports.js?v=20261228a';
import { PIN_U } from './model.js?v=20261228a';

const PREF = ['tie', 'xposts', 'headers', 'girts', 'posts', 'braces', 'queens', 'collar', 'qbraces', 'kingpost'];
const SPANS = new Set(['tie', 'girt', 'header', 'collar', 'brace', 'qbrace']);
// the tie's pieces: with splice plates only where the design has them (P16, setTieSteel from app.js)
export function setTieSteel(on) { LABEL.tie = on ? 'tie halves and splice plates' : 'tie halves'; TIE_STEEL = on; }
let TIE_STEEL = true;
const LABEL = { tie: 'tie halves and splice plates', xposts: 'interior and door posts', headers: 'door headers',
                girts: 'girts and door post ties', posts: 'corner posts', braces: 'post braces',
                queens: 'queens with the collar and queen braces', collar: 'collar', qbraces: 'queen braces', kingpost: 'king post onto the collar' };

// joint axis and the way the tenon points, for box joints: { owner, recv, axis: 0 x | 1 u, dir, len }
function jointDir(j) {
  const o = j.owner, long = o.x1 - o.x0 > o.u1 - o.u0 ? 0 : 1;
  const oc = long ? (o.u0 + o.u1) / 2 : (o.x0 + o.x1) / 2;
  const tc = long ? (j.tenon[0][1] + j.tenon[1][1]) / 2 + PIN_U : (j.tenon[0][0] + j.tenon[1][0]) / 2;   // tenon u is stored as u - PIN_U
  const len = long ? j.tenon[1][1] - j.tenon[0][1] : j.tenon[1][0] - j.tenon[0][0];
  return { axis: long, dir: Math.sign(tc - oc) || 1, len };
}

// Ways a piece can travel to close one joint with a piece already in place: unit vectors in the
// bent's plane (x, u), and how far it starts off.
//   box joint, moving the tenon's piece: along its length, the way the tenon points
//   box joint, moving the mortised piece: the other way
//   brace, moving the brace: along its own line, or square to the mortised piece's face
//   brace, moving the piece its end goes into: square to that piece's face, toward the brace
//   (a post drawn in sideways closes its tie joint and its brace joint together)
function travel(j, moverIsOwner) {
  if (j.end) {
    const B = j.owner, E = B[j.end], O = B[j.end === 'a' ? 'b' : 'a'];
    const r = j.recv, k = r.x1 - r.x0 > r.u1 - r.u0 ? 1 : 0;               // the axis square to the mortised face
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

// How a group of pieces slides in against the pieces already placed: [dx, du, dv] start offset,
// or null when no one direction closes all its joints. A group with no joint to placed pieces is
// set in from above.
function approach(ids, placed, joints) {
  let cand = null, dist = 0;
  const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-3;
  for (const j of joints) {
    const mo = ids.has(j.owner.id), mr = ids.has(j.recv.id);
    if (mo === mr) continue;
    if (!(mo ? placed.has(j.recv.id) : placed.has(j.owner.id))) continue;
    const t = travel(j, mo);
    cand = cand ? cand.filter(c => t.vs.some(v => same(c, v))) : t.vs;
    if (!cand.length) return null;
    dist = Math.max(dist, t.d);
  }
  if (!cand) return [0, 0, 36];
  const v = cand[0], D = Math.max(dist, 8);
  return [-v[0] * D, -v[1] * D, 0];
}

// Steps for one bent: [{ group, ids, moves: { id: [dx, du, dv] }, label }]. The order is the one,
// of all orders, that leaves the fewest pieces dropped in from above (a piece whose joints pull
// it two ways) and the fewest pieces hanging with nothing under them, step by step; ties go to
// the usual framing order. The queens, collar and queen braces go in as one framed unit. A post
// brace goes into one piece along its own line, and the next piece is drawn onto its other end.
export function planAssembly(bent, keep, regionsFor, front, cartsHome) {
  const joints = findJoints(bent), all = bent.members.filter(keep);
  const rank = m => { const k = PREF.indexOf(m.group); return k < 0 ? 99 : k; };
  const unit = all.filter(m => m.group === 'queens' || m.group === 'collar' || m.group === 'qbraces');
  const items = [];
  for (const m of [...all].sort((a, c) => rank(a) - rank(c))) {
    if (unit.includes(m)) { if (!items.some(it => it.unit)) items.push({ unit: true, ms: unit, group: 'queens' }); }
    else items.push({ ms: [m], group: m.group });
  }
  const n = items.length, memo = new Map();
  const idsOf = mask => { const set = new Set(); items.forEach((it, k) => { if (mask & (1 << k)) it.ms.forEach(m => set.add(m.id)); }); return set; };
  const costOf = (mask, bits) => {
    const placed = idsOf(mask), ids = idsOf(bits), mv = approach(ids, placed, joints);
    // a piece whose joints pull it two ways can't go in at all; a loose piece set down on its own is
    // a small cost; each piece left with nothing under it costs a little for every step it waits
    let c = !mv ? 60 : (mv[2] && placed.size ? 2 : 0);
    // the queens go on the outrigger saddles only once the end carts are home under the tie
    if (cartsHome && items.some((it, k) => it.unit && (bits & (1 << k))) && !cartsHome(placed)) c += 30;
    const after = new Set([...placed, ...ids]);
    if (regionsFor) for (const v of checkSupport(bent, after, joints, regionsFor(after), front).st.values()) if (v === 'none') c += 1;
    return { c, mv };
  };
  // braces that go into each piece, so a piece can carry them in with it
  const braceOf = items.map(it => items.map((jt, q) => (jt.group === 'braces' && joints.some(j => j.end && j.owner.id === jt.ms[0].id &&
    it.ms.some(m => m.id === j.recv.id)) ? q : -1)).filter(q => q >= 0));
  // pieces a girt or header joins: framing two posts and the girt between them as one sub-frame
  const idx = new Map(); items.forEach((it, q) => it.ms.forEach(m => idx.set(m.id, q)));
  const spanPairs = items.map((it, q) => {
    if (!['girts', 'headers'].includes(it.group)) return null;
    const ends = [...new Set(joints.filter(j => !j.end && (j.owner.id === it.ms[0].id || j.recv.id === it.ms[0].id))
      .map(j => idx.get(j.owner.id === it.ms[0].id ? j.recv.id : j.owner.id)))];
    return ends.length === 2 ? ends : null;
  });
  const withBraces = (mask, k) => { let bits = 1 << k; for (const q of braceOf[k]) if (!(mask & (1 << q))) bits |= 1 << q; return bits; };
  const moves = (mask, k) => {
    const out = [1 << k];
    if (items[k].group === 'braces') return out;
    const wb = withBraces(mask, k);
    if (wb !== (1 << k)) out.push(wb);
    spanPairs.forEach((pr, q) => {                       // k, a girt or header, and the piece at its other end
      if (!pr || !pr.includes(k) || (mask & (1 << q))) return;
      const r = pr[0] === k ? pr[1] : pr[0];
      if (r === undefined || (mask & (1 << r)) || items[r].group === 'braces') return;
      out.push(withBraces(mask, k) | withBraces(mask, r) | (1 << q));
    });
    return out;
  };
  // A bent with a door frame: the door posts, headers and centre post are framed first as one
  // sub-assembly (assembly Q), the two tie halves are brought together and spliced, then assembly Q
  // is pushed into the tie. The rest is searched from there.
  const pre = doorFirst(bent, items, idsOf, joints);
  const start = pre ? pre.mask : 0;
  const best = mask => {                              // fewest-cost way to finish from here
    if (mask === (1 << n) - 1) return { c: 0, seq: [] };
    if (memo.has(mask)) return memo.get(mask);
    let b = null;
    for (let k = 0; k < n; k++) {
      if (mask & (1 << k)) continue;
      for (const bits of moves(mask, k)) {
        const here = costOf(mask, bits), rest = best(mask | bits), c = here.c + rest.c;
        if (!b || c < b.c - 1e-9) b = { c, seq: [{ k, bits, mv: here.mv }, ...rest.seq] };
      }
    }
    memo.set(mask, b);
    return b;
  };
  // exact search for a bent of up to 12 pieces; past that, keep the 150 best partial orders at each step
  const beam = () => {
    let level = [{ mask: start, c: 0, seq: [] }];
    while (level[0].mask !== (1 << n) - 1) {
      const next = new Map();
      for (const st of level) for (let k = 0; k < n; k++) {
        if (st.mask & (1 << k)) continue;
        for (const bits of moves(st.mask, k)) {
          const here = costOf(st.mask, bits), m2 = st.mask | bits, c = st.c + here.c, old = next.get(m2);
          if (!old || c < old.c) next.set(m2, { mask: m2, c, seq: [...st.seq, { k, bits }] });
        }
      }
      // look one move ahead: a remaining piece that can no longer go in by any move is a dead end
      const dead = mask => { let d = 0; for (let k = 0; k < n; k++) if (!(mask & (1 << k)) && !moves(mask, k).some(bits => approach(idsOf(bits), idsOf(mask), joints))) d++; return d; };
      for (const st of next.values()) st.h = st.c + 60 * dead(st.mask);
      level = [...next.values()].sort((x, y) => x.h - y.h || bitCount(y.mask) - bitCount(x.mask)).slice(0, 150);
    }
    return level[0].seq;
  };
  const seq = n <= 12 ? best(start).seq : beam();
  const out = pre ? pre.steps : [];
  let mask = start;
  for (const { k, bits } of seq) {
    const it = items[k], ids = idsOf(bits), raw = approach(ids, idsOf(mask), joints), mv = raw || [0, 0, 36];
    const carried = bits !== (1 << k), last = out[out.length - 1], grp = it.group, stuck = !raw;
    const mvs = Object.fromEntries([...ids].map(id => [id, mv]));
    if (last && last.group === grp && !carried && !last.carried && !stuck && !last.stuck && grp !== 'queens') { last.ids.push(...ids); Object.assign(last.moves, mvs); }
    else out.push({ group: grp, ids: [...ids], moves: mvs, carried, stuck });
    mask |= bits;
  }
  for (const st of out) {
    if (st.label) continue;
    const mv = Object.values(st.moves)[0], first = st === out[0];
    const diag = Math.abs(mv[0]) > 0.1 && Math.abs(mv[1]) > 0.1;
    const how = first ? 'laid on the carts' : st.stuck ? "CAN'T GO IN: its joints close from two directions"
      : mv[2] ? 'laid in place (no joint yet)' : diag ? 'slid along their own line into the mortises'
      : mv[0] ? 'slid in sideways onto the tenons' : 'slid along their length onto the tenons';
    const kinds = new Set(st.ids.map(id => (bent.members.find(m => m.id === id) || {}).group));
    const span = kinds.has('headers') ? 'header' : kinds.has('girts') ? 'girt' : null;
    const sub = span && kinds.size > 1 ? ` framed with the ${span} between them` : '';
    const what = (st.group === 'tie' && st.ids.length === 1 ? 'tie half' : LABEL[st.group] || st.group) + sub + (st.carried && !sub ? ' with their braces' : '');
    st.label = `${what}: ${how}`;
  }
  return { steps: out, joints };
}

// Assembly Q: [{ group, ids, moves, base, label }] for the door frame framed on the carts, held
// back from the tie by the length of its tenons, the tie halves brought together, and assembly Q
// pushed into the tie; or null when the bent has no door frame, or it can't go in that way.
function doorFirst(bent, items, idsOf, joints) {
  const of = g => items.map((it, k) => (it.group === g ? k : -1)).filter(k => k >= 0);
  const posts = of('xposts'), heads = of('headers'), ties = of('tie');
  if (posts.length < 2 || !heads.length || !ties.length) return null;
  const qk = [...posts, ...heads], bits = ks => ks.reduce((a, k) => a | (1 << k), 0);
  const Q = idsOf(bits(qk)), T = idsOf(bits(ties));
  const push = approach(Q, T, joints);                        // how assembly Q starts off from the tie
  if (!push || push[2] || !joints.some(j => Q.has(j.owner.id) && T.has(j.recv.id))) return null;
  const xc = k => { const m = items[k].ms[0]; return Math.abs((m.x0 + m.x1) / 2); };
  // centre post first, then each header, then each outer door post, one piece at a time (the two
  // sides slide in from opposite ways)
  const byX = ks => [...ks].sort((a, c) => (items[a].ms[0].x0 - items[c].ms[0].x0));
  const order = [...posts.filter(k => xc(k) < 12), ...byX(heads), ...byX(posts.filter(k => xc(k) >= 12))].map(k => [k]);
  const steps = [], base = Object.fromEntries([...Q].map(id => [id, push])), placed = new Set();
  order.forEach((ks, n) => {
    const ids = idsOf(bits(ks)), mv = placed.size ? approach(ids, placed, joints) : [0, 0, 36];
    if (!mv) return;
    const g = items[ks[0]].group, side = items[ks[0]].ms[0].x0 < 0 ? 'left' : 'right';
    const what = g === 'headers' ? `${side} door header` : xc(ks[0]) < 12 ? 'centre post' : `${side} outer door post`;
    const how = !placed.size ? 'laid on the carts' : mv[2] ? 'laid in place' : mv[0] ? 'slid in sideways onto the tenons' : 'slid along its length onto the tenons';
    steps.push({ group: items[ks[0]].group, ids: [...ids], moves: Object.fromEntries([...ids].map(id => [id, mv])), base,
                 label: `assembly Q, ${what}: ${how}, ${Math.round(Math.hypot(push[0], push[1]))}" back from the tie` });
    ids.forEach(id => placed.add(id));
  });
  if (placed.size !== Q.size) return null;
  const tie = [...T].map(id => bent.members.find(m => m.id === id));
  steps.push({ group: 'tie', ids: [...T], moves: Object.fromEntries(tie.map(m => [m.id, [Math.sign((m.x0 + m.x1) / 2) * 18, 0, 0]])),
               label: TIE_STEEL ? 'tie halves: brought together on the carts, splice plates bolted' : 'tie halves: brought together on the carts' });
  steps.push({ group: 'xposts', ids: [...Q], moves: base, qpush: true,
               label: 'assembly Q pushed into the tie: door post tenons into the tie mortises' });
  return { steps, mask: bits([...qk, ...ties]) };
}

// an outer door post: a door post (not the centre one) in a bent with door headers; two people put it in
const isOuterDoorPost = (m, bent) => m.kind === 'post' && m.role !== 'corner' && Math.abs((m.x0 + m.x1) / 2) > 24 &&
  bent.members.some(q => q.kind === 'header');

// a door post tie: a girt low between a corner post and the door post beside it, held by its tenons
const isDoorTie = (m, joints) => m.kind === 'girt' && joints.some(j => j.owner === m && j.recv.kind === 'post' && j.recv.role === 'corner') &&
  joints.some(j => j.owner === m && j.recv.kind === 'post' && j.recv.role !== 'corner');

const bitCount = x => { let c = 0; while (x) { c += x & 1; x >>>= 1; } return c; };
// does a piece's box overlap a support? (a turned cart is tested on its own axes too)
const rects = (a, b) => {
  if (!(a.x0 < b.x1 && b.x0 < a.x1 && a.u0 < b.u1 && b.u0 < a.u1)) return false;
  if (!b.rot) return true;
  const { cx, cu, hw, hl, a: ang } = b.rot, ax = [Math.cos(ang), Math.sin(ang)], au = [-Math.sin(ang), Math.cos(ang)];
  const corners = [[a.x0, a.u0], [a.x1, a.u0], [a.x0, a.u1], [a.x1, a.u1]];
  for (const [axis, half] of [[ax, hw], [au, hl]]) {
    const d = corners.map(([x, u]) => (x - cx) * axis[0] + (u - cu) * axis[1]);
    if (Math.max(...d) < -half || Math.min(...d) > half) return false;
  }
  return true;
};
const boxOf = m => m.brace ? { x0: Math.min(m.a[0], m.b[0]), x1: Math.max(m.a[0], m.b[0]), u0: Math.min(m.a[1], m.b[1]), u1: Math.max(m.a[1], m.b[1]) } : m;

// After a step: status of every placed piece ('rest' | 'span' | 'two' | 'none') and the load on
// each support (lb), with what two people hold.
export function checkSupport(bent, placedIds, joints, regions, front) {
  const byId = Object.fromEntries(bent.members.map(m => [m.id, m])), placed = [...placedIds].map(id => byId[id]);
  const st = new Map(), touch = {}, order = [];
  for (const m of placed) {
    const t = regions.filter(r => rects(boxOf(m), r));
    if (t.length) { st.set(m.id, 'rest'); touch[m.id] = t; }
  }
  const partners = m => joints.filter(j => (j.owner.id === m.id || j.recv.id === m.id))
    .map(j => (j.owner.id === m.id ? j.recv.id : j.owner.id)).filter(id => placedIds.has(id));
  let grew = true;
  while (grew) {
    grew = false;
    for (const m of placed) {
      if (st.has(m.id)) continue;
      const ok = partners(m).filter(id => st.has(id) && st.get(id) !== 'none');
      if (SPANS.has(m.kind) && new Set(ok).size >= 2) { st.set(m.id, 'span'); order.push(m); grew = true; }
      else if (front && m.kind === 'post' && m.role === 'corner' && m.w <= CART.twoPerson && ok.length) { st.set(m.id, 'two'); grew = true; }
      else if (isOuterDoorPost(m, bent)) { st.set(m.id, 'two'); grew = true; }   // put in by two people, nothing under it
    }
  }
  // a brace never needs anything under it (held in hand or by its tenons); a door post tie is held by its tenons
  for (const m of placed) if (!st.has(m.id) && (m.brace || (isDoorTie(m, joints) && partners(m).length))) { st.set(m.id, 'span'); order.push(m); }
  for (const m of placed) if (!st.has(m.id)) st.set(m.id, 'none');
  // loads: a spanning piece hands half its weight to each end; resting pieces pass theirs on
  const extra = {}, load = { people: 0 };
  for (const m of order.reverse()) {
    const w = m.w + (extra[m.id] || 0), ends = [...new Set(partners(m).filter(id => st.get(id) !== 'none'))].slice(0, 2);
    for (const id of ends) extra[id] = (extra[id] || 0) + w / ends.length;
  }
  for (const m of placed) {
    const w = m.w + (extra[m.id] || 0), s = st.get(m.id);
    if (s === 'rest') for (const r of touch[m.id]) { const k = r.cart || r.id; load[k] = (load[k] || 0) + w / touch[m.id].length; }
    if (s === 'two') load.people += w;
  }
  return { st, load };
}

export function loadText(sup, regions) {
  const lb = v => `${Math.round(v).toLocaleString()} lb`, parts = [];
  for (const r of regions.filter(q => q.kind === 'cart')) {
    const v = sup.load[r.id] || 0;
    parts.push(`${r.label} ${lb(v)}${r.rating ? ` (${Math.round(v / r.rating * 100)}%)` : ''}`);
  }
  const other = regions.filter(q => q.kind === 'foot' || q.kind === 'bracket').reduce((a, r) => a + (sup.load[r.id] || 0), 0);
  if (other) parts.push(`${regions.some(q => q.kind === 'bracket') ? 'axle brackets' : 'foot rigs'} ${lb(other)}`);
  const sl = regions.filter(q => q.kind === 'sill').reduce((a, r) => a + (sup.load[r.id] || 0), 0);
  if (sl) parts.push(`side sills ${lb(sl)}`);
  const bk = regions.filter(q => q.kind === 'block').reduce((a, r) => a + (sup.load[r.id] || 0), 0);
  if (bk) parts.push(`timber blocks ${lb(bk)}`);
  if (sup.load.people) parts.push(`2 people ${lb(sup.load.people)}`);
  return parts.join(' · ');
}

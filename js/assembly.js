// Framing a bent flat: the order the pieces go together, which way each one slides home onto
// its tenons, and, after each step, what every piece rests on and what each cart carries.
// Order: the tie first, then whatever can slide onto tenons already in place from one side only
// (never a piece that would leave a later piece needing to go in from two sides at once).
// A piece with no such joint is set in from above. Braces swing in from their open side.
// Support: a piece is held if it rests on a cart, an outrigger saddle, a foot rig or an axle
// bracket, or if it spans between two held pieces by its joints (a girt, header, collar or
// brace). Posts and queens must rest on something. The one allowed exception: the front bent's
// corner posts, put on by two people while the door posts are held (up to CART.twoPerson lb).
import { findJoints } from './joints.js';
import { CART } from './supports.js';
import { PIN_U } from './model.js';

const PREF = ['tie', 'xposts', 'headers', 'girts', 'posts', 'braces', 'queens', 'collar', 'qbraces'];
const SPANS = new Set(['tie', 'girt', 'header', 'collar', 'brace', 'qbrace']);
const LABEL = { tie: 'tie halves and splice plates', xposts: 'interior and door posts', headers: 'door headers',
                girts: 'girts and door post ties', posts: 'corner posts', braces: 'post braces',
                queens: 'queens with the collar', collar: 'collar', qbraces: 'queen braces' };

// joint axis and the way the tenon points, for box joints: { owner, recv, axis: 0 x | 1 u, dir, len }
function jointDir(j) {
  const o = j.owner, long = o.x1 - o.x0 > o.u1 - o.u0 ? 0 : 1;
  const oc = long ? (o.u0 + o.u1) / 2 : (o.x0 + o.x1) / 2;
  const tc = long ? (j.tenon[0][1] + j.tenon[1][1]) / 2 + PIN_U : (j.tenon[0][0] + j.tenon[1][0]) / 2;   // tenon u is stored as u - PIN_U
  const len = long ? j.tenon[1][1] - j.tenon[0][1] : j.tenon[1][0] - j.tenon[0][0];
  return { axis: long, dir: Math.sign(tc - oc) || 1, len };
}

// How a group of pieces slides in against the pieces already placed: [dx, du, dv] start offset,
// or null when its joints pull it two ways at once.
function approach(ids, placed, joints) {
  let axis = null, sign = 0, dist = 0, any = false;
  for (const j of joints) {
    if (j.end) continue;
    const mo = ids.has(j.owner.id), mr = ids.has(j.recv.id);
    if (mo === mr) continue;
    if (!(mo ? placed.has(j.recv.id) : placed.has(j.owner.id))) continue;
    const d = jointDir(j), sg = mo ? -d.dir : d.dir;
    if (axis !== null && (axis !== d.axis || sign !== sg)) return null;
    axis = d.axis; sign = sg; dist = Math.max(dist, d.len + 4); any = true;
  }
  if (!any) return [0, 0, 36];
  const v = [0, 0, 0];
  v[axis] = sign * Math.max(dist, 8);
  return v;
}

// Steps for one bent: [{ group, ids, moves: { id: [dx, du, dv] }, label }]. The order is the one,
// of all orders, that leaves the fewest pieces dropped in from above (a piece whose joints pull
// it two ways) and the fewest pieces hanging with nothing under them, step by step; ties go to
// the usual framing order. The queens and collar go in as one framed unit; braces swing in last.
export function planAssembly(bent, keep, regions, front) {
  const joints = findJoints(bent), all = bent.members.filter(keep);
  const rank = m => { const k = PREF.indexOf(m.group); return k < 0 ? 99 : k; };
  const unit = all.filter(m => m.group === 'queens' || m.group === 'collar');
  const items = [];
  for (const m of all.filter(q => !q.brace).sort((a, c) => rank(a) - rank(c))) {
    if (unit.includes(m)) { if (!items.some(it => it.unit)) items.push({ unit: true, ms: unit, group: 'queens' }); }
    else items.push({ ms: [m], group: m.group });
  }
  const n = items.length, memo = new Map();
  const idsOf = mask => { const set = new Set(); items.forEach((it, k) => { if (mask & (1 << k)) it.ms.forEach(m => set.add(m.id)); }); return set; };
  const costOf = (mask, k) => {
    const placed = idsOf(mask), ids = new Set(items[k].ms.map(m => m.id)), mv = approach(ids, placed, joints);
    let c = !mv ? 10 : (mv[2] && placed.size ? 1 : 0);
    const after = new Set([...placed, ...ids]);
    if (regions) for (const v of checkSupport(bent, after, joints, regions, front).st.values()) if (v === 'none') c += 3;
    return { c, mv };
  };
  const best = mask => {                              // fewest-cost way to finish from here
    if (mask === (1 << n) - 1) return { c: 0, seq: [] };
    if (memo.has(mask)) return memo.get(mask);
    let b = null;
    for (let k = 0; k < n; k++) {
      if (mask & (1 << k)) continue;
      const here = costOf(mask, k), rest = best(mask | (1 << k)), c = here.c + rest.c;
      if (!b || c < b.c - 1e-9) b = { c, seq: [{ k, mv: here.mv }, ...rest.seq] };
    }
    memo.set(mask, b);
    return b;
  };
  const seq = n <= 13 ? best(0).seq : items.map((it, k) => ({ k, mv: null }));
  const out = [];
  let mask = 0;
  for (const { k } of seq) {
    const it = items[k], ids = new Set(it.ms.map(m => m.id)), mv = approach(ids, idsOf(mask), joints) || [0, 0, 36];
    const last = out[out.length - 1], grp = it.group;
    const moves = Object.fromEntries(it.ms.map(m => [m.id, mv]));
    if (last && last.group === grp && grp !== 'queens') { last.ids.push(...ids); Object.assign(last.moves, moves); }
    else out.push({ group: grp, ids: [...ids], moves });
    mask |= 1 << k;
  }
  for (const grp of ['braces', 'qbraces']) {
    const bs = all.filter(m => m.brace && m.group === grp);
    if (bs.length) out.push({ group: grp, ids: bs.map(m => m.id), moves: Object.fromEntries(bs.map(m => [m.id, [0, 0, 30]])) });
  }
  for (const st of out) {
    const mv = Object.values(st.moves)[0], first = st === out[0];
    const how = first ? 'laid on the carts' : mv[2] ? 'set in from above' : mv[0] ? 'slid in sideways onto the tenons' : 'slid along their length onto the tenons';
    const what = st.group === 'tie' && st.ids.length === 1 ? 'tie half' : LABEL[st.group] || st.group;
    st.label = `${what}: ${st.group.includes('braces') ? 'swung in, both tenons together' : how}`;
  }
  return { steps: out, joints };
}

const rects = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.u0 < b.u1 && b.u0 < a.u1;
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
    }
  }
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
  if (sup.load.people) parts.push(`2 people ${lb(sup.load.people)}`);
  return parts.join(' · ');
}

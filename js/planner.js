// Plans the raise: one rig (quadrants or axle) raises every bent. Order: the front bent first, lying
// inward; then the back bent and the inner bents from the back forward, each lying toward the front
// bent (front, back, bent 3, bent 2 in a three-bay barn).
// Each bent goes up one of three ways (N10, N1):
//   full - framed whole on the slab with every piece and raised in one piece;
//   flat - its Q1 (everything but the queens, collar, their braces and the king post) framed flat and
//          raised; the rest goes on by post hinge (H) once it stands;
//   tilt - no room to lie flat in its bay: its Q1 is framed tilted at TILT against brackets on the
//          standing bent it lies toward, wound up from the tilt; the rest goes on by post hinge (H).
// The fit check runs per bent in raising order: the exact fit check from the rig pivot over the whole
// wind-up (N2), the post hinge fit (N8), the rig's floor gear and anchors (concrete only), loads against
// the gear's ratings, and room for the centre post's foot to swing.
import { massOf, UNIT_GROUPS } from './model.js?v=20261228a';
import { methodPlan, centreOpen, pivotOf } from './methods.js?v=20261228a';
import { TILT, TIGHT, standingProfile, brackets, sweepCheck, hingeFit } from './tiltgeom.js?v=20261228a';

export const RIG = { pinUp: 10.5, pinDown: 5.0, margin: 4, tight: TIGHT };
export const RIGS = ['quadrant', 'axle'];
// standard ratings (working loads, lb) the load check compares against
export const RATINGS = { winch: 2000, cable: { quadrant: 5200, axle: 4000 }, block: 10000, hold: 3000 };
export const RATING_TEXT = { winch: 'winch, 2,000 lb line pull', cable: { quadrant: '1/2" wire rope, 5,200 lb working load',
  axle: '7/16" wire rope, 4,000 lb working load' }, block: 'equalizer, blocks and slab eye plate, 5-ton (10,000 lb)', hold: 'holding-back line, 3,000 lb' };
// compact floor gear, inches from the pivot along the lie side: equalizer start, eye plate, winch. The
// equalizer travels R x 90 deg as the bent rises (57" quadrants, 69" axle rig) and stops short of the plate.
export const GEAR = { eq0: { quadrant: 30, axle: 18 }, plate: { quadrant: 111, axle: 111 }, winch: 12 };
// P1: where the winch 12" beyond the plate would be off the slab or within 6" of a standing bent, a 2-ton snatch
// block on the eye plate turns the line back: the winch is bolted to the slab between the plate and the rig,
// 18" off the centre line, its body 5" to 25" from the plate (the equalizer passes beside it).
export const SNATCH = { from: 5, to: 25, off: 18, half: 7 };
export const HOWTEXT = { full: 'full bent', fullk: 'full bent less its king post, then H', flat: 'Q1 flat, then H', tilt: `Q1 tilted ${TILT}°, then H` };

// "front bent", "bent 3" (not "bent 3 bent"); cap: first letter capital
export function bentName(b, cap = false) {
  const n = /^bent\b/i.test(b.name) ? b.name : `${b.name} bent`;
  return cap ? n[0].toUpperCase() + n.slice(1) : n;
}

export function standingOrder(n) { return n < 2 ? [0] : [0, ...Array.from({ length: n - 1 }, (_, k) => n - 1 - k)]; }

export function lineArm(p, a, b) {               // perpendicular distance from p to line a-b (2D)
  const dy = b[0] - a[0], dz = b[1] - a[1], n = Math.hypot(dy, dz) || 1e-9;
  return Math.abs((a[0] - p[0]) * dz / n - (a[1] - p[1]) * dy / n);
}
const top = m => (m.brace ? Math.max(m.a[1], m.b[1]) : m.u1 + (m.tenonUp || 0));
const lowU = m => (m.brace ? Math.min(m.a[1], m.b[1]) : m.u0 - (m.tenonDown || 0));

// the slab runs from the front bent's line to the back bent's line
export function slabSpan(model) { return [model.bents[0].y, model.bents.at(-1).y]; }
const ftIn = v => { const r = Math.round(v); return `${Math.floor(r / 12)}′ ${r % 12}″`; };
const inch = v => `${(Math.round(v * 4) / 4).toFixed(v % 1 ? 1 : 0)}″`;
const lb = v => `${Math.round(v).toLocaleString()} lb`;
const lvlOf = (bad, tight) => (bad ? 'bad' : tight ? 'tight' : 'ok');

// How bent i goes up with the bents in `standing` up, for the rig: full, flat or tilt.
function layOut(model, i, sd, standing, P, rig) {
  const B = model.bents, b = B[i];
  const yLine = b.y + sd * (b.vRange[0] + b.depth / 2), p0 = { s: sd, yf: yLine };
  const piv = pivotOf(model, b, p0, rig);
  const ahead = [...standing].filter(j => sd * (B[j].y - b.y) > 0).sort((a, c) => sd * (B[a].y - B[c].y));
  const nb = ahead.length ? ahead[0] : null;
  const clear = nb === null ? Infinity : Math.abs(B[nb].y - b.y) - b.depth / 2 - B[nb].depth / 2;
  const obs = [...standing].flatMap(j => standingProfile(model, P, j));
  const H = new Set(b.members.filter(m => UNIT_GROUPS.includes(m.group) || m.kind === 'kingpost').map(m => m.id));
  const all = b.members, q1 = all.filter(m => !H.has(m.id));
  const res = { s: sd, yLine, yf: yLine, nb, clear, piv };
  const fits = r => r.rest.d > 0.05 && r.worst.d > 0.05;
  if (nb === null) {                                   // lies toward an open end, or toward nothing standing
    const reach = Math.max(...all.map(top)) + RIG.margin, [y0, y1] = slabSpan(model), room = sd < 0 ? yLine - y0 : y1 - yLine;
    return { ...res, how: 'full', H: new Set(), goes: all, th0: 0, sweep: obs.length ? sweepCheck(all, piv, sd, 0, obs) : null, outside: Math.max(0, reach - room) };
  }
  const full = sweepCheck(all, piv, sd, 0, obs);
  if (fits(full) && full.worst.d >= TIGHT) return { ...res, how: 'full', H: new Set(), goes: all, th0: 0, sweep: full, outside: 0 };
  // P2: under 4" whole, but 4" or more without its king post: the king post goes on by post hinge once it stands
  const K = new Set(all.filter(m => m.kind === 'kingpost').map(m => m.id));
  if (K.size) { const nk = all.filter(m => !K.has(m.id)), r2 = sweepCheck(nk, piv, sd, 0, obs);
    if (fits(r2) && r2.worst.d >= TIGHT) return { ...res, how: 'fullk', H: K, goes: nk, th0: 0, sweep: r2, outside: 0 }; }
  if (fits(full)) return { ...res, how: 'full', H: new Set(), goes: all, th0: 0, sweep: full, outside: 0 };
  const flat = sweepCheck(q1, piv, sd, 0, obs);
  if (fits(flat)) return { ...res, how: 'flat', H, goes: q1, th0: 0, sweep: flat, outside: 0 };
  const canTilt = Math.abs(nb - i) === 1 && b.members.some(m => m.kind === 'tie') && b.members.some(m => m.kind === 'post' && m.role === 'corner');
  if (canTilt) {
    const pp = { s: sd, yf: yLine, mp: { piv } };
    const br = brackets(model, b, pp, B[nb], false);
    const tilt = sweepCheck(q1, piv, sd, TILT, [...obs, ...br.list]);
    const rest = sweepCheck(q1, piv, sd, TILT, obs).rest;          // N1: the gap to the bent it leans toward
    return { ...res, how: 'tilt', H, goes: q1, th0: TILT, sweep: tilt, rest, outside: 0, blocked: fits(tilt) ? null
      : `Framed tilted at ${TILT}° its ${tilt.worst.a} meets the ${tilt.worst.b} at ${tilt.worst.ang}°` };
  }
  return { ...res, how: 'flat', H, goes: q1, th0: 0, sweep: flat, outside: 0,
           blocked: `Lying flat its ${flat.worst.a} meets ${flat.worst.b} (${ftIn(clear)} clear to ${bentName(B[nb])})` };
}

function fitCheck(model, i, L, mp, rig, standing) {
  const B = model.bents, b = B[i], s = L.s, out = [], [y0, y1] = slabSpan(model);
  const sw = L.sweep, where = g => `${g.a} → ${g.b}`;
  // how it lies, and N1 for a tilted bent
  if (L.how === 'tilt') out.push({ k: 'tilt', lvl: lvlOf(L.rest.d < 0.05, L.rest.d < TIGHT), text: `Framed tilted at ${TILT}° against brackets on ` +
      `${bentName(B[L.nb])}: ${inch(L.rest.d)} from it where it lies (${where(L.rest)}); queens, collar and king post by post hinge (H)` });
  else if (L.nb !== null) out.push({ k: 'floor', lvl: 'ok', text: L.how === 'full' ? `Lies flat with every piece, ${ftIn(L.clear)} clear to ${bentName(B[L.nb])}`
      : L.how === 'fullk' ? `Lies flat with every piece but its king post (too close to ${bentName(B[L.nb])} with it); the king post by post hinge (H)`
      : `Its Q1 lies flat, ${ftIn(L.clear)} clear to ${bentName(B[L.nb])}; queens, collar and king post by post hinge (H)` });
  else out.push({ k: 'floor', lvl: 'ok', text: L.outside > 0 ? `Lies toward the open end; reaches ${ftIn(L.outside)} past the slab ` +
      'onto carts and posts on grade' : 'Lies flat on the slab with every piece' });
  // N2: the exact fit check from the rig pivot over the whole wind-up
  if (sw) out.push({ k: 'sweep', lvl: lvlOf(sw.worst.d < 0.05, sw.worst.d < TIGHT), text: `Exact fit from the rig pivot: ` +
      (sw.worst.d < 0.05 ? `${where(sw.worst)} touch at ${sw.worst.ang}°` : `least gap ${inch(sw.worst.d)} at ${Math.round(sw.worst.ang)}° (${where(sw.worst)})`) });
  // N8: posts on post hinges swing through the bay on the far side
  if (L.H.size) {
    const far = i - s >= 0 && i - s < B.length ? i - s : null;
    const room = far === null ? Infinity : Math.abs(B[far].y - b.y) - b.depth / 2 - B[far].depth / 2;
    const hf = hingeFit(b, L.H, room), bad = hf.filter(h => !h.ok), worst = hf.sort((a, c) => c.need - a.need)[0];
    if (worst) out.push({ k: 'hinge', lvl: lvlOf(bad.length, false), text: `Post hinge: ${worst.kind === 'queen' ? 'queens' : 'king post'} ` +
      `${ftIn(worst.len)} from the pin + 6″ ${bad.length ? 'is more than' : 'within'} the ${isFinite(room) ? ftIn(room) : 'open'} clear bay` });
  }
  // compact floor gear: every anchor on the slab, clear of standing bents; the winch turned back by a snatch block (P1)
  // where it wouldn't fit 12" beyond the plate
  const W = gearLayout(B, standing, s, mp.piv.py, rig, y0, y1);
  out.push({ k: 'gear', lvl: lvlOf(W.bad, W.gap < 6), text: W.bad ? W.bad
    : W.snatch ? `Snatch block on the eye plate ${ftIn(GEAR.plate[rig])} out; winch turned back, ${Math.round(W.edge)}″ inside the slab edge, ` +
      `${Math.round(W.gap)}″ clear of ${bentName(B[W.near])} (P1)`
    : `Winch eye plate ${ftIn(GEAR.plate[rig])} out on the slab` + (W.gap < 6 ? `; the winch clears a standing bent by ${Math.max(0, Math.round(W.gap))}″ (tight)` : '') });
  mp.snatch = W.snatch;
  // loads against the ratings
  const cable = mp.peak / 2, winchL = mp.winchPeak, hold = mp.holdPeak || 0, cr = RATINGS.cable[rig], plateL = mp.peak + (W.snatch ? winchL : 0);
  if (mp.mass.W < 1) return out;
  const over = [[cable, cr, 'each cable'], [winchL, RATINGS.winch, 'winch'], [plateL, RATINGS.block, 'equalizer and eye plate'],
                [hold, RATINGS.hold, 'holding-back line']];
  const bad = over.filter(([v, r]) => v > r), near = over.filter(([v, r]) => v > 0.9 * r && v <= r);
  out.push({ k: 'loads', lvl: lvlOf(bad.length, near.length), text: `Peak: each cable ${lb(cable)}, winch ${lb(winchL)}, eye plate ${lb(plateL)}${W.snatch ? ' (with the winch line)' : ''}, ` +
    `holding back ${lb(hold)}` + (bad.length ? `; over the rating: ${bad.map(x => x[2]).join(', ')}` : '') });
  // the centre post's foot swings down behind the pivot
  const slab = b.members.filter(m => m.kind === 'post' && m.foot === 'slab');
  if (slab.length) {
    const r = mp.piv.uP - Math.min(...slab.map(lowU)) + 2;
    const behind = [...standing].filter(j => -s * (B[j].y - b.y) > 0).sort((a, c) => -s * (B[a].y - B[c].y))[0];
    let ok, where2;
    if (behind != null) { const room = Math.abs(B[behind].y - L.yf) - B[behind].depth / 2; ok = room >= r; where2 = `${ftIn(room)} to ${bentName(B[behind])}`; }
    else { ok = centreOpen(model, b); where2 = ok ? 'through the door opening' : 'but the end wall is closed at the centre'; }
    out.push({ k: 'swing', lvl: lvlOf(!ok, false), text: `Centre post foot swings ${ftIn(r)} behind the pivot, ${where2}` });
  }
  return out;
}

// where the winch goes: 12" beyond the plate if that is on the slab and 6" clear of standing bents, else turned back
// by the snatch block; edge: inches inside the slab edge, gap: clearance to the nearest standing bent
export function gearLayout(B, standing, s, py, rig, y0, y1) {
  const plate = py + s * GEAR.plate[rig];
  const body = snatch => snatch ? [plate - s * SNATCH.from, plate - s * SNATCH.to] : [plate + s * (GEAR.winch - 10), plate + s * (GEAR.winch + 10)];
  const test = snatch => { const [a, c] = body(snatch).sort((p, q) => p - q), lo = Math.min(a, plate - 8), hi = Math.max(c, plate + 8);
    const edge = Math.min(lo - (y0 + 5), (y1 - 5) - hi); let gap = Infinity, near = null;
    for (const j of standing) { const g = Math.max(B[j].y - B[j].depth / 2 - hi, lo - (B[j].y + B[j].depth / 2)); if (g < gap) { gap = g; near = j; } }
    return { snatch, plate, body: [a, c], edge, gap, near, bad: edge < 0 ? 'Winch and eye plate would be off the slab: anchors must be on concrete'
      : gap < 0 ? `Winch and eye plate land on ${bentName(B[near])}` : null }; };
  const straight = test(false);
  if (!straight.bad && straight.gap >= 6) return straight;
  const turned = test(true);
  return !turned.bad && (turned.gap >= straight.gap || straight.bad) ? turned : straight;
}

export function plan(model, rigKey) {
  const B = model.bents, n = B.length, order = standingOrder(n), warn = [], standing = new Set(), P = {};
  const rig = RIGS.includes(rigKey) ? rigKey : null;
  if (!rig) warn.push('No raising rig chosen in the design: choose quadrants or the axle rig in the designer.');
  for (const i of order) {
    const b = B[i], sd = i === 0 && n > 1 ? 1 : -1;
    const L = layOut(model, i, sd, standing, P, rig || 'quadrant');
    const mp = methodPlan(model, b, { s: sd, yf: L.yf }, rig || 'quadrant', L.goes, L.th0);
    const checks = fitCheck(model, i, L, mp, rig || 'quadrant', standing);
    if (!rig) checks.unshift({ k: 'rig', lvl: 'bad', text: 'No rig chosen in the design' });
    const worst = checks.some(c => c.lvl === 'bad') ? 'bad' : checks.some(c => c.lvl === 'tight') ? 'tight' : 'ok';
    const blocked = L.blocked || (checks.find(c => c.lvl === 'bad') || {}).text || null;
    const ids = [...L.H], king = ids.filter(id => b.members.find(m => m.id === id).kind === 'kingpost');
    P[i] = { i, s: sd, yf: L.yf, yLine: L.yLine, how: L.how, th0: L.th0, nb: L.nb, clear: L.clear, outside: L.outside,
             sweep: L.sweep, rest: L.rest || null, H: ids, phase2: ids.filter(id => !king.includes(id)), hinge: king, stood: [],
             mass: mp.mass, method: rig, mp, pz: mp.piv.pz0, blocked, checks, level: worst, tackle: mp.peak };
    standing.add(i);
  }
  const level = order.some(i => P[i].level === 'bad') ? 'bad' : order.some(i => P[i].level === 'tight') ? 'tight' : 'ok';
  return { order, bents: P, warn, rig, level };
}

// The rigs that raise every bent, best first (fewest tight checks, then the lightest winch).
export function recommend(model) {
  return RIGS.map(key => {
    const pl = plan(model, key), bs = pl.order.map(i => pl.bents[i]);
    return { key, ok: !bs.some(p => p.level === 'bad'), tight: bs.reduce((n, p) => n + p.checks.filter(c => c.lvl === 'tight').length, 0),
             winch: Math.max(...bs.map(p => p.mp.winchPeak)), levels: Object.fromEntries(pl.order.map(i => [i, pl.bents[i].level])) };
  }).filter(r => r.ok).sort((a, c) => a.tight - c.tight || a.winch - c.winch);
}

// a post hung on a post hinge: the weight that swings with it (queens, collar and their braces, or the king post)
export function hingeMass(b, ids) { return massOf(b.members.filter(m => ids.includes(m.id))); }

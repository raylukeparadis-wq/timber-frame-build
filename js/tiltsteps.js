// Timeline steps for a bent framed tilted (tilt method, N1/N7, steps 1–11): its Q1 goes together at the
// tilt against brackets on the standing bent it leans toward (N3), held only by the rig at its feet and
// those brackets, then it is wound up to plumb and let down. Pieces move in the bent's own frame (x, u, v):
// a turn in the (u, v) plane about a point (rot), then a shift (slide [dx, du], drop dv).
//   1 tie halves spliced on the slab (permanent plates, purple bolts)  2 hoisted on two lines to the corner
//   beds, pulled up them to the rest place, strapped  3 centre post and its braces raised through the eyelet
//   4 tie let down 12" onto them  5, 6 corner posts swung up to the tilt, 14" outboard  7 knee braces up
//   into the tie, strapped  8 corner posts pushed 14" inboard  9 plates off, pegs, plates back on
//   10 eyelet arm and tension rod off, lines and straps off, wound up to plumb and let down
//   11 corner beds and clamps off
import { pivYZ, readout } from './methods.js?v=20261226b';
import { TILT, brackets } from './tiltgeom.js?v=20261226b';
import { bentName } from './planner.js?v=20261226b';

const D2R = Math.PI / 180, RISE = 12, OUT = 14;
const ease = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const lb = v => `${Math.round(v).toLocaleString()} lb`;

// the parts of a bent's Q1, by role
export function q1Parts(b, H) {
  const keep = b.members.filter(m => !H.has(m.id)), tieTop = b.tieU1;
  const corners = keep.filter(m => m.kind === 'post' && m.role === 'corner');
  const ties = keep.filter(m => m.kind === 'tie').sort((a, c) => a.x0 - c.x0);
  const centre = keep.filter(m => m.kind === 'post' && m.role !== 'corner' && Math.abs((m.x0 + m.x1) / 2) < 12);
  const under = keep.filter(m => m.brace && Math.max(m.a[1], m.b[1]) <= tieTop + 1);
  const knee = under.filter(m => Math.abs(m.a[0]) > b.postX - 24 || Math.abs(m.b[0]) > b.postX - 24);
  const cbr = under.filter(m => !knee.includes(m));
  const used = new Set([...corners, ...ties, ...centre, ...knee, ...cbr].map(m => m.id));
  return { corners, ties, centre, knee, cbr, other: keep.filter(m => !used.has(m.id)) };
}

export function addTilt(add, i, nm, b, p, model) {
  const B = model.bents, nb = B[p.nb], sill = model.building.sill, piv = p.mp.piv, s = p.s, th0 = TILT * D2R;
  const H = new Set(p.H), Q = q1Parts(b, H), mp = p.mp;
  const br = brackets(model, b, p, nb, true);
  const W = (u, v, th = th0) => pivYZ(piv, s, th, piv.pz0, u, v);
  const Wx = (x, u, v, th = th0) => { const [y, z] = W(u, v, th); return [x, y, sill + z]; };
  const c0 = Math.cos(th0), s0 = Math.sin(th0);
  const loc = (dy, dz) => [s * dy * c0 + dz * s0, -s * dy * s0 + dz * c0];     // world shift -> bent shift (du, dv)
  const put = (bs, m, o = {}) => { bs.shown.add(m.id); bs.rot[m.id] = o.rot || null;
    bs.slide[m.id] = [o.dx || 0, o.du || 0]; bs.drop[m.id] = o.dv || 0; };
  const slabZ = -sill + 2;                              // on 2" blocks on the slab (z above the sill top)
  // a piece turned level about P (bent coords) and set down so P lands at world (y, z)
  const levelAt = (P, y, z, extra = 0) => { const w = W(P[0], P[1]), d = loc(y - w[0], z - w[1]); return { rot: [-th0 + extra, P[0], P[1]], du: d[0], dv: d[1] }; };
  const tieW = Q.ties.reduce((a, m) => a + m.w, 0), cpW = [...Q.centre, ...Q.cbr].reduce((a, m) => a + m.w, 0);
  const sup = (s2, ids, seated) => { s2.sup = { i, st: new Map(), stuck: null }; s2.hl = ids ? { i, ids: new Set(ids), seated } : null; };
  const tv = b.tieV, tieP = [b.tieU0, tv[0]], restY = W(b.tieU0 + RISE, tv[0]);
  const qx = b.queens.length ? b.queens.map(q => (q.x0 + q.x1) / 2) : [-b.postX / 2, b.postX / 2];
  const hookTie = x => [x, br.face, sill + nb.tieU0];
  const tiePoint = (x, st) => { const r = st.bents[i].rot[Q.ties[0].id], sl = st.bents[i].slide[Q.ties[0].id] || [0, 0];
    const u = b.tieU1, v = (tv[0] + tv[1]) / 2;
    if (!r) return Wx(x, u + sl[1], v);
    const a = r[0], du = u - r[1], dv = v - r[2], u2 = r[1] + du * Math.cos(a) - dv * Math.sin(a) + sl[1], v2 = r[2] + du * Math.sin(a) + dv * Math.cos(a) + (st.bents[i].drop[Q.ties[0].id] || 0);
    return Wx(x, u2, v2); };
  const nbCorner = k => [k * nb.postX, br.face, sill + nb.postL];

  add.stg = 'R';
  add(i, `${nm}: brackets on ${bentName(nb)}`, `Two corner beds, ${TILT}° slope with a threaded-rod pusher, each on an arm and knee strut ` +
      `clamped to ${bentName(nb)}'s corner post (upper clamp for the arm, lower for the strut foot); an eyelet arm on its centre post, ` +
      'a tension rod above it. No staging: the tilted bent is held only by the rig at its feet and these brackets', 1.6, (st) => {
    st.tilt = { i, beds: true, clamps: true, eyelet: true, straps: false, plates: false };
    Object.assign(st.bents[i], { th: th0, pz: piv.pz0, piv, carts: false });
  });
  add.stg = 'K';
  // 1: tie halves spliced on the slab
  add(i, `${nm} — 1. Tie halves spliced on the slab`, `Both halves butted on blocks on the slab; ⅜″ × 7″ × 36″ steel plates on both faces, ` +
      `eight ¾″ through-bolts (purple). Permanent: the plates stay on. Tie ≈ ${lb(tieW)}`, 1.8, (st, t) => {
    const bs = st.bents[i];
    Q.ties.forEach((m, k) => { const o = levelAt(tieP, restY[0], slabZ); put(bs, m, { ...o, dx: (k ? 1 : -1) * 18 * (1 - ease(t)) }); });
    st.tilt.plates = t > 0.6; sup(st, Q.ties.map(m => m.id), t > 0.9);
  });
  // 2: hoisted to the corner beds, pulled up them, strapped
  add(i, `${nm} — 2. Tie hoisted to the corner beds, pulled up to its rest place; ratchet straps on`, `Two lifting lines at ${Math.round(Math.abs(qx[0]) / 12)} ft ` +
      `either side of centre, from ${bentName(nb)}'s tie; it lands on both corner beds and the pushers ride it ${RISE}″ up them to its rest place`, 3, (st, t) => {
    const bs = st.bents[i], a = ease(Math.min(1, t * 2)), b2 = ease(Math.max(0, t * 2 - 1));
    const zA = lerp(slabZ, restY[1], a);
    for (const m of Q.ties) put(bs, m, t < 0.5 ? levelAt(tieP, restY[0], zA) : rotShift(-th0 * (1 - b2), tieP, loc, W, restY));
    st.lines = t < 0.97 ? qx.map(x => [hookTie(x), tiePoint(x, st), 'rope']) : [];
    st.tilt.straps = t > 0.95; sup(st, null);
  });
  // 3: centre post and its braces through the eyelet
  const cp = Q.centre[0];
  if (cp) {
    const P = [cp.u0, cp.v0], w = W(P[0], P[1]), lay = levelAt(P, w[0], slabZ);
    add(i, `${nm} — 3. Centre post and its braces raised through the eyelet`, `Braces pegged into the centre post on the slab; one line from ` +
        `${bentName(nb)}'s centre post, down through the eyelet (the arm holds the line clear of the tie), to the post top; its foot rides into ` +
        `the cradle on the rig. Post and braces ≈ ${lb(cpW)}`, 3, (st, t) => {
      const bs = st.bents[i], e = ease(t);
      for (const m of [...Q.centre, ...Q.cbr]) put(bs, m, { rot: [-th0 * (1 - e), P[0], P[1]], du: lay.du * (1 - e), dv: lay.dv * (1 - e) });
      const tip = rotPoint([cp.u1 + (cp.tenonUp || 0), (cp.v0 + cp.v1) / 2], [-th0 * (1 - e), P[0], P[1]], [lay.du * (1 - e), lay.dv * (1 - e)]);
      st.lines = br.eye ? [[[0, br.hook[0], sill + br.hook[1]], [0, br.eye[0], sill + br.eye[1]], 'rope'], [[0, br.eye[0], sill + br.eye[1]], Wx(0, tip[0], tip[1]), 'rope']] : [];
      sup(st, null);
    });
  }
  // 4: tie let down onto them
  add(i, `${nm} — 4. Tie let down ${RISE}″ onto the centre post and braces`, 'The pushers back off; the tie rides down the corner beds ' +
      'onto the centre post tenon and the brace tenons (blue into yellow, green when seated)', 2, (st, t) => {
    const bs = st.bents[i]; for (const m of Q.ties) put(bs, m, { du: RISE * (1 - ease(t)) });
    st.lines = []; sup(st, [...Q.ties, ...Q.centre, ...Q.cbr].map(m => m.id), t > 0.95);
  });
  // 5, 6: corner posts swung up to the tilt, 14" outboard
  const pin = [piv.uP, piv.vP];
  Q.corners.sort((a, c) => a.x0 - c.x0).forEach((m, k) => {
    const side = Math.sign((m.x0 + m.x1) / 2) || 1, L = m.u1 + (m.tenonUp || 0) - piv.uP, a0 = -th0 - Math.asin(Math.min(1, (piv.pz0 + sill - 2) / L));
    add(i, `${nm} — ${5 + k}. ${side < 0 ? 'Left' : 'Right'} corner post swung up to ${TILT}°, ${OUT}″ outboard`, `Its foot on the rig's carriage, ` +
        `${OUT}″ outboard of its place; a line from ${bentName(nb)}'s corner post top swings it up from lying with its top on the slab, ` +
        `and holds it. ≈ ${lb(m.w)}`, 2.4, (st, t) => {
      const bs = st.bents[i], a = a0 * (1 - ease(t));
      put(bs, m, { rot: [a, pin[0], pin[1]], dx: side * OUT });
      const tp = rotPoint([m.u1, (m.v0 + m.v1) / 2], [a, pin[0], pin[1]], [0, 0]);
      st.lines = [[nbCorner(side), Wx(side * (b.postX + OUT), tp[0], tp[1]), 'rope']]; sup(st, null);
    });
  });
  // 7: knee braces up into the tie, strapped
  add(i, `${nm} — 7. Knee braces pushed up into the tie and strapped`, 'Each brace tenon into its tie mortise; a strap holds it until the corner ' +
      'post comes in', 1.8, (st, t) => {
    const bs = st.bents[i], k = 1 - ease(t);
    for (const m of Q.knee) { const dx = m.b[0] - m.a[0], du = m.b[1] - m.a[1], L = Math.hypot(dx, du) || 1, sd = Math.sign(m.a[0]) || 1;
      put(bs, m, { dx: -8 * k * dx / L + sd * OUT, du: -8 * k * du / L }); }
    for (const m of Q.other) put(bs, m, { dv: 30 * k });
    st.lines = Q.corners.map(m => { const sd = Math.sign(m.x0 + m.x1) || 1; return [nbCorner(sd), Wx(sd * (b.postX + OUT), m.u1, (m.v0 + m.v1) / 2), 'hold']; });
    sup(st, Q.knee.map(m => m.id), t > 0.95);
  });
  // 8: corner posts pushed in
  add(i, `${nm} — 8. Corner posts pushed ${OUT}″ inboard along x`, 'The foot carriages travel in; the tie tenons and knee brace tenons go into ' +
      'the corner post mortises (blue into yellow, green when seated); held on their lines', 2.2, (st, t) => {
    const bs = st.bents[i], k = 1 - ease(t);
    for (const m of Q.corners) put(bs, m, { dx: Math.sign(m.x0 + m.x1) * OUT * k });
    for (const m of Q.knee) put(bs, m, { dx: Math.sign(m.a[0]) * OUT * k });
    st.lines = Q.corners.map(m => { const sd = Math.sign(m.x0 + m.x1) || 1; return [nbCorner(sd), Wx(sd * (b.postX + OUT * k), m.u1, (m.v0 + m.v1) / 2), 'hold']; });
    sup(st, [...Q.corners, ...Q.knee, ...Q.ties].map(m => m.id), t > 0.95);
  });
  // 9: pegs
  add(i, `${nm} — 9. Splice plates off, pegs driven, plates back on`, 'The plates come off so the pegs at the centre post can go in; ' +
      `every joint drawbore-pegged (the centre pegs trimmed flush), then the plates and their eight bolts go back on`, 2, (st, t) => {
    st.tilt.plates = t < 0.25 || t > 0.75; sup(st, null);
  });
  // 10: eyelet arm off, lines and straps off, wound up, let down
  add.stg = 'L';
  add(i, `${nm} — 10. Eyelet arm and tension rod off; lines and straps off`, 'The eyelet arm is only needed for steps 3–4; off before the wind-up, ' +
      'because the tie and the centre post pass through where it stands', 1.4, (st) => {
    st.tilt.eyelet = false; st.tilt.straps = false; st.lines = []; st.sup = null; st.hl = null;
  });
  const slab = b.members.some(x => x.kind === 'post' && x.foot === 'slab' && !H.has(x.id));
  add(i, `${nm} — 10. Wound up from ${TILT}° to plumb`, `Peak line ≈ ${lb(mp.peak)}, winch ≈ ${lb(mp.winchPeak)}` +
      (slab ? '; the centre post\'s foot swings down toward the slab' : ''), 5, (st, t) => {
    const th = lerp(th0, Math.PI / 2, ease(t)); st.bents[i].th = th; st.read = readout(mp, th);
  }, (st) => st.read);
  add.stg = 'D';
  const dz = piv.pz0 - piv.pz1;
  add(i, `${nm} — 10. Let down ${dz.toFixed(1)}″ onto the sills`, 'Both foot rigs together' + (slab ? ', the centre post onto the slab' : '') +
      '; collars bolted and lagged', 2, (st, t) => {
    st.bents[i].pz = lerp(piv.pz0, piv.pz1, ease(t)); st.read = `Down ${(dz * ease(t)).toFixed(1)}" of ${dz.toFixed(1)}"`;
  }, (st) => st.read);
  add.stg = 'X';
  add(i, `${nm} — 11. Corner beds and clamps taken off ${bentName(nb)}`, `${bentName(nb, true)} is clear; rig off the feet`, 1.6, (st) => {
    st.tilt = null; st.rig = null; st.read = '';
  });
}

// a point (u, v) turned by rot [a, pu, pv] and shifted [du, dv]
function rotPoint(p, r, d) {
  const a = r[0], du = p[0] - r[1], dv = p[1] - r[2];
  return [r[1] + du * Math.cos(a) - dv * Math.sin(a) + d[0], r[2] + du * Math.sin(a) + dv * Math.cos(a) + d[1]];
}
// the tie turning from level (a) onto its beds about tieP, held at its rest place
function rotShift(a, P, loc, W, restY) {
  const w = W(P[0], P[1]), d = loc(restY[0] - w[0], restY[1] - w[1]);
  return { rot: [a, P[0], P[1]], du: d[0], dv: d[1] };
}

// Frame tilt geometry and the fit checks that go with it.
//   Tilt method (N1): a bent with no room to lie flat in its bay is framed tilted at TILT, its Q1
//   (corner posts, tie, centre post and the braces under the tie) held only by the rig at its feet and
//   brackets on the standing bent it leans toward (N3): two corner beds (the tie rests on them), each on
//   an arm with a knee strut, clamped to that bent's corner posts; an eyelet arm with a tension rod on
//   its centre post (taken off before the wind-up). Its queens, collar and king post go on by post
//   hinge (H) once it stands.
//   Exact fit check (N2): the bent's side profile is turned about the rig pivot from where it lies to
//   plumb and let down onto its sills; at every degree the gap to every standing bent and bracket that
//   shares its width across the building (x) is measured. Under 4" is tight; touching fails.
//   Post hinge fit (N8): a post hung on a post hinge swings through the bay, so its length from the
//   hinge pin plus 6" must be less than the clear bay.
import { pivYZ } from './methods.js?v=20261226b';

export const TILT = 21.5;                    // degrees
export const TIGHT = 4;                      // inches
export const PH = { pin: 4.5, drop: 4.5, vOff: 1.5, roll: 5, swingRoom: 6 };   // post hinge (N8, N9)
const D2R = Math.PI / 180;

// side profile of a member: x range and its outline in (u, v); a brace in six pieces along its length,
// so each piece's x range goes with its own heights
export function profile(m) {
  if (m.brace) {
    const v0 = m.v0 ?? 3, v1 = m.v1 ?? 7, half = (m.d || 6) / 2, out = [];
    for (let k = 0; k < 6; k++) {
      const p = t => [m.a[0] + (m.b[0] - m.a[0]) * t, m.a[1] + (m.b[1] - m.a[1]) * t], A = p(k / 6), C = p((k + 1) / 6);
      out.push({ x0: Math.min(A[0], C[0]) - half, x1: Math.max(A[0], C[0]) + half, uv: rect(Math.min(A[1], C[1]) - half, Math.max(A[1], C[1]) + half, v0, v1) });
    }
    return out;
  }
  return [{ x0: m.x0, x1: m.x1, uv: rect(m.u0 - (m.tenonDown || 0), m.u1 + (m.tenonUp || 0), m.v0, m.v1) }];
}
const rect = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
const boxYZ = (y0, y1, z0, z1) => [[y0, z0], [y1, z0], [y1, z1], [y0, z1]];

// a standing bent's members in the world side view (z above the sill top)
export function standingProfile(model, P, j) {
  const b = model.bents[j], p = P[j], piv = p.mp.piv;
  return b.members.flatMap(m => profile(m).map(f =>
    ({ name: `${b.name} ${m.kind === 'post' && m.role === 'corner' ? 'corner post' : m.kind}`, x0: f.x0, x1: f.x1, poly: f.uv.map(([u, v]) => pivYZ(piv, p.s, Math.PI / 2, piv.pz1, u, v)) })));
}

// The brackets on the standing bent `nb` that a tilted bent leans on (N3), as world boxes: corner beds
// (sloped, in the bent's plane at the tilt), bed arms and uprights, knee struts, clamps, and the
// eyelet arm with its clamp, ring and tension rod on the centre post.
export function brackets(model, b, p, nbBent, eyelet = true) {
  const piv = p.mp.piv, th = TILT * D2R, s = p.s, dir = -s;
  const W = (u, v) => pivYZ(piv, s, th, piv.pz0, u, v);
  const face = nbBent.y + dir * nbBent.depth / 2, F = y => face + dir * y;     // y measured out from the face
  const lo = (a, c) => [Math.min(a, c), Math.max(a, c)];
  const tie0 = b.tieU0, bedU = [tie0 - 2, tie0 + 19], bedV = [b.tieV[0] - 3, b.tieV[0] - 0.2];
  const out = [], X = nbBent.postX, wx = 5;
  for (const k of [-1, 1]) {
    const xb = [k * (X - wx - 12), k * (X - wx - 2)].sort((a, c) => a - c), xc = (xb[0] + xb[1]) / 2;
    const a = W(bedU[0], bedV[0]), c = W(bedU[1], bedV[0]);
    out.push({ name: 'corner bed', kind: 'bed', x0: xb[0], x1: xb[1], poly: [W(bedU[0], bedV[0]), W(bedU[1], bedV[0]), W(bedU[1], bedV[1]), W(bedU[0], bedV[1])] });
    const ay = Math.abs(a[0] - face) + 1;
    out.push({ name: 'bed arm', kind: 'arm', x0: xc - 2, x1: xc + 2, poly: boxYZ(...lo(F(1), F(ay)), a[1] - 6, a[1]) });
    out.push({ name: 'bed upright', kind: 'arm', x0: xc - 2, x1: xc + 2, poly: boxYZ(...lo(F(1), F(5)), a[1], Math.max(a[1] + 1, c[1])) });
    out.push({ name: 'knee strut', kind: 'strut', x0: xc - 1.5, x1: xc + 1.5, poly: [[F(1), a[1] - 40], [F(3), a[1] - 40], [F(ay - 5), a[1] - 4], [F(ay - 7), a[1] - 4]] });
    for (const [z0, z1, nm] of [[a[1] - 14, a[1] - 2, 'upper clamp'], [a[1] - 46, a[1] - 34, 'lower clamp']])
      out.push({ name: nm, kind: 'clamp', x0: k * X - 7, x1: k * X + 7, poly: boxYZ(...lo(F(-nbBent.depth - 3), F(3)), z0, z1) });
  }
  const cp = nbBent.members.find(m => m.kind === 'post' && Math.abs((m.x0 + m.x1) / 2) < 12);
  const ez = nbBent.tieU0 - 40, ey = 42;
  if (eyelet && cp) {
    out.push({ name: 'eyelet clamp', kind: 'eyelet', x0: -7, x1: 7, poly: boxYZ(...lo(F(-nbBent.depth - 3), F(3)), ez - 6, ez + 6) });
    out.push({ name: 'eyelet arm', kind: 'eyelet', x0: -2, x1: 2, poly: boxYZ(...lo(F(1), F(ey)), ez - 2, ez + 2) });
    out.push({ name: 'eyelet', kind: 'eyelet', x0: -3, x1: 3, poly: boxYZ(...lo(F(ey - 5), F(ey + 1)), ez - 5, ez + 1) });
    out.push({ name: 'tension rod clamp', kind: 'eyelet', x0: -7, x1: 7, poly: boxYZ(...lo(F(-nbBent.depth - 3), F(3)), nbBent.tieU0 - 4, nbBent.tieU0 + 8) });
    out.push({ name: 'tension rod', kind: 'eyelet', x0: -0.8, x1: 0.8, poly: [[F(1), nbBent.tieU0], [F(1), nbBent.tieU0 - 3], [F(ey - 2), ez + 1], [F(ey - 2), ez + 4]] });
  }
  // eye: the eyelet ring the centre post's line runs through; hook: its block above, under the tie
  return { list: out, face, eye: cp ? [F(ey), ez] : null, hook: cp ? [F(1), nbBent.tieU0 - 2] : null };
}

// ---- distances in the side view
function segd(p, a, c) {
  const dx = c[0] - a[0], dy = c[1] - a[1], L = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
function inside(p, P) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++)
    if ((P[i][1] > p[1]) !== (P[j][1] > p[1]) && p[0] < P[i][0] + (p[1] - P[i][1]) * (P[j][0] - P[i][0]) / (P[j][1] - P[i][1])) c = !c;
  return c;
}
export function polyDist(P, Q) {
  if (P.some(p => inside(p, Q)) || Q.some(q => inside(q, P))) return 0;
  let d = Infinity;
  for (const [X, Y] of [[P, Q], [Q, P]]) for (const p of X) for (let i = 0; i < Y.length; i++) d = Math.min(d, segd(p, Y[i], Y[(i + 1) % Y.length]));
  return d;
}

// least gap between the moving members (at angle th, let down `drop`) and the obstacles
function gapAt(parts, piv, s, th, pz, obstacles) {
  let best = { d: Infinity, a: null, b: null };
  for (const pt of parts) {
    const poly = pt.uv.map(([u, v]) => pivYZ(piv, s, th, pz, u, v));
    for (const o of obstacles) {
      if (pt.x1 <= o.x0 || o.x1 <= pt.x0) continue;
      if (o.kind === 'bed' && pt.restsOnBed) continue;          // the tie rests on its beds by design
      const d = polyDist(poly, o.poly);
      if (d < best.d) best = { d, a: pt.name, b: o.name };
    }
  }
  return best;
}

// N2: the members' profiles turned about the pivot from th0 (deg) to plumb and let down; returns the
// gap where it lies and the least gap on the way up, each with the two parts
export function sweepCheck(members, piv, s, th0, obstacles) {
  const parts = members.flatMap(m => profile(m).map(f => ({ ...f, name: m.kind === 'post' && m.role === 'corner' ? 'corner post' : m.kind, restsOnBed: m.kind === 'tie' || m.kind === 'collar' })));
  const rest = gapAt(parts, piv, s, th0 * D2R, piv.pz0, obstacles);
  let worst = { ...rest, ang: th0 };
  for (let d = Math.ceil(th0); d <= 90; d++) { const g = gapAt(parts, piv, s, d * D2R, piv.pz0, obstacles); if (g.d < worst.d) worst = { ...g, ang: d }; }
  const down = gapAt(parts, piv, s, Math.PI / 2, piv.pz1, obstacles);
  if (down.d < worst.d) worst = { ...down, ang: 90 };
  return { rest, worst };
}

// N8: posts hung on post hinges: length from the pin plus PH.swingRoom against the clear bay
export function hingeFit(b, ids, clear) {
  const out = [];
  for (const m of b.members) if (ids.has(m.id) && (m.kind === 'queen' || m.kind === 'kingpost')) {
    const pin = m.u0 + PH.pin, len = m.u1 + (m.tenonUp || 0) - pin;
    out.push({ id: m.id, kind: m.kind, len, need: len + PH.swingRoom, clear, ok: len + PH.swingRoom < clear });
  }
  return out;
}

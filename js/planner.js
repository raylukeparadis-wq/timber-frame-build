// Plans the raise for any number of bents: order, which way each lies, what lifts it, which
// members wait (the queen-and-collar unit when a bent lies too close to a standing one, and
// slab posts of bents lifted off a neighbour), the slide rig and the loads.
// Same rules and sums as the Python project (raise_bent_seq, slide_rig, tripod, middle_unit_swing).
import { PIN_U, massOf, UNIT_GROUPS } from './model.js?v=20261222c';
import { methodPlan } from './methods.js?v=20261222c';
import { findJoints } from './joints.js?v=20261222c';

export const RIG = {
  cantH: 10, pinUp: 10.5, pinDown: 5.0, innerDrop: 7.5, hb: 12.0, cantY0: 14, mu: 0.15, cantMax: 192, margin: 4, setbackMax: 36,
  hinge: { pinA: 5, lift: 5 },          // king post hinge: pin 5" above its foot shoulder, swung 5" high
  unit: { pinA: 5.5, pUp: 11.0, vpOff: -1.75, baseT: 0.5 },
};
const D2R = Math.PI / 180;

export function standingOrder(n) {
  if (n === 2) return [1, 0];
  return [n - 1, 0, ...Array.from({ length: n - 2 }, (_, k) => k + 1)];
}

// world point of a bent-local point for a bent lying toward side s (-1 front, +1 back),
// angle th (rad, 0 flat, pi/2 plumb), pin height pz above the sill top. Returns [y, z] about
// the hinge face line yf (z from the sill top).
export function bentYZ(yf, s, th, pz, u, v) {
  const du = u - PIN_U, c = Math.cos(th), sn = Math.sin(th);
  return [yf + s * (du * c - v * sn), pz + du * sn + v * c];
}

function lineArm(p, a, b) {                      // perpendicular distance from p to line a-b (2D)
  const dy = b[0] - a[0], dz = b[1] - a[1], n = Math.hypot(dy, dz) || 1e-9;
  return Math.abs((a[0] - p[0]) * dz / n - (a[1] - p[1]) * dy / n);
}

function strutSearch(bent, s, yf, momentHalf, cantMax, pz = RIG.pinUp) {
  let best = null;
  const top = (th, ja) => bentYZ(yf, s, th, pz, PIN_U + ja, -3.5);
  for (let ja = 45; ja <= bent.tieU0 - 8; ja += 3) {
    for (let sb = 70; sb <= cantMax - 14; sb += 4) {
      const t25 = top(25 * D2R, ja);
      const sl = s * (t25[0] - yf);
      const L = Math.hypot(sb - sl, t25[1] - RIG.hb);
      let ok = true, peak = 0, stop = 0;
      for (let d = 25; d <= 90; d += 1) {
        const th = d * D2R, t = top(th, ja), sB = s * (t[0] - yf), dz = t[1] - RIG.hb;
        if (L < Math.abs(dz)) { ok = false; break; }
        const b = sB + Math.sqrt(L * L - dz * dz);
        const ty = -sB, dy = ty + b, Ls = Math.hypot(dy, dz), uy = dy / Ls, uz = dz / Ls;
        const arm = Math.abs(ty * uz - (t[1] - pz) * uy);
        const F = momentHalf * Math.cos(th) / arm;
        peak = Math.max(peak, 2 * (F * uy + RIG.mu * F * uz));
        stop = b;
      }
      if (!ok || stop < 30 || stop > sb) continue;
      if (!best || peak < best.peak - 1) best = { ja, sb, L, stop, peak };
    }
  }
  return best;
}

// One way of laying a bent flat, lying toward side sd (-1 front, +1 back), with the bents in
// `standing` up: how much floor is clear to the next standing bent, the setback that wins room for
// its corner posts and tie, and which pieces can't go up with it. An inside bent's slab posts are
// stood first (it is lowered onto them) with their braces in afterwards, and its king post goes on
// by hinge once it stands; neither counts against the floor.
function layOut(model, b, sd, standing, lift) {
  const B = model.bents;
  const yLine = b.y + sd * (b.vRange[0] + b.depth / 2);    // hinge face: plumb, the posts centre on the line
  const ahead = [...standing].filter(j => sd * (B[j].y - b.y) > 0).sort((a, c) => sd * (B[a].y - B[c].y));
  const nb = ahead.length ? ahead[0] : null;
  const clear0 = nb === null ? Infinity : Math.abs(B[nb].y - b.y) - b.depth / 2 - B[nb].depth / 2;
  const top = m => (m.brace ? Math.max(m.a[1], m.b[1]) : m.u1 + (m.tenonUp || 0));
  const core = b.members.filter(m => m.kind === 'tie' || (m.kind === 'post' && m.role === 'corner'));
  const need = Math.max(...core.map(top)) + RIG.margin;
  const behind = [...standing].filter(j => sd * (B[j].y - b.y) < 0).map(j => Math.abs(B[j].y - b.y) - b.depth / 2 - B[j].depth / 2);
  const room = Math.min(RIG.setbackMax, (behind.length ? Math.min(...behind) : 1e9) - b.depth - 12);
  const joints = findJoints(b);
  const stood = new Set(lift === 'neighbour' ? b.members.filter(m => m.kind === 'post' && m.foot === 'slab').map(m => m.id) : []);
  const after = new Set(joints.filter(j => j.end && stood.has(j.recv.id)).map(j => j.owner.id));
  const hinge = new Set(lift === 'neighbour' && b.kingpost ? [b.kingpost.id] : []);
  const free = m => !stood.has(m.id) && !after.has(m.id) && !hinge.has(m.id);
  // the setback also lets the tallest piece fit when the bay behind has room for it
  const tallest = Math.max(...b.members.filter(free).map(top)) + RIG.margin;
  let setback = 0;
  if (lift === 'neighbour' && need > clear0 && need - clear0 <= room) setback = Math.ceil(need - clear0);
  if (lift === 'neighbour' && tallest > clear0 + setback && tallest - clear0 <= room) setback = Math.ceil(tallest - clear0);
  const yf = yLine - sd * setback, clear = clear0 + setback;
  // Raised with the bent: every piece that fits lying flat in the bay. The rest (often the queens and
  // collar) goes up after, with braces into any of those.
  const ph2 = new Set(b.members.filter(m => free(m) && top(m) + RIG.margin > clear).map(m => m.id));
  for (const j of joints) if (j.end && ph2.has(j.recv.id)) ph2.add(j.owner.id);
  const blocked = core.some(m => ph2.has(m.id));
  const leftW = b.members.filter(m => ph2.has(m.id)).reduce((a, m) => a + m.w, 0);
  return { s: sd, yLine, nb, clear0, need, setback, yf, clear, ph2, stood, after, hinge, blocked, leftW };
}

// methods: { bentName: 'tripod' | 'quadrant' | 'axle' | 'counter' } for the end bents (default tripod)
export function plan(model, methods = {}) {
  const B = model.bents, n = B.length, order = standingOrder(n), warn = [];
  const standing = new Set(), queensUp = new Set(), P = {};
  for (const i of order) {
    const b = B[i];
    const lift = (i === 0 || i === n - 1) ? 'tripod' : 'neighbour';
    // An inside bent goes up whichever way it raises clear of the bents already standing (the
    // fewest pieces left out, then the least setback); an end bent lies into the building.
    const L = lift === 'neighbour'
      ? [-1, 1].map(sd => layOut(model, b, sd, standing, lift)).sort((a, c) => (!!a.blocked - !!c.blocked) || (a.leftW - c.leftW) ||
          (a.setback - c.setback) || (a.s - c.s))[0]
      : layOut(model, b, i === n - 1 ? -1 : (i === 0 ? 1 : -1), standing, lift);
    const { s, yLine, nb, need, setback, yf, clear, ph2, stood, after, hinge } = L;
    const lifter = lift === 'neighbour' ? (nb ?? i - 1) : null;
    const top = m => (m.brace ? Math.max(m.a[1], m.b[1]) : m.u1 + (m.tenonUp || 0));
    const core = b.members.filter(m => m.kind === 'tie' || (m.kind === 'post' && m.role === 'corner'));
    const phase2 = b.members.filter(m => ph2.has(m.id)).map(m => m.id);
    const defer = b.members.some(m => ph2.has(m.id) && UNIT_GROUPS.includes(m.group)), late = [];
    if (b.tieU1 + RIG.margin > clear) warn.push(`${b.name}: its tie does not fit lying flat (${Math.round(clear)}" clear).`);
    // pin height while it swings: an inside bent with a centre post stood first rides 7-1/2" up so its
    // tie clears that post's tenon (3-1/2" to spare), then is lowered onto it
    const pz = lift === 'neighbour' ? RIG.pinDown + RIG.innerDrop : RIG.pinUp;
    const goes = b.members.filter(m => !ph2.has(m.id) && !stood.has(m.id) && !after.has(m.id) && !hinge.has(m.id));
    const mass = massOf(goes);
    const cantMax = Math.min(RIG.cantMax, (isFinite(clear) ? clear : 1e9) - 2);
    const method = lift === 'tripod' ? (methods[b.name] || 'tripod') : 'neighbour';
    const mp = method === 'tripod' || method === 'neighbour' ? null : methodPlan(model, b, { s, yf }, method, goes);
    const strut = mp ? null : strutSearch(b, s, yf, mass.moment / 2, cantMax, pz);
    if (!strut && !mp) warn.push(`${b.name}: no strut and sled layout reaches plumb within ${Math.round(cantMax)}" of cant.`);
    const hookU = (b.collar && !ph2.has(b.collar.id)) ? (b.collar.u0 + b.collar.u1) / 2 : b.tieU1 - 2;
    const R = defer || !b.hasQueens ? b.tieU1 + 10 : b.reach;
    let head, tripod = null;
    if (mp) head = null;
    else if (lift === 'tripod') {
      const D = 140 * R / 184, H = 168 * R / 184;
      head = [yf + s * D, H];
      tripod = { head, feet: [[-40, yf + s * (D + 52)], [40, yf + s * (D + 52)], [0, yf + s * (D + 107)]] };
    } else {
      const L = B[lifter];
      if (!queensUp.has(lifter)) warn.push(`${b.name}: ${L.name} has no queens up yet; the tackle hangs from its tie.`);
      const hu = queensUp.has(lifter) ? L.queenTop + 4 - 3 : L.tieU1 + 2;
      head = [L.y, hu];
    }
    let tPeak = 0;
    const pivot = [yf, pz];
    for (let d = 0; d <= 25 && !mp; d++) {
      const th = d * D2R, hk = bentYZ(yf, s, th, pz, hookU, b.depth);
      tPeak = Math.max(tPeak, mass.moment * Math.cos(th) / lineArm(pivot, hk, head));
    }
    // a bent that can't lie flat where it is assembled, or can't be brought to plumb, stops the build
    let blocked = null;
    if (core.some(m => ph2.has(m.id))) {
      blocked = `Lying flat its corner posts and tie need about ${Math.round(need)}", but only ` +
                `${Math.round(clear)}" is clear to ${B[nb].name} bent standing next to it.`;
    }
    else if (!strut && !mp)
      blocked = `No strut and sled layout brings it to plumb within the ${Math.round(cantMax)}" of cant that fits in the bay.`;
    P[i] = { i, s, yf, yLine, setback, lift, lifter, nb, clear, defer, late, phase2, mass, strut, hookU, head, tripod, cantMax, method, mp, blocked, pz,
             stood: [...stood], after: [...after], hinge: [...hinge],
             cantLen: strut ? Math.min(cantMax, strut.sb + 14) : cantMax, tackle: mp ? mp.peak : tPeak };
    standing.add(i);
    if (b.hasQueens && !defer) queensUp.add(i);
  }
  // a bent whose queens and collar couldn't go up with it gets them by the unit raise, off the
  // spreaders on the bents each side, once every bent stands
  const units = order.filter(i => P[i].defer && B[i].hasQueens && !P[i].blocked).map(i => unitPlan(model, P, i));
  return { order, bents: P, units, warn };
}

function unitPlan(model, P, i) {
  const B = model.bents, b = B[i], p = P[i], U = RIG.unit;
  const s = p.s, near = i + s < 0 || i + s >= B.length ? i - 1 : i + s, far = i - s;
  const mem = b.members.filter(m => UNIT_GROUPS.includes(m.group) && m.group !== 'qbraces');
  const mass = massOf(mem);
  const q0 = Math.min(...b.queens.map(m => m.u0));
  const vp = b.queens[0].v0 + U.vpOff;
  const headOf = j => [B[j].y, B[j].queenTop + 4 - 3];
  const hookU = b.queenTop + 3;
  const yz = (psi, u, v) => unitYZ(p, b, psi, U.pUp, u, v, q0, vp);
  let peak = 0;
  for (let d = 180; d >= 0; d -= 2) {
    const h = d > 85 ? headOf(near) : headOf(far);
    const pv = yz(d, q0 + U.pinA, vp), hk = yz(d, hookU, b.tieV[0] + 4), cg = yz(d, mass.cgU, b.tieV[0] + 4);
    peak = Math.max(peak, mass.W * Math.abs(cg[0] - pv[0]) / lineArm(pv, hk, h));
  }
  return { i, near, far, mass, q0, vp, peak, headNear: headOf(near), headFar: headOf(far) };
}

// unit point (bent coords) -> [y, z] while swinging on the tie rigs: psi 0 plumb, 180 hanging
// foot-up on the bent's lie side; pin pz above the tie top.
export function unitYZ(p, b, psi, pz, u, v, q0, vp) {
  const U = RIG.unit, c = Math.cos(psi * D2R), sn = Math.sin(psi * D2R);
  const du = u - (q0 + U.pinA), dv = v - vp;
  const uu = b.tieU1 + pz + du * c + dv * sn, vv = vp - du * sn + dv * c;
  return bentYZ(p.yf, p.s, Math.PI / 2, RIG.pinDown, uu, vv);
}

// Live readouts for the timeline (same sums as the plan).
export function tackleAt(b, p, th) {
  const pz = p.pz ?? RIG.pinUp, hk = bentYZ(p.yf, p.s, th, pz, p.hookU, b.depth);
  return { hook: hk, T: p.mass.moment * Math.cos(th) / lineArm([p.yf, pz], hk, p.head) };
}

export function slideAt(b, p, th) {
  const pz = p.pz ?? RIG.pinUp, st = p.strut, t = bentYZ(p.yf, p.s, th, pz, PIN_U + st.ja, -3.5);
  const sB = p.s * (t[0] - p.yf), dz = t[1] - RIG.hb;
  const sled = sB + Math.sqrt(Math.max(st.L * st.L - dz * dz, 0));
  const ty = -sB, dy = ty + sled, Ls = Math.hypot(dy, dz), uy = dy / Ls, uz = dz / Ls;
  const F = (p.mass.moment / 2) * Math.cos(th) / Math.abs(ty * uz - (t[1] - pz) * uy);
  return { top: t, sled, strut: F, pull: 2 * (F * uy + RIG.mu * F * uz) };
}

export function unitLineAt(b, p, up, psi, head, pz = RIG.unit.pUp) {
  const yz = (u, v) => unitYZ(p, b, psi, pz, u, v, up.q0, up.vp);
  const pv = yz(up.q0 + RIG.unit.pinA, up.vp), hk = yz(b.queenTop + 3, b.tieV[0] + 4);
  const cg = yz(up.mass.cgU, b.tieV[0] + 4);
  return up.mass.W * Math.abs(cg[0] - pv[0]) / lineArm(pv, hk, head);
}

// lowest point (z above the sill top) of a bent's unit members at swing angle psi
export function unitLowest(b, p, up, psi, members) {
  let lo = Infinity;
  for (const m of members) {
    const us = m.brace ? [m.a[1], m.b[1]] : [m.u0 - (m.tenonDown || 0), m.u1 + (m.tenonUp || 0)];
    const vs = [m.v0 ?? 3, m.v1 ?? 7];
    for (const u of us) for (const v of vs) lo = Math.min(lo, unitYZ(p, b, psi, RIG.unit.pUp, u, v, up.q0, up.vp)[1]);
  }
  return lo;
}

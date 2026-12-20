// Plans the raise for any number of bents: order, which way each lies, what lifts it, which
// members wait (the queen-and-collar unit when a bent lies too close to a standing one, and
// slab posts of bents lifted off a neighbour), the slide rig and the loads.
// Same rules and sums as the Python project (raise_bent_seq, slide_rig, tripod, middle_unit_swing).
import { PIN_U, massOf, UNIT_GROUPS } from './model.js?v=20261218q';
import { methodPlan } from './methods.js?v=20261218q';
import { findJoints } from './joints.js?v=20261218q';

export const RIG = {
  cantH: 10, pinUp: 10.5, pinDown: 5.0, hb: 12.0, cantY0: 14, mu: 0.15, cantMax: 192, margin: 4, setbackMax: 36,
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

function strutSearch(bent, s, yf, momentHalf, cantMax) {
  let best = null;
  const top = (th, ja) => bentYZ(yf, s, th, RIG.pinUp, PIN_U + ja, -3.5);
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
        const arm = Math.abs(ty * uz - (t[1] - RIG.pinUp) * uy);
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

// methods: { bentName: 'tripod' | 'quadrant' | 'axle' | 'counter' } for the end bents (default tripod)
export function plan(model, methods = {}) {
  const B = model.bents, n = B.length, order = standingOrder(n), warn = [];
  const standing = new Set(), queensUp = new Set(), P = {};
  for (const i of order) {
    const b = B[i];
    const s = i === n - 1 ? -1 : (i === 0 ? 1 : -1);
    const yLine = b.y + s * (b.vRange[0] + b.depth / 2);    // hinge face: plumb, the posts centre on the line
    const ahead = [...standing].filter(j => s * (B[j].y - b.y) > 0).sort((a, c) => s * (B[a].y - B[c].y));
    const nb = ahead.length ? ahead[0] : null;
    const clear0 = nb === null ? Infinity : Math.abs(B[nb].y - b.y) - b.depth / 2 - B[nb].depth / 2;
    const lift = (i === 0 || i === n - 1) ? 'tripod' : 'neighbour';
    const lifter = lift === 'neighbour' ? (nb ?? i - 1) : null;
    // An inside bent whose corner posts or tie are longer than the bay is clear is framed with its feet
    // set back from its line, into the bay behind it, by as much as it is short; once plumb it is
    // winched along the sills on its foot rigs to its line before the feet are cranked down.
    const top = m => (m.brace ? Math.max(m.a[1], m.b[1]) : m.u1 + (m.tenonUp || 0));
    const core = b.members.filter(m => m.kind === 'tie' || (m.kind === 'post' && m.role === 'corner'));
    const need = Math.max(...core.map(top)) + RIG.margin;
    const behind = [...standing].filter(j => s * (B[j].y - b.y) < 0).map(j => Math.abs(B[j].y - b.y) - b.depth / 2 - B[j].depth / 2);
    const room = Math.min(RIG.setbackMax, (behind.length ? Math.min(...behind) : 1e9) - b.depth - 12);
    const setback = lift === 'neighbour' && need > clear0 && need - clear0 <= room ? Math.ceil(need - clear0) : 0;
    const yf = yLine - s * setback, clear = clear0 + setback;
    // Raised with the bent: every piece that fits lying flat in the bay. The rest is phase 2, the
    // second part of the build (not worked out yet): pieces reaching too close to the standing bent
    // (often the queens and collar), an inside bent's slab posts, and braces into any of those.
    const ph2 = new Set(b.members.filter(m => top(m) + RIG.margin > clear || (lift === 'neighbour' && m.kind === 'post' && m.foot === 'slab')).map(m => m.id));
    for (const j of findJoints(b)) if (j.end && ph2.has(j.recv.id)) ph2.add(j.owner.id);
    const phase2 = b.members.filter(m => ph2.has(m.id)).map(m => m.id);
    const defer = b.members.some(m => ph2.has(m.id) && UNIT_GROUPS.includes(m.group)), late = [];
    if (b.tieU1 + RIG.margin > clear) warn.push(`${b.name}: its tie does not fit lying flat (${Math.round(clear)}" clear).`);
    const goes = b.members.filter(m => !ph2.has(m.id));
    const mass = massOf(goes);
    const cantMax = Math.min(RIG.cantMax, (isFinite(clear) ? clear : 1e9) - 2);
    const method = lift === 'tripod' ? (methods[b.name] || 'tripod') : 'neighbour';
    const mp = method === 'tripod' || method === 'neighbour' ? null : methodPlan(model, b, { s, yf }, method, goes);
    const strut = mp ? null : strutSearch(b, s, yf, mass.moment / 2, cantMax);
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
    const pivot = [yf, RIG.pinUp];
    for (let d = 0; d <= 25 && !mp; d++) {
      const th = d * D2R, hk = bentYZ(yf, s, th, RIG.pinUp, hookU, b.depth);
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
    P[i] = { i, s, yf, yLine, setback, lift, lifter, nb, clear, defer, late, phase2, mass, strut, hookU, head, tripod, cantMax, method, mp, blocked,
             cantLen: strut ? Math.min(cantMax, strut.sb + 14) : cantMax, tackle: mp ? mp.peak : tPeak };
    standing.add(i);
    if (b.hasQueens && !defer) queensUp.add(i);
  }
  const units = [];                                   // phase 2 (queens and collar etc.) is not worked out yet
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
  const hk = bentYZ(p.yf, p.s, th, RIG.pinUp, p.hookU, b.depth);
  return { hook: hk, T: p.mass.moment * Math.cos(th) / lineArm([p.yf, RIG.pinUp], hk, p.head) };
}

export function slideAt(b, p, th) {
  const st = p.strut, t = bentYZ(p.yf, p.s, th, RIG.pinUp, PIN_U + st.ja, -3.5);
  const sB = p.s * (t[0] - p.yf), dz = t[1] - RIG.hb;
  const sled = sB + Math.sqrt(Math.max(st.L * st.L - dz * dz, 0));
  const ty = -sB, dy = ty + sled, Ls = Math.hypot(dy, dz), uy = dy / Ls, uz = dz / Ls;
  const F = (p.mass.moment / 2) * Math.cos(th) / Math.abs(ty * uz - (t[1] - RIG.pinUp) * uy);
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

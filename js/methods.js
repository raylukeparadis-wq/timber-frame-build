// Raising methods for the end bents (the ones lifted from below, not off a standing bent), as
// worked out in the raising project. Each says where the bent turns, how it is pulled and what
// the pull is at each angle. The tripod-and-struts method is the planner's own (planner.js).
//   quadrant - a 36" quadrant on each side, centred on the foot-rig pin. Cables leave the bottom
//              of the quadrants and run inboard along the slab to one equalizing bar, then a 5:1
//              tackle to the winch, all anchored to eye plates in the slab. The bent turns on its
//              foot-rig pins, then cranks down 5-1/2" onto its tenons.
//   axle     - three separate axles, 54" above the slab and 18" inboard of the bent line: a 4" sch 80
//              centre axle in one capped saddle between the cheek plates of a split bracket on the
//              centre post, and a 5" sch 80 side axle each side in a capped saddle 22" inside the
//              outer door post's bracket. 44" quadrants on the outer brackets; cables leave their
//              bottoms 10" above the slab and run inboard to the equalizer and a 4:1 tackle to the
//              slab winch. Plumb, the feet hang 6" over their tenons; the post-foot collars lower them.
//   slide    - push struts on slab tracks: two 12 ft struts (4x4 x 1/4 steel tube) pinned to saddle
//              brackets strapped round the tie, 128" each side of centre (or just inside the corner
//              posts), their feet pinned to carriages in two C6 channel tracks bolted to the slab and
//              tied together by a crossbar; a 5:1 tackle pulls the crossbar toward a winch bolted to
//              the slab at the bent's feet, so the pull stays inside the track. The struts stand up and
//              push the tie; the bent turns on its foot-rig pins, stop blocks hold it at plumb, and
//              the foot rigs crank it down onto its tenons. Raised with its queens and collar on.
//   counter  - the axle rig plus the counterweight: a 6x10 timber arm, 8 ft, strapped to the centre
//              post's outer face, with a 48" drum platform centred 84" out from the axle and four
//              55-gallon drums of water standing on it, rigid with the bent. Filled before the raise,
//              drained as it rises to keep a light pull (about 130 lb) on the winch line; the arm tip
//              lands, empty, on a pad in a pit outside the door, the clamp pins come out, and the
//              winch takes the bent on to plumb.
// Bent-local: u up the post from the sill top, v through the bent. Pivot (uP, vP) at height pz above
// the sill top and at y = py. Angle th: 0 flat, 90 deg plumb. Moments in lb-in, pulls in lb.
import { PIN_U, massOf } from './model.js?v=20261222c';
import { RIG } from './planner.js?v=20261222c';

export const METHODS = {
  tripod: { label: 'Tripod and struts', short: 'tripod' },
  quadrant: { label: 'Quadrants and equalizer', short: 'quadrants', R: 36, purchase: 5 },
  // two-stage push: the struts push on the tie brackets to `sw` deg, the bent is locked there by a
  // holding strut on each corner post (hold.L long, hold.u up the post, to a slab eye plate), the push
  // struts are re-pinned `post` inches up the corner posts, and they push on to plumb
  slide: { label: 'Slide track: push struts on slab tracks', short: 'slide track', strut: 144, track: 4, mu: 0.05,
           purchase: 5, bx: 128, sw: 51, post: 48, cap: 2000, hold: { L: 144, u: 116 } },
  axle: { label: 'Axle rig', short: 'axle rig', R: 44, purchase: 4, axleZ: 54, inboard: 18, drop: 6 },
  counter: { label: 'Axle rig with counterweight', short: 'axle + counterweight', R: 44, purchase: 4, axleZ: 54,
             inboard: 18, drop: 6,
             // [weight lb, du, dv] about the axle; the water is scaled by its fill
             cw: { arm: [120, -60, 28], deck: [125, -84, 37], drums: [160, -84, 55], water: [1840, -84, 55] },
             tip: [-108, 23], keep: 130, pad: 24 },
};
export const METHOD_KEYS = Object.keys(METHODS);
const D2R = Math.PI / 180;

export function pivotOf(model, b, p, key) {
  const m = METHODS[key];
  if (!m.axleZ) return { uP: PIN_U, vP: 0, py: p.yf, pz0: RIG.pinUp, pz1: RIG.pinDown };
  const sill = model.building.sill, vc = (b.vRange[0] + b.vRange[1]) / 2, pz0 = m.axleZ - sill;
  // plumb, the bent's centre plane stands on its line with the axle `inboard` of it, and the feet
  // hang `drop` over the sill: u = 0 sits at pz - uP = drop
  return { uP: pz0 - m.drop, vP: vc - m.inboard, py: b.y + p.s * m.inboard, pz0, pz1: pz0 - m.drop };
}

const arm = (du, dv, th) => du * Math.cos(th) - dv * Math.sin(th);
export function momentAt(mass, piv, th) {
  return mass.W * arm(mass.cgU - piv.uP, mass.cgV - piv.vP, th);
}
// counterweight moment at angle th with a given weight of water (negative helps the lift)
function cwMoment(m, th, water) {
  const c = m.cw;
  return c.arm[0] * arm(c.arm[1], c.arm[2], th) + c.deck[0] * arm(c.deck[1], c.deck[2], th) +
         c.drums[0] * arm(c.drums[1], c.drums[2], th) + water * arm(c.water[1], c.water[2], th);
}

// Slide track at angle th: where the tie bracket is, where the carriages are, and the forces.
function slideAt(mp, th, stage) {
  const m = METHODS.slide, piv = mp.piv, s = mp.s;
  const two = stage === 2 || (stage === undefined && mp.bu2 != null && th > m.sw * D2R + 1e-9);
  const P = pivYZ(piv, s, th, piv.pz0, two ? mp.bu2 : mp.bu, two ? mp.bv2 : mp.bv), zt = mp.zTrack, dz = P[1] - zt;
  if (dz >= m.strut) return null;
  const dy = Math.sqrt(m.strut * m.strut - dz * dz), cy = P[0] + s * dy;     // carriage on the lie side, beyond the bracket
  const fy = -s * dy / m.strut, fz = dz / m.strut;                           // strut push on the tie, unit vector
  const ry = P[0] - piv.py, rz = P[1] - piv.pz0;
  const arm = Math.abs(ry * fz - rz * fy), M = Math.max(momentAt(mp.mass, piv, th), 0);
  const F = arm > 1e-6 ? M / arm : 0;                                         // both struts together
  const pull = F * (dy / m.strut) + m.mu * F * fz;
  return { P, cy, F, pull, winch: pull / m.purchase, out: s * (cy - piv.py), stage: two ? 2 : 1 };
}

// The pulls at angle th: quadrant line (both sides together), winch line, holdbacks past centre, water.
export function pullsAt(mp, th) {
  const m = METHODS[mp.key], d = th / D2R;
  if (m.strut) {
    const k = slideAt(mp, th) || { F: 0, pull: 0, winch: 0, out: 0, P: [0, 0], cy: 0 };
    return { M: momentAt(mp.mass, mp.piv, th), line: k.pull, hold: 0, winch: k.winch, water: 0, on: false, slide: k };
  }
  let M = momentAt(mp.mass, mp.piv, th), water = 0, on = false;
  if (m.cw && d < mp.land) {
    const k = Math.min(Math.floor(d), 89), f = d - k;
    water = mp.water[k] * (1 - f) + mp.water[k + 1] * f;
    M += cwMoment(m, th, water);
    on = true;
  }
  const line = Math.max(M, 0) / m.R, hold = Math.max(-M, 0) / m.R;
  return { M, line, hold, winch: line / m.purchase, water, on };
}

// Plan one end bent for a method other than the tripod.
export function methodPlan(model, b, p, key, goes) {
  const m = METHODS[key], piv = pivotOf(model, b, p, key), mass = massOf(goes);
  const vm = goes.reduce((a, g) => a + g.w * g.cg[2], 0);
  mass.cgV = mass.W ? vm / mass.W : 0;
  const mp = { key, piv, mass, R: m.R, purchase: m.purchase, land: 91, water: null, s: p.s };
  if (m.strut) {
    Object.assign(mp, { bu: (b.tieU0 + b.tieU1) / 2, bv: b.tieV[0] - 2, zTrack: -model.building.sill + m.track,
                        bx: Math.min(m.bx, b.postX - 20), bu2: m.post, bv2: b.vRange[0] - 2, sw: m.sw });
    // the post brackets go as low as they can (the shortest track) while stage 2 stays within `cap` per strut
    for (let u = m.post; u <= 96; u += 2) {
      mp.bu2 = u;
      let F = 0, ok = true;
      for (let d = m.sw; d <= 90; d += 1) { const k = slideAt(mp, d * D2R, 2); if (!k) { ok = false; break; } F = Math.max(F, k.F / 2); }
      if (ok && F <= m.cap) break;
    }
    // the holding strut at the switch: from hold.u up the corner post's lie-side face to a slab eye plate
    const th = m.sw * D2R, P = pivYZ(piv, p.s, th, piv.pz0, m.hold.u, b.vRange[0]), zs = -model.building.sill;
    const dy = Math.sqrt(Math.max(m.hold.L ** 2 - (P[1] - zs) ** 2, 0)), A = [P[0] + p.s * dy, zs];
    const f = [(A[0] - P[0]) / m.hold.L, (A[1] - P[1]) / m.hold.L], r = [P[0] - piv.py, P[1] - piv.pz0];
    const armH = Math.abs(r[0] * f[1] - r[1] * f[0]);
    mp.hold = { top: P, anchor: A, from: p.s * (A[0] - piv.py), load: Math.max(momentAt(mass, piv, th), 0) / 2 / armH };
  }
  if (m.cw) {
    // the arm tip lands when its underside reaches the pad, `pad` inches below the slab
    const sill = model.building.sill;
    for (let d = 0; d <= 90; d += 0.5) {
      const th = d * D2R, z = piv.pz0 + m.tip[0] * Math.sin(th) + m.tip[1] * Math.cos(th);
      if (z <= -sill - m.pad) { mp.land = d; break; }
    }
    // drain schedule: the water that keeps `keep` lb on the winch line, never more than full and
    // never refilled; empty by the landing
    const need = m.keep * m.purchase * m.R, full = m.cw.water[0];
    mp.water = [];
    let w = full;
    for (let d = 0; d <= 90; d++) {
      const th = d * D2R, per = arm(m.cw.water[1], m.cw.water[2], th);
      const want = (momentAt(mass, piv, th) + cwMoment(m, th, 0) - need) / -per;
      w = d >= mp.land ? 0 : Math.max(0, Math.min(w, want, full));
      mp.water.push(w);
    }
    mp.fill = mp.water[0];
    mp.drainFrom = mp.water.findIndex((x, k) => k > 0 && x < mp.water[0] - 1);
  }
  let peak = 0, holdPeak = 0, over = null, bare = 0;
  for (let d = 0; d <= 90; d += 1) {
    const q = pullsAt(mp, d * D2R);
    peak = Math.max(peak, q.line); holdPeak = Math.max(holdPeak, q.hold);
    bare = Math.max(bare, Math.max(momentAt(mass, piv, d * D2R), 0) / m.R);
    if (over === null && q.M < 0 && !q.on) over = d;
  }
  if (m.strut) {
    let thrust = 0, thrust2 = 0, outMax = 0, outMin = Infinity, reach = true;
    for (let d = 0; d <= 90; d += 0.5) {                     // only where a strut reaches: past it the next stage pushes
      const k = slideAt(mp, d * D2R);
      if (!k) { reach = false; continue; }
      if (k.stage === 2) thrust2 = Math.max(thrust2, k.F / 2); else thrust = Math.max(thrust, k.F / 2);
      outMax = Math.max(outMax, k.out); outMin = Math.min(outMin, k.out);
    }
    const k1 = slideAt(mp, m.sw * D2R, 1), k2 = slideAt(mp, m.sw * D2R, 2);
    return Object.assign(mp, { peak, holdPeak: 0, over: null, winchPeak: peak / m.purchase, thrust, thrust2, outMax, outMin, reach,
                               trackLen: outMax - outMin + 30, swOut: [k1 ? k1.out : 0, k2 ? k2.out : 0], swP: [k1 && k1.P, k2 && k2.P] });
  }
  return Object.assign(mp, { peak, holdPeak, over, winchPeak: peak / m.purchase, bareWinch: bare / m.purchase });
}

export function readout(mp, th) {
  const q = pullsAt(mp, th), m = METHODS[mp.key], lb = v => `${Math.round(v).toLocaleString()} lb`;
  const ang = `Angle ${(th / D2R).toFixed(0)}°`;
  if (q.slide) return `${ang}   carriages ${Math.round(q.slide.out)}" out   strut ≈ ${lb(q.slide.F / 2)} each   ` +
    `rope ≈ ${lb(q.line)}   winch (${m.purchase}:1) ≈ ${lb(q.winch)}`;
  const water = q.on ? `   water ${Math.round(q.water / 8.34)} gal` : '';
  if (q.hold > 0) return `${ang}${water}   past centre: ${q.on ? 'winch eases' : 'tail lines hold'} ≈ ${lb(q.hold)}`;
  return `${ang}${water}   quadrant line ≈ ${lb(q.line)}   winch (${m.purchase}:1) ≈ ${lb(q.winch)}`;
}

// Bent-local point -> world [y, z above the sill top] about a pivot.
export function pivYZ(piv, s, th, pz, u, v) {
  const du = u - piv.uP, dv = v - piv.vP, c = Math.cos(th), sn = Math.sin(th);
  return [piv.py + s * (du * c - dv * sn), pz + du * sn + dv * c];
}

// Does the end wall have a door opening at the centre for the counterweight arm and its pit?
export function centreOpen(model, b) {
  const w = model.building.walls || {}, end = b.index === 0 ? 'front' : 'back', v = w[end];
  if (v === false || v === undefined && end === 'front') return true;
  if (v === true || v === undefined) return false;
  return !v.some(([a, c]) => a < 24 && c > -24);
}

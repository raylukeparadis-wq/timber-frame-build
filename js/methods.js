// The two raising rigs. Each says where the bent turns, how it is pulled and the pull at each angle.
//   quadrant - a 36" quadrant on each side, centred on the foot-rig pin. Cables leave the bottom
//              of the quadrants and run along the slab on the lie side to one equalizing bar, then a 5:1
//              tackle to the winch, anchored to an eye plate in the slab (compact layout: the bar
//              starts 30" out, the plate 111" out). The bent turns on its foot-rig pins, then cranks
//              down 5-1/2" onto its tenons, its centre post's foot onto the slab.
//   axle     - three axles, 54" above the slab and 18" in from the bent line on the lie side, in capped
//              saddles: a 4" sch 80 centre axle in a split bracket on the centre post and a 5" sch 80 side
//              axle each side (at the outer door posts, or just inside the corner posts). 44" quadrants on
//              the outer brackets; cables 10" above the slab to the equalizer and a 4:1 tackle to the
//              slab winch (compact: the bar starts 18" out, the plate 111" out). Plumb, the feet hang 6" over their tenons and the post-foot
//              collars lower them, the centre post's foot onto the slab.
// Bent-local: u up the post from the sill top, v through the bent. Pivot (uP, vP) at height pz above
// the sill top and at y = py. Angle th: 0 flat, 90 deg plumb. Moments in lb-in, pulls in lb.
import { PIN_U, massOf } from './model.js?v=20261228a';
import { RIG } from './planner.js?v=20261228a';

export const METHODS = {
  quadrant: { label: 'Quadrants and equalizer', short: 'quadrants', letter: 'Q', R: 36, purchase: 5 },
  axle: { label: 'Axle rig', short: 'axle rig', letter: 'A', R: 44, purchase: 4, axleZ: 54, inboard: 18, drop: 6 },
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

// The pulls at angle th: quadrant line (both sides together), winch line, holdbacks past centre.
export function pullsAt(mp, th) {
  const m = METHODS[mp.key], M = momentAt(mp.mass, mp.piv, th);
  const line = Math.max(M, 0) / m.R, hold = Math.max(-M, 0) / m.R;
  return { M, line, hold, winch: line / m.purchase };
}

// Plan one bent for a rig; d0: the angle (deg) it starts from (a tilted bent starts at the tilt).
export function methodPlan(model, b, p, key, goes, d0 = 0) {
  const m = METHODS[key], piv = pivotOf(model, b, p, key), mass = massOf(goes);
  const vm = goes.reduce((a, g) => a + g.w * g.cg[2], 0);
  mass.cgV = mass.W ? vm / mass.W : 0;
  const mp = { key, piv, mass, R: m.R, purchase: m.purchase, s: p.s };
  let peak = 0, holdPeak = 0, over = null;
  for (let d = Math.round(d0); d <= 90; d += 1) {
    const q = pullsAt(mp, d * D2R);
    peak = Math.max(peak, q.line); holdPeak = Math.max(holdPeak, q.hold);
    if (over === null && q.M < 0) over = d;
  }
  return Object.assign(mp, { peak, holdPeak, over, d0, winchPeak: peak / m.purchase });
}

export function readout(mp, th) {
  const q = pullsAt(mp, th), m = METHODS[mp.key], lb = v => `${Math.round(v).toLocaleString()} lb`;
  const ang = `Angle ${(th / D2R).toFixed(0)}°`;
  if (q.hold > 0) return `${ang}   past centre: tail lines hold ≈ ${lb(q.hold)}`;
  return `${ang}   quadrant line ≈ ${lb(q.line)}   winch (${m.purchase}:1) ≈ ${lb(q.winch)}`;
}

// Bent-local point -> world [y, z above the sill top] about a pivot.
export function pivYZ(piv, s, th, pz, u, v) {
  const du = u - piv.uP, dv = v - piv.vP, c = Math.cos(th), sn = Math.sin(th);
  return [piv.py + s * (du * c - dv * sn), pz + du * sn + dv * c];
}

// Does the end wall have a door opening at the centre (room for a centre post's foot to swing)?
export function centreOpen(model, b) {
  const w = model.building.walls || {}, end = b.index === 0 ? 'front' : 'back', v = w[end];
  if (v === false || v === undefined && end === 'front') return true;
  if (v === true || v === undefined) return false;
  return !v.some(([a, c]) => a < 24 && c > -24);
}

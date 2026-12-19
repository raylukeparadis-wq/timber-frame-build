// Timeline steps for an end bent raised by the quadrant, axle or counterweight method
// (methods.js). The assembly steps between the rig step and the raise are the timeline's own.
import { METHODS, readout, centreOpen } from './methods.js?v=20261218q';
import { forwardPose } from './supports.js?v=20261218q';

const D2R = Math.PI / 180;
const ease = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const lb = v => `${Math.round(v).toLocaleString()} lb`;

export function methodRigStep(add, i, nm, p, model) {
  const mp = p.mp, m = METHODS[mp.key], piv = mp.piv;
  const note = m.strut
    ? `Foot rigs at the corner post feet; two C6 channel tracks bolted to the slab, ${Math.round(mp.outMax / 12)} ft of ` +
      `carriage travel; ${m.strut / 12} ft struts pinned to saddle brackets on the tie ${Math.round(mp.bx)}" each side of ` +
      `centre; crossbar; ${m.purchase}:1 tackle to the winch bolted to the slab at the bent's feet`
    : m.axleZ
    ? `Three axles ${m.axleZ}" above the slab, ${m.inboard}" inboard, in capped saddles; brackets on the posts; ` +
      `${m.R}" quadrants on the outer brackets; cables inboard along the slab to one equalizing bar and a ` +
      `${m.purchase}:1 tackle to the winch on its slab eye plate`
    : `Foot rigs at the corner post feet; ${m.R}" quadrants on both sides; cables inboard along the slab to one ` +
      `equalizing bar and a ${m.purchase}:1 tackle to the winch on its slab eye plate`;
  add.stg = 'R';
  add(i, `${nm} bent: ${m.label.toLowerCase()}`, note, 1.6, (s) => {
    s.rig = { i, method: mp.key, brackets: true, cw: false };
    Object.assign(s.bents[i], { th: 0, pz: piv.pz0, piv, carts: true, cartPose: forwardPose(model.bents[i]) });
  });
}

function wind(add, i, nm, mp, title, note, d0, d1, dur, extra) {
  add(i, `${nm} bent: ${title}`, note, dur, (s, t) => {
    const th = lerp(d0, d1, ease(t)) * D2R;
    s.bents[i].th = th;
    s.read = readout(mp, th);
    if (extra) extra(s, t);
  }, (s) => s.read);
}

export function methodRaiseSteps(add, i, nm, p, model) {
  const mp = p.mp, m = METHODS[mp.key], piv = mp.piv;
  const tail = mp.over != null ? `; tail lines take it past the balance point, about ${mp.over}°` : '';
  if (m.cw) {
    const gal = Math.round(mp.fill / 8.34), d0 = mp.drainFrom > 0 ? mp.drainFrom : Math.min(35, mp.land);
    const open = centreOpen(model, model.bents[i]) ? '' : ' (the end wall has no opening at the centre: the arm needs one, and a pit outside it)';
    add.stg = 'L';
    add(i, `${nm} bent: counterweight arm and drums on`, `6x10 arm strapped to the centre post's outer face, platform ` +
        `84" out from the axle, four drums filled to about ${gal} gal${open}`, 1.8, (s) => { s.rig.cw = true; });
    const peak = `peak winch line ≈ ${lb(mp.winchPeak)}, against ≈ ${lb(mp.bareWinch)} with no counterweight`;
    // a light bent needs draining from the start; a heavy one rises some way on full drums first
    const early = d0 < 5;
    if (!early) wind(add, i, nm, mp, `wind up to ${d0}°, drums full`, `The drums balance most of the bent; ${peak}`, 0, d0, 3);
    wind(add, i, nm, mp, `drain as it rises`, `Open the valves just enough to hold about ${m.keep} lb on the winch line; ` +
         `empty by the time the arm lands, at about ${Math.round(mp.land)}°` + (early ? `; ${peak}` : ''),
         early ? 0 : d0, mp.land - 0.01, early ? 5 : 3.5);
    add(i, `${nm} bent: the arm lands on its pad, empty`, 'Pull the clamp pins; the pad keeps the arm, the bent goes on without it',
        1.4, (s) => { s.bents[i].th = mp.land * D2R; s.read = readout(mp, mp.land * D2R); }, (s) => s.read);
    wind(add, i, nm, mp, 'winch on to plumb', `Quadrant line and winch${tail}`, mp.land, 90, 3.2);
  } else if (m.strut) {
    wind(add, i, nm, mp, 'winch the carriages in; the struts push the tie up', `Both carriages move together on the ` +
         `crossbar; peak rope ≈ ${lb(mp.peak)} at the start, winch ≈ ${lb(mp.winchPeak)}, strut ≈ ${lb(mp.thrust)} each; ` +
         'stop blocks hold it at plumb', 0, 90, 6);
  } else {
    wind(add, i, nm, mp, 'wind it up on the quadrants', `Both cables share the pull through the equalizing bar; ` +
         `peak line ≈ ${lb(mp.peak)}, winch ≈ ${lb(mp.winchPeak)}${tail}`, 0, 90, 6);
  }
  add.stg = 'D';
  if (m.axleZ) {
    add(i, `${nm} bent: plumb on the axles; brackets off`, `The feet hang ${m.drop}" over their tenons, ` +
        'held by the post-foot collars', 1.4, (s) => { s.rig.brackets = false; s.read = ''; });
    add(i, `${nm} bent: lower ${m.drop}" onto the tenons`, 'All the post-foot collars together, at the same rate', 2,
        (s, t) => { s.bents[i].pz = lerp(piv.pz0, piv.pz1, ease(t)); s.read = `Down ${(m.drop * ease(t)).toFixed(1)}" of ${m.drop}"`; },
        (s) => s.read);
  } else {
    const dz = piv.pz0 - piv.pz1;
    add(i, `${nm} bent: crank the feet down onto the tenons`, m.strut ? 'Both foot rigs together; then unpin the struts and roll the carriages back'
        : 'Both foot rigs together; collars bolted and lagged', 2,
        (s, t) => { s.bents[i].pz = lerp(piv.pz0, piv.pz1, ease(t)); s.read = `Down ${(dz * ease(t)).toFixed(1)}" of ${dz.toFixed(1)}"`; },
        (s) => s.read);
  }
}

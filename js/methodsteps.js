// Timeline steps for a bent raised by the quadrants or the axle rig (methods.js). The assembly steps
// between the rig step and the raise are the timeline's own.
import { METHODS, readout } from './methods.js?v=20261228a';
import { GEAR } from './planner.js?v=20261228a';
import { forwardPose } from './supports.js?v=20261228a';

const D2R = Math.PI / 180;
const ease = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const lb = v => `${Math.round(v).toLocaleString()} lb`;
const ftIn = v => { const r = Math.round(v); return `${Math.floor(r / 12)}′ ${r % 12}″`; };

export function methodRigStep(add, i, nm, p, model) {
  const mp = p.mp, m = METHODS[mp.key], piv = mp.piv, plate = ftIn(GEAR.plate[mp.key]);
  const note = (m.axleZ
    ? `Three axles ${m.axleZ}" above the slab, ${m.inboard}" in from the bent line, in capped saddles; brackets on the posts; ` +
      `${m.R}" quadrants on the outer brackets`
    : `Foot rigs at the corner post feet; ${m.R}" quadrants on both sides`) +
    `; cables along the slab to one equalizing bar ${GEAR.eq0[mp.key]}" out and a ${m.purchase}:1 tackle to the winch on its slab eye ` +
    `plate ${plate} out (compact layout, every anchor on the slab)` + (mp.snatch ? '; a 2-ton snatch block on the plate turns the winch line back, ' +
    'the winch bolted to the slab between the plate and the rig, 18" off the centre line' : '');
  add.stg = 'R';
  add(i, `${nm}: ${m.label.toLowerCase()}`, note, 1.6, (s) => {
    s.rig = { i, method: mp.key, brackets: true };
    Object.assign(s.bents[i], { th: 0, pz: piv.pz0, piv, carts: true, cartPose: forwardPose(model.bents[i]) });
  });
}

function wind(add, i, nm, mp, title, note, d0, d1, dur) {
  add(i, `${nm}: ${title}`, note, dur, (s, t) => {
    const th = lerp(d0, d1, ease(t)) * D2R;
    s.bents[i].th = th;
    s.read = readout(mp, th);
  }, (s) => s.read);
}

export function methodRaiseSteps(add, i, nm, p, model) {
  const mp = p.mp, m = METHODS[mp.key], piv = mp.piv, b = model.bents[i];
  const tail = mp.over != null ? `; tail lines anchored on the lie side take it past the balance point, about ${mp.over}°` : '';
  const slab = b.members.some(x => x.kind === 'post' && x.foot === 'slab');
  wind(add, i, nm, mp, `wind it up on the ${m.axleZ ? 'axles' : 'quadrants'}`, `Both cables share the pull through the equalizing bar; ` +
       `peak line ≈ ${lb(mp.peak)}, winch ≈ ${lb(mp.winchPeak)}${tail}` + (slab ? '; the centre post\'s foot swings down toward the slab' : ''), 0, 90, 6);
  add.stg = 'D';
  if (m.axleZ) {
    add(i, `${nm}: plumb on the axles; brackets off`, `The feet hang ${m.drop}" over their tenons, ` +
        'held by the post-foot collars', 1.4, (s) => { s.rig.brackets = false; s.read = ''; });
    add(i, `${nm}: lower ${m.drop}" onto the tenons`, 'All the post-foot collars together, at the same rate' +
        (slab ? ', the centre post onto the slab' : ''), 2,
        (s, t) => { s.bents[i].pz = lerp(piv.pz0, piv.pz1, ease(t)); s.read = `Down ${(m.drop * ease(t)).toFixed(1)}" of ${m.drop}"`; },
        (s) => s.read);
  } else {
    const dz = piv.pz0 - piv.pz1;
    add(i, `${nm}: crank the feet down onto the tenons`, 'Both foot rigs together' + (slab ? ', the centre post onto the slab' : '') +
        '; collars bolted and lagged', 2,
        (s, t) => { s.bents[i].pz = lerp(piv.pz0, piv.pz1, ease(t)); s.read = `Down ${(dz * ease(t)).toFixed(1)}" of ${dz.toFixed(1)}"`; },
        (s) => s.read);
  }
}

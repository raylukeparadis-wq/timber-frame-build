// An inside bent's king post goes on by hinge once the bent stands (and, where the queens and
// collar went up by the unit raise, once they are seated): a pivot shoe clamps the king post's
// foot with its pin 5" above the shoulder, the pin's carriage clamped on the collar 1/2" in front
// of its face and 5" above its top. The king post hangs foot-up in front of the collar, is swung
// 180 deg over the top on a light line from the bent beside it, then cranked down 5" so its 4"
// foot tenon drops into the collar mortise, and drawbore-pegged. It is held by tenon and peg until
// the ridge goes on.
import { RIG, bentYZ } from './planner.js?v=20261222c';

const ease = t => t * t * (3 - 2 * t);

// the king post's swing: local point (u, v) -> (u', v') in the bent, psi 0 standing, 180 hanging
// foot-up; lift above seated
export function hingeUV(b, psi, lift, u, v) {
  const k = b.kingpost, H = RIG.hinge, vp = hingeVP(b);
  const qu = k.u0 + H.pinA, pu = qu + lift, c = Math.cos(psi * Math.PI / 180), sn = Math.sin(psi * Math.PI / 180);
  return [pu + (u - qu) * c + (v - vp) * sn, vp - (u - qu) * sn + (v - vp) * c];
}
export const hingeVP = b => (b.collar ? b.collar.v0 : b.kingpost.v0) - 1;

export function addHinge(add, i, nm, b, p, model, B) {
  const k = b.kingpost, sill = model.building.sill, H = RIG.hinge;
  if (!k) return;
  const vc = (k.v0 + k.v1) / 2;
  const headAt = (psi, lift) => {                 // world point of the king post's top, the bent plumb on its line
    const [u, v] = hingeUV(b, psi, lift, k.u1, vc), yz = bentYZ(p.yLine, p.s, Math.PI / 2, RIG.pinDown, u, v);
    return [0, yz[0], sill + yz[1]];
  };
  const j = p.lifter ?? p.nb, L = j != null ? B[j] : null;
  const from = L ? [0, L.y, sill + (L.queenTop || L.tieU1) + 2] : null;
  const lbs = Math.round(k.w);
  add.stg = 'H';
  add(i, `${nm} bent: king post — pivot shoe and lifting cap on`, `Shoe clamped round the king post's foot, its pin ` +
      `${H.pinA}" above the shoulder; the pin's carriage clamped on the collar ½" in front of its face, ${H.lift}" above its ` +
      `top. The king post (≈ ${lbs} lb) hangs foot-up in front of the collar; cap with an eye on its top`, 1.6, (s) => {
    s.bents[i].kp = { psi: 180, lift: H.lift, show: true }; s.lines = [];
  });
  add(i, `${nm} bent: king post — swing it over the collar`, `A light line${L ? ` from ${L.name} bent` : ''} on the cap swings ` +
      'it out and over the top on the pin to plumb; its 4" foot tenon passes 1" above the collar', 3, (s, t) => {
    const psi = 180 * (1 - ease(t));
    s.bents[i].kp = { psi, lift: H.lift, show: true };
    s.lines = from ? [[from, headAt(psi, H.lift), 'rope']] : [];
    s.read = `Swing ${Math.round(180 - psi)}°   king post ≈ ${lbs} lb`;
  }, (s) => s.read);
  add(i, `${nm} bent: king post — cranked down onto its tenon`, `The carriage screws down ${H.lift}"; the 4" foot tenon ` +
      'drops into the collar mortise. Drawbore-pegged; shoe and cap off. Held by tenon and peg until the ridge is on', 1.8, (s, t) => {
    s.bents[i].kp = { psi: 0, lift: H.lift * (1 - ease(t)), show: true }; s.lines = [];
    s.read = `Down ${(H.lift * ease(t)).toFixed(1)}" of ${H.lift}"`;
  }, (s) => s.read);
}

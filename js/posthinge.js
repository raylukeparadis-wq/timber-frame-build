// Post hinges (H): the queens, collar and their braces (Q2), then the king post, go on once the bent stands
// (N7 steps 12–26, N9). A post hinge rides under the tie on four roller trolleys in two 1⅝" strut channels,
// so it rolls along the tie (5" of travel, a lock pin at home and at 5" out); its uprights carry a J slot.
// The post's foot is bolted between L-shaped side plates on a D-shaped pin 4½" above the tie top: the post
// hangs foot-up behind the tie (the side away from the bent's lie), swings 180° over the far side, and at
// plumb the pin's flats line up with the narrow slot so the post drops 4½" onto its tenon.
//   12 post hinges on, the right one rolled 5" out  13 left queen hung foot-up  14 right queen  15 braces into the collar on
//   the slab  16 collar up on two tackles from the tie  17 collar into the left queen  18 right hinge rolled
//   in and locked  19 pegged while hanging  20 swung up 180° and dropped 4½"  21 post hinges off
//   22 post hinge onto the collar  23 king post hung foot-up  24 swung 180°  25 dropped and pegged  26 off
import { pivYZ } from './methods.js?v=20261226b';
import { PH } from './tiltgeom.js?v=20261226b';
import { bentName, hingeMass } from './planner.js?v=20261226b';

const D2R = Math.PI / 180;
const ease = t => t * t * (3 - 2 * t);
const lb = v => `${Math.round(v).toLocaleString()} lb`;
const top = m => (m.brace ? Math.max(m.a[1], m.b[1]) : m.u1 + (m.tenonUp || 0));

// a point (u, v) turned by a about (pu, pv) then shifted du
const turn = (u, v, a, pu, pv, du) => [pu + (u - pu) * Math.cos(a) - (v - pv) * Math.sin(a) + du, pv + (u - pu) * Math.sin(a) + (v - pv) * Math.cos(a)];

export function addPostHinge(add, i, nm, b, p, model, B, n0) {
  const sill = model.building.sill, piv = p.mp.piv, s = p.s, H = new Set(p.H);
  const queens = b.members.filter(m => H.has(m.id) && m.kind === 'queen').sort((a, c) => a.x0 - c.x0);
  const collar = b.members.find(m => H.has(m.id) && m.kind === 'collar');
  const qbr = b.members.filter(m => H.has(m.id) && m.brace);
  const king = b.members.find(m => H.has(m.id) && m.kind === 'kingpost');
  const Wx = (x, u, v) => { const [y, z] = pivYZ(piv, s, Math.PI / 2, piv.pz1, u, v); return [x, y, sill + z]; };
  const put = (bs, m, a, pu, pv, du, dx = 0) => { bs.shown.add(m.id); bs.rot[m.id] = [a, pu, pv]; bs.slide[m.id] = [dx, du]; bs.drop[m.id] = 0; };
  const far = i - s >= 0 && i - s < B.length ? i - s : null, near = i + s >= 0 && i + s < B.length ? i + s : null;
  const headOf = (j, kp) => { if (j === null) return null; const o = B[j]; const t = kp && o.kingpost ? top(o.kingpost) : (o.queenTop || o.tieU1);
    return [0, o.y, sill + t + 2]; };
  let k = n0;
  const T = t => `${nm} — ${k++}. ${t}`;
  add.stg = 'H';
  if (queens.length) {
    const Pu = b.tieU1 + PH.pin, Pv = b.tieV[1] + PH.vOff, R = queens.at(-1), L = queens[0];
    const Q2 = [...queens, ...(collar ? [collar] : []), ...qbr], mQ = hingeMass(b, Q2.map(m => m.id));
    const right = m => m === R || (m.brace && Math.min(m.a[0], m.b[0]) > 0);
    const cLow = collar ? -(2 * Pu - collar.u1 + PH.drop + sill - 6) : 0;    // collar on the slab, hanging-side up
    const st0 = (st) => { st.bents[i].ph = st.bents[i].ph || { on: [false, false], roll: [0, 0], kp: false, kpOn: false }; return st.bents[i].ph; };
    add(i, T('Post hinges on; the right one rolled 5″ out'), `Two 1⅝″ strut channels lag-screwed under the tie at each queen, four roller ` +
        'trolleys in them carrying the carriage and its J-slot uprights; the right one\'s lock pin out, rolled 5″ outboard (about 3–5 lb to push) ' +
        'and pinned there, room for the collar tenon', 2, (st, t) => { const ph = st0(st); ph.on = [true, true]; ph.roll = [0, PH.roll * ease(Math.max(0, t * 2 - 1))]; });
    const hang = (q, k2) => add(i, T(`${k2 ? 'Right' : 'Left'} queen hung foot-up behind the tie`), `Side plates bolted to its foot, the D pin through them ` +
        `into the J slot; a hand tackle from ${far !== null ? `${bentName(B[far])}'s king post` : 'above'} hauls it up into its hinge. ≈ ${lb(q.w)}`, 2, (st, t) => {
      const bs = st.bents[i], du = PH.drop - 40 * (1 - ease(t));
      put(bs, q, Math.PI, Pu, Pv, du, q === R ? PH.roll : 0);
      const hd = headOf(far, true); st.lines = hd ? [[hd, Wx((q.x0 + q.x1) / 2 + (q === R ? PH.roll : 0), ...turn(q.u1, (q.v0 + q.v1) / 2, Math.PI, Pu, Pv, du)), 'rope']] : [];
    });
    queens.forEach((q, k2) => hang(q, k2));
    if (collar) {
      add(i, T('Braces into the collar on the slab'), 'Collar on blocks on the slab under the hanging queens, its braces driven into it, ' +
          'upside down like the queens', 1.8, (st, t) => {
        const bs = st.bents[i]; st.lines = []; put(bs, collar, Math.PI, Pu, Pv, PH.drop + cLow, PH.roll / 2);
        for (const m of qbr) put(bs, m, Math.PI, Pu, Pv, PH.drop + cLow - 8 * (1 - ease(t)), PH.roll / 2);
      });
      add(i, T('Collar up on two tackles from the tie'), `Two hand tackles from the tie pull the collar and braces (≈ ${lb(collar.w + qbr.reduce((a, m) => a + m.w, 0))}) ` +
          'up between the hanging queens', 2.6, (st, t) => {
        const bs = st.bents[i], du = PH.drop + cLow * (1 - ease(t));
        for (const m of [collar, ...qbr]) put(bs, m, Math.PI, Pu, Pv, du, PH.roll / 2);
        st.lines = queens.map(q => { const x = (q.x0 + q.x1) / 2 * 0.7; return [Wx(x, b.tieU0, (b.tieV[0] + b.tieV[1]) / 2), Wx(x, ...turn(collar.u1, (collar.v0 + collar.v1) / 2, Math.PI, Pu, Pv, du)), 'rope']; });
      });
      add(i, T('Collar into the left queen'), 'The collar tenon and the left brace tenon slide into the left queen (blue into yellow, green when seated)', 1.6, (st, t) => {
        const bs = st.bents[i], dx = PH.roll / 2 * (1 - ease(t));
        for (const m of [collar, ...qbr]) put(bs, m, Math.PI, Pu, Pv, PH.drop, right(m) ? 0 : dx);
        st.lines = []; st.hl = { i, ids: new Set([collar.id, L.id]), seated: t > 0.95 }; st.sup = { i, st: new Map(), stuck: null };
      });
    }
    add(i, T('Right post hinge rolled in and locked'), 'It rolls 5″ back on its trolleys; the right queen takes the collar and brace tenons; ' +
        'lock pin in at home', 1.8, (st, t) => {
      const bs = st.bents[i], r = PH.roll * (1 - ease(t)); st0(st).roll = [0, r];
      put(bs, R, Math.PI, Pu, Pv, PH.drop, r); for (const m of qbr) if (right(m)) put(bs, m, Math.PI, Pu, Pv, PH.drop, 0);
      st.hl = { i, ids: new Set([R.id, ...(collar ? [collar.id] : [])]), seated: t > 0.95 }; st.sup = { i, st: new Map(), stuck: null };
    });
    add(i, T('Pegged while hanging'), `Every Q2 joint drawbore-pegged with the queens hanging: ${2 * queens.length + 2 * qbr.length} pegs`, 1.4, (st) => { st.hl = null; st.sup = null; });
    const swingLine = (st, a) => {
      const cg = turn(mQ.cgU, (b.tieV[0] + b.tieV[1]) / 2, a, Pu, Pv, PH.drop), pin = [Pu + PH.drop, Pv];
      const hdF = headOf(far, true), hdN = headOf(near, false), useFar = a > 62 * D2R && hdF;
      const hd = useFar ? hdF : hdN || hdF, tipU = turn(Math.max(...queens.map(top)), (b.tieV[0] + b.tieV[1]) / 2, a, Pu, Pv, PH.drop);
      if (!hd) return '';
      const tw = Wx(0, ...tipU), pw = Wx(0, ...pin), cw = Wx(0, ...cg);
      const arm = Math.abs((tw[1] - hd[1]) * (pw[2] - hd[2]) - (tw[2] - hd[2]) * (pw[1] - hd[1])) / (Math.hypot(tw[1] - hd[1], tw[2] - hd[2]) || 1);
      const F = mQ.W * Math.abs(cw[1] - pw[1]) / Math.max(arm, 6);
      st.lines = queens.map(q => [hd, Wx((q.x0 + q.x1) / 2, ...tipU), 'rope']);
      return `Swing ${Math.round(180 - a / D2R)}°   ${useFar ? bentName(B[far]) : near !== null ? bentName(B[near]) : ''} lines ≈ ${lb(F / 2)} each   Q2 ≈ ${lb(mQ.W)}`;
    };
    add(i, T('Swung up 180° and dropped 4½″'), `${far !== null ? `${bentName(B[far], true)}'s king post line hauls Q2 up to about 28° past level, ` : ''}` +
        `${near !== null ? `then lines from ${bentName(B[near])}'s queen tops take it over to plumb` : 'then on to plumb'}; at plumb the D pins line up with ` +
        'the narrow slots and Q2 drops 4½″ onto the queen tenons', 4.5, (st, t) => {
      const bs = st.bents[i], up = Math.min(1, t / 0.8), a = Math.PI * (1 - ease(up)), du = PH.drop * (t > 0.8 ? 1 - ease((t - 0.8) / 0.2) : 1);
      for (const m of Q2) put(bs, m, a, Pu, Pv, du);
      st.read = t < 0.8 ? swingLine(st, a) : `Down ${(PH.drop - du).toFixed(1)}" of 4.5"`;
      if (t >= 0.8) st.lines = [];
    }, (st) => st.read);
    add(i, T('Post hinges off'), 'Side plates unbolted, pins out, the hinges rolled off the channels; channels unscrewed from the tie', 1.4, (st) => {
      st0(st).on = [false, false]; st.read = '';
    });
  }
  if (king) {
    const base = collar || b.members.find(m => m.kind === 'collar') || b.members.find(m => m.kind === 'tie');
    const Pu = base.u1 + PH.pin, Pv = base.v1 + PH.vOff;
    const hdF = headOf(far, true), hdN = headOf(near, true);
    add(i, T(`Post hinge onto the ${base.kind}`), `A post hinge clamped on the ${base.kind} at its centre, J slot up`, 1.4, (st) => {
      const ph = st.bents[i].ph = st.bents[i].ph || { on: [false, false], roll: [0, 0] }; ph.kp = true;
    });
    add(i, T('King post hung foot-up'), `Side plates bolted to its foot, the D pin into the slot; hauled up by a hand tackle. ≈ ${lb(king.w)}`, 2, (st, t) => {
      const bs = st.bents[i], du = PH.drop - 40 * (1 - ease(t)); put(bs, king, Math.PI, Pu, Pv, du);
      st.lines = hdF ? [[hdF, Wx(0, ...turn(top(king), (king.v0 + king.v1) / 2, Math.PI, Pu, Pv, du)), 'rope']] : [];
    });
    add(i, T('King post swung 180°'), `${hdF ? `${bentName(B[far], true)}'s king post line, ` : ''}${hdN ? `then ${bentName(B[near])}'s` : ''} — over the far side to plumb`, 3, (st, t) => {
      const bs = st.bents[i], a = Math.PI * (1 - ease(t)); put(bs, king, a, Pu, Pv, PH.drop);
      const hd = a > 62 * D2R ? hdF || hdN : hdN || hdF, tip = Wx(0, ...turn(top(king), (king.v0 + king.v1) / 2, a, Pu, Pv, PH.drop));
      st.lines = hd ? [[hd, tip, 'rope']] : [];
      st.read = `Swing ${Math.round(180 - a / D2R)}°   king post ≈ ${lb(king.w)}`;
    }, (st) => st.read);
    add(i, T(`King post dropped 4½″ into the ${base.kind} and pegged`), 'At plumb the D pin drops down the slot; the foot tenon goes into its mortise; drawbore-pegged', 1.6, (st, t) => {
      put(st.bents[i], king, 0, Pu, Pv, PH.drop * (1 - ease(t))); st.lines = []; st.read = `Down ${(PH.drop * ease(t)).toFixed(1)}" of 4.5"`;
    }, (st) => st.read);
    add(i, T('Post hinge off'), 'Held by tenon and peg until the ridge goes on', 1.2, (st) => { st.bents[i].ph.kp = false; st.read = ''; });
  }
  return k;
}

// The puzzle's order, replayed: what is on the frame, what is framed on the bench as a
// sub-assembly (Q1, Q2…), how each step went together and what holds the frame up after it.
// Steps: { t: 'place', id } a piece straight onto the frame; { t: 'sub', name, id } a piece onto
// the sub-assembly on the bench; { t: 'set', name } the whole sub-assembly into the frame (k: bench 0 or 1);
// { t: 'sup', supports } carts and blocks moved; { t: 'after', id, how } a piece that goes on after the bent
// stands: H post hinge, P push in, D drop on.
export const HOW = { H: 'post hinge', P: 'push in', D: 'drop on' };
import { moveCheck, dirWord, regionsOf, supportCheck, defaultSupports, supportChanges } from './asm-check.js?v=20261226b';

// ctx: { b, joints, front }
export function replay(steps, n, ctx) {
  const { b, joints } = ctx, placed = new Set(), jstate = new Map(), res = [];
  const benches = [{ name: null, set: new Set() }, { name: null, set: new Set() }];
  let sups = ctx.init || defaultSupports(b);                   // the bent's default layout
  const after = new Map();                                     // id -> H | U | P | D
  const mark = chk => { for (const r of chk.rows) jstate.set(joints.indexOf(r.j), chk.ok ? 'ok' : 'bad'); };
  const supAfter = () => {
    const regs = regionsOf(b, sups), sup = supportCheck(b, placed, joints, regs, ctx.front);
    return { sup, regs, red: [...sup.st].filter(([, v]) => v === 'none').map(([id]) => id) };
  };
  for (let i = 0; i < n; i++) {
    const s = steps[i];
    if (s.t === 'sup') { res.push({ t: 'sup', ch: supportChanges(sups, s.supports) }); sups = s.supports; continue; }
    if (s.t === 'after') { after.set(s.id, s.how); res.push({ t: 'after', id: s.id, how: s.how }); continue; }
    if (s.t === 'sub') {                                   // onto the bench: checked against the bench only
      const B = benches[s.k || 0];
      B.name = s.name;
      const chk = moveCheck(new Set([s.id]), B.set, joints);
      mark(chk); B.set.add(s.id);
      res.push({ t: 'sub', k: s.k || 0, name: s.name, id: s.id, chk });
      continue;
    }
    if (s.t === 'set') {                                   // the whole sub-assembly into the frame
      const B = benches[s.k || 0], ids = [...B.set], chk = moveCheck(new Set(ids), placed, joints);
      mark(chk); ids.forEach(id => placed.add(id)); B.set.clear();
      res.push({ t: 'set', k: s.k || 0, name: s.name, ids, chk, ...supAfter() });
      B.name = null;
      continue;
    }
    const chk = moveCheck(new Set([s.id]), placed, joints);
    mark(chk); placed.add(s.id);
    res.push({ t: 'place', id: s.id, chk, ...supAfter() });
  }
  const bench = new Set([...benches[0].set, ...benches[1].set]);          // everything on either bench
  const benchOf = id => benches.findIndex(B => B.set.has(id));
  return { placed, benches, bench, benchOf, jstate, res, sups, after };
}

const list = a => (a.length > 2 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a.join(' and '));

export function stepBody(r, names) {
  if (r.t === 'sup') return `Supports: ${r.ch.join(', ') || 'no change'}`;
  if (r.t === 'after') return `${names[r.id]} — after raising, by ${HOW[r.how] || r.how} (${r.how})`;
  const c = r.chk, onto = () => list([...new Set(c.rows.map(q => names[q.fixed.id]))]);
  const how = !c.ok ? "CAN'T GO IN: " + c.rows.map(q => `${names[q.fixed.id]} needs it to move ${q.opts.map(dirWord).join(' or ')}`).join('; ')
    : c.free ? null : `slides ${dirWord(c.vec)} ${c.dist}" onto ${onto()}`;
  let t;
  if (r.t === 'sub') t = `${r.name} on the bench: ${names[r.id]} — ${how || 'laid down first'}`;
  else if (r.t === 'set') t = `${r.name} set into the frame as one (${list(r.ids.map(id => names[id]))}) — ${how || 'set in place (nothing it joins is on yet)'}`;
  else t = `${names[r.id]} — ${how || 'set in place (nothing it joins is on yet)'}`;
  if (r.red && r.red.length) t += ` · NO SUPPORT: ${r.red.map(id => names[id]).join(', ')}`;
  return t;
}

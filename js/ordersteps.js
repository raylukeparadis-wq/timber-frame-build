// Building a bent in the order made in the bent assembly puzzle: each piece slides home the way
// the puzzle worked out, sub-assemblies are framed on a bench beside the bent (past its tie end)
// and then go into the frame as one, and the carts, blocks and foot rigs stand where they were put.
// The support check after each step is the puzzle's.
import { findJoints } from './joints.js?v=20261228a';
import { loadText } from './assembly.js?v=20261228a';
import { nameAll, regionsOf, supportCheck, defaultSupports, supportChanges } from './asm-check.js?v=20261228a';
import { replay, stepBody } from './asm-steps.js?v=20261228a';

const ease = t => t * t * (3 - 2 * t);

// add: the timeline's step adder; keep(m): pieces raised with the bent (not phase 2)
export function orderSteps(add, i, nm, b, keep, steps, front) {
  const joints = findJoints(b), names = nameAll(b, joints), byId = Object.fromEntries(b.members.map(m => [m.id, m]));
  const fits = s => s.t !== 'after' && (s.t === 'sup' || s.t === 'set' || (byId[s.id] && keep(byId[s.id])));
  const st = steps.filter(fits), skipped = steps.filter(s => !fits(s) && s.id).map(s => s.id);
  const R = replay(st, st.length, { b, joints, front });
  // a sub-assembly is framed just past the bent's tie end, clear of it (each one moved only as far
  // as it needs); one on bench 2 stands 48" higher, so both benches can be in use at once
  const lowU = m => (m.brace ? Math.min(m.a[1], m.b[1]) : m.u0 - (m.tenonDown || 0));
  const topU = Math.max(...b.members.map(m => (m.brace ? Math.max(m.a[1], m.b[1]) : m.u1 + (m.tenonUp || 0))));
  const groups = [], open = {};                     // each sub-assembly, in order: its pieces
  st.forEach((q, n) => {
    if (q.t === 'sub') { const k = q.k || 0; if (!open[k]) groups.push(open[k] = { k, ids: [], from: n }); open[k].ids.push(q.id); }
    if (q.t === 'set') open[q.k || 0] = null;
  });
  const groupAt = (k, n) => [...groups].reverse().find(g => g.k === k && g.from <= n);
  const bench = (k, n) => {
    const g = groupAt(k, n), lo = Math.min(...g.ids.map(id => lowU(byId[id])));
    return [0, topU + 12 - lo, k * 48];
  };
  let sups = defaultSupports(b), lastSup = null;
  const placed = new Set(), where = {};             // where: id -> bench k while it is on a bench
  R.res.forEach((r, n) => {
    const step = st[n], ids = r.t === 'set' ? r.ids : r.id ? [r.id] : [];
    if (r.t === 'sup') {
      sups = step.supports;
      const regs = regionsOf(b, sups), sup = supportCheck(b, placed, joints, regs, front), my = sups;
      add(i, `${nm} bent: carts and supports moved`, r.ch.join(', ') || 'no change', 1.1, (s) => {
        s.bents[i].carts = false; s.bents[i].asmSup = my; s.sup = { i, st: sup.st, stuck: null }; s.hl = null;
      }, () => loadText(sup, regs));
      lastSup = sup;
      return;
    }
    const c = r.chk, v = c.ok && c.vec ? [c.vec[0] * c.dist, c.vec[1] * c.dist, 0] : c.ok ? [0, 0, 36] : [0, 0, 24];
    const my = sups, bad = new Set(c.ok ? [] : ids);
    let title, apply;
    if (r.t === 'sub') {
      const B0 = bench(r.k, n);
      where[r.id] = r.k;
      title = `${nm} bent: ${names[r.id]} onto ${r.name} on bench ${r.k + 1}`;
      apply = (s, t) => {
        const k = 1 - ease(t), bs = s.bents[i];
        bs.shown.add(r.id); bs.slide[r.id] = [B0[0] + v[0] * k, B0[1] + v[1] * k]; bs.drop[r.id] = B0[2] + v[2] * k;
      };
    } else if (r.t === 'set') {
      const B0 = bench(r.k, n);
      ids.forEach(id => { delete where[id]; placed.add(id); });
      title = `${nm} bent: ${r.name} set into the frame as one`;
      apply = (s, t) => {                              // from the bench to where it starts, then home on its tenons
        const bs = s.bents[i], a = Math.min(t * 2, 1), h = Math.max(t * 2 - 1, 0), e = ease(a), f = 1 - ease(h);
        for (const id of ids) {
          bs.shown.add(id);
          bs.slide[id] = h > 0 ? [v[0] * f, v[1] * f] : [B0[0] + (v[0] - B0[0]) * e, B0[1] + (v[1] - B0[1]) * e];
          bs.drop[id] = h > 0 ? v[2] * f : B0[2] + (v[2] - B0[2]) * e;
        }
      };
    } else {
      placed.add(r.id);
      title = `${nm} bent: assemble — ${names[r.id]}`;
      apply = (s, t) => {
        const k = 1 - ease(t), bs = s.bents[i];
        bs.shown.add(r.id); bs.slide[r.id] = [v[0] * k, v[1] * k]; bs.drop[r.id] = v[2] * k;
      };
    }
    const sup = r.sup || lastSup, regs = r.regs || regionsOf(b, sups);
    if (r.sup) lastSup = r.sup;
    const red = r.red || [], w = ids.reduce((a, id) => a + byId[id].w, 0), set = new Set(ids);
    const note = `${stepBody(r, names)} · ${ids.length} piece${ids.length > 1 ? 's' : ''}, ≈ ${Math.round(w).toLocaleString()} lb`;
    add(i, title, note, r.t === 'set' ? 2.2 : 1.3, (s, t) => {
      apply(s, t);
      const bs = s.bents[i];
      bs.carts = false; bs.asmSup = my;
      s.sup = sup ? { i, st: sup.st, stuck: bad.size ? bad : null } : null; s.hl = { i, ids: set, seated: t > 0.97 };
    }, () => (sup ? loadText(sup, regs) : '') + (red.length ? '   ·   NO SUPPORT: ' + red.map(id => names[id]).join(', ') : '') +
             (bad.size ? "   ·   CAN'T GO IN THIS WAY" : ''));
    if (red.length || bad.size) add.last().issue = { i, ids: [...new Set([...red, ...bad])], txt: bad.size ? "can't go in this way" : 'no support under it' };   // P17
  });
  // pieces the order leaves out, or that are still on a bench: they are not raised with the bent
  const left = b.members.filter(m => keep(m) && !placed.has(m.id)).map(m => m.id);
  if (left.length || skipped.length) add(i, `${nm} bent: not in your assembly order`, `${left.map(id => names[id]).join(', ')}` +
      `${skipped.length ? ` (also left out: ${skipped.join(', ')}, not in this bent as the viewer has it)` : ''}. ` +
      'These are not put on before the raise; add them in the puzzle.', 1.4, (s) => {
    for (const id of Object.keys(where)) s.bents[i].shown.delete(id);
    s.sup = null; s.hl = null;
  });
  return { names };
}

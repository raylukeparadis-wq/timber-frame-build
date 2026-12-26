// The puzzle's "After raising" field: pieces that go on after the bent stands, each with its method
// (H post hinge, P push in, D drop on). The queens, collar and their braces (Q2) go on by H: framed
// hanging foot-up on two post hinges, then swung up together; the king post by H on the collar. Drag a piece onto the field, or tap a piece and then
// the field, and choose the method; only the methods that suit the piece are offered. The raising plan
// for the design and its rig says which pieces won't fit lying flat in this bent's bay: left on the
// frame, they flash red with the numbers. The order they go into the field is their order after raising.
import { plan, bentName } from './planner.js?v=20261226b';
import { UNIT_GROUPS } from './model.js?v=20261226b';
import { HOW } from './asm-steps.js?v=20261226b';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ftIn = v => { const r = Math.round(v); return `${Math.floor(r / 12)}′ ${r % 12}″`; };
const top = m => (m.brace ? Math.max(m.a[1], m.b[1]) : m.u1 + (m.tenonUp || 0));

// which pieces must go on after raising, and why
export function afterSetup(model, bi, rig) {
  try {
    const pl = plan(model, rig || 'quadrant'), p = pl.bents[bi], b = model.bents[bi];
    const must = new Set(p.H || []), why = new Map();
    for (const m of b.members) if (must.has(m.id))
      why.set(m.id, p.how === 'fullk' ? `within 4″ of ${bentName(model.bents[p.nb])} lying flat; by post hinge once the bents stand` : p.how === 'tilt' ? `framed tilted at ${p.th0}°, Q2 hanging on post hinges` : isFinite(p.clear) ? `${ftIn(top(m) + 4)} lying flat, ${ftIn(p.clear)} clear to ${bentName(model.bents[p.nb])}` : 'goes up after');
    // past the slab (a bent lying toward an open end): carts and posts on grade, cut to the underside of the bent
    const g = model.building.grade || {}, drop = (p.s < 0 ? g.front : g.back) || 0;
    const postH = model.building.sill + (p.mp ? p.mp.piv.pz0 : 10.5) + drop;
    return { must, why, clear: p.clear, order: pl.order.indexOf(bi) + 1, outside: p.outside || 0, postH, how: p.how, tilt: p.th0 };
  } catch (e) { return { must: new Set(), why: new Map(), clear: Infinity, order: 0, outside: 0, postH: 0, how: 'full' }; }
}

// the methods that suit a piece
export function methodsFor(m) {
  if (UNIT_GROUPS.includes(m.group)) return ['H'];
  if (m.kind === 'kingpost') return ['H'];
  if (m.kind === 'post') return ['P', 'H'];
  if (m.kind === 'tie' || m.kind === 'header' || m.kind === 'girt' || m.kind === 'collar') return ['D'];
  if (m.brace) return ['P'];
  return ['H', 'D'];
}

// the field's contents: the pieces in it in order, the picked piece's method buttons, and the red list
export function afterHtml(b, R, names, pick, AF, code) {
  const byId = Object.fromEntries(b.members.map(m => [m.id, m]));
  const list = R.res.map((r, i) => (r.t === 'after' ? `<li><code>${esc(code(i))}</code> ${esc(names[r.id])} — ${esc(HOW[r.how])} (${r.how})</li>` : '')).join('');
  const red = [...AF.must].filter(id => R.placed.has(id) || R.bench.has(id));
  const todo = [...AF.must].filter(id => !R.after.has(id) && !R.placed.has(id) && !R.bench.has(id));
  const pm = pick && byId[pick] && !R.after.has(pick) && !R.placed.has(pick) ? byId[pick] : null;
  return (pm ? `<p style="margin:0 0 6px">${esc(names[pm.id])} goes on after raising by: ` +
      methodsFor(pm).map(h => `<button data-how="${h}">${h} · ${HOW[h]}</button>`).join(' ') + '</p>'
      : '<p class="note" style="margin:0 0 6px">Drag a piece here, or tap a piece and then this field, to put it on after the bent stands.</p>') +
    (list ? `<ol class="after">${list}</ol>` : '') +
    (red.length ? `<p class="bad" style="margin:4px 0 0">Won't fit lying flat (flashing red): ${red.map(id => `${esc(names[id])} (${esc(AF.why.get(id))})`).join('; ')}. ` +
      'Take it off and put it in this field.</p>' : '') +
    (todo.length ? `<p class="note" style="margin:4px 0 0">Still to put here: ${todo.map(id => esc(names[id])).join(', ')}.</p>` : '') +
    (AF.how === 'tilt' ? `<p class="note" style="margin:4px 0 0"><b>Frame tilt:</b> this bent has no room to lie flat; its Q1 is framed tilted at ${AF.tilt}° ` +
      'against brackets on the bent ahead, in the build\'s fixed 26-step order (the viewer plays it; the Q1 order set here is not used). ' +
      'Its queens, collar and braces go in this field by H, framed hanging, then the king post by H.</p>' : '') +
    (AF.outside > 0 ? `<p class="note" style="margin:4px 0 0"><b>Outside:</b> lying flat this bent reaches ${ftIn(AF.outside)} past the slab. ` +
      `Supports there stand on grade: carts and posts cut to ${ftIn(AF.postH)} (grade to the underside of the bent). Anchors stay on the slab.</p>` : '');
}

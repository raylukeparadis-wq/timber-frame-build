// One bent's order file (punch list item 1): Gm_O_A1_YYMMDD_HHMM.json. It holds the bent's steps
// (with the support moves in them), its support layout, the bent/rig code and the fingerprint of
// its pieces. Only made once a raising apparatus is accepted in the designer, because the rig
// decides where the end bents are framed. The same file opens again here ("Open an order file")
// and pastes into the build viewer, which reads tf-order JSON.
import { sizeOf, bentCode, orderName, download } from './asm-names.js?v=20261228a';
import { rigOf } from './asm-designlink.js?v=20261228a';
import { fromExport } from './order.js?v=20261228a';

// the tf-order JSON of a bent (also what "Copy for the viewer (JSON)" copies)
export function orderJson({ model, raw, b, bi, steps, names, sig, setup }) {
  const rig = rigOf();
  return {
    format: 'tf-order', version: 1, design: model.name, bent: b.name, code: bentCode(rig, bi, model.bents.length),
    size: raw ? sizeOf(raw) : undefined, rig: rig || undefined, sig, saved: new Date().toISOString(), setup,
    steps: steps.map(s => (s.t === 'place' ? { place: s.id, name: names[s.id] } : s.t === 'sub' ? { bench: s.k || 0, assembly: s.name, place: s.id, name: names[s.id] }
      : s.t === 'set' ? { set: s.name, bench: s.k || 0 } : s.t === 'after' ? { after: s.id, how: s.how, name: names[s.id] } : { supports: s.supports })),
  };
}

// app: { $, state: () => ({ model, raw, b, bi, steps, names, sig, setup }), sigOf(bent), pickBent(i), take(steps, supports, label) }
export function orderFile(app) {
  const { $ } = app, say = t => { $('ofMsg').textContent = t; };
  const sync = () => {
    const ok = !!rigOf();
    $('saveOrder').disabled = !ok;
    $('ofNote').textContent = ok ? '' : 'Choose the raising apparatus in the designer first (Transfer to the build, step 2), then open the puzzle from there.';
  };
  $('saveOrder').onclick = () => {
    const st = app.state();
    if (!rigOf()) { sync(); return; }
    if (!st.steps.length) { say('Nothing placed on this bent yet.'); return; }
    const o = orderJson(st), name = orderName(o.size || 'x', o.code);
    try { download(name, JSON.stringify(o, null, 1)); say(`Saved ${name}.`); } catch (e) { say("This browser wouldn't save the file."); }
  };
  $('openOrder').onclick = () => $('orderIn').click();
  $('orderIn').onchange = async ev => {
    const f = ev.target.files[0]; ev.target.value = '';
    if (!f) return;
    try {
      const o = JSON.parse(await f.text()), st = app.state();
      const steps = fromExport(o);
      if (o.design !== st.model.name) throw new Error(`That order is for “${o.design}”, not this design.`);
      const i = st.model.bents.findIndex(bt => bt.name === o.bent);
      if (i < 0) throw new Error(`This design has no ${o.bent} bent.`);
      if (o.sig !== app.sigOf(st.model.bents[i])) throw new Error(`The ${o.bent} bent's pieces have changed since that order was made, so it can't be opened.`);
      app.pickBent(i);
      const last = [...steps].reverse().find(s => s.t === 'sup');
      app.take(steps, last ? last.supports : null, f.name);
    } catch (e) { say(e.message || 'That is not an order file from the puzzle.'); }
  };
  sync();
  return { sync };
}

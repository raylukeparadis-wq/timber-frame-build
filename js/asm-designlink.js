// The design's own bent setups and assembly orders (the designer keeps them in the design and
// sends them in the build link as payload.assembly), and handing changes back to the designer:
// "Copy for the designer" copies them as tf-assembly text to paste there; "Download design file"
// saves the whole design (payload.source) with them in it, to open in the designer.
let assembly = { setups: {}, orders: {} }, source = null;

export function setDesignAssembly(p) {
  const a = (p && p.assembly) || {};
  assembly = { setups: a.setups || {}, orders: a.orders || {} };
  source = p && p.source && p.source.format === 'timber-frame-barn-design' ? p.source : null;
  // the raising apparatus accepted in the designer: shown here, and kept in the design file this
  // page downloads (it is part of the design's settings) so the build animation raises with it
  const el = document.getElementById('raiseNote');
  if (el) el.innerHTML = p && RAISE_LABEL[p.raise] ? `Raising apparatus (from the design): <b>${RAISE_LABEL[p.raise]}</b>, front and back bents` :
    'No raising apparatus accepted in the design yet; choose one in the designer\'s “Transfer to the build”.';
}
const RAISE_LABEL = { tripod: 'Tripod and struts', quadrant: 'Quadrants and equalizer', slide: 'Slide track', axle: 'Axle rig', counter: 'Axle rig with counterweight' };
export const designSetup = bent => (Array.isArray(assembly.setups[bent]) && assembly.setups[bent].length ? JSON.parse(JSON.stringify(assembly.setups[bent])) : null);
export const designOrder = bent => assembly.orders[bent] || null;

const get = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };

// every bent's setup and order as they stand in this browser, falling back to the design's
function collect(model, bentSig) {
  const setups = {}, orders = {};
  for (const b of model.bents) {
    const own = get(`tfasm-sup:${model.name}:${b.name}`), sup = own && own.length ? own : designSetup(b.name);
    if (sup) setups[b.name] = sup;
    const o = get(`tfasm:${model.name}:${b.name}`), sig = bentSig(b);
    if (o && o.sig === sig && o.steps && o.steps.length) orders[b.name] = { steps: o.steps, sig };
    else if (designOrder(b.name) && designOrder(b.name).sig === sig) orders[b.name] = designOrder(b.name);
  }
  return { setups, orders };
}

// app: { $, model: () => model, bentSig, flashBtn, copy }
export function designLink(app) {
  const { $ } = app, say = t => { $('dlMsg').textContent = t; };
  $('copyDesigner').onclick = ev => {
    const model = app.model(), a = collect(model, app.bentSig);
    app.copy(JSON.stringify({ format: 'tf-assembly', version: 1, design: model.name, ...a }), ev.target);
    say(`Copied ${Object.keys(a.setups).length} bent setup(s) and ${Object.keys(a.orders).length} order(s). In the designer: File management, “Paste from the assembly puzzle”, then save the design.`);
  };
  $('downloadDesign').onclick = () => {
    if (!source) { say('This link came from an older designer and has no design in it: use “Copy for the designer” instead, or open the puzzle again from the designer.'); return; }
    const model = app.model(), a = collect(model, app.bentSig);
    const file = { ...source, saved: new Date().toISOString(), settings: { ...source.settings, asm: a } };
    try {
      const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }));
      const link = Object.assign(document.createElement('a'), { href: url, download: `barn-design-${model.name.replace(/[^\w]+/g, '-').toLowerCase()}.json` });
      document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
      say('Design file saved with these setups and orders. Open it in the designer (Open design file), or keep it in Drive.');
    } catch (e) { say('This browser wouldn’t save the file: use “Copy for the designer” instead.'); }
  };
  $('dlWhere').textContent = source ? '' : '(Download needs the puzzle opened from the designer’s “Assembly puzzle” button.)';
}

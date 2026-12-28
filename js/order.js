// Assembly orders made in the bent assembly puzzle (assemble.html), for the viewer to build to.
// The puzzle keeps each bent's order in this browser under tfasm:<design>:<bent>; on the same site
// the viewer reads it from there. An order copied out of the puzzle ("Copy for the viewer (JSON)")
// can be pasted in too; it is saved under the same key, so the puzzle then shows it as well.
// Steps, as the puzzle keeps them: { t: 'place', id } | { t: 'sub', k, name, id } | { t: 'set', k, name }
// | { t: 'sup', supports } | { t: 'after', id, how } (goes on after the bent stands: H, U, P or D).
const KEY = (design, bent) => `tfasm:${design}:${bent}`;
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
};

export const useOrders = () => store.get('tforder:use') !== '0';
export const setUseOrders = on => store.set('tforder:use', on ? '1' : '0');

// the copied-out JSON's steps, as the puzzle keeps them
export function fromExport(o) {
  if (!o || o.format !== 'tf-order' || !Array.isArray(o.steps)) throw new Error('That is not an order copied from the puzzle.');
  return o.steps.map(s => (s.set !== undefined ? { t: 'set', k: s.bench || 0, name: s.set }
    : s.supports ? { t: 'sup', supports: s.supports }
    : s.after !== undefined ? { t: 'after', id: s.after, how: s.how }
    : s.assembly !== undefined ? { t: 'sub', k: s.bench || 0, name: s.assembly, id: s.place }
    : { t: 'place', id: s.place }));
}

// { bent index: steps } for every bent of the design that has an order in this browser
import { bentSig } from './asm-check.js?v=20261228a';

// only orders made for the bent as it is now (same pieces); see bentSig
export function loadOrders(model) {
  const out = {};
  model.bents.forEach((b, i) => {
    try {
      const s = JSON.parse(store.get(KEY(model.name, b.name)) || 'null');
      if (s && Array.isArray(s.steps) && s.steps.some(q => q.t === 'place' || q.t === 'set') && s.sig === bentSig(b)) out[i] = s.steps;
    } catch (e) { /* not an order */ }
  });
  return out;
}

// { bent index: the raising apparatus the order was made under } for this browser's puzzle orders
export function orderRigs(model) {
  const out = {};
  model.bents.forEach((b, i) => { try { const s = JSON.parse(localStorage.getItem(KEY(model.name, b.name)) || 'null'); if (s && s.rig) out[i] = s.rig; } catch (e) { /* storage off */ } });
  return out;
}

// the orders that came in the design (payload.assembly), for bents whose pieces still match
export function designOrders(payload, model) {
  const out = {}, a = (payload && payload.assembly && payload.assembly.orders) || {};
  model.bents.forEach((b, i) => { const o = a[b.name]; if (o && Array.isArray(o.steps) && o.sig === bentSig(b)) out[i] = o.steps; });
  return out;
}

// save a pasted order where the puzzle keeps it; returns the bent's name
export function savePasted(model, text) {
  const o = JSON.parse(text), steps = fromExport(o);
  const b = model.bents.find(q => q.name === o.bent);
  if (!b) throw new Error(`This design has no ${o.bent} bent.`);
  let old = null;
  try { old = JSON.parse(store.get(KEY(model.name, b.name)) || 'null'); } catch (e) { old = null; }
  const last = [...steps].reverse().find(s => s.t === 'sup');
  const known = new Set(b.members.map(m => m.id)), bad = steps.filter(s => s.id && !known.has(s.id)).map(s => s.id);
  if (bad.length) throw new Error(`This order has pieces the ${b.name} bent doesn't have now (${bad.slice(0, 4).join(', ')}): make it again in the puzzle.`);
  if (o.sig && o.sig !== bentSig(b)) throw new Error(`This order was made before the design changed the ${b.name} bent: make it again in the puzzle.`);
  if (!store.set(KEY(model.name, b.name), JSON.stringify({ steps, supports: last ? last.supports : (old && old.supports) || [], off: (old && old.off) || {}, sig: bentSig(b), rig: o.rig || undefined })))
    throw new Error('This browser would not save it.');
  return b.name;
}

export function clearOrder(model, bentName) { try { localStorage.removeItem(KEY(model.name, bentName)); } catch (e) { /* storage off */ } }

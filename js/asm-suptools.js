// Carts, blocks and foot rigs in the bent assembly puzzle: new ones wait in the pieces tray
// (parked: they hold nothing) until dragged onto the frame; the chosen one turns 45° or is taken
// away; and each bent can keep its own default layout, saved when the supports are where you want
// them, which a new or reset bent starts from.
import { TYPES, defaultSupports } from './asm-check.js?v=20261218q';
import { designSetup } from './asm-designlink.js?v=20261218q';

const DKEY = (design, bent) => `tfasm-sup:${design}:${bent}`;
const clone = o => JSON.parse(JSON.stringify(o));

// the bent's default layout: as set in this browser, else the design's own setup, else the three
// carts in their home spots
export function homeSupports(design, b) {
  try { const s = JSON.parse(localStorage.getItem(DKEY(design, b.name)) || 'null'); if (Array.isArray(s) && s.length) return clone(s); } catch (e) { /* none */ }
  return designSetup(b.name) || defaultSupports(b);
}
export const hasOwnDefault = (design, b) => { try { return !!localStorage.getItem(DKEY(design, b.name)); } catch (e) { return false; } };

// a support below the frame's area is parked in the tray: it holds nothing
export const parkedAt = (u, ext) => u < ext.u0 - 4;

// app: { $, get: () => ({ model, b, ext, tray, supports, selSup }), set: ({ supports?, selSup? }), save, render, flashBtn, note }
export function supportTools(app) {
  const { $ } = app, chosen = () => { const g = app.get(); return g.supports.find(s => s.id === g.selSup); };
  const change = f => { const s = chosen(); if (s) { f(s); app.save(); app.render(); } };
  for (const [btn, type] of [['addCentre', 'centre'], ['addEnd', 'end'], ['addBlock', 'block'], ['addFoot', 'foot']]) {
    $(btn).onclick = () => {
      const { supports, ext, tray } = app.get(), n = supports.filter(s => s.type === type).length + 1;
      const parked = supports.filter(s => s.parked).length;
      // waiting in the tray's supports row, left to right
      const sp = { id: `${type}${Date.now() % 1e6}`, type, x: ext.x0 + 34 + (parked % 7) * 52, u: tray.parkU, ang: 0, label: `${TYPES[type].label} ${n}`, parked: true };
      app.set({ supports: [...supports, sp], selSup: sp.id });
      app.note(`${sp.label} is waiting in the tray. Drag it by its ✥ handle onto the frame to use it.`);
      app.save(); app.render();
    };
  }
  $('rotL').onclick = () => change(s => { s.ang += 45; });
  $('rotR').onclick = () => change(s => { s.ang -= 45; });
  $('armBtn').onclick = () => change(s => { s.arm = s.arm === false; });
  $('delSup').onclick = () => { const g = app.get(); app.set({ supports: g.supports.filter(s => s.id !== g.selSup), selSup: null }); app.save(); app.render(); };
  // this bent's default layout: the supports on the frame now (parked ones left out)
  $('supDefault').onclick = ev => {
    const { model, b, supports } = app.get(), on = supports.filter(s => !s.parked);
    try { localStorage.setItem(DKEY(model.name, b.name), JSON.stringify(on)); app.flashBtn(ev.target, 'Saved as default'); }
    catch (e) { app.flashBtn(ev.target, 'Not saved'); }
    app.note(`The ${b.name} bent now starts with these ${on.length} supports (Reset and a fresh start use them).`);
    app.render();
  };
  $('supHome').onclick = () => {
    const { model, b } = app.get();
    app.set({ supports: homeSupports(model.name, b), selSup: null });
    app.note(`Supports back to the ${b.name} bent's default.`);
    app.save(); app.render();
  };
}

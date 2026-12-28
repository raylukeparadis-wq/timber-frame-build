// The puzzle's saved progress, kept in this browser and named by step code (Save progress, Open, Delete).
import { listSaves, saveAs, dropSave, saveText } from './asm-saves.js?v=20261228a';

const clone = o => JSON.parse(JSON.stringify(o));

// $: getElementById; ctx(): the live state; take(o): put { steps, supports, off } on the bent
export function progress({ $, ctx, take }) {
  function render(pickLabel) {
    const { model, b } = ctx(), list = listSaves(model.name, b.name), sel = $('saves');
    sel.replaceChildren(...(list.length ? list : [null]).map(s => {
      const o = document.createElement('option'); o.value = s ? s.label : ''; o.textContent = s ? saveText(s) : 'No saves yet'; return o;
    }));
    if (pickLabel) sel.value = pickLabel;
    $('loadSave').disabled = $('dropSave').disabled = !list.length;
  }
  $('saveProg').onclick = ev => {
    const c = ctx(), n = c.viewAt ?? c.steps.length;        // looking back: save up to that step
    if (!n) { $('saveMsg').textContent = 'Nothing to save yet.'; return; }
    const label = c.code(n - 1), part = c.steps.slice(0, n);
    const ok = saveAs(c.model.name, c.b.name, label, { steps: part, supports: c.viewAt === null ? c.supports : c.R(n).sups, off: c.off, sig: c.sig });
    $('saveMsg').textContent = ok ? `Saved as ${label}.` : "This browser wouldn't save it.";
    render(label); c.flashBtn(ev.target, ok ? `Saved ${label}` : 'Not saved');
  };
  $('loadSave').onclick = () => {
    const c = ctx(), s = listSaves(c.model.name, c.b.name).find(q => q.label === $('saves').value);
    if (!s) return;
    if (s.sig !== c.sig) { $('saveMsg').textContent = `${s.label} was saved before the design changed this bent's pieces, so it can't be opened.`; return; }
    const steps = clone(s.steps), off = { ...clone(c.tray.off), ...s.off };
    take({ steps, supports: clone(s.supports), off });
    $('saveMsg').textContent = `Opened ${s.label}. Carry on from there; Save progress again to keep it.`;
  };
  $('dropSave').onclick = ev => {
    const c = ctx(), label = $('saves').value;
    if (!label) return;
    if (ev.target.dataset.armed !== label) { ev.target.dataset.armed = label; c.flashBtn(ev.target, `Tap again to delete ${label}`); setTimeout(() => { ev.target.dataset.armed = ''; }, 4000); return; }
    ev.target.dataset.armed = ''; dropSave(c.model.name, c.b.name, label); $('saveMsg').textContent = `Deleted ${label}.`; render();
  };
  return { render };
}

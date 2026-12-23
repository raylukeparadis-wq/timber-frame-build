// Saved progress for the bent assembly puzzle: a snapshot of a bent's order, named by the step
// code it was saved at (FP12, BP7…), kept in this browser beside the live order. Saving at the same
// code again replaces that save.
const LIST = (design, bent) => `tfasm-saves:${design}:${bent}`;
const get = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

// [{ label, n, at, steps, supports, off }], newest first
export function listSaves(design, bent) { return get(LIST(design, bent)) || []; }

export function saveAs(design, bent, label, data) {
  const list = listSaves(design, bent).filter(s => s.label !== label);
  list.unshift({ label, n: data.steps.length, at: new Date().toISOString(), ...JSON.parse(JSON.stringify(data)) });
  return put(LIST(design, bent), list);
}

export function dropSave(design, bent, label) {
  return put(LIST(design, bent), listSaves(design, bent).filter(s => s.label !== label));
}

// "FP12 · 12 steps · Dec 20, 7:41 AM"
export function saveText(s) {
  const d = new Date(s.at);
  return `${s.label} · ${s.n} step${s.n === 1 ? '' : 's'} · ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
}

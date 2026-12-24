// Bent assembly puzzle (assemble.html): put each timber onto the bent lying flat, by tapping it
// and then its dotted outline, or by dragging it close. It slides home the way its tenons let it;
// joints turn green when they close, red when the piece can't get in that way. Pieces can also be
// framed on a bench, below the pieces tray, as a sub-assembly (Q1, Q2…) and then set into the frame
// as one. Carts and blocks can be dragged and turned. The order is saved, listed step by step and
// can be copied out (text, or a tf-order JSON for the build viewer to use later).
import { buildModel } from './model.js?v=20261222c';
import { findJoints } from './joints.js?v=20261222c';
import { loadText } from './assembly.js?v=20261222c';
import { decodeLink, validate } from './payload.js?v=20261223b';
import { bentSig, fixJoints, nameAll, moveCheck, deadEnds, regionsOf, supportCheck, defaultSupports, supportChanges, TYPES } from './asm-check.js?v=20261222c';
import { replay, stepBody } from './asm-steps.js?v=20261222c';
import { withDoorTies, tiesOn, setTies, remember, remembered } from './asm-design.js?v=20261222c';
import { draw, extent, trayLayout, makeView, toBent } from './asm-draw.js?v=20261222c';
import { listSaves, saveAs, dropSave, saveText } from './asm-saves.js?v=20261222c';
import { supportTools, homeSupports, hasOwnDefault, parkedAt } from './asm-suptools.js?v=20261222c';
import { setDesignAssembly, designOrder, designLink, rigOf } from './asm-designlink.js?v=20261222c';
import { bentCode } from './asm-names.js?v=20261222c';
import { orderFile, orderJson } from './asm-orderfile.js?v=20261223c';
import { benchAt, benchCheck } from './asm-bench.js?v=20261222c';

const $ = id => document.getElementById(id);
const svg = $('svg'), view = makeView(svg);
const SNAP = 18;                                    // inches from its place that a dropped piece snaps in
const lb = v => `${Math.round(v).toLocaleString()} lb`;
const clone = o => JSON.parse(JSON.stringify(o));

let model, raw = null, bi = 0, b, joints, names, ext, tray, BD = 200;   // BD: one bench's height (the benches sit under the tray)
let steps = [], supports = [], off = {};           // the order built; live cart layout; loose pieces' offsets
let viewAt = null, drag = null, sdrag = null, pan = null, info = null, selSup = null, anim = null, pick = null, plan = null, note = null;
let benchOn = [false, false], flash = new Set(), pinch = null, adrag = null;   // adrag: a whole sub-assembly being dragged     // two benches, each its own sub-assembly
// bench k sits under the pieces tray (bench 1 first, bench 2 under it), so pieces are dragged down to it,
// never up over the frame; bdu(k) is how far it is moved from the frame (negative: below)
// Once every piece is on the frame or a bench the tray is put away, and the benches move up to
// sit right under the frame.
let trayGone = false;
const emptyTray = R => b.members.every(m => R.placed.has(m.id) || R.bench.has(m.id)) && !supports.some(s => s.parked);
const bdu = k => (trayGone ? ext.u0 : tray.bottom) - 12 - ext.u1 - k * (ext.u1 - ext.u0 + 12);
const trayFloor = () => (trayGone ? ext.u0 : tray.bottom);
const shownBenches = R => [0, 1].filter(k => benchOn[k] || R.benches[k].set.size);
const pointers = new Map();

const R_ = (n = steps.length) => replay(steps, n, { b, joints, front: bi === 0, init: homeSupports(model.name, b) });
// step codes: bent letter (F front, B back, 2, 3… inside) + P (puzzle) + step number, e.g. FP4
const bentLetter = () => (bi === 0 ? 'F' : bi === model.bents.length - 1 ? 'B' : String(bi + 1));
const code = i => `${bentLetter()}P${i + 1}`;
const stepText = (r, i) => `${code(i)}  ${stepBody(r, names)}`;
const bad = r => r.t !== 'sup' && (!r.chk.ok || (r.red && r.red.length));
// the name the next piece on bench k goes under: its assembly, else its box, else Q1, Q2…
function benchName(R, k) {
  if (R.benches[k].name) return R.benches[k].name;
  const typed = $(`qname${k}`).value.trim();
  if (typed) return typed;
  // Q1 is the door frame's name, so a queen, collar and queen brace unit starts at Q2
  const used = new Set([...steps.filter(s => s.name).map(s => s.name), R.benches[1 - k].name, $(`qname${1 - k}`).value.trim()]);
  const unit = pick && ['queens', 'collar', 'qbraces'].includes((b.members.find(m => m.id === pick) || {}).group);
  let q = unit ? 2 : 1; while (used.has(`Q${q}`)) q++;
  return `Q${q}`;
}

// ---- drawing ------------------------------------------------------------------------------
let queued = false;
// redraw on the next frame, or within 40 ms where frames are held back (some in-app browsers)
function render() {
  if (queued) return;
  queued = true;
  const go = () => { if (!queued) return; queued = false; try { paint(); } catch (e) { oops(e); } };
  requestAnimationFrame(go); setTimeout(go, 40);
}
function oops(e) { $('msg').textContent = `Something went wrong: ${e.message}. Tap Undo or reload.`; console.error(e); }

function paint() {
  const R = R_(viewAt ?? steps.length);
  const gone = emptyTray(R) && !drag;
  if (gone !== trayGone) { trayGone = gone; fit(); }
  const sups = viewAt === null ? supports : R.sups, regs = regionsOf(b, sups);
  const sup = supportCheck(b, R.placed, joints, regs, bi === 0), shown = shownBenches(R);
  const bsup = benchCheck(b, joints, R, sups, ext, bdu, shown);       // the benches' own supports and check
  for (const [id, v] of bsup.st) sup.st.set(id, v);
  sup.benchText = bsup.text;
  const dead = new Set(deadEnds(b, R.placed, joints).filter(id => !R.bench.has(id)));
  const offs = {};
  for (const m of b.members) offs[m.id] = R.placed.has(m.id) ? [0, 0] : R.bench.has(m.id) ? [0, bdu(R.benchOf(m.id))] : (viewAt === null ? off[m.id] : tray.off[m.id]);
  if (drag) offs[drag.id] = drag.off;
  if (adrag) for (const id of R.benches[adrag.k].set) offs[id] = adrag.off;
  if (anim) for (const id of anim.ids) offs[id] = anim.off;
  const stepNo = {};
  R.res.forEach((r, i) => { if (r.t === 'place' || r.t === 'sub') stepNo[r.id] = code(i); });
  draw(svg, { b, joints, ext, tray, trayGone, names, pick, stepNo, off: offs, placed: R.placed, bench: R.bench, benchOf: R.benchOf, bdu, shown,
              benchNames: [benchName(R, 0), benchName(R, 1)], st: sup.st, jstate: R.jstate, supports: sups, selSup, dead, info, flash,
              drag: drag && drag.moved ? { id: drag.id, near: drag.near } : null,
              adrag: adrag && adrag.moved ? { ids: [...R.benches[adrag.k].set], near: adrag.near, off: adrag.off, k: adrag.k } : null });
  panel(R, sup, regs, dead, shown);
}

function panel(R, sup, regs, dead, shown) {
  const benchShow = shown.length > 0, on = R.benches.filter(B => B.set.size).map(B => `${B.set.size} on the bench as ${B.name}`);
  $('count').textContent = `${R.placed.size} of ${b.members.length} pieces on the frame${on.length ? ', ' + on.join(', ') : ''}`;
  const lastRes = viewAt === null ? R.res[R.res.length - 1] : R.res[viewAt - 1], li0 = viewAt === null ? R.res.length - 1 : viewAt - 1;
  const st = $('status');
  st.className = 'status' + (lastRes && bad(lastRes) ? ' warn' : '');
  st.textContent = note ? note
    : adrag && adrag.moved ? (adrag.near ? `Let go: ${R.benches[adrag.k].name} goes into the frame as one` : `Drag ${R.benches[adrag.k].name} onto its outline on the frame`)
    : pick && !(drag && drag.moved) ? `${names[pick]} picked: tap its green outline on the frame${benchShow ? ' or on the bench' : ''} to put it there (tap the piece again to let go of it)`
    : drag && drag.moved ? (drag.near ? `Let go: ${names[drag.id]} snaps in` : `Drag ${names[drag.id]} close to its dashed outline`)
    : lastRes ? stepText(lastRes, li0) : 'Tap a timber, then tap its dotted outline on the frame to put it on. Or drag it there: it snaps in when close.';
  $('loads').textContent = (loadText(sup, regs) || '—') + (sup.benchText || '');
  const red = [...sup.st].filter(([, v]) => v === 'none').map(([id]) => names[id]);
  $('red').textContent = red.length ? `No support: ${red.join(', ')}` : '';
  $('dead').textContent = dead.size ? `Can't go in any more from here: ${[...dead].map(id => names[id]).join(', ')}` : '';
  // bench controls
  for (const k of [0, 1]) {
    const B = R.benches[k], nb = B.set.size;
    $(`benchBtn${k}`).textContent = `Bench ${k + 1}: ${benchOn[k] || nb ? 'shown' : 'hidden'}`;
    $(`benchBtn${k}`).classList.toggle('on', benchOn[k] || nb > 0);
    $(`qname${k}`).disabled = nb > 0;
    if (nb) $(`qname${k}`).value = B.name;
    $(`qname${k}`).placeholder = benchName(R, k);
    $(`setQ${k}`).hidden = !nb || viewAt !== null;
    $(`setQ${k}`).textContent = `Set ${B.name} into the frame`;
    $(`look${k}`).hidden = !(benchOn[k] || nb);
  }
  // the tapped piece
  if (info) {
    const m = b.members.find(q => q.id === info), here = id => R.placed.has(id) || R.bench.has(id);
    const bk = R.benchOf(m.id);
    const js = joints.filter(j => j.owner === m || j.recv === m).map(j => {
      const other = j.owner === m ? j.recv : j.owner, k = joints.indexOf(j);
      const state = here(m.id) && here(other.id) && R.jstate.has(k) ? (R.jstate.get(k) === 'bad' ? "can't close" : 'joined') : 'open';
      return `${j.owner === m ? 'its tenon into' : 'takes the tenon of'} ${names[other.id]} (${state})`;
    });
    const where = R.placed.has(m.id) ? ` · ${({ rest: 'resting on a support', span: 'held by its joints', two: 'held by two people', none: 'NOTHING UNDER IT' })[sup.st.get(m.id)]}`
      : bk >= 0 ? ` · on bench ${bk + 1} in ${R.benches[bk].name}` : '';
    $('info').innerHTML = `<b>${names[m.id]}</b> · ${lb(m.w)}${where}<br>${js.join('<br>') || 'no joints'}`;
  } else $('info').textContent = 'Tap a piece to see its joints.';
  // supports
  const sp = supports.find(s => s.id === selSup);
  $('suptools').hidden = !sp || viewAt !== null;
  if (sp) $('supname').textContent = `${sp.label} · ${Math.round(sp.ang)}°${sp.type === 'end' ? (sp.arm === false ? ' · no outrigger' : ' · outrigger on') : ''}`;
  $('armBtn').hidden = !sp || sp.type !== 'end';
  // steps
  const ol = $('steps');
  ol.replaceChildren(...R.res.map((r, i) => {
    const li = document.createElement('li'), b0 = document.createElement('b');
    b0.textContent = code(i) + ' ';
    li.append(b0, stepBody(r, names));
    li.className = r.t === 'sup' ? 'supstep' : !r.chk.ok ? 'conflict' : r.red && r.red.length ? 'nosup' : r.t === 'sub' ? 'benchstep' : '';
    if (viewAt === i + 1) li.classList.add('here');
    li.onclick = () => { viewAt = i + 1 === steps.length ? null : i + 1; info = null; render(); };
    return li;
  }));
  if (viewAt !== null) for (let i = viewAt; i < steps.length; i++) {
    const li = document.createElement('li'); li.className = 'later'; li.textContent = '(later step)';
    li.onclick = () => { viewAt = i + 1 === steps.length ? null : i + 1; render(); };
    ol.appendChild(li);
  }
  $('latest').hidden = viewAt === null;
  $('viewing').textContent = viewAt === null ? '' : `Looking at step ${viewAt} of ${steps.length}. Pieces can't be moved while looking back.`;
}

// ---- placing --------------------------------------------------------------------------------
// where: 'frame' | 'bench0' | 'bench1'; at: the step's old index when a piece taken off goes back the same way
function place(id, where, at) {
  const R = R_(), k = where === 'frame' ? -1 : +where.slice(5);
  const step = k >= 0 ? { t: 'sub', k, name: benchName(R, k), id } : { t: 'place', id };
  if (at == null) {
    if (!steps.length || supportChanges(R.sups, supports).length) steps.push({ t: 'sup', supports: clone(supports) });   // an order starts with its layout
    steps.push(step);
  } else steps.splice(at, 0, step);
  const Rb = R_(steps.indexOf(step));
  const chk = moveCheck(new Set([id]), k >= 0 ? Rb.benches[k].set : Rb.placed, joints);
  const T = k >= 0 ? [0, bdu(k)] : [0, 0];
  // slide in: from where it was dropped (or lay), to where it starts, then home along its tenons
  const from = drag ? drag.off : (off[id] || [0, 0]);
  off[id] = [0, 0]; pick = null;
  const legs = chk.ok && chk.vec ? [from, [T[0] - chk.vec[0] * chk.dist, T[1] - chk.vec[1] * chk.dist], T] : [from, T];
  if (!chk.ok) blink([id, ...chk.rows.map(r => r.fixed.id)]);
  animate([id], legs);
  save();
}

// the whole sub-assembly on bench k goes into the frame as one
function setAssembly(k, from) {
  const R = R_(), B = R.benches[k];
  if (!B.set.size || viewAt !== null) return;
  if (!steps.length || supportChanges(R.sups, supports).length) steps.push({ t: 'sup', supports: clone(supports) });
  steps.push({ t: 'set', k, name: B.name });
  const ids = [...B.set], chk = moveCheck(new Set(ids), R.placed, joints), D = from || [0, bdu(k)];
  const legs = chk.ok && chk.vec ? [D, [-chk.vec[0] * chk.dist, -chk.vec[1] * chk.dist], [0, 0]] : [D, [0, 0]];
  if (!chk.ok) blink([...ids, ...chk.rows.map(r => r.fixed.id)]);
  benchOn[k] = false; $(`qname${k}`).value = '';
  animate(ids, legs);
  save(); fit();
}

function blink(ids) { flash = new Set(ids); setTimeout(() => { flash = new Set(); render(); }, 2400); }

// the slide in, on a timer so it always finishes (frames can be held back in some in-app browsers)
function animate(ids, legs) {
  const t0 = performance.now(), per = 260, total = per * (legs.length - 1);
  const me = anim = { ids, off: legs[0] };
  const tick = () => {
    if (anim !== me) return;
    const t = Math.min((performance.now() - t0) / per, legs.length - 1);
    const k = Math.min(Math.floor(t), legs.length - 2), f = Math.min(t - k, 1), e = f * f * (3 - 2 * f);
    const a = legs[k], c = legs[k + 1];
    me.off = [a[0] + (c[0] - a[0]) * e, a[1] + (c[1] - a[1]) * e];
    if (t >= legs.length - 1) { anim = null; render(); return; }
    render(); setTimeout(tick, 30);
  };
  tick();
  setTimeout(() => { if (anim === me) { anim = null; render(); } }, total + 400);
}

// ---- pointer: pieces, outlines, supports, pan, pinch ----------------------------------------------
svg.addEventListener('pointerdown', ev => { try { down(ev); } catch (e) { reset(); oops(e); } });
function reset() { if (drag) cancelDrag(); drag = sdrag = pan = plan = pinch = adrag = null; pointers.clear(); render(); }
function down(ev) {
  note = null;
  if (anim) anim = null;                                       // a tap during a slide-in finishes it at once
  if (ev.isPrimary) { pointers.clear(); pinch = null; }        // a new touch: forget any finger whose lift was missed
  pointers.set(ev.pointerId, [ev.clientX, ev.clientY]);
  svg.setPointerCapture(ev.pointerId);
  if (pointers.size === 2) {                                   // two fingers: pinch to zoom
    if (drag) cancelDrag();
    sdrag = null; pan = null;
    const [p, q] = [...pointers.values()];
    pinch = { d: Math.hypot(p[0] - q[0], p[1] - q[1]) };
    return;
  }
  const t = ev.target.closest && ev.target.closest('[data-id],[data-sup],[data-plan],[data-rot],[data-asm]'), p = toBent(svg, ev);
  if (viewAt === null && t && t.dataset.asm) {                 // ✥ handle: drag the whole sub-assembly
    const k = +t.dataset.asm;
    adrag = { k, start: p, off0: [0, bdu(k)], off: [0, bdu(k)], moved: false, near: false };
    render(); return;
  }
  if (viewAt === null && t && t.dataset.rot) {                 // ⟲ ⟳ knob: turn the chosen cart 45°
    const sp = supports.find(s => s.id === selSup);
    if (sp) { sp.ang = ((sp.ang + (t.dataset.rot === 'ccw' ? 45 : -45)) % 360 + 360) % 360; if (sp.ang > 180) sp.ang -= 360; save(); render(); }
    pointers.delete(ev.pointerId); return;
  }
  if (viewAt === null && t && t.dataset.plan) { plan = { id: t.dataset.plan, where: t.dataset.where }; pan = { x: ev.clientX, y: ev.clientY, moved: false }; return; }
  if (viewAt === null && t && t.dataset.id) {
    const id = t.dataset.id, R = R_();
    if (R.placed.has(id) && !steps.some(s => s.t === 'place' && s.id === id)) {   // part of a set sub-assembly: stays
      info = id; pan = { x: ev.clientX, y: ev.clientY, moved: false }; render(); return;
    }
    const at = steps.findIndex(s => (s.t === 'place' || s.t === 'sub') && s.id === id);
    const kind = at >= 0 ? steps[at].t : null, bk = kind === 'sub' ? (steps[at].k || 0) : -1;
    if (at >= 0) steps.splice(at, 1);
    const o0 = kind === 'place' ? [0, 0] : kind === 'sub' ? [0, bdu(bk)] : off[id];
    drag = { id, start: p, off0: o0, off: o0, moved: false, at: at >= 0 ? at : null, kind, bk, near: at >= 0 };
    info = id;
  } else if (viewAt === null && t && t.dataset.sup) {
    selSup = t.dataset.sup;
    const sp = supports.find(s => s.id === selSup);
    sdrag = { sp, start: p, x0: sp.x, u0: sp.u, moved: false };
  } else pan = { x: ev.clientX, y: ev.clientY, moved: false };
  render();
}

// which target a dragged piece is close to: 'frame', 'bench0', 'bench1' or null
function nearTo(o) {
  if (Math.hypot(o[0], o[1]) <= SNAP) return 'frame';
  for (const k of shownBenches(R_())) if (Math.hypot(o[0], o[1] - bdu(k)) <= SNAP) return `bench${k}`;
  return null;
}

svg.addEventListener('pointermove', ev => {
  if (!pointers.has(ev.pointerId)) return;
  pointers.set(ev.pointerId, [ev.clientX, ev.clientY]);
  if (pinch && pointers.size === 2) {
    const [p, q] = [...pointers.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (d > 0 && pinch.d > 0) view.zoom(pinch.d / d);
    pinch.d = d;
    return;
  }
  const p = toBent(svg, ev);
  if (adrag) {
    adrag.off = [adrag.off0[0] + p[0] - adrag.start[0], adrag.off0[1] + p[1] - adrag.start[1]];
    if (Math.hypot(p[0] - adrag.start[0], p[1] - adrag.start[1]) > 2) adrag.moved = true;
    adrag.near = Math.hypot(adrag.off[0], adrag.off[1]) <= SNAP;
    render();
  } else if (drag) {
    drag.off = [drag.off0[0] + p[0] - drag.start[0], drag.off0[1] + p[1] - drag.start[1]];
    if (Math.hypot(p[0] - drag.start[0], p[1] - drag.start[1]) > 2) drag.moved = true;
    drag.near = !!nearTo(drag.off);
    render();
  } else if (sdrag) {
    sdrag.sp.x = Math.round(sdrag.x0 + p[0] - sdrag.start[0]); sdrag.sp.u = Math.round(sdrag.u0 + p[1] - sdrag.start[1]);
    sdrag.moved = true;
    render();
  } else if (pan) {
    const vb = view.get(), k = vb.w / svg.clientWidth;
    view.pan((ev.clientX - pan.x) * k, (ev.clientY - pan.y) * k);
    pan.x = ev.clientX; pan.y = ev.clientY; pan.moved = true;
  }
});

function cancelDrag() {
  if (drag && drag.at !== null) steps.splice(drag.at, 0, drag.kind === 'sub' ? { t: 'sub', k: drag.bk, name: benchName(R_(drag.at), drag.bk), id: drag.id } : { t: 'place', id: drag.id });
  drag = null;
}

function up(ev) {
  pointers.delete(ev.pointerId);
  if (pinch) { if (pointers.size < 2) pinch = null; return; }
  if (drag) {
    const d = drag, where = d.moved ? nearTo(d.off) : null;
    if (!d.moved) { cancelDrag(); if (d.at === null) pick = pick === d.id ? null : d.id; }
    else if (where) { place(d.id, where, where === (d.kind === 'sub' ? `bench${d.bk}` : 'frame') ? d.at : null); drag = null; }
    else { off[d.id] = d.off; drag = null; save(); }
  }
  if (sdrag) { sdrag.sp.parked = parkedAt(sdrag.sp.u, ext) && benchAt(sdrag.sp.u, ext, bdu, shownBenches(R_())) < 0; sdrag = null; save(); }   // in the tray: parked; on a bench: holds the bench
  if (adrag) {                                        // a whole sub-assembly let go: in if close, else back to its bench
    const a = adrag; adrag = null;
    if (a.moved && a.near) setAssembly(a.k, a.off);
    render(); return;
  }
  if (plan && pan && !pan.moved) {                    // tapped an outline
    if (pick === plan.id) place(pick, plan.where || 'frame');
    else if (pick) note = `That outline is the ${names[plan.id]}. ${names[pick]} goes in the green outline.`;
    else info = plan.id;
    plan = null; pan = null; render(); return;
  }
  plan = null;
  if (pan && !pan.moved) { selSup = null; if (!info || !R_().placed.has(info)) info = null; }
  pan = null;
  render();
}
const safeUp = ev => { try { up(ev); } catch (e) { reset(); oops(e); } };
svg.addEventListener('pointerup', safeUp);
svg.addEventListener('pointercancel', safeUp);
svg.addEventListener('lostpointercapture', ev => { if (pointers.has(ev.pointerId)) safeUp(ev); });
svg.addEventListener('wheel', ev => { ev.preventDefault(); view.zoom(ev.deltaY > 0 ? 1.12 : 1 / 1.12); }, { passive: false });

// ---- tools ----------------------------------------------------------------------------------
$('zin').onclick = () => view.zoom(1 / 1.3);
$('zout').onclick = () => view.zoom(1.3);
$('zfit').onclick = fit;
function fit() { const sh = b ? shownBenches(R_()) : []; view.fit(ext.x0, ext.x1, sh.length ? ext.u0 + bdu(Math.max(...sh)) - 6 : trayFloor(), ext.u1); }
for (const k of [0, 1]) {
  $(`benchBtn${k}`).onclick = () => { if (!R_().benches[k].set.size) benchOn[k] = !benchOn[k]; fit(); render(); };
  $(`setQ${k}`).onclick = () => setAssembly(k);
  $(`qname${k}`).oninput = () => render();
  $(`look${k}`).onclick = () => view.fit(ext.x0, ext.x1, ext.u0 + bdu(k) - 6, ext.u1 + bdu(k) + 6);   // zoom to bench k
}
// top-bar shortcut: show the next hidden bench (bench 1, then bench 2) and zoom to it
$('benchTop').onclick = () => {
  const R = R_(), k = [0, 1].find(q => !benchOn[q] && !R.benches[q].set.size);
  if (k === undefined) { $('look0').click(); return; }
  benchOn[k] = true; render(); view.fit(ext.x0, ext.x1, ext.u0 + bdu(k) - 6, ext.u1 + bdu(k) + 6);
  note = `Bench ${k + 1} is open below the pieces tray. Tap a timber, then its green outline on the bench. Drag the ✥ handle onto the frame when it's done; "View frame" or Fit shows everything.`;
  render();
};
$('lookF').onclick = () => view.fit(ext.x0, ext.x1, trayFloor(), ext.u1);

designLink({ $, model: () => model, bentSig, flashBtn: (...a) => flashBtn(...a), copy: (...a) => copy(...a) });
supportTools({ $, get: () => ({ model, b, ext, tray, supports, selSup }), save, render, flashBtn: (...a) => flashBtn(...a),
  set: o => { if (o.supports) supports = o.supports; if ('selSup' in o) selSup = o.selSup; }, note: t => { note = t; } });
$('latest').onclick = () => { viewAt = null; render(); };
$('undo').onclick = () => {
  reset(); anim = null; $('msg').textContent = '';
  if (viewAt !== null) { viewAt = null; render(); return; }
  if (!steps.length) return;
  const s = steps.pop();
  if (s.t === 'sup') supports = clone(R_().sups);
  else if (s.t === 'set') benchOn[s.k || 0] = true;              // back onto its bench, still framed
  else off[s.id] = tray.off[s.id];
  save(); fit(); render();
};
let armed = 0;                                       // start over takes two taps (no pop-up dialogs)
const startOver = ev => {
  if (Date.now() - armed > 4000) { armed = Date.now(); flashBtn(ev.target, 'Tap again to clear'); return; }
  armed = 0; reset(); anim = null; pick = null; note = null;
  steps = []; supports = homeSupports(model.name, b); off = clone(tray.off); viewAt = null; info = null; selSup = null;
  benchOn = [false, false]; $('qname0').value = ''; $('qname1').value = ''; $('msg').textContent = '';
  save(); fit(); render();
};
$('reset').onclick = startOver;
$('resetTop').onclick = startOver;
$('tidy').onclick = () => { const R = R_(); for (const m of b.members) if (!R.placed.has(m.id) && !R.bench.has(m.id)) off[m.id] = tray.off[m.id]; save(); render(); };

// ---- copy out -------------------------------------------------------------------------------
async function copy(text, btn) {
  try { await navigator.clipboard.writeText(text); flashBtn(btn, 'Copied'); }
  catch (e) { $('out').value = text; $('out').hidden = false; $('out').select(); flashBtn(btn, 'Select and copy below'); }
}
function flashBtn(btn, t) { const o = btn.textContent; btn.textContent = t; setTimeout(() => { btn.textContent = o; }, 1600); }
$('copyText').onclick = ev => copy(`${model.name} — ${b.name} bent assembly order\n` + R_().res.map((r, i) => stepText(r, i)).join('\n'), ev.target);
const orderState = () => ({ model, raw, b, bi, steps, names, sig: bentSig(b), setup: homeSupports(model.name, b) });
$('copyJson').onclick = ev => copy(JSON.stringify(orderJson(orderState()), null, 1), ev.target);
// one bent's order file (Gm_O_A1_…json): save it, or open one again
const OF = orderFile({ $, state: orderState, sigOf: bentSig, pickBent: i => { $('bent').value = i; setBent(i); },
  take: (st, sups, label) => { take({ steps: st, supports: sups || homeSupports(model.name, b), off: {} }); $('ofMsg').textContent = `Opened ${label}. Carry on from there.`; } });

// ---- design and bent ------------------------------------------------------------------------
// ---- saved progress, named by step code ---------------------------------------------------------
function renderSaves(pickLabel) {
  const list = listSaves(model.name, b.name), sel = $('saves');
  sel.replaceChildren(...(list.length ? list : [null]).map(s => {
    const o = document.createElement('option'); o.value = s ? s.label : ''; o.textContent = s ? saveText(s) : 'No saves yet'; return o;
  }));
  if (pickLabel) sel.value = pickLabel;
  $('loadSave').disabled = $('dropSave').disabled = !list.length;
}
$('saveProg').onclick = ev => {
  const n = viewAt ?? steps.length;                     // looking back: save up to that step
  if (!n) { $('saveMsg').textContent = 'Nothing to save yet.'; return; }
  const label = code(n - 1), part = steps.slice(0, n);
  const ok = saveAs(model.name, b.name, label, { steps: part, supports: viewAt === null ? supports : R_(n).sups, off, sig: bentSig(b) });
  $('saveMsg').textContent = ok ? `Saved as ${label}.` : "This browser wouldn't save it.";
  renderSaves(label); flashBtn(ev.target, ok ? `Saved ${label}` : 'Not saved');
};
$('loadSave').onclick = () => {
  const s = listSaves(model.name, b.name).find(q => q.label === $('saves').value);
  if (!s) return;
  if (s.sig !== bentSig(b)) { $('saveMsg').textContent = `${s.label} was saved before the design changed this bent's pieces, so it can't be opened.`; return; }
  take(s); $('saveMsg').textContent = `Opened ${s.label}. Carry on from there; Save progress again to keep it.`;
};
// put a saved or opened order on the bent: { steps, supports, off }
function take(s) {
  reset(); anim = null; pick = null; note = null; viewAt = null; info = null;
  steps = JSON.parse(JSON.stringify(s.steps)); supports = JSON.parse(JSON.stringify(s.supports)); off = { ...clone(tray.off), ...s.off };
  const R = R_(); for (const m of b.members) if (!R.placed.has(m.id) && !R.bench.has(m.id) && !s.off[m.id]) off[m.id] = tray.off[m.id];
  save(); fit(); render();
}
$('dropSave').onclick = ev => {
  const label = $('saves').value;
  if (!label) return;
  if (ev.target.dataset.armed !== label) { ev.target.dataset.armed = label; flashBtn(ev.target, `Tap again to delete ${label}`); setTimeout(() => { ev.target.dataset.armed = ''; }, 4000); return; }
  ev.target.dataset.armed = ''; dropSave(model.name, b.name, label); $('saveMsg').textContent = `Deleted ${label}.`; renderSaves();
};

const key = () => `tfasm:${model.name}:${b.name}`;
function save() {
  try { localStorage.setItem(key(), JSON.stringify({ steps, supports, off, sig: bentSig(b), rig: rigOf() || undefined })); } catch (e) { /* storage off */ }
}

function setBent(i) {
  bi = i; b = model.bents[i]; joints = fixJoints(findJoints(b)); names = nameAll(b, joints);
  ext = extent(b); tray = trayLayout(b, ext); BD = ext.u1 - ext.u0 + 12;
  steps = []; supports = homeSupports(model.name, b); off = clone(tray.off); viewAt = null; info = null; selSup = null; benchOn = [false, false];
  try {
    const s = JSON.parse(localStorage.getItem(key()) || 'null');
    const d = designOrder(b.name);                     // else the order that came with the design
    if (s && s.sig === bentSig(b)) { steps = s.steps; supports = s.supports; off = { ...off, ...s.off }; }
    else if (d && d.sig === bentSig(b) && !(s && s.steps.length)) { steps = clone(d.steps); const l = [...steps].reverse().find(q => q.t === 'sup'); if (l) supports = clone(l.supports); }
    else if (s && s.steps.length) note = `The order saved for the ${b.name} bent was made before the design changed its pieces, so this bent starts fresh.`;
  } catch (e) { /* storage off */ }
  fit(); render(); renderSaves();
}

function setDesign(p) {
  const errs = validate(p);
  if (errs.length) { $('msg').textContent = errs[0]; return false; }
  raw = p; setDesignAssembly(p);
  model = buildModel(tiesOn() ? withDoorTies(p) : p);
  $('design').textContent = model.name;
  const sel = $('bent');
  sel.replaceChildren(...model.bents.map((bt, i) => { const o = document.createElement('option'); o.value = i; o.textContent = `${bentCode(rigOf(), i, model.bents.length)} · ${/bent/i.test(bt.name) ? bt.name : bt.name + ' bent'}`; return o; }));
  sel.value = 0;
  setBent(0); OF.sync();
  $('msg').textContent = '';
  return true;
}
$('bent').onchange = ev => setBent(+ev.target.value);
$('dties').checked = tiesOn();
$('dties').onchange = ev => {
  setTies(ev.target.checked);
  const keep = bi; setDesign(raw); if (keep < model.bents.length) { $('bent').value = keep; setBent(keep); }
};
$('file').onchange = async ev => {
  const f = ev.target.files[0];
  if (!f) return;
  try { const p = JSON.parse(await f.text()); if (setDesign(p)) remember(p); } catch (e) { $('msg').textContent = 'That file is not a design (tf-build JSON).'; }
};
$('openLink').onclick = async () => {
  try {
    const p = await decodeLink($('link').value.trim().replace(/^[^#]*/, ''));
    if (!p) throw new Error();
    if (setDesign(p)) remember(p);
  } catch (e) { $('msg').textContent = 'No design in that link (it needs the #d=… part).'; }
};

(async () => {
  let p = null;
  try { p = await decodeLink(location.hash); } catch (e) { p = null; }
  if (!p) p = remembered();
  if (!p) p = await (await fetch('data/barn-24x36.json')).json();       // Luke's 24 x 36 barn, 3 bays
  setDesign(p);
})();
window.tfAsm = { get steps() { return steps; }, get off() { return off; }, replay: () => R_(), names: () => names, get BD() { return BD; } };

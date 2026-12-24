// Build viewer: loads a design (from the link, a file or the sample), plans the raise, and
// plays it in 3D with the step list, controls and the plan summary.
import { decodeLink, encodeLink, validate, loadDefault } from './payload.js?v=20261223b';
import { buildModel, UNIT_GROUPS, PIN_U } from './model.js?v=20261222c';
import { plan as planRaise, RIG } from './planner.js?v=20261222c';
import { buildSteps, stateAt } from './timeline.js?v=20261222c';
import { initScene, buildSite, buildBent, poseBent, poseUnit, poseHinge, MAT, flash } from './scene3d.js?v=20261222c';
import { hingeVP } from './hingesteps.js?v=20261222c';
import { buildCarts } from './carts.js?v=20261222c';
import { orderSupports } from './ordersup3d.js?v=20261222c';
import { loadOrders, designOrders, useOrders, setUseOrders, savePasted } from './order.js?v=20261222c';
import { MLETTER, bentLetter } from './timeline.js?v=20261222c';
import { buildRigs, hideAll, drawSlide, drawTripod, drawSpreader, setLines, setGuys, buildUnitRigs } from './rigs3d.js?v=20261222c';
import { METHODS, METHOD_KEYS, centreOpen } from './methods.js?v=20261222c';
import { isPreview, previewSegs, previewAdvance, previewLayout } from './preview.js?v=20261223a';
import { buildMethodRigs, drawMethod, hideMethod, showFeet } from './methodrigs.js?v=20261222c';
import { VIEW, addJoints, applyView, capMaterials, sectionChoices, setPlane } from './views.js?v=20261222c';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const V = initScene($('view'));
window.tfCam = V;                              // for checking in the browser console
let cur = null, T = 0, playing = false, speed = 1, last = 0;

function clearScene() {
  for (const o of [...V.scene.children]) if (o.isGroup) V.scene.remove(o);
}

async function start(payload, source, keepCam = false) {
  const problems = validate(payload);
  if (problems.length) { $('msg').textContent = problems.join(' '); return; }
  clearScene();
  const model = buildModel(payload), pl = planRaise(model, payload.methods || {});
  const orders = useOrders() ? { ...designOrders(payload, model), ...loadOrders(model) } : {}, tl = buildSteps(model, pl, orders);   // this browser's orders win over the design's
  buildSite(V.scene, model);
  const objs = model.bents.map((b, i) => {
    const p = pl.bents[i], ids = new Set(p.defer ? b.members.filter(m => UNIT_GROUPS.includes(m.group)).map(m => m.id) : []);
    const o = buildBent(V.scene, b, ids, new Set(p.stood || []), new Set(p.hinge || []));
    const up = pl.units.find(u => u.i === i);
    if (up) { o.up = up; o.urig = buildUnitRigs(o, b, up); }
    addJoints(o);
    const pp = pl.bents[i];
    if (pp.regions) o.carts = buildCarts(o, b, pp.regions, pp.mp ? pp.mp.piv : { uP: PIN_U, vP: 0 },
                                         pp.mp ? pp.mp.piv.pz0 : RIG.pinUp, model.building.sill, pp);
    return o;
  });
  cur = { payload, model, pl, tl, orders, objs, rigs: buildRigs(V.scene), mrigs: buildMethodRigs(V.scene) };
  capMaterials(V.scene);
  window.tfViewer = cur;                       // for checking in the browser console
  T = 0;
  $('title').textContent = model.name;
  $('msg').textContent = source;
  renderPlan();
  renderMethods();
  renderOrders();
  renderSteps();
  renderSection();
  activeStep = -1;
  if (!keepCam) frameCamera();
  draw();
}

// Mounts that can't be bolted to the slab (they flash red in the view).
function offSlabNote() {
  const { model, pl } = cur, out = [];
  for (const i of pl.order) {
    const p = pl.bents[i], b = model.bents[i];
    if (p.tripod && p.tripod.feet.some(f => !onSlab(f[0], f[1]))) out.push(`${b.name} bent: tripod feet`);
    if (p.lift === 'neighbour') out.push(`${b.name} bent: guys holding ${model.bents[p.lifter].name} bent back (outboard)`);
    if (p.mp && p.mp.key === 'counter') out.push(`${b.name} bent: counterweight landing pad in its pit`);
  }
  for (const u of pl.units) out.push(`${model.bents[u.i].name} bent queens: guys on ${model.bents[u.near].name} and ${model.bents[u.far].name} bents`);
  return out.length ? `<p class="stopnote">Not on the slab (flashing red): ${out.map(esc).join('; ')}.</p>` : '';
}

function renderMethods() {
  const { model, pl } = cur, chosen = cur.payload.methods || {};
  const ends = pl.order.filter(i => pl.bents[i].lift === 'tripod');
  $('methods').innerHTML = ends.map(i => {
    const b = model.bents[i], v = chosen[b.name] || 'tripod';
    return `<label>${esc(b.name[0].toUpperCase() + b.name.slice(1))} bent<select data-bent="${esc(b.name)}">` +
      METHOD_KEYS.map(k => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(METHODS[k].label)}</option>`).join('') +
      '</select></label>';
  }).join('') + (cur.payload.raise && METHODS[cur.payload.raise] ? `<p class="note">The design's raising apparatus: <b>${esc(METHODS[cur.payload.raise].label)}</b>. ` +
    'A change here only lasts while this page is open; change it for good in the designer.</p>' : '');
}

$('methods').addEventListener('change', e => {
  const sel = e.target.closest('select');
  if (!sel || !cur) return;
  const payload = { ...cur.payload, methods: { ...(cur.payload.methods || {}), [sel.dataset.bent]: sel.value } };
  start(payload, `${sel.dataset.bent[0].toUpperCase() + sel.dataset.bent.slice(1)} bent: ${METHODS[sel.value].label.toLowerCase()}`, true);
  const k = cur.tl.steps.findIndex(st => st.bent !== null && cur.model.bents[st.bent].name === sel.dataset.bent);
  if (k >= 0) jumpStep(k);
});

// ---- assembly orders from the bent assembly puzzle
function renderOrders() {
  const { model, orders } = cur, on = useOrders();
  $('useOrder').checked = on;
  $('orderList').innerHTML = model.bents.map((b, i) => {
    const st = orders[i] || (on ? null : loadOrders(model)[i]);
    const n = st ? st.filter(s => s.t === 'place' || s.t === 'sub').length : 0;
    return `<li>${esc(b.name[0].toUpperCase() + b.name.slice(1))} bent: ${st ? (on ? `<b>your puzzle order</b> (${n} pieces)` : `puzzle order saved (${n} pieces), not used`) : 'the viewer\'s own order'}</li>`;
  }).join('');
  $('openPuzzle').href = `assemble.html${location.hash && /#d=/.test(location.hash) ? location.hash.replace(/&.*$/, '') : ''}`;
}
$('useOrder').addEventListener('change', e => { setUseOrders(e.target.checked); start(cur.payload, e.target.checked ? 'Building bents in your puzzle order' : "Building bents in the viewer's own order", true); });
$('pasteOrder').addEventListener('click', () => {
  try {
    const name = savePasted(cur.model, $('orderText').value.trim());
    $('orderText').value = ''; setUseOrders(true);
    start(cur.payload, `${name[0].toUpperCase() + name.slice(1)} bent: built in your puzzle order`, true);
  } catch (e) { $('orderMsg').textContent = e.message; }
});

// ---- view types: Build, Exploded joints, Section cut
function renderSection() {
  const ch = sectionChoices(cur.model), prev = $('secAt').value;
  $('secAt').innerHTML = ch.map(c => `<option value="${c.id}">Cut at the ${esc(c.label)}</option>`).join('');
  if (ch.some(c => c.id === prev)) $('secAt').value = prev;
  pickSection(false);
}
function pickSection(reset = true) {
  const c = sectionChoices(cur.model).find(q => q.id === $('secAt').value), m = cur.model;
  const lo = c.axis === 'y' ? m.bents[0].y - 60 : -m.bents[0].postX - 40;
  const hi = c.axis === 'y' ? m.bents.at(-1).y + 60 : m.bents[0].postX + 40;
  Object.assign($('secPos'), { min: lo, max: hi, step: 1 });
  if (reset || VIEW.axis !== c.axis) { VIEW.axis = c.axis; VIEW.pos = c.at; }
  $('secPos').value = VIEW.pos;
  updateSection();
}
function updateSection() {
  setPlane();
  const where = VIEW.axis === 'y' ? `${Math.round(VIEW.pos)}" back from the front bent line` : `${Math.round(Math.abs(VIEW.pos))}" ${VIEW.pos < 0 ? 'left of' : VIEW.pos > 0 ? 'right of' : 'on'} the centre line`;
  const keep = VIEW.axis === 'y' ? (VIEW.flip ? 'front part kept' : 'back part kept') : (VIEW.flip ? 'left part kept' : 'right part kept');
  $('secRead').textContent = `${where}; ${keep}`;
  draw();
}
function setMode(v) {
  VIEW.mode = v;
  for (const b of document.querySelectorAll('.seg button')) b.setAttribute('aria-pressed', String(b.dataset.v === v));
  $('vExplode').hidden = v !== 'explode';
  $('vSection').hidden = v !== 'section';
  draw();
}
document.querySelector('.seg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setMode(b.dataset.v); });
$('explode').addEventListener('input', e => { VIEW.explode = Number(e.target.value) / 100; draw(); });
$('joints').addEventListener('change', e => { VIEW.joints = e.target.checked; draw(); });
$('secAt').addEventListener('change', () => pickSection(true));
$('secPos').addEventListener('input', e => { VIEW.pos = Number(e.target.value); updateSection(); });
$('secFlip').addEventListener('click', () => { VIEW.flip = !VIEW.flip; updateSection(); });
$('secLook').addEventListener('click', () => {
  const m = cur.model, n = VIEW.plane.normal, L = m.bents.at(-1).y, mid = [0, L / 2, m.building.sill + 90];
  const t = VIEW.axis === 'y' ? [0, VIEW.pos, mid[2]] : [VIEW.pos, mid[1], mid[2]], d = Math.max(L, m.building.width) * 1.5;
  V.controls.target.set(...t);
  // from the cut-away side, looking into the cut faces
  V.camera.position.set(t[0] - n.x * d + (VIEW.axis === 'y' ? d * 0.25 : 0), t[1] - n.y * d + (VIEW.axis === 'x' ? -d * 0.25 : 0), t[2] + d * 0.3);
  V.controls.update();
});

function frameCamera() {
  const L = cur.model.bents.at(-1).y, w = cur.model.building.width;
  const k = Math.max(1, 1.25 / (V.camera.aspect || 1));       // stand back further on a narrow screen
  V.camera.position.set(-w * 2.1 * k, -L * 0.9 * k, w * 1.35 * k);
  V.controls.target.set(0, L * 0.45, 90);
  V.controls.update();
}

function renderPlan() {
  const { model, pl } = cur, lb = v => `${Math.round(v).toLocaleString()} lb`;
  const rows = pl.order.map((i, k) => {
    const b = model.bents[i], p = pl.bents[i], s = p.strut;
    return `<tr><td>${k + 1}</td><td>${esc(b.name)}</td><td>${p.mp ? esc(METHODS[p.method].short) : p.lift === 'tripod' ? 'tripod' : 'off ' + esc(model.bents[p.lifter].name)}</td>
      <td class="n">${lb(p.mass.W)}</td><td class="n">${lb(p.tackle)}</td><td class="n">${s ? lb(s.peak) : '—'}</td>
      <td>${(p.phase2 || []).length ? `phase 2: ${p.phase2.length} piece${p.phase2.length > 1 ? 's' : ''}` : '—'}</td></tr>`;
  }).join('');
  const meth = pl.order.filter(i => pl.bents[i].mp).map(i => {
    const mp = pl.bents[i].mp, m = METHODS[mp.key];
    const cw = m.cw ? `; drums filled to ≈ ${Math.round(mp.fill / 8.34)} gal, drained from ${mp.drainFrom > 0 ? mp.drainFrom : '—'}°, ` +
      `arm lands at ${Math.round(mp.land)}° (≈ ${lb(mp.bareWinch)} on the winch without it)` +
      (centreOpen(model, model.bents[i]) ? '' : '; <b>no door opening at the centre of this end wall for the arm</b>') : '';
    return `<li>${esc(model.bents[i].name)} bent, ${esc(m.label.toLowerCase())}: quadrant line ≈ ${lb(mp.peak)}, winch ≈ ${lb(mp.winchPeak)}` +
      cw + (mp.over != null ? `; tail lines past ${mp.over}°, ≈ ${lb(mp.holdPeak)}` : '') + '</li>';
  }).join('');
  const units = pl.units.map(u => `<li>${esc(model.bents[u.i].name)} queens and collar: ${lb(u.mass.W)}, swing line ≈ ${lb(u.peak)}</li>`).join('');
  $('plan').innerHTML = `<table class="stack"><thead><tr><th>#</th><th>Bent</th><th>Lift</th><th>Weight</th><th>Tackle</th><th>Slide pull</th><th>Waits</th></tr></thead><tbody>${rows}</tbody></table>
    ${meth ? `<ul class="units">${meth}</ul>` : ''}
    ${units ? `<ul class="units">${units}</ul>` : ''}
    ${offSlabNote()}
    ${cur.tl.stopped ? `<p class="stopnote">${esc(cur.tl.steps.at(-1).title)}. ${esc(cur.tl.steps.at(-1).note)}</p>` : ''}
    ${pl.warn.length ? `<ul class="warn">${pl.warn.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}`;
}

function renderSteps() {
  $('steps').innerHTML = cur.tl.steps.map((s, k) => `<li><button data-k="${k}"><code>${esc(s.code)}</code> ${esc(s.title)}</button></li>`).join('');
  const n = cur.model.bents.length;
  $('mkey').textContent = cur.pl.order.map(i => `${bentLetter(i, n)}:${MLETTER[cur.pl.bents[i].method] || 'T'}`).join('  ');
}

let activeStep = -1;
function setStepActive(k) {
  if (k === activeStep) return;
  activeStep = k;
  const lis = $('steps').children;
  for (let j = 0; j < lis.length; j++) lis[j].classList.toggle('on', j === k);
  const li = lis[k], box = $('steps');
  if (li) box.scrollTop = Math.max(0, li.offsetTop - box.clientHeight / 2);
}

function draw() {
  if (!cur) return;
  const { model, pl, tl, objs, rigs } = cur, sill = model.building.sill;
  const s = stateAt(model, tl, T);
  objs.forEach((o, i) => {
    const bs = s.bents[i], p = pl.bents[i], b = model.bents[i];
    if (bs.piv) { o.inner.position.set(0, PIN_U - bs.piv.uP, -bs.piv.vP); poseBent(o, sill, bs.piv.py, p.s, bs.th, bs.pz); }
    else { o.inner.position.set(0, 0, 0); poseBent(o, sill, p.yf + p.s * (bs.shift || 0), p.s, bs.th, bs.pz); }
    poseBent(o.fix, sill, p.yLine, p.s, Math.PI / 2, RIG.pinDown);      // stood first: plumb on the bent's line
    if (b.kingpost && o.kp.children.length) poseHinge(o, bs.kp ? bs.kp.psi : 0, bs.kp ? bs.kp.lift : 0, b.kingpost.u0, RIG.hinge.pinA, hingeVP(b));
    for (const m of b.members) {
      const g = o.meshes[m.id], inUnit = o.unit.children.includes(g), inFix = o.fix.outer.children.includes(g), inKp = o.kp.children.includes(g);
      g.visible = (inUnit ? !!(bs.unit && bs.unit.show && (m.group !== 'qbraces' || bs.unit.braces))
                  : inFix ? bs.fixed.has(m.id) : inKp ? !!(bs.kp && bs.kp.show) : bs.shown.has(m.id)) ||
                  !!(bs.ghost && bs.ghost.has(m.id));
      g.position.z = (bs.drop[m.id] || 0) + (bs.late[m.id] || 0);
    }
    if (o.carts) { o.carts.visible = !!bs.carts && bs.th < 0.001; if (bs.cartPose) o.carts.userData.pose(bs.cartPose); }
    if (bs.asmSup) {                                  // supports where they were put in the puzzle
      const pp = cur.pl.bents[i];
      orderSupports(o, cur.model.bents[i], bs.asmSup, pp.mp ? pp.mp.piv : { uP: PIN_U, vP: 0 }, pp.mp ? pp.mp.piv.pz0 : RIG.pinUp, cur.model.building.sill).visible = bs.th < 0.001;
    } else if (o.osup) o.osup.visible = false;
    if (o.up) {
      const u = bs.unit;
      if (u) poseUnit(o, u.psi, u.pz, u.dz, b.tieU1, o.up.q0, RIG.unit.pinA, o.up.vp);
      else poseUnit(o, 0, RIG.unit.pinA, 0, b.tieU1, o.up.q0, RIG.unit.pinA, o.up.vp);
      o.urig.tie.visible = bs.unitRig.tie; o.urig.onUnit.visible = bs.unitRig.onUnit; o.urig.spr.visible = bs.unitRig.spr;
    }
  });
  hideAll(rigs);
  hideMethod(cur.mrigs);
  const r = s.rig;
  if (r && r.method) {
    const p = pl.bents[r.i], b = model.bents[r.i], bs = s.bents[r.i];
    drawMethod(cur.mrigs, { model, b, p, mp: p.mp, obj: objs[r.i], th: bs.th, pz: bs.pz, brackets: r.brackets, cw: r.cw, hold: r.hold, repin: r.repin, guy: r.guy });
    if (!METHODS[r.method].axleZ) showFeet(rigs, sill, b.postX, p.yf, p.s);
  } else if (r) {
    const p = pl.bents[r.i], b = model.bents[r.i], guys = [], bs = s.bents[r.i];
    if (r.slide) {
      const tops = r.slide.struts ? [-1, 1].map(sx => [sx * b.postX, r.slide.struts[0], sill + r.slide.struts[1]]) : null;
      drawSlide(rigs, sill, b.postX, p.yf, p.s, r.slide.cantLen, r.slide.sledB, tops, r.slide.stopB, r.slide.foot,
                p.yf + p.s * (bs.shift || 0));
    }
    if (r.tripod) {
      drawTripod(rigs, sill, p.tripod);
      p.tripod.feet.forEach((f, k) => { rigs.legs[k].material = onSlab(f[0], f[1]) ? MAT.cant : MAT.alarm; });
    }
    for (const [j, second] of [[r.spreader, false], [r.spreader2, true]]) {
      if (j == null) continue;
      const L = model.bents[j], top = drawSpreader(rigs, sill, L, second), away = Math.sign(L.y - b.y) || -1;
      for (const sx of [-1, 1]) guys.push([[sx * L.postX, L.y, sill + L.postL - 4], [sx * (L.postX + 26), L.y + away * 170, 0]]);
      const w = second ? rigs.winch2 : rigs.winch;
      w.visible = true;
      w.position.set(20, L.y - away * 45, 0);             // on the slab, in the bay, line through a lead block
      void top;
    }
    setGuys(rigs, guys);
    guys.forEach((gy, k) => {                           // a guy can only anchor outboard: off the slab, it flashes
      const off = !onSlab(gy[1][0], gy[1][1]), an = rigs.anchors[k];
      rigs.guys[k].material = off ? MAT.alarm : MAT.guy;
      an.visible = off; an.position.set(gy[1][0], gy[1][1], 0);
    });
  }
  setLines(rigs, s.lines);
  const st = s.step || tl.steps[0];
  applyView(cur, V.renderer, s, st);
  $('stepTitle').textContent = `${st.code}  ${st.title}`;
  $('stepTitle').classList.toggle('stop', !!st.stop);
  $('stepNote').textContent = st.note;
  $('stepRead').textContent = st.read ? st.read(s) || '' : '';
  $('scrub').value = String(Math.round(T / tl.total * 1000));
  $('clock').textContent = `${fmt(T)} / ${fmt(tl.total)}`;
  setStepActive(tl.steps.indexOf(st));
}

const fmt = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

function onSlab(x, y) {
  const m = cur.model, W2 = m.bents[0].postX - ((m.building.wall && m.building.wall.thick) || 10) / 2;
  return Math.abs(x) <= W2 + 0.5 && y >= m.bents[0].y - 0.5 && y <= m.bents.at(-1).y + 0.5;
}

function loop(now) {
  flash(now);
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (playing && cur) {
    if (cur.pv) T = previewAdvance(cur.pv, T, dt * speed);     // apparatus preview: raising only, over and over
    else { T = Math.min(T + dt * speed, cur.tl.total); if (T >= cur.tl.total) setPlaying(false); }
    draw();
  }
  V.controls.update();
  V.renderer.render(V.scene, V.camera);
  requestAnimationFrame(loop);
}

function setPlaying(on) {
  playing = on;
  $('play').textContent = on ? 'Pause' : 'Play';
  $('play').setAttribute('aria-pressed', on ? 'true' : 'false');
}

function jumpStep(k) {
  const st = cur.tl.steps[Math.max(0, Math.min(k, cur.tl.steps.length - 1))];
  T = st.t0 + 0.001;
  draw();
}

$('play').addEventListener('click', () => { if (cur && T >= cur.tl.total) T = 0; setPlaying(!playing); });
$('prev').addEventListener('click', () => jumpStep(cur.tl.steps.indexOf(stateAt(cur.model, cur.tl, T).step) - 1));
$('next').addEventListener('click', () => jumpStep(cur.tl.steps.indexOf(stateAt(cur.model, cur.tl, T).step) + 1));
$('scrub').addEventListener('input', e => { T = Number(e.target.value) / 1000 * cur.tl.total; draw(); });
$('speed').addEventListener('change', e => { speed = Number(e.target.value); });
$('steps').addEventListener('click', e => { const b = e.target.closest('button'); if (b) jumpStep(Number(b.dataset.k)); });
$('view').addEventListener('pointerdown', () => setPlaying(false), { passive: true });
$('file').addEventListener('change', async e => {
  const f = e.target.files[0];
  if (!f) return;
  try { start(JSON.parse(await f.text()), `Loaded ${f.name}`); } catch (err) { $('msg').textContent = `Could not read ${f.name}: ${err.message}`; }
});
$('openLink').addEventListener('click', async () => {
  try {
    const p = await decodeLink($('link').value.trim().replace(/^[^#]*/, ''));
    if (!p) throw new Error('no design in that link (#d=...)');
    start(p, 'Loaded from the pasted link');
  } catch (err) { $('msg').textContent = `That link did not open: ${err.message}`; }
});
$('copy').addEventListener('click', async () => {
  if (!cur) return;
  const url = await encodeLink(cur.payload, location.href.split('#')[0]);
  try { await navigator.clipboard.writeText(url); $('msg').textContent = 'Link copied.'; }
  catch { $('link').value = url; $('msg').textContent = 'Copy the link from the box.'; }
});
// step notes and readout on or off; the step code and title always stay so issues can be named
function setNotes(on) {
  document.querySelector('.stage').classList.toggle('nonotes', !on);
  $('notes').setAttribute('aria-pressed', String(on)); $('notes').textContent = on ? 'Notes on' : 'Notes off';
  try { localStorage.setItem('tfNotes', on ? '1' : '0'); } catch (e) { /* no storage here */ }
}
$('notes').addEventListener('click', () => setNotes($('notes').getAttribute('aria-pressed') !== 'true'));
try { if (localStorage.getItem('tfNotes') === '0') setNotes(false); } catch (e) { /* no storage here */ }

$('issue').addEventListener('click', async () => {
  if (!cur) return;
  const st = stateAt(cur.model, cur.tl, T).step || cur.tl.steps[0];
  const url = (await encodeLink(cur.payload, location.href.split('#')[0])) + `&t=${T.toFixed(1)}`;
  const text = `${st.code} ${st.title} (at ${fmt(T)})\n${url}`;
  try { await navigator.clipboard.writeText(text); $('msg').textContent = `Issue reference ${st.code} copied.`; }
  catch { $('link').value = text; $('msg').textContent = 'Copy the issue reference from the box.'; }
});
document.addEventListener('keydown', e => {
  if (e.target.closest('input,textarea,select')) return;
  if (e.key === ' ') { e.preventDefault(); $('play').click(); }
  if (e.key === 'ArrowRight') $('next').click();
  if (e.key === 'ArrowLeft') $('prev').click();
});

(async () => {
  requestAnimationFrame(t => { last = t; loop(t); });
  try {
    const fromLink = await decodeLink(location.hash);
    if (fromLink) {
      await start(fromLink, 'Design from the link');
      if (isPreview() && cur) {
        const m = METHODS[Object.values(fromLink.methods || {})[0] || 'tripod'] || METHODS.tripod;
        previewLayout(m.label.toLowerCase());
        cur.pv = previewSegs(cur.tl, cur.model.bents.length);
        if (cur.pv.length) { T = cur.pv[0][0]; draw(); setPlaying(true); }
        return;
      }
      const tm = /[#&]t=([\d.]+)/.exec(location.hash);
      if (tm && cur) { T = Math.min(Number(tm[1]), cur.tl.total); draw(); }
      return;
    }
  } catch (err) { $('msg').textContent = `The link's design could not be read (${err.message}); showing the sample.`; }
  try { start(await loadDefault(), 'Sample design: 24 x 36 frame, 3 bays'); }
  catch (err) { $('msg').textContent = `No design to show: ${err.message}`; }
})();

// Build viewer: loads a design (from the link, a file or the sample), plans the raise, and
// plays it in 3D with the step list, controls and the plan summary.
import { decodeLink, encodeLink, validate, loadDefault } from './payload.js';
import { buildModel, UNIT_GROUPS } from './model.js';
import { plan as planRaise, RIG } from './planner.js';
import { buildSteps, stateAt } from './timeline.js';
import { initScene, buildSite, buildBent, poseBent, poseUnit } from './scene3d.js';
import { buildRigs, hideAll, drawSlide, drawTripod, drawSpreader, setLines, setGuys, buildUnitRigs } from './rigs3d.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const V = initScene($('view'));
window.tfCam = V;                              // for checking in the browser console
let cur = null, T = 0, playing = false, speed = 1, last = 0;

function clearScene() {
  for (const o of [...V.scene.children]) if (o.isGroup) V.scene.remove(o);
}

async function start(payload, source) {
  const problems = validate(payload);
  if (problems.length) { $('msg').textContent = problems.join(' '); return; }
  clearScene();
  const model = buildModel(payload), pl = planRaise(model), tl = buildSteps(model, pl);
  buildSite(V.scene, model);
  const objs = model.bents.map((b, i) => {
    const p = pl.bents[i], ids = new Set(p.defer ? b.members.filter(m => UNIT_GROUPS.includes(m.group)).map(m => m.id) : []);
    const o = buildBent(V.scene, b, ids);
    const up = pl.units.find(u => u.i === i);
    if (up) { o.up = up; o.urig = buildUnitRigs(o, b, up); }
    return o;
  });
  cur = { payload, model, pl, tl, objs, rigs: buildRigs(V.scene) };
  window.tfViewer = cur;                       // for checking in the browser console
  T = 0;
  $('title').textContent = model.name;
  $('msg').textContent = source;
  renderPlan();
  renderSteps();
  activeStep = -1;
  frameCamera();
  draw();
}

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
    return `<tr><td>${k + 1}</td><td>${esc(b.name)}</td><td>${p.lift === 'tripod' ? 'tripod' : 'off ' + esc(model.bents[p.lifter].name)}</td>
      <td class="n">${lb(p.mass.W)}</td><td class="n">${lb(p.tackle)}</td><td class="n">${s ? lb(s.peak) : '—'}</td>
      <td>${[p.defer ? 'queens later' : '', p.late.length ? 'slab post at plumb' : ''].filter(Boolean).join(', ') || '—'}</td></tr>`;
  }).join('');
  const units = pl.units.map(u => `<li>${esc(model.bents[u.i].name)} queens and collar: ${lb(u.mass.W)}, swing line ≈ ${lb(u.peak)}</li>`).join('');
  $('plan').innerHTML = `<table class="stack"><thead><tr><th>#</th><th>Bent</th><th>Lift</th><th>Weight</th><th>Tackle</th><th>Slide pull</th><th>Waits</th></tr></thead><tbody>${rows}</tbody></table>
    ${units ? `<ul class="units">${units}</ul>` : ''}
    ${pl.warn.length ? `<ul class="warn">${pl.warn.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}`;
}

function renderSteps() {
  $('steps').innerHTML = cur.tl.steps.map((s, k) => `<li><button data-k="${k}">${esc(s.title)}</button></li>`).join('');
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
    poseBent(o, sill, p.yf, p.s, bs.th, bs.pz);
    for (const m of b.members) {
      const g = o.meshes[m.id], inUnit = o.unit.children.includes(g);
      g.visible = inUnit ? !!(bs.unit && bs.unit.show && (m.group !== 'qbraces' || bs.unit.braces)) : bs.shown.has(m.id);
      g.position.z = (bs.drop[m.id] || 0) + (bs.late[m.id] || 0);
    }
    if (o.up) {
      const u = bs.unit;
      if (u) poseUnit(o, u.psi, u.pz, u.dz, b.tieU1, o.up.q0, RIG.unit.pinA, o.up.vp);
      else poseUnit(o, 0, RIG.unit.pinA, 0, b.tieU1, o.up.q0, RIG.unit.pinA, o.up.vp);
      o.urig.tie.visible = bs.unitRig.tie; o.urig.onUnit.visible = bs.unitRig.onUnit; o.urig.spr.visible = bs.unitRig.spr;
    }
  });
  hideAll(rigs);
  const r = s.rig;
  if (r) {
    const p = pl.bents[r.i], b = model.bents[r.i], guys = [];
    if (r.slide) {
      const tops = r.slide.struts ? [-1, 1].map(sx => [sx * b.postX, r.slide.struts[0], sill + r.slide.struts[1]]) : null;
      drawSlide(rigs, sill, b.postX, p.yf, p.s, r.slide.cantLen, r.slide.sledB, tops, r.slide.stopB, r.slide.foot);
    }
    if (r.tripod) drawTripod(rigs, sill, p.tripod);
    for (const [j, second] of [[r.spreader, false], [r.spreader2, true]]) {
      if (j == null) continue;
      const L = model.bents[j], top = drawSpreader(rigs, sill, L, second), away = Math.sign(L.y - b.y) || -1;
      for (const sx of [-1, 1]) guys.push([[sx * L.postX, L.y, sill + L.postL - 4], [sx * (L.postX + 26), L.y + away * 170, 0]]);
      const w = second ? rigs.winch2 : rigs.winch;
      w.visible = true;
      w.position.set(20, L.y + away * 45, 0);
      void top;
    }
    setGuys(rigs, guys);
  }
  setLines(rigs, s.lines);
  const st = s.step || tl.steps[0];
  $('stepTitle').textContent = st.title;
  $('stepNote').textContent = st.note;
  $('stepRead').textContent = st.read ? st.read(s) || '' : '';
  $('scrub').value = String(Math.round(T / tl.total * 1000));
  $('clock').textContent = `${fmt(T)} / ${fmt(tl.total)}`;
  setStepActive(tl.steps.indexOf(st));
}

const fmt = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (playing && cur) {
    T = Math.min(T + dt * speed, cur.tl.total);
    if (T >= cur.tl.total) setPlaying(false);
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
    if (fromLink) return start(fromLink, 'Design from the link');
  } catch (err) { $('msg').textContent = `The link's design could not be read (${err.message}); showing the sample.`; }
  try { start(await loadDefault(), 'Sample design: 24 x 24 barn, 2 bays'); }
  catch (err) { $('msg').textContent = `No design to show: ${err.message}`; }
})();

// Build viewer: loads a design (from the link, a file or the sample), plans the raise, and
// plays it in 3D with the step list, controls and the plan summary.
import { decodeLink, encodeLink, validate, loadDefault } from './payload.js?v=20261228a';
import { buildModel, PIN_U } from './model.js?v=20261228a';
import { plan as planRaise, recommend, RIG, RATINGS, RATING_TEXT, HOWTEXT } from './planner.js?v=20261228a';
import { buildSteps, stateAt } from './timeline.js?v=20261228a';
import { issueFrame, issueStep, issueReset, issueClass, flashWarn } from './issues.js?v=20261228a';
import { initScene, buildSite, buildBent, poseBent, MAT, flash } from './scene3d.js?v=20261228a';
import { buildTiltRig, addSplice, addHinges, drawTilt } from './tiltrig3d.js?v=20261228a';
import { buildCarts } from './carts.js?v=20261228a';
import { orderSupports } from './ordersup3d.js?v=20261228a';
import { loadOrders, designOrders, useOrders, setUseOrders, savePasted, orderRigs } from './order.js?v=20261228a';
import { MLETTER, bentLetter } from './timeline.js?v=20261228a';
import { buildRigs, hideAll, drawSpreader, setLines, setGuys } from './rigs3d.js?v=20261228a';
import { METHODS } from './methods.js?v=20261228a';
import { isPreview, previewSegs, previewAdvance, previewLayout } from './preview.js?v=20261228a';
import { buildMethodRigs, drawMethod, hideMethod, showFeet } from './methodrigs.js?v=20261228a';
import { VIEW, addJoints, applyView, capMaterials, sectionChoices, setPlane } from './views.js?v=20261228a';
import { buildGirts, drawGirts, girtPlan } from './girthang.js?v=20261228a';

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
  const model = buildModel(payload), pl = planRaise(model, payload.raise);
  pl.rec = recommend(model).map(r => ({ ...r, label: METHODS[r.key].label }));
  const orders = useOrders() ? { ...designOrders(payload, model), ...loadOrders(model) } : {}, tl = buildSteps(model, pl, orders);   // this browser's orders win over the design's
  buildSite(V.scene, model);
  const objs = model.bents.map((b, i) => {
    const p = pl.bents[i];
    const o = buildBent(V.scene, b, new Set(), new Set(p.stood || []));
    o.splice = b.tiejoin === 'butt' ? null : addSplice(o, b);   // P16: only a bent whose tie is spliced
    if ((p.H || []).length) o.hinges = addHinges(o, b);
    addJoints(o);
    const pp = pl.bents[i];
    if (pp.regions) o.carts = buildCarts(o, b, pp.regions, pp.mp ? pp.mp.piv : { uP: PIN_U, vP: 0 },
                                         pp.mp ? pp.mp.piv.pz0 : RIG.pinUp, model.building.sill, pp);
    return o;
  });
  const trigs = pl.order.filter(i => pl.bents[i].how === 'tilt' && pl.bents[i].nb != null && !pl.bents[i].blocked).map(i => buildTiltRig(V.scene, model, i, pl.bents[i]));
  cur = { payload, model, pl, tl, orders, objs, rigs: buildRigs(V.scene), mrigs: buildMethodRigs(V.scene), trigs, girts3: buildGirts(V.scene, model) };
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

const LV = { ok: ['✓', 'ok'], tight: ['⚠', 'tight'], bad: ['✗', 'bad'] };

// The raising apparatus is the design's: chosen and accepted once in the designer (Transfer to the
// build, step 2). The viewer lists it with the fit check for every bent; there is no choice here.
function renderMethods() {
  const { model, pl } = cur, rig = METHODS[pl.rig];
  const lvl = (l) => `<span class="lv ${LV[l][1]}">${LV[l][0]}</span>`;
  const bents = pl.order.map(i => model.bents[i]);
  const rows = pl.order.map((i, k) => {
    const p = pl.bents[i];
    return `<tr><td>${k + 1}</td><td>${esc(model.bents[i].name)}</td><td>${lvl(p.level)}</td><td>${p.checks.map(c =>
      `${lvl(c.lvl)} ${esc(c.text)}`).join('<br>')}</td></tr>`;
  }).join('');
  const rec = pl.rec.length ? `Rigs that raise every bent: ${pl.rec.map(r => `<b>${esc(r.label)}</b>${r.tight ? ` (${r.tight} tight)` : ''}`).join(', ')}.`
    : '<b>Neither rig raises every bent</b>: change the bays or the bent in the designer.';
  // the gear beyond the rig: post hinges where a bent's queens, collar or king post go on after it stands,
  // and the frame-tilt brackets where a bent is framed tilted
  const anyH = pl.order.some(i => (pl.bents[i].H || []).length), tilted = pl.order.filter(i => pl.bents[i].how === 'tilt');
  const gear = [anyH ? 'Post hinges (H), a pair on rollers: each rides under the tie on four roller trolleys in two 1⅝″ strut channels ' +
      '33″ long (lag-screwed to the tie), with a carriage, J-slot uprights, L side plates, a D pin and follower rod and a lock pin (home and 5″ out); ' +
      'the pair goes on every bent that needs it and once more on the collar for the king post; two hand tackles for the collar' : '',
    pl.order.some(i => pl.bents[i].mp.snatch) ? 'Snatch block, 2-ton, on the eye plate, turning the winch line back; the winch bolted to the slab between ' +
      'the plate and the rig, 18″ off the centre line (anchor bolts)' : '',
    tilted.length ? `Frame-tilt brackets for ${tilted.map(i => esc(model.bents[i].name)).join(', ')}: two corner beds at 21½° with ` +
      'threaded-rod pushers, each on an arm and knee strut; upper and lower clamps on each corner post of the bent it leans on; an ' +
      'eyelet arm on its centre post with a tension rod and clamps; four ratchet straps; two lifting lines' : '',
    girtShores(model, pl),
    model.building.lowgear === 'rack' ? 'Rack-and-pinion post-foot lowering rig, a set at each post it lets down (in place of the rig\'s own lowering): ' +
      `a carriage each side of the post foot with a 10 DP rack, pinned to ${model.building.collars ? 'the collar\'s bosses' : 'a bolt-on clamp collar\'s bosses (off after the let-down)'};` +
      ' a 1″ keyed cross shaft behind the post with a pinion at each end, ' +
      'in pillow blocks, turned by a self-locking worm gearbox (about 20:1) and crank; guide frames on wall brackets (8–12″ posts)' : ''].filter(Boolean);
  $('methods').innerHTML = (rig
    ? `<p style="margin:0">Raising apparatus: <b>${esc(rig.label)}</b> (from the design), one rig for all ${bents.length} bents.</p>`
    : '<p style="margin:0" class="stopnote">No raising apparatus accepted in the design. Choose quadrants or the axle rig in the ' +
      'designer (Transfer to the build, step 2).</p>') +
    `<table class="stack fit"><thead><tr><th>#</th><th>Bent</th><th>Fit</th><th>Check</th></tr></thead><tbody>${rows}</tbody></table>` +
    `<p style="margin:6px 0 0">${rec}</p><p class="note" style="margin:4px 0 0">Ratings used: ${esc(RATING_TEXT.winch)}; ` +
    `${esc(RATING_TEXT.cable[pl.rig || 'quadrant'])}; ${esc(RATING_TEXT.block)}; ${esc(RATING_TEXT.hold)}. Every anchor on the slab.</p>` +
    (gear.length ? `<p style="margin:6px 0 0"><b>Gear list beyond the rig</b></p><ul class="units">${gear.map(g => `<li>${g}</li>`).join('')}</ul>` : '');
}

// ---- assembly orders from the bent assembly puzzle
function renderOrders() {
  const { model, orders } = cur, on = useOrders(), rigs = orderRigs(model);
  $('useOrder').checked = on;
  $('orderList').innerHTML = model.bents.map((b, i) => {
    const st = orders[i] || (on ? null : loadOrders(model)[i]);
    const n = st ? st.filter(s => s.t === 'place' || s.t === 'sub').length : 0;
    const r = st && rigs[i], off = r && cur.payload.raise && r !== cur.payload.raise;    // made under another rig?
    return `<li>${esc(b.name[0].toUpperCase() + b.name.slice(1))} bent: ${st ? (on ? `<b>your puzzle order</b> (${n} pieces)` : `puzzle order saved (${n} pieces), not used`) : 'the viewer\'s own order'}` +
      (off ? ` <span class="stopnote" style="display:inline">made with the ${esc((METHODS[r] || { short: r }).short)}, but the design uses the ${esc(METHODS[cur.payload.raise].short)}: check its supports in the puzzle</span>` : '') + '</li>';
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
    const b = model.bents[i], p = pl.bents[i], after = [];
    if ((p.phase2 || []).length) after.push('Q2 by H');
    if ((p.hinge || []).length) after.push('king post by H');
    return `<tr><td>${k + 1}</td><td>${esc(b.name)}</td><td>${p.s < 0 ? 'toward the front' : 'inward'}; ${esc(HOWTEXT[p.how] || '')}</td>
      <td class="n">${lb(p.mass.W)}</td><td class="n">${lb(p.mp.peak)}</td><td class="n">${lb(p.mp.winchPeak)}</td>
      <td>${after.length ? after.join(', ') : '—'}</td></tr>`;
  }).join('');
  const units = '';
  $('plan').innerHTML = `<table class="stack"><thead><tr><th>#</th><th>Bent</th><th>Lies</th><th>Weight</th><th>Peak line</th><th>Winch</th><th>After raising</th></tr></thead><tbody>${rows}</tbody></table>
    ${units ? `<ul class="units">${units}</ul>` : ''}
    ${cur.tl.stopped ? `<p class="stopnote">${esc(cur.tl.steps.at(-1).title)}. ${esc(cur.tl.steps.at(-1).note)}</p>` : ''}
    ${pl.warn.length ? `<ul class="warn">${pl.warn.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}`;
}

function renderSteps() {
  $('steps').innerHTML = cur.tl.steps.map((s, k) => `<li class="${issueClass(s)}"><button data-k="${k}"><code>${esc(s.code)}</code> ${esc(s.title)}</button></li>`).join('');
  const n = cur.model.bents.length;
  $('mkey').textContent = cur.pl.order.map(i => `${MLETTER[cur.pl.rig] || '—'}${bentLetter(i, n)}`).join('  ');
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

// adjustable shores for the side girts hung during the raises (P13): one under each hung girt's front end
function girtShores(model, pl) {
  const gp = girtPlan(model, pl);
  if (!gp || !Object.keys(gp.before).length) return '';
  const n = Math.max(...Object.keys(gp.before).map(b => gp.G.filter(g => g.bay === +b).length));
  return `Adjustable girt shores, ${n}: screw-jack posts on base plates with a U-head, set under each hung side girt's front end ` +
    'as high as the bent ahead still has to drop, then wound out once it is down (used again bay by bay)';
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
    for (const m of b.members) {
      const g = o.meshes[m.id], inFix = o.fix.outer.children.includes(g);
      g.visible = (inFix ? bs.fixed.has(m.id) : bs.shown.has(m.id)) || !!(bs.ghost && bs.ghost.has(m.id));
      g.position.z = (bs.drop[m.id] || 0) + (bs.late[m.id] || 0);
    }
    if (o.carts) { o.carts.visible = !!bs.carts && bs.th < 0.001; if (bs.cartPose) o.carts.userData.pose(bs.cartPose); }
    if (bs.asmSup) {                                  // supports where they were put in the puzzle
      const pp = cur.pl.bents[i];
      orderSupports(o, cur.model.bents[i], bs.asmSup, pp.mp ? pp.mp.piv : { uP: PIN_U, vP: 0 }, pp.mp ? pp.mp.piv.pz0 : RIG.pinUp, cur.model.building.sill).visible = bs.th < 0.001;
    } else if (o.osup) o.osup.visible = false;
  });
  hideAll(rigs);
  hideMethod(cur.mrigs);
  const r = s.rig;
  if (r && r.method) {
    const p = pl.bents[r.i], b = model.bents[r.i], bs = s.bents[r.i];
    drawMethod(cur.mrigs, { model, b, p, mp: p.mp, obj: objs[r.i], th: bs.th, pz: bs.pz, brackets: r.brackets, cw: r.cw, hold: r.hold, repin: r.repin, guy: r.guy });
    if (!METHODS[r.method].axleZ) showFeet(rigs, sill, b.postX, p.yf, p.s);
  } else if (r) {
    const b = model.bents[r.i], kick = [], y0 = model.bents[0].y, y1 = model.bents.at(-1).y;
    // a spreader bent is held by kicker struts on the side of the pull, footed on slab plates
    for (const [j, second] of [[r.spreader, false], [r.spreader2, true]]) {
      if (j == null) continue;
      const L = model.bents[j], toward = Math.sign(b.y - L.y) || 1;
      drawSpreader(rigs, sill, L, second);
      for (const sx of [-1, 1]) kick.push([[sx * (L.postX - 6), L.y, sill + L.postL - 4],
                                         [sx * (L.postX - 16), Math.min(y1 - 6, Math.max(y0 + 6, L.y + toward * 100)), 0]]);
      const w = second ? rigs.winch2 : rigs.winch;
      w.visible = true;
      w.position.set(20, L.y + toward * 45, 0);           // on the slab, in the bay, line through a lead block
    }
    setGuys(rigs, kick);
  }
  setLines(rigs, [...s.lines, ...(s.poles || []).map(q => [[q[0], q[1], q[2]], [q[0], q[1], q[3]], 'steel'])]);
  const st = s.step || tl.steps[0];
  applyView(cur, V.renderer, s, st);
  issueFrame(cur, s, st);                            // P17: issues red, joints at their limit yellow
  turnPieces(objs, s);
  drawTilt(cur.trigs, objs, s, model);
  drawGirts(cur.girts3, s, model, pl);
  $('stepTitle').textContent = `${st.code}  ${st.title}`;
  $('stepTitle').classList.toggle('stop', !!st.stop || !!st.issue);
  $('stepNote').textContent = st.note;
  $('stepRead').textContent = st.read ? st.read(s) || '' : '';
  $('scrub').value = String(Math.round(T / tl.total * 1000));
  $('clock').textContent = `${fmt(T)} / ${fmt(tl.total)}`;
  setStepActive(tl.steps.indexOf(st));
}

const fmt = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// pieces turned in their bent's (u, v) plane about a point (tilt framing, post hinges): after the view's shifts
function turnPieces(objs, s) {
  objs.forEach((o, i) => {
    const bs = s.bents[i];
    for (const m of o.bent.members) {
      const g = o.meshes[m.id], r = bs.rot[m.id];
      if (!r) { g.rotation.x = 0; continue; }
      const c = Math.cos(r[0]), sn = Math.sin(r[0]), py = r[1] - PIN_U, pz = r[2];
      g.rotation.x = r[0];
      g.position.y += py - (py * c - pz * sn);
      g.position.z += pz - (py * sn + pz * c);
    }
  });
}

function onSlab(x, y) {
  const m = cur.model, W2 = m.bents[0].postX - ((m.building.wall && m.building.wall.thick) || 10) / 2;
  return Math.abs(x) <= W2 + 0.5 && y >= m.bents[0].y - 0.5 && y <= m.bents.at(-1).y + 0.5;
}

function loop(now) {
  flash(now); flashWarn(now);
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (playing && cur) {
    if (cur.pv) T = previewAdvance(cur.pv, T, dt * speed);     // apparatus preview: raising only, over and over
    else { const nT = Math.min(T + dt * speed, cur.tl.total), at = issueStep(cur, T, nT);   // P17: stop at each issue
      if (at != null) { T = at; setPlaying(false); } else { T = nT; if (T >= cur.tl.total) setPlaying(false); } }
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

$('play').addEventListener('click', () => { if (cur && T >= cur.tl.total) { T = 0; issueReset(cur); } setPlaying(!playing); });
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
        const m = METHODS[fromLink.raise], sym = { ok: '✓', tight: '⚠', bad: '✗' };
        const fit = cur.pl.order.map(i => `${MLETTER[cur.pl.rig] || ''}${i + 1} ${sym[cur.pl.bents[i].level]}`).join('  ');
        previewLayout(`${m ? m.label.toLowerCase() : 'no rig chosen'} — ${fit}`);
        cur.pv = previewSegs(cur.tl, cur.model.bents.length);
        if (cur.pv.length) { T = cur.pv[0][0]; draw(); setPlaying(true); }
        return;
      }
      const tm = /[#&]t=([\d.]+)/.exec(location.hash);
      if (tm && cur) { T = Math.min(Number(tm[1]), cur.tl.total); draw(); }
      return;
    }
  } catch (err) { $('msg').textContent = `The link's design could not be read (${err.message}); showing the sample.`; }
  try { start(await loadDefault(), 'Sample design: 24 x 37′ 1″ frame, 3 bays (13′ 1″ front bay)'); }
  catch (err) { $('msg').textContent = `No design to show: ${err.message}`; }
})();

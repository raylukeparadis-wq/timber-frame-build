// The build as a list of steps, made from the plan. Each step changes a state object over
// its duration (t 0..1); the state at any time is every earlier step at t = 1, then the
// current one at its fraction. The app draws the state.
import { RIG, bentName } from './planner.js?v=20261228a';
import { methodRigStep, methodRaiseSteps } from './methodsteps.js?v=20261228a';
import { addTilt } from './tiltsteps.js?v=20261228a';
import { addPostHinge } from './posthinge.js?v=20261228a';
import { planAssembly, checkSupport, loadText, setTieSteel } from './assembly.js?v=20261228a';
import { markJoints } from './issues.js?v=20261228a';
import { orderSteps } from './ordersteps.js?v=20261228a';
import { girtPlan, addGirtHang, addGirtSeat, addGirtLast } from './girthang.js?v=20261228a';
import { supportRegions, homePose, forwardPose, linePose, cornerPose, doorBlocks } from './supports.js?v=20261228a';

// step codes, all capitals: rig letter and bent number (front = 1), '-', stage letter, count (Q1-K3, Q1-U2, Q1-H1)
export const MLETTER = { quadrant: 'Q', axle: 'A' };
export const bentLetter = (i, n) => String(i + 1);

const D2R = Math.PI / 180;
const ease = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

// what's left for phase 2, by kind: "2 queens, collar, 2 queen braces, slab post"
const KIND = { kingpost: ['king post', 'king posts'], queen: ['queen', 'queens'], collar: ['collar', 'collars'], post: ['slab post', 'slab posts'], brace: ['brace', 'braces'],
               tie: ['tie', 'ties'], girt: ['girt', 'girts'], header: ['header', 'headers'], qbrace: ['queen brace', 'queen braces'] };
function phase2Text(b, ids) {
  const n = {};
  for (const m of b.members) if (ids.has(m.id)) n[m.kind] = (n[m.kind] || 0) + 1;
  return Object.entries(n).map(([k, c]) => { const w = KIND[k] || [k, k + 's']; return c > 1 ? `${c} ${w[1]}` : w[0]; }).join(', ');
}

export function newState(model) {
  const bents = model.bents.map(() => ({ th: 0, pz: RIG.pinUp, shown: new Set(), fixed: new Set(), drop: {}, late: {}, slide: {}, rot: {}, carts: false,
                                          cartPose: null, ghost: null, shift: 0, asmSup: null, ph: null }));
  return { bents, rig: null, lines: [], guys: [], read: '', sup: null, hl: null, tilt: null, girts: {} };
}

// orders: { bent index: steps } made in the bent assembly puzzle; those bents are built in that order
export function buildSteps(model, plan, orders = {}) {
  const B = model.bents, S = [], W = (x, yz) => [x, yz[0], model.building.sill + yz[1]];
  const lb = v => `${Math.round(v).toLocaleString()} lb`;
  const add = (bent, title, note, dur, apply, read) => S.push({ bent, title, note, dur, apply, read, stg: add.stg, mk: add.mk });
  add.last = () => S[S.length - 1];
  add.stg = 'R'; add.mk = 'T';
  let stopped = false;
  const gp = girtPlan(model, plan);
  for (const i of plan.order) {
    const b = B[i], p = plan.bents[i], st = p.strut, nm = bentName(b, true);
    add.mk = MLETTER[p.method] || 'Q';
    p.regions = supportRegions(b, p);
    if (p.blocked) {
      const issueIds = b.members.map(m => m.id);
      const rec = (plan.rec || []).filter(r => r.key !== p.method).map(r => r.label);
      S.push({ bent: i, stop: true, stg: 'STOP', mk: add.mk, title: `${nm} can't be raised with this rig — the build stops here`,
               note: `${p.blocked}. ` + (rec.length ? `Rigs that raise every bent: ${rec.join(', ')} (choose one in the designer). `
                     : 'Neither rig raises every bent: change the bays or the bent in the designer. ') + 'The bents after this one are not shown.', dur: 3,
               apply: (s) => { s.rig = null; s.lines = []; s.read = ''; }, issue: { i, ids: issueIds, txt: 'the rig can’t raise it' } });
      stopped = true;
      break;
    }
    const Hs = new Set(p.H || []);
    const keep = m => !Hs.has(m.id);
    setTieSteel(b.tiejoin !== 'butt');               // splice plates only where this bent's tie has them (P16)
    addGirtHang(add, i, nm, model, gp);             // side girts hung on the bent behind before this one rises (P13)
    add.stg = 'R';
    methodRigStep(add, i, nm, p, model);
    if (p.how === 'tilt') {                         // framed tilted, steps 1–11, then its post hinges, 12–26
      addTilt(add, i, nm, b, p, model);
      addGirtSeat(add, i, nm, model, gp);
      addPostHinge(add, i, nm, b, p, model, B, 12);
      continue;
    }
    if (p.outside > 0) add(i, `${nm}: carts and posts outside, on grade`, `It reaches about ${Math.round(p.outside / 12)} ft past ` +
        'the slab lying flat: carts and posts cut to height carry those pieces (supports only; every anchor stays on the slab)', 1.2, () => {});
    // assembly on the carts: each piece slides home onto its tenons; supports checked after each step
    add.stg = 'K';
    // the end carts sit forward, toward the queen end. Before the door frame goes in they turn 45
    // degrees under the corners where the outer door posts meet their headers; otherwise they roll
    // back under the girt line before the first girt. Once both corner posts are on, they go home
    // under the tie, ready for the queens.
    if (orders[i]) orderSteps(add, i, nm, b, keep, orders[i], i === 0);   // built in the puzzle's order
    else {
    const corners = b.members.filter(m => m.kind === 'post' && m.role === 'corner' && keep(m)).map(m => m.id);
    const cornersIn = set => corners.every(id => set.has(id));
    // where the outer door posts would lose the carts, timber blocks cut to height go under them first
    const blocks = doorBlocks(b, p).filter(r => keep({ id: r.post }));
    const fwd = forwardPose(b), home = { ...homePose(b), blk: blocks.length > 0 }, diag = cornerPose(b);
    const blockH = b.vRange[0] - (p.mp ? p.mp.piv.vP : 0) + model.building.sill + (p.mp ? p.mp.piv.pz0 : RIG.pinUp);
    const girts = b.members.filter(m => m.group === 'girts' && keep(m));
    const doorFrame = b.members.filter(m => keep(m) && (m.kind === 'header' || (m.kind === 'post' && m.role !== 'corner' && Math.abs((m.x0 + m.x1) / 2) > 24)));
    const low = girts.length ? linePose(b, girts.reduce((a, m) => a + (m.u0 + m.u1) / 2, 0) / girts.length) : null;
    const poseFor = set => (cornersIn(set) ? home : diag && doorFrame.some(m => set.has(m.id)) ? diag
      : low && girts.some(m => set.has(m.id)) ? low : fwd);
    const regionsFor = set => supportRegions(b, p, poseFor(set));
    let cartAt = fwd;
    const same = (a, c) => a.du === c.du && a.cx === c.cx && a.ang === c.ang;
    const rollCarts = (to, title, note) => {
      const from = cartAt, regs = supportRegions(b, p, to), sup2 = checkSupport(b, new Set(placed), asm.joints, regs, i === 0);
      add(i, `${nm}: ${title}`, note, 1.3, (s, t) => {
        const e = ease(t), mix = k => from[k] + (to[k] - from[k]) * e;
        s.bents[i].carts = true; s.bents[i].cartPose = { du: mix('du'), cx: mix('cx'), ang: mix('ang'), blk: to.blk || from.blk };
        s.sup = { i, st: sup2.st, stuck: null }; s.hl = null;
      }, () => loadText(sup2, regs));
      cartAt = to;
    };
    const asm = planAssembly(b, keep, regionsFor, i === 0, cornersIn), placed = new Set(), byId = Object.fromEntries(b.members.map(m => [m.id, m]));
    for (const stp of asm.steps) {
      const before = cornersIn(placed), next = new Set([...placed, ...stp.ids]), want = poseFor(next);
      if (want === diag && !same(cartAt, diag))
        rollCarts(diag, 'end carts turned 45° under the door-post corners', `On their swivel-lock wheels the end carts ` +
          'turn and roll so each sits under the corner where an outer door post meets its header, carrying both');
      else if (want === low && !same(cartAt, low))
        rollCarts(low, 'end carts rolled back under the girt line', `The end carts and their outrigger trestles roll ` +
          `${Math.round(Math.abs(low.du - cartAt.du))}" toward the post feet to carry the girts until the corner posts are on`);
      stp.ids.forEach(id => placed.add(id));
      const at = cartAt, regs = supportRegions(b, p, at);
      const sup = checkSupport(b, new Set(placed), asm.joints, regs, i === 0);
      const bad = [...sup.st].filter(([, v]) => v === 'none').map(([id]) => byId[id]);
      if (stp.stuck) bad.push(...stp.ids.map(id => byId[id]).filter(m => !bad.includes(m)));
      const two = [...sup.st].filter(([, v]) => v === 'two').length;
      const w = stp.ids.reduce((a, id) => a + byId[id].w, 0), ids = new Set(stp.ids);
      const note = `${stp.ids.length} piece${stp.ids.length > 1 ? 's' : ''}, ≈ ${lb(w)}` +
        (two ? '; corner posts put on by two people while the door posts are held' : '') +
        (bad.length ? `; NO SUPPORT under ${bad.map(m => m.id).join(', ')}` : '');
      add(i, `${nm}: ${/^(assembly Q|tie halves: brought)/.test(stp.label) ? '' : 'assemble — '}${stp.label}`, note, 1.3, (s, t) => {
        const k = 1 - ease(t), bs = s.bents[i];
        bs.carts = true;
        for (const id of stp.ids) {
          const mv = stp.moves[id];
          const b0 = (stp.base && stp.base[id]) || [0, 0, 0];
          bs.shown.add(id); bs.slide[id] = [b0[0] + mv[0] * k, b0[1] + mv[1] * k]; bs.drop[id] = b0[2] + mv[2] * k;
        }
        s.sup = { i, st: sup.st, stuck: stp.stuck ? ids : null }; s.hl = { i, ids, seated: t > 0.97 };
        bs.cartPose = at;
      }, () => loadText(sup, regs) + (bad.length ? '   ·   NO SUPPORT: ' + bad.map(m => m.id).join(', ') : ''));
      if (bad.length) add.last().issue = { i, ids: bad.map(m => m.id), txt: stp.stuck ? "can't go in: its joints close from two directions" : 'no support under it' };   // P17
      if (!before && cornersIn(placed) && blocks.length) {
        const bp = { ...cartAt, blk: true }, regs = supportRegions(b, p, bp), sup3 = checkSupport(b, new Set(placed), asm.joints, regs, i === 0);
        add(i, `${nm}: timber blocks under the outer door posts`, `One block each side, cut to ${Math.round(blockH * 4) / 4}" ` +
            `(slab to the underside of the bent), set under each outer door post near its foot before the carts move`, 1.2, (s) => {
          s.bents[i].carts = true; s.bents[i].cartPose = bp; s.sup = { i, st: sup3.st, stuck: null }; s.hl = null;
        }, () => loadText(sup3, regs));
        cartAt = bp;
      }
      if (!before && cornersIn(placed) && !same(cartAt, home))
        rollCarts(home, 'end carts rolled under the tie', `Both corner posts are on; the end carts and their outrigger ` +
          `trestles ${cartAt.ang ? 'straighten and ' : ''}roll to their place under the tie, ready for the queens`);
    }
    }
    add.stg = 'L';
    methodRaiseSteps(add, i, nm, p, model);
    add.stg = 'X';
    add(i, `${nm} standing`, 'Rigs stripped and moved to the next bent', 1.4, (s) => {
      s.rig = null; s.lines = []; s.read = '';
    });
    addGirtSeat(add, i, nm, model, gp);
    if (Hs.size) {
      add.stg = 'P';
      add(i, `${nm}: still to fit — ${phase2Text(b, Hs)}`, (p.how === 'fullk' ? 'Lying flat with it, the king post came within 4″ of the bent ahead; it goes on ' +
          'by post hinge (H) once every bent stands (shown in outline)' : 'They didn\'t fit lying flat in the bay; they go on by post hinge (H) once every bent ' +
          'stands (shown in outline)'), 2, (s) => { s.bents[i].ghost = Hs; });
    }
  }
  // post hinges for the bents framed flat without their queens, collar or king post, once every bent stands
  if (!stopped) for (const i of plan.order) {
    const p = plan.bents[i];
    if (!['flat', 'fullk'].includes(p.how) || !(p.H || []).length) continue;
    add.mk = MLETTER[p.method] || 'Q';
    addPostHinge(add, i, bentName(B[i], true), B[i], p, model, B, 1);
  }
  if (!stopped) addGirtLast(add, model, gp);        // bay 1 tipped in with loose tenons; girts not hung
  add.stg = 'X';
  if (!stopped) add(null, 'All bents standing', (gp ? 'Side girts in. ' : '') + 'Next: plates, purlins, principal and common rafters, and the ridge', 2.5, (s) => {
    s.rig = null; s.lines = []; s.read = '';
  });
  // the rack-and-pinion rig lets the post feet down in place of the rig's own gear (P15)
  if (model.building.lowgear === 'rack') for (const st of S) if (st.stg === 'D' && /lower|crank the feet|Let down/.test(st.title)) {
    st.title = st.title.replace(/crank the feet down/, 'lower the feet');
    st.note = 'Rack-and-pinion lowering rig at each post: one crank on its self-locking worm turns the cross shaft, and the pinions run the racks on both sides of the post down together' +
      ` (the carriages ride in the guide frames on the wall brackets, pinned to ${model.building.collars ? 'the collar\'s bosses' : 'the bolt-on clamp collar, which comes off once the post is down'})` + (/centre post/.test(st.note) ? ', the centre post onto the slab' : '');
  }
  // stable codes: bent letter, method letter, '-', stage letter and its count
  const n = B.length, cnt = {};
  for (const s of S) {
    const key = s.bent === null ? 'ALL-' : `${s.mk || 'Q'}${bentLetter(s.bent, n)}-`;
    if (s.stg === 'STOP') { s.code = key + 'STOP'; continue; }
    const k = key + (s.stg || 'X'); cnt[k] = (cnt[k] || 0) + 1; s.code = k + cnt[k];
  }
  let t = 0;
  for (const s of S) { s.t0 = t; t += s.dur; }
  markJoints(model, S, stateAt);                     // joints at their limit or failing, as they go in (P17)
  return { steps: S, total: t, stopped };
}

export function stateAt(model, tl, T) {
  const s = newState(model);
  for (const st of tl.steps) {
    if (T >= st.t0 + st.dur) st.apply(s, 1);
    else { if (T >= st.t0) { st.apply(s, (T - st.t0) / st.dur); s.step = st; } break; }
    s.step = st;
  }
  return s;
}

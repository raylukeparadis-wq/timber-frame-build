// The build as a list of steps, made from the plan. Each step changes a state object over
// its duration (t 0..1); the state at any time is every earlier step at t = 1, then the
// current one at its fraction. The app draws the state.
import { RIG, bentYZ, unitYZ, tackleAt, slideAt, unitLineAt, unitLowest } from './planner.js?v=20261222c';
import { UNIT_GROUPS } from './model.js?v=20261222c';
import { methodRigStep, methodRaiseSteps, slideTracksStep } from './methodsteps.js?v=20261222c';
import { planAssembly, checkSupport, loadText } from './assembly.js?v=20261222c';
import { orderSteps } from './ordersteps.js?v=20261222c';
import { addHinge } from './hingesteps.js?v=20261222c';
import { supportRegions, homePose, forwardPose, linePose, cornerPose, doorBlocks } from './supports.js?v=20261222c';

// method letters for the step codes (bent letter, method letter, '-', stage letter, count)
export const MLETTER = { tripod: 'T', quadrant: 'Q', axle: 'A', counter: 'C', slide: 'S', neighbour: 'N' };
export const bentLetter = (i, n) => (i === 0 ? 'F' : i === n - 1 ? 'B' : String(i + 1));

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
  const bents = model.bents.map(() => ({ th: 0, pz: RIG.pinUp, shown: new Set(), fixed: new Set(), kp: null, drop: {}, late: {}, slide: {}, carts: false, cartPose: null, ghost: null, shift: 0, asmSup: null,
                                          unit: null, unitRig: { tie: false, onUnit: false, spr: false } }));
  return { bents, rig: null, lines: [], guys: [], read: '', sup: null, hl: null };
}

// orders: { bent index: steps } made in the bent assembly puzzle; those bents are built in that order
export function buildSteps(model, plan, orders = {}) {
  const B = model.bents, S = [], W = (x, yz) => [x, yz[0], model.building.sill + yz[1]];
  const lb = v => `${Math.round(v).toLocaleString()} lb`;
  const add = (bent, title, note, dur, apply, read) => S.push({ bent, title, note, dur, apply, read, stg: add.stg, mk: add.mk });
  add.stg = 'R'; add.mk = 'T';
  let stopped = false;
  for (const i of plan.order) {
    const b = B[i], p = plan.bents[i], st = p.strut, nm = b.name[0].toUpperCase() + b.name.slice(1);
    add.mk = MLETTER[p.method] || 'T';
    p.regions = supportRegions(b, p);
    if (p.blocked) {
      S.push({ bent: i, stop: true, stg: 'STOP', mk: add.mk, title: `${nm} bent can't be raised in this bay — the build stops here`,
               note: `${p.blocked} Widen the bays in the designer, or raise the bents in another order; ` +
                     'the bents after this one are not shown.', dur: 3,
               apply: (s) => { s.rig = null; s.lines = []; s.read = ''; } });
      stopped = true;
      break;
    }
    const ph2 = new Set(p.phase2 || []), stood = new Set(p.stood || []), after = new Set(p.after || []), hinge = new Set(p.hinge || []);
    const keep = m => !ph2.has(m.id) && !stood.has(m.id) && !after.has(m.id) && !hinge.has(m.id);
    const pz = p.pz ?? RIG.pinUp, drop = pz - RIG.pinDown;
    // an inside bent's slab posts stand first, braced, so the bent is lowered onto them
    if (stood.size) {
      add.stg = 'R';
      add(i, `${nm} bent: centre post stood and braced`, `On its mark on the slab, plumbed and held by kickers set ` +
          `outside the bent's swing; its ${b.members.find(m => stood.has(m.id)).tenonUp || 4}" top tenon waits for the tie`, 1.6, (s, t) => {
        for (const id of stood) s.bents[i].fixed.add(id);
      });
    }
    const how = p.lift === 'tripod' ? 'the tripod' : `a tackle on ${B[p.lifter].name} bent's queen tops`;
    add.stg = 'R';
    if (p.mp) methodRigStep(add, i, nm, p, model);
    else add(i, `${nm} bent: slide base and lift rig`, `Cants ${Math.round(p.cantLen)}" on both side sills, foot rigs at ` +
        `the post feet${p.setback ? `, set ${p.setback}" back from its line so it fits lying flat` : ''}; lifted by ${how}`, 1.6, (s) => {
      s.rig = { i, slide: { cantLen: p.cantLen, sledB: st ? st.sb : null, stopB: st ? st.stop : null, struts: false, foot: true },
                tripod: p.lift === 'tripod', spreader: p.lift === 'tripod' ? null : p.lifter };
      s.bents[i].th = 0; s.bents[i].pz = pz; s.bents[i].carts = true; s.bents[i].cartPose = forwardPose(b);
    });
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
      add(i, `${nm} bent: ${title}`, note, 1.3, (s, t) => {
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
      add(i, `${nm} bent: ${/^(assembly Q|tie halves: brought)/.test(stp.label) ? '' : 'assemble — '}${stp.label}`, note, 1.3, (s, t) => {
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
      if (!before && cornersIn(placed) && blocks.length) {
        const bp = { ...cartAt, blk: true }, regs = supportRegions(b, p, bp), sup3 = checkSupport(b, new Set(placed), asm.joints, regs, i === 0);
        add(i, `${nm} bent: timber blocks under the outer door posts`, `One block each side, cut to ${Math.round(blockH * 4) / 4}" ` +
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
    if (p.mp) methodRaiseSteps(add, i, nm, p, model);
    if (!p.mp) add(i, `${nm} bent: lift the top end`, p.lift === 'tripod' ? '3:1 tackle from the tripod head; winch brake holds it'
        : `3:1 tackle from a spreader on ${B[p.lifter].name} bent; that bent guyed back`, 3.2, (s, t) => {
      const th = 25 * D2R * ease(t);
      s.bents[i].th = th;
      const k = tackleAt(b, p, th);
      s.lines = [[[0, p.head[0], model.building.sill + p.head[1] - 4], W(0, k.hook), 'rope']];
      s.read = `Angle ${(th / D2R).toFixed(0)}°   line ≈ ${lb(k.T)} (≈ ${lb(k.T / 3)} on the winch)`;
    }, (s) => s.read);
    if (st) add(i, `${nm} bent: struts pinned, sleds winched to plumb`, `Struts ${Math.round(st.L)}" from brackets ` +
                `${st.ja}" up the posts; sleds start ${st.sb}" back, hard stops at ${Math.round(st.stop)}". Each sled is pulled ` +
                'by a rope from its front eye over a turning block on the cant end, down to a floor block, inboard to the ' +
                'equalizing pulley, then a 3:1 tackle to the winch on its slab eye plate', 5, (s, t) => {
      const th = (25 + 65 * ease(t)) * D2R;
      s.bents[i].th = th;
      const k = slideAt(b, p, th);
      s.rig.slide.sledB = k.sled;
      s.rig.slide.struts = k.top;
      s.lines = t < 0.15 ? s.lines : [];
      s.read = `Angle ${(th / D2R).toFixed(0)}°   sleds ${Math.round(k.sled)}" back   strut ≈ ${lb(k.strut)}   ` +
               `sled pull ≈ ${lb(k.pull)}   winch (3:1) ≈ ${lb(k.pull / 3)}`;
    }, (s) => s.read);
    if (p.late.length) add(i, `${nm} bent: slab post walked in at plumb`, 'Under the splice, its slab collar on, ' +
                           'while the bent is still up on its foot rigs', 2, (s, t) => {
      for (const id of p.late) { s.bents[i].shown.add(id); s.bents[i].late[id] = 70 * (1 - ease(t)); }
    });
    if (p.setback) add(i, `${nm} bent: slid ${p.setback}" to its line`, `Framed with its feet ${p.setback}" back from its line ` +
        `so its corner posts and tie fit lying flat; now plumb, guyed both ways and the struts unpinned, it is winched ` +
        `${p.setback}" along the sills on its foot rigs to its line`, 2, (s, t) => {
      s.bents[i].shift = p.setback * ease(t); if (s.rig && s.rig.slide) s.rig.slide.struts = null; s.lines = [];
      s.read = `Moved ${(p.setback * ease(t)).toFixed(1)}" of ${p.setback}"`;
    }, (s) => s.read);
    if (!p.mp) add.stg = 'D';
    if (!p.mp) add(i, `${nm} bent: crank the feet down onto the tenons`, stood.size
        ? `Both foot rigs together, ${drop}": the corner posts' stub tenons into the sills and the centre post's tenon up into the tie, together; collars bolted and lagged`
        : 'Both foot rigs together; collars bolted and lagged',
        2, (s, t) => { s.bents[i].pz = lerp(pz, RIG.pinDown, ease(t)); s.read = `Down ${(drop * ease(t)).toFixed(1)}" of ${drop}"`; },
        (s) => s.read);
    if (after.size) add(i, `${nm} bent: centre braces in`, 'Each slid along its own line into the centre post and the tie; ' +
        'kickers off the centre post', 1.6, (s, t) => {
      for (const id of after) { s.bents[i].shown.add(id); s.bents[i].drop[id] = -14 * (1 - ease(t)); }
    });
    add.stg = 'X';
    add(i, `${nm} bent standing`, 'Rigs stripped and moved to the next bent', 1.4, (s) => {
      s.rig = null; s.lines = []; s.read = '';
    });
    if (p.mp && p.mp.key === 'slide') {               // the tracks cross the next bent's line: they can't stay
      const nx = plan.order.slice(plan.order.indexOf(i) + 1).find(j => plan.bents[j].mp && plan.bents[j].mp.key === 'slide');
      slideTracksStep(add, i, nm, nx != null ? B[nx].name : null);
    }
    if (ph2.size) {
      add.stg = 'P';
      const left = phase2Text(b, ph2), byUnit = plan.units.some(u => u.i === i);
      add(i, `${nm} bent: still to fit — ${left}`, byUnit
        ? `They didn't fit lying flat in the bay; they go up by the unit raise once every bent stands (shown in outline)`
        : `They didn't fit lying flat in the bay; shown in outline where they will go`, 2, (s) => { s.bents[i].ghost = ph2; });
    }
    if (hinge.size && !p.defer) addHinge(add, i, nm, b, p, model, B);
  }
  if (!stopped) for (const up of plan.units) {
    addUnit(S, model, plan, up, W, lb);
    const p = plan.bents[up.i], b = B[up.i];
    if ((p.hinge || []).length) { add.mk = 'U'; addHinge(add, up.i, b.name[0].toUpperCase() + b.name.slice(1), b, p, model, B); }
  }
  add.stg = 'X'; add.mk = 'T';
  const united = new Set(plan.units.map(u => u.i));
  const rest = plan.order.filter(i => (plan.bents[i].phase2 || []).length && !united.has(i)).map(i => B[i].name);
  if (!stopped) add(null, 'All bents standing', (rest.length ? `Still to fit on ${rest.join(', ')} bent${rest.length > 1 ? 's' : ''}; then ` : 'Next: ') +
      'plates, purlins, principal and common rafters, and the ridge', 2.5, (s) => {
    s.rig = null; s.lines = []; s.read = '';
  });
  // stable codes: bent letter, method letter, '-', stage letter and its count
  const n = B.length, cnt = {};
  for (const s of S) {
    const key = s.bent === null ? 'ALL-' : `${bentLetter(s.bent, n)}${s.mk || 'T'}-`;
    if (s.stg === 'STOP') { s.code = key + 'STOP'; continue; }
    const k = key + (s.stg || 'X'); cnt[k] = (cnt[k] || 0) + 1; s.code = k + cnt[k];
  }
  let t = 0;
  for (const s of S) { s.t0 = t; t += s.dur; }
  return { steps: S, total: t, stopped };
}

function addUnit(S, model, plan, up, W, lb) {
  const B = model.bents, i = up.i, b = B[i], p = plan.bents[i], U = RIG.unit, sill = model.building.sill;
  const nm = b.name[0].toUpperCase() + b.name.slice(1);
  const mem = b.members.filter(m => UNIT_GROUPS.includes(m.group));
  const frame = mem.filter(m => m.group !== 'qbraces');
  const slabZ = -sill + 6;
  const dzAt = psi => slabZ - unitLowest(b, p, up, psi, frame);
  const pt = (st, u, v) => { const yz = unitYZ(p, b, st.psi, st.pz, u, v, up.q0, up.vp); return W(0, [yz[0], yz[1] + st.dz]); };
  const qx = b.queens.map(q => (q.x0 + q.x1) / 2), v0 = b.queens[0].v0, T = b.tieV[1] - b.tieV[0];
  const head = j => [0, B[j].y, sill + B[j].queenTop + 1];
  const STG = ['R', 'K', 'L', 'L', 'L', 'L', 'L', 'D', 'X'];
  let sk = 0;
  const add = (title, note, dur, apply, read) => S.push({ bent: i, title, note, dur, apply, read, stg: STG[sk++] || 'X', mk: 'U' });
  const set = (s, o) => { s.bents[i].unit = { ...(s.bents[i].unit || {}), ...o }; return s.bents[i].unit; };
  add(`${nm} bent queens: foot rigs onto the tie`, 'Both sill foot rigs, clamped round the tie at the queens; ' +
      `spreaders on ${B[up.near].name} and ${B[up.far].name} bents`, 1.8, (s) => {
    s.bents[i].unitRig.tie = true; s.bents[i].ghost = null;
    s.rig = { i, slide: null, tripod: false, spreader: up.near, spreader2: up.far };
  });
  add(`${nm} bent queens: framed on the slab`, 'Queens driven onto the collar tenons and pegged; sleeves and caps on',
      2.2, (s, t) => {
    set(s, { psi: 90, pz: U.pUp, dz: dzAt(90) + 30 * (1 - ease(t)), show: true });
    s.bents[i].unitRig.onUnit = t > 0.6;
  }, () => `Unit ≈ ${lb(up.mass.W)}`);
  add(`${nm} bent queens: foot-hoist spreader in its stirrups`, '2-leg sling to the near tackle', 1.4, (s) => {
    s.bents[i].unitRig.spr = true;
  });
  add(`${nm} bent queens: lift the foot end`, 'The top end walks along the slab as it tips up', 3, (s, t) => {
    const psi = 90 + 90 * ease(t), u = set(s, { psi, dz: dzAt(psi) });
    s.lines = [[head(up.near), pt(u, up.q0 + 3.5, v0 + T + 7.5), 'rope']];
  });
  const dzHang = () => dzAt(180);
  add(`${nm} bent queens: hanging foot-up, winched to the pins`, 'In front of the tie; sleeves rise between the ' +
      'guide frames', 2.4, (s, t) => {
    const u = set(s, { psi: 180, dz: dzHang() * (1 - ease(t)) });
    s.lines = [[head(up.near), pt(u, up.q0 + 3.5, v0 + T + 7.5), 'rope']];
  });
  add(`${nm} bent queens: pin stubs in; spreader off`, 'The rig pins carry the unit', 1.4, (s) => {
    s.bents[i].unitRig.spr = false; s.lines = [];
  });
  add(`${nm} bent queens: swing it over the tie`, `${B[up.near].name} tackle lifts it past level, ${B[up.far].name} ` +
      'tackle takes it over the top; bridle on both caps', 5, (s, t) => {
    const psi = 180 * (1 - ease(t)), u = set(s, { psi, dz: 0 });
    const hd = psi > 85 ? head(up.near) : head(up.far);
    const eyes = qx.map(x => { const e = pt(u, b.queenTop + 3, v0 + T / 2); e[0] = x; return e; });
    const ring = hd.map((h, k) => h + ((eyes[0][k] + eyes[1][k]) / 2 - h) * 0.82);
    s.lines = [[hd, ring, 'rope'], [ring, eyes[0], 'sling'], [ring, eyes[1], 'sling']];
    if (psi <= 85) s.lines.push([head(up.near), ring, 'hold']);
    s.read = `Swing ${Math.round(180 - psi)}°   line ≈ ${lb(unitLineAt(b, p, up, psi, [hd[1], hd[2] - sill]))}`;
  }, (s) => s.read);
  add(`${nm} bent queens: crank both rigs down`, 'Queens and collar drop 5-1/2" onto the foot tenons', 2.2, (s, t) => {
    set(s, { pz: lerp(U.pUp, U.pinA, ease(t)) }); s.lines = [];
    s.read = `Down ${(5.5 * ease(t)).toFixed(1)}" of 5.5"`;
  }, (s) => s.read);
  add(`${nm} bent queens: seated; rigs off, queen braces in`, 'Drawbore pegs through the queen feet', 1.6, (s) => {
    s.bents[i].unitRig = { tie: false, onUnit: false, spr: false };
    set(s, { braces: true }); s.rig = null; s.read = '';
  });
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

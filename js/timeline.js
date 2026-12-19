// The build as a list of steps, made from the plan. Each step changes a state object over
// its duration (t 0..1); the state at any time is every earlier step at t = 1, then the
// current one at its fraction. The app draws the state.
import { RIG, bentYZ, unitYZ, tackleAt, slideAt, unitLineAt, unitLowest } from './planner.js';
import { UNIT_GROUPS } from './model.js';
import { methodRigStep, methodRaiseSteps } from './methodsteps.js';
import { planAssembly, checkSupport, loadText } from './assembly.js';
import { supportRegions, endCartShift } from './supports.js';

// method letters for the step codes (bent letter, method letter, '-', stage letter, count)
export const MLETTER = { tripod: 'T', quadrant: 'Q', axle: 'A', counter: 'C', slide: 'S', neighbour: 'N' };
export const bentLetter = (i, n) => (i === 0 ? 'F' : i === n - 1 ? 'B' : String(i + 1));

const D2R = Math.PI / 180;
const ease = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

export function newState(model) {
  const bents = model.bents.map(() => ({ th: 0, pz: RIG.pinUp, shown: new Set(), drop: {}, late: {}, slide: {}, carts: false, cartShift: null,
                                          unit: null, unitRig: { tie: false, onUnit: false, spr: false } }));
  return { bents, rig: null, lines: [], guys: [], read: '', sup: null, hl: null };
}

export function buildSteps(model, plan) {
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
    const lateSet = new Set(p.late);
    const keep = m => !lateSet.has(m.id) && !(p.defer && UNIT_GROUPS.includes(m.group));
    const how = p.lift === 'tripod' ? 'the tripod' : `a tackle on ${B[p.lifter].name} bent's queen tops`;
    add.stg = 'R';
    if (p.mp) methodRigStep(add, i, nm, p, model);
    else add(i, `${nm} bent: slide base and lift rig`, `Cants ${Math.round(p.cantLen)}" on both side sills, foot rigs at ` +
        `the post feet; lifted by ${how}`, 1.6, (s) => {
      s.rig = { i, slide: { cantLen: p.cantLen, sledB: st ? st.sb : null, stopB: st ? st.stop : null, struts: false, foot: true },
                tripod: p.lift === 'tripod', spreader: p.lift === 'tripod' ? null : p.lifter };
      s.bents[i].th = 0; s.bents[i].pz = RIG.pinUp; s.bents[i].carts = true; s.bents[i].cartShift = endCartShift(b);
    });
    // assembly on the carts: each piece slides home onto its tenons; supports checked after each step
    add.stg = 'K';
    // the end carts sit forward, toward the queen end; they roll back under the girt line before the
    // first girt goes in, and under the tie once both corner posts are on
    const shift = endCartShift(b), corners = b.members.filter(m => m.kind === 'post' && m.role === 'corner' && keep(m)).map(m => m.id);
    // the low pieces the end carts roll back to carry: girts and door post ties, or the door headers
    const girts = b.members.filter(m => (m.group === 'girts' || m.group === 'headers') && keep(m));
    const lowName = girts.some(m => m.group === 'girts') ? 'girt' : 'header';
    const girtShift = girts.length ? girts.reduce((a, m) => a + (m.u0 + m.u1) / 2, 0) / girts.length - (b.tieU0 + b.tieU1) / 2 : null;
    const cornersIn = set => corners.every(id => set.has(id));
    const shiftFor = set => (cornersIn(set) ? 0 : girtShift !== null && girts.some(m => set.has(m.id)) ? girtShift : shift);
    const regionsFor = set => supportRegions(b, p, shiftFor(set));
    let cartAt = shift;
    const rollCarts = (to, title, note) => {
      const from = cartAt, regs = supportRegions(b, p, to), sup2 = checkSupport(b, new Set(placed), asm.joints, regs, i === 0);
      add(i, `${nm} bent: ${title}`, note, 1.2, (s, t) => {
        s.bents[i].carts = true; s.bents[i].cartShift = from + (to - from) * ease(t);
        s.sup = { i, st: sup2.st, stuck: null }; s.hl = null;
      }, () => loadText(sup2, regs));
      cartAt = to;
    };
    const asm = planAssembly(b, keep, regionsFor, i === 0), placed = new Set(), byId = Object.fromEntries(b.members.map(m => [m.id, m]));
    for (const stp of asm.steps) {
      const before = cornersIn(placed), next = new Set([...placed, ...stp.ids]), want = shiftFor(next);
      if (want === girtShift && cartAt !== girtShift)
        rollCarts(girtShift, `end carts rolled back under the ${lowName} line`, `The end carts and their outrigger trestles roll ` +
          `${Math.round(Math.abs(girtShift - cartAt))}" toward the post feet to carry the ${lowName}s until the corner posts are on`);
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
      add(i, `${nm} bent: assemble — ${stp.label}`, note, 1.3, (s, t) => {
        const k = 1 - ease(t), bs = s.bents[i];
        bs.carts = true;
        for (const id of stp.ids) {
          const mv = stp.moves[id];
          bs.shown.add(id); bs.slide[id] = [mv[0] * k, mv[1] * k]; bs.drop[id] = mv[2] * k;
        }
        s.sup = { i, st: sup.st, stuck: stp.stuck ? ids : null }; s.hl = { i, ids, seated: t > 0.97 };
        bs.cartShift = at;
      }, () => loadText(sup, regs) + (bad.length ? '   ·   NO SUPPORT: ' + bad.map(m => m.id).join(', ') : ''));
      if (!before && cornersIn(placed) && cartAt !== 0)
        rollCarts(0, 'end carts rolled under the tie', `Both corner posts are on; the end carts and their outrigger ` +
          `trestles roll ${Math.round(Math.abs(cartAt))}" to their place under the tie, ready for the queens`);
    }
    add.stg = 'W';
    if (p.defer) add(i, `${nm} bent: queens and collar wait`, `Lying flat it is only ${Math.round(p.clear)}" from ` +
                     `${B[p.nb].name} bent; they go up as a unit once every bent stands`, 1.8, () => {});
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
    if (!p.mp) add.stg = 'D';
    if (!p.mp) add(i, `${nm} bent: crank the feet down onto the tenons`, 'Both foot rigs together; collars bolted and lagged',
        2, (s, t) => { s.bents[i].pz = lerp(RIG.pinUp, RIG.pinDown, ease(t)); s.read = `Down ${(5.5 * ease(t)).toFixed(1)}" of 5.5"`; },
        (s) => s.read);
    add.stg = 'X';
    add(i, `${nm} bent standing`, 'Rigs stripped and moved to the next bent', 1.4, (s) => {
      s.rig = null; s.lines = []; s.read = '';
    });
  }
  if (!stopped) for (const up of plan.units) addUnit(S, model, plan, up, W, lb);
  add.stg = 'X';
  if (!stopped) add(null, 'All bents standing to the collar', 'Plates, purlins, king posts, rafters and ridge go on next', 2.5, (s) => {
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
    s.bents[i].unitRig.tie = true;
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

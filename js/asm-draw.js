// Drawing for the bent assembly puzzle: the bent lying flat, seen from above, as an SVG plan,
// with a tray of loose pieces under it. x across (right is +x), u up the posts toward the tie (up
// the screen, y = -u). A piece is drawn at its place in the frame moved by its offset (0 when
// placed). Placed pieces are timber; one with nothing under it flashes red, one held by two
// people is amber. Joints: green joined, red can't close, grey waiting for its other piece,
// yellow ready to join while a piece is dragged close.
import { TYPES, SADDLES } from './asm-check.js?v=20261222c';
import { PIN_U } from './model.js?v=20261222c';

const NS = 'http://www.w3.org/2000/svg';
export const el = (tag, attrs, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
};

const pts = (list, dx, du) => list.map(([x, u]) => `${(x + dx).toFixed(1)},${(-(u + du)).toFixed(1)}`).join(' ');
export function corners(m) {
  if (m.brace) {
    const [ax, au] = m.a, [bx, bu] = m.b, L = Math.hypot(bx - ax, bu - au) || 1;
    const nx = -(bu - au) / L * m.t / 2, nu = (bx - ax) / L * m.t / 2;
    return [[ax + nx, au + nu], [bx + nx, bu + nu], [bx - nx, bu - nu], [ax - nx, au - nu]];
  }
  const u0 = m.u0 - (m.tenonDown || 0), u1 = m.u1 + (m.tenonUp || 0);
  return [[m.x0, u0], [m.x1, u0], [m.x1, u1], [m.x0, u1]];
}
export function bbox(m) {
  const c = corners(m), xs = c.map(p => p[0]), us = c.map(p => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), u0: Math.min(...us), u1: Math.max(...us) };
}

export function extent(b) {
  const bs = b.members.map(bbox);
  return { x0: Math.min(...bs.map(q => q.x0)) - 30, x1: Math.max(...bs.map(q => q.x1)) + 30,
           u0: Math.min(...bs.map(q => q.u0)) - 24, u1: Math.max(...bs.map(q => q.u1)) + 24 };
}

// Tray: every piece laid out under the frame, rows of upright pieces then lying ones, packed
// left to right. Returns { off: { id: [dx, du] }, bottom } (bottom: lowest u used).
export function trayLayout(b, ext) {
  const W = ext.x1 - ext.x0 - 20, gap = 16, out = {};
  const items = b.members.map(m => ({ m, B: bbox(m) })).map(o => ({ ...o, w: o.B.x1 - o.B.x0, h: o.B.u1 - o.B.u0 }));
  const rank = o => (o.m.brace ? 2 : o.h > o.w ? 0 : 1);
  items.sort((p, q) => rank(p) - rank(q) || q.h - p.h || p.B.x0 - q.B.x0);
  let x = 0, top = ext.u0 - 36, rowH = 0, lastRank = null;
  for (const o of items) {
    if ((x && x + o.w > W) || (lastRank !== null && rank(o) !== lastRank && x)) { top -= rowH + gap; x = 0; rowH = 0; }
    out[o.m.id] = [ext.x0 + 10 + x - o.B.x0, top - o.B.u1];
    x += o.w + gap; rowH = Math.max(rowH, o.h); lastRank = rank(o);
  }
  // and a row along the bottom where new carts, blocks and foot rigs wait
  const parkTop = top - rowH - 16;
  return { off: out, parkU: parkTop - 26, bottom: parkTop - 52, parkTop, trayTop: ext.u0 - 20 };
}

function supportShape(g, sp, b, selected) {
  const T = TYPES[sp.type], grp = el('g', { class: `sup ${sp.type}${selected ? ' on' : ''}`, 'data-sup': sp.id,
    transform: `translate(${sp.x} ${-sp.u}) rotate(${-sp.ang})` }, g);
  if (sp.type === 'end' && sp.arm !== false && b.hasQueens) {
    const tu = (b.tieU0 + b.tieU1) / 2, far = b.tieU1 + SADDLES[1] - tu;
    el('rect', { x: -2, y: -far - 4, width: 4, height: far, class: 'arm' }, grp);
    for (const d of SADDLES) el('rect', { x: -6, y: -(b.tieU1 + d - tu) - 4, width: 12, height: 8, class: 'saddle' }, grp);
  }
  el('rect', { x: -T.w / 2, y: -T.l / 2, width: T.w, height: T.l, rx: 3, class: 'body' }, grp);
  el('text', { x: 0, y: 3, class: 'tag' }, grp).textContent = T.label.split(' ')[0];
  el('rect', { x: -T.w / 2 - 4, y: -T.l / 2 - 4, width: T.w + 8, height: T.l + 8, class: 'hit' }, grp);
}

// a mortise pocket in the receiving piece: the tenon's box (box joints), or a pocket the brace's
// width at the brace end, square to the face it enters
function jbox(j) {
  const [a, b2] = j.mortise;
  return { x0: Math.min(a[0], b2[0]), x1: Math.max(a[0], b2[0]), u0: Math.min(a[1], b2[1]) + PIN_U, u1: Math.max(a[1], b2[1]) + PIN_U };
}
function pocket(g, j, dx, du) {
  if (j.end) {
    const B = j.owner, E = B[j.end], r = j.recv, flat = r.x1 - r.x0 > r.u1 - r.u0, h = B.t / 2 + 0.5, d = 2;
    const O = B[j.end === 'a' ? 'b' : 'a'], into = flat ? Math.sign(E[1] - O[1]) : Math.sign(E[0] - O[0]);
    const x0 = flat ? E[0] - h : (into > 0 ? E[0] - d : E[0]), x1 = flat ? E[0] + h : (into > 0 ? E[0] : E[0] + d);
    const u0 = flat ? (into > 0 ? E[1] - d : E[1]) : E[1] - h, u1 = flat ? (into > 0 ? E[1] : E[1] + d) : E[1] + h;
    el('rect', { x: x0 + dx, y: -(u1 + du), width: x1 - x0, height: u1 - u0, class: 'mortise' }, g);
    return;
  }
  const q = jbox(j);
  el('rect', { x: q.x0 + dx, y: -(q.u1 + du), width: q.x1 - q.x0, height: q.u1 - q.u0, class: 'mortise' }, g);
}
function tenon(g, j, dx, du) {
  const q = jbox(j);
  el('rect', { x: q.x0 + 0.15 + dx, y: -(q.u1 - 0.15 + du), width: q.x1 - q.x0 - 0.3, height: q.u1 - q.u0 - 0.3, class: 'tenon' }, g);
}

// a joint's marker: the tenon box (box joints) or a dot at the brace end
function jointMark(g, j, cls, du = 0) {
  if (j.end) {
    const p = j.owner[j.end];
    el('circle', { cx: p[0], cy: -(p[1] + du), r: 2.6, class: `jt ${cls}` }, g);
    return;
  }
  const [a, b2] = j.tenon, x0 = Math.min(a[0], b2[0]), x1 = Math.max(a[0], b2[0]);
  const u0 = Math.min(a[1], b2[1]) + PIN_U, u1 = Math.max(a[1], b2[1]) + PIN_U;
  el('rect', { x: x0 - 0.6, y: -(u1 + du) - 0.6, width: x1 - x0 + 1.2, height: u1 - u0 + 1.2, class: `jt ${cls}` }, g);
}

// S: { b, joints, ext, tray, off:{id:[dx,du]}, placed:Set, st:Map, jstate:Map(index -> 'ok'|'bad'),
//      drag:{ id, near } | null, supports, selSup, dead:Set, info:id|null, flash:Set }
export function draw(svg, S) {
  const { b } = S;
  const vb = svg.getAttribute('viewBox');
  svg.replaceChildren();
  if (vb) svg.setAttribute('viewBox', vb);
  const defs = el('defs', {}, svg);
  const pat = el('pattern', { id: 'hatch', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
  el('line', { x1: 0, y1: 0, x2: 0, y2: 6, class: 'hatchline' }, pat);

  // the frame's area and the tray
  el('rect', { x: S.ext.x0, y: -S.ext.u1, width: S.ext.x1 - S.ext.x0, height: S.ext.u1 - S.ext.u0, class: 'zone' }, svg);
  if (!S.trayGone) {                                  // put away once every piece is on the frame or a bench
    el('rect', { x: S.ext.x0, y: -S.tray.trayTop, width: S.ext.x1 - S.ext.x0, height: S.tray.trayTop - S.tray.bottom, class: 'trayzone' }, svg);
    el('text', { x: S.ext.x0 + 8, y: -S.tray.trayTop + 12, class: 'zonetag' }, svg).textContent = 'PIECES — drag onto the frame';
    el('text', { x: S.ext.x0 + 8, y: -S.tray.parkTop + 4, class: 'zonetag' }, svg).textContent = 'SUPPORTS waiting — drag onto the frame to use';
  }
  el('text', { x: S.ext.x0 + 8, y: -S.ext.u1 + 14, class: 'zonetag' }, svg).textContent = 'FRAME, lying flat — tie end up, feet down';
  el('line', { x1: S.ext.x0, x2: S.ext.x1, y1: 0, y2: 0, class: 'sill' }, svg);
  for (const k of S.shown) {                          // the benches, under the pieces tray: one sub-assembly each
    const D = S.bdu(k);
    el('rect', { x: S.ext.x0, y: -(S.ext.u1 + D), width: S.ext.x1 - S.ext.x0, height: S.ext.u1 - S.ext.u0, class: `benchzone b${k}` }, svg);
    el('text', { x: S.ext.x0 + 8, y: -(S.ext.u0 + D) - 8, class: 'zonetag bench' }, svg).textContent =   // along its foot, clear of the ✥ handle
      `BENCH ${k + 1} — ${S.benchNames[k]}: frame it here, then drag ✥ up into the frame`;
  }

  const gS = el('g', {}, svg);
  // the side sills, under the corner posts: they carry them lying flat
  for (const m of b.members) if (m.kind === 'post' && m.role === 'corner') {
    const u0 = Math.max(m.u0, 0);
    el('rect', { x: m.x0 - 1.5, y: -(m.u1 + 1.5), width: m.x1 - m.x0 + 3, height: m.u1 - u0 + 1.5, class: 'sillstrip' }, gS);
  }
  for (const sp of S.supports) supportShape(gS, sp, b, S.selSup === sp.id);

  // the frame's outline: where every piece not yet on belongs; the dragged one stands out
  const gG = el('g', {}, svg);
  // every outline can be tapped: with a piece picked, tapping its outline puts it on
  const homes = [['frame', 0], ...S.shown.map(k => [`bench${k}`, S.bdu(k)])];
  // (the picked piece's own outlines are drawn last, on top of everything, and only they take a tap)
  for (const m of b.members) if (!S.placed.has(m.id) && !S.bench.has(m.id) && !(S.drag && S.drag.id === m.id) && S.pick !== m.id)
    for (const [, du] of homes) el('polygon', { points: pts(corners(m), 0, du), class: 'line' }, el('g', { class: 'plan' }, gG));
  if (S.drag) {
    const m = b.members.find(q => q.id === S.drag.id);
    el('polygon', { points: pts(corners(m), 0, 0), class: `target${S.drag.near ? ' near' : ''}` }, gG);
  }

  const gM = el('g', {}, svg), gJ = el('g', {}, svg);
  const order = [...b.members].sort((p, q) => (p.brace ? 1 : 0) - (q.brace ? 1 : 0) || (S.drag && p.id === S.drag.id ? 1 : 0) - (S.drag && q.id === S.drag.id ? 1 : 0));
  for (const m of order) {
    const placed = S.placed.has(m.id), [dx, du] = S.off[m.id] || [0, 0], st = placed ? S.st.get(m.id) : null;
    let cls = placed ? 'pc placed' : S.bench.has(m.id) ? 'pc placed bench' : 'pc loose';
    if (st === 'none') cls += ' bad';
    else if (st === 'two') cls += ' two';
    if (!placed && S.dead.has(m.id)) cls += ' dead';
    if (S.drag && S.drag.id === m.id) cls += ' dragging';
    if (S.info === m.id) cls += ' info';
    if (S.pick === m.id) cls += ' picked';
    if (S.flash.has(m.id)) cls += ' clash';
    const g = el('g', { 'data-id': m.id, class: cls }, gM);
    el('polygon', { points: pts(corners(m), dx, du), class: 'body' }, g);
    if (!placed && S.dead.has(m.id)) el('polygon', { points: pts(corners(m), dx, du), class: 'deadfill' }, g);
    // its mortise pockets (dark) and its tenons (outlined), moving with the piece
    for (const j of S.joints) {
      if (j.recv === m) pocket(g, j, dx, du);
      else if (j.owner === m && !j.end) tenon(g, j, dx, du);
    }
    el('polygon', { points: pts(corners(m), dx, du), class: 'hit' }, g);
    if (!placed && !S.bench.has(m.id) && S.names && !(S.drag && S.drag.id === m.id)) {   // names only in the tray            // its name, along the piece
      const B = bbox(m), up = !m.brace && B.u1 - B.u0 > B.x1 - B.x0;
      const cx = (B.x0 + B.x1) / 2 + dx, cu = (B.u0 + B.u1) / 2 + du;
      el('text', { x: cx, y: -cu, class: 'plabel', transform: up ? `rotate(-90 ${cx} ${-cu})` : (m.brace ? '' : '') }, g)
        .textContent = S.names[m.id];
    }
  }
  // a whole sub-assembly being dragged: where it goes in the frame
  if (S.adrag) for (const id of S.adrag.ids) {
    const m = b.members.find(q => q.id === id);
    el('polygon', { points: pts(corners(m), 0, 0), class: `target${S.adrag.near ? ' near' : ''}` }, gG);
  }
  // each bench's ✥ handle: drag it to move the whole sub-assembly into the frame
  for (const k of S.shown) {
    const ids = b.members.filter(m => S.benchOf(m.id) === k);
    if (!ids.length) continue;
    const bs = ids.map(bbox), o = S.adrag && S.adrag.k === k ? S.adrag.off : [0, S.bdu(k)];
    const x = Math.min(...bs.map(q => q.x0)) + o[0] - 12, u = Math.max(...bs.map(q => q.u1)) + o[1] + 12;
    const g = el('g', { 'data-asm': k, class: 'asm' }, svg);
    el('rect', { x: x - 16, y: -u - 9, width: 32 + 6 * S.benchNames[k].length, height: 18, rx: 9 }, g);
    el('text', { x: x - 10, y: -u + 0.5 }, g).textContent = `✥ ${S.benchNames[k]}`;
    el('rect', { x: x - 22, y: -u - 15, width: 44 + 6 * S.benchNames[k].length, height: 30, class: 'hit' }, g);
  }

  // the picked piece's outlines, on top, so a tap anywhere on them puts it there
  if (S.pick && !S.placed.has(S.pick) && !S.bench.has(S.pick)) {
    const m = b.members.find(q => q.id === S.pick), gP = el('g', {}, svg);
    for (const [where, du] of homes) {
      const g = el('g', { 'data-plan': m.id, 'data-where': where, class: 'plan picked' }, gP);
      el('polygon', { points: pts(corners(m), 0, du), class: 'line' }, g);
      el('polygon', { points: pts(corners(m), 0, du), class: 'hit' }, g);
    }
  }

  // cart handles, on top so a cart under timbers can still be grabbed: a grip at its foot end to
  // drag it, and on the chosen one ⟲ ⟳ knobs that turn it 45° a tap
  const gK = el('g', {}, svg);
  for (const sp of S.supports) {
    const T = TYPES[sp.type], a = sp.ang * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a);
    const at = (w, l) => [sp.x + c * w - sn * l, sp.u + sn * w + c * l];        // w across the cart, l along it
    const [gx, gu] = at(0, -(T.l / 2 + 9));
    const grip = el('g', { 'data-sup': sp.id, class: `grip${S.selSup === sp.id ? ' on' : ''}` }, gK);
    el('circle', { cx: gx, cy: -gu, r: 7 }, grip);
    el('text', { x: gx, y: -gu + 0.4 }, grip).textContent = '✥';
    el('circle', { cx: gx, cy: -gu, r: 13, class: 'hit' }, grip);
    if (S.selSup !== sp.id) continue;
    for (const [dir, sym, w] of [['ccw', '⟲', -(T.w / 2 + 12)], ['cw', '⟳', T.w / 2 + 12]]) {
      const [kx, ku] = at(w, 0), k = el('g', { 'data-rot': dir, class: 'knob' }, gK);
      el('circle', { cx: kx, cy: -ku, r: 8 }, k);
      el('text', { x: kx, y: -ku + 0.5 }, k).textContent = sym;
      el('circle', { cx: kx, cy: -ku, r: 14, class: 'hit' }, k);
    }
  }

  // each placed piece's step code, so a step can be named in feedback
  if (S.stepNo) for (const m of b.members) {
    if (!(S.placed.has(m.id) || S.bench.has(m.id)) || !S.stepNo[m.id] || (S.drag && S.drag.id === m.id)) continue;
    const B = bbox(m), o = S.off[m.id] || [0, 0], cx = (B.x0 + B.x1) / 2 + o[0], cu = (B.u0 + B.u1) / 2 + o[1];
    const tg = el('g', { class: 'badge' }, gJ);
    el('rect', { x: cx - 9, y: -cu - 5, width: 18, height: 10, rx: 3 }, tg);
    el('text', { x: cx, y: -cu + 0.3 }, tg).textContent = S.stepNo[m.id];
  }
  // joints between placed pieces, and the open ones on placed pieces
  S.joints.forEach((j, k) => {
    const a = S.placed.has(j.owner.id), c = S.placed.has(j.recv.id);
    const bo = S.benchOf(j.owner.id);
    if (bo >= 0 && bo === S.benchOf(j.recv.id)) {
      if (!(S.adrag && S.adrag.k === bo)) jointMark(gJ, j, S.jstate.get(k) || 'ok', S.bdu(bo));   // hidden while it is dragged
      return;
    }
    let cls = null;
    if (a && c) cls = S.jstate.has(k) ? S.jstate.get(k) : null;
    else if (S.drag && S.drag.near && ((j.owner.id === S.drag.id && c) || (j.recv.id === S.drag.id && a))) cls = 'ready';
    if (cls) jointMark(gJ, j, cls);
  });
}

// pan and zoom by viewBox
export function makeView(svg) {
  let vb = { x: 0, y: 0, w: 100, h: 100 };
  const set = () => svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
  return {
    zoom(f, cx = vb.x + vb.w / 2, cy = vb.y + vb.h / 2) { vb.x = cx - (cx - vb.x) * f; vb.y = cy - (cy - vb.y) * f; vb.w *= f; vb.h *= f; set(); },
    pan(dx, dy) { vb.x -= dx; vb.y -= dy; set(); },
    fit(x0, x1, u0, u1) { vb = { x: x0, y: -u1, w: x1 - x0, h: u1 - u0 }; set(); },
    get: () => vb,
  };
}

// screen point -> drawing coords (x, u)
export function toBent(svg, ev) {
  const p = svg.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY;
  const ctm = svg.getScreenCTM();
  if (!ctm) return [0, 0];
  const q = p.matrixTransform(ctm.inverse());
  return [q.x, -q.y];
}

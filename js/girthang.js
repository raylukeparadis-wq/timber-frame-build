// Side wall girts (P13), hung during the bent raises. The bents go up back to front, so the girts of
// each bay from bay 2 back are hung on the bent behind once it stands: their back tenons go into its
// "hung" mortises (a little relief above) and their front ends sit on adjustable shores, set as high
// as the bent ahead still has to drop. That bent comes up plumb over the girts' front tenons, and as
// it is let down onto its sills its "rising" mortises carry the girt ends down to level. Shores out,
// pegs in. Bay 1 goes in last: each girt's back tenon is put into bent 2 tipped about 18°, the girt
// swings down, and a loose tenon is driven through the front corner post into the girt's front end.
// Girts not hung (the designer's "plain" choice) go in once every bent stands.
import * as THREE from 'three';
import { MAT, boxMesh } from './scene3d.js?v=20261228a';
import { bentName } from './planner.js?v=20261228a';

const ease = t => t * t * (3 - 2 * t);
const TIP = 18 * Math.PI / 180;
const the = n => (/^bent\b/.test(n) ? n : `the ${n}`);

// which bays are hung before which bent rises, and which go in at the end
export function girtPlan(model, plan) {
  const G = (model.building.sidegirts || []), n = model.bents.length;
  if (!G.length) return null;
  const at = i => plan.order.indexOf(i), before = {}, last = [];
  for (let bay = 0; bay < n - 1; bay++) {
    const gs = G.filter(g => g.bay === bay);
    if (!gs.length) continue;
    const hung = gs[0].method === 'hung' && bay > 0 && at(bay + 1) >= 0 && at(bay) > at(bay + 1);
    if (hung) (before[bay] = before[bay] || []).push(bay);
    else last.push(bay);
  }
  return { G, before, last, drop: i => { const p = plan.bents[i]; return p && p.mp ? p.mp.piv.pz0 - p.mp.piv.pz1 : 0; } };
}
const key = g => `${g.wall}${g.bay}`;
const FR = { 2: '⅛', 4: '¼', 6: '⅜', 8: '½', 10: '⅝', 12: '¾', 14: '⅞' };
const q16 = v => { const n = Math.round(v * 16), w = Math.floor(n / 16), f = n % 16; return `${w || (f ? '' : 0)}${f ? FR[f] || ` ${f}/16` : ''}″`; };

// before bent i rises: hang the girts of the bay in front of the bent behind it on that bent
export function addGirtHang(add, i, nm, model, gp) {
  if (!gp || !gp.before[i]) return;
  const gs = gp.G.filter(g => g.bay === i), drop = gp.drop(i), behind = bentName(model.bents[i + 1]);
  const stg = add.stg; add.stg = 'G';
  add(i, `${nm}: side girts hung on ${the(behind)} first`, `${gs.length} girt${gs.length > 1 ? 's' : ''} (${gs[0].t} × ${gs[0].d}), back tenons into ` +
      `${the(behind)}'s posts; front ends on adjustable shores set ${q16(drop)} above their final height, so ${nm.toLowerCase()} comes ` +
      'up plumb over the tenons and carries them down as it is let onto its sills', 1.6, (s, t) => {
    const e = ease(t);
    for (const g of gs) s.girts[key(g)] = { shown: true, slide: (1 - e) * (g.tenon + 1), rise: i, drop, shore: true, tip: 0 };
    s.hl = null; s.sup = null;
  });
  add.stg = stg;
}
// after bent i is down on its sills: girts seated, shores out, pegged
export function addGirtSeat(add, i, nm, model, gp) {
  if (!gp || !gp.before[i]) return;
  const gs = gp.G.filter(g => g.bay === i), stg = add.stg;
  add.stg = 'G';
  add(i, `${nm}: side girts seated; shores out; pegged`, `Letting ${nm.toLowerCase()} down carried the girts' front ends to level; ` +
      `drawbore pegs in at both ends (${gs.length} girt${gs.length > 1 ? 's' : ''})`, 1.2, (s) => {
    for (const g of gs) s.girts[key(g)] = { shown: true, slide: 0, rise: null, drop: 0, shore: false, tip: 0 };
  });
  add.stg = stg;
}
// once every bent stands: bay 1 tipped in with loose front tenons, and any girts not hung
export function addGirtLast(add, model, gp) {
  if (!gp || !gp.last.length) return;
  const stg = add.stg; add.stg = 'G';
  for (const bay of gp.last) {
    const gs = gp.G.filter(g => g.bay === bay), A = bentName(model.bents[bay]), B = bentName(model.bents[bay + 1]);
    if (bay === 0 && gs[0].method === 'hung') {
      add(null, `Bay 1 side girts: back tenons into ${B}, tipped ${Math.round(TIP * 180 / Math.PI)}°`, `The front end held up, each girt's back tenon ` +
          `goes into ${the(B)}'s mortise (relief above and below lets it in tipped); then the front end swings down between the posts`, 2, (s, t) => {
        const e = ease(t);
        for (const g of gs) s.girts[key(g)] = { shown: true, slide: Math.max(0, 1 - 2 * e) * (g.tenon + 1), rise: null, drop: 0, shore: false,
                                                tip: TIP * Math.min(1, 2 - 2 * e) };
      });
      add(null, `Bay 1 side girts: loose tenons through ${the(A)}'s corner posts`, `A loose tenon, 1″ thick × 4½″ × 15″, is driven from outside through each ` +
          `front corner post's through mortise into the girt's end mortise; pegged through the post and the girt`, 1.6, (s, t) => {
        const e = ease(t);
        for (const g of gs) s.girts[key(g)] = { shown: true, slide: 0, rise: null, drop: 0, shore: false, tip: 0, loose: 1 - e };
      });
    } else {
      add(null, `Bay ${bay + 1} side girts`, `Fitted between ${the(A)} and ${the(B)} once both stand, the posts eased apart to take the tenons`, 1.4, (s, t) => {
        for (const g of gs) s.girts[key(g)] = { shown: true, slide: (1 - ease(t)) * (g.tenon + 1), rise: null, drop: 0, shore: false, tip: 0 };
      });
    }
  }
  add.stg = stg;
}

// meshes: each girt in a group pivoting at its back end; a shore under its front end; a loose tenon
export function buildGirts(scene, model) {
  const G = model.building.sidegirts || [];
  if (!G.length) return null;
  const sill = model.building.sill, root = new THREE.Group(), items = {};
  const wood = MAT.ewp, steel = MAT.steel, tenon = new THREE.MeshLambertMaterial({ color: 0x3a78c8 });
  for (const g of G) {
    const A = model.bents[g.bay], B = model.bents[g.bay + 1];
    const yf = A.y + A.depth / 2, yb = B.y - B.depth / 2, L = yb - yf;
    const grp = new THREE.Group();
    grp.add(boxMesh([-g.t / 2, -L, -g.d / 2], [g.t / 2, 0, g.d / 2], wood));
    // the back tenon, into the post (shown where it sits out of the mortise while sliding)
    const tb = boxMesh([-g.t / 4, 0, -g.d * 0.375], [g.t / 4, g.tenon, g.d * 0.375], tenon); grp.add(tb);
    grp.position.set(g.x, yb, sill + g.h);
    root.add(grp);
    // shore: a base plate, a screw-jack tube and a U-head under the girt's front end
    const shore = new THREE.Group();
    shore.add(boxMesh([-4, -4, 0], [4, 4, 0.5], steel));
    const tube = boxMesh([-1, -1, 0], [1, 1, 1], MAT.steel2); shore.add(tube);
    const head = boxMesh([-2, -2, 0], [2, 2, 0.5], steel); shore.add(head);
    shore.position.set(g.x, yf + 10, 0);
    root.add(shore);
    // loose tenon through the front post (bay 1)
    const lt = boxMesh([-0.5, 0, -2.25], [0.5, 15, 2.25], tenon);
    root.add(lt);
    items[key(g)] = { g, grp, shore, tube, head, lt, yf, yb, L };
  }
  scene.add(root);
  return { root, items };
}
export function drawGirts(G3, s, model, plan) {
  if (!G3) return;
  const sill = model.building.sill;
  for (const k in G3.items) {
    const it = G3.items[k], st = s.girts[k], g = it.g;
    it.grp.visible = !!(st && st.shown);
    it.shore.visible = !!(st && st.shown && st.shore);
    it.lt.visible = !!(st && st.loose != null && st.loose >= 0 && g.bay === 0);
    if (!st || !st.shown) continue;
    // the front end's height above level: the rising bent's drop still to come
    let up = 0;
    if (st.rise != null) {
      const bs = s.bents[st.rise], p = plan.bents[st.rise], piv = p && p.mp ? p.mp.piv : null;
      up = !piv || bs.th < Math.PI / 2 - 0.01 ? st.drop : Math.max(0, Math.min(st.drop, bs.pz - piv.pz1));
    }
    const ang = st.tip || Math.atan2(up, it.L);
    it.grp.position.set(g.x, it.yb - (st.slide || 0), sill + g.h);
    it.grp.rotation.x = -ang;
    if (it.shore.visible) {
      const top = sill + g.h - g.d / 2 + up * (it.L - 10) / it.L;   // the girt's underside, 10″ in from its front end
      it.tube.scale.z = Math.max(1, top - 1); it.tube.position.z = 0.5 + (top - 1) / 2;
      it.head.position.z = top - 0.25;
      it.shore.position.y = it.yf + 10 - (st.slide || 0);
    }
    if (it.lt.visible) {
      const A = model.bents[0];
      it.lt.position.set(g.x, A.y - A.depth / 2 - 15 * st.loose, sill + g.h);   // driven in from outside the front post
    }
  }
}

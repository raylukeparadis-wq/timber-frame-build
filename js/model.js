// The frame from a payload: bents sorted front to back, members with volume, weight and
// centre of mass, and the measurements the planner needs. Bent coordinates (inches):
// x across, u up from the sill top, v through the bent from its v0 face.

export const PIN_U = 5.0;          // foot-rig pin, up the corner post from its foot

const GROUP = { post: 'posts', tie: 'tie', queen: 'queens', collar: 'collar', qbrace: 'qbraces', kingpost: 'kingpost',
                brace: 'braces', header: 'headers', girt: 'girts' };

export function buildModel(p) {
  const dens = k => (p.species && p.species[k] && p.species[k].pcf) || 36;
  const bents = [...p.bents].sort((a, b) => a.y - b.y).map((bt, index) => {
    const members = bt.members.map(m => {
      const brace = Array.isArray(m.a);
      let vol, cg, len = 0;
      if (brace) {
        len = Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]);
        vol = len * m.t * m.d;
        cg = [(m.a[0] + m.b[0]) / 2, (m.a[1] + m.b[1]) / 2, ((m.v0 ?? 3) + (m.v1 ?? 7)) / 2];
      } else {
        const L = (m.u1 - m.u0) + (m.tenonUp || 0) + (m.tenonDown || 0);
        vol = (m.x1 - m.x0) * Math.max(m.u1 - m.u0, 0) * (m.v1 - m.v0);
        if (m.kind === 'post' || m.kind === 'queen' || m.kind === 'kingpost') vol = (m.x1 - m.x0) * L * (m.v1 - m.v0);
        cg = [(m.x0 + m.x1) / 2, (m.u0 + m.u1) / 2, (m.v0 + m.v1) / 2];
      }
      let group = GROUP[m.kind] || 'other';
      if (m.kind === 'post' && m.role !== 'corner') group = 'xposts';
      return { ...m, brace, len, vol, cg, w: vol / 1728 * dens(m.sp), group };
    });
    // a knee brace standing on the tie, between queen and collar, belongs with the queens
    // (the designer sends every knee brace as "brace")
    const tieTop = Math.max(...members.filter(m => m.kind === 'tie').map(m => m.u1));
    for (const m of members) if (m.brace && m.group === 'braces' && Math.min(m.a[1], m.b[1]) >= tieTop - 1) m.group = 'qbraces';
    const of = k => members.filter(m => m.kind === k);
    const corner = members.filter(m => m.kind === 'post' && m.role === 'corner');
    const tie = of('tie'), queens = of('queen'), collar = of('collar')[0] || null, kingpost = of('kingpost')[0] || null;
    const vRange = corner.length ? [Math.min(...corner.map(m => m.v0)), Math.max(...corner.map(m => m.v1))] : [0, 10];
    const top = m => (m.brace ? Math.max(m.a[1], m.b[1]) : m.u1 + (m.tenonUp || 0));
    return {
      index, name: bt.name || `bent ${index + 1}`, y: bt.y, plate: bt.plate || null, members, tiejoin: bt.tiejoin,
      postX: corner.length ? Math.max(...corner.map(m => Math.abs((m.x0 + m.x1) / 2))) : p.building.width / 2,
      postL: corner.length ? Math.max(...corner.map(m => m.u1)) : 100,
      vRange, depth: vRange[1] - vRange[0],
      tieU0: Math.min(...tie.map(m => m.u0)), tieU1: Math.max(...tie.map(m => m.u1)),
      tieV: tie.length ? [tie[0].v0, tie[0].v1] : [1, 9],
      queens, collar, hasQueens: queens.length > 0, kingpost,      // king post: a bent part, standing on the collar
      queenTop: queens.length ? Math.max(...queens.map(top)) : null,
      reach: Math.max(...members.map(top)),
      slabPosts: members.filter(m => m.kind === 'post' && m.foot === 'slab'),
    };
  });
  return { name: p.name || 'Design', building: p.building, bents, dens };
}

// Weight (lb), moment about the foot-rig pin along the bent (lb-in) and the c.o.m. height.
export function massOf(members) {
  let W = 0, Mu = 0, Mv = 0;
  for (const m of members) { W += m.w; Mu += m.w * (m.cg[1] - PIN_U); Mv += m.w * m.cg[2]; }
  return { W, moment: Mu, cgU: W ? Mu / W + PIN_U : 0, cgV: W ? Mv / W : 0 };
}

export const UNIT_GROUPS = ['queens', 'collar', 'qbraces'];

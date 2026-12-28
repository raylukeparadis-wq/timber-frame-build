// Issues in the build (P17). A step with an issue (a piece that can't go in, nothing under a piece, a bent the
// rig can't raise, a tie the method needs joined that isn't, a joint that fails the designer's joint check)
// pauses playback when it is reached; the pieces at fault flash red and the step is red in the list. Play
// carries on to the next issue. Joints at their limit (⚠ 90–100% in the designer's joint check) flash yellow
// from the step their pieces go in, without pausing, and that step is marked yellow.
import * as THREE from 'three';
import { MAT } from './scene3d.js?v=20261228a';

export const WARN = new THREE.MeshLambertMaterial({ color: 0xf2c200, emissive: 0x403000, side: THREE.DoubleSide });
export function flashWarn(now) {
  const on = Math.floor(now / 380) % 2 === 0;
  WARN.color.setHex(on ? 0xffd21a : 0x8a6a00);
  WARN.emissive.setHex(on ? 0x5a4400 : 0x000000);
}

// after the steps are timed: which step each flagged member goes in at; failing ones become issues there
export function markJoints(model, S, stateAt) {
  const flagged = new Map();
  model.bents.forEach((b, i) => { for (const m of b.members) if (m.joint) flagged.set(`${i}|${m.id}`, { i, id: m.id, ...m.joint }); });
  if (!flagged.size) return;
  const tl = { steps: S }, seen = new Set();
  for (const st of S) {
    const s = stateAt(model, tl, st.t0 + st.dur - 1e-6), here = [];
    s.bents.forEach((bs, i) => { for (const id of [...bs.shown, ...bs.fixed]) { const k = `${i}|${id}`; if (flagged.has(k) && !seen.has(k)) { seen.add(k); here.push(flagged.get(k)); } } });
    if (!here.length) continue;
    const fail = here.filter(f => f.lv === 'fail'), tight = here.filter(f => f.lv === 'tight');
    if (tight.length) { st.tight = tight; st.note += `   ·   ⚠ at its limit: ${[...new Set(tight.map(f => f.txt))].join('; ')}`; }
    if (fail.length) { st.note += `   ·   ✗ fails the joint check: ${[...new Set(fail.map(f => f.txt))].join('; ')}`;
      if (!st.issue) st.issue = { i: fail[0].i, ids: fail.map(f => f.id), txt: 'joint fails the check' }; else st.issue.ids.push(...fail.map(f => f.id)); }
  }
}

// every frame, after the view has set the materials: red on the issue's pieces, yellow on joints at their limit
export function issueFrame(cur, s, st) {
  cur.objs.forEach((o, i) => {
    const bs = s.bents[i];
    for (const m of o.bent.members) {
      const mesh = o.main[m.id]; if (!mesh || mesh.material === MAT.alarm || mesh.material === MAT.ghost) continue;
      if (st && st.issue && st.issue.i === i && st.issue.ids.includes(m.id)) mesh.material = MAT.alarm;
      else if (m.joint && m.joint.lv === 'tight' && (bs.shown.has(m.id) || bs.fixed.has(m.id))) mesh.material = WARN;
    }
  });
}

// playback: the time to stop at if moving from T to nT reaches an issue not stopped at yet, else null
export function issueStep(cur, T, nT) {
  cur.issuesSeen = cur.issuesSeen || new Set();
  for (const st of cur.tl.steps) {
    if (!st.issue || cur.issuesSeen.has(st)) continue;
    const at = st.t0 + st.dur * 0.95;
    if (at > T && at <= nT) { cur.issuesSeen.add(st); return at; }
  }
  return null;
}
export function issueReset(cur) { cur.issuesSeen = new Set(); }
// the step list's classes
export const issueClass = st => (st.issue || st.stop ? 'issue' : st.tight ? 'tight' : '');

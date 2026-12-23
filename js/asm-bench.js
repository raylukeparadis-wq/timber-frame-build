// Supports on the benches: a support set down in a bench's area (below the tray) holds that bench's
// pieces, and those pieces get the same support check as the frame (red when nothing is under them),
// with the loads on each cart. The bench is on the bare slab, so there are no side sills there.
import { regionsOf, supportCheck } from './asm-check.js?v=20261222c';
import { loadText } from './assembly.js?v=20261222c';

// which shown bench's area a support at height u (frame coords) sits in, or -1
export function benchAt(u, ext, bdu, shown) {
  for (const k of shown) if (u >= ext.u0 + bdu(k) - 6 && u <= ext.u1 + bdu(k) + 6) return k;
  return -1;
}

// { st: Map id -> status for bench pieces, text: loads per bench }
export function benchCheck(b, joints, R, sups, ext, bdu, shown) {
  const st = new Map(), parts = [];
  for (const k of shown) {
    const set = R.benches[k].set;
    if (!set.size) continue;
    const here = sups.filter(sp => !sp.parked && benchAt(sp.u, ext, bdu, [k]) === k).map(sp => ({ ...sp, u: sp.u - bdu(k) }));
    const regs = regionsOf(b, here).filter(r => r.kind !== 'sill');
    const sup = supportCheck(b, set, joints, regs, false);
    for (const [id, v] of sup.st) st.set(id, v);
    const t = loadText(sup, regs);
    parts.push(`${R.benches[k].name || `bench ${k + 1}`}: ${here.length ? t || 'nothing on its supports' : 'no supports under it'}`);
  }
  return { st, text: parts.length ? '   ·   ' + parts.join('   ·   ') : '' };
}

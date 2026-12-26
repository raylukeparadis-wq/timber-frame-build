// Door post ties for the puzzle: a short timber low between each corner post and the outer door
// post beside it, as the designer draws them (bottom 24" above the sill, 8" deep, tenoned into
// both posts). A design saved before the designer had them gets them added while the box is ticked.
const clone = o => JSON.parse(JSON.stringify(o));

export function withDoorTies(p) {
  const q = clone(p);
  for (const bt of q.bents) {
    const posts = bt.members.filter(m => m.kind === 'post'), mid = m => (m.x0 + m.x1) / 2;
    if (!bt.members.some(m => m.kind === 'header')) continue;
    for (const s of [-1, 1]) {
      const corner = posts.find(m => m.role === 'corner' && Math.sign(mid(m)) === s);
      const door = posts.filter(m => m.role !== 'corner' && Math.sign(mid(m)) === s && Math.abs(mid(m)) > 24)
        .sort((a, c) => Math.abs(mid(c)) - Math.abs(mid(a)))[0];
      if (!corner || !door) continue;
      const lo = Math.min(mid(corner), mid(door)), hi = Math.max(mid(corner), mid(door));
      if (bt.members.some(m => m.kind === 'girt' && m.x0 < hi && m.x1 > lo && m.u0 < 60)) continue;   // has one already
      bt.members.push({ id: `dtie${s < 0 ? 'L' : 'R'}`, kind: 'girt', x0: lo, x1: hi, u0: 24, u1: 32,
                        v0: door.v0 + 1, v1: door.v1 - 1, sp: door.sp, added: true });
    }
  }
  return q;
}

export const tiesOn = () => { try { return localStorage.getItem('tfasm:dties') !== '0'; } catch (e) { return true; } };
export const setTies = on => { try { localStorage.setItem('tfasm:dties', on ? '1' : '0'); } catch (e) { /* storage off */ } };
// a design opened from a link or file is the one the page starts with next time
export const remember = p => { try { localStorage.setItem('tfasm:opened', JSON.stringify(p)); } catch (e) { /* storage off */ } };
export const remembered = () => { try { return JSON.parse(localStorage.getItem('tfasm:opened') || 'null'); } catch (e) { return null; } };

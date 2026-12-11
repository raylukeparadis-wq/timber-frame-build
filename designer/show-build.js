/* ---------- Show the build: hand the designed frame to the build viewer ----------
   Two buttons in File management: "Show the build" opens the build viewer in a new tab with
   this design packed into the link (after "#d=", which browsers never send to a server), and
   "Copy build link" copies that link to share.

   The viewer gets the frame this page has already worked out (M, from build()), not the
   settings, so it never has to repeat the designer's rules. It takes, for each bent, the
   members in that bent's plane that go up with it - wall posts, interior, end wall and door
   posts, tie sections, door headers, queen posts, collars, girts and knee braces - and the
   foundation (sill height above the slab, the solid wall stretches each side). Roof members
   (plates, purlins, rafters, king posts, ridge) go on after the bents stand and are left out.

   Payload: "tf-build" v1 (see the viewer's README). Units in the payload: inches.
     building  x across (post centres at +/- width/2), y along the building (front bent 0)
     bent      x across, u up from the sill top, v through the bent from its front face
   Designer units: feet; x across from the left wall post (0..W), y up from the sill top,
   z along the building from the front (bent i at i * bay). */

const BUILD_VIEWER = 'https://timber-frame-build.pages.dev/';

function makeBuildPayload() {
  const near = (a, b, e = 1e-3) => Math.abs(a - b) < e;
  const W = S.w, L = S.l, inch = v => Math.round(v * 12 * 100) / 100;
  const xc = x => inch(x - W / 2);
  const F = foundOn() ? foundLevels() : null;
  const sill = F ? inch(-F.yS) : (S.wpsize || S.timber);          // sill top above the slab
  const live = M.filter(m => !m.bz && !m.bzx);
  const inPlane = m => near(m.a[2], m.b[2]);
  const vert = m => near(m.a[0], m.b[0]) && near(m.a[2], m.b[2]);
  // bents: the planes holding the two wall posts
  const zs = [...new Set(live.filter(m => m.type === 'post' && vert(m)).map(m => m.a[2].toFixed(3)))]
    .map(Number).sort((a, b) => a - b);
  const sp = {}, spKey = m => {
    if (m.type === 'brace') { const k = 'brace:' + S.bspecies; sp[k] = { name: braceWood().name.toLowerCase(), pcf: (SC_SPECIES[S.bspecies] || {}).pcf || 63 }; return k; }
    const k = (typeof upSpecies === 'function' && upSpecies(m)) || bspKey();
    sp[k] = { name: SC_SPECIES[k].name.toLowerCase(), pcf: SC_SPECIES[k].pcf }; return k;
  };
  const KIND = { post: 'post', ipost: 'post', epost: 'post', jamb: 'post', beam: 'tie', header: 'header',
                 queen: 'queen', pqueen: 'queen', collar: 'collar', girt: 'girt', brace: 'brace' };
  const bents = zs.map((z, bi) => {
    const here = live.filter(m => KIND[m.type] && inPlane(m) && near(m.a[2], z));
    const corner = here.filter(m => m.type === 'post' && vert(m) && (near(m.a[0], 0) || near(m.a[0], W)));
    const dz = Math.max(...corner.map(m => m.d), S.timber / 12);    // posts: w across x, d along z
    const vc = inch(dz) / 2;
    const members = [];
    here.forEach((m, k) => {
      const kind = KIND[m.type], id = `${m.type}${k}`, s = spKey(m);
      if (m.type === 'brace') {
        if (vert(m)) return;
        const t = inch(m.w), d = inch(m.d);
        members.push({ id, kind: 'brace', a: [xc(m.a[0]), inch(m.a[1])], b: [xc(m.b[0]), inch(m.b[1])], t, d,
                       v0: vc - t / 2, v1: vc + t / 2, sp: s });
        return;
      }
      if (vert(m)) {                                                 // posts and queens: centreline a-b
        const w = inch(m.w), d = inch(m.d);
        const lo = Math.min(m.a[1], m.b[1]), hi = Math.max(m.a[1], m.b[1]), x = xc(m.a[0]);
        const o = { id, kind, x0: x - w / 2, x1: x + w / 2, u0: inch(lo), u1: inch(hi), v0: vc - d / 2, v1: vc + d / 2,
                    tenonUp: 4, sp: s };
        if (kind === 'post') {
          o.role = corner.includes(m) ? 'corner' : m.type === 'jamb' ? 'door post' : m.type === 'epost' ? 'end wall post' : 'interior post';
          o.foot = m.slab ? 'slab' : 'sill';
          o.tenonDown = m.slab ? 0 : 2;
        } else o.tenonDown = 4;
        members.push(o);
        return;
      }
      const y = (m.a[1] + m.b[1]) / 2, t = inch(m.w), d = inch(m.d);   // beams: w through the bent, d deep
      const x0 = xc(Math.min(m.a[0], m.b[0])), x1 = xc(Math.max(m.a[0], m.b[0]));
      members.push({ id, kind, x0, x1, u0: inch(y) - d / 2, u1: inch(y) + d / 2, v0: vc - t / 2, v1: vc + t / 2, sp: s });
    });
    // the designer runs posts and queens to the tie's centreline: stop them at its faces
    const ties = members.filter(o => o.kind === 'tie');
    for (const o of members) {
      if (o.kind !== 'post' && o.kind !== 'queen') continue;
      const xm = (o.x0 + o.x1) / 2, t = ties.find(c => xm > c.x0 - 1e-6 && xm < c.x1 + 1e-6 && o.u0 < c.u1 && o.u1 > c.u0);
      if (!t) continue;
      if (o.kind === 'queen' && o.u0 < t.u1) o.u0 = t.u1;
      if (o.kind === 'post' && o.role !== 'corner' && o.u1 > t.u0 && o.u1 <= t.u1) o.u1 = t.u0;
    }
    const name = bi === 0 ? 'front' : bi === zs.length - 1 ? 'back' : (zs.length === 3 ? 'middle' : `bent ${bi + 1}`);
    return { name, y: inch(z), members };
  });
  // foundation: solid wall stretches each side, as payload x ranges (ends) or y ranges (sides)
  const walls = { left: true, right: true, back: true, front: true };
  if (F) {
    const G = foundGaps(), h = wpHalf(), wt = F.wt;
    const ends = gaps => gaps.length ? foundSolid(-h + wt, W + h - wt, gaps).map(([a, b]) => [xc(a), xc(b)]) : true;
    walls.front = ends(G.front);
    walls.back = ends(G.rear);
    walls.left = G.left.length ? foundSolid(-h, L + h, G.left).map(([a, b]) => [inch(a), inch(b)]) : true;
    walls.right = G.right.length ? foundSolid(-h, L + h, G.right).map(([a, b]) => [inch(a), inch(b)]) : true;
  }
  return {
    format: 'tf-build', version: 1, units: 'in',
    name: `${S.w} x ${S.l} ${S.house ? 'frame' : 'barn'}, ${S.bays} bay${S.bays > 1 ? 's' : ''}`,
    building: { width: inch(W), length: inch(L), bays: S.bays, sill, pitch: S.pitch,
                sillSection: [inch(2 * wpHalf()), inch(F ? F.ts : S.timber / 12)],
                wall: { thick: F ? inch(F.wt) : 0, footing: F ? inch(-F.yF + F.yS) : 0 }, walls },
    species: sp, bents,
  };
}

async function buildLink(base = BUILD_VIEWER) {
  const raw = new TextEncoder().encode(JSON.stringify(makeBuildPayload()));
  const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const buf = new Uint8Array(await new Response(stream).arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return base + '#d=' + btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

(function wireShowBuild() {
  const status = $('filestatus'), say = t => { if (status) status.textContent = t; };
  $('showbuild').addEventListener('click', async () => {
    const win = window.open('about:blank', '_blank');             // open first: keeps the click's popup permission
    try {
      const url = await buildLink();
      if (win) win.location.href = url; else location.href = url;
    } catch (err) { if (win) win.close(); say(`Could not open the build: ${err.message}`); }
  });
  $('copybuild').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(await buildLink()); say('Build link copied.'); }
    catch (err) { say(`Could not copy the build link: ${err.message}`); }
  });
})();

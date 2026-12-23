// View types over the build: Build (as planned), Exploded (every member pulled apart in its
// bent's plane, with its joints shown: tenons blue, mortises yellow, green when seated) and
// Section (a cutting plane across the building at a bent line or along it at a wall line;
// the cut faces of timber, steel and concrete are filled in solid). Both work at any moment
// of the build, with the bents flat, swinging up or standing.
// Joints come from the design itself: wherever a member's end runs into another member (a tie
// into a post, a header into a door post, a collar into a queen, a girt into an interior post,
// a queen's foot into the tie, a brace's ends) there is a tenon on the one and a mortise in the
// other. Tenons are drawn 1-1/2" thick on the member's centre plane. The payload carries no
// pegs, so pegs are not drawn.
import * as THREE from 'three';
import { MAT, boxMesh } from './scene3d.js?v=20261222c';
import { PIN_U } from './model.js?v=20261222c';
import { findJoints } from './joints.js?v=20261222c';
export { findJoints };

const $ = id => document.getElementById(id);
const JM = { tenon: new THREE.MeshLambertMaterial({ color: 0x2f6fd0, side: THREE.DoubleSide }),
             mortise: new THREE.MeshLambertMaterial({ color: 0xe8b923, side: THREE.DoubleSide }),
             joined: new THREE.MeshLambertMaterial({ color: 0x2e9e5b, side: THREE.DoubleSide }) };
const WOOD = ['ewp', 'hem', 'oak'];
export const VIEW = { mode: 'build', explode: 0.6, joints: true, axis: null, pos: 0, flip: false };

// Adds the joint meshes to a bent object's member groups (hidden until the Exploded view).
export function addJoints(obj) {
  obj.jointMeshes = [];
  obj.main = {};
  for (const m of obj.bent.members) {
    const g = obj.meshes[m.id], mesh = m.brace ? g.children[0].children[0] : g.children[0];
    mesh.userData.orig = mesh.material;
    obj.main[m.id] = mesh;
  }
  for (const j of findJoints(obj.bent)) {
    const og = obj.meshes[j.owner.id], rg = obj.meshes[j.recv.id];
    let ten, mor;
    if (j.end) {
      const m = j.owner, p = m[j.end], L = m.len, ang = Math.atan2(m.b[1] - m.a[1], m.b[0] - m.a[0]);
      const vc = ((m.v0 ?? 3) + (m.v1 ?? 7)) / 2, span = j.end === 'a' ? [0, 3] : [L - 3, L];
      ten = boxMesh([span[0], -m.d / 2 + 0.75, vc - 0.75], [span[1], m.d / 2 - 0.75, vc + 0.75], JM.tenon);
      og.children[0].add(ten);                            // the brace's own rotated frame
      const g = new THREE.Group(), q = j.end === 'a' ? [0, 3] : [-3, 0];
      g.position.set(p[0], p[1] - PIN_U, 0);
      g.rotation.z = ang;
      mor = boxMesh([q[0] - 0.1, -m.d / 2 + 0.65, vc - 0.9], [q[1] + 0.1, m.d / 2 - 0.65, vc + 0.9], JM.mortise);
      g.add(mor);
      rg.add(g);
      obj.jointMeshes.push({ ten, mor: g, morMesh: mor, ids: [j.owner.id, j.recv.id] });
    } else {
      ten = boxMesh(j.tenon[0], j.tenon[1], JM.tenon);
      mor = boxMesh(j.mortise[0], j.mortise[1], JM.mortise);
      og.add(ten); rg.add(mor);
      obj.jointMeshes.push({ ten, mor, morMesh: mor, ids: [j.owner.id, j.recv.id] });
    }
  }
  const ms = obj.bent.members, u0 = Math.min(...ms.map(m => m.brace ? Math.min(m.a[1], m.b[1]) : m.u0));
  const u1 = Math.max(...ms.map(m => m.brace ? Math.max(m.a[1], m.b[1]) : m.u1));
  obj.centre = [0, (u0 + u1) / 2];
  for (const j of obj.jointMeshes) j.ten.visible = j.mor.visible = false;
}

// Called every frame after the app has posed everything. s: the build state, st: the step now.
// While a bent is being framed, the joints of the pieces going in show (blue tenons, yellow
// mortises, green once seated), a piece with nothing under it flashes red and a piece held by
// two people shows amber.
export function applyView(cur, renderer, s, st) {
  const ex = VIEW.mode === 'explode', e = ex ? VIEW.explode : 0, showJ = ex && VIEW.joints;
  const framing = st && st.stg === 'K' && s.sup;
  cur.objs.forEach((o, i) => {
    const bs = s.bents[i];
    for (const m of o.bent.members) {
      const g = o.meshes[m.id], k = 0.55 * e, sl = bs.slide[m.id] || [0, 0];
      g.position.x = sl[0] + (m.cg[0] - o.centre[0]) * k;
      g.position.y = sl[1] + (m.cg[1] - o.centre[1]) * k;
      const st2 = framing && s.sup.i === i ? s.sup.st.get(m.id) : null, mesh = o.main[m.id];
      const stuck = framing && s.sup.i === i && s.sup.stuck && s.sup.stuck.has(m.id);
      const ghost = bs.ghost && bs.ghost.has(m.id) && !bs.shown.has(m.id);
      mesh.material = ghost ? MAT.ghost : st2 === 'none' || stuck ? MAT.alarm : st2 === 'two' ? MAT.amber : mesh.userData.orig;
    }
    const hl = framing && s.hl && s.hl.i === i ? s.hl : null;
    for (const j of o.jointMeshes) {
      const live = hl && j.ids.some(id => hl.ids.has(id)) && j.ids.every(id => bs.shown.has(id));
      j.ten.visible = j.mor.visible = showJ || !!live;
      const seated = live ? hl.seated : e < 0.03;
      j.ten.material = seated ? JM.joined : JM.tenon;
      j.morMesh.material = seated ? JM.joined : JM.mortise;
    }
  });
  for (const k of WOOD) { MAT[k].transparent = showJ; MAT[k].opacity = showJ ? 0.3 : 1; MAT[k].depthWrite = !showJ; }
  MAT.tenon.color.setHex(showJ ? 0x2f6fd0 : 0x7a5232);
  renderer.clippingPlanes = VIEW.mode === 'section' && VIEW.plane ? [VIEW.plane] : [];
}

// Cut faces: any back face showing through a cut is filled solid in a darker, redder tone.
export function capMaterials(scene) {
  const all = new Set([...Object.values(MAT), ...Object.values(JM)]);
  scene.traverse(o => { if (o.material) all.add(o.material); });
  for (const m of all) {
    if (m.userData.capped || !m.isMeshLambertMaterial) continue;
    m.userData.capped = true;
    m.onBeforeCompile = sh => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>',
        '#include <dithering_fragment>\n  if (!gl_FrontFacing) gl_FragColor = vec4(mix(diffuse, vec3(0.62, 0.16, 0.10), 0.45) * 0.9, 1.0);');
    };
    m.needsUpdate = true;
  }
}

// Section choices for a design: each bent line (across) and each wall line and the centre (along).
export function sectionChoices(model) {
  const W2 = model.bents[0].postX;
  return [...model.bents.map(b => ({ id: 'b' + b.index, label: `${b.name} bent line`, axis: 'y', at: b.y })),
          { id: 'wl', label: 'left wall line', axis: 'x', at: -W2 }, { id: 'wc', label: 'centre line', axis: 'x', at: 0 },
          { id: 'wr', label: 'right wall line', axis: 'x', at: W2 }];
}

export function setPlane() {
  const n = VIEW.axis === 'x' ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  if (VIEW.flip) n.negate();
  VIEW.plane = new THREE.Plane(n, -n.dot(new THREE.Vector3(VIEW.axis === 'x' ? VIEW.pos : 0, VIEW.axis === 'x' ? 0 : VIEW.pos, 0)));
}

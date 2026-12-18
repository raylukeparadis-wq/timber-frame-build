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
import { MAT, boxMesh } from './scene3d.js';
import { PIN_U } from './model.js';

const $ = id => document.getElementById(id);
const JM = { tenon: new THREE.MeshLambertMaterial({ color: 0x2f6fd0, side: THREE.DoubleSide }),
             mortise: new THREE.MeshLambertMaterial({ color: 0xe8b923, side: THREE.DoubleSide }),
             joined: new THREE.MeshLambertMaterial({ color: 0x2e9e5b, side: THREE.DoubleSide }) };
const WOOD = ['ewp', 'hem', 'oak'];
export const VIEW = { mode: 'build', explode: 0.6, joints: true, axis: null, pos: 0, flip: false };

const boxOf = m => ({ x0: m.x0, x1: m.x1, u0: m.u0 - (m.tenonDown || 0), u1: m.u1 + (m.tenonUp || 0), v0: m.v0, v1: m.v1 });
const inside = (lo, hi, a, b) => a >= lo - 0.01 && a <= hi + 0.01 && (b === undefined || (b >= lo - 0.01 && b <= hi + 0.01));

// Joints of one bent: [{ owner, recv, tenon: [a, b], mortise: [a, b] }] boxes in bent coords
// (x, u - PIN_U, v), or brace ends { owner, recv, end: 'a' | 'b' }.
export function findJoints(bent) {
  const boxes = bent.members.filter(m => !m.brace), out = [];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const A = boxOf(boxes[i]), B = boxOf(boxes[j]);
    const O = { x0: Math.max(A.x0, B.x0), x1: Math.min(A.x1, B.x1), u0: Math.max(A.u0, B.u0), u1: Math.min(A.u1, B.u1),
                v0: Math.max(A.v0, B.v0), v1: Math.min(A.v1, B.v1) };
    if (O.x1 - O.x0 < 0.5 || O.u1 - O.u0 < 0.5 || O.v1 - O.v0 < 0.5) continue;
    // a member "ends" in the overlap when one of its ends, along its length, lies inside it
    const ends = M => (M.x1 - M.x0 > M.u1 - M.u0)
      ? inside(O.x0, O.x1, M.x0) || inside(O.x0, O.x1, M.x1)
      : inside(O.u0, O.u1, M.u0) || inside(O.u0, O.u1, M.u1);
    let owner = null, recv = null;
    if (ends(A) && !ends(B)) { owner = boxes[i]; recv = boxes[j]; }
    else if (ends(B) && !ends(A)) { owner = boxes[j]; recv = boxes[i]; }
    else if (ends(A)) {                       // both end there (a queen foot on a tie): the shorter one owns it
      const len = M => Math.max(M.x1 - M.x0, M.u1 - M.u0);
      [owner, recv] = len(A) <= len(B) ? [boxes[i], boxes[j]] : [boxes[j], boxes[i]];
    }
    if (!owner) continue;
    const vc = (owner.v0 + owner.v1) / 2, long = owner.x1 - owner.x0 > owner.u1 - owner.u0;
    const t0 = Math.max(O.v0, vc - 0.75), t1 = Math.min(O.v1, vc + 0.75);
    const inset = long ? [0, 0.75] : [0.75, 0];              // narrow the tenon across its width
    const a = [O.x0 + inset[0], O.u0 + inset[1] - PIN_U, t0], b = [O.x1 - inset[0], O.u1 - inset[1] - PIN_U, t1];
    out.push({ owner, recv, tenon: [a, b], mortise: [a.map((q, k) => q - (k === 2 ? 0.15 : 0.1)), b.map((q, k) => q + (k === 2 ? 0.15 : 0.1))] });
  }
  for (const m of bent.members.filter(q => q.brace)) for (const end of ['a', 'b']) {
    const p = m[end], recv = boxes.find(q => { const B = boxOf(q); return inside(B.x0, B.x1, p[0]) && inside(B.u0, B.u1, p[1]); });
    if (recv) out.push({ owner: m, recv, end });
  }
  return out;
}

// Adds the joint meshes to a bent object's member groups (hidden until the Exploded view).
export function addJoints(obj) {
  obj.jointMeshes = [];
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
      obj.jointMeshes.push({ ten, mor: g, morMesh: mor });
    } else {
      ten = boxMesh(j.tenon[0], j.tenon[1], JM.tenon);
      mor = boxMesh(j.mortise[0], j.mortise[1], JM.mortise);
      og.add(ten); rg.add(mor);
      obj.jointMeshes.push({ ten, mor, morMesh: mor });
    }
  }
  const ms = obj.bent.members, u0 = Math.min(...ms.map(m => m.brace ? Math.min(m.a[1], m.b[1]) : m.u0));
  const u1 = Math.max(...ms.map(m => m.brace ? Math.max(m.a[1], m.b[1]) : m.u1));
  obj.centre = [0, (u0 + u1) / 2];
  for (const j of obj.jointMeshes) j.ten.visible = j.mor.visible = false;
}

// Called every frame after the app has posed everything.
export function applyView(cur, renderer) {
  const ex = VIEW.mode === 'explode', e = ex ? VIEW.explode : 0, showJ = ex && VIEW.joints;
  for (const o of cur.objs) {
    for (const m of o.bent.members) {
      const g = o.meshes[m.id], k = 0.55 * e;
      g.position.x = (m.cg[0] - o.centre[0]) * k;
      g.position.y = (m.cg[1] - o.centre[1]) * k;
    }
    for (const j of o.jointMeshes) {
      j.ten.visible = j.mor.visible = showJ;
      const seated = e < 0.03;
      j.ten.material = seated ? JM.joined : JM.tenon;
      j.morMesh.material = seated ? JM.joined : JM.mortise;
    }
  }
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

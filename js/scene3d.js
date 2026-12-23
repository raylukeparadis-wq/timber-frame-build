// three.js scene: renderer, camera (z up, inches), ground and foundation, materials, and the
// bent objects whose pose the timeline sets. World: x across, y along the building (front
// bent line 0), z up from the slab.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PIN_U } from './model.js?v=20261222c';

THREE.Object3D.DEFAULT_UP.set(0, 0, 1);
const M = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide, ...o });
export const MAT = {
  ewp: M(0xc49a6c), hem: M(0xa7784c), oak: M(0x8a5a32), tenon: M(0x7a5232),
  steel: M(0x4f6f8f), steel2: M(0x8c96a3), dark: M(0x34363a), red: M(0xc0392b), rope: M(0xb03a2e),
  hold: M(0x2f6fb3), guy: M(0x2e8b57), sling: M(0xe0a020), concrete: M(0xb9b9b4), sill: M(0x9c7a52),
  dirt: M(0x8b9a6b), slab: M(0xcfcfca), pad: M(0xc8c8c2), cant: M(0xc89a62), uhmw: M(0xe9e9e0),
  crib: M(0xbf9660), ghost: M(0xc49a6c, { transparent: true, opacity: 0.25 }),
  alarm: M(0xff1a1a, { emissive: 0x550000 }),               // not on the slab, or nothing under it: flashes
  amber: M(0xf0a020, { emissive: 0x402800 }),               // held by two people
};

export function initScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf1ede4);
  const camera = new THREE.PerspectiveCamera(38, 1, 10, 20000);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7f6a, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-600, -900, 1400);
  scene.add(sun);
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas);
  resize();
  return { THREE, renderer, scene, camera, controls };
}

export function boxMesh(a, b, mat) {
  const g = new THREE.BoxGeometry(Math.abs(b[0] - a[0]) || 0.01, Math.abs(b[1] - a[1]) || 0.01,
                                  Math.abs(b[2] - a[2]) || 0.01);
  const m = new THREE.Mesh(g, mat);
  m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return m;
}

const UNIT_CYL = new THREE.CylinderGeometry(1, 1, 1, 10);
UNIT_CYL.rotateX(Math.PI / 2);                     // along z
// A rod between two points (world or parent frame); call setRod again to move it.
export function rod(mat, r) {
  const m = new THREE.Mesh(UNIT_CYL, mat);
  m.userData.r = r;
  m.visible = false;
  return m;
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1);
export function setRod(m, p, q) {
  if (!p || !q) { m.visible = false; return; }
  _a.set(...p); _b.set(...q);
  const L = _a.distanceTo(_b);
  if (L < 0.01) { m.visible = false; return; }
  m.visible = true;
  m.position.copy(_a).add(_b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(_z, _b.clone().sub(_a).normalize());
  m.scale.set(m.userData.r, m.userData.r, L);
}

// Ground, slab and foundation walls (sides full length, a back wall, front stubs).
export function buildSite(scene, model) {
  const b = model.building, B = model.bents, g = new THREE.Group();
  const sill = b.sill, W2 = B[0].postX, y0 = B[0].y - 40, y1 = B[B.length - 1].y + 40;
  const sec = b.sillSection || [10, 8], wt = (b.wall && b.wall.thick) || 10;
  g.add(boxMesh([-W2 - 600, y0 - 900, -6], [W2 + 600, y1 + 900, -0.1], MAT.dirt));
  g.add(boxMesh([-W2 + wt / 2, B[0].y, -0.1], [W2 - wt / 2, B[B.length - 1].y, 0.2], MAT.slab));
  const wall = (a, c) => { g.add(boxMesh([a[0], a[1], -30], [c[0], c[1], sill - sec[1]], MAT.concrete));
                           g.add(boxMesh([a[0], a[1], sill - sec[1]], [c[0], c[1], sill], MAT.sill)); };
  // each wall: true (full), false (none) or the solid stretches as [from, to] along it
  const w = b.walls || { left: true, right: true, back: true }, yb = B[B.length - 1].y, yfr = B[0].y;
  const runs = (v, lo, hi) => (v === false ? [] : Array.isArray(v) ? v : [[lo, hi]]);
  for (const [k, x] of [['left', -W2], ['right', W2]])
    for (const [ya, yz] of runs(w[k], y0, y1)) wall([x - wt / 2, ya], [x + wt / 2, yz]);
  for (const [k, y] of [['back', yb], ['front', yfr]])
    for (const [xa, xb] of runs(w[k] ?? false, -W2 + wt / 2, W2 - wt / 2)) wall([xa, y - wt / 2], [xb, y + wt / 2]);
  scene.add(g);
  return g;
}

// One bent: outer = pivot frame (pose), inner = members in (x, u - PIN_U, v); unit = the
// queen-and-collar unit's own frame inside inner (for a bent whose unit goes up later).
// fixed = pieces stood in their place before the bent goes up (an inside bent's centre post), in a
// pivot frame of their own posed plumb on the bent's line; hinge = the king post going on by hinge.
export function buildBent(scene, bent, unitIds = new Set(), fixedIds = new Set(), hingeIds = new Set()) {
  const outer = new THREE.Group(), inner = new THREE.Group(), unit = new THREE.Group(), kp = new THREE.Group();
  const fix = { outer: new THREE.Group() };
  outer.matrixAutoUpdate = false;
  unit.matrixAutoUpdate = false; kp.matrixAutoUpdate = false; fix.outer.matrixAutoUpdate = false;
  outer.add(inner);
  inner.add(unit); inner.add(kp);
  const meshes = {};
  for (const m of bent.members) {
    const mat = MAT[m.sp] || MAT.ewp, grp = new THREE.Group();
    if (m.brace) {
      const L = m.len, ang = Math.atan2(m.b[1] - m.a[1], m.b[0] - m.a[0]);
      const bx = boxMesh([0, -m.d / 2, m.v0 ?? 3], [L, m.d / 2, m.v1 ?? 7], mat);
      const piv = new THREE.Group();
      piv.position.set(m.a[0], m.a[1] - PIN_U, 0);
      piv.rotation.z = ang;
      piv.add(bx);
      grp.add(piv);
    } else {
      grp.add(boxMesh([m.x0, m.u0 - PIN_U, m.v0], [m.x1, m.u1 - PIN_U, m.v1], mat));
      const tw = Math.min(6, (m.x1 - m.x0) * 0.6), cx = (m.x0 + m.x1) / 2, vc = (m.v0 + m.v1) / 2;
      if (m.tenonUp) grp.add(boxMesh([cx - tw / 2, m.u1 - PIN_U, vc - 0.75], [cx + tw / 2, m.u1 + m.tenonUp - PIN_U, vc + 0.75], MAT.tenon));
      if (m.tenonDown) grp.add(boxMesh([cx - tw / 2, m.u0 - m.tenonDown - PIN_U, vc - 0.75], [cx + tw / 2, m.u0 - PIN_U, vc + 0.75], MAT.tenon));
    }
    (unitIds.has(m.id) ? unit : fixedIds.has(m.id) ? fix.outer : hingeIds.has(m.id) ? kp : inner).add(grp);
    meshes[m.id] = grp;
  }
  scene.add(outer); scene.add(fix.outer);
  return { outer, inner, unit, kp, fix, meshes, bent };
}

// Pose: hinge face yf, lie side s (-1 front, +1 back), angle th (0 flat, pi/2 plumb), pin pz
// above the sill top. Local (x, du, v) -> world (x, yf + s(du c - v sin), sill + pz + du sin + v c).
export function poseBent(obj, sill, yf, s, th, pz) {
  const c = Math.cos(th), sn = Math.sin(th);
  obj.outer.matrix.set(1, 0, 0, 0,
                       0, s * c, -s * sn, yf,
                       0, sn, c, sill + pz,
                       0, 0, 0, 1);
  obj.outer.matrixWorldNeedsUpdate = true;
}

// Unit frame in the bent's local frame: rotation psi (deg) in the (u, v) plane about the rig
// pin (u = tieU1 + pz, v = vp), queen point (q0 + pinA, vp) on the pin; dz extra lift.
export function poseUnit(obj, psi, pz, dz, tieU1, q0, pinA, vp) {
  const c = Math.cos(psi * Math.PI / 180), sn = Math.sin(psi * Math.PI / 180);
  const pu = tieU1 + pz - PIN_U + dz, qu = q0 + pinA - PIN_U;
  // Y' = pu + (Y - qu) c + (Z - vp) sn ;  Z' = vp - (Y - qu) sn + (Z - vp) c
  obj.unit.matrix.set(1, 0, 0, 0,
                      0, c, sn, pu - qu * c - vp * sn,
                      0, -sn, c, vp + qu * sn - vp * c,
                      0, 0, 0, 1);
  obj.unit.matrixWorldNeedsUpdate = true;
}

// King post frame in the bent's local frame: rotation psi (deg) in the (u, v) plane about the hinge
// pin, lift above seated (see hingesteps.js; psi 0 and lift 0 is seated, the identity).
export function poseHinge(obj, psi, lift, u0, pinA, vp) {
  const c = Math.cos(psi * Math.PI / 180), sn = Math.sin(psi * Math.PI / 180);
  const qu = u0 + pinA - PIN_U, pu = qu + lift;
  obj.kp.matrix.set(1, 0, 0, 0,
                    0, c, sn, pu - qu * c - vp * sn,
                    0, -sn, c, vp + qu * sn - vp * c,
                    0, 0, 0, 1);
  obj.kp.matrixWorldNeedsUpdate = true;
}

// flash the alarm colour (called every frame)
export function flash(now) {
  const on = Math.floor(now / 380) % 2 === 0;
  MAT.alarm.color.setHex(on ? 0xff1a1a : 0x6a0000);
  MAT.alarm.emissive.setHex(on ? 0x770000 : 0x000000);
}

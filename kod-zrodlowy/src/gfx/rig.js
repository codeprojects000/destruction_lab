// Dźwig z kulą wyburzeniową (geometria budowana w miejscu uderzenia) i lina prowadzona za ciężarem.
import * as THREE from 'three'; import { GB, M } from './meshes.js'; import { patchBasic } from './material.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export class Rig {
  constructor(scene, mat) {
    this.g = new THREE.Group(); this.g.visible = false; scene.add(this.g); this.mat = mat; this.crane = null; const cm = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: .55, metalness: .6 }); cm.onBeforeCompile = s => patchBasic(s, 'vWP=(modelMatrix*vec4(position,1.)).xyz;');
    this.cable = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, 1, 8), cm); this.cable.castShadow = true; this.cable.frustumCulled = false; this.hook = new THREE.Mesh(new THREE.TorusGeometry(.42, .13, 10, 20), cm); this.hook.castShadow = true; this.g.add(this.cable, this.hook); this.i = -1;
  }
  clear() { this.i = -1; this.g.visible = false; }
  set(e, env) { // ['W', i, ax, ay, az, nx, nz, r]
    const [, i, ax, ay, az, nx, nz, r] = e; this.i = i; this.r = r; this.a = V(ax, ay, az); const key = [ax, ay, az, nx, nz].map(v => v.toFixed(1)).join(); this.g.visible = true; if (key === this.key) return; this.key = key; if (this.crane) { this.g.remove(this.crane); this.crane.geometry.dispose(); }
    const tx = -nz, tz = nx, rv = env.river, W = 25, k = Math.abs(tx * W + ax) + Math.abs(tz * W + az) > Math.abs(-tx * W + ax) + Math.abs(-tz * W + az) ? 1 : -1, bx = ax + tx * W * k + nx * 7, bz = az + tz * W * k + nz * 7, wet = rv && Math.abs(bx) < rv.half + 4, by = wet ? rv.water + .9 : 0, rot = Math.atan2(-(az - bz), ax - bx), o = new GB(); o.seed = .4;
    if (wet) { o.at(bx, 0, bz, rot); o.box(0, by - 1.1, 0, 13, 1.1, 8, M.RUST, .1); for (const s of [-1, 1]) for (let q = -6; q <= 6; q++) o.box(q * 2, by - .55, s * 8.12, .34, .5, .14, M.ASPH, .04); o.box(0, by + .06, 0, 12.4, .06, 7.4, M.ASPH, 0); }
    // podwozie gąsienicowe, nadwozie, kabina, przeciwwaga
    o.at(bx, by, bz, rot); for (const s of [-1, 1]) { o.box(0, .72, s * 2.7, 4.3, .62, .52, M.ASPH, .28); for (let q = -8; q <= 8; q++) { o.box(q * .5, 1.37, s * 2.7, .19, .05, .60, M.GALV, .01); o.box(q * .5, .06, s * 2.7, .19, .05, .60, M.GALV, .01); } for (let q = -3; q <= 3; q++) o.box(q * 1.15, .62, s * 3.23, .40, .36, .05, M.GALV, .04); } o.box(0, 1.1, 0, 2.2, .35, 2.4, M.ASPH, .05); o.cyl(0, 1.4, 1.95, 0, 1.5, 1.5, M.ASPH, 28);
    o.box(-1.4, 3.05, 0, 3.9, 1.05, 1.7, M.YEL, .10); o.box(-5.4, 2.75, 0, .95, 1.15, 2.1, M.ASPH, .08); for (let q = 0; q < 6; q++) o.box(-3.4 + q * .55, 3.1, 1.72, .19, .62, .03, M.ASPH, .01); o.box(2.1, 3.25, 1.95, 1.15, 1.2, .72, M.YEL, .10); o.box(2.32, 3.62, 1.95, 1.0, .62, .76, M.GLASS, .03); o.box(-2.2, 4.2, .9, .16, .5, .16, M.GALV, .03);
    // wysięgnik kratowy
    const B = V(bx, by + 2.9, bz).addScaledVector(V(ax - bx, 0, az - bz).normalize(), 2.3), T = V(ax, ay + .9, az), D = T.clone().sub(B), len = D.length(), y = D.clone().normalize(), z = V(0, 1, 0).cross(y).normalize(), x = y.clone().cross(z), N = Math.max(8, Math.round(len / 2.6)); o.tf = null;
    const P = (t, a, b) => { const w = 1.05 * Math.min(1, .28 + t * 5) * Math.min(1, .30 + (1 - t) * 5); return B.clone().addScaledVector(D, t).addScaledVector(x, a * w).addScaledVector(z, b * w).toArray(); }, C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let q = 0; q < N; q++) { const t0 = q / N, t1 = (q + 1) / N; for (let c = 0; c < 4; c++) { const a = C[c], b = C[(c + 1) % 4]; o.tube(P(t0, ...a), P(t1, ...a), .105, M.YEL, 7); o.tube(P(t0, ...a), P(t1, ...b), .05, M.YEL, 5); o.tube(P(t1, ...a), P(t1, ...b), .05, M.YEL, 5); } }
    const mast = B.clone().add(V(-y.x * 5.5, 6.2, -y.z * 5.5)); for (const s of [-1, 1]) { const m = mast.clone().addScaledVector(z, s * .9); o.tube(V(bx, by + 4, bz).addScaledVector(z, s * .9).toArray(), m.toArray(), .11, M.YEL, 7); o.tube(m.toArray(), T.clone().addScaledVector(z, s * .3).toArray(), .035, M.ASPH, 5); o.tube(m.toArray(), V(bx, by + 3.9, bz).addScaledVector(V(-(ax - bx), 0, -(az - bz)).normalize(), 5.2).addScaledVector(z, s * .9).toArray(), .035, M.ASPH, 5); }
    o.at(ax, ay, az, rot); for (const s of [-1, 1]) o.box(0, .55, s * .26, .72, .5, .04, M.YEL, .02); o.tf = null; o.sphere(ax, ay + .5, az, .40, M.ASPH, 14, 10); o.sphere(ax, ay + 1.75, az, .17, M.RED, 12, 8);
    this.crane = new THREE.Mesh(o.geo(), this.mat); this.crane.castShadow = this.crane.receiveShadow = true; this.crane.frustumCulled = false; this.g.add(this.crane);
  }
  update(view) {
    if (this.i < 0) return; const ok = view.alive(this.i) && view.type[this.i] === 2000; this.cable.visible = this.hook.visible = ok; if (!ok) return; const p = view.pos(this.i, view.A1 ?? 1), d = this.a.clone().sub(p), L = d.length(); d.divideScalar(L); const s = p.clone().addScaledVector(d, this.r * .98), l = L - this.r; this.cable.position.copy(s).addScaledVector(d, l / 2); this.cable.quaternion.setFromUnitVectors(V(0, 1, 0), d); this.cable.scale.set(1, l, 1); this.hook.position.copy(s).addScaledVector(d, .25); this.hook.quaternion.copy(this.cable.quaternion);
  }
}

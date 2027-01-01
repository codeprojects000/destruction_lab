// Rdzeń symulacji: bryły sztywne (Rapier) + solver naprężeń + pękanie + podział na wyspy.
import { build, MAT, qmul, qrot, qFromY } from './structures.js';
import { buildPatterns, rng } from './patterns.js';
import { Solver } from './solver.js';
const MAXE = 14000, DT = 1 / 60, FIXED = 1;
const PZ = [0, 0, Math.SQRT1_2, Math.SQRT1_2], PX = [Math.SQRT1_2, 0, 0, Math.SQRT1_2];
export class SimCore {
  constructor(R, post) {
    this.R = R; this.post = post; this.pat = buildPatterns(); this.P = { g: 9.81, mass: 1, str: 1, fric: 1, maxBodies: 1900, debris: 1 };
    this.cur = new Float32Array(MAXE * 8); this.prev = new Float32Array(MAXE * 8); this.mv = new Uint8Array(MAXE); this.pool = []; this.lab = false; this.quake = 0;
  }
  // ---------- wczytanie konstrukcji ----------
  load(id, seed) {
    const R = this.R; if (this.world) { this.world.free(); this.eq.free(); }
    this.id = id; this.seed = seed; this.rand = rng(seed * 7919 + 13); this.world = new R.World({ x: 0, y: -this.P.g, z: 0 }); this.eq = new R.EventQueue(true);
    this.world.integrationParameters.numSolverIterations = 4; this.world.integrationParameters.maxCcdSubsteps = 1;
    this.bodies = new Set(); this.h2e = new Map(); this.t = 0; this.stepN = 0; this.ev = []; this.broken = 0; this.fract = 0; this.quake = 0; this.touched = false; this.brokenRecent = 0; this.meteors = []; this.wb = -1;
    const st = this.st = id.startsWith('bench') ? this.bench(+id.slice(5)) : build(id, seed), E = st.els; this.nE = E.length;
    const n = MAXE; this.alive = new Uint8Array(n); this.bodyOf = new Array(n).fill(null); this.col = new Array(n).fill(null); this.mass = new Float32Array(n); this.tough = new Float64Array(n); this.mat = new Array(n); this.dim = new Float32Array(n * 3); this.rp = new Float64Array(n * 3); this.rq = new Float64Array(n * 4); this.typ = new Int32Array(n); this.gen = new Uint8Array(n); this.shape = new Array(n).fill(0); this.info = E; this.hostKids = new Map(); this.scl = new Float32Array(n * 3).fill(1);
    this.free = []; for (let i = n - 1; i >= E.length; i--) this.free.push(i); this.mv.fill(0); this.cf = new Float64Array(E.length * 3); this.cl = new Float64Array(E.length * 3); this.cfMax = new Float32Array(n); this.hasLoad = new Set(); this.glassLim = new Float32Array(E.length); this.nMax = E.length;
    // typy siatek
    const types = [], tk = new Map(); const typeOf = (e, bent) => { const k = e.t + e.h.map(v => v.toFixed(2)).join() + (bent ? 'b' : ''); if (!tk.has(k)) { tk.set(k, types.length); types.push({ t: e.t, h: [...e.h], bent: !!bent }); } return tk.get(k); };
    this.bent = new Map(); this.dent = new Map(); const init = [];
    for (let i = 0; i < E.length; i++) {
      const e = E[i], m = MAT[e.m], vol = e.shape === 'ball' ? 4 / 3 * Math.PI * e.h[0] ** 3 : 8 * e.h[0] * e.h[1] * e.h[2] * (e.shape === 'cyl' ? 0.785 : 1);
      this.alive[i] = 1; this.mat[i] = m; this.mass[i] = vol * m.d * e.fill; this.dim.set(e.h, i * 3); this.rp.set(e.p, i * 3); this.rq.set(e.q, i * 4); this.typ[i] = typeOf(e); this.shape[i] = e.shape || 0;
      this.tough[i] = e.tough || this.toughness(e.h, m, e.fill); this.glassLim[i] = 0.05 + this.rand() * 0.1;
      if (m.i === 1 && e.s && e.t !== 'cable' || e.m === 'clad') this.bent.set(this.typ[i], typeOf(e, true));
      for (const h of e.host) { if (!this.hostKids.has(h)) this.hostKids.set(h, []); this.hostKids.get(h).push(i); }
      init.push(this.typ[i], m.i, e.sd, e.col ?? -1, this.mass[i], e.s);
    }
    // teren
    this.terrain(st.river);
    // solver
    const sv = this.sv = new Solver(E, st.bonds, this.rand); this.active = new Uint8Array(E.length); this.attM = new Float64Array(E.length);
    for (let i = 0; i < E.length; i++) { if (E[i].s) this.active[i] = 1; else if (E[i].host.length) for (const h of E[i].host) this.attM[h] += this.mass[i] / E[i].host.length; }
    this.world.gravity = { x: 0, y: -this.P.g, z: 0 };
    sv.str = 1; sv.rebuild(this.active); this.loads(); const t0 = performance.now();
    // stan początkowy liczony dla obciążeń projektowych (g=9.81, masa ×1), dalej skalowany suwakami
    const g = this.P.g, mm = this.P.mass; this.P.g = 9.81; this.P.mass = 1; this.loads(); sv.solve(6000, 1e-5); sv.design(st.sf || 1.6); sv.u0.set(sv.u); this.P.g = g; this.P.mass = mm; this.loads(); this.initIt = sv.iters; this.maxR = sv.evaluate(); this.initMs = performance.now() - t0;
    // bryły: jedna statyczna wyspa + luźne obiekty
    const fixed = this.fixed = this.mkBody(null, true), ids = [];
    for (let i = 0; i < E.length; i++) { if (E[i].loose) continue; ids.push(i); } this.fill(fixed, ids);
    for (let i = 0; i < E.length; i++) if (E[i].loose) { const b = this.mkBody({ p: [0, 0, 0], q: [0, 0, 0, 1] }, false); this.fill(b, [i]); if (!st.bench) b.rb.sleep(); }
    for (let i = 0; i < E.length; i++) { const c = this.cur, k = i * 8; c[k] = this.rp[i * 3]; c[k + 1] = this.rp[i * 3 + 1]; c[k + 2] = this.rp[i * 3 + 2]; c[k + 3] = 0; for (let j = 0; j < 4; j++) c[k + 4 + j] = this.rq[i * 4 + j]; }
    this.prev.set(this.cur); this.writeStress();
    this.post({ c: 'loaded', id, seed, types, init: new Float32Array(init), n: E.length, xf: this.pack(), info: E.map(e => ({ name: e.name, tag: e.tag, f: e.f, m: e.m, h: e.h })), meta: { title: st.title, view: st.view, river: st.river, size: st.size, demo: (st.demo || []).map(d => ({ t: d.t, say: d.say, far: d.far })) }, bonds: st.bonds.length, solve: { it: this.initIt, ms: this.initMs, max: this.maxR } });
  }
  toughness(h, m, fill = 1) { const s = [...h].sort((a, b) => a - b); return m.tough * 4 * s[0] * s[1] * (m.i === 1 || m.i === 3 ? fill : 1); }
  bench(N) {
    const r = rng(N), els = []; const w = Math.ceil(Math.cbrt(N / 2.2)); const T = [['slab', [0.9, 0.16, 0.9], 'rc'], ['column', [0.3, 0.9, 0.3], 'rc'], ['ibeam', [0.2, 1.1, 0.2], 'steel'], ['crate', [0.5, 0.5, 0.5], 'rc']];
    for (let i = 0; i < N; i++) { const [t, h, m] = T[i % 4], x = i % w, z = Math.floor(i / w) % w, y = Math.floor(i / w / w); els.push({ t, h, m, p: [(x - w / 2) * 2 + r() * 0.3, 1.3 + y * 2.05, (z - w / 2) * 2 + r() * 0.3], q: [0, 0, 0, 1], s: 0, loose: 1, fill: m === 'steel' ? 0.2 : 1, sd: r(), host: [], tag: 'test', name: 'Element testowy', tough: 1e12 }); }
    return { els, bonds: [], bench: true, title: `Test obciążeniowy ${N}`, view: { r: 30 + w * 3, h: 12 + w, ty: w * 0.8, a: 0.7 }, size: [w * 2, w * 2, w * 2], demo: [] };
  }
  terrain(rv) {
    const R = this.R, w = this.world, mk = (hx, hy, hz, x, y, z, q) => { const d = R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(0.9); if (q) d.setRotation({ x: 0, y: 0, z: q[0], w: q[1] }); const c = w.createCollider(d); this.h2e.set(c.handle, -1); };
    this.water = -1e9;
    if (!rv) { mk(400, 10, 400, 0, -10, 0); return; }
    this.water = rv.water; mk(400, 10, 400, 0, rv.bed - 10, 0); const { half: h, slope: s } = rv, L = Math.hypot(s, -rv.bed), a = Math.atan2(-rv.bed, s);
    for (const d of [-1, 1]) { mk(150, 30, 400, d * (h + s + 150), -30, 0); const nx = -Math.sin(a) * d, ny = Math.cos(a), cx = d * (h + s / 2), cy = rv.bed / 2; mk(L / 2 + 0.5, 4, 400, cx - nx * 4, cy - ny * 4, 0, [Math.sin(d * a / 2), Math.cos(a / 2)]); }
  }
  // ---------- bryły ----------
  mkBody(pose, fixed) {
    const R = this.R, d = fixed ? R.RigidBodyDesc.fixed() : R.RigidBodyDesc.dynamic(); if (pose) d.setTranslation(...pose.p).setRotation({ x: pose.q[0], y: pose.q[1], z: pose.q[2], w: pose.q[3] });
    d.setLinearDamping(0.02).setAngularDamping(0.12); const b = { rb: this.world.createRigidBody(d), els: [], fixed, asleep: false, sl: 0, v0: null, m: 0, com: [0, 0, 0], Ii: null, multi: false }; this.bodies.add(b); return b;
  }
  fill(b, ids) { for (const i of ids) { this.addCol(b, i); b.els.push(i); this.bodyOf[i] = b; } b.multi = b.els.length > 1; if (!b.fixed) this.massProps(b); }
  addCol(b, i) {
    const R = this.R, C = R.ColliderDesc, h = this.dim, k = i * 3, s = this.shape[i], sh = v => v - Math.min(0.015, v * 0.12); let d;
    if (s === 'ball') d = C.ball(h[k]); else if (s === 'cyl') d = C.cylinder(h[k + 1], h[k]); else if (s && s.length) d = C.convexHull(s) || C.cuboid(sh(h[k]), sh(h[k + 1]), sh(h[k + 2])); else d = C.cuboid(sh(h[k]), sh(h[k + 1]), sh(h[k + 2]));
    let ox = 0, oy = 0, oz = 0; if (i < this.nE && this.info[i].s) { const u = this.sv.u, u0 = this.sv.u0, q = i * 6; ox = u[q] - u0[q]; oy = u[q + 1] - u0[q + 1]; oz = u[q + 2] - u0[q + 2]; if (ox * ox + oy * oy + oz * oz > 4) ox = oy = oz = 0; }
    const m = this.mat[i], q = i * 4; d.setTranslation(this.rp[k] + ox, this.rp[k + 1] + oy, this.rp[k + 2] + oz).setRotation({ x: this.rq[q], y: this.rq[q + 1], z: this.rq[q + 2], w: this.rq[q + 3] }).setMass(this.mass[i] * this.P.mass).setFriction(m.fric * this.P.fric).setRestitution(m.rest)
      .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(Math.max(3e3, this.mass[i] * 14));
    const c = this.world.createCollider(d, b.rb); this.col[i] = c; this.h2e.set(c.handle, i);
  }
  rmCol(i) { const c = this.col[i]; if (c) { if (this.bodyOf[i]?.fixed) this.wake = true; this.h2e.delete(c.handle); this.world.removeCollider(c, true); this.col[i] = null; } }
  massProps(b) {
    let m = 0, c = [0, 0, 0]; const rp = this.rp; for (const i of b.els) { const w = this.mass[i]; m += w; for (let k = 0; k < 3; k++) c[k] += w * rp[i * 3 + k]; } c = c.map(v => v / (m || 1)); b.m = m; b.com = c;
    if (b.multi) { let xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0; for (const i of b.els) { const w = this.mass[i], x = rp[i * 3] - c[0], y = rp[i * 3 + 1] - c[1], z = rp[i * 3 + 2] - c[2], s = w * (this.dim[i * 3] ** 2 + this.dim[i * 3 + 1] ** 2 + this.dim[i * 3 + 2] ** 2) * 0.3; xx += w * (y * y + z * z) + s; yy += w * (x * x + z * z) + s; zz += w * (x * x + y * y) + s; xy -= w * x * y; xz -= w * x * z; yz -= w * y * z; }
      const A = yy * zz - yz * yz, B2 = xz * yz - xy * zz, C = xy * yz - xz * yy, D = 1 / (xx * A + xy * B2 + xz * C); b.Ii = [A * D, B2 * D, C * D, (xx * zz - xz * xz) * D, (xz * xy - xx * yz) * D, (xx * yy - xy * xy) * D]; }
  }
  pose(b) { const p = b.rb.translation(), q = b.rb.rotation(); return { p: [p.x, p.y, p.z], q: [q.x, q.y, q.z, q.w] }; }
  world_(i) { // aktualna poza elementu w świecie
    const b = this.bodyOf[i], P = this.pose(b); let l = [this.rp[i * 3], this.rp[i * 3 + 1], this.rp[i * 3 + 2]], q = [this.rq[i * 4], this.rq[i * 4 + 1], this.rq[i * 4 + 2], this.rq[i * 4 + 3]];
    if (i < this.nE && this.info[i].s && b.multi) { const u = this.sv.u, u0 = this.sv.u0, k = i * 6; l = l.map((v, j) => v + u[k + j] - u0[k + j]); }
    const w = qrot(P.q, l); return { p: [w[0] + P.p[0], w[1] + P.p[1], w[2] + P.p[2]], q: qmul(P.q, q), P };
  }
  velAt(b, p, v, w) { const c = b.rb.worldCom(); const x = p[0] - c.x, y = p[1] - c.y, z = p[2] - c.z; return [v.x + w.y * z - w.z * y, v.y + w.z * x - w.x * z, v.z + w.x * y - w.y * x]; }
  detach(i) { const b = this.bodyOf[i]; if (!b) return; const k = b.els.indexOf(i); if (k >= 0) { b.els[k] = b.els[b.els.length - 1]; b.els.pop(); } this.rmCol(i); this.bodyOf[i] = null; b.multi = b.els.length > 1; if (!b.els.length && !b.fixed) { this.world.removeRigidBody(b.rb); this.bodies.delete(b); } else if (!b.fixed) b.dirtyM = true; }
  kill(i) { if (!this.alive[i]) return; this.alive[i] = 0; this.detach(i); this.ev.push(['k', i]); this.cur[i * 8 + 3] = this.prev[i * 8 + 3] = -1; if (i >= this.nE) this.free.push(i); else if (this.info[i].s) { for (const b of this.sv.adj[i]) if (this.sv.alive[b]) this.sv.break(b); this.active[i] = 0; this.topo = true; } this.kids(i); }
  kids(i) { const K = this.hostKids.get(i); if (K) for (const k of K) if (this.alive[k] && !this.info[k].loose) (this.kidQ ||= new Set()).add(k); }
  // ---------- pękanie ----------
  budget() { return this.P.maxBodies - this.bodies.size; }
  spawn(p, q, h, m, type, scl, v, w, shape, mass, gen, bentSeed) {
    if (!this.free.length) return -1; const i = this.free.pop(); this.nMax = Math.max(this.nMax, i + 1); this.alive[i] = 1; this.mat[i] = m; this.dim.set(h, i * 3); this.rp.fill(0, i * 3, i * 3 + 3); this.rq.set([0, 0, 0, 1], i * 4); this.typ[i] = type; this.shape[i] = shape; this.mass[i] = mass; this.gen[i] = gen; this.tough[i] = this.toughness(h, m, 0.25) * (1 + gen); this.scl.set(scl, i * 3);
    const b = this.mkBody({ p, q }, false); this.fill(b, [i]); b.rb.setLinvel({ x: v[0], y: v[1], z: v[2] }, true); b.rb.setAngvel({ x: w[0], y: w[1], z: w[2] }, true);
    const k = i * 8, c = this.cur, o = this.prev; for (let j = 0; j < 3; j++) { c[k + j] = p[j]; o[k + j] = p[j] - v[j] * DT; } c[k + 3] = o[k + 3] = 0; for (let j = 0; j < 4; j++) c[k + 4 + j] = o[k + 4 + j] = q[j];
    this.mv[i] = 2; this.ev.push(['s', i, type, scl[0], scl[1], scl[2], m.i, bentSeed ?? this.rand(), mass]); return i;
  }
  fracture(i, vel, ang, kick = 1) {
    const m = this.mat[i], W = this.world_(i), h = [this.dim[i * 3], this.dim[i * 3 + 1], this.dim[i * 3 + 2]], r = this.rand, gen = this.gen[i], info = i < this.nE ? this.info[i] : null; const v = vel || [0, 0, 0], w = ang || [0, 0, 0]; const M = this.mass[i], typ = this.typ[i];
    this.fract++; const J = (k) => (r() - 0.5) * k * kick;
    if (m.i === 2) { this.ev.push(['g', ...W.p, ...h, ...W.q, ...v]); this.kill(i); return; }
    this.kill(i); this.ev.push(['f', ...W.p, ...h, m.i, ...v, ...W.q]);
    if (this.shape[i] === 'ball') return;
    if (info && info.cable) { const n = 7; for (let k = 0; k < n; k++) { const y = (-1 + (2 * k + 1) / n) * h[1], o = qrot(W.q, [0, y, 0]); this.spawn(W.p.map((a, j) => a + o[j]), W.q, [h[0], h[1] / n, h[2]], m, typ, [1, 1 / n, 1], [v[0] + J(7), v[1] + J(5) + 1.5, v[2] + J(7)], [J(5), J(5), J(5)], 0, M / n, 1); } return; }
    if (m.i === 1 || m.i === 3) { // stal: zgięcie i rozerwanie na dwie części
      if (gen || this.budget() < 40) { return; } const L = h.indexOf(Math.max(...h)), t = this.bent.get(typ) ?? typ, c = 0.35 + r() * 0.3;
      for (const [f, s] of [[c, -1], [1 - c, 1]]) { const o = [0, 0, 0], hh = [...h], sc = [1, 1, 1]; o[L] = s * (1 - f) * h[L]; hh[L] *= f; sc[L] = f; const d = qrot(W.q, o); this.spawn(W.p.map((a, j) => a + d[j]), W.q, hh, m, t, sc, [v[0] + J(2), v[1] + J(1), v[2] + J(2)], [w[0] + J(1.5), w[1] + J(1.5), w[2] + J(1.5)], 0, M * f, 1); } return;
    }
    // beton: wzorzec Voronoi / przecięcia pręta
    const s = [...h].sort((a, b) => a - b), slabby = s[1] > s[0] * 2.2; let set, Q = [0, 0, 0, 1], H = h;
    if (slabby) { const ax = h.indexOf(s[0]); if (ax === 0) { Q = PZ; H = [h[1], h[0], h[2]]; } else if (ax === 2) { Q = PX; H = [h[0], h[2], h[1]]; } }
    else { const ax = h.indexOf(s[2]); if (ax === 0) { Q = PZ; H = [h[1], h[0], h[2]]; } else if (ax === 2) { Q = PX; H = [h[0], h[2], h[1]]; } }
    const lib = slabby ? this.pat.slab : this.pat.bar, big = s[2] > 3; const bud = this.budget() * this.P.debris; if (bud < 12) return;
    set = slabby ? lib[bud < 400 ? 3 : gen ? 3 : big ? Math.floor(r() * 3) : 3] : lib[bud < 400 || gen ? 0 : Math.floor(r() * 3)];
    const q = qmul(W.q, Q), off = this.pat.slab.length;
    for (const f of set) {
      const hh = [f.h[0] * 2 * H[0], f.h[1] * 2 * H[1], f.h[2] * 2 * H[2]], l = [f.mid[0] * 2 * H[0], f.mid[1] * 2 * H[1], f.mid[2] * 2 * H[2]]; const vol = 8 * hh[0] * hh[1] * hh[2]; if (vol < 0.004) continue;
      const d = qrot(q, l), p = W.p.map((a, j) => a + d[j]); let hull = 0;
      if (slabby && s[2] * f.h[0] > 1.0) { hull = new Float32Array(f.poly.length * 6); f.poly.forEach((c, k) => { const x = (c[0] - f.mid[0]) * 2 * H[0] * 0.97, z = (c[1] - f.mid[2]) * 2 * H[2] * 0.97; hull.set([x, -hh[1] * 0.96, z, x, hh[1] * 0.96, z], k * 6); }); }
      const vv = [v[0] + w[1] * d[2] - w[2] * d[1] + J(1.6), v[1] + w[2] * d[0] - w[0] * d[2] + J(1), v[2] + w[0] * d[1] - w[1] * d[0] + J(1.6)];
      this.spawn(p, q, hh, m, 1000 + f.id, [2 * H[0], 2 * H[1], 2 * H[2]], vv, [w[0] + J(2), w[1] + J(2), w[2] + J(2)], hull, M * f.vol * 0.97, gen + 1);
    }
  }
  // ---------- topologia: wyspy ----------
  resplit() {
    const sv = this.sv, E = this.info, seen = new Uint8Array(this.nE), byBody = new Map();
    for (let i = 0; i < this.nE; i++) {
      if (seen[i] || !this.alive[i] || !E[i].s) continue; const q = [i], comp = []; seen[i] = 1; let gnd = false;
      while (q.length) { const c = q.pop(); comp.push(c); for (const b of sv.adj[c]) if (sv.alive[b]) { const o = sv.a[b] === c ? sv.b[b] : sv.a[b]; if (o < 0) gnd = true; else if (!seen[o]) { seen[o] = 1; q.push(o); } } }
      const B = this.bodyOf[i]; if (!byBody.has(B)) byBody.set(B, []); byBody.get(B).push({ comp, gnd });
    }
    for (const [B, comps] of byBody) {
      let keep = comps.findIndex(c => c.gnd); if (!B.fixed) { keep = 0; comps.forEach((c, k) => { if (c.comp.length > comps[keep].comp.length) keep = k; }); }
      for (let k = 0; k < comps.length; k++) {
        const c = comps[k]; if (B.fixed ? c.gnd : k === keep) continue;
        const P = this.pose(B), nb = this.mkBody(P, false), v = B.fixed ? { x: 0, y: 0, z: 0 } : B.rb.linvel(), w = B.fixed ? { x: 0, y: 0, z: 0 } : B.rb.angvel();
        const ids = new Set(c.comp); for (const i of c.comp) { const K = this.hostKids.get(i); if (K) for (const x of K) if (this.alive[x] && !E[x].loose && this.bodyOf[x] === B && (E[x].host[0] === i || !this.alive[E[x].host[0]])) ids.add(x); }
        const set = ids; B.els = B.els.filter(i => !set.has(i)); B.multi = B.els.length > 1; for (const i of ids) this.rmCol(i); this.fill(nb, [...ids]); for (const i of c.comp) { sv.isDyn[i] = 1; sv.pdirty.add(i); }
        const wc = nb.rb.worldCom(), vv = B.fixed ? [0, 0, 0] : this.velAt(B, [wc.x, wc.y, wc.z], v, w); nb.rb.setLinvel({ x: vv[0], y: vv[1], z: vv[2] }, true); nb.rb.setAngvel(w, true); nb.fresh = 1;
        if (!B.fixed) B.dirtyM = true; for (const i of c.comp) this.kids(i);
        if (c.comp.length > 3) this.ev.push(['c', wc.x, wc.y, wc.z, nb.m]);
      }
    }
    for (let i = 0; i < this.nE; i++) this.active[i] = this.alive[i] && E[i].s && this.bodyOf[i].els.length > 1 && (this.bodyOf[i].fixed || this.bodyOf[i].awake !== false) ? 1 : 0;
    sv.rebuild(this.active); this.topo = false; this.loadChange = true;
  }
  doKids() {
    const Q = this.kidQ; this.kidQ = null; if (!Q) return; let n = 0;
    for (const k of Q) {
      if (!this.alive[k]) continue; const e = this.info[k], B = this.bodyOf[k], hs = e.host.filter(h => this.alive[h]);
      if (e.brittle) { if (hs.length < e.host.length || hs.some(h => this.bodyOf[h] !== B)) { if (n++ > 60) { (this.kidQ ||= new Set()).add(k); continue; } const v = B.fixed ? [0, 0, 0] : this.pv(B, k); this.fracture(k, v); } }
      else if (!hs.length || !hs.some(h => this.bodyOf[h] === B)) this.release(k);
      else if (hs.length < e.host.length && this.rand() < 0.5) this.release(k);
    }
  }
  pv(B, i) { const v = B.rb.linvel(), w = B.rb.angvel(); return this.velAt(B, this.world_(i).p, v, w); }
  release(k) { // element dołączony odpada jako swobodna bryła (blacha z wariantem zgiętym)
    const B = this.bodyOf[k], W = this.world_(k), v = B.fixed ? [0, 0, 0] : this.pv(B, k), w = B.fixed ? { x: 0, y: 0, z: 0 } : B.rb.angvel(), h = [...this.dim.subarray(k * 3, k * 3 + 3)], m = this.mat[k], M = this.mass[k], t = this.typ[k]; const e = this.info[k];
    this.kill(k); if (this.budget() < 1) return; const r = this.rand; this.spawn(W.p, W.q, h, m, this.bent.get(t) !== undefined && r() < 0.75 ? this.bent.get(t) : t, [1, 1, 1], [v[0] + (r() - 0.5) * 0.8, v[1], v[2] + (r() - 0.5) * 0.8], [w.x + (r() - 0.5) * 0.6, w.y, w.z + (r() - 0.5) * 0.6], 0, M, m.i === 0 ? 0 : 1, e.sd);
  }
  // ---------- obciążenia węzłów ----------
  loads() {
    const sv = this.sv, f = sv.f, g = this.P.g, mm = this.P.mass, qx = (this.qa?.[0] || 0) * 1.6, qz = (this.qa?.[1] || 0) * 1.6, done = new Set();
    for (const i of sv.act) {
      const k = i * 6, c = i * 3; f[k + 3] = f[k + 4] = f[k + 5] = 0;
      if (!sv.isDyn[i]) { const m = (this.mass[i] + this.attM[i]) * mm; f[k] = m * qx + this.cl[c]; f[k + 1] = -m * g + this.cl[c + 1]; f[k + 2] = m * qz + this.cl[c + 2]; } else { const B = this.bodyOf[i]; done.add(B); }
    }
    for (const B of done) { // wyspy w ruchu: siły kontaktu zrównoważone bezwładnością (inertia relief)
      let F = [0, 0, 0], T = [0, 0, 0]; const c = B.com, rp = this.rp, cl = this.cl;
      for (const i of B.els) if (i < this.nE && this.info[i].s) { const x = cl[i * 3], y = cl[i * 3 + 1], z = cl[i * 3 + 2]; if (!x && !y && !z) continue; F[0] += x; F[1] += y; F[2] += z; const a = rp[i * 3] - c[0], b = rp[i * 3 + 1] - c[1], d = rp[i * 3 + 2] - c[2]; T[0] += b * z - d * y; T[1] += d * x - a * z; T[2] += a * y - b * x; }
      const I = B.Ii, al = I ? [I[0] * T[0] + I[1] * T[1] + I[2] * T[2], I[1] * T[0] + I[3] * T[1] + I[4] * T[2], I[2] * T[0] + I[4] * T[1] + I[5] * T[2]] : [0, 0, 0], M = B.m || 1;
      for (const i of B.els) if (i < this.nE && this.active[i]) { const k = i * 6, j = i * 3, m = this.mass[i] + this.attM[i], x = rp[j] - c[0], y = rp[j + 1] - c[1], z = rp[j + 2] - c[2]; f[k] = cl[j] - m * (F[0] / M + al[1] * z - al[2] * y); f[k + 1] = cl[j + 1] - m * (F[1] / M + al[2] * x - al[0] * z); f[k + 2] = cl[j + 2] - m * (F[2] / M + al[0] * y - al[1] * x); }
    }
    sv.loadDirty = true;
  }
  // ---------- krok symulacji ----------
  step() {
    const t0 = performance.now(), sv = this.sv, P = this.P, W = this.world; this.ev = this.ev || []; this.t += DT; this.stepN++;
    if (this.quake > 0) { this.quake -= DT; const t = this.t, e = Math.min(1, this.quake / 1.5, (this.qDur - this.quake) / 1.8 + .06) * this.qAmp * 9.81; this.qa = [e * (Math.sin(t * 9.1) * 0.6 + Math.sin(t * 15.7 + 1) * 0.4), e * (Math.sin(t * 7.7 + 2) * 0.6 + Math.sin(t * 13.3) * 0.4)]; this.loadChange = true; if (this.quake <= 0) this.qa = [0, 0]; W.gravity = { x: this.qa[0], y: -P.g, z: this.qa[1] }; if (this.stepN % 10 === 0) for (const b of this.bodies) if (!b.fixed) b.rb.wakeUp(); }
    for (const b of this.bodies) if (b.dirtyM) { b.dirtyM = false; if (b.els.length) this.massProps(b); }
    if (this.kidQ) this.doKids(); if (this.topo) this.resplit(); if (this.kidQ) this.doKids(); if (this.topo) this.resplit();
    if (this.wake) { this.wake = false; for (const b of this.bodies) if (!b.fixed && b.asleep) b.rb.wakeUp(); }
    // 1) naprężenia
    let nb = 0;
    if (sv.act.length) {
      if (this.hasLoad.size) { this.loadChange = true; }
      if (this.loadChange) { this.loads(); this.loadChange = false; } if (sv.str !== P.str) { sv.str = P.str; sv.loadDirty = true; }
      const ts = performance.now(), nIt = Math.max(14, Math.min(500, Math.round(Math.max(2.5, 8 - (this.msP || 0) * 0.35) / (this.perIt || 0.1)))); sv.solve(nIt, 1.5e-3); if (sv.iters > 4) this.perIt = (this.perIt || 0.1) * 0.8 + 0.2 * (performance.now() - ts) / sv.iters;
      if (sv.iters > 0) this.maxR = sv.evaluate(); const conv = sv.iters > 0 && (sv.rel < 0.004 || sv.since > 420), imp = this.hasLoad.size > 0;
      if (conv || imp) {
        let mx = 0; const over = []; for (const b of sv.actB) { const R = sv.ratio[b]; if (R > 1 && (conv || (imp && (sv.isDyn[sv.a[b]] ? sv.since > 30 : R > 1.5 && this.near(b))))) { over.push(b); if (R > mx) mx = R; } }
        if (over.length) { const lim = Math.max(1, mx * 0.7), cap = conv ? Math.max(6, sv.actB.length * 0.012) : 14; sv.since = 0; over.sort((x, y) => sv.ratio[y] - sv.ratio[x]); let n = 0; for (const b of over) { const R = sv.ratio[b]; if (sv.G[b * 32 + 27] > 0.5 && R < (sv.isDyn[sv.a[b]] ? 2.2 : 5)) { if (n < cap * 6 && (sv.flow(b) || (sv.isDyn[sv.a[b]] && sv.flow(b)))) { this.snap(b); nb++; } n++; if (R > 1.2 && this.rand() < 0.01) this.ev.push(['q', sv.p0[b * 3], sv.p0[b * 3 + 1], sv.p0[b * 3 + 2], R]); } else if (R >= lim && nb < cap) { if (sv.flow(b) || R > 2.2) { this.snap(b); nb++; } } } }
      }
      if (nb) { this.topo = true; this.resplit(); if (this.kidQ) this.doKids(); if (this.topo) this.resplit(); }
      if (this.stepN % 2 === 0) this.drift();
    }
    for (const i of this.hasLoad) { const c = i * 3; let s = 0; for (let k = 0; k < 3; k++) { this.cl[c + k] *= 0.72; s += Math.abs(this.cl[c + k]); } if (s < 500) { this.cl[c] = this.cl[c + 1] = this.cl[c + 2] = 0; this.hasLoad.delete(i); this.loadChange = true; } }
    const t1 = performance.now();
    // 2) dynamika brył
    let awake = 0, ke = 0; for (const b of this.bodies) { if (b.fixed) continue; b.asleep = b.rb.isSleeping(); const aw = !b.asleep; if (b.multi && aw !== (b.awake !== false)) { b.awake = aw; this.topo = true; } if (aw) { b.v0 = b.rb.linvel(); b.w0 = b.rb.angvel(); awake++; } }
    W.step(this.eq); const t2 = performance.now(); this.msP = t2 - t1; if (this.meteors.length) this.meteorHit(); W.integrationParameters.numSolverIterations = awake > 1400 ? 2 : awake > 700 ? 3 : 4; this.contacts();
    // 3) zapis transformacji
    const { cur, prev, mv } = this;
    for (const b of this.bodies) {
      if (b.fixed) continue; if (b.asleep && b.rb.isSleeping()) continue;
      const p = b.rb.translation(), q = b.rb.rotation(), v = b.rb.linvel(), wv = b.rb.angvel(), s2 = v.x * v.x + v.y * v.y + v.z * v.z; ke += 0.5 * b.m * s2 * P.mass;
      if (s2 < 0.5) { if (++b.sl === 25) { b.rb.setLinearDamping(2.5); b.rb.setAngularDamping(5); } } else { if (b.sl >= 25 && s2 > 3) { b.rb.setLinearDamping(0.02); b.rb.setAngularDamping(0.12); b.sl = 0; } else if (b.sl < 25) b.sl = 0; }
      if (p.y < -60 || p.x * p.x + p.z * p.z > 160000) { for (const i of [...b.els]) this.kill(i); continue; }
      if (this.water > -1e8 && p.y < this.water + 30) { const c = b.rb.worldCom(); if (c.y < this.water) { if (!b.wet) { b.wet = 1; this.ev.push(['w', c.x, this.water, c.z, b.m, Math.sqrt(s2)]); } b.rb.setLinvel({ x: v.x * 0.94, y: v.y * 0.95 + 0.06, z: v.z * 0.94 }, false); b.rb.setAngvel({ x: wv.x * 0.95, y: wv.y * 0.95, z: wv.z * 0.95 }, false); } }
      const qx = q.x, qy = q.y, qz = q.z, qw = q.w, def = b.multi;
      for (const i of b.els) this.put(i, p.x, p.y, p.z, qx, qy, qz, qw, def, 0.5 * this.mass[i] * s2);
    }
    if (sv.act.length && (sv.iters > 0 || this.wrote !== sv.iters)) { this.wrote = sv.iters; for (const i of this.fixed.els) if (this.info[i].s) this.put(i, 0, 0, 0, 0, 0, 0, 1, true, 0); this.kidsPos(); }
    for (let i = 0; i < this.nMax; i++) { if (mv[i] === 2) mv[i] = 1; else if (mv[i] === 1) { const k = i * 8; for (let j = 0; j < 8; j++) prev[k + j] = cur[k + j]; mv[i] = 0; } }
    const t3 = performance.now(), msg = { c: 'step', t: this.t, n: this.nMax, xf: this.pack(), ev: this.ev, s: { awake, bodies: this.bodies.size, ke, max: this.maxR || 0, broken: this.broken, fract: this.fract, it: sv.iters, rel: sv.rel, ms: t3 - t0, msS: t1 - t0, msP: t2 - t1, nodes: sv.act.length, bonds: sv.actB.length, quake: this.quake > 0 ? this.qAmp : 0 } };
    if (this.lab && this.stepN % 3 === 0) msg.lab = this.labData(); this.ev = []; this.post(msg);
  }
  near(b) { const s = this.sv, l = i => i >= 0 && this.hasLoad.has(i); return l(s.a[b]) || l(s.b[b]) || s.adj[s.a[b]].some(x => s.alive[x] && (l(s.a[x]) || l(s.b[x]))); }
  snap(b) {
    const sv = this.sv; if (!sv.alive[b]) return; sv.break(b); this.broken++; this.touched = true; const a = sv.a[b], B = this.bodyOf[a]; let p = [sv.p0[b * 3], sv.p0[b * 3 + 1], sv.p0[b * 3 + 2]]; if (B && !B.fixed) { const P = this.pose(B); p = qrot(P.q, p).map((v, k) => v + P.p[k]); }
    this.ev.push(['b', p[0], p[1], p[2], this.mat[a]?.i ?? 0, Math.min(5, sv.ratio[b]), sv.G[b * 32 + 20], a, sv.b[b]]);
    for (const i of [a, sv.b[b]]) if (i >= 0 && this.info[i].cable && this.alive[i]) { const D = this.bodyOf[i]; this.fracture(i, D.fixed ? [0, 0, 0] : this.pv(D, i)); return; }
    // skruszenie elementu betonowego przy silnym przeciążeniu
    const o = sv.b[b], w = o >= 0 && this.mass[o] < this.mass[a] ? o : a; if (this.alive[w] && this.mat[w].i === 0 && sv.ratio[b] > (sv.isDyn[a] ? 1.25 : 1.9) && this.rand() < 0.35 && this.budget() > 60 && this.bodyOf[w]) { const D = this.bodyOf[w]; this.fracture(w, D.fixed ? [0, 0, 0] : this.pv(D, w)); }
  }
  put(i, px, py, pz, qx, qy, qz, qw, def, E) {
    const { rp, rq, cur, prev } = this, r = i * 3, k = i * 8; let x = rp[r], y = rp[r + 1], z = rp[r + 2], a = rq[i * 4], b = rq[i * 4 + 1], c = rq[i * 4 + 2], d = rq[i * 4 + 3], st = 0;
    if (i < this.nE && this.info[i].s) { st = this.sv.stress[i]; if (def) { const u = this.sv.u, u0 = this.sv.u0, q = i * 6; x += u[q] - u0[q]; y += u[q + 1] - u0[q + 1]; z += u[q + 2] - u0[q + 2]; const h0 = (u[q + 3] - u0[q + 3]) / 2, h1 = (u[q + 4] - u0[q + 4]) / 2, h2 = (u[q + 5] - u0[q + 5]) / 2, n = 1 / Math.sqrt(1 + h0 * h0 + h1 * h1 + h2 * h2), A = a, B = b, C = c, D = d; a = n * (A + h0 * D + h1 * C - h2 * B); b = n * (B + h1 * D + h2 * A - h0 * C); c = n * (C + h2 * D + h0 * B - h1 * A); d = n * (D - h0 * A - h1 * B - h2 * C); } }
    const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
    for (let j = 0; j < 8; j++) prev[k + j] = cur[k + j];
    cur[k] = px + x + qw * tx + qy * tz - qz * ty; cur[k + 1] = py + y + qw * ty + qz * tx - qx * tz; cur[k + 2] = pz + z + qw * tz + qx * ty - qy * tx; cur[k + 3] = Math.min(4, st) + (E > 1 ? 10 * Math.min(99, Math.round(Math.log10(E) * 10)) : 0);
    let A = qw * a + qx * d + qy * c - qz * b, B = qw * b - qx * c + qy * d + qz * a, C = qw * c + qx * b - qy * a + qz * d, D = qw * d - qx * a - qy * b - qz * c; if (A * prev[k + 4] + B * prev[k + 5] + C * prev[k + 6] + D * prev[k + 7] < 0) { A = -A; B = -B; C = -C; D = -D; }
    cur[k + 4] = A; cur[k + 5] = B; cur[k + 6] = C; cur[k + 7] = D; this.mv[i] = 2;
  }
  kidsPos() { // elementy dołączone podążają za średnim ugięciem gospodarzy
    const sv = this.sv; for (const i of this.fixed.els) { const e = this.info[i]; if (e.s || !e.host.length) continue; let dx = 0, dy = 0, dz = 0, n = 0, st = 0; for (const h of e.host) if (this.alive[h]) { const q = h * 6; dx += sv.u[q] - sv.u0[q]; dy += sv.u[q + 1] - sv.u0[q + 1]; dz += sv.u[q + 2] - sv.u0[q + 2]; st = Math.max(st, sv.stress[h]); n++; } if (!n) continue; const k = i * 8, r = i * 3; for (let j = 0; j < 8; j++) this.prev[k + j] = this.cur[k + j]; this.cur[k] = this.rp[r] + dx / n; this.cur[k + 1] = this.rp[r + 1] + dy / n; this.cur[k + 2] = this.rp[r + 2] + dz / n; this.cur[k + 3] = Math.min(4, st * 0.8); this.mv[i] = 2; }
  }
  drift() { // szkło pęka, gdy kondygnacje przemieszczą się względem siebie
    const sv = this.sv; let n = 0; for (const i of this.fixed.els) { const e = this.info[i]; if (!e.brittle || e.host.length < 2) continue; const a = e.host[0] * 6, b = e.host[1] * 6; let d = 0; for (let k = 0; k < 3; k++) d = Math.max(d, Math.abs(sv.u[a + k] - sv.u0[a + k] - sv.u[b + k] + sv.u0[b + k])); if (d > this.glassLim[i]) { (this.shat ||= []).push(i); if (++n > 24) break; } } if (this.shat) { for (const i of this.shat) this.fracture(i, [0, 0, 0]); this.shat = null; }
  }
  contacts() {
    const { cf, cfMax, h2e, nE } = this, hit = new Map(), imps = [];
    this.eq.drainContactForceEvents(e => {
      const a = h2e.get(e.collider1()), b = h2e.get(e.collider2()); if (a === undefined || b === undefined) return; const F = e.totalForceMagnitude(), v = e.totalForce();
      if (a >= 0) { cfMax[a] = Math.max(cfMax[a], F); let o = hit.get(a); if (!o) hit.set(a, o = [0, 0, 0, -1, 0]); o[0] -= v.x; o[1] -= v.y; o[2] -= v.z; if (F > o[4]) { o[4] = F; o[3] = b; } }
      if (b >= 0) { cfMax[b] = Math.max(cfMax[b], F); let o = hit.get(b); if (!o) hit.set(b, o = [0, 0, 0, -1, 0]); o[0] += v.x; o[1] += v.y; o[2] += v.z; if (F > o[4]) { o[4] = F; o[3] = a; } }
      const L = a >= 0 && (b < 0 || this.mass[a] < this.mass[b]) ? a : b; if (L < 0) return; const J = F * DT, m = this.mass[L] * this.P.mass; if (J > m * 1.2 && J > 60) imps.push([J, L, a === L ? b : a]);
    });
    // impuls → dźwięk, pył
    if (imps.length) { imps.sort((x, y) => y[0] - x[0]); for (let k = 0; k < Math.min(26, imps.length); k++) { const [J, i, o] = imps[k], c = i * 8, s = Math.min(this.dim[i * 3 + 1], 2); this.ev.push(['i', this.cur[c], this.cur[c + 1], this.cur[c + 2], J, this.mat[i].i, o >= 0 && this.mat[o] ? this.mat[o].i : 9, s]); } }
    const fr = [], slow = new Set();
    for (const [i, o] of hit) {
      if (!this.alive[i]) continue; if (this.mat[i].i === 4 && i < nE && this.info[i].tag === 'auto') { const w = this.mass[i] * 9.81; if (o[4] > w * 5) { const Q = this.bodyOf[i].rb.rotation(), l = Math.hypot(o[0], o[1], o[2]) || 1, d = qrot([-Q.x, -Q.y, -Q.z, Q.w], [-o[0] / l, -o[1] / l, -o[2] / l]), a = Math.min(.6, Math.sqrt((o[4] / w - 5) / 160)); if (a > .03 && a > (this.dent.get(i) || 0) * 1.12) { this.dent.set(i, a); this.ev.push(['d', i, +d[0].toFixed(3), +d[1].toFixed(3), +d[2].toFixed(3), +a.toFixed(3)]); } } } const wk = o[3] >= 0 && o[3] === this.wb, T = this.tough[i] * this.P.str * (0.8 + 0.4 * this.rand()) * (wk ? .07 : 1), F = o[4];
      if (F > T) { fr.push([F / T, i, o[3]]); }
      if (i < nE && this.info[i].s && this.bodyOf[i]?.multi) { // obciążenie kontaktowe do solvera (w układzie lokalnym wyspy)
        const B = this.bodyOf[i]; let v = [o[0], o[1], o[2]]; const l = Math.hypot(...v), lim = T * 0.8; if (l > lim) v = v.map(x => x * lim / l); if (!B.fixed) { const q = B.rb.rotation(); v = qrot([-q.x, -q.y, -q.z, q.w], v); }
        const c = i * 3; for (let k = 0; k < 3; k++) this.cl[c + k] += (v[k] - this.cl[c + k]) * (Math.abs(v[k]) > Math.abs(this.cl[c + k]) ? 0.6 : 0.2); this.hasLoad.add(i);
        if (F > T * 0.25) for (const b of this.sv.adj[i]) this.sv.dmg[b] = Math.max(0.35, this.sv.dmg[b] - 0.12 * Math.min(1.5, F / T) * this.rand());
      }
    }
    if (this.wb >= 0 && this.alive[this.wb]) this.wreckPush(fr);
    if (fr.length) {
      this.touched = true; fr.sort((a, b) => b[0] - a[0]); let n = 0;
      for (const [k, i, o] of fr) {
        if (n++ > 34) break; if (!this.alive[i]) continue; const B = this.bodyOf[i]; let v = [0, 0, 0], w = [0, 0, 0]; if (this.gen[i] >= 2 || (this.budget() < 12 && !B.multi)) continue;
        if (!B.fixed) { slow.add(B); const c = B.v0 || B.rb.linvel(), a = B.w0 || B.rb.angvel(), l = B.rb.linvel(); const m = { x: l.x * 0.35 + c.x * 0.65, y: l.y * 0.35 + c.y * 0.65, z: l.z * 0.35 + c.z * 0.65 }; v = this.velAt(B, this.world_(i).p, m, a); w = [a.x, a.y, a.z]; }
        else if (o >= 0 && this.alive[o] && this.bodyOf[o] && !this.bodyOf[o].fixed) { const O = this.bodyOf[o], c = O.v0 || O.rb.linvel(); v = [c.x * 0.4, c.y * 0.4, c.z * 0.4]; slow.add(O); }
        this.fracture(i, v, w, Math.min(2, 0.6 + k * 0.3));
      }
      // część pędu zostaje zachowana: skruszony element nie zatrzymuje całej wyspy
      for (const B of slow) if (this.bodies.has(B) && B.v0 && B.multi) { const l = B.rb.linvel(), a = B.rb.angvel(), k = 0.72; B.rb.setLinvel({ x: l.x + (B.v0.x - l.x) * k, y: l.y + (B.v0.y - l.y) * k, z: l.z + (B.v0.z - l.z) * k }, true); B.rb.setAngvel({ x: a.x + (B.w0.x - a.x) * k, y: a.y + (B.w0.y - a.y) * k, z: a.z + (B.w0.z - a.z) * k }, true); }
    }
  }
  // ---------- polecenia ----------
  writeStress() { for (let i = 0; i < this.nE; i++) { const e = this.info[i]; let s = e.s ? this.sv.stress[i] : 0; if (!e.s) for (const h of e.host) s = Math.max(s, this.sv.stress[h] * 0.8); this.cur[i * 8 + 3] = this.prev[i * 8 + 3] = Math.min(4, s); } }
  remove(ids, silent) { this.touched = true; for (const i of ids) { if (!this.alive[i]) continue; if (!silent) { const W = this.world_(i); this.ev.push(['r', ...W.p, ...this.dim.subarray(i * 3, i * 3 + 3), this.mat[i].i, ...W.q]); } this.kill(i); } }
  crush(ids) { this.touched = true; for (const i of ids) if (this.alive[i]) { const B = this.bodyOf[i]; this.fracture(i, B.fixed ? [0, 0, 0] : this.pv(B, i), null, 2.2); } }
  demo(k) { const d = this.st.demo[k]; if (!d) return; const ids = []; let c = [0, 0, 0]; this.info.forEach((e, i) => { if (this.alive[i] && d.cut(e)) { ids.push(i); const p = this.world_(i).p; c = c.map((v, j) => v + p[j]); } }); this.crush(ids); this.post({ c: 'demo', k, n: ids.length, at: c.map(v => v / (ids.length || 1)) }); }
  blast(p, pw) {
    this.touched = true; const R = 6 + 16 * pw, r2 = R * R; this.ev.push(['x', ...p, pw]); const br = []; for (let i = 0; i < this.nMax; i++) { if (!this.alive[i]) continue; const k = i * 8, d = [this.cur[k] - p[0], this.cur[k + 1] - p[1], this.cur[k + 2] - p[2]], l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; if (l2 > r2 * 4) continue; const l = Math.max(0.6, Math.sqrt(l2) - Math.max(this.dim[i * 3], this.dim[i * 3 + 2]) * 0.5), fall = Math.max(0, 1 - l / R); const B = this.bodyOf[i], n = d.map(v => v / Math.sqrt(l2 + 0.01));
      if (this.mat[i].i === 2 && l < R * 1.7 && this.rand() < 1.25 - l / R / 1.7) { br.push([i, n, 5 * fall]); continue; } if (fall <= 0) continue; const h = [...this.dim.subarray(i * 3, i * 3 + 3)].sort((a, b) => b - a), F = 3.2e6 * pw * 4 * h[0] * h[1] * fall ** 2 / Math.max(0.35, l / 6);
      if (F > this.tough[i] * this.P.str * 1.1 && this.gen[i] < 1) br.push([i, n, 16 * fall * pw]); else if (!B.fixed) { const J = Math.min(F * 0.02, this.mass[i] * 26 * fall * pw); B.rb.applyImpulseAtPoint({ x: n[0] * J, y: n[1] * J + J * 0.25, z: n[2] * J }, { x: this.cur[k], y: this.cur[k + 1], z: this.cur[k + 2] }, true); } else if (i < this.nE && this.info[i].s) { const c = i * 3; for (let j = 0; j < 3; j++) this.cl[c + j] += n[j] * Math.min(F, this.tough[i]) * 0.6; this.hasLoad.add(i); } }
    br.sort((a, b) => b[2] - a[2]); for (const [i, n, v] of br.slice(0, 160)) if (this.alive[i]) this.fracture(i, n.map((x, j) => x * v + (j === 1 ? v * 0.3 : 0)), null, 3);
  }
  ball(p, v, r = 1.6) { const m = MAT.steel, M = 4.19 * r ** 3 * 7850 * 0.8; const i = this.spawn(p, [0, 0, 0, 1], [r, r, r], m, 2000, [r, r, r], v, [0, 0, 0], 'ball', M, 2); if (i >= 0) { this.tough[i] = 1e15; this.bodyOf[i].rb.enableCcd(true); } this.touched = true; }
  // kula wyburzeniowa: ciężar na linie (złącze linowe Rapiera) zawieszony na wysięgniku obok konstrukcji
  wreck(p, n, r, L, v0) {
    if (this.wb >= 0 && this.alive[this.wb]) this.kill(this.wb); this.touched = true; const a = [p[0] + n[0] * (r + .8), p[1] + L, p[2] + n[2] * (r + .8)], th = 1.06, s = Math.sin(th), c = Math.cos(th);
    const q = [a[0] + n[0] * L * s, a[1] - L * c, a[2] + n[2] * L * s], v = [-n[0] * c * v0, -s * v0, -n[2] * c * v0], M = 4.19 * r ** 3 * 7850 * 0.8, i = this.spawn(q, [0, 0, 0, 1], [r, r, r], MAT.steel, 2000, [r, r, r], v, [0, 0, 0], 'ball', M, 2); if (i < 0) return;
    this.tough[i] = 1e15; this.wb = i; const R = this.R, b = this.bodyOf[i].rb; b.enableCcd(true); b.setCanSleep?.(false); if (!this.anchor || this.anchorW !== this.world) { this.anchorW = this.world; this.anchor = this.world.createRigidBody(R.RigidBodyDesc.fixed()); } this.anchor.setTranslation({ x: a[0], y: a[1], z: a[2] }, true); this.world.createImpulseJoint(R.JointData.rope(L, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }), this.anchor, b, true); this.ev.push(['W', i, ...a, n[0], n[2], r]);
  }
  // ciężar przebija kolejne elementy: każde pęknięcie zabiera mu część pędu, a sąsiednie połączenia są nadwątlone
  wreckPush(fr) {
    const B = this.bodyOf[this.wb], o = B?.v0; if (!o) return; const n = fr.filter(f => f[2] === this.wb).length; if (!n) return; const k = Math.pow(.90, Math.min(4, n)), p = B.rb.translation(), sp = Math.hypot(o.x, o.y, o.z); B.rb.setLinvel({ x: o.x * k, y: o.y * k, z: o.z * k }, true); if (sp < 6) return;
    const R2 = 5.5 ** 2; for (let i = 0; i < this.nE; i++) { if (!this.active[i]) continue; const j = i * 8, d = (this.cur[j] - p.x) ** 2 + (this.cur[j + 1] - p.y) ** 2 + (this.cur[j + 2] - p.z) ** 2; if (d < R2) { for (const b of this.sv.adj[i]) this.sv.dmg[b] = Math.max(.3, this.sv.dmg[b] - .10); const c = i * 3; this.cl[c] += o.x * 2.2e4; this.cl[c + 2] += o.z * 2.2e4; this.hasLoad.add(i); } }
    this.ev.push(['H', p.x, p.y, p.z, sp]);
  }
  // meteoryt: skała z nieba, przy pierwszym zderzeniu oddaje energię jako falę uderzeniową
  meteor(p, az, pw) {
    const r = 1.4 + pw * 1.0, D = 250, V = 118, T = D / V, el = 1.02, d = [Math.cos(az) * Math.cos(el), -Math.sin(el), Math.sin(az) * Math.cos(el)], v = d.map(x => x * V), g = this.P.g; const q = [p[0] - v[0] * T, p[1] - v[1] * T + .5 * g * T * T, p[2] - v[2] * T]; const i = this.spawn(q, [0, 0, 0, 1], [r, r, r], MAT.rc, 2001, [r, r, r], v, [2, 3, 1], 'ball', 4.19 * r ** 3 * 3300, 2); if (i < 0) return; this.tough[i] = 1e15; this.touched = true; const b = this.bodyOf[i].rb; b.enableCcd(true); b.setLinearDamping(0); this.meteors.push({ i, pw, r, t: this.t, y0: p[1] }); this.ev.push(['A', i, ...q, ...v, r, T]);
  }
  meteorHit() {
    this.meteors = this.meteors.filter(m => { const B = this.bodyOf[m.i]; if (!B || !this.alive[m.i]) return false; const v = B.rb.linvel(), o = B.v0 || v, dv = Math.hypot(v.x - o.x, v.y - o.y + this.P.g * DT, v.z - o.z), p = B.rb.translation(), wet = this.water > -1e8 && p.y < this.water + m.r; if (dv < 9 && this.t - m.t < 6 && !wet) { this.ev.push(['m', m.i, p.x, p.y, p.z, v.x, v.y, v.z, m.r]); return true; }
      B.rb.setLinvel({ x: o.x * .22, y: o.y * .22, z: o.z * .22 }, true); this.blast([p.x, p.y, p.z], .75 + m.pw * .75); this.ev.push(['M', p.x, p.y, p.z, m.pw, m.r, wet ? 1 : 0]); return false; });
  }
  params(p) {
    const o = { ...this.P }; Object.assign(this.P, p); const P = this.P; if (!this.world) return;
    if (P.g !== o.g) { this.world.gravity = { x: 0, y: -P.g, z: 0 }; this.loadChange = true; for (const b of this.bodies) if (!b.fixed) b.rb.wakeUp(); }
    if (P.mass !== o.mass) { this.loadChange = true; for (let i = 0; i < this.nMax; i++) if (this.col[i]) this.col[i].setMass(this.mass[i] * P.mass); }
    if (P.fric !== o.fric) for (let i = 0; i < this.nMax; i++) if (this.col[i]) this.col[i].setFriction(this.mat[i].fric * P.fric);
    if (P.str !== o.str) this.sv.since = 0;
  }
  labData() {
    const sv = this.sv, L = sv.actB, out = new Float32Array(L.length * 13), pc = new Map(); let n = 0;
    const tr = (B, p) => { if (B.fixed) return p; let P = pc.get(B); if (!P) pc.set(B, P = this.pose(B)); const w = qrot(P.q, p); return [w[0] + P.p[0], w[1] + P.p[1], w[2] + P.p[2]]; };
    for (const b of L) { const a = sv.a[b], o = sv.b[b], B = this.bodyOf[a]; if (!B) continue; const g = b * 32, q = b * 6, G = sv.G, c = [sv.p0[b * 3], sv.p0[b * 3 + 1], sv.p0[b * 3 + 2]], p = tr(B, c); let F = [0, 1, 2].map(k => G[g + 6 + k] * sv.res[q] + G[g + 9 + k] * sv.res[q + 1] + G[g + 12 + k] * sv.res[q + 2]); if (!B.fixed) F = qrot(pc.get(B).q, F); const k = n++ * 13, ca = a * 8; out.set(p, k); out.set(F, k + 3); out[k + 6] = sv.ratio[b]; out[k + 7] = this.cur[ca]; out[k + 8] = this.cur[ca + 1]; out[k + 9] = this.cur[ca + 2]; if (o >= 0) { const cb = o * 8; out[k + 10] = this.cur[cb]; out[k + 11] = this.cur[cb + 1]; out[k + 12] = this.cur[cb + 2]; } else { out[k + 10] = p[0]; out[k + 11] = p[1]; out[k + 12] = p[2]; } }
    const com = []; let M = 0, C = [0, 0, 0]; for (const i of this.fixed.els) { const m = this.mass[i], k = i * 8; M += m; C[0] += m * this.cur[k]; C[1] += m * this.cur[k + 1]; C[2] += m * this.cur[k + 2]; } if (M) com.push([...C.map(v => v / M), M]); for (const b of [...this.bodies].filter(b => !b.fixed && b.multi).sort((a, b) => b.m - a.m).slice(0, 7)) { const c = b.rb.worldCom(); com.push([c.x, c.y, c.z, b.m]); }
    return { b: out.subarray(0, n * 13).slice(), com };
  }
  pack() { // przeplot prev/cur → tekstura transformacji (4 texele na element)
    const n = this.nMax; let a = this.pool.pop(); if (!a || a.length < n * 16) a = new Float32Array((n + 1200) * 16); const { cur, prev } = this; for (let i = 0, k = 0, o = 0; i < n; i++, k += 8, o += 16) { for (let j = 0; j < 8; j++) { a[o + j] = prev[k + j]; a[o + 8 + j] = cur[k + j]; } } return a;
  }
  cmd(m) {
    switch (m.c) {
      case 'load': this.load(m.id, m.seed); break; case 'step': this.step(); break; case 'remove': this.remove(m.ids); break; case 'crush': this.crush(m.ids); break; case 'demo': this.demo(m.k); break;
      case 'blast': this.blast(m.p, m.pw); break; case 'ball': this.ball(m.p, m.v, m.r); break; case 'quake': this.quake = this.qDur = m.d; this.qAmp = m.a; break; case 'wreck': this.wreck(m.p, m.n, m.r, m.L, m.v || 0); break; case 'meteor': this.meteor(m.p, m.az, m.pw); break; case 'params': this.params(m.p); break; case 'lab': this.lab = m.on; break;
    }
    if (m.buf) this.pool.push(m.buf); if (this.pool.length > 4) this.pool.length = 4;
  }
}

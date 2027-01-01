// Własny solver integralności strukturalnej: metoda przemieszczeń (sztywności) w 3D.
// Każdy element nośny = węzeł o 6 stopniach swobody; każde połączenie = sprężysto-plastyczny łącznik
// (osiowo / ścinanie / zginanie / skręcanie). Układ K·u = f rozwiązywany bezmacierzowo metodą
// gradientów sprzężonych z prekondycjonerem blokowym Jacobiego i ciepłym startem między krokami.
import { MAT, qFromY, qrot } from './structures.js';
const S = 32; // liczb na połączenie
// 0-2 rA, 3-5 rB, 6-8 n, 9-11 t1, 12-14 t2, 15 kn,16 ks,17 kt,18 k1,19 k2, 20 A,21 W1,22 W2,23 Wt,24 ft,25 fc,26 fs,27 duct
export class Solver {
  constructor(els, bonds, rand) {
    this.els = els; const N = this.N = els.length, M = this.M = bonds.length;
    this.a = new Int32Array(M); this.b = new Int32Array(M); this.G = new Float64Array(M * S); this.p0 = new Float64Array(M * 3);
    this.alive = new Uint8Array(M).fill(1); this.pl = new Float64Array(M * 6); this.acc = new Float64Array(M); this.ratio = new Float32Array(M); this.dmg = new Float32Array(M).fill(1);
    this.cable = new Uint8Array(M); this.res = new Float64Array(M * 6);
    this.u = new Float64Array(N * 6); this.u0 = new Float64Array(N * 6); this.f = new Float64Array(N * 6);
    this.r = new Float64Array(N * 6); this.z = new Float64Array(N * 6); this.d = new Float64Array(N * 6); this.Ad = new Float64Array(N * 6);
    this.Pi = new Float64Array(N * 36); this.reg = new Float64Array(N * 6); this.isDyn = new Uint8Array(N);
    this.adj = Array.from({ length: N }, () => []); this.stress = new Float32Array(N);
    this.act = []; this.actB = []; this.topo = true; this.loadDirty = true; this.rz = 0; this.f2 = 1; this.rel = 1; this.since = 0; this.pdirty = new Set(); this.iters = 0; this.str = 1;
    bonds.forEach((o, i) => {
      const A = els[o.a], B = o.b >= 0 ? els[o.b] : null, g = i * S, G = this.G, n = o.n;
      this.a[i] = o.a; this.b[i] = o.b; this.adj[o.a].push(i); if (B) this.adj[o.b].push(i); this.cable[i] = o.cable ? 1 : 0;
      let t1, t2; const ax = n.findIndex(v => Math.abs(v) > 0.999);
      if (ax >= 0) { const [p, q] = [[1, 2], [0, 2], [0, 1]][ax]; t1 = [0, 0, 0]; t2 = [0, 0, 0]; t1[p] = 1; t2[q] = 1; } else { const q = qFromY(n); t1 = qrot(q, [1, 0, 0]); t2 = qrot(q, [0, 0, 1]); }
      let L = 0; const dist = (e) => Math.max(0.12, Math.abs((o.p[0] - e.p[0]) * n[0] + (o.p[1] - e.p[1]) * n[1] + (o.p[2] - e.p[2]) * n[2]));
      const ma = MAT[A.m], mb = B ? MAT[B.m] : ma, m = ma.ft <= mb.ft ? ma : mb;
      L = dist(A) + (B ? dist(B) : 0.3);
      const af = o.af ?? 1, w1 = o.w1, w2 = o.w2, ar = w1 * w2 * af, If = Math.min(1, af * 2.2), kr = o.kr ?? 1, ks = o.ks ?? 0.35;
      for (let k = 0; k < 3; k++) { this.p0[i * 3 + k] = o.p[k]; G[g + k] = o.p[k] - A.p[k]; G[g + 3 + k] = B ? o.p[k] - B.p[k] : 0; G[g + 6 + k] = n[k]; G[g + 9 + k] = t1[k]; G[g + 12 + k] = t2[k]; }
      // sztywność osiowa zmiękczona ×0.35 dla uwarunkowania (i widocznych ugięć)
      const kn = 0.35 * m.E * ar / L; G[g + 15] = kn; G[g + 16] = kn * ks;
      const I1 = w1 * w2 ** 3 / 12 * If, I2 = w2 * w1 ** 3 / 12 * If; G[g + 18] = 0.6 * m.E * I1 / L * kr; G[g + 19] = 0.6 * m.E * I2 / L * kr; G[g + 17] = 0.25 * m.E * (I1 + I2) / L * kr;
      G[g + 20] = ar; G[g + 21] = w1 * w2 * w2 / 6 * If; G[g + 22] = w2 * w1 * w1 / 6 * If; G[g + 23] = Math.min(w1, w2) * w1 * w2 / 4 * If;
      const rs = 0.88 + 0.24 * rand(); G[g + 24] = m.ft * rs; G[g + 25] = m.fc * rs; G[g + 26] = m.fs * rs; G[g + 27] = Math.min(ma.duct, mb.duct) * (0.7 + 0.6 * rand());
      this.pdirty.add(o.a); if (B) this.pdirty.add(o.b);
    });
  }
  rebuild(active) { // lista aktywnych węzłów i połączeń po zmianie topologii
    this.act = []; const seen = new Uint8Array(this.M); this.actB = [];
    for (let i = 0; i < this.N; i++) if (active[i]) { let has = false; for (const b of this.adj[i]) if (this.alive[b]) { has = true; if (!seen[b]) { seen[b] = 1; this.actB.push(b); } } if (has) this.act.push(i); }
    for (const i of this.pdirty) this.precond(i); this.pdirty.clear(); this.topo = true; this.since = 0;
  }
  precond(i) {
    const K = new Float64Array(36), G = this.G;
    for (const b of this.adj[i]) if (this.alive[b]) {
      const g = b * S, o = this.a[b] === i ? 0 : 3, rx = G[g + o], ry = G[g + o + 1], rz = G[g + o + 2];
      for (let c = 0; c < 3; c++) {
        const x = G[g + 6 + c * 3], y = G[g + 7 + c * 3], z = G[g + 8 + c * 3], k = c ? G[g + 16] : G[g + 15], kr = G[g + 17 + c];
        const v = [x, y, z, ry * z - rz * y, rz * x - rx * z, rx * y - ry * x];
        for (let p = 0; p < 6; p++) for (let q = 0; q < 6; q++) K[p * 6 + q] += k * v[p] * v[q];
        const w = [x, y, z]; for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) K[(p + 3) * 6 + q + 3] += kr * w[p] * w[q];
      }
    }
    const eps = this.isDyn[i] ? 2e-3 : 1e-7; for (let p = 0; p < 6; p++) { const e = K[p * 7] * eps + 1; K[p * 7] += e; this.reg[i * 6 + p] = e; }
    // odwrócenie 6x6 (Gauss-Jordan, macierz SPD)
    const I = new Float64Array(36); for (let p = 0; p < 6; p++) I[p * 7] = 1;
    for (let c = 0; c < 6; c++) { const d = 1 / K[c * 7]; for (let q = 0; q < 6; q++) { K[c * 6 + q] *= d; I[c * 6 + q] *= d; } for (let r = 0; r < 6; r++) if (r !== c) { const m = K[r * 6 + c]; if (m) for (let q = 0; q < 6; q++) { K[r * 6 + q] -= m * K[c * 6 + q]; I[r * 6 + q] -= m * I[c * 6 + q]; } } }
    this.Pi.set(I, i * 36);
  }
  // out -= / += siły wewnętrzne; store → zapis sił w układzie lokalnym (N, V1, V2, T, M1, M2)
  apply(u, out, plastic, store) {
    const { G, a, b, pl, res } = this, L = this.actB;
    for (let k = 0; k < L.length; k++) {
      const i = L[k], g = i * S, A = a[i] * 6, Bn = b[i], B = Bn * 6;
      const ax = G[g], ay = G[g + 1], az = G[g + 2];
      const t0 = u[A + 3], t1 = u[A + 4], t2 = u[A + 5];
      let dx = -(u[A] + t1 * az - t2 * ay), dy = -(u[A + 1] + t2 * ax - t0 * az), dz = -(u[A + 2] + t0 * ay - t1 * ax), px = -t0, py = -t1, pz = -t2, bx = 0, by = 0, bz = 0;
      if (Bn >= 0) { bx = G[g + 3]; by = G[g + 4]; bz = G[g + 5]; const s0 = u[B + 3], s1 = u[B + 4], s2 = u[B + 5]; dx += u[B] + s1 * bz - s2 * by; dy += u[B + 1] + s2 * bx - s0 * bz; dz += u[B + 2] + s0 * by - s1 * bx; px += s0; py += s1; pz += s2; }
      const nx = G[g + 6], ny = G[g + 7], nz = G[g + 8], ux = G[g + 9], uy = G[g + 10], uz = G[g + 11], vx = G[g + 12], vy = G[g + 13], vz = G[g + 14];
      let e0 = dx * nx + dy * ny + dz * nz, e1 = dx * ux + dy * uy + dz * uz, e2 = dx * vx + dy * vy + dz * vz, e3 = px * nx + py * ny + pz * nz, e4 = px * ux + py * uy + pz * uz, e5 = px * vx + py * vy + pz * vz;
      if (plastic) { const q = i * 6; e0 -= pl[q]; e1 -= pl[q + 1]; e2 -= pl[q + 2]; e3 -= pl[q + 3]; e4 -= pl[q + 4]; e5 -= pl[q + 5]; }
      e0 *= G[g + 15]; e1 *= G[g + 16]; e2 *= G[g + 16]; e3 *= G[g + 17]; e4 *= G[g + 18]; e5 *= G[g + 19];
      if (store) { const q = i * 6; res[q] = e0; res[q + 1] = e1; res[q + 2] = e2; res[q + 3] = e3; res[q + 4] = e4; res[q + 5] = e5; }
      if (!out) continue;
      const Fx = nx * e0 + ux * e1 + vx * e2, Fy = ny * e0 + uy * e1 + vy * e2, Fz = nz * e0 + uz * e1 + vz * e2, Mx = nx * e3 + ux * e4 + vx * e5, My = ny * e3 + uy * e4 + vy * e5, Mz = nz * e3 + uz * e4 + vz * e5;
      out[A] -= Fx; out[A + 1] -= Fy; out[A + 2] -= Fz; out[A + 3] -= Mx + ay * Fz - az * Fy; out[A + 4] -= My + az * Fx - ax * Fz; out[A + 5] -= Mz + ax * Fy - ay * Fx;
      if (Bn >= 0) { out[B] += Fx; out[B + 1] += Fy; out[B + 2] += Fz; out[B + 3] += Mx + by * Fz - bz * Fy; out[B + 4] += My + bz * Fx - bx * Fz; out[B + 5] += Mz + bx * Fy - by * Fx; }
    }
  }
  solve(maxIt, tol = 1e-3) {
    const { act, u, f, r, z, d, Ad, Pi, reg } = this, n = act.length; if (!n) { this.rel = 0; this.iters = 0; return; }
    const pre = () => { let s = 0; for (let k = 0; k < n; k++) { const i = act[k] * 6, P = act[k] * 36; for (let p = 0; p < 6; p++) { const q = P + p * 6; const v = Pi[q] * r[i] + Pi[q + 1] * r[i + 1] + Pi[q + 2] * r[i + 2] + Pi[q + 3] * r[i + 3] + Pi[q + 4] * r[i + 4] + Pi[q + 5] * r[i + 5]; z[i + p] = v; s += v * r[i + p]; } } return s; };
    if (this.topo || this.loadDirty) {
      // apply() sumuje -(siła wewn.)·u: r = f - (-K u)·(-1) → r = f - K u
      for (let k = 0; k < n; k++) { const i = act[k] * 6; for (let p = 0; p < 6; p++) r[i + p] = 0; }
      this.apply(u, r, true, false); // r = +K(u-up)
      let f2 = 0; for (let k = 0; k < n; k++) { const i = act[k] * 6; for (let p = 0; p < 6; p++) { r[i + p] = f[i + p] - r[i + p] - reg[i + p] * u[i + p]; if (p < 3) f2 += f[i + p] * f[i + p]; } }
      this.f2 = Math.max(f2, 1); this.rz = pre(); for (let k = 0; k < n; k++) { const i = act[k] * 6; for (let p = 0; p < 6; p++) d[i + p] = z[i + p]; }
      this.topo = this.loadDirty = false;
    } else if (this.rel < tol) { this.iters = 0; return; }
    let it = 0;
    for (; it < maxIt; it++) {
      for (let k = 0; k < n; k++) { const i = act[k] * 6; Ad[i] = Ad[i + 1] = Ad[i + 2] = Ad[i + 3] = Ad[i + 4] = Ad[i + 5] = 0; }
      this.apply(d, Ad, false, false);
      let dAd = 0; for (let k = 0; k < n; k++) { const i = act[k] * 6; for (let p = i; p < i + 6; p++) { Ad[p] += reg[p] * d[p]; dAd += d[p] * Ad[p]; } }
      if (!(dAd > 0)) break;
      const al = this.rz / dAd; let r2 = 0;
      for (let k = 0; k < n; k++) { const i = act[k] * 6; for (let p = i; p < i + 6; p++) { u[p] += al * d[p]; r[p] -= al * Ad[p]; } r2 += r[i] * r[i] + r[i + 1] * r[i + 1] + r[i + 2] * r[i + 2]; }
      this.rel = Math.sqrt(r2 / this.f2); const rz = pre(), be = rz / this.rz; this.rz = rz;
      if (this.rel < tol) { it++; break; }
      for (let k = 0; k < n; k++) { const i = act[k] * 6; for (let p = i; p < i + 6; p++) d[p] = z[p] + be * d[p]; }
    }
    this.iters = it; this.since += it;
  }
  // wytężenie połączeń = maks. z (rozciąganie+zginanie, ściskanie+zginanie, ścinanie+skręcanie)
  evaluate() {
    this.apply(this.u, null, true, true); const { G, res, ratio, stress, actB } = this; let mx = 0;
    for (const i of this.act) stress[i] = 0;
    for (const i of actB) {
      const g = i * S, q = i * 6, s = this.str * this.dmg[i], sn = res[q] / G[g + 20], sb = this.cable[i] ? 0 : Math.abs(res[q + 4]) / G[g + 21] + Math.abs(res[q + 5]) / G[g + 22];
      const tau = this.cable[i] ? 0 : Math.hypot(res[q + 1], res[q + 2]) / G[g + 20] + Math.abs(res[q + 3]) / G[g + 23];
      const R = Math.max((sn + sb) / (G[g + 24] * s), (-sn + sb) / (G[g + 25] * s), tau / (G[g + 26] * s)); ratio[i] = R;
      if (R > stress[this.a[i]]) stress[this.a[i]] = R; if (this.b[i] >= 0 && R > stress[this.b[i]]) stress[this.b[i]] = R;
      if (!this.isDyn[this.a[i]] && R > mx) mx = R;
    }
    return mx;
  }
  design(sf) { // „wymiarowanie”: przekroje najbardziej wytężone dostają wymagany zapas nośności
    const mx = this.evaluate() * sf; if (mx < 1) for (const i of this.actB) for (let j = 24; j < 27; j++) this.G[i * S + j] *= mx;
    if (mx > 1) for (const i of this.actB) { const k = this.ratio[i] * sf; if (k > 1) for (let j = 24; j < 27; j++) this.G[i * S + j] *= k; }
  }
  break(i) { if (!this.alive[i]) return; this.alive[i] = 0; this.pdirty.add(this.a[i]); if (this.b[i] >= 0) this.pdirty.add(this.b[i]); }
  // płynięcie plastyczne: nadwyżka odkształcenia przechodzi w trwałą deformację; zwraca true gdy wyczerpana ciągliwość
  flow(i) {
    const R = this.ratio[i], q = i * 6, g = i * S, k = Math.min(0.5, (1 - 1 / R)) * 0.7, G = this.G, d = G[g + 27];
    if (d <= 0) return true;
    const K = [15, 16, 16, 17, 18, 19]; for (let j = 0; j < 6; j++) this.pl[q + j] += k * this.res[q + j] / G[g + K[j]];
    this.acc[i] += Math.min(1.5, R - 1) + 0.03; this.loadDirty = true; return this.acc[i] > d;
  }
}

// Odłamki żelbetu: poszarpany przełom z kruszywem, odpryski otuliny, prawdziwej grubości pręty i strzemiona wygięte w metrach
// (atrybut aUv = przesunięcie nieskalowane, dzięki czemu zbrojenie ma ten sam przekrój w płycie, słupie i pylonie).
import { GB, M } from './meshes.js';
const hs = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }, sm = t => t * t * (3 - 2 * t);
const n3 = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), a = sm(x - X), b = sm(y - Y), c = sm(z - Z), l = (p, q, t) => p + (q - p) * t, g = (i, j, k) => hs(X + i, Y + j, Z + k); return l(l(l(g(0, 0, 0), g(1, 0, 0), a), l(g(0, 1, 0), g(1, 1, 0), a), b), l(l(g(0, 0, 1), g(1, 0, 1), a), l(g(0, 1, 1), g(1, 1, 1), a), b), c); };
const fbm = (x, y, z) => n3(x, y, z) * .55 + n3(x * 2.3 + 5, y * 2.3, z * 2.3 + 9) * .30 + n3(x * 5.1, y * 5.1 + 3, z * 5.1) * .15;
// pręt: punkt zaczepienia w układzie jednostkowym + łamana w metrach
function rebar(g, base, pts, r, n = 4, m = M.RUST) {
  let prev = null; for (let k = 0; k < pts.length; k++) {
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1, y = d.map(v => v / L), u = Math.abs(y[1]) > .8 ? [1, 0, 0] : [0, 1, 0]; let x = [y[1] * u[2] - y[2] * u[1], y[2] * u[0] - y[0] * u[2], y[0] * u[1] - y[1] * u[0]]; const l = Math.hypot(...x); x = x.map(v => v / l); const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], o = g.p.length / 3;
    for (let i = 0; i < n; i++) { const t = i / n * 6.2832, N = [0, 1, 2].map(j => x[j] * Math.cos(t) + z[j] * Math.sin(t)), q = g.t.length; g.v(...base, ...N, m); for (let j = 0; j < 3; j++) g.t[q + j] = pts[k][j] + N[j] * r; }
    if (prev !== null) for (let i = 0; i < n; i++) { const j = (i + 1) % n; g.i.push(prev + i, o + i, prev + j, prev + j, o + i, o + j, prev + i, prev + j, o + i, prev + j, o + j, o + i); } prev = o; }
}
export function fragGeo(f, lod = 0) {
  const g = new GB(), sd = f.sd * 1.37 + 3, J = (a, b) => hs(a, b, sd) - .5;
  if (f.kind === 0) {
    const P = f.poly, n = P.length, c = f.c, S = lod ? 2 : 6, R = lod ? 2 : 5; const isEdge = (a, b) => (Math.abs(a[0]) > .499 && a[0] === b[0]) || (Math.abs(a[1]) > .499 && a[1] === b[1]);
    const push = (x, z, v) => { const e = Math.abs(v * 2 - 1), sp = Math.max(0, (e - .45) / .55) * Math.max(0, n3(x * 9 + sd, v * 2, z * 9) - .35) * .10; return .006 + .075 * fbm(x * 7 + sd, v * 2.6, z * 7) + sp; };
    const at = (x, z, v, k) => { const d = k * push(x, z, v), dx = x - c[0], dz = z - c[2], l = Math.hypot(dx, dz) || 1; return [x - dx / l * d - f.mid[0], v - .5, z - dz / l * d - f.mid[2]]; };
    const top = [], bot = []; for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], ed = isEdge(a, b), s = ed ? 1 : S, r = ed ? 1 : R, pt = (u, v) => at(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, v, 1);
      for (let q = 0; q < s; q++) { top.push(pt(q / s, 1)); bot.push(pt(q / s, 0)); for (let w = 0; w < r; w++) g.quad(pt(q / s, w / r), pt(q / s, (w + 1) / r), pt((q + 1) / s, (w + 1) / r), pt((q + 1) / s, w / r), ed ? M.CON : M.FRAC); }
      if (!lod && !ed) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), nb = Math.min(9, Math.ceil(L * 15)), nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L, sg = (nx * ((a[0] + b[0]) / 2 - c[0]) + nz * ((a[1] + b[1]) / 2 - c[2])) > 0 ? 1 : -1; for (let k = 0; k < nb; k++) { const u = (k + .5) / nb, q = pt(u, .5), y = k % 2 ? .27 : -.27, len = .12 + (J(k, i) + .5) ** 2 * 1.05, bend = J(k + 9, i) * 1.3, dr = -(J(k, i + 5) + .35) * .55, D = [nx * sg, nz * sg], pp = [[-D[0] * .12, 0, -D[1] * .12]]; for (let t = 1; t <= 3; t++) { const w = t / 3 * len; pp.push([D[0] * w - D[1] * bend * w * w, dr * w * w * 1.6, D[1] * w + D[0] * bend * w * w]); } rebar(g, [q[0], y, q[2]], pp, .011 + .004 * (k % 3 === 0)); } }
    }
    for (const [B, d, y] of [[top, 1, .5], [bot, -1, -.5]]) { const o = g.v(c[0] - f.mid[0], y, c[2] - f.mid[2], 0, d, 0, M.CON); for (const p of B) g.v(p[0], y, p[2], 0, d, 0, M.CON); for (let i = 0; i < B.length; i++) { const a = o + 1 + i, b = o + 1 + (i + 1) % B.length; d > 0 ? g.i.push(o, b, a) : g.i.push(o, a, b); } }
  } else {
    const h = f.h[1], R = lod ? 4 : 11, V = lod ? 2 : 7, c = .5; const jag = (x, z, k) => { const r = Math.max(Math.abs(x), Math.abs(z)) * 2; return .012 + .105 * fbm(x * 3.1 + sd + k, k * 3, z * 3.1) + .05 * Math.max(0, r - .72) * (.5 + n3(x * 8, k, z * 8 + sd)); };
    const T = (x, z) => h - (f.top ? jag(x, z, 1) : 0), B = (x, z) => -h + (f.bot ? jag(x, z, 4) : 0);
    // otulina odpada przy przełomie, zwłaszcza na narożach
    const side = (x, z, t) => { const y = B(x, z) + (T(x, z) - B(x, z)) * t, dt = f.top ? T(x, z) - y : 9, db = f.bot ? y - B(x, z) : 9, d = Math.min(dt, db), cor = Math.min(Math.abs(x), Math.abs(z)) * 2, w = Math.max(0, 1 - d / (.10 + .10 * n3(x * 4 + sd, y * 3, z * 4))), k = 1 - w * (.03 + .15 * n3(x * 6, y * 9 + sd, z * 6) * (.45 + .55 * cor)); return { p: [x * k, y, z * k], w: w > .30 && k < .965 }; };
    const ring = [[-c, -c], [c, -c], [c, c], [-c, c]], tv = t => f.top && f.bot ? sm(t) : f.top ? 1 - (1 - t) ** 1.8 : f.bot ? t ** 1.8 : t; for (let i = 0; i < 4; i++) { const a = ring[i], b = ring[(i + 1) % 4]; for (let s = 0; s < R; s++) { const at = u => [a[0] + (b[0] - a[0]) * u / R, a[1] + (b[1] - a[1]) * u / R], p = at(s), q = at(s + 1); for (let v = 0; v < V; v++) { const A = side(...p, tv(v / V)), D = side(...p, tv((v + 1) / V)), C = side(...q, tv((v + 1) / V)), E = side(...q, tv(v / V)); g.quad(A.p, D.p, C.p, E.p, A.w + D.w + C.w + E.w > 1 ? M.FRAC : M.CON); } } }
    const cap = (F, t, x, z) => { const e = Math.max(Math.abs(x), Math.abs(z)) > .499; return e ? side(x, z, t).p : [x * .97, F(x, z), z * .97]; };
    for (let i = 0; i < R; i++) for (let j = 0; j < R; j++) { const x0 = -c + i / R, x1 = -c + (i + 1) / R, z0 = -c + j / R, z1 = -c + (j + 1) / R; g.quad(cap(T, 1, x0, z1), cap(T, 1, x1, z1), cap(T, 1, x1, z0), cap(T, 1, x0, z0), f.top ? M.FRAC : M.CON); g.quad(cap(B, 0, x0, z0), cap(B, 0, x1, z0), cap(B, 0, x1, z1), cap(B, 0, x0, z1), f.bot ? M.FRAC : M.CON); }
    if (!lod) for (const [on, F, s] of [[f.top, T, 1], [f.bot, B, -1]]) { if (!on) continue; const nb = 3; for (let e = 0; e < 4; e++) for (let k = 0; k < nb; k++) { const u = -.38 + .76 * k / nb, [x, z] = [[u, -.38], [.38, u], [-u, .38], [-.38, -u]][e], len = .18 + (J(e * 5 + k, s) + .5) ** 1.6 * 1.15, a = J(k, e + 7 * s) * 1.5 + Math.atan2(z, x), out = .10 + (J(e + 3, k) + .5) * .9, pp = [[0, -s * .18, 0]]; for (let t = 1; t <= 4; t++) { const w = t / 4 * len; pp.push([Math.cos(a) * out * w * w * 1.1, s * (w - out * w * w * .35), Math.sin(a) * out * w * w * 1.1]); } rebar(g, [x, F(x, z), z], pp, .015); }
      // odsłonięte strzemię
      const y = F(.38, .38) - s * .015, q = [[-.4, -.4], [.4, -.4], [.4, .4], [-.4, .4]]; for (let k = 0; k < 4; k++) { const A = q[k], Z = q[(k + 1) % 4], o = g.p.length / 3; for (const [E, t] of [[A, 0], [Z, 1]]) for (let i = 0; i < 4; i++) { const w = i * 1.5708, N = [k % 2 ? Math.cos(w) : 0, Math.sin(w), k % 2 ? 0 : Math.cos(w)], T0 = g.t.length; g.v(E[0], y + .01 * J(k + t, s), E[1], ...N, M.RUST); for (let j = 0; j < 3; j++) g.t[T0 + j] = N[j] * .009; } for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; g.i.push(o + i, o + 4 + i, o + j, o + j, o + 4 + i, o + 4 + j, o + i, o + j, o + 4 + i, o + j, o + 4 + j, o + 4 + i); } } }
  }
  return g.geo();
}

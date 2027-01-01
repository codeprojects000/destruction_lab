// Definicje pięciu fikcyjnych konstrukcji. Parametry materiałów są uproszczone (symulator rozrywkowy).
import { rng } from './patterns.js'; import { CARS } from './carmeta.js';
const CITY = CARS.filter(c => !['elf', 'erga', 'zz_concept'].includes(c.name) && c.h[0] < 1.14), BUS = CARS.find(c => c.name === 'erga'), TRK = CARS.find(c => c.name === 'elf');
const pickCar = r => CITY[Math.floor(r() * CITY.length)];
export const MAT = {
  //        gęstość  E       rozc.  ścisk. ścin.   ciągliwość  odporność na uderzenie [Pa]
  rc:     { i: 0, d: 2400, E: 25e9, ft: 5.5e6, fc: 34e6, fs: 6e6, duct: 0.6, tough: 9e6, fric: 0.75, rest: 0.05 },
  steel:  { i: 1, d: 7850, E: 200e9, ft: 330e6, fc: 330e6, fs: 190e6, duct: 2.4, tough: 200e6, fric: 0.45, rest: 0.12 },
  glass:  { i: 2, d: 2500, E: 60e9, ft: 30e6, fc: 200e6, fs: 30e6, duct: 0, tough: 0.4e6, fric: 0.4, rest: 0.05 },
  clad:   { i: 3, d: 7850, E: 200e9, ft: 200e6, fc: 200e6, fs: 100e6, duct: 3, tough: 200e6, fric: 0.45, rest: 0.1 },
  car:    { i: 4, d: 180, E: 1e9, ft: 1e6, fc: 1e6, fs: 1e6, duct: 1, tough: 1e9, fric: 0.6, rest: 0.15 },
  precast:{ i: 0, d: 2400, E: 22e9, ft: 3.6e6, fc: 32e6, fs: 4e6, duct: 0.25, tough: 6e6, fric: 0.7, rest: 0.04 },
  cable:  { i: 1, d: 7850, E: 160e9, ft: 1100e6, fc: 1100e6, fs: 1100e6, duct: 0.6, tough: 1200e6, fric: 0.4, rest: 0.1 },
};
const QI = [0, 0, 0, 1];
export function qmul(a, b) { return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]; }
export function qrot(q, v) { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; }
export const qaxis = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
// obrót osi Y na kierunek d; oś Z możliwie pionowo/na zewnątrz
export function qFromY(d) {
  let up = Math.abs(d[1]) > 0.97 ? [0, 0, 1] : [0, 1, 0];
  let x = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]];
  const l = Math.hypot(...x); x = x.map(v => v / l);
  const z = [x[1] * d[2] - x[2] * d[1], x[2] * d[0] - x[0] * d[2], x[0] * d[1] - x[1] * d[0]];
  const m00 = x[0], m10 = x[1], m20 = x[2], m01 = d[0], m11 = d[1], m21 = d[2], m02 = z[0], m12 = z[1], m22 = z[2], t = m00 + m11 + m22;
  let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s]; }
  return q;
}
class B {
  constructor(seed) { this.els = []; this.bonds = []; this.r = rng(seed); this.nodes = new Map(); this.demo = []; }
  // s: 1 = element nośny (węzeł solvera), 0 = element dołączony (fasada, auta, okładziny)
  el(o) { o.q = o.q || QI; o.s = o.s ?? 1; o.fill = o.fill ?? 1; o.sd = this.r(); o.host = o.host || []; this.els.push(o); return this.els.length - 1; }
  bond(a, b, p, n, w1, w2, o = {}) { this.bonds.push({ a, b, p, n, w1, w2, ...o }); }
  auto(eps = 0.03) { // połączenia ze styku ścian (elementy osiowe)
    const L = this.els.map((e, i) => [i, e]).filter(([, e]) => e.s && !e.noauto && e.q === QI), n = L.length;
    L.sort((a, b) => (a[1].p[0] - a[1].h[0]) - (b[1].p[0] - b[1].h[0]));
    for (let i = 0; i < n; i++) {
      const [ia, a] = L[i], mx = a.p[0] + a.h[0] + eps;
      for (let j = i + 1; j < n; j++) {
        const [ib, b] = L[j]; if (b.p[0] - b.h[0] > mx) break;
        const lo = [], hi = [], ov = []; let ax = -1, ok = true;
        for (let k = 0; k < 3; k++) {
          lo[k] = Math.max(a.p[k] - a.h[k], b.p[k] - b.h[k]); hi[k] = Math.min(a.p[k] + a.h[k], b.p[k] + b.h[k]); ov[k] = hi[k] - lo[k];
          if (ov[k] < -eps) { ok = false; break; }
          if (Math.abs(ov[k]) <= eps) { if (ax >= 0) { ok = false; break; } ax = k; } else if (ov[k] < 0.08) { ok = false; break; }
        }
        if (!ok || ax < 0) continue;
        const nn = [0, 0, 0]; nn[ax] = Math.sign(b.p[ax] - a.p[ax]);
        const [u, v] = [[1, 2], [0, 2], [0, 1]][ax];
        this.bonds.push({ a: ia, b: ib, p: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], n: nn, w1: ov[u], w2: ov[v], ax });
      }
    }
  }
  ground(ids, o = {}) { for (const i of ids) { const e = this.els[i]; this.bonds.push({ a: i, b: -1, p: [e.p[0], e.p[1] - e.h[1], e.p[2]], n: [0, -1, 0], w1: 2 * e.h[0], w2: 2 * e.h[2], ax: 1, ...o }); } }
  // kratownice: blachy węzłowe + pręty
  node(p, g = 0.28, o = {}) {
    const k = p.map(v => Math.round(v * 20)).join(); if (this.nodes.has(k)) return this.nodes.get(k);
    const i = this.el({ t: 'gusset', p, h: [g, g, g], m: 'steel', fill: 0.25, tag: 'węzeł', g, noauto: 1, ...o }); this.nodes.set(k, i); return i;
  }
  bar(na, nb, w, d, t = 'ibeam', o = {}) {
    const a = this.els[na], b = this.els[nb], v = [0, 1, 2].map(k => b.p[k] - a.p[k]), L = Math.hypot(...v), n = v.map(x => x / L);
    const ga = a.g * 0.9, gb = b.g * 0.9, l = L - ga - gb, c = [0, 1, 2].map(k => a.p[k] + n[k] * (ga + l / 2));
    const fill = o.fill ?? 0.22;
    const i = this.el({ t, p: c, q: qFromY(n), h: [w / 2, l / 2, d / 2], m: 'steel', fill, tag: 'pręt', noauto: 1, ...o });
    const j = { af: fill, kr: 0.6 };
    this.bond(na, i, [0, 1, 2].map(k => a.p[k] + n[k] * ga), n, w, d, j);
    this.bond(i, nb, [0, 1, 2].map(k => b.p[k] - n[k] * gb), n, w, d, j);
    return i;
  }
}
const LET = 'ABCDEFGHIJKLMNOP';

function tower(b) {
  const S = 8, N = 24, H0 = 6.2, H = 3.7, T = 0.3, ex = 0.7, hc = 0.45;
  const occ = (f, i, k) => i >= 0 && k >= 0 && i < 3 && k < 3 && (f < 15 || i < 2) && (f < 20 || k < 2);
  const X = i => (i - 1.5) * S;
  let y = 0; const slabAt = {};
  for (let f = 0; f < N; f++) {
    const hh = (f ? H : H0) - T, big = f < 8 ? 1.0 : f < 16 ? 0.85 : 0.7;
    for (let i = 0; i <= 3; i++) for (let k = 0; k <= 3; k++) {
      if (!(occ(f, i, k) || occ(f, i - 1, k) || occ(f, i, k - 1) || occ(f, i - 1, k - 1))) continue;
      const edge = i === 0 || k === 0 || i === 3 || k === 3;
      b.el({ t: 'column', p: [X(i), y + hh / 2, X(k)], h: [hc * big, hh / 2, hc * big], m: 'rc', tag: 'słup', name: `Słup ${LET[i]}${k + 1}`, f, i, k, edge });
    }
    // trzon żelbetowy w środkowym polu
    const wl = S / 2 - hc * big - 0.02;
    for (const s of [-1, 1]) {
      b.el({ t: 'wall', p: [0, y + hh / 2, s * S / 2], h: [wl, hh / 2, 0.16], m: 'rc', tag: 'trzon', name: 'Ściana trzonu', f });
      b.el({ t: 'wall', p: [s * S / 2, y + hh / 2, 0], h: [0.16, hh / 2, wl], m: 'rc', tag: 'trzon', name: 'Ściana trzonu', f });
    }
    y += hh;
    for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) {
      if (!occ(f, i, k)) continue;
      const x0 = X(i) - (occ(f, i - 1, k) ? 0 : ex), x1 = X(i + 1) + (occ(f, i + 1, k) ? 0 : ex), z0 = X(k) - (occ(f, i, k - 1) ? 0 : ex), z1 = X(k + 1) + (occ(f, i, k + 1) ? 0 : ex);
      const roof = !occ(f + 1, i, k) || f === N - 1;
      slabAt[[f, i, k]] = b.el({ t: roof ? 'roofslab' : 'slab', p: [(x0 + x1) / 2, y + T / 2, (z0 + z1) / 2], h: [(x1 - x0) / 2, T / 2, (z1 - z0) / 2], m: 'rc', fill: 1.35, tag: 'strop', name: `Strop ${LET[i]}${k + 1}`, f });
    }
    y += T;
  }
  // fasada: panele szklane 4 m mocowane do stropu powyżej i poniżej
  y = 0;
  const G = 0.09, off = ex + G + 0.02;
  for (let f = 0; f < N; f++) {
    const ht = f ? H : H0;
    if (f > 0) for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) if (occ(f, i, k)) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (occ(f, i + dx, k + dz)) continue;
      const cx = X(i) + S / 2 + dx * (S / 2 + off), cz = X(k) + S / 2 + dz * (S / 2 + off);
      const corner = s => { const a = dx ? occ(f, i, k + s) : occ(f, i + s, k); return a ? 0 : off; };
      for (const s of [-1, 1]) {
        const ext = corner(s), w = S / 2 + ext, c = s * (S / 4 + ext / 2);
        b.el({ t: 'curtain', p: [cx + (dx ? 0 : c), y + ht / 2 - T / 2, cz + (dz ? 0 : c)], q: qaxis(0, 1, 0, dx ? dx * Math.PI / 2 : dz < 0 ? Math.PI : 0), h: [w / 2 - 0.02, ht / 2 - 0.01, G], m: 'glass', fill: 0.5, s: 0, brittle: 1, tag: 'fasada', name: 'Panel fasady', f, host: [slabAt[[f, i, k]], slabAt[[f - 1, i, k]]].filter(v => v !== undefined) });
      }
    }
    y += ht;
  }
  // cofnięta witryna lobby
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) for (const ax of [0, 1]) {
    const c = -10 + 4 * i, o = 10.6; const p = ax ? [s * o, 2.95, c] : [c, 2.95, s * o];
    b.el({ t: 'lobby', p, q: qaxis(0, 1, 0, ax ? s * Math.PI / 2 : s < 0 ? Math.PI : 0), h: [1.97, 2.93, 0.06], m: 'glass', fill: 0.6, s: 0, brittle: 1, tag: 'fasada', name: 'Witryna lobby', f: 0, host: [slabAt[[0, ax ? (s > 0 ? 2 : 0) : Math.min(2, Math.floor(i / 2)), ax ? Math.min(2, Math.floor(i / 2)) : (s > 0 ? 2 : 0)]]] });
  }
  // dach: centrale, maszt, attyki
  const R = slabAt[[N - 1, 0, 0]], R1 = slabAt[[N - 1, 1, 1]], R2 = slabAt[[14, 2, 1]], R3 = slabAt[[19, 0, 2]];
  const top = y; let y14 = H0 + 14 * H, y19 = H0 + 19 * H;
  b.el({ t: 'hvac', p: [-8, top + 1.3, -8.5], h: [2.6, 1.3, 1.7], m: 'clad', fill: 0.03, s: 0, tag: 'instalacje', name: 'Centrala wentylacyjna', host: [R] });
  b.el({ t: 'hvac', p: [-1, top + 1.3, -7], h: [2.2, 1.3, 1.5], m: 'clad', fill: 0.03, s: 0, tag: 'instalacje', name: 'Centrala wentylacyjna', host: [slabAt[[N - 1, 1, 0]]] });
  b.el({ t: 'mast', p: [0.5, top + 9, 0.5], h: [0.5, 9, 0.5], m: 'steel', fill: 0.03, s: 0, tag: 'maszt', name: 'Maszt antenowy', host: [R1] });
  b.el({ t: 'hvac', p: [8.5, y14 + 1.3, 1], h: [1.7, 1.3, 2.6], m: 'clad', fill: 0.03, s: 0, tag: 'instalacje', name: 'Centrala wentylacyjna', host: [R2] });
  b.el({ t: 'hvac', p: [-8, y19 + 1.3, 8], h: [2.6, 1.3, 1.7], m: 'clad', fill: 0.03, s: 0, tag: 'instalacje', name: 'Centrala wentylacyjna', host: [R3] });
  b.auto(); b.ground(b.els.map((e, i) => i).filter(i => b.els[i].s && b.els[i].f === 0 && (b.els[i].tag === 'słup' || b.els[i].tag === 'trzon')));
  return {
    title: 'Duży wieżowiec', sf: 3.1, view: { r: 122, h: 62, ty: 43, a: 0.62 }, size: [30, y, 30],
    demo: [
      { t: 1.2, cut: e => e.tag === 'słup' && e.f === 0 && e.i === 3 && e.k === 3, say: 'Usunięcie słupa narożnego' },
      { t: 3.0, cut: e => e.tag === 'słup' && e.f === 0 && e.i === 3 && e.k >= 2, say: 'Redystrybucja obciążeń' },
      { t: 4.6, cut: e => e.tag === 'słup' && e.f === 0 && e.i >= 2 && e.k >= 1, say: 'Utrata podparcia – przechył' },
      { t: 7.5, cut: e => (e.tag === 'słup' || e.tag === 'trzon') && e.f <= 1, say: 'Zawalenie globalne' },
    ],
  };
}

function parking(b) {
  const NX = 8, NZ = 3, SX = 7.6, SZ = 9, F = 5, H = 3.25, T = 0.22, c = 0.28, bh = 0.32, ex = 0.8;
  const X = i => (i - NX / 2) * SX, Z = k => (k - NZ / 2) * SZ; let y = 0; const sl = {};
  for (let f = 0; f < F; f++) {
    const hh = H - T;
    for (let i = 0; i <= NX; i++) for (let k = 0; k <= NZ; k++) b.el({ t: 'pcolumn', p: [X(i), y + hh / 2, Z(k)], h: [c, hh / 2, c], m: 'precast', tag: 'słup', name: `Słup ${LET[i]}${k + 1}`, f, i, k });
    for (let i = 0; i <= NX; i++) for (let k = 0; k < NZ; k++) b.el({ t: 'cbeam', p: [X(i), y + hh - bh, Z(k) + SZ / 2], h: [0.22, bh, SZ / 2 - c], m: 'precast', tag: 'belka', name: 'Rygiel', f, i, k });
    y += hh;
    for (let i = 0; i < NX; i++) for (let k = 0; k < NZ; k++) {
      if (k === 1 && i >= 3 && i <= 4 && f < F - 1) continue; // otwór na rampę
      const x0 = X(i) - (i ? 0 : ex), x1 = X(i + 1) + (i < NX - 1 ? 0 : ex), z0 = Z(k) - (k ? 0 : ex), z1 = Z(k + 1) + (k < NZ - 1 ? 0 : ex);
      sl[[f, i, k]] = b.el({ t: 'parkslab', p: [(x0 + x1) / 2, y + T / 2, (z0 + z1) / 2], h: [(x1 - x0) / 2, T / 2, (z1 - z0) / 2], m: 'precast', fill: 1.25, tag: 'strop', name: `Płyta ${LET[i]}${k + 1}`, f });
    }
    y += T;
    // attyki
    const ph = 0.5;
    for (let i = 0; i < NX; i++) for (const s of [-1, 1]) b.el({ t: 'parapet', p: [X(i) + SX / 2, y + ph, s * (Z(NZ) + ex - 0.09)], h: [SX / 2 - 0.03, ph, 0.08], m: 'rc', s: 0, tag: 'attyka', name: 'Balustrada', f, host: [sl[[f, i, s < 0 ? 0 : NZ - 1]]] });
    for (let k = 0; k < NZ; k++) for (const s of [-1, 1]) b.el({ t: 'parapet', p: [s * (X(NX) + ex - 0.09), y + ph, Z(k) + SZ / 2], q: qaxis(0, 1, 0, Math.PI / 2), h: [SZ / 2 - 0.03, ph, 0.08], m: 'rc', s: 0, tag: 'attyka', name: 'Balustrada', f, host: [sl[[f, s < 0 ? 0 : NX - 1, k]]] });
    // auta
    const cars = (i, k, y0, host) => { for (const d of [-1, 0, 1]) if (b.r() < 0.62) { const s = k === 0 ? -1 : 1; const v = pickCar(b.r); b.el({ t: 'car:' + v.name, p: [X(i) + SX / 2 + d * 2.45, y0 + v.h[1] + 0.02, Z(k) + SZ / 2 + s * 1.7 + (b.r() - 0.5) * 0.3], q: qaxis(0, 1, 0, (b.r() < 0.5 ? 0 : Math.PI) + (b.r() - 0.5) * 0.05), h: v.h, m: 'car', s: 0, loose: 1, tag: 'auto', name: 'Samochód', f, host, col: Math.floor(b.r() * 12) }); } };
    for (let i = 0; i < NX; i++) for (const k of [0, 2]) { cars(i, k, y, [sl[[f, i, k]]]); if (f === 0) cars(i, k, 0.02, []); }
  }
  // rampy między kondygnacjami
  for (let f = 0; f < F - 1; f++) {
    const L = 2 * SX - 0.4, a = Math.atan2(H, L) * (f % 2 ? 1 : -1), y0 = f * H + H / 2 + H - 0.14 - (0);
    if (f === 0) { const e = b.el({ t: 'ramp', p: [0, H / 2 - 0.1, 0], q: qaxis(0, 0, 1, -a), h: [Math.hypot(L, H) / 2 - 0.1, 0.12, SZ / 2 - 0.6], m: 'precast', tag: 'rampa', name: 'Rampa', noauto: 1 }); link(e, 0, -a); }
    if (f < F - 2 || true) { const e = b.el({ t: 'ramp', p: [0, (f + 1) * H + H / 2 - 0.1, 0], q: qaxis(0, 0, 1, a), h: [Math.hypot(L, H) / 2 - 0.1, 0.12, SZ / 2 - 0.6], m: 'precast', tag: 'rampa', name: 'Rampa', noauto: 1 }); link(e, f + 1, a); }
  }
  function link(e, f, a) {
    const E = b.els[e]; for (const s of [-1, 1]) {
      const p = [s * E.h[0] * Math.cos(a), E.p[1] + s * E.h[0] * Math.sin(a), 0], lvl = Math.round((p[1] + 0.1) / H) - 1, tgt = lvl < 0 ? -1 : sl[[lvl, s < 0 ? 2 : 5, 1]];
      if (tgt === -1) b.bond(e, -1, p, [0, -1, 0], 0.3, SZ - 1.2, {}); else if (tgt !== undefined) b.bond(e, tgt, p, [s, 0, 0], T, SZ - 1.2, {});
    }
  }
  b.auto(); b.ground(b.els.map((e, i) => i).filter(i => b.els[i].tag === 'słup' && b.els[i].f === 0));
  return {
    title: 'Parking wielopoziomowy P5', sf: 1.75, view: { r: 72, h: 24, ty: 7, a: 0.85 }, size: [64, y, 30],
    demo: [
      { t: 1.2, cut: e => e.tag === 'słup' && e.f === 0 && e.i === 6 && e.k === 3, say: 'Usunięcie dwóch słupów' },
      { t: 2.6, cut: e => e.tag === 'słup' && e.f === 0 && e.i >= 5 && e.i <= 7 && e.k >= 1, say: 'Lokalna utrata nośności' },
      { t: 5.0, cut: e => e.tag === 'słup' && e.f === 0 && e.i >= 2 && e.i <= 4, say: 'Katastrofa postępująca' },
      { t: 7.0, cut: e => e.tag === 'słup' && e.f <= 1 && e.i <= 3, say: 'Zapadanie płyt na płyty' },
    ],
  };
}

function bridge(b) {
  const SL = 5, NS = 34, W = 7.2, dh = 0.65, top = 0, yd = top - dh, x0 = -SL * NS / 2, WB = -17, PX = 45;
  const deck = [];
  for (let i = 0; i < NS; i++) deck.push(b.el({ t: 'deck', p: [x0 + SL * (i + 0.5), yd, 0], h: [SL / 2, dh, W], m: 'rc', fill: 0.42, tag: 'pomost', name: `Segment pomostu ${i + 1}`, i, noauto: 0 }));
  const pyl = {};
  for (const s of [-1, 1]) for (const z of [-1, 1]) {
    let y = WB, j = 0; const zc = z * (W + 1.5);
    b.el({ t: 'footing', p: [s * PX, WB + 1.2, zc], h: [2.6, 1.2, 2.2], m: 'rc', tag: 'fundament', name: 'Fundament pylonu', s0: s, foot: 1 }); y += 2.4;
    while (y < 43) { const hh = 5.1; pyl[[s, z, j]] = b.el({ t: 'pylon', p: [s * PX, y + hh / 2, zc], h: [1.25, hh / 2, 0.95], m: 'rc', tag: 'pylon', name: `Pylon ${s < 0 ? 'zachodni' : 'wschodni'}`, s0: s, z0: z, j, py: y + hh / 2 }); y += hh; j++; }
  }
  const ptop = 10; // rygle pylonu
  for (const s of [-1, 1]) for (const j of [2, 6, ptop]) { const e = b.els[pyl[[s, 1, j]]]; if (!e) continue; b.el({ t: 'pbeam', p: [s * PX, j === 2 ? top - 2 * dh - 0.75 : e.p[1], 0], h: [0.9, 0.75, W + 0.55], m: 'rc', tag: 'rygiel', name: 'Rygiel pylonu', s0: s }); }
  b.auto();
  // przyczółki: łożyska
  for (const [i, s] of [[0, -1], [NS - 1, 1]]) b.bond(deck[i], -1, [s * SL * NS / 2, yd, 0], [s, 0, 0], 2 * dh, 2 * W, { kr: 0.02 });
  b.ground(b.els.map((e, i) => i).filter(i => b.els[i].foot));
  // wanty
  for (const s of [-1, 1]) for (const z of [-1, 1]) for (const d of [-1, 1]) for (let c = 1; c <= 7; c++) {
    const di = Math.round((s * PX + d * (c * 5 + 1.2) - x0) / SL - 0.5); if (di < 0 || di >= NS) continue;
    const D = b.els[deck[di]], pj = 4 + Math.min(7, c), P = pyl[[s, z, Math.min(pj, 10)]]; const PE = b.els[P];
    const A = [PE.p[0] + d * 1.25, PE.p[1] + (c === 7 ? 1.9 : 0), PE.p[2] - z * 0.5], C = [D.p[0], top + 0.3, z * (W - 0.25)];
    const v = [0, 1, 2].map(k => C[k] - A[k]), L = Math.hypot(...v), n = v.map(q => q / L);
    const i = b.el({ t: 'cable', p: A.map((q, k) => q + v[k] / 2), q: qFromY(n), h: [0.09, L / 2 - 0.1, 0.09], m: 'cable', fill: 0.25, tag: 'wanta', name: `Wanta ${c}`, s0: s, d, c, z0: z, noauto: 1, cable: 1 });
    const o = { af: 0.13, kr: 0.0005, ks: 0.02, cable: 1 };
    b.bond(P, i, A, n, 0.18, 0.18, o); b.bond(i, deck[di], C, n, 0.18, 0.18, o);
  }
  for (let i = 0; i < NS; i++) for (const z of [-1, 1]) {
    b.el({ t: 'railing', p: [x0 + SL * (i + 0.5), top + 0.56, z * (W - 0.75)], h: [SL / 2 - 0.02, 0.55, 0.06], m: 'clad', fill: 0.12, s: 0, tag: 'barierka', name: 'Barierka', host: [deck[i]] });
    if (i % 4 === 2) b.el({ t: 'lamp', p: [x0 + SL * (i + 0.5), top + 4, z * (W - 1.1)], q: qaxis(0, 1, 0, z > 0 ? Math.PI : 0), h: [0.12, 4, 0.12], m: 'steel', fill: 0.1, s: 0, tag: 'latarnia', name: 'Latarnia', host: [deck[i]] });
  }
  for (let i = 0; i < 20; i++) { const lane = [-4.3, -1.6, 1.6, 4.3][i % 4], x = -76 + i * 8 + b.r() * 2, di = Math.floor((x - x0) / SL), bus = i % 7 === 3, v = bus ? (i % 2 ? BUS : TRK) : pickCar(b.r); b.el({ t: 'car:' + v.name, p: [x, top + v.h[1] + 0.03, lane], q: qaxis(0, 1, 0, lane < 0 ? Math.PI / 2 : -Math.PI / 2), h: v.h, m: 'car', s: 0, loose: 1, tag: 'auto', name: bus ? (i % 2 ? 'Autobus' : 'Ciężarówka') : 'Samochód', host: [deck[Math.max(0, Math.min(NS - 1, di))]], col: Math.floor(b.r() * 12) }); }
  return {
    title: 'Most wantowy MERIDIAN', sf: 1.5, river: { half: 62, bed: WB, water: -12.5, slope: 17 }, view: { r: 105, h: 22, ty: 8, a: 1.15 }, size: [170, 60, 18],
    demo: [
      { t: 1.2, cut: e => e.cable && e.s0 === 1 && e.d === -1 && e.z0 === 1 && e.c >= 5, say: 'Zerwanie want skrajnych' },
      { t: 2.8, cut: e => e.cable && e.s0 === 1 && e.d === -1 && e.c >= 3, say: 'Kaskadowe przeciążenie want' },
      { t: 5.0, cut: e => e.cable && e.s0 === 1 && e.d === 1 && e.c >= 3, say: 'Utrata równowagi pylonu' },
      { t: 6.6, cut: e => e.tag === 'pylon' && e.s0 === 1 && e.j === 3, say: 'Upadek pylonu' },
    ],
  };
}

function hall(b) {
  const NF = 11, SP = 6, WZ = 15, HC = 9.5, NB = 6, TH = 2.1;
  const X = i => (i - (NF - 1) / 2) * SP, Z = j => -WZ + j * (2 * WZ / NB), rise = j => 1.5 * (1 - Math.abs(j - NB / 2) / (NB / 2));
  const top = {}, bot = {}, mid = {};
  for (let i = 0; i < NF; i++) {
    for (const j of [0, NB]) {
      const base = b.node([X(i), 0.3, Z(j)], 0.3, { t: 'baseplate', tag: 'stopa' }); b.ground([base]);
      const m = b.node([X(i), 6.3, Z(j)], 0.26); mid[[i, j]] = m; const c = b.node([X(i), HC, Z(j)], 0.26);
      const C = { fill: 0.2, tag: 'słup', name: `Słup stalowy ${i + 1}${j ? 'B' : 'A'}`, i, j, mt: 2 };
      b.bar(base, m, 0.42, 0.42, 'ibeam', { ...C, f: 0 }); b.bar(m, c, 0.4, 0.4, 'ibeam', { ...C, f: 1 }); bot[[i, j]] = c;
    }
    for (let j = 1; j < NB; j++) bot[[i, j]] = b.node([X(i), HC, Z(j)], 0.2);
    for (let j = 0; j <= NB; j++) top[[i, j]] = b.node([X(i), HC + TH + rise(j), Z(j)], 0.2);
    const o = (tag, name) => ({ tag, name, i, fill: 0.2 });
    for (let j = 0; j <= NB; j++) b.bar(bot[[i, j]], top[[i, j]], 0.16, 0.16, 'tube', o('kratownica', 'Słupek kratownicy'));
    for (let j = 0; j < NB; j++) {
      b.bar(bot[[i, j]], bot[[i, j + 1]], 0.22, 0.22, 'ibeam', o('kratownica', 'Pas dolny')); b.bar(top[[i, j]], top[[i, j + 1]], 0.24, 0.24, 'ibeam', o('kratownica', 'Pas górny'));
      j < NB / 2 ? b.bar(top[[i, j]], bot[[i, j + 1]], 0.15, 0.15, 'tube', o('kratownica', 'Krzyżulec')) : b.bar(bot[[i, j]], top[[i, j + 1]], 0.15, 0.15, 'tube', o('kratownica', 'Krzyżulec'));
    }
  }
  const roofH = {};
  for (let i = 0; i < NF - 1; i++) {
    for (let j = 0; j <= NB; j++) roofH[[i, j]] = b.bar(top[[i, j]], top[[i + 1, j]], 0.16, 0.2, 'ibeam', { tag: 'płatew', name: 'Płatew dachowa', i, fill: 0.16 });
    for (const j of [0, NB]) b.bar(mid[[i, j]], mid[[i + 1, j]], 0.4, 0.55, 'ibeam', { tag: 'belka', name: 'Belka podsuwnicowa', i, fill: 0.14 });
    if (i % 4 === 0 || i === NF - 2) for (const j of [0, NB]) b.bar(mid[[i, j]], bot[[i + 1, j]], 0.12, 0.12, 'tube', { tag: 'stężenie', name: 'Stężenie', i });
  }
  const y = 1;
  for (let i = 0; i < NF - 1; i++) {
    for (let j = 0; j < NB; j++) {
      const y0 = HC + TH + rise(j), y1 = HC + TH + rise(j + 1), dz = Z(j + 1) - Z(j), a = Math.atan2(y1 - y0, dz), sky = (j === 2 || j === 3) && i % 2 === 1;
      b.el({ t: sky ? 'skylight' : 'roofpanel', p: [X(i) + SP / 2, (y0 + y1) / 2 + 0.24, (Z(j) + Z(j + 1)) / 2], q: qaxis(1, 0, 0, -a), h: [SP / 2 - 0.02, 0.08, Math.hypot(dz, y1 - y0) / 2 - 0.02], m: sky ? 'glass' : 'clad', brittle: sky ? 1 : 0, fill: sky ? 0.4 : 0.05, s: 0, tag: 'poszycie', name: sky ? 'Świetlik' : 'Płyta dachowa', host: [roofH[[i, j]], roofH[[i, j + 1]]] });
    }
    for (const s of [-1, 1]) {
      const j = s < 0 ? 0 : NB, open = s > 0 && (i >= 3 && i <= 6);
      for (const [lo, hi, k] of [[0.7, 6.2, 0], [6.25, HC + TH, 1]]) {
        if (open && !k) continue; const win = k === 1 || i % 3 === 1;
        b.el({ t: win && k ? 'bandwindow' : 'wallpanel', p: [X(i) + SP / 2, (lo + hi) / 2, s * (WZ + 0.36)], q: qaxis(0, 1, 0, s < 0 ? Math.PI : 0), h: [SP / 2 - 0.02, (hi - lo) / 2, 0.08], m: win && k ? 'glass' : 'clad', brittle: win && k ? 1 : 0, fill: win && k ? 0.4 : 0.06, s: 0, tag: 'poszycie', name: win && k ? 'Pas okienny' : 'Płyta ścienna', host: [mid[[i, j]], mid[[i + 1, j]]] });
      }
    }
  }
  // ściana szczytowa (jedna strona zamknięta, druga otwarta na plac)
  for (let j = 0; j < NB; j++) for (const [lo, hi] of [[0.7, 6.2], [6.25, HC + TH]]) b.el({ t: 'wallpanel', p: [X(0) - 0.4, (lo + hi) / 2, (Z(j) + Z(j + 1)) / 2], q: qaxis(0, 1, 0, -Math.PI / 2), h: [2.48, (hi - lo) / 2, 0.08], m: 'clad', fill: 0.06, s: 0, tag: 'poszycie', name: 'Płyta szczytowa', host: [bot[[0, j]]] });
  // suwnica, zbiorniki, maszyny
  const cr = b.el({ t: 'crane', p: [X(6) + 2.6, 7.16, 0], h: [0.75, 0.55, WZ + 0.12], m: 'steel', fill: 0.045, s: 0, loose: 1, tag: 'suwnica', name: 'Suwnica pomostowa', host: [mid[[6, 0]], mid[[7, NB]]] });
  for (let k = 0; k < 3; k++) b.el({ t: 'tank', p: [X(1) + k * 5.4, 2.9, -8.6], h: [1.9, 2.9, 1.9], m: 'clad', fill: 0.05, s: 0, loose: 1, tag: 'zbiornik', name: 'Zbiornik procesowy', host: [], shape: 'cyl' });
  for (let k = 0; k < 7; k++) b.el({ t: 'machine', p: [X(5) + (k % 4) * 6.2, 1.25, k < 4 ? -8.5 : 1.5], q: qaxis(0, 1, 0, k % 2 ? Math.PI : 0), h: [2.1, 1.25, 1.3], m: 'steel', fill: 0.12, s: 0, loose: 1, tag: 'maszyna', name: 'Obrabiarka', host: [] });
  for (let k = 0; k < 14; k++) b.el({ t: 'crate', p: [X(1) + (k % 5) * 1.75, 0.76 + Math.floor(k / 10) * 1.55 * 1, 6 + Math.floor((k % 10) / 5) * 1.8], h: [0.75, 0.75, 0.75], m: 'car', fill: 1.6, s: 0, loose: 1, tag: 'skrzynia', name: 'Skrzynia', host: [] });
  return {
    title: 'Hala przemysłowa FORGE-7', sf: 1.5, view: { r: 62, h: 19, ty: 6, a: 0.75 }, size: [62, 14, 32],
    demo: [
      { t: 1.2, cut: e => e.tag === 'słup' && e.j === 6 && e.i >= 7, say: 'Usunięcie słupów narożnych' },
      { t: 3.0, cut: e => e.tag === 'słup' && e.j === 6 && e.i >= 3, say: 'Przechył ram stalowych' },
      { t: 4.8, cut: e => (e.tag === 'słup' && e.j === 0 && e.i >= 5) || (e.tag === 'kratownica' && e.i === 6), say: 'Plastyczne składanie dachu' },
      { t: 6.6, cut: e => e.tag === 'słup' || (e.tag === 'kratownica' && (e.i === 2 || e.i === 8)), say: 'Całkowite zawalenie' },
    ],
  };
}

function steel(b) {
  const LV = 11, N = 12, H = 5.4, R = l => { const t = (l - 6.6) / 6.6; return 5.6 * Math.sqrt(1 + 2.4 * t * t); }, off = l => (l % 2) * Math.PI / N;
  const P = (l, i) => { const a = 2 * Math.PI * i / N + off(l) + l * 0.0; return [R(l) * Math.cos(a), 0.4 + l * H, R(l) * Math.sin(a)]; };
  const n = {};
  for (let l = 0; l <= LV; l++) for (let i = 0; i < N; i++) { n[[l, i]] = b.node(P(l, i), l ? 0.34 : 0.4, l ? { t: 'ballnode', l } : { t: 'baseplate', tag: 'stopa', l }); if (!l) b.ground([n[[l, i]]]); }
  for (let l = 0; l <= LV; l++) for (let i = 0; i < N; i++) {
    const w = 0.42 - l * 0.012;
    if (l) b.bar(n[[l, i]], n[[l, (i + 1) % N]], w * 0.75, w * 0.75, 'tube', { tag: 'pierścień', name: `Pierścień ${l}`, l, fill: 0.2 });
    if (l < LV) { const s = l % 2; b.bar(n[[l, i]], n[[l + 1, (i + s) % N]], w, w, l % 3 === 1 ? 'ledtube' : 'tube', { tag: 'diagrid', name: `Pręt diagrid ${l + 1}`, l, i, fill: 0.24 }); b.bar(n[[l, i]], n[[l + 1, (i + s + N - 1) % N]], w, w, 'tube', { tag: 'diagrid', name: `Pręt diagrid ${l + 1}`, l, i, fill: 0.24 }); }
  }
  // pomosty i kołyska kuli
  for (const l of [3, 6, 9]) {
    const hub = b.node([0, 0.4 + l * H, 0], 0.5, { t: 'ballnode', l });
    for (let i = 0; i < N; i += 2) { const br = b.bar(hub, n[[l, i]], 0.24, 0.3, 'ibeam', { tag: 'szprycha', name: 'Szprycha pomostu', l, fill: 0.2 }); const E = b.els[br]; const a = Math.atan2(E.p[2], E.p[0]); b.el({ t: 'grating', p: [E.p[0], E.p[1] + 0.24, E.p[2]], q: qaxis(0, 1, 0, -a), h: [E.h[1] - 0.2, 0.05, 1.1], m: 'clad', fill: 0.25, s: 0, tag: 'pomost', name: 'Pomost kratowy', host: [br] }); }
  }
  const ty = 0.4 + LV * H, cr = b.node([0, ty + 0.2, 0], 0.7, { t: 'ballnode', l: LV });
  for (let i = 0; i < N; i++) b.bar(cr, n[[LV, i]], 0.4, 0.5, 'ibeam', { tag: 'kołyska', name: 'Ramię kołyski', l: LV, fill: 0.25 });
  const ball = b.el({ t: 'core', p: [0, ty + 0.9 + 4.2, 0], h: [4.2, 4.2, 4.2], m: 'steel', fill: 0.16, tag: 'rdzeń', name: 'Rdzeń GENESIS (320 t)', shape: 'ball', noauto: 1, tough: 1e12 });
  b.bond(cr, ball, [0, ty + 0.9, 0], [0, 1, 0], 1.6, 1.6, { af: 0.6 });
  for (let i = 0; i < N; i += 2) { const p = P(LV, i), up = b.node([p[0] * 0.62, ty + 3.2, p[2] * 0.62], 0.25, { t: 'ballnode', l: LV + 1 }); b.bar(n[[LV, i]], up, 0.26, 0.26, 'tube', { tag: 'kołyska', name: 'Zastrzał', l: LV }); const e = b.els[up].p, d = Math.hypot(e[0], e[1] - (ty + 5.1), e[2]); b.bond(up, ball, [e[0] * 0.95, e[1], e[2] * 0.95], [-e[0] / d, (ty + 5.1 - e[1]) / d, -e[2] / d], 0.4, 0.4, { af: 0.4 }); }
  return {
    title: 'Konstrukcja eksperymentalna GENESIS', sf: 1.3, view: { r: 92, h: 40, ty: 33, a: 2.25 }, size: [30, 72, 30],
    demo: [
      { t: 1.2, cut: e => e.tag === 'diagrid' && e.l === 6 && e.i >= 9, say: 'Osłabienie siatki w przewężeniu' },
      { t: 2.8, cut: e => e.tag === 'diagrid' && e.l === 1 && e.i <= 5, say: 'Utrata podparcia – uplastycznienie' },
      { t: 4.6, cut: e => e.tag === 'diagrid' && e.l === 1 && e.i <= 8, say: 'Przewrócenie wieży' },
    ],
  };
}
export const SCEN = { tower, parking, bridge, hall, steel };
export function build(id, seed) { const b = new B(seed), meta = SCEN[id](b); return { id, els: b.els, bonds: b.bonds, ...meta }; }

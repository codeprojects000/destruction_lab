// Biblioteka wzorców pękania (wspólna dla workera fizyki i renderera).
// Płyty: komórki Voronoi 2D wyciągnięte w grubości. Pręty: nieregularne przecięcia wzdłuż osi Y.
// Współrzędne w sześcianie jednostkowym [-0.5, 0.5]^3.
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function clip(poly, nx, ny, d) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const da = a[0] * nx + a[1] * ny - d, db = b[0] * nx + b[1] * ny - d;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
function finish(poly, y0, y1, slant) {
  // dolna krawędź lekko ścięta względem górnej – nieregularny przełom
  let mnx = 9, mxx = -9, mnz = 9, mxz = -9, ax = 0, az = 0, A = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], c = p[0] * q[1] - q[0] * p[1];
    A += c; ax += (p[0] + q[0]) * c; az += (p[1] + q[1]) * c;
    mnx = Math.min(mnx, p[0]); mxx = Math.max(mxx, p[0]); mnz = Math.min(mnz, p[1]); mxz = Math.max(mxz, p[1]);
  }
  A /= 2; ax /= 6 * A; az /= 6 * A;
  return { kind: 0, poly, y0, y1, slant, c: [ax, (y0 + y1) / 2, az], h: [(mxx - mnx) / 2, (y1 - y0) / 2, (mxz - mnz) / 2], mid: [(mxx + mnx) / 2, (y0 + y1) / 2, (mxz + mnz) / 2], vol: Math.abs(A) * (y1 - y0) };
}
export function buildPatterns() {
  const slab = [], bar = [];
  let id = 0;
  for (let v = 0; v < 4; v++) {
    const r = rng(911 + v * 77), n = [7, 9, 12, 6][v], pts = [];
    while (pts.length < n) {
      const p = [r() - 0.5, r() - 0.5];
      if (pts.every(q => Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.62 / Math.sqrt(n))) pts.push(p); else if (r() < 0.02) pts.push(p);
    }
    const set = [];
    for (let i = 0; i < n; i++) {
      let poly = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
      for (let j = 0; j < n; j++) if (j !== i) {
        const nx = pts[j][0] - pts[i][0], nz = pts[j][1] - pts[i][1];
        poly = clip(poly, nx, nz, (pts[j][0] ** 2 + pts[j][1] ** 2 - pts[i][0] ** 2 - pts[i][1] ** 2) / 2);
      }
      if (poly.length < 3) continue;
      const f = finish(poly, -0.5, 0.5, 0.1); if (f.vol < 0.012) continue;
      f.id = id++; f.sd = v * 31 + i; set.push(f);
    }
    slab.push(set);
  }
  for (let v = 0; v < 3; v++) {
    const r = rng(4242 + v * 13), n = [3, 4, 5][v], cuts = [-0.5];
    for (let i = 1; i < n; i++) cuts.push(-0.5 + (i + (r() - 0.5) * 0.5) / n);
    cuts.push(0.5);
    const set = [];
    for (let i = 0; i < n; i++) {
      const f = finish([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]], cuts[i], cuts[i + 1], 0);
      f.kind = 1; f.id = id++; f.sd = 500 + v * 31 + i; f.top = i < n - 1; f.bot = i > 0; set.push(f);
    }
    bar.push(set);
  }
  return { slab, bar, all: [...slab.flat(), ...bar.flat()] };
}

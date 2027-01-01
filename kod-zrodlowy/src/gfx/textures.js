// Szum 2D (fbm + Worley) dla wody, nieba i obłoczków pyłu
import * as THREE from 'three';
const N = 512;
function hash(x, y, s) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y, p, s) { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = (a) => ((a % p) + p) % p; const a = hash(w(xi), w(yi), s), b = hash(w(xi + 1), w(yi), s), c = hash(w(xi), w(yi + 1), s), d = hash(w(xi + 1), w(yi + 1), s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
function fbm(x, y, p, o, s) { let r = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { r += a * vnoise(x * p, y * p, p, s + i * 17); t += a; a *= 0.5; p *= 2; } return r / t; }
function worley(x, y, p, s) { x *= p; y *= p; const xi = Math.floor(x), yi = Math.floor(y); let d1 = 9, d2 = 9, id = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const cx = xi + i, cy = yi + j, wx = ((cx % p) + p) % p, wy = ((cy % p) + p) % p, h = hash(wx, wy, s), k = hash(wx, wy, s + 9); const d = Math.hypot(cx + 0.15 + h * 0.7 - x, cy + 0.15 + k * 0.7 - y); if (d < d1) { d2 = d1; d1 = d; id = h; } else if (d < d2) d2 = d; } return [d1, d2, id]; }
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export function noiseTex(n = 256) { // RG: fbm + drobny szum, B: worley – do pyłu, chmur i wody
  const d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n, v = y / n, i = (y * n + x) * 4; d[i] = fbm(u, v, 4, 6, 7) * 255; d[i + 1] = fbm(u, v, 8, 5, 19) * 255; d[i + 2] = clamp(worley(u, v, 8, 23)[0]) * 255; d[i + 3] = hash(x, y, 3) * 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export function latticeTex() { // siatka losowa 256²: w RGBA węzeł (i,j), (i+1,j), (i,j+1), (i+1,j+1)
  const n = 256, h = new Uint8Array(n * n), d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) h[i] = hash(i % n, i / n | 0, 41) * 256; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = (x + 1) % n, Y = (y + 1) % n; d.set([h[y * n + x], h[y * n + X], h[Y * n + x], h[Y * n + X]], (y * n + x) * 4); }
  const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
}

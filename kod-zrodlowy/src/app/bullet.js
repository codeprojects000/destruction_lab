// Ekstremalne zwolnienie: czas schodzi do 3%, kamera przelatuje między odłamkami, potem scena wraca do pełnej prędkości.
import * as THREE from 'three'; import { SC } from './replay.js';
const sm = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
export class Bullet {
  constructor(A) { this.A = A; this.on = false; this.auto = true; this.used = false; this.k = 1; this.rec = []; this.sc = 0; this.IN = .4; this.HOLD = 4.6; this.OUT = .55; this.slow = .03; }
  reset() { this.used = false; this.sc = 0; this.rec = []; this.wait = -1; if (this.on) this.end(true); }
  // zbiera ostatnie zdarzenia; po nagłym skoku liczby pęknięć uruchamia zwolnienie (raz na przebieg)
  feed(ev, live) {
    const t = this.A.simT; for (const e of ev) if (SC[e[0]]) { this.rec.push([t, e]); this.sc += SC[e[0]]; } while (this.rec.length && this.rec[0][0] < t - .45) this.rec.shift(); this.sc *= .90; if (!live || !this.auto || this.used || this.on || this.A.film || this.A.bench || this.A.speed < .5) return;
    if (this.wait < 0 && this.sc > 13) this.wait = 7; if (this.wait > 0 && --this.wait === 0) { this.wait = -1; this.start(); }
  }
  start(evs) {
    const A = this.A; if (this.on || !A.meta) return false; const E = evs || this.rec.map(r => r[1]); let c = new THREE.Vector3(), w = 0; for (const e of E) { const k = SC[e[0]]; if (!k) continue; w += k; c.x += e[1] * k; c.y += e[2] * k; c.z += e[3] * k; } if (w) c.divideScalar(w); else c.copy(A.dir.hot);
    // przy pęknięciach w głębi budynku wybierane jest zdarzenie najbliżej elewacji
    const S = A.meta.size, ow = e => Math.max(Math.abs(e[1]) / (S[0] / 2), Math.abs(e[3]) / (S[2] / 2)); let b = null, bd = 1e9, eb = null, eo = .72; const hit = E.find(e => e[0] === 'M' || e[0] === 'H'); if (!hit) for (const e of E) if (SC[e[0]]) { const o = Math.min(1.1, ow(e)) + (e[0] === 'g' ? .12 : 0); if (o > eo) { eo = o; eb = e; } } if (hit) c.set(hit[1], hit[2], hit[3]); else if (eb) c.set(eb[1], eb[2], eb[3]); else for (const e of E) if (e[0] === 'g' || e[0] === 'f' || e[0] === 'M') { const d = (e[1] - c.x) ** 2 + (e[2] - c.y) ** 2 + (e[3] - c.z) ** 2 - (e[0] === 'g' ? 40 : 0); if (d < bd) { bd = d; b = e; } } if (b && !eb && !hit) c.lerp(new THREE.Vector3(b[1], b[2], b[3]), .6);
    this.used = true; this.on = true; this.t = 0; this.prev = { mode: A.k.mode, gt: A.k.gt.clone(), gs: { ...A.k.gs }, name: A.dir.name }; { const q = ow([0, c.x, 0, c.z]), nx = Math.abs(c.x) / S[0] > Math.abs(c.z) / S[2]; A.dir.plan(c, A.view, A.env, q > .55 && !A.meta.river && !(hit && hit[0] === 'M') ? new THREE.Vector3(nx ? Math.sign(c.x) : 0, 0, nx ? 0 : Math.sign(c.z)) : null, hit && hit[0] === 'M' ? 2.5 : 1); } this.c = c; if (A.weather === 'storm') { A.storm.next = 99; A.storm.strike(A.cam); A.storm.P = [[0, 1], [.09, .8], [.2, 1], [.33, .7], [.45, .9]]; } A.k.mode = 'cine'; A.dir.go('bullet', this.IN + this.HOLD + this.OUT); A.pipe.dofX = .55; A.audio.bullet(1); if (!A.film) A.toast('Moment krytyczny', 1500); return true;
  }
  end(hard) { const A = this.A, p = this.prev; A.fx.lock = -1; if (A.weather === 'storm') A.storm.next = 2.5; this.on = false; this.k = 1; A.pipe.dofX = 0; if (!hard) A.audio.bullet(0); if (p && p.mode === 'free' && A.k.mode === 'cine' && !A.cine && A.mode === 'live') { A.k.mode = 'free'; A.k.gt.copy(p.gt); A.k.gs = { ...p.gs }; A.k.snap(); } else { A.dir.shot = null; A.dir.after = p?.name; } A.pipe.cut = true; }
  update(dt) { // zwraca mnożnik tempa
    if (!this.on) return this.k = 1; this.t += dt; const t = this.t, a = this.IN, b = a + this.HOLD, c = b + this.OUT; if (this.A.k.mode !== 'cine' || !this.A.dir.shot || this.A.dir.name !== 'bullet') { this.on = false; this.A.fx.lock = -1; this.A.pipe.dofX = 0; if (this.A.weather === 'storm') this.A.storm.next = 2.5; this.A.audio.bullet(0); return this.k = 1; } if (t >= c) { this.end(); return 1; }
    if (this.A.env.night > .3) { const p = this.A.cam.position, f = this.A.fx, i = 3; f.fl[i] = 26 * this.A.env.night; f.lock = i; const q = f.flP ||= new THREE.Vector3(); q.copy(this.c).lerp(p, .35); q.y += 3.5; }
    return this.k = t < a ? 1 + (this.slow - 1) * sm(t / a) : t < b ? this.slow : this.slow + (1 - this.slow) * sm((t - b) / this.OUT) ** 2;
  }
}

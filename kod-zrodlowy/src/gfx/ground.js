// Mapa podłoża 260×260 m malowana na GPU: R = spękania i wgłębienia po uderzeniach, G = osiadły pył. Czytają ją wszystkie materiały.
import * as THREE from 'three'; import { U } from './material.js';
const SZ = 260, N = 1024, CAP = 256;
export class GroundMap {
  constructor() {
    this.rt = new THREE.WebGLRenderTarget(N, N, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false }); this.rt.texture.anisotropy = 4; U.tGm.value = this.rt.texture; U.uGmS.value = 1 / SZ; this.q = []; this.wait = []; this.clr = true;
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); this.a.setUsage(THREE.DynamicDrawUsage); this.b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('a', this.a); g.setAttribute('b', this.b);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, vertexShader: `attribute vec4 a,b; varying vec2 u; varying vec4 c; void main(){ u=position.xy; c=b; gl_Position=vec4((a.xy+position.xy*a.z)*${(2 / SZ).toFixed(8)},0.,1.); }`, fragmentShader: `varying vec2 u; varying vec4 c; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y); } void main(){ float r=length(u); if(r>1.) discard; float a=atan(u.y,u.x), w=n(u*3.+c.z*50.)*.6+n(u*8.+c.z*90.)*.4, e=1.-smoothstep(.25,1.,r*(1.25-.5*w)); gl_FragColor=vec4(c.r*e*(.6+.8*w),c.g*e*(.5+w),0.,0.); }` })); m.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(m); this.c = new THREE.Camera();
  }
  reset() { this.q.length = this.wait.length = 0; this.clr = true; }
  crack(x, z, r, k) { if (this.q.length < 900) this.q.push([x, z, r, k, 0]); }
  settle(t, x, z, r, k) { if (this.wait.length < 1500) this.wait.push([t + 1.5 + Math.random() * 9, x, z, r, k]); }
  update(r, t) {
    const W = this.wait; for (let i = W.length - 1; i >= 0; i--) if (W[i][0] <= t) { const w = W[i]; this.q.push([w[1], w[2], w[3], 0, w[4]]); W[i] = W[W.length - 1]; W.pop(); }
    if (!this.q.length && !this.clr) return; const n = Math.min(CAP, this.q.length); for (let i = 0; i < n; i++) { const e = this.q[i]; this.a.array.set([e[0], e[1], e[2], 0], i * 4); this.b.array.set([e[3], e[4], Math.random(), 0], i * 4); } this.q.splice(0, n); this.a.needsUpdate = this.b.needsUpdate = true; this.g.instanceCount = n; const ac = r.autoClear, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(); r.autoClear = false; r.setRenderTarget(this.rt); if (this.clr) { r.setClearColor(0, 0); r.clear(); this.clr = false; } r.render(this.s, this.c); r.setRenderTarget(null); r.autoClear = ac; r.setClearColor(cc, ca);
  }
}

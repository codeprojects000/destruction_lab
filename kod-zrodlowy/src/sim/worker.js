import R from '@dimforge/rapier3d-simd-compat';
import { SimCore } from './core.js';
const q = []; let core = null; const post = m => { const t = []; if (m.xf) t.push(m.xf.buffer); if (m.init) t.push(m.init.buffer); if (m.lab) t.push(m.lab.b.buffer); self.postMessage(m, t); };
self.onmessage = e => { if (core) run(e.data); else q.push(e.data); };
function run(m) { try { core.cmd(m); } catch (err) { self.postMessage({ c: 'error', msg: String(err && err.stack || err) }); } }
R.init().then(() => { core = new SimCore(R, post); self.postMessage({ c: 'ready' }); for (const m of q) run(m); q.length = 0; }).catch(e => self.postMessage({ c: 'error', msg: 'WASM: ' + e }));

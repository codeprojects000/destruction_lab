import R from '@dimforge/rapier3d-simd-compat'; import {SimCore} from './src/sim/core.js';
await R.init(); let last,L; const evc={}; const s=new SimCore(R,m=>{if(m.c=='loaded')L=m;else if(m.c=='step'){last=m;for(const e of m.ev)evc[e[0]]=(evc[e[0]]||0)+1}else console.log('   demo',m.k,m.n,m.at.map(v=>+v.toFixed(1)).join())});
for(const id of (process.argv[2]||'tower,parking,bridge,hall,steel').split(',')){for(const k in evc)delete evc[k];
 s.cmd({c:'load',id,seed:+(process.argv[4]||3)});console.log('==',id,'n',L.n,'bonds',L.bonds,'init it',L.solve.it,L.solve.ms.toFixed(0)+'ms max',L.solve.max.toFixed(3));
 let mx=0,sum=0,ms=0,mp=0;const T=+(process.argv[3]||14);const dem=L.meta.demo;let k=0;const idle=3;
 for(let i=0;i<(T+idle)*60;i++){const t=i/60-idle;if(k<dem.length&&t>=dem[k].t){s.cmd({c:'demo',k});k++}
  s.cmd({c:'step'});sum+=last.s.ms;ms+=last.s.msS;mp+=last.s.msP;mx=Math.max(mx,last.s.ms);
  if(i%60==0)console.log(t.toFixed(0).padStart(3),'awake',last.s.awake,'bod',last.s.bodies,'max',last.s.max.toFixed(2),'brk',last.s.broken,'fr',last.s.fract,'KE',(last.s.ke/1e6).toFixed(1)+'MJ','nodes',last.s.nodes,'rel',last.s.rel.toExponential(1),'ms',last.s.ms.toFixed(1));s.pool.push(last.xf)}
 console.log('avg ms',(sum/((T+idle)*60)).toFixed(2),'solver',(ms/((T+idle)*60)).toFixed(2),'rapier',(mp/((T+idle)*60)).toFixed(2),'max',mx.toFixed(1),JSON.stringify(evc));}
if(process.argv[5]){const b=s;let top=0;}

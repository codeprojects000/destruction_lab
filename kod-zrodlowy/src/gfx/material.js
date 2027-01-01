// Über-materiał PBR oparty na skanach (Base Color, Normal, Roughness, AO, wysokość): beton, stal, asfalt, elewacje z głębią okien,
// lakier samochodowy z warstwą bezbarwną, zużycie i zabrudzenia, wilgoć i śnieg, perspektywa atmosferyczna z HDRI, cienie PCSS + dalekie.
import * as THREE from 'three';
export const TW = 2048, MAXS = 14000, TH = Math.ceil(MAXS * 4 / TW);
const v = x => ({ value: x });
export const U = {
  tX: v(null), tS: v(null), tC: v(null), tN: v(null), tH: v(null), tCar: v(null), uA: v(1), uLab: v(0), uNight: v(0), uWet: v(0), uSnow: v(0), uOv: v(0), uTime: v(0), uPaint: v(new THREE.Color(.3, .33, .36)), uClad: v(new THREE.Color(.35, .4, .45)), uLed: v(new THREE.Color(1, .35, .05)),
  uLamps: v(Array.from({ length: 16 }, () => new THREE.Vector4(0, -999, 0, 0))), uDust: v(new THREE.Vector4(0, 0, 1, 0)), uSunSize: v(1), uPcss: v(1), uPN: v(new THREE.Vector2(10, 18)),
  skA: v(null), skB: v(null), uSkA: v(new THREE.Vector4(17, 1, 0, 0)), uSkB: v(new THREE.Vector4(7, 1, 0, 0)), uSkT: v(new THREE.Vector4(1, 1, 1, 0)), uSunD: v(new THREE.Vector3(0, 1, 0)), uSunK: v(new THREE.Color(1, 1, 1)), uFogD: v(.001), uNightC: v(new THREE.Color(0, 0, 0)),
  uLtg: v(new THREE.Vector4(0, 1, 0, 0)), uOut: v(0), tNz: v(null), tFar: v(null), tGm: v(null), uGmS: v(1 / 260), uFlash: v(Array.from({ length: 4 }, () => new THREE.Vector4(0, -999, 0, 0))), uRainK: v(0), uWl: v(-999), uRip: v(Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, -1e4, 0))), uTS: v(0), uFarM: v(new THREE.Matrix4()), uFarOn: v(0), uDetail: v(1),
};
// niebo HDRI: półkula 4096x1024, c = sRGB(v/(1+v)); wysokość słońca w zdjęciu dopasowana do bieżącej godziny
export const SKY_GLSL = /* glsl */`
uniform sampler2D skA, skB; uniform vec4 uSkA,uSkB,uSkT; uniform vec3 uSunD,uNightC; uniform float uOv; uniform vec4 uLtg;
vec3 skTex(sampler2D t, vec4 p, vec3 d, float lod){ float e=asin(clamp(d.y,0.,1.))*57.29578, sE=asin(clamp(uSunD.y,0.02,1.))*57.29578, eT=p.x, es=clamp(sE,eT*.55,min(eT*1.8,70.)); float e2=e<es?e*eT/es:eT+(e-es)*(90.-eT)/(90.-es); float u=.5+(atan(d.z,d.x)-atan(uSunD.z,uSunD.x))*.1591549; vec3 c=textureLod(t,vec2(u,1.-pow(e2/90.,.7407)),lod).rgb; c=pow(c,vec3(2.2)); return c/(1.02-min(c,vec3(.985)))*p.y; }
vec3 skyCol(vec3 d, float lod){ vec3 q=vec3(d.x,max(d.y,.0),d.z); q=normalize(q+vec3(0.,.001,0.)); vec3 a=skTex(skA,uSkA,q,lod); if(uSkT.w>.003) a=mix(a,skTex(skB,uSkB,q,lod),uSkT.w); vec3 fl=vec3(0.); if(uLtg.w>.002) fl=vec3(.56,.68,1.)*uLtg.w*(.09+.55*pow(dot(q,uLtg.xyz)*.5+.5,7.)+1.1*pow(max(dot(q,uLtg.xyz),0.),26.))*(.25+.9*min(dot(a,vec3(.33)),1.2)); a*=uSkT.rgb; float g=dot(a,vec3(.3,.5,.2)); a=mix(a,vec3(.97,1.,1.04)*g,uOv*.82); return a+uNightC*(1.35-.6*q.y)+fl; }
`;
export const FOG_GLSL = /* glsl */`
uniform float uFogD; uniform vec3 uSunK;
vec3 aerial(vec3 col, vec3 wp){ vec3 d=wp-cameraPosition; float L=length(d); d/=max(L,.001); float hf=exp(-max(cameraPosition.y+d.y*L*.5,0.)*.0042); float od=L*uFogD*hf; od=max(0.,od-.02); vec3 T=exp(-od*vec3(.86,1.,1.16)); vec3 hz=mix(skyCol(vec3(d.x,.07,d.z),5.),vec3(dot(skyCol(vec3(d.x,.07,d.z),6.),vec3(.33))),.35); float mu=max(dot(d,uSunD),0.); vec3 inS=hz*(.80+.25*(1.-exp(-od)))+uSunK*(.045*pow(mu,5.)+.10*pow(mu,40.)); return col*T+inS*(1.-T); }
`;
export const WAVE = /* glsl */`
uniform vec4 uRip[12]; uniform float uTS,uWl;
float wh2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 wnd(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*f*(f*(f*6.-15.)+10.), du=30.*f*f*(f*(f-2.)+1.); float a=wh2(i), b=wh2(i+vec2(1.,0.)), c=wh2(i+vec2(0.,1.)), d=wh2(i+1.); return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y, du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx)); }
float wn2(vec2 p){ return wnd(p).x*.6+wnd(p*2.3+7.).x*.4; }
vec2 waves(vec2 p, float d){ vec2 e=vec2(0.); float f=.30, A=.078; mat2 R=mat2(.88,.475,-.475,.88); vec2 q=p; for(int i=0;i<6;i++){ float fd=1.-smoothstep(.10,.60,d*f*.0030); if(fd<=0.) break; vec2 s=q*f*vec2(1.,1.7)+vec2(uTime*(.35+.22*float(i)),uTime*.13*float(i)); e+=wnd(s).yz*vec2(1.,1.7)*A*fd; q=R*q; f*=1.93; A*=.80; } e*=.55+.6*wnd(p*.013+uTime*.01).x; for(int i=0;i<12;i++){ float t=uTS-uRip[i].z; if(t<0.||t>14.||uRip[i].w<=0.) continue; vec2 v=p-uRip[i].xy; float r=length(v), c=2.2+uRip[i].w*.5, k=r-t*c; e+=v/max(r,.1)*sin(k*2.1)*exp(-k*k*.10)*uRip[i].w*.10*exp(-t*.28)*smoothstep(0.,1.5,r); } return e; }
float foam(vec2 p){ float o=0.; for(int i=0;i<12;i++){ float t=uTS-uRip[i].z; if(t<0.||t>16.||uRip[i].w<=0.) continue; float r=length(p-uRip[i].xy), R=uRip[i].w*(1.1+.9*sqrt(t)); o=max(o,smoothstep(R,R*.25,r+R*.35*(wn2(p*.7)-.5))*exp(-t*.20)); } if(o<.01) return 0.; float n=wn2(p*1.6+uTime*.1)*.6+wn2(p*4.7)*.4; return smoothstep(1.-o*.95,1.15-o*.55,n+.18); }
`;
export const CRUSH = /* glsl */`
vec3 crush(vec3 p, vec3 H, float d, float w, float sd){ if(d<.03) return p; float az=(mod(w,256.)/255.-.5)*6.28319, y=floor(w/256.)/63.*2.-1.; vec3 D=normalize(vec3(cos(az)*sqrt(max(0.,1.-y*y)),y,sin(az)*sqrt(max(0.,1.-y*y)))+1e-4); float e=dot(abs(D),H), s=clamp(dot(p,D)/e,-1.,1.); float k=smoothstep(-.05,1.,s); vec3 q=p*2.6+sd*17.; vec3 n=vec3(sin(q.x*1.7+q.z*2.3)+sin(q.y*4.1+q.x*3.),sin(q.z*2.9+q.x*1.3)+sin(q.x*5.3+q.y),sin(q.y*3.7+q.z*1.9)+sin(q.z*4.7+q.x*2.))*.5; float am=d*min(e,1.1)*mix(.62,.86,smoothstep(.4,.9,D.y)); p-=D*k*am*(.80+.20*n.x); p+=n*d*(.035+.11*k); if(D.y>.4) p.xz*=1.+.06*d*k; return p; }
`;
export const SLOT_VERT = /* glsl */`
attribute float aSlot; uniform highp sampler2D tX, tS; uniform float uA;
vec4 rdX(int s,int k){ int i=s*4+k; return texelFetch(tX, ivec2(i%${TW}, i/${TW}), 0); }
vec4 rdS(int s,int k){ int i=s*2+k; return texelFetch(tS, ivec2(i%${TW}, i/${TW}), 0); }
vec3 qr(vec4 q, vec3 v){ vec3 t=2.0*cross(q.xyz,v); return v+q.w*t+cross(q.xyz,t); }
`;
const FDECL = /* glsl */`
flat varying int vMat; varying vec3 vLP; varying vec3 vLN; flat varying vec4 vQ; flat varying vec4 vD; varying vec3 vWP; flat varying vec4 vE; varying vec3 vLV; varying vec4 vUV;
#ifdef CAR
varying vec4 vCC; varying vec4 vCP; flat varying vec3 vCT;
uniform highp sampler2DArray tCar;
#endif
uniform highp sampler2DArray tC,tN,tH; uniform float uLab,uNight,uWet,uSnow,uTime,uDetail; uniform vec3 uPaint,uClad,uLed; uniform vec4 uLamps[16]; uniform vec4 uDust;
float gCoat=0., gSsr=0., gAO=1.; vec3 gCoatN=vec3(0.,1.,0.);
vec3 qr(vec4 q, vec3 v){ vec3 t=2.0*cross(q.xyz,v); return v+q.w*t+cross(q.xyz,t); }
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
// szum wartościowy z tablicy: jeden odczyt = cztery węzły siatki (wersja liczona w shaderze kompilowała się w Direct3D pół minuty)
uniform highp sampler2D tNz;
float vn(vec2 p){ vec2 i=floor(p), f=p-i; f=f*f*(3.-2.*f); vec4 t=texelFetch(tNz,ivec2(i)&255,0); vec2 m=mix(t.xz,t.yw,f.x); return mix(m.x,m.y,f.y); }
float fb(vec2 p){ return vn(p)*.55+vn(p*2.1+7.)*.28+vn(p*4.3+3.)*.17; }
vec3 heat(float t){ t=clamp(t,0.,1.); return t<.25?mix(vec3(.03,.09,.45),vec3(.02,.45,.75),t*4.):t<.5?mix(vec3(.02,.45,.75),vec3(.08,.72,.28),(t-.25)*4.):t<.75?mix(vec3(.08,.72,.28),vec3(1.,.78,.05),(t-.5)*4.):mix(vec3(1.,.78,.05),vec3(.95,.06,.02),(t-.75)*4.); }
// sieć miejska: gaśnięcie kwartałami od miejsca katastrofy, z krótkim migotaniem
uniform float uOut; float grid(vec2 p){ if(uOut<=0.) return 1.; vec2 c=floor(p/58.); float k=uOut-length((c+.5)*58.)-h21(c+11.)*70.; return k<0.?1.:k<26.?step(.45,fract(k*.23))*.7:0.; }
uniform sampler2D tGm; uniform float uGmS,uRainK; uniform vec4 uFlash[4];
vec4 gmap(vec3 p){ vec2 q=p.xz*uGmS+.5; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.) return vec4(0.); return texture(tGm,q); }
vec2 ch2(vec2 p){ return vec2(texelFetch(tNz,ivec2(p)&255,0).x,texelFetch(tNz,(ivec2(p)+ivec2(97,41))&255,0).x); }
// odległość od krawędzi komórek Voronoi z lekko zaburzoną dziedziną: łamane, kanciaste rysy
float ridge(vec2 p){ p+=(vec2(vn(p*3.1),vn(p*3.3+8.))-.5)*.34+(vec2(vn(p*9.),vn(p*9.7+8.))-.5)*.09; vec2 n=floor(p), f=fract(p), mr=vec2(0.), mg=vec2(0.); float md=9.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), r=g+ch2(n+g)-f; float d=dot(r,r); if(d<md){ md=d; mr=r; mg=g; } } md=9.; for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec2 g=mg+vec2(x,y), r=g+ch2(n+g)-f; if(dot(mr-r,mr-r)>.00001) md=min(md,dot(.5*(mr+r),normalize(r-mr))); } return md; }
// siatka rys: szerokość i zasięg rosną z uszkodzeniem; x = linia rysy, y = odprysk otuliny
vec2 cracks(vec2 p, float d, float sd){ float reg=smoothstep(1.02-d*.95,1.12-d*.55,fb(p*.42+sd*31.)+.12); float br=.25+.75*vn(p*1.7+sd*5.), w=(.0015+.0075*d)*br, c=ridge(p*.62+sd*13.); float px=fwidth(c)+1e-4; float l=(1.-smoothstep(w,w+px*1.3,c))*reg*clamp(w/px*2.2,.12,1.); float sp=smoothstep(1.16-d*.62,1.22-d*.62,fb(p*1.15+sd*7.)+.10+.25*l); return vec2(l,sp); }
vec2 plane2(vec3 p, vec3 n){ vec3 a=abs(n); return a.x>a.y&&a.x>a.z?p.zy:a.y>a.z?p.xz:p.xy; }
// szkło: pęknięcia promieniste od punktu uderzenia
float webGl(vec2 p, float d, float id){ vec2 c=vec2(h11(id*3.3)-.5,h11(id*5.9)-.5)*2.2, q=p-c; float R=length(q), an=atan(q.y,q.x)*1.9099+.35*vn(q*3.+id); float sp=abs(fract(an)-.5), rg=abs(fract(R*2.1+.5*vn(vec2(an*2.,id)))-.5); float w=.012/(R+.12)+.004; float l=max(smoothstep(w+fwidth(an)*1.2,w*.4,sp),smoothstep(.035+fwidth(R)*2.2,.01,rg)*step(.35,h21(vec2(floor(an),floor(R*2.1)+id)))); return l*smoothstep(d*4.6,d*1.6,R); }
// krople deszczu na lakierze i szybach: x,y = odchylenie normalnej, z = maska
vec3 drops(vec2 p, float t){ vec3 o=vec3(0.); for(int k=0;k<2;k++){ float s=k==0?26.:11.; vec2 q=p*s; float col=floor(q.x), fl=k==1?t*(.5+1.3*h11(col+3.)):0.; q.y+=fl; vec2 id=floor(q), f=fract(q)-.5; float h=h21(id+float(k)*17.); if(h>.52){ vec2 c=(vec2(h11(h*91.),h11(h*37.))-.5)*.5; vec2 e=f-c; e.y*=k==1?.55:1.; float r=.12+.20*h11(h*53.), l=length(e); float m=smoothstep(r,r*.7,l); if(m>.01){ o.xy+=e/r*m*.55; o.z=max(o.z,m); } } } return o; }
struct Sm{ vec3 c; vec3 n; float r; float a; float h; };
// jedna dominująca płaszczyzna rzutu + pochodne analityczne: 3 odczyty zamiast 9, ostre krawędzie brył
Sm scan(float l, vec3 p, vec3 n, float m){ vec3 a=abs(n); p/=m; vec3 dx=dFdx(p), dy=dFdy(p); vec2 q,gx,gy; int ax=a.x>a.y&&a.x>a.z?0:a.y>a.z?1:2; if(ax==0){ q=p.zy; gx=dx.zy; gy=dy.zy; } else if(ax==1){ q=p.xz; gx=dx.xz; gy=dy.xz; } else { q=p.xy; gx=dx.xy; gy=dy.xy; } q.y=-q.y; gx.y=-gx.y; gy.y=-gy.y;
  Sm s; s.c=textureGrad(tC,vec3(q,l),gx,gy).rgb; vec3 t=textureGrad(tN,vec3(q,l),gx,gy).rgb; vec4 h=textureGrad(tH,vec3(q,l),gx,gy); vec2 k=t.rg*2.-1.; s.r=t.b; s.a=h.r; s.h=h.g; s.n=ax==0?vec3(0.,k.y,k.x):ax==1?vec3(k.x,0.,-k.y):vec3(k.x,k.y,0.); return s; }
vec3 room(vec3 uvw, vec3 rd, vec3 sz, float id, float lit){
  vec3 q=uvw*sz, t=(step(0.,rd)*sz-q)/rd; t=max(t,0.); float d=min(t.x,min(t.y,t.z)); vec3 h=q+rd*d; vec3 c; float k=h11(id*7.3), k2=h11(id*3.7);
  if(d==t.y){ if(rd.y>0.){ vec2 g=abs(fract(h.xz*vec2(.42,.55))-.5); c=vec3(.52)+vec3(1.,.95,.85)*2.4*lit*step(g.x,.30)*step(g.y,.06); } else c=mix(vec3(.16,.12,.09),vec3(.22,.21,.20),k); }
  else if(d==t.z){ c=mix(vec3(.50,.46,.40),vec3(.30,.36,.40),k); float fx=fract(h.x*.55+k*3.); c=mix(c,vec3(.10,.08,.07)*(.7+k),step(.2,fx)*step(h.y,sz.y*(.35+.2*h11(floor(h.x*.55+k*3.)+id)))); float dr=step(abs(h.x-sz.x*k2),.45)*step(h.y,2.1); c=mix(c,vec3(.23,.15,.10),dr); }
  else c=mix(vec3(.46,.43,.39),vec3(.50,.43,.33),k);
  float ds=smoothstep(sz.y*.42,sz.y*.30,h.y)*step(.25,k2)*step(1.,h.z); if(d!=t.z&&d!=t.x) c*=1.-.3*ds; return c*exp(-d*.075); }
// zacieki pod krawędziami i zabrudzenia przy podstawie
float grime(vec3 p, vec3 n, float sd){ float side=1.-smoothstep(.35,.7,abs(n.y)); vec2 q=abs(n.x)>abs(n.z)?p.zy:p.xy; float s=fb(vec2(q.x*1.5+sd*19.+.25*vn(q*.8),q.y*.13))*.7+fb(q*.55+sd*7.)*.5; return side*smoothstep(.56,1.0,s)*.8; }
float gRgh,gMet; vec3 gCol,gEm,gN;
uniform vec3 uSunD; uniform float gDummy;
void put(Sm s, vec3 tint, float bump, float rk, float met){ gCol=s.c*tint; gN=s.n*bump; gRgh=clamp(s.r*rk,.05,1.); gMet=met; gAO=s.a; }
const vec3 PAL[12]=vec3[12](vec3(.62,.63,.64),vec3(.022,.024,.027),vec3(.30,.012,.014),vec3(.74,.74,.72),vec3(.016,.045,.14),vec3(.17,.18,.19),vec3(.36,.37,.385),vec3(.045,.05,.055),vec3(.60,.61,.60),vec3(.05,.085,.07),vec3(.34,.30,.25),vec3(.10,.115,.14));
`;
const FACADE = /* glsl */`
// elewacja: prawdziwa głębia okien (promień ↔ ościeże), ramy, rolety, wnętrza, odbicia szyb, cień słońca w ościeżu
void facade(int ty, vec4 uv, vec3 vt, vec3 st, float sd, float camD, inout float sun){
  vec2 cs=uv.zw; float se=floor(sd*9973.); vec2 fl=floor(uv.xy), f=fract(uv.xy); vec4 w=vec4(.28,.72,.20,.80); float D=.22, fr=.055; vec2 mu=vec2(2.,1.); float lay=10., tile=4.; vec3 tn; float tr=1.; vec3 frC=vec3(.70,.69,.66); float gl=1.; float h=h11(se*.37), h2=h11(se*.71);
  vec3 plas=h<.16?vec3(1.35,.98,.62):h<.32?vec3(1.05,.72,.52):h<.48?vec3(1.32,1.24,1.08):h<.62?vec3(.78,.84,.86):h<.76?vec3(1.12,.92,.70):h<.88?vec3(.92,.98,.82):vec3(1.38,1.32,1.22); plas*=.62; tn=plas;
  if(ty==0){ w=vec4(.30,.70,.17,.80); }
  else if(ty==1){ lay=7.; tile=1.9; tn=h<.5?vec3(1.):h<.8?vec3(1.25,1.05,.9):vec3(.62,.55,.54); w=vec4(.29,.71,.20,.79); frC=h2<.5?vec3(.62):vec3(.06,.07,.075); }
  else if(ty==2){ lay=1.; tile=4.4; tn=mix(vec3(1.1,1.08,1.02),plas*2.1,.45); w=mod(fl.x,3.)<1.?vec4(.36,.66,.42,.82):vec4(.17,.83,.30,.82); D=.14; mu=vec2(3.,1.); }
  else if(ty==3){ lay=h<.5?1.:10.; tile=4.; tn=h<.5?vec3(1.25,1.22,1.15):vec3(.40,.41,.43); w=vec4(.0,1.,.34,.93); D=.18; mu=vec2(1.,1.); fr=.035; frC=vec3(.09,.095,.10); }
  else if(ty==4){ lay=4.; tile=3.; tn=vec3(.20,.24,.27)*(.6+h); w=vec4(.0,1.,.20,1.); D=.05; mu=vec2(1.,1.); fr=.035; frC=vec3(.16,.17,.18); gl=1.4; }
  else if(ty==5){ lay=7.; tile=1.9; tn=vec3(.85,.72,.68); w=vec4(.10,.90,.15,.88); D=.30; mu=vec2(5.,5.); fr=.028; frC=vec3(.05,.055,.055); }
  else if(ty==6){ lay=h<.45?7.:10.; tile=h<.45?1.9:4.; tn=h<.45?vec3(.42,.40,.41):vec3(1.12,1.10,1.06); float r=h21(fl+se); w=r<.4?vec4(.10,.58,.04,.86):r<.75?vec4(.38,.92,.04,.86):vec4(.22,.80,.32,.86); D=.26; mu=vec2(r<.75?2.:1.,1.); frC=vec3(.045,.048,.05); }
  else { lay=0.; tile=5.; tn=vec3(1.15,1.12,1.05); w=vec4(.13,.87,.05,.94); D=.55; mu=vec2(1.,1.); fr=.045; frC=vec3(.10,.10,.105); }
  vec2 p=f*cs; vec4 W=w*cs.xxyy; bool in_=p.x>W.x&&p.x<W.y&&p.y>W.z&&p.y<W.w; vec3 rd=vec3(-vt.x,-vt.y,max(.04,vt.z)); float fade=smoothstep(330.,130.,camD);
  if(!in_){ Sm s=scan(lay,vec3(uv.x*cs.x+sd*17.,uv.y*cs.y,0.),vec3(0.,0.,1.),tile); put(s,tn,lay==7.?.9:.5,lay==4.?.8:1.05,0.); vec2 e=max(max(W.xz-p,p-W.yw),0.); float dw=length(e);
    if(ty<=1&&dw<.17){ Sm q=scan(10.,vec3(uv.x*cs.x,uv.y*cs.y,0.)*1.3,vec3(0.,0.,1.),2.); put(q,vec3(.92,.89,.83)*(ty==1?.75:.95),.4,1.,0.); gAO*=smoothstep(.0,.03,.17-dw)*.35+.65; }
    if(ty==2){ vec2 j=abs(p-cs*vec2(step(.5,f.x),step(.5,f.y))); float jn=smoothstep(.035,.012,min(j.x,j.y)); gCol*=1.-.72*jn; }
    if(p.y<W.z&&p.x>W.x-.05&&p.x<W.y+.05){ float st2=smoothstep(.0,.25,vn(vec2(p.x*9.+se,uv.y*.6)))*exp(-(W.z-p.y)*1.7); gCol*=1.-.40*st2*h2; if(W.z-p.y<.07&&ty!=3&&ty!=4){ gCol=vec3(.42,.41,.39); gRgh=.6; } }
    float g=grime(vec3(uv.x*cs.x,uv.y*cs.y,0.),vec3(0.,0.,1.),sd); gCol*=1.-.34*g*(.35+h2); gCol*=mix(vec3(.55,.53,.50),vec3(1.),smoothstep(-.1,1.3,uv.y*cs.y+vn(vec2(uv.x*cs.x*1.5,1.))*.8)); return; }
  vec2 q=p+rd.xy/rd.z*D; vec2 sq=st.z>.02?q+st.xy/st.z*D:vec2(-99.); 
  if(q.x<W.x||q.x>W.y||q.y<W.z||q.y>W.w){ float tx=rd.x>0.?(W.y-p.x)/rd.x:(W.x-p.x)/rd.x, tyy=rd.y>0.?(W.w-p.y)/rd.y:(W.z-p.y)/rd.y; bool vx=tx<tyy; float t=min(tx,tyy); float dz=t*rd.z; Sm s=scan(lay==4.?4.:10.,vec3(vx?p.y:p.x,dz,0.)+uv.xyx*3.,vec3(0.,0.,1.),2.2); put(s,tn*(lay==7.?vec3(.9,.8,.75):vec3(.95)),.3,1.,0.); gN=vx?vec3(-sign(rd.x),0.,-.2)*1.6:vec3(0.,-sign(rd.y),-.2)*1.6; gAO*=mix(1.,.45,dz/D); vec2 hp=p+rd.xy*t, s2=st.z>.02?hp+st.xy/st.z*dz:vec2(-9.); sun*=step(W.x,s2.x+.001)*step(s2.x-.001,W.y)*step(W.z,s2.y+.001)*step(s2.y-.001,W.w); return; }
  sun*=smoothstep(-.03,.03,min(min(sq.x-W.x,W.y-sq.x),min(sq.y-W.z,W.w-sq.y)));
  vec2 g=(q-W.xz)/(W.yw-W.xz); vec2 gm=abs(fract(g*mu+.5)-.5)/mu*(W.yw-W.xz); vec2 ed=min(q-W.xz,W.yw-q); float px=fwidth(p.x)+.002; float fm=max(max(smoothstep(fr+px,fr-px*.2,ed.x),smoothstep(fr+px,fr-px*.2,ed.y)),max(mu.x>1.?smoothstep(fr*.6+px,fr*.6-px*.2,gm.x):0.,mu.y>1.?smoothstep(fr*.6+px,fr*.6-px*.2,gm.y):0.)); if(ty==3||ty==4) fm=max(smoothstep(fr+px,fr-px*.2,min(fract(f.x*2.),1.-fract(f.x*2.))*cs.x*.5),smoothstep(fr+px,fr-px*.2,ed.y));
  float id=h21(fl+se*.13)*97.+se; float r1=h11(id*1.7), r2=h11(id*2.9); float lit=step(1.-(.27*uNight+.05),r1)*(.35+.65*h11(id*13.7)); float bh=ty==4||ty==7?0.:r2<.35?0.:r2<.7?(1.-(r2-.35)*2.)*.6:(ty<3?1.:.5)*(r2-.6); 
  vec3 rm=fade>.02?room(vec3(f,0.),rd,vec3(cs,5.5),id,lit):vec3(.18,.16,.14); float bl=step(1.-bh,g.y); vec3 blC=mix(vec3(.62,.59,.52),vec3(.50,.50,.49),h11(id*5.1))*(.82+.18*smoothstep(.2,.5,abs(fract(q.y*14.)-.5))); if(ty<3&&r2>.7){ float cu=smoothstep(.30,.24,min(g.x,1.-g.x)); bl=max(bl*0.,cu); blC=vec3(.66,.63,.58)*(.7+.3*sin(q.x*42.)); }
  float amb=.13*(1.-uNight)+.006; gEm=mix(rm,blC,bl)*(amb+lit*mix(.18,1.25,uNight)*mix(vec3(1.,.72,.42),vec3(.92,.95,1.),step(.72,h11(id*8.1))*step(3.,float(ty)))); gEm=mix(gEm,vec3(0.),fm);
  vec2 wv=vec2(vn(q*1.3+id)-.5,vn(q*1.1+id+9.)-.5)*.020+vec2(h11(id*4.)-.5,h11(id*6.)-.5)*.022; gN=vec3(wv*fade,0.); vec3 gc=ty==4?mix(vec3(.21,.27,.30),vec3(.30,.31,.30),h2):vec3(.115,.13,.135); gCol=mix(gc,frC,fm); gMet=mix(.94,0.,fm); gRgh=mix(.045+.05*vn(q*2.),.45,fm); gAO=mix(.35,1.,fade)*1.; gAO=mix(1.,smoothstep(0.,.35,min(ed.x,ed.y)+.12),.5);
}
`;
const FCOL = /* glsl */`
  float sdv=vE.x; vec3 lN=normalize(vLN+vec3(0.,1e-6,0.)); vec3 em=vec3(0.); float camD=length(cameraPosition-vWP); gEm=vec3(0.); gN=vec3(0.); gCol=vec3(.5); gRgh=.8; gMet=0.; vec3 V=normalize(cameraPosition-vWP); int mt=vMat; float edgeS=1.; float bk=1./(1.+camD*.008); float dmg=vD.z>-1.5?fract(max(vD.y,0.)):0.; 
#ifndef CAR
 if(vD.y>=0.) dmg=max(dmg,smoothstep(.76,1.15,mod(vE.w,10.))*.45);
#endif

#ifdef CAR
  int kd=int(vCP.z*8.+.5); vec3 tx=texture(tCar,vec3(vUV.xy,vCT.x)).rgb; vec3 bc=vCC.rgb*vCC.rgb*tx; gCol=bc; gRgh=vCP.x; gMet=vCP.y; float dirt=smoothstep(.1,-.75,vLP.y/vCT.z)*(.25+.75*fb(vLP.xz*2.7+vLP.yy*3.+sdv*31.)); 
  if(kd==1){ if(vCP.w>.5){ float lum=dot(tx,vec3(.3,.6,.1)); gCol=PAL[int(mod(vCT.y+.5,12.))]*mix(1.,smoothstep(.0,.8,lum),.85); } gCoat=1.; float fk=h21(floor(vLP.xy*900.)+floor(vLP.z*900.)); gMet=.42; gRgh=.36+.10*(fk-.5)*smoothstep(9.,2.,camD); gCoatN=qr(vQ,lN); }
  else if(kd==2){ gCol=vec3(.02,.024,.026); gRgh=.03; gMet=0.; gCoat=1.; gCoatN=qr(vQ,lN); }
  else if(kd==3){ gCol=vec3(.55,.57,.6); gMet=.8; gRgh=.16; gCoat=.9; gCoatN=qr(vQ,lN); em=vec3(1.,.93,.82)*(uNight*2.2+.02); }
  else if(kd==4){ gCol=vec3(.32,.008,.010); gRgh=.25; gCoat=.9; gCoatN=qr(vQ,lN); em=vec3(1.,.03,.02)*(uNight*1.3+.015); }
  else if(kd==5){ gCol=vec3(.60,.20,.02); gRgh=.25; gCoat=.8; gCoatN=qr(vQ,lN); }
  if(dmg>.06){ float cw=smoothstep(.06,.5,dmg); float sc=smoothstep(.70,.76,fb(vec2(vLP.z*2.3+vLP.x*7.,vLP.y*19.+vLP.x*5.)+sdv*7.)+.16*cw); if(kd==1){ gCol=mix(gCol,vec3(.13,.125,.12),sc*cw*.7); gRgh=mix(gRgh,.55,sc*cw); gCoat*=1.-sc*cw*.85; } if(kd==3||kd==4){ em*=step(dmg,.35); gCol*=.5; } if(kd==2){ float wb=webGl(vLP.zy*1.6+vLP.xx,min(1.,dmg*1.5),sdv*31.); gCol=mix(gCol,vec3(.55,.60,.60),wb); gCoat*=1.-wb*.7; gRgh=mix(gRgh,.5,wb); } } gCol=mix(gCol,vec3(.062,.054,.045),dirt*(kd==6?.25:.40)); gRgh=mix(gRgh,.92,dirt*.7); gCoat*=1.-dirt*.8; gMet*=1.-dirt*.8; 
#else
  float gG=mt>=40||mt==14||mt==15||mt==24?0.:grime(vLP,lN,sdv);
  if(mt==0){ Sm s=scan(0.,vLP+sdv*vec3(13.,7.,5.),lN,4.6); put(s,vec3(1.02,1.,.97)*(.86+.22*sdv),.75,1.12,0.); float g=gG; gCol*=1.-.42*g; gCol*=.86+.28*fb(vLP.xz*.23+vLP.yy*.31+sdv*9.); }
  else if(mt==26){ Sm s=scan(1.,vLP+sdv*vec3(13.,0.,5.),lN,4.2); put(s,vec3(1.12,1.09,1.04)*(.86+.2*sdv),.8,1.05,0.); gCol*=1.-.38*gG; }
  else if(mt==1){ Sm s=scan(2.,vLP+sdv*11.,lN,1.5); put(s,vec3(1.),1.7,1.25,0.); gCol=mix(gCol,vec3(dot(gCol,vec3(.33)))*vec3(1.08,1.05,1.),.72)*1.22; gCol*=.66+.55*s.h; gAO*=.55+.45*s.h; }
  else if(mt==2||mt==16||mt==27){ vec3 pc=mt==16?vec3(.72,.42,.03):mt==27?vec3(.62,.62,.60):uPaint; Sm s=scan(4.,vLP+sdv*7.,lN,2.6); Sm r=scan(5.,vLP+sdv*3.,lN,1.9); float ch=fb(vLP.xy*6.5+vLP.zz*5.1+sdv*23.), zo=fb(vLP.yy*.45+vLP.xz*.6+sdv*11.); float sk=smoothstep(.50,.95,fb(vec2(dot(vLP.xz,vec2(1.))*9.+sdv*7.,vLP.y*.55+sdv*3.))); float m=smoothstep(.70,.80,ch*.62+r.h*.24+zo*.16)*.85; m=max(m,sk*smoothstep(.52,.75,zo)*.42); put(s,vec3(1.),.35,.95,0.); gCol=pc*(.70+.75*s.c.g)*(.92+.16*sdv); gRgh=clamp(.40+(s.r-.42)*.6,.22,.8); gCol=mix(gCol,r.c*vec3(1.,.82,.7),m); gN=mix(gN,r.n*1.1,m); gRgh=mix(gRgh,.92,m); gCol*=1.-.35*gG; }
  else if(mt==3){ Sm s=scan(6.,vLP+sdv*5.,lN,1.4); put(s,vec3(1.02),.4,1.25,.88); float g=gG*.7+.25*fb(vLP.xy*2.+vLP.zz*1.7); gCol*=1.-.4*g; gRgh=clamp(gRgh+.28*g,.2,.9); gMet*=1.-.35*g; }
  else if(mt==4){ Sm s=scan(3.,vLP+sdv*3.,lN,5.); put(s,vec3(.92,.92,.94),.9,1.12,0.); gCol*=.78+.4*fb(vWP.xz*.12); }
  else if(mt==24){ // jezdnia: koleiny, ślady opon, plamy oleju, łaty i oznakowanie
    Sm s=scan(3.,vWP,vec3(0.,1.,0.),6.2); float u=vUV.x,a=vUV.y,hw=vUV.z; put(s,vec3(.82,.82,.84),1.,1.15,0.); float mac=fb(vWP.xz*.07), pt=step(.74,h21(floor(vec2(u*.33+7.,a*.085+sdv*50.))))*step(.0,hw); gCol*=.80+.42*mac; gCol*=mix(1.,.70,pt); gRgh=mix(gRgh,gRgh*.92,pt);
    float ln=hw>4.?2.75:0.; float du=abs(abs(u)-ln); float tr=exp(-pow((du-.82)/.24,2.))*(.55+.6*fb(vec2(u*3.,a*.11))); gCol*=1.-.30*tr; gRgh*=1.-.16*tr; float oil=exp(-pow(du/.32,2.))*smoothstep(.45,.8,fb(vec2(u*2.,a*.35)+sdv*9.)); gCol*=1.-.42*oil; gRgh=mix(gRgh,.42,oil*.5);
    float sk=smoothstep(.10,.03,abs(du-.80-.12*sin(a*.05+sdv*40.)))*smoothstep(.60,.72,vn(vec2(a*.045+sdv*70.,sign(u)*3.)))*(.6+.4*vn(vec2(a*5.,u*9.))); gCol*=1.-.55*sk; 
    float eg=smoothstep(hw-.9,hw,abs(u)); gCol=mix(gCol,vec3(.115,.105,.09)*(.6+s.h),eg*.55*fb(vWP.xz*.8+3.));
    float mk=0.; if(vUV.w>.5){ mk=smoothstep(.085,.065,abs(u))*step(fract(a/9.),.44); mk=max(mk,smoothstep(.075,.055,abs(abs(u)-hw+.35))); } float we=smoothstep(.28,.62,s.h*.55+fb(vWP.xz*1.7)*.75-.25*tr); mk*=we; gCol=mix(gCol,vec3(.58,.575,.54)*(.75+.35*s.h),mk); gRgh=mix(gRgh,.62,mk); }
  else if(mt==10||mt==23){ if(mt==23){ Sm s=scan(3.,vWP,vec3(0.,1.,0.),6.2); float we=smoothstep(.22,.55,s.h*.5+fb(vWP.xz*1.4)*.8-.12); put(s,vec3(.82),.8,1.1,0.); gCol=mix(gCol,vec3(.60,.595,.56)*(.7+.4*s.h),we); gRgh=mix(gRgh,.6,we); } else { Sm s=scan(10.,vLP+sdv*3.,lN,2.); put(s,vec3(1.25),.2,.75,0.); gCol*=1.-.25*gG; } }
  else if(mt==5){ // szyby wieżowca: pomieszczenia i odbicia
    vec3 L=normalize(vLV); bool win=abs(lN.z)>.5; if(win){ vec3 rd=vec3(-L.x,-L.y,max(.06,abs(L.z))); vec2 cell=vE.yz; float id=sdv*91.7+floor(vD.w); vec3 uvw=vec3(vLP.xy/cell+.5,0.); float on=step(h11(id*3.1),(.10+.42*h11(floor(vD.w*.13)+3.7))*uNight+.05)*(.35+.65*h11(id*7.9)); vec3 rm=room(uvw,rd,vec3(cell,6.),id,on); float bh=h11(id*5.7); bh=bh<.45?0.:(bh-.45)*1.1; float bl=step(1.-bh,uvw.y); vec3 blc=vec3(.55,.54,.51)*(.8+.2*smoothstep(.15,.5,abs(fract(vLP.y*13.)-.5))); em=mix(rm,blc,bl)*(.12*(1.-uNight)+.006+on*mix(.16,.52,uNight)*mix(vec3(1.,.80,.55),vec3(.88,.96,1.),step(.62,h11(id*5.3)))); vec2 wv=vec2(vn(vLP.xy*.9+id)-.5,vn(vLP.xy*.8+id+5.)-.5)*.014+(vec2(h11(floor(vLP.x*.52+99.)+id),h11(floor(vLP.x*.52+31.)+id*2.))-.5)*.017; gN=vec3(wv,0.); } gCol=vec3(.19,.235,.245); gRgh=.045; gMet=.95; if(win&&dmg>.03){ float wb=webGl(vLP.xy,dmg*1.6,sdv*77.); gCol=mix(gCol,vec3(.62,.68,.68),wb*.85); gMet*=1.-.8*wb; gRgh=mix(gRgh,.4,wb); gN.xy+=(vec2(h21(floor(vLP.xy*4.+sdv*9.)),h21(floor(vLP.xy*4.+3.+sdv*5.)))-.5)*.05*dmg; } float dr=gG*.35; gCol=mix(gCol,vec3(.16,.15,.13),dr*.30); gRgh+=dr*.12; }
  else if(mt==6){ Sm s=scan(4.,vLP+sdv*9.,lN,3.2); Sm r=scan(5.,vLP+sdv*5.,lN,2.2); put(s,vec3(1.),.25,1.,.0); gCol=uClad*(.72+.6*s.c.g)*(.9+.2*sdv); gRgh=clamp(.36+(s.r-.42)*.5,.25,.75); gMet=.12; float g=gG; gCol*=1.-.42*g; float m=smoothstep(.74,.86,fb(vLP.xy*4.3+vLP.zz*4.7+sdv*17.)*.52+r.h*.22+g*.30+.22*smoothstep(.45,.8,fb(vLP.xy*.5+sdv*5.)))*.8; gCol=mix(gCol,r.c*vec3(.95,.72,.58),m); gRgh=mix(gRgh,.9,m); gMet*=1.-m; }
  else if(mt==7){ Sm s=scan(3.,vLP*2.,lN,1.4); put(s,vec3(.20),.5,1.,0.); }
  else if(mt==8){ gCol=vec3(.75); gRgh=.35; em=vec3(1.,.80,.55)*(.10+8.*uNight); }
  else if(mt==9){ Sm s=scan(7.,vLP,lN,1.9); put(s,vec3(1.),.9,1.05,0.); gCol*=1.-.35*gG; }
  else if(mt==11){ gCol=vec3(.10,.115,.12); gRgh=.05; gMet=.93; gN=vec3(vn(vLP.xy*1.5)-.5,vn(vLP.xy*1.3+4.)-.5,vn(vLP.zy*1.3+4.)-.5)*.012; float d=gG; gCol=mix(gCol,vec3(.15,.14,.12),d*.4); gRgh+=d*.25; em=vec3(1.,.8,.55)*uNight*.10; }
  else if(mt==12){ Sm s=scan(5.,vLP*3.,lN,1.); put(s,vec3(.85,.62,.48),1.,1.2,.2); }
  else if(mt==13){ Sm s=scan(4.,vLP+sdv*9.,lN,3.); vec3 pc=sdv<.2?vec3(.26,.06,.03):sdv<.4?vec3(.03,.10,.20):sdv<.6?vec3(.05,.15,.10):sdv<.8?vec3(.50,.28,.03):vec3(.34,.35,.35); Sm r=scan(5.,vLP+sdv*3.,lN,1.9); float m=smoothstep(.66,.78,fb(vLP.xy*4.6+vLP.zz*4.2+sdv*23.)*.58+r.h*.22+.24*smoothstep(.4,.8,fb(vLP.xy*.7+sdv*9.)))*.85; put(s,vec3(1.),.4,1.,0.); gCol=pc*(.7+.7*s.c.g); gRgh=.5; gCol=mix(gCol,r.c*vec3(1.,.8,.68),m); gRgh=mix(gRgh,.9,m); gCol*=1.-.4*gG; }
  else if(mt==14){ Sm s=scan(9.,vWP,vec3(0.,1.,0.),3.4), g=scan(11.,vWP,vec3(0.,1.,0.),2.8); float k=fb(vWP.xz*.09), b=smoothstep(.62,.80,fb(vWP.xz*.33+5.)*.8+(1.-s.h)*.25); put(s,mix(vec3(.62,.80,.55),vec3(1.05,.95,.62),k),1.1,1.3,0.); gCol=mix(gCol,g.c*.9,b*.75); gCol*=.72+.42*fb(vWP.xz*.9); gAO*=.6+.4*s.h; }
  else if(mt==15){ Sm s=scan(8.,vWP,vec3(0.,1.,0.),4.4); put(s,vec3(.80,.79,.77),.38,1.05,0.); float k=fb(vWP.xz*.16); gCol*=.74+.44*k; vec2 tl=floor(vWP.xz/1.1); float th=h21(tl+3.); gCol*=th>.988?1.32:th<.03?.70:.95+.10*th; vec2 bd=abs(fract(vWP.xz/13.2+.5)-.5)*13.2; float sb=step(min(bd.x,bd.y),.36); if(sb>.5){ Sm q=scan(12.,vWP,vec3(0.,1.,0.),2.1); put(q,vec3(.62,.62,.64),1.,1.05,0.); gCol*=.8+.4*k; } float ph=h21(floor(vWP.xz/vec2(6.6,4.4))+9.); if(ph>.965){ vec2 pq=fract(vWP.xz/vec2(6.6,4.4)); float e=min(min(pq.x,1.-pq.x)*6.6,min(pq.y,1.-pq.y)*4.4)-1.0-.35*fb(vWP.xz*.9); if(e>0.){ Sm q=scan(3.,vWP,vec3(0.,1.,0.),4.); put(q,vec3(.70),.9,1.1,0.); gCol*=smoothstep(.0,.06,e)*.4+.6; } } float ol=smoothstep(.71,.84,fb(vWP.xz*.31+31.)); gCol*=1.-.42*ol; gRgh=mix(gRgh,.45,ol*.6); float wd=smoothstep(.74,.80,fb(vWP.xz*.21+17.))*smoothstep(.55,.35,s.h); gCol=mix(gCol,vec3(.055,.075,.022),wd*.75); float st=smoothstep(.66,.80,fb(vWP.xz*.7+11.)); gCol*=1.-.30*st; float gum=step(.985,h21(floor(vWP.xz*3.)))*smoothstep(.09,.05,length(fract(vWP.xz*3.)-.5)*.33); gCol*=1.-.4*gum; }
  else if(mt==28){ vec3 cp=vWP; if(lN.y<.95) cp.x*=1.41; Sm s=scan(12.,cp,vec3(0.,1.,0.),3.); put(s,vec3(1.5,1.46,1.38),1.,1.1,0.); gCol*=.8+.35*fb(vWP.xz*.2); if(vWP.y<-.4){ float hw=vWP.y+12.5; float al=smoothstep(2.6,.2,hw+1.4*(fb(vWP.xz*.5)-.5)), ms=smoothstep(.52,.72,fb(vWP.xz*.23+4.)*.75+(1.-s.h)*.35); gCol=mix(gCol*.78,vec3(.045,.060,.022)*(.6+s.h),clamp(al*.85+ms*.6,0.,.92)); gCol*=1.-.45*smoothstep(1.1,.0,hw); gRgh=mix(gRgh,.32,smoothstep(1.2,.1,hw)); } }
  else if(mt==32){ float k=fb(vWP.xz*.011), t=fb(vWP.xz*.09+vWP.yy*.05), t2=vn(vWP.xz*.31); gCol=mix(mix(vec3(.030,.052,.018),vec3(.062,.082,.030),k),vec3(.135,.130,.060),smoothstep(.60,.72,k)*.8)*(.45+.85*t)*(.7+.6*t2); gRgh=1.; gAO=.55+.45*t; }
  else if(mt==25){ Sm s=scan(3.,vLP+sdv*9.,lN,4.); put(s,vec3(1.05,1.02,.98)*(.6+.7*sdv),.6,1.1,0.); gCol*=.62+.7*fb(vLP.xz*.22+sdv*11.); float pw=smoothstep(.62,.70,fb(vLP.xz*.11+sdv*5.)); gRgh=mix(gRgh,.35,pw*.6); gCol*=1.-.35*pw; }
  else if(mt==17){ gCol=vec3(.35,.012,.012); gRgh=.3; em=vec3(1.,.04,.02)*(.12+6.*uNight); }
  else if(mt==18){ gCol=vec3(.08); gRgh=.3; em=uLed*(1.4+5.*uNight); }
  else if(mt==19){ float h=h11(floor(sdv*9973.)*.37); Sm s=scan(h<.45?7.:10.,vLP+sdv*7.,lN,h<.45?1.9:4.); put(s,h<.45?vec3(.92,.85,.80):vec3(.66,.63,.57),.6,1.05,0.); gCol*=1.-.45*gG; }
  else if(mt==21){ Sm s=scan(6.,vLP*2.,lN,1.); put(s,vec3(1.15),.3,1.2,.3); }
  else if(mt==22){ Sm s=scan(13.,vLP.yxz+sdv*3.,lN.yxz,1.5); put(s,vec3(.92,.86,.80)*(.7+.5*sdv),1.,1.05,0.); gN=gN.yxz; gCol*=1.-.35*gG; }
  else if(mt==29){ Sm s=scan(11.,vWP,vec3(0.,1.,0.),3.2); put(s,vec3(1.05),1.2,1.1,0.); gCol*=.75+.4*fb(vWP.xz*.15); }
  else if(mt==31){ Sm s=scan(10.,vLP,lN,2.); float q=fract(sdv*7.); vec3 pc=q<.2?vec3(.30,.045,.035):q<.4?vec3(.05,.11,.22):q<.55?vec3(.06,.17,.12):q<.7?vec3(.58,.55,.48):q<.85?vec3(.52,.33,.07):vec3(.10,.11,.12); put(s,pc*1.35,.2,.7,0.); em=gCol*uNight*1.6; }
  else if(mt>=40&&mt<=48){ vec3 T=normalize(vec3(lN.z,0.,-lN.x)); vec3 vt=vec3(dot(V,T),V.y,dot(V,lN)), st=vec3(dot(uSunD,T),uSunD.y,dot(uSunD,lN)); float sun=1.; 
    if(mt==48){ vec2 cs=vUV.zw, f=fract(vUV.xy), p=f*cs; float id=floor(vUV.x)*3.1+floor(sdv*997.); float sb=step(cs.y-.75,p.y); vec3 rd=vec3(-vt.x,-vt.y,max(.05,vt.z)); if(sb>.5){ float hp=h11(id); vec3 pc=hp<.16?vec3(.035,.038,.042):hp<.30?vec3(.24,.025,.022):hp<.44?vec3(.02,.075,.055):hp<.58?vec3(.025,.055,.14):hp<.70?vec3(.42,.40,.36):hp<.82?vec3(.10,.055,.03):hp<.92?vec3(.36,.20,.035):vec3(.09,.10,.11); gCol=pc*(.85+.3*h11(id*3.)); gRgh=.45; float tx=step(.25,f.x)*step(f.x,.75)*step(abs(p.y-cs.y+.37),.13)*step(.32,fract(p.x*3.7+h11(floor(p.x*3.7)+id)*.3)); em=vec3(.9,.86,.78)*tx*(.12+2.5*uNight); }
      else if(p.x<.22||p.x>cs.x-.22||p.y<.35){ Sm s=scan(p.y<.35?1.:10.,vec3(vUV.xy*cs,0.),vec3(0.,0.,1.),3.); put(s,vec3(.62,.60,.57),.5,1.,0.); } else { vec3 rm=room(vec3(f.x,p.y/3.4,0.),rd,vec3(cs.x,3.4,6.),id,1.); vec2 q=p+rd.xy/rd.z*.8; float pr=step(h21(vec2(floor(q.x*2.2),id)),.6)*step(q.y,.6+1.1*h21(vec2(floor(q.x*2.2),id+3.))); vec3 pc=.5+.5*cos(6.283*(h21(vec2(floor(q.x*2.2),id+7.))+vec3(0.,.33,.67))); pc=mix(vec3(dot(pc,vec3(.33))),pc,.38); rm=mix(rm,pc*.36,pr*.7); em=rm*(.34+1.5*uNight)*vec3(1.,.9,.76); float px=fwidth(p.x)+.002; float fm=smoothstep(.04+px,.04,min(abs(p.x-cs.x*.5),abs(p.x-.25))); gCol=mix(vec3(.10,.11,.115),vec3(.05),fm); em*=1.-fm; gMet=.93*(1.-fm); gRgh=mix(.05,.4,fm); } }
    else { facade(mt-40,vUV,vt,st,sdv,camD,sun); em=gEm; }
    gN=T*gN.x+vec3(0.,gN.y,0.)+lN*gN.z; edgeS=sun; }
 if(mt==0||mt==26) CRK

  #ifdef SLOT
  em*=mix(1.,mix(1.,.03,uNight),step(.25,fract(vD.x)));
  #else
  em*=mix(mix(1.,.03,uNight),1.,grid(vWP.xz));
  #endif
#endif
  vec3 pN=normalize(lN+gN*bk); vec3 wN=qr(vQ,pN); vec3 gNw=qr(vQ,lN);
#ifdef CAR
  if(dmg>.05){ vec3 fn=normalize(cross(dFdx(vWP),dFdy(vWP))); if(dot(fn,wN)<0.) fn=-fn; float k=smoothstep(.05,.4,dmg)*.75; wN=normalize(mix(wN,fn,k)+(vec3(vn(vLP.zy*7.),vn(vLP.xz*7.+3.),vn(vLP.xy*7.+6.))-.5)*.35*dmg); gCoatN=wN; }
  if(uRainK>.05&&(gCoat>.3)&&camD<26.){ vec3 dp=drops(gNw.y>.55?vLP.xz:vec2(vLP.z+vLP.x,vLP.y),uTime)*uRainK*smoothstep(26.,12.,camD); vec3 T=normalize(cross(vec3(0.,1.,.01),gNw)); gCoatN=normalize(gCoatN+(T*dp.x+cross(gNw,T)*dp.y)*1.9); gCol*=1.-.18*dp.z; }
#endif
 vec3 col=gCol; float rgh=gRgh, met=gMet;
  // osiadły pył po katastrofie
  vec4 gm=gmap(vWP); float du=(.30*uDust.w*smoothstep(uDust.z,uDust.z*.25,length(vWP.xz-uDust.xy)+6.*(fb(vWP.xz*.14)-.5))+gm.g*1.25)*smoothstep(.10,.75,wN.y); du*=.45+.75*fb(vWP.xz*.6); du=clamp(du,0.,.92); if(mt!=8){ col=mix(col,vec3(.36,.335,.30)*(.85+.3*fb(vWP.xz*3.)),du); rgh=mix(rgh,.97,du); met*=1.-du; gCoat*=1.-du; }
  if(gm.r>.03&&gNw.y>.9&&vWP.y<.4&&(mt==15||mt==4||mt==24||mt==23||mt==28||mt==14||mt==16)){ float gd=clamp(gm.r,0.,1.); vec2 tq=vWP.xz/1.1, ti=floor(tq); float hh=h21(ti); vec2 ck=cracks(vWP.xz*1.5,min(1.,gd*1.35),.37); Sm f=scan(2.,vWP,vec3(0.,1.,0.),1.7); float cr=smoothstep(.55,.95,gd+.5*(fb(vWP.xz*1.6)-.5)); col*=1.-.78*ck.x*(1.-du*.6); col=mix(col,f.c*.95*(.55+.6*f.h),max(cr,ck.y*.6)*(1.-du*.4)); rgh=mix(rgh,.95,cr); wN=normalize(wN+vec3(hh-.5,0.,h11(hh*71.)-.5)*.34*smoothstep(.12,.6,gd)*(mt==14?0.:1.)+vec3(f.n.x,0.,f.n.z)*cr*1.4); gAO*=1.-.35*cr*(1.-f.h); }
  float up=smoothstep(.35,.9,gNw.y); float pn=fb(vWP.xz*.11)*.75+fb(vWP.xz*.42)*.25; float pud=smoothstep(.55,.63,pn)*step(.985,gNw.y)*step(vWP.y,.3); float wet=uWet*(.30+.70*up)*(1.-du);
  if(met<.5){ col*=1.-.46*wet; rgh=mix(rgh,max(.06,rgh*.38),wet); rgh=mix(rgh,.025,wet*pud); wN=normalize(mix(wN,gNw,wet*pud)); if(uRainK>.05&&wet*pud>.05&&camD<40.){ vec2 rp=vec2(0.); for(int k=0;k<2;k++){ vec2 q=vWP.xz*(k==0?3.1:4.7)+float(k)*3.7, i=floor(q), f2=fract(q)-.5; float h=h21(i), t=fract(uTime*1.25+h*7.); vec2 e=f2-(vec2(h11(h*31.),h11(h*77.))-.5)*.4; float l=length(e); rp+=e/max(l,.02)*sin((l-t*.55)*42.)*smoothstep(.09,.0,abs(l-t*.5))*(1.-t); } wN=normalize(wN+vec3(rp.x,0.,rp.y)*.34*wet*pud*uRainK*smoothstep(40.,15.,camD)); } gAO=mix(gAO,1.,wet*pud); if(up>.5&&mt!=14&&mt!=29) gSsr=max(gSsr,wet*mix(.42,1.,pud)); }
  float sn=uSnow*smoothstep(.45,.8,wN.y)*smoothstep(.12,.45,fb(vWP.xz*.5+vWP.yy)*.6+uSnow*.45); col=mix(col,vec3(.80,.83,.88),sn); rgh=mix(rgh,.75,sn); met*=1.-sn; gCoat*=1.-sn;
  gSsr=max(gSsr,(1.-smoothstep(.10,.34,rgh))*step(.8,gNw.y)*.8);
  if(uLab>.5&&vD.z>-.5){ float s=vE.w; vec3 hc; float st=mod(s,10.), ke=floor(s/10.)/99.; if(uLab<1.5) hc=heat(st*.95); else if(uLab<2.5) hc=heat(ke*1.35-.18); else hc=st<.6?vec3(.05,.55,.22):st<.9?vec3(.95,.65,.03):vec3(.9,.05,.02); float sh=.55+.45*dot(col,vec3(1.)); col=hc*min(sh,1.)*.7; em=hc*.20; rgh=.7; met=0.; gCoat=0.; }
  float fl=vD.z; if(fl>.5){ float pu=.6+.4*sin(uTime*6.); vec3 sc=fl>1.5?vec3(1.,.36,.02):vec3(.95,.85,.55); float rim=pow(1.-abs(dot(gNw,V)),2.); em+=sc*(fl>1.5?(.22+.5*pu*rim+.10*pu):.10+.35*rim); }
  gAO=mix(1.,gAO,.85); gShK=edgeS; gWP=vWP; diffuseColor.rgb=col;
#ifdef GLASS
  diffuseColor.a=mix(.62,.92,pow(1.-abs(dot(gNw,V)),3.)); 
#endif
`;
const LIGHTS_END = /* glsl */`#include <lights_fragment_end>
  { float ao=gAO; reflectedLight.indirectDiffuse*=ao; reflectedLight.indirectSpecular*=clamp(ao+.25*(1.-rgh),0.,1.); reflectedLight.directDiffuse*=mix(1.,ao,.35); }
  if(uNight>.02){ vec3 ll=vec3(0.); for(int i=0;i<16;i++){ vec3 d=uLamps[i].xyz-vWP; float r2=dot(d,d); if(r2>1600.) continue; vec3 l=d*inversesqrt(r2); float sp=smoothstep(-.02,.70,l.y); float nl=max(dot(wN,l),0.); ll+=nl*sp*uLamps[i].w/(1.+r2*.045); vec3 hv=normalize(l+V); float a2=max(rgh*rgh,.02); a2*=a2; float dn=max(dot(wN,hv),0.); float dg=a2/(3.1416*pow(dn*dn*(a2-1.)+1.,2.)); reflectedLight.directSpecular+=vec3(1.,.74,.44)*uNight*nl*sp*uLamps[i].w/(1.+r2*.045)*min(dg*.012,1.5); } reflectedLight.directDiffuse+=ll*vec3(1.,.74,.44)*uNight*diffuseColor.rgb*(1.-met)*.27; }
  for(int i=0;i<4;i++){ if(uFlash[i].w<.01) continue; vec3 d=uFlash[i].xyz-vWP; float r2=dot(d,d); vec3 l=d*inversesqrt(r2+.01); reflectedLight.directDiffuse+=vec3(1.,.78,.55)*uFlash[i].w*max(dot(wN,l),0.)/(1.+r2*.5)*diffuseColor.rgb; }
  if(uNight>.02) reflectedLight.directDiffuse+=diffuseColor.rgb*(1.-met)*vec3(1.,.70,.40)*uNight*.17*grid(vWP.xz)*exp(-max(vWP.y,0.)/7.5)*(.55+.45*(1.-abs(wN.y)));
  if(gCoat>.01){ vec3 cN=normalize((viewMatrix*vec4(gCoatN,0.)).xyz); if(dot(cN,geometryViewDir)<-.12) cN=-cN; float f=.04+.96*pow(1.-clamp(dot(cN,geometryViewDir),0.,1.),5.); f*=gCoat; reflectedLight.directDiffuse*=1.-f; reflectedLight.indirectDiffuse*=1.-f; reflectedLight.indirectSpecular=reflectedLight.indirectSpecular*(1.-f)+getIBLRadiance(geometryViewDir,cN,.05)*f;
    #if NUM_DIR_LIGHTS > 0
    vec3 hv=normalize(directionalLights[0].direction+geometryViewDir); float dn=max(dot(cN,hv),0.), a2=.0009; float dg=a2/(3.1416*pow(dn*dn*(a2-1.)+1.,2.)); reflectedLight.directSpecular+=directionalLights[0].color*gShV*min(dg*.012,9.)*f*max(dot(cN,directionalLights[0].direction),0.)*4.;
    #endif
  }`;
// variant: 0 = geometria statyczna, 1 = elementy konstrukcji (tekstura transformacji), 2 = pojazdy konstrukcji, 3 = pojazdy uliczne (instancje), +10 = szyby
const CRK = /* glsl */`if(dmg>.05){ vec2 cp=plane2(vLP,lN); vec2 ck=cracks(cp,dmg,sdv); if(ck.y>.01){ Sm f=scan(2.,vLP+sdv*11.,lN,1.5); vec2 bg=abs(fract(cp/vec2(.19,.24))-.5)*vec2(.19,.24); float rb=smoothstep(.012,.007,min(bg.x,bg.y))*smoothstep(.45,.9,ck.y)*step(.35,vn(cp*1.3+sdv*3.)); gCol=mix(gCol,mix(f.c,vec3(dot(f.c,vec3(.33)))*vec3(1.08,1.05,1.),.7)*(.62+.6*f.h),ck.y); gN=mix(gN,f.n*1.9,ck.y); gAO=mix(gAO,.55+.4*f.h,ck.y); gCol=mix(gCol,vec3(.16,.065,.03),rb); } gCol*=1.-.72*ck.x; gAO*=1.-.4*ck.x; }`;
// każdy wariant dostaje tylko gałęzie materiałów, które w nim występują: krótszy kod = szybszy start
function cut(src, no) { const a = src.indexOf('  if(mt==0){'), b = src.indexOf(' if(mt==0||mt==26)', a), P = src.slice(a, b).split(/\n(?=  else if\(mt)/); return src.slice(0, a) + P.filter(c => { const h = c.slice(0, c.indexOf('{')).match(/\d+/g).map(Number); return !h.every(x => no.includes(x)); }).join('\n') + (P.at(-1).endsWith('\n') ? '' : '\n') + src.slice(b); }
export function patch(mat, k) {
  const glass = k >= 10; const t = k % 10, slot = t === 1 || t === 2, car = t >= 2; mat.defines = { ...(mat.defines || {}), ...(car ? { CAR: 1 } : {}), ...(glass ? { GLASS: 1 } : {}), ...(slot ? { SLOT: 1 } : {}) }; if (car && !glass) mat.side = THREE.DoubleSide; if (glass) { mat.transparent = true; mat.depthWrite = false; mat.blending = THREE.CustomBlending; mat.blendSrc = THREE.OneFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor; mat.blendSrcAlpha = THREE.ZeroFactor; mat.blendDstAlpha = THREE.OneFactor; }
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U); const head = (slot ? SLOT_VERT : '') + 'varying vec4 vUV; flat varying int vMat; varying vec3 vLP; varying vec3 vLN; flat varying vec4 vQ; flat varying vec4 vD; varying vec3 vWP; flat varying vec4 vE; varying vec3 vLV;\n' + (car ? CRUSH + 'attribute vec4 aCol,aPbr,aLay; varying vec4 vCC,vCP; flat varying vec3 vCT;\n' : 'attribute float aMat,aSeed;\n' + (t <= 1 ? 'attribute vec4 aUv;\n' : '')) + (t === 3 ? 'attribute vec4 iP; attribute vec4 iQ;\n' : '');
    const carV = 'vCC=aCol; vCP=aPbr; vUV=vec4(uv,0.,0.);', n0 = slot ? 'int sI=int(aSlot+.5); vec4 P0=rdX(sI,0),Q0=rdX(sI,1),P1=rdX(sI,2),Q1=rdX(sI,3),S0=rdS(sI,0),S1=rdS(sI,1); vec4 qI=normalize(mix(Q0,Q1,uA)); vec3 pI=mix(P0.xyz,P1.xyz,uA); bool dead=P1.w<0.||S1.z<-1.5; vec3 lp='+(car?'crush(position,aLay.yzw,fract(max(S1.y,0.)),S1.w,S0.w)':'position*S0.xyz+aUv.xyz')+'; vec3 ln=normalize(normal/S0.xyz); vec3 objectNormal=qr(qI,ln);' : t === 3 ? 'vec3 lp=position, ln=normal; float cy=cos(iP.w), sy=sin(iP.w); vec3 objectNormal=vec3(cy*ln.x+sy*ln.z,ln.y,cy*ln.z-sy*ln.x);' : 'vec3 objectNormal=normal; vec3 lp=position; vec3 ln=normal;';
    const p0 = slot ? 'vec3 transformed=dead?vec3(0.,-9000.,0.):qr(qI,lp)+pI; vWP=transformed; vLP=lp; vLN=ln; vQ=qI; vD=S1; vE=vec4(S0.w,floor(S1.w)/100.,fract(S1.w)*20.,P1.w); vLV=qr(vec4(-qI.xyz,qI.w),cameraPosition-transformed);' + (car ? carV + 'vMat=30; vCT=vec3(aLay.x,floor(S1.y),S1.x>9.?1.:.8); vE.yz=vec2(4.,3.6);' : 'vMat=int(aMat+.5); vUV=vec4(0.);') : t === 3 ? carV + 'vec3 transformed=vec3(cy*lp.x+sy*lp.z,lp.y,cy*lp.z-sy*lp.x)+iP.xyz; vWP=transformed; vMat=30; vLP=lp; vLN=ln; float ha=iP.w*.5; vQ=vec4(0.,sin(ha),0.,cos(ha)); vD=vec4(0.,-1.,-1.,0.); vE=vec4(iQ.y,4.,3.6,0.); vLV=cameraPosition-vWP; vCT=vec3(aLay.x,iQ.x,.8);' : 'vec3 transformed=position; vWP=position; vMat=int(aMat+.5); vLP=position; vLN=normal; vQ=vec4(0.,0.,0.,1.); vD=vec4(0.,-1.,-1.,0.); vE=vec4(aSeed,4.,3.6,0.); vLV=cameraPosition-vWP; vUV=aUv;';
    sh.vertexShader = head + sh.vertexShader.replace('#include <beginnormal_vertex>', n0).replace('#include <begin_vertex>', p0); if (car) sh.vertexShader = sh.vertexShader.replace('#include <shadowmap_vertex>', '#include <shadowmap_vertex>\n#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0\n vDirectionalShadowCoord[0]=directionalShadowMatrix[0]*vec4(vWP+uSunD*.09,1.);\n#endif').replace('#include <common>', '#include <common>\nuniform vec3 uSunD;');
    let f = sh.fragmentShader.replace('#include <map_fragment>', cut(FCOL.replace(' CRK\n', ' ' + CRK + '\n'), t === 0 ? [5, 18, 21] : [9, 14, 15, 19, 23, 24, 28, 29, 31, 32, 40, 48])).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rgh;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=met;').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(wN,0.)).xyz)'+(car?'; if(dot(normal,normalize(vViewPosition))<-.12) normal=-normal;':'*(gl_FrontFacing?1.:-1.);')).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=em;').replace('#include <lights_fragment_end>', LIGHTS_END).replace('#include <opaque_fragment>', glass ? 'float oA=diffuseColor.a; gl_FragColor=vec4(aerial(outgoingLight,vWP),oA);' : 'gl_FragColor=vec4(aerial(outgoingLight,vWP),1.-clamp(gSsr,0.,1.)); if(!(dot(gl_FragColor.rgb,vec3(1.))<1e5)) gl_FragColor.rgb=vec3(.02);').replace('#include <fog_fragment>', '');
    // globalne zmienne cieni muszą poprzedzać shadowmap_pars
    f = f.replace('#include <common>', '#include <common>\n' + SKY_GLSL + FOG_GLSL + FDECL.replace('uniform vec3 uSunD; uniform float gDummy;', '') + (t === 0 ? FACADE : 'void facade(int a, vec4 b, vec3 c, vec3 d, float e, float g, inout float s){}')); sh.fragmentShader = f;
  }; mat.customProgramCacheKey = () => 'dl2' + k; return mat;
}
// podpięcie mgły HDRI i dalekich cieni do zwykłych materiałów (woda, liście)
export function patchBasic(sh, wp) { Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\n' + wp); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform float uTime,uNight,uSnow,uWet; uniform vec4 uLamps[16]; uniform sampler2D tGm; uniform float uGmS,uOut;\n' + SKY_GLSL + FOG_GLSL).replace('#include <map_fragment>', 'gWP=vWP;\n#include <map_fragment>').replace('#include <roughnessmap_fragment>', '{ vec2 gq=vWP.xz*uGmS+.5; if(vWP.y>-.5&&gq.x>0.&&gq.y>0.&&gq.x<1.&&gq.y<1.) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.335,.30),clamp(texture(tGm,gq).g*.8,0.,.72)); }\n#include <roughnessmap_fragment>').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n if(uNight>.02){ vec3 ll=vec3(0.); for(int i=0;i<16;i++){ vec3 d=uLamps[i].xyz-vWP; float r2=dot(d,d); if(r2>900.) continue; ll+=smoothstep(-.5,.6,d.y*inversesqrt(r2))*uLamps[i].w/(1.+r2*.05); } reflectedLight.directDiffuse+=ll*vec3(1.,.74,.44)*uNight*diffuseColor.rgb*.22; }').replace('#include <fog_fragment>', 'gl_FragColor.rgb=aerial(gl_FragColor.rgb,vWP);'); }
export function slotDepth(car) { const lp = car ? 'crush(position,aLay.yzw,fract(max(rdS(sI,1).y,0.)),rdS(sI,1).w,rdS(sI,0).w)' : 'position*rdS(sI,0).xyz+aUv.xyz'; const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U); sh.vertexShader = SLOT_VERT + (car ? CRUSH + 'attribute vec4 aLay;\n' : 'attribute vec4 aUv;\n') + sh.vertexShader.replace('#include <begin_vertex>', 'int sI=int(aSlot+.5); vec4 P0=rdX(sI,0),Q0=rdX(sI,1),P1=rdX(sI,2),Q1=rdX(sI,3); vec4 qI=normalize(mix(Q0,Q1,uA)); bool dead=P1.w<0.||rdS(sI,1).z<-1.5; vec3 transformed=dead?vec3(0.,-9000.,0.):qr(qI,' + lp + ')+mix(P0.xyz,P1.xyz,uA);'); }; m.customProgramCacheKey = () => 'sd' + (car ? 1 : 0); return m; }
export function instDepth() { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); m.onBeforeCompile = sh => { sh.vertexShader = 'attribute vec4 iP;\n' + sh.vertexShader.replace('#include <begin_vertex>', 'float cy=cos(iP.w), sy=sin(iP.w); vec3 transformed=vec3(cy*position.x+sy*position.z,position.y,cy*position.z-sy*position.x)+iP.xyz;'); }; return m; }
export function installPCSS() { // PCSS blisko, stała mapa dalekich cieni dla całego miasta
  const c = THREE.ShaderChunk; let s = c.shadowmap_pars_fragment; s = s.replace('#if defined( SHADOWMAP_TYPE_PCF )', /* glsl */`#if defined( SHADOWMAP_TYPE_PCF )
      vec2 tsz=vec2(1.)/shadowMapSize; float ang=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); float zR=shadowCoord.z, sum=0., bz=0., bn=0.; int nB=int(uPN.x), nS=uPcss>.5?int(uPN.y):8;
      if(uPcss>.5){ for(int i=0;i<nB;i++){ float r=sqrt((float(i)+.5)/float(nB)), a=ang+float(i)*2.3999632; float z=unpackRGBAToDepth(texture2D(shadowMap,shadowCoord.xy+vec2(cos(a),sin(a))*r*tsz*11.)); if(z<zR-.0004){ bz+=z; bn+=1.; } } if(bn<.5){ gShV=gShK; return gShK; } bz/=bn; }
      float pen=uPcss>.5?clamp((zR-bz)*uSunSize*1000.,1.,18.):1.6; for(int i=0;i<nS;i++){ float r=sqrt((float(i)+.5)/float(nS)), a=ang+float(i)*2.3999632; sum+=texture2DCompare(shadowMap,shadowCoord.xy+vec2(cos(a),sin(a))*r*tsz*pen,zR); } shadow=sum/float(nS);
    #elif defined( SHADOWMAP_TYPE_PCFX )`);
  const i = s.indexOf('float getShadow('), j = s.indexOf('return mix( 1.0, shadow, shadowIntensity );', i) >= 0 ? s.indexOf('return mix( 1.0, shadow, shadowIntensity );', i) : s.indexOf('return shadow;', i), end = s.indexOf(';', j) + 1;
  s = s.slice(0, j) + `if(!frustumTest&&uFarOn>.5){ vec4 q=uFarM*vec4(gWP,1.); vec3 w=q.xyz*.5+.5; if(w.x>.0&&w.x<1.&&w.y>.0&&w.y<1.&&w.z<1.){ w.z-=.0012; float u=0.; for(int i=0;i<4;i++) u+=texture(tFar,vec3(w.xy+vec2(float(i&1)-.5,float(i>>1)-.5)*.00036,w.z)); shadow=u*.25; } } gShV=shadow*gShK; return gShV;` + s.slice(end);
  c.shadowmap_pars_fragment = 'uniform float uPcss,uSunSize,uFarOn; uniform vec2 uPN; uniform mat4 uFarM; uniform highp sampler2DShadow tFar;\n' + s; c.common += '\nvec3 gWP=vec3(0.); float gShK=1., gShV=1.;\n';
}

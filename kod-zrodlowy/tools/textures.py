# Buduje warstwy PBR (2048 px) z otwartych skanów: albedo.webp, nrm.webp (nx, ny, szorstkość), ao.webp (AO, wysokość)
import cv2, numpy as np, os, sys
A='/home/claude/as/'; W=A+'webots/projects/appearances/protos/textures/'; O='/home/claude/dlab/assets-src/'; N=2048
rng=np.random.default_rng(7)
def rd(p,g=False):
    a=cv2.imread(p,0 if g else 1); assert a is not None,p; return a.astype('f4')/255
def fit(a,n): return a if a.shape[0]==n else cv2.resize(a,(n,n),interpolation=cv2.INTER_AREA if a.shape[0]>n else cv2.INTER_LANCZOS4)
def noise(n,cells,oct=4):
    r=np.zeros((n,n),'f4');amp=1;t=0
    for o in range(oct):
        c=cells*2**o; g=rng.random((c,c),dtype='f4'); g=np.pad(g,((2,2),(2,2)),mode='wrap'); k=n//c; b=cv2.resize(g,((c+4)*k,(c+4)*k),interpolation=cv2.INTER_CUBIC)[2*k:2*k+n,2*k:2*k+n]; r+=amp*b;t+=amp;amp*=.5
    return r/t
def nrm_from(h,s):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*s; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*s; return np.dstack([.5-dx*.5,.5+dy*.5])
def sat(c,k,tint=(1,1,1)): g=c.mean(2,keepdims=True); return (g+(c-g)*k)*np.array(tint[::-1],'f4')
def load(name,col,nor=None,ro=None,ao=None,rough=.8):
    c=rd(col); n=c.shape[0]; g=lambda p: fit(rd(p,True),n) if p and os.path.exists(p) else None
    nn=fit(rd(nor),n)[:,:,::-1][:,:,:2] if nor else None; return dict(c=c,n=nn,r=g(ro),a=g(ao),rough=rough)
def ws(d,b,r=True,rough=.8): p=W+d+'/'+b; return load(b,p+'_base_color.jpg',p+'_normal.jpg',p+'_roughness.jpg',p+'_occlusion.jpg',rough)
# „megakafel": cztery przesunięte/obrócone próbki 1K wymieszane maską szumu → 2K bez widocznej powtarzalności
def mega(s,rot=True):
    n=s['c'].shape[0]; ch=[s['c'],s['n'] if s['n'] is not None else np.full((n,n,2),.5,'f4'),(s['r'] if s['r'] is not None else np.full((n,n),s['rough'],'f4'))[:,:,None],(s['a'] if s['a'] is not None else np.ones((n,n),'f4'))[:,:,None]]
    X=np.dstack(ch); T=[]
    for k in range(3):
        y=np.roll(np.tile(X,(N//n,N//n,1)) if n<N else X,(int(rng.integers(n)),int(rng.integers(n))),(0,1))
        if rot and k: y=y[::-1,::-1].copy(); y[:,:,3:5]=1-y[:,:,3:5]; 
        if rot and k==2: y=np.transpose(y,(1,0,2)).copy(); y[:,:,[3,4]]=np.dstack([1-y[:,:,4],1-y[:,:,3]])
        T.append(y)
    M=[noise(N,8,5) for _ in range(3)]; w=np.stack([np.clip((m-max(0,0))*1.0,0,1) for m in M]); w=np.exp(w*26); w/=w.sum(0)
    return sum(T[i]*w[i][:,:,None] for i in range(3))
def plain(s):
    n=s['c'].shape[0]; X=np.dstack([s['c'],s['n'] if s['n'] is not None else np.full((n,n,2),.5,'f4'),(s['r'] if s['r'] is not None else np.full((n,n),s['rough'],'f4'))[:,:,None],(s['a'] if s['a'] is not None else np.ones((n,n),'f4'))[:,:,None]]); return np.tile(X,(N//n,N//n,1)) if n<N else X
L=[]
def add(name,X,hs=1.0):
    c=np.clip(X[:,:,:3],0,1); g=c.mean(2); h=np.clip(.5+(g-cv2.GaussianBlur(np.tile(g,(1,1)),(0,0),40))*2.2,0,1); i=len(L); L.append(name)
    cv2.imwrite(f'{O}t{i:02d}_c.webp',(c*255+.5).astype('u1'),[cv2.IMWRITE_WEBP_QUALITY,80]); q=np.dstack([X[:,:,5],X[:,:,4],X[:,:,3]]); cv2.imwrite(f'{O}t{i:02d}_n.webp',(np.clip(q,0,1)*255+.5).astype('u1'),[cv2.IMWRITE_WEBP_QUALITY,78])
    ao=cv2.resize(X[:,:,6],(1024,1024),interpolation=cv2.INTER_AREA); hh=cv2.resize(h,(1024,1024),interpolation=cv2.INTER_AREA); cv2.imwrite(f'{O}t{i:02d}_a.webp',(np.clip(np.dstack([ao*0,hh,ao]),0,1)*255+.5).astype('u1'),[cv2.IMWRITE_WEBP_QUALITY,82]); print(i,name,'śr. kolor',c.mean((0,1))[::-1].round(3),'rough',X[:,:,5].mean().round(2),flush=True)
def norm(X,m,k=.5,tint=(1,1,1),con=1):
    c=X[:,:,:3]; c=sat(c,k); mu=c.mean((0,1)).mean(); c=(c-mu)*con+mu; X[:,:,:3]=np.clip(c*(m/mu)*np.array(tint[::-1],'f4'),0,1); return X
# 0 beton lany: łaty + pory + zacieki
X=mega(ws('rough_concrete','rough_concrete')); X=norm(X,.62,.45,(1.0,.985,.955),.75); st=noise(N,4,2); vs=cv2.GaussianBlur(noise(N,64,2),(0,0),1); vs=np.tile(cv2.resize(vs[:128],(N,N)),1); f=1-.16*np.clip((vs-.5)*3,0,1)*np.clip((st-.42)*4,0,1); X[:,:,:3]*=f[:,:,None]
p=rng.random((N,N)); pore=cv2.GaussianBlur((p>.9997).astype('f4'),(0,0),2.2)*22; pore=np.clip(pore,0,1); X[:,:,:3]*=1-.45*pore[:,:,None]; X[:,:,3:5]+=nrm_from(-pore,.8)-.5; add('beton',X)
X=norm(mega(ws('formed_concrete','formed_concrete'),False),.55,.35,(1,.985,.955),.9); add('beton deskowany',X)
s=ws('soil','grey_soil'); X=norm(mega(s),.52,.35,(1.02,.99,.94),1.5); add('przełom betonu',X)
d=load('asf',A+'Assets/meshes/TrafficCone/asphalt_02_diff_1k.jpg',None,A+'Assets/meshes/TrafficCone/asphalt_02_rough_1k.jpg',None,.9); g=d['c'].mean(2); d['n']=nrm_from(cv2.GaussianBlur(g,(0,0),.7),3.2); d['a']=np.clip(.75+(g-cv2.GaussianBlur(g,(0,0),5))*2.5,0,1); X=norm(mega(d),.42,.4,(1,.995,.985),1.05); add('asfalt',X)
X=norm(mega(ws('old_steel','old_steel')),.62,.9,(1,1,1),1.0); add('stara stal',X)
X=mega(ws('rusty_metal','rusty_metal')); add('rdza',X)
X=norm(mega(ws('metal_galvanized','metal_galvanized')),.66,.5,(1,1.0,1.01),.7); add('ocynk',X)
X=norm(plain(ws('red_bricks','red_bricks')),.42,.72,(1,1,1),.95); add('cegła',X)
X=norm(plain(ws('pavement','grid_pavement')),.56,.22,(1.01,1,.97),.8); add('płyty chodnikowe',X)
X=norm(mega(ws('grass','grass_prickly')),.36,.85,(.97,1,.8),1.0); add('trawa',X)
X=norm(mega(ws('plaster','plaster')),.72,.5,(1,.99,.97),1.6); add('tynk',X)
X=norm(mega(ws('soil','braun_soil')),.33,.9); add('ziemia',X)
X=norm(plain(ws('pavement','black_stone_pavement')),.30,.6,(1.02,1,.96),1.0); add('kostka brukowa',X)
X=norm(plain(ws('rough_pine','rough_pine')),.45,.85); add('drewno',X)

# HDRI Poly Haven → górna półkula 4096x1024, kodowana c = sRGB(v/(1+v)); słońce wycięte (osobne światło), dodany mikrodetal chmur
import cv2,numpy as np
A='/home/claude/as/';O='/home/claude/dlab/assets-src/'
S=[('dzien',A+'t_AcademySoftwareFoundation_MaterialX/resources/Lights/goegap.hdr',46.6,218.8,22,.62),('popoludnie',A+'Assets/ibl/evening_road_01_puresky_1k.hdr',17.6,221.1,1.0,.60),('zachod',A+'t_gkjohnson_3d-demo-data/hdri/wasteland_clouds_puresky_2k.hdr',7.7,215.9,.8,.50),('zachmurzenie',A+'t_gkjohnson_3d-demo-data/hdri/aristea_wreck_puresky_2k.hdr',46.9,224.8,1.0,.62)]
rng=np.random.default_rng(3)
def fb(w,h):
    r=np.zeros((h,w),'f4');t=0;a=1
    for o in range(6):
        cy=8*2**o;cx=32*2**o; g=rng.random((cy,cx),dtype='f4');g=np.pad(g,((0,0),(4,4)),mode='wrap');b=cv2.resize(g,(w+w//cx*8,h),interpolation=cv2.INTER_CUBIC)[:,w//cx*4:][:,:w];r+=a*b;t+=a;a*=.62
    return r/t
for i,(n,f,el,az,h0,lum) in enumerate(S):
    a=cv2.imread(f,-1).astype('f4');h,w=a.shape[:2]
    a=np.roll(a,int(round(w*(.5-az/360))),1) # słońce na środku
    W,H=4096,1024; e=(1-(np.arange(H)+.5)/H)**1.35*90; src=np.where(e<90,h0+e*(90-h0)/90,90) # więcej pikseli przy horyzoncie
    y=(90-src)/180*h-.5; x=(np.arange(W)+.5)/W*w-.5; mx,my=np.meshgrid(x.astype('f4'),y.astype('f4')); a=np.dstack([a,]); p=np.concatenate([a[:,-4:],a,a[:,:4]],1); b=cv2.remap(p,mx+4,my,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE); b=np.maximum(b,0)
    L=b.mean(2); k=lum/np.median(L); b*=k; L*=k
    blur=cv2.GaussianBlur(L,(0,0),24); con=np.clip(np.abs(L-blur)/(blur+.05)*3+np.clip((b[:,:,2]/(b[:,:,0]+1e-3)-.72)*2.2,0,1),0,1); d=(fb(W,H)-.5)*2; b*=(1+d*.34*con*(L<6))[:,:,None]
    b=np.minimum(b,14); c=b/(1+b); c=np.where(c<.0031308,c*12.92,1.055*c**(1/2.4)-.055); c=c*255+rng.random((H,W,1))-.5; cv2.imwrite(f'{O}sky{i}.webp',np.clip(c,0,255).astype('u1'),[cv2.IMWRITE_WEBP_QUALITY,95]); print(n,'słońce el',el-h0*(1-el/90),'śr',b.mean((0,1))[::-1].round(2))

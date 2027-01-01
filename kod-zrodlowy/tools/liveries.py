# Własne malowania: autobus (rysowany od zera na układzie UV modelu), neutralna tablica, usunięte logotypy z auta koncepcyjnego
import json,re
from PIL import Image,ImageDraw,ImageFilter,ImageFont
C=[c['name'] for c in json.loads(re.search(r'CARS = (.*);',open('src/sim/carmeta.js').read()).group(1))]
def save(n,im): im.convert('RGB').save(f'assets-src/car_{C.index(n)}.webp',quality=88)
S=2; im=Image.new('RGB',(1024*S,1024*S),(214,214,210)); d=ImageDraw.Draw(im)
R=lambda a,b,c,e,f,r=0: d.rounded_rectangle([a*S,b*S,c*S,e*S],r*S,fill=f)
W=(214,214,210); B=(22,58,98); DK=(17,18,20); GL=(26,33,37); SK=(38,39,41)
def wheel(x,y):
    for r,f in((43,(14,14,15)),(30,(60,61,62)),(26,(128,130,131)),(12,(64,65,66)),(8,(120,121,122))): d.ellipse([(x-r)*S,(y-r)*S,(x+r)*S,(y+r)*S],fill=f)
    import math
    for i in range(10): a=i*.628; q=19; d.ellipse([(x+math.cos(a)*q-2.4)*S,(y+math.sin(a)*q-2.4)*S,(x+math.cos(a)*q+2.4)*S,(y+math.sin(a)*q+2.4)*S],fill=(24,24,25))
def side(x0,x1,y0,wx,wins,doors,yw):  # atlas do góry nogami: y0 = próg, rośnie ku dachowi
    R(x0,y0,x1,y0+400,W); R(x0,y0,x1,y0+52,B); R(x0,y0+52,x1,y0+58,(196,150,30)); R(x0,y0,x1,y0+10,SK)
    for x in range(x0+70,x1,92): d.line([(x*S,(y0+12)*S),(x*S,(y0+150)*S)],fill=(120,121,120),width=S)
    R(x0+30,yw-4,x1-2,yw+184,DK,6)
    for a,b in wins: R(a,yw+4,b,yw+172,GL,5); d.line([(a*S,(yw+112)*S),(b*S,(yw+112)*S)],fill=(52,54,56),width=2*S)
    for a,b in doors:
        R(a,y0+12,b,yw+176,DK,4); m=(a+b)/2; R(a+4,y0+20,m-2,yw+168,GL,3); R(m+2,y0+20,b-4,yw+168,GL,3)
    for w in wx: d.ellipse([(w-50)*S,(y0-44)*S,(w+50)*S,(y0+66)*S],fill=(12,12,12))
    for x in(x0+14,x1-20): R(x,y0+70,x+8,y0+80,(200,96,16),1)
side(236,1012,42,(449,846),[(276,328),(387,512),(518,608),(614,704),(710,800),(806,906)],[(914,992)],196)
side(240,1024,602,(414,812),[(358,456),(462,546),(552,636),(730,854),(860,982)],[(268,344),(640,720)],756)
for x,y in((449,83),(846,83),(414,643),(812,636)): wheel(x,y)
for y0,rear in((56,1),(620,0)):
    R(0,y0-60,196,y0+410,W); R(0,y0,196,y0+44,SK if rear else B)
    if rear: R(12,196,40,220,(150,12,12),2); R(150,196,176,220,(150,12,12),2); R(16,224,38,236,(190,90,14),2); R(152,224,174,236,(190,90,14),2); R(14,306,176,404,DK,8); R(48,356,142,396,(10,10,10),3); R(20,90,172,186,(196,196,192),4); R(74,96,114,134,(222,222,218),2)
    else: R(4,742,190,972,DK,10); R(10,762,186,906,GL,6); R(28,922,168,970,(8,8,8),4); R(8,652,44,700,(205,208,210),8); R(150,652,188,700,(205,208,210),8); R(72,622,122,646,(222,222,218),2)
f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',26*S)
def txt(t,x,y,col,sz=1.):
    b=f.getbbox(t); q=Image.new('RGBA',(b[2]+4,b[3]+4),(0,0,0,0)); ImageDraw.Draw(q).text((0,0),t,font=f,fill=col); q=q.resize((int(q.width*sz),int(q.height*sz)),3).transpose(Image.FLIP_TOP_BOTTOM); im.paste(q,(int(x*S-q.width/2),int(y*S-q.height/2)),q)
txt('17 CENTRUM',98,946,(255,150,30),.72); txt('17',95,376,(255,150,30)); 
n=Image.effect_noise((256,256),26).resize(im.size,3); im=Image.blend(im,Image.composite(im,Image.new('RGB',im.size,(70,62,50)),n.point(lambda v:min(255,int(v*1.5)))),.16)
save('erga',im.resize((1024,1024),1))
k=C.index('zz_concept'); q=Image.open(f'assets-src/car_{k}.webp').convert('RGB'); ImageDraw.Draw(q).rectangle([0,0,511,511],fill=(6,6,6)); ImageDraw.Draw(q).rectangle([0,512,511,1015],fill=(28,28,28)); save('zz_concept',q)
k=C.index('lc200'); q=Image.new('RGB',(1024,1024),(212,212,206)); g=ImageDraw.Draw(q); g.rectangle([30,70,150,954],fill=(18,60,140)); F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',210); t=Image.new('RGB',(860,300),(212,212,206)); ImageDraw.Draw(t).text((10,20),'DL 2026',font=F,fill=(12,12,12)); t=t.resize((820,640)).transpose(Image.FLIP_TOP_BOTTOM); q.paste(t,(175,190)); q.paste((255,255,255),(1014,1014,1024,1024)); save('lc200',q)

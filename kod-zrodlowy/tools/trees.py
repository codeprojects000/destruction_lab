import json,base64
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader']);pg=b.new_page();pg.on('pageerror',lambda e:print(e));pg.goto('http://localhost:8123/t.html');pg.wait_for_function('window.ok');print(pg.evaluate('presets'))
    out={}
    for n,pr,s,h in [('jesion','Ash Medium',4711,9.5),('dab','Oak Medium',1234,10.5),('jesion2','Ash Medium',90210,8.6),('dab2','Oak Medium',555,9.4),('osika','Aspen Medium',77,11),('sosna','Pine Medium',31,13),('krzew','Bush 1',5,1.6)]:
        r=pg.evaluate('([a,b,c])=>go(a,b,c)',[pr,s,h]);
        for k in('leaf','bark','barkN'):
            if r[k]: open(f'/tmp/{n}_{k}.png','wb').write(base64.b64decode(r[k].split(',')[1]))
        r['leaf']=r['bark']=r['barkN']=None; out[n]=r; print(n,'gałęzie',len(r['b']['i'])//3,'liście',len(r['l']['i'])//3,r['tint'],r['hb'])
    json.dump(out,open('/tmp/trees.json','w')); b.close()

import sys,json
C,SN=.87,.42
class G:
    def __init__(s,cx,cy): s.cx,s.cy,s.o=cx,cy,[]
    def p(s,x,y,z=0): return (s.cx+(x-y)*C, s.cy+(x+y)*SN-z)
    def f(s,v):
        r=('%.1f'%v); r=r[:-2] if r.endswith('.0') else r
        return '0' if r=='-0' else r
    def d(s,pts,close=True): return 'M'+' '.join(s.f(a)+' '+s.f(b) for a,b in pts)+('z' if close else '')
    def poly(s,pts3,fill,st=None,w=1.2,op=None,extra=''):
        s.o.append('<path d="%s" fill="%s"%s%s%s/>'%(s.d([s.p(*q) for q in pts3]),fill,' stroke="%s" stroke-width="%g" stroke-linejoin="round"'%(st,w) if st else '',' opacity="%g"'%op if op else '',extra))
    def lines(s,segs,st,w=1,op=None):
        s.o.append('<path d="%s" stroke="%s" stroke-width="%g" fill="none" stroke-linecap="round"%s/>'%(''.join(s.d([s.p(*q) for q in g],False) for g in segs),st,w,' opacity="%g"'%op if op else ''))
    def box(s,x0,y0,z0,x1,y1,z1,l,r,t,st,w=1.2):
        s.poly([(x0,y1,z0),(x1,y1,z0),(x1,y1,z1),(x0,y1,z1)],l,st,w)
        s.poly([(x1,y1,z0),(x1,y0,z0),(x1,y0,z1),(x1,y1,z1)],r,st,w)
        s.poly([(x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1)],t,st,w)
    def raw(s,t): s.o.append(t)
    def ell(s,q,rx,ry,fill,st=None,w=1,cls=''):
        a,b=s.p(*q); s.o.append('<ellipse%s cx="%s" cy="%s" rx="%g" ry="%g" fill="%s"%s/>'%(' class="%s"'%cls if cls else '',s.f(a),s.f(b),rx,ry,fill,' stroke="%s" stroke-width="%g"'%(st,w) if st else ''))
    def shadow(s,x0,y0,x1,y1): s.poly([(x0,y0,0),(x1,y0,0),(x1,y1,0),(x0,y1,0)],'#10240c',op=.22)
    # 屋脊沿 x：看得到前坡（左）和右側山牆
    def gableX(s,W,D,h,rh,wall,front,back,edge,ox=2.2,oy=2,rows=3,line=None):
        m=D/2.;k=rh/m;zf=h-oy*k
        s.poly([(-ox,-oy,zf),(W+ox,-oy,zf),(W+ox,m,h+rh),(-ox,m,h+rh)],back,edge)
        s.poly([(W,D,h),(W,0,h),(W,m,h+rh)],wall,edge)
        s.poly([(W+ox,-oy,zf),(W+ox,m,h+rh),(W+ox,m,h+rh-2.4),(W+ox,-oy,zf-2.4)],back,edge,1)
        s.poly([(W+ox,D+oy,zf),(W+ox,m,h+rh),(W+ox,m,h+rh-2.4),(W+ox,D+oy,zf-2.4)],back,edge,1)
        s.poly([(-ox,D+oy,zf),(W+ox,D+oy,zf),(W+ox,m,h+rh),(-ox,m,h+rh)],front,edge)
        s.poly([(-ox,D+oy,zf),(W+ox,D+oy,zf),(W+ox,D+oy,zf-2.4),(-ox,D+oy,zf-2.4)],back,edge,1)
        if line:
            sg=[]
            for i in range(1,rows+1):
                t=i/(rows+1.);y=D+oy+(m-D-oy)*t;z=zf+(h+rh-zf)*t
                sg.append([(-ox,y,z),(W+ox,y,z)])
            s.lines(sg,line,1)
            sg=[]
            for i in range(rows+1):
                a,b=i/(rows+1.),(i+1)/(rows+1.)
                for j in range(5):
                    x=-ox+(W+2*ox)*((j+(.5 if i%2 else 1.))/5.5)
                    if x>W+ox-1: continue
                    sg.append([(x,D+oy+(m-D-oy)*a,zf+(h+rh-zf)*a),(x,D+oy+(m-D-oy)*b,zf+(h+rh-zf)*b)])
            s.lines(sg,line,.8,.7)
        s.poly([(-ox,D+oy,zf),(W+ox,D+oy,zf),(W+ox,D+oy-(D+oy-m)*.35,zf+(h+rh-zf)*.35),(-ox,D+oy-(D+oy-m)*.35,zf+(h+rh-zf)*.35)],'#000',op=.09)
    def svg(s,vb='0 0 64 64',cls=' class="fac-svg" style="overflow:visible"'): return '<svg%s viewBox="%s" aria-hidden="true">'%(cls,vb)+''.join(s.o)+'</svg>'

def bricks(g,W,D,h,st,n,bw,w=.9,op=None):
    sg=[]
    for i in range(1,n):
        z=h*i/n; sg+= [[(0,D,z),(W,D,z)],[(W,D,z),(W,0,z)]]
    for i in range(n):
        z0,z1=h*i/n,h*(i+1)/n; o=bw*(.5 if i%2 else 1)
        x=o
        while x<W-.8: sg.append([(x,D,z0),(x,D,z1)]); x+=bw
        y=o
        while y<D-.8: sg.append([(W,D-y,z0),(W,D-y,z1)]); y+=bw
    g.lines(sg,st,w,op)

W,D=30,22
def base(): return G(28,34.5)

def lumber():
    g=base();h=20;g.shadow(-3,-2,W+6,D+5)
    g.box(0,0,0,W,D,h,'#d0914f','#a8672f','#8d5a2b','#5b3414')
    g.lines([[(0,D,z),(W,D,z)] for z in (4,8,12,16)]+[[(W,D,z),(W,0,z)] for z in (4,8,12,16)],'#7a4a20',1.1)
    for z in (2,6,10,14,18):
        g.ell((W,D,z),1.9,1.9,'#e8b679','#5b3414',.8)
    g.poly([(4,D,0),(12.5,D,0),(12.5,D,14),(4,D,14)],'#5b3414','#3d210b',1)
    g.lines([[(8.2,D,0),(8.2,D,14)]],'#7a4a20',.8);g.ell((11.6,D,6),.8,.8,'#fbbf24')
    g.poly([(16.5,D,6),(26,D,6),(26,D,14),(16.5,D,14)],'#fde68a','#5b3414',1.3);g.lines([[(21.2,D,6),(21.2,D,14)],[(16.5,D,10),(26,D,10)]],'#5b3414',.9)
    g.gableX(W,D,h,10.5,'#b9783a','#a34e1f','#6e3212','#4a200a',line='#7c3712')
    # 山牆上的圓鋸片
    a,b=g.p(W+.3,D/2,h+2.6)
    g.raw('<g transform="translate(%.1f %.1f) skewY(-25) scale(.8 .92)"><path d="M0-5.6 1.6-4 4-4 4-1.600 5.600 0 4 1.600 4 4 1.600 4 0 5.600-1.600 4-4 4-4 1.600-5.600 0-4-1.600-4-4-1.600-4z" fill="#e2e8f0" stroke="#475569" stroke-width=".9"/><circle r="1.400" fill="#64748b"/></g>'%(a,b))
    # 前面的原木堆
    def log(x,y,z,L=13,r=3.1):
        A=g.p(x,y,z+r);B=g.p(x,y-L,z+r)
        g.raw('<path d="M%.1f %.1fL%.1f %.1f" stroke="#5b3414" stroke-width="%.1f" stroke-linecap="round"/><path d="M%.1f %.1fL%.1f %.1f" stroke="#9a5f2c" stroke-width="%.1f" stroke-linecap="round"/>'%(A[0],A[1],B[0],B[1],2*r+1.4,A[0],A[1],B[0],B[1],2*r-.4))
        g.raw('<ellipse cx="%.1f" cy="%.1f" rx="2.900" ry="3.200" fill="#f0c78d" stroke="#5b3414"/><ellipse cx="%.1f" cy="%.1f" rx="1.300" ry="1.500" fill="none" stroke="#b07a3c" stroke-width=".8"/>'%(A[0],A[1],A[0],A[1]))
    log(W+5,D,0);log(W+11,D,0);log(W+8,D,5)
    # 木樁和斧頭
    g.ell((10,D+8,0),4.2,2.2,'#6b3d16');g.raw('<path d="M%.1f %.1fv-4h8.400v4z" fill="#8d5a2b"/>'%(g.p(10,D+8,0)[0]-4.2,g.p(10,D+8,0)[1]));g.ell((10,D+8,4),4.2,2.2,'#f0c78d','#6b3d16',.9)
    a,b=g.p(10,D+8,4)
    g.raw('<path d="M%.1f %.1fl-7-7.500" stroke="#7c4a1e" stroke-width="1.900" stroke-linecap="round"/><path d="M%.1f %.1fl4.500-1.200.6 4.600-3.400.4z" fill="#e2e8f0" stroke="#475569" stroke-width=".9" stroke-linejoin="round"/>'%(a,b,a-3,b-3.6))
    return g.svg()

def rock(x,y,r,a='#c3c9d1',b='#8b929c',c='#6b727c'):
    return '<path d="M%g %gl%g %g %g %g %g %g %g %g %g %gz" fill="%s" stroke="#3f4650" stroke-width="1" stroke-linejoin="round"/>'%(x-r,y,r*.35,-r*.95,r*.75,-r*.3,r*.7,r*.45,r*.25,r*.8,-r*.9,r*.3,b)+'<path d="M%g %gl%g %g %g %g %g %gz" fill="%s"/>'%(x-r*.62,y-r*.86,r*.7,-r*.28,r*.4,r*.36,-r*.6,r*.4,a)

def quarry():
    g=base();h=20;g.shadow(-3,-2,W+6,D+5)
    g.box(0,0,0,W,D,h,'#c3c8cf','#8e959f','#8b929c','#3f4650')
    bricks(g,W,D,h,'#747c87',5,8.5)
    g.poly([(9,D,0),(21,D,0),(21,D,11),(18,D,15),(12,D,15),(9,D,11)],'#2b3038','#3f4650',1.4)
    g.poly([(12.5,D,0),(21,D,0),(21,D,11),(18,D,15),(14.5,D,15)],'#161a20')
    g.lines([[(12,D,0),(12,D+7,0)],[(17,D,0),(17,D+7,0)]],'#57534e',1.3)
    g.poly([(W,14.5,9),(W,7.5,9),(W,7.5,15.5),(W,14.5,15.5)],'#fde68a','#3f4650',1.2)
    g.gableX(W,D,h,10.5,'#a2a9b3','#5d6b7e','#364152','#1f2937',line='#3f4c5e')
    a,b=g.p(9,D+9,0)   # 礦車
    g.raw('<circle cx="%.1f" cy="%.1f" r="2" fill="#1f2937"/><circle cx="%.1f" cy="%.1f" r="2" fill="#1f2937"/>'%(a-3,b,a+4.5,b+2))
    g.box(5,D+6,2,13.5,D+12,7,'#9a5f2c','#6e3f18','#4a2a10','#3d210b',1)
    a,b=g.p(9.2,D+9,7);g.raw(rock(a-2.4,b+.6,3.1)+rock(a+2.8,b+.8,2.8,'#e7e5e4','#a8a29e'))
    a,b=g.p(W+8,D-3,0);g.raw(rock(a+3.5,b-2,5.4)+rock(a-3,b+1.4,4.6,'#d6dae0','#9aa1ab')+rock(a+6,b+2.2,3.6,'#e7e5e4','#a8a29e'))
    # 十字鎬
    g.raw('<path d="M%.1f %.1fl4-14.500" stroke="#8a4f1f" stroke-width="2.200" stroke-linecap="round"/><path d="M%.1f %.1fq7-3.600 12.600 2.600" stroke="#334155" stroke-width="3.600" fill="none" stroke-linecap="round"/><path d="M%.1f %.1fq7-3.600 12.600 2.600" stroke="#cbd5e1" stroke-width="2" fill="none" stroke-linecap="round"/>'%(a+.5,b,a-1.6,b-14.6,a-1.6,b-14.6))
    return g.svg()

def chimney(g,x,y,z0,z1,l,r,t,st,s=5.5):
    g.box(x,y,z0,x+s,y+s,z1,l,r,t,st,1.1);g.box(x-.7,y-.7,z1,x+s+.7,y+s+.7,z1+1.8,l,r,'#292524',st,1)
    a,b=g.p(x+s/2,y+s/2,z1+2)
    g.raw('<g class="fac-smoke" fill="#e2e8f0"><circle cx="%.1f" cy="%.1f" r="2.600" opacity=".85"/><circle cx="%.1f" cy="%.1f" r="2" opacity=".6"/></g>'%(a,b-2.4,a+3.2,b-5.4))

def forge():
    g=base();h=20;g.shadow(-3,-2,W+6,D+5)
    g.box(0,0,0,W,D,h,'#cf5a2c','#97381a','#7c2d12','#5a1f0c')
    bricks(g,W,D,h,'#8a3316',6,7,.8,.85)
    g.poly([(5,D,0),(21,D,0),(21,D,11),(17.5,D,16),(8.5,D,16),(5,D,11)],'#78716c','#44403c',1.2)
    g.poly([(7.6,D,0),(18.4,D,0),(18.4,D,9.6),(16,D,13.2),(10,D,13.2),(7.6,D,9.6)],'#1c1917')
    a,b=g.p(13,D,3)
    g.raw('<path class="fac-fire" d="M%.1f %.1fq-1.500-4 1.500-6.500 0 2 1.500 2.600 1-3 2.500-4 0 3 1.800 4.600 1.500 2 .2 5.600z" fill="#f97316"/><ellipse class="fac-fire" cx="%.1f" cy="%.1f" rx="2.600" ry="2" fill="#fde047"/>'%(a-3.6,b-.8,a,b))
    g.poly([(W,15,7),(W,6.5,7),(W,6.5,15),(W,15,15)],'#fdba74','#5a1f0c',1.3);g.lines([[(W,10.7,7),(W,10.7,15)]],'#5a1f0c',1)
    chimney(g,19,1,h+2,h+16,'#a8a29e','#6f6863','#57534e','#3b3633')
    g.gableX(W,D,h,10.5,'#b04621','#6a625d','#403a36','#211d1a',line='#4a433f')
    # 鐵砧
    a,b=g.p(W+9,D+2,0)
    g.raw('<ellipse cx="%.1f" cy="%.1f" rx="6" ry="2.600" fill="#6b3d16"/><path d="M%.1f %.1fv-4h12v4z" fill="#8d5a2b"/><ellipse cx="%.1f" cy="%.1f" rx="6" ry="2.600" fill="#c99355" stroke="#5b3414" stroke-width=".9"/>'%(a,b,a-6,b,a,b-4))
    b-=4
    g.raw('<path d="M%.1f %.1fh7l-1.800-3.400h1.600q4-.6 5-4h-14q-3.500 0-5.500-1.200.8 3.600 5.300 4.300h2.200z" fill="#64748b" stroke="#1f2937" stroke-width="1" stroke-linejoin="round"/><path d="M%.1f %.1fh13.500" stroke="#cbd5e1" stroke-width="1.300" stroke-linecap="round"/>'%(a-3.6,b+.4,a-6,b-6.6))
    return g.svg()

def kitchen():
    g=base();h=20;g.shadow(-3,-2,W+6,D+5)
    g.box(0,0,0,W,D,h,'#fff1d0','#e2c48f','#d6a56b','#8a5a2b')
    g.poly([(0,D,0),(W,D,0),(W,D,3),(0,D,3)],'#d08a4a');g.poly([(W,D,0),(W,0,0),(W,0,3),(W,D,3)],'#a9682f')
    g.poly([(2.5,D,0),(10.5,D,0),(10.5,D,14.5),(2.5,D,14.5)],'#9a5423','#5b3414',1.1);g.poly([(4.3,D,8),(8.7,D,8),(8.7,D,12.6),(4.3,D,12.6)],'#fde68a','#5b3414',.8);g.ell((9.8,D,4.6),.8,.8,'#fbbf24')
    g.poly([(13.5,D,5.5),(28,D,5.5),(28,D,14),(13.5,D,14)],'#fcd34d','#8a5a2b',1.1)
    a,b=g.p(20.7,D,6.4)
    g.raw('<path d="M%.1f %.1fl8 3.200v1.600q-1 2.200-4 1.100t-4-3.800z" fill="#475569"/>'%(a-4,b-4.2))
    # 遮雨棚（紅白條）
    n=6
    for i in range(n):
        x0,x1=12.5+16.*i/n,12.5+16.*(i+1)/n
        g.poly([(x0,D,16.4),(x1,D,16.4),(x1,D+4.5,12.4),(x0,D+4.5,12.4)],'#ef4444' if i%2==0 else '#fff')
    g.poly([(12.5,D,16.4),(28.5,D,16.4),(28.5,D+4.5,12.4),(12.5,D+4.5,12.4)],'none','#8f2418',1)
    g.poly([(W,15,7),(W,6.5,7),(W,6.5,15),(W,15,15)],'#fcd34d','#8a5a2b',1.2);g.lines([[(W,10.7,7),(W,10.7,15)]],'#8a5a2b',1)
    chimney(g,19,1,h+2,h+16,'#d9854a','#9a4a22','#7c2d12','#6b2410')
    g.gableX(W,D,h,10.5,'#f0d7a6','#ea5a42','#a32f1f','#7f1d14',line='#b93a28')
    a,b=g.p(W+.3,D/2,h+3)
    g.raw('<circle cx="%.1f" cy="%.1f" r="4.600" fill="#374151" stroke="#fff" stroke-width="1.100"/><path d="M%.1f %.1fl3.800 2" stroke="#374151" stroke-width="2.200" stroke-linecap="round"/><path d="M%.1f %.1fq0-2.700 3-2.600t2.700 2.500-2.600 2.700-3.100-2.600z" fill="#fff"/><circle cx="%.1f" cy="%.1f" r="1.200" fill="#fbbf24"/>'%(a,b,a+3.8,b+2.4,a-2.9,b,a,b))
    # 食材籃
    g.box(W-1,D+4,0,W+8,D+10,4.6,'#c98a4b','#8d5a2b','#5b3414','#5b3414',1)
    a,b=g.p(W+3.5,D+7,5)
    g.raw('<circle cx="%.1f" cy="%.1f" r="2.500" fill="#ef4444" stroke="#991b1b" stroke-width=".7"/><circle cx="%.1f" cy="%.1f" r="2.500" fill="#fb923c" stroke="#9a3412" stroke-width=".7"/><circle cx="%.1f" cy="%.1f" r="2.500" fill="#84cc16" stroke="#3f6212" stroke-width=".7"/>'%(a-3,b-.6,a+3,b-.8,a,b+.6))
    return g.svg()

def studio():
    W,D=32,25
    g=G(28,31);h=21;g.shadow(-2,-2,W+6,D+5)
    g.box(0,0,0,W,D,h,'#f4f7fb','#b9c6d8','#93a4bb','#3b4a63')
    g.poly([(0,D,0),(W,D,0),(W,D,2.6),(0,D,2.6)],'#64748b');g.poly([(W,D,0),(W,0,0),(W,0,2.6),(W,D,2.6)],'#475569')
    # 大片落地窗：看得到製圖桌和螢幕
    g.poly([(11.5,D,3.4),(30,D,3.4),(30,D,16.4),(11.5,D,16.4)],'#fff3c4','#3b4a63',1.3)
    g.poly([(13.5,D,5.4),(22,D,5.4),(20.4,D,11.6),(12.8,D,11.6)],'#fff','#2563eb',.9)
    g.lines([[(14.6,D,7),(20.4,D,7)],[(14.6,D,7),(14.4,D,10.4)],[(14.4,D,10.4),(20.2,D,7)]],'#2563eb',.8)
    g.poly([(22.6,D,8.4),(29.2,D,8.4),(29.2,D,14),(22.6,D,14)],'#0f2a4a','#1e293b',.9)
    g.lines([[(23.8,D,9.6),(28,D,9.6),(28,D,12.6),(25.4,D,12.6),(25.4,D,11),(23.8,D,11),(23.8,D,9.6)]],'#5eead4',.8)
    g.lines([[(12.4,D,4.8),(29.6,D,4.8)]],'#92400e',1.5);g.lines([[(22.2,D,3.4),(22.2,D,16.4)]],'#3b4a63',1)
    g.poly([(2.6,D,0),(9.4,D,0),(9.4,D,13.4),(2.6,D,13.4)],'#2563eb','#1e3a8a',1.1);g.poly([(4,D,6.4),(8,D,6.4),(8,D,11.6),(4,D,11.6)],'#bfdbfe');g.ell((8.3,D,4.6),.7,.7,'#fde047')
    g.poly([(W,20,6),(W,5,6),(W,5,15),(W,20,15)],'#9fd6f5','#3b4a63',1.3);g.lines([[(W,15,6),(W,15,15)],[(W,10,6),(W,10,15)]],'#3b4a63',1);g.lines([[(W,18.6,8),(W,16.2,13)],[(W,8.6,8),(W,6.2,13)]],'#fff',1,.8)
    # 平屋頂＋斜天窗
    g.box(-1.5,-1.5,h,W+1.5,D+1.5,h+2.6,'#3b82f6','#1d4ed8','#dbe5f1','#1e3a8a',1.1)
    z=h+2.6
    for y in (3,13):
        g.poly([(W-4,y,z),(W-4,y+9,z),(W-4,y,z+7)],'#94a3b8','#3b4a63',1)
        g.poly([(4,y+9,z),(W-4,y+9,z),(W-4,y,z+7),(4,y,z+7)],'#a8ddf8','#3b4a63',1)
        g.lines([[(4+(W-8)*i/4.,y+9,z),(4+(W-8)*i/4.,y,z+7)] for i in (1,2,3)],'#3b4a63',.8)
        g.lines([[(6.5,y+7,z+1.6),(6.5,y+2,z+5.4)]],'#fff',1.2,.8)
    # 門口的大三角板和鉛筆
    a,b=g.p(W+6,D+2,0)
    g.raw('<path d="M%.1f %.1fl13-5.500v-15.500z" fill="#fbbf24" fill-opacity=".95" stroke="#b45309" stroke-width="1.200" stroke-linejoin="round"/><path d="M%.1f %.1fl4.800-2v-6z" fill="#fff" opacity=".8" stroke="#b45309" stroke-width=".8" stroke-linejoin="round"/>'%(a-5,b+1,a+.6,b-3.6))
    a,b=g.p(5,D+7,0)
    g.raw('<path d="M%.1f %.1fl11.500 4.700" stroke="#7c2d12" stroke-width="4.200"/><path d="M%.1f %.1fl11.500 4.700" stroke="#f97316" stroke-width="2.800"/><path d="M%.1f %.1fl5 .4-3.500-3.900z" fill="#fde7c3" stroke="#7c2d12" stroke-width=".7" stroke-linejoin="round"/><path d="M%.1f %.1fl-2 -.8" stroke="#f9a8d4" stroke-width="4"/>'%(a-5,b-2,a-5,b-2,a+5.8,b+4.4,a-4.6,b-1.9))
    return g.svg()

def fish():
    g=G(31,26)
    W2,D2=27,33;h=7
    g.raw('<ellipse cx="33" cy="49" rx="31" ry="13" fill="#38bdf8" opacity=".5"/>')
    for x,y in ((2,D2-1),(W2-1,D2-1),(W2-1,2),(W2-1,17)):
        a,b=g.p(x,y,h);g.raw('<path d="M%.1f %.1fv9.500" stroke="#42230a" stroke-width="4.200" stroke-linecap="round"/><path d="M%.1f %.1fv9.500" stroke="#8a5626" stroke-width="2.400" stroke-linecap="round"/><ellipse cx="%.1f" cy="%.1f" rx="4" ry="1.500" fill="none" stroke="#e0f2fe" stroke-width="1"/>'%(a,b,a,b,a,b+10))
    g.box(0,0,h-2.6,W2,D2,h,'#a4682f','#7a481c','#d9a05f','#4a2a10',1.2)
    g.lines([[(0,y,h),(W2,y,h)] for y in range(4,D2,4)],'#96602d',1)
    g.lines([[(3,1,h),(3,D2,h)],[(W2-3,1,h),(W2-3,D2,h)]],'#b77f42',.7,.8)
    def post(x,y,z=8.5):
        a,b=g.p(x,y,h);g.raw('<path d="M%.1f %.1fv-%g" stroke="#42230a" stroke-width="4.400" stroke-linecap="round"/><path d="M%.1f %.1fv-%g" stroke="#b5793c" stroke-width="2.700" stroke-linecap="round"/><path d="M%.1f %.1fh3.400" stroke="#fff3d6" stroke-width="1.500"/>'%(a,b,z,a,b,z,a-1.7,b-z+3))
    def rope(p,q):
        a,b=g.p(p[0],p[1],h+6.5);c,d=g.p(q[0],q[1],h+6.5);g.raw('<path d="M%.1f %.1fQ%.1f %.1f %.1f %.1f" stroke="#f5deb3" stroke-width="1.300" fill="none"/>'%(a,b,(a+c)/2,(b+d)/2+4,c,d))
    post(1.5,1.5);post(1.5,17);post(1.5,D2-1.5)
    rope((1.5,1.5),(1.5,17));rope((1.5,17),(1.5,D2-1.5))
    # 木箱（裝魚）、水桶
    g.box(6,3,h,15,10,h+6,'#e0a35c','#a4682f','#5b3414','#4a2a10',1);g.lines([[(6,10,h+3),(15,10,h+3)],[(15,10,h+3),(15,3,h+3)]],'#7a481c',.8)
    a,b=g.p(10.5,6.5,h+6);g.raw('<path d="M%.1f %.1fq4-4 8-.5l2.500-2v5l-2.500-1.800q-4 3-8-.7z" fill="#fbbf24" stroke="#b45309" stroke-width=".8" stroke-linejoin="round"/><path d="M%.1f %.1fq3.500-3.500 7-.4l2.200-1.700v4.400l-2.200-1.600q-3.500 2.600-7-.7z" fill="#93c5fd" stroke="#1d4ed8" stroke-width=".8" stroke-linejoin="round"/>'%(a-6.5,b-.6,a-3,b+1.8))
    a,b=g.p(11,22,h);g.raw('<path d="M%.1f %.1fl1 7q3.300 1.800 6.600 0l1-7z" fill="#94a3b8" stroke="#334155" stroke-width="1.100" stroke-linejoin="round"/><ellipse cx="%.1f" cy="%.1f" rx="4.300" ry="1.800" fill="#38bdf8" stroke="#334155" stroke-width="1.100"/>'%(a-4.3,b-7,a,b-7))
    post(W2-1.5,1.5);post(W2-1.5,D2-1.5)
    # 釣竿
    a,b=g.p(W2-3,16,h)
    g.raw('<path d="M%.1f %.1fL59 5" stroke="#5a1f0c" stroke-width="2.600" stroke-linecap="round"/><path d="M%.1f %.1fL59 5" stroke="#c2562a" stroke-width="1.300" stroke-linecap="round"/><circle cx="%.1f" cy="%.1f" r="2" fill="#e2e8f0" stroke="#475569" stroke-width=".9"/><path d="M59 5q4 19 2 40" stroke="#fff" stroke-width=".9" fill="none"/><circle cx="61" cy="46" r="2.200" fill="#ef4444" stroke="#fff" stroke-width=".8"/><ellipse cx="61" cy="48.600" rx="4.200" ry="1.500" fill="none" stroke="#e0f2fe" stroke-width=".9"/>'%(a,b,a,b,a+2,b-5))
    return g.svg()

def temple(st='@st@',sh='@sh@',dk='@dk@'):
    g=G(80,64);W3,D3=46,56
    def bx(m,z0,z1): g.box(-m,-m,z0,W3+m,D3+m,z1,st,sh,st,dk,1.3)
    g.poly([(-12,-10,0),(W3+13,-10,0),(W3+13,D3+13,0),(-12,D3+13,0)],'#10240c',op=.2)
    bx(9,0,4);bx(5.5,4,8);bx(2,8,12)
    zb,zt=12,40
    g.poly([(8,D3-8,zb),(W3-8,D3-8,zb),(W3-8,D3-8,zt),(8,D3-8,zt)],st,dk,1);g.poly([(W3-8,D3-8,zb),(W3-8,4,zb),(W3-8,4,zt),(W3-8,D3-8,zt)],dk,dk,1)
    g.poly([(16,D3-8,zb),(30,D3-8,zb),(30,D3-8,zb+17),(27,D3-8,zb+21),(19,D3-8,zb+21),(16,D3-8,zb+17)],'#232830',dk,1)
    def col(x,y):
        a,b=g.p(x,y,zb);H=zt-zb
        g.raw('<path d="M%.1f %.1fv-%gh7.600v%gq-3.800 2.400-7.600 0z" fill="%s" stroke="%s" stroke-width="1.100"/><path d="M%.1f %.1fv-%gh3v%gq-1.500.8-3 1.200z" fill="%s"/><path d="M%.1f %.1fv-%g" stroke="%s" stroke-width=".9" opacity=".6"/>'%(a-3.8,b,H,H,st,dk,a+.6,b+.4,H,H,sh,a-1.6,b,H,sh))
        g.raw('<path d="M%.1f %.1fh10v3.200h-10zM%.1f %.1fh10v3h-10z" fill="%s" stroke="%s" stroke-width=".9"/>'%(a-5,b-H-.4,a-5,b-1.4,st,dk))
    for y in (4,20.5,37): col(W3-2.5,y)
    for x in (2.5,15.5,30): col(x,D3-2.5)
    col(W3-2.5,D3-2.5)
    g.box(-2,-2,zt,W3+2,D3+2,zt+5,st,sh,st,dk,1.3)
    z,rh,m,o=zt+5,17,W3/2.,3
    g.poly([(-o,-o,z),(-o,D3+o,z),(m,D3+o,z+rh),(m,-o,z+rh)],sh,dk,1.2)
    g.poly([(-o,D3+o,z),(W3+o,D3+o,z),(m,D3+o,z+rh)],st,dk,1.4)
    g.poly([(7,D3+o,z+2.4),(W3-7,D3+o,z+2.4),(m,D3+o,z+rh-4)],sh,dk,.8)
    g.poly([(W3+o,D3+o,z),(W3+o,-o,z),(m,-o,z+rh),(m,D3+o,z+rh)],sh,dk,1.4)
    g.lines([[(W3+o,y,z),(m,y,z+rh)] for y in (7,16,25,34,43,52)],dk,.9,.55)
    g.lines([[(m,-o,z+rh),(m,D3+o,z+rh)]],st,2)
    a,b=g.p(m,D3+o,z+7);g.raw('<circle cx="%.1f" cy="%.1f" r="3.200" fill="#fff7d6" stroke="%s" stroke-width="1"/>'%(a,b,dk))
    orb=[g.p(x,y,1.5) for x,y in ((-6,D3+10),(W3*.5-3,D3+10),(W3+10,D3+10),(W3+10,D3*.5-3),(W3+10,-6))]
    return ''.join(g.o),[(round(a,1),round(b,1)) for a,b in orb]

# ---- 圓柱、圓錐、四坡屋頂、門面朝左的山形屋頂 ----
def cyl(g,x,y,z0,z1,r,l,d,t,st,w=1.1,r1=None):
    r1=r if r1 is None else r1
    a,b=g.p(x,y,z0);c=g.p(x,y,z1)[1];R,Q=r*1.23,r*.594;R1,Q1=r1*1.23,r1*.594
    g.raw('<path d="M%.1f %.1fL%.1f %.1fA%.1f %.1f 0 0 0 %.1f %.1fL%.1f %.1fz" fill="%s" stroke="%s" stroke-width="%g" stroke-linejoin="round"/>'%(a-R1,c,a-R,b,R,Q,a+R,b,a+R1,c,l,st,w))
    g.raw('<path d="M%.1f %.1fL%.1f %.1fA%.1f %.1f 0 0 0 %.1f %.1fL%.1f %.1fz" fill="%s"/>'%(a+R1*.25,c+Q1*.9,a+R*.25,b+Q*.97,R,Q,a+R-.4,b,a+R1-.4,c,d))
    if t: g.raw('<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f" fill="%s" stroke="%s" stroke-width="%g"/>'%(a,c,R1,Q1,t,st,w))
def cone(g,x,y,z0,z1,r,l,d,st,w=1.1):
    a,b=g.p(x,y,z0);c=g.p(x,y,z1)[1];R,Q=r*1.23,r*.594
    g.raw('<path d="M%.1f %.1fL%.1f %.1fA%.1f %.1f 0 0 0 %.1f %.1fz" fill="%s" stroke="%s" stroke-width="%g" stroke-linejoin="round"/>'%(a,c,a-R,b,R,Q,a+R,b,l,st,w))
    g.raw('<path d="M%.1f %.1fL%.1f %.1fA%.1f %.1f 0 0 0 %.1f %.1fz" fill="%s"/>'%(a,c+1,a+R*.2,b+Q*.97,R,Q,a+R-.8,b,d))
def hip(g,x0,y0,x1,y1,z0,z1,ins,l,d,t,st,w=1.1,line=None,n=3):
    X0,Y0,X1,Y1=x0+ins,y0+ins,x1-ins,y1-ins
    g.poly([(x0,y1,z0),(x1,y1,z0),(X1,Y1,z1),(X0,Y1,z1)],l,st,w)
    g.poly([(x1,y1,z0),(x1,y0,z0),(X1,Y0,z1),(X1,Y1,z1)],d,st,w)
    if X1-X0>.5: g.poly([(X0,Y0,z1),(X1,Y0,z1),(X1,Y1,z1),(X0,Y1,z1)],t,st,w)
    if line: g.lines([[(x0+(x1-x0)*i/n,y1,z0),(X0+(X1-X0)*i/n,Y1,z1)] for i in range(1,n)]+[[(x1,y1+(y0-y1)*i/n,z0),(X1,Y1+(Y0-Y1)*i/n,z1)] for i in range(1,n)],line,.8,.8)
def gableY(g,W,D,h,rh,wall,near,far,edge,ox=2,oy=2.2,line=None):
    m=W/2.;k=rh/m;zf=h-ox*k
    g.poly([(-ox,-oy,zf),(-ox,D+oy,zf),(m,D+oy,h+rh),(m,-oy,h+rh)],far,edge)
    g.poly([(0,D,h),(W,D,h),(m,D,h+rh)],wall,edge)
    g.poly([(-ox,D+oy,zf),(m,D+oy,h+rh),(W+ox,D+oy,zf),(W+ox,D+oy,zf-2.4),(m,D+oy,h+rh-2.6),(-ox,D+oy,zf-2.4)],far,edge,1)
    g.poly([(W+ox,D+oy,zf),(W+ox,-oy,zf),(m,-oy,h+rh),(m,D+oy,h+rh)],near,edge)
    g.poly([(W+ox,D+oy,zf),(W+ox,-oy,zf),(W+ox,-oy,zf-2.4),(W+ox,D+oy,zf-2.4)],far,edge,1)
    if line: g.lines([[(W+ox,D+oy-(D+2*oy)*i/6.,zf),(m,D+oy-(D+2*oy)*i/6.,h+rh)] for i in range(1,6)],line,.9,.8)

def bush(g,x,y,r,a='#5fb83a',b='#2f7d22'):
    c,d=g.p(x,y,0);B=((-.75,-.6,.75),(.75,-.6,.75),(0,-1.15,.9))
    g.raw('<g fill="%s">'%b+''.join('<circle cx="%.1f" cy="%.1f" r="%.1f"/>'%(c+u*r,d+v*r,q*r+.9) for u,v,q in B)+'</g><g fill="%s">'%a+''.join('<circle cx="%.1f" cy="%.1f" r="%.1f"/>'%(c+u*r,d+v*r,q*r) for u,v,q in B)+'</g><circle cx="%.1f" cy="%.1f" r="%.1f" fill="#a3e06a"/>'%(c-r*.25,d-r*1.4,r*.35))

def depot():
    W,D=29,25
    g=G(31,32);h=17;g.shadow(-3,-2,W+6,D+5)
    g.box(0,0,0,W,D,h,'#e0a55c','#a96f31','#8d5a2b','#5b3414')
    g.lines([[(W,y,0),(W,y,h)] for y in (5,10,15,20)]+[[(x,D,0),(x,D,h)] for x in (3,26)],'#7a4a20',.9,.8)
    g.poly([(5,D,0),(24,D,0),(24,D,14),(5,D,14)],'#7a4320','#4a200a',1.3)
    g.poly([(6.6,D,1.2),(13.6,D,1.2),(13.6,D,12.8),(6.6,D,12.8)],'#c2713a');g.poly([(15.4,D,1.2),(22.4,D,1.2),(22.4,D,12.8),(15.4,D,12.8)],'#c2713a')
    g.lines([[(6.6,D,1.2),(13.6,D,12.8)],[(13.6,D,1.2),(6.6,D,12.8)],[(15.4,D,1.2),(22.4,D,12.8)],[(22.4,D,1.2),(15.4,D,12.8)]],'#fbe3b5',1.3)
    gableY(g,W,D,h,11,'#e0a55c','#4f86b8','#2f5b86','#1d3a57',line='#2f5b86')
    a,b=g.p(W/2.,D+.3,h+4);g.raw('<circle cx="%.1f" cy="%.1f" r="2.700" fill="#fde68a" stroke="#5b3414" stroke-width="1.100"/>'%(a,b))
    # 木箱和木桶
    def crate(x,y,z,c=6.5):
        g.box(x,y,z,x+c,y+c,z+c,'#edbb74','#b57b3b','#f6d59c','#5b3414',1);g.lines([[(x,y+c,z),(x+c,y+c,z+c)],[(x+c,y+c,z),(x+c,y,z+c)]],'#8a5626',.9)
    crate(W+2,D-9,0);crate(W+3.5,D-1.5,0);crate(W+2.6,D-6,6.5,5.4)
    cyl(g,1,D+8,0,7,2.9,'#b9743a','#8a4f22','#e0a55c','#4a200a',1);a,b=g.p(1,D+8,0)
    g.raw('<path d="M%.1f %.1fq3.500 2 7 0M%.1f %.1fq3.500 2 7 0" stroke="#475569" stroke-width="1" fill="none"/>'%(a-3.5,b-1,a-3.5,b-4.4))
    return g.svg()

def fountain():
    g=G(32,44)
    g.raw('<ellipse cx="32" cy="47" rx="30" ry="13.500" fill="#10240c" opacity=".2"/>')
    cyl(g,0,0,0,6,22,'#dfe5ec','#a9b4c1','#eef2f6','#5c6a7a',1.3)
    a,b=g.p(0,0,6);g.raw('<ellipse cx="32" cy="%.1f" rx="23" ry="10.800" fill="#2aa5e0" stroke="#5c6a7a" stroke-width="1"/><path d="M15 %.1fq17 9.500 34 0" stroke="#bae6fd" stroke-width="1.400" fill="none" stroke-linecap="round"/><path d="M19 %.1fq13 5.500 26 0" stroke="#7dd3fc" stroke-width="1.200" fill="none" stroke-linecap="round"/>'%(b,b+2.6,b+.2))
    cyl(g,0,0,6,18,3.4,'#e8edf2','#a9b4c1',None,'#5c6a7a',1.1)
    c=g.p(0,0,20)[1]
    g.raw('<path d="M20 %.1fq1.500 6.500 12 6.500t12-6.500z" fill="#dfe5ec" stroke="#5c6a7a" stroke-width="1.200" stroke-linejoin="round"/><path d="M34 %.1fq8.500-1 9.500-6.200h-6z" fill="#a9b4c1"/><ellipse cx="32" cy="%.1f" rx="12" ry="4.600" fill="#38bdf8" stroke="#5c6a7a" stroke-width="1.200"/>'%(c,c+6.2,c))
    g.raw('<g fill="none" stroke="#e0f6ff" stroke-linecap="round"><path d="M32 %.1fV7" stroke-width="3.400"/><path d="M32 9q-7-4-10 14M32 9q7-4 10 14" stroke-width="2.200"/><path d="M21 %.1fq-4 3-5 13M43 %.1fq4 3 5 13" stroke-width="2"/></g><g fill="#fff"><circle cx="32" cy="5.500" r="2.300"/><circle cx="25" cy="7.500" r="1.200"/><circle cx="39.500" cy="7" r="1.200"/><circle cx="16" cy="%.1f" r="1.300"/><circle cx="48" cy="%.1f" r="1.300"/></g>'%(c,c+2,c+2,b-1,b-1))
    return g.svg()

def tower():
    # 紅白鐵塔（跟選單的 🗼 同一種樣子）：四腳外張、底部拱形、白色瞭望台、紅白相間的上段和天線（48×78）
    import math
    g=G(24,55);st='#7a1212';RL,RD='#f0413a','#b81f22';WL,WD='#ffffff','#cfd6df'
    g.poly([(-15,-13,0),(17,-13,0),(17,17,0),(-15,17,0)],'#10240c',op=.22)
    P=[(0,13),(5,10.2),(11,7.7),(18,5.7),(26,4.3),(30,3.5),(36,2.8),(42,2.2),(47,1.7)]
    def w(z):
        for (a,u),(b,v) in zip(P,P[1:]):
            if z<=b: return u+(v-u)*(z-a)/float(b-a)
        return P[-1][1]
    F={'l':lambda q,z:(q*w(z),w(z),z),'r':lambda q,z:(w(z),-q*w(z),z),'bl':lambda q,z:(-w(z),q*w(z),z),'br':lambda q,z:(q*w(z),-w(z),z)}
    # 底段：左右兩腳加拱形開口
    def base(f,c,e):
        q=F[f];o=[(-1,0),(-1,5),(-1,11),(-1,13),(1,13),(1,11),(1,5),(1,0),(.62,0)]+[(.62*math.cos(t*math.pi/8),8.6*math.sin(t*math.pi/8)) for t in range(1,8)]+[(-.62,0)]
        g.poly([q(*k) for k in o],c,e,1.1)
    base('bl','#8f1719','#5f0d0d');base('br','#7d1214','#5f0d0d')
    def seg(z0,z1,l,d):
        g.poly([F['l'](-1,z0),F['l'](1,z0),F['l'](1,z1),F['l'](-1,z1)],l,st,1);g.poly([F['r'](-1,z0),F['r'](1,z0),F['r'](1,z1),F['r'](-1,z1)],d,st,1)
    def X(z0,z1,l,d,k=.9):
        for f,c in (('l',l),('r',d)): g.lines([[F[f](-.86,z0),F[f](.86,z1)],[F[f](.86,z0),F[f](-.86,z1)]],c,k)
    base('l',RL,st);base('r',RD,st)
    seg(13,18.5,RL,RD);seg(18.5,25,RL,RD)
    X(13.4,18.2,'#ffc2b8','#f0807a');X(19,24.6,'#ffc2b8','#f0807a')
    # 主瞭望台：白色平台、一圈亮燈的玻璃窗
    def deck(r,z,h,win=True):
        g.box(-r,-r,z,r,r,z+h,WL,WD,'#eef2f6',st,1.1)
        if win:
            m=z+h*.32;n=z+h*.76
            g.poly([(-r+.7,r,m),(r-.7,r,m),(r-.7,r,n),(-r+.7,r,n)],'#38a3dc');g.poly([(r,r-.7,m),(r,-r+.7,m),(r,-r+.7,n),(r,r-.7,n)],'#1f6fa8')
    deck(6.4,25,5.4)
    # 上段：紅白相間
    for k,(a,b) in enumerate(zip((30.4,34.2,38,41.8),(34.2,38,41.8,45.4))): seg(a,b,*((RL,RD) if k%2==0 else (WL,WD)))
    deck(3,45.4,3,False)
    # 天線：紅、白、紅，頂端亮燈
    a,b=g.p(0,0,48.4)
    g.raw('<path d="M%.1f %.1fV-6" stroke="#7a1212" stroke-width="3.400" stroke-linecap="round"/><path d="M%.1f %.1fV-6" stroke="#f0413a" stroke-width="1.900" stroke-linecap="round"/><path d="M%.1f %.1fv-4" stroke="#fff" stroke-width="1.900"/><circle cx="%.1f" cy="-7" r="1.500" fill="#fde047" stroke="#7a1212" stroke-width=".8"/>'%(a,b,a,b,a,b-4,a))
    return g.svg('0 -10 48 78',' class="isl-art" style="overflow:visible"')

HC=' class="isl-art" style="overflow:visible"'
def win(g,W,D,face,u,z,w=6,h=7,st='#5b3414',c='#fde68a'):
    P=(lambda a,q:(a,D,q)) if face=='l' else (lambda a,q:(W,D-a,q))
    g.poly([P(u,z),P(u+w,z),P(u+w,z+h),P(u,z+h)],c,st,1.2);g.lines([[P(u+w/2.,z),P(u+w/2.,z+h)],[P(u,z+h/2.),P(u+w,z+h/2.)]],st,.8)
def door(g,D,u,w,h,c='#8b4a1f',st='#4a200a'):
    g.poly([(u,D,0),(u+w,D,0),(u+w,D,h),(u,D,h)],c,st,1.2);g.ell((u+w-1.5,D,h*.45),.8,.8,'#fbbf24')
def house1():
    g=G(32,44);g.raw('<ellipse cx="33" cy="47" rx="26" ry="10.500" fill="#10240c" opacity=".2"/>')
    cyl(g,0,0,0,15,14.5,'#e2b377','#b98246',None,'#6b3d16',1.3)
    g.raw('<path d="M17.500 50.500l2.200-13.500h7.600l.4 15.600q-6-.4-10.200-2.100z" fill="#5b3414" stroke="#3d210b" stroke-width="1.200" stroke-linejoin="round"/><path d="M38 41.500l6-1.500.3 6-6 1.700z" fill="#fde68a" stroke="#6b3d16" stroke-width="1.200" stroke-linejoin="round"/>')
    cone(g,0,0,13,42,19.5,'#e9c25c','#c08f2e','#7a5212',1.4)
    a,b=g.p(0,0,42);z=g.p(0,0,13)[1]
    g.raw('<path d="M32 4L19 %.1fM32 4l-5 %.1fM32 4l5.500 %.1fM32 4l14 %.1f" stroke="#9a6d1c" stroke-width="1" fill="none" opacity=".8"/><path d="M15 27q17 9 34 0M22 17q10 5 20 0" stroke="#9a6d1c" stroke-width="1.200" fill="none"/><path d="M29 5l3-5 3 5z" fill="#c08f2e" stroke="#7a5212" stroke-width="1.100" stroke-linejoin="round"/>'%(z+8,z+6.5,z+6.5,z+4.4))
    return g.svg(cls=HC)
def house2():
    g=base();h=19;g.shadow(-3,-2,W+6,D+5)
    g.box(0,0,0,W,D,h,'#fff3d9','#dcc39a','#ccc','#7a5a34');door(g,D,3,8,13);win(g,W,D,'l',16,5.5,8.5,8);win(g,W,D,'r',7,6,8,8)
    g.gableX(W,D,h,11,'#f0ddb8','#4b9be0','#2467a6','#173f69',line='#2f7cc4')
    bush(g,W+4,D+1,4);bush(g,15,D+4,3)
    return g.svg(cls=HC)
def house3():
    g=base();h=19;g.shadow(-3,-2,W+6,D+5);bush(g,-3,3,6)
    g.box(0,0,0,W,D,h,'#fff3d9','#e0c79e','#ccc','#7a5a34');g.poly([(0,D,0),(W,D,0),(W,D,3),(0,D,3)],'#c98a5a');g.poly([(W,D,0),(W,0,0),(W,0,3),(W,D,3)],'#a3673b')
    door(g,D,3,8,13.5,'#2f8f57','#14532d');win(g,W,D,'l',15.5,6,9,8);win(g,W,D,'r',7,6.5,8,8)
    chimney(g,19,1,h+2,h+15,'#d9854a','#9a4a22','#7c2d12','#6b2410')
    g.gableX(W,D,h,11,'#f0ddb8','#ee6b3b','#b03a17','#6b1d09',line='#c04a1e')
    # 白籬笆和花
    F=[(x,D+9) for x in range(-1,30,5)]
    g.lines([[(-1,D+9,2.4),(29,D+9,2.4)],[(-1,D+9,4.6),(29,D+9,4.6)]],'#8a97a6',1.8);g.lines([[(-1,D+9,2.4),(29,D+9,2.4)],[(-1,D+9,4.6),(29,D+9,4.6)]],'#fff',1)
    for x,y in F: g.lines([[(x,y,0),(x,y,6.4)]],'#8a97a6',2.6);g.lines([[(x,y,.2),(x,y,6.2)]],'#fff',1.6)
    for x,c in ((3,'#f472b6'),(13,'#fbbf24'),(22,'#f472b6')):
        a,b=g.p(x+1,D+5.5,2);g.raw('<circle cx="%.1f" cy="%.1f" r="1.700" fill="%s" stroke="#fff" stroke-width=".5"/>'%(a,b,c))
    bush(g,W+5,D-1,4.6)
    return g.svg(cls=HC)
def house4():
    g=G(28,30)
    def one(cx,cy,W,D,h,rh,walls,roof,wl,wr):
        q=G(cx,cy);q.shadow(-2,-2,W+4,D+4);q.box(0,0,0,W,D,h,walls[0],walls[1],'#ccc','#7a5a34');door(q,D,2.5,6.5,11,wl,'#3d210b');win(q,W,D,'l',12,4.5,7,7);win(q,W,D,'r',5,5,6.5,7)
        q.gableX(W,D,h,rh,walls[1],roof[0],roof[1],roof[2],1.8,1.8,2,line=roof[1]);return q.o
    q=[]
    q+=one(40,22,21,17,20,9.5,('#fdeccb','#d7bb8c'),('#4b9be0','#2467a6','#173f69'),'#8b4a1f',0)
    q+=one(20,34,23,18,17,9.5,('#fff6e2','#e3cba3'),('#ee6b3b','#b03a17','#6b1d09'),'#2f8f57',0)
    g.o=q;bush(G(20,34),26,17,4);b=G(20,34);bush(b,27,16,4.200);bush(b,14,24,3);g.o+=b.o
    return g.svg(cls=HC)
def house5():
    g=G(32,33);st='#6b5a7a';l,d,t='#f3e9f2','#bfa9c9','#dccbe2'
    g.poly([(-20,-18,0),(24,-18,0),(24,24,0),(-20,24,0)],'#10240c',op=.2)
    def cren(x0,y0,x1,y1,z,ax):
        n=4
        for i in range(n):
            u=(i+.15)/n;v=(i+.65)/n
            if ax=='x': g.box(x0+(x1-x0)*u,y0-2,z,x0+(x1-x0)*v,y0,z+2.6,l,d,t,st,.8)
            else: g.box(x0-2,y0+(y1-y0)*u,z,x0,y0+(y1-y0)*v,z+2.6,l,d,t,st,.8)
    def tw(x,y,z,zz,r):
        cyl(g,x,y,0,z,r,l,d,None,st,1.1);cone(g,x,y,z-1,zz,r+1.5,'#f2719c','#b93a6c','#7a1f45',1.1)
        a,b=g.p(x,y,z*.62);g.raw('<path d="M%.1f %.1fv-3.500q1.300-1.800 2.600 0v3.500z" fill="#4c3a63"/>'%(a-2.2,b+3))
    tw(-14,-14,22,36,4)
    # 中央主樓
    g.box(-8,-8,0,8,8,28,l,d,t,st,1.2)
    hip(g,-9.6,-9.6,9.6,9.6,27.5,41,9.6,'#f2719c','#b93a6c','#b93a6c','#7a1f45',1.2)
    a,b=g.p(0,0,41);g.raw('<path d="M%.1f %.1fv-7" stroke="#6b5a7a" stroke-width="1.200"/><path d="M%.1f %.1fl7 2-7 2.400z" fill="#fbbf24" stroke="#b45309" stroke-width=".7" stroke-linejoin="round"/>'%(a,b,a+.3,b-7))
    for f in ((-4,8,19),(4,8,19)): 
        a,b=g.p(*f);g.raw('<path d="M%.1f %.1fv-4q1.300-1.800 2.600 0v4z" fill="#fde68a" stroke="#6b5a7a" stroke-width=".8"/>'%(a-1.3,b))
    for f in ((8,3,19),(8,-4,19)):
        a,b=g.p(*f);g.raw('<path d="M%.1f %.1fv-4q1.300-1.800 2.600 0v4z" fill="#fcd34d" stroke="#6b5a7a" stroke-width=".8"/>'%(a-1.3,b))
    # 城牆和四角塔
    tw(14,-14,20,33,4);tw(-14,14,20,33,4)
    g.box(-14,12.5,0,14,15,11,l,d,t,st,1.1);g.box(12.5,-14,0,15,14,11,l,d,t,st,1.1)
    cren(-11,15,11,15,11,'x');cren(15,-11,15,11,11,'y')
    g.poly([(-5,15,0),(4,15,0),(4,15,6.5),(2,15,9),(-3,15,9),(-5,15,6.5)],'#6b3d16','#3d210b',1.2);g.lines([[(-.5,15,0),(-.5,15,9)]],'#a9713a',1)
    tw(15,15,21,35,4.6)
    return g.svg('-2 -17 68 68',HC)
def house6():
    g=G(32,38);st='#1f2f3d';wl,wd='#fffaf0','#d3cbbd';rl,rd,rt='#3f7f8c','#25525e','#2e6673';sl='#173a44'
    g.poly([(-22,-20,0),(25,-20,0),(25,25,0),(-22,25,0)],'#10240c',op=.2)
    # 石垣
    g.poly([(-19,19,0),(19,19,0),(16,16,9),(-16,16,9)],'#b9bec6',st,1.2);g.poly([(19,19,0),(19,-19,0),(16,-16,9),(16,16,9)],'#828a95',st,1.2)
    g.lines([[(-18,18,3),(18,18,3)],[(-17,17,6),(17,17,6)],[(18,18,3),(18,-18,3)],[(17,17,6),(17,-17,6)],[(-9,18.5,1),(-9,17.6,4)],[(3,18.5,1),(3,17.6,4)],[(-3,17.6,4),(-3,16.6,8)],[(9,17.6,4),(9,16.6,8)],[(18.5,-9,1),(17.6,-9,4)],[(18.5,4,1),(17.6,4,4)],[(17.6,-3,4),(16.6,-3,8)]],'#5d6570',.9)
    def fl(a,z,h,e,rh,ins):
        g.box(-a,-a,z,a,a,z+h,wl,wd,wl,st,1.1)
        for q in ((-.62,-.3),(-.12,.2),(.4,.72)):
            g.poly([(a*q[0],a,z+1.6),(a*q[1],a,z+1.6),(a*q[1],a,z+h-1.6),(a*q[0],a,z+h-1.6)],'#334155');g.poly([(a,-a*q[0],z+1.6),(a,-a*q[1],z+1.6),(a,-a*q[1],z+h-1.6),(a,-a*q[0],z+h-1.6)],'#1e293b')
        z+=h
        hip(g,-a-e,-a-e,a+e,a+e,z-.8,z+rh,e+ins,rl,rd,rt,sl,1.2,line=sl,n=6)
        g.lines([[(-a-e,a+e,z-.8),(a+e,a+e,z-.8),(a+e,-a-e,z-.8)]],'#f2c14e',1.3)
    fl(14,9,11,2.8,4.4,2.6);fl(10.6,24.4,10,2.6,4,2.6);fl(7.2,38.4,9.5,3,7.6,3.4)
    # 破風和金鯱
    z=19.6;g.poly([(-5,16.8,z),(5,16.8,z),(0,14.5,z+6)],'#fffaf0',sl,1.2);g.lines([[(-6,16.8,z),(0,14.5,z+6.6),(6,16.8,z)]],rt,2)
    a,b=g.p(-3,2,55.5);c,e=g.p(3,-2,55.5)
    for x,y,s in ((a,b,-1),(c,e,1)): g.raw('<path d="M%.1f %.1fh4l%.1f-7.500z" fill="#fbbf24" stroke="#92580a" stroke-width=".8" stroke-linejoin="round"/>'%(x-2,y+.8,s*3-2))
    return g.svg('-8 -23 80 80',HC)
import re
def tidy(s): return re.sub(r'(\d*\.\d*?)0+(?=[^\d.]|$)',lambda m:m.group(1).rstrip('.') or '0',s)
ART={k:tidy(f()) for k,f in dict(lumber=lumber,quarry=quarry,forge=forge,kitchen=kitchen,fish=fish,studio=studio,depot=depot).items()}
T,ORB=temple();T=tidy(T)
DECO=dict(fountain=tidy(fountain().replace('class="fac-svg"','class="isl-art"')),tower=tidy(tower()))
# 小屋外觀：1 草屋、2 小木屋、3～5 花園小屋、6～7 雙棟屋、8～10 城堡、11～16 天守閣
HOUSE=[tidy(f()) for f in (house1,house2,house3,house4,house5,house6)]
if __name__=='__main__':
    H='<!doctype html><meta charset=utf-8><body style="margin:0;background:#8cc63f;font:14px sans-serif">'
    def tp(c): 
        t=T.replace('@st@',c[0]).replace('@sh@',c[1]).replace('@dk@',c[2]);return '<svg viewBox="0 0 150 128" style="width:var(--w)">'+t+''.join('<circle cx="%g" cy="%g" r="5.5" fill="%s" stroke="#fff"/>'%(a,b,q) for (a,b),q in zip(ORB,('#38bdf8','#ef4444','#22c55e','#cbd5e1','#d6a35c')))+'</svg>'
    big=''.join('<div style="display:inline-block;margin:6px"><style>#%s svg{width:210px;height:210px}</style><div id="%s">%s</div></div>'%(k,k,v) for k,v in ART.items())
    small=''.join('<span style="display:inline-block;margin:8px"><style>.s svg{width:62px;height:62px}</style><span class="s">%s</span></span>'%v for v in ART.values())
    gold=('#f3d27a','#c9a24a','#8a6a24');gr=('#c9cdd3','#8d939b','#5f656d')
    H+='<style>.b svg{width:210px;height:210px;margin:4px}.c svg{width:84px;height:84px;margin:4px}</style><div class=b>'+''.join(HOUSE)+DECO['fountain']+DECO['tower']+ART['depot']+'</div><div class=c>'+''.join(HOUSE)+DECO['fountain']+DECO['tower']+ART['depot']+'</div>'
    H+=big+'<br><span style="--w:300px">'+tp(gold)+tp(gr)+'</span><span style="--w:112px">'+tp(gold)+'</span><br>'+small
    open(sys.argv[1]+'/prev.html','w',encoding='utf-8').write(H)
    print({k:len(v) for k,v in ART.items()},len(T),ORB)

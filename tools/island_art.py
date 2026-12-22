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
import re
def tidy(s): return re.sub(r'(\d*\.\d*?)0+(?=[^\d.]|$)',lambda m:m.group(1).rstrip('.') or '0',s)
ART={k:tidy(f()) for k,f in dict(lumber=lumber,quarry=quarry,forge=forge,kitchen=kitchen,fish=fish,studio=studio).items()}
T,ORB=temple();T=tidy(T)
if __name__=='__main__':
    H='<!doctype html><meta charset=utf-8><body style="margin:0;background:#8cc63f;font:14px sans-serif">'
    def tp(c): 
        t=T.replace('@st@',c[0]).replace('@sh@',c[1]).replace('@dk@',c[2]);return '<svg viewBox="0 0 150 128" style="width:var(--w)">'+t+''.join('<circle cx="%g" cy="%g" r="5.5" fill="%s" stroke="#fff"/>'%(a,b,q) for (a,b),q in zip(ORB,('#38bdf8','#ef4444','#22c55e','#cbd5e1','#d6a35c')))+'</svg>'
    big=''.join('<div style="display:inline-block;margin:6px"><style>#%s svg{width:210px;height:210px}</style><div id="%s">%s</div></div>'%(k,k,v) for k,v in ART.items())
    small=''.join('<span style="display:inline-block;margin:8px"><style>.s svg{width:62px;height:62px}</style><span class="s">%s</span></span>'%v for v in ART.values())
    gold=('#f3d27a','#c9a24a','#8a6a24');gr=('#c9cdd3','#8d939b','#5f656d')
    H+=big+'<br><span style="--w:300px">'+tp(gold)+tp(gr)+'</span><span style="--w:112px">'+tp(gold)+'</span><br>'+small
    open(sys.argv[1]+'/prev.html','w',encoding='utf-8').write(H)
    print({k:len(v) for k,v in ART.items()},len(T),ORB)

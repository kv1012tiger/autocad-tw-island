"""v285 小島背景圖補上、下緣：讀 docs/island-terrain-lvN.webp（上下被切平），補完岸邊後輸出 docs/island-land-lvN.webp。
原圖那一段的像素不動，只在上面加 Ts 列、下面加 Bs 列；網頁用負的 top/bottom 把多出來的部分放到島外。
用法：python tools/island_land.py [預覽資料夾]"""
import sys,os
import numpy as np,cv2
from PIL import Image
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','docs')
RATIO={1:1.8,2:2.0,3:2.6,4:3.2}          # 手機上島的高／寬（跟 .mi-scene 的 aspect-ratio 一致）
CT,CB=.13,.32                            # 上、下補的高度（島寬的比例）
rng=np.random.default_rng(7)
def load(n):
    a=np.asarray(Image.open(f'{D}/island-terrain-lv{n}.webp').convert('RGB')).astype(np.float32)
    h,w=a.shape[:2];return a,cv2.resize(a,(w,round(w*RATIO[n])),interpolation=cv2.INTER_CUBIC).clip(0,255)
def sm(v,k):
    v=np.asarray(v,np.float32);p=int(k*3);v2=np.concatenate([2*v[0]-v[p:0:-1],v,2*v[-1]-v[-2:-p-2:-1]])
    g=np.exp(-.5*(np.arange(-p,p+1)/k)**2);g/=g.sum();return np.convolve(v2,g,'valid')
def shore(a,side):
    """每一列海水和沙灘的交界 x（由外往內第一段連續的陸地）"""
    b=a if side=='L' else a[:,::-1];land=(b[...,0]-b[...,2]>45).astype(np.uint8)
    run=cv2.filter2D(land,-1,np.ones((1,9),np.uint8),anchor=(0,0),borderType=cv2.BORDER_CONSTANT)>=9
    x=run.argmax(1).astype(np.float32);x=cv2.medianBlur(x.reshape(-1,1).astype(np.float32),5).ravel()
    return x if side=='L' else a.shape[1]-1-x
def resample(p,step=1.):
    s=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))];t=np.arange(0,s[-1],step)
    return np.stack([np.interp(t,s,p[:,0]),np.interp(t,s,p[:,1])],1)
def normals(p,land):
    t=np.gradient(p,axis=0);t=np.stack([sm(t[:,0],6),sm(t[:,1],6)],1);t/=np.hypot(*t.T)[:,None]+1e-6
    return np.stack([-t[:,1],t[:,0]],1)*land
DO,DI=-40,34                              # 岸邊帶：海側 40、沙側 34
def strip(a,side,end):
    """把一側岸線攤平成 [弧長, 距離]；end='B' 從最下面往上數、'T' 從最上面往下數"""
    x=sm(shore(a,side),16);p=np.stack([x,np.arange(len(x),dtype=np.float32)],1)
    if end=='B':p=p[::-1]
    p=resample(p);nm=normals(p,1);mid=len(p)//2
    if (nm[mid,0]>0)!=(side=='L'):nm=-nm   # 法線朝內陸
    d=np.arange(DO,DI+1);X=p[:,None,0]+nm[:,None,0]*d;Y=p[:,None,1]+nm[:,None,1]*d
    ok=((X>1)&(X<a.shape[1]-2)&(Y>=0)&(Y<=a.shape[0]-1)).astype(np.float32)
    return cv2.remap(a,X.astype(np.float32),Y.astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE),ok,p
def noise(h,w,s,seed):
    r=np.random.default_rng(seed).random((int(h/s)+3,int(w/s)+3)).astype(np.float32)
    return cv2.resize(r,None,fx=s,fy=s,interpolation=cv2.INTER_CUBIC)[:h,:w]
def water(h,w,col,seed):
    r=np.random.default_rng(seed);n=int(h*w/900)+8
    P=np.stack([r.random(n)*w,r.random(n)*h],1).astype(np.float32);yy,xx=np.mgrid[0:h,0:w].astype(np.float32)
    xx=xx+(noise(h,w,24,seed+1)-.5)*26;yy=(yy+(noise(h,w,24,seed+2)-.5)*26)
    f1=np.full((h,w),1e9,np.float32);f2=f1.copy()
    for px,py in P:
        d=np.hypot(xx-px,(yy-py)*1.5);m=d<f1;f2=np.where(m,f1,np.minimum(f2,d));f1=np.where(m,d,f1)
    ln=np.exp(-((f2-f1)/2.6)**2)*np.clip(noise(h,w,50,seed+3)*1.6-.5,0,1)
    o=np.ones((h,w,3),np.float32)*col;o+=(noise(h,w,60,seed+4)-.5)[...,None]*np.array([10,26,22])
    o+=ln[...,None]*np.array([70,42,30])*.8
    return o
def star(o,x,y,r):
    h,w=o.shape[:2];yy,xx=np.mgrid[0:h,0:w].astype(np.float32);dx,dy=np.abs(xx-x),np.abs(yy-y)
    g=np.exp(-dx/(r*.09)-dy/(r*.42))+np.exp(-dy/(r*.09)-dx/(r*.42))+.45*np.exp(-(dx**2+dy**2)/(r*.35)**2)
    o+=(255-o)*np.clip(g,0,1)[...,None]
def poly(p,h,w,oy):
    m=np.zeros((h*4,w*4),np.uint8);cv2.fillPoly(m,[np.round((p+[0,oy])*4).astype(np.int32)],255)
    return cv2.resize(m,(w,h),interpolation=cv2.INTER_AREA).astype(np.float32)/255
def sand(h,w,seed):
    o=np.ones((h,w,3),np.float32)*np.array([243,202,134],np.float32)
    o+=(noise(h,w,46,seed)-.5)[...,None]*np.array([16,20,26])+(noise(h,w,3,seed+1)-.5)[...,None]*8;return o
def lerp(a,b,t):return a+(b-a)*(t[...,None] if t.ndim==a.ndim-1 else t)
def ss(x,a,b):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def cap(n,a,end,S1):
    """上或下補的那一塊（顯示比例）。S1：Lv1 乾淨（沒有石頭）的岸線"""
    H,W=a.shape[:2];C=round(W*(CT if end=='T' else CB));up=end=='T'
    L,okL,pL=strip(a,'L',end);R,okR,pR=strip(a,'R',end)
    xl,xr=pL[0,0],pR[0,0];w=xr-xl
    k=40;ml=abs((pL[k,1]-pL[0,1])/(pL[k,0]-pL[0,0]+1e-3));mr=abs((pR[k,1]-pR[0,1])/(pR[k,0]-pR[0,0]+1e-3))
    dep=C*.70 if up else C*{1:.29,2:.35,3:.38,4:.40}[n]
    q=np.linspace(0,1,1200);u=np.abs(2*q-1);pw=np.clip(np.where(q<.5,ml,mr)*w/(2*dep),2.1,9 if up else 5)
    y=dep*(1-u**pw);y+=np.sin(q*w/33+n)*4*np.sin(q*np.pi)**.5+np.sin(q*w/71+2*n)*4*np.sin(q*np.pi)**.5
    cur=resample(np.stack([xl+q*w,sm(y,8)],1).astype(np.float32))   # y：離原圖邊緣多遠（往外為正）
    # 兩端各接一段原圖裡的岸線，轉角的浪花才會連過去
    E=90;ext=lambda p:np.stack([p[1:E+1,0],-np.abs(p[1:E+1,1]-p[0,1])],1)[::-1]
    cur=np.r_[ext(pL),cur,ext(pR)[::-1]].astype(np.float32);cur=np.stack([sm(cur[:,0],5),sm(cur[:,1],5)],1);N=len(cur);yy,xx=np.mgrid[0:C,0:W].astype(np.float32);pt=np.stack([xx.ravel(),yy.ravel()+.5],1)
    dist=np.empty(len(pt),np.float32);idx=np.empty(len(pt),np.int32)
    for i in range(0,len(pt),20000):
        d=(pt[i:i+20000,None,0]-cur[None,:,0])**2+(pt[i:i+20000,None,1]-cur[None,:,1])**2
        idx[i:i+20000]=d.argmin(1);dist[i:i+20000]=np.sqrt(d.min(1))
    inside=poly(np.r_[cur,[[cur[-1,0],-400],[cur[0,0],-400]]],C,W,0).ravel()>.5
    sd=np.where(inside,dist,-dist).reshape(C,W);idx=idx.reshape(C,W).astype(np.float32)
    edge=a[2] if up else a[-3];cl=edge[4:max(8,int(xl)-45)].mean(0);cr=edge[min(W-9,int(xr)+45):-4].mean(0)
    col=lerp(np.ones((C,W,3),np.float32)*cl,np.ones((C,W,3),np.float32)*cr,xx/W)
    wa=water(C,W,col,n*10+(1 if up else 5));sa=sand(C,W,n*10+3)
    # 岸邊帶：兩端先用自己的岸線（鏡射，接縫連續），再換成 Lv1 沒有石頭的岸線
    def band(St,ok,base,s):
        X=(sd-DO).astype(np.float32);v=cv2.remap(St,X,s,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
        o=cv2.remap(ok,X,s,cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT);return v,o
    sl,sr=np.abs(idx-E).astype(np.float32),np.abs(N-1-E-idx).astype(np.float32);v1,o1=band(L,okL,0,sl);v2,o2=band(R,okR,0,sr);w1,q1=band(S1[0][0][150:],S1[0][1][150:],0,sl);w2,q2=band(S1[1][0][150:],S1[1][1][150:],0,sr)
    k1,k2=ss(o1,.6,1.),ss(o2,.6,1.);v1,o1,v2,o2=lerp(w1,v1,k1),np.maximum(o1,q1),lerp(w2,v2,k2),np.maximum(o2,q2)   # 原圖外面取不到的，用乾淨岸線補
    far=30 if up else 90
    A,oa=lerp(v1,w1,ss(sl,far*.4,far)),lerp(o1,q1,ss(sl,far*.4,far));B,ob=lerp(v2,w2,ss(sr,far*.4,far)),lerp(o2,q2,ss(sr,far*.4,far))
    t=ss(idx,N/2-45,N/2+45);bd,ob=lerp(A,B,t),lerp(oa,ob,t)
    o=np.where((sd>0)[...,None],sa,wa)
    m=ss(sd,DO+2,DO+16)*(1-ss(sd,6,18))*np.clip(ob,0,1);o=lerp(o,bd,m)
    return o,sd,cur,(xl,xr),wa
def membrane(o,edge,mask,ln):
    """讓補的第一列和原圖邊緣同色，差異往外慢慢消失"""
    d=(edge-o[0])*mask[0][:,None]
    wat=o[0,:,2]>o[0,:,0]+60;d[wat]=np.minimum(d[wat],12)   # 海面那段不把浪花的白色往外拖
    ln=np.broadcast_to(np.asarray(ln,np.float32),(o.shape[1],))[:,None]
    for j in range(min(len(o),int(ln.max()*4))):
        k=1+int(j*.9)//2*2;dd=cv2.blur(d[None],(k,1),borderType=cv2.BORDER_REPLICATE)[0] if k>1 else d
        o[j]+=dd*np.exp(-j/ln)*mask[j][:,None]
    return o
ROCK={1:[(248,330,3),(332,387,3),(387,463,6),(464,545,3)],2:[(200,265,3),(265,334,9),(337,424,17),(424,511,18),(512,601,8)],
      3:[(239,295,6),(296,388,17),(389,463,22),(464,531,18),(531,600,8)],4:[(244,300,9),(300,335,15),(336,399,20),(400,471,25),(471,541,23),(541,616,13)]}
def bottom(n,a,S1):
    H,W=a.shape[:2];o,sd,cur,(xl,xr),_=cap(n,a,'B',S1);C=len(o);f=RATIO[n]*W/SRC[n][0]
    yy,xx=np.mgrid[0:C,0:W].astype(np.float32);rk=np.zeros((C,W),np.float32);bot=np.zeros(W,np.float32);seam=np.zeros(W,np.float32)
    for x0,x1,e in ROCK[n]:
        i=np.arange(x0,x1+1);u=np.abs((i-x0)/(x1-x0)*2-1);bot[i]=np.maximum(bot[i],e*f*(1-.45*u**4)*(1-.06*np.sin(u*9)));seam[i]=np.maximum(seam[i],u**12)
    a0,a1=ROCK[n][0][0],ROCK[n][-1][1];X=np.arange(W);bot*=ss(X,a0,a0+34)*(1-ss(X,a1-34,a1))
    rk=ss(bot[None]-yy,-.8,.8)*(bot[None]>1)
    col=np.zeros(W,np.float32);col[ROCK[n][0][0]-4:ROCK[n][-1][1]+5]=1;col=cv2.blur(col[None],(7,1))[0]
    o=membrane(o,a[-1],np.repeat((1-col)[None],C,0),20+45*(1-ss(np.arange(W),xl-60,xl-10)*(1-ss(np.arange(W),xr+10,xr+60))))
    # 石頭底部在沙灘上的影子
    sh=cv2.GaussianBlur(np.vstack([np.repeat(rk[:1],30,0),rk]),(0,0),7)[30:];sh=np.vstack([np.repeat(sh[:1],7,0),sh])[:C]
    o=lerp(o,o*np.array([.66,.55,.45],np.float32),np.clip(sh*1.15,0,1)*(1-rk)*.8*(sd>6))
    r=np.stack([a[np.clip(H-1-np.round(j*.55).astype(int),0,H-1)] for j in range(C)]);r=cv2.GaussianBlur(r,(1,5),0)
    v=np.clip(yy/np.maximum(bot[None],1),0,1);r=r*(1-.24*v**2)[...,None]*(1-.16*seam[None]*v)[...,None]
    return lerp(o,r,rk)
def tree(a,cx,cy,rx,ry):
    """從原圖剪下一叢樹冠（顯示比例）"""
    x0,y0,x1,y1=int(cx-rx-8),int(cy-ry-8),int(cx+rx+8),int(cy+ry+8);c=a[y0:y1,x0:x1].clip(0,255).astype(np.uint8)
    h,w=c.shape[:2];yy,xx=np.mgrid[0:h,0:w];d=((xx-w/2)/rx)**2+((yy-h/2)/ry)**2
    m=np.full((h,w),cv2.GC_BGD,np.uint8);m[d<1.12]=cv2.GC_PR_FGD;m[d<.7]=cv2.GC_FGD
    g=np.zeros((1,65));b=np.zeros((1,65));cv2.grabCut(c[...,::-1].copy(),m,None,g,b,4,cv2.GC_INIT_WITH_MASK)
    k=((m==1)|(m==3)).astype(np.uint8);k=cv2.morphologyEx(k,cv2.MORPH_OPEN,np.ones((7,7),np.uint8));k=cv2.morphologyEx(k,cv2.MORPH_CLOSE,np.ones((9,9),np.uint8))
    return c.astype(np.float32),cv2.GaussianBlur(cv2.erode(k,np.ones((3,3),np.uint8)).astype(np.float32),(0,0),.9)
def put(o,t,x,y,s,flip=False,dark=1.):
    c,m=t;c=cv2.resize(c,None,fx=s,fy=s,interpolation=cv2.INTER_AREA);m=cv2.resize(m,None,fx=s,fy=s,interpolation=cv2.INTER_AREA)
    if flip:c,m=c[:,::-1],m[:,::-1]
    h,w=m.shape;x,y=int(x-w/2),int(y-h/2);X0,Y0=max(0,x),max(0,y);X1,Y1=min(o.shape[1],x+w),min(o.shape[0],y+h)
    c,m=c[Y0-y:Y1-y,X0-x:X1-x]*dark,m[Y0-y:Y1-y,X0-x:X1-x];o[Y0:Y1,X0:X1]=lerp(o[Y0:Y1,X0:X1],c,m)
def top(n,a,S1):
    H,W=a.shape[:2];o,sd,cur,(xl,xr),_=cap(n,a,'T',S1);C=len(o)
    yy,xx=np.mgrid[0:C,0:W].astype(np.float32)
    # 草地往外延伸到沙灘內側，邊緣是一撮一撮的草
    rag=(noise(1,W,5,n+60)[0]*5+noise(1,W,13,n+61)[0]*5)[None];gd=sd-34-rag
    edge=a[0];row=int(H*.045);g=np.stack([a[row+j%60 if (j//60)%2==0 else row+59-j%60] for j in range(C)])
    mid=slice(int(W*.40),int(W*.62));tile=g[:,mid];tw=tile.shape[1];ti=np.abs((np.arange(W)+int(tw*.3))%(2*tw)-tw).clip(0,tw-1);g=tile[:,ti]
    g=g+(np.array([150,205,25],np.float32)-g)*(np.exp(-np.clip(gd,0,99)/7)*.75)[...,None]
    gm=ss(gd,-1.2,1.2)
    sh=np.exp(-np.clip(-gd,0,99)/6)*.35*(gd<0)*(sd>4);o=o*(1-sh)[...,None]
    o=lerp(o,g,gm);o=membrane(o,edge,np.ones((C,W),np.float32),30)
    return o,xl,xr
SRC={n:np.asarray(Image.open(f'{D}/island-terrain-lv{n}.webp')).shape[:2] for n in RATIO}
if __name__=='__main__':
    A={n:load(n) for n in RATIO};only=[int(x) for x in sys.argv[2:]] or list(RATIO);S1=[strip(A[1][1],'L','B'),strip(A[1][1],'R','B')]
    TR=[tree(A[1][1],766,636*1.8,49,69),tree(A[2][1],84,957*1.5,47,57),tree(A[4][1],112,1611*1.6,49,60)]
    # 上緣被切掉的樹，用完整的樹冠蓋住：[x, 離原圖上緣（往上為正）, 大小, 哪一棵, 左右翻]
    TP={1:[(118,28,.62,1,0),(165,50,.72,2,1),(212,30,.60,0,0),(640,30,.58,2,0),(682,54,.74,0,1),(730,32,.68,1,1)],
        2:[(112,30,.70,2,0),(160,58,.80,0,1),(214,40,.74,1,0),(600,32,.60,1,1),(648,56,.74,2,0),(706,42,.82,0,0)],
        3:[(116,28,.70,1,0),(166,58,.80,2,1),(222,46,.74,0,0),(266,30,.62,1,1),(650,30,.62,2,0),(696,56,.80,0,1),(742,32,.66,1,0)],
        4:[(136,30,.72,2,0),(186,60,.82,0,1),(240,46,.76,1,0),(286,30,.64,2,1),(630,30,.62,1,1),(678,58,.80,2,0),(730,40,.80,0,0)]}
    for n in only:
        src,a=A[n]
        h,w=src.shape[:2];b=bottom(n,a,S1);t,xl,xr=top(n,a,S1);t=t[::-1]
        f=a.shape[0]/h;Ts,Bs=round(len(t)/f),round(len(b)/f)
        full=np.vstack([t,a,b]);C=len(t)
        for x,up,sc,k,fl in sorted(TP[n],key=lambda q:-q[1]):put(full,TR[k],x,C-up,sc,fl,.90 if up>45 else .97)
        yy,xx=np.mgrid[0:C+60,0:w].astype(np.float32);g=np.exp(-(((xx-xl-24)/95)**2+((yy-C)/60)**2))*(1-ss(yy,C-2,C+40));full[:C+60]=lerp(full[:C+60],np.ones(3,np.float32)*np.array([255,244,150],np.float32),g*.36)
        r=np.random.default_rng(n)
        for i in range(9):star(full[C+a.shape[0]:],r.uniform(20,w-20),r.uniform(len(b)*.55,len(b)-14),r.uniform(5,15))
        for sx in (24,w-26,w*.33):star(full[:C],sx,r.uniform(12,26),r.uniform(6,11))
        full=full.clip(0,255)
        rs=lambda v,k:cv2.resize(v,(w,k),interpolation=cv2.INTER_AREA)
        out=np.vstack([rs(full[:C],Ts),(src+rs(full[C:C+a.shape[0]]-a.clip(0,255),h)),rs(full[C+a.shape[0]:],Bs)]).clip(0,255)
        Image.fromarray(np.round(out).astype(np.uint8)).save(f'{D}/island-land-lv{n}.webp',quality=88,method=6)
        if len(sys.argv)>1:Image.fromarray(full.astype(np.uint8)).save(f'{sys.argv[1]}/full{n}.png')
        print(n,'f %.3f'%f,'Ts',Ts,'Bs',Bs,'h',h,'shore top',int(xl),int(xr))

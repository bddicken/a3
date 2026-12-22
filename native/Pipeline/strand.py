"""The storm line, from low tide rock pools up to salt grass. Z is up."""
from math import sin,cos,tau,pi
from mathutils import Vector as V
import random

rng=random.Random(87020)
rand=rng.uniform
pick=rng.choice
up=V((0,0,1))

def ring_pair(material,tint,a,b):
    for i in range(len(a)):
        face(material,tint,a[i-1],a[i],b[i],b[i-1])

def cobble(pos,r,tint,n=7):
    # Long axis runs along the shoreline. Lower half is buried for sloping sand.
    a=rand(0,pi)
    aspect=rand(.531,.88)
    footprint=[point(i*tau/n+rand(-.099,.099),rand(.91,1.122)*r) for i in range(n)]
    def rim(w,h):
        return [pos+V((w*(cos(a)*p.x-sin(a)*p.y*aspect),
                       w*(sin(a)*p.x+cos(a)*p.y*aspect),h*r+.148*p.x)) for p in footprint]
    root=rim(.749,-.67);waist=rim(1,.047);cap=rim(.637,.367)
    ring_pair('stone',tint,root,waist)
    ring_pair('stone',tint,waist,cap)
    face('stone',tint,*cap)

def limpet(pos,r):
    inner=[pos+point(i*tau/6,r*.38,r*.773) for i in range(6)]
    base=[pos+point(i*tau/6,r,-.62*r) for i in range(6)]
    ring_pair('stone',pick(['ecbd96','f3ddad','bdb5a1']),base,inner)
    face('stone','694a3a',*inner)

def shoal(pos,r,h,n,palette,colonized):
    # Slabs polished in the surf, a quartz stringer and small cream shells.
    outline=[point(i*tau/n+rand(-.096,.096),rand(.871,1.121)) for i in range(n)]
    tilt=rand(-.24,.17)
    ratio=rand(.58,.89)
    def level(w,z):
        return [pos+V((p.x*r*w+r*z*.119,p.y*r*ratio*w,h*(z+tilt*p.x+.07*p.y))) for p in outline]
    course=[(.746,-.82),(.966,.041),(1,.356),(.889,.648),(.85,.697),(.729,.852),(.469,.961)]
    rings=[level(*pair) for pair in course]
    for i,(a,b) in enumerate(zip(rings,rings[1:])):
        tint=palette[0] if i==0 else 'aea188' if colonized and i==3 else palette[1+int(i>=4)]
        ring_pair('cliff',tint,a,b)
    face('cliff',palette[2],*rings[-1])
    if colonized:
        for i in range(7):
            x,y=rand(-.319,.324),rand(-.188,.147)
            p=pos+V(((x+.092)*r,y*r*ratio,h*(.956+tilt*x+.07*y)))
            limpet(p,rand(.016,.027))

for j in range(4):
    stones=[('363634','665f54','93866c'),('393940','525164','77768a'),
            ('454339','715343','896e58'),('3b3836','686757','96886e')][j]
    shoal(V((0,0,0)),rand(.271,.449),rand(.194,.348),12,stones,True)
    for s in [-1,1]:
        shoal(V((rand(.191,.406)*s,rand(-.177,.174),-.031)),rand(.123,.286),
              rand(.12,.214),9,stones,False)
    for _ in range(5):
        cobble(point(rand(0,tau),rand(.254,.478)),rand(.049,.139),pick(stones),6)
    bake('skerry'+str(j))
for j in range(3):
    for k in range(10):
        offset=point(rand(0,tau),rand(.01,.249))
        cobble(offset,rand(.052,.092) if k<3 else rand(.019,.056),
               pick(['6c6153','606669','dfa66c','d9b799','b7ac9b','928270','797578','847464']),6)
    bake('pebbles'+str(j))

def scallop(p,r,a):
    colors=pick([('e7815e','ffd6a7','fff1ce'),('fcdca7','fff6d8','ffe4c0'),
                 ('a9594e','de7563','ffbd8c'),('b77d66','eab598','f2cfac')])
    last=None
    for i in range(19):
        theta=a+(i-9)*.124
        flute=(i%2)*.07;curve=1-(i-9)**2/101
        arc=[p,p+point(theta,.556*r,(.279*curve+flute)*r),
             p+point(theta,(.924+flute)*r,.071*r)]
        if last:
            face('ivory',colors[i%2],last[0],last[1],arc[1])
            face('ivory',colors[1+i%2],last[1],last[2],arc[2],arc[1])
        last=arc

def star(p,r,a):
    for i in range(5):
        theta=a+tau*i/5
        tip=p+point(theta+.091,r*rand(.89,1.071),.031*r)
        left=p+point(theta-.628,r*.369)
        right=p+point(theta+.628,r*.369)
        top=p+up*.237*r
        mid=p+point(theta,.532*r,.158*r)
        face('ivory','dd542b',top,left,mid)
        face('ivory','ff9139',top,mid,right)
        face('ivory','ff7227',mid,left,tip)
        face('ivory','ffab57',mid,tip,right)
        beam(top,mid,.029*r,.016*r,'ffe2ae','ivory',4)

def ribbon(pos,angle,length,color):
    u=point(angle,1);v=point(angle+pi/2,1)
    for i in range(9):
        w=i/8
        x=pos+u*(length*w)+v*(.032*sin(8*w))+up*(.011+.026*sin(7.2*w)**2-.016*w)
        extent=(.017+.009*sin(17*w))*(v*cos(5*w)+up*sin(5*w))
        if i:
            face('stone',color,left,right,x+extent,x-extent)
        left=x-extent;right=x+extent

for j in range(4):
    for i in range(5):
        a=rand(0,tau)
        pos=point(a,rand(.061,.26),.0045)
        if i==0 and j%2==0:star(pos,.095,a)
        else:scallop(pos,rand(.039,.079),a)
    for i in range(7):
        cobble(point(rand(0,tau),rand(.056,.243)),rand(.013,.036),pick(['827069','aa8472','ded0b1','5a5e56']),5)
    if j==1:
        for s in [-1,1]:
            ribbon(V((.0,.028,.005)),.928*s,.264,'6f6d32')
    bake('strand'+str(j))

# Twisted bleached branches, dark exposed grain and a rope left in the wrack.
for j in range(3):
    joints=[V((-.494+i*.214,.064*sin(i*1.336),.058+.021*cos(i*1.634+j))) for i in range(5)]
    rest=['a67852','dcb789','ebd0a1']
    for i,(a,b) in enumerate(zip(joints,joints[1:])):
        beam(a,b,.079-i*.009,.073-i*.01,rest[j],'wood',9)
        for n in range(5):
            theta=n*1.796
            v=V((0,cos(theta),sin(theta)))
            beam(a+(.076-i*.009)*v,b+(.069-i*.01)*v,.004,.004,pick(['856547','e8d4aa']),'wood',3)
    for i in [1,3]:
        u=joints[i]
        end=u+V((.087,(.145 if i==1 else -.136),rand(.053,.141)))
        branch=end+V((.143,-.035,.013))
        beam(u,end,.043,.027,rest[j],'wood')
        beam(end,branch,.028,.011,rest[j],'wood')
        beam(branch,branch+V((.012,0,0)),.009,.006,'ffd999','wood')
    for i in range(4):
        ribbon(joints[1]+V((-.064,.03,-.039)),rand(.7,2.36),rand(.203,.318),pick(['665426','6d6926','787332']))
    if j==1:
        for i in range(19):
            def loop(a):
                return V((.238*cos(a)-.21,.133*sin(a)-.103,.044+.062*(1+sin(a))-.02*cos(a*2)))
            beam(loop(i*tau/19),loop((i+1)*tau/19),.008,.008,'a46e36','wood',4)
    bake('wrack'+str(j))

# Thrift and marram on the dry lip of the dunes. The same blade shader
# as the meadows supplies the light movement at their tips.
for j in range(3):
    for i in range(33):
        theta=i*2.391
        col=pick(['b0924a','b1ac5b','979747','82904a','748237','bcb06c'])
        p=point(theta,rand(.006,.133),-.031)
        h=rand(.081,.238)
        q=p+point(theta,.043,.863*h)
        v=point(theta+pi/2,rand(.005,.011))
        end=p+point(theta,rand(.096,.19),h)
        face('blade',col,p-v,p+v,q+v*.62,q-v*.62)
        face('blade',col,q-v*.62,q+v*.62,end)
    if j!=1:
        for i in range(6):
            theta=i*tau/6
            base=point(theta,rand(.01,.109),-.016)
            end=base+point(theta,.039,rand(.142,.226))
            beam(base,end,.005,.003,'758331','blade',4)
            for k in range(7):
                a=k*tau/7
                left=point(a-.39,.02,-.002)+end
                right=point(a+.39,.02,-.002)+end
                face('blade',pick(['e6939d','e45d66','f3b5ad','ffdbb8']),left,right,end+up*.021)
    bake('marram'+str(j))

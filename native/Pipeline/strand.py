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

def polish(ring):
    # Interpolate the worn rim without moving its original landmarks.
    out=[]
    for i,p in enumerate(ring):
        q=ring[(i+1)%len(ring)]
        out.extend([p,(9*(p+q)-ring[i-1]-ring[(i+2)%len(ring)])/16])
    return out

def cobble(pos,r,tint,n=7):
    # Bury the lower half and round the upper edge. Wave-polished stones
    # have a paler worn crown and a dark rind where they meet damp sand.
    a=rand(0,pi)
    aspect=rand(.531,.88)
    footprint=[point(i*tau/n+rand(-.099,.099),rand(.91,1.122)*r) for i in range(n)]
    if r>.047: footprint=polish(footprint)
    def shade(t):
        return ''.join(f'{min(255,round(i*t)):02x}' for i in bytes.fromhex(tint))
    def rim(w,h):
        return [pos+V((w*(cos(a)*p.x-sin(a)*p.y*aspect)+.142*r*h,
                       w*(sin(a)*p.x+cos(a)*p.y*aspect),h*r+.131*p.x)) for p in footprint]
    root=rim(.765,-.81);waist=rim(1,.068)
    ring_pair('flint',shade(.799),root,waist)
    edge=rim(.879,.294)
    ring_pair('flint',shade(.957),waist,edge)
    cap=rim(.556,.438)
    ring_pair('flint',tint,edge,cap)
    face('flint',shade(1.029),*cap)

def limpet(pos,r,normal):
    axis=up.rotation_difference(normal)
    def course(scale,z):
        return [pos+axis @ point(i*tau/8,r*scale*(1-.077*(i%2)),z*r) for i in range(8)]
    inner=course(.371,.611)
    lip=course(.484,.753)
    base=course(1,-.482)
    ring_pair('stone',pick(['ecbd96','f3ddad','bdb5a1']),base,lip)
    ring_pair('stone','fff3cf',lip,inner)
    face('stone','523830',*inner)

def on_cap(center,rim,target):
    # Locate a shell on the actual tilted cap, including the low side
    # of each groove. Its base follows the normal of the supporting face.
    rel=(target-center).xy
    for i,b in enumerate(rim):
        u,v=rim[i-1]-center,b-center
        n=u.cross(v)
        if n.z<1e-9: continue
        a=rel.cross(v.xy)/n.z
        c=u.xy.cross(rel)/n.z
        if min(a,c)>=-1e-6:
            d=max(1,(a+c)/.89)
            return center+(a*u+c*v)/d,n.normalized()
    return center,up

def shoal(pos,r,h,n,palette,colonized):
    # Slabs polished in the surf, a quartz stringer and small cream shells.
    outline=[point(i*tau/n+rand(-.096,.096),rand(.871,1.121)) for i in range(n)]
    tilt=rand(-.24,.17)
    ratio=rand(.58,.89)
    # Keep the quartz band continuous through the wave-worn grooves.
    def level(w,z):
        ring=[]
        for i,p in enumerate(outline):
            t=i*tau/n
            wear=.073*sin(3*t+pos.x)+.051*cos(5*t-z*.72)
            lift=.117*sin(2*t+.4)+.052*sin(7*t)
            v=w*(1+wear)
            ring.append(pos+V((p.x*r*v+r*z*.135,p.y*r*ratio*v,h*(z+tilt*p.x+.09*p.y+lift*w))))
        return polish(ring) if n>=9 else ring
    course=[(.746,-.82),(.979,.041),(1,.316),(.902,.569),(.883,.595),(.696,.837),(.439,.947)]
    rings=[level(*pair) for pair in course]
    for i,(a,b) in enumerate(zip(rings,rings[1:])):
        tint=palette[0] if i==0 else 'aea188' if colonized and i==3 else palette[1+int(i>=4)]
        ring_pair('cliff',tint,a,b)
    center=pos+V((r*.124,0,h*.986))
    for i,p in enumerate(rings[-1]):
        face('cliff',palette[2],center,rings[-1][i-1],p)
    if colonized:
        for i in range(7):
            x,y=rand(-.319,.324),rand(-.188,.147)
            p,normal=on_cap(center,rings[-1],pos+V(((x+.092)*r,y*r*ratio,0)))
            limpet(p,rand(.012,.023),normal)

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
        lip=.947+.43*flute
        arc=[p,p+point(theta,.556*r,(.337*curve+flute)*r),
             p+point(theta,lip*r,(.067+.117*curve)*r),p+point(theta,.921*r,-.147*r)]
        if last:
            face('ivory',colors[i%2],last[0],last[1],arc[1])
            face('ivory',colors[1+i%2],last[1],last[2],arc[2],arc[1])
            face('ivory',colors[2],last[2],last[3],arc[3],arc[2])
        if i in (0,18):
            face('ivory',colors[0],*arc)
        last=arc

def star(p,r,a):
    for i in range(5):
        theta=a+tau*i/5
        length=r*rand(.89,1.071)
        tip=p+point(theta+.118,length,.026*r)
        left=p+point(theta-.628,r*.369)
        right=p+point(theta+.628,r*.369)
        top=p+up*.237*r
        mid=p+point(theta,.532*r,.158*r)
        face('ivory','dd542b',top,left,mid)
        face('ivory','ff9139',top,mid,right)
        bend=p+point(theta+.042,.73*length,.089*r)
        edge=point(theta+pi/2,.085*r)
        bottom=p+point(theta+.023,.728*length)
        face('ivory','ff7227',mid,left,bottom-edge,bend)
        face('ivory','ffab57',mid,bend,bottom+edge,right)
        face('ivory','ed5526',bend,bottom-edge,tip)
        face('ivory','fe812e',bend,tip,bottom+edge)
        for step in range(3):
            dot=top.lerp(mid,.31+step*.328)
            beam(dot,dot+up*.032*r,.038*r,.023*r,'ffd18d','ivory',5)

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
        crease=point(theta,.004)
        for side in [-1,1]:
            face('blade',col,p,p+v*side,q+v*.62*side,q+crease)
            face('blade',col,q+crease,q+v*.62*side,end)
    if j!=1:
        for i in range(6):
            theta=i*tau/6
            base=point(theta,rand(.01,.109),-.016)
            end=base+point(theta,.039,rand(.142,.226))
            beam(base,end,.005,.003,'758331','blade',4)
            # A cupped crown with a gold eye and darker undersides. Let
            # the lip turn out on each petal, so it catches the low sun.
            heart=end+up*.009
            inner=[]
            for k in range(7):
                a=theta+k*tau/7
                tint=pick(['ee97aa','e66b84','fdbac1','ffdad2'] if j==0 else
                          ['ffe3bc','fff4e7','ffe4d9','fff8d4'])
                r=.0215+.003*sin(k*2.37+theta)
                left=point(a-.48,r*.79,.012)+end
                right=point(a+.48,r*.79,.012)+end
                lip=point(a,r,.014+.004*cos(theta+3*a))+end
                face('blade',tint,heart,left,lip,right)
                face('blade','bb536a' if j==0 else 'ecb58c',end,right,lip,left)
                inner.append(heart+point(a,.008,.0055))
            ring_pair('blade','eb8c24',[p-up*.005 for p in inner],inner)
            face('blade','ffdd66',*inner)
    bake('marram'+str(j))

# Bedded rock where a steep bank drops straight into the sea. In contrast
# to a round beach cobble, these shelves are split along the strike of
# the rock. Positive Y faces the waves, negative Y is keyed into the bank.
def slab(x,y,r,depth,top,dip,vein,colors):
    corners=[(-1,-.56),(-.62,-1),(.53,-.89),(.941,-.43),(1,.328),
             (.69,.861),(.216,1),(-.19,.638),(-.29,.791),(-.68,.882),(-.962,.411)]
    corners=[(u+rand(-.125,.125),v+rand(-.121,.121)) for u,v in corners]
    twist=rand(-.471,.489)
    lean=rand(-.222,.257)
    slope=rand(.136,.419)
    def point_on(u,v,h):
        a,b=r*u+h*lean,depth*v-.13*h
        return V((x+a*cos(twist)-b*sin(twist),y+a*sin(twist)+b*cos(twist),top+h+dip*r*u-slope*depth*v))
    def face_at(w,h):
        return [point_on(u*w*rand(.94,1.076),v*w*rand(.953,1.12),h+rand(-.019,.019)) for u,v in corners]
    cuts=[(.942,-.672,0),(1.063,-.246,0),(1.019,-.157,1),
          (.901,-.126,0),(.955,-.098,2),(.827,-.068,3),(.592,0,4)]
    low=face_at(*cuts[0][:2])
    for w,h,c in cuts[1:]:
        high=face_at(w,h)
        ring_pair('cliff',vein if c==2 and vein else colors[c],low,high)
        low=high
    center=point_on(0,0,0)
    for i,p in enumerate(high):
        face('cliff',colors[4],center,high[i-1],p)
    # Limpets gather in a pocket on the highest ledge. The wash can
    # reach the seams between the blocks at high water.
    if r>.29:
        for _ in range(11):
            p,normal=on_cap(center,high,point_on(rand(-.307,.278),rand(.081,.289),0))
            limpet(p,rand(.011,.023),normal)

for j in range(4):
    beds=[('252d35','4e5b58','556450','77755e','aba083'),
          ('443034','714736','835645','956d49','b68e62'),
          ('27282e','474950','565859','747474','96978c'),
          ('323337','595049','655449','806659','a89074')][j]
    dip=[-.326,.27,-.184,.435][j]
    slab(-.113,-.085,[.441,.343,.28,.493][j],[.266,.223,.344,.289][j],
         [.314,.495,.156,.239][j],dip,'bfa582',beds)
    if j!=1:
        slab(.237,.074,rand(.164,.331),.189,rand(.058,.229),dip,None,beds)
    if j in (1,2):
        slab(.301,-.136,.216,.303,.277,-.23*dip,None,beds)
    for _ in range(4):
        r=rand(.084,.217)
        t=rand(.066,.302)
        shoal(V((rand(-.386,.421),t,-.084)),r,r*rand(.736,1.11),7,beds[:3],False)
    bake('shelf'+str(j))

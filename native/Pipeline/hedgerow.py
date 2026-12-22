"""The small plants around a footpath. Invoked by the Blender workshop."""
import random
from math import cos,sin,tau,pi
from mathutils import Vector as V

up=V((0,0,1))
def leaf(p,azimuth,rise,length,width,color,far,roll):
    """Two curved panels share a midrib. UV goes from petiole to tip."""
    tangent=point(azimuth,length,rise)
    side=point(azimuth+pi*.5,width*cos(roll),width*sin(roll))
    tip=p+tangent
    if far:
        mid=p+tangent*.49+up*length*.147
        face('sprig',color,p,mid-side*1.19,tip,mid+side*1.19,
             uv=[(.5,0),(0,.49),(.5,1),(1,.49)])
        return
    rib=p+tangent*.49+up*length*.198
    for r in (-1,1):
        a=p+tangent*.23+up*(length*.129)+side*.712*r
        b=rib+side*r-up*(length*.081)
        c=p+tangent*.79+up*(length*.074)+side*.563*r
        uv=[(.5,0),(.5+.356*r,.23),(.5+.5*r,.49),(.5,.49)]
        face('sprig',color,p,a,b,rib,uv=uv)
        face('sprig',color,rib,b,c,tip,uv=[uv[3],uv[2],(.5+.282*r,.79),(.5,1)])

def bloom(p,angle,scale,colors,n,far):
    # A five-petal dog rose or a spray of tiny spiraea blossoms.
    for i in range(n):
        a=i*tau/n+angle
        end=p+point(a,scale,scale*.346)
        wing=point(a+pi*.5,.62*scale,.067*scale)
        if far:
            face('sprig',colors[0],p,end+wing,end-wing)
        else:
            r=p+point(a,scale*.683,scale*.284)
            face('sprig',colors[i%len(colors)],p,r-wing,end+point(a,.068*scale,.113*scale),r+wing)
    if not far:
        beam(p+up*scale*.046,p+up*scale*.39,scale*.29,scale*.228,'ffbd23','sprig',6)

def hip(p,a,size,far):
    # A rounded red fruit with a five-pointed sepal at the tip.
    sides=5 if far else 7
    lo=[p+point(i*tau/sides,size,-size*.294) for i in range(sides)]
    hi=[p+point(i*tau/sides+.19,size*.817,size*.776) for i in range(sides)]
    for j in range(sides):
        face('sprig','b83417',lo[j-1],lo[j],p-up*size*1.26)
        face('sprig','f1441c',lo[j-1],lo[j],hi[j],hi[j-1])
        face('sprig','ff7635',hi[j-1],hi[j],p+up*size*1.047)
    if not far:
        for j in range(5):
            k=a+j*tau/5
            v=p+up*size*1.044
            face('sprig','5d391e',v,v+point(k-.32,.54*size,.18*size),v+point(k+.42,.32*size,.36*size))

def shrub(index,far):
    rng=random.Random(431+index*17)
    rnd=rng.uniform
    palette=[['486629','375725','638631','658c42','8ea83a','9ea838'],
             ['265233','336029','438634','557c32','729236','839f38'],
             ['556528','58682b','708627','939c34','b6ae45','dcaa43']][index]
    for i in range(13):
        angle=i*2.399
        root=point(angle,.016,-.024)
        rise=rnd(.241,.413)*(1-.32*i/13)
        u=point(angle,rnd(.044,.126),rise*.58)
        tip=point(angle+.17,rnd(.105,.244),rise)
        if not far:
            beam(root,u,.0085,.0043,'614425','sprig',4)
            beam(u,tip,.005,.002,'75802a','sprig',3)
        for k in range(5):
            t=(k+.254)*.2
            g=root.lerp(u,t*2) if t<.5 else u.lerp(tip,t*2-1)
            for sign in (-1,1):
                a=angle+sign*(1.26+.437*sin(k*3.151+i*1.263))
                b=g+point(a,rnd(.054,.121),rnd(.011,.096))
                if not far:beam(g,b,.0028,.0014,'788637','sprig',3)
                for j in range(3):
                    az=a+rnd(-.19,.19)+(j-1)*1.291
                    length=rnd(.054,.117)*(1-.17*t)
                    width=length*rnd(.228,.367)
                    c=palette[min(5,max(0,round((b.z-.043)*12+rnd(-1.6,1.3))))]
                    roll=rnd(-.893,.941)
                    elev=rnd(-.034,.043)
                    if not far or j==1 or k%2==0:
                        leaf(g.lerp(b,.94 if j==1 else .72),az,elev,length,width,c,far,roll)
        if index==0 and i%3==1:
            for j in range(3):
                p=tip+point(j*tau/3,.019,.011*j)
                bloom(p,angle,.024,['fff1da','eee4bd','fbf7dc'],5,far)
        if index==1:
            if i%4==1:
                bloom(tip,angle,.043,['ff8069','f2504f','e33841'],5,far)
            else:
                hip(tip,angle,.017,far)
                if i%2:hip(tip+point(angle,.027,-.009),angle,.013,far)
        if index==2 and i%3==1:
            b=tip+point(angle,.031,.067)
            if not far:beam(tip,b,.0034,.0019,'84943a','sprig',4)
            bloom(b,angle,.028,['ffc137','ffeea1'],7,far)

for variant in range(3):
    for lod in [False,True]:
        shrub(variant,lod)
        bake('shrub'+str(variant)+('_far' if lod else ''))

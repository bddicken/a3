"""Fractured shale beds with bright transverse mineral veins and eroded talus."""
import random
from math import sin,cos,tau
from mathutils import Vector as V

# Each bed has a solid host layer as well as a mineral surface, so the iron
# and gold are still distinguishable in the cool shade of the mountain.
palettes=[
    (['2a2930','181a23','2b323e','333d49','525f69'],['504539','645d54','897f70','928370']),
    (['742512','963313','b4401c','cf5c29','f08a46'],['58392d','734838','995439','c69762']),
    (['ac5d0b','d48217','eea218','ffc43a','ffdf68'],['54433c','705b49','937963','cfad73'])]

def shard(center,rx,ry,h,turn,rich=True,main=False):
    n=7 if main else 5
    theta=[tau*i/n+rand(-.18,.18) for i in range(n)]
    r=[rand(.73,1.227) for i in theta]
    grain=rand(.057,.24)
    slope=rand(-.188,.143)
    def rim(t,scale):
        pts=[]
        for a,w in zip(theta,r):
            x=rx*w*scale*cos(a)+t*.114*h
            y=ry*w*scale*sin(a)+t*.048*h
            z=h*(t+rand(-.058,.058))+x*grain+y*slope
            pts.append(center+V((cos(turn)*x-sin(turn)*y,sin(turn)*x+cos(turn)*y,z)))
        return pts
    rings=[rim(-.718,.782),rim(.025,1.037)]
    if main:rings.extend([rim(.35,.927),rim(.434,.981)])
    rings.extend([rim(.74,.877),rim(.93,.631)])
    for j,(l,u) in enumerate(zip(rings,rings[1:])):
        # The bright split is deliberately thin and follows every face of
        # the rock, including faces with a different bedding angle.
        exposed=rich and (not main or j>=2)
        vein=main and j==2
        material=ore if exposed or vein else 'rock'
        colors=metal if exposed or vein else host
        for k in range(n):
            color=colors[-1] if vein else colors[min(len(colors)-1,rng.choice((0,0,1,1,2))+int(j>1)+int(j==len(rings)-2))]
            face(material,color,l[k-1],l[k],u[k],u[k-1])
    peak=center+V((.061*h,0,h))
    for k in range(n):
        colors=metal if rich else host
        face(ore if rich else 'rock',rng.choice(colors[1:]),rings[-1][k-1],rings[-1][k],peak)

for mineral,(metal,host) in enumerate(palettes,1):
    ore='ore'+str(mineral)
    for variant in range(3):
        rng=random.Random(7627+variant*827+mineral*31)
        rand=rng.uniform
        for j in range(3 if variant!=2 else 2):
            # Larger plates crop out along a shared fault.
            x=-.294+.291*j+rand(-.04,.064)
            y=rand(-.151,.134)+x*.137
            h=rand(.121,.221)*(1.43 if j==1 else .902)
            shard(V((x,y,-.021)),rand(.182,.272),rand(.174,.278),h,rand(-.42,.443),j!=2,True)
            for k in range(3):
                p=V((x+rand(-.084,.082),y+rand(-.111,.097),h*.686-.012))
                shard(p,rand(.047,.117),rand(.041,.083),rand(.045,.104),rand(-.38,.294))
        for j in range(28):
            a=(j+.32)*2.398
            radius=rand(.288,.572)
            pos=point(a,radius,-.022)
            r=rand(.041,.125)*(1.28 if j%3==1 else .734)
            shard(pos,r,r*rand(.532,1.094),r*rand(.57,1.126),a,rng.random()<.49)
        bake('seam'+str(mineral)+('_'+str(variant) if variant else ''))

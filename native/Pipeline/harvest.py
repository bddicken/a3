"""Bearded wheat in seven independently harvestable drills per plot."""
from math import pi,tau,cos
from mathutils import Vector as V
import random

# In game, the world length of the vertical axis carries ripeness. UV.x is
# height above the last leaf, so the ear can unfold as the plot turns gold.
up=V((0,0,1))
def drill(row,sprout=False,far=False):
    rng=random.Random(4932+row)
    rand=rng.uniform
    for k in range(19):
        a=rand(0,tau)
        z=(k+rand(.13,.86))/19-.5
        base=V((rand(-.034,.034)-.015*cos(2.9*z),z,-.029))
        h=rand(.286,.407)
        bow=point(a,rand(.027,.115))
        mid=base+bow*.25+up*h*.53
        neck=base+bow+up*h
        def wheat(color,*pts):
            face('wheat',color,*pts,uv=[(max(0,p.z-neck.z),p.z) for p in pts])
        straw=rng.choice(['b88b23','cb9e36','dbc052','e5b63f','bd8a29'])
        for u in [a,a+pi/2]:
            side=point(u,.0043)
            wheat(straw,base-side,base+side,mid+side,mid-side)
            wheat(straw,mid-side,mid+side,neck+side*.56,neck-side*.56)
        for j in range(3):
            b=a+j*2.4+.2
            stem=base.lerp(mid,.34+.56*j) if j<2 else mid.lerp(neck,.21)
            root=stem+point(b,.064,.093)
            tip=stem+point(b,rand(.104,.185),rand(.033,.134))
            flanks=point(b+pi/2,.0138)
            ridge=root+up*.009
            c=rng.choice(['ba963c','9f8d2d','a58425','ab962d','809130'])
            if far:
                wheat(c,stem,root-flanks,tip,root+flanks)
                continue
            # A blade folds over its midrib and twists toward its loose end.
            end=ridge.lerp(tip,.547)+up*.022
            twist=point(b+pi/2+.214,.0083,.003)
            for s in [-1,1]:
                wheat(c,stem,root+flanks*s,ridge)
                wheat(c,ridge,root+flanks*s,end+twist*s,end+up*.004)
                wheat(c,end+up*.004,end+twist*s,tip)
        seed=rand(0,1)
        tilt=rand(.019,.059)
        if sprout or seed<.064: continue
        # Two ranks of overlapping husks either side of a curved rachis.
        # The distant card and the full ear share the same endpoints.
        high=neck+point(a,tilt,.102)
        if far:
            shoulder=neck+point(a,tilt*.29,.051)
            for side in [a,a+pi/2]:
                r=point(side,.019)
                wheat('f6c04b',neck,shoulder-r,high,shoulder+r)
                wheat('ffe691',shoulder-r*.51,shoulder+r*.51,high+point(a,.016,.039))
            continue
        for q in [a,a+pi/2]:
            d=point(q,.0034)
            wheat(straw,neck-d,neck+d,high)
        for j in range(9):
            t=j/9
            angle=a+(pi if j%2 else 0)+.38*cos(j*1.9)
            pivot=neck+point(a,tilt*t*(.54+.46*t),t*.099)
            size=.83+.234*cos(4.39*(t-.427))
            shoulder=pivot+point(angle,.011*size,.015)+point(a,tilt*.132)
            side=point(angle+pi/2,.0087*size)
            end=pivot+point(angle,.012*size,.029*size)+point(a,tilt*.315)
            ridge=shoulder+point(angle,.005)
            col=['f4bc46','ffdb72','f2b242','ffcf54','ffe28c'][(j*2+k)%5]
            for s in [-1,1]:
                wheat(straw,pivot,shoulder+side*s,ridge)
                wheat(col,ridge,shoulder+side*s,end)
            if j%2 or j>=6:
                awn=end+point(a,tilt*.32,.018)+point(angle,.01,.021+.013*t)
                wheat('ffe7a0',ridge-side*.237,ridge+side*.237,awn)

for row in range(3):
    suffix=str(row) if row else ''
    drill(row)
    bake('wheat'+suffix)
    drill(row,far=True)
    bake('wheat'+suffix+'_far')
    drill(row,sprout=True)
    bake('sprout'+suffix)

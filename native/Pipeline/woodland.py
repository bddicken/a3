"""The five woods of the valley. Shared branch structure at both resolutions."""
from math import pi,tau,cos,sin
from mathutils import Vector as V
import random

UP=V((0,0,1))
palette={
    'oakA':('2f501e','43621e','54772f','779239','95af46','b1bc52'),
    'oakB':('3c5222','565b1d','707c24','8e912b','aca538','d1ab42'),
    'birch':('3f6031','52762c','6d8933','8da237','a9bc45','c5cc5f'),
    'poplar':('2d563d','376338','4c8032','6d9437','95b843','b8c35b'),
    'pine':('1b4033','26533b','386c44','487e49','5f9558','9bb158')}

def trunk(path,radii,n,timber,kind,rnd):
    # Ribbed buttress roots narrow into the main fork. The longitudinal UV
    # seams keep the bark direction consistent even through a leaning trunk.
    rings=[]
    ribs=[rnd.uniform(.853,1.22) for _ in range(n)]
    for row,(origin,r) in enumerate(zip(path,radii)):
        ring=[origin+point(i*tau/n+.079*row,r*dev) for i,dev in enumerate(ribs)]
        if rings:
            prev=rings[-1]
            for i in range(n):
                a,b=(i-1)/n,i/n
                c,d=prev[i].z,ring[i].z
                tint=timber
                if row<=2 and i%5==1 and kind!='birch':tint='4c4c28'
                face('bark',tint,prev[i-1],prev[i],ring[i],ring[i-1],uv=[(a,c),(b,c),(b,d),(a,d)])
        rings.append(ring)
    if kind=='birch':
        for k in range(76):
            a=rnd.uniform(0,tau)
            t=rnd.uniform(1.02,4.91)
            j=int(t)
            pos=path[j].lerp(path[j+1],t-j)
            r=radii[j]+(radii[j+1]-radii[j])*(t-j)
            middle=pos+point(a,r*1.124)
            cut=point(a+pi/2,rnd.uniform(.009,.036),rnd.uniform(-.004,.005))
            size=rnd.uniform(.002,.012)
            face('bark','574336',middle+cut,middle+UP*size,middle-cut,middle-UP*size)
    for i in range(7):
        a=i*tau/7+.37
        base=point(a,radii[1]*1.21,.052)
        tip=point(a,radii[1]*rnd.uniform(2.32,3.41),-.018)
        beam(path[2]*.71,base,radii[1]*.604,radii[1]*.41,timber,'bark',4)
        beam(base,tip,radii[1]*.455,.005,timber,'bark',4)

def leaf(base,dirn,width,rake,color,near,oak):
    # Stand the two panels at a shallow angle either side of the midrib.
    # Each leaf bears a full UV square, also used by the snow shader.
    lateral=V((-dirn.y,dirn.x,0)).normalized()
    edge=(lateral*cos(rake)+UP*sin(rake))*width
    tip=base+dirn
    belly=base+dirn*.505+UP*width*.336
    if not near:
        face('canopy',color,base,belly-edge,tip,belly+edge,
            uv=[(.5,0),(0,.51),(.5,1),(1,.51)])
        return
    for side in [-1,1]:
        f=edge*side
        spread=belly+f-UP*width*.287
        if oak:
            # The broad shoulders and notched tips read even in silhouette.
            low=base+dirn*.26+f*.85
            high=base+dirn*.771+f*.76
            face('canopy',color,base,low,belly,uv=[(.5,0),(.5+.422*side,.26),(.5,.505)])
            face('canopy',color,low,spread,high,belly,uv=[(.5+.422*side,.26),(.5+side*.5,.51),(.5+.38*side,.77),(.5,.505)])
            face('canopy',color,belly,high,tip,uv=[(.5,.505),(.5+.38*side,.77),(.5,1)])
        else:
            low=base+dirn*.222+f*.804
            face('canopy',color,base,low,spread,belly,uv=[(.5,0),(.5+.402*side,.222),(.5+side*.5,.51),(.5,.505)])
            face('canopy',color,belly,spread,tip,uv=[(.5,.505),(.5+side*.5,.51),(.5,1)])

def tint(pal,rank):
    return pal[min(5,max(0,int(rank)))]

def spray(pivot,heading,kind,variant,height,far,rnd):
    pal=palette[kind]
    weep=kind=='birch'
    upright=kind=='poplar'
    broad=kind.startswith('oak')
    for j in range(6):
        phi=heading+j*2.41
        az=rnd.uniform(-.21,.21)+phi
        r=rnd.uniform(.136,.321) if broad else rnd.uniform(.081,.213)
        drop=rnd.uniform(-.218,.161) if not upright else rnd.uniform(-.159,.245)
        if weep:drop-=.077
        tip=pivot+point(az,r,drop)
        mid=pivot.lerp(tip,.46)+UP*(.063 if weep else .039)
        if not far and j%2==0:
            beam(pivot,mid,.0091,.0058,'614531','bark',3)
            beam(mid,tip,.0058,.0031,'544335','bark',3)
        rank=1+(drop+.221)*4.22+height*1.407+.36*(variant%2)
        # Draw an entire little cluster with two broader leaves at a distance.
        # Consume all samples at either resolution, keeping the same branch tips.
        for k in range(8):
            a=az+2.393*k+rnd.uniform(-.47,.38)
            t=.221+.107*k
            start=pivot.lerp(mid,t*2) if t<.5 else mid.lerp(tip,(t-.5)*2)
            direction=rnd.uniform(-.49,.46)
            if weep:direction-=.361
            if upright:direction+=.27
            length=rnd.uniform(.097,.181) if broad else rnd.uniform(.076,.147)
            width=length*rnd.uniform(.257,.413)
            rake=rnd.uniform(-1.03,1.03)
            color=tint(pal,rank+rnd.uniform(-2.05,.965)+.24*k/7)
            if far:
                if k not in (1,5):continue
                length*=1.701
                width*=2.09
            leaf(start,point(a,length,direction*length),width,rake,color,not far,broad)

def brackets(origin,radius,angle):
    # Bands of ochre bracket fungi around the shaded side of a veteran oak.
    for j in range(5):
        a=angle+sin(2.1*j)*.81
        root=origin+point(a,radius*.864,.064*j)
        d=.102-.008*j
        for i in range(-6,6):
            p=root+point(a+i*.242,d,.014)
            q=root+point(a+(i+1)*.242,d,.014)
            for k,col in enumerate(('8e4e28','b77336','d69a4a','f1ca80')):
                x,y=(0,.49,.71,.91,1)[k:k+2]
                if k:face('bark',col,root.lerp(p,x),root.lerp(p,y),root.lerp(q,y),root.lerp(q,x))
                else:face('bark',col,root,root.lerp(p,y),root.lerp(q,y))
            face('bark','e6b973',root-UP*.034,q,p)

def broadleaf(kind,variant,far):
    rand=random.Random('copse/'+kind+str(variant))
    U=rand.uniform
    slender=kind in ('birch','poplar')
    tall=kind=='poplar'
    birch=kind=='birch'
    h=U(2.436,2.981) if tall else U(2.092,2.557) if birch else U(1.864,2.304)
    radius=U(.044,.063) if slender else U(.089,.123)
    stem='e9dfc2' if birch else '573427' if kind=='oakA' else '614530'
    angle=U(0,tau)
    # Keep the axe swing and the cutter's head visible under a mature oak.
    # Move the fork up the stem, with less change near the crown. The same
    # branch skeleton is used by both LODs and when the tree comes down.
    clearance=0 if tall else .248 if birch else .531
    width,lean,count=1,.118,12 if slender else 14
    # Vary the height of the fork separately from the crown, so the four
    # silhouettes still leave the same working space beside the trunk.
    if kind=='oakA' and variant==2:
        h,radius,width,lean,count=2.51,.172,1.29,.238,18
    elif kind=='oakA' and variant==3:
        h,radius,width,lean,clearance=1.751,.118,1.36,.334,.627
    elif kind=='oakB' and variant==2:
        h,radius,width,clearance=2.53,.107,.861,.872
    elif kind=='oakB' and variant==3:
        h,width,lean,count,clearance=1.866,.893,.064,16,.623
    elif slender and variant==1:
        h,radius,width=h*.776,radius*.794,.839
    elif birch and variant==2:
        h,width,lean,clearance=2.947,.912,.27,.427
    path=[point(angle+2.14*t,lean*t,h*t+clearance*lift) for t,lift in
          [(-.087,0),(.026,0),(.144,.091),(.317,1),(.551,.91),(.75,.785),(.957,.704)]]
    radii=[radius*r for r in [1.5,1.39,1.013,.945,.768,.487,.125]]
    trunk(path,radii,6 if far else 10,stem,kind,random.Random(kind+str(variant)))
    if not slender and not far:
        if kind=='oakA' and variant==2:
            brackets(path[2],radius,angle)
        # Old branch collars on the newly exposed section of the bole.
        # Keep their shape out of the seeded branch generator below.
        for k,level in enumerate([.23,.68]):
            a=angle+1.43+2.58*k
            base=path[2].lerp(path[3],level)
            tip=base+point(a,radius*1.48,.079)
            beam(base,tip,radius*.636,radius*.371,stem,'bark',7)
            beam(tip,tip+point(a,.016,.009),radius*.347,radius*.21,'aa8254','bark',7)
    # The second fork diverges on old oaks. Birch switches trail under a
    # fountain crown and Lombardy poplar branches hug the central leader.
    for j in range(count):
        a=j*2.399+angle
        t=(j+U(.023,.543))/count
        start=path[3].lerp(path[-1],t*.824)
        reach=(.338 if tall else .436 if birch else .752)*width*U(.811,1.123)*(1-.35*t-.51*t**3)
        rise=h*(.137+.172*t)+(.226 if tall else .08)+clearance*.22*(1-t)
        bend=start+point(a,reach*.535,rise*U(.276,.677))
        tip=start+point(a+U(-.113,.16),reach,rise)
        size=radius*(.632-.345*t)
        beam(start,bend,size,size*.543,stem,'bark',4 if far else 6)
        beam(bend,tip,size*.551,.013,stem,'bark',3 if far else 5)
        for k in [-1,0,1]:
            root=bend.lerp(tip,.453 if k else .884)
            out=tip+point(a+1.63*k,(.165 if slender else .238)*U(.628,1.232),
                          h*U(-.041,.098)+(.16 if tall else -.071 if k else .021))
            if not far:beam(root,out,.016,.006,stem,'bark',4)
            spray(out,a+k,kind,variant,t,far,rand)

def pine(variant,far):
    rnd=random.Random('spruce/'+str(variant))
    U=rnd.uniform
    h,whorls,span,skirt=U(2.838,3.512),14,1,.234
    if variant==1:h,whorls,span,skirt=2.71,12,.862,.273
    if variant==2:h,whorls,span,skirt=4.287,19,.712,.241
    if variant==3:h,whorls,span,skirt=2.416,13,1.18,.152
    stem='624535'
    path=[V((.064*t,.027*t,h*t)) for t in [-.067,.011,.126,.373,.664,.823,.995]]
    trunk(path,[.133,.117,.092,.074,.052,.027,.006],6 if far else 9,stem,'pine',random.Random(787+variant))
    # A whorl of lighter growth around the leader at the top of the tree.
    for k in range(42):
        a=2.39*k
        f=(k+.5)/42
        base=path[-1]-UP*(.355-.331*f)
        tip=base+point(a,.127-.097*f,.043+.044*f)
        side=point(a+pi/2,.032)
        face('canopy',tint(palette['pine'],1.45+3*f),base,base.lerp(tip,.61)-side,tip,base.lerp(tip,.61)+side)
    for i in range(whorls):
        t=i/whorls
        count=8 if i<9 else 6
        for j in range(count):
            a=tau*j/count+2.417*i+U(-.121,.124)
            r=(.571*(1-t)**.796+.068)*span*U(.715,1.149)
            root=V((.064,.027,h))*(skirt+(.972-skirt)*t)
            mid=root+point(a,r*.64,-.334*r)
            tip=root+point(a,r,-.228*r+U(-.115,.088))
            if not far:beam(root,mid,.015,.006,stem,'bark',4)
            # Underside and bent sprays share their outer contour.
            cross=point(a+pi/2,r*.235)
            face('canopy','1e4933',root,mid-cross,tip,mid+cross)
            for k in range(7):
                u=.093+.126*k
                at=root.lerp(mid,u/.64) if u<.64 else mid.lerp(tip,(u-.64)/.36)
                for sign in [-1,1]:
                    b=a+sign*U(.54,1.06)
                    end=at+point(b,U(.213,.39)*(.32+r)*(1-.381*u),U(-.064,.042))
                    rank=U(.227,2.413)+1.271*t+.813*u
                    side=point(b+pi/2,.057-.026*u)
                    if far:
                        if k%3==1:
                            face('canopy',tint(palette['pine'],rank+.371),at-side,end+side*1.331,end+point(b,.086,.023),at+side)
                        continue
                    face('canopy',tint(palette['pine'],rank),at,at.lerp(end,.42)+side,end,at.lerp(end,.48)-side)
                    for n in range(6):
                        v=.16+.127*n
                        start=at.lerp(end,v)
                        needle=point(b+(-1 if n%2 else 1)*(.477+.259*v),.093+.043*r,.071*v-.032)
                        c=tint(palette['pine'],rank+.539*v+(1.611 if n==5 else 0))
                        face('canopy',c,start-side*.283,start+needle,start+side*.338,
                             uv=[(0,0),(.5,1),(1,0)])

for species in palette:
    for variant in range({'poplar':2,'birch':3}.get(species,4)):
        for far in [False,True]:
            if species=='pine':pine(variant,far)
            else:broadleaf(species,variant,far)
            bake(species+str(variant)+('_far' if far else ''))

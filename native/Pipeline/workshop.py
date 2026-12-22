"""Blender botanical and metalwork workshop. Z up, one unit per game tile."""
import bpy
import math
import random
import json
import struct
from math import sin, cos, tau, pi
from mathutils import Vector as V
from pathlib import Path
from collections import defaultdict

out = Path(__file__).resolve().parents[1] / 'Assets/Resources/Baked'
out.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = random.Random(724)
rand = rng.uniform
parts = defaultdict(list)
def point(angle, radius, height=0):
    return V((cos(angle)*radius, sin(angle)*radius,height))

def face(key, color, *points, uv=None):
    parts[key].append((color, points,uv))

def beam(a,b,r,s,color,key='wood',steps=7):
    a,b=V(a),V(b)
    axis=(b-a).normalized()
    u=axis.orthogonal().normalized()
    v=axis.cross(u)
    def ring(i):
        return u*cos(tau*i/steps)+v*sin(tau*i/steps)
    for i in range(steps):
        c,d=ring(i),ring(i+1)
        face(key,color,a+c*r,a+d*r,b+d*s,b+c*s)
    face(key,color,*[b+ring(i)*s for i in range(steps)])

def lathe(key,color,profile,n=12):
    for (z,r),(h,s) in zip(profile,profile[1:]):
        for i in range(n):
            a,b=i*tau/n,(i+1)*tau/n
            face(key,color,point(a,r,z),point(b,r,z),point(b,s,h),point(a,s,h))

def soften(mesh,blend):
    # The UV and paint seams use split vertices. Gather the incident
    # faces by position, preserving crisp lips and deep undercuts.
    fans=defaultdict(list)
    for polygon in mesh.polygons:
        n=polygon.normal.copy()
        for i in polygon.vertices:
            fans[tuple(mesh.vertices[i].co)].append(n)
    normals={}
    for polygon in mesh.polygons:
        n=polygon.normal
        for i in polygon.vertices:
            adjacent=fans[tuple(mesh.vertices[i].co)]
            crown=sum((a for a in adjacent if a.dot(n)>.216),V((0,0,0)))
            normals[i]=n.lerp(crown.normalized(),blend).normalized()
    return normals

def bake(name):
    entries,raw=[],bytearray()
    for key,faces in parts.items():
        verts,polys,colors=[],[],[]
        coords=[]
        for col,pts,uv in faces:
            # Faces under the sea stacks include broad horizontal shelves
            # and vertical fissures. Project onto the dominant plane of each
            # face to avoid stretching one texel across a flat top.
            if uv is None and (key in ('cliff','flint') or (key=='wood' and name.startswith('wrack'))):
                a,b,c=map(V,pts[:3])
                normal=(b-a).cross(c-a)
                axis=max(range(3),key=lambda i: abs(normal[i]))
                u,v=((1,2),(0,2),(0,1))[axis]
                repeat={'cliff':1.91,'flint':3.171,'wood':1.24}[key]
                uv=[(p[u]*repeat,p[v]*repeat) for p in pts]
            coords.extend(uv if uv is not None else [None]*len(pts))
            polys.append(tuple(range(len(verts),len(verts)+len(pts))))
            verts.extend(pts)
            colors.append(bytes.fromhex(col+'ff'))
        mesh=bpy.data.meshes.new(name+' '+key)
        mesh.from_pydata(verts,[],polys)
        mesh.update()
        mesh.calc_loop_triangles()
        blend=.934 if key=='flint' else .716 if key=='cliff' and name.startswith('skerry') else 0
        rounded=soften(mesh,blend) if blend else None
        blob=bytearray()
        palette=bytearray()
        for tri in mesh.loop_triangles:
            for i in tri.vertices:
                normal=rounded[i] if rounded else tri.normal
                x,y,z=mesh.vertices[i].co
                u,v=coords[i] or ((-2,0) if key in ('sprig','canopy') else (x+y,z))
                blob.extend(struct.pack('<8f',x,z,y,normal.x,normal.z,normal.y,u,v))
                palette.extend(colors[tri.polygon_index])
        entries.append(dict(label='main',key=key,count=len(palette)//4))
        raw+=blob+palette
        bpy.data.meshes.remove(mesh)
    header=json.dumps(dict(entries=entries)).encode()
    (out/(name+'.bytes')).write_bytes(struct.pack('<I',len(header))+header+raw)
    parts.clear()

# A curved, quilted copper belfry, open through to a turned bell and clapper.
oak,gold,verdigris='6f391e','f4b745','388b82'
lathe('wood',oak,[(0,.29),(.24,.29),(.27,.34),(.3,.32),(.31,.29)],8)
lathe('brass',gold,[(.26,.35),(.275,.35)],8)
for i in range(8):
    a=tau*i/8
    beam(point(a,.25,.3),point(a,.25,.72),.032,.022,oak)
    for side in [-1,1]:
        beam(point(a,.25,.54),point(a+side*.4,.232,.71),.014,.022,oak)
lathe('brass',gold,[(.33,.02),(.37,.03),(.41,.022),(.42,.145),(.445,.145),(.48,.11),(.62,.082),(.65,.02),(.72,.012)],16)
profile=[(.68,.27),(.705,.38),(.745,.385),(.77,.31),(.825,.24),(.92,.17),(1.05,.12),(1.23,.065),(1.32,.012)]
lathe('copper',verdigris,profile,16)
for i in range(8):
    a=tau*i/8
    for (z,r),(h,s) in zip(profile,profile[1:]):
        beam(point(a,r,z),point(a,s,h),.009,.009,gold,'brass',5)
lathe('brass',gold,[(1.24,.018),(1.34,.055),(1.39,.04),(1.41,.009),(1.67,.004)])
beam((-.19,0,1.5),(.21,0,1.5),.009,.009,gold,'brass')
face('brass',gold,(.14,0,1.56),(.23,0,1.5),(.14,0,1.44))
for i in range(4):
    beam((-.105-i*.025,0,1.5),(-.15-i*.025,0,1.56),.01,.01,gold,'brass')
bake('belfry')

lathe('rock','b1a28e',[(0,.094),(.07,.094),(.1,.078),(.19,.07),(.2,.045)],8)
lathe('iron','333341',[(.18,.052),(.28,.038),(.32,.051),(.34,.036),(.73,.024),(.76,.052),(.8,.034),(.84,.14),(.87,.135)],8)
lathe('glow','ffca76',[(.87,.115),(1.108,.145)],6)
for i in range(6):
    beam(point(i*tau/6,.118,.865),point(i*tau/6,.148,1.11),.009,.012,oak,'iron')
lathe('copper',verdigris,[(1.1,.143),(1.12,.19),(1.14,.19),(1.18,.118),(1.264,.052)],6)
lathe('brass',gold,[(1.26,.025),(1.3,.037),(1.35,.003)])
bake('lamppost')

rng.seed(804)
for typ in ('meadow','flowers'):
    for i in range(24):
        a=rand(0,tau)
        bottom=point(a,rand(0,.17),-.015)
        h=rand(.045,.145)
        top=bottom+point(a,.043,h)
        side=point(a+pi/2,.009)
        face('leaves',rng.choice(['aabc4f','829839','648031']),bottom-side,bottom+side,top)
        if typ=='flowers' and i%3==0:
            center=top+V((0,0,.03))
            col=rng.choice(['fcf6ed','ffc633','e54220','9b85e9'])
            for j in range(5):
                face('leaves',col,center,center+point(j*tau/5,.023,.008),center+point(j*tau/5+.98,.022,.006))
    bake(typ)

# Ragged limestone edging. Each block has its own cut corners, eased top and
# sandy bed, with a few little weeds growing through the gaps in the joints.
rng.seed(4512)
for variant in range(3):
    for i in range(8):
        w=rand(.047,.061)
        d=rand(.026,.048)
        h=rand(.031,.046)
        x=(i+.5)/8-.5
        y=rand(-.009,.009)
        cut=.011
        outline=[(-w+cut,-d),(w-cut,-d),(w,-d+cut),(w,d-cut),(w-cut,d),(-w+cut,d),(-w,d-cut),(-w,-d+cut)]
        top=[V((x+a*.91,y+b*.91,h)) for a,b in outline]
        middle=[V((x+a,y+b,h-.009)) for a,b in outline]
        base=[V((x+a,y+b,-.023)) for a,b in outline]
        color=rng.choice(['aaa080','c1b18c','a59e8c','c4b797','aba291'])
        face('stone',color,*top)
        for j in range(8):
            face('stone',color,top[j-1],middle[j-1],middle[j],top[j])
            face('stone','84735c',middle[j-1],base[j-1],base[j],middle[j])
        for j in range(rng.randint(4,14)):
            p=V((x+rand(-.04,.04),d+rand(.003,.12),-.004))
            side=point(rand(0,tau),.009)
            face('leaves',rng.choice(['657426','938c35','95b63d']),p-side,p+side,p+point(rand(0,tau),.042,rand(.043,.146)))
    bake('curb'+str(variant))

# The botanical beds use their own seeds, so revisiting a hedgerow cannot
# change the rocks and grass scattered elsewhere in the workshop.
import runpy
for source in ('woodland.py','hedgerow.py','harvest.py','quarry.py','strand.py'):
    runpy.run_path(str(Path(__file__).with_name(source)),
                   init_globals={'bake':bake,'face':face,'point':point,'beam':beam})

# Three varieties of shoreline rushes with seed heads.
for n in range(3):
    for j in range(13):
        a=rand(0,tau)
        base=point(a,rand(.009,.19),-.045)
        high=rand(.144,.46)
        end=base+point(a,rand(.04,.16),high)
        mid=base.lerp(end,.51)+V((0,0,.045))
        side=point(a+pi/2,.014)
        leaf=rng.choice(['919837','667625','526526','a49b39','617d38'])
        face('leaves',leaf,base-side,mid-side,mid+side,base+side)
        face('leaves',leaf,mid-side,end,mid+side)
        if j%4==0:
            tip=base+point(a,.039,high+.072)
            beam(base,tip,.006,.004,'b39f46','leaves',4)
            beam(tip,tip+point(a,.012,.085),.016,.014,'743917','leaves',6)
    bake('rush'+str(n))

# Local +Y points towards the tail when Unity looks north.
beam((0,.128,0),(0,-.09,.025),.025,.046,'eee7dc','plumage')
beam((0,-.088,.025),(0,-.147,.053),.048,.032,'fff5dd','plumage')
beam((0,-.14,.052),(0,-.198,.044),.017,.003,'f1b939','plumage')
face('plumage','dfdfdc',V((0,.06,0)),V((-.069,.18,.024)),V((.069,.18,.024)))
bake('gull')
for side in [-1,1]:
    for i in range(10):
        a=i/10
        o=V((0,0,0))
        p=V((side*.215,-.068+.125*a,.096))
        q=V((side*(.445-.129*a),.058+.128*a,-.013))
        feather=V((0,.021,.003))
        face('plumage','f8f8ef',o,p,p+feather,o+V((0,.066,0)))
        face('plumage','333840' if i<4 else 'd7dada',p,q,p+feather)
    bake('wing'+str(side))

# Grass grows from anchored roots. Two mesh budgets share the same large
# shapes so a patch keeps its height and colour when the camera pulls back.
for typ in ('pasture','oats','poppies','clover'):
    for far in (False,True):
        rng.seed('glen/'+typ)
        blades=[]
        for j in range(46):
            a=j*2.4+rand(-.43,.43)
            r=rand(.02,.245)
            start=point(a,r,-.032)
            h=rand(.102,.235)*(1.23 if typ=='oats' else .89)
            lean=point(a,rand(.035,.156))
            side=point(a+rand(.59,2.34),rand(.0075,.0175))
            col=rng.choice(['829337','a5b748','748932','b1b84a','617c2e'] if typ!='oats' else ['c3b450','a7a83d','a4a246','d4c668'])
            blades.append((start,h,lean,side,col))
        for start,h,lean,side,col in blades[:16 if far else 46]:
            end=start+V((0,0,h))+lean
            mid=start+V((0,0,h*.64))+lean*.29
            if far:
                face('blade',col,start-side*1.85,start+side*1.85,end)
            else:
                face('blade',col,start-side,start+side,mid+side*.79,mid-side*.79)
                face('blade',col,mid-side*.79,mid+side*.79,end)
        if typ!='pasture':
            for i in range(6 if typ=='oats' else 4):
                a=i*2.39
                stem=point(a,rand(.04,.195),-.026)
                top=stem+point(a,.052,rand(.217,.31))
                side=point(a+1.28,.006)
                face('blade','728533',stem-side,stem+side,top+side*.62,top-side*.62)
                if typ=='oats':
                    for k in range(3 if far else 6):
                        c=top+point(a,.007*k,.014*k)
                        d=point(a+k*2.4,.019,.039)
                        face('blade','e3c469' if k%2 else 'f6da86',c-side*1.5,c+side*1.5,c+d)
                else:
                    color=['ec4329','e93c20','ff6137','ffe19a'][i] if typ=='poppies' else ['eee5c5','a88fe9','fffcf0','ceb3fa'][i]
                    for j in range(5):
                        phi=a+j*tau/5
                        reach=.037 if typ=='poppies' else .031
                        petal=top+point(phi,reach,.016)
                        edge=point(phi+pi/2,.022)
                        face('blade',color,top,petal-edge,petal+edge)
                    face('blade','ffc23e',*[top+point(j*tau/6,.013,.013) for j in range(6)])
        bake(typ+('_far' if far else ''))

# Butterfly wings pivot independently at the thorax. The two lobes have a
# dark scalloped outline, an inner fan of colour, eyespots and ivory flecks.
for variety,(outer,inner) in enumerate([('2e211a','ff8820'),('18224c','55c9ff'),('4f4035','fff1a7')]):
    for side in (-1,1):
        for lobe in (0,1):
            center=V((0,0,0))
            contour=[]
            for j in range(13):
                a=tau*j/13
                u=(.029+.025*cos(a)) if lobe else (.042+.039*cos(a))
                v=(.021+.024*sin(a)) if lobe else (-.015+.024*sin(a)-u*.29)
                contour.append(V((side*u,v,.004*cos(2*a))))
            origin=sum(contour,V())/len(contour)
            for i,a in enumerate(contour):
                b=contour[(i+1)%len(contour)]
                face('plumage',outer,origin,a,b)
                lift=V((0,0,.0008))
                face('plumage',inner,origin+lift,origin.lerp(a,.77)+lift,origin.lerp(b,.77)+lift)
                if i%2==0:
                    dot=origin.lerp(a,.88)+lift
                    face('plumage','fffce8',*[dot+point(j*tau/5,.0021,.001) for j in range(5)])
            beam(center,origin,.002,.001,outer,'plumage',4)
        beam((0,-.026,0),(0,.036,0),.005,.002,outer,'plumage',6)
        beam((0,-.025,0),(side*.015,-.043,.009),.001,.0005,outer,'plumage',4)
        bake('butterfly'+str(variety)+'_'+str(side))

# Broken, tilted shelves to catch grazing light on the sides of passable
# valleys. These meshes are instanced only on the steep faces of the crags.
# Their roots bury themselves in the existing landscape.
def outcrop(x,y,z,r,h,color,seed,large):
    rnd=random.Random(seed)
    n=8 if large else 6
    angles=[a*tau/n+rnd.uniform(-.163,.163) for a in range(n)]
    radius=[r*rnd.uniform(.776,1.139) for i in angles]
    pitch=rnd.uniform(-.147,.137)
    lean=rnd.uniform(-.215,.191)
    def stone_ring(level,size,wobble,tilt):
        layer=[]
        for j,a in enumerate(angles):
            u=radius[j]*size*rnd.uniform(.921,1.072)
            dx,dy=cos(a)*u,sin(a)*u*.74
            layer.append(V((x+dx+lean*level,y+dy-.137*level,z+h*(level+wobble*rnd.uniform(-1,1)+pitch*dx+tilt*dy))))
        return layer
    rows=[stone_ring(*band) for band in (
        [(-.758,.684,.096,0),(-.287,1,.128,-.173),(.057,.956,.093,.061),(.143,1.051,.072,.046),
        (.451,.923,.066,-.184),(.626,.688,.062,-.128),(.682,.486,.039,-.105)]
        if large else [(-.582,.817,.114,0),(.016,1,.068,.022),(.436,.683,.063,-.103),(.579,.432,.064,-.123)])]
    for b,(low,high) in enumerate(zip(rows,rows[1:])):
        tint=color[0] if (large and b==2) else color[rnd.choice([1,1,2,2,3])]
        for i in range(n):
            face('cliff',tint if i%3!=1 else color[rnd.choice([1,2])],low[i-1],low[i],high[i],high[i-1])
    face('cliff',color[3],*rows[-1])

for j in range(6):
    rng.seed(645+j)
    color=[
        ('554b48','786961','948474','b7a18b'),('454046','646166','756e6b','ab9986'),
        ('6c5143','856955','9a8670','b69b79'),('464246','726465','908071','beab99'),
        ('5a514e','806d5d','a68e74','c4ac92'),('584942','71605a','958577','ab9284')][j]
    outcrop(rand(-.11,.113),-.136,0,rand(.429,.682),rand(.864,1.314),color,781+j,True)
    for k in [-1,1]:
        outcrop(k*rand(.228,.421),rand(-.031,.211),rand(-.317,.073),rand(.212,.339),rand(.441,.828),color,7811+3*j+k,False)
    for k in range(5):
        outcrop(rand(-.479,.469),rand(.257,.484),rand(-.49,-.126),rand(.07,.213),rand(.087,.346),color,4183+7*j+k,False)
    bake('ledge'+str(j))

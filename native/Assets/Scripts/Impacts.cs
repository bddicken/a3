using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using Object=UnityEngine.Object;

namespace Acre
{
    // The pool lives in tile space and uses a private source of randomness.
    // Dust, debris, embers and motion arcs share one transparent draw. Physics
    // follows the play clock including pause, fast forward and slow motion.
    sealed class Impacts
    {
        enum Shape { Dust,Ember,Flash,Flake,Edge,Halo,Ring,Flame,Glare }
        struct Fleck {
            public Shape shape;
            public Vector3 p,v,edge0,edge1;
            public Color color;
            public float age,life,size,aspect,drag,drop,spin,start,limit;
        }
        const int Capacity=3072;
        readonly Fleck[] flecks=new Fleck[Capacity];
        int live,next;
        readonly System.Random rng=new System.Random(887);
        readonly Map map;
        readonly Mesh mesh;
        readonly MeshRenderer renderer;
        readonly Material material;
        readonly List<Vector3> vertices=new List<Vector3>(Capacity*4);
        readonly List<Vector4> uv=new List<Vector4>(Capacity*4);
        readonly List<Color> colors=new List<Color>(Capacity*4);
        readonly List<int> indices=new List<int>(Capacity*6);
        static readonly Color
            dust=new Color(.91f,.696f,.442f,.45f),whiteSmoke=new Color(.78f,.726f,.672f,.61f),
            gold=new Color(1.24f,.562f,.091f,.91f),flint=new Color(.85f,.773f,.568f,.86f),
            wood=new Color(.653f,.31f,.112f,.91f),steel=new Color(.586f,.826f,1,.96f);
        public Impacts(Transform root,Map map){
            this.map=map;
            mesh=new Mesh{name="Sparks, dust and action"};mesh.MarkDynamic();
            mesh.bounds=new Bounds(new Vector3(32,6,-32),new Vector3(88,43,88));
            material=new Material(Resources.Load<Shader>("Flourish"));
            renderer=Workshop.Show(Workshop.Node("Sparks, dust and action",root,Vector3.zero),
                new Workshop.Part{mesh=mesh,materials=new[]{material}});
            renderer.shadowCastingMode=ShadowCastingMode.Off;renderer.receiveShadows=false;
            renderer.motionVectorGenerationMode=MotionVectorGenerationMode.ForceNoMotion;
            renderer.enabled=false;
        }
        public void Dispose(){Object.Destroy(mesh);Object.Destroy(material);}
        float Rand()=>(float)rng.NextDouble();
        float Range(float lo,float hi)=>Mathf.Lerp(lo,hi,Rand());
        static Vector3 Dir(float a)=>new Vector3(Mathf.Cos(a),0,Mathf.Sin(a));
        Vector3 Scatter()=>Dir(6.2831853f*Rand());
        void Emit(Shape shape,Vector3 p,Vector3 v,Color c,float size,float life,float drop=0,float drag=0,float aspect=1){
            int i=live<Capacity?live++:next++%Capacity;
            flecks[i]=new Fleck{shape=shape,p=p,v=v,color=c,life=life,size=size,drop=drop,drag=drag,aspect=aspect,
                spin=Range(-14,14),start=Rand()*6.28f,limit=drop>0?Mathf.Max(0,map.Height(p.x,-p.z)):0};
        }
        public void Edge(Vector3 a,Vector3 b,Vector3 c,Vector3 d,bool red,float light=1){
            if((d-b).sqrMagnitude<.00002f||(d-b).sqrMagnitude>1.41f)return;
            int i=live<Capacity?live++:next++%Capacity;
            var tone=red?new Color(1.82f,.728f,.284f,.78f):new Color(.873f,1.198f,1.51f,.76f);
            tone.a*=light;
            flecks[i]=new Fleck{shape=Shape.Edge,p=a,v=b,edge0=c,edge1=d,life=.147f,color=tone};
        }
        public void Puff(Vector3 p,float strength,bool stone=false){
            var c=stone?whiteSmoke:dust;
            c.a*=Mathf.Min(1,strength*1.72f);
            var v=Scatter()*Range(.117f,.43f)+new Vector3(.046f,Range(.077f,.291f),.022f);
            Emit(Shape.Dust,p+Vector3.up*.057f,v*(.65f+strength),c,strength*Range(.354f,.6f),Range(.42f,.831f)+.4f*strength,0,.91f);
        }
        public void Earth(Vector3 at,float r,int n,bool stone=false){
            for(int j=0;j<n;j++){
                Vector3 d=Scatter();
                var p=at+d*Range(0,r*.431f);
                Emit(Shape.Dust,p,d*Range(.327f,1.38f)*r+Vector3.up*Range(.11f,.84f)*r,stone?whiteSmoke:dust,
                    Range(.47f,1.16f)*r,Range(.513f,1.493f),0,1.137f);
            }
        }
        public void Splinters(Vector3 at,int n,bool stone,float strength=1){
            for(int j=0;j<n;j++){
                var v=Scatter()*Range(.74f,2.67f)+Vector3.up*Range(.26f,2.39f);
                var c=Color.Lerp(stone?flint:wood,stone?Color.gray:dust,Rand()*.913f);
                Emit(Shape.Flake,at,v*strength,c,Range(.011f,.033f)*strength,Range(.56f,1.31f),6f,.53f,stone?1.31f:2.84f);
            }
        }
        public void Spark(Vector3 at,int n,float size=1,bool bright=true){
            if(bright){
                Emit(Shape.Flash,at,Vector3.zero,new Color(1.32f,1.065f,.51f,.986f),.371f*size,.181f);
                Emit(Shape.Halo,at,Vector3.zero,new Color(1.86f,.775f,.208f,.291f),.347f*size,.183f);
            }
            for(int i=0;i<n;i++){
                Vector3 v=(Scatter()*Range(.613f,3.05f)+Vector3.up*Range(.233f,3.752f))*size;
                var c=i%5==0?steel:gold;
                Emit(Shape.Ember,at,v,c,Range(.016f,.035f)*size,Range(.26f,.462f),5.085f,1.117f,Range(2.46f,4.31f));
            }
        }
        public void Celebrate(Vector3 at,float r,int n,bool rival=false){
            for(int j=0;j<n;j++){
                var d=Scatter();
                var v=(d*Range(.321f,1.449f)+Vector3.up*Range(1.376f,3.95f))*r;
                var team=rival?new Color(.941f,.059f,.071f):new Color(.04f,.323f,.925f);
                var c=(j%4) switch {
                    0=>team,1=>new Color(1.36f,.66f,.101f),
                    2=>new Color(.1f,.745f,.553f),_=>new Color(1.31f,1,.711f)};
                Emit(Shape.Flake,at+d*r*.381f,v,c,Range(.018f,.05f)*r,Range(1.21f,2.73f),2.841f,1.2f,1.83f);
            }
        }
        public void Leaves(Vector3 p,int n,bool pine){
            for(int j=0;j<n;j++){
                var v=Scatter()*Range(.423f,1.624f)+Vector3.up*Range(.711f,2.821f);
                var color=Color.Lerp(new Color(.051f,.188f,.024f),pine?new Color(.304f,.487f,.14f):new Color(.938f,.641f,.049f),Rand());
                Emit(Shape.Flake,p+Scatter()*.181f,v,color,Range(.015f,.039f),Range(1.21f,2.49f),3.741f,.851f,pine?2.92f:1.48f);
            }
        }
        public void Jet(Vector3 start,Vector3 end,float age,float fire,float reach){
            var dir=(end-start).normalized;
            var across=Vector3.Cross(Vector3.up,dir).normalized;
            var up=Vector3.Cross(dir,across);
            Emit(Shape.Halo,start,dir*.537f,new Color(4,.814f,.081f,.721f*fire),.342f,.142f);
            int n=Mathf.Clamp(Mathf.CeilToInt((end-start).magnitude*reach*1.74f),1,18);
            for(int i=0;i<n;i++){
                float t=(i+Rand())*reach/n;
                float width=(.176f+t*(.427f+.351f*t))*(.71f+.31f*fire);
                float angle=t*19.1f-age*23.7f+Rand()*1.67f+(i%2)*Mathf.PI;
                var spin=across*Mathf.Cos(angle)+up*Mathf.Sin(angle);
                var p=Vector3.Lerp(start,end,t);
                var v=dir*Range(1.38f,2.17f)+Vector3.up*t*Range(.26f,1.39f);
                Emit(Shape.Halo,p,v,new Color(2.53f,.388f,.041f,.163f*fire),width*1.96f,.171f);
                if(i%2==0)Emit(Shape.Ember,p+spin*(width*.618f),(dir+spin*.32f)*Range(3.36f,8.16f),gold,Range(.013f,.03f),.295f,.815f,.732f,5.8f);
                if(t>.29f&&Rand()<.32f*fire){
                    var ash=new Color(.192f,.089f,.066f,.343f*fire);
                    Emit(Shape.Dust,p+spin*(width*.773f),v+spin*1.23f+Vector3.up*1.14f,ash,width*.825f,Range(.521f,.869f),0,.533f);
                }
            }
        }
        public void Fire(Vector3 p,float strength,bool plume){
            var breeze=new Vector3(.376f,1.03f,-.052f);
            if(plume){
                var c=Color.Lerp(new Color(.063f,.035f,.027f,.688f),new Color(.272f,.175f,.119f,.447f),Rand());
                Emit(Shape.Dust,p+Vector3.up*.254f,breeze*Range(1.32f,2.36f)+Scatter()*.235f,c,
                    Range(.511f,.842f)*strength,Range(1.948f,2.727f),0,.18f);
            }
            var at=p+Scatter()*Range(.039f,.25f);
            Emit(Shape.Flame,at,breeze*Range(.52f,1.354f),new Color(1,.345f,.038f,.941f),
                strength*Range(.245f,.367f),Range(.397f,.617f),0,0,Range(1.52f,2.483f));
            Emit(Shape.Halo,at,breeze*.718f,new Color(1.73f,.247f,.015f,.291f),.68f*strength,.531f);
            Emit(Shape.Ember,at,breeze*Range(1.21f,3.812f)+Scatter()*.387f,gold,Range(.009f,.028f),Range(.54f,1.24f),0,.578f,2.34f);
        }
        public void Chaff(Vector3 p,Vector3 sweep,bool seed=false){
            for(int j=0;j<18;j++){
                var d=Scatter();
                var v=sweep*Range(.25f,.97f)+d*Range(.227f,1.052f)+Vector3.up*Range(.456f,1.638f);
                var c=Color.Lerp(new Color(.529f,.26f,.021f),new Color(1,.861f,.35f),Rand());
                Emit(Shape.Flake,p+d*.093f,v,c,Range(.008f,.015f),.838f,seed?6.67f:4.2f,1.043f,seed?1.463f:3.52f);
            }
        }
        public void Straw(Vector3 p){
            for(int j=0;j<35;j++){
                var radial=Scatter();
                var at=p+radial*Range(.294f,.826f);
                var v=radial*Range(.634f,2.7f)+Vector3.up*Range(.81f,2.389f);
                var straw=Color.Lerp(new Color(.336f,.147f,.047f),new Color(.985f,.726f,.255f),Rand());
                Emit(Shape.Flake,at,v,straw,Range(.009f,.021f),Range(.926f,1.689f),3.22f,1.627f,Range(3.37f,6.11f));
            }
        }
        public void Wash(Vector3 p,Vector3 along,float strength,bool sea){
            if(sea){
                var swell=new Color(.513f,.841f,.987f,.415f*strength);
                Emit(Shape.Ring,p,along*.26f,swell,1.321f*strength,1.017f);
                for(int k=0;k<13;k++){
                    var r=Scatter();
                    var v=(r*Range(.37f,1.312f)+along*.614f+Vector3.up*Range(.231f,1.48f))*strength;
                    Emit(Shape.Ember,p+r*.19f,v,new Color(.62f,.87f,.946f,.518f),
                        Range(.009f,.023f)*strength,Range(.287f,.58f),3.4f,.68f,1.93f);
                }
            }
            for(int j=0;j<4;j++){
                var d=Scatter();
                var v=(along*Range(.783f,1.48f)+Vector3.up*Range(.121f,.448f)+d*.316f)*strength;
                var c=sea?new Color(.474f,.787f,.95f,.14f):new Color(.729f,.532f,.283f,.184f);
                Emit(Shape.Dust,p+d*.273f,v,c,Range(.219f,.518f)*strength,Range(.513f,.82f),0,.82f);
            }
        }
        public void Splash(Vector3 p,float r){
            Emit(Shape.Ring,p,Vector3.zero,new Color(.66f,.935f,1.2f,.74f),r*1.476f,.862f);
            for(int i=0;i<8;i++)
                Emit(Shape.Ember,p,Scatter()*.62f+Vector3.up*Range(.56f,1.28f),new Color(.256f,.721f,1,.618f),
                    .022f,Range(.214f,.478f),4.361f,1.117f,1.84f);
        }
        // Powder smoke is thrown out of the gun, slows, swells and hangs there.
        public void Muzzle(Vector3 p,Vector3 dir,float size){
            Emit(Shape.Flash,p+dir*(.16f*size),dir*1.6f,new Color(2.1f,1.35f,.57f,1),.72f*size,.13f);
            Emit(Shape.Glare,p+dir*(.24f*size),dir,new Color(2.9f,1.13f,.27f,.76f),1.05f*size,.17f);
            for(int i=0;i<7;i++)Emit(Shape.Ember,p,dir*Range(4.2f,9.3f)+Scatter()*.94f+Vector3.up*Range(-.2f,.8f),
                gold,Range(.012f,.026f),Range(.13f,.32f),2.1f,2.4f,4.4f);
            for(int i=0;i<13;i++){
                float f=i/12f;
                var c=Color.Lerp(new Color(1.12f,1.09f,1.04f,.86f),new Color(.79f,.78f,.8f,.74f),Rand());
                var v=(dir*(Range(5.2f,7.1f)*f+.42f)+Scatter()*(.24f+.42f*f)+Vector3.up*Range(.03f,.36f))*size;
                Emit(Shape.Dust,p+dir*((.1f+.32f*f)*size),v,c,(.22f+.3f*f)*size,Range(1.6f,3.3f),0,2.9f);
            }
        }
        // A column of water where a ball goes in, and the drops of it falling back.
        public void Fount(Vector3 p,float r){
            Emit(Shape.Ring,p,Vector3.zero,new Color(.74f,.96f,1.13f,.71f),r*1.36f,.94f);
            for(int i=0;i<11;i++){
                float f=i/10f;
                Emit(Shape.Dust,p+Scatter()*(.07f*r),Vector3.up*(Range(3.1f,4.7f)*r*(1-.78f*f))+Scatter()*(.13f+.5f*f)*r,
                    new Color(1.02f,1.13f,1.21f,.82f),(.1f+.17f*f)*r,Range(.58f,1.04f),6.1f,.5f,1.5f);
            }
            for(int i=0;i<18;i++)Emit(Shape.Ember,p,(Scatter()*Range(.24f,1.23f)+Vector3.up*Range(1.7f,4.9f))*r,
                new Color(.76f,.98f,1.12f,.79f),Range(.013f,.031f)*r,Range(.46f,.97f),7.4f,.31f,2.3f);
        }
        public void Spray(Vector3 p,Vector3 along,float r){
            for(int i=0;i<3;i++)Emit(Shape.Dust,p+Scatter()*(.08f*r),(along*Range(.5f,1.2f)+Vector3.up*Range(.9f,1.7f))*r,
                new Color(1,1.12f,1.2f,.43f),Range(.09f,.17f)*r,Range(.31f,.56f),4.2f,1.3f);
            for(int i=0;i<7;i++)Emit(Shape.Ember,p+Scatter()*(.07f*r),(along*Range(.4f,1.6f)+Vector3.up*Range(.9f,2.3f)+Scatter()*.34f)*r,
                new Color(.79f,.99f,1.12f,.74f),Range(.01f,.022f),Range(.28f,.55f),5.8f,.6f,2.1f);
        }
        // A ball through her planking: splinters, and the dust out of the hole.
        public void Breach(Vector3 p,Vector3 dir){
            Emit(Shape.Flash,p,Vector3.zero,new Color(1.41f,.94f,.42f,.9f),.42f,.13f);
            for(int i=0;i<20;i++){
                var v=(Scatter()*Range(.5f,2.2f)-dir*Range(-.4f,1.7f)+Vector3.up*Range(.6f,3.1f));
                Emit(Shape.Flake,p,v,Color.Lerp(wood,dust,Rand()*.8f),Range(.014f,.043f),Range(.61f,1.42f),6.4f,.47f,3.4f);
            }
            for(int i=0;i<6;i++)Emit(Shape.Dust,p,Scatter()*.5f-dir*Range(0,.7f)+Vector3.up*Range(.2f,.9f),
                new Color(.63f,.53f,.43f,.6f),Range(.2f,.42f),Range(.6f,1.3f),0,1.4f);
        }
        public void Reek(Vector3 p,float strength){
            var c=Color.Lerp(new Color(.17f,.15f,.15f,.53f),new Color(.36f,.32f,.3f,.38f),Rand());
            Emit(Shape.Dust,p,new Vector3(.52f,Range(.62f,1.13f),.18f)+Scatter()*.16f,c,Range(.3f,.55f)*strength,Range(1.7f,2.8f),0,.21f);
        }
        public void Show(Entity e,float strike=.15f,Vector3? contact=null){
            var p=map.At(e.x,e.z);
            var high=contact??(p+Vector3.up*(e.anim=="knight"||e.anim=="scout"?.916f:.674f));
            switch(e.kind){
                case "smash":
                case "batter":
                    var h=p+Vector3.up*strike;
                    bool ram=e.kind=="batter";
                    Earth(h,ram?.474f:1.2f,ram?6:16,true);
                    Splinters(h,ram?5:24,true,ram?.667f:1.589f);
                    Spark(h,ram?5:13,ram?.69f:1.31f);break;
                case "razed":
                    if(e.quiet)break;
                    Earth(p,Mathf.Clamp(.291f*(e.w+e.h),.61f,1.374f),10,true);
                    Splinters(p,21,false,1.47f);break;
                case "built":
                    if(!e.quiet)Earth(p,.53f,9);break;
                case "treeFall":
                    Earth(p,.524f,7);Splinters(p+Vector3.up*.22f,6,false);break;
                case "hit":
                    Emit(Shape.Flash,high,Vector3.zero,new Color(1.44f,.55f,.128f,.91f),.292f,.158f);
                    Spark(high,5,.678f,false);
                    if(e.flyY<=0)Earth(p,.384f,4);break;
                case "block":
                    Spark(high+Scatter()*.076f,e.variant==1?14:9,e.variant==1?1.123f:.937f);break;
                case "death":
                    if(e.flyY<=0)Earth(p,.477f,7);
                    Spark(high,7,.79f,false);
                    for(int j=0;j<3;j++)Emit(Shape.Flash,high+Scatter()*.062f,Scatter()*.32f+Vector3.up*Range(.743f,1.28f),gold,.117f,.616f,1.725f);
                    break;
                case "stuck":
                    if(!e.quiet)Puff(p,.291f);break;
                case "yell": Earth(p,.479f,3);break;
            }
        }
        void Quad(Vector3 a,Vector3 b,Vector3 c,Vector3 d,Color color,Shape shape,float phase){
            int k=vertices.Count;
            vertices.Add(a);vertices.Add(b);vertices.Add(c);vertices.Add(d);
            float f=(float)shape;
            uv.Add(new Vector4(-1,-1,f,phase));uv.Add(new Vector4(1,-1,f,phase));
            uv.Add(new Vector4(1,1,f,phase));uv.Add(new Vector4(-1,1,f,phase));
            for(int i=0;i<4;i++)colors.Add(color);
            indices.Add(k);indices.Add(k+1);indices.Add(k+2);
            indices.Add(k+2);indices.Add(k+3);indices.Add(k);
        }
        public void Draw(Vector3 eye,Camera camera,float step){
            vertices.Clear();uv.Clear();colors.Clear();indices.Clear();
            var r=camera.transform.right;var up=camera.transform.up;
            for(int i=live-1;i>=0;i--){
                ref var m=ref flecks[i];
                if(m.age>=m.life){
                    flecks[i]=flecks[--live];continue;
                }
                float t=m.age/m.life;
                m.age+=step;
                Color c=m.color;
                if(m.shape==Shape.Edge){
                    c.a*=Mathf.Pow(1-t,1.643f);
                    Quad(m.p,m.v,m.edge1,m.edge0,c,m.shape,0);continue;
                }
                var p=m.p;
                m.p+=m.v*step;
                m.v.y-=step*m.drop;
                m.v*=Mathf.Max(0,1-step*m.drag);
                if(m.drop>0&&m.p.y<m.limit&&m.v.y<0){
                    m.p.y=m.limit+.008f;m.v.y*=-.331f;m.v*=.716f;
                    if(m.v.y<.117f)m.age+=step*2;
                }
                float dist=(eye-p).sqrMagnitude;
                if(dist>9800||dist<.317f)continue;
                float radius=m.size*Mathf.Clamp(1+dist*.000412f,1,1.643f);
                float angle=m.start+m.spin*m.age*.2f;
                Vector3 x,y;
                switch(m.shape){
                    case Shape.Flame:
                        radius*=Mathf.Pow(1-t,.43f);
                        x=r*radius;y=Vector3.up*(radius*m.aspect);
                        p+=y*.541f;
                        c.a*=Mathf.Clamp01(t*9.2f)*(1-t*t);
                        break;
                    case Shape.Ring:
                        radius*=Mathf.Sqrt(t);c.a*=1-t;
                        x=Vector3.right*radius;y=Vector3.forward*radius;break;
                    case Shape.Ember:
                        x=Vector3.Cross(m.v,p-eye).normalized*radius;
                        y=m.v.normalized*(m.aspect*radius);
                        c.a*=1-t*t;break;
                    case Shape.Flake:
                        var q=Quaternion.Euler(241*angle,177*m.start+117*angle,191*angle);
                        x=q*Vector3.right*radius;y=q*Vector3.up*(radius*m.aspect);
                        c.a*=Mathf.Min(1,(1-t)*3.7f);
                        c.r*=.775f+.307f*Mathf.Sin(angle*4);
                        break;
                    default:
                        if(m.shape==Shape.Flash){
                            angle=m.start+m.spin*m.age*.057f;
                            radius*=.632f+.412f*Mathf.Sin(t*Mathf.PI);
                            c.a*=1-t*t;
                        }else if(m.shape is Shape.Halo or Shape.Glare){
                            radius*=1+t*.456f;c.a*=(1-t)*(1-t);
                        }else{
                            radius*=.329f+1.089f*Mathf.Sqrt(t);
                            c.a*=Mathf.Min(1,.53f+t*9)*(1-t)*(1-t);
                            m.p.x+=step*.087f;
                        }
                        float cs=Mathf.Cos(angle),sn=Mathf.Sin(angle);
                        x=(r*cs+up*sn)*radius;y=(up*cs-r*sn)*(radius*m.aspect);break;
                }
                Quad(p-x-y,p+x-y,p+x+y,p-x+y,c,m.shape,m.start+t*.419f);
            }
            renderer.enabled=vertices.Count>0;
            if(!renderer.enabled)return;
            mesh.Clear(false);
            mesh.SetVertices(vertices);mesh.SetUVs(0,uv);mesh.SetColors(colors);
            mesh.SetTriangles(indices,0,true);
        }
    }
}

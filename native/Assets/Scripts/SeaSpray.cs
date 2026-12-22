using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using Object=UnityEngine.Object;

namespace Acre
{
    sealed partial class Landscape
    {
        // Anchors are installed at a few breaking crests and water/rock
        // intersections. Each droplet's flight is driven by the same clock
        // as the incoming wave. There are no per-frame particle allocations.
        public readonly List<SurfPoint> Breakers=new List<SurfPoint>();
        public SurfField Coast=>coast;
        Material sprayMaterial;
        // Work in eight-tile sections. A new ledge at one end of the
        // channel should leave all the emitters at the other end alone.
        sealed class Bank {
            public Mesh mesh;
            public Bounds bounds;
            public List<(Vector3 at,Vector4 dir,uint seed)> anchors=new List<(Vector3,Vector4,uint)>();
            public List<(Vector3 at,Vector4 dir,uint seed)> next=new List<(Vector3,Vector4,uint)>();
            public bool Changed(){
                bool same=next.Count==anchors.Count;
                for(int i=0;same&&i<next.Count;i++)same=next[i].Equals(anchors[i]);
                if(!same)(anchors,next)=(next,anchors);
                next.Clear();
                return !same;
            }
        }
        readonly Bank[] banks=new Bank[64];
        bool movedBeach;
        readonly List<Vector3> drops=new List<Vector3>();
        readonly List<Vector2> corners=new List<Vector2>();
        readonly List<Vector4> profiles=new List<Vector4>();
        readonly List<Color32> seeds=new List<Color32>();
        readonly List<int> sprayFaces=new List<int>();
        readonly HashSet<int> splashSites=new HashSet<int>();
        void Spray(){
            bool changed=reef.Publish();
            if(!changed&&!movedBeach)return;
            movedBeach=false;
            Breakers.Clear();
            void Seed(float x,float z,int k,float d,uint seed,Vector2 normal=default,float height=0){
                var field=coast.Atlas[k];
                if(field.a<81||d<-.157f||d>6.673f)return;
                bool rock=height>0;
                float strength=field.a/255f;
                var away=new Vector2(field.g/127.5f-1,field.b/127.5f-1);
                var outward=rock?(normal+.418f*away).normalized:away.normalized;
                // Encode the size of the impact in the length of the
                // normal. Low, rounded skerries throw much smaller sheets.
                float force=rock?Mathf.Lerp(.482f,1.243f,Smooth(.358f,3.09f,height)):1;
                var dir=new Vector4(outward.x*force,outward.y*force,d,rock?strength:-strength);
                if(rock||d<2.87f)Breakers.Add(new SurfPoint(x,z,d,strength,rock));
                var at=new Vector3(x,0,-z);
                int which=Mathf.Clamp((int)(x/8),0,7)+8*Mathf.Clamp((int)(z/8),0,7);
                (banks[which]??=new Bank()).next.Add((at,dir,seed));
            }
            // Sparse veils above a sandy breaker. Never seed the enclosed
            // ponds, or distant parts of the edge of the map.
            int start=SurfField.Margin*SurfField.Samples;
            for(int j=start;j<SurfField.Side-start;j++)for(int i=start;i<SurfField.Side-start;i++){
                int k=j*SurfField.Side+i;
                float d=coast.Distance[k];
                if(d<.265f||d>4.01f||coast.Atlas[k].a<103)continue;
                var random=Unity.Mathematics.Random.CreateFromIndex((uint)k);
                if(random.NextFloat()>.326f||coast.Bed[k]<-.947f)continue;
                Seed(SurfField.Tile(i),SurfField.Tile(j),k,d,(uint)k+24361);
            }
            splashSites.Clear();
            foreach(var (p,normal,height) in reef.Ledges){
                float x=p.x/3.5f,z=-p.z/3.5f;
                if(x<=0||x>=64||z<=0||z>=64||map.Height(x,z)>.026f)continue;
                int k=SurfField.Index(x,z);
                if(!splashSites.Add(k))continue;
                Seed(x,z,k,coast.Distance[k],(uint)k+6871,normal,height);
            }
            foreach(var bank in banks)if(bank!=null&&bank.Changed())Emit(bank);
        }
        void Emit(Bank bank){
            if(bank.anchors.Count==0)return;
            if(!sprayMaterial)sprayMaterial=new Material(Resources.Load<Shader>("SeaSpray"));
            if(!bank.mesh)bank.mesh=new Mesh{name="Breaking surf",indexFormat=IndexFormat.UInt32};
            drops.Clear();corners.Clear();profiles.Clear();seeds.Clear();sprayFaces.Clear();
            foreach(var (at,dir,seed) in bank.anchors){
                var random=Unity.Mathematics.Random.CreateFromIndex(seed);
                float Rand()=>random.NextFloat();
                var outward=new Vector2(dir.x,dir.y).normalized;
                bool rock=dir.w>0;
                for(int n=0;n<(rock?15:5);n++){
                    float lateral=(Rand()-.5f)*(rock?.237f:.329f);
                    var p=at+new Vector3(-outward.y,0,outward.x)*lateral;
                    if(rock)p+=new Vector3(outward.x,0,outward.y)*.06f;
                    bool fan=rock&&n>=1&&n<=3;
                    Color32 color=new Color(Rand(),Rand(),Rand(),n==0?0:fan?.438f:1);
                    int rows=fan?4:1;
                    for(int row=0;row<=rows;row++){
                        int start=drops.Count;
                        for(int i=0;i<2;i++){
                            drops.Add(p);seeds.Add(color);profiles.Add(dir);
                            corners.Add(new Vector2(i*2-1,2f*row/rows-1));
                        }
                        if(row==rows)continue;
                        sprayFaces.Add(start);sprayFaces.Add(start+1);sprayFaces.Add(start+2);
                        sprayFaces.Add(start+2);sprayFaces.Add(start+1);sprayFaces.Add(start+3);
                    }
                }
            }
            var m=bank.mesh;
            m.Clear();
            m.SetVertices(drops);m.SetColors(seeds);m.SetUVs(0,corners);m.SetUVs(1,profiles);
            m.SetTriangles(sprayFaces,0);
            var area=m.bounds;
            // Allow for ballistic travel and the leaning fans beyond the
            // emitter positions, especially with a very low camera.
            area.Expand(4);
            m.bounds=area;
            bank.bounds=new Bounds(root.TransformPoint(area.center),area.size*root.lossyScale.x);
        }
        void DrawSpray(Camera camera,int detail){
            if(detail<2||!sprayMaterial)return;
            var rp=new RenderParams(sprayMaterial){
                shadowCastingMode=ShadowCastingMode.Off,receiveShadows=false,
                motionVectorMode=MotionVectorGenerationMode.ForceNoMotion
            };
            var matrix=root.localToWorldMatrix;
            var eye=camera.transform.position;
            foreach(var bank in banks){
                if(bank==null||bank.anchors.Count==0||bank.bounds.SqrDistance(eye)>108*108||
                    !GeometryUtility.TestPlanesAABB(frustum,bank.bounds))continue;
                rp.worldBounds=bank.bounds;
                Graphics.RenderMesh(rp,bank.mesh,0,matrix);
            }
        }
        void ReleaseSpray(){
            foreach(var bank in banks)if(bank!=null&&bank.mesh)Object.Destroy(bank.mesh);
            if(sprayMaterial)Object.Destroy(sprayMaterial);
        }
    }
}

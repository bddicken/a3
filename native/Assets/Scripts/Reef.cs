using System;
using System.Collections.Generic;
using UnityEngine;
using Unity.Burst;
using Unity.Jobs;
using Unity.Collections;
using Unity.Mathematics;
using Object=UnityEngine.Object;

namespace Acre
{
    // Intersect the visible geometry with mean water. The two channels
    // distinguish the broad surge on rocks from smaller eddies on timbers.
    // Only retrace a channel when its set of obstacles actually changes.
    public sealed class Reef : IDisposable
    {
        const int Density=4,Width=224*Density;
        const float Tide=.051f;
        readonly byte[] buffer=new byte[2*Width*Width];
        readonly Texture2D mask=new Texture2D(Width,Width,TextureFormat.RG16,false,true){
            name="Waterline of cliffs and wharves",filterMode=FilterMode.Bilinear,wrapMode=TextureWrapMode.Clamp
        };
        public readonly List<(Vector3 point,Vector2 normal,float height)> Ledges=
            new List<(Vector3,Vector2,float)>();
        readonly Dictionary<Mesh,(Vector3[],int[])> shapes=new Dictionary<Mesh,(Vector3[],int[])>();
        // The same obstacle often stays visible through hundreds of
        // discoveries. Keep its small patch and its precise spray anchors
        // only while it is still in the scene.
        sealed class Footprint {
            public RectInt area;
            public byte[] foam;
            public (Vector3 point,Vector2 normal,float height)[] edges;
        }
        sealed class Obstacles {
            public Dictionary<(Mesh,Matrix4x4),Footprint> cache=new Dictionary<(Mesh,Matrix4x4),Footprint>();
            public Dictionary<(Mesh,Matrix4x4),Footprint> active=new Dictionary<(Mesh,Matrix4x4),Footprint>();
            public List<(Mesh mesh,Matrix4x4 pose)> last=new List<(Mesh,Matrix4x4)>();
            public List<(Mesh mesh,Matrix4x4 pose)> next=new List<(Mesh,Matrix4x4)>();
            public bool Changed(){
                bool same=last.Count==next.Count;
                for(int i=0;same&&i<last.Count;i++)
                    same=last[i].mesh==next[i].mesh&&last[i].pose.Equals(next[i].pose);
                if(!same)(last,next)=(next,last);
                next.Clear();
                return !same;
            }
        }
        readonly Obstacles stone=new Obstacles(),timber=new Obstacles();
        bool initialized;
        public void Collect(Mesh mesh,List<Matrix4x4> poses){
            var box=mesh.bounds;
            foreach(var pose in poses){
                var b=SceneryBounds.Place(box,pose);
                if(b.min.y<=Tide&&b.max.y>=Tide)stone.next.Add((mesh,pose));
            }
        }
        public void Pile(Mesh mesh,Matrix4x4 pose)=>timber.next.Add((mesh,pose));
        public bool PublishTimbers()=>Trace(timber,1,1.12f);
        public bool Publish()=>Trace(stone,0,2.5f);
        bool Trace(Obstacles group,int channel,float radius){
            if(!group.Changed()&&initialized)return false;
            initialized=true;
            if(channel==0)Ledges.Clear();
            for(int j=channel;j<buffer.Length;j+=2)buffer[j]=0;
            foreach(var key in group.last){
                if(!group.cache.TryGetValue(key,out var stamp))
                    stamp=Measure(key.mesh,key.pose,radius,channel==0);
                group.active[key]=stamp;
                var rect=stamp.area;
                int source=0;
                for(int j=rect.yMin;j<rect.yMax;j++){
                    int at=2*(j*Width+rect.xMin)+channel;
                    for(int i=0;i<rect.width;i++,at+=2)
                        buffer[at]=Math.Max(buffer[at],stamp.foam[source++]);
                }
                if(channel==0)Ledges.AddRange(stamp.edges);
            }
            // Compositing from scratch also handles removing one of two
            // overlapping objects without erasing its neighbour.
            group.cache.Clear();
            (group.cache,group.active)=(group.active,group.cache);
            mask.SetPixelData(buffer,0);mask.Apply(false,false);
            Shader.SetGlobalTexture("_AcreReef",mask);
            return true;
        }
        public int Traced {get;private set;}
        Vector3[] transformed=Array.Empty<Vector3>();
        readonly List<(Vector3,Vector2,float)> anchors=new List<(Vector3,Vector2,float)>();
        Footprint Measure(Mesh mesh,Matrix4x4 pose,float radius,bool rock){
            Traced++;
            if(!shapes.TryGetValue(mesh,out var shape)){
                shape=(mesh.vertices,mesh.triangles);shapes.Add(mesh,shape);
            }
            var (vertices,indices)=shape;
            var box=SceneryBounds.Place(mesh.bounds,pose);
            var center=box.center;
            var top=box.max.y;
            var lo=box.min;var hi=box.max;
            int Low(float v)=>Mathf.Clamp(Mathf.FloorToInt((v-radius)*Density-.5f),0,Width);
            int High(float v)=>Mathf.Clamp(Mathf.CeilToInt((v+radius)*Density+.5f),0,Width);
            int x=Low(lo.x),z=Low(-hi.z);
            var rect=new RectInt(x,z,High(hi.x)-x,High(-lo.z)-z);
            var stamp=new Footprint{edges=Array.Empty<(Vector3,Vector2,float)>()};
            if(rect.width==0||rect.height==0)return stamp;
            if(transformed.Length<vertices.Length)transformed=new Vector3[vertices.Length];
            for(int i=0;i<vertices.Length;i++)transformed[i]=pose.MultiplyPoint3x4(vertices[i]);
            using var cuts=new NativeList<float4>(128,Allocator.TempJob);
            anchors.Clear();
            for(int i=0;i<indices.Length;i+=3){
                var a=transformed[indices[i]];var b=transformed[indices[i+1]];var c=transformed[indices[i+2]];
                if(!Cut(a,b,c,out var u,out var v))continue;
                cuts.Add(new float4(u.x,-u.z,v.x,-v.z)*Density-.5f-new float4(x,z,x,z));
                if(!rock||(u-v).sqrMagnitude<=.037f)continue;
                // Spray goes back along the normal of this facet,
                // including on the sides of an isolated sea stack.
                var point=(u+v)*.5f;
                var normal=new Vector2(u.z-v.z,v.x-u.x).normalized;
                if(Vector2.Dot(normal,new Vector2(point.x-center.x,point.z-center.z))<0)normal=-normal;
                anchors.Add((point,normal,top));
            }
            if(cuts.Length==0)return stamp;
            using var foam=new NativeArray<byte>(rect.width*rect.height,Allocator.TempJob);
            new Outline{cuts=cuts.AsArray(),r=Density*radius,pixels=foam,width=rect.width}.Run();
            stamp.area=rect;
            stamp.foam=foam.ToArray();
            stamp.edges=anchors.ToArray();
            return stamp;
        }
        public static bool Cut(Vector3 a,Vector3 b,Vector3 c,out Vector3 u,out Vector3 v){
            bool ab=(a.y<Tide)!=(b.y<Tide),ac=(a.y<Tide)!=(c.y<Tide);
            if(!ab&&!ac){u=v=default;return false;}
            Vector3 At(Vector3 x,Vector3 y)=>Vector3.LerpUnclamped(x,y,(Tide-x.y)/(y.y-x.y));
            u=ab?At(a,b):At(b,c);
            v=ac?At(a,c):At(b,c);
            return true;
        }
        // Each pixel stores the closest point on the cut, including the
        // end caps. Compile the tight spatial loop for the first map load.
        [BurstCompile]
        struct Outline : IJob {
            public int width;
            public float r;
            [ReadOnly] public NativeArray<float4> cuts;
            public NativeArray<byte> pixels;
            public void Execute(){
                int2 limit=new int2(width-1,pixels.Length/width-1);
                for(int i=0;i<cuts.Length;i++){
                    float2 a=cuts[i].xy,b=cuts[i].zw,d=b-a;
                    float inv=1/math.max(.000001f,math.lengthsq(d));
                    int2 lo=math.max(0,(int2)(math.min(a,b)-r));
                    int2 hi=math.min(limit,(int2)(math.max(a,b)+r));
                    for(int z=lo.y;z<=hi.y;z++)for(int x=lo.x;x<=hi.x;x++){
                        float2 offset=new float2(x,z)-a;
                        float t=math.saturate(math.dot(offset,d)*inv);
                        float dist=math.lengthsq(offset-t*d);
                        if(dist>=r*r)continue;
                        int k=z*width+x;
                        int level=(int)math.round(255*(1-math.sqrt(dist)/r));
                        pixels[k]=(byte)math.max(pixels[k],level);
                    }
                }
            }
        }
        public void Dispose(){
            if(Application.isPlaying)Object.Destroy(mask);
            else Object.DestroyImmediate(mask);
        }
    }
}

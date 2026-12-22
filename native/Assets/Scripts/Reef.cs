using System;
using System.Collections.Generic;
using UnityEngine;
using Object=UnityEngine.Object;

namespace Acre
{
    // The ledges sit in front of the underlying height map. Intersect their
    // triangles with mean water and record distance to the actual visible foot
    // of the rocks. Draw-time cost is one R8 lookup near the shore.
    public sealed class Reef : IDisposable
    {
        const int Density=4,Width=224*Density;
        const float Radius=2.5f,Tide=.051f;
        readonly byte[] buffer=new byte[Width*Width];
        readonly Texture2D mask=new Texture2D(Width,Width,TextureFormat.R8,false,true){
            name="Foot of the cliffs",filterMode=FilterMode.Bilinear,wrapMode=TextureWrapMode.Clamp
        };
        public readonly List<Vector3> Ledges=new List<Vector3>();
        readonly Dictionary<Mesh,(Vector3[],int[])> shapes=new Dictionary<Mesh,(Vector3[],int[])>();
        List<(Mesh mesh,Matrix4x4 pose)> last=new List<(Mesh,Matrix4x4)>();
        List<(Mesh mesh,Matrix4x4 pose)> next=new List<(Mesh,Matrix4x4)>();
        bool initialized;
        public void Collect(Mesh mesh,List<Matrix4x4> poses){
            var box=mesh.bounds;
            foreach(var pose in poses){
                float center=pose.MultiplyPoint3x4(box.center).y;
                var e=box.extents;
                float span=Mathf.Abs(pose.m10)*e.x+Mathf.Abs(pose.m11)*e.y+Mathf.Abs(pose.m12)*e.z;
                if(Mathf.Abs(center-Tide)<=span)next.Add((mesh,pose));
            }
        }
        bool Same(){
            if(!initialized||last.Count!=next.Count)return false;
            for(int i=0;i<last.Count;i++)
                if(last[i].mesh!=next[i].mesh||!last[i].pose.Equals(next[i].pose))return false;
            return true;
        }
        public bool Publish(){
            if(Same()){next.Clear();return false;}
            initialized=true;
            Array.Clear(buffer,0,buffer.Length);Ledges.Clear();
            foreach(var (mesh,pose) in next){
                if(!shapes.TryGetValue(mesh,out var shape)){
                    shape=(mesh.vertices,mesh.triangles);shapes.Add(mesh,shape);
                }
                var (vertices,indices)=shape;
                for(int i=0;i<indices.Length;i+=3){
                    var a=pose.MultiplyPoint3x4(vertices[indices[i]]);
                    var b=pose.MultiplyPoint3x4(vertices[indices[i+1]]);
                    var c=pose.MultiplyPoint3x4(vertices[indices[i+2]]);
                    if(Cut(a,b,c,out var u,out var v))Draw(u,v);
                }
            }
            (last,next)=(next,last);next.Clear();
            mask.SetPixelData(buffer,0);mask.Apply(false,false);
            Shader.SetGlobalTexture("_AcreReef",mask);
            return true;
        }
        public static bool Cut(Vector3 a,Vector3 b,Vector3 c,out Vector3 u,out Vector3 v){
            bool ab=(a.y<Tide)!=(b.y<Tide),ac=(a.y<Tide)!=(c.y<Tide);
            if(!ab&&!ac){u=v=default;return false;}
            Vector3 At(Vector3 x,Vector3 y)=>Vector3.LerpUnclamped(x,y,(Tide-x.y)/(y.y-x.y));
            u=ab?At(a,b):At(b,c);
            v=ac?At(a,c):At(b,c);
            return true;
        }
        void Draw(Vector3 u,Vector3 v){
            if((u-v).sqrMagnitude>.037f)Ledges.Add((u+v)*.5f);
            const float r=Density*Radius;
            float x0=u.x*Density-.5f,z0=-u.z*Density-.5f;
            float x1=v.x*Density-.5f,z1=-v.z*Density-.5f;
            float dx=x1-x0,dz=z1-z0,inv=1/Mathf.Max(.000001f,dx*dx+dz*dz);
            int left=Math.Max(0,(int)(Mathf.Min(x0,x1)-r)),right=Math.Min(Width-1,(int)(Mathf.Max(x0,x1)+r));
            int bottom=Math.Max(0,(int)(Mathf.Min(z0,z1)-r)),top=Math.Min(Width-1,(int)(Mathf.Max(z0,z1)+r));
            for(int z=bottom;z<=top;z++)for(int x=left;x<=right;x++){
                float a=x-x0,b=z-z0;
                float t=Mathf.Clamp01((a*dx+b*dz)*inv);
                a-=t*dx;b-=t*dz;
                float d=a*a+b*b;
                if(d>=r*r)continue;
                int k=z*Width+x;
                buffer[k]=(byte)Math.Max(buffer[k],Mathf.RoundToInt(255*(1-Mathf.Sqrt(d)/r)));
            }
        }
        public void Dispose(){Object.Destroy(mask);}
    }
}

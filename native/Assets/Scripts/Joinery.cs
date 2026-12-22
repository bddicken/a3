using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Acre
{
    sealed partial class Workshop
    {
        // Split once per design, only when a building is actually assembled
        // or knocked down. Finished houses always draw the original LOD mesh.
        public sealed class Lift {
            public Part part;
            public int course;
            public Vector3 pivot;
            public float progress;
        }
        static readonly float[] Schedule={.018f,.126f,.371f,.524f,.651f,.854f,.986f};

        public static Lift[] Divide(Model model){
            var src=model.parts["main"];
            if(src.lifts!=null)return src.lifts;
            var mesh=src.mesh;
            var tags=src.courses;
            const int capacity=48;
            int[] count=new int[capacity],offset=new int[capacity+1],indices=new int[tags.Length];
            foreach(var t in tags)count[t]++;
            for(int k=0;k<capacity;k++)offset[k+1]=offset[k]+count[k];
            var old=new int[tags.Length];Array.Clear(count,0,count.Length);
            for(int i=0;i<tags.Length;i++){
                int t=tags[i];
                indices[i]=count[t]++;
                old[offset[t]+indices[i]]=i;
            }
            var triangles=new List<int>[capacity,mesh.subMeshCount];
            var buffer=new List<int>();
            for(int j=0;j<mesh.subMeshCount;j++){
                mesh.GetTriangles(buffer,j);
                for(int i=0;i<buffer.Count;i+=3){
                    int a=buffer[i],b=buffer[i+1],c=buffer[i+2],t=tags[a];
                    if(tags[b]!=t||tags[c]!=t)throw new InvalidOperationException("Split triangle in "+mesh.name);
                    var list=triangles[t,j]??=new List<int>();
                    list.Add(indices[a]);list.Add(indices[b]);list.Add(indices[c]);
                }
            }
            var pos=mesh.vertices;var normal=mesh.normals;var tan=mesh.tangents;
            var uv=mesh.uv;var color=mesh.colors32;
            var result=new List<Lift>();
            for(int k=0;k<capacity;k++){
                int n=count[k];
                if(n==0)continue;
                var v=new Vector3[n];var dir=new Vector3[n];var t=new Vector4[n];
                var coord=new Vector2[n];var paint=new Color32[n];
                var box=new Bounds(pos[old[offset[k]]],Vector3.zero);
                for(int i=0;i<n;i++){
                    int j=old[offset[k]+i];
                    v[i]=pos[j];dir[i]=normal[j];t[i]=tan[j];coord[i]=uv[j];paint[i]=color[j];
                    box.Encapsulate(pos[j]);
                }
                var center=box.center;
                for(int i=0;i<n;i++)v[i]-=center;
                var cut=new Mesh{name=mesh.name+" "+k,indexFormat=n>65535?IndexFormat.UInt32:IndexFormat.UInt16};
                cut.vertices=v;cut.normals=dir;cut.tangents=t;cut.uv=coord;cut.colors32=paint;
                var materials=new List<Material>();
                for(int j=0;j<src.materials.Length;j++)if(triangles[k,j]!=null)materials.Add(src.materials[j]);
                cut.subMeshCount=materials.Count;
                for(int j=0,l=0;j<src.materials.Length;j++)if(triangles[k,j]!=null)cut.SetTriangles(triangles[k,j],l++,false);
                cut.bounds=new Bounds(Vector3.zero,box.size);
                cut.UploadMeshData(true);
                int stage=k/8,total=0,order=0;
                for(int j=stage*8;j<stage*8+8;j++)if(count[j]>0){total++;if(j<k)order++;}
                result.Add(new Lift{part=new Part{mesh=cut,materials=materials.ToArray()},pivot=center,course=k,
                    progress=Mathf.Lerp(Schedule[stage],Schedule[stage+1],(order+.58f)/total)});
            }
            src.courses=null;
            return src.lifts=result.ToArray();
        }
    }
}

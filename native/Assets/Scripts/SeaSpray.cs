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
        Mesh sprayMesh;
        Material sprayMaterial;
        MeshRenderer sprayRenderer;
        bool movedBeach;
        void Spray(){
            bool changed=reef.Publish();
            if(!changed&&!movedBeach)return;
            movedBeach=false;
            var positions=new List<Vector3>();
            var uv=new List<Vector2>();var chart=new List<Vector4>();var colors=new List<Color32>();
            var triangles=new List<int>();
            void Seed(float x,float z,int k,float d,bool rock,uint seed){
                var field=coast.Atlas[k];
                if(field.a<81||d<-.157f||d>6.673f)return;
                var random=Unity.Mathematics.Random.CreateFromIndex(seed);
                float Rand()=>random.NextFloat();
                float strength=field.a/255f;
                var outward=new Vector2(field.g/127.5f-1,field.b/127.5f-1);
                var dir=new Vector4(outward.x,outward.y,d,rock?strength:-strength);
                var at=new Vector3(x,0,-z);
                for(int n=0;n<(rock?15:5);n++){
                    float lateral=(Rand()-.5f)*(rock?.237f:.329f);
                    var p=at+new Vector3(-outward.y,0,outward.x)*lateral;
                    if(rock)p+=new Vector3(outward.x,0,outward.y)*.06f;
                    Color32 color=new Color(Rand(),Rand(),Rand(),n==0?0:rock&&n<=3?.438f:1);
                    int start=positions.Count;
                    for(int i=0;i<4;i++){
                        positions.Add(p);colors.Add(color);chart.Add(dir);
                        uv.Add(new Vector2(i==1||i==2?1:-1,i>=2?1:-1));
                    }
                    triangles.Add(start);triangles.Add(start+1);triangles.Add(start+2);
                    triangles.Add(start+2);triangles.Add(start+3);triangles.Add(start);
                }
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
                Seed(SurfField.Tile(i),SurfField.Tile(j),k,d,false,(uint)k+24361);
            }
            var occupied=new HashSet<int>();
            foreach(var p in reef.Ledges){
                float x=p.x/3.5f,z=-p.z/3.5f;
                if(x<=0||x>=64||z<=0||z>=64||map.Height(x,z)>.026f)continue;
                int k=SurfField.Index(x,z);
                if(!occupied.Add(k))continue;
                Seed(x,z,k,coast.Distance[k],true,(uint)k+6871);
            }
            if(!sprayMesh){
                sprayMesh=new Mesh{name="Breaking surf",indexFormat=IndexFormat.UInt32};
                sprayMaterial=new Material(Resources.Load<Shader>("SeaSpray"));
                sprayRenderer=Workshop.Show(Workshop.Node("Salt spray",root,Vector3.zero),
                    new Workshop.Part{mesh=sprayMesh,materials=new[]{sprayMaterial}});
                sprayRenderer.shadowCastingMode=ShadowCastingMode.Off;
                sprayRenderer.motionVectorGenerationMode=MotionVectorGenerationMode.ForceNoMotion;
            }
            sprayMesh.Clear();
            sprayMesh.SetVertices(positions);sprayMesh.SetColors(colors);sprayMesh.SetUVs(0,uv);sprayMesh.SetUVs(1,chart);
            sprayMesh.SetTriangles(triangles,0);
            sprayMesh.bounds=new Bounds(new Vector3(32,.76f,-32),new Vector3(68,4,68));
        }
        void ReleaseSpray(){
            if(sprayMesh)Object.Destroy(sprayMesh);
            if(sprayMaterial)Object.Destroy(sprayMaterial);
        }
    }
}

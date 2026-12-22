using UnityEngine;
using UnityEngine.Rendering;
using Object=UnityEngine.Object;

namespace Acre
{
    sealed partial class Landscape
    {
        // One static seed field per scene. The vertex shader handles drift,
        // wind, visibility and the changing balance of pollen and fireflies.
        Mesh air;
        Material weather;
        MeshRenderer particles;
        void Season(string level){
            var shader=Resources.Load<Shader>("Airborne");
            if(!shader)return;
            int number=level.StartsWith("level",System.StringComparison.Ordinal)?int.Parse(level.Substring(5)):0;
            float snow=number==6?.927f:number==12?.781f:number==9?.662f:number==3?.51f:0;
            float rain=number==13?.973f:number==10?.735f:number==4?.516f:number==2?.425f:0;
            float dust=number==5?.88f:number==8?.54f:0;
            weather=new Material(shader){name="Wind above the valley"};
            weather.SetVector("_Season",new Vector4(snow,rain,dust,number));
            int n=snow+rain>.1f?16384:2796;
            var positions=new Vector3[n*4];var colors=new Color32[n*4];var uv=new Vector2[n*4];
            var indices=new int[6*n];
            var rng=new System.Random(6135);
            float Random()=>(float)rng.NextDouble();
            for(int i=0;i<n;i++){
                var p=map.At(64*Random(),64*Random());
                // Neither pollen nor fireflies go far out over the water.
                bool open=snow+rain<=.1f&&p.y<-.34f;
                Color32 c=new Color(Random(),Random(),snow+rain>.1f?Random():0,Random());
                for(int j=0;j<4;j++){
                    int v=i*4+j;
                    positions[v]=p;colors[v]=c;
                    uv[v]=open?Vector2.zero:new Vector2(j==1||j==2?1:-1,j>=2?1:-1);
                }
                int k=i*6,l=i*4;
                indices[k]=l;indices[k+1]=l+1;indices[k+2]=l+2;
                indices[k+3]=l;indices[k+4]=l+2;indices[k+5]=l+3;
            }
            air=new Mesh{name="Seasonal air",indexFormat=IndexFormat.UInt32,vertices=positions,colors32=colors,uv=uv,triangles=indices};
            air.bounds=new Bounds(new Vector3(32,12,-32),new Vector3(69,32,69));
            air.UploadMeshData(true);
            particles=Workshop.Show(Workshop.Node("Wind",root,Vector3.zero),new Workshop.Part{mesh=air,materials=new[]{weather}});
            particles.shadowCastingMode=ShadowCastingMode.Off;particles.receiveShadows=false;
            particles.motionVectorGenerationMode=MotionVectorGenerationMode.ForceNoMotion;
        }
        void ReleaseSeason(){Object.Destroy(air);Object.Destroy(weather);}
    }
}

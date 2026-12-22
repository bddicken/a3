using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using Object=UnityEngine.Object;

namespace Acre
{
    sealed partial class Landscape
    {
        // RGB encodes rock, dry ground and snow. Alpha is also sampled by
        // the weather shader to keep rain and snow inside the known country.
        static readonly int SurveyMap=Shader.PropertyToID("_AcreSurvey");
        readonly Texture2D survey=new Texture2D(64,64,TextureFormat.RGBA32,false,true){
            name="Climate and exploration",wrapMode=TextureWrapMode.Clamp,filterMode=FilterMode.Bilinear
        };
        readonly Color32[] province=new Color32[4096];
        readonly Mesh hills=new Mesh{name="Beyond the border",indexFormat=IndexFormat.UInt32};
        ExplorationMask exploration;
        Mesh screen;
        Material shroud;
        static float Smooth(float a,float b,float v)=>Mathf.SmoothStep(0,1,Mathf.InverseLerp(a,b,v));

        void StartSurvey(int[] seen){
            for(int i=0;i<province.Length;i++){
                int c=map.climate[i];
                province[i]=new Color32((byte)c,(byte)(c>>8),(byte)(c>>16),255);
            }
            if(seen.Length>0){
                exploration=new ExplorationMask(seen);
                exploration.Advance(0,province);
                shroud=new Material(Resources.Load<Shader>("Shroud")){name="Fog of war"};
                screen=new Mesh{name="Exploration",vertices=new[]{
                    new Vector3(-1,-1,0),new Vector3(-1,3,0),new Vector3(3,-1,0)},
                    triangles=new[]{0,1,2}};
                screen.bounds=new Bounds(new Vector3(32,4,-32),new Vector3(140,48,140));
                var mask=Workshop.Show(Workshop.Node("Fog of war",root,Vector3.zero),
                    new Workshop.Part{mesh=screen,materials=new[]{shroud}});
                mask.shadowCastingMode=ShadowCastingMode.Off;
                mask.motionVectorGenerationMode=MotionVectorGenerationMode.ForceNoMotion;
            }
            else {
                panorama=Workshop.Show(Workshop.Node("Over the water",root,Vector3.zero),kit.Skyline());
                panorama.shadowCastingMode=ShadowCastingMode.Off;
                panorama.motionVectorGenerationMode=MotionVectorGenerationMode.ForceNoMotion;
            }
            UploadSurvey();
            Shader.SetGlobalTexture(SurveyMap,survey);
        }
        void UploadSurvey(){
            survey.SetPixels32(province);survey.Apply(false,false);
        }
        // Cache the non-playable relief once. The tide samples these same
        // heights when the shoreline is rebuilt after terrain changes.
        float[] uplands;
        void RaiseHills(){
            int m=map.border,n=65+2*m;
            uplands=new float[n*n];
            for(int j=0;j<n;j++)for(int i=0;i<n;i++){
                int x=i-m,z=j-m,k=j*n+i;
                int dx=Math.Max(0,Math.Abs(x-32)-32),dz=Math.Max(0,Math.Abs(z-32)-32);
                if(dx+dz==0)continue;
                float d=Mathf.Sqrt(dx*dx+dz*dz);
                float y=map.hills[k];
                float roll=Mathf.PerlinNoise(42+x*.052f,84+z*.052f);
                float ridge=1-Mathf.Abs(2*Mathf.PerlinNoise(71+x*.097f+roll,34+z*.083f)-1);
                float crag=Mathf.PerlinNoise(24+x*.267f,72+z*.235f);
                float rise=.41f+5.8f*Smooth(.29f,.81f,roll)+1.7f*ridge*ridge+.91f*(crag-.5f);
                float coast=Mathf.Max(d-1,d+12*(roll-.5f)+4*(crag-.5f));
                y+=rise*Smooth(.035f,.67f,y)*Smooth(.5f,18,d);
                uplands[k]=Mathf.Lerp(y,-1.875f,Smooth(m-11,m-1,coast));
            }
        }
        float BorderHeight(int x,int z){
            int d=Math.Max(Math.Abs(x-32),Math.Abs(z-32))-32;
            if(d<=0)return map.Height(x,z);
            // Continue the cut away sides of unknown crags into darkness. On
            // open islands allow the shoreline to taper away under the tide.
            if(map.border==0)return Mathf.Lerp(map.Height(x,z),-.85f,Smooth(0,4,d));
            int m=map.border;
            if(d>m)return -1.8f;
            return uplands[(z+m)*(65+2*m)+x+m];
        }
        MeshRenderer panorama;
        void DrawCountry(Camera view,int detail){
            if(exploration!=null&&exploration.Advance(Time.deltaTime,province))UploadSurvey();
            if(!panorama)return;
            DistantForest(detail);
            // The nearest islands are just over 330 metres away. Skip the
            // entire skyline if even their waterline is above the frame.
            var forward=view.transform.forward;
            forward.y=0;
            var waterline=view.transform.position+forward.normalized*330;
            waterline.y=0;
            panorama.enabled=frustum[3].GetDistanceToPoint(waterline)>0;
        }
        void Outskirts(){
            if(map.border>0)RaiseHills();
            int m=Mathf.Max(5,map.border),N=65+2*m;
            var vs=new Vector3[N*N];var cs=new Color32[N*N];var uv=new Vector2[N*N];
            var indices=new List<int>();
            for(int j=0;j<N;j++)for(int i=0;i<N;i++){
                int x=i-m,z=j-m,k=j*N+i;
                if(x>0&&x<64&&z>0&&z<64)continue;
                vs[k]=new Vector3(x,BorderHeight(x,z),-z);
                GroundFinish(vs[k],out uv[k],out cs[k]);
                if(i==N-1||j==N-1||x>=0&&x<64&&z>=0&&z<64)continue;
                indices.Add(k);indices.Add(k+1);indices.Add(k+N);
                indices.Add(k+1);indices.Add(k+1+N);indices.Add(k+N);
            }
            hills.vertices=vs;hills.uv=uv;hills.colors32=cs;hills.SetTriangles(indices,0);
            hills.RecalculateNormals();hills.RecalculateTangents();
            Display(hills,"grass");
            if(map.border==0)return;
            Perimeter(vs,N,m);
        }
        // The heights outside playable tiles are also the water bed. Use
        // their actual triangles for trees on the high ground and clustered
        // buttresses down at the waterline. These have no picking geometry.
        readonly List<Batch> distant=new List<Batch>();
        void Perimeter(Vector3[] points,int n,int margin){
            var rng=new System.Random(901);
            float Next()=>(float)rng.NextDouble();
            var groups=new Dictionary<(int x,int z,int model),List<Matrix4x4>>();
            var matrix=root.localToWorldMatrix;
            void Scatter(int model,Vector3 position,float rotation,Vector3 scale){
                var key=(Mathf.FloorToInt(position.x/21),Mathf.FloorToInt(-position.z/21),model);
                if(!groups.TryGetValue(key,out var cells))groups[key]=cells=new List<Matrix4x4>();
                cells.Add(matrix*Matrix4x4.TRS(position,Quaternion.Euler(0,rotation,0),scale));
            }
            for(int j=0;j<n-1;j++)for(int i=0;i<n-1;i++){
                int x=i-margin,z=j-margin,k=j*n+i;
                if(x>=0&&x<64&&z>=0&&z<64)continue;
                float a=points[k].y,b=points[k+1].y,c=points[k+n].y,d=points[k+n+1].y;
                float head=Mathf.Max(Mathf.Max(a,b),Mathf.Max(c,d));
                if(head<.146f)continue;
                float u=.19f+.62f*Next(),v=.19f+.62f*Next();
                float dx=(a+c-b-d)*.5f,dz=(a+b-c-d)*.5f;
                float gradient=Mathf.Sqrt(dx*dx+dz*dz);
                float y=u+v<1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
                var foot=new Vector3(x+u,y,-z-v);
                if(gradient>.881f){
                    float sea=Mathf.Min(Mathf.Min(a,b),Mathf.Min(c,d));
                    if(gradient<1.171f&&sea>1&&Next()<.54f)continue;
                    float sector=Mathf.PerlinNoise(4.71f+.179f*x,.191f*z+5.648f);
                    float yaw=Mathf.Atan2(dx,-dz)*Mathf.Rad2Deg+(Next()-.5f)*29;
                    var face=new Vector3(dx,0,-dz)/gradient;
                    float height=Mathf.Clamp(gradient*(.873f+sector*.649f),.761f,3.664f);
                    float width=1.079f+.433f*Next();
                    if(y<.32f){
                        foot-=face*Mathf.Min(.48f,(.32f-y)/gradient);
                        foot.y=.174f;
                    }
                    foot+=face*.072f;
                    int kind=(int)(sector*2.984f+Next()*1.186f)%4;
                    Scatter(kind,foot,yaw,new Vector3(width,height,1.265f+Next()*.26f));
                    if(sea<.248f&&gradient>1.171f){
                        // A second, smaller talus shelf breaks the silhouette
                        // where a steep rock stack meets the moving water.
                        var reef=foot+face*(.473f+Next()*.374f);
                        reef.y=Mathf.Max(-.243f,foot.y-gradient*.697f);
                        Scatter((kind+1)%4,reef,yaw+37,new Vector3(width,.713f*height,1.146f));
                    }
                    continue;
                }
                if(y<.327f||y>8.21f||Mathf.Abs(a-y)>.638f)continue;
                if(x>=-1&&x<=64&&z>=-1&&z<=64)continue;
                // Stands turn from broadleaf to conifer along the snowline.
                float grove=Mathf.PerlinNoise(49+foot.x*.12f,76-foot.z*.14f);
                float cover=Smooth(.41f,.73f,grove)*(1-Smooth(6.3f,10,y));
                int cell=Mathf.Clamp(x,0,63)+64*Mathf.Clamp(z,0,63);
                bool snow=(map.climate[cell]>>16)>127;
                float choice=Next(),scale=.57f+.61f*Next();
                if(choice<.018f+.48f*cover){
                    float copse=Mathf.PerlinNoise(31+foot.x*.061f,12-foot.z*.058f);
                    int species=!snow&&y<5.7f&&copse>.51f?6:4;
                    foot.y-=.085f;
                    Scatter(species+(Next()<.44f?1:0),foot,360*Next(),new Vector3(scale,scale*(.83f+.37f*Next()),scale));
                }else if(!snow&&choice<.14f+.51f*cover){
                    Scatter(8,foot,360*Next(),new Vector3(1.36f,1,1.36f)*scale);
                }else if(!snow&&choice<.81f&&y<7.2f){
                    Scatter(9,foot,360*Next(),new Vector3(1.85f,1.55f,1.85f)*scale);
                }
            }
            string[] names={"ledge0","ledge1","ledge3","ledge4","pine0_far","pine1_far","oakA0_far","birch1_far","shrub1_far","pasture_far"};
            foreach(var entry in groups){
                var key=entry.Key;
                var p=kit.Read(names[key.model]).parts["main"];
                var center=matrix.MultiplyPoint3x4(new Vector3(21*key.x+10.5f,4,-21*key.z-10.5f));
                distant.Add(new Batch{center=center,p=p,poses=entry.Value.ToArray(),casts=key.model<8});
            }
        }
        void DistantForest(int detail){
            if(detail==1)return;
            var size=new Vector3(27,23,27)*root.lossyScale.x;
            foreach(var it in distant){
                if(!it.casts&&detail<3)continue;
                if(!GeometryUtility.TestPlanesAABB(frustum,new Bounds(it.center,size)))continue;
                for(int i=0;i<it.p.materials.Length;i++){
                    var param=new RenderParams(it.p.materials[i]){
                        receiveShadows=true,shadowCastingMode=it.casts&&detail>=3?ShadowCastingMode.On:ShadowCastingMode.Off
                    };
                    Graphics.RenderMeshInstanced(param,it.p.mesh,i,it.poses);
                }
            }
        }
        void ReleaseCountry(){
            Object.Destroy(survey);Object.Destroy(hills);Object.Destroy(screen);Object.Destroy(shroud);
        }
    }
}

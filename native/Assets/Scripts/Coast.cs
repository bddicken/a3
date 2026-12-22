using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using Object=UnityEngine.Object;

namespace Acre
{
    sealed partial class Landscape
    {
        readonly Reef reef=new Reef();
        public Reef Waterline=>reef;
        readonly SurfField coast=new SurfField();
        readonly Texture2D atlas=new Texture2D(SurfField.Side,SurfField.Side,TextureFormat.RGBA32,false,true){
            name="Distance, seaward normal and fetch",filterMode=FilterMode.Bilinear,wrapMode=TextureWrapMode.Clamp
        };
        // This covers the land mesh and the skirt around the playable map.
        float Elevation(float x,float z){
            if(x>=0&&x<=64&&z>=0&&z<=64)return map.Height(x,z);
            int i=Mathf.FloorToInt(x),j=Mathf.FloorToInt(z);
            return Mathf.Lerp(
                Mathf.Lerp(BorderHeight(i,j),BorderHeight(i+1,j),x-i),
                Mathf.Lerp(BorderHeight(i,j+1),BorderHeight(i+1,j+1),x-i),z-j);
        }
        const int Outer=32,Width=SurfField.Side+2*Outer;
        const int Count=Width*Width;
        const int Capacity=Count+45000;
        readonly List<Vector3> seaSurface=new List<Vector3>(Capacity);
        readonly List<Vector2> waveBand=new List<Vector2>(Capacity);
        readonly List<Color32> currents=new List<Color32>(Capacity);
        readonly List<int> seaFaces=new List<int>(Count*4);
        readonly List<(int first,int count,Bounds bounds)> reaches=new List<(int,int,Bounds)>();
        readonly Material seaMaterial;
        readonly float[] bottom=new float[Count];
        readonly int[] middle=new int[Count*2];
        readonly Dictionary<(int,int),int> quarters=new Dictionary<(int,int),int>();
        Vector3[] waveNormals;
        Vector4[] waveTangents;

        bool ChangesCoast(float[] heights){
            // Foundations far above the high-water mark do not invalidate
            // an entire island's current field.
            for(int k=0;k<heights.Length;k++)
                if(map.heights[k]!=heights[k]&&Mathf.Min(map.heights[k],heights[k])<.291f)return true;
            return false;
        }
        // Split only the waterline and its approaching crests. Every face
        // sharing an edge reuses its midpoint, including at coarse/fine
        // boundaries, so a steep wave never tears a crack in the surface.
        int Halve(int a,int b,int edge){
            if(middle[edge]>0)return middle[edge];
            float d=(waveBand[a].x+waveBand[b].x)*.5f;
            if(d< -3.39f||d>6.91f)return -1;
            return middle[edge]=Between(a,b);
        }
        int Between(int a,int b){
            int at=seaSurface.Count;
            seaSurface.Add((seaSurface[a]+seaSurface[b])*.5f);
            waveBand.Add((waveBand[a]+waveBand[b])*.5f);
            currents.Add(Color32.Lerp(currents[a],currents[b],.5f));
            return at;
        }
        void Triangle(int a,int b,int c){
            seaFaces.Add(a);seaFaces.Add(b);seaFaces.Add(c);
        }
        // One more subdivision only where the moving sheet actually
        // meets sand. Reuse the midpoint even across draw boundaries.
        int Quarter(int a,int b){
            if(Mathf.Abs(waveBand[a].x+waveBand[b].x)>3.71f)return -1;
            var key=a<b?(a,b):(b,a);
            if(!quarters.TryGetValue(key,out int at))quarters[key]=at=Between(a,b);
            return at;
        }
        void Wash(int a,int b,int c){
            int ab=Quarter(a,b),bc=Quarter(b,c),ca=Quarter(c,a);
            if(ab<0&&bc<0&&ca<0){Triangle(a,b,c);return;}
            if(ab>=0&&bc>=0&&ca>=0){
                Triangle(a,ab,ca);Triangle(b,bc,ab);Triangle(c,ca,bc);Triangle(ab,bc,ca);
                return;
            }
            // Rotate the triangle so AB is always split. The other two
            // edges can face a less detailed patch of sea.
            if(ab<0){
                if(bc>=0)(a,b,c,ab,bc,ca)=(b,c,a,bc,ca,ab);
                else (a,b,c,ab,bc,ca)=(c,a,b,ca,ab,bc);
            }
            if(ca<0)Triangle(a,ab,c);
            else{Triangle(a,ab,ca);Triangle(ca,ab,c);}
            if(bc<0)Triangle(ab,b,c);
            else{Triangle(ab,b,bc);Triangle(ab,bc,c);}
        }
        void Fan(int a,int b,int mid,int hub){
            if(mid<0)Triangle(a,b,hub);
            else{Wash(a,mid,hub);Wash(mid,b,hub);}
        }
        void Patch(int a){
            int b=a+1,c=b+Width,d=a+Width;
            if(bottom[a]>.185f&&bottom[b]>.185f&&bottom[c]>.185f&&bottom[d]>.185f)return;
            int ab=Halve(a,b,2*a),bc=Halve(b,c,2*b+1);
            int cd=Halve(d,c,2*d),da=Halve(a,d,2*a+1);
            if(ab<0&&bc<0&&cd<0&&da<0){Triangle(a,b,d);Triangle(b,c,d);return;}
            int hub=Between(b,d);
            Fan(a,b,ab,hub);Fan(b,c,bc,hub);Fan(c,d,cd,hub);Fan(d,a,da,hub);
        }
        static float Coordinate(int i){
            int n=i-Width/2,k=Math.Abs(n)-SurfField.Side/2;
            return 32+n/(float)SurfField.Samples+(k<=0?0:Math.Sign(n)*.009f*k*k*k);
        }
        void Sea(){
            movedBeach=true;
            coast.Survey(Elevation);Swell.Chart(coast);
            atlas.SetPixels32(coast.Atlas);
            atlas.Apply(false,false);
            Shader.SetGlobalTexture("_AcreCoast",atlas);
            float width=SurfField.Side/(float)SurfField.Samples;
            Shader.SetGlobalVector("_AcreCoastUV",new Vector4(1/(3.5f*width),-1/(3.5f*width),
                (SurfField.Margin+.5f/SurfField.Samples)/width,0));

            // UV records metric distance and bank steepness. Vertex colors
            // duplicate the distance at lower precision for passes where HDRP
            // omits UVs, so the waterline moves identically in the depth pass.
            seaSurface.Clear();waveBand.Clear();currents.Clear();seaFaces.Clear();
            Array.Clear(middle,0,middle.Length);
            for(int j=0,k=0;j<Width;j++)for(int i=0;i<Width;i++,k++){
                float x=Coordinate(i),z=Coordinate(j);
                seaSurface.Add(new Vector3(x,0,-z));
                bool surveyed=i>=Outer&&i<Width-Outer&&j>=Outer&&j<Width-Outer;
                int at=(j-Outer)*SurfField.Side+i-Outer;
                float h=bottom[k]=surveyed?coast.Bed[at]:Elevation(x,z);
                byte openness=surveyed?coast.Atlas[at].a:(byte)255;
                float d=surveyed?coast.Distance[at]:SurfField.SeaLimit;
                waveBand.Add(new Vector2(d,0));
                // Keep the signed height up the beach as well as below
                // the water. The pixel shader can measure the last few
                // centimetres of a moving sheet, even above mean tide.
                int bed=Mathf.Clamp(Mathf.RoundToInt(192*(1+1.27f*h)),0,255);
                currents.Add(new Color32(openness,(byte)bed,
                    surveyed?coast.Atlas[at].r:(byte)255,31));
            }
            for(int j=0;j<Width;j++)for(int i=0;i<Width;i++){
                int k=j*Width+i;
                if(i>0&&i<Width-1&&j>0&&j<Width-1){
                    float dx=bottom[k+1]-bottom[k-1],dz=bottom[k+Width]-bottom[k-Width];
                    waveBand[k]=new Vector2(waveBand[k].x,Smooth(.096f,.39f,dx*dx+dz*dz));
                }
            }
            // Share the original vertices across draw boundaries, including
            // the half-edges of breakers. Only submit the visible reaches.
            // Each interior reach covers twelve tiles on a side.
            const int span=12*SurfField.Samples;
            reaches.Clear();quarters.Clear();
            for(int z=0;z<Width-1;z+=span)for(int x=0;x<Width-1;x+=span){
                int endX=Math.Min(x+span,Width-1),endZ=Math.Min(z+span,Width-1);
                int first=seaFaces.Count;
                for(int j=z;j<endZ;j++)for(int i=x;i<endX;i++)Patch(j*Width+i);
                if(seaFaces.Count==first)continue;
                var near=root.TransformPoint(seaSurface[z*Width+x]);
                var far=root.TransformPoint(seaSurface[endZ*Width+endX]);
                var box=new Bounds(near,Vector3.zero);
                box.Encapsulate(far);
                box.Expand(new Vector3(.44f,3,.44f));
                reaches.Add((first,seaFaces.Count-first,box));
            }
            water.Clear();
            water.SetVertices(seaSurface);water.SetUVs(0,waveBand);water.SetColors(currents);
            if(waveNormals==null||waveNormals.Length<seaSurface.Count){
                int n=Math.Max(Capacity,seaSurface.Count+8192);
                waveNormals=new Vector3[n];waveTangents=new Vector4[n];
                Array.Fill(waveNormals,Vector3.up);Array.Fill(waveTangents,new Vector4(1,0,0,1));
            }
            water.SetNormals(waveNormals,0,seaSurface.Count);
            water.SetTangents(waveTangents,0,seaSurface.Count);
            water.subMeshCount=reaches.Count;
            for(int i=0;i<reaches.Count;i++)
                water.SetTriangles(seaFaces,reaches[i].first,reaches[i].count,i,false);
            water.RecalculateBounds();
            water.bounds=new Bounds(water.bounds.center,water.bounds.size+Vector3.up);
        }
        void DrawSea(){
            var matrix=root.localToWorldMatrix;
            var rp=new RenderParams(seaMaterial){shadowCastingMode=ShadowCastingMode.Off,receiveShadows=true};
            for(int i=0;i<reaches.Count;i++){
                var bounds=reaches[i].bounds;
                if(!GeometryUtility.TestPlanesAABB(frustum,bounds))continue;
                rp.worldBounds=bounds;
                Graphics.RenderMesh(rp,water,i,matrix);
            }
        }
        void ReleaseCoast(){ReleasePrints();ReleaseSpray();reef.Dispose();Object.Destroy(atlas);}
    }
}

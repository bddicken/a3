using UnityEngine;

namespace Acre
{
    sealed partial class Workshop
    {
        // The horizon is centred on the viewer in the vertex shader. Its
        // shape is shared by every island, with climate and light set per map.
        Part skyline;
        public Part Skyline(){
            if(skyline!=null)return skyline;
            const int count=64,first=(count+1)*2,columns=1536,rows=32;
            var corners=new Vector3[first+columns*(rows+1)];
            int[] triangles=new int[6*(count+columns*rows)];
            for(int j=0;j<=count;j++){
                float theta=2*Mathf.PI*j/count;
                var dir=new Vector3(Mathf.Sin(theta),0,Mathf.Cos(theta));
                int k=2*j;
                corners[k]=dir-Vector3.up*.005f;
                corners[k+1]=dir+Vector3.up*.59f;
                if(j==count)break;
                triangles[6*j]=k;triangles[6*j+1]=k+1;triangles[6*j+2]=k+2;
                triangles[6*j+3]=k+1;triangles[6*j+4]=k+3;triangles[6*j+5]=k+2;
            }
            MountainRange(corners,triangles,first,6*count,columns,rows);
            var horizon=new Mesh{name="Western isles",vertices=corners,triangles=triangles};
            horizon.RecalculateNormals();
            horizon.bounds=new Bounds(new Vector3(32,42,-32),new Vector3(480,86,480));
            horizon.UploadMeshData(true);
            var material=new Material(Resources.Load<Shader>("Skyline"));
            return skyline=new Part{mesh=horizon,materials=new[]{material}};
        }
        // Two radial strips below the sky. The outer one has high, broken
        // summits, the inner one dips below the tide between headlands.
        // March from the back to the front so the nearer ridges occlude
        // the farther ones in the same transparent draw.
        static void MountainRange(Vector3[] vertices,int[] triangles,int first,int index,int columns,int rows){
            static float Smooth(float a,float b,float v)=>Mathf.SmoothStep(0,1,Mathf.InverseLerp(a,b,v));
            for(int i=0;i<columns;i++){
                float theta=2*Mathf.PI*i/columns;
                var dir=new Vector3(Mathf.Sin(theta),0,Mathf.Cos(theta));
                for(int j=0;j<=rows;j++){
                    float radius=.973f-.376f*j/rows;
                    float x=dir.x*radius,z=dir.z*radius;
                    float mass=Mathf.PerlinNoise(25+5.9f*x,51+5.9f*z);
                    float ridge=1-Mathf.Abs(2*Mathf.PerlinNoise(57+21*x+mass,83+21*z)-1);
                    float crag=Mathf.PerlinNoise(32+73*x,69+73*z);
                    float summit=Smooth(.2f,.86f,mass);
                    float peak=.013f+.094f*summit*summit+.025f*ridge+.017f*crag;
                    float islands=-.046f+.078f*mass+.014f*ridge+.009f*crag;
                    float high=Smooth(.75f,.88f,radius)*(1-Smooth(.889f,.973f,radius));
                    float low=Smooth(.597f,.671f,radius)*(1-Smooth(.675f,.778f,radius));
                    int k=first+j*columns+i;
                    vertices[k]=dir*radius+Vector3.up*(peak*high+islands*low-.009f);
                    if(j==rows)break;
                    int next=first+j*columns+(i+1)%columns;
                    triangles[index++]=k;triangles[index++]=next;triangles[index++]=k+columns;
                    triangles[index++]=k+columns;triangles[index++]=next;triangles[index++]=next+columns;
                }
            }
        }
    }
}

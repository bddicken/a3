using System;
using UnityEngine;

namespace Acre
{
    // A static survey of the local coast. Distances are positive offshore
    // and in metres. All lookups use map X and Z (south), even though the
    // shader's world Z points north. No part of this field affects routing.
    public sealed class SurfField
    {
        public const int Margin=8,Samples=4,Side=(64+2*Margin)*Samples+1;
        public const float Pitch=3.5f/Samples, SeaLimit=12, SandLimit=4;
        public readonly float[] Bed=new float[Side*Side], Distance=new float[Side*Side];
        public readonly Color32[] Atlas=new Color32[Side*Side];
        readonly int[] queue=new int[Side*Side];
        readonly int[] water=new int[Side*Side],open=new int[Side*Side];
        const int Range=(int)(SeaLimit/Pitch)+1;
        public static float Tile(int i)=>i/(float)Samples-Margin;
        public static int Index(float x,float z){
            int Sample(float u)=>Mathf.Clamp(Mathf.RoundToInt((u+Margin)*Samples),0,Side-1);
            return Sample(z)*Side+Sample(x);
        }
        public float Exposure(float x,float z)=>Atlas[Index(x,z)].a/255f;

        public void Survey(Func<float,float,float> elevation){
            for(int z=0,k=0;z<Side;z++)for(int x=0;x<Side;x++,k++){
                Bed[k]=elevation(Tile(x),Tile(z));
                Distance[k]=SeaLimit*SeaLimit;
            }
            Contours();
            Shelter();
            for(int k=0;k<Bed.Length;k++){
                float distance=Mathf.Sqrt(Distance[k]);
                Distance[k]=Bed[k]<0?distance:-Mathf.Min(distance,SandLimit);
            }
            for(int z=0,k=0;z<Side;z++)for(int x=0;x<Side;x++,k++){
                float d=Distance[k];
                int u=Math.Min(2,Math.Min(x,Side-1-x)),v=Side*Math.Min(2,Math.Min(z,Side-1-z));
                float dx=Distance[k+u]-Distance[k-u],dz=Distance[k-v]-Distance[k+v];
                float scale=.5f/Mathf.Sqrt(dx*dx+dz*dz+.0001f);
                // Count open water at two scales. The small window keeps a
                // strip of beach from leaking ocean waves into a nearby pond.
                float adjacent=Count(open,x,z,4)/Mathf.Max(1f,Count(water,x,z,4));
                float fetch=Count(open,x,z,26)/(53f*53);
                float power=adjacent*Mathf.SmoothStep(0,1,Mathf.InverseLerp(.046f,.606f,fetch));
                // Keep the final rows continuous with the offshore mesh.
                int rim=Math.Min(Math.Min(x,Side-1-x),Math.Min(z,Side-1-z));
                if(rim<8)power=Mathf.Lerp(1,power,rim/8f);
                Atlas[k]=new Color((d+SandLimit)/(SeaLimit+SandLimit),.5f+dx*scale,.5f+dz*scale,power);
            }
        }
        // Follow the sub-cell contour through the two triangles of every
        // crossing quad. Project nearby samples onto the segment directly,
        // so a shallow diagonal beach has no octagonal distance rings.
        void Contours(){
            for(int j=0;j<Side-1;j++)for(int i=0;i<Side-1;i++){
                int k=j*Side+i;
                float a=Bed[k],b=Bed[k+1],c=Bed[k+Side],d=Bed[k+Side+1];
                if((a<0)==(b<0)&&(c<0)==(d<0)&&(a<0)==(d<0))continue;
                Triangle(i,j,a,b,c,1);
                Triangle(i+1,j+1,d,c,b,-1);
            }
        }
        void Triangle(int i,int j,float a,float b,float c,int sign){
            bool ab=(a<0)!=(b<0),ac=(a<0)!=(c<0);
            if(!ab&&!ac)return;
            float xy=ab==ac?0:b/(b-c);
            float x0=i+sign*(ab?a/(a-b):1-xy),y0=j+sign*(ab?0:xy);
            float dx=i+sign*(ac?0:1-xy)-x0,dy=j+sign*(ac?a/(a-c):xy)-y0;
            float inv=1/Mathf.Max(.0000001f,dx*dx+dy*dy);
            int left=Math.Max(0,i-Range),right=Math.Min(Side-1,i+Range);
            int end=Math.Min(Side-1,j+Range);
            for(int y=Math.Max(0,j-Range);y<=end;y++){
                float ry=y-y0;
                int k=y*Side+left;
                for(int x=left;x<=right;x++,k++){
                    float rx=x-x0;
                    float t=Mathf.Clamp01((rx*dx+ry*dy)*inv);
                    float u=rx-t*dx,v=ry-t*dy;
                    float r2=(u*u+v*v)*(Pitch*Pitch);
                    if(r2<Distance[k])Distance[k]=r2;
                }
            }
        }
        // Only a continuous body of water can bring a swell from the sea.
        // A flood fill separates ponds behind thin headlands. Convert the
        // resulting masks to summed-area tables for constant-time fetch.
        void Shelter(){
            Array.Clear(open,0,open.Length);
            int head=0,tail=0;
            void Add(int k){
                if(Bed[k]>=0||open[k]!=0)return;
                open[k]=1;queue[tail++]=k;
            }
            for(int i=0;i<Side;i++){
                Add(i);Add((Side-1)*Side+i);Add(i*Side);Add(i*Side+Side-1);
            }
            while(head<tail){
                int k=queue[head++],x=k%Side;
                if(x>0)Add(k-1);
                if(x<Side-1)Add(k+1);
                if(k>=Side)Add(k-Side);
                if(k<open.Length-Side)Add(k+Side);
            }
            for(int z=0,k=0;z<Side;z++){
                int bodies=0,ocean=0;
                for(int x=0;x<Side;x++,k++){
                    if(Bed[k]<0)bodies++;
                    ocean+=open[k];
                    water[k]=bodies+(z>0?water[k-Side]:0);
                    open[k]=ocean+(z>0?open[k-Side]:0);
                }
            }
        }
        static int Count(int[] table,int x,int z,int radius){
            int left=x-radius-1,right=Math.Min(Side-1,x+radius);
            int bottom=(z-radius-1)*Side,top=Math.Min(Side-1,z+radius)*Side;
            return table[top+right]-(left<0?0:table[top+left])-
                (bottom<0?0:table[bottom+right])+(left<0||bottom<0?0:table[bottom+left]);
        }
    }
}

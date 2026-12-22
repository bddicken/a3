using Unity.Mathematics;
using UnityEngine;

namespace Acre
{
    // The height of the sea as it is drawn. This repeats the two long bands
    // and the breakers that lift the surface in surfaces.mjs, on the same
    // clock, so that a hull rides the wave the lens sees. Places and heights
    // are in map tiles.
    static class Swell
    {
        const int Size=512;
        const float Unit=3.5f;
        static byte[] crest;
        static SurfField coast;
        public static void Chart(SurfField survey)=>coast=survey;
        // How open the sea is, how deep it is, and how many metres it is to
        // the shore: what the water mesh carries in its tint.
        static Vector3 Lie(float x,float z){
            if(coast==null)return new Vector3(1,1,SurfField.SeaLimit);
            const int side=SurfField.Side;
            float u=Mathf.Clamp((x+SurfField.Margin)*SurfField.Samples,0,side-1.001f);
            float v=Mathf.Clamp((z+SurfField.Margin)*SurfField.Samples,0,side-1.001f);
            int i=(int)u,j=(int)v,k=j*side+i;
            Vector3 At(int n)=>new Vector3(coast.Atlas[n].a/255f,Mathf.Clamp01(-1.27f*coast.Bed[n]),coast.Distance[n]);
            return Vector3.Lerp(Vector3.Lerp(At(k),At(k+1),u-i),Vector3.Lerp(At(k+side),At(k+side+1),u-i),v-j);
        }
        static float Wave(float u,float v){
            u=(u-Mathf.Floor(u))*Size-.5f;v=(v-Mathf.Floor(v))*Size-.5f;
            int i=Mathf.FloorToInt(u),j=Mathf.FloorToInt(v);
            float a=u-i,b=v-j;
            const int wrap=Size-1;
            int p=i&wrap,q=(i+1)&wrap,r=(j&wrap)*Size,s=((j+1)&wrap)*Size;
            return Mathf.Lerp(Mathf.Lerp(crest[r+p],crest[r+q],a),Mathf.Lerp(crest[s+p],crest[s+q],a),b)/255f-.5f;
        }
        static void Load(){
            var source=Resources.Load<TextAsset>("Baked/Billows");
            var bytes=source.bytes;
            crest=new byte[Size*Size];
            for(int i=0;i<crest.Length;i++)crest[i]=bytes[i*4+3];
            Resources.UnloadAsset(source);
        }
        public static float Open(float x,float z)=>Lie(x,z).x;
        public static float At(float x,float z,float t){
            if(crest==null)Load();
            float px=x*Unit,pz=-z*Unit;
            float swell=Wave((px*.476f+pz*.879f-1.729f*t)/127.687f,(-px*.879f+pz*.476f-.027f*t)/127.687f);
            float lap=Wave((-px*.356f+pz*.934f-.887f*t)/47.413f+.253f,(-px*.934f-pz*.356f-.041f*t)/47.413f+.065f);
            var lie=Lie(x,z);
            float y=(.506f*swell+.186f*lap)*Mathf.Lerp(.173f,1,lie.x)*Mathf.Lerp(.39f,1,1.0008f*lie.y);
            if(lie.z<11.66f)y+=Breaker.AcreBreak(new float2(px,pz),t,lie.z,lie.x).rise*(1-math.smoothstep(6.21f,11.66f,lie.z));
            return y/Unit;
        }
    }
}

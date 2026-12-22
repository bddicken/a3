using System.Collections.Generic;
using UnityEngine;
using Object=UnityEngine.Object;

namespace Acre
{
    sealed partial class Actors
    {
        // A single 6-texel-per-tile field serves the whole valley. Red is
        // pressure, green/blue are the lean of the stems, alpha is ash.
        // Revisit only the live marks, at most once per rendered frame.
        const int Density=6, Field=64*Density;
        readonly Texture2D tracks=new Texture2D(Field,Field,TextureFormat.RGBA32,false,true){
            name="Trails and scorch",wrapMode=TextureWrapMode.Clamp,filterMode=FilterMode.Bilinear
        };
        readonly Color32[] prints=new Color32[Field*Field];
        readonly List<int> disturbed=new List<int>();
        static readonly int Tracks=Shader.PropertyToID("_AcreTracks");
        float fieldTime=-1;
        int scars=-1;
        bool updateTracks;
        void BurntEarth(Land land){
            if(land?.scorch==null||scars==land.scorch.Length)return;
            if(scars>land.scorch.Length)for(int i=0;i<prints.Length;i++)prints[i].a=0;
            scars=land.scorch.Length;
            foreach(var r in land.scorch)Stamp(r.x,r.z,r.scale,true);
            updateTracks=true;
        }
        void Stamp(float x,float z,float radius,bool ash=false,float force=1){
            x=x*Density-.5f;z=z*Density-.5f;radius*=Density;
            int loX=Mathf.Max(0,(int)(x-radius)),hiX=Mathf.Min(Field-1,(int)(x+radius));
            int loZ=Mathf.Max(0,(int)(z-radius)),hiZ=Mathf.Min(Field-1,(int)(z+radius));
            for(int j=loZ;j<=hiZ;j++){
                float dz=(z-j)/radius;
                for(int i=loX;i<=hiX;i++){
                    float dx=(i-x)/radius;
                    float w=1-dx*dx-dz*dz;
                    if(w<=0)continue;
                    int n=j*Field+i;
                    ref var cell=ref prints[n];
                    if(ash){
                        cell.a=(byte)Mathf.Max(cell.a,Mathf.Min(255,w*417f));
                        continue;
                    }
                    int strength=Mathf.Min(255,(int)(w*326f*force));
                    if(strength<=cell.r)continue;
                    if(cell.r==0)disturbed.Add(n);
                    cell.r=(byte)strength;
                    cell.g=(byte)(127.5f+dx*126f);
                    cell.b=(byte)(127.5f+dz*126f);
                }
            }
        }
        void Tread(Person a){
            if(a.drake!=null)return;
            var p=a.to;
            float radius=Mathf.Clamp(Size*.274f,.312f,.741f);
            if(a.arm||Horseman(a)||a.clip?.name=="die"){
                var d=a.t.forward*(Size*(a.arm?.304f:.187f));
                Stamp(p.x+d.x,-p.z-d.z,radius*1.212f);
                Stamp(p.x-d.x,-p.z+d.z,radius*1.212f);
            }
            Stamp(p.x,-p.z,radius);
        }
        void Meadow(){
            float dt=sceneryTime-fieldTime;
            if(dt<.028f&&!updateTracks)return;
            fieldTime=sceneryTime;
            int fade=Mathf.Clamp(Mathf.RoundToInt(171*dt),0,255);
            for(int i=disturbed.Count-1;i>=0;i--){
                ref var cell=ref prints[disturbed[i]];
                if(cell.r>fade){cell.r-=(byte)fade;continue;}
                cell.r=0;
                int last=disturbed.Count-1;
                disturbed[i]=disturbed[last];disturbed.RemoveAt(last);
            }
            foreach(var a in people.Values)Tread(a);
            if(sample!=null)Tread(sample);
            tracks.SetPixels32(prints);tracks.Apply(false,false);
            Shader.SetGlobalTexture(Tracks,tracks);
            updateTracks=false;
        }
    }
}

using System;
using System.Collections.Generic;
using UnityEngine;

namespace Acre
{
    sealed partial class Landscape
    {
        // Keep a stable high-water line of shells and wrack. These are
        // decorative instances only, never rocks to mine or trees to fell.
        void Beach(Land land,Entity[] buildings){
            tidalPools.Clear();
            var beds=new Dictionary<string,List<Matrix4x4>>();
            obstructions.Clear();
            var transform=root.localToWorldMatrix;
            void Add(string name,Vector3 p,float yaw,float size,bool tilt=true){
                if(!beds.TryGetValue(name,out var at))beds[name]=at=new List<Matrix4x4>();
                var up=tilt?Tilt(p.x,-p.z):Quaternion.identity;
                var pose=Matrix4x4.TRS(p,up*Quaternion.Euler(0,yaw,0),Vector3.one*size);
                at.Add(transform*pose);
                if(name.StartsWith("skerry",StringComparison.Ordinal)||name.StartsWith("shelf",StringComparison.Ordinal)||
                    name.StartsWith("wrack",StringComparison.Ordinal)||name.StartsWith("rush",StringComparison.Ordinal))
                    BlockRun(kit.Read(name).parts["main"].mesh.bounds,pose);
            }
            var used=new bool[4096];
            foreach(var e in buildings)for(int j=0;j<e.h;j++)for(int i=0;i<e.w;i++)
                used[(int)(e.z-e.h*.5f+j)*64+(int)(e.x-e.w*.5f+i)]=true;
            foreach(var f in land.fields)used[(int)f.z*64+(int)f.x]=true;
            foreach(var p in map.props)used[(int)p.z*64+(int)p.x]=true;
            Waterfront(buildings,used);
            for(int j=0;j<4096;j++){
                if(!land.Known(j)||land.road[j]!=0||used[j]||map.seams[j]!=0)continue;
                int x=j%64,z=j/64;
                float altitude=map.Height(x+.5f,z+.5f);
                if(altitude<-.25f)tidalPools.Add(new Vector3(x+.5f,0,-z-.5f));
                if(altitude<-.623f||altitude>.651f)continue;
                // Seed once per cell. Discovering another inlet should
                // leave every stone on previously visited beaches in place.
                var random=Unity.Mathematics.Random.CreateFromIndex(812u+(uint)j);
                float Next()=>random.NextFloat();
                float density=Mathf.PerlinNoise(19+x*.26f,22+z*.24f);
                float grove=Mathf.PerlinNoise(x*.416f,z*.39f);
                bool stack=false,shell=false,wood=false;
                for(int i=0;i<13;i++){
                    var offset=random.NextFloat2();
                    var p=map.At(x+offset.x,z+offset.y);
                    if(p.y<-.168f||p.y>.31f)continue;
                    int k=SurfField.Index(p.x,-p.z);
                    var tint=coast.Atlas[k];
                    float sea=tint.a/255f,d=coast.Distance[k];
                    if(d< -3.87f||d>3.376f)continue;
                    float along=Mathf.Atan2(tint.g-127.5f,tint.b-127.5f)*Mathf.Rad2Deg;
                    float slope=Mathf.Abs(map.Height(p.x+.27f,-p.z)-map.Height(p.x-.27f,-p.z))
                               +Mathf.Abs(map.Height(p.x,-p.z+.27f)-map.Height(p.x,-p.z-.27f));
                    if(slope>.299f){
                        // The steep islands have almost no level sand.
                        // Lay the long axis of each ledge along the shore,
                        // keeping the bare gaps usable as landing beaches.
                        if(slope>.833f||sea<.328f)continue;
                        if(!stack&&p.y<.104f&&p.y>-.105f&&Next()<.41f*Smooth(.334f,.698f,density)){
                            stack=true;
                            Add("shelf"+random.NextInt(4),p,along+61*Next()-30,.648f+.736f*Next(),false);
                        }else if(p.y>.182f&&grove>.447f&&Next()<.462f){
                            Add("marram"+random.NextInt(3),p,360*Next(),.67f+.613f*Next(),false);
                        }else if(p.y>-.043f&&p.y<.28f&&Next()<.52f){
                            Add("pebbles"+random.NextInt(3),p,along+76*Next(),.643f+.635f*Next());
                        }
                        continue;
                    }
                    if(p.y<.044f&&grove>.444f&&p.y>-.089f&&Next()<.721f-.694f*Smooth(.09f,.741f,sea)){
                        Add("rush"+random.NextInt(3),p,360*Next(),.56f+.674f*Next(),false);
                    }else if(!stack&&sea>.391f&&density>.46f&&p.y<.085f&&p.y>-.123f&&Next()<.042f+.132f*density){
                        stack=true;
                        Add("skerry"+random.NextInt(4),p,along+54*Next()-27,.659f+1.054f*Next(),false);
                    }else if(p.y>.113f&&p.y<.291f&&d<-.937f&&Next()<.184f+.441f*grove){
                        Add("marram"+random.NextInt(3),p,360*Next(),.578f+.92f*Next());
                    }else if(p.y>.031f&&sea>.35f&&slope<.154f&&p.y<.218f&&!wood&&Next()<.027f){
                        wood=true;
                        Add("wrack"+random.NextInt(3),p,along+39*Next()-19,.579f+.76f*Next());
                    }else if(!shell&&sea>.381f&&p.y>.008f&&p.y<.167f&&slope<.148f&&Next()<.408f){
                        shell=true;
                        Add("strand"+random.NextInt(4),p,360*Next(),.683f+.581f*Next());
                    }else if(p.y>-.054f&&p.y<.181f&&Next()<density*.711f){
                        Add("pebbles"+random.NextInt(3),p,along+126*Next(),.561f+Next()*.883f);
                    }
                }
            }
            FindBeaches(land,used);
            foreach(var (name,poses) in beds){
                bool ledge=name.StartsWith("skerry",StringComparison.Ordinal)||name.StartsWith("shelf",StringComparison.Ordinal);
                if(ledge)reef.Collect(kit.Read(name).parts["main"].mesh,poses);
                AddBatches(name,poses,ledge||name.StartsWith("wrack",StringComparison.Ordinal)||
                    name.StartsWith("pebbles",StringComparison.Ordinal)||name.StartsWith("strand",StringComparison.Ordinal));
            }
        }
    }
}

using UnityEngine;
using UnityEngine.Rendering.HighDefinition;
using System.Collections.Generic;

namespace Acre
{
    // Warm pools belong to actual fixtures. Only the light varies, so covers
    // and chimneys can stay on shared instanced materials.
    sealed class Hearths
    {
        struct Flame {
            public Light source;
            public float seed,power;
            public bool hot;
        }
        readonly List<Flame> lamps=new List<Flame>(72);
        readonly Workshop kit;
        public Hearths(Workshop kit){this.kit=kit;}
        public void LightAt(Transform owner,Vector3 position,float power,float reach,float seed,bool hot=false){
            var t=Workshop.Node(hot?"Coal fire":"Candlelight",owner,position);
            var l=t.gameObject.AddComponent<Light>();
            l.type=LightType.Point;l.shadows=LightShadows.None;l.range=reach;
            l.color=hot?new Color(1,.39f,.088f):new Color(1,.614f,.232f);
            var extra=t.gameObject.AddComponent<HDAdditionalLightData>();
            extra.shapeRadius=hot?.39f:.24f;
            extra.volumetricDimmer=.45f;
            l.enabled=false;
            lamps.Add(new Flame{source=l,seed=seed,power=power,hot=hot});
        }
        public void House(Transform parent,Entity e){
            float front=-e.h*.443f;
            float seed=e.x+e.z*2.69f;
            void Brazier(float x,float y,float z,float size){
                var fire=kit.Decor("brazier",parent,new Vector3(x,y,z),size);
                LightAt(fire,new Vector3(0,.864f,0),2850*size,7.8f*size+.35f,seed+x,true);
            }
            switch(e.kind){
                case "keep":
                    foreach(float k in new[]{-1f,1f}){
                        Brazier(k*.835f,.037f,-1.371f,1.05f);
                        LightAt(parent,new Vector3(k*.775f,3.67f,-1.572f),4970,9.15f,seed+k);
                    }
                    break;
                case "walltower":
                    Brazier(0,2.893f,-.734f,.483f);
                    break;
                case "bastion":
                    foreach(float k in new[]{-1f,1f})Brazier(.64f*k,3.485f,-.721f,.684f);
                    break;
                case "gate":
                    foreach(float k in new[]{-1f,1f})Brazier(.531f*k,0,-.561f,.72f);
                    break;
                case "barracks":
                    Brazier(.558f,.009f,-.873f,.956f);
                    break;
                case "watchtower":
                    LightAt(parent,new Vector3(.154f,2.733f,-.36f),3940,8.145f,seed,true);
                    break;
                case "palace":
                    LightAt(parent,new Vector3(-.684f,1.19f,-.927f),2580,7.218f,seed);
                    LightAt(parent,new Vector3(.507f,1.994f,-1.493f),2740,6.124f,seed+.04f);
                    break;
                case "storehouse":case "inn":case "market":case "bakery":case "townhall":case "school":{
                    int side=e.kind=="bakery"||e.kind=="school"?1:-1;
                    var lamp=kit.Decor("lamppost",parent,new Vector3(side*e.w*.422f,0,-e.h*.456f),.85f);
                    LightAt(lamp,new Vector3(0,.981f,0),2774,7.75f,seed+.74f);
                    if(e.kind!="market"){
                        float y=e.kind=="school"?.87f:e.kind=="bakery"?.619f:1.251f;
                        LightAt(parent,new Vector3(0,y,front+.045f),1813,6.5f,seed-1.62f);
                    }else LightAt(parent,new Vector3(.661f,.825f,-.316f),2865,7.7f,seed+.18f);
                    break;
                }
                case "weaponsmith":case "armorsmith":case "smelter":
                    LightAt(parent,new Vector3(-.472f,.677f,-.255f),3122,7.236f,seed,true);
                    break;
                case "chapel":
                    LightAt(parent,new Vector3(.337f,1,-.849f),1540,6.19f,seed);
                    break;
            }
            if(e.w>1&&e.kind!="bastion"&&e.kind!="keep")
                LightAt(parent,new Vector3(.062f,.372f,front-.092f),748,4.69f,seed);
        }
        public void Draw(float time){
            for(int i=lamps.Count-1;i>=0;i--){
                var f=lamps[i];
                if(!f.source){lamps.RemoveAt(i);continue;}
                float fraction=f.hot?Mathf.Lerp(.162f,1,Atmosphere.Night):Atmosphere.Night;
                bool enabled=Atmosphere.Lanterns&&fraction>.025f;
                if(f.source.enabled!=enabled)f.source.enabled=enabled;
                if(!enabled)continue;
                float t=time+f.seed;
                float noise=Mathf.Sin(10.8f*t+1.1f*Mathf.Sin(t*4.62f))+.6f*Mathf.Sin(t*19.27f);
                f.source.intensity=f.power*fraction*(.946f+(f.hot?.132f:.063f)*noise);
            }
        }
    }
}

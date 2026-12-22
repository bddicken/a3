using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering.HighDefinition;
using Object=UnityEngine.Object;

namespace Acre
{
    sealed partial class Landscape
    {
        struct Lamp {
            public Transform upright;
            public Light wick;
        }
        readonly Dictionary<int,Lamp> street=new Dictionary<int,Lamp>();
        readonly HashSet<int> newPosts=new HashSet<int>();
        void Roadside(Land land,bool[] used){
            var sunbursts=new List<Matrix4x4>();
            var tilled=new List<Matrix4x4>();
            var arrows=new List<Matrix4x4>();
            newPosts.Clear();
            foreach(var f in land.fields){
                if(!land.Known((int)f.x+(int)f.z*64))continue;
                tilled.Add(root.localToWorldMatrix*Matrix4x4.TRS(map.At(f.x,f.z,.003f),Tilt(f.x,f.z),Vector3.one));
            }
            for(int i=65;i<4031;i++){
                int x=i%64,z=i/64;
                if(x==0||x==63||land.road[i]!=2||!land.Known(i)||used[i])continue;
                bool Paved(int j)=>land.Known(j)&&land.road[j]==2;
                int ns=(Paved(i-64)?1:0)+(Paved(i+64)?1:0);
                int ew=(Paved(i-1)?1:0)+(Paved(i+1)?1:0);
                int n=ns+ew;
                var ground=map.At(x+.5f,z+.5f,.003f);
                if(n==4){
                    sunbursts.Add(root.localToWorldMatrix*Matrix4x4.TRS(ground,Tilt(x+.5f,z+.5f),Vector3.one));
                }
                if(n<3&&(n!=2||(ns>0&&ew>0)||(x+z*3)%7!=0))continue;
                // Stand on the verge, facing along the road. Leave entrances,
                // harvest stations and other construction squares free.
                int first=(x+17*z)%4;
                for(int j=0;j<4;j++){
                    int r=(first+j)%4;
                    int dx=r%2==0?1:-1,dz=r<2?1:-1;
                    int side=i+dx+64*dz;
                    if(!land.Known(side)||used[side]||land.road[side]!=0||map.ground[side]>=2||map.seams[side]!=0)continue;
                    float px=x+.5f+dx*.582f,pz=z+.5f+dz*.575f;
                    float yaw=Mathf.Atan2(-dx,dz)*Mathf.Rad2Deg;
                    var pos=map.At(px,pz);
                    if(Math.Abs(pos.y-ground.y)>.26f)continue;
                    if(n>=3&&((x^z)&2)==0){
                        arrows.Add(root.localToWorldMatrix*Matrix4x4.TRS(pos,Quaternion.Euler(0,yaw-72,0),Vector3.one));
                    }else{
                        if(newPosts.Count>=48)break;
                        int id=side*4+r;
                        newPosts.Add(id);
                        if(street.ContainsKey(id))break;
                        var post=kit.Decor("streetlamp",root,pos,.956f);
                        post.localRotation=Quaternion.Euler(0,yaw,0);
                        var lamp=Workshop.Node("Wick",post,new Vector3(0,.71f,-.292f)).gameObject.AddComponent<Light>();
                        lamp.type=LightType.Point;lamp.range=7.33f;lamp.color=new Color(1,.586f,.21f);
                        lamp.shadows=LightShadows.None;lamp.enabled=false;
                        var data=lamp.gameObject.AddComponent<HDAdditionalLightData>();
                        data.shapeRadius=.19f;data.volumetricDimmer=.34f;
                        street.Add(id,new Lamp{upright=post,wick=lamp});
                    }
                    break;
                }
            }
            gone.Clear();
            foreach(var p in street)if(!newPosts.Contains(p.Key)){Object.Destroy(p.Value.upright.gameObject);gone.Add(p.Key);}
            foreach(int i in gone)street.Remove(i);
            AddBatches("crossroads",sunbursts);
            AddBatches("milepost",arrows);
            AddBatches("furrows",tilled);
        }
        Quaternion Tilt(float x,float z){
            var normal=new Vector3(map.Height(x-.395f,z)-map.Height(x+.395f,z),.79f,map.Height(x,z+.395f)-map.Height(x,z-.395f));
            return Quaternion.FromToRotation(Vector3.up,normal.normalized);
        }
        void LampLight(){
            bool lit=Atmosphere.Night>.061f&&Atmosphere.Lanterns;
            foreach(var item in street){
                var light=item.Value.wick;
                if(light.enabled!=lit)light.enabled=lit;
                if(lit)light.intensity=Atmosphere.Night*(2229+159*Mathf.Sin(Time.time*6.8f+item.Key));
            }
        }
        void Outcrops(Land land,bool[] used){
            var deposits=new List<Matrix4x4>[9];
            var stone=new System.Random(6437);
            float Next()=>(float)stone.NextDouble();
            var transform=root.localToWorldMatrix;
            for(int i=0;i<4096;i++){
                int seam=map.seams[i];
                if(seam==0)continue;
                // Draw the same cut of stone after discovery or demolition.
                int variant=stone.Next(3);
                float u=Next(),v=Next(),spin=Next(),size=Next(),height=Next();
                if(!land.Known(i)||used[i]||land.road[i]!=0)continue;
                float x=i%64+.318f+.367f*u,z=i/64+.306f+.388f*v;
                float rise=Mathf.PerlinNoise(x*.377f+43,z*.437f);
                float strike=242*Mathf.PerlinNoise(x*.161f,z*.191f+39);
                float turn=strike+49*(spin-.5f)+(i%2)*180;
                var at=map.At(x,z,.026f);
                var shape=new Vector3(.726f+.669f*size,.532f+.686f*rise+.442f*height,.791f+.509f*v);
                int index=3*(seam-1)+variant;
                var group=deposits[index]??=new List<Matrix4x4>();
                group.Add(transform*Matrix4x4.TRS(at,Tilt(x,z)*Quaternion.Euler(0,turn,0),shape));
            }
            for(int i=0;i<deposits.Length;i++)if(deposits[i]!=null)
                AddBatches("seam"+(1+i/3)+(i%3==0?"":"_"+i%3),deposits[i],true);
        }
        void CliffFaces(Land land,bool[] used){
            var ledges=new List<Matrix4x4>[6];
            for(int i=0;i<ledges.Length;i++)ledges[i]=new List<Matrix4x4>();
            var rng=new System.Random(621);
            float Next()=>(float)rng.NextDouble();
            for(int i=0;i<4096;i++){
                int x=i%64,z=i/64;
                float u=Next(),v=Next(),turn=Next(),size=Next();
                if(!land.Known(i)||used[i]||land.road[i]!=0||map.seams[i]!=0)continue;
                float a=map.heights[z*65+x],b=map.heights[z*65+x+1],c=map.heights[(z+1)*65+x],d=map.heights[(z+1)*65+x+1];
                float dx=(a+c-b-d)*.5f,dz=(a+b-c-d)*.5f;
                float gradient=Mathf.Sqrt(dx*dx+dz*dz);
                bool crag=map.ground[i]==3;
                if(gradient<(crag?.223f:1.068f))continue;
                var pos=map.At(x+.329f+.339f*u,z+.335f+.331f*v);
                // Very steep tiles on a sea stack often have their centre
                // underwater. Follow the contour to the exposed rock face
                // instead of cutting the stone off on the tile boundary.
                bool bluff=gradient>1.395f&&Mathf.Max(Mathf.Max(a,b),Mathf.Max(c,d))>.812f;
                var downhill=new Vector3(dx,0,-dz)/gradient;
                if(bluff&&pos.y<.443f){
                    pos-=downhill*Mathf.Min(.391f,(.443f-pos.y)/gradient);
                    pos.y=map.Height(pos.x,-pos.z);
                }
                if(pos.y<(bluff?-.134f:.5f))continue;
                float yaw=Mathf.Atan2(dx,-dz)*Mathf.Rad2Deg+37*(turn-.5f);
                float band=Mathf.PerlinNoise(x*.386f+7,z*.427f);
                if(!bluff&&band<.284f&&u<.74f)continue;
                float scale=.644f+.682f*size+.26f*band;
                float h=crag?Mathf.Clamp(gradient*(.346f+.895f*band)*(.741f+v*.536f),.335f,2.19f):.28f;
                if(bluff){
                    scale=1.041f+.471f*size+.131f*band;
                    h=Mathf.Clamp(gradient*(.777f+.433f*band),1.244f,3.591f);
                    // Offset the water-worn foot of the cliff. The upper
                    // layer follows the slope, leaving dark fissures between.
                    var foot=pos+downhill*(.257f+.079f*v);
                    foot.y=map.Height(foot.x,-foot.z);
                    if(pos.y>.896f||foot.y>-.35f){
                        var baseSize=new Vector3(.795f+v*.437f,h*.693f,.843f+.298f*turn);
                        ledges[(i*31+3)%6].Add(root.localToWorldMatrix*Matrix4x4.TRS(foot,Quaternion.Euler(0,yaw+19,0),baseSize));
                    }
                    pos.y+=h*.065f;
                }else pos.y-=crag?.054f:.134f;
                ledges[(i*37+(int)(turn*8))%6].Add(root.localToWorldMatrix*
                    Matrix4x4.TRS(pos,Quaternion.Euler(0,yaw,0),new Vector3((.73f+.61f*turn)*scale,h,.926f*scale)));
            }
            for(int i=0;i<ledges.Length;i++){
                if(ledges[i].Count==0)continue;
                reef.Collect(kit.Read("ledge"+i).parts["main"].mesh,ledges[i]);
                AddBatches("ledge"+i,ledges[i],true);
            }
        }
    }
}

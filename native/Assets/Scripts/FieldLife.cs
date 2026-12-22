using UnityEngine;
using System;
using System.Collections.Generic;
using Object=UnityEngine.Object;

namespace Acre
{
    sealed partial class Landscape
    {
        sealed class Creature{
            public Transform root,body,head;
            public Transform[] feet=new Transform[2],ears=new Transform[2];
            public Vector2 from,to;
            public float seed;
            public bool hen;
        }
        readonly Dictionary<int,Creature> life=new Dictionary<int,Creature>();
        void Wildlife(Land land,Entity[] buildings,bool[] used){
            // Pick a short stretch of clear ground. These never have entity
            // ids, colliders, UI markers, or any effect on paths and combat.
            bool Clear(int x,int z){
                if(x<1||x>=63||z<1||z>=63)return false;
                int i=x+64*z;
                return land.Known(i)&&!used[i]&&land.road[i]==0&&map.ground[i]<2&&map.seams[i]==0;
            }
            var planned=new HashSet<int>();
            void Place(int id,int x,int z,int dx,int dz,bool hen){
                planned.Add(id);
                var a=new Vector2(x+.5f,z+.5f);
                var b=new Vector2(a.x+dx,a.y+dz);
                if(life.TryGetValue(id,out var active)&&active.from==a&&active.to==b)return;
                if(active!=null)Object.Destroy(active.root.gameObject);
                string name=hen?(id%2==1?"hen":"russet"):(map.climate[x+64*z]>>16)>80?"snowshoe":"hare";
                var critter=life[id]=new Creature{root=Workshop.Node(name,root,Vector3.zero),from=a,to=b,seed=(id%113)*.693f,hen=hen};
                var model=kit.Read(name);
                Transform Piece(string key,Transform parent,Vector3 at){
                    var t=Workshop.Node(key,parent,at);Workshop.Show(t,model.parts[key]);return t;
                }
                critter.body=Piece("main",critter.root,Vector3.up*.091f);
                critter.head=Piece("head",critter.body,hen?new Vector3(0,.118f,-.079f):new Vector3(0,.061f,-.086f));
                for(int i=0;i<2;i++){
                    int k=2*i-1;
                    critter.ears[i]=Piece("ear",hen?critter.body:critter.head,hen?
                        new Vector3(.072f*k,.022f,.013f):new Vector3(.033f*k,.048f,.021f));
                    critter.feet[i]=Piece("foot",critter.root,new Vector3(k*(hen?.029f:.061f),hen?.068f:.053f,hen?0:.044f));
                }
                critter.root.localScale=Vector3.one*(hen?.852f:1.015f);
            }
            foreach(var h in buildings){
                if(h.kind!="farm"&&h.kind!="pigfarm"||h.progress<1)continue;
                int x=(int)h.x,z=(int)h.z+1;
                for(int k=0;k<2;k++){
                    int offset=k==0?-1:1;
                    if(Clear(x+offset,z)&&Clear(x,z))Place(10000+2*h.id+k,x+offset,z,-offset,0,true);
                    else if(Clear(x+2*offset,z)&&Clear(x+2*offset,z-1))Place(10000+2*h.id+k,x+2*offset,z,0,-1,true);
                }
            }
            var rng=new System.Random(517);
            for(int j=0;j<25;j++){
                int ox=(j%5)*12+2,oz=(j/5)*12+2;
                int slot=rng.Next(144),step=rng.Next(2)==1?1:0;
                for(int k=0;k<9;k++){
                    int i=(slot+k*17)%144,x=ox+i%12,z=oz+i/12,dx=step,dz=1-step;
                    if(!Clear(x,z)||!Clear(x+dx,z+dz)||!Clear(x+dx*2,z+dz*2))continue;
                    Place(j,x,z,dx*2,dz*2,false);break;
                }
            }
            gone.Clear();
            foreach(var p in life)if(!planned.Contains(p.Key)){Object.Destroy(p.Value.root.gameObject);gone.Add(p.Key);}
            foreach(int id in gone)life.Remove(id);
        }
        void Critters(Vector3 eye,float time,int detail){
            foreach(var c in life.Values){
                var delta=eye-map.At(c.from.x,c.from.y);
                bool visible=detail>=3&&delta.sqrMagnitude<975&&Atmosphere.Night<.86f;
                if(visible!=c.root.gameObject.activeSelf)c.root.gameObject.SetActive(visible);
                if(!visible)continue;
                float t=time+c.seed;
                float cycle=Mathf.Repeat(t/(c.hen?3.784f:5.55f),2);
                float u=cycle%1;
                float direction=cycle>=1?1:-1;
                float gait=Mathf.Clamp01((u-.249f)/(c.hen?.546f:.288f));
                float speed=Smooth(0,.081f,gait)*(1-Smooth(.875f,1,gait));
                var pos=Vector2.Lerp(c.from,c.to,cycle>=1?1-gait:gait);
                float turn=Smooth(.89f,1,u);
                float yaw=Mathf.Atan2(c.from.x-c.to.x,c.from.y-c.to.y)*Mathf.Rad2Deg+(cycle>=1?0:180)+turn*180;
                float bob=Mathf.Sin(gait*Mathf.PI*(c.hen?12:4));
                float rise=c.hen?.017f*Mathf.Abs(bob):.149f*Mathf.Abs(bob);
                c.root.SetLocalPositionAndRotation(map.At(pos.x,pos.y,rise+.005f),Quaternion.Euler(0,yaw,0));
                float sniff=Mathf.Pow(Mathf.Max(0,Mathf.Sin(t*5.49f)),2)*(1-speed);
                c.head.localRotation=Quaternion.Euler(8*Mathf.Sin(8*t)-21*sniff,22*(1-speed)*Mathf.Sin(t*2.73f),4*direction);
                c.body.localRotation=Quaternion.Euler((c.hen?-43:-15)*sniff+(c.hen?4:24)*speed*Mathf.Sin(gait*Mathf.PI*8),0,3*bob);
                for(int i=0;i<2;i++){
                    int k=i==0?1:-1;
                    c.feet[i].localRotation=Quaternion.Euler(c.hen?k*42*bob:54*speed*Mathf.Cos(gait*Mathf.PI*8),0,0);
                    float flutter=Mathf.Sin(t*9+k*4)*Mathf.Pow(Mathf.Max(0,Mathf.Cos(t*1.21f)),4);
                    c.ears[i].localRotation=c.hen?Quaternion.Euler(17*flutter,0,k*(9+16*flutter)):
                        Quaternion.Euler(8+38*speed+11*flutter,0,k*(13+6*Mathf.Sin(t*3.24f)));
                }
            }
        }
    }
}

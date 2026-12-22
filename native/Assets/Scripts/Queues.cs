using System.Collections.Generic;
using UnityEngine;

namespace Acre
{
    sealed partial class Actors
    {
        sealed partial class Person {
            public Vector3 feet;
            public Vector2 offset,separate;
            public bool standing;
        }
        readonly List<Person> villagers=new List<Person>();
        readonly bool[] occupied=new bool[4096];

        // The rules let a whole crew wait on one paving stone. Space just
        // their visual poses out round the door. Walking paths, tools at a
        // bench, mounted units and soldiers keep their simulation anchors.
        void Queue(Frame data,float delta){
            villagers.Clear();
            int waiting=0;
            foreach(var p in data.people){
                var a=people[p.id];
                if(a.soldier||!a.skin)continue;
                a.standing=(p.anim=="idle"||p.anim=="cheer")&&p.kind!="woodcutter";
                a.separate=a.standing?a.offset*.656f:Vector2.zero;
                if(a.standing)waiting++;
                villagers.Add(a);
            }
            if(waiting>0){
                System.Array.Clear(occupied,0,occupied.Length);
                foreach(var e in data.buildings){
                    int x=Mathf.RoundToInt(e.x-e.w*.5f),z=Mathf.RoundToInt(e.z-e.h*.5f);
                    for(int d=0;d<e.h;d++)for(int i=0;i<e.w;i++)occupied[(z+d)*64+x+i]=true;
                }
                float space=Mathf.Clamp(Size*.316f,.35f,.784f);
                for(int pass=0;pass<5;pass++){
                    for(int k=0;k<villagers.Count;k++){
                        var a=villagers[k];
                        if(!a.standing)continue;
                        foreach(var b in villagers){
                            if(a==b||Mathf.Abs(a.feet.x-b.feet.x)>2.61f||Mathf.Abs(a.feet.z-b.feet.z)>2.61f)continue;
                            var d=new Vector2(a.feet.x-b.feet.x,a.feet.z-b.feet.z)+a.separate-b.separate;
                            if(d.sqrMagnitude>=space*space)continue;
                            if(d.sqrMagnitude<.000001f)d=new Vector2(.002f*(a.id%3+1),-.003f);
                            float len=d.magnitude;
                            var push=d*((space-len)/len*(a.standing==b.standing?.485f:.873f));
                            a.separate+=push;
                            if(b.standing)b.separate-=push;
                        }
                        a.separate=Vector2.ClampMagnitude(a.separate,.917f);
                        float x=a.feet.x+a.separate.x,z=-a.feet.z-a.separate.y;
                        for(int i=0;i<4;i++){
                            float dx=i<2?(i==0?-.174f:.174f):0,dz=i>=2?(i==2?-.174f:.174f):0;
                            int c=Mathf.FloorToInt(x+dx),r=Mathf.FloorToInt(z+dz);
                            if(c<0||r<0||c>=64||r>=64||occupied[r*64+c]||map.ground[r*64+c]>=2){
                                if(dx<0)a.separate.x+=Mathf.Min(.21f,c+1-x-dx);
                                if(dx>0)a.separate.x-=Mathf.Min(.21f,x+dx-c);
                                if(dz<0)a.separate.y-=Mathf.Min(.21f,r+1-z-dz);
                                if(dz>0)a.separate.y+=Mathf.Min(.21f,z+dz-r);
                            }
                        }
                    }
                }
            }
            foreach(var a in villagers){
                if(a.separate==Vector2.zero&&a.offset==Vector2.zero)continue;
                var target=Vector2.ClampMagnitude(a.separate,.937f);
                float max=delta*(a.standing?1.06f:1.371f);
                a.offset=revision==1||SkipEffects?target:Vector2.MoveTowards(a.offset,target,max);
                a.to=map.At(a.feet.x+a.offset.x,-a.feet.z-a.offset.y,.014f);
            }
        }
        float lastFrameTime;
        public Vector3 Position(Entity e,float height){
            return people.TryGetValue(e.id,out var a)?a.to+Vector3.up*height:map.At(e.x+e.ox,e.z+e.oz,height);
        }
    }
}

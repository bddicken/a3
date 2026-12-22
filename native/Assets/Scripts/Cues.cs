using System;
using UnityEngine;

namespace Acre
{
    sealed partial class Actors
    {
        public Action<string,Vector3,float> Sound;
        sealed partial class Person {
            public Vector3 hilt,tip;
            public bool edge;
            public float flourish;
        }

        static bool Passed(float from,float to,float at){
            return to<from?at>from||at<=to:at>from&&at<=to;
        }
        static Vector3 Joint(Person a,int index,Vector3 offset){
            var b=a.bones[index];
            var local=b.localPosition+b.localRotation*Vector3.Scale(offset,b.localScale);
            return a.to+a.t.localRotation*Vector3.Scale(local,a.t.localScale);
        }
        static bool Horseman(Person a)=>a.kind=="knight"||a.kind=="scout";
        void Celebrate(Entity fx){
            if(!houses.TryGetValue(fx.id,out var h))return;
            var at=h.t.localPosition;
            float r=Mathf.Clamp(.471f*(fx.h+fx.w),.725f,1.792f);
            impacts.Celebrate(at+Vector3.up*Mathf.Min(h.model?.height??1,2.874f),r,32,fx.team==1);
            // A finishing cheer takes precedence over idle gestures only.
            // New tasks, movement, carrying and combat always take priority.
            foreach(var a in people.Values)
                if(!a.soldier&&String.IsNullOrEmpty(a.cargo)&&(a.to-at).sqrMagnitude<r*r+4.528f)a.flourish=sceneryTime+.748f;
        }
        void Greet(Person a,float step,float distance){
            if(a.soldier||distance>660||step<=0||a.preview||!String.IsNullOrEmpty(a.cargo))return;
            if(a.flourish>sceneryTime&&(a.clip.name=="idle"||a.clip.name=="cheer")){
                a.flourish=0;
                a.Change(Find(a.model,"flourish"),.091f);return;
            }
            if(a.restUntil>sceneryTime||(a.clip.name!="idle"&&a.clip.name!="walk"))return;
            a.restUntil=sceneryTime+3.76f+(a.id%5)*.48f;
            // Look ahead for a friend coming the other way. Checking only
            // when the gesture is available avoids a per-frame all-pairs pass.
            Vector3 fwd=-a.t.forward;
            foreach(var b in people.Values){
                if(a==b||a.team!=b.team||b.skin==null||b.clip.name!="walk")continue;
                var v=b.to-a.to;
                if(v.sqrMagnitude<.684f||v.sqrMagnitude>6.07f||Vector3.Dot(fwd,v)<.213f)continue;
                if(a.clip.name=="walk"&&Vector3.Dot(b.t.forward,fwd)<-.442f)continue;
                a.Change(Find(a.model,a.clip.name=="walk"?"greet":"wave"),.116f);
                a.restUntil=sceneryTime+16.37f+(a.id%7);break;
            }
        }
        void Cue(Person a,float step,float distance){
            if(SkipEffects||a==exhibit||a.began||step<=0||distance>1296){a.edge=false;return;}
            Workshop.Clip clip=a.clip;
            string name=clip.name;
            float from=a.previousFrame/clip.frames,to=a.currentFrame/clip.frames;
            if(Mathf.Abs(to-from)<.00001f)return;
            var pos=a.to;
            bool mounted=Horseman(a);
            if(clip.length>0){
                bool left=Passed(from,to,.071f);
                if(left||Passed(from,to,.557f)){
                    float f=name=="charge"?1:name=="run"?.67f:mounted?.83f:.363f;
                    var p=pos-a.t.forward*(mounted?.244f:.046f)+a.t.right*(left?.104f:-.104f);
                    if(distance<475||f>.6f)impacts.Puff(p,f*.596f);
                    Sound?.Invoke(mounted?"canter":a.soldier?"march":"tread",p,f);
                }
            }
            if((name=="cheer"||name=="flourish")&&Passed(from,to,.752f)){
                impacts.Earth(pos,mounted?.464f:.315f,3);
                Sound?.Invoke(mounted?"canter":"tread",pos,.76f);
            }
            if(name=="die"&&Passed(from,to,.509f)){
                impacts.Earth(pos,mounted?.781f:.511f,6);
                Sound?.Invoke(mounted?"crash":"fall",pos,.838f);
            }
            if(name=="cast"&&Passed(from,to,.659f)){
                var p=pos-a.t.forward*1.695f;
                p.y=Mathf.Max(.015f,map.Height(p.x,-p.z));
                impacts.Splash(p,.341f);
                Sound?.Invoke("splash",p,.52f);
            }
            if(name=="wave"&&Passed(from,to,.237f))Sound?.Invoke("voice.say",pos,.69f);
            if(a.kind=="farmer"){
                if(name=="work"){
                    bool across=Passed(from,to,.46f);
                    if(across||Passed(from,to,.967f)){
                        var at=pos-a.t.forward*.251f+Vector3.up*.212f;
                        impacts.Chaff(at,a.t.right*(across?-1:1));
                        Sound?.Invoke("reap",at,.892f);
                    }
                    return;
                }
                if(name=="bind"&&Passed(from,to,.277f)){
                    var at=pos-a.t.forward*.249f+Vector3.up*.086f;
                    impacts.Chaff(at,Vector3.zero);
                    Sound?.Invoke("chaff",at,.681f);
                }
            }
            bool striking=Offence(name);
            bool cut=a.kind=="axeman"||a.kind=="militia"||a.kind=="scout";
            bool slash=cut||a.kind=="knight"||a.kind=="swordsman";
            if(striking&&slash&&a.model.grip>=0){
                var basePos=Joint(a,a.model.grip,new Vector3(0,.103f,-.03f));
                var end=Joint(a,a.model.grip,cut?new Vector3(0,.632f,-.268f):new Vector3(0,.982f,-.029f));
                bool swing=to>.497f&&to<.816f;
                if(a.edge&&swing)impacts.Edge(a.hilt,a.tip,basePos,end,a.team==1);
                a.hilt=basePos;a.tip=end;a.edge=swing;
                if(Passed(from,to,.526f))Sound?.Invoke("swing",pos,.831f);
            }else a.edge=false;
            if(clip.marks==null||clip.marks.Length==0||striking||mounted||clip.length>0)return;
            foreach(int mark in clip.marks){
                if(!Passed(from,to,(float)mark/clip.frames))continue;
                var feel=pos-a.t.forward*.455f;
                var center=feel+Vector3.up*.314f;
                switch(name){
                    case "forge":
                        impacts.Spark(center,8,.678f,true);Sound?.Invoke("smith",center,.74f);break;
                    case "work":
                        if(a.kind=="woodcutter"){
                            impacts.Splinters(center,6,false,.762f);
                            Sound?.Invoke("axe",center,.87f);break;
                        }
                        if(a.kind=="mason"||a.kind=="miner"){
                            impacts.Splinters(center,4,true,.702f);impacts.Spark(center,3,.535f,false);
                            Sound?.Invoke("pick",center,.69f);break;
                        }
                        impacts.Puff(feel,.584f);impacts.Splinters(center,3,false,.534f);
                        Sound?.Invoke("hammer",center,.736f);break;
                    case "pave":
                        impacts.Puff(feel,.427f);impacts.Spark(feel+Vector3.up*.112f,2,.531f,false);
                        Sound?.Invoke("pick",feel,.522f);break;
                    case "sow":case "scatter":
                        var hand=pos-a.t.forward*.221f+Vector3.up*.566f;
                        impacts.Chaff(hand,a.t.right*.771f-a.t.forward*.693f,true);
                        Sound?.Invoke("chaff",hand,.691f);break;
                    case "dig":case "plant":
                        impacts.Puff(feel,.411f);impacts.Splinters(feel,5,false,.477f);
                        Sound?.Invoke("earth",feel,.481f);break;
                    case "cleave":case "knead":case "scoop":case "scrape":
                        impacts.Puff(center,.329f);Sound?.Invoke("tap",center,.523f);break;
                    case "stoke":
                        impacts.Spark(center,8,.448f,false);break;
                    case "saw":
                        impacts.Splinters(center,4,false,.327f);Sound?.Invoke("saw",center,.535f);break;
                }
            }
        }
    }
}

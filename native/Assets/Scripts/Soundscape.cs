using UnityEngine;
using System;
using System.Collections.Generic;

namespace Acre
{
    // Treat the focus on the map as the listener. A conventional point
    // listener at the camera would go quiet as soon as the player zooms out.
    sealed partial class Soundscape
    {
#pragma warning disable CS0649
        [Serializable] sealed class Take { public string key;public float gain; }
        [Serializable] sealed class Effect {
            public string name;
            public float min,max;
            public Take[] takes;
            [NonSerialized] public int previous=-1;
            [NonSerialized] public float last=-100,level;
        }
        [Serializable] sealed class Catalogue { public Effect[] clips; }
#pragma warning restore CS0649
        sealed class Voice {
            public AudioSource audio;
            public AudioLowPassFilter filter;
            public float gain,until;
        }
        readonly GameObject root;
        readonly Dictionary<string,AudioClip> library=new Dictionary<string,AudioClip>();
        readonly Dictionary<string,Effect> sounds=new Dictionary<string,Effect>();
        readonly Voice[] pool=new Voice[21];
        readonly System.Random rng=new System.Random(729);
        CameraStart ear;
        float time,lastSpeech=-100,duck;
        bool muted;
        public bool enabled {
            get=>!muted;
            set{
                if(muted==!value)return;
                muted=!value;
                if(muted)Silence();
            }
        }
        public bool music=true;
        public Soundscape(GameObject host) {
            root=new GameObject("Musicians and sound effects");
            root.transform.SetParent(host.transform,false);
            var file=Resources.Load<TextAsset>("Baked/Score/Library");
            foreach(var e in JsonUtility.FromJson<Catalogue>(file.text).clips)sounds.Add(e.name,e);
            Resources.UnloadAsset(file);
        }
        AudioSource Source(string name,bool loop=false,int priority=120){
            var node=new GameObject(name);
            node.transform.SetParent(root.transform,false);
            var s=node.AddComponent<AudioSource>();
            s.loop=loop;s.playOnAwake=false;s.volume=0;s.priority=priority;
            s.dopplerLevel=0;s.spatialBlend=0;
            return s;
        }
        AudioClip Clip(string sound) {
            if(!library.TryGetValue(sound,out var clip)){
                library[sound]=clip=Resources.Load<AudioClip>("Baked/Score/"+sound);
                if(!clip)Debug.LogError("Missing recording "+sound);
            }
            return clip;
        }
        float RandomBetween(float a,float b)=>Mathf.Lerp(a,b,(float)rng.NextDouble());
        void Silence(){
            foreach(var v in pool)if(v!=null){v.audio.Stop();v.until=0;}
            if(wind){wind.volume=0;sea.volume=0;wash.volume=0;}
            foreach(var e in sounds.Values)e.last=-100;
            lastSpeech=-100;duck=0;
        }
        public void Enter(CameraStart camera,string scenario,Landscape shorelines){
            Silence();
            ear=camera;
            surf=shorelines.Breakers;coastMap=shorelines.Coast;
            listenAt=breakAt=time;openWater=0;
            buildings.Clear();fieldAt=time;birdAt=time+.84f;talkAt=time+1.377f;
            violence=0;standDown=0;outcome=-2;engaged=false;
            voyage=scenario is "level14" or "level15" or "level16";
            if(ending)ending.Stop();
        }
        public void Listen(CameraStart camera){ear=camera;}
        public void Hear(Frame f){
            foreach(string key in f.sounds)Play(key);
            foreach(var e in f.cues)Place(e.name,e.x,e.z,e.gain,e.delay);
            foreach(var hit in f.impacts){
                switch(hit.kind){
                    case "smash":case "yell":case "breath":case "death":case "batter":case "block":case "hit":
                    case "cannon":case "crash":case "sink":
                        standDown=time+6.4f;
                        violence=Mathf.Min(1,violence+(hit.kind=="hit"||hit.kind=="block"?.12f:hit.kind=="cannon"?.23f:.56f));
                        break;
                }
            }
        }
        public void Local(string name,Vector3 pos,float gain)=>Place(name,pos.x,-pos.z,gain);
        void Place(string key,float x,float z,float amount,float delay=0){
            if(muted||ear==null||amount<=0)return;
            float dx=x-ear.tx,dz=z-ear.tz,d2=dx*dx+dz*dz;
            bool far=key is "roar" or "blast" or "ram" or "collapse" or "breath" or "hatch" or "cannon" or "founder" or "launch";
            float range=(7.15f+ear.dist*.363f)*(far?1.79f:1);
            float near=1/(1+3.55f*d2/(range*range));
            // At parade distance individual footsteps merge into the background.
            // Keep the few close to the listener instead of metering the crowd.
            if(key=="tread"||key=="march"){
                near=1/(1+d2*(key=="tread"?.154f:.077f));
                amount*=time<standDown?1:.752f;
            }
            float volume=near*amount*Mathf.Clamp(22/Mathf.Max(1,ear.dist),.37f,1.16f);
            if(volume<.042f)return;
            float right=(dx*Mathf.Cos(ear.yaw)-dz*Mathf.Sin(ear.yaw))/(3.4f+ear.dist*.43f);
            Trigger(key,volume,Mathf.Clamp(right,-.891f,.891f),near,delay,false);
        }
        public void Play(string sound){
            if(!muted)Trigger(sound,1,0,1,0,true);
        }
        static float Trim(string key)=>key switch {
            "step"=>.063f, "hoof"=>.116f, "swing"=>.058f, "wing"=>.146f,
            "canter"=>.148f, "tread"=>.079f, "march"=>.087f, "winch"=>.193f,
            "mail"=>.192f, "strike"=>.184f, "parry"=>.17f, "buckler"=>.163f, "smith"=>.175f,
            "knock"=>.136f, "thunk"=>.141f, "clash"=>.158f, "axe"=>.191f,
            "bow"=>.138f, "bolt"=>.143f, "fire"=>.137f, "stone"=>.146f, "fracture"=>.123f,
            "collapse"=>.353f, "blast"=>.372f, "boulder"=>.349f, "ram"=>.334f,
            "cannon"=>.327f, "splinter"=>.283f, "plume"=>.194f, "launch"=>.318f, "founder"=>.346f, "timbers"=>.117f, "canvas"=>.156f,
            "skirmish"=>.181f, "cheers"=>.231f, "roar"=>.368f, "hatch"=>.358f, "breath"=>.427f,
            "voice.yes"=>.208f, "fanfare"=>.198f, "bell"=>.178f, "click"=>.119f,
            "rockbreak"=>.187f, "beachbreak"=>.169f,
            "crickets"=>.063f, "chirp"=>.133f, "gull"=>.121f, "owl"=>.139f,
            "toast"=>.149f, "haggling"=>.147f, "door"=>.091f, "anvil"=>.141f, "saw"=>.111f, "chatter"=>.172f, _=>.172f
        };
        static float Gap(string key)=>key switch {
            "hoof"=>.077f,"step"=>.093f,"skirmish"=>2.672f,"wing"=>.317f,
            "haggling"=>3.31f,"toast"=>3.658f,"fire"=>.74f,"chatter"=>1.831f,"collapse"=>.307f,"anvil"=>.287f,
            "voice.oof.deep" or "voice.oof"=>1.147f,"canter"=>.082f,"tread"=>.112f,"march"=>.112f,
            "parry"=>.186f,"buckler"=>.176f,"mail"=>.146f,"strike"=>.126f,"smith"=>.291f,"drop"=>.373f,"door"=>.381f,"oink"=>.789f,
            "cannon"=>.043f,"splinter"=>.081f,"plume"=>.094f,"launch"=>1.4f,"founder"=>.9f,"timbers"=>.83f,"canvas"=>.41f,
            "swing"=>.235f,"clash"=>.143f,"thunk"=>.167f,"bow"=>.18f,"cheers"=>2,_=>.117f
        };
        void Trigger(string key,float gain,float pan,float near,float delay,bool direct){
            if(string.IsNullOrEmpty(key))return;
            bool speech=key.StartsWith("voice.",StringComparison.Ordinal);
            if(!sounds.TryGetValue(key,out var e)){
                if(!speech)return;
                e=sounds["voice.say"];
            }
            if(!direct&&(key=="march"||key=="tread")&&gain<.33f&&rng.NextDouble()>.29+gain*1.76)return;
            float at=time+delay;
            if(at-e.last<Gap(key)&&gain<1.6f*e.level)return;
            if(speech&&!direct&&at-lastSpeech<.267f)return;
            float volume=Trim(key)*gain;
            if(volume<.006f)return;
            int slot=-1;
            float lowest=direct?1:volume*.77f;
            for(int i=0;i<pool.Length;i++){
                var v=pool[i];
                if(v==null||time>=v.until){slot=i;break;}
                if(v.gain<lowest){slot=i;lowest=v.gain;}
            }
            if(slot<0)return;
            var voice=pool[slot];
            if(voice==null){
                var a=Source("Voice "+slot);
                voice=pool[slot]=new Voice{audio=a,filter=a.gameObject.AddComponent<AudioLowPassFilter>()};
            }
            int choice=rng.Next(e.takes.Length);
            if(choice==e.previous&&e.takes.Length>1)choice=(choice+1)%e.takes.Length;
            var take=e.takes[choice];
            var clip=Clip(take.key);
            if(!clip)return;
            e.previous=choice;e.last=at;e.level=gain;
            if(speech)lastSpeech=at;
            if(direct&&speech||key=="hatch"||key=="roar"||key=="breath"||key=="collapse")duck=1;
            var s=voice.audio;s.Stop();
            s.clip=clip;s.volume=volume*take.gain;s.panStereo=pan;s.pitch=RandomBetween(e.min,e.max);
            s.priority=direct?37:volume>.15f?80:145;
            voice.filter.cutoffFrequency=Mathf.Lerp(2100,20000,Mathf.Sqrt(near));
            voice.gain=direct?.66f:volume;
            voice.until=at+clip.length/s.pitch;
            if(delay>.005f)s.PlayDelayed(delay);else s.Play();
        }
    }
}

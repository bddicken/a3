using System;
using System.Collections.Generic;
using UnityEngine;
using Object=UnityEngine.Object;

namespace Acre
{
    // Ships. The rules say where each lies, which way she heads and how fast;
    // how she sits in the water, leans to the wind, trims her sails and goes
    // down is worked out here. In her own axes the bow is along -Z and the
    // waterline is y = 0.
    sealed partial class Actors
    {
        // Of the hull, in tiles, `water` being half her length where she meets
        // the sea; then the best speed, how far a full sail heels her in degrees,
        // and the height of her rail where the plank goes out.
        readonly struct Lines {
            public readonly float len,beam,keel,water,speed,heel,rail;
            public Lines(float len,float beam,float keel,float water,float speed,float heel,float rail){
                this.len=len;this.beam=beam;this.keel=keel;this.water=water;this.speed=speed;this.heel=heel;this.rail=rail;
            }
        }
        static readonly Dictionary<string,Lines> Hulls=new Dictionary<string,Lines>{
            {"cog",new Lines(4.2f,1.5f,.47f,1.56f,1.65f,2.6f,.64f)},
            {"cutter",new Lines(3.4f,1.05f,.37f,1.36f,2.5f,4.4f,.44f)},
            {"galleon",new Lines(6,1.8f,.55f,2.2f,1.35f,2.1f,1.02f)}
        };
        public static bool IsShip(string kind)=>kind!=null&&Hulls.ContainsKey(kind);
        // Somewhere to stand on deck. A rider needs more room round him.
        sealed class Spot {
            public Vector3 at;
            public float turn,room;
            public Person who;
        }
        sealed class Vessel {
            public Hull state;
            public Lines lines;
            public Workshop.Model model;
            public Transform t,plank,hatch;
            public Transform[] yards,sails,flags;
            public float[] swing,belly;
            public Spot[] seats,stalls,bays;
            public readonly List<Person> company=new List<Person>(),hands=new List<Person>();
            public string roster="",heap="";
            public int revision;
            public float set,roll,rate,gust,run,smoke,reach,sprung;
            public bool lost,wet,canvas;
        }
        readonly Dictionary<int,Vessel> fleet=new Dictionary<int,Vessel>();
        readonly Wakes wakes=new Wakes();
        // It blows from the south-west, the way the pennants on the towers fly.
        static readonly Vector2 Breeze=new Vector2(.937f,-.349f);
        const float Foundering=9;

        static Spot[] Places(float[] v,float room){
            var list=new Spot[(v?.Length??0)/4];
            for(int i=0;i<list.Length;i++)list[i]=new Spot{
                at=new Vector3(v[i*4],v[i*4+1],-v[i*4+2]),turn=-v[i*4+3]*Mathf.Rad2Deg,room=room};
            return list;
        }
        Vessel Launch(Hull e){
            var v=new Vessel{state=e,lines=Hulls[e.kind],model=kit.Read((e.team==1?"foe_":"")+e.kind),
                t=Workshop.Node(e.kind,root,new Vector3(e.x,0,-e.z)),reach=-1};
            Dress(v,v.t);
            var m=v.model;
            v.seats=Places(m.seats,.15f);v.stalls=Places(m.stalls,.3f);v.bays=Places(m.bays,.52f);
            int n=0;
            foreach(var p in Places(m.hands,.15f)){
                // Whoever sails her is not in the rules, and never leaves her.
                var a=Create(new Entity{kind=e.team==1?"militia":"fisher",anim="idle",id=e.id*7+(n++)*3,team=e.team,x=e.x,z=e.z});
                Aboard(v,a,p.at,p.turn);
                v.hands.Add(a);
            }
            // Under way already when the mission opens, or lying at anchor.
            v.set=Canvas(e);v.canvas=v.set>.5f;
            // Hidden until Sail has put her where she belongs. What is shown
            // first and moved after is smeared for a frame by the motion blur.
            v.t.gameObject.SetActive(false);
            return v;
        }
        // Hull, yards, sails and flags. Shared with the display stand.
        void Dress(Vessel v,Transform t){
            var m=v.model;
            var near=Workshop.Show(Workshop.Node("Hull",t,Vector3.zero),m.parts["main"]);
            var far=Workshop.Show(Workshop.Node("Distant",t,Vector3.zero),m.parts["far"]);
            var lod=t.gameObject.AddComponent<LODGroup>();
            lod.SetLODs(new[]{new LOD(.12f,new Renderer[]{near}),new LOD(.0001f,new Renderer[]{far})});
            lod.RecalculateBounds();
            v.yards=new Transform[m.rig.Length];v.sails=new Transform[m.rig.Length];
            v.swing=new float[m.rig.Length];v.belly=new float[m.rig.Length];
            for(int i=0;i<m.rig.Length;i++){
                var yard=v.yards[i]=Workshop.Node("Yard",t,Offset(m.rig[i].at));
                // (a jib has no spar of its own)
                if(m.parts.TryGetValue("yard"+i,out var spar))Workshop.Show(yard,spar);
                v.sails[i]=Workshop.Node("Sail",yard,Vector3.zero);
                Workshop.Show(v.sails[i],m.parts["sail"+i]);
                v.belly[i]=.4f;
            }
            v.flags=new Transform[m.flags.Length];
            for(int i=0;i<m.flags.Length;i++){
                v.flags[i]=Workshop.Node("Colours",t,Offset(m.flags[i].at));
                Workshop.Show(v.flags[i],m.parts["cloth"+i]);
            }
        }
        void Aboard(Vessel v,Person a,Vector3 at,float turn){
            a.preview=true;
            a.t.gameObject.SetActive(false);
            if(a.skin)a.Change(Find(a.model,"idle"),0,a.id*.7919f%4.93f);
            a.t.SetParent(v.t,false);
            a.t.localPosition=at;a.t.localRotation=Quaternion.Euler(0,turn,0);
        }
        // Everybody keeps the place he took when he came aboard.
        void Company(Vessel v,Hull e){
            string roster=e.crew==null||e.crew.Length==0?"":string.Join(",",Array.ConvertAll(e.crew,c=>c.id));
            if(roster==v.roster)return;
            v.roster=roster;
            for(int i=v.company.Count-1;i>=0;i--){
                var a=v.company[i];
                if(e.crew!=null&&Array.Exists(e.crew,c=>c.id==a.id))continue;
                Object.Destroy(a.t.gameObject);v.company.RemoveAt(i);
                foreach(var list in new[]{v.seats,v.stalls,v.bays})foreach(var p in list)if(p.who==a)p.who=null;
            }
            if(e.crew==null)return;
            foreach(var c in e.crew){
                if(v.company.Exists(a=>a.id==c.id))continue;
                bool engine=c.kind=="catapult"||c.kind=="ram",rider=c.kind=="knight"||c.kind=="scout";
                var place=Free(v,engine?v.bays:rider?v.stalls:v.seats);
                if(place==null)continue;
                var a=Create(new Entity{kind=c.kind,anim="idle",id=c.id,team=c.team,x=e.x,z=e.z});
                Aboard(v,a,place.at,place.turn+(engine?0:c.id*37%31-15));
                place.who=a;v.company.Add(a);
            }
        }
        static Spot Free(Vessel v,Spot[] list){
            Spot spare=null;
            foreach(var p in list){
                if(p.who!=null)continue;
                spare??=p;
                bool clear=true;
                foreach(var others in new[]{v.seats,v.stalls,v.bays})foreach(var o in others)
                    if(others!=list&&o.who!=null&&(o.at-p.at).magnitude<o.room+p.room)clear=false;
                if(clear)return p;
            }
            return spare;
        }
        // Goods stand on the hatch, three to a row and two rows deep.
        void Lading(Vessel v,Hull e){
            string heap=e.goods==null?"":string.Join(",",e.goods);
            if(heap==v.heap||v.model.hold==null||v.model.hold.Length<3)return;
            v.heap=heap;
            if(v.hatch)Object.Destroy(v.hatch.gameObject);
            v.hatch=Workshop.Node("Lading",v.t,Offset(v.model.hold));
            for(int i=0;i<e.goods.Length;i++){
                int row=i%6;
                Stow(e.goods[i],v.hatch,new Vector3(.17f*(row%2*2-1),.21f*(i/6),.31f*(row/2-1)),row*53+i*17,.95f);
            }
        }
        // Goods are modelled in the arms of whoever carries them. Set one down
        // on its own base instead, no bigger than its neighbours.
        Transform Stow(string key,Transform parent,Vector3 at,float turn,float scale){
            var part=kit.Read("load_"+key).parts["main"];
            var b=part.mesh.bounds;
            var t=Workshop.Node(key,parent,at);
            t.localRotation=Quaternion.Euler(0,turn,0);
            t.localScale=Vector3.one*(scale*Mathf.Min(1.5f,.36f/Mathf.Max(.05f,b.size.x,b.size.z)));
            var goods=Workshop.Node("Goods",t,new Vector3(-b.center.x,-b.min.y,-b.center.z));
            Workshop.Show(goods,part);
            return t;
        }
        void Muster(Frame data){
            if(data.ships==null)return;
            foreach(var e in data.ships){
                if(!fleet.TryGetValue(e.id,out var v))fleet[e.id]=v=Launch(e);
                v.revision=revision;v.state=e;
                Company(v,e);Lading(v,e);
            }
            gone.Clear();
            foreach(var p in fleet)if(p.Value.revision!=revision){
                Object.Destroy(p.Value.t.gameObject);
                if(p.Value.plank)Object.Destroy(p.Value.plank.gameObject);
                gone.Add(p.Key);
            }
            foreach(int id in gone)fleet.Remove(id);
        }
        // How much sail she ought to have set: all of it when she is going
        // somewhere, a scrap when she lies to, none at a berth or on the slip.
        static float Canvas(Hull e)=>e.slide>=0||e.moored?0:
            Mathf.Abs(e.pace)>.18f||e.order=="move"||e.order=="attack"||e.order=="charge"?1:.27f;
        static float Smooth(float a,float b,float v)=>Mathf.SmoothStep(0,1,Mathf.InverseLerp(a,b,v));

        void Sail(Vector3 eye,float step){
            foreach(var v in fleet.Values){
                var e=v.state;
                Float(v,e,step);
                Trim(v,e,step);
                if(e.deadT>0)Founder(v,e,step);
                else{
                    Trail(v,e,step);
                    if(e.health<.5f)Smoulder(v,e,step,eye);
                }
                Gangway(v,e,step);
                float distance=(eye-v.t.localPosition).sqrMagnitude;
                foreach(var a in v.company)Stand(v,a,step,distance);
                foreach(var a in v.hands)Stand(v,a,step,distance);
                if(!v.t.gameObject.activeSelf)v.t.gameObject.SetActive(true);
            }
            Jetsam();
            foreach(var h in houses.Values)if(h.wharf!=null)Carpentry(h);
            wakes.Draw(step);
        }
        void Stand(Vessel v,Person a,float step,float distance){
            bool shown=v.state.deadT<.7f;
            if(a.t.gameObject.activeSelf!=shown)a.t.gameObject.SetActive(shown);
            if(!shown)return;
            a.t.localScale=Vector3.one*(Size*.92f);
            if(!a.skin||(a.lod!=null&&!a.skin.isVisible))return;
            Pose(a,step,distance);
            // Our sailors are fishermen by trade. The rod is put by unless she
            // is lying at anchor with nothing better to do.
            if(a.kind=="fisher"&&a.model.grip>=0&&(v.set>.35f||v.state.health<1||v.state.slide>=0))
                a.bones[a.model.grip].localScale=Vector3.one*.001f;
        }
        void Float(Vessel v,Hull e,float step){
            var L=v.lines;
            float t=Time.time,sn=Mathf.Sin(e.dir),cs=Mathf.Cos(e.dir);
            float l=.37f*L.len,b=.43f*L.beam;
            float bow=Swell.At(e.x+sn*l,e.z+cs*l,t),stern=Swell.At(e.x-sn*l,e.z-cs*l,t);
            float right=Swell.At(e.x+cs*b,e.z-sn*b,t),left=Swell.At(e.x-cs*b,e.z+sn*b,t);
            float y=.32f*Swell.At(e.x,e.z,t)+.17f*(bow+stern+right+left);
            float open=Swell.Open(e.x,e.z)*(e.moored?.35f:1);
            float way=Mathf.Clamp01(Mathf.Abs(e.pace)/L.speed);
            float small=1.5f-.13f*L.len;
            float pitch=Mathf.Atan2(bow-stern,2*l)*Mathf.Rad2Deg*1.7f
                +open*small*(.9f+.9f*way)*Mathf.Sin(t*1.31f+e.id*2.1f)+1.1f*way;
            float roll=Mathf.Atan2(right-left,2*b)*Mathf.Rad2Deg*1.3f+open*small*1.7f*Mathf.Sin(t*.87f+e.id*1.7f);
            // Pressed over by the wind, thrown outwards in a turn, and set
            // rocking by her own guns. A damaged ship lists and lies deeper.
            float side=Breeze.x*cs-Breeze.y*sn,hurt=1-e.health;
            float lean=-side*L.heel*v.set+e.helm*e.pace*3.4f+(e.id%2*2-1)*hurt*hurt*7;
            for(float rest=Mathf.Min(step,.4f);rest>0;rest-=.03f){
                float d=Mathf.Min(rest,.03f);
                v.rate+=((lean-v.roll)*8.5f-v.rate*1.9f)*d;
                v.roll+=v.rate*d;
            }
            y-=.06f*hurt;
            if(e.slide>=0)Slipping(v,e,ref y,ref pitch,ref roll,step);
            if(e.deadT>0){
                float s=Mathf.Clamp01(e.deadT/Foundering);
                float hand=e.id%2*2-1,end=e.id%3==0?-1:1;
                roll=roll*(1-s)+hand*(17*Smooth(0,.22f,s)+54*Smooth(.16f,.86f,s));
                pitch=pitch*(1-s)+end*(5*Smooth(0,.3f,s)+19*Smooth(.24f,.9f,s));
                y-=.16f*Smooth(0,.2f,s)+(1.6f+.42f*L.len)*Mathf.Pow(Smooth(.17f,1,s),1.35f);
            }
            v.t.localPosition=new Vector3(e.x,y,-e.z);
            v.t.localRotation=Quaternion.Euler(pitch,-e.dir*Mathf.Rad2Deg,v.roll+roll);
        }
        void Trim(Vessel v,Hull e,float step){
            float sn=Mathf.Sin(e.dir),cs=Mathf.Cos(e.dir);
            float ahead=Breeze.x*sn+Breeze.y*cs,side=Breeze.x*cs-Breeze.y*sn;
            if(e.deadT<=0){
                float want=Canvas(e);
                v.set=Mathf.MoveTowards(v.set,want,step*.62f);
                if(want>.5f!=v.canvas){
                    v.canvas=!v.canvas;
                    if(step>0&&!SkipEffects)Sound?.Invoke("canvas",v.t.localPosition,v.canvas?.92f:.57f);
                }
            }
            v.gust+=step;
            float way=Mathf.Clamp01(Mathf.Abs(e.pace)/v.lines.speed);
            float gust=1+.09f*Mathf.Sin(v.gust*1.7f+e.id)+.05f*Mathf.Sin(v.gust*4.3f+e.id*3);
            float fill=Mathf.Lerp(.2f,1,v.set)*(.72f+.3f*way)*gust;
            float k=1-Mathf.Exp(-2.3f*step),quick=1-Mathf.Exp(-4*step);
            for(int i=0;i<v.yards.Length;i++){
                var spar=v.model.rig[i];
                float swing,belly;
                if(spar.cut=="square"){
                    // The yard splits the angle between her head and the wind.
                    swing=Mathf.Clamp(Mathf.Atan2(side,ahead)*.5f,-spar.free,spar.free);
                    belly=fill;
                }else{
                    // A boom goes out to leeward, all the way before the wind.
                    float lee=side>=0?1:-1;
                    swing=-lee*spar.free*Mathf.Lerp(.25f,1,(ahead+1)*.5f)*Mathf.Lerp(.35f,1,v.set);
                    belly=lee*fill;
                }
                v.swing[i]=Mathf.Lerp(v.swing[i],swing,k);
                v.belly[i]=Mathf.Lerp(v.belly[i],belly,quick);
                float full=v.belly[i];
                if(Mathf.Abs(full)<.07f)full=full<0?-.07f:.07f;
                v.yards[i].localRotation=Quaternion.Euler(0,-(spar.turn+v.swing[i])*Mathf.Rad2Deg,0)*Quaternion.Euler(0,0,spar.tilt*Mathf.Rad2Deg);
                v.sails[i].localScale=new Vector3(1,Mathf.Lerp(.115f,1,Mathf.SmoothStep(0,1,v.set)),full*Mathf.Lerp(.42f,1,v.set));
            }
            // What the flags feel is the wind less her own way through it.
            var air=new Vector2(Breeze.x*3-sn*e.pace,Breeze.y*3-cs*e.pace);
            var fly=Quaternion.Euler(0,-Mathf.Atan2(-air.y,air.x)*Mathf.Rad2Deg,0);
            foreach(var f in v.flags)f.rotation=fly;
        }
        // From the head of the slip down into the water: she takes the slope of
        // the ways until there is enough of her afloat to lift her.
        void Slipping(Vessel v,Hull e,ref float y,ref float pitch,ref float roll,float step){
            float x=e.x-Mathf.Sin(e.dir)*e.slide,z=e.z-Mathf.Cos(e.dir)*e.slide;
            float land=map.Height(x,z);
            float drop=land+.47f,o=e.slide;
            float afloat=Smooth(3.9f,6.6f,o);
            float ways=land+.05f-o/Ways*drop+v.lines.keel+.08f*drop;
            // Bow under first, then up and nodding.
            float dip=Mathf.Exp(-(o-4.7f)*(o-4.7f)*1.1f);
            y=Mathf.Max(y*afloat-.1f*dip,ways);
            pitch=pitch*afloat-Mathf.Atan2(drop,Ways)*Mathf.Rad2Deg*(1-afloat)-2.7f*dip;
            roll*=afloat;
            if(step<=0||SkipEffects||o<2.2f||o>6.8f)return;
            v.smoke-=step;
            if(v.smoke>0)return;
            v.smoke=.055f;
            var at=v.t.localPosition;at.y=.05f;
            var ahead=-v.t.forward;ahead.y=0;
            var beam=v.t.right*(v.lines.beam*.42f);beam.y=0;
            float strength=Mathf.Clamp01(e.pace/1.6f)*(1.35f-.75f*Smooth(4.6f,6.8f,o));
            var bow=at+ahead*(v.lines.len*.42f);
            foreach(int s in new[]{-1,1})impacts.Wash(bow+beam*s,ahead*.5f+beam*(s*1.3f),strength,true);
            if(!v.wet){v.wet=true;impacts.Fount(bow,1.35f);wakes.Ring(e.x+Mathf.Sin(e.dir)*2,e.z+Mathf.Cos(e.dir)*2,2.6f,.34f,2.6f);}
            wakes.Foam(e.x+Mathf.Sin(e.dir)*v.lines.len*.4f,e.z+Mathf.Cos(e.dir)*v.lines.len*.4f,.6f,2.1f,.55f*strength,2.8f);
        }
        void Trail(Vessel v,Hull e,float step){
            var L=v.lines;
            float sn=Mathf.Sin(e.dir),cs=Mathf.Cos(e.dir),way=Mathf.Clamp01(Mathf.Abs(e.pace)/L.speed);
            float afloat=e.slide<0?1:Smooth(2.5f,5,e.slide);
            if(afloat>.05f)wakes.Hull(e.x,e.z,e.dir,L.water*2,L.beam*.92f,way*afloat);
            if(step<=0||e.slide>=0||e.pace<.12f)return;
            v.run+=e.pace*step;
            float gap=.17f;
            for(int guard=0;v.run>gap&&guard<6;guard++){
                v.run-=gap;
                float back=-L.water-.06f-v.run,jib=L.water*.86f-v.run,churn=.22f+.78f*way;
                float off=Range(-.24f,.24f)*L.beam;
                wakes.Foam(e.x+sn*back+cs*off,e.z+cs*back-sn*off,.2f*L.beam+.06f,3.1f,.46f*churn*(.5f+.5f*way),Range(3.2f,5.6f)*(.6f+.4f*way),e.dir,.8f);
                for(int s=-1;s<=1;s+=2){
                    float x=e.x+sn*jib+cs*s*L.beam*.2f,z=e.z+cs*jib-sn*s*L.beam*.2f;
                    float angle=e.dir+s*1.05f;
                    wakes.Fold(x,z,angle,.35f*e.pace,.38f+.03f*L.len,.42f,.27f*way,4.4f);
                    wakes.Foam(x+cs*s*.09f,z-sn*s*.09f,.12f+.02f*L.len,1.9f,.42f*way*way,1.25f,e.dir,.6f,cs*s*.34f*e.pace,-sn*s*.34f*e.pace);
                    float q=back+.1f;
                    wakes.Fold(e.x+sn*q+cs*s*L.beam*.3f,e.z+cs*q-sn*s*L.beam*.3f,angle,.33f*e.pace,.3f+.02f*L.len,.42f,.15f*way,3.4f);
                }
            }
            // Spray, whenever her bow comes down into it.
            float nod=-v.t.forward.y;
            if(way>.6f&&nod<v.sprung-.0009f&&Range(0,1)<step*9*(way-.4f)){
                var p=v.t.localPosition-v.t.forward*(L.len*.46f);p.y=.06f;
                impacts.Spray(p+v.t.right*(Range(0,1)<.5f?-.1f:.1f)*L.beam,-v.t.forward*.6f+v.t.right*Range(-.6f,.6f),.5f+.6f*way);
            }
            v.sprung=nod;
        }
        void Smoulder(Vessel v,Hull e,float step,Vector3 eye){
            if(step<=0||(eye-v.t.localPosition).sqrMagnitude>5200)return;
            v.smoke-=step;
            if(v.smoke>0)return;
            float bad=Mathf.InverseLerp(.5f,0,e.health);
            v.smoke=Mathf.Lerp(.19f,.06f,bad);
            float l=v.lines.len;
            int n=1+(int)(bad*3.2f);
            for(int i=0;i<n;i++){
                var p=v.t.localPosition+v.t.localRotation*new Vector3((i%2-.5f)*.4f*v.lines.beam,v.lines.rail*.8f,l*(i*.23f-.21f));
                if(bad>.48f)impacts.Fire(p,.42f+.42f*bad,i==0);
                else impacts.Reek(p,.5f+.6f*bad);
            }
        }
        // She fills, lies over, and is gone. What will float comes up after.
        void Founder(Vessel v,Hull e,float step){
            var L=v.lines;
            if(!v.lost){
                v.lost=true;
                if(e.deadT>Foundering*.9f)return;
                float at=sceneryTime;
                drift.Add(new Flotsam{x=e.x,z=e.z,turn=e.id*97%360,start=at+Mathf.Max(.1f,Foundering*.52f-e.deadT),size=.72f+.12f*L.len});
                if(L.len>4)drift.Add(new Flotsam{x=e.x+.7f,z=e.z-.8f,turn=e.id*41%360,start=at+Mathf.Max(.1f,Foundering*.62f-e.deadT),size=.5f+.09f*L.len});
            }
            float s=e.deadT/Foundering;
            if(s<.8f)wakes.Hull(e.x,e.z,e.dir,L.water*(2-.9f*s),L.beam*(1-.2f*s),.7f*(1-s));
            if(step<=0||s>1)return;
            v.smoke-=step;
            if(v.smoke>0)return;
            v.smoke=.075f;
            float q=Range(-.45f,.45f)*L.len,w=Range(-.5f,.5f)*L.beam;
            float x=e.x+Mathf.Sin(e.dir)*q+Mathf.Cos(e.dir)*w,z=e.z+Mathf.Cos(e.dir)*q-Mathf.Sin(e.dir)*w;
            var p=new Vector3(x,.05f,-z);
            impacts.Splash(p,Range(.7f,1.5f));
            if(s<.62f){
                impacts.Fire(p+Vector3.up*(.5f*(1-s)),.8f*(1-s),true);
                if(Range(0,1)<.3f)impacts.Splinters(p+Vector3.up*.3f,3,false,.9f);
            }
            wakes.Foam(x,z,.34f+.05f*L.len,2.2f,.6f*(1-.6f*s),Range(2,4.6f));
        }
        sealed class Flotsam { public Transform t; public float x,z,turn,start,size; }
        readonly List<Flotsam> drift=new List<Flotsam>();
        void Jetsam(){
            float t=Time.time;
            for(int i=drift.Count-1;i>=0;i--){
                var f=drift[i];
                float age=sceneryTime-f.start;
                if(age<0)continue;
                if(age>46){if(f.t)Object.Destroy(f.t.gameObject);drift.RemoveAt(i);continue;}
                float x=f.x+Breeze.x*age*.021f,z=f.z+Breeze.y*age*.021f;
                float y=Swell.At(x,z,t)-.62f*(1-Smooth(0,1.7f,age))-.5f*Smooth(39,46,age)+.02f;
                var at=new Vector3(x,y,-z);
                if(!f.t)f.t=kit.Decor("dock_flotsam",root,at,f.size);
                f.t.localPosition=at;
                f.t.localRotation=Quaternion.Euler(4*Mathf.Sin(t*1.4f+f.turn),f.turn+age*1.7f,5*Mathf.Sin(t*1.1f+f.turn*2));
            }
        }
        // The first firm footing out from her side: the deck of a jetty, or the
        // beach. A plank runs across to it while she lies there.
        void Gangway(Vessel v,Hull e,float step){
            bool out_=e.moored&&e.plank!=0&&e.deadT<=0;
            if(!out_&&!v.plank)return;
            if(!v.plank){
                v.plank=kit.Decor("dock_gangplank",root,Vector3.zero);
                v.plank.gameObject.SetActive(false);
                v.reach=SkipEffects?1:0;
                if(!SkipEffects)Sound?.Invoke("knock",v.t.localPosition,.47f);
            }
            v.reach=Mathf.MoveTowards(v.reach,out_?1:0,step*2.4f);
            if(!out_&&v.reach<=0){Object.Destroy(v.plank.gameObject);v.plank=null;return;}
            int hand=e.plank!=0?e.plank:1;
            float cs=Mathf.Cos(e.dir)*hand,sn=-Mathf.Sin(e.dir)*hand;
            var a=v.t.localPosition+v.t.localRotation*new Vector3(hand*v.lines.beam*.47f,v.lines.rail,-.12f);
            float d=v.lines.beam*.5f+.24f,y=0;
            for(;d<2.9f;d+=.08f){y=Footing(e.x+cs*d,e.z+sn*d);if(y>.05f)break;}
            d=Mathf.Min(d+.22f,2.9f);
            y=Mathf.Max(.04f,Footing(e.x+cs*d,e.z+sn*d))+.045f;
            var end=new Vector3(e.x+cs*d,y,-e.z-sn*d);
            var along=end-a;
            float len=along.magnitude;
            v.plank.localRotation=Quaternion.LookRotation(-along);
            float k=Ease(v.reach);
            v.plank.localPosition=a-along*(.55f*(1-k));
            v.plank.localScale=new Vector3(1,1,len*Mathf.Lerp(.5f,1,k));
            if(!v.plank.gameObject.activeSelf)v.plank.gameObject.SetActive(true);
        }
        // The height of whatever a man would stand on there.
        float Footing(float x,float z){
            float y=map.Height(x,z);
            foreach(var h in houses.Values)if(h.wharf!=null&&h.wharf.Over(x,z,out float deck))y=Mathf.Max(y,deck);
            return y;
        }
        // Her own gun goes off: the smoke rolls out, and she rocks away from it.
        void Cannon(Entity fx){
            var dir=new Vector3(Mathf.Sin(fx.dir),.03f,-Mathf.Cos(fx.dir));
            var p=new Vector3(fx.x,fx.y,-fx.z);
            float heavy=.8f;
            if(fleet.TryGetValue(fx.id,out var v)){
                float hand=Mathf.Sign(Mathf.Sin(fx.dir-v.state.dir));
                bool great=v.state.kind=="galleon";
                v.rate+=hand*(great?4.6f:8.2f);
                heavy=great?1:.76f;
                // The ports are along her side, wherever the sea has put it.
                p.y+=v.t.localPosition.y;
                wakes.Foam(fx.x+dir.x*.7f,fx.z-dir.z*.7f,.4f*heavy,2.1f,.34f,1.5f);
            }else heavy=1.12f;
            impacts.Muzzle(p,dir,heavy);
        }
        void Crash(Entity fx){
            var dir=new Vector3(Mathf.Sin(fx.dir),0,-Mathf.Cos(fx.dir));
            var p=new Vector3(fx.x,.34f,-fx.z)-dir*.12f;
            if(fleet.TryGetValue(fx.id,out var v))v.rate-=Mathf.Sign(Mathf.Sin(fx.dir-v.state.dir))*3.4f;
            impacts.Breach(p,dir);
            impacts.Fount(new Vector3(fx.x,.03f,-fx.z)-dir*.42f,.55f);
        }
        void Plunge(Entity fx){
            impacts.Fount(new Vector3(fx.x,Swell.At(fx.x,fx.z,Time.time)+.02f,-fx.z),1);
            wakes.Ring(fx.x,fx.z,1.25f,.3f,1.7f);
            wakes.Foam(fx.x,fx.z,.26f,2.3f,.85f,2.3f);
        }
        // Everything that happens at sea. Returns whether that was all of it.
        bool Naval(Entity fx){
            var p=new Vector3(fx.x,.03f,-fx.z);
            switch(fx.kind){
                case "cannon":Cannon(fx);return true;
                case "crash":Crash(fx);return true;
                case "splash":Plunge(fx);return true;
                case "hop":
                    // Up the plank, or over the side and through the shallows.
                    if(map.Height(fx.x,fx.z)<.02f)impacts.Splash(p,.62f);
                    else impacts.Puff(map.At(fx.x,fx.z),.4f);
                    return true;
                case "sink":
                    float len=Hulls.TryGetValue(fx.anim,out var lines)?lines.len:4;
                    for(int i=0;i<4;i++){
                        float q=(i-1.5f)*.24f*len;
                        var at=p+new Vector3(Mathf.Sin(fx.dir)*q,.3f,-Mathf.Cos(fx.dir)*q);
                        impacts.Breach(at,Vector3.up);impacts.Fount(at+Vector3.down*.27f,.8f);
                    }
                    if(fx.anim!="cog")impacts.Muzzle(p+Vector3.up*.5f,Vector3.up,1.5f);
                    wakes.Ring(fx.x,fx.z,.7f*len,.36f,3.2f);
                    return true;
                case "hit":case "block":case "death":
                    if(!IsShip(fx.anim))return false;
                    impacts.Splinters(p+Vector3.up*.5f,3,false,.7f);return true;
                case "stuck":
                    if(map.Height(fx.x,fx.z)>-.03f)return false;
                    foreach(var v in fleet.Values)if((v.t.localPosition-p).sqrMagnitude<v.lines.len*v.lines.len*.2f)return true;
                    impacts.Splash(p,.5f);return true;
            }
            return false;
        }
        // For the ring under her and the pointer. `across` is how near the
        // pointer comes to her hull or her masts, 1 being just near enough.
        public float HitShip(Hull e,Camera view,Vector3 mouse){
            if(!fleet.TryGetValue(e.id,out var v))return 9;
            float unit=root.lossyScale.x,best=9;
            Vector2 at=mouse;
            Vector2 Screen(Vector3 local){var p=view.WorldToScreenPoint(v.t.TransformPoint(local));return p.z>0?(Vector2)p:new Vector2(-9999,-9999);}
            float l=v.lines.len*.46f;
            var mid=Screen(new Vector3(0,.35f,0));
            if(Mathf.Abs(mid.x/view.pixelWidth-.5f)>.9f||Mathf.Abs(mid.y/view.pixelHeight-.5f)>.9f)return 9;
            float girth=Mathf.Max(20,(Screen(new Vector3(0,.35f+v.lines.beam*.72f,0))-mid).magnitude);
            void Near(Vector2 a,Vector2 b,float reach){
                var axis=b-a;
                float f=Mathf.Clamp01(Vector2.Dot(axis,at-a)/Mathf.Max(.0001f,axis.sqrMagnitude));
                best=Mathf.Min(best,(at-a-axis*f).magnitude/reach);
            }
            Near(Screen(new Vector3(0,.35f,-l)),Screen(new Vector3(0,.35f,l)),girth);
            Near(mid,Screen(new Vector3(0,v.model.height*.86f,0)),girth*.62f);
            return best;
        }
        public Vector3 Deck(Hull e)=>fleet.TryGetValue(e.id,out var v)?v.t.localPosition:new Vector3(e.x,0,-e.z);
        // Her length and her breadth.
        public Vector2 Girth(Hull e)=>new Vector2(Hulls[e.kind].len,Hulls[e.kind].beam);
        public float Mast(Hull e)=>fleet.TryGetValue(e.id,out var v)?v.model.height:2;
    }
}

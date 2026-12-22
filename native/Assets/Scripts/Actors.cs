using UnityEngine;
using System;
using System.Collections.Generic;
using Object=UnityEngine.Object;

namespace Acre
{
    sealed partial class Actors
    {
        sealed partial class Person {
            public Transform t,load,arm,stone;
            public float slope,swing;
            public SkinnedMeshRenderer skin;
            public Transform[] bones;
            public Workshop.Model model;
            public Workshop.Clip clip;
            public float elapsed,angle;
            public Vector3 to,cup;
            public string cargo,lod;
            public Bounds parcel;
            public int revision;
        }
        sealed partial class House {
            public Transform t,building,station;
            public List<Transform> wheels=new List<Transform>();
            public Workshop.Model model;
            public int links,revision;
            public bool broken;
            public Bounds volume;
        }
        readonly Dictionary<int,House> houses=new Dictionary<int,House>();
        readonly Dictionary<int,Person> people=new Dictionary<int,Person>();
        readonly List<int> gone=new List<int>();
        readonly Workshop kit;
        readonly Impacts impacts;
        readonly Hearths hearths;
        readonly Transform root;
        readonly Map map;
        int revision;
        float sceneryTime;
        public bool SkipEffects { get;set; }
        public float Size {get;set;}=1.8f;
        // Optional single-actor turntable for evaluating the shipped meshes and
        // clips under the same lighting as a mission. Never enters a snapshot.
        Person sample;
        public void PreviewTake(string model,string action,int team,int variant,float x,float z,float dir,float phase,string item){
            updateTracks=true;
            if(sample!=null){Object.Destroy(sample.t.gameObject);sample=null;}
            if(string.IsNullOrEmpty(model))return;
            var e=new Entity{kind=model,anim=string.IsNullOrEmpty(action)?"idle":action,
                id=variant,team=team,x=x,z=z,dir=dir,carry=item};
            sample=Create(e);UpdatePerson(e,sample);
            sample.t.localPosition=sample.to;
            sample.t.localRotation=Quaternion.Euler(0,sample.angle,0);
            sample.preview=true;
            if(sample.skin&&action!=null&&action.Length>0)sample.Change(Find(sample.model,action),0);
            sample.elapsed=phase;
            if(sample.skin)Pose(sample,0,0);
        }
        readonly HashSet<string> military=new HashSet<string>{"militia","axeman","spearman","swordsman","pikeman","bowman","crossbowman","knight","scout"};
        static readonly HashSet<string> hug=new HashSet<string>{"stone","bread","sausage","fish","pig","ore","goldore","coal","iron","gold","shield","ironshield","jerkin","mail"};
        public Actors(Workshop kit,Transform root,Map map){this.kit=kit;this.root=root;this.map=map;impacts=new Impacts(root,map);hearths=new Hearths(kit);}
        string Outfit(Entity e)=>"folk_"+e.kind+(military.Contains(e.kind)?e.team+(e.id%2)*2:e.id%4);
        public void PrepareResidents(){
            // Unpack only meshes for workers already living here. No actors,
            // animation or audio are created for the people still indoors.
            foreach(var e in map.indoors)
                if(e.kind!="dragon"&&e.kind!="ram"&&e.kind!="catapult")kit.Read(Outfit(e));
        }
        Person Create(Entity e) {
            var a=new Person{id=e.id,kind=e.kind,team=e.team,soldier=military.Contains(e.kind)||e.kind=="guard",
                alternate=e.id%2==1,gait=e.id*.6419f%1,restUntil=sceneryTime+3+e.id%7,t=Workshop.Node(e.kind,root,map.At(e.x,e.z)),angle=-e.dir*57.296f};
            if(e.kind=="dragon"){
                a.soldier=true;
                a.drake=Dragon(a.t,e);
                return a;
            }
            if(e.kind=="catapult"||e.kind=="ram"){
                string name=(e.team==1?"foe_":"")+e.kind;
                kit.Decor(name,a.t,Vector3.zero);
                var m=kit.Read(name);
                a.t.localScale=Vector3.one*Size;
                a.arm=Workshop.Node("Arm",a.t,Offset(m.spin[0].at));
                Workshop.Show(a.arm,m.parts["wheel0"]);
                if(m.parts.TryGetValue("stone",out var stone)){
                    a.cup=stone.mesh.bounds.center;
                    a.stone=Workshop.Node("Load",a.arm,Vector3.zero);Workshop.Show(a.stone,stone);
                }
                return a;
            }
            a.model=kit.Read(Outfit(e));
            a.t.localScale=Vector3.one*Size;
            a.t.localRotation=Quaternion.Euler(0,a.angle,0);
            Mount(a.model,a.t,out a.bones,out a.skin);
            return a;
        }
        static Vector3 Offset(float[] a)=>new Vector3(a[0],a[1],-a[2]);
        static Workshop.Clip Find(Workshop.Model model,string name){
            foreach(var c in model.clips)if(c.name==name)return c;
            return model.clips[0];
        }
        void UpdatePerson(Entity e,Person a,float tick=0){
            float interval=tick-a.updateTime;
            var was=a.feet;
            a.updateTime=tick;
            a.revision=revision;
            a.feet=a.to=map.At(e.x+e.ox,e.z+e.oz,.014f-Mathf.Clamp01((e.deadT-1.3f)/1.3f)*.61f);
            float travelled=interval>0&&interval<1&&a.clip!=null?new Vector2(a.to.x-was.x,a.to.z-was.z).magnitude:0;
            a.angle=-e.dir*Mathf.Rad2Deg;
            if(a.drake!=null){
                a.drake.state=e;
                a.to=new Vector3(e.x,e.flyY,-e.z);
                return;
            }
            if(a.arm){
                float x=.45f*Mathf.Sin(e.dir),z=.45f*Mathf.Cos(e.dir);
                a.slope=Mathf.Atan((map.Height(e.x+x,e.z+z)-map.Height(e.x-x,e.z-z))/.9f)*Mathf.Rad2Deg;
                float at=Mathf.Clamp(e.release,.01f,.99f),k=(e.atk-at)/(1-at);
                float wind=Mathf.Clamp01(e.atk/at);
                if(e.anim!="fight")a.swing=0;
                else if(a.stone)a.swing=k<0?-.1f*wind:k<.1f?20.5f*k:2.05f*Mathf.Pow(Mathf.Max(0,1-(k-.1f)/.75f),1.6f);
                else a.swing=k<0?.2f*Mathf.Pow(wind,.7f):k<.16f?.2f-2.5f*k:-.2f*Mathf.Max(0,1-(k-.16f)/.6f);
                a.arm.localRotation=Quaternion.Euler(-a.swing*Mathf.Rad2Deg,0,0);
                if(a.stone)a.stone.gameObject.SetActive(e.anim!="fight"||k<.061f||k>=.9f);
                return;
            }
            Direct(e,a,travelled,interval);
            Equip(a,!string.IsNullOrEmpty(e.exchange)?e.exchange:e.carry);
        }
        void Equip(Person a,string goods){
            if(a.cargo==goods)return;
            if(a.load){a.load.gameObject.SetActive(false);Object.Destroy(a.load.gameObject);}
            a.cargo=goods;a.load=null;
            if(string.IsNullOrEmpty(goods))return;
            var load=kit.Read("load_"+goods).parts["main"];
            a.parcel=load.mesh.bounds;
            a.load=Workshop.Node(goods,a.bones[a.bones.Length-1],Vector3.zero);
            Workshop.Show(a.load,load);
        }
        // World.DIRS is E W S N SE NE SW NW. A run extends along +Z in
        // the source, which the native mesh compiler reflects into -Z.
        static readonly float[] Directions={-90,90,0,180,-45,-135,45,135};
        static bool Breached(Entity e)=>e.kind=="wall"&&e.hp<.5f;
        // Picking uses the silhouette, including the roof. Layer 2 is excluded
        // from the ordinary terrain rays used for planning and camera motion.
        public sealed class Site : MonoBehaviour { public int id; }
        static void Pickable(Transform t,int id){
            t.gameObject.layer=2;
            t.gameObject.AddComponent<Site>().id=id;
            t.gameObject.AddComponent<MeshCollider>().sharedMesh=t.GetComponent<MeshFilter>().sharedMesh;
        }
        House Raise(Entity e){
            var h=new House{t=Workshop.Node(e.kind,root,new Vector3(e.x,e.y,-e.z)),links=e.links,broken=Breached(e)};
            h.building=Workshop.Node("House",h.t,Vector3.zero);
            if(e.kind=="wall"||e.kind=="palisade"){
                if(!h.broken&&(e.links==3||e.links==12)){
                    // East-west and north-south straights each fit one
                    // renderer and one pick collider, including the pier.
                    int seed=Mathf.RoundToInt(2*e.x+128*e.z);
                    int style=(int)((uint)(seed*2654435761L)>>16);
                    string bay=e.kind=="palisade"?"palisadebay"+(style%2)
                        :style%6==5?(e.team==1?"foe_wall":"wall"):"wallbay"+(style%6);
                    var span=kit.Decor(bay,h.building,Vector3.zero);
                    if(e.links==12)span.localRotation=Quaternion.Euler(0,90,0);
                    Pickable(span,e.id);
                    return h;
                }
                Pickable(kit.Decor(e.kind+"post",h.building,Vector3.zero),e.id);
                for(int i=0;i<8;i++)if((e.links&(1<<i))!=0){
                    var name=h.broken?(i<4?"wall_brokenRun":"wall_brokenSlant"):e.kind+"run";
                    var run=kit.Decor(name,h.building,Vector3.zero);
                    Pickable(run,e.id);
                    run.localRotation=Quaternion.Euler(0,Directions[i],0);
                    run.localScale=new Vector3(1,1,i<4||h.broken?1:1.415f);
                }
                return h;
            }
            var m=h.model=kit.Read((e.team==1?"foe_":"")+e.kind);
            var near=Workshop.Show(Workshop.Node("Full",h.building,Vector3.zero),m.parts["main"]);
            Pickable(near.transform,e.id);
            if(m.parts.TryGetValue("far",out var far)){
                var simple=Workshop.Show(Workshop.Node("Distant",h.building,Vector3.zero),far);
                var lod=h.building.gameObject.AddComponent<LODGroup>();
                lod.SetLODs(new[]{new LOD(.072f,new Renderer[]{near}),new LOD(.001f,new Renderer[]{simple})});
                lod.RecalculateBounds();
            }
            if(m.spin!=null)for(int i=0;i<m.spin.Length;i++){
                var t=Workshop.Node("Mill wheel",h.building,Offset(m.spin[i].at));
                Workshop.Show(t,m.parts["wheel"+i]);h.wheels.Add(t);
            }
            if(e.kind=="storehouse")kit.Decor("belfry",h.building,new Vector3(-.51f,2.25f,.14f),.89f);
            hearths.House(h.building,e);
            if(m.smoke!=null&&m.smoke.Length==3)Atmosphere.Chimney(h.building,Offset(m.smoke));
            return h;
        }
        public void Apply(Frame data,FrameStudy study=null) {
            revision++;
            if(data.land?.seen!=null)province=data.land;
            if(!SkipEffects)foreach(var fx in data.impacts)Receive(fx);
            Forest(data.timber);BurntEarth(data.land);
            flying=data.shots;
            foreach(var e in data.buildings) {
                if(!houses.TryGetValue(e.id,out var h)||h.links!=e.links||h.broken!=Breached(e)){
                    if(h!=null)Object.Destroy(h.t.gameObject);
                    houses[e.id]=h=Raise(e);
                }
                h.revision=revision;
                float height=(h.model?.height??1.6f)*Mathf.Max(.18f,e.progress);
                h.volume=new Bounds(h.t.localPosition+Vector3.up*(height*.5f),new Vector3(e.w+.28f,height+.35f,e.h+.28f));
                h.t.localRotation=Quaternion.Euler(0,e.turned?90:0,0);
                Progress(h,e);Brood(h,e);Waterside(h,e);
                if(!h.station&&e.station!=null&&!string.IsNullOrEmpty(e.station.kind))
                    h.station=kit.Decor("bench_"+e.station.kind,h.t,map.At(e.station.x,e.station.z)-h.t.localPosition,1.8f/3.5f);
            }
            gone.Clear();
            foreach(var p in houses)if(p.Value.revision!=revision){Object.Destroy(p.Value.t.gameObject);gone.Add(p.Key);}
            foreach(int id in gone)houses.Remove(id);
            study?.Mark(FrameStudy.Pass.Buildings);
            foreach(var e in data.people) {
                if(!people.TryGetValue(e.id,out var a))people[e.id]=a=Create(e);
                UpdatePerson(e,a,data.time);
            }
            gone.Clear();
            foreach(var p in people)if(p.Value.revision!=revision){Object.Destroy(p.Value.t.gameObject);gone.Add(p.Key);}
            foreach(int id in gone)people.Remove(id);
            Muster(data);
            Queue(data,Mathf.Clamp(data.time-lastFrameTime,0,.413f));
            lastFrameTime=data.time;
            study?.Mark(FrameStudy.Pass.People);
        }
        public void Dispose(){DisposeFire();impacts.Dispose();wakes.Dispose();Object.Destroy(tracks);}
        public static void Spin(Transform wheel,Workshop.Wheel spin,float dt,float time){
            var axis=spin.axis=="z"?Vector3.forward:spin.axis=="y"?Vector3.up:Vector3.right;
            if(spin.arc>0)wheel.localRotation=Quaternion.AngleAxis(spin.arc*Mathf.Sin(time*spin.speed+spin.offset),axis);
            else wheel.Rotate(axis,Mathf.Rad2Deg*spin.speed*dt,Space.Self);
        }
        public void Draw(Vector3 eye,float step,Camera camera) {
            sceneryTime+=step;hearths.Draw(Time.time);
            foreach(var h in houses.Values) {
                AnimateHouse(h,step,eye);
                if(h.nest!=null)Nursery(h);
                bool visible=!h.volume.Contains(eye);
                if(visible!=h.t.gameObject.activeSelf)h.t.gameObject.SetActive(visible);
            }
            foreach(var h in houses.Values)for(int i=0;i<h.wheels.Count;i++)
                if(h.model.spin[i].aim)Train(h,h.wheels[i],step);
                else Spin(h.wheels[i],h.model.spin[i],step,sceneryTime);
            if(sample!=null&&sample.skin)Pose(sample,step,(eye-sample.to).sqrMagnitude);
            foreach(var a in people.Values) {
                a.t.localPosition=a.to;
                if(a.drake!=null){
                    a.t.localRotation=Quaternion.Euler(0,a.angle,0);
                    Fly(a.drake,step);
                    continue;
                }
                a.t.localScale=Vector3.one*Size;
                a.t.localRotation=Quaternion.RotateTowards(a.t.localRotation,Quaternion.Euler(a.slope,a.angle,0),Time.deltaTime*540);
                if(a.skin){
                    float distance=(eye-a.to).sqrMagnitude;
                    if(result==-2)Greet(a,step,distance);
                    Pose(a,step,distance);
                }
            }
            Downwash(eye);Meadow();Debris(step);Clearance(step);Sail(eye,step);Volley(step);
            impacts.Draw(eye,camera,step);
        }
    }
}

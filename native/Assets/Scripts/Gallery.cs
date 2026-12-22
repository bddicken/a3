using System;
using UnityEngine;
using UnityEngine.Rendering.HighDefinition;
using Object=UnityEngine.Object;

namespace Acre
{
    // A display actor has no place in the world snapshot or sound queues.
    // Reuse the running rig, equipment socket and simulation's pose library.
    sealed partial class Actors
    {
        Person exhibit,companion;
        Vessel replica;
        Transform bench;
        float viewing;
        int stage;
        public string Performance=>exhibit?.clip?.name;
        public string Carrying=>exhibit?.cargo;
        public bool HasCompanion=>companion!=null;
        public void ClearDisplay(){exhibit=companion=null;replica=null;bench=null;viewing=0;}
        // A ship on the stand sails on the spot, with a breeze on her quarter.
        public void Exhibit(string kind,Transform parent,int variant){
            var e=new Hull{id=4,kind=kind,team=variant%2,dir=.74f,pace=Hulls[kind].speed,health=1,slide=-1,order="move"};
            replica=Launch(e);
            replica.t.SetParent(parent,false);
            replica.t.localPosition=Vector3.zero;replica.t.localRotation=Quaternion.identity;
            // (on the map she is shown by Sail, once the sea has placed her)
            replica.t.gameObject.SetActive(true);
            Turntable(1.4f,null);
        }
        public Transform ReferenceBuilder(Transform parent,Bounds bounds){
            var e=new Entity{kind="builder",anim="idle",id=2,x=32,z=32};
            var a=companion=Create(e);
            UpdatePerson(e,a);
            a.preview=true;
            a.t.SetParent(parent,false);
            a.t.localPosition=new Vector3(bounds.max.x+.32f,bounds.min.y,Mathf.Max(bounds.min.z,bounds.center.z-.49f));
            a.t.localRotation=Quaternion.Euler(0,-27,0);
            Pose(a,0,0);
            return a.t;
        }
        public void Display(string name,Transform parent,int variant,Simulation rules){
            bool ranked=military.Contains(name);
            var e=new Entity{kind=name,anim="idle",x=32,z=32,id=ranked?variant/2:variant,team=variant%2};
            stage=name=="egg"?2:name=="hatchling"?1:0;
            if(stage!=0){
                var t=Workshop.Node(name,parent,Vector3.zero);
                exhibit=new Person{t=t,kind=name,drake=Dragon(t,e,name),preview=true};
            }else{
                var a=exhibit=Create(e);UpdatePerson(e,a);
                a.preview=true;a.t.localScale=Vector3.one;a.t.SetParent(parent,false);a.t.localPosition=Vector3.zero;
            }
            Turntable(0,rules);
        }
        public void Perform(string clip,string station,float offset,string cargo){
            var a=exhibit;
            if(a?.skin==null)return;
            var next=Find(a.model,!string.IsNullOrEmpty(cargo)&&(clip=="idle"||clip=="walk")?
                CarryAction(cargo,clip=="idle"):Exchange(clip,cargo));
            a.Change(next,.147f);
            a.elapsed=0;
            if(bench)Object.Destroy(bench.gameObject);
            if(!string.IsNullOrEmpty(station)){
                bench=kit.Decor("bench_"+station,a.t,Vector3.back*(offset/3.5f),1f/3.5f);
                bench.localRotation=Quaternion.Euler(0,180,0);
            }
            Equip(a,cargo);
        }
        public void Turntable(float dt,Simulation rules){
            if(companion!=null)Pose(companion,dt,0);
            if(replica!=null&&replica.t){
                Trim(replica,replica.state,dt);
                // Her own heading is the turntable's, so her colours turn with her.
                foreach(var f in replica.flags)f.localRotation=Quaternion.Euler(0,replica.state.dir*Mathf.Rad2Deg,0)*f.rotation;
                foreach(var a in replica.hands)Stand(replica,a,dt,0);
                return;
            }
            if(exhibit==null||!exhibit.t||!exhibit.t.gameObject.activeInHierarchy)return;
            viewing+=dt;
            if(exhibit.drake!=null){
                exhibit.drake.Apply(rules.Portrait(viewing,stage).pose);
            }else if(exhibit.skin){
                if(exhibit.clip.once&&exhibit.elapsed>exhibit.clip.frames/24f+.54f){
                    exhibit.elapsed=0;exhibit.transition=exhibit.mix=.151f;
                    exhibit.outgoing??=new JointPose[exhibit.bones.Length];
                    for(int i=0;i<exhibit.bones.Length;i++)exhibit.outgoing[i].Save(exhibit.bones[i]);
                }
                Pose(exhibit,dt,0);
            }
        }
    }

    public sealed partial class Village
    {
        Transform gallery,carousel,stand;
        Workshop.Wheel[] gears;
        Transform[] gearsAt;
        string displayed;
        int costume;
        float orbitDistance,azimuth,elevation,displayTime;
        bool orbit,panning,pausedDisplay;
        Vector2 pan;
        Light GalleryLight(string name,Vector3 local,Color color,float radius){
            var key=Workshop.Node(name,gallery,local).gameObject.AddComponent<Light>();
            key.type=LightType.Point;key.range=radius;key.color=color;key.shadows=LightShadows.None;
            var data=key.gameObject.AddComponent<HDAdditionalLightData>();
            data.shapeRadius=.74f;data.volumetricDimmer=.12f;
            return key;
        }
        void ShowModel(string key,int variant=0){
            actors.ClearDisplay();
            if(string.IsNullOrEmpty(key)){
                ReleaseBackdrops();
                if(gallery){gallery.gameObject.SetActive(false);Destroy(gallery.gameObject);gallery=null;}
                valley.gameObject.SetActive(true);
                displayed=null;sky.SetTime(day);Aim();return;
            }
            var pair=key.Split(':');if(pair.Length!=2)return;
            string kind=pair[1];
            bool person=pair[0]=="person";
            bool winged=kind=="dragon"||kind=="hatchling",ship=Actors.IsShip(kind);
            bool changing=displayed!=key;
            if(!gallery){
                gallery=Workshop.Node("Map room",transform,Vector3.zero);
                carousel=Workshop.Node("Turntable",gallery,Vector3.zero);
                compass=kit.Decor("windrose",carousel,Vector3.zero);
                stand=kit.Decor("maproom",gallery,Vector3.zero);
                window=GalleryLight("North window",new Vector3(2.81f,3.83f,-3.96f),new Color(.75f,.904f,1),10);
                firelight=GalleryLight("Firelight",new Vector3(-3.83f,1.67f,2.17f),new Color(1,.528f,.163f),10);
                rim=GalleryLight("Cold rim",new Vector3(2.863f,2.64f,3.43f),new Color(.354f,.657f,1),9.422f);
                LightExhibit();
            }
            if(modelMount){modelMount.gameObject.SetActive(false);Destroy(modelMount.gameObject);}
            displayed=key;costume=variant;gears=null;gearsAt=null;
            var mount=modelMount=Workshop.Node("Display",carousel,Vector3.zero);
            // Obtain stand bounds in the model's own axes, before playing its
            // motion. Wings have to be posed before the bounds are measured.
            carousel.localPosition=Vector3.zero;
            carousel.localRotation=Quaternion.identity;
            if(ship)actors.Exhibit(kind,mount,variant);
            else if(person||kind=="catapult"||kind=="ram"||winged||kind=="egg")
                actors.Display(kind,mount,variant,rules);
            else if(pair[0]=="plot")FieldStudy(mount,kind);
            else{
                var asset=pair[0]=="goods"?"load_"+kind:pair[0]=="other"?"camp_"+kind:kind;
                if(variant==1)asset="foe_"+asset;
                var model=kit.Read(asset);
                kit.Decor(asset,mount,Vector3.zero);
                if(model.plants!=null)PlantStudy(mount,model.plants,kind=="ground_water");
                if(kind=="storehouse")kit.Decor("belfry",mount,new Vector3(-.51f,2.25f,.14f),.89f);
                gears=model.spin;
                if(gears!=null){
                    gearsAt=new Transform[gears.Length];
                    for(int i=0;i<gears.Length;i++){
                        var pos=gears[i].at;
                        var wheel=gearsAt[i]=Workshop.Node("Wheel",mount,new Vector3(pos[0],pos[1],-pos[2]));
                        Workshop.Show(wheel,model.parts["wheel"+i]);
                        if(gears[i].aim)wheel.localRotation=Quaternion.Euler(0,152,0);
                    }
                }
            }
            var b=DisplayBounds(mount);
            bool tree=kind.StartsWith("oak",StringComparison.Ordinal)||kind.StartsWith("pine",StringComparison.Ordinal)||
                kind.StartsWith("birch",StringComparison.Ordinal)||kind.StartsWith("poplar",StringComparison.Ordinal)||
                kind.StartsWith("shrub",StringComparison.Ordinal);
            if(desk.figure&&(pair[0]=="building"||tree))b.Encapsulate(DisplayBounds(actors.ReferenceBuilder(mount,b)));
            // Keep room for an animated feather, a raised weapon, and the
            // controls below. A rider's wings pass through a wider arc.
            float width=winged?6.08f:person?4.96f:ship?6.37f:5.414f;
            float height=person?4.053f:winged?4.12f:ship?4.83f:4.52f;
            float scale=Mathf.Min(height/Mathf.Max(.01f,b.size.y),width/Mathf.Max(.01f,b.size.x,b.size.z));
            if(walkLibrary)measuredSize=b.size*scale;
            mount.localScale=Vector3.one*scale;
            mount.localPosition=-b.center*scale+Vector3.up*(b.extents.y*scale+.013f+(winged?.491f:0));
            carousel.localPosition=Vector3.down*(b.extents.y*scale-(person?.339f:.071f)+(winged?.533f:0));
            SetBackdrop(desk.backdrop);
            valley.gameObject.SetActive(false);drag=-1;orbit=panning=false;
            if(changing)CenterModel();
            pausedDisplay=false;displayTime=0;
        }
        static Bounds DisplayBounds(Transform mount){
            var bounds=new Bounds();
            bool first=true;
            foreach(var r in mount.GetComponentsInChildren<Renderer>()){
                Bounds fit=r.bounds;
                if(r is SkinnedMeshRenderer skin){
                    var baked=new Mesh();
                    skin.BakeMesh(baked);
                    baked.RecalculateBounds();
                    var local=baked.bounds;
                    var matrix=skin.transform.localToWorldMatrix;
                    fit=new Bounds(matrix.MultiplyPoint3x4(local.center),Vector3.zero);
                    for(int i=0;i<8;i++){
                        var s=new Vector3((i&1)==0?-1:1,(i&2)==0?-1:1,(i&4)==0?-1:1);
                        fit.Encapsulate(matrix.MultiplyPoint3x4(local.center+Vector3.Scale(local.extents,s)));
                    }
                    Destroy(baked);
                }
                if(first)bounds=fit;else bounds.Encapsulate(fit);
                first=false;
            }
            return bounds;
        }
        Transform modelMount;
        void Browse(int step){desk.browse+=step;paintAt=0;}
        void CenterModel(){
            bool winged=displayed=="other:dragon"||displayed=="other:hatchling",ship=Actors.IsShip(displayed.Substring(displayed.IndexOf(':')+1));
            bool sample=displayed.StartsWith("piece:ground_",StringComparison.Ordinal)||
                displayed.StartsWith("plot:",StringComparison.Ordinal);
            orbitDistance=1;pan=Vector2.zero;
            azimuth=winged?.737f:ship||displayed=="person:horse"?.937f:.458f;
            elevation=displayed.StartsWith("person:",StringComparison.Ordinal)?.142f:
                winged?.298f:ship?.267f:sample?.737f:.372f;
        }
        void PanModel(Vector2 delta){
            float height=2*12.37f*orbitDistance*Mathf.Tan(.5f*view.fieldOfView*Mathf.Deg2Rad);
            pan=Vector2.ClampMagnitude(pan-delta*(height/Screen.height),4.9f);
        }
        void ZoomModel(float amount)=>orbitDistance=Mathf.Clamp(orbitDistance*Mathf.Exp(-amount),.35f,2.7f);
        void DisplayControls(float dt){
            if(Down(KeyCode.Escape)){desk.version++;ShowModel("");return;}
            if(Down(KeyCode.RightArrow)||Down(KeyCode.DownArrow))Browse(1);
            if(Down(KeyCode.LeftArrow)||Down(KeyCode.UpArrow))Browse(-1);
            if(Down(KeyCode.Space)){pausedDisplay=!pausedDisplay;paintAt=0;}
            if(Held(KeyCode.Equals)||Held(KeyCode.KeypadPlus)||Held(KeyCode.Plus))ZoomModel(2*dt);
            if(Held(KeyCode.Minus)||Held(KeyCode.KeypadMinus))ZoomModel(-2*dt);
            if(Down(KeyCode.Home)||Down(KeyCode.Alpha0))CenterModel();
            var mouse=Input.mousePosition;
            if((Input.GetMouseButtonDown(0)||Input.GetMouseButtonDown(1))&&AcreBlocks()==0){
                panning=Input.GetMouseButtonDown(1);orbit=!panning;desk.spin=false;paintAt=0;last=mouse;
            }
            if(!Input.GetMouseButton(0))orbit=false;
            if(!Input.GetMouseButton(1))panning=false;
            if(orbit){azimuth-=(mouse.x-last.x)*.008f;elevation=Mathf.Clamp(elevation+(mouse.y-last.y)*.007f,-.08f,1.44f);}
            if(panning)PanModel(mouse-last);
            last=mouse;
        }
        void GalleryFrame(float dt){
            if(capture!=null&&Time.realtimeSinceStartup>=waitForUI)CheckControls();
            if(capture==null)DisplayControls(dt);
            if(!gallery)return;
            if(!pausedDisplay){
                displayTime+=dt;
                actors.Turntable(dt,rules);
                if(gears!=null)for(int i=0;i<gears.Length;i++)if(!gears[i].aim)Actors.Spin(gearsAt[i],gears[i],dt,displayTime);
            }
            if(desk.spin&&!pausedDisplay&&!orbit&&!panning)azimuth+=dt*.152f;
            if(desk.backdrop==1)DrawBorder();
            carousel.localRotation=Quaternion.Euler(0,azimuth*Mathf.Rad2Deg,0);
            float d=12.37f*orbitDistance;
            view.transform.position=new Vector3(0,Mathf.Sin(elevation),-Mathf.Cos(elevation))*d;
            view.transform.LookAt(Vector3.zero);
            view.transform.position+=view.transform.right*(pan.x-d*.076f)+view.transform.up*pan.y;
            sky.Focus(d);
        }
    }
}

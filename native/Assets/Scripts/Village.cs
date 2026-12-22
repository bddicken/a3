using UnityEngine;
using UnityEngine.SceneManagement;
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;

namespace Acre
{
    public sealed partial class Village : MonoBehaviour
    {
        const float Unit=3.5f;
        readonly List<int> squads=new List<int>();
        Workshop kit;
        Simulation rules;
        Map map;
        Frame frame;
        Land land;
        Landscape world;
        Actors actors;
        Transform valley;
        Atmosphere sky;
        Camera view;
        Soundscape audioBus;
        bool erase,linking,splitting;
        Vector2Int wallFrom;
        readonly List<Vector2Int> wall=new List<Vector2Int>();
        readonly List<bool> wallOk=new List<bool>();
        bool clearCampaign;
        string scenario,next,notice;
        CameraStart cam,goal;
        float focusLift,speed=1,elapsed,saveAt,day=.39f,noticeUntil;
        int selected=-1,group;
        bool menu,title,reset,refresh,goals=true,stash,hide,continued,cycle=true,rich=true;
        Vector3 cursor,click,last;
        int drag=-1,lastTile=-1;
        Entry tool;
        Transform ghost;
        string previewKind;
        bool Road=>tool?.key=="road"||tool?.key=="unroad";
        bool Wall=>tool?.key=="wall"||tool?.key=="palisade";
        bool Removing=>drag==0?erase:tool?.key=="unroad"||Shift;
        bool paintedRoad;
        bool aiming,valid,onSign;
        Pier plan;
        Entity airborne;
        int px,pz;
        string capture,meadow;
        int captureTick;
        double benchmark;
        FrameStudy study;
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void Boot(){
            if(SceneManager.GetActiveScene().name=="Kingsbridge")new GameObject("Axe & Acre").AddComponent<Village>();
        }
        static string Option(string key){
            var args=Environment.GetCommandLineArgs();int i=Array.IndexOf(args,key);
            return i>=0&&i+1<args.Length?args[i+1]:null;
        }
        void Start(){
            // Pace Metal presents against the display. A software timer at
            // 60 Hz can miss several refreshes on a ProMotion display.
            Application.runInBackground=true;
            QualitySettings.vSyncCount=1;
            Application.targetFrameRate=-1;
            kit=new Workshop();rules=new Simulation();audioBus=new Soundscape(gameObject);
            view=new GameObject("Village Camera").AddComponent<Camera>();
            view.tag="MainCamera";view.gameObject.AddComponent<AudioListener>();sky=new Atmosphere(view);
            capture=Option("-acreShots");
            audioBus.enabled=audioBus.music=capture==null;
            string mapName=Option("-acreMap");
            meadow=Option("-acreMeadow");
            RestoreOptions();
            if(FilmStart())return;
            if(capture!=null&&Environment.GetCommandLineArgs().Contains("-acreVerifySound")){
                Time.captureFramerate=60;
                soundTake=new FilmSound();
                audioBus.enabled=audioBus.music=true;
                Debug.Log("Acre sound test enabled at 60 Hz");
            }
            if(meadow!=null){
                audioBus.enabled=audioBus.music=false;Time.captureFramerate=30;
                Load("battle");cycle=false;hide=true;day=.325f;sky.SetTime(day);speed=0;
                var rider=Array.Find(frame.people,e=>e.kind=="knight"&&e.team==1);
                cam.tx=rider.x;cam.tz=rider.z+.27f;cam.pitch=.29f;cam.dist=6.2f;cam.yaw=.48f;
            }
            else if(capture!=null){
                Load("town");
                if(int.TryParse(Option("-acreCheck"),out int from)){captureTick=736;check=from;}
            }
            else if(mapName!=null&&ValidName(mapName))Load(mapName);
            else {
                title=true;
                Load(rules.Missions[Mathf.Clamp(PlayerPrefs.GetInt("LastMission",1)-1,0,rules.Missions.Length-1)]);
                menu=true;
            }
        }
        bool ValidName(string name)=>name=="town"||name=="battle"||name=="siege"||
            Array.IndexOf(rules.Missions,name)>=0;
        void Begin(){
            if(menu&&title&&map.menuCam!=null)cam.yaw=Mathf.Repeat(cam.yaw-goal.yaw+Mathf.PI,Mathf.PI*2)+goal.yaw-Mathf.PI;
            menu=title=restart=clearCampaign=false;
            if(!Campaign||capture!=null)return;
            PlayerPrefs.SetInt("LastMission",int.Parse(scenario.Substring(5)));
            if(frame.clock<1&&!string.IsNullOrEmpty(map.brief)){
                Tell(map.brief.Replace("\n"," "));noticeUntil=Time.unscaledTime+7;
            }
        }
        static string PathFor(string level)=>Path.Combine(Application.persistentDataPath,level+".json");
        bool Campaign=>scenario!=null&&scenario.StartsWith("level");
        bool Ended=>!string.IsNullOrEmpty(frame.lost)||(frame.won&&!continued)||(frame.battleResult!=-2&&!continued);
        int Winner=>!Ended?-2:frame.won?0:frame.battleResult!=-2?frame.battleResult:1;
        void ClearCampaign(){
            if(capture!=null)return;
            clearCampaign=false;
            foreach(var level in map.levels){
                File.Delete(PathFor(level.scenario));File.Delete(PathFor(level.scenario)+".won");
            }
            PlayerPrefs.DeleteKey("LastMission");
            // Discard the active attempt too, so switching cannot recreate the save.
            title=true;next="level1";reset=true;
        }
        public static void WriteSave(string path,string data){
            File.WriteAllText(path+".new",data);
            if(File.Exists(path))File.Replace(path+".new",path,null);else File.Move(path+".new",path);
        }
        void Save(){
            if(!Campaign||capture!=null||frame==null||title)return;
            if(!string.IsNullOrEmpty(frame.lost)){File.Delete(PathFor(scenario));return;}
            string path=PathFor(scenario);
            try {WriteSave(path,rules.Save(MapView()));}
            catch(IOException e){Tell("Could not save this mission.");Debug.LogWarning(e.Message);}
            saveAt=Time.unscaledTime+10;
        }
        void Load(string name){
            signs?.Dispose();signs=null;
            if(scenario!=null){Save();title=false;actors.Dispose();world.Dispose();chalk.Dispose();Destroy(valley.gameObject);}
            if(scenicView!=null){hide=false;scenicView=null;}
            Release();flightZoom=0;ghost=null;previewKind=null;noticeUntil=0;
            scenario=name;next=null;
            string save=Campaign&&!reset&&capture==null&&File.Exists(PathFor(name))?File.ReadAllText(PathFor(name)):null;
            try{map=rules.Start(name,save);}
            catch(InvalidOperationException) when(save!=null){
                File.Move(PathFor(name),PathFor(name)+"."+DateTime.UtcNow.Ticks+".bak");
                save=null;map=rules.Start(name); Tell("Incompatible save backed up. Starting this mission again.");
            }
            if(reset&&Campaign&&capture==null)File.Delete(PathFor(name));
            if(!desk.custom&&capture==null&&meadow==null){
                quality.Reset();
                if((desk.res,desk.terrain,desk.light,desk.aa)!=quality.Current)ApplyGraphics();
            }
            desk.version++;desk.scenario=name;desk.resumed=save!=null;desk.saves=null;paintAt=0;
            valley=Workshop.Node(name,transform,Vector3.zero);valley.localScale=Vector3.one*Unit;
            sky.Climate(map,day);world=new Landscape(kit,valley,map);actors=new Actors(kit,valley,map){Size=desk.size,Sound=audioBus.Local};chalk=new Chalk(valley,map);
            cam=map.cam;goal=JsonUtility.FromJson<CameraStart>(JsonUtility.ToJson(cam));
            audioBus.Enter(cam,scenario,world);
            focusLift=0;frame=null;group=0;speed=1;elapsed=0;menu=stash=reset=continued=false;Cancel();
            saveAt=Time.unscaledTime+10;
            Step(0);
            actors.PrepareResidents();
            continued=frame.won;
            if(!title)Begin();
            Aim();
            Debug.Log($"Acre ready • {scenario} • {frame.buildings.Length} buildings • {frame.people.Length} visible characters");
        }
        void Cancel(){airborne=null;Release();wall.Clear();linking=false;selected=-1;tool=null;squads.Clear();drag=-1;aiming=false;confirm=false;}
        void Tell(string message){notice=message;noticeUntil=Time.unscaledTime+3;}
        void Step(float dt){
            var old=frame;
            frame=rules.Step(dt,selected);
            study?.Mark(FrameStudy.Pass.Rules);
            if(frame.land?.road!=null){land=frame.land;world.Apply(land,frame.buildings);}
            world.Tend(frame);
            study?.Mark(FrameStudy.Pass.Map);
            actors.Apply(frame,study);
            actors.ChartWharves(world.Waterline);
            if(splitting){
                foreach(var s in frame.squads)if(!old.squads.Any(o=>o.id==s.id))squads.Add(s.id);
                splitting=false;
            }
            if(squads.Count>0)squads.RemoveAll(id=>!frame.squads.Any(s=>s.id==id));
            if(!actors.SkipEffects)audioBus.Hear(frame);
            if(frame.message!=old?.message&&!string.IsNullOrEmpty(frame.message))Tell(frame.message);
            if(Campaign&&frame.won&&capture==null&&(!old?.won??true))File.WriteAllText(PathFor(scenario)+".won","1");
            if((frame.won&&old!=null&&!old.won)||(!string.IsNullOrEmpty(frame.lost)&&string.IsNullOrEmpty(old?.lost)))Save();
            if(selected>=0&&frame.info?.actions==null)selected=-1;
            refresh=false;
        }
        void Aim(){
            float cp=Mathf.Cos(cam.pitch),sp=Mathf.Sin(cam.pitch);
            var target=map.At(cam.tx,cam.tz);target.y=Mathf.Max(target.y,0)+focusLift+.49f*Mathf.Clamp01((8-cam.dist)/4);
            bool scenic=scenicView!=null&&cam.pitch<.375f;
            if(scenic&&tracking<0)target.y+=.71f*Mathf.SmoothStep(0,1,Mathf.InverseLerp(.375f,.147f,cam.pitch));
            var eye=target+cam.dist*new Vector3(Mathf.Sin(cam.yaw)*cp,sp,-Mathf.Cos(cam.yaw)*cp);
            if(scenic)eye.y=Mathf.Max(eye.y,Mathf.Max(0,map.Height(eye.x,eye.z))+.384f);
            sky.Focus(cam.dist*Unit);view.transform.position=eye*Unit;view.transform.LookAt(target*Unit);
        }
        static bool Down(KeyCode code)=>Input.GetKeyDown(code);
        static bool Held(KeyCode code)=>Input.GetKey(code);
        static bool Shift=>Held(KeyCode.LeftShift)||Held(KeyCode.RightShift);
        void Tool(Entry item){
            stash=false;Cancel();tool=item;lastTile=-1;
        }
        void Choose(string name){
            if(tool?.key==name){Cancel();return;}
            if(map.groups.Length==0)return;
            if(name=="unroad")Tool(new Entry{key=name,name="Remove road",w=1,h=1,desc="Drag across roads to take them up. Doorsteps stay paved."});
            else if(name=="road")Tool(new Entry{key="road",name="Pave road",w=1,h=1,cost="1 Stone",desc="Drag to plan a road. Shift-drag removes it."});
            else foreach(var g in map.groups)foreach(var e in g.items)if(e.key==name)Tool(e);
        }
        bool Send(Order cmd){
            bool ok=rules.Send(cmd);refresh=true;
            if(!ok){Tell("That order is unavailable.");audioBus.Play("error");return false;}
            if(cmd.op=="move")ConfirmOrder(cmd);
            else audioBus.Play(cmd.op switch{
                "build"=>"place","storm"=>"voice.charge.deep",
                "halt" or "link" or "roost" or "wide" or "narrow" or "refit" or "ashore"=>"voice.yes.deep",
                _=>"click"
            });
            return ok;
        }
        // Are they all ships? Two of the keys mean something else to those.
        bool Afloat=>squads.Count>0&&frame.squads.All(s=>!squads.Contains(s.id)||Actors.IsShip(s.kind));
        // Whether a click there is an order for those chosen: soldiers to go
        // aboard one of our ships, or ships to call at a building of ours.
        bool Suits(int ship,int building)=>squads.Count>0&&rules.Send(new Order{op="suits",ids=squads.ToArray(),target=ship,id=building});
        void Army(string op){
            if(op=="follow"){
                if(squads.Count==1&&frame.squads.Any(s=>s.id==squads[0]&&Loner(s.kind)))
                    Track(squads[0]);
                return;
            }
            if(op=="link"){
                if(linking){linking=false;return;}
                var chosen=frame.squads.Where(s=>!Loner(s.kind)&&squads.Contains(s.id)).Select(s=>s.kind).ToList();
                if(chosen.Distinct().Count()==chosen.Count){
                    linking=frame.squads.Any(s=>!squads.Contains(s.id)&&chosen.Contains(s.kind));
                    Tell(linking?"Choose a squad of the same kind.":"No matching squads to join.");return;
                }
            }
            splitting=op=="split";
            Send(new Order{op=op,ids=squads.ToArray()});
            if(op=="auto")squads.Clear();
        }
        void Pick(int squad,bool add){
            if(linking){
                linking=false;
                var partner=frame.squads.First(s=>s.id==squad);
                if(Loner(partner.kind)||squads.Contains(squad)||!frame.squads.Any(s=>squads.Contains(s.id)&&s.kind==partner.kind))return;
                squads.Insert(0,squad);
                Send(new Order{op="link",ids=squads.ToArray()});
                return;
            }
            if(tracking!=squad||add)Release();
            if(!add)squads.Clear();
            if(!squads.Remove(squad))squads.Add(squad);
            audioBus.Play("click");
            if(squads.Contains(squad))audioBus.Play("voice.hup.deep");
            selected=-1;tool=null;stash=false;
        }
        // A survey may point at a tile without moving the user's mouse.
        Vector3 PointerPixel=>capture!=null&&aiming?view.WorldToScreenPoint(cursor*Unit):Input.mousePosition;
        Entity PickSoldier(){
            if(tool!=null||frame.auto)return null;
            if(airborne!=null||!aiming)return airborne;
            Entity unit=null;
            float best=1;
            var mouse=PointerPixel;
            foreach(var e in frame.people){
                if(e.squad<0||e.anim=="die"||(e.team==0&&!Shift&&squads.Contains(e.squad)))continue;
                if(e.kind=="dragon")continue;
                Vector3 foot=view.WorldToScreenPoint(map.At(e.x,e.z,.108f)*Unit);
                // Level with the camera he is drawn out over the whole picture.
                if(foot.z<=0||Mathf.Abs(foot.x/view.pixelWidth-.5f)>.8f||Mathf.Abs(foot.y/view.pixelHeight-.5f)>.8f)continue;
                float height=e.kind=="scout"||e.kind=="knight"?.86f:e.kind=="ram"||e.kind=="catapult"?.7f:.52f;
                Vector2 axis=view.WorldToScreenPoint(map.At(e.x,e.z,desk.size*height)*Unit)-foot;
                Vector2 offset=mouse-foot;
                float along=Mathf.Clamp01(Vector2.Dot(axis,offset)/Mathf.Max(.00001f,axis.sqrMagnitude));
                float reach=Mathf.Max(22,axis.magnitude*.34f)*(e.team!=0?1.2f:squads.Count>0&&!linking?.7f:1.1f);
                float d=(offset-axis*along).magnitude/reach;
                if(d<best){unit=e;best=d;}
            }
            foreach(var s in frame.ships){
                if(s.squad<0||s.deadT>0||s.slide>=0||(s.team==0&&!Shift&&squads.Contains(s.squad)))continue;
                float d=actors.HitShip(s,view,mouse);
                if(d<best){unit=Mark(s);best=d;}
            }
            return unit;
        }
        static Entity Mark(Hull s)=>s==null?null:new Entity{kind=s.kind,id=s.id,team=s.team,squad=s.squad,x=s.x,z=s.z,dir=s.dir,health=s.health,flyY=.7f};
        Entity UnderPointer(){
            if(Physics.Raycast(view.ScreenPointToRay(PointerPixel),out var hit,1000,1<<2)){
                int id=hit.collider.GetComponent<Actors.Site>().id;
                return Array.Find(frame.buildings,e=>e.id==id);
            }
            return Array.Find(frame.buildings,e=>Moorings(e)||e.progress<1&&Mathf.Abs(e.x-cursor.x)<e.w*.5f&&Mathf.Abs(e.z+cursor.z)<e.h*.5f);
        }
        // A jetty and a slipway count as the building they belong to.
        bool Moorings(Entity e){
            var p=e.pier;
            if(p==null||p.x0==0&&p.x1==0)return false;
            float sn=Mathf.Sin(p.dir),cs=Mathf.Cos(p.dir);
            bool On(float x,float z,float len,float half){
                float dx=cursor.x-x,dz=-cursor.z-z,along=dx*sn+dz*cs;
                return along>-.3f&&along<len&&Mathf.Abs(dx*cs-dz*sn)<half;
            }
            return On(p.x0,p.z0,new Vector2(p.x1-p.x0,p.z1-p.z0).magnitude+.2f,.6f)||p.slip&&On(p.sx,p.sz,5.4f,1);
        }
        // Where the pointer is on the map. The sea is a pane over its own
        // floor, and what is meant is the place on the water.
        bool Ground(Vector3 mouse,out Vector3 point){
            var ray=view.ScreenPointToRay(mouse);
            bool ok=Physics.Raycast(ray,out var hit,1000);
            point=hit.point/Unit;
            if((!ok||point.y<0)&&new Plane(Vector3.up,0).Raycast(ray,out float d)){
                var p=ray.GetPoint(d)/Unit;
                if(p.x>=0&&p.x<64&&p.z<=0&&p.z>-64){point=p;ok=true;}
            }
            return ok;
        }
        bool Wet(Vector3 p){
            int x=Mathf.FloorToInt(p.x),z=Mathf.FloorToInt(-p.z);
            return x<0||z<0||x>=64||z>=64||map.ground[z*64+x]==2;
        }
        void Click(bool right) {
            if(!aiming&&airborne==null)return;
            var unit=PickSoldier();
            var b=aiming?UnderPointer():null;
            bool aboard=unit!=null&&unit.team==0&&!right&&!linking&&!Shift&&Suits(unit.squad,-1);
            if(unit!=null&&unit.team==0&&!right&&!aboard&&!frame.auto){
                Pick(unit.squad,Shift);return;
            }
            if(linking){linking=false;return;}
            if(!aiming&&!aboard&&unit?.team!=1)return;
            if(!right&&unit==null&&b!=null&&b.team==0&&!Suits(-1,b.id))squads.Clear();
            if(squads.Count!=0){
                Send(new Order{op="move",x=cursor.x,z=-cursor.z,id=unit==null?b?.id??-1:-1,target=unit?.squad??-1,ids=squads.ToArray(),shift=Shift});
            }else if(!right) {
                if(b!=null&&selected!=b.id){
                    audioBus.Play("click");
                    if(b.active)audioBus.Play(b.kind=="barracks"?"voice.hup":"voice.hm");
                }
                selected=b?.id??-1;confirm=false;refresh=true;
                stash=b?.kind=="storehouse"&&b.team==0&&b.progress>=1;
            }
        }
        void PaintRoad(){
            int x=lastTile<0?px:lastTile%64,z=lastTile<0?pz:lastTile/64;
            bool any=false;
            for(int guard=0;guard<200;guard++){
                bool accepted=rules.Send(new Order{op=erase?"erase":"road",x=x,z=z});
                any|=accepted;
                if(x==px&&z==pz){paintedRoad=accepted;break;}
                if(Math.Abs(px-x)>=Math.Abs(pz-z))x+=Math.Sign(px-x);else z+=Math.Sign(pz-z);
            }
            if(any){refresh=true;audioBus.Play("roadPlan");}
            lastTile=pz*64+px;
        }
        void PlanWall(){
            if(wall.Count>0&&wall[wall.Count-1]==new Vector2Int(px,pz))return;
            wall.Clear();wallOk.Clear();
            int x=wallFrom.x,z=wallFrom.y,dx=Math.Abs(px-x),dz=Math.Abs(pz-z);
            int sx=x<px?1:-1,sz=z<pz?1:-1,error=dx-dz;
            for(int i=0;i<110;i++){
                wall.Add(new Vector2Int(x,z));
                wallOk.Add(rules.Send(new Order{op=erase?"wallCheck":"check",key=tool.key,x=x,z=z}));
                if(x==px&&z==pz)break;
                int e=2*error;
                if(e> -dz){error-=dz;x+=sx;}
                if(e<dx){error+=dx;z+=sz;}
            }
        }
        void Preview(){
            // A tile just painted under a held pointer now fails roadCheck.
            // Leave the successful marker until the pointer moves or changes tool.
            if(!Road||!aiming||lastTile!=pz*64+px||Removing!=erase)paintedRoad=false;
            world.PlaceGuide(aiming&&!hide&&!menu&&!Ended&&wall.Count==0?tool:null,
                px,pz,valid||paintedRoad,(Road||Wall)&&Removing,Road);
            if(!aiming||tool==null||Road||Wall||menu||Ended){
                if(ghost)ghost.gameObject.SetActive(false);
                plan=null;return;
            }
            if(previewKind!=tool.key){
                if(ghost)Destroy(ghost.gameObject);
                previewKind=tool.key;
                ghost=kit.Decor(tool.key,valley,Vector3.zero);
                var mr=ghost.GetComponent<MeshRenderer>();
                mr.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
            }
            ghost.gameObject.SetActive(valid);
            plan=valid&&tool.key=="shipyard"?rules.Berth(tool.key,px,pz):null;
            ghost.localPosition=map.At(px+tool.w*.5f,pz+tool.h*.5f,.044f);
        }
        // Use a single snapped origin for the preview, the rules and the click.
        void PointOnMap(Vector3 place){
            cursor=place;aiming=true;
            px=Mathf.FloorToInt(cursor.x)-(tool?.w??1)/2;
            pz=Mathf.FloorToInt(-cursor.z)-(tool?.h??1)/2;
            if(tool==null)return;
            valid=rules.Send(new Order{
                op=Road?"roadCheck":Wall&&Removing?"wallCheck":"check",
                key=tool.key,x=px,z=pz,shift=Road?Removing:Shift
            });
        }
        void Mouse(){
            var m=Input.mousePosition;
            var delta=m-last;last=m;
            bool blocked=OverHud(m);
            if(!blocked&&!attached&&Input.mouseScrollDelta.y!=0)Zoom(Input.mouseScrollDelta.y*.09f,true);
            aiming=false;
            airborne=null;
            if(!blocked&&tool==null&&!frame.auto){
                float best=1;
                foreach(var e in frame.people){
                    if(e.kind!="dragon"||e.squad<0||e.anim=="die"||(!Shift&&e.team==0&&squads.Contains(e.squad)))continue;
                    float d=actors.HitDragon(e,view,m);
                    if(d<best){best=d;airborne=e;}
                }
                if(airborne!=null)cursor=new Vector3(airborne.x,airborne.flyY,-airborne.z);
            }
            if(!blocked&&Ground(m,out var place))PointOnMap(place);
            for(int button=0;button<2;button++)if(Input.GetMouseButtonDown(button)&&!blocked){
                if(button==0){erase=tool?.key=="unroad"||Shift;wallFrom=new Vector2Int(px,pz);}
                click=m;drag=button;lastTile=-1;
            }
            if(drag<0)return;
            bool moved=Vector3.Distance(click,m)>4;
            if(drag==0&&tool!=null&&aiming){
                if(Road){
                    if(px>=0&&pz>=0&&px<64&&pz<64&&lastTile!=pz*64+px)PaintRoad();
                }else if(Wall)PlanWall();
                else if(Input.GetMouseButtonUp(0)){
                    if(valid&&Send(new Order{op="build",key=tool.key,x=px,z=pz})){
                        if(!Shift)Cancel();
                        selected=rules.LastBuilding;refresh=true;
                    }else audioBus.Play("error");
                    drag=-1;return;
                }
            }else if(drag==1&&moved) {
                Orbit(-delta.x*.006f);Tilt(delta.y*.005f);
            }else if(drag==0&&moved&&tool==null) {
                var grip=map.At(cam.tx,cam.tz);grip.y=Mathf.Max(grip.y,0);
                var plane=new Plane(Vector3.up,grip*Unit);
                var a=view.ScreenPointToRay(m);var b=view.ScreenPointToRay(m-delta);
                if(plane.Raycast(a,out float da)&&plane.Raycast(b,out float db)){
                    Release();
                    var d=(b.GetPoint(db)-a.GetPoint(da))/Unit;
                    goal.tx+=d.x;goal.tz-=d.z;
                }
            }
            if(drag>=0&&Input.GetMouseButtonUp(drag)){
                if(drag==0&&wall.Count>0&&tool!=null){
                    bool placed=false;
                    for(int i=0;i<wall.Count;i++)if(wallOk[i])
                        placed|=rules.Send(new Order{op=erase?"unwall":"build",key=tool.key,x=wall[i].x,z=wall[i].y});
                    audioBus.Play(placed?"place":"error");refresh=true;wall.Clear();
                }else if(!moved&&!blocked&&tool==null)Click(drag==1);
                drag=-1;
            }
        }
        // A lower eye when composing a picture on an open map. Keep the
        // ordinary camera limit on maps that use the shroud.
        CameraStart scenicView;
        void Tilt(float amount){
            float low=land.seen.Length>0?.495f:scenicView!=null?.118f:.375f;
            goal.pitch=Mathf.Clamp(goal.pitch+amount,low,1.075f);
        }
        void ToggleInterface(){
            hide=!hide;
            var ordinary=beforeFlight??goal;
            if(hide){
                if(land.seen.Length==0)
                    scenicView=new CameraStart{yaw=ordinary.yaw,pitch=ordinary.pitch};
            }else if(scenicView!=null){
                ordinary.pitch=scenicView.pitch;ordinary.yaw=scenicView.yaw;
                if(beforeFlight!=null)goal.pitch=Mathf.Max(.375f,goal.pitch);
                scenicView=null;
            }
        }
        void Controls(float dt) {
            if(Down(KeyCode.F1))ToggleInterface();
            if(Down(KeyCode.Escape)){if(menu)BackFromMenu();else if(stash){stash=false;Cancel();}else if(linking)linking=false;else Cancel();}
            if(Down(KeyCode.M))ToggleMenu();
            if(menu&&title&&map.menuCam!=null){
                if(!onSign){onSign=true;cam=JsonUtility.FromJson<CameraStart>(JsonUtility.ToJson(map.menuCam));}
                cam.yaw+=dt*.02f;
            }
            if(menu||Ended)return;
            onSign=false;
            if(Down(KeyCode.Home)||Down(KeyCode.Alpha0))Home();
            if(Held(KeyCode.Equals)||Held(KeyCode.KeypadPlus)||Held(KeyCode.Plus))Zoom(2*dt,false);
            if(Held(KeyCode.Minus)||Held(KeyCode.KeypadMinus))Zoom(-2*dt,false);
            if(Down(KeyCode.Space))speed=speed==0?1:0;
            if(Down(KeyCode.R))Choose("road");if(Down(KeyCode.V))Choose("wall");
            if(frame.squads.Length>0&&!frame.auto){
                if(Down(KeyCode.F)){
                    // The army; then the fleet, once the army is chosen or if there is none.
                    var army=frame.squads.Where(s=>!Actors.IsShip(s.kind)).Select(s=>s.id).ToList();
                    var navy=frame.squads.Where(s=>Actors.IsShip(s.kind)).Select(s=>s.id).ToList();
                    bool had=squads.Count==army.Count&&army.All(squads.Contains);
                    Cancel();squads.AddRange(navy.Count>0&&had?navy:army);
                }
                if(Down(KeyCode.Tab))Pick(frame.squads[(Array.FindIndex(frame.squads,s=>squads.Contains(s.id))+1)%frame.squads.Length].id,false);
                for(int i=0;i<Mathf.Min(frame.squads.Length,9);i++)if(Down(KeyCode.Alpha1+i))Pick(frame.squads[i].id,Shift);
            }
            if(squads.Count>0){
                bool sea=Afloat;
                if(Down(KeyCode.G))Army(sea?"refit":"roost");if(Down(KeyCode.Y))Army("follow");
                if(Down(KeyCode.H))Army("halt");if(Down(KeyCode.C))Army("storm");
                if(Down(KeyCode.X))Army("split");if(Down(KeyCode.L))Army(sea?"ashore":"link");
                if(Down(KeyCode.LeftBracket))Army("narrow");if(Down(KeyCode.RightBracket))Army("wide");
            }
            float dx=(Held(KeyCode.D)||Held(KeyCode.RightArrow)?1:0)-(Held(KeyCode.A)||Held(KeyCode.LeftArrow)?1:0);
            float dz=(Held(KeyCode.W)||Held(KeyCode.UpArrow)?1:0)-(Held(KeyCode.S)||Held(KeyCode.DownArrow)?1:0);
            float step=cam.dist*.9f*dt,s=Mathf.Sin(cam.yaw),c=Mathf.Cos(cam.yaw);
            goal.tx+=(dx*c-dz*s)*step;goal.tz-=(dx*s+dz*c)*step;
            Orbit(dt*1.6f*((Held(KeyCode.E)?1:0)-(Held(KeyCode.Q)?1:0)));
            Mouse();
            if(dx!=0||dz!=0)Release();
            Glide(dt);
        }
        void Glide(float dt){
            Follow(dt);
            float k=1-Mathf.Exp(-14*dt);
            cam.tx=Mathf.Lerp(cam.tx,goal.tx=Mathf.Clamp(goal.tx,0,64),k);
            cam.tz=Mathf.Lerp(cam.tz,goal.tz=Mathf.Clamp(goal.tz,0,64),k);
            if(tracking<0)goal.yaw=scenicView==null?Mathf.Clamp(goal.yaw,-.7854f,.7854f):Wrap(goal.yaw);
            cam.yaw=Wrap(cam.yaw+Wrap(goal.yaw-cam.yaw)*(tracking>=0?1-Mathf.Exp(-5*dt):k));
            cam.pitch=Mathf.Lerp(cam.pitch,goal.pitch,k);cam.dist=Mathf.Lerp(cam.dist,goal.dist+flightZoom,k);
        }
        void Update(){
            if(frame==null)return;
            study?.Mark(FrameStudy.Pass.Other);
            if(film!=null)PositionFilm();else if(meadow==null)ReadInterface();
            if(next!=null)Load(next);
            float dt=film!=null?1f/Time.captureFramerate:Mathf.Min(Time.unscaledDeltaTime,.1f);
            AdaptQuality(Time.unscaledDeltaTime);
            if(gallery){GalleryFrame(dt);PaintInterface();soundTake?.Mix(false);return;}
            if(capture==null&&meadow==null)Controls(dt);
            else if(captureTick>735)Glide(dt);
            Preview();
            float step=menu||Ended||(film!=null&&filmTick<0)?0:dt*speed;
            audioBus.Listen(cam);
            elapsed+=step;
            if(elapsed>=2){rules.Refresh();elapsed=0;}
            study?.Mark(FrameStudy.Pass.Input);
            if(step>0||refresh)Step(step);
            study?.Mark(FrameStudy.Pass.Apply);
            if(cycle&&step>0){day=(day+step/720)%1;if(Time.frameCount%12==0)sky.SetTime(day);}
            audioBus.Mix(dt,step>0,map,land,frame,menu,tracking>=0,Winner);
            Aim();
            var eye=view.transform.position/Unit;
            float animation=Ended&&!menu?dt:step;
            study?.Mark(FrameStudy.Pass.Audio);
            actors.Result(Winner,animation,rules,eye);
            actors.Draw(eye,animation,view);
            BattleOverlay();
            study?.Mark(FrameStudy.Pass.Actors);
            world.Draw(eye,frame.time,view,rich,desk.terrain,cam.dist);
            Seamarks();
            study?.Mark(FrameStudy.Pass.Scenery);
            if(Campaign&&!Ended&&Time.unscaledTime>saveAt)Save();
            if(meadow!=null){
                if(++captureTick>24&&captureTick<=144)ScreenCapture.CaptureScreenshot(Path.Combine(meadow,(captureTick-25).ToString("D3")+".png"));
                if(captureTick>148)Application.Quit();
            }
            if(film!=null)RecordFilm();
            else if(capture!=null){
                soundTake?.Mix(false);study?.Mark(FrameStudy.Pass.Mix);
                Survey();
            }
            PaintInterface();
            study?.Mark(FrameStudy.Pass.Interface);
        }
        void Survey() {
            if(captureTick==1&&attached&&!painted)return;
            if(captureTick>=2&&!attached){Debug.LogError("Acre verification lost the control layer");Application.Quit(1);return;}
            if(Time.realtimeSinceStartup<waitForUI)return;
            if(captureTick>735){
                if(painted||Time.realtimeSinceStartup>16){
                    if(check>=200)CheckPlacement();else CheckControls();
                }
                return;
            }
            if(++captureTick==14)Shot("overview.png");
            if(captureTick==2||captureTick==116||captureTick==176||captureTick==182||captureTick==258||
               captureTick==275||captureTick==307)waitForUI=Time.realtimeSinceStartup+.36f;
            if(captureTick==168||captureTick==297)waitForUI=Time.realtimeSinceStartup+1.55f;
            if(captureTick==19){
                hide=true;cycle=false;
                cam.tx=30.5f;cam.tz=33.55f;cam.pitch=.375f;cam.dist=7.6f;cam.yaw=.29f;
            }
            if(captureTick==31)Shot("market.png");
            if(captureTick==36) {
                var p=Array.Find(frame.people,u=>u.kind=="carrier"&&Mathf.Cos(u.dir)>.7f)??frame.people[0];
                cam.tx=p.x+p.ox;cam.tz=p.z+p.oz;cam.dist=4.6f;cam.pitch=.36f;cam.yaw=.18f;speed=0;
            }
            if(captureTick==48)Shot("figure.png");
            if(captureTick==54){cam.tx=33;cam.tz=20;cam.dist=32;cam.pitch=.44f;sky.SetTime(.47f);}
            if(captureTick==68)Shot("keep.png");
            if(captureTick==75){cam.tx=25;cam.tz=45;cam.dist=17;cam.pitch=.47f;sky.SetTime(.29f);}
            if(captureTick==90)Shot("lake.png");
            if(captureTick==96){cam.tx=41;cam.tz=33;cam.dist=13;cam.pitch=.46f;sky.SetTime(.67f);}
            if(captureTick==110)Shot("night.png");
            if(captureTick==115){Load("battle");hide=false;cycle=false;day=.325f;sky.SetTime(day);speed=0;}
            if(captureTick==125)Shot("army.png");
            if(captureTick==130){
                var rider=Array.Find(frame.people,e=>e.kind=="knight"&&e.team==1);
                cam.tx=rider.x;cam.tz=rider.z+.27f;cam.pitch=.29f;cam.dist=6.2f;cam.yaw=.48f;hide=true;
            }
            if(captureTick==143)Shot("knight.png");
            if(captureTick==148){Load("level7");cam.tx=11.5f;cam.tz=40.5f;focusLift=2.28f;cam.dist=21;cam.pitch=.34f;cam.yaw=.06f;hide=true;speed=0;}
            if(captureTick==161)Shot("ship.png");
            if(captureTick==167){Load("level1");hide=false;speed=1;menu=true;title=true;}
            if(captureTick==173)Shot("campaign.png");
            if(captureTick==175)Begin();
            if(captureTick==180)Shot("hearth.png");
            if(captureTick==181){
                Choose("woodcutter");
                for(int z=32;z<44&&!valid;z++)for(int x=27;x<42;x++){
                    if(!rules.Send(new Order{op="check",key=tool.key,x=x,z=z}))continue;
                    px=x;pz=z;valid=aiming=true;break;
                }
            }
            if(captureTick==185)Shot("plan.png");
            if(captureTick==186){
                if(!valid||!Send(new Order{op="build",key=tool.key,x=px,z=pz}))throw new Exception("Native construction command");
                Cancel();selected=rules.LastBuilding;
                Step(0);
                if(frame.info?.name==null)throw new Exception("Site details");
            }
            if(captureTick>=188&&captureTick<=248&&(captureTick-188)%6==0)Load("level"+(2+(captureTick-188)/6));
            if(captureTick==254)Load("level13");
            if(captureTick==263)Shot("blackkeep.png");
            if(captureTick==270){Load("siege");Army("auto");}
            if(captureTick==282)Shot("siege.png");
            if(captureTick==283){
                var fort=frame.buildings.First(e=>e.team==1&&e.kind=="gate");
                cam.tx=fort.x;cam.tz=fort.z;cam.dist=14;cam.pitch=.44f;cam.yaw=.235f;
                focusLift=1;hide=true;
            }
            if(captureTick==289)Shot("gate.png");
            if(captureTick==290){Load("town");hide=false;cycle=false;day=.395f;sky.SetTime(day);}
            if(captureTick==296)menu=true;
            if(captureTick==302)Shot("menu.png");
            if(captureTick==305){menu=false;selected=frame.buildings.First(b=>b.kind=="barracks").id;refresh=true;}
            if(captureTick==315)Shot("recruit.png");
            if(captureTick==320)Cancel();
            study?.Next();
            if(captureTick==330||captureTick==470||captureTick==615){
                study=new FrameStudy();
                benchmark=Time.realtimeSinceStartupAsDouble;
            }
            if(captureTick==450||captureTick==590||captureTick==735){study.Report();study=null;}
            if(captureTick==450) {
                Debug.Log($"Acre overview {Screen.width} x {Screen.height}: {120/(Time.realtimeSinceStartupAsDouble-benchmark):F1} FPS");
                sky.Quality(rich=false);
            }
            if(captureTick==590){
                Debug.Log($"Acre performance {Screen.width} x {Screen.height}: {120/(Time.realtimeSinceStartupAsDouble-benchmark):F1} FPS");
                Load("battle");sky.Quality(rich=true);Army("auto");speed=4;
                for(int i=0;i<70;i++)Step(.2f);
            }
            if(captureTick==660)Shot("clash.png");
            if(captureTick==735){
                soundTake?.CheckPlayback();
                Debug.Log($"Acre battle {Screen.width} x {Screen.height}: {120/(Time.realtimeSinceStartupAsDouble-benchmark):F1} FPS");
                Load("battle");speed=0;waitForUI=Time.realtimeSinceStartup+.5f;
            }
        }
        void OnApplicationFocus(bool focused){if(!focused&&frame!=null){drag=-1;wall.Clear();Save();StoreOptions();}}
        void OnApplicationQuit(){if(frame!=null){Save();StoreOptions();}}
        void OnDestroy(){soundTake?.Dispose();if(attached)AcreClose();ReleaseBackdrops();signs?.Dispose();actors?.Dispose();world?.Dispose();chalk?.Dispose();kit?.Dispose();rules?.Dispose();}
    }
}

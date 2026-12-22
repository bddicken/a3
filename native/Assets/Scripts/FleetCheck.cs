using System;
using System.Linq;
using UnityEngine;

namespace Acre
{
    public sealed partial class Village
    {
        // The control checks that have to do with ships, from the slip to the
        // enemy's beach. They come after the others; `-acreCheck 100` starts here.
        void CheckFleet(int step,Action<bool,string> require,Action<string> press){
            Hull Ship(string kind,int team=0)=>frame.ships.First(s=>s.kind==kind&&s.team==team&&s.deadT<=0);
            // Her hull, her masts and her crew, and not a bare turntable.
            bool OnTheStand()=>modelMount.GetComponentsInChildren<Renderer>().Length>5&&DisplayBounds(modelMount).size.y>1;
            // Run the clock, fast as a rule, until the ships have done what they
            // were told. (A busy Mac draws few frames, and each is 1/60 s here.)
            void Await(string what,Func<bool> done,float rate=8){
                speed=rate;waitingFor=what;settled=done;controlDeadline=Time.realtimeSinceStartup+60;
            }
            void Point(float x,float z,float height=0){
                cursor=new Vector3(x,height,-z);aiming=true;
                goal.tx=cam.tx=x-4;goal.tz=cam.tz=z;goal.dist=cam.dist=24;
            }
            switch(step){
                case 100:
                    // The first thing that is asked for: a shipyard, with its
                    // jetty and its slip planned out on the water.
                    Load("level15");speed=0;day=.36f;cycle=false;sky.SetTime(day);waitForUI+=.86f;
                    Choose("shipyard");valid=false;
                    for(int z=8;z<56&&!valid;z++)for(int x=8;x<56&&!valid;x++)
                        if(rules.Send(new Order{op="check",key=tool.key,x=x,z=z})&&rules.Berth(tool.key,x,z).slip){px=x;pz=z;valid=aiming=true;}
                    goal.tx=cam.tx=px+3;goal.tz=cam.tz=pz+2;goal.dist=cam.dist=21;break;
                case 101:
                    require(valid&&plan!=null&&plan.slip,"plan a shipyard");Shot("yard-plan.png");
                    require(Send(new Order{op="build",key=tool.key,x=px,z=pz}),"build a shipyard");
                    Cancel();selected=rules.LastBuilding;aiming=false;refresh=true;break;
                case 102:
                    require(frame.info?.name=="Shipyard"&&frame.buildings.First(b=>b.id==selected).pier.slip,"shipyard site");
                    Load("level16");speed=0;day=.36f;cycle=false;sky.SetTime(day);waitForUI+=.86f;
                    selected=frame.buildings.First(b=>b.kind=="shipyard"&&b.team==0).id;refresh=true;break;
                case 103:Shot("shipyard.png");press("#info [data-act=ship][data-arg=cutter]");break;
                case 104:
                    require(frame.buildings.First(b=>b.id==selected).making=="cutter","lay down a cutter");
                    press($"#bt-roster [data-squad='{Ship("cutter").squad}']");break;
                case 105:{
                    var cutter=Ship("cutter");
                    require(squads.Count==1&&squads[0]==cutter.squad&&Afloat,"choose a ship");
                    var p=view.WorldToScreenPoint(new Vector3(cutter.x,.5f,-cutter.z)*Unit);
                    require(actors.HitShip(cutter,view,p)<.5f,"pick a ship");
                    Point(cutter.x+13,cutter.z-2);break;
                }
                case 106:
                    require(desk.pointer.visible&&desk.pointer.wet&&desk.pointer.id==-1&&MapCursor()=="march","point at open water");
                    Click(false);aiming=false;
                    Await("get under way",()=>Ship("cutter").course.Length>1&&Ship("cutter").pace>1.6f,1);break;
                case 107:{
                    // Time the sea with the shore, the fleet and its wakes in view.
                    Shot("helm.png");
                    int n=0;
                    Await("a hundred and twenty frames at sea",()=>{
                        if(study==null){study=new FrameStudy();benchmark=Time.realtimeSinceStartupAsDouble;return false;}
                        study.Next();
                        if(++n<120)return false;
                        study.Report();study=null;
                        Debug.Log($"Acre sea {Screen.width} x {Screen.height}: {120/(Time.realtimeSinceStartupAsDouble-benchmark):F1} FPS");
                        return true;
                    },1);
                    goal.dist=cam.dist=38;break;
                }
                case 108:press("[data-order=follow]");waitForUI+=.8f;break;
                case 109:{
                    require(tracking==Ship("cutter").squad,"follow a ship");
                    Release();
                    var flagship=Ship("galleon",1);Point(flagship.x,flagship.z,.6f);waitForUI+=.3f;break;
                }
                case 110:
                    require(desk.pointer.visible&&desk.pointer.enemy&&desk.pointer.id==Ship("galleon",1).squad&&MapCursor()=="attack","point at the flagship");
                    Shot("flagship.png");Click(false);aiming=false;break;
                case 111:
                    require(attacked.Contains(Ship("galleon",1).squad),"attack the flagship");
                    press("[data-order=refit]");break;
                case 112:{
                    Cancel();speed=0;
                    foreach(var s in frame.squads.Where(s=>!Actors.IsShip(s.kind)).Take(2))squads.Add(s.id);
                    var cog=Ship("cog");
                    require(!Afloat&&Suits(cog.squad,-1)&&!Suits(Ship("cutter").squad,-1),"room aboard");
                    Point(cog.x,cog.z,.5f);waitForUI+=.3f;break;
                }
                case 113:
                    require(desk.pointer.visible&&!desk.pointer.enemy&&desk.pointer.id==Ship("cog").squad&&MapCursor()=="hand","point at a ship of ours");
                    Shot("aboard.png");Click(false);aiming=false;
                    Await("embark",()=>Ship("cog").order!="board"&&Ship("cog").crew.Length>0);break;
                case 114:
                    // (in a mission the roster is up while anybody is chosen)
                    speed=0;Cancel();squads.Add(Ship("cutter").squad);press($"#bt-roster [data-squad='{Ship("cog").squad}']");
                    goal.tx=cam.tx=Ship("cog").x+3;goal.tz=cam.tz=Ship("cog").z;goal.dist=cam.dist=20;break;
                case 115:
                    require(squads.Count==1&&squads[0]==Ship("cog").squad,"choose the cog");
                    stockBefore=Ship("cog").crew.Length;Shot("laden.png");press("[data-order=ashore]");
                    Await("land",()=>Ship("cog").crew.Length==0);break;
                case 116:
                    speed=0;
                    require(stockBefore>10,"carry a company");
                    require(Suits(-1,frame.buildings.First(b=>b.kind=="quay"&&b.team==0).id),"a quay suits a cog");
                    Debug.Log("Acre fleet passed");
                    // And two of them on the stand in the map room.
                    Load("level1");menu=true;waitForUI+=1.4f;break;
                case 117:press("#menu a[href*=assets]");break;
                case 118:require(gallery!=null,"gallery");press("[data-model='other:cog']");break;
                case 119:require(displayed=="other:cog"&&OnTheStand(),"cog model");Shot("cog.png");press("[data-model='other:galleon']");break;
                case 120:require(displayed=="other:galleon"&&OnTheStand(),"galleon model");Shot("galleon.png");press("[data-look='1']");break;
                case 121:
                    require(costume==1&&OnTheStand(),"red galleon");Shot("crimson.png");
                    Debug.Log("Acre controls passed");Application.Quit();break;
            }
        }
    }
}

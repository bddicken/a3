using System;
using System.Linq;
using System.Runtime.InteropServices;
using UnityEngine;
namespace Acre
{
    public sealed partial class Village
    {
        // Exercise the shipped control handlers. Only entered by -acreShots.
        float waitForUI;
        [DllImport(InterfaceLibrary)] static extern int AcreTestZoom(int sample);
        int check=-5,stockBefore;
        float controlDeadline,exhibitClock,exhibitDay;
        Order testedControl;
        int visited;
        Vector3 measuredSize;
        readonly bool walkLibrary=Environment.GetCommandLineArgs().Contains("-acreLibrary");
        static readonly string[] proofs={"B-06","B-40","V-01","D-02","T-07","T-09","T-16","R-04","G-01",
            "G-02","G-03","G-04","P-01","P-25","C-26","E-01","E-02","E-03","E-04","M-02","M-11","N-01","N-09"};
        Func<bool> settled;
        string waitingFor;
        void CheckControls(){
            if(!painted){Debug.LogError("Acre verification failed: interface unavailable");Application.Quit(1);return;}
            void Require(bool ok,string label){
                if(!ok)throw new InvalidOperationException("Control check failed "+label);
            }
            try{
                // The capture clock advances by 1/60 per rendered frame.
                // WebKit sends events on wall time. Wait for the acknowledgement
                // and the actual camera movement, with a bounded timeout.
                float now=Time.realtimeSinceStartup;
                if(!string.IsNullOrEmpty(desk.probe)&&now<controlDeadline)return;
                Require(string.IsNullOrEmpty(desk.probe),desk.probe);
                if(settled!=null&&!settled()){
                    if(now<controlDeadline)return;
                    throw new InvalidOperationException("Control check timed out: "+waitingFor);
                }
                settled=null;controlDeadline=now+5;
                void Await(string label,Func<bool> condition){waitingFor=label;settled=condition;}
                void Press(string selector,int value=0,string text=""){
                    desk.probeId++;desk.probe=selector;desk.probeValue=value;desk.probeText=text;paintAt=0;
                }
                waitForUI=Time.realtimeSinceStartup+.32f;
                if(walkLibrary&&check==31&&visited>=0){
                    if(visited>0){
                        string id=testedControl.key;
                        Require(displayed==testedControl.other&&costume==testedControl.target,"open "+id);
                        // Use the posed bounds measured in model space. A second
                        // BakeMesh on the enlarged mount bakes the scale twice.
                        Require(measuredSize.magnitude>1&&measuredSize.magnitude<11,"size of "+id+" "+measuredSize);
                        Require(modelMount.GetComponentsInChildren<Renderer>().Any(r=>r.enabled&&r.sharedMaterial),"renderers "+id);
                        if(proofs.Contains(id))Shot("model-"+id+".png");
                        if(visited==testedControl.id){
                            Require(visited>=177,"complete register");
                            Debug.Log("Acre library passed "+visited);
                            visited=-1;return;
                        }
                    }
                    Press("#register button:nth-of-type("+(++visited)+")");
                    waitForUI=now+.116f;
                    return;
                }
                switch(check++){
                    case -5:
                        foreach(var name in new[]{"point","hand","grab","grabbing","build","attack","march"})
                            Require(AcrePointer(name,0)==1,"load pointer "+name);
                        Debug.Log("Acre pointers ready");
                        float pitch=goal.pitch,yaw=goal.yaw;
                        ToggleInterface();Tilt(-2);Orbit(2.63f);
                        Require(goal.pitch<.2f&&MapView().pitch==pitch&&MapView().yaw==yaw,"low view stays out of saves");
                        ToggleInterface();
                        Require(goal.pitch==pitch&&goal.yaw==yaw,"restore map tilt and bearing with controls");
                        Require(AcreTestZoom(0)!=0,"leave scroll and pinch on control panels");
                        Require(AcreTestZoom(1)!=0,"accept precise scroll over map");
                        Await("two-finger scroll",()=>cam.dist<36);break;
                    case -4:
                        Require(Mathf.Abs(goal.dist-46*Mathf.Exp(-.36f))<.01f,"two-finger scroll");
                        Require(AcreTestZoom(2)!=0,"accept pinch");break;
                    case -3:
                        Require(Mathf.Abs(goal.dist-46)<.01f,"pinch");
                        Require(AcreTestZoom(3)!=0,"wheel input");break;
                    case -2:
                        Require(Mathf.Abs(goal.dist-46*Mathf.Exp(-.345f))<.01f,"mouse wheel");
                        Require(AcreTestZoom(4)!=0,"reverse wheel");break;
                    case -1:
                        Require(Mathf.Abs(goal.dist-46)<.01f,"wheel reset");
                        Debug.Log("Acre gesture routing passed");Home();break;
                    case 0:Press("#in");Await("zoom closer",()=>cam.dist<40);break;
                    case 1:Require(goal.dist<40,"zoom closer");Press("#out");break;
                    case 2:Require(Mathf.Abs(goal.dist-46)<.1f,"zoom out");goal.dist=8;Press("#home");break;
                    case 3:Require(goal.dist==46,"home");Press("#bt-roster [data-squad]");break;
                    case 4:Require(squads.Count==1,"roster");Shot("orders.png");Press("[data-order=split]");break;
                    case 5:Require(squads.Count==2,"split");Press("[data-order=link]");break;
                    case 6:
                        Require(squads.Count==1,"link");Load("level1");menu=true;
                        // Exercise the longer Continue tags and gold seals
                        // without opening or creating any real save files.
                        desk.saves=Enumerable.Range(1,rules.Missions.Length).ToArray();
                        desk.wins=new[]{1,3,8,13};desk.resumed=true;waitForUI+=1.4f;break;
                    case 7:Shot("progress.png");Press("#setup");waitForUI+=.35f;break;
                    case 8:Press("#menu .setup:not([inert]) #volume",0);break;
                    case 9:
                        Require(desk.volume==0&&AudioListener.volume==0,"mute from the title board");
                        Press("#volume",1);break;
                    case 10:
                        Require(desk.volume==1&&AudioListener.volume==1,"restore sound on the title board");
                        Shot("settings.png");break;
                    case 11:BackFromMenu();waitForUI+=.35f;break;
                    case 12:Require(menu,"Escape closes Settings");Press("#menu .front:not([inert]) #begin");break;
                    case 13:Require(!menu,"begin");Press("[data-tool=woodcutter]");break;
                    case 14:Require(tool?.key=="woodcutter"&&MapCursor()=="build","tool and hammer");Press("#stockbtn");break;
                    case 15:Shot("stores.png");Press("#workbtn");break;
                    case 16:Press("#stylepanel a.menu");waitForUI+=1.4f;break;
                    case 17:Require(menu,"menu");Press("#menu a[href*=assets]");break;
                    case 18:
                        Require(gallery!=null&&MapCursor()=="grab","gallery hand");exhibitClock=frame.time;exhibitDay=day;
                        Press("#seek",text:"Keep");break;
                    case 19:Press("#register [data-model='building:keep']:not([hidden])");break;
                    case 20:
                        Require(displayed=="building:keep"&&actors.HasCompanion,"builder beside the keep");
                        Shot("castle.png");Press("[data-stage='1']");break;
                    case 21:
                        Require(desk.backdrop==1&&green.gameObject.activeSelf,"outdoor display");
                        Shot("green.png");Press("#sundial",48);break;
                    case 22:
                        Require(Mathf.Abs(desk.sundial-.48f)<.001f,"sunset light");
                        Shot("vesper.png");Press("#sundial",68);break;
                    case 23:
                        Require(Atmosphere.Night>.96f,"night light");Shot("moon.png");Press("#sundial",36);break;
                    case 24:Press("[data-stage='2']");break;
                    case 25:
                        Require(desk.backdrop==2&&studio.gameObject.activeSelf&&!green.gameObject.activeSelf,"grey sweep");
                        Shot("studio.png");Press("#figure");break;
                    case 26:Require(!actors.HasCompanion,"hide builder");Press("#seek");break;
                    case 27:Browse(1);Await("next model",()=>displayed=="building:palace");break;
                    case 28:Press("#spin");break;
                    case 29:Require(!desk.spin&&!pausedDisplay,"turntable independent of performance");Press("#spin");break;
                    case 30:Require(desk.spin,"restart the turntable");Press("[data-stage='0']");break;
                    case 31:Press("#seek",text:"T-07");break;
                    case 32:Press("#register [data-code='T-07']:not([hidden])");break;
                    case 33:
                        Require(displayed=="piece:oakA2","ID lookup");Shot("oak.png");
                        PanModel(new Vector2(75,-139));ZoomModel(.652f);
                        Require(pan.magnitude>.2f&&orbitDistance<.7f,"pan while inspecting");Press("#recenter");break;
                    case 34:Require(pan==Vector2.zero&&orbitDistance==1,"recenter");Press("#seek");break;
                    case 35:Press("[data-code='N-09']");break;
                    case 36:
                        Require(displayed=="person:horse"&&actors.Performance=="idle","courser");Shot("courser.png");
                        Require(desk.backdrop==0&&stand.gameObject.activeSelf&&compass.gameObject.activeSelf,"map room");
                        Require(exhibitClock==frame.time&&exhibitDay==day,"gallery leaves the mission clock alone");
                        Press("[data-model='person:carrier']");break;
                    case 37:Press("#cargo",text:"log");break;
                    case 38:
                        Require(actors.Carrying=="log"&&actors.Performance=="restLog","log at rest");
                        Press("[data-pose=walk]");break;
                    case 39:
                        Require(actors.Performance=="haul","log haul");Shot("logging.png");
                        Press("#cargo",text:"bread");break;
                    case 40:
                        Require(actors.Carrying=="bread"&&actors.Performance=="tote","bread delivery");Shot("basket.png");
                        Press("[data-pose=take]");break;
                    case 41:Require(actors.Performance=="take","basket pickup");Press("#cargo",text:"grain");break;
                    case 42:Require(actors.Performance=="takeSack","grain pickup");Press("[data-pose=putdown]");break;
                    case 43:Require(actors.Performance=="setSack","sack delivery");Press("#cargo",text:"plank");break;
                    case 44:Require(actors.Performance=="setTimber","plank delivery");Press("#cargo");break;
                    case 45:
                        Require(string.IsNullOrEmpty(actors.Carrying)&&actors.Performance=="idle","empty handed");
                        Press("[data-model='person:knight']");break;
                    case 46:Shot("gallery.png");Press("[data-pose=charge]");break;
                    case 47:Require(actors.Performance=="charge","charge");Press("[data-look='1']");break;
                    case 48:
                        Require(costume==1&&actors.Performance=="charge","change surcoat");Shot("rival.png");
                        Press("[data-model='person:smith']");break;
                    case 49:Press("[data-pose=forge]");break;
                    case 50:Require(actors.Performance=="forge","workstation");Shot("smith.png");Press("[data-model='other:egg']");break;
                    case 51:Require(displayed=="other:egg","egg model");Shot("shell.png");Press("[data-model='other:hatchling']");break;
                    case 52:Require(displayed=="other:hatchling","hatchling model");Shot("chick.png");Press("[data-model='other:dragon']");break;
                    case 53:Require(displayed=="other:dragon","adult model");Shot("wyrm.png");Press("[data-look='1']");break;
                    case 54:Require(costume==1,"red rider");Press("#freeze");break;
                    case 55:Require(pausedDisplay,"pause model");Shot("ruby.png");Press("#back");break;
                    case 56:Require(!gallery,"back");Press("#menu a[href*=town]");waitForUI+=.5f;break;
                    case 57:Require(scenario=="town","village");selected=frame.buildings.First(b=>b.kind=="market").id;refresh=true;break;
                    case 58:Shot("market-orders.png");speed=0;
                        stockBefore=int.Parse(frame.stores.First(s=>s.key=="stone").count);Press("#info [data-act=trade]");break;
                    case 59:Require(int.Parse(frame.stores.First(s=>s.key=="stone").count)==stockBefore-10,"trade");
                        Press("#info [data-act=close]");break;
                    case 60:Require(selected==-1,"close");Press("#zoom",90);Await("close slider",()=>cam.dist<8);break;
                    case 61:Require(goal.dist<6,"close slider");Press("#workbtn");break;
                    case 62:Press("#gfx input",3);break;
                    case 63:Require(desk.custom&&desk.res==3,"resolution slider");Press("#gfxauto");break;
                    case 64:Require(!desk.custom&&desk.res==5,"auto graphics");Press("#home");break;
                    case 65:
                        Require(Mathf.Abs(goal.dist-map.home.dist)<.1f,"home restored");
                        Load("level14");speed=0;day=.318f;cycle=false;sky.SetTime(day);waitForUI+=.86f;
                        selected=frame.buildings.First(b=>b.kind=="dragonfarm"&&b.team==0).id;refresh=true;break;
                    case 66:Shot("nest.png");Press("#info [data-act=dragon][data-arg=raise]");break;
                    case 67:
                        Require(frame.buildings.First(b=>b.id==selected).anim=="supplies","order a clutch");
                        speed=1;Await("egg",()=>frame.buildings.First(b=>b.id==selected).anim=="egg");break;
                    case 68:
                        Shot("brood.png");
                        Press($"#bt-roster [data-squad='{frame.squads.First(s=>s.kind=="dragon").id}']");break;
                    case 69:
                        Require(squads.Count==1&&frame.squads.Any(s=>s.kind=="dragon"&&s.id==squads[0]),"select a rider");
                        Press("[data-order=follow]");Await("follow camera",()=>focusLift>1&&cam.dist<=22.3f);
                        waitForUI+=.85f;break;
                    case 70:
                        Require(tracking==squads[0],"track a rider");
                        var u=frame.people.First(e=>e.squad==tracking);
                        var p=view.WorldToScreenPoint(new Vector3(u.x,u.flyY,-u.z)*Unit);
                        Require(actors.HitDragon(u,view,p)<.4f,"pick in the air");
                        Require(MapView().yaw==map.home.yaw,"keep original map bearing");
                        Shot("flight.png");break;
                    case 71:
                        var target=frame.buildings.First(b=>b.kind=="dragonfarm"&&b.team==1);
                        Require(rules.Send(new Order{op="move",id=target.id,ids=squads.ToArray(),x=target.x,z=target.z}),"fly to the opposing farm");
                        speed=0;
                        for(int i=0;i<150;i++){
                            Step(.1f);Glide(.1f);
                            if(frame.people.Any(e=>e.squad==tracking&&e.fire!=null&&e.fire.age>=.95f))break;
                        }
                        waitForUI+=.43f;break;
                    case 72:
                        var rider=frame.people.First(e=>e.squad==tracking);
                        Require(rider.fire!=null&&rider.inSight&&flightZoom>1,"open the lens in a dive");
                        bool InView(float x,float y,float z){
                            var s=view.WorldToViewportPoint(new Vector3(x,y,-z)*Unit);
                            return s.z>0&&s.x>.04f&&s.x<.96f&&s.y>.05f&&s.y<.95f;
                        }
                        Require(InView(rider.x,rider.flyY,rider.z)&&InView(rider.fire.x,rider.fire.y,rider.fire.z),"frame both ends of the flame");
                        var impact=view.WorldToViewportPoint(new Vector3(rider.fire.x,rider.fire.y,-rider.fire.z)*Unit);
                        Debug.Log($"Acre flame contact {impact.x:F3} across, {impact.y:F3} above bottom");
                        Require(impact.y>.25f||impact.x>.361f&&impact.x<.525f,"fire clears the orders and build panels");
                        Shot("dive.png");Press("[data-order=roost]");break;
                    case 73:Press("[data-order=follow]");waitForUI+=.681f;break;
                    case 74:
                        Require(tracking<0&&Mathf.Abs(goal.dist-map.home.dist)<.1f,"return to the map");
                        Load("battle");speed=0;waitForUI+=.45f;
                        var axemen=frame.squads.First(s=>s.kind=="axeman");
                        Pick(axemen.id,false);
                        goal.tx=cam.tx=axemen.x;goal.tz=cam.tz=axemen.z-1.6f;
                        goal.dist=cam.dist=15.2f;goal.pitch=cam.pitch=.68f;
                        cursor=map.At(axemen.x,axemen.z-3.7f);aiming=true;break;
                    case 75:
                        Require(desk.pointer.visible&&desk.pointer.id==-1&&MapCursor()=="march","mark the march destination");
                        Shot("march.png");Click(false);
                        Require(signs.Active,"confirm the order while paused");break;
                    case 76:
                        var enemy=frame.people.First(e=>e.kind=="axeman"&&e.team==1);
                        goal.tx=cam.tx=enemy.x;goal.tz=cam.tz=enemy.z;
                        cursor=map.At(enemy.x,enemy.z,.4f);waitForUI+=.28f;break;
                    case 77:
                        Require(desk.pointer.enemy&&desk.pointer.visible&&MapCursor()=="attack","point at the opposing squad");
                        Shot("challenge.png");Click(false);aiming=false;break;
                    case 78:
                        Require(attacked.Count==1&&frame.squads.Any(s=>squads.Contains(s.id)&&attacked.Contains(s.target)),"mark the attack target");
                        Load("town");speed=0;waitForUI+=.5f;break;
                    // Exercise the optional details through the same buttons
                    // as a player. Each selector checks the preceding action.
                    case 79:selected=frame.buildings.First(b=>b.kind=="barracks").id;break;
                    case 80:Press("#info:not(.comparing) .recruit button[aria-pressed=false]");break;
                    case 81:Shot("comparison.png");Press("#info.comparing .recruit button[aria-pressed=true]");break;
                    case 82:Press("body:has(#info:not(.comparing)) #helpbtn");break;
                    case 83:Press("body:has(#help:not([hidden])) #workbtn");break;
                    case 84:Press("body:has(#help[hidden]) #stylepanel a[href*=assets]");break;
                    case 85:Press("#model-keys[aria-expanded=false]");break;
                    case 86:Press("body:has(#model-help:not([hidden])) #model-keys[aria-expanded=true]");break;
                    case 87:Press("body:has(#model-help[hidden]) #back");break;
                    case 88:
                        Require(!gallery,"leave model controls");
                        check=100;break;
                    default:CheckFleet(check-1,Require,selector=>Press(selector));break;
                }
            }catch(Exception error){Debug.LogException(error);Application.Quit(1);}
        }
    }
}

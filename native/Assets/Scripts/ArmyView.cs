using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace Acre
{
    public sealed partial class Village
    {
        OrderSigns signs;
        readonly HashSet<int> attacked=new HashSet<int>();
        // The squad under the pointer that a click there would mean.
        int lit=-1;
        OrderSigns Signs=>signs??=new OrderSigns(valley);
        Vector3 Underfoot(float x,float z)=>new Vector3(x,Mathf.Max(0,map.Height(x,z))+.07f,-z);
        bool AirOnly(){
            if(squads.Count==0)return false;
            foreach(var s in frame.squads)if(squads.Contains(s.id)&&s.kind!="dragon")return false;
            return true;
        }
        Vector3 MarchPoint(float x,float z){
            var p=rules.Destination(x,z,AirOnly());
            return Underfoot(p.x,p.z);
        }
        // Where the squads would go for a click there. Ships keep to the water
        // and come in to the beach by themselves, if they have anyone to land.
        bool Headed(float x,float z,out Vector3 spot){
            spot=Underfoot(x,z);
            if(!Afloat){spot=MarchPoint(x,z);return true;}
            return map.Height(x,z)<-.03f||frame.ships.Any(s=>squads.Contains(s.squad)&&s.crew.Length>0);
        }
        static bool Reaches(Squad s,string foe)=>foe=="dragon"?s.canHitAir:Actors.IsShip(foe)?s.canHitShips:s.canHitLand;
        static bool Loner(string kind)=>kind=="dragon"||Actors.IsShip(kind);
        static bool Mounted(Entity e)=>e.kind=="knight"||e.kind=="scout";
        Vector3 Crest(Entity e){
            if(e.kind=="dragon")return new Vector3(e.x,e.flyY+2.13f*desk.size*e.scale/1.8f,-e.z);
            return actors.Position(e,desk.size*(Mounted(e)?1.033f:e.kind=="catapult"||e.kind=="ram"?.96f:.704f));
        }
        void ConfirmOrder(Order cmd){
            foreach(var e in frame.people){
                if(e.squad!=cmd.target||e.team==0||e.anim=="die")continue;
                Signs.Confirm(Underfoot(e.x,e.z),true);
                audioBus.Play(cmd.shift?"voice.charge.deep":"voice.yes.deep");
                return;
            }
            foreach(var s in frame.ships){
                if(s.squad!=cmd.target||s.deadT>0)continue;
                Signs.Confirm(Underfoot(s.x,s.z),s.team!=0,2.3f);
                audioBus.Play(cmd.shift&&s.team!=0?"voice.charge.deep":"voice.yes.deep");
                return;
            }
            foreach(var b in frame.buildings)if(b.id==cmd.id){
                Signs.Confirm(new Vector3(b.x,b.y+1.27f,-b.z),b.team!=0);
                audioBus.Play(b.team!=0?"voice.charge.deep":"voice.yes.deep");
                return;
            }
            Headed(cmd.x,cmd.z,out var spot);
            Signs.Confirm(spot,false);
            audioBus.Play("voice.yes.deep");
        }
        void BattleOverlay(){
            var point=desk.pointer;
            aimCursor=null;lit=-1;
            point.visible=false;
            if(hide||menu||Ended||frame.auto||frame.squads.Length==0||film!=null){
                signs?.Hide();return;
            }
            bool hovering=tool==null&&drag<0&&(aiming||airborne!=null);
            var soldier=hovering?PickSoldier():null;
            var site=hovering&&soldier==null?UnderPointer():null;
            bool chosen=squads.Count>0;
            if(site?.team==0&&!linking)aimCursor="hand";
            if(!chosen&&soldier==null&&!(signs?.Active??false)){signs?.Hide();return;}
            bool mayAttack=false,join=false;
            // A click on one of our own ships or buildings can be an order too.
            bool board=chosen&&!linking&&!Shift&&soldier!=null&&soldier.team==0&&Actors.IsShip(soldier.kind)&&Suits(soldier.squad,-1);
            bool call=chosen&&!linking&&site!=null&&site.team==0&&Suits(-1,site.id);
            attacked.Clear();
            foreach(var squad in frame.squads){
                if(!squads.Contains(squad.id))continue;
                if(squad.target>=0)attacked.Add(squad.target);
                mayAttack|=soldier!=null&&Reaches(squad,soldier.kind);
                join|=soldier!=null&&soldier.kind==squad.kind&&!Loner(squad.kind);
            }
            if(hovering){
                point.visible=soldier!=null||chosen&&(site?.team!=0||call);
                point.own=site?.team==0;point.wet=Wet(cursor);
                point.id=soldier?.squad??-1;point.enemy=soldier?.team==1;
                point.fort=site?.kind;point.building=site?.id??-1;
                point.x=cursor.x;point.z=-cursor.z;point.shift=Shift;
                var mouse=PointerPixel;
                point.u=mouse.x/Screen.width;point.v=1-mouse.y/Screen.height;
                if(soldier!=null){
                    bool eligible=linking?join&&!point.enemy&&!squads.Contains(soldier.squad)
                        :!point.enemy||chosen&&mayAttack;
                    if(eligible){
                        lit=soldier.squad;
                        aimCursor=point.enemy?"attack":"hand";
                    }
                }
            }
            float far=Mathf.Clamp(cam.dist/32f,1,2.7f);
            float size=desk.size/1.8f, tipSize=.338f*Mathf.Clamp(cam.dist/23,.74f,2.8f);
            Vector3 centre=Vector3.zero;int count=0;
            float bottom=point.v;
            foreach(var e in frame.people){
                if(e.squad<0||e.anim=="die"||e.squad==tracking)continue;
                bool over=e.squad==lit;
                if(!over&&!squads.Contains(e.squad)&&!attacked.Contains(e.squad))continue;
                bool rider=e.kind=="dragon";
                float r=rider?1.84f:Mathf.Max(.392f*size*(Mounted(e)?1.47f:1),.292f*far);
                var floor=Underfoot(e.x,e.z);
                if(rider&&over)floor.y=e.flyY-1.47f;
                Signs.Person(floor,r*(over?1.07f:1),e.team!=0,over);
                if(over)bottom=Mathf.Max(bottom,1-view.WorldToViewportPoint(floor*Unit).y);
                if(over&&e.team!=0){centre+=Crest(e);count++;}
            }
            // Ships have a line round the hull instead (Seamarks.cs), and the
            // arrow over the masthead.
            foreach(var s in frame.ships){
                if(s.squad!=lit||s.squad<0||s.deadT>0)continue;
                bottom=Mathf.Max(bottom,1-view.WorldToViewportPoint(Underfoot(s.x,s.z+.8f)*Unit).y);
                if(s.team!=0||board)Signs.Tip(view.transform,actors.Deck(s)+Vector3.up*(actors.Mast(s)+.12f),tipSize*1.25f,s.team!=0);
            }
            // Keep the hover caption just clear of the front rank. Close to
            // the screen edge leave WebKit free to tuck it above the pointer.
            if(bottom<.86f)point.v=Mathf.Min(bottom,point.v+.122f);
            if(count>0)Signs.Tip(view.transform,centre/count,tipSize,true);
            if(chosen&&hovering&&!linking&&soldier==null&&(site?.team!=0||call)){
                if(site!=null){
                    if(site.team!=0)aimCursor="attack";
                    var head=new Vector3(site.x,site.y+1.4f,-site.z);
                    Signs.Tip(view.transform,head,tipSize,site.team!=0);
                }else if(Headed(cursor.x,-cursor.z,out var spot)){
                    aimCursor="march";
                    Signs.Point(spot,.76f*far);
                    Signs.Tip(view.transform,spot+Vector3.up*.24f,tipSize,false);
                }
            }
            signs?.Present(Mathf.Max(size,far*.84f));
        }
    }
}

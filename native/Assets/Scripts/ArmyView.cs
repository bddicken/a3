using System.Collections.Generic;
using UnityEngine;

namespace Acre
{
    public sealed partial class Village
    {
        OrderSigns signs;
        readonly HashSet<int> attacked=new HashSet<int>();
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
            foreach(var b in frame.buildings)if(b.id==cmd.id&&b.team!=0){
                Signs.Confirm(new Vector3(b.x,b.y+1.27f,-b.z),true);
                audioBus.Play("voice.charge.deep");
                return;
            }
            Signs.Confirm(MarchPoint(cmd.x,cmd.z),false);
            audioBus.Play("voice.yes.deep");
        }
        void BattleOverlay(){
            var point=desk.pointer;
            aimCursor=null;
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
            int lit=-1;
            bool mayAttackAir=false,join=false;
            attacked.Clear();
            foreach(var squad in frame.squads){
                if(!squads.Contains(squad.id))continue;
                if(squad.target>=0)attacked.Add(squad.target);
                mayAttackAir|=squad.canHitAir;
                join|=soldier!=null&&soldier.kind==squad.kind&&squad.kind!="dragon";
            }
            if(hovering){
                point.visible=soldier!=null||chosen&&site?.team!=0;
                point.id=soldier?.squad??-1;point.enemy=soldier?.team==1;
                point.fort=site?.kind;point.building=site?.id??-1;
                point.x=cursor.x;point.z=-cursor.z;point.shift=Shift;
                var mouse=PointerPixel;
                point.u=mouse.x/Screen.width;point.v=1-mouse.y/Screen.height;
                if(soldier!=null){
                    bool eligible=linking?join&&!point.enemy&&!squads.Contains(soldier.squad)
                        :!point.enemy||chosen&&(soldier.kind!="dragon"||mayAttackAir);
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
            // Keep the hover caption just clear of the front rank. Close to
            // the screen edge leave WebKit free to tuck it above the pointer.
            if(bottom<.86f)point.v=Mathf.Min(bottom,point.v+.122f);
            if(count>0)Signs.Tip(view.transform,centre/count,tipSize,true);
            if(chosen&&hovering&&!linking&&soldier==null&&site?.team!=0){
                if(site==null){
                    aimCursor="march";
                    var spot=MarchPoint(cursor.x,-cursor.z);
                    Signs.Point(spot,.76f*far);
                    Signs.Tip(view.transform,spot+Vector3.up*.24f,tipSize,false);
                }else{
                    aimCursor="attack";
                    var head=new Vector3(site.x,site.y+1.4f,-site.z);
                    Signs.Tip(view.transform,head,tipSize,true);
                }
            }
            signs?.Present(Mathf.Max(size,far*.84f));
        }
    }
}

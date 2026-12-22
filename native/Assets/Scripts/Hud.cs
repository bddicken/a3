using UnityEngine;
using System;
using System.IO;
using System.Collections.Generic;
using System.Linq;

namespace Acre
{
    public sealed partial class Village
    {
        bool confirm,restart;
        readonly Dictionary<string,Texture2D> icons=new Dictionary<string,Texture2D>();
        void Icon(Rect r,string name){
            if(!icons.TryGetValue(name,out var tex))icons[name]=tex=Resources.Load<Texture2D>("Baked/Icons/"+name);
            if(tex){
                var prev=GUI.color;GUI.color=new Color(.64f,.64f,.64f,1);
                GUI.DrawTexture(r,tex,ScaleMode.ScaleToFit);GUI.color=prev;
            }
        }
        int give=2,get=1;
        GUIStyle text,heading;
        static readonly Color Brass=Workshop.Hex("edc17c"),Ivory=Workshop.Hex("fff2d5"),Sage=Workshop.Hex("a4dcb4");
        static readonly Color Ink=new Color(.055f,.112f,.137f,.99f),Edge=Workshop.Hex("906841");
        float scale=>Mathf.Max(.01f,Mathf.Min(Screen.width/1440f,Screen.height/850f));
        float W=>Screen.width/scale;
        float H=>Screen.height/scale;
        bool OverHud(Vector3 mouse) {
            if(painted)return AcreBlocks()!=0;
            if(hide)return false;
            var p=new Vector2(mouse.x/scale,(Screen.height-mouse.y)/scale);
            if(menu||Ended||p.y<74||p.y>H-(squads.Count>0||map.groups.Length==0?153:157))return true;
            if(p.y<84)return false;
            if(stash)return p.x>W-395&&p.y<149+(frame.stores.Length+1)/2*32;
            if(selected>=0&&frame.info?.actions!=null)
                return p.x>W-376&&p.y<285+frame.info.actions.Length*35+(frame.info.trade?75:0);
            return p.x>W-358&&goals&&frame.goals.Length>0&&p.y<143+frame.goals.Length*28;
        }
        static void Fill(Rect r,Color c){
            var old=GUI.color;GUI.color=c.linear;GUI.DrawTexture(r,Texture2D.whiteTexture);GUI.color=old;
        }
        static void Panel(Rect r){
            Fill(new Rect(r.x+3,r.y+5,r.width,r.height),new Color(0,0,0,.24f));
            Fill(r,Edge);Fill(new Rect(r.x+1,r.y+1,r.width-2,r.height-2),Ink);
            Fill(new Rect(r.x+1,r.y+1,r.width-2,1),Brass);
            Fill(new Rect(r.x+2,r.y+3,r.width-4,2),new Color(.36f,.27f,.15f,.55f));
            foreach(int dx in new[]{0,1})foreach(int dy in new[]{0,1}){
                float x=r.x+dx*(r.width-18),y=r.y+dy*(r.height-4);
                Fill(new Rect(x,y,18,4),Brass);
                Fill(new Rect(x+dx*14,r.y+dy*(r.height-11),4,11),Brass);
            }
        }
        void Label(Rect r,string value,int size=16,Color? color=null,bool title=false,TextAnchor align=TextAnchor.MiddleLeft) {
            var style=title?heading:text;style.fontSize=size;style.normal.textColor=(color??Ivory).linear;style.alignment=align;
            GUI.Label(r,value??"",style);
        }
        bool Button(Rect r,string label,bool on=false,int size=15){
            bool hover=r.Contains(Event.current.mousePosition);
            Fill(r,on?Brass:hover?new Color(.3f,.37f,.34f):new Color(.11f,.18f,.18f));
            Fill(new Rect(r.x,r.yMax-1,r.width,1),on?Ivory:Edge);
            Label(r,label,size,on?Ink:Ivory,false,TextAnchor.MiddleCenter);
            return GUI.Button(r,GUIContent.none,GUIStyle.none);
        }
        void Line(Vector3 a, Vector3 b,Color color,float weight=2){
            var s=view.WorldToScreenPoint(a*Unit);var t=view.WorldToScreenPoint(b*Unit);
            if(s.z<0||t.z<0)return;
            var start=new Vector2(s.x,Screen.height-s.y)/scale;
            var d=new Vector2(t.x-s.x,s.y-t.y)/scale;
            var old=GUI.matrix;
            GUIUtility.RotateAroundPivot(Mathf.Atan2(d.y,d.x)*Mathf.Rad2Deg,start);
            Fill(new Rect(start.x,start.y,d.magnitude,weight),color);GUI.matrix=old;
        }
        void Footprint(float x,float z,int w,int h,Color c){
            Vector3 a=map.At(x,z,.05f),b=map.At(x+w,z,.05f),d=map.At(x,z+h,.05f),e=map.At(x+w,z+h,.05f);
            Line(a,b,c);Line(b,e,c);Line(e,d,c);Line(d,a,c);
        }
        void Markers(){
            for(int i=0;i<wall.Count;i++){
                var point=wall[i];
                Footprint(point.x,point.y,1,1,!wallOk[i]?Workshop.Hex("ae6251"):erase?Color.red:Sage);
            }
            Soundness();
            foreach(var b in frame.buildings){
                if(b.id==selected)Footprint(b.x-b.w*.5f,b.z-b.h*.5f,b.w,b.h,Brass);
                if(b.progress>=1&&b.hp>=.999f)continue;
                var p=view.WorldToScreenPoint(new Vector3(b.x,b.y+1.45f,-b.z)*Unit);
                if(p.z<=0)continue;
                float x=p.x/scale-25,y=(Screen.height-p.y)/scale;
                Fill(new Rect(x,y,50,5),Ink);
                Fill(new Rect(x,y,50*(b.progress<1?b.progress:b.hp),5),b.team==1?new Color(1,.27f,.12f):Brass);
            }
            foreach(var e in frame.people){
                if(e.bubble=="food"){
                    var pos=view.WorldToScreenPoint(actors.Position(e,desk.size*(.72f+.012f*Mathf.Sin(frame.time*3+e.id)))*Unit);
                    if(pos.z>0){
                        float size=Mathf.Clamp(815/cam.dist,17,66),u=pos.x/scale,v=(Screen.height-pos.y)/scale;
                        GUI.DrawTexture(new Rect(u-size*.55f,v-size,size*1.1f,size),Texture2D.whiteTexture,ScaleMode.StretchToFill,true,0,Ivory,0,size*.48f);
                        GUI.DrawTexture(new Rect(u-size*.36f,v,size*.17f,size*.17f),Texture2D.whiteTexture,ScaleMode.StretchToFill,true,0,Ivory,0,size*.08f);
                        Icon(new Rect(u-size*.4f,v-size*.9f,size*.8f,size*.8f),"load_bread");
                    }
                }
                if(e.squad<0||e.anim=="die"||(!squads.Contains(e.squad)&&e.health>=.999f))continue;
                var p=view.WorldToScreenPoint(Crest(e)*Unit);
                if(p.z<=0)continue;
                float x=p.x/scale-10,y=(Screen.height-p.y)/scale;
                Fill(new Rect(x,y,20,4),Ink);
                Fill(new Rect(x,y,20*e.health,3),e.team==1?new Color(1,.27f,.12f):Sage);
            }
        }
        void OnGUI(){
            if(meadow!=null||film!=null||frame==null||gallery||hide&&!menu&&!Ended)return;
            GUI.matrix=Matrix4x4.Scale(new Vector3(scale,scale,1));
            if(!menu&&Event.current.type==EventType.Repaint)Markers();
            if(painted||attached)return;
            if(text==null){
                // Match the desktop mission board when the native overlay is unavailable.
                var face=Font.CreateDynamicFontFromOSFont(new[]{"Iowan Old Style","Palatino","Georgia"},24);
                text=new GUIStyle(GUI.skin.label){font=face,wordWrap=true,padding=new RectOffset(0,0,0,0)};
                heading=new GUIStyle(text){fontStyle=FontStyle.Bold};
            }
            if(menu){Menu();return;}
            if(Ended){Result();return;}
            Panel(new Rect(20,18,W-40,51));
            if(Button(new Rect(29,26,126,35),"     Axe & Acre")){menu=true;return;}
            Icon(new Rect(29,23,36,40),"crest");
            Label(new Rect(172,19,251,49),map.title,map.title.Length>18?17:21,Brass,true);
            Label(new Rect(427,20,110,45),frame.population+(map.groups.Length==0?" troops":" people"));
            if(map.groups.Length>0&&Button(new Rect(530,26,93,35),"Stores",stash))stash=!stash;
            if(frame.goals.Length>0&&Button(new Rect(map.groups.Length==0?530:628,26,100,35),"Objectives",goals))goals=!goals;
            float left=map.groups.Length==0?W:frame.goals.Length>0?742:640;
            if(map.groups.Length==0)Label(new Rect(frame.goals.Length>0?643:539,20,209,45),"Lost "+frame.losses+"    Defeated "+frame.kills,14,Brass);
            foreach(var k in new[]{"plank","stone","bread","gold","log"}){
                if(left+77>W-582)break;
                var goods=Array.Find(frame.stores,e=>e.key==k);
                if(goods==null)continue;
                Icon(new Rect(left,25,39,36),"load_"+k);
                Label(new Rect(left+42,21,43,44),goods.count,16,Ivory);
                left+=84;
            }
            if(Button(new Rect(W-573,26,101,35),day<.5f?"Sunlight":"Moonlight")){day=day<.5f?.64f:.37f;cycle=false;sky.SetTime(day);}
            float clock=frame.remaining>=0?frame.remaining:frame.clock;
            Label(new Rect(W-469,20,180,45),(frame.remaining>=0?frame.timer+"  ":"")+Mathf.FloorToInt(clock/60)+":"+((int)clock%60).ToString("00"),16,frame.remaining>=0&&clock<90?Workshop.Hex("ff9978"):Brass,false,TextAnchor.MiddleCenter);
            int n=0;
            foreach(int rate in new[]{0,1,2,4}){
                if(Button(new Rect(W-286+n*65,26,61,35),rate==0?"Pause":rate+"x",speed==rate))speed=rate;
                n++;
            }
            if(stash) {
                Panel(new Rect(W-395,84,375,65+((frame.stores.Length+1)/2)*32));
                Label(new Rect(W-377,97,328,31),"In store",22,Brass,true);
                for(int i=0;i<frame.stores.Length;i++){
                    var e=frame.stores[i];
                    float x=W-384+i%2*178,y=135+i/2*32;
                    Icon(new Rect(x,y,34,30),"load_"+e.key);
                    Label(new Rect(x+37,y,141,32),e.count+"  "+e.name,14,e.count=="0"?Workshop.Hex("9ba9a4"):Ivory);
                }
            }else if(selected>=0&&frame.info?.actions!=null)Info();
            else if(goals&&frame.goals.Length>0){
                Panel(new Rect(W-358,84,338,59+frame.goals.Length*28));
                Label(new Rect(W-338,92,300,31),"Objectives",20,Brass,true);
                int y=128;
                foreach(var g in frame.goals) {
                    Label(new Rect(W-338,y,300,28),(g.done?"Done    ":"")+g.name+"   "+g.count,15,g.done?Sage:g.busy?Brass:Ivory);
                    y+=28;
                }
            }
            if(aiming&&tool==null&&squads.Count==0&&px>=0&&pz>=0&&px<64&&pz<64&&land.Known(pz*64+px)){
                int index=map.seams[pz*64+px];
                if(index>0){
                    var at=Event.current.mousePosition;
                    Panel(new Rect(at.x+13,at.y-40,145,32));
                    Label(new Rect(at.x+22,at.y-40,130,32),index==1?"Coal seam":index==2?"Iron deposit":"Gold deposit",15,Brass);
                }
            }
            if(aiming&&tool==null&&drag<0&&!frame.auto&&frame.squads.Length>0){
                var hover=PickSoldier();
                var building=hover==null?UnderPointer():null;
                string action=linking?"Choose a matching squad":hover?.team==0?(Shift?"Toggle squad":"Select squad"):
                    squads.Count==0?null:hover!=null?(Shift?"Storm":"Attack"):building?.team==1?"Attack building":building!=null?null:"March here";
                if(action!=null){
                    var point=Event.current.mousePosition;
                    float x=Mathf.Min(W-249,point.x+16),y=Mathf.Max(78,point.y-47);
                    Panel(new Rect(x,y,228,35));
                    Label(new Rect(x+8,y,212,35),action,15,Brass,false,TextAnchor.MiddleCenter);
                }
            }
            if(squads.Count>0||map.groups.Length==0)Orders();
            else BuildBar();
            if(Time.unscaledTime<noticeUntil) {
                Panel(new Rect(W*.5f-334,85,668,72));
                Label(new Rect(W*.5f-323,86,646,70),notice,16,Brass,false,TextAnchor.MiddleCenter);
            }
        }
        void BuildBar(){
            Panel(new Rect(20,H-155,W-40,138));
            if(Button(new Rect(30,H-146,78,34),"Road  R",tool?.key=="road"))Choose("road");
            if(Button(new Rect(111,H-146,73,34),"Remove",tool?.key=="unroad"))Choose("unroad");
            for(int i=0;i<map.groups.Length;i++)
                if(Button(new Rect(190+i*127,H-146,123,34),map.groups[i].name,group==i)){group=i;Cancel();}
            Label(new Rect(W-475,H-146,439,34),"M   Campaign       Esc   Cancel       F1   Hide UI",14,Brass,false,TextAnchor.MiddleRight);
            var list=map.groups[group].items;
            var want=Array.Find(frame.goals,g=>!g.done&&!(g.busy&&!string.IsNullOrEmpty(g.key)))?.key;
            if(!string.IsNullOrEmpty(want)){
                int idx=Array.FindIndex(map.groups,g=>g.items.Any(item=>item.key==want));
                if(idx>=0||want=="road")Fill(new Rect(idx>=0?190+idx*127:30,H-114,119,3),Sage);
            }
            float width=(W-56)/Mathf.Max(1,list.Length);
            Entry hint=tool;
            for(int i=0;i<list.Length;i++){
                var item=list[i];
                var r=new Rect(30+i*width,H-105,width-5,79);
                if(r.Contains(Event.current.mousePosition))hint=item;
                bool active=tool==item;
                if(Button(r,"",active))Choose(item.key);
                if(want==item.key)Fill(new Rect(r.x,r.y,r.width,3),Sage);
                float w=Mathf.Min(80,width*.39f);
                Icon(new Rect(r.x+4,r.y+2,w,74),item.key);
                Label(new Rect(r.x+w+9,r.y+4,r.width-w-15,40),item.name,width<185?14:17,active?Ink:Ivory,true);
                Label(new Rect(r.x+w+9,r.y+43,r.width-w-13,31),item.cost,width<185?12:14,active?Ink:Brass);
            }
            if(hint!=null) {
                Panel(new Rect(20,H-239,595,77));
                Label(new Rect(36,H-235,573,30),hint.name+"     "+(wall.Count==0?hint.cost:wallOk.Count(ok=>ok)+(erase?" to remove":" to build")),16,Brass,true);
                Label(new Rect(36,H-206,564,38),hint.desc,15);
            }
        }
        void Orders(){
            Panel(new Rect(20,H-94,W-40,75));
            Label(new Rect(38,H-86,209,55),squads.Count==0?"Select a squad":squads.Count+" selected",19,Brass,true);
            string[] ids={"halt","storm","narrow","wide","split","link","disband","auto"};
            string[] labels={"Halt   H","Storm   C","Narrow   [","Widen   ]","Split   X","Link   L","Dismiss","Auto"};
            float w=(W-277)/8;
            for(int i=0;i<ids.Length;i++)if((ids[i]!="auto"||scenario=="battle"||scenario=="siege")&&(ids[i]!="disband"||scenario!="battle")&&Button(new Rect(247+i*w,H-79,w-5,45),labels[i],i==7&&frame.auto))Army(ids[i]);
            if(map.groups.Length>0&&Button(new Rect(20,H-147,157,44),"Back to town"))Cancel();
            float width=Mathf.Min(149,(W-217)/Mathf.Max(1,frame.squads.Length));
            for(int i=0;i<frame.squads.Length;i++){
                var s=frame.squads[i];
                if(Button(new Rect(190+i*width,H-147,width-3,44),s.name+"  "+s.count+"\n"+s.cols+" per rank",squads.Contains(s.id),13))Pick(s.id,Shift);
            }
        }
        void Info(){
            var info=frame.info;float x=W-376;
            Panel(new Rect(x,84,356,201+info.actions.Length*35+(info.trade?75:0)));
            Label(new Rect(x+16,93,295,32),info.name,21,Brass,true);
            if(Button(new Rect(x+311,94,32,28),"X")){Cancel();return;}
            Label(new Rect(x+17,133,320,57),info.desc,15);
            Label(new Rect(x+17,195,320,24),info.status,16,Sage);
            Label(new Rect(x+17,219,320,56),info.contents,14);
            float y=273;
            if(info.trade){
                if(Button(new Rect(x+14,y,160,32),"Give 10 "+map.goods[give]))give=(give+1)%map.goods.Length;
                if(Button(new Rect(x+179,y,160,32),"Get 5 "+map.goods[get]))get=(get+1)%map.goods.Length;
                if(Button(new Rect(x+14,y+35,325,32),"Trade"))Send(new Order{op="trade",id=selected,key=map.goods[give],other=map.goods[get]});
                y+=75;
            }
            foreach(var a in info.actions) {
                bool demolish=a.op=="demolish",order=a.op=="order";
                if(Button(new Rect(x+14,y,order?269:325,31),confirm&&demolish?"Confirm demolition":a.name,confirm&&demolish,14)){
                    if(demolish&&!confirm)confirm=true;
                    else{Send(new Order{op=a.op,key=a.key,id=selected,amount=Shift?5:1});confirm=false;}
                }
                if(order&&Button(new Rect(x+289,y,50,31),"-"))Send(new Order{op=a.op,key=a.key,id=selected,amount=Shift?-5:-1});
                y+=35;
            }
        }
        void Menu(){
            Fill(new Rect(0,0,W,H),new Color(.01f,.04f,.05f,.54f));
            float x=W*.5f-453,y=H*.5f-330;
            Panel(new Rect(x,y,906,660));
            Icon(new Rect(x+24,y+13,68,68),"crest");
            Icon(new Rect(x+100,y+16,340,61),"wordmark");
            string brief=null;
            if(Button(new Rect(x+495,y+29,209,40),clearCampaign?"Confirm clear all saves":"Clear campaign saves",clearCampaign)){
                if(clearCampaign)ClearCampaign();
                else {clearCampaign=true;restart=false;}
            }
            if(Button(new Rect(x+712,y+29,164,40),title&&!File.Exists(PathFor(scenario))?"Begin    M":"Resume    M"))Begin();
            Label(new Rect(x+30,y+85,810,30),"CAMPAIGN     /     Each mission saves its own progress",15,Sage);
            for(int i=0;i<map.levels.Length;i++){
                var level=map.levels[i];
                var r=new Rect(x+30+i%2*428,y+123+i/2*45,418,40);
                if(r.Contains(Event.current.mousePosition))brief=level.brief;
                var path=PathFor(level.scenario);
                if(Button(r,(i+1).ToString("00")+"     "+level.name+(File.Exists(path+".won")?"   • Won":File.Exists(path)?"   • Continue":""),scenario==level.scenario)){if(level.scenario==scenario&&!Ended)Begin();else next=level.scenario;restart=false;}
            }
            if(Button(new Rect(x+458,y+393,418,40),restart?"Confirm restart":"Restart this map",restart)){
                if(restart){next=scenario;reset=true;}restart=!restart;clearCampaign=false;
            }
            string[] demos={"town","battle","siege"};
            for(int i=0;i<3;i++)if(Button(new Rect(x+30+i*285,y+454,276,42),new[]{"Village","Battle","Siege"}[i]))next=demos[i];
            Label(new Rect(x+30,y+504,846,55),"WASD or drag to pan     •     Scroll to zoom     •     Q / E or right-drag to turn     •     Space to pause\nShift-click to add squads or keep building     •     Shift-drag to remove roads     •     V for walls",15);
            if(Button(new Rect(x+30,y+576,161,44),cycle?"Day cycle on":"Day cycle off",cycle))cycle=!cycle;
            if(Button(new Rect(x+198,y+576,154,44),rich?"High detail":"Performance",rich)){rich=!rich;sky.Quality(rich);}
            if(Button(new Rect(x+360,y+576,137,44),audioBus.enabled?"Effects on":"Effects off"))audioBus.enabled=!audioBus.enabled;
            if(Button(new Rect(x+504,y+576,139,44),audioBus.music?"Music on":"Music off"))audioBus.music=!audioBus.music;
            if(Button(new Rect(x+652,y+576,224,44),"Save and quit"))Application.Quit();
            if(brief!=null){
                Panel(new Rect(x+24,y+501,858,148));
                Label(new Rect(x+38,y+508,830,133),brief,16,Ivory,true,TextAnchor.MiddleCenter);
            }
        }
        void Result(){
            float x=W*.5f-257,y=H*.5f-104;
            Panel(new Rect(x,y,514,258));
            Label(new Rect(x+22,y+18,470,48),frame.battleResult==-1?"Draw":frame.won||frame.battleResult==0?"Victory":"Defeat",32,Brass,true);
            Label(new Rect(x+22,y+74,470,42),frame.won||frame.battleResult!=-2?map.title:"The mission has ended.  "+frame.lost);
            Label(new Rect(x+22,y+114,470,30),"Enemy beaten   "+frame.kills+"      Soldiers lost   "+frame.losses,14,Sage);
            int i=Array.FindIndex(map.levels,l=>l.scenario==scenario);
            if(frame.won&&i>=0&&i+1<map.levels.Length&&Button(new Rect(x+22,y+193,469,41),"Next     "+map.levels[i+1].name,true))next=map.levels[i+1].scenario;
            if(Button(new Rect(x+22,y+145,223,41),frame.won?"Keep playing":"Retry")){
                if(frame.won)continued=true;else{reset=true;next=scenario;}
            }
            if(Button(new Rect(x+261,y+145,230,41),"Campaign"))menu=true;
        }
    }
}

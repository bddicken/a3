using System;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using UnityEngine;

namespace Acre
{
    public sealed partial class Village
    {
        // The standalone Mac player uses the original game's controls over Metal.
        // Keep the Unity overlay available in the editor and during initialization.
        const string InterfaceLibrary="AcreInterface";
        [DllImport(InterfaceLibrary)] static extern int AcreOpen(string path);
        [DllImport(InterfaceLibrary)] static extern void AcreClose();
        [DllImport(InterfaceLibrary)] static extern void AcreShow(int visible);
        [DllImport(InterfaceLibrary)] static extern int AcreBlocks();
        [DllImport(InterfaceLibrary)] static extern int AcrePointer(string key,int apply);
        [DllImport(InterfaceLibrary)] static extern double AcreZoom();
        [DllImport(InterfaceLibrary)] static extern IntPtr AcrePoll();
        [DllImport(InterfaceLibrary)] static extern void AcrePaint(string json);
        [DllImport(InterfaceLibrary)] static extern void AcreSnapshot(string file,int pixels);

        [Serializable] sealed class AimPoint {
            public bool visible,enemy,shift;
            public int id,building;
            public string fort;
            public float x,z,u,v;
        }
        [Serializable] sealed class Desktop {
            public AimPoint pointer=new AimPoint();
            public bool testing,following;
            public int probeId,probeValue,menuBack,backdrop,browse;
            public bool spin=true,figure=true,frozen;
            public float sundial=.36f;
            public int version,planned,res=5,terrain=4,light=4,aa=3;
            public int[] saves,wins,squads;
            public string scenario,tool,probe,probeText;
            public bool menu,continued,resumed,auto,linking,erase,music,fx,custom,stores;
            public float day,speed,distance,volume=1,size=1.8f;
        }
        readonly Desktop desk=new Desktop();
        bool attached,painted,unavailable,visible;
        int shownSelection=-1;
        float paintAt,checkAt;
        readonly AutoQuality quality=new AutoQuality();
        void RestoreOptions(){
            if(capture!=null||meadow!=null)return;
            audioBus.enabled=PlayerPrefs.GetInt("Effects",1)!=0;
            audioBus.music=PlayerPrefs.GetInt("Music",1)!=0;
            AudioListener.volume=desk.volume=PlayerPrefs.GetFloat("Volume",1);
            desk.stores=PlayerPrefs.GetInt("Stores",0)!=0;
            desk.custom=PlayerPrefs.GetInt("CustomGraphics",0)!=0;
            if(!desk.custom)return;
            desk.res=PlayerPrefs.GetInt("Resolution",5);
            desk.terrain=PlayerPrefs.GetInt("Terrain",4);
            desk.light=PlayerPrefs.GetInt("Light",4);
            desk.aa=PlayerPrefs.GetInt("AA",3);
            ApplyGraphics();
        }
        void StoreOptions(){
            if(capture!=null||meadow!=null)return;
            PlayerPrefs.SetInt("Effects",audioBus.enabled?1:0);
            PlayerPrefs.SetInt("Music",audioBus.music?1:0);
            PlayerPrefs.SetFloat("Volume",desk.volume);
            PlayerPrefs.SetInt("Stores",desk.stores?1:0);
            PlayerPrefs.SetInt("CustomGraphics",desk.custom?1:0);
            PlayerPrefs.SetInt("Resolution",desk.res);PlayerPrefs.SetInt("Terrain",desk.terrain);
            PlayerPrefs.SetInt("Light",desk.light);PlayerPrefs.SetInt("AA",desk.aa);
        }
        void ApplyGraphics(){
            if(!desk.custom)(desk.res,desk.terrain,desk.light,desk.aa)=quality.Current;
            rich=desk.terrain>=3;
            sky.Options(desk.light,desk.aa,desk.res);
        }
        void AdaptQuality(float dt){
            if(capture!=null||meadow!=null||desk.custom||menu||gallery||!Application.isFocused)return;
            if(quality.Advance(dt))ApplyGraphics();
        }
        void ReadInterface(){
            if(Application.platform!=RuntimePlatform.OSXPlayer||unavailable)return;
            if(!attached){
                try{attached=AcreOpen(Path.Combine(Application.streamingAssetsPath,"Interface/index.html"))!=0;}
                catch(DllNotFoundException){unavailable=true;Debug.LogError("Acre interface unavailable");}
                if(!attached)return;
                checkAt=Time.realtimeSinceStartup+12;
                Debug.Log("Acre interface attached");
            }
            for(int i=0;i<256;i++){
                var p=AcrePoll();
                if(p==IntPtr.Zero)break;
                var e=JsonUtility.FromJson<Order>(Marshal.PtrToStringAnsi(p));
                if(e.op=="fault"){DisableInterface($"{e.key} at {e.amount}");return;}
                Handle(e);
            }
            if(!painted&&Time.realtimeSinceStartup>checkAt){DisableInterface("Timed out");return;}
            var zoom=(float)AcreZoom();
            if(gallery)ZoomModel(zoom);
            else if(!menu&&!Ended&&zoom!=0)Zoom(zoom,true);
        }
        void DisableInterface(string reason){
            Debug.LogError("Acre interface error "+reason);
            AcreClose();unavailable=true;attached=painted=false;
            if(gallery)ShowModel("");
        }
        string aimCursor;
        string MapCursor(){
            if(gallery)return orbit||panning?"grabbing":"grab";
            if(menu||Ended)return "point";
            if(hide)return null;
            if(drag>=0&&(drag==1||tool==null)&&(Input.mousePosition-click).sqrMagnitude>16)return "grabbing";
            if(tool!=null)return "build";
            return aimCursor??"point";
        }
        void PaintInterface(){
            if(!attached)return;
            bool show=!hide||menu||Ended||gallery;
            if(visible!=show){visible=show;AcreShow(show?1:0);paintAt=0;}
            if(capture==null&&painted)AcrePointer(MapCursor(),1);
            if(!show)return;
            if(desk.menu!=menu||desk.tool!=(tool?.key??"")||desk.speed!=speed||shownSelection!=selected)paintAt=0;
            if(Time.unscaledTime<paintAt)return;
            paintAt=Time.unscaledTime+.125f;
            if(desk.saves==null||menu&&!desk.menu&&capture==null){
                var levels=Enumerable.Range(1,rules.Missions.Length);
                desk.saves=levels.Where(i=>capture==null&&File.Exists(PathFor("level"+i))).ToArray();
                desk.wins=levels.Where(i=>capture==null&&File.Exists(PathFor("level"+i)+".won")).ToArray();
            }
            desk.testing=capture!=null;desk.frozen=pausedDisplay;shownSelection=selected;
            desk.menu=menu;desk.continued=continued;desk.auto=frame.auto;
            desk.speed=speed;desk.distance=goal.dist;desk.tool=tool?.key??"";
            desk.linking=linking;desk.planned=wall.Count==0?0:wallOk.Count(v=>v);
            desk.erase=erase;desk.day=day;desk.music=audioBus.music;desk.fx=audioBus.enabled;
            desk.squads=squads.ToArray();desk.following=tracking>=0;
            AcrePaint("{\"model\":"+JsonUtility.ToJson(desk)+",\"state\":"+rules.InterfaceState(selected)+"}");
        }
        void Handle(Order e){
            paintAt=0;
            switch(e.op){
                case "sign":Debug.Log($"Acre sign {e.amount} in {e.x} by {e.z}");break;
                case "ready":Debug.Log("Acre interface ready");break;
                case "painted":painted=true;Debug.Log("Acre interface painted");break;
                case "probe":
                    if(e.amount==desk.probeId){Debug.Log("Acre control "+e.key);testedControl=e;desk.probe="";}
                    break;
                case "sound":audioBus.Play(e.key);break;
                case "volume":AudioListener.volume=desk.volume=Mathf.Clamp01(e.x);break;
                case "music":audioBus.music=e.amount!=0;break;
                case "effects":audioBus.enabled=e.amount!=0;break;
                case "stores":desk.stores=e.amount!=0;break;
                case "speed":speed=Mathf.Clamp(e.x,0,10);break;
                case "time":cycle=false;sky.SetTime(day=Mathf.Clamp01(e.x));break;
                case "size":actors.Size=desk.size=Mathf.Clamp(e.x,1,3);break;
                case "graphics":GraphicsOption(e.key,e.amount);break;
                case "distance":goal.dist=Mathf.Clamp(e.x,4,90);break;
                case "zoom":Zoom(e.x,false);break;
                case "home":Home();break;
                case "model":ShowModel(e.key,e.amount);break;
                case "perform":if(gallery)actors.Perform(e.key,e.other,e.x,e.item);break;
                case "lens":if(gallery)ZoomModel(e.x);break;
                case "recenter":if(gallery)CenterModel();break;
                case "freeze":if(gallery)pausedDisplay=e.amount==1;break;
                case "spin":if(gallery)desk.spin=e.amount==1;break;
                case "sundial":if(gallery){desk.sundial=Mathf.Clamp01(e.x);LightExhibit();}break;
                case "backdrop":if(gallery){SetBackdrop(e.amount);LightExhibit();}break;
                case "figure":
                    if(gallery&&desk.figure!=(e.amount==1)){
                        desk.figure=e.amount==1;
                        bool freeze=pausedDisplay;
                        ShowModel(displayed,costume);pausedDisplay=freeze;
                    }
                    break;
                case "tool":if(string.IsNullOrEmpty(e.key))Cancel();else Choose(e.key);break;
                case "menu":ToggleMenu();break;
                case "resume":Begin();break;
                case "clear":ClearCampaign();break;
                case "restart":reset=true;next=scenario;break;
                case "continue":continued=refresh=true;break;
                case "map":if(ValidName(e.key))next=e.key;break;
                case "goto":Release();goal.tx=e.x;goal.tz=e.z;break;
                case "army":Army(e.key);break;
                case "pick":if(frame.squads.Any(s=>s.id==e.id))Pick(e.id,e.shift);break;
                case "cancel":Cancel();break;
                case "dragon":case "order":case "trade":case "engine":case "demolish":case "recruit":case "train":case "dismiss":Send(e);break;
            }
        }
        void ToggleMenu(){
            if(menu){Begin();return;}
            drag=-1;wall.Clear();Save();menu=true;desk.resumed=Campaign&&string.IsNullOrEmpty(frame.lost);
        }
        void BackFromMenu(){
            // AppKit hands keyboard focus back to the map after a click.
            // Let the board decide whether Escape closes Settings or the menu.
            if(!attached||!painted||!desk.menu){Begin();return;}
            desk.menuBack++;paintAt=0;
        }
        void Home(){
            Release();var h=map.home;
            if(scenicView!=null){scenicView.yaw=h.yaw;scenicView.pitch=h.pitch;}
            goal.tx=h.tx;goal.tz=h.tz;goal.pitch=h.pitch;goal.dist=h.dist;goal.yaw=h.yaw;
        }
        void Zoom(float amount,bool anchor){
            float old=goal.dist;
            goal.dist=Mathf.Clamp(old*Mathf.Exp(-amount),4,90);
            if(tracking>=0||!anchor||!Physics.Raycast(view.ScreenPointToRay(Input.mousePosition),out var hit,1000))return;
            // Move the focus toward the ground under the pointer as the lens closes in.
            var d=(hit.point/Unit-map.At(cam.tx,cam.tz))*((old-goal.dist)/cam.dist);
            goal.tx+=d.x;goal.tz-=d.z;
        }
        void GraphicsOption(string option,int value){
            desk.custom=option!="auto";
            switch(option){
                case "auto":quality.Reset();break;
                case "res":desk.res=Mathf.Clamp(value,1,5);break;
                case "terrain":desk.terrain=Mathf.Clamp(value,1,4);break;
                case "light":desk.light=Mathf.Clamp(value,1,4);break;
                case "aa":desk.aa=Mathf.Clamp(value,1,3);break;
            }
            ApplyGraphics();
        }
        void Shot(string file){
            var path=Path.Combine(capture,file);
            ScreenCapture.CaptureScreenshot(path);
            if(painted&&visible)AcreSnapshot(path+".ui.png",Screen.width);
        }
    }
}

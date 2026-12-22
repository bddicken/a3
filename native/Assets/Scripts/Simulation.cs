using System;
using System.Globalization;
using System.Runtime.InteropServices;
using UnityEngine;

namespace Acre
{
    // Snapshot types are populated by JsonUtility using the field names in simulation.js.
#pragma warning disable CS0649
    [Serializable] public class CameraStart { public float tx,tz,dist,yaw,pitch; }
    [Serializable] public class Entry { public string key,name,desc,cost,brief,scenario,op,count; public int w,h; public bool done,busy; }
    [Serializable] public class Group { public string name; public Entry[] items; }
    [Serializable] public class Map {
        public CameraStart cam,home,menuCam;
        public Vector3 nest;
        public int border;
        public float[] hills;
        public string title,brief;
        public float[] heights;
        public int[] ground,seams,climate;
        public Entry[] levels;
        public Group[] groups;
        public string[] goods;
        public Entity[] props,indoors;
        public float Height(float x,float z) {
            x=Mathf.Clamp(x,0,63.999f);z=Mathf.Clamp(z,0,63.999f);
            int i=(int)z*65+(int)x;
            return Mathf.Lerp(Mathf.Lerp(heights[i],heights[i+1],x%1),Mathf.Lerp(heights[i+65],heights[i+66],x%1),z%1);
        }
        public Vector3 At(float x,float z,float lift=0) => new Vector3(x,Height(x,z)+lift,-z);
    }
    [Serializable] public class FlightPose {
        public Vector3[] positions;
        public Quaternion[] turns;
    }
    [Serializable] public class Breath {public float x,y,z,age;public bool hit;}
    [Serializable] public class Entity {
        public Breath fire;
        public bool inSight,duel;
        public float flyY,bank,pace,takeoff,cool,reach,aimY;
        public FlightPose pose,shell;
        public string kind,anim,carry,bubble,exchange;
        public int id,team,squad,variant,w,h,links,plot;
        public bool active,turned,afloat,timed,quiet;
        public float x,y,z,ox,oz,elapsed,deadT,atk,hurt,block,release,rot,scale,growth,dir,hp,progress,health;
        public Place station;
        public Pier pier;
        public string[] goods;
        public string making;
        public float work,aim;
    }
    [Serializable] public class Place { public string kind; public float x,z; }
    // A jetty from the shore (0) to its head (1), and the head of a slipway.
    [Serializable] public class Pier { public float x0,z0,x1,z1,dir,sx,sz;public bool slip; }
    // `slide` is how far down the slip she has come, and less than nothing once
    // she is afloat. `plank` is the side that lies to the shore.
    [Serializable] public class Hull {
        public string kind,name,order;
        public int id,team,squad,plank;
        public float x,z,dir,pace,helm,health,deadT,slide,reach,arc;
        public float[] course;
        public bool moored;
        public Entity[] crew;
        public string[] goods;
    }
    [Serializable] public class Land {
        public Entity[] trees,rocks,fields,rubble,scorch;
        public int[] road,seen;
        public float[] heights;
        public bool Known(int i)=>seen.Length==0||seen[i]>0;
    }
    [Serializable] public class Detail { public bool trade; public string name,desc,status,contents; public Entry[] actions; }
    [Serializable] public class Squad { public string kind,name;public int id,count,cols,target;public float x,z;public bool canHitAir,canHitShips,canHitLand; }
    [Serializable] public class Shot { public float x0,z0,x1,z1,t,dur,arc,h0,h1,flyY;public int team,from,target;public string kind; }
    [Serializable] public class Cue {
        public string name;
        public float x,z,gain,delay;
    }
    [Serializable] public class Frame {
        public Cue[] cues;
        public float[] grain;
        public int battleResult;
        public string[] sounds;
        public Shot[] shots;
        public Squad[] squads;
        public float time,clock,remaining;
        public bool won,auto;
        public string stock,message,lost;
        public int population,kills,losses;
        public Land land;
        public Entity[] buildings,people,impacts,timber;
        public Hull[] ships;
        public Detail info;
        public Entry[] goals,stores;
        public string timer;
    }
    [Serializable] public class Order {
        public string op,key,other,item;
        public int id,target=-1,amount; public int[] ids; public bool shift;
        public float x,z;
    }
    [Serializable] public class Quoted { public string text; }
#pragma warning restore CS0649

    // A private JavaScriptCore context with no network or native host functions.
    // Only generated code and fixed API calls are evaluated. Saves are passed as data.
    public sealed class Simulation : IDisposable
    {
        const string JS="/System/Library/Frameworks/JavaScriptCore.framework/JavaScriptCore";
        [DllImport(JS)] static extern IntPtr JSGlobalContextCreate(IntPtr cls);
        [DllImport(JS)] static extern void JSGlobalContextRelease(IntPtr ctx);
        [DllImport(JS)] static extern IntPtr JSStringCreateWithUTF8CString(string s);
        [DllImport(JS)] static extern void JSStringRelease(IntPtr s);
        [DllImport(JS)] static extern IntPtr JSEvaluateScript(IntPtr ctx,IntPtr source,IntPtr self,IntPtr url,int line,out IntPtr error);
        [DllImport(JS)] static extern IntPtr JSValueToStringCopy(IntPtr ctx,IntPtr value,IntPtr error);
        [DllImport(JS)] static extern UIntPtr JSStringGetLength(IntPtr s);
        [DllImport(JS)] static extern IntPtr JSStringGetCharactersPtr(IntPtr s);

        IntPtr context=JSGlobalContextCreate(IntPtr.Zero);
        public readonly string[] Missions;
        public Simulation() {
            Eval(Resources.Load<TextAsset>("Baked/Rules").text);
            Missions=Eval("acre.missions.join('|')").Split('|');
        }
        public void Dispose() {
            if(context!=IntPtr.Zero) JSGlobalContextRelease(context);
            context=IntPtr.Zero;
        }
        string Eval(string code) {
            var source=JSStringCreateWithUTF8CString(code);
            try {
                var result=JSEvaluateScript(context,source,IntPtr.Zero,IntPtr.Zero,1,out var error);
                var s=JSValueToStringCopy(context,error==IntPtr.Zero?result:error,IntPtr.Zero);
                try {
                    string text=Marshal.PtrToStringUni(JSStringGetCharactersPtr(s),(int)JSStringGetLength(s));
                    if(error!=IntPtr.Zero) throw new InvalidOperationException(text);
                    return text;
                } finally { JSStringRelease(s); }
            } finally { JSStringRelease(source); }
        }
        static string Quote(string value)=>JsonUtility.ToJson(new Quoted{text=value??""});
        public Map Start(string scenario,string save=null)=>JsonUtility.FromJson<Map>(
            Eval($"JSON.stringify(acre.start(({Quote(scenario)}).text,({Quote(save)}).text))"));
        public Frame Step(float dt,int selection)=>JsonUtility.FromJson<Frame>(
            Eval("JSON.stringify(acre.tick("+dt.ToString("0.######",CultureInfo.InvariantCulture)+","+selection+"))"));
        public Frame Finale(float t)=>JsonUtility.FromJson<Frame>(
            Eval("JSON.stringify(acre.finale("+t.ToString("0.######",CultureInfo.InvariantCulture)+"))"));
        public Entity Portrait(float t,int stage=0)=>JsonUtility.FromJson<Entity>(
            Eval("JSON.stringify(acre.portrait("+t.ToString("0.######",CultureInfo.InvariantCulture)+","+stage+"))"));
        public string InterfaceState(int selected)=>Eval("JSON.stringify(acre.interfaceState("+selected+"))");
        public Pier Berth(string key,int x,int z)=>JsonUtility.FromJson<Pier>(
            Eval($"JSON.stringify(acre.berth(({Quote(key)}).text,{x},{z}))"));
        public Vector3 Destination(float x,float z,bool flight)=>JsonUtility.FromJson<Vector3>(
            Eval(FormattableString.Invariant($"JSON.stringify(acre.destination({x:R},{z:R},{(flight?1:0)}))")));
        public bool Send(Order order)=>Eval("acre.command("+JsonUtility.ToJson(order)+")")=="true";
        public int LastBuilding=>int.Parse(Eval("acre.last"));
        public string Save(CameraStart cam=null)=>Eval(cam==null?"acre.save()":"acre.save("+JsonUtility.ToJson(cam)+")");
        public void Refresh()=>Eval("acre.refresh()");
    }
}

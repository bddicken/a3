using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using Object=UnityEngine.Object;

namespace Acre
{
    // Lines painted on the water, or on the beach where they come ashore. They
    // belong to the scene, so that a hull hides whatever lies behind her.
    sealed class Chalk : IDisposable
    {
        readonly Mesh mesh=new Mesh{name="Seamarks"};
        readonly Material paint=new Material(Resources.Load<Shader>("Seamark"));
        readonly List<Vector3> at=new List<Vector3>(),uv=new List<Vector3>();
        readonly List<Color> tint=new List<Color>();
        readonly List<int> index=new List<int>();
        readonly MeshRenderer show;
        readonly Map map;
        float half,time;
        public Chalk(Transform root,Map map){
            this.map=map;
            mesh.MarkDynamic();mesh.bounds=new Bounds(new Vector3(32,0,-32),new Vector3(90,20,90));
            show=Workshop.Show(Workshop.Node("Seamarks",root,Vector3.zero),new Workshop.Part{mesh=mesh,materials=new[]{paint}});
            show.shadowCastingMode=ShadowCastingMode.Off;
            show.motionVectorGenerationMode=MotionVectorGenerationMode.ForceNoMotion;
            show.enabled=false;
        }
        public void Dispose(){Object.Destroy(mesh);Object.Destroy(paint);}
        // About as wide on the glass from near by as from far off.
        public void Begin(float distance){
            at.Clear();uv.Clear();tint.Clear();index.Clear();
            half=.012f+.00125f*distance;time=Time.time;
        }
        public void End(){
            show.enabled=at.Count>0;
            if(!show.enabled)return;
            mesh.Clear(false);
            mesh.SetVertices(at);mesh.SetUVs(0,uv);mesh.SetColors(tint);mesh.SetTriangles(index,0,false);
        }
        Vector3 Lay(Vector2 p){
            float land=map.Height(p.x,p.y);
            return new Vector3(p.x,Mathf.Max(land+.05f,Swell.At(p.x,p.y,time)+.035f),-p.y);
        }
        void Corner(Vector2 p,float across,float along,float length,Color c){
            at.Add(Lay(p));uv.Add(new Vector3(across,along,length));tint.Add(c.linear);
        }
        void Side(int k){
            index.Add(k);index.Add(k+1);index.Add(k+3);
            index.Add(k);index.Add(k+3);index.Add(k+2);
        }
        public void Stroke(Vector2 a,Vector2 b,Color c,float weight=1){
            var d=b-a;
            float len=d.magnitude,w=half*weight;
            if(len<.001f)return;
            d*=w/len;
            var n=new Vector2(-d.y,d.x);
            int k=at.Count;
            Corner(a-d-n,-1,-1,len/w,c);Corner(a-d+n,1,-1,len/w,c);
            Corner(b+d-n,-1,len/w+1,len/w,c);Corner(b+d+n,1,len/w+1,len/w,c);
            Side(k);
        }
        // A line with no ends to it.
        public void Loop(Func<float,Vector2> path,int n,Color c,float weight=1){
            int k=at.Count;
            for(int i=0;i<=n;i++){
                var p=path((float)i/n);
                var d=(path((i+.5f)/n)-path((i-.5f)/n)).normalized*(half*weight);
                Corner(p+new Vector2(d.y,-d.x),-1,0,1,c);Corner(p+new Vector2(-d.y,d.x),1,0,1,c);
                if(i<n)Side(k+2*i);
            }
        }
        public void Dashes(Func<float,Vector2> path,float length,Color c,float dash=.42f,float gap=.5f,float from=0,float weight=1){
            for(float o=from;o<length;o+=dash+gap)Stroke(path(o),path(Mathf.Min(length,o+dash)),c,weight);
        }
    }

    // What the captain of the ships is shown: a line round each that is chosen,
    // where her guns bear, the way she has still to go, the reach of the shore
    // guns, and the plan of a new jetty.
    public sealed partial class Village
    {
        // The colours of the soldiers' marks (OrderSigns.cs), as they come to the eye.
        static readonly Color Peril=new Color(1,.27f,.12f),Gilt=new Color(1.22f,.93f,.31f,.95f),Pearl=new Color(1.08f,1.11f,1.05f,.95f),Mint=new Color(.5f,1.18f,.93f,.95f);
        Chalk chalk;
        static Color Faint(Color c,float a)=>new Color(c.r,c.g,c.b,a);
        static Vector2 Round(Vector2 p,float angle,float r)=>new Vector2(p.x+Mathf.Sin(angle)*r,p.y+Mathf.Cos(angle)*r);
        void Seamarks(){
            chalk.Begin(cam.dist);
            if((!hide||film!=null)&&!menu&&!Ended){
                int chosen=0;
                foreach(var s in frame.ships)if(squads.Contains(s.squad)&&s.deadT<=0&&s.slide<0){
                    chosen++;
                    Outline(s,s.squad==lit?Pearl:Gilt,1.25f);Course(s);
                }else if(s.squad>=0&&s.deadT<=0&&(s.squad==lit||attacked.Contains(s.squad)))
                    Outline(s,s.team!=0?Peril:Pearl,s.squad==lit?1.5f:1.25f);
                foreach(var s in frame.ships)
                    if(chosen<3&&squads.Contains(s.squad)&&s.deadT<=0&&s.slide<0&&s.reach>0)foreach(int side in new[]{-1,1})Broadside(s,side);
                foreach(var b in frame.buildings)
                    if(b.reach>0&&b.progress>=1&&(b.id==selected||chosen>0&&b.team==1))Danger(b);
                if(tool!=null&&aiming&&plan!=null&&(plan.x0!=0||plan.x1!=0)){
                    Strip(plan.x0,plan.z0,plan.dir,new Vector2(plan.x1-plan.x0,plan.z1-plan.z0).magnitude,.45f);
                    if(plan.slip)Strip(plan.sx,plan.sz,plan.dir,Actors.Ways,.95f);
                }
            }
            chalk.End();
        }
        void Outline(Hull s,Color c,float weight){
            var size=actors.Girth(s);
            float sn=Mathf.Sin(s.dir),cs=Mathf.Cos(s.dir);
            chalk.Loop(t=>{
                float a=t*Mathf.PI*2,along=Mathf.Cos(a)*(size.x*.5f+.22f),across=Mathf.Sin(a)*(size.y*.5f+.3f);
                return new Vector2(s.x+sn*along+cs*across,s.z+cs*along-sn*across);
            },40,c,weight);
        }
        void Broadside(Hull s,int side){
            float square=s.dir+side*Mathf.PI*.5f;
            var at=new Vector2(s.x,s.z);var c=Faint(Ivory,.55f);
            chalk.Dashes(o=>Round(at,square+(o/s.reach-s.arc),s.reach),2*s.arc*s.reach,c,.5f,.62f,.06f);
            foreach(int end in new[]{-1,1})
                chalk.Stroke(Round(at,square+end*s.arc,s.reach-.85f),Round(at,square+end*s.arc,s.reach),c);
        }
        // Counted back from the end of it, so that the marks keep still and she
        // uses them up as she comes to them.
        void Course(Hull s){
            if(s.course==null||s.course.Length<2)return;
            var way=new List<Vector2>();
            for(int i=s.course.Length-2;i>=0;i-=2)way.Add(new Vector2(s.course[i],s.course[i+1]));
            way.Add(new Vector2(s.x,s.z));
            float o=.6f,clear=actors.Girth(s).x*.5f;
            var c=Mint;
            for(int i=0;i+1<way.Count;i++){
                Vector2 a=way[i],b=way[i+1];
                float len=(b-a).magnitude,until=i+2==way.Count?len-clear:len;
                chalk.Dashes(d=>Vector2.Lerp(a,b,d/len),until,c,.42f,.5f,o);
                while(o<len)o+=.92f;
                o-=len;
            }
            chalk.Loop(t=>Round(way[0],t*Mathf.PI*2,.36f),18,c);
        }
        // Only the water within it is of any danger to a ship.
        void Danger(Entity b){
            var at=new Vector2(b.x,b.z);var c=Faint(b.team==1?Peril:Brass,.85f);
            int n=Mathf.RoundToInt(b.reach*Mathf.PI*2/.95f);
            for(int i=0;i<n;i++){
                Vector2 p=Round(at,i*Mathf.PI*2/n,b.reach),q=Round(at,(i+.54f)*Mathf.PI*2/n,b.reach);
                if(p.x>0&&p.y>0&&p.x<64&&p.y<64&&map.Height(p.x,p.y)<-.03f)chalk.Stroke(p,q,c,1.2f);
            }
        }
        void Strip(float x,float z,float dir,float len,float half){
            float sn=Mathf.Sin(dir),cs=Mathf.Cos(dir);
            Vector2 At(float along,float across)=>new Vector2(x+sn*along+cs*across,z+cs*along-sn*across);
            foreach(int side in new[]{-1,1})chalk.Dashes(o=>At(o,half*side),len,Sage,.6f,.0f);
            chalk.Stroke(At(0,-half),At(0,half),Sage);chalk.Stroke(At(len,-half),At(len,half),Sage);
        }
        // How sound her hull is, over the masthead: of the chosen, and of any that has been hit.
        void Soundness(){
            foreach(var s in frame.ships){
                if(s.squad<0||s.deadT>0||s.slide>=0||!squads.Contains(s.squad)&&s.health>=.999f)continue;
                var p=view.WorldToScreenPoint((actors.Deck(s)+Vector3.up*(actors.Mast(s)+.16f))*Unit);
                if(p.z<=0)continue;
                float x=p.x/scale-22,y=(Screen.height-p.y)/scale-6;
                Fill(new Rect(x-1,y-1,46,6),Ink);
                Fill(new Rect(x,y,44*s.health,4),s.team==1?Peril:Sage);
            }
        }
    }
}

using System.Collections.Generic;
using UnityEngine;
using Object=UnityEngine.Object;

namespace Acre
{
    // What a building by the sea has in the water: a jetty, a slipway with a
    // hull taking shape on it, and the goods that lie waiting for a ship. The
    // pieces are one tile long and are counted back from the head of the jetty,
    // so that the short one is at the landward end. See src/bld/harbour.js.
    sealed partial class Actors
    {
        public const float Ways=6.8f;
        const float Jetty=.46f;
        sealed partial class House {
            public Wharf wharf;
            public float aim;
            public bool laid;
        }
        sealed class Baulk {
            public Transform t;
            public Mesh wet;
            public Vector3 rest;
            public float due,start=-1;
            public bool down;
        }
        sealed class Wharf {
            public Pier pier;
            public float len,land,ways,sn,cs;
            public readonly List<Baulk> timbers=new List<Baulk>();
            public readonly List<Course> courses=new List<Course>();
            public Transform stocks,heap;
            public string making="",goods="";
            // The deck comes down a ramp from the shore and is level from there.
            public float Deck(float o){
                float run=Mathf.Min(len-.6f,Mathf.Max(.7f,Mathf.Abs(land-Jetty)*2.2f));
                return Mathf.Lerp(land+.05f,Jetty,o/run);
            }
            public bool Over(float x,float z,out float deck){
                float dx=x-pier.x0,dz=z-pier.z0;
                float along=dx*sn+dz*cs,across=dx*cs-dz*sn;
                deck=0;
                if(timbers.Count==0||!timbers[0].t.gameObject.activeSelf||along<0||along>len+.04f||Mathf.Abs(across)>.46f)return false;
                deck=Deck(along);
                return true;
            }
        }
        Wharf Lay(House h,Entity e){
            var p=e.pier;
            var w=new Wharf{pier=p,sn=Mathf.Sin(p.dir),cs=Mathf.Cos(p.dir),
                len=new Vector2(p.x1-p.x0,p.z1-p.z0).magnitude,land=map.Height(p.x0,p.z0)};
            var turn=Quaternion.Euler(0,-p.dir*Mathf.Rad2Deg,0);
            Transform Set(string part,float o,float y,float due){
                var t=kit.Decor("dock_"+part,h.t,new Vector3(p.x0+w.sn*o,y,-p.z0-w.cs*o)-h.t.localPosition);
                t.localRotation=turn;
                t.gameObject.SetActive(false);
                w.timbers.Add(new Baulk{t=t,rest=t.localPosition,due=due,
                    wet=part=="piles"?t.GetComponent<MeshFilter>().sharedMesh:null});
                return t;
            }
            int n=Mathf.CeilToInt(w.len);
            for(int i=n-1;i>=0;i--){
                float a=w.len-i-.5f,due=.3f+.52f*(n-1-i)/n;
                float up=w.Deck(Mathf.Max(0,a-.5f)),down=w.Deck(a+.5f);
                Set("piles",a+.42f,down,due);
                float size=a<.5f?a+.5f:1;
                var deck=Set("jetty",a<.5f?size*.5f:a,(up+down)*.5f,due+.26f/n);
                deck.localRotation=turn*Quaternion.Euler(-Mathf.Atan2(up-down,size)*Mathf.Rad2Deg,0,0);
                deck.localScale=new Vector3(1,1,size);
            }
            Set("jettyend",w.len-.5f,Jetty,.86f);
            if(p.slip){
                w.ways=map.Height(p.sx,p.sz);
                var slip=kit.Decor("dock_slipway",h.t,new Vector3(p.sx,w.ways+.05f,-p.sz)-h.t.localPosition);
                slip.localRotation=turn;slip.localScale=new Vector3(1,w.ways+.47f,1);
                slip.gameObject.SetActive(false);
                w.timbers.Add(new Baulk{t=slip,rest=slip.localPosition,due=.6f,wet=slip.GetComponent<MeshFilter>().sharedMesh});
            }
            return w;
        }
        // Wait until the joiner has driven each pair of piles. Tracing the
        // mesh also catches the angled braces and the slipway's lower rails.
        public void ChartWharves(Reef reef){
            foreach(var h in houses.Values){
                if(h.wharf==null)continue;
                foreach(var p in h.wharf.timbers)
                    if(p.wet&&p.start<0&&p.t.gameObject.activeSelf)reef.Pile(p.wet,p.t.localToWorldMatrix);
            }
            reef.PublishTimbers();
        }
        void Waterside(House h,Entity e){
            h.aim=e.aim;
            if(e.pier==null||e.pier.x0==0&&e.pier.x1==0)return;
            bool first=h.wharf==null;
            var w=h.wharf??=Lay(h,e);
            foreach(var p in w.timbers){
                if(e.progress<p.due||p.t.gameObject.activeSelf)continue;
                p.t.gameObject.SetActive(true);
                if(!first&&!SkipEffects)p.start=sceneryTime;
            }
            OnTheStocks(h,w,e,first);
            string goods=e.goods==null||e.progress<1?"":string.Join(",",e.goods);
            if(goods==w.goods)return;
            w.goods=goods;
            if(w.heap)Object.Destroy(w.heap.gameObject);
            w.heap=null;
            if(goods=="")return;
            w.heap=Workshop.Node("Goods",h.t,Vector3.zero);
            var stacks=h.model?.stacks;
            for(int i=0;i<e.goods.Length;i++){
                Vector3 at;
                if(stacks!=null&&stacks.Length>=i*3+3)at=new Vector3(stacks[i*3],stacks[i*3+1],-stacks[i*3+2]);
                else{
                    // At a shipyard they stand along the jetty, out of the way.
                    float o=w.len-1.05f-.37f*(i/2),across=i%2==0?-.2f:.2f;
                    at=new Vector3(w.pier.x0+w.sn*o+w.cs*across,w.Deck(o)+.004f,-w.pier.z0-w.cs*o+w.sn*across)-h.t.localPosition;
                }
                Stow(e.goods[i],w.heap,at,i*47%40-20-w.pier.dir*Mathf.Rad2Deg,.86f);
            }
        }
        // She grows from the keel up, a course at a time, with the shipwright's
        // hours. Her launch takes her up from exactly where she stood.
        void OnTheStocks(House h,Wharf w,Entity e,bool first){
            string kind=e.making??"";
            if(kind!=w.making){
                w.making=kind;w.courses.Clear();
                if(w.stocks)Object.Destroy(w.stocks.gameObject);
                w.stocks=null;
                if(kind==""||!w.pier.slip)return;
                var lines=Hulls[kind];
                float o=lines.len*.5f+.35f,drop=w.ways+.47f;
                w.stocks=Workshop.Node("On the stocks",h.t,new Vector3(w.pier.sx+w.sn*o,
                    w.ways+.05f-o/Ways*drop+lines.keel+.08f*drop,-w.pier.sz-w.cs*o)-h.t.localPosition);
                w.stocks.localRotation=Quaternion.Euler(-Mathf.Atan2(drop,Ways)*Mathf.Rad2Deg,-w.pier.dir*Mathf.Rad2Deg,0);
                foreach(var lift in Workshop.Divide(kit.Read((e.team==1?"foe_":"")+kind))){
                    var piece=Workshop.Node("Strake",w.stocks,lift.pivot);
                    Workshop.Show(piece,lift.part);
                    piece.gameObject.SetActive(false);
                    w.courses.Add(new Course{piece=piece,lift=lift,start=-1});
                }
            }
            if(!w.stocks)return;
            foreach(var c in w.courses){
                if(c.lift.progress>e.work+.03f||c.piece.gameObject.activeSelf)continue;
                c.piece.gameObject.SetActive(true);
                if(!first&&!SkipEffects)c.start=sceneryTime;
            }
        }
        // Piles are driven, boards are laid, and strakes are knocked home.
        void Carpentry(House h){
            var w=h.wharf;
            foreach(var p in w.timbers){
                if(p.start<0)continue;
                float t=(sceneryTime-p.start)/.36f;
                if(t<1){p.t.localPosition=p.rest+Vector3.up*(.86f*(1-t*t));continue;}
                p.t.localPosition=p.rest;p.start=-1;
                var at=h.t.localPosition+p.rest;
                bool sea=map.Height(at.x,-at.z)<-.02f;
                if(sea){
                    var spot=new Vector3(at.x,.03f,at.z);
                    impacts.Splash(spot,1.1f);wakes.Ring(at.x,-at.z,.9f,.2f,1.3f);
                }else impacts.Earth(at,.4f,3);
                Sound?.Invoke("knock",at,.84f);
            }
            if(!w.stocks)return;
            foreach(var c in w.courses){
                if(c.start<0)continue;
                float t=(sceneryTime-c.start)/.42f;
                var at=c.lift.pivot;
                if(t<.7f){
                    float k=1-t*t/.49f;
                    c.piece.localPosition=at+new Vector3(0,.42f*k,0);
                    c.piece.localRotation=Quaternion.Euler(3*k,0,(c.lift.course%2*2-1)*4*k);
                    continue;
                }
                if(c.piece.localPosition!=at){
                    var point=h.t.localPosition+w.stocks.localPosition+w.stocks.localRotation*at;
                    impacts.Splinters(point,4,false,.6f);
                    Sound?.Invoke("knock",point,.7f);
                }
                c.piece.localPosition=at;c.piece.localRotation=Quaternion.identity;
                float dip=Mathf.Sin(Mathf.PI*Mathf.Clamp01((t-.7f)/.3f));
                c.piece.localScale=new Vector3(1+.02f*dip,1-.05f*dip,1+.02f*dip);
                if(t>=1){c.piece.localScale=Vector3.one;c.start=-1;}
            }
        }
        // The guns of a battery come round to where they are to fire.
        void Train(House h,Transform guns,float step){
            var to=Quaternion.Euler(0,-h.aim*Mathf.Rad2Deg,0);
            guns.localRotation=h.laid?Quaternion.RotateTowards(guns.localRotation,to,step*84):to;
            h.laid=true;
        }
    }
    sealed partial class Landscape
    {
        // Nothing grows up through the boards of a jetty or between the ways.
        static void Waterfront(Entity[] buildings,bool[] used){
            foreach(var e in buildings){
                var p=e.pier;
                if(p==null||p.x0==0&&p.x1==0)continue;
                float sn=Mathf.Sin(p.dir),cs=Mathf.Cos(p.dir);
                void Clear(float x,float z,float across,float o){
                    int tx=Mathf.FloorToInt(x+sn*o+cs*across),tz=Mathf.FloorToInt(z+cs*o-sn*across);
                    if(tx>=0&&tx<64&&tz>=0&&tz<64)used[tz*64+tx]=true;
                }
                float len=new Vector2(p.x1-p.x0,p.z1-p.z0).magnitude;
                for(float o=.25f;o<len;o+=.5f)Clear(p.x0,p.z0,0,o);
                if(p.slip)for(float o=.25f;o<7;o+=.5f)for(int a=-1;a<=1;a++)Clear(p.sx,p.sz,a*.9f,o);
            }
        }
    }
}

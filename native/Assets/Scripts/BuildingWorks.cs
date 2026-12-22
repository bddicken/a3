using System.Collections.Generic;
using UnityEngine;
using Object=UnityEngine.Object;

namespace Acre
{
    sealed partial class Actors
    {
        sealed partial class House {
            public Yard works;
            public float complete=-1,health=1;
            public Transform blaze;
            public float smoke,shake;
            public int fire;
        }
        sealed class Course {
            public Workshop.Lift lift;
            public Transform piece;
            public float start;
        }
        sealed class Yard {
            public Transform t,stores,frame,crane,hoist,load;
            public Transform[] tiers;
            public BoxCollider box;
            public readonly List<Course> lifts=new List<Course>();
            public float progress,activity,travel;
            public Vector3 boom;
        }
        static float Ease(float v)=>Mathf.SmoothStep(0,1,v);
        Yard Prepare(House h,Entity e){
            var y=new Yard{t=Workshop.Node("Works",h.t,Vector3.zero)};
            y.t.gameObject.layer=2;
            y.t.gameObject.AddComponent<Site>().id=e.id;
            y.box=y.t.gameObject.AddComponent<BoxCollider>();
            var size=e.w+"x"+e.h;
            y.stores=kit.Decor("yard_"+size,y.t,Vector3.zero);
            y.frame=Workshop.Node("Staging",y.t,Vector3.zero);
            // Short jobs on palisades need one platform, not a whole crane.
            if(h.model==null){
                y.tiers=new[]{kit.Decor("lift_"+size,y.frame,Vector3.zero)};
                return y;
            }
            h.building.gameObject.SetActive(false);
            int count=Mathf.Clamp(Mathf.CeilToInt(h.model.height*.81f/.73f),1,7);
            y.tiers=new Transform[count];
            for(int j=0;j<count;j++){
                var deck=y.tiers[j]=kit.Decor("lift_"+size,y.frame,Vector3.up*(.73f*j));
                if((j&1)==1)deck.localRotation=Quaternion.Euler(0,180,0);
            }
            foreach(var lift in Workshop.Divide(h.model)){
                var piece=Workshop.Node("Lift",y.t,lift.pivot);
                piece.gameObject.SetActive(false);
                Workshop.Show(piece,lift.part);
                y.lifts.Add(new Course{piece=piece,lift=lift,start=-1});
            }
            y.boom=new Vector3(.5f*e.w,.71f,.192f*e.h);
            y.crane=kit.Decor("jib",y.frame,y.boom);
            y.crane.localRotation=Quaternion.Euler(0,-74,0);
            y.hoist=kit.Decor("hoist",y.crane,new Vector3(0,.271f,.589f));
            y.load=kit.Decor("sling",y.crane,Vector3.zero);
            return y;
        }

        void Progress(House h,Entity e){
            if(e.progress>=1){
                if(h.works!=null){
                    Object.Destroy(h.works.t.gameObject);h.works=null;
                    h.building.localScale=Vector3.one;
                    h.building.gameObject.SetActive(true);
                    if(!SkipEffects)h.complete=sceneryTime;
                }
                Damage(h,e);
                return;
            }
            bool first=h.works==null;
            var y=h.works??=Prepare(h,e);
            if(!first&&y.progress==e.progress)return;
            if(e.progress>y.progress)y.activity=sceneryTime+.52f;
            y.progress=e.progress;
            float high=.73f*Mathf.Clamp(1+(y.tiers.Length-1)*e.progress*1.2f,1,y.tiers.Length);
            if(h.model==null){
                h.building.localScale=new Vector3(1,Mathf.Lerp(.05f,1,e.progress),1);
                high=Mathf.Max(high,1.674f*e.progress);
            }
            foreach(var c in y.lifts){
                if(c.lift.progress>e.progress)continue;
                high=Mathf.Max(high,c.lift.pivot.y+c.lift.part.mesh.bounds.extents.y);
                if(c.piece.gameObject.activeSelf)continue;
                c.piece.gameObject.SetActive(true);
                if(!first&&!SkipEffects)c.start=sceneryTime;
            }
            y.box.size=new Vector3(e.w,high,e.h);
            y.box.center=Vector3.up*(high*.5f);
        }
        void RaiseFrame(House h,Yard y,float step){
            // A course drops, rocks and settles even when the next delivery
            // has to wait. The hoist itself runs only as people put in work.
            float p=y.progress;
            float tiers=1+(y.tiers.Length-1)*Ease((p-.067f)*1.23f);
            for(int j=0;j<y.tiers.Length;j++){
                var deck=y.tiers[j];float lift=Ease(tiers-j);
                bool on=lift>.001f;
                if(deck.gameObject.activeSelf!=on)deck.gameObject.SetActive(on);
                if(on&&deck.localScale.y!=lift)deck.localScale=new Vector3(1,lift,1);
            }
            float down=Ease((p-.902f)/.102f);
            y.frame.localPosition=Vector3.down*(down*down*(tiers*.73f+.75f));
            y.stores.localPosition=Vector3.down*Ease((p-.853f)*7.5f)*.639f;
            if(y.crane){
                if(y.activity>sceneryTime)y.travel+=step;
                float swing=Mathf.Sin(sceneryTime*4.313f+y.boom.z);
                y.boom.y=.705f*tiers;y.crane.localPosition=y.boom;
                float path=.5f-.5f*Mathf.Cos(y.travel*3.678f);
                float len=.125f+(1-Ease(path))*(y.boom.y-.318f);
                y.hoist.localScale=new Vector3(1,len,1);
                var sway=Quaternion.Euler(swing*4.65f,0,6.8f*Mathf.Cos(sceneryTime*3.14f));
                y.hoist.localRotation=sway;
                y.load.localPosition=y.hoist.localPosition+sway*Vector3.down*(len+.367f);
                y.load.localRotation=sway*Quaternion.Euler(0,31*swing,0);
                y.crane.localRotation=Quaternion.Euler(0,84-59*Ease(path),0);
            }
            foreach(var c in y.lifts){
                if(c.start<0)continue;
                float t=(sceneryTime-c.start)/.431f;
                float dir=c.lift.course%2==0?1:-1;
                var pt=c.piece;
                var at=c.lift.pivot;
                if(t<.64f){
                    float f=t/.64f;
                    float k=1-f*f;
                    float height=c.lift.course/8==4?.628f:.391f;
                    pt.localPosition=at+new Vector3(dir*.099f*k,k*height,-.061f*k);
                    pt.localRotation=Quaternion.Euler(4.4f*k,dir*7.5f*k,-dir*6.22f*k);
                    pt.localScale=Vector3.one*(.36f+.64f*Ease(t/.451f));
                }else{
                    if(pt.localPosition.y>at.y){
                        var point=h.t.localPosition+h.t.localRotation*at;
                        point.y-=c.lift.part.mesh.bounds.extents.y*.62f;
                        bool stone=c.lift.course<16;
                        impacts.Earth(point,.537f,4,stone);
                        impacts.Splinters(point,6,stone,.787f);
                        Sound?.Invoke(stone?"stone":"knock",point,.891f);
                    }
                    float k=Mathf.Sin(Mathf.PI*Mathf.Clamp01((t-.64f)/.36f));
                    pt.localPosition=at;pt.localRotation=Quaternion.identity;
                    pt.localScale=new Vector3(1+.021f*k,1-.064f*k,1+.021f*k);
                    if(t>=1){pt.localScale=Vector3.one;c.start=-1;}
                }
            }
        }
        void AnimateHouse(House h,float step,Vector3 eye){
            if(h.works!=null)RaiseFrame(h,h.works,step);
            if(h.complete>=0){
                float t=(sceneryTime-h.complete)/.54f;
                float lift=Mathf.Sin(t*Mathf.PI*2.71f)*Mathf.Pow(Mathf.Clamp01(1-t),1.621f);
                h.building.localScale=new Vector3(1-.036f*lift,1+.083f*lift,1-.036f*lift);
                if(t>=1)h.complete=-1;
            }
            if(h.shake>0){
                h.shake=Mathf.Max(h.shake-step,0);
                h.building.localRotation=Quaternion.Euler(Mathf.Sin(h.shake*36.2f)*h.shake*3,0,Mathf.Sin(h.shake*49)*h.shake*4);
            }
            if(h.blaze)Burn(h,step,eye);
        }
    }
}

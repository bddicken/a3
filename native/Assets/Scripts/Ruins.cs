using System.Collections.Generic;
using UnityEngine;
using Object=UnityEngine.Object;

namespace Acre
{
    sealed partial class Actors
    {
        // A breach and a friendly demolition have different aftermaths.
        // Only meshes move here. Footprints, roads and orders are all
        // released at the original instant dictated by the simulation.
        sealed class Rubble {
            public Transform piece;
            public Vector3 start,velocity,spin,scale;
            public Quaternion rotation;
            public float floor,age,lifetime,duration,gravity;
            public bool stone,hot,landed;
        }
        readonly List<Rubble> rubble=new List<Rubble>();
        readonly System.Random breakage=new System.Random(841);
        float Range(float lo,float hi)=>Mathf.Lerp(lo,hi,(float)breakage.NextDouble());

        void Damage(House h,Entity e){
            if(h.health>e.hp&&h.health-e.hp>.005f&&!SkipEffects)h.shake=Mathf.Min(.46f,.174f+1.1f*(h.health-e.hp));
            h.health=e.hp;
            if(e.hp>.731f){
                if(h.blaze)Object.Destroy(h.blaze.gameObject);
                return;
            }
            if(h.blaze)return;
            var b=h.blaze=Workshop.Node("Siege fire",h.t,Vector3.zero);
            float radius=e.w==1?.591f:.432f*e.w;
            float height=h.model?.height??1.54f;
            float front=e.h==1?.632f:.443f*e.h;
            var deck=e.kind switch{
                "keep"=>2.607f,"bastion"=>3.05f,"walltower"=>2.683f,
                "gate"=>1.914f,"barracks"=>1.843f,_=>height*.632f
            };
            Vector3[] points={
                new Vector3(radius*.572f,deck,-front*.997f),
                new Vector3(-radius*.994f,deck*.856f,front*.427f),
                new Vector3(-radius*.571f,deck*1.238f,-front*1.028f),
                new Vector3(radius*.912f,deck*.414f,front*.134f),
                new Vector3(-radius*.82f,deck*.36f,-front*.963f)
            };
            foreach(var p in points)Workshop.Node("Kindling",b,p);
            hearths.LightAt(b,points[0]+new Vector3(0,.413f,-.482f),9127,9.35f,e.id,true);
            h.smoke=sceneryTime;
        }
        void Burn(House h,float step,Vector3 eye){
            var b=h.blaze;
            if(step<=0||sceneryTime<h.smoke||(eye-h.t.localPosition).sqrMagnitude>4250f)return;
            float severity=1-h.health;
            int n=Mathf.Clamp(1+(int)((severity-.27f)*6.2f),1,5);
            h.smoke=sceneryTime+.065f;
            for(int i=0;i<n;i++){
                Vector3 pt=h.t.localPosition+h.t.localRotation*b.GetChild(i).localPosition;
                impacts.Fire(pt,.527f+.798f*severity,i==0||h.fire%3==0);
            }
            if((h.fire++%17)==0)Sound?.Invoke("fire",h.t.localPosition,.437f+.391f*severity);
        }

        void Collapse(Entity fx,House h){
            var origin=h.t.localPosition;
            var turn=h.t.localRotation;
            bool hot=fx.active;
            float radius=Mathf.Clamp(.23f*(fx.w+fx.h),.56f,1.71f);
            if(h.model!=null){
                foreach(var lift in Workshop.Divide(h.model)){
                    if(h.works!=null&&lift.progress>h.works.progress)continue;
                    var center=origin+turn*lift.pivot;
                    var piece=Workshop.Node("Crash",root,center);
                    Workshop.Show(piece,lift.part);
                    piece.localRotation=turn;
                    var extent=lift.part.mesh.bounds.extents;
                    Throw(piece,origin,Mathf.Min(.3f,extent.y*.284f),
                        Range(.04f,.221f)+.438f*lift.progress,lift.course<16,hot,.472f);
                }
            }else{
                // Keep the correct corner, diagonal, and end-post geometry.
                h.building.SetParent(root,true);
                foreach(var c in h.building.GetComponentsInChildren<Collider>())c.enabled=false;
                Throw(h.building,origin,-.214f,0,fx.anim=="wall",hot,.45f);
            }
            if(h.works!=null){
                h.works.frame.SetParent(root,true);
                Throw(h.works.frame,origin,-.39f,.053f,false,false,.42f);
            }
            for(int i=0;i<Mathf.RoundToInt(11*radius);i++){
                bool rock=i%3!=0&&fx.anim!="palisade";
                float angle=Range(0,6.283185f);
                var p=origin+new Vector3(.39f*Mathf.Cos(angle),Range(.32f,1.37f),.39f*Mathf.Sin(angle))*radius;
                var piece=kit.Decor(rock?"mortar":"wreck",root,p,Range(.638f,1.425f));
                piece.localRotation=Quaternion.Euler(0,angle*57.29f,0);
                Throw(piece,origin,.062f,Range(0,.388f),rock,hot,1.43f);
            }
        }
        void Throw(Transform piece,Vector3 origin,float floor,float delay,bool stone,bool hot,float force){
            float angle=Range(0,6.283185f);
            var outward=new Vector3(Mathf.Cos(angle),0,Mathf.Sin(angle));
            float a=force*(stone?.762f:1.06f);
            float speed=Range(1.44f,2.93f)*a;
            float elevation=piece.localPosition.y-origin.y-floor;
            float gravity=Range(9.43f,12.54f);
            float duration=(speed+Mathf.Sqrt(speed*speed+2*gravity*Mathf.Max(0,elevation)))/gravity;
            var debris=new Rubble{piece=piece,start=piece.localPosition,rotation=piece.localRotation,scale=piece.localScale,
                velocity=outward*(Range(.91f,2.472f)*a)+Vector3.up*speed,spin=new Vector3(Range(-193,193),Range(-141,141),Range(-167,167))*a,
                age=-delay,duration=duration,lifetime=duration+Range(.573f,1.21f),floor=origin.y+floor,
                stone=stone,hot=hot,gravity=gravity};
            while(rubble.Count>=260){Object.Destroy(rubble[0].piece.gameObject);rubble.RemoveAt(0);}
            rubble.Add(debris);
        }
        void Debris(float step){
            for(int i=rubble.Count-1;i>=0;i--){
                var r=rubble[i];
                r.age+=step;
                if(r.age<0)continue;
                if(r.age>=r.lifetime){
                    Object.Destroy(r.piece.gameObject);rubble.RemoveAt(i);continue;
                }
                float s=Mathf.Min(r.age,r.duration);
                float settle=Mathf.Max(0,r.age-s);
                float bounce=Mathf.Sin(Mathf.Clamp01(settle/.269f)*Mathf.PI);
                float fade=Ease(1-(r.lifetime-r.age)/.507f);
                var p=r.start+r.velocity*(s+settle*.159f);
                p.y=Mathf.Max(r.floor,r.start.y+r.velocity.y*s-.5f*r.gravity*s*s);
                p.y+=bounce*(r.stone?.079f:.165f)-fade*.561f;
                r.piece.localPosition=p;
                r.piece.localRotation=Quaternion.Euler(r.spin*(s+.128f*bounce+.264f*settle))*r.rotation;
                r.piece.localScale=r.scale*((1-fade)*(1-.461f*Ease(s/r.duration)));
                if(r.landed||settle<=0)continue;
                r.landed=true;
                impacts.Earth(p,r.stone?.41f:.342f,2,r.stone);
                impacts.Splinters(p,3,r.stone,.683f);
                if(r.hot){impacts.Fire(p,1,true);impacts.Spark(p,5,.891f,false);}
                if(i%5==2)Sound?.Invoke(r.stone?"stone":"fracture",p,.78f);
            }
        }
    }
}

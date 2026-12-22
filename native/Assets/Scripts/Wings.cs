using UnityEngine;
using Object=UnityEngine.Object;

namespace Acre
{
    sealed partial class Actors
    {
        sealed partial class Person { public Drake drake; }
        sealed partial class House { public Nest nest; }
        sealed class Drake {
            public Transform t;
            public Workshop.Model model;
            public Transform[] bones;
            public Entity state;
            public Vector3 muzzle;
            public float lastFire=-1,nextFire;
            public bool landed;
            public Transform fire;
            public MeshRenderer volume;
            public Light throat,scorch;
            public Vector3[] screens;
            public void Apply(FlightPose pose){
                if(pose?.positions==null)return; // Unposed gallery stand
                for(int i=0;i<bones.Length;i++)
                    bones[i].SetLocalPositionAndRotation(pose.positions[i],pose.turns[i].normalized);
            }
        }
        sealed class Nest {
            public Transform t;
            public Drake egg,young;
            public Entity state;
        }
        // The same identity-bind rig is used for people and flying units.
        static void Mount(Workshop.Model model,Transform t,out Transform[] bones,out SkinnedMeshRenderer skin){
            bones=new Transform[model.bones];
            for(int i=0;i<bones.Length;i++)bones[i]=Workshop.Node("Joint",t,Vector3.zero);
            skin=t.gameObject.AddComponent<SkinnedMeshRenderer>();
            skin.bones=bones;skin.rootBone=t;skin.updateWhenOffscreen=false;
        }
        Drake Dragon(Transform t,Entity e,string kind="dragon"){
            var d=new Drake{t=t,model=kit.Read(kind+e.team),state=e};
            Mount(d.model,t,out d.bones,out var skin);
            var part=d.model.parts["main"];
            skin.sharedMesh=part.mesh;skin.sharedMaterials=part.materials;
            // Include the upstroke, outstretched fingers and rolling dive.
            skin.localBounds=new Bounds(Vector3.zero,Vector3.one*(kind=="egg"?3.8f:13.4f));
            return d;
        }
        public float HitDragon(Entity e,Camera view,Vector2 pointer){
            if(!people.TryGetValue(e.id,out var a)||a.drake==null)return 1;
            var d=a.drake;
            var targets=d.model.targets;
            var points=d.screens??=new Vector3[targets.Length];
            float pixels=.5f*view.pixelHeight*view.projectionMatrix.m11*d.t.lossyScale.x;
            float best=1;
            for(int i=0;i<targets.Length;i++){
                var pt=targets[i];
                var p=points[i]=view.WorldToScreenPoint(d.bones[pt.j].TransformPoint(pt.p));
                var q=points[pt.link];
                if(p.z<view.nearClipPlane||q.z<view.nearClipPlane)continue;
                Vector2 axis=q-p,off=pointer-(Vector2)p;
                float k=Mathf.Clamp01(Vector2.Dot(axis,off)/Mathf.Max(.001f,axis.sqrMagnitude));
                float r=Mathf.Max(19,pt.width*pixels/Mathf.Lerp(p.z,q.z,k));
                best=Mathf.Min(best,(off-axis*k).magnitude/r);
            }
            return best;
        }
        void Fly(Drake d,float step){
            var e=d.state;
            float scale=(e.scale>0?e.scale:1)*Size/1.8f;
            d.t.localScale=Vector3.one*scale;
            d.Apply(e.pose);
            var skull=d.bones[d.model.head];
            var jaw=skull.localPosition+skull.localRotation*d.model.mouth;
            d.muzzle=d.t.localPosition+d.t.localRotation*jaw*scale;
            Breathe(d,step);
            if(e.anim=="die"&&!d.landed&&e.deadT>=1.27f){
                d.landed=true;
                if(!SkipEffects&&e.deadT<1.87f)Fall(d.t.localPosition);
            }
        }
        void Brood(House h,Entity e){
            if(e.kind!="dragonfarm"||e.progress<1)return;
            if(h.nest==null){
                var nest=map.nest;nest.z=-nest.z;
                h.nest=new Nest{t=Workshop.Node("Brood",h.building,nest)};
            }
            var n=h.nest;
            n.state=e;
            if(e.shell?.positions!=null&&e.shell.positions.Length>0){
                if(n.egg==null)n.egg=Dragon(Workshop.Node("Egg",n.t,Vector3.zero),e,"egg");
            }else if(n.egg!=null){Object.Destroy(n.egg.t.gameObject);n.egg=null;}
            if(e.anim=="hatchling"){
                if(n.young==null){
                    n.young=Dragon(Workshop.Node("Hatchling",n.t,Vector3.zero),e,"hatchling");
                    if(!SkipEffects&&e.growth<.009f){
                        var pt=h.t.localPosition+n.t.localPosition+Vector3.up*.43f;
                        impacts.Spark(pt,16,.872f);impacts.Celebrate(pt,.61f,22,e.team>0);
                    }
                }
            }else if(n.young!=null){Object.Destroy(n.young.t.gameObject);n.young=null;}
        }
        void Nursery(House h){
            var n=h.nest;
            var e=n.state;
            if(n.egg!=null){
                n.egg.Apply(e.shell);
                n.egg.t.localScale=Vector3.one*(1-(e.anim=="hatchling"?Ease((e.growth-.0031f)*54):0));
            }
            if(n.young==null)return;
            var t=n.young.t;
            float emerge=Ease(e.growth*183),settle=Ease((e.growth-.01f)*94);
            t.localScale=Vector3.one*e.scale*Mathf.Lerp(.29f,1,emerge);
            t.localPosition=Vector3.up*(1.113f*e.scale+.048f+.51f*(1-settle)-.43f*(1-emerge));
            t.localRotation=Quaternion.Euler(0,-17+Mathf.Sin(sceneryTime*.62f)*12,0);
            n.young.Apply(e.pose);
        }
    }
}

using UnityEngine;
using System.Collections.Generic;

namespace Acre
{
    sealed partial class Actors
    {
        // Geometry is pooled by kind. A disappearing arrow can never move a
        // trail to another bowman's shaft or change the colour of a volley.
        sealed class Missile {
            public Transform t;
            public int slot=-1;
            MeshRenderer renderer;
            MeshFilter filter;
            public float age;
            public Vector3 point;
            public Quaternion facing;
            public Missile(Transform root) {
                t=Workshop.Node("Flight",root,Vector3.zero);
                filter=t.gameObject.AddComponent<MeshFilter>();
                renderer=t.gameObject.AddComponent<MeshRenderer>();
            }
            public void Load(Workshop kit,int id) {
                if(id==slot)return;
                var part=kit.Read(Projectiles[id]).parts["main"];
                filter.sharedMesh=part.mesh;renderer.sharedMaterials=part.materials;
                slot=id;
            }
            // Blurred by its own motion, except in the frame in which it takes
            // over from a shot that has landed: that one may have been far off.
            public void Place(Vector3 p) {
                bool flies=t.gameObject.activeSelf&&(t.localPosition-p).sqrMagnitude<2.3f;
                renderer.motionVectorGenerationMode=flies?MotionVectorGenerationMode.Object:MotionVectorGenerationMode.Camera;
                t.localPosition=p;
                if(!t.gameObject.activeSelf)t.gameObject.SetActive(true);
            }
        }
        static readonly string[] Projectiles={"shot_arrow0","shot_arrow1","shot_bolt0","shot_bolt1","shot_stone0","shot_stone1","shot_ball0","shot_ball1"};
        readonly List<Missile> missiles=new List<Missile>(),embedded=new List<Missile>();
        Shot[] flying;
        int cursor;
        static int Slot(string kind,int team)=>(kind=="ball"?6:kind=="stone"?4:kind=="bolt"?2:0)+(team==1?1:0);
        // Over the sea a shot leaves and arrives above the water, not its bed.
        Vector3 Above(float x,float z,float lift)=>new Vector3(x,Mathf.Max(0,map.Height(x,z))+lift,-z);
        float Contact(int target) {
            if(target<0||!houses.TryGetValue(target,out var h))return .15f;
            return Mathf.Clamp((h.model?.height??1.47f)*.55f,.72f,2.4f);
        }
        void Receive(Entity fx){
            if(fx.kind=="wing"){Gust(fx);return;}
            if(Naval(fx))return;
            if(fx.kind=="stuck"){
                if(embedded.Count<128)embedded.Add(new Missile(root));
                var arrow=embedded[cursor];
                cursor=(cursor+1)%128;
                arrow.Load(kit,Slot(fx.anim,fx.team));
                arrow.age=0;arrow.point=map.At(fx.x,fx.z,-.036f);
                arrow.facing=Quaternion.LookRotation(new Vector3(Mathf.Sin(fx.dir)*.56f,-.89f,-Mathf.Cos(fx.dir)*.56f));
            }
            if(fx.kind=="treeFall"&&fx.active)Fell(fx);
            if(fx.kind=="razed"&&!fx.quiet&&houses.TryGetValue(fx.id,out var place))Collapse(fx,place);
            if(fx.kind=="built"&&!fx.quiet)Celebrate(fx);
            Vector3? contact=null;
            if(fx.flyY>0)contact=new Vector3(fx.x,fx.flyY,-fx.z);
            else if(fx.kind=="block"||fx.kind=="hit"){
                var p=map.At(fx.x,fx.z);float best=.44f;
                foreach(var a in people.Values){
                    if(!a.skin||!a.soldier)continue;
                    var dx=a.to.x-p.x;var dz=a.to.z-p.z;
                    float d=dx*dx+dz*dz;
                    if(d>=best)continue;
                    best=d;
                    // The unit origin is at its heels. Strike the outward face
                    // of the raised guard, well above the long grass.
                    float lift=Horseman(a)?.526f:.364f;
                    contact=a.to+(Vector3.up*lift-a.t.forward*.151f)*Size;
                }
            }
            impacts.Show(fx,Contact(fx.id),contact);
        }
        void Volley(float step){
            if(flying==null)return;
            int used=0;
            foreach(var s in flying){
                bool stone=s.kind=="stone",ball=s.kind=="ball";
                float f=Mathf.Clamp01(s.t/Mathf.Max(.01f,s.dur));
                Vector3 a=ball?new Vector3(s.x0,s.h0,-s.z0):Above(s.x0,s.z0,s.h0);
                Vector3 b=s.flyY>0?new Vector3(s.x1,s.flyY,-s.z1):Above(s.x1,s.z1,stone?Contact(s.target):s.h1>0?s.h1:.15f);
                if(stone&&s.from>=0&&people.TryGetValue(s.from,out var owner)&&owner.stone){
                    const float release=.206f;
                    if(s.t<release)continue;
                    f=Mathf.Clamp01((s.t-release)/Mathf.Max(.05f,s.dur-release));
                    var local=owner.arm.localPosition+Quaternion.Euler(-1.26f*Mathf.Rad2Deg,0,0)*owner.cup;
                    // Use the launch position even if the engine has moved.
                    a=map.At(s.x0,s.z0,.014f)+Quaternion.LookRotation(Vector3.Scale(b-a,new Vector3(1,0,1)))*Quaternion.Euler(0,180,0)*(local*Size);
                }
                if(used==missiles.Count)missiles.Add(new Missile(root));
                var missile=missiles[used++];
                missile.Load(kit,Slot(s.kind,s.team));
                var point=Vector3.Lerp(a,b,f)+Vector3.up*(Mathf.Sin(f*Mathf.PI)*s.arc);
                var dir=(b-a+Vector3.up*(Mathf.PI*Mathf.Cos(f*Mathf.PI)*s.arc)).normalized;
                var t=missile.t;
                if(ball){
                    missile.Place(point);t.localScale=Vector3.one;
                }else if(stone){
                    missile.Place(point);t.localRotation=Quaternion.Euler(294*s.t,138*s.t,226*s.t);
                    t.localScale=Vector3.one*(.68f+.32f*Mathf.Clamp01(6*f));
                }else{
                    float len=s.kind=="bolt"?.392f:.534f;
                    t.localScale=Vector3.one;
                    missile.Place(point-dir*(len*Mathf.Lerp(.12f,1,f)));
                    t.localRotation=dir.sqrMagnitude>.5f?Quaternion.LookRotation(dir):Quaternion.identity;
                }
            }
            for(int i=used;i<missiles.Count;i++){
                var obj=missiles[i].t.gameObject;
                if(!obj.activeSelf)break;
                obj.SetActive(false);
            }
            foreach(var m in embedded){
                if(m.age>=6)continue;
                m.age+=step;
                if(m.age>=6){m.t.gameObject.SetActive(false);continue;}
                var t=m.t;
                t.localRotation=m.facing*Quaternion.Euler(0,8.1f*Mathf.Sin(47*m.age)*Mathf.Exp(-7.86f*m.age),0);
                t.localScale=Vector3.one*Mathf.Min(1,(6-m.age)*1.7f);
                m.Place(m.point-t.localRotation*Vector3.forward*((m.slot<2?.534f:.392f)*t.localScale.x));
            }
        }
    }
}

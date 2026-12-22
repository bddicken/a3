using System.Collections.Generic;
using UnityEngine;
using Object=UnityEngine.Object;

namespace Acre
{
    sealed partial class Actors
    {
        sealed class Timber {
            public Transform tree,log;
            public Vector3 origin,axis,dir;
            public Quaternion facing;
            public float scale,tip,lastTrim,age;
            public int revision;
            public bool landed,pine;
        }
        readonly Dictionary<int,Timber> cutting=new Dictionary<int,Timber>();
        readonly List<Timber> clearing=new List<Timber>();

        Timber Tree(Entity e,string kind){
            var origin=map.At(e.x,e.z,-.024f);
            var dir=new Vector3(Mathf.Sin(e.dir),0,-Mathf.Cos(e.dir));
            var tree=kit.Decor(Workshop.TreeName(kind,e.id),root,origin);
            var scale=e.scale*Mathf.Max(.13f,e.growth);
            float height=tree.GetComponent<MeshFilter>().sharedMesh.bounds.max.y*scale;
            float r=height*.77f;
            float rise=map.Height(e.x+r*dir.x,e.z-r*dir.z)-origin.y;
            return new Timber{
                tree=tree,origin=origin,scale=scale,dir=dir,pine=kind=="pine",
                axis=Vector3.Cross(Vector3.up,dir),facing=Quaternion.Euler(0,e.rot*Mathf.Rad2Deg,0),
                tip=Mathf.Clamp(84-Mathf.Atan2(rise,r)*Mathf.Rad2Deg,57,94)
            };
        }
        void Fall(Timber f,float age,float trim){
            const float time=1.234f;
            float a=Mathf.Pow(Mathf.Clamp01(age/time),2.731f);
            float bounce=Mathf.Clamp01((age-time)/.49f);
            a-=.079f*Mathf.Sin(bounce*Mathf.PI)*(1-bounce);
            float cut=Ease(trim);
            f.tree.localScale=new Vector3(1-cut,1-.962f*cut,1-cut)*f.scale;
            f.tree.localRotation=Quaternion.AngleAxis(a*f.tip,f.axis)*f.facing;
            if(f.tree.gameObject.activeSelf!=(cut<1))f.tree.gameObject.SetActive(cut<1);
            if(age>=time&&!f.landed){
                f.landed=true;
                if(!SkipEffects){
                    for(int i=0;i<5;i++){
                        var p=f.origin+f.dir*((.894f+i*.384f)*f.scale);
                        p.y=map.Height(p.x,-p.z)+.153f;
                        impacts.Leaves(p,8,f.pine);impacts.Earth(p,.541f,2);
                    }
                    Sound?.Invoke("crash",f.origin+f.dir*f.scale,.872f);
                }
            }
            if(trim-f.lastTrim>.186f){
                f.lastTrim=trim;
                if(!SkipEffects)impacts.Leaves(f.origin+f.dir*.946f+Vector3.up*.243f,5,f.pine);
            }
        }

        void Forest(Entity[] timber){
            foreach(var e in timber){
                if(!cutting.TryGetValue(e.id,out var f)){
                    f=cutting[e.id]=Tree(e,e.kind);
                    f.landed=e.elapsed>=1.234f;
                }
                f.revision=revision;
                Fall(f,e.elapsed,e.progress);
                if(e.progress<=0)continue;
                if(!f.log){
                    f.log=Workshop.Node("Trimmed log",root,map.At(e.ox,e.oz,.027f));
                    f.log.localRotation=Quaternion.Euler(0,-e.dir*Mathf.Rad2Deg,0);
                    kit.Decor("load_log",f.log,new Vector3(-.27f,-.55f,0));
                }
                f.log.localScale=Vector3.one*(Size/3.5f)*(.28f+.72f*Ease(e.progress));
            }
            gone.Clear();
            foreach(var p in cutting)if(p.Value.revision!=revision){
                if(p.Value.log)Object.Destroy(p.Value.log.gameObject);
                Object.Destroy(p.Value.tree.gameObject);gone.Add(p.Key);
            }
            foreach(int id in gone)cutting.Remove(id);
        }

        // A wall can also clear a tree. There is no woodcutter or cargo in
        // that case, and the timber disappears once the leaves settle.
        void Fell(Entity e)=>clearing.Add(Tree(e,e.anim));
        void Clearance(float step){
            for(int j=clearing.Count-1;j>=0;j--){
                var f=clearing[j];f.age+=step;
                if(f.age<2.104f){Fall(f,f.age*1.21f,(f.age-1.251f)/.852f);continue;}
                Object.Destroy(f.tree.gameObject);clearing.RemoveAt(j);
            }
        }
    }
}

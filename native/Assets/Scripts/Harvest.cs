using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Acre
{
    sealed partial class Landscape
    {
        // The planting layout comes from the farm. Growth and cutting come
        // from the shared simulation, including when entering a saved level.
        struct Plot {
            public int index,id;
            public Vector3 center;
            public Quaternion slope;
        }
        readonly List<Plot> plots=new List<Plot>();
        readonly Dictionary<int,Entity> reapers=new Dictionary<int,Entity>();
        // Three arrangements each of full ears, distant ears and young shoots.
        const int drills=9;
        readonly Matrix4x4[][] rows=new Matrix4x4[drills][];
        readonly Workshop.Part[] grain=new Workshop.Part[drills];
        readonly int[] filled=new int[drills];
        public static string Drill(int variant,bool young,bool far){
            var suffix=variant==0?"":variant.ToString();
            return young?"sprout"+suffix:"wheat"+suffix+(far?"_far":"");
        }
        float[] growth;
        void Plant(Land land){
            plots.Clear();
            for(int j=0;j<land.fields.Length;j++){
                var f=land.fields[j];
                if(!land.Known((int)f.x+64*(int)f.z))continue;
                plots.Add(new Plot{index=j,id=f.id,center=map.At(f.x,f.z,.048f),slope=Tilt(f.x,f.z)});
            }
            if(plots.Count>0&&grain[0]==null)for(int i=0;i<drills;i++){
                rows[i]=new Matrix4x4[512];
                grain[i]=kit.Read(Drill(i%3,i>=6,i>=3)).parts["main"];
            }
        }
        public void Tend(Frame frame){
            growth=frame.grain;
            reapers.Clear();
            if(plots.Count==0)return;
            foreach(var u in frame.people)if(u.plot>0)reapers[u.plot]=u;
        }
        void Reap(Vector3 eye,bool rich){
            if(plots.Count==0||growth==null)return;
            var transform=root.localToWorldMatrix;
            void Flush(int i){
                if(filled[i]==0)return;
                var part=grain[i];
                var rp=new RenderParams(part.materials[0]){
                    shadowCastingMode=rich?ShadowCastingMode.On:ShadowCastingMode.Off,receiveShadows=true};
                Graphics.RenderMeshInstanced(rp,part.mesh,0,rows[i],filled[i]);
                filled[i]=0;
            }
            foreach(var p in plots){
                if(p.index>=growth.Length)continue;
                float age=growth[p.index];
                reapers.TryGetValue(p.id,out var worker);
                if(age<.018f&&worker==null)continue;
                if(!GeometryUtility.TestPlanesAABB(frustum,new Bounds(root.TransformPoint(p.center),Vector3.one*6)))continue;
                float scale=worker==null?Mathf.Lerp(.157f,1,age):1;
                int first=scale<.46f?6:(eye-p.center).sqrMagnitude>(rich?167:65)?3:0;
                bool binding=worker?.anim=="bind";
                float sweep=binding?3:worker?.elapsed??0;
                float gather=binding?Mathf.SmoothStep(0,1,(worker.elapsed-.224f)/.824f):0;
                float lift=binding?Mathf.SmoothStep(0,1,(worker.elapsed-1.436f)/.297f):0;
                if(lift>=1)continue;
                var sheaf=worker==null?Vector3.zero:new Vector3(Mathf.Sin(worker.dir),0,-Mathf.Cos(worker.dir))*.261f;
                for(int j=0;j<7;j++){
                    int index=first+(p.id+2*j)%3;
                    if(filled[index]==rows[index].Length)Flush(index);
                    float x=(j-3)/7f;
                    var center=p.center+p.slope*new Vector3(x,0,0);
                    var rot=p.slope;
                    var size=new Vector3(1,scale,1);
                    if(worker!=null){
                        // Two opposing strokes per 42-frame scythe cycle.
                        // Each ripple travels along the edge of the blade.
                        int stroke=j<3?1:j<5?2:3;
                        float hit=.875f*stroke+.051f*(stroke==1?j-1:stroke==2?4-j:j-5);
                        float fall=Mathf.SmoothStep(0,1,(sweep-hit+.061f)/.328f);
                        float side=x<0?-1:1;
                        var knot=p.center+sheaf+new Vector3(x*.13f,.058f+.36f*lift,0);
                        center=Vector3.Lerp(center,knot,gather);
                        float slant=side*(83+3*Mathf.Sin(37*j))*fall;
                        rot*=Quaternion.Euler(0,(j-3)*3*fall,slant);
                        size.z=1-.675f*gather;
                        size*=1-.932f*lift;
                    }
                    if(((p.id+j)&1)==1)rot*=Quaternion.Euler(0,180,0);
                    rows[index][filled[index]++]=transform*Matrix4x4.TRS(center,rot,size);
                }
            }
            for(int i=0;i<drills;i++)Flush(i);
        }
    }
}

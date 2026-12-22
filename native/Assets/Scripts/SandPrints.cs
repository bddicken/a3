using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using Object=UnityEngine.Object;

namespace Acre
{
    sealed partial class Landscape
    {
        // These marks are much smaller than the field used to flatten
        // meadow grass. Draw only the few left close to the camera.
        struct ToePrint {
            public Vector3 point;
            public float angle,time,scale;
        }
        readonly List<ToePrint> tracks=new List<ToePrint>(64);
        readonly List<Vector3> pads=new List<Vector3>(256);
        readonly List<Vector4> toes=new List<Vector4>(256);
        readonly List<int> steps=new List<int>(384);
        Material imprint;
        Mesh trackMesh;

        void LeavePrint(Vector3 point,float yaw,float size,float now){
            point.y=map.Height(point.x,-point.z);
            if(point.y<.003f||point.y>.165f||point.y<Swell.At(point.x,-point.z,now))return;
            if(tracks.Count==64)tracks.RemoveAt(0);
            tracks.Add(new ToePrint{point=point,angle=yaw*Mathf.Deg2Rad,time=now,scale=size*.032f});
        }
        void DrawPrints(Vector3 eye,float now,int detail){
            if(detail<3){tracks.Clear();return;}
            if(tracks.Count==0)return;
            pads.Clear();toes.Clear();steps.Clear();
            for(int i=tracks.Count-1;i>=0;i--){
                var mark=tracks[i];
                var p=mark.point;
                float age=now-mark.time,range=(eye-p).sqrMagnitude;
                // A wave erases the mark, so it will still be gone once
                // the water pulls back. Higher, drier prints soften slowly.
                if(age>=6.1f||range>=225||p.y+.001f<Swell.At(p.x,-p.z,now)||
                    Mathf.Abs(map.Height(p.x,-p.z)-p.y)>.001f){
                    tracks.RemoveAt(i);continue;
                }
                float strength=(1-Smooth(2.63f,6.1f,age))*(1-Smooth(44,217,range));
                strength*=.858f-.261f*Smooth(.032f,.128f,p.y);
                float s=Mathf.Sin(mark.angle),c=Mathf.Cos(mark.angle);
                int first=pads.Count;
                for(int j=0;j<4;j++){
                    int u=(j&1)*2-1,v=(j&2)-1;
                    float x=p.x+mark.scale*(u*c-v*s),z=-p.z+mark.scale*(u*s+v*c);
                    pads.Add(map.At(x,z,.0017f));
                    toes.Add(new Vector4(u,v,strength,mark.angle));
                }
                steps.Add(first);steps.Add(first+1);steps.Add(first+2);
                steps.Add(first+2);steps.Add(first+1);steps.Add(first+3);
            }
            if(pads.Count==0)return;
            if(!trackMesh){
                trackMesh=new Mesh{name="Sandpiper tracks"};
                trackMesh.MarkDynamic();
                imprint=new Material(Resources.Load<Shader>("SandPrints"));
            }
            trackMesh.Clear();
            trackMesh.SetVertices(pads);trackMesh.SetUVs(0,toes);trackMesh.SetTriangles(steps,0);
            var rp=new RenderParams(imprint){
                shadowCastingMode=ShadowCastingMode.Off,receiveShadows=false,
                motionVectorMode=MotionVectorGenerationMode.ForceNoMotion
            };
            Graphics.RenderMesh(rp,trackMesh,0,root.localToWorldMatrix);
        }
        void ReleasePrints(){
            if(trackMesh)Object.Destroy(trackMesh);
            if(imprint)Object.Destroy(imprint);
        }
    }
}

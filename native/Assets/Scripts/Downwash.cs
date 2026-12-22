using UnityEngine;
using System.Collections.Generic;

namespace Acre
{
    sealed partial class Actors
    {
        Land province;
        readonly List<(Entity beat,float due)> gusts=new List<(Entity,float)>();

        void Gust(Entity beat){
            float height=beat.flyY-Mathf.Max(0,map.Height(beat.x,beat.z));
            if(height>6.46f||beat.progress<.314f)return;
            // Drop a pulse at the point of the stroke. It will fall behind
            // a moving wing while the air travels down to the surface.
            gusts.Add((beat,sceneryTime+.177f+.051f*height));
        }
        void Downwash(Vector3 eye){
            for(int i=gusts.Count-1;i>=0;i--){
                var (e,due)=gusts[i];
                if(sceneryTime<due)continue;
                gusts.RemoveAt(i);
                var flight=new Vector3(e.x,e.flyY,-e.z);
                if((eye-flight).sqrMagnitude>1330)continue;
                var ahead=new Vector3(Mathf.Sin(e.dir),0,-Mathf.Cos(e.dir));
                var right=new Vector3(-ahead.z,0,ahead.x);
                if(e.takeoff>1)
                    impacts.Straw(flight-Vector3.up*.523f);
                for(int side=-1;side<=1;side+=2){
                    var basePos=flight+right*(side*1.961f*e.scale)-ahead*(.47f+.12f*e.pace);
                    float x=basePos.x,z=-basePos.z;
                    if(x<0||x>=64||z<0||z>=64||province==null||!province.Known((int)x+64*(int)z))continue;
                    var p=map.At(x,z);
                    bool sea=p.y<-.03f;
                    float power=e.progress*Mathf.InverseLerp(6.462f,3.75f,e.flyY-Mathf.Max(0,p.y));
                    if(power<.245f)continue;
                    if(sea)p.y=.048f;
                    else{
                        if(e.takeoff<=0&&e.pace<1.2f)continue;
                        Stamp(x,z,1.012f*power,false,.486f*power);
                        p.y+=.087f;
                    }
                    impacts.Wash(p,right*(side*.882f)-ahead*.471f,power,sea);
                }
            }
        }
        void Fall(Vector3 at){
            var p=map.At(at.x,-at.z);
            if(p.y<0){
                p.y=.047f;
                impacts.Splash(p,1.96f);
                for(int i=0;i<6;i++){
                    float a=i*Mathf.PI/3;
                    var dir=new Vector3(Mathf.Cos(a),0,Mathf.Sin(a));
                    impacts.Wash(p+dir*.323f,dir,1.776f,true);
                }
                Sound?.Invoke("splash",p,1.571f);
            }else{
                impacts.Earth(p,1.25f,21);impacts.Leaves(p,11,false);
                impacts.Splinters(p,16,true,1.038f);
                Stamp(p.x,-p.z,1.67f);
                Sound?.Invoke("stone",p,1.763f);
            }
            Sound?.Invoke("crash",p,.927f);
        }
    }
}

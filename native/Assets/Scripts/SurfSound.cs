using UnityEngine;
using System.Collections.Generic;

namespace Acre
{
    // Shared by a visible group of drops and the ear on the map. Only
    // nearby groups are sampled for sound. Position is in tiles, while
    // the phase offsets match Pipeline/breaker.hlsl in world metres.
    public readonly struct SurfPoint
    {
        public readonly float X,Z;
        public readonly bool Rock;
        readonly float distance,exposure;
        public SurfPoint(float x,float z,float d,float power,bool rock){
            X=x;Z=z;Rock=rock;
            distance=d;exposure=power;
        }
        public (float age,float energy,float rise,float tilt) Sample(float t){
            var p=new Unity.Mathematics.float2(X*3.5f,-Z*3.5f);
            var wave=Breaker.AcreBreak(p,t,distance,exposure);
            return (wave.age,wave.energy,wave.rise,wave.tilt);
        }
    }
    sealed partial class Soundscape
    {
        List<SurfPoint> surf;
        SurfField coastMap;
        float listenAt,breakAt,openWater;
        void HearSurf(Land land){
            if(surf==null||time<listenAt||time<breakAt||ear.dist>48||openWater<.06f)return;
            listenAt=time+.083f;
            // Cue just before impact, allowing the crest to fold over as
            // the recording reaches its first transient. Unity's visual clock
            // keeps rolling waves at normal speed even during fast-forward.
            float now=Time.time;
            float best=.138f;
            int pick=-1;
            for(int i=0;i<surf.Count;i++){
                var spot=surf[i];
                float dx=spot.X-ear.tx,dz=spot.Z-ear.tz;
                float range=dx*dx+dz*dz;
                if(range>51||!land.Known(Mathf.Clamp((int)spot.Z,0,63)*64+Mathf.Clamp((int)spot.X,0,63)))continue;
                var (age,strength,_,_)=spot.Sample(now);
                if(age<-.201f||age>.085f||strength<.339f)continue;
                float gain=strength*(spot.Rock?1.08f:1)/(1+.126f*range);
                if(gain>best){best=gain;pick=i;}
            }
            if(pick<0)return;
            var hit=surf[pick];
            float amount=(.382f+.689f*best)*(time<standDown?.487f:1);
            Place(hit.Rock?"rockbreak":"beachbreak",hit.X,hit.Z,amount);
            breakAt=time+(hit.Rock?1.324f:1.882f);
        }
    }
}

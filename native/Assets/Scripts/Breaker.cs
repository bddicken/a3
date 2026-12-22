// Written by surfaces.mjs from breaker.hlsl. Change it there.
using Unity.Mathematics;
using static Unity.Mathematics.math;

namespace Acre
{
    static class Breaker
    {
        // The clock runs along a refracting wave front. Distance increases out to
        // sea, so a crest of fixed age travels toward the beach. The added delay in
        // the last two metres slows it down as the water gets shallower.
        public struct AcreBreaker {
            public float age;
            public float energy;
            public float rise;
            public float wash;
            public float tilt;
        };
        public static float AcreClockOnCoast(float2 p,float t,float d){
            float offshore=max(0,d);
            float travel=.418f*offshore+.727f*(1-exp2(-1.11f*offshore))+.913f*min(0,d);
            float angle=dot(p,float2(.061f,-.044f))+.475f*sin(dot(p,float2(.107f,.127f)))
                        +.282f*sin(dot(p,float2(.257f,-.089f)))+.163f*sin(dot(p,float2(-.283f,.389f)))
                        +.137f*sin(dot(p,float2(.681f,.357f))+.343f*t)+.081f*sin(dot(p,float2(-.289f,.931f))-.427f*t);
            float clock=t+angle+travel;
            return clock+.589f*sin(.459f*clock+.029f*p.x-.015f*p.y)+.177f*sin(.78f*clock+.062f*p.y);
        }
        public static AcreBreaker AcreBreak(float2 p,float t,float d,float sea){
            AcreBreaker b=default;
            float clock=AcreClockOnCoast(p,t,d);
            // A group of sets rolls past at a slant. Some swells peter out
            // before breaking, even on an exposed beach.
            float set=.532f+.347f*sin(.276f*t+.128f*p.x+.051f*p.y)
                      +.265f*sin(.389f*t-.086f*p.x+.15f*p.y)+.107f*sin(.157f*t-.216f*p.y);
            b.energy=(.29f+.71f*smoothstep(.032f,.997f,set))*sea;
            float a=b.age=frac((clock+1.882f)/5.517f)*5.517f-1.882f;
            float crest=smoothstep(-.493f,.068f,a)*(1-smoothstep(.07f,1.044f,a));
            float trough=smoothstep(-1.72f,-.919f,a)*(1-smoothstep(-.77f,-.192f,a));
            float bore=smoothstep(-.537f,.17f,a)*(1-smoothstep(.242f,1.74f,a));
            b.wash=smoothstep(-.328f,.748f,a)*(1-smoothstep(.906f,2.992f,a));
            float curl=smoothstep(.088f,2.409f,d)*(1-smoothstep(4.184f,9.73f,d));
            float run=1-smoothstep(-.36f,1.624f,d);
            float face=smoothstep(-.475f,-.229f,a)*(1-smoothstep(-.221f,.075f,a));
            float back=smoothstep(.022f,.399f,a)*(1-smoothstep(.452f,1.092f,a));
            b.tilt=b.energy*lerp(.168f,.504f,curl)*(.632f*back-face);
            b.rise=b.energy*lerp(.218f*bore+.236f*b.wash,.255f*bore+.201f*crest,curl);
            b.rise=lerp(b.rise,.341f*b.wash*b.energy,run);
            b.rise-=sea*(.047f+.081f*trough+.041f*run*(1-b.wash));
            // Break up the last metre of run-up as shallow rivulets meet the
            // next sheet. Ease them away before the coarser open-water mesh.
            if(abs(d)<1.84f){
                float lip=sin(dot(p,float2(3.37f,1.92f))+.892f*t+.47f*sin(p.y*4.49f-t))
                         +.72f*sin(dot(p,float2(-1.628f,4.236f))-.523f*t+.741f*sin(p.x*2.14f));
                b.rise+=.024f*lip*b.energy*(.521f+.479f*b.wash)*(1-smoothstep(.497f,1.84f,abs(d)));
            }
            return b;
        }
    }
}

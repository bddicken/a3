// The clock runs along a refracting wave front. Distance increases out to
// sea, so a crest of fixed age travels toward the beach. The added delay in
// the last two metres slows it down as the water gets shallower.
struct AcreBreaker {
    float age;
    float energy;
    float rise;
    float wash;
    float tilt;
};
float AcreClockOnCoast(float2 p,float t,float d){
    float offshore=max(0,d);
    float travel=.418*offshore+.727*(1-exp2(-1.11*offshore))+.913*min(0,d);
    float angle=dot(p,float2(.061,-.044))+.475*sin(dot(p,float2(.107,.127)))
                +.282*sin(dot(p,float2(.257,-.089)))+.163*sin(dot(p,float2(-.283,.389)))
                +.137*sin(dot(p,float2(.681,.357))+.343*t)+.081*sin(dot(p,float2(-.289,.931))-.427*t);
    float clock=t+angle+travel;
    return clock+.589*sin(.459*clock+.029*p.x-.015*p.y)+.177*sin(.78*clock+.062*p.y);
}
AcreBreaker AcreBreak(float2 p,float t,float d,float sea){
    AcreBreaker b;
    float clock=AcreClockOnCoast(p,t,d);
    // A group of sets rolls past at a slant. Some swells peter out
    // before breaking, even on an exposed beach.
    float set=.532+.347*sin(.276*t+.128*p.x+.051*p.y)
              +.265*sin(.389*t-.086*p.x+.15*p.y)+.107*sin(.157*t-.216*p.y);
    b.energy=(.29+.71*smoothstep(.032,.997,set))*sea;
    float a=b.age=frac((clock+1.882)/5.517)*5.517-1.882;
    float crest=smoothstep(-.493,.068,a)*(1-smoothstep(.07,1.044,a));
    float trough=smoothstep(-1.72,-.919,a)*(1-smoothstep(-.77,-.192,a));
    float bore=smoothstep(-.537,.17,a)*(1-smoothstep(.242,1.74,a));
    b.wash=smoothstep(-.328,.748,a)*(1-smoothstep(.906,2.992,a));
    float curl=smoothstep(.088,2.409,d)*(1-smoothstep(4.184,9.73,d));
    float run=1-smoothstep(-.36,1.624,d);
    float face=smoothstep(-.475,-.229,a)*(1-smoothstep(-.221,.075,a));
    float back=smoothstep(.022,.399,a)*(1-smoothstep(.452,1.092,a));
    b.tilt=b.energy*lerp(.168,.504,curl)*(.632*back-face);
    b.rise=b.energy*lerp(.218*bore+.236*b.wash,.255*bore+.201*crest,curl);
    b.rise=lerp(b.rise,.341*b.wash*b.energy,run);
    b.rise-=sea*(.047+.081*trough+.041*run*(1-b.wash));
    // Break up the last metre of run-up as shallow rivulets meet the
    // next sheet. Ease them away before the coarser open-water mesh.
    if(abs(d)<1.84){
        float lip=sin(dot(p,float2(3.37,1.92))+.892*t+.47*sin(p.y*4.49-t))
                 +.72*sin(dot(p,float2(-1.628,4.236))-.523*t+.741*sin(p.x*2.14));
        b.rise+=.024*lip*b.energy*(.521+.479*b.wash)*(1-smoothstep(.497,1.84,abs(d)));
    }
    return b;
}

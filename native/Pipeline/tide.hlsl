// Meters in world space. Deep water, the intertidal band and the foam at
// the edge of the hull share the same surface. No scrolling bitmap tiles.
float4 _AcreShip; // world x,z and the unit direction of the starboard beam

float AcreHash(float2 p) {
    float3 q=frac(p.xyx*float3(.1031,.11369,.13787));
    q+=dot(q,q.yzx+19.19);
    return frac((q.x+q.y)*q.z);
}
float AcreNoise(float2 p) {
    float2 i=floor(p),f=frac(p);
    f*=f*(3-2*f);
    return lerp(lerp(AcreHash(i),AcreHash(i+float2(1,0)),f.x),
                lerp(AcreHash(i+float2(0,1)),AcreHash(i+1),f.x),f.y);
}

// Two longer gravity-wave bands drive both the vertices and the lighting.
// R/G store the gradient, B stores crest convergence, A stores height.
// Separate, oblique wind seas keep distant highlights from forming rows.
TEXTURE2D(_AcreWaves);
TEXTURE2D(_AcreCoast);
TEXTURE2D(_AcreReef);
TEXTURE2D(_AcreSpume);
TEXTURE2D(_AcreShingle);
float4 _AcreCoastUV;
float4 AcreCoastAt(float2 p){
    float2 uv=p*_AcreCoastUV.xy+_AcreCoastUV.zz;
    return SAMPLE_TEXTURE2D_LOD(_AcreCoast,sampler_LinearClamp,uv,0);
}
float2 AcreWind(float2 p,float2 dir){
    return float2(dot(p,dir),dot(p,float2(-dir.y,dir.x)));
}
float2 AcreSlope(float2 n,float2 dir){
    return dir*n.x+float2(-dir.y,dir.x)*n.y;
}
float2 AcreSwell(float2 p,float t){
    return (AcreWind(p,float2(.476,.879))-float2(1.729,.027)*t)/127.687;
}
float2 AcreRoll(float2 p,float t){
    return (AcreWind(p,float2(-.356,.934))-float2(.887,.041)*t)/47.413+float2(.253,.065);
}
// Zero at byte 192 in the coast mesh. The lake in the model viewer
// uses its original unsigned depth and has no dry bank.
float AcreDepth(float4 tint){
    return tint.a>.105?1-tint.g*(255.0/192):(1-tint.g)*1.389;
}
float3 AcreSand(float broad,float scatter,float dust,float grain){
    float3 pigment=lerp(float3(.534,.353,.169),float3(.694,.537,.337),scatter*.43+.57*broad);
    return pigment*(.757+.233*dust+.168*grain);
}
float4 AcreGrit(float2 p,float2 dx,float2 dy){
    return SAMPLE_TEXTURE2D_GRAD(_AcreShingle,sampler_LinearRepeat,p/3.743,dx/3.743,dy/3.743)-.5;
}
float3 AcreMinerals(float4 grains){
    float3 mica=float3(1,.938,.854)+grains.a*float3(.246,-.042,-.46);
    return lerp(1,mica,saturate(abs(grains.a)*3))*(1+1.207*grains.b);
}
// Sand and the final centimetres of a wash share the same pigment,
// wetness and foam. The broken threads stay put as water uncovers them.
void AcreForeshore(float2 q,float height,float4 chart,float t,float scatter,float dust,
                   float fleck,float2 pixelX,float2 pixelY,inout float wet,
                   out float film,out float ripple,out float drain,out float bubbles){
    float d=16*chart.r-4;
    float seaward=smoothstep(-3.997,-2.61,d);
    float reach=seaward*chart.a;
    AcreBreaker wave=AcreBreak(q,t,d,chart.a);
    float lingering=smoothstep(-.431,.709,wave.age)*(1-smoothstep(1.112,3.493,wave.age));
    float highWater=.037+wave.energy*(.118+.217*lingering)+.023*scatter;
    film=(1-smoothstep(highWater-.042,highWater+.063,height+fleck*.429))*seaward;
    wet=max(wet,(1-smoothstep(.243,.627,height+fleck+.139*(scatter-.5)))*reach);
    float2 pixel=abs(pixelX)+abs(pixelY);
    float texel=max(pixel.x,pixel.y);
    // Broken, wind-sorted beds of sand avoid continuous contour bands.
    float drift=AcreNoise(q*float2(1.48,1.124)+scatter*.477);
    float tide=AcreNoise(float2(d*5.926+3.553*drift+dust,dot(q,float2(1.07,.913))+.528*scatter));
    ripple=(tide-.5)*(1-smoothstep(.039,.167,texel))*.043*reach;
    float2 normal=chart.gb*2-1;
    float2 bed=q+normal*.31*scatter;
    float trail=AcreNoise(bed*float2(4.8,4.5)+dust*.14);
    drain=smoothstep(.35,.91,trail)*film*(1-smoothstep(.04,.231,texel));
    float ebb=smoothstep(.873,1.751,wave.age)*(1-smoothstep(1.986,3.331,wave.age));
    float2 lace=q+normal*(.285*wave.wash+.183*drift)+float2(.061*dust,.063*trail);
    float4 beads=SAMPLE_TEXTURE2D_GRAD(_AcreSpume,sampler_LinearRepeat,lace/1.326,pixelX/1.326,pixelY/1.326);
    float rim=1-smoothstep(.022,.145,abs(height-highWater*.684+.119*(scatter-.5)+.082*(drift-.5)));
    float pocket=smoothstep(.276,.704,.593*beads.b+.641*drift-.219*trail);
    float residual=ebb*film*rim*pocket*smoothstep(.617,.966,beads.g*.402+.554*beads.r+.271*beads.a);
    float edge=1-smoothstep(.008,.101,abs(height-wave.rise+.085*(beads.b-.5)+.058*(trail-.5)));
    float fresh=smoothstep(.413,.921,.517*beads.g+.548*beads.r+.246*beads.a);
    bubbles=max(residual,edge*fresh*(.221+.563*wave.wash))*wave.energy;
}
float3 AcreDampSand(float3 sandBed,float wet,float film,float ripple,float drain,float bubbles){
    sandBed*=1+ripple-.092*drain;
    sandBed=lerp(sandBed,sandBed*float3(.533,.592,.645),wet);
    sandBed=lerp(sandBed,sandBed*float3(.689,.837,.936),film);
    sandBed=lerp(sandBed,float3(.661,.796,.732),bubbles*.594);
    return sandBed;
}
void AcreWater(float3 world,float sea,float signedDepth,float2 edge,float3 view,float t,
               out float3 color,out float3 normal,out float gloss,out float3 glow) {
    float2 p=world.xz;
    float distanceFade=1-smoothstep(59,238,distance(world,_WorldSpaceCameraPos));
    float depth=saturate(signedDepth);
    float basin=AcreNoise(p*.023);
    float bank=AcreNoise(p*.182+t*float2(.019,-.031));
    float4 a=SAMPLE_TEXTURE2D(_AcreWaves,sampler_LinearRepeat,AcreSwell(p,t))-.5;
    float4 b=SAMPLE_TEXTURE2D(_AcreWaves,sampler_LinearRepeat,AcreRoll(p,t))-.5;
    float2 sweep=AcreWind(p,float2(.787,.617))+float2(b.a,a.a)*.498;
    float4 c=SAMPLE_TEXTURE2D(_AcreWaves,sampler_LinearRepeat,(sweep-t*float2(.541,.012))/19.376)-.5;
    float2 small=AcreWind(p,float2(.101,.995))+float2(c.a,b.a)*.179;
    float4 d=SAMPLE_TEXTURE2D(_AcreWaves,sampler_LinearRepeat,(small-t*float2(.313,-.021))/6.878)-.5;
    float wind=saturate(.581*bank+.441*basin+.347*a.b+.172*b.a);
    float2 swell=AcreSlope(a.rg,float2(.476,.879));
    float2 waves=AcreSlope(b.rg,float2(-.356,.934));
    float2 ripples=AcreSlope(c.rg,float2(.787,.617));
    float2 capillary=AcreSlope(d.rg,float2(.101,.995));
    float2 slope=.351*swell+.321*waves+.269*ripples+.139*capillary;
    slope*=lerp(.463,1.0,sea)*(.562+.617*wind+.091*depth)*(.527+.473*distanceFade);
    // A lifting face, a broken lip and the following sheet travel at
    // different speeds. The receding sheet pulls air back out into strings.
    float shoreFoam=0,backlit=0,veil=0,clearWater=0,thinFilm=0;
    float3 underWash=0;
    float contactFade=0,bedGloss=0;
    float3 floorPoint=float3(p.x,-signedDepth*(3.5/1.27),p.y);
    float3 bedNormal=cross(ddx(floorPoint),ddy(floorPoint));
    bedNormal*=bedNormal.y<0?-1:1;
    float2 pixelX=ddx(p),pixelY=ddy(p);
    float2 mapUV=p*float2(1,-1)/224;
    float2 foot=SAMPLE_TEXTURE2D_LOD(_AcreReef,sampler_LinearClamp,mapUV,0).rg;
    foot*=step(max(abs(mapUV.x-.5),abs(mapUV.y-.5)),.5);
    if(edge.x<10.61 || foot.g>0){
        float4 chart=AcreCoastAt(p);
        float2 outward=chart.gb*2-1;
        float d0=edge.x,steep=edge.y;
        float rock=foot.r;
        AcreBreaker wave=AcreBreak(p,t,d0,sea);
        float bankForce=wave.energy;
        float influence=1-smoothstep(5.827,10.61,d0);
        float2 drift=outward*(.69*wave.wash+.663*wave.rise);
        drift+=float2(-outward.y,outward.x)*(.069*sin(.776*t+.637*p.y)+.156*(a.b+c.a));
        float2 advect=p+drift+float2(a.a,b.a)*.413+float2(c.a,c.b)*.18;
        float4 sheet=SAMPLE_TEXTURE2D_GRAD(_AcreSpume,sampler_LinearRepeat,
            advect/5.822,pixelX/5.822,pixelY/5.822);
        float2 swirls=p+drift*.64+float2(b.a,c.a)*.338+float2(-.032,.019)*t;
        float4 air=SAMPLE_TEXTURE2D_GRAD(_AcreSpume,sampler_LinearRepeat,
            swirls/2.549,pixelX/2.549,pixelY/2.549);
        float lace=.447*(sheet.b-.5)+.131*(air.a-.5)+.213*d.a+.247*c.b+.222*b.a;
        float age=wave.age+lace;
        float start=lerp(1.66,5.738,bankForce)+2.14*(sheet.b-.5)-.493*steep-1.037*depth;
        float broken=1-smoothstep(start-.92,start+1.173,d0);
        float impact=1-smoothstep(.17,1.057+1.35*steep,d0+.741*lace);
        float active=smoothstep(.145,.857,bankForce+.328*(sheet.b-.5)+.362*b.b+.281*c.a);
        float rim=smoothstep(-.191,.063,age)*(1-smoothstep(.064,.412,age));
        float head=smoothstep(-.14,.288,age)*(1-smoothstep(.378,1.51,age));
        float ebb=smoothstep(.344,1.14,age)*(1-smoothstep(1.31,2.97,age));
        float bubble=saturate(.813*sheet.r+.496*air.g+.079*air.a-.142);
        float net=smoothstep(.269,.727,sheet.r*.664+air.r*.336+.334*(sheet.b-.49));
        float fringe=smoothstep(.28,.674,air.g*.621+sheet.b*.466);
        float foamLip=1.116*rim*(.377+.737*fringe)+head*(.223+.926*bubble);
        float under=.72*net+.141*saturate(air.a+.417*air.r);
        float residue=(.772*ebb+.221)*under*lerp(.274,1,impact);
        float burst=broken*(foamLip+residue)*active;
        // The low sea stacks extend out over the charted coast. Punch
        // through the blue-green shelf with turbulent foam against their
        // vertical faces, and keep a thinning apron of bubbles on the ebb.
        float eddy=smoothstep(.057,.866,rock+lace*.74);
        float contact=smoothstep(.599,.968,rock+.624*lace);
        float jet=(.253+.887*head+.481*ebb+.358*rim)*(.378+.468*net+.456*bubble);
        float spindrift=(eddy*jet+contact*(.33+.417*fringe))*saturate(.267+.842*sea);
        // A thin, restless hem remains where a small wave touches rocks.
        float hem=impact*(.147+.451*fringe+.24*net)*(.366+.591*wave.wash+.461*steep);
        shoreFoam=saturate(max(burst+hem*lerp(.157,1,sea),spindrift));
        // See the same bed through the shallows, refracted by the ripples.
        // A ragged rim of bubbles drains off with the flow.
        float layer=max(0,world.y+signedDepth*(3.5/1.27));
        if(layer<.907){
            float2 bed=p+layer*(.641*slope+.316*view.xz)*smoothstep(.009,.135,layer);
            float broad=AcreNoise(bed*.113);
            float scatter=AcreNoise(bed*.561+1.417*broad);
            float dust=AcreNoise(bed*3.249+scatter);
            float pathLength=layer*(1.381-.437*saturate(view.y));
            float sand=saturate(1-.689*steep-.808*rock);
            float4 grains=AcreGrit(bed,pixelX,pixelY);
            clearWater=(1-smoothstep(.009,.823,pathLength))*(.144+.837*sand);
            underWash=AcreSand(broad,scatter,dust,.5)*float3(.364,.495,.633)*AcreMinerals(grains);
            underWash*=.878+.263*air.b+.113*c.b;
            thinFilm=(1-smoothstep(.005,.168,layer+.097*lace))*sand;
            float limit=.086+.092*wave.wash+.132*(sheet.b-.5)+.054*(air.a-.5);
            float tongue=1-smoothstep(limit-.062,limit+.077,layer);
            float fizz=smoothstep(.226,.9,.522*air.g+.377*air.r+.525*sheet.b);
            float scallop=tongue*fizz*(.081+.323*head+.368*wave.wash+.213*ebb);
            float flakes=smoothstep(.36,.827,air.r+.177*sheet.g+.22*(air.a-.5));
            float thinning=saturate(1-.636*clearWater-.314*thinFilm);
            shoreFoam=max(shoreFoam*thinning,scallop*sea*(.124+.879*flakes));
            if(layer<.163){
                // Match both sides of the mesh intersection. A little
                // irregularity in the depth breaks up very thin tongues.
                float h=floorPoint.y;
                float fleck=.116*(scatter-.54)+.084*(dust-.5);
                float wet=1-smoothstep(.028,.323,h+fleck);
                float film,ripple,drain,beads;
                AcreForeshore(p,h,chart,t,scatter,dust,fleck,pixelX,pixelY,wet,film,ripple,drain,beads);
                float3 pigment=AcreSand(broad,scatter,dust,.5)*AcreMinerals(grains);
                float limitDepth=.103+.067*(air.b-.5)+.045*(sheet.a-.5);
                contactFade=(1-smoothstep(.014,limitDepth,layer))*sand;
                bedGloss=min(.899,.282+.341*wet+.231*film+.079*drain-.249*beads);
                underWash=lerp(underWash,AcreDampSand(pigment,wet,film,ripple,drain,beads),contactFade);
                clearWater=lerp(clearWater,1,contactFade);
                shoreFoam*=1-contactFade;
            }
        }
        if(foot.g>0){
            // Water gathers on the timbers, then unwinds in small curls
            // between the piles. At the end of a long pier the passing
            // swell takes over from the inshore wave clock.
            float force=lerp(saturate(.524+1.19*a.a+1.33*b.a),saturate(.25+.713*head+.317*ebb),influence);
            float ring=.568+.24*force+.157*lace;
            float collar=1-smoothstep(.041,.38,abs(foot.g-ring));
            float swirl=smoothstep(.063,.861,foot.g+.59*lace)*(.279+.7*bubble);
            float froth=foot.g*(.217+.421*fringe)+.417*collar+.516*swirl;
            shoreFoam=max(shoreFoam,saturate(froth*(.393+.692*force)));
            slope+=float2(air.g-.491,sheet.b-.431)*(.21*foot.g+.179*collar);
        }
        float glass=(.153+.847*broken)*(1-.742*depth)*(.427+.508*fringe);
        backlit=(1-smoothstep(.187,.767,abs(age+.217)))*influence*active*glass;
        veil=influence*bankForce*broken*(.163+.264*head+.183*ebb+.299*impact)+.248*eddy;
        slope*=1-.484*shoreFoam;
        slope+=outward*wave.tilt*influence;
        slope+=float2(air.r-.42,sheet.g-.45)*.124*shoreFoam;
    }
    float4 wake=AcreWake(p);
    slope+=wake.ba;
    normal=normalize(float3(slope.x,1,slope.y));
    if(contactFade>0)
        normal=normalize(lerp(normal,normalize(bedNormal+float3(0,1e-9,0)),.91*contactFade));
    float3 mirrored=reflect(-view,normal);
    float fresnel=pow(saturate(1-dot(normal,view)),3.5);
    float light=saturate(dot(mirrored,_AcreSun.xyz));
    float horizon=1-smoothstep(.03,.675,mirrored.y);
    // Refracted glints in the shallows. Let the bottom disappear gradually
    // into cold cobalt as the drop below the hull increases.
    float caustic=1-smoothstep(.008,.072,abs(c.b*.68+d.b*.44+b.a*.33));
    caustic*=distanceFade*saturate(.616+a.a*1.82);
    float shelf=smoothstep(.013,.405,depth+.132*(bank-.5));
    float deep=smoothstep(.145,.993,depth+.297*(basin-.5));
    float3 bottom=lerp(float3(.207,.484,.338),float3(.024,.324,.281),shelf);
    bottom*=.831+.217*wind+.144*bank+.068*c.a+.122*a.a;
    bottom+=float3(.214,.293,.18)*caustic*(1-deep)*.71;
    color=lerp(bottom,float3(.009,.112,.178)*(.598+.53*basin+.283*bank),deep);
    color*=.916+.188*b.a+.166*a.a+.052*c.a;
    color=lerp(color,float3(.124,.306,.436),fresnel*.414);

    color=lerp(color,float3(.035,.157,.169)*(.692+.383*basin+.403*wind),.61*(1-sea)*shelf);

    float lace=.379*d.a+.472*c.b+.356*b.a+.245*(bank-.5);
    float foamMask=smoothstep(.252,.747,.493+d.b+.857*c.a+.669*b.b);
    float push=sin(t*1.327+bank*2.415+a.a*.855);
    color=lerp(color,float3(.072,.446,.378),saturate(veil));
    color=lerp(color,float3(.039,.523,.453),.589*backlit);
    color=lerp(color,underWash,clearWater);
    float foam=shoreFoam;
    if(_AcreShip.z!=0 || _AcreShip.w!=0){
        float2 local=AcreWind((p-_AcreShip.xy)/1.8,_AcreShip.zw);
        float z=abs(local.y)/7.117;
        float w=.136+1.837*pow(saturate(1-pow(z,2.75)),.68);
        float r=max(abs(local.x)-w,abs(local.y)-7.107);
        float contact=1-smoothstep(.028,.638,r);
        color*=1-.529*contact;
        float froth=1-smoothstep(.13,.406,r+.39*lace);
        float trail=(1-smoothstep(.026,.137,abs(r-.499-.239*a.a+.052*push)))*foamMask;
        foam=max(foam,(.666*froth+.456*trail)*(.668+.422*foamMask));
    }
    color=color*(1-.43*saturate(wake.g))+float3(.008,.061,.063)*saturate(wake.r*1.3);
    foam=max(foam,AcreFroth(p,wake.r,lace));
    float ridge=1.13*a.b+.94*b.b+.57*c.a;
    float caps=smoothstep(.468,.814,ridge)*smoothstep(.547,.962,foamMask);
    caps*=saturate(.299+d.b*1.36+.483*wind)*sea*sea;
    foam=max(foam,caps*.431*distanceFade);
    color=lerp(color,float3(.792,.932,.902),foam);
    gloss=.927+.031*wind-.279*foam-.081*(1-distanceFade)-.072*clearWater;
    gloss=lerp(gloss,bedGloss,contactFade);
    float sunPath=pow(light,32)*.145+pow(light,178)*.596+pow(light,973)*1.77;
    float flecks=smoothstep(.507,.723,c.b+d.b+.366*b.a)*foamMask*distanceFade*(.68+.32*sea);
    float3 reflectedSky=lerp(float3(.051,.164,.317),float3(.284,.427,.557),horizon);
    reflectedSky=lerp(reflectedSky,float3(.823,.377,.094),_AcreSky.y*saturate(pow(light,7)*1.63));
    glow=reflectedSky*(.08+.39*fresnel)*(.32+.68*_AcreSky.x);
    glow+=_AcreKey.rgb*(sunPath+flecks*(.514+1.03*light))*(1-.82*foam);
    glow+=float3(.093,.17,.184)*foam*(.53+.467*_AcreSky.z);
    glow+=float3(.014,.178,.139)*backlit*(.148+.852*_AcreSky.x);
    glow*=_AcreSky.w*(1-.737*thinFilm)*(1-contactFade);
}

TEXTURE2D(_AcreSurvey);
TEXTURE2D(_AcreTracks);

float4 AcreLand(float3 p) {
    float2 uv=p.xz*float2(1,-1)/224;
    float4 climate=SAMPLE_TEXTURE2D_LOD(_AcreSurvey,sampler_LinearClamp,uv,0);
    // Let the shape of the outer hills take over from the last playable
    // tile. Clamping a rocky bank used to stripe the entire hillside.
    float2 beyond=abs(uv-.5)-.5;
    float outer=smoothstep(0,4.0/64,max(beyond.x,beyond.y));
    climate.rg*=1-outer;
    climate.b=lerp(climate.b,saturate(-_AcreSun.w)*smoothstep(4,16,p.y),outer);
    return climate;
}
void AcreGround(float3 p,float4 climate,float up,float t,inout float3 albedo,
                inout float2 slope,inout float smoothness) {
    float2 q=p.xz;
    float broad=AcreNoise(q*.113);
    float scatter=AcreNoise(q*.561+1.417*broad);
    float dust=AcreNoise(q*3.249+scatter);
    // Average away subpixel flecks as the pixel footprint grows. Broad
    // belts of grass and scrub still read from the highest camera.
    float2 pixel=fwidth(q);
    float grain=lerp(AcreHash(floor(q*28)),.5,smoothstep(.018,.063,max(pixel.x,pixel.y)));
    float fleck=.116*(scatter-.54)+.084*(dust-.5)+.031*(grain-.5);
    float sand=max(1-smoothstep(.048,.636,p.y+fleck),smoothstep(.058,.827,climate.g+fleck));
    float cliff=max(smoothstep(.174,.692,climate.r+fleck),1-smoothstep(.59,.887,up));
    float snow=smoothstep(.135,.723,climate.b+fleck+.252*(broad-.56)+.112*(scatter-.5)-.659*(1-up));
    // At low tide a satin film lingers on the newly exposed beach. Use
    // the same phase as the approaching crest. Wetness fades more slowly
    // than the returning water, leaving a scalloped high-water mark.
    float wet=1-smoothstep(.028,.323,p.y+fleck);
    float film=0,ripple=0,drain=0;
    if(p.y<1.23){
        float4 chart=AcreCoastAt(q);
        float d=16*chart.r-4;
        float ocean=chart.a;
        float seaward=smoothstep(-3.997,-2.61,d);
        float reach=seaward*ocean;
        float shelf=1-smoothstep(.356,.977,p.y+.166*(scatter-.5)+fleck);
        sand=max(sand,shelf*seaward);
        AcreBreaker wave=AcreBreak(q,t,d,ocean);
        float lingering=smoothstep(-.431,.709,wave.age)*(1-smoothstep(1.112,3.493,wave.age));
        float highWater=.037+wave.energy*(.118+.217*lingering)+.023*scatter;
        film=(1-smoothstep(highWater-.042,highWater+.063,p.y+fleck*.429))*seaward;
        wet=max(wet,(1-smoothstep(.243,.627,p.y+fleck+.139*(scatter-.5)))*reach);
        float texel=max(pixel.x,pixel.y);
        // Broken, wind-sorted beds of sand avoid continuous contour bands.
        float drift=AcreNoise(q*float2(1.48,1.124)+scatter*.477);
        float tide=AcreNoise(float2(d*5.926+3.553*drift+dust,dot(q,float2(1.07,.913))+.528*scatter));
        ripple=(tide-.5)*(1-smoothstep(.039,.167,texel))*.043*reach;
        float2 normal=chart.gb*2-1;
        float2 bed=q+normal*.31*scatter;
        float trail=AcreNoise(bed*float2(4.8,4.5)+dust*.14);
        drain=smoothstep(.35,.91,trail)*film*(1-smoothstep(.04,.231,texel));
        slope+=normal*(ripple+.012*drain);
    }
    // Pigment stays fixed to the terrain. Only geometry moves in the wind.
    float swath=AcreNoise(q*.037+float2(.34,-.21)*broad);
    float meadow=smoothstep(.22,.78,.57*swath+.29*broad+.14*scatter);
    float3 grass=albedo*(.796+.26*scatter);
    grass*=lerp(float3(.697,.863,.946),float3(1.133,1.036,.823),meadow);
    float3 sandBed=lerp(float3(.534,.353,.169),float3(.694,.537,.337),scatter*.43+.57*broad);
    sandBed*=.757+.233*dust+.168*grain;
    sandBed*=1+ripple-.092*drain;
    sandBed=lerp(sandBed,sandBed*float3(.533,.592,.645),wet);
    sandBed=lerp(sandBed,sandBed*float3(.689,.837,.936),film);
    // Stratified outcrops. Run the bands around each hill in world space,
    // thinning the snow and collecting lichen in water-cut seams.
    float2 stratum=float2(.573*p.x+.417*p.z,p.y*1.7);
    float warp=AcreNoise(stratum*.67+12.32);
    float fault=AcreNoise(stratum*2.26+warp*.96);
    float fracture=abs(.5-AcreNoise(stratum*.332+fault*.192));
    float seam=1-smoothstep(.019,.043,fracture);
    float layer=p.y*.71+.035*p.x+.025*p.z+warp*.648+fault*.104;
    float bedding=smoothstep(.007,.069,abs(frac(layer)-.5));
    float cut=(.62+.216*warp+.32*fault+.162*grain)*(.781+.219*bedding)*(1-.314*seam);
    float3 geology=lerp(float3(.191,.203,.234),float3(.59,.466,.33),saturate(.157+.928*broad+.26*_AcreSun.w));
    geology*=cut;
    geology=lerp(geology,geology*float3(.471,.71,.391),smoothstep(.598,.864,scatter)*up);
    slope+=cliff*float2(.212*(warp-.466)+.178*(fault-.431),.18*(bedding-.72)-seam*.191);
    float3 stone=geology*.709+albedo*.273;
    float3 drift=lerp(float3(.494,.603,.729),float3(.836,.907,.96),broad);
    drift*=.893+.081*scatter+.044*grain+.06*dust;
    albedo=lerp(lerp(lerp(grass,sandBed,sand),stone,cliff),drift,snow);
    smoothness=min(.899,.195+.087*sand+.341*wet+.231*film+.079*drain+.131*snow);
    slope*=1-.646*snow;
    float4 prints=SAMPLE_TEXTURE2D_LOD(_AcreTracks,sampler_LinearClamp,p.xz*float2(1,-1)/224,0);
    float ash=smoothstep(.016,1,prints.a*(.634+dust))*(1-cliff*.56);
    float track=prints.r*(.726+.274*scatter);
    float3 charcoal=float3(.078,.055,.049)*(.278+.733*grain+fault*.359);
    albedo=lerp(albedo*(1-track*.259),charcoal,ash*.948);
    smoothness=lerp(smoothness+track*.081,.153,ash);
}

// What ships leave on the water, drawn from above by Wakes.cs: foam, the
// shade of a hull, and the lean of the folds that spread from her bow.
TEXTURE2D(_AcreWake);
float AcreNoise(float2 p);
float4 AcreWake(float2 p){
    float2 uv=p*float2(1,-1)/224;
    return any(abs(uv-.5)>.5)?float4(0,0,0,0):SAMPLE_TEXTURE2D_LOD(_AcreWake,sampler_LinearClamp,uv,0);
}
// It is thick and white where the water has just been churned, and is drawn out
// into patches, then threads, as it is left behind.
float AcreFroth(float2 p,float foam,float lace){
    foam=saturate(foam);
    float2 q=p+.41*float2(AcreNoise(p*.83),AcreNoise(p*.83+31.7));
    float web=(1-abs(2*AcreNoise(q*1.93)-1))*.56+(1-abs(2*AcreNoise(q*4.87+7.3)-1))*.44;
    float grain=AcreNoise(q*1.21+3.1)*.5+AcreNoise(p*8.3)*.5;
    float cover=web*.58+grain*.42+.05*lace;
    return smoothstep(.9-.8*foam,1.05-.54*foam,cover)*saturate(foam*7)*(.34+.52*foam);
}

Shader "Acre/Skyline" {
    SubShader {
        Tags { "Queue"="Transparent-31" "RenderPipeline"="HDRenderPipeline" "RenderType"="Transparent" }
        Pass {
            Tags { "LightMode"="ForwardOnly" }
            Blend SrcAlpha OneMinusSrcAlpha
            ZWrite Off ZTest LEqual Cull Off
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex vert
            #pragma fragment frag
            #include "Packages/com.unity.render-pipelines.core/ShaderLibrary/Common.hlsl"
            #include "Packages/com.unity.render-pipelines.high-definition/Runtime/ShaderLibrary/ShaderVariables.hlsl"
            float4 _AcreSky, _AcreSun;
            struct Horizon { float4 clip:SV_POSITION; float3 direction:TEXCOORD0; float3 normal:TEXCOORD1; };
            Horizon vert(float3 p:POSITION,float3 n:NORMAL){
                // The mountains have a fixed waterline. Raise the eye and the
                // horizon drops instead of following the camera upwards.
                float3 origin=float3(_WorldSpaceCameraPos.x,0,_WorldSpaceCameraPos.z);
                Horizon o;
                o.clip=TransformWorldToHClip(GetCameraRelativePositionWS(origin+p*567));
                o.direction=p;o.normal=n;
                return o;
            }
            float hash(float2 p) {
                float3 v=frac(p.xyx*float3(.1361,.1517,.1199));
                v+=dot(v,v.zxy+21.27);
                return frac(v.y*(v.x+v.z));
            }
            float noise(float2 p){
                float2 i=floor(p),f=frac(p);
                f=f*f*(3-2*f);
                return lerp(lerp(hash(i),hash(i+float2(1,0)),f.x),
                            lerp(hash(i+float2(0,1)),hash(i+1),f.x),f.y);
            }
            // Light the vapour from above. The sun-facing upper edges take on
            // the evening colour, the underside softens into sea haze.
            float vapour(float2 d,float h){
                float2 p=d*(7.047+21.257*h)+float2(31.638,-64.191);
                float layer=.53*noise(p)+.277*noise(p*2.36)+.125*noise(p*5.12)
                    +.061*noise(p*12.673)+.033*noise(p*26.863);
                return layer-.83*abs(h-.161);
            }
            float4 frag(Horizon i):SV_Target{
                float2 d=normalize(i.direction.xz);
                float h=i.direction.y/length(i.direction.xz);
                float3 eye=normalize(float3(d.x,h-_WorldSpaceCameraPos.y/567,d.y));
                float day=_AcreSky.x,gold=_AcreSky.y,night=_AcreSky.z;
                float facing=saturate(.5+.5*dot(d,normalize(_AcreSun.xz)));
                float light=saturate(dot(eye,_AcreSun.xyz));
                float aureole=pow(light,13);
                float3 mist=lerp(float3(.097,.174,.365),float3(.462,.678,.849),day);
                mist=lerp(mist,float3(.996,.56,.286),gold*(.31+.67*facing));
                float3 seam=lerp(float3(.123,.178,.378),float3(.293,.408,.475),day);
                seam=lerp(seam,float3(.62,.402,.322),gold*.697);
                float radius=length(i.direction.xz);
                if(radius<.986){
                    // The faces turn with the mountain. Broken, sunlit snow
                    // stays on the shoulders and in the lee of the ridges.
                    float3 normal=normalize(i.normal);
                    float3 plane=normalize(cross(ddx(i.direction),ddy(i.direction)));
                    float3 n=normalize(normal+plane*(.69*sign(plane.y)));
                    float up=saturate(n.y);
                    float direct=saturate(dot(n,_AcreSun.xyz));
                    float2 p=i.direction.xz*183+i.direction.y*72;
                    float facet=.68*noise(p)+.32*noise(p*3.79);
                    float vein=abs(2*noise(2.13*p+facet)-1);
                    float high=smoothstep(.727,.85,radius);
                    float snowline=.062+.014*min(0,_AcreSun.w);
                    float snow=smoothstep(snowline-.004,snowline+.005,h+.022*(facet-.5)-.045*(1-up)-.013*vein);
                    float3 rock=lerp(float3(.046,.122,.131),float3(.151,.199,.24),high);
                    rock*=.53+.55*facet+.34*up-.16*vein;
                    float3 face=lerp(rock,float3(.641,.753,.887),snow);
                    float3 key=lerp(float3(1,.97,.847),float3(1,.508,.237),gold);
                    float3 shade=lerp(float3(.234,.344,.573),float3(.44,.572,.72),day);
                    float3 lit=face*(shade+key*direct*(.24+.93*day))*(.28+.72*day);
                    float veil=lerp(.148,.446,high)*(1-.28*snow);
                    float3 color=lerp(lit,mist,veil);
                    color=lerp(seam,color,smoothstep(-.004,.021,h));
                    return float4(color,smoothstep(-.001,.002,h));
                }
                float3 vault=lerp(float3(.008,.019,.077),float3(.044,.23,.539),day);
                float3 sky=lerp(mist,vault,smoothstep(-.016,.288,h));
                float3 sun=lerp(float3(.371,.587,1),float3(1,.71,.378),day);
                sky+=sun*(.124*aureole+.72*pow(light,228)+1.74*pow(light,1816));
                sky+=sun*(2.61*smoothstep(.99964,.99981,light));

                // Static high banks of cloud. Sample on a circle to keep the
                // panorama continuous across north. No projection onto land.
                float cloud=vapour(d,h);
                float bank=smoothstep(.442,.608,cloud)*smoothstep(.018,.077,h)*(1-smoothstep(.231,.45,h));
                float2 lit=normalize(d+.014*_AcreSun.xz);
                float rim=saturate(.39+2.68*(cloud-vapour(lit,h+.019))+.91*(h-.132));
                float3 cloudlit=lerp(mist*.759,lerp(float3(.141,.236,.421),float3(1.079,1.219,1.279),day),rim);
                cloudlit=lerp(cloudlit,float3(1.523,.746,.348),gold*rim*(.41+.574*facing));
                sky=lerp(sky,cloudlit,(.838-.329*night)*bank);
                if(night>.01){
                    float2 stars=d*(114+101*h);
                    float sparkle=1-smoothstep(.014,.134,length(frac(stars)-.5));
                    sky+=sparkle*step(.932,hash(floor(stars)))*night*(1-bank)*smoothstep(.058,.217,h);
                }
                float3 air=lerp(seam,sky,smoothstep(-.004,.032,h));
                return float4(air, (1-smoothstep(.399,.584,h))*smoothstep(-.003,.002,h));
            }
            ENDHLSL
        }
    }
}

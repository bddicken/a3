Shader "Acre/Firebreath" {
    Properties { _Turbulence ("Turbulence", 3D) = "" {} }
    SubShader {
        Tags { "Queue"="Transparent+2" "RenderPipeline"="HDRenderPipeline" "RenderType"="Transparent" }
        Pass {
            Tags { "LightMode"="ForwardOnly" }
            // March from the entry face up to the scene depth. Towers, wings
            // and the jaws themselves can cut off part of a billow.
            Blend One OneMinusSrcAlpha
            ZTest Always ZWrite Off Cull Front
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex vert
            #pragma fragment frag
            #include "Packages/com.unity.render-pipelines.core/ShaderLibrary/Common.hlsl"
            #include "Packages/com.unity.render-pipelines.high-definition/Runtime/ShaderLibrary/ShaderVariables.hlsl"
            TEXTURE3D(_Turbulence);
            SAMPLER(sampler_Turbulence);
            float4 _Breath; // age, strength, advancing front, length in tiles
            struct Input { float3 p:POSITION; };
            struct Output { float4 p:SV_POSITION; float3 local:TEXCOORD0; };
            Output vert(Input v){
                Output o;
                o.local=v.p;
                o.p=TransformObjectToHClip(v.p);
                return o;
            }
            float cloud(float3 p){
                return SAMPLE_TEXTURE3D_LOD(_Turbulence,sampler_Turbulence,p*(1.0/64.0),0).r;
            }
            float4 frag(Output i):SV_Target {
                float3 eye=TransformWorldToObject(GetCameraRelativePositionWS(_WorldSpaceCameraPos));
                float3 ray=normalize(i.local-eye);
                float3 inv=rcp(ray+1e-7);
                float3 a=(float3(-1,-1,-.035)-eye)*inv;
                float3 b=(float3( 1, 1,1.18)-eye)*inv;
                float3 nearHit=min(a,b),farHit=max(a,b);
                float t=max(0,Max3(nearHit.x,nearHit.y,nearHit.z));
                float farT=Min3(farHit.x,farHit.y,farHit.z);
                float3 viewRay=mul((float3x3)GetWorldToViewMatrix(),mul((float3x3)GetObjectToWorldMatrix(),ray));
                float depth=LinearEyeDepth(LoadCameraDepth((uint2)i.p.xy),_ZBufferParams);
                farT=min(farT,depth/max(.0001,-viewRay.z));
                if(farT<=t) discard;
                float age=_Breath.x,fire=_Breath.y,reach=_Breath.z;
                float4 sum=0;
                // Dither the ray start to avoid bands when seen end-on.
                float dither=frac(52.982*frac(dot(i.p.xy,float2(.06711056,.00583715))));
                float stepT=(farT-t)/28;
                float d=stepT*length(ray*float3(1.52,1.52,_Breath.w));
                t+=stepT*dither;
                [loop] for(int k=0;k<28;k++,t+=stepT){
                    float3 p=eye+t*ray;
                    float z=saturate(p.z);
                    if(p.z>reach+.184 || p.z<-.028)continue;
                    // The centreline curls, widens and breaks into successive
                    // vortices. Both scales of turbulence travel downrange.
                    float flow=z*13.6-age*17.7;
                    float2 swirl=float2(sin(flow*1.12),cos(flow*.879));
                    p.xy-=.101*z*swirl+.051*z*float2(sin(flow*2.15),cos(flow*1.62));
                    float radius=(.112+z*(.307+.16*z))*(.67+.42*fire);
                    float r=length(p.xy)/radius;
                    if(r>1.64)continue;
                    float3 q=float3(p.xy*(9.11-4.3*z)+swirl*.391,z*9.67-age*13.1);
                    float wake=cloud(q)-.5;
                    float grain=cloud(q*2.24+float3(age,1.72*age,-2.13*age))-.5;
                    float lick=cloud(q*5.03+float3(2.72*age,0,0))-.5;
                    float mixNoise=.955*wake+.493*grain+.197*lick;
                    float tail=saturate((p.z-reach+.133-mixNoise*.11)/.27);
                    float profile=.894-r*.754+mixNoise*(.61+.644*z)-tail*.912;
                    float density=smoothstep(-.16,.39,profile)*smoothstep(-.029,.035,p.z);
                    if(density<.001)continue;
                    float heat=saturate(profile+.032+.226*(1-z)+.131*sin(flow*1.89)+.094*grain);
                    float3 rgb=lerp(float3(.125,.036,.025),float3(1.6,.089,.002),smoothstep(.031,.36,heat));
                    rgb=lerp(rgb,float3(4.61,1.174,.063),smoothstep(.31,.719,heat));
                    rgb=lerp(rgb,float3(7.72,4.38,1.49),smoothstep(.71,1,heat));
                    float opacity=1-exp2(-d*density*(5.54+3.67*heat)*fire);
                    sum+=(1-sum.a)*opacity*float4(rgb,1);
                    if(sum.a>.986)break;
                }
                return sum;
            }
            ENDHLSL
        }
    }
}

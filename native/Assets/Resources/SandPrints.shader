Shader "Acre/SandPrints" {
    SubShader {
        Tags { "Queue"="Transparent-2" "RenderPipeline"="HDRenderPipeline" "RenderType"="Transparent" }
        Pass {
            Tags { "LightMode"="ForwardOnly" }
            Blend DstColor Zero
            ColorMask RGB
            ZWrite Off Cull Off
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex vert
            #pragma fragment frag
            #include "Packages/com.unity.render-pipelines.core/ShaderLibrary/Common.hlsl"
            #include "Packages/com.unity.render-pipelines.high-definition/Runtime/ShaderLibrary/ShaderVariables.hlsl"
            float4 _AcreSun;
            struct Input { float3 pos:POSITION; float4 step:TEXCOORD0; };
            struct Output { float4 clip:SV_POSITION; float3 step:TEXCOORD0; float2 sun:TEXCOORD1; };
            Output vert(Input v){
                Output o;
                o.clip=TransformObjectToHClip(v.pos);
                o.step=v.step.xyz;
                float2 right=float2(cos(v.step.w),-sin(v.step.w));
                o.sun=float2(dot(_AcreSun.xz,right),dot(_AcreSun.xz,right.yx*float2(1,-1)));
                return o;
            }
            float toe(float2 p,float2 end) {
                float u=saturate(dot(p,end)/dot(end,end));
                return length(p-end*u)-lerp(.147,.053,u);
            }
            float hollow(float2 p){
                p.y+=.315;
                return min(toe(p,float2(0,.993)),toe(float2(abs(p.x),p.y),float2(.597,.706)));
            }
            float4 frag(Output i):SV_Target {
                float2 p=i.step.xy;
                float d=hollow(p);
                float w=max(.073,fwidth(d)*.61);
                float mark=1-smoothstep(-w,w,d);
                // A little ridge on the lit side, air in the depression.
                // Multiply the existing shadow, grain and colour of the sand.
                float light=hollow(p+.137*i.sun)-hollow(p-.137*i.sun);
                float rim=1-smoothstep(.0,.146+w,abs(d-.031));
                float3 tint=1+i.step.z*(rim*light*1.611-float3(.414,.512,.593)*mark);
                return float4(tint,1);
            }
            ENDHLSL
        }
    }
}

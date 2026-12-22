Shader "Acre/Vapour" {
    SubShader {
        Tags { "Queue"="Transparent" "RenderPipeline"="HDRenderPipeline" "RenderType"="Transparent" }
        Pass {
            Tags { "LightMode"="ForwardOnly" }
            Blend SrcAlpha OneMinusSrcAlpha
            ZWrite Off Cull Off
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex vert
            #pragma fragment frag
            #include "Packages/com.unity.render-pipelines.core/ShaderLibrary/Common.hlsl"
            #include "Packages/com.unity.render-pipelines.high-definition/Runtime/ShaderLibrary/ShaderVariables.hlsl"
            struct Input { float3 p:POSITION; float4 c:COLOR; float2 uv:TEXCOORD0; };
            struct Output { float4 p:SV_POSITION; float4 c:COLOR; float2 uv:TEXCOORD0; };
            Output vert(Input v){
                Output o;
                o.p=TransformObjectToHClip(v.p);o.c=v.c;o.uv=v.uv;
                return o;
            }
            float4 frag(Output i):SV_Target {
                float t=saturate(1-length(i.uv-.5)*2);
                return float4(i.c.rgb*float3(.81,.8,.77),i.c.a*t*t);
            }
            ENDHLSL
        }
    }
}

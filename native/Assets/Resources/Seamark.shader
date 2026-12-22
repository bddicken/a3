Shader "Acre/Seamark" {
    // Lines of paint on the water for whoever commands the ships (Seamarks.cs).
    // x is the way across the line and y the way along it, both in halves of
    // its width; z is how long it is. The ends are round.
    SubShader {
        Tags { "Queue"="Transparent+3" "RenderPipeline"="HDRenderPipeline" "RenderType"="Transparent" }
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
            float4 _AcreSky;
            struct Input { float3 p:POSITION;float4 c:COLOR;float3 uv:TEXCOORD0; };
            struct Output { float4 p:SV_POSITION;float4 c:COLOR;float3 uv:TEXCOORD0; };
            Output vert(Input v) {
                Output o;
                o.p=TransformObjectToHClip(v.p);o.c=v.c;o.uv=v.uv;
                return o;
            }
            float4 frag(Output i):SV_Target {
                float past=i.uv.y<0?i.uv.y:max(0,i.uv.y-i.uv.z);
                float edge=1-smoothstep(.52,1,length(float2(i.uv.x,past)));
                return float4(i.c.rgb*lerp(.42,1,_AcreSky.x),i.c.a*edge);
            }
            ENDHLSL
        }
    }
}

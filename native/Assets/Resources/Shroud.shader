Shader "Acre/Shroud" {
    SubShader {
        // Composite after the sky, lighting, water and transparent effects.
        // Multiplication leaves the lit interior alone and covers even emissive
        // surfaces in the dark. This pass only exists on exploration maps.
        Tags { "Queue"="Transparent+50" "RenderPipeline"="HDRenderPipeline" "RenderType"="Transparent" }
        Pass {
            Tags { "LightMode"="ForwardOnly" }
            Blend Zero SrcColor
            ColorMask RGB
            ZWrite Off ZTest Always Cull Off
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex vert
            #pragma fragment frag
            #include "Packages/com.unity.render-pipelines.core/ShaderLibrary/Common.hlsl"
            #include "Packages/com.unity.render-pipelines.high-definition/Runtime/ShaderLibrary/ShaderVariables.hlsl"
            TEXTURE2D(_AcreSurvey);
            SAMPLER(sampler_AcreSurvey);
            float4 vert(float3 p:POSITION):SV_POSITION { return float4(p.xy,UNITY_NEAR_CLIP_VALUE,1); }
            float4 frag(float4 screen:SV_POSITION):SV_Target {
                float depth=LoadCameraDepth((uint2)screen.xy);
                if(depth==UNITY_RAW_FAR_CLIP_VALUE)return 0;
                float3 p=ComputeWorldSpacePosition(screen.xy*_ScreenSize.zw,depth,UNITY_MATRIX_I_VP);
                float2 tile=GetAbsolutePositionWS(p).xz*float2(1,-1)/3.5;
                float2 edge=min(tile,64-tile);
                float seen=SAMPLE_TEXTURE2D_LOD(_AcreSurvey,sampler_AcreSurvey,tile/64,0).a;
                // Keep the feather on the explored side. The clamped outer
                // texels must never project across the surrounding sea.
                float light=smoothstep(.22,1,seen)*smoothstep(0,1,min(edge.x,edge.y));
                return light*light;
            }
            ENDHLSL
        }
    }
}

Shader "Acre/Orders" {
    SubShader {
        Tags { "Queue"="Transparent+75" "RenderPipeline"="HDRenderPipeline" "RenderType"="Transparent" }
        Pass {
            Tags { "LightMode"="ForwardOnly" }
            Blend SrcAlpha OneMinusSrcAlpha
            ZWrite Off ZTest Always Cull Off
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex vert
            #pragma fragment frag
            #include "Packages/com.unity.render-pipelines.core/ShaderLibrary/Common.hlsl"
            #include "Packages/com.unity.render-pipelines.high-definition/Runtime/ShaderLibrary/ShaderVariables.hlsl"

            struct Vertex { float3 p:POSITION; float4 c:COLOR; float4 stamp:TEXCOORD0; };
            struct Varyings { float4 p:SV_POSITION; float4 c:COLOR; float4 stamp:TEXCOORD0; };
            Varyings vert(Vertex v) {
                Varyings o;
                o.p=TransformObjectToHClip(v.p);
                o.c=v.c;
                o.stamp=v.stamp;
                return o;
            }
            float ink(float edge,float width) {
                return 1-smoothstep(-width,width,edge);
            }
            float4 frag(Varyings i):SV_Target {
                float2 p=i.stamp.xy;
                float kind=i.stamp.z, r=length(p);
                float w=clamp(.62*fwidth(r),.007,.127);
                float stroke,light=0,wash=0;
                if(kind<.5) {
                    // A soft pool of colour bounded by a thin gilt edge.
                    stroke=abs(r-.786)-.058;
                    wash=(1-smoothstep(.45,.99,r))*.083+.215*exp(-38*(r-.69)*(r-.69));
                    light=.33*ink(abs(r-.761)-.02,w);
                } else if(kind<1.5) {
                    // Four points and an inset boss at the destination.
                    float2 q=abs(p);
                    q=float2(min(q.x,q.y),max(q.x,q.y));
                    float head=max(.656-q.y+1.85*q.x,q.y-.957);
                    stroke=min(min(abs(r-.522)-.055,r-.092),head);
                    light=.57*ink(min(head+.047,r-.055),w);
                    wash=.19*ink(r-.52,w);
                } else if(kind<2.5) {
                    // A ring closing on a confirmed order.
                    stroke=abs(r-.835)-.043;
                    light=.41*ink(abs(r-.826)-.022,w);
                } else {
                    // Bevelled arrow pointing down, on a plane facing the player.
                    stroke=max(max(abs(p.x)*1.28-p.y*.585-.511,p.y-.796),p.y-.426-abs(p.x)*.51);
                    light=.54*ink(stroke+.092,w)*smoothstep(-.09,.09,p.x);
                    w=max(.012,w);
                }
                float enamel=ink(stroke,w);
                float edge=ink(stroke-.039,w);
                float3 colour=lerp(i.c.rgb,float3(1.67,1.54,1.16),light);
                float3 rgb=lerp(float3(.026,.013,.009),colour,max(enamel,1-edge));
                float a=max(.77*edge,max(enamel,wash))*i.c.a;
                // Let the mark show through grass and flowers. Hills, walls,
                // and bodies between the camera and the mark still occlude it.
                float scene=LinearEyeDepth(LoadCameraDepth(uint2(i.p.xy)),_ZBufferParams);
                float depth=LinearEyeDepth(i.p.z,_ZBufferParams);
                a*=1-smoothstep(i.stamp.w*.45,i.stamp.w,depth-scene);
                return float4(rgb,a);
            }
            ENDHLSL
        }
    }
}

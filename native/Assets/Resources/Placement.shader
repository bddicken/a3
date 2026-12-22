Shader "Acre/Placement" {
    SubShader {
        Tags { "Queue"="Transparent+85" "RenderPipeline"="HDRenderPipeline" "RenderType"="Transparent" }
        Pass {
            Tags { "LightMode"="ForwardOnly" }
            // A roof or a clump of grass must not obscure the proposed foundation.
            Blend SrcAlpha OneMinusSrcAlpha
            ZWrite Off ZTest Always Cull Off
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex vert
            #pragma fragment frag
            #include "Packages/com.unity.render-pipelines.core/ShaderLibrary/Common.hlsl"
            #include "Packages/com.unity.render-pipelines.high-definition/Runtime/ShaderLibrary/ShaderVariables.hlsl"

            float4 _Plot; // width, height, state (place / blocked / remove), road
            struct Vertex { float3 p:POSITION; float2 uv:TEXCOORD0; };
            struct Point { float4 p:SV_POSITION; float2 uv:TEXCOORD0; };
            Point vert(Vertex v){
                Point o;
                o.p=TransformObjectToHClip(v.p);
                o.uv=v.uv;
                return o;
            }
            float stroke(float distanceToLine,float radius){
                return 1-smoothstep(radius-.64,radius+.64,distanceToLine);
            }
            float4 frag(Point i):SV_Target {
                float2 uv=i.uv;
                // Measure strokes in pixels along each projected axis. Keep a
                // one-tile road legible as the camera turns or pulls back.
                float2 dx=ddx(uv),dy=ddy(uv);
                float2 pixel=max(sqrt(dx*dx+dy*dy),.0001);
                float2 inside=min(uv,_Plot.xy-uv);
                float2 margin=inside/pixel;
                float edge=min(margin.x,margin.y);
                float scale=clamp(_ScreenSize.y/900,.92,2.2);
                float unit=min(scale,.078/max(pixel.x,pixel.y));
                float corner=1-smoothstep(.155,.205,max(inside.x,inside.y));
                bool blocked=_Plot.z==1;
                bool remove=_Plot.z==2;
                bool road=_Plot.w>0;
                float3 ink=float3(.012,.016,.012);
                float3 paint=blocked?float3(.96,.135,.061):remove?float3(.94,.462,.072):float3(.171,.752,.475);
                float3 ivory=blocked?float3(1,.51,.292):remove?float3(1,.81,.345):float3(.81,.965,.696);
                float field=smoothstep(-.5,.5,edge);
                float alpha=field*(road?.225:.102);
                float3 rgb=paint;

                // Fine dividers show exactly how many cells the building occupies.
                // A faint dark keyline preserves the divisions over pale roofs.
                float2 seam=abs(frac(uv+.5)-.5)/pixel;
                float grid=min(seam.x,seam.y);
                float divider=stroke(grid,.64*scale)*field;
                float outline=stroke(grid,1.58*scale)*field;
                rgb=lerp(rgb,ink,outline);
                rgb=lerp(rgb,ivory,divider);
                alpha=max(alpha,.43*outline+.26*divider);

                // Crisp corners, a lighter continuous perimeter, and no emission.
                float size=(road?1.05:.89)+corner*.73;
                float edgePaint=stroke(abs(edge),unit*size);
                float rim=stroke(abs(edge),unit*(size+1.18));
                rgb=lerp(rgb,ink,rim);
                rgb=lerp(rgb,lerp(paint,ivory,.49+.51*corner),edgePaint);
                alpha=max(alpha,max(.75*rim,.96*edgePaint));

                // A cross or a short bar also communicates the action without colour.
                if(blocked||remove){
                    float2 p=abs(uv-_Plot.xy*.5);
                    float2 px=p/pixel;
                    float mark=remove?max(px.y,(p.x-.205)/pixel.x):
                        max(abs(p.x-p.y)/length(pixel),(max(p.x,p.y)-.162)/max(pixel.x,pixel.y));
                    float symbol=stroke(mark,1.35*scale);
                    float border=stroke(mark,2.52*scale);
                    rgb=lerp(rgb,ink,border);
                    rgb=lerp(rgb,lerp(paint,ivory,.51),symbol);
                    alpha=max(alpha,max(.83*border,symbol));
                }
                return float4(rgb,alpha);
            }
            ENDHLSL
        }
    }
}

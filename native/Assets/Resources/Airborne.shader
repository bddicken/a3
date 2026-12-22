Shader "Acre/Airborne" {
    Properties { _Season("Snow, rain, dust, region",Vector)=(0,0,0,0) }
    SubShader {
        Tags { "Queue"="Transparent+2" "RenderPipeline"="HDRenderPipeline" "RenderType"="Transparent" }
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
            TEXTURE2D(_AcreSurvey);
            SAMPLER(sampler_AcreSurvey);
            float4 _AcreSky;
            CBUFFER_START(UnityPerMaterial)
                float4 _Season;
            CBUFFER_END
            struct Input { float3 p:POSITION; float2 uv:TEXCOORD0; float4 seed:COLOR; };
            struct Output {
                float4 p:SV_POSITION; float2 uv:TEXCOORD0;
                float4 color:COLOR; float2 shape:TEXCOORD1;
            };
            Output vert(Input v, uint vertexID : SV_VertexID){
                Output o;
                float t=_TimeParameters.x;
                float3 a=v.p;a.y=max(a.y,0);
                float seed=v.seed.x*36.6+v.seed.w*14.2;
                float breeze=.83*sin(1.44*t+seed)+.43*sin(.55*t+seed*6.3);
                float pulse=pow(.5+.5*sin(t*(2.1+v.seed.x*1.8)+seed+sin(.731*t)),2.7);
                float sun=_AcreSky.x, night=_AcreSky.z;
                float4 patch=SAMPLE_TEXTURE2D_LOD(_AcreSurvey,sampler_AcreSurvey,float2(a.x,-a.z)/64,0);
                float snow=_Season.x*smoothstep(.11,.424,patch.b);
                float rain=_Season.y*(.563+.402*sin(.033*t+_Season.w*2.63));
                float dust=_Season.z;
                float3 rgb;float opacity,radius;
                float2 stretch=float2(1,1);
                float phase=seed+v.p.x-v.p.z;
                float glow=0;
                bool falling=v.seed.z>.185;
                if(falling){
                    bool sleet=snow>rain;
                    float speed=sleet?.049+.047*v.seed.y:.416+.144*v.seed.y;
                    float path=frac(v.seed.x+t*speed);
                    a.y+=(1-path)*7.631;
                    float gust=sin(a.y*.77+seed+.837*t);
                    a.x+=(path-.5)*(sleet?1.916:2.074)+gust*(sleet?.38:.063);
                    a.z+=sleet?.392*breeze+.216*gust:.416*path;
                    opacity=max(snow,rain)*smoothstep(0,.163,path)*(1-smoothstep(.817,.987,path));
                    opacity*=sleet?.65+.325*v.seed.w:.35+.293*v.seed.w;
                    rgb=lerp(float3(.47,.673,1.1),float3(1.37,1.45,1.67),sun);
                    if(!sleet)stretch=float2(.2,5.761);
                    radius=(sleet?.036:.043)*(.462+v.seed.y);
                }else{
                    // Seasons.cs emits four vertices per mote. Keep one in
                    // four as a firefly and let the other pollen fade at dusk.
                    bool lightsUp=(vertexID / 4u) % 4u == 0u;
                    float dusk=smoothstep(.23,.94,night);
                    a.x+=.556*breeze+.34*sin(t*.39+seed);
                    a.z+=.655*sin(t*.774+phase);
                    a.y+=.239+v.seed.y*1.442+.172*sin(t*1.73+phase)+.082*breeze;
                    float firefly=lightsUp ? dusk*(1-saturate(snow+rain)) : 0;
                    opacity=lerp(.12+.38*pulse,.61+.37*pulse,firefly);
                    opacity*=.451+.549*smoothstep(-.71,.75,sin(seed+t*.73));
                    opacity*=saturate(1-snow-rain)*smoothstep(-.127,.11,v.p.y);
                    rgb=lerp(float3(1.6,1.24,.619),float3(3.14,3.43,.369)*(.462+1.69*pulse),firefly);
                    glow=firefly;
                    radius=lerp(.061,.204,firefly)*(.343+.896*v.seed.w);
                    if(!lightsUp)radius*=1-dusk;
                    if(dust>.1) {
                        rgb=lerp(rgb,float3(1.32,.797,.34),dust);
                        a.x+=.63*(breeze+sin(t*.716));a.y*=1.011;
                        stretch=float2(1.496,.801);
                    }
                }
                float3 center=TransformObjectToWorld(a);
                float distanceM=length(TransformWorldToView(center));
                float fade=smoothstep(4.2,13.7,distanceM)*(1-smoothstep(127,268,distanceM));
                float2 offset=v.uv*stretch;
                if(rain>snow&&falling)offset.x-=.281*offset.y;
                offset*=radius*min(2.31,1+.0081*distanceM);
                float3 right=UNITY_MATRIX_V[0].xyz, up=UNITY_MATRIX_V[1].xyz;
                o.p=TransformWorldToHClip(center+right*offset.x+up*offset.y);
                o.color=float4(rgb,opacity*fade*smoothstep(.47,.91,patch.a));
                o.shape=float2(glow,falling?1:0);o.uv=v.uv;
                return o;
            }
            float4 frag(Output i):SV_Target {
                float d=dot(i.uv,i.uv);
                float soft=saturate(1-d);
                float shape=lerp(soft*soft,soft*soft*soft*.198+exp(-d*41),i.shape.x);
                return float4(i.color.rgb,i.color.a*shape);
            }
            ENDHLSL
        }
    }
}

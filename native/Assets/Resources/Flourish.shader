Shader "Acre/Flourish" {
    SubShader {
        Tags { "Queue"="Transparent+4" "RenderPipeline"="HDRenderPipeline" "RenderType"="Transparent" }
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
            struct Input { float3 p:POSITION;float4 c:COLOR;float4 uv:TEXCOORD0; };
            struct Output { float4 p:SV_POSITION;float4 c:COLOR;float4 uv:TEXCOORD0; };
            Output vert(Input v) {
                Output o;
                o.p=TransformObjectToHClip(v.p);o.c=v.c;o.uv=v.uv;
                return o;
            }
            float speck(float2 p){
                float3 a=frac(p.xyx*float3(.1627,.1239,.193));
                a+=dot(a,a.yzx+19.751);
                return frac((a.x+a.y)*a.z);
            }
            float cloudNoise(float2 p){
                float2 a=floor(p),f=frac(p);f=f*f*(3-2*f);
                return lerp(lerp(speck(a),speck(a+float2(1,0)),f.x),
                            lerp(speck(a+float2(0,1)),speck(a+1),f.x),f.y);
            }
            float4 frag(Output i):SV_Target {
                float2 p=i.uv.xy;
                float s=i.uv.z,phase=i.uv.w;
                float r2=dot(p,p),disk=saturate(1-r2);
                float3 rgb=i.c.rgb;
                float a=i.c.a;
                if(s<.5) {
                    // Broken, sunlit edges of an earth or steam cloud.
                    float2 q=p*2.37+phase;
                    float grain=cloudNoise(q)*.519+cloudNoise(q*2.073)*.312+cloudNoise(q*5.32)*.169;
                    float d=1-r2*1.329+(grain-.39)*1.116;
                    a*=smoothstep(-.1,.83,d)*disk*(.43+.81*grain);
                    rgb*=lerp(float3(.091,.118,.193),float3(.956,.878,.761),_AcreSky.x)
                        *(.903+grain*.531+p.y*.222);
                } else if(s<1.5) {
                    // Narrow hot core and a trailing ember.
                    a*=smoothstep(.81,.12,abs(p.x))*(.62+.38*p.y)*disk;
                    rgb*=1.3+2.7*disk;
                } else if(s<2.5) {
                    float2 q=abs(p);
                    float star=pow(saturate(1-q.x*11-q.y),2.17)+pow(saturate(1-q.x-10*q.y),2.6);
                    a*=saturate(star*1.96+.651*exp(-r2*24)+.16*disk*disk);
                    rgb*=2+star*4;
                } else if(s<3.5) {
                    // Both sides of the small spinning flakes are visible.
                    a*=saturate((1-max(abs(p.y),abs(p.x)*(.95+p.y*.25)))*9);
                    rgb*=lerp(float3(.16,.174,.22),float3(1.02,1,.925),_AcreSky.x);
                } else if(s<4.5) {
                    // A reflection travels down the extreme edge of the blade.
                    float rim=pow(saturate(.5+.5*p.x),4.6);
                    a*=(.07+rim*.72+exp(-abs(p.x-.849)*34)*.39)*saturate(19*(1-abs(p.x)));
                    rgb*=.42+.92*rim;
                } else if(s<5.5) {
                    a*=disk*disk*disk;
                } else if(s<6.5) {
                    float ripple=cloudNoise(p*7.31);
                    float shore=abs(length(p)-.806+.12*(ripple-.5));
                    a*=(1-smoothstep(.013,.075,shore))*(.297+.662*ripple);
                } else if(s>7.5) {
                    // The light of a gun, thinning out towards whatever it
                    // falls on. The sea would cut it off in a straight line.
                    float room=LinearEyeDepth(LoadCameraDepth(i.p.xy),_ZBufferParams)-i.p.w;
                    a*=disk*disk*disk*smoothstep(0,2.4,room);
                } else {
                    float h=p.y*.5+.5;
                    float2 q=p*float2(2.8,2.14)+float2(phase,-_Time.y*4.2);
                    float swirl=cloudNoise(q)+cloudNoise(q*2.712)*.35;
                    float lane=abs(p.x+(swirl-.68)*(.36+h*.762));
                    float heat=saturate(1-lane*(.954+h*.318)-h*.882+.483*(swirl-.38));
                    a*=smoothstep(.14,.53,heat)*smoothstep(0,.22,h)*smoothstep(1,.59,h);
                    rgb=lerp(float3(.88,.025,.003),float3(3.72,1.16,.069),heat*heat);
                    rgb+=float3(1.87,1.12,.427)*smoothstep(.79,.986,heat);
                }
                return float4(rgb,a);
            }
            ENDHLSL
        }
    }
}

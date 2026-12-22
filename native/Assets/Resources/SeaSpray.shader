Shader "Acre/SeaSpray" {
    SubShader {
        Tags { "Queue"="Transparent+1" "RenderPipeline"="HDRenderPipeline" "RenderType"="Transparent" }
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
            #include "Assets/Resources/Baked/Breaker.hlsl"
            TEXTURE2D(_AcreSurvey);
            TEXTURE2D(_AcreSpume);
            SAMPLER(sampler_AcreSurvey);
            SAMPLER(sampler_AcreSpume);
            float4 _AcreSky;
            struct Input {
                float3 pos:POSITION; float2 corner:TEXCOORD0;
                float4 coast:TEXCOORD1; float4 seed:COLOR;
            };
            struct Output {
                float4 clip:SV_POSITION; float2 uv:TEXCOORD0;
                float4 color:COLOR; float3 shape:TEXCOORD1;
            };
            Output vert(Input v){
                Output o=(Output)0;
                o.clip=float4(-2,-2,0,1);
                float time=_TimeParameters.x;
                float3 base=TransformObjectToWorld(v.pos);
                float3 world=GetAbsolutePositionWS(base);
                float dist=length(TransformWorldToView(base));
                if(dist>108)return o;
                float force=max(.1,length(v.coast.xy));
                float2 outward=v.coast.xy/force;
                float rock=step(0,v.coast.w);
                bool mist=v.seed.w<.173;
                bool fan=v.seed.w>.173&&v.seed.w<.651;
                float d=v.coast.z;
                AcreBreaker wave=AcreBreak(world.xz,time,d,abs(v.coast.w));
                // A little veil comes off a turning crest, then the load
                // that hits a ledge springs back offshore in a tall fan.
                float strength=smoothstep(.279,.904,wave.energy);
                float rise=wave.age+.081-v.seed.x*(.154+.157*rock);
                float speed=(.892+v.seed.y*(1.39+3.66*rock))*(.62+.588*strength)*sqrt(force);
                float life=mist?.535+.498*rock:fan?(.829+.203*v.seed.z)*sqrt(force):2*speed/9.81;
                float u=rise/life;
                if(strength<.022||u<=0||u>=1)return o;
                float4 tile=SAMPLE_TEXTURE2D_LOD(_AcreSurvey,sampler_AcreSurvey,float2(v.pos.x,-v.pos.z)/64,0);
                float fade=(1-smoothstep(43,108,dist))*smoothstep(.65,.94,tile.a)*strength;
                float2 sideways=float2(-outward.y,outward.x);
                float2 velocity=outward*lerp(-1.16,.457+.834*v.seed.x,rock);
                velocity+=sideways*(v.seed.z-.5)*(.964+1.768*rock);
                float h=mist?(.36+rock*.356)*force*u*(1.62-.62*u):rise*(speed-4.905*rise);
                float3 p=base;
                p.xz+=rise*velocity+rise*rise*float2(.367,.105);
                p.y+=max(.016,wave.rise)+h;
                float width=mist?(.117+.241*rock)*(.72+u*1.66):.013+.023*v.seed.x+.01*rock;
                width*=1+min(.861,.016*dist);
                float3 right=UNITY_MATRIX_V[0].xyz,up=UNITY_MATRIX_V[1].xyz;
                float2 offset=v.corner;
                if(fan){
                    // A thin torn curtain rises from the moving foot of
                    // the rock, rolls back and folds under the next swell.
                    float f=offset.y*.5+.5;
                    float height=(.874+1.135*v.seed.y)*sin(3.141593*pow(saturate(u),.804))*strength*force;
                    p=base;
                    p.y+=max(.007,wave.rise)+height*f*(1-.278*f*f*u)-.084;
                    p.xz+=outward*(.069+(.178+.44*u)*f*f*height)+sideways*(v.seed.z-.5)*f*.494;
                    width=(.261+.326*v.seed.y)*(.861+.51*f)*sqrt(force);
                    offset.y=0;
                }else if(!mist){
                    float3 flight=float3(velocity.x,speed-9.81*rise,velocity.y);
                    float2 screen=float2(dot(flight,right),dot(flight,up));
                    float momentum=length(screen);
                    float2 axis=momentum>.001?screen/momentum:float2(0,1);
                    offset=offset.y*axis*(1+.297*momentum)+offset.x*float2(axis.y,-axis.x)*.686;
                }
                o.clip=TransformWorldToHClip(p+width*(right*offset.x+up*offset.y));
                o.uv=v.corner;
                o.shape=float3(mist?1:0,v.seed.z+u*.186,fan?1:0);
                float envelope=smoothstep(0,.131,u)*(1-smoothstep(.487,.999,u));
                float alpha=mist?.16+.078*rock:fan?.324:.808;
                float3 rgb=lerp(float3(.322,.574,.826),float3(1.35,1.52,1.58),_AcreSky.x);
                rgb+=float3(.391,.089,-.219)*_AcreSky.y;
                o.color=float4(rgb,alpha*fade*envelope);
                return o;
            }
            float4 frag(Output i):SV_Target {
                float fall=saturate(1-dot(i.uv,i.uv));
                float4 f=SAMPLE_TEXTURE2D(_AcreSpume,sampler_AcreSpume,i.uv*.234+i.shape.y);
                float puff=fall*fall*saturate(f.b*1.416+.591*f.r-.262);
                float fringe=saturate(.379+.83*f.r+.383*f.a-.462*i.uv.y);
                float spray=smoothstep(-.431,.817,f.b-.538*i.uv.y+.295*(f.a-.5))*fringe*(.666+.525*f.g);
                spray*=1-smoothstep(.138,.996,abs(i.uv.x));
                spray*=1-smoothstep(.064,.923,i.uv.y);
                return float4(i.color.rgb,i.color.a*lerp(lerp(fall,puff,i.shape.x),spray,i.shape.z));
            }
            ENDHLSL
        }
    }
}

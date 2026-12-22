Shader "Acre/Wake" {
    // Draws the marks of Wakes.cs from straight above, all added together.
    // R foam, G shade beside a hull, B and A the lean of the water in x and z.
    SubShader {
        Tags { "RenderPipeline"="HDRenderPipeline" }
        Pass {
            Blend One One
            ZTest Always ZWrite Off Cull Off
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex vert
            #pragma fragment frag
            struct Input { float3 p:POSITION;float4 uv:TEXCOORD0;float4 lean:TEXCOORD1; };
            struct Output { float4 p:SV_POSITION;float4 uv:TEXCOORD0;float4 lean:TEXCOORD1; };
            Output vert(Input v) {
                Output o;
                // The map is 64 tiles square. Its first row is the top of the
                // texture, which on Metal is where v is 0.
                o.p=float4(v.p.x/32-1,1-v.p.z/32,0,1);
                o.uv=v.uv;o.lean=v.lean;
                return o;
            }
            float speck(float2 p){
                float3 a=frac(p.xyx*float3(.1627,.1239,.193));
                a+=dot(a,a.yzx+19.751);
                return frac((a.x+a.y)*a.z);
            }
            float mottle(float2 p){
                float2 a=floor(p),f=frac(p);f=f*f*(3-2*f);
                return lerp(lerp(speck(a),speck(a+float2(1,0)),f.x),
                            lerp(speck(a+float2(0,1)),speck(a+1),f.x),f.y);
            }
            float4 frag(Output i):SV_Target {
                float2 p=i.uv.xy;
                float s=i.uv.z,phase=i.uv.w,force=i.lean.z,t=i.lean.w;
                float r=length(p);
                if(s<.5) {
                    // Foam breaks into patches as it gets old.
                    float grain=mottle(p*2.3+phase)*.62+mottle(p*5.1-phase)*.38;
                    float body=saturate(1-r*r);
                    float a=body*smoothstep(-.12,.5,body-t*.95*grain);
                    return float4(a*force,0,0,0);
                }
                if(s<1.5) {
                    // One smooth ridge and the hollow behind it.
                    float w=saturate(1-p.x*p.x);w*=w;
                    float y=p.y*2.7;
                    float bell=exp(-y*y);
                    float slope=y*bell*2.33*w*force;
                    float crest=bell*w*saturate(1-t*2.6)*saturate(force-.25);
                    return float4(crest*.5,0,i.lean.xy*slope);
                }
                if(s<2.5) {
                    float y=(r-.78)*7.5;
                    float bell=exp(-y*y);
                    float2 out2=r>.001?p/r:0;
                    float slope=y*bell*2.33*force;
                    return float4(bell*force*.36*(1-t),0,float2(out2.x,-out2.y)*slope);
                }
                // The outline of a hull `size` tiles from the middle to the
                // edge of the quad: fuller than an ellipse, finer at the ends.
                float size=t,beam=phase;
                float reach=size-.7;
                float2 q=float2(p.x*(beam+.7),p.y*size);
                float along=saturate(abs(q.y)/reach);
                float w=beam*pow(saturate(1-pow(along,2.6)),.7);
                float d=max(abs(q.x)-w,abs(q.y)-reach);
                float shade=1-smoothstep(-.08,.42,d);
                float curl=1-smoothstep(.02,.2,abs(d-.045));
                // More of it at the shoulders of the bow than along her side.
                float bow=smoothstep(-.35,.9,q.y/reach);
                return float4(curl*(.16+force*(.3+.85*bow)),shade,0,0);
            }
            ENDHLSL
        }
    }
}

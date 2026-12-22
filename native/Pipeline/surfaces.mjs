// Use the installed version of HDRP Lit so GBuffer, shadow, motion and depth
// passes stay in sync with the editor. Keep Unity package sources out of git.
import fs from 'node:fs';
import {spectrum} from './spectrum.mjs';
import {spume,sand} from './spume.mjs';
import {breakerScript} from './breaker.mjs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../Assets/Resources/Baked/',import.meta.url));
const input=process.argv[2]+'/Resources/PackageManager/BuiltInPackages/com.unity.render-pipelines.high-definition/Runtime/Material/Lit/';
fs.mkdirSync(root,{recursive:true});
const replace=(s,before,after)=>{
  if (!s.includes(before)) throw Error('Check HDRP version. Missing '+before);
  return s.replaceAll(before,after);
};
let shader=fs.readFileSync(input+'Lit.shader','utf8');
shader=replace(shader,'Shader "HDRP/Lit"','Shader "Acre/Enamel"');
shader=replace(shader,'Packages/com.unity.render-pipelines.high-definition/Runtime/Material/Lit/LitData.hlsl','Assets/Resources/Baked/Enamel.hlsl');
let data=fs.readFileSync(input+'LitData.hlsl','utf8');
const sample='float alpha = GetSurfaceData(input, layerTexCoord, surfaceData, normalTS, bentNormalTS);';
data=replace(data,sample,sample+`
    #ifdef VARYINGS_NEED_COLOR
        surfaceData.baseColor *= input.color.rgb;
    #endif`);
fs.writeFileSync(root+'Enamel.shader',shader);
fs.writeFileSync(root+'Billows.bytes',spectrum());
fs.writeFileSync(root+'Spume.bytes',spume());
fs.writeFileSync(root+'Shingle.bytes',sand());
fs.copyFileSync(new URL('./breaker.hlsl',import.meta.url),root+'Breaker.hlsl');
fs.writeFileSync(new URL('../Assets/Scripts/Breaker.cs',import.meta.url),breakerScript());
const src=fileURLToPath(new URL('../../public/textures/',import.meta.url));
for(const file of fs.readdirSync(src)) if(file.endsWith('.jpg')&&!file.includes('_arm_')) fs.copyFileSync(src+file,root+file);
// Alpha is a material tag in these opaque meshes. Grey-green foliage and
// banners move in the same gust, with the displacement applied in every pass.
const modify='LitDataMeshModification.hlsl';
const wind=replace(fs.readFileSync(input+modify,'utf8'),'#if defined(_VERTEX_DISPLACEMENT)',`
#ifdef ATTRIBUTES_NEED_COLOR
    if(input.color.a<.24)
    {
        float2 p=GetAbsolutePositionWS(positionRWS).xz;
        float t=timeParameters.x;
        float swell=SAMPLE_TEXTURE2D_LOD(_AcreWaves,sampler_LinearRepeat,AcreSwell(p,t),0).a-.5;
        float lap=SAMPLE_TEXTURE2D_LOD(_AcreWaves,sampler_LinearRepeat,AcreRoll(p,t),0).a-.5;
        float2 offshore=abs(p-float2(112,-112));
        float live=1-smoothstep(147,227,max(offshore.x,offshore.y));
        float sea=input.color.r,d=input.color.b*16-4;
        float freeWater=(.506*swell+.186*lap)*live*lerp(.173,1.0,sea)*lerp(.39,1.0,saturate(AcreDepth(input.color)));
        // Miniature lake in Models has its own UVs and no coastline survey.
        if(input.color.a>.105 && d<11.66)
        {
            AcreBreaker breaker=AcreBreak(p,t,d,sea);
            freeWater+=breaker.rise*(1-smoothstep(6.21,11.66,d));
        }
        positionRWS.y+=freeWater;
    }
    if(input.color.a>.532 && input.color.a<.548)
    {
        float3 p=GetAbsolutePositionWS(positionRWS);
        float t=timeParameters.x;
        float a=saturate((input.positionOS.y-3.85)*.18);
        float b=sin(a*3.14159);
        positionRWS.xz+=b*float2(.113,-.161)*(sin(t*2.67+p.x*.8+p.y*.668)+.434*sin(p.z*3.69+t*4.783));
        positionRWS.y+=.041*sin(.783*p.x+4.93*t)*b;
    }
    if(input.color.a > .24 && input.color.a < .253)
    {
        float3 p = GetAbsolutePositionWS(positionRWS);
        float t = timeParameters.x, amp = saturate((input.positionOS.y-.622)*2.6);
        float s = 13*t+p.x*3+p.z*7;
        positionRWS.xz += amp*amp*float2(.112+.213*sin(s+amp*4.1),.102*cos(1.38*s));
        positionRWS.y += amp*amp*(.211*sin(s*1.11+amp*4.2)+.111*sin(s*1.68));
    }
    if((input.color.a > .26 && input.color.a < .44) || (input.color.a>.51 && input.color.a<.53))
    {
        float3 w = GetAbsolutePositionWS(positionRWS);
        float t=timeParameters.x;
        float front=sin(.19*w.x+.117*w.z-.537*t+1.78*sin(w.z*.091-.14*t));
        float gust=.59*sin(.4*w.x+.131*w.z-t*1.08+sin(w.z*.51))+
                   .41*sin(w.z*1.36+w.y*1.21-t*1.91+.82*sin(w.x*.78));
        float strength = input.color.a < .45 ? min(max(input.positionOS.y,0)*.37,.11) : .066;
        if(input.color.a < .315) {
            float stem = saturate(input.positionOS.y*4.15);
            // Each tuft has its own timing. Keep the movement at blade
            // scale and lower it gently as the lens pulls back to the map.
            float2 base=GetAbsolutePositionWS(TransformObjectToWorld(float3(0,0,0))).xz;
            float seed=frac(dot(base,float2(.7548777,.5698403)));
            float rustle=sin(6.283185*seed+(1.47+seed*1.52)*t+gust+dot(w.xz-base,float2(2.17,1.52)));
            float close=1-smoothstep(23,114,length(GetWorldSpaceViewDir(positionRWS)));
            float burst=.228+(.27+.73*close)*(.093*front+.154*gust+.148*rustle);
            float4 pressed = SAMPLE_TEXTURE2D_LOD(_AcreTracks,sampler_LinearClamp,w.xz*float2(1,-1)/224,0);
            float height=max(0,input.positionOS.y)*length(mul((float3x3)GetObjectToWorldMatrix(),float3(0,1,0)));
            float fold=max(smoothstep(.031,.946,pressed.r),pressed.a);
            if(input.color.a>.294){
                // Leave a clear lane through the corn when somebody walks
                // through. A cut row is laid down by the harvest animation.
                float3 axis=mul((float3x3)GetObjectToWorldMatrix(),float3(0,1,0));
                float up=saturate(axis.y/max(.0001,length(axis)));
                fold*=.61*up;
                burst*=.73*up;
                #ifdef ATTRIBUTES_NEED_TEXCOORD0
                positionRWS-=axis*input.uv0.x*(1-smoothstep(.44,.846,length(axis)/3.5));
                #endif
            }
            float bend=stem*min(height,1.28)*burst*(1-.86*fold);
            positionRWS.xz+=float2(.59,.22)*bend+(pressed.gb-.5)*1.7*height*pressed.r;
            positionRWS.y-=abs(bend)*abs(burst)*.15+height*fold*.837;
        }
        #ifdef ATTRIBUTES_NEED_TEXCOORD0
        else if(input.color.a > .49 && input.color.a < .54){
            float amp = clamp(input.uv0.x,0,.29);
            float phase = timeParameters.x*5.41 - input.uv0.y*9.27 + w.x*.42 + w.z*.31;
            float billow = amp * (.84*sin(phase)+.34*sin(2.03*phase+w.y*1.57)+.36*gust);
            positionRWS.z += billow;
            positionRWS.y += amp * (.28*front+.37*sin(phase*.83+w.y*.51));
            positionRWS.x -= amp*.22*abs(sin(phase));
        }
        #endif
        else if(input.color.a>.406 && input.color.a<.431){
            // The limb and its individual sprays respond at different rates.
            float ripple=sin(.71*w.x+3.67*w.z+w.y*2.46+t*2.29);
            float high=smoothstep(.29,2.28,input.positionOS.y);
            positionRWS.xz+=high*float2(.064,.023)*(.742*gust+.311*front+.216*ripple);
            positionRWS.y+=high*.009*ripple;
        }
        else positionRWS.xz += float2(1,.34)*(gust+front*.49)*strength;
    }
#endif
#if defined(_VERTEX_DISPLACEMENT)`);
fs.writeFileSync(root+'Gust.hlsl',wind);
data=replace(data,'Packages/com.unity.render-pipelines.high-definition/Runtime/Material/Lit/'+modify,'Assets/Resources/Baked/Gust.hlsl');
data=replace(data,'surfaceData.baseColor *= input.color.rgb;',`surfaceData.baseColor *= input.color.rgb;
        float3 tideNormal=float3(0,1,0), tideGlow=0;
        float3 absolute=GetAbsolutePositionWS(posInput.positionWS);
        if(input.color.a < .24)
        {
            AcreWater(absolute, input.color.r, AcreDepth(input.color), input.color.a>.105?input.texCoord0.xy:float2(12,0), V, _TimeParameters.x,
                 surfaceData.baseColor,tideNormal,surfaceData.perceptualSmoothness,tideGlow);
        }
        else if(input.color.a > .26 && input.color.a < .45)
        {
            if(input.color.a < .315){
                surfaceData.baseColor *= .58+.9*saturate(input.texCoord0.y*5);
                surfaceData.perceptualSmoothness = .27;
                if(input.color.a>.294){
                    float age=length(mul((float3x3)GetObjectToWorldMatrix(),float3(0,1,0)))/3.5;
                    float ripe=smoothstep(.43,.988,age+.049*input.texCoord0.y);
                    float3 fresh=float3(.282,.935,.496)*surfaceData.baseColor+float3(.012,.048,.009);
                    surfaceData.baseColor=lerp(fresh,surfaceData.baseColor,ripe);
                    float sun=.24*saturate(-dot(V,_AcreSun.xyz))+.114;
                    tideGlow=sun*surfaceData.baseColor*_AcreSky.w*(_AcreSky.x+.117);
                }
            }else if(input.color.a>.37 && input.texCoord0.x>=0){
                // One UV frame per leaf, including the folded underside.
                float2 blade=input.texCoord0.xy;
                float side=abs(blade.x-.5)*2;
                float detail=saturate(1-5*max(fwidth(blade.x),fwidth(blade.y)));
                float midrib=1-smoothstep(.018,.086,side);
                float ridge=abs(frac(6.1*blade.y-side*1.123)-.5);
                float vein=(1-smoothstep(.012,.136,ridge))*(1-side);
                float freckle=AcreNoise(absolute.xz*37.1+absolute.y*5.14);
                surfaceData.baseColor*=.681+blade.y*.443+.119*side+detail*(.126*(freckle-.5)+.213*vein+.312*midrib);
                surfaceData.perceptualSmoothness=.336+.058*detail*freckle;
            }else surfaceData.baseColor *= 1.08;
            if(input.color.a>.406){
                float up=abs(input.tangentToWorld[2].y);
                float frost=AcreLand(absolute).b;
                float cover=smoothstep(.269,.72,frost)*smoothstep(.27,.823,up);
                if(cover>0){
                    float dust=AcreNoise(absolute.xz*1.16+absolute.y*.293);
                    cover*=smoothstep(.263,.827,up*.417+dust*.674);
                    surfaceData.baseColor=lerp(surfaceData.baseColor,float3(.621,.719,.846),cover);
                }
                // Backlighting through the crown softens the silhouette.
                float back=saturate(-dot(V,_AcreSun.xyz));
                float soft=(.031+.34*back*back)*(.38+.62*up);
                tideGlow=soft*surfaceData.baseColor*_AcreSky.w*(_AcreSky.x+.131)*(1-cover);
            }
        }
        else if(input.color.a > .46 && input.color.a < .49)
        {
            // Pull the quoin and rubble palette together, preserving the fine
            // mortar and the coolness of damp courses by the ground.
            float3 p = GetAbsolutePositionWS(posInput.positionWS);
            float light = dot(surfaceData.baseColor,float3(.252,.632,.116));
            float face = .92+.065*sin(p.y*.81+.48*p.x)+.04*cos(p.z*1.54-p.y*1.28);
            float3 stone = lerp(surfaceData.baseColor,light*float3(1.04,1,.953),.27);
            surfaceData.baseColor=lerp(stone,float3(.352,.312,.26),.182)*face;
            surfaceData.perceptualSmoothness = .213;
        }
        else if(input.color.a > .55 && input.color.a < .575)
        {
            float3 p = GetAbsolutePositionWS(posInput.positionWS);
            float speckle = sin(68.3*p.x+18.7*p.y)*cos(54.1*p.y-32.3*p.z);
            surfaceData.baseColor *= .955+.044*speckle;
            surfaceData.perceptualSmoothness += .036*speckle;
        }
        else if(input.color.a > .70 && input.color.a < .729)
        {
            float4 climate=AcreLand(absolute);
            AcreGround(absolute,climate,saturate(input.tangentToWorld[2].y),_TimeParameters.x,surfaceData.baseColor,
                normalTS.xy,surfaceData.perceptualSmoothness);
        }
        else if(input.color.a > .73 && input.color.a < .78)
        {
            // Grazing sheen on the scales and a warm, translucent edge
            // on the thin webbing. Use sculpt UVs so the hide moves with it.
            float3 n = normalize(input.tangentToWorld[2]);
            float2 uv = input.texCoord0.xy*float2(23,39);
            float grain = (AcreNoise(uv)-.5)*saturate(1-1.5*max(fwidth(uv.x),fwidth(uv.y)));
            float rim = 1-saturate(abs(dot(n,V)));
            float sheen = rim*rim*rim;
            if(input.color.a<.75){
                surfaceData.baseColor*=1+.183*grain;
                surfaceData.perceptualSmoothness=.392+.161*grain+.17*sheen;
                tideGlow=(.108*surfaceData.baseColor+float3(.008,.026,.04))*sheen*_AcreSky.w;
            }else{
                float3 dye=surfaceData.baseColor;
                float thin=saturate(dye.r*1.5-.18);
                float scatter=.037+.286*saturate(-dot(n,_AcreSun.xyz));
                tideGlow=thin*(scatter+sheen*.141)*dye*float3(1,.68,.49)*_AcreSky.w*(_AcreSky.x+.108);
                surfaceData.baseColor*=1+.277*grain;
                surfaceData.perceptualSmoothness=.286+.163*grain;
            }
        }
        else if(input.color.a > .79 && input.color.a < .83){
            float4 terrain=AcreLand(absolute);
            float up=saturate(input.tangentToWorld[2].y);
            float moss=AcreNoise(absolute.xz*.55+absolute.y*.41);
            float grain=AcreNoise(absolute.zy*4.33+absolute.x*1.74);
            float cap=smoothstep(.134,.753,terrain.b+.173*moss+.117*grain-.131)*smoothstep(.396,.893,up);
            float lichen=smoothstep(.5,.752,moss+.064*grain)*saturate(up*.923-.24)*saturate(1-terrain.g);
            float3 shade=lerp(surfaceData.baseColor,float3(.081,.124,.041),lichen);
            surfaceData.baseColor=lerp(shade,float3(.668,.748,.819)*(.842+.101*moss+.115*grain),cap);
            float soaked=0;
            if(absolute.y<2.92){
                float4 coast=AcreCoastAt(absolute.xz);
                float wet=1-smoothstep(.177,1.176,absolute.y+.34*(grain-.5)+.217*(moss-.5));
                AcreBreaker wave=AcreBreak(absolute.xz,_TimeParameters.x,16*coast.r-4,coast.a);
                soaked=wet*(.684+.316*wave.wash)*(1-smoothstep(2.73,3.95,4-16*coast.r));
                float contact=SAMPLE_TEXTURE2D_LOD(_AcreReef,sampler_LinearClamp,absolute.xz*float2(1,-1)/224,0).r;
                // A streak of water climbs the stone with the thrown sheet.
                // Draining channels catch light briefly, then leave wet rock.
                float drain=0;
                if(contact>.021 && wave.energy>.293){
                    float groove=AcreNoise(absolute.xz*5.221+.116*absolute.y+.083*grain);
                    float a=wave.age+.262*(groove-.5);
                    float height=(1.27+.764*moss+.69*groove)*smoothstep(.293,.962,wave.energy);
                    float climb=smoothstep(.039,.528,a);
                    float fall=smoothstep(.437,1.674,a);
                    float wall=smoothstep(.04,.617,contact)*(1-.744*up);
                    float rim=height*climb*(1-fall);
                    float sheen=climb*(1-smoothstep(1.157,3.3,a));
                    soaked=max(soaked,wall*sheen*(1-smoothstep(height-.26,height+.231,absolute.y)));
                    float stream=1-smoothstep(rim-.08,rim+.171,absolute.y);
                    float slide=AcreNoise(absolute.xz*4.757+(.573*absolute.y-.337*rim+.489*fall));
                    float streak=smoothstep(.29,.912,.53*slide+.539*groove+.171*grain);
                    drain=wall*stream*streak*climb*(1-fall)*smoothstep(.293,.928,wave.energy);
                }
                surfaceData.baseColor*=lerp(float3(1,1,1),float3(.416,.521,.556),soaked);
                surfaceData.baseColor=lerp(surfaceData.baseColor,float3(.55,.714,.709),.675*drain);
            }
            surfaceData.perceptualSmoothness=.263+.518*soaked;
        }
        else if(input.color.a > .84 && input.color.a < .91)
        {
            float2 pos = GetAbsolutePositionWS(posInput.positionWS).xz;
            float wear = .5+.25*sin(pos.x*1.63+sin(pos.y))+.25*cos(pos.y*.84+sin(pos.x*1.36));
            float noise=AcreNoise(pos*.671);
            float u=abs(frac(input.texCoord0.x)-.5);
            float track=1-smoothstep(.026,.083,abs(u-.197-.048*(noise-.5)));
            float border=smoothstep(.338,.517,u);
            float patina=border*smoothstep(.357,.791,noise+wear*.133);
            surfaceData.baseColor*=.69+.2*wear+.211*noise;
            surfaceData.baseColor=lerp(surfaceData.baseColor,float3(.074,.127,.049),.633*patina);
            surfaceData.baseColor*=1-.132*track;
            surfaceData.perceptualSmoothness=.232+.15*wear+.151*track;
        }
        else if(input.color.a > .92 && input.color.a < .95){
            // Woven fibres follow the original tailor's UVs. Fade at the
            // Nyquist limit so an army on the move does not sparkle.
            float2 p = input.texCoord0.xy*36;
            float2 f = saturate(1.0-fwidth(p)*1.82);
            float2 thread = cos(6.283185*p)*f;
            float slub=.82+.26*AcreNoise(p*.617);
            float weave=.074*(thread.x+thread.y)+.041*thread.x*thread.y;
            surfaceData.baseColor *= 1+weave+(slub-.973)*max(f.x,f.y);
            surfaceData.perceptualSmoothness=saturate(.23+weave*.48);
        }
        else if(input.color.a>.97 && input.color.a<.99){
            float2 p=input.texCoord0.xy*79;
            float grain=(AcreNoise(p)-.5)*saturate(1-max(fwidth(p.x),fwidth(p.y)));
            surfaceData.baseColor*=1+.249*grain;
            surfaceData.perceptualSmoothness=.33+.193*grain;
        }`);
data=`
#ifndef ACRE_LIGHTING_INCLUDED
#define ACRE_LIGHTING_INCLUDED
float4 _AcreSky;  // daylight, honey light, lantern strength, scene luminance
float4 _AcreSun;  // direction to key light, climate
float4 _AcreKey;
${fs.readFileSync(new URL('./wake.hlsl',import.meta.url),'utf8')}
${fs.readFileSync(new URL('./breaker.hlsl',import.meta.url),'utf8')}
${fs.readFileSync(new URL('./tide.hlsl',import.meta.url),'utf8')}
${fs.readFileSync(new URL('./country.hlsl',import.meta.url),'utf8')}
#endif
`+data;
const bent='// Use bent normal to sample GI if available';
data=replace(data,bent,`
    #ifdef VARYINGS_NEED_COLOR
        if(input.color.a<.24)surfaceData.normalWS=tideNormal;
        else if(input.color.a>.26 && input.color.a<.45){
            float3 up=float3(0,1,0);
            surfaceData.normalWS=normalize(lerp(surfaceData.normalWS,up,input.color.a<.32?.63:.38));
        }
    #endif
    `+bent);
const builtin='GetBuiltinData(input, V, posInput, surfaceData, alpha, bentNormalWS, depthOffset, layerTexCoord.base, builtinData);';
data=replace(data,builtin,builtin+`
    #ifdef VARYINGS_NEED_COLOR
        float tag=input.color.a;
        if(tag<.24||(tag>.73 && tag<.78))builtinData.emissiveColor=tideGlow;
        else if(tag>.24 && tag<.253) {
            builtinData.emissiveColor = input.color.rgb * _AcreSky.w * 8.7;
        }
        else if(tag>.595 && tag<.658) {
            float3 p = GetAbsolutePositionWS(posInput.positionWS);
            float phase = _TimeParameters.x*4.39+dot(floor(p),float3(10.125,2.46,5.903));
            float heat = .88+.083*sin(phase)+.044*sin(phase*2.19);
            float value = tag>.623 ? 2.49+_AcreSky.z*6.07 : .156+2.02*_AcreSky.z;
            builtinData.emissiveColor = float3(1,.36,.078)*(_AcreSky.w*value*heat);
        }
        else if(tag>.95 && tag<.97){
            // Warm bounced light reaches the nose and the cheeks in shadow
            // beneath the brim. It follows the exposure at dusk and at night.
            float edge=1-saturate(dot(surfaceData.normalWS,V));
            float warmth=.059+.087*edge*edge;
            builtinData.emissiveColor+=surfaceData.baseColor*float3(1.2,.85,.69)*_AcreSky.w*warmth;
        }
        else if(tag>.92 && tag<.95){
            float nap=pow(1-saturate(dot(surfaceData.normalWS,V)),4);
            builtinData.emissiveColor+=surfaceData.baseColor*_AcreSky.w*(.018+nap*.16);
        }
        else if(tag>.26 && tag<.45) {
            // Soft transmission through thin grass and leaves in backlight.
            float facing=pow(saturate(dot(-V,_AcreSun.xyz)),3.0);
            float scatter=.127+.47*facing;
            if(tag<.319)scatter*=saturate(input.texCoord0.y*6.8);
            builtinData.emissiveColor += tideGlow+surfaceData.baseColor*float3(1.07,1,.717)*_AcreSky.w*scatter*_AcreKey.rgb;
        }
    #endif`);
fs.writeFileSync(root+'Enamel.hlsl',data);

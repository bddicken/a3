using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;

namespace Acre
{
    sealed class Atmosphere
    {
        readonly Light sun;
        readonly DepthOfField focus;
        readonly Exposure exposure;
        readonly GradientSky sky;
        readonly Fog mist;
        readonly Camera camera;
        readonly HDAdditionalCameraData hd;
        readonly HDShadowSettings shadows;
        readonly ScreenSpaceReflection reflections;
        readonly HDAdditionalLightData source;
        readonly ColorAdjustments grade;
        readonly SplitToning toning;
        readonly Bloom bloom;
        readonly Vignette vignette;
        float haze=1,season,shadowDistance,elevation;
        static readonly int SkyState=Shader.PropertyToID("_AcreSky");
        static readonly int LightDirection=Shader.PropertyToID("_AcreSun");
        static readonly int AcreKey=Shader.PropertyToID("_AcreKey");
        public static float Night {get;private set;}
        public static float Warm {get;private set;}
        public static float Radiance {get;private set;}
        public static bool Lanterns {get;private set;}=true;
        static Material smoke;
        public Atmosphere(Camera camera) {
            this.camera=camera;
            camera.nearClipPlane=.15f;camera.farClipPlane=900;camera.fieldOfView=30;
            camera.allowHDR=true;
            hd=camera.gameObject.AddComponent<HDAdditionalCameraData>();
            hd.clearColorMode=HDAdditionalCameraData.ClearColorMode.Sky;
            hd.antialiasing=HDAdditionalCameraData.AntialiasingMode.TemporalAntialiasing;
            // Reject stale silhouettes as the camera pans across foliage.
            hd.TAAQuality=HDAdditionalCameraData.TAAQualityLevel.High;
            hd.taaMotionVectorRejection=.74f;
            hd.taaAntiFlicker=.25f;
            hd.taaBaseBlendFactor=.76f;
            hd.taaHistorySharpening=.46f;
            hd.taaSharpenStrength=.7f;
            hd.taaAntiHistoryRinging=true;
            hd.volumeLayerMask=1;
            hd.customRenderingSettings=true;
            hd.renderingPathCustomFrameSettingsOverrideMask.mask[(uint)FrameSettingsField.SSR]=true;
            hd.renderingPathCustomFrameSettings.SetEnabled(FrameSettingsField.SSR,true);
            var t=new GameObject("Sun and moon").transform;
            sun=t.gameObject.AddComponent<Light>();
            sun.type=LightType.Directional;sun.shadows=LightShadows.Soft;
            source=t.gameObject.AddComponent<HDAdditionalLightData>();
            source.EnableShadows(true);source.SetShadowResolution(2048);
            source.angularDiameter=.82f;source.volumetricDimmer=.8f;
            source.shadowDimmer=1;
            // Project the same soft cloud cover onto roofs, people and ground.
            source.SetCookie(CloudCover(),new Vector2(381,381));
            RenderSettings.sun=sun;
            var volume=t.gameObject.AddComponent<Volume>();
            volume.isGlobal=true;volume.priority=25;
            var profile=volume.profile;
            var env=profile.Add<VisualEnvironment>();
            env.skyType.Override((int)SkyType.Gradient);
            env.skyAmbientMode.Override(SkyAmbientMode.Dynamic);
            sky=profile.Add<GradientSky>();
            sky.skyIntensityMode.Override(SkyIntensityMode.Exposure);
            sky.gradientDiffusion.Override(1.32f);
            sky.bottom.Override(new Color(.5f,.58f,.67f));
            exposure=profile.Add<Exposure>();
            exposure.mode.Override(ExposureMode.Fixed);
            var tone=profile.Add<Tonemapping>();
            tone.mode.Override(TonemappingMode.ACES);
            focus=profile.Add<DepthOfField>(true);
            focus.quality.Override(ScalableSettingLevelParameter.LevelCount);
            bloom=profile.Add<Bloom>();
            bloom.threshold.Override(.92f);bloom.scatter.Override(.711f);
            grade=profile.Add<ColorAdjustments>();
            toning=profile.Add<SplitToning>();
            toning.balance.Override(-11);
            reflections=profile.Add<ScreenSpaceReflection>(true);
            reflections.enabled.Override(true);reflections.enabledTransparent.Override(false);
            reflections.minSmoothness=.795f;reflections.smoothnessFadeStart=.933f;
            reflections.depthBufferThickness.Override(.05f);
            reflections.screenFadeDistance.Override(.119f);
            var ao=profile.Add<ScreenSpaceAmbientOcclusion>();
            ao.intensity.Override(2.1f);ao.radius.Override(1.98f);ao.directLightingStrength.Override(.57f);
            var contacts=profile.Add<ContactShadows>();
            contacts.enable.Override(true);contacts.length.Override(.39f);contacts.maxDistance.Override(146);contacts.opacity.Override(.73f);
            vignette=profile.Add<Vignette>();vignette.smoothness.Override(.473f);
            mist=profile.Add<Fog>();
            mist.enabled.Override(true);mist.enableVolumetricFog.Override(true);
            mist.baseHeight.Override(2.4f);mist.maximumHeight.Override(82);
            mist.meanFreePath.Override(284);
            mist.anisotropy.Override(.63f);mist.depthExtent.Override(166);
            shadows=profile.Add<HDShadowSettings>();
            shadows.maxShadowDistance.Override(240);
            shadows.cascadeShadowSplitCount.Override(4);
            shadows.cascadeShadowSplit0.Override(.12f);
            shadows.cascadeShadowSplit1.Override(.294f);
            shadows.cascadeShadowSplit2.Override(.583f);
            SetTime(.43f);
        }
        static Texture2D CloudCover(){
            const int n=256;
            var cookie=new Texture2D(n,n,TextureFormat.RGBA32,true,true){
                name="Broken clouds",wrapMode=TextureWrapMode.Repeat,filterMode=FilterMode.Trilinear
            };
            var pixels=new Color32[n*n];
            for(int j=0;j<n;j++)for(int i=0;i<n;i++){
                float u=i/(float)n,v=j/(float)n;
                // Crossfade four shifted noise fields for a continuous repeat.
                float Noise(float x,float y)=>.62f*Mathf.PerlinNoise(17+x*4,20+y*5)
                    +.26f*Mathf.PerlinNoise(7+x*9,4+y*11)+.12f*Mathf.PerlinNoise(x*23+42,y*29+34);
                float s=Mathf.SmoothStep(0,1,u),t=Mathf.SmoothStep(0,1,v);
                float a=Mathf.Lerp(Mathf.Lerp(Noise(u,v),Noise(u-1,v),s),Mathf.Lerp(Noise(u,v-1),Noise(u-1,v-1),s),t);
                float light=Mathf.Lerp(1,.853f,Mathf.SmoothStep(0,1,Mathf.InverseLerp(.394f,.728f,a)));
                pixels[j*n+i]=new Color(light,light,light,1);
            }
            cookie.SetPixels32(pixels);cookie.Apply(true,true);return cookie;
        }
        static float Ramp(float a,float b,float x)=>Mathf.SmoothStep(0,1,Mathf.InverseLerp(a,b,x));
        public void Climate(Map map,float day){
            int snow=0,arid=0;
            foreach(int tile in map.climate){snow+=tile>>16;arid+=tile>>8&255;}
            float area=map.climate.Length*255;
            season=snow>area*.31f?-1:Mathf.Clamp((arid-snow)*2.25f/area,-1,1);
            SetTime(day);
        }
        public void SetTime(float day){
            // Interpolate in stops. Linear interpolation of the sun in lux
            // against a logarithmic exposure used to blow out the towns at dusk.
            float orbit=day*2*Mathf.PI,alt=Mathf.Sin(orbit);
            float d=Ramp(-.205f,.415f,alt),high=Ramp(.1f,.96f,alt);
            float gold=Ramp(-.22f,.205f,alt)*(1-Ramp(.25f,.873f,alt));
            float dusk=Ramp(-.33f,.012f,alt)*(1-Ramp(.067f,.415f,alt));
            float moon=1-Ramp(-.72f,-.1f,alt);
            Night=1-Ramp(-.105f,.374f,alt);
            Warm=gold;
            elevation=11f+42*high+21f*moon;
            var rose=new Color(1,.535f,.246f);
            var noon=Color.Lerp(new Color(1,.93f,.799f),new Color(.967f,.974f,1),Mathf.Max(0,-season));
            var blue=new Color(.49f,.68f,1);
            var sunlight=Color.Lerp(blue,Color.Lerp(rose,noon,high),d);
            float ev=6.38f+6.17f*d+.46f*high;
            Radiance=Mathf.Pow(2,ev);
            sun.transform.rotation=Quaternion.Euler(elevation,87-39*Mathf.Sin(orbit-1.83f),0);
            sun.color=sunlight;
            sun.intensity=Radiance*Mathf.Lerp(2.58f,6.89f-.45f*gold,d);
            source.volumetricDimmer=.729f+.338f*gold;
            exposure.fixedExposure.Override(ev);
            sky.top.Override(Color.Lerp(new Color(.056f,.131f,.333f),new Color(.194f,.516f,.898f),d));
            var cloud=Color.Lerp(new Color(.337f,.458f,.732f),new Color(.837f,.916f,1),d);
            sky.middle.Override(Color.Lerp(cloud,new Color(1,.537f,.385f),dusk*.78f));
            sky.bottom.Override(Color.Lerp(new Color(.168f,.174f,.348f),new Color(.676f,.597f,.562f),d));
            sky.exposure.Override(ev+Mathf.Lerp(.361f,-.431f,d)-gold*.207f);
            grade.contrast.Override(Mathf.Lerp(5,10,d));
            grade.saturation.Override(Mathf.Lerp(1,4,d)-4*gold);
            toning.shadows.Override(Color.Lerp(new Color(.447f,.481f,.544f),new Color(.449f,.51f,.547f),d));
            toning.highlights.Override(Color.Lerp(new Color(.579f,.524f,.47f),new Color(.538f,.516f,.484f),d));
            bloom.intensity.Override(.212f+Night*.147f+.109f*gold);
            vignette.intensity.Override(.226f+.071f*Night+.031f*dusk);
            haze=1+gold*.177f+dusk*.316f+Night*.12f+.255f*Mathf.Abs(season);
            mist.albedo.Override(Color.Lerp(new Color(.426f,.512f,.796f),Color.Lerp(new Color(.852f,.913f,1),new Color(1,.745f,.414f),gold),d));
            mist.tint.Override(Color.Lerp(new Color(.534f,.687f,.933f),Color.Lerp(new Color(.832f,.926f,.982f),new Color(1,.772f,.642f),gold),d));
            var vector=-sun.transform.forward;
            Shader.SetGlobalVector(SkyState,new Vector4(d,gold,Night,Radiance));
            Shader.SetGlobalVector(LightDirection,new Vector4(vector.x,vector.y,vector.z,season));
            Shader.SetGlobalVector(AcreKey,sun.color.linear);
        }
        bool cinematic=true;
        public void Focus(float distance){
            // Broad, faint shadows drift less than a tile in twenty seconds.
            // Wrap in cookie space to keep long sessions free of jumps.
            float drift=Time.time*.136f;
            sun.transform.position=sun.transform.rotation*new Vector3(drift%381,(drift*.43f)%381,0);
            // Round cascade changes to reduce shimmer when the camera eases.
            float reach=Mathf.Clamp(Mathf.Ceil((distance*1.68f+15)/12)*12,96,600);
            if(reach!=shadowDistance){shadowDistance=reach;shadows.maxShadowDistance.Override(reach);}
            mist.meanFreePath.Override((227+distance*1.87f)/haze);
            float overhead=Ramp(68,184,distance);
            grade.postExposure.Override((.094f+.37f*Night)*overhead);
            grade.contrast.Override(10-5*Night-overhead*Night*2);
            // Keep the whole playing field legible. Only very close portraits
            // soften the background, easing the lens out as the camera rises.
            float portrait=cinematic?1-Ramp(18,44,distance):0;
            focus.focusMode.Override(portrait>0?DepthOfFieldMode.Manual:DepthOfFieldMode.Off);
            if(portrait<=0)return;
            focus.nearMaxBlur=3.5f*portrait;
            focus.farMaxBlur=3*portrait;
            focus.nearFocusStart.Override(distance*.12f);
            focus.nearFocusEnd.Override(distance*.55f);
            focus.farFocusStart.Override(distance*1.65f);
            focus.farFocusEnd.Override(distance*3.7f);
        }
        public void Options(int lighting,int smoothing,int resolution){
            Quality(lighting==4);Lanterns=lighting>=2;
            sun.shadows=lighting==1?LightShadows.None:LightShadows.Soft;
            sun.GetComponent<HDAdditionalLightData>().SetShadowResolution(lighting==4?2048:lighting==3?1024:512);
            var profile=sun.GetComponent<Volume>().profile;
            if(profile.TryGet<ScreenSpaceAmbientOcclusion>(out var ao))ao.active=lighting>=3;
            if(profile.TryGet<ContactShadows>(out var contact))contact.active=lighting>=3;
            if(profile.TryGet<Bloom>(out var bloom))bloom.active=lighting>=2;
            if(smoothing==1)hd.antialiasing=HDAdditionalCameraData.AntialiasingMode.None;
            else hd.antialiasing=smoothing==3?HDAdditionalCameraData.AntialiasingMode.TemporalAntialiasing:HDAdditionalCameraData.AntialiasingMode.FastApproximateAntialiasing;
            hd.allowDynamicResolution=resolution<5;
            DynamicResolutionHandler.SetDynamicResScaler(()=>37.5f+12.5f*resolution,DynamicResScalePolicyType.ReturnsPercentage);
        }
        public void Quality(bool high) {
            cinematic=high;
            mist.enableVolumetricFog.Override(high);reflections.enabled.Override(high);

            hd.antialiasing=high?HDAdditionalCameraData.AntialiasingMode.TemporalAntialiasing:HDAdditionalCameraData.AntialiasingMode.FastApproximateAntialiasing;
        }
        public static void Chimney(Transform parent,Vector3 position){
            var t=Workshop.Node("Hearth",parent,position);
            if(!smoke){
                var shader=Resources.Load<Shader>("Vapour");
                if(!shader)return;
                smoke=new Material(shader);
            }
            var p=t.gameObject.AddComponent<ParticleSystem>();
            p.Stop(true,ParticleSystemStopBehavior.StopEmittingAndClear);
            var main=p.main;
            main.startSize=.22f;main.startSpeed=0;main.startLifetime=3.25f;main.maxParticles=28;
            main.scalingMode=ParticleSystemScalingMode.Hierarchy;
            var shape=p.shape;shape.enabled=false;
            var emission=p.emission;emission.rateOverTime=5;
            var vel=p.velocityOverLifetime;vel.enabled=true;vel.x=.19f;vel.y=.34f;vel.z=.045f;
            var size=p.sizeOverLifetime;size.enabled=true;size.size=new ParticleSystem.MinMaxCurve(1.1f,AnimationCurve.Linear(0,.17f,1,1));
            var fade=p.colorOverLifetime;fade.enabled=true;
            var grad=new Gradient();
            grad.SetKeys(new[]{new GradientColorKey(Color.white,0),new GradientColorKey(Color.white,1)},new[]{new GradientAlphaKey(.36f,0),new GradientAlphaKey(0,1)});
            fade.color=grad;
            p.GetComponent<ParticleSystemRenderer>().sharedMaterial=smoke;p.Play();
        }
    }
}

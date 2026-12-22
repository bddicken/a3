using UnityEngine;
using UnityEngine.Rendering.HighDefinition;

namespace Acre
{
    sealed partial class Actors
    {
        Mesh flameBox;
        Texture3D turbulence;
        Material flameMaterial;
        readonly MaterialPropertyBlock fireState=new MaterialPropertyBlock();
        static readonly int breathKey=Shader.PropertyToID("_Breath");
        void DisposeFire(){
            Object.Destroy(flameBox);Object.Destroy(flameMaterial);Object.Destroy(turbulence);
        }
        void PrepareFire(Drake d){
            if(!flameBox){
                var vertices=new Vector3[8];
                for(int i=0;i<8;i++)vertices[i]=new Vector3((i&1)==0?-1:1,(i&2)==0?-1:1,(i&4)==0?-.035f:1.18f);
                flameBox=new Mesh{name="Volume of the flame",vertices=vertices,
                    triangles=new[]{0,2,3,3,1,0, 4,5,7,7,6,4, 0,4,6,6,2,0, 1,3,7,7,5,1, 0,1,5,5,4,0, 2,6,7,7,3,2}};
                // Trilinear sampling of a small, repeating noise volume keeps
                // the flow continuous through the centre, at any camera angle.
                var values=new byte[64*64*64];
                new System.Random(271).NextBytes(values);
                turbulence=new Texture3D(64,64,64,TextureFormat.R8,false){
                    name="Turbulence",wrapMode=TextureWrapMode.Repeat,filterMode=FilterMode.Bilinear};
                turbulence.SetPixelData(values,0);turbulence.Apply(false,true);
                flameMaterial=new Material(Resources.Load<Shader>("Firebreath"));
                flameMaterial.SetTexture("_Turbulence",turbulence);
            }
            d.fire=Workshop.Node("Breath",d.t,Vector3.zero);
            d.throat=Glow(d.fire,"Throat",7.852f);
            d.scorch=Glow(d.fire,"Scorch",12.75f);
            d.volume=Workshop.Show(Workshop.Node("Jet",d.fire,Vector3.zero),
                new Workshop.Part{mesh=flameBox,materials=new[]{flameMaterial}});
            d.volume.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
            d.volume.motionVectorGenerationMode=MotionVectorGenerationMode.ForceNoMotion;
        }
        Light Glow(Transform owner,string name,float radius){
            var lamp=Workshop.Node(name,owner,Vector3.zero).gameObject.AddComponent<Light>();
            lamp.type=LightType.Point;lamp.shadows=LightShadows.None;
            lamp.range=radius;lamp.intensity=0;lamp.color=new Color(1,.34f,.051f);
            var hd=lamp.gameObject.AddComponent<HDAdditionalLightData>();
            hd.shapeRadius=.6f;hd.volumetricDimmer=.618f;
            return lamp;
        }
        void Breathe(Drake d,float step){
            var f=d.state.fire;
            if(f==null||f.age<=0||d.state.anim!="fight"){
                if(d.fire)d.fire.gameObject.SetActive(false);
                d.lastFire=-1;
                return;
            }
            if(!d.fire)PrepareFire(d);
            var end=new Vector3(f.x,f.y,-f.z);
            if(!d.fire.gameObject.activeSelf)d.fire.gameObject.SetActive(true);
            float fire=Ease((f.age-.14f)/.309f)*(1-Ease((f.age-1.357f)/.483f));
            float reach=Ease((f.age-.468f)/.482f);
            float flicker=.943f+.138f*Mathf.Sin(sceneryTime*22.8f)+.127f*Mathf.Cos(sceneryTime*47.11f);
            Vector3 ray=end-d.muzzle;
            float len=ray.magnitude;
            d.fire.localScale=Vector3.one/d.t.localScale.x;
            d.throat.transform.position=root.TransformPoint(d.muzzle);
            d.scorch.transform.position=root.TransformPoint(end+Vector3.up*.318f);
            d.throat.intensity=Atmosphere.Lanterns?fire*9816*flicker:0;
            d.scorch.intensity=Atmosphere.Lanterns?fire*reach*27612*flicker:0;
            d.volume.enabled=fire>.003f&&len>.01f;
            if(d.volume.enabled){
                var t=d.volume.transform;
                t.SetPositionAndRotation(d.throat.transform.position,Quaternion.LookRotation(ray,Mathf.Abs(ray.y)>.99f*len?Vector3.right:Vector3.up));
                t.localScale=new Vector3(1.52f,1.52f,len);
                fireState.SetVector(breathKey,new Vector4(f.age,fire,reach,len));
                d.volume.SetPropertyBlock(fireState);
            }
            if(step<=0||SkipEffects)return;
            if(f.hit&&d.lastFire<.95f){
                Sound?.Invoke("blast",end,1.17f);
                impacts.Spark(end,34,2.173f);
                impacts.Earth(end,.938f,12,true);
            }
            if(sceneryTime>=d.nextFire&&fire>0){
                impacts.Jet(d.muzzle,end,f.age,fire,reach);
                if(f.hit)impacts.Fire(end,1.62f*fire,true);
                d.nextFire=sceneryTime+.023f;
            }
            d.lastFire=f.age;
        }
    }
}

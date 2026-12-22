using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Acre
{
    public sealed partial class Village
    {
        // The hall, a meadow and a seamless grey sweep all meet the same
        // floor under the model. The village clock never moves in the gallery.
        Transform compass,green,studio;
        Mesh lawn,sweep;
        Light window,firelight,rim;
        readonly List<(Workshop.Part part,Matrix4x4[] poses)> borderPlants=new();
        float borderHeight=1;
        void Tuft(Transform mount,string plant,Vector3 pos,int index,float scale){
            var t=kit.Decor(plant,mount,pos,scale);
            t.localRotation=Quaternion.Euler(0,index*137.508f,0);
        }
        void PlantStudy(Transform mount,float[] sites,bool wet){
            for(int i=0;i<sites.Length;i+=3){
                string plant=wet?"rush"+(i/3%3):i%13==1?"clover":i%11==0?"poppies":i%4==0?"oats":"pasture";
                Tuft(mount,plant,new Vector3(sites[i],sites[i+1],sites[i+2]),i,.78f+(i%7)*.081f);
            }
        }
        void FieldStudy(Transform mount,string kind){
            if(kind=="young"||kind=="ripe"){
                kit.Decor("plot_soil",mount,Vector3.zero);
                kit.Decor("furrows",mount,Vector3.zero);
                for(int i=0;i<7;i++){
                    string row=Landscape.Drill(i%3,kind=="young",false);
                    var t=kit.Decor(row,mount,new Vector3((i-3)/7f,.048f,0));
                    if(kind=="young")t.localScale=new Vector3(1,.19f,1);
                }
                return;
            }
            kit.Decor("ground_meadow",mount,Vector3.down*.094f,.277f);
            for(int i=0;i<26;i++){
                float a=i*2.39996f,d=Mathf.Sqrt(i)*.111f;
                string k=kind=="flowers"&&i%3!=0?(i%2==0?"clover":"poppies"):i%5==0?"oats":"pasture";
                Tuft(mount,k,new Vector3(d*Mathf.Sin(a),-.009f,d*Mathf.Cos(a)),i,.71f+(i%5)*.086f);
            }
        }
        void LightExhibit(){
            sky.SetTime(desk.sundial);
            float light=Atmosphere.Radiance,night=Atmosphere.Night;
            bool field=desk.backdrop==1,neutral=desk.backdrop==2;
            window.intensity=light*(field?9:neutral?44:34);
            firelight.intensity=light*(field?5+night*43:neutral?25:49+night*32);
            rim.intensity=light*(field?18:neutral?37:54);
            window.color=neutral?Color.white:Color.Lerp(new Color(.75f,.904f,1),new Color(.447f,.633f,1),night);
            firelight.color=neutral?Color.white:new Color(1,.528f,.163f);
            rim.color=neutral?Color.white:new Color(.354f,.657f,1);
        }
        void SetBackdrop(int index){
            desk.backdrop=Mathf.Clamp(index,0,2);
            stand.localPosition=carousel.localPosition;
            stand.gameObject.SetActive(index==0);
            compass.gameObject.SetActive(index==0);
            if(index==1&&!green){
                green=MakeFloor(true,out lawn);
                PlantBackdrop();
            }
            if(index==2&&!studio)studio=MakeFloor(false,out sweep);
            if(studio){studio.localPosition=carousel.localPosition;studio.gameObject.SetActive(index==2);}
            if(green){
                float dy=carousel.localPosition.y-green.localPosition.y;
                float height=Mathf.Clamp(modelMount.localScale.y*.96f,.48f,1);
                green.localPosition=carousel.localPosition;
                green.gameObject.SetActive(index==1);
                foreach(var group in borderPlants)
                    for(int i=0;i<group.poses.Length;i++){
                        group.poses[i].m13+=dy;
                        group.poses[i].m11*=height/borderHeight;
                    }
                borderHeight=height;
            }
        }
        static float Hill(float x,float z){
            float outside=Mathf.SmoothStep(0,1,(Mathf.Sqrt(x*x+z*z)-4.8f)*.066f);
            return outside*(.26f+Mathf.PerlinNoise(7+x*.074f,z*.082f)*1.96f+
                4.72f*Mathf.Exp(-.0062f*((x+10)*(x+10)+(z-32)*(z-32))));
        }
        Transform MakeFloor(bool field,out Mesh mesh){
            int nx=field?112:1,nz=field?124:50;
            var position=new Vector3[(nx+1)*(nz+1)];
            var uv=new Vector2[position.Length];
            var colours=new Color32[position.Length];
            var indices=new int[nx*nz*6];
            for(int j=0,k=0;j<=nz;j++)for(int i=0;i<=nx;i++){
                int p=j*(nx+1)+i;
                float x=84f*i/nx-42;
                if(field){
                    float z=j*.75f-24;
                    position[p]=new Vector3(x,Hill(x,z),z);
                    float spot=Mathf.PerlinNoise(x*.146f+16,z*.146f+11);
                    colours[p]=Color.Lerp(new Color(.207f,.36f,.166f),new Color(.847f,.83f,.39f),spot);
                    uv[p]=new Vector2(x,z)*.286f;
                }else{
                    float a=Mathf.Clamp01((j-1f)/(nz-2))*Mathf.PI*.5f;
                    float y=j==nz?38:6*(1-Mathf.Cos(a));
                    position[p]=new Vector3(x,y,j==0?-38:5+6*Mathf.Sin(a));
                    colours[p]=Color.Lerp(new Color(.57f,.58f,.59f),new Color(.24f,.249f,.26f),y*.13f);
                    uv[p]=new Vector2(i,j);
                }
                if(i==nx||j==nz)continue;
                int far=p+nx+1;
                indices[k++]=p;indices[k++]=far;indices[k++]=p+1;
                indices[k++]=p+1;indices[k++]=far;indices[k++]=far+1;
            }
            mesh=new Mesh{name=field?"Green at the castle":"Photographer's sweep",
                vertices=position,uv=uv,colors32=colours,triangles=indices};
            mesh.RecalculateNormals();mesh.RecalculateTangents();
            var mount=Workshop.Node(mesh.name,gallery,Vector3.zero);
            var part=new Workshop.Part{mesh=mesh,materials=new[]{kit.Surface(field?"grass":"studio")}};
            Workshop.Show(mount,part).shadowCastingMode=ShadowCastingMode.Off;
            return mount;
        }
        void PlantBackdrop(){
            var rng=new System.Random(811);
            float Next()=>(float)rng.NextDouble();
            Transform At(string key,float x,float z,float size,float angle,float sink){
                var item=kit.Decor(key,green,new Vector3(x,Hill(x,z)-sink,z),size);
                item.localRotation=Quaternion.Euler(0,angle,0);
                return item;
            }
            At("keep",-10,32,1.83f,12,.48f);
            for(int i=0;i<72;i++){
                float x=Next()*66-33,z=17+Next()*41;
                if(x<0&&x>-18&&z<37)continue;
                At("pine"+(i%4)+"_far",x,z,1.41f+Next()*1.88f,Next()*360,.38f);
            }
            At("oakA1",-8.61f,9,2.15f,78,.31f);
            At("oakB0",8.942f,8,2.48f,152,.23f);
            At("birch0",6.1f,11,2.49f,26,.2f);
            var names=new[]{"pasture","oats","poppies","clover"};
            for(int kind=0;kind<4;kind++){
                var part=kit.Read(names[kind]).parts["main"];
                var patch=new List<Matrix4x4>();
                int count=kind==0?973:kind==1?596:172;
                for(int i=0;i<count;i++){
                    float a=Next()*Mathf.PI*2,r=3.2f+Next()*(kind>1?5:12);
                    float x=r*Mathf.Sin(a),z=r*Mathf.Cos(a);
                    if(z<0&&Mathf.Abs(x)<2.67f&&kind!=0)continue;
                    float h=(.87f+Next()*1.69f)*(z<0?.43f:1);
                    patch.Add(Matrix4x4.TRS(new Vector3(x,Hill(x,z)-.024f,z),
                        Quaternion.Euler(0,360*Next(),0),new Vector3(1.67f,h,1.67f)));
                }
                borderPlants.Add((part,patch.ToArray()));
            }
        }
        void DrawBorder(){
            foreach(var (part,poses) in borderPlants)for(int i=0;i<part.materials.Length;i++){
                var parameters=new RenderParams(part.materials[i]){shadowCastingMode=ShadowCastingMode.Off};
                Graphics.RenderMeshInstanced(parameters,part.mesh,i,poses);
            }
        }
        void ReleaseBackdrops(){
            borderPlants.Clear();borderHeight=1;
            if(lawn)Destroy(lawn);
            if(sweep)Destroy(sweep);
            green=studio=null;
        }
    }
}

using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;
using Object=UnityEngine.Object;

namespace Acre
{
    // Shared meshes and materials. A rig has a single set of world-relative
    // joints used by every detail level, including the mount and carried goods.
    sealed partial class Workshop : IDisposable
    {
#pragma warning disable CS0649
        [Serializable] public class Section { public string label,key; public int count,indices; public bool skin; }
        [Serializable] public class Wheel { public string axis; public float[] at; public float speed,arc,offset; }
        [Serializable] public class Clip { public string name; public int frames; public int[] marks; public bool once; public float length; [NonSerialized] public float[] poses; }
        [Serializable] public class Anchor { public Vector3 p; public int j,link; public float width; }
        [Serializable] public class Model {
            public Anchor[] targets;
            public Vector3 mouth;
            public Section[] entries;
            public int bones,head,grip,forearm,chest;
            public float height;
            public float[] smoke;
            public Wheel[] spin;
            public Clip[] clips;
            [NonSerialized] public Dictionary<string,Part> parts=new Dictionary<string,Part>();
        }
#pragma warning restore CS0649
        public class Part {
            public Mesh mesh;
            public Material[] materials;
            public byte[] courses;
            public Lift[] lifts;
        }
        readonly Dictionary<string,Model> models=new Dictionary<string,Model>();
        readonly Dictionary<string,Material> materials=new Dictionary<string,Material>();
        readonly Shader shader=Resources.Load<Shader>("Baked/Enamel");
        public static Color Hex(string hex) {ColorUtility.TryParseHtmlString("#"+hex,out Color c);return c;}
        Texture2D ocean;
        void Waves(){
            var source=Resources.Load<TextAsset>("Baked/Billows");
            ocean=new Texture2D(512,512,TextureFormat.RGBA32,true,true){
                name="Swell spectrum",filterMode=FilterMode.Trilinear,wrapMode=TextureWrapMode.Repeat
            };
            ocean.SetPixelData(source.bytes,0);
            ocean.Apply(true,true);Resources.UnloadAsset(source);
            Shader.SetGlobalTexture("_AcreWaves",ocean);
        }
        public Material Surface(string key)
        {
            if(materials.TryGetValue(key,out var mat))return mat;
            string texture=null, tint="ffffff";
            float brightness=1,smoothness=.29f,metallic=0;
            switch(key) {
                case "wood": texture="rough_wood";brightness=4.7f;break;
                case "planks": texture="weathered_brown_planks";brightness=3;break;
                case "cliff":texture="rock_boulder_dry";brightness=2.65f;break;
                case "rock": texture="rock_boulder_dry";brightness=2.06f;break;
                case "masonry": texture="stone_wall";brightness=1.76f;break;
                case "plaster": texture="white_rough_plaster";brightness=1.51f;break;
                case "shingle": texture="roof_slates_02";brightness=4;break;
                case "roofTile": texture="clay_roof_tiles_02"; brightness=1.85f;break;
                case "thatch": texture="thatch_roof_angled"; brightness=1.9f;break;
                case "bark": texture="bark_brown_02";brightness=3;break;
                case "stone":smoothness=.34f;break;
                case "soil": texture="dirt_floor";tint="cdaa79";brightness=1.646f;break;
                case "road": texture="cobblestone_floor_04";tint="efe1c1";brightness=2.35f;break;
                case "grass": texture="leafy_grass";brightness=2.35f;break;
                case "ore1":texture="rock_boulder_dry";metallic=.26f;smoothness=.37f;brightness=2.64f;break;
                case "ore2":texture="rock_boulder_dry";metallic=.304f;smoothness=.41f;brightness=2.282f;break;
                case "ore3":texture="rock_boulder_dry";metallic=.61f;smoothness=.547f;brightness=3.43f;break;
                case "iron":metallic=.56f;smoothness=.55f;break;
                case "brass":metallic=.56f;smoothness=.54f;brightness=1.65f;break;
                case "scales":metallic=.063f;smoothness=.377f;brightness=1.17f;break;
                case "membrane":smoothness=.302f;brightness=1.19f;break;
                case "ivory":smoothness=.385f;brightness=1.14f;break;
                case "glaze":smoothness=.343f;brightness=1.16f;break;
                case "slate":texture="roof_slates_02";brightness=4.4f;smoothness=.335f;break;
                case "enamel":smoothness=.43f;brightness=1.12f;break;
                case "flag":smoothness=.23f;brightness=1.49f;break;
                case "verdigris":texture="white_rough_plaster";brightness=1.58f;metallic=.36f;smoothness=.406f;break;
                case "copper":metallic=.37f;smoothness=.44f;break;
                case "glass":tint="573529";smoothness=.72f;break;
                case "skin":smoothness=.32f;brightness=1.24f;break;
                case "wool":brightness=1.19f;smoothness=.22f;break;
                case "fabric":brightness=1.23f;smoothness=.237f;break;
                case "leather":smoothness=.342f;brightness=1.14f;break;
                case "sea":Waves();tint="2e878d";smoothness=.89f;metallic=.19f;break;
                case "plan":tint="edbc72";break;
                case "unknown":tint="1c2735";break;
                case "ally":tint="62d7aa";break;
                case "enemy":tint="ea5836";break;
            }
            mat=new Material(shader){name=key,enableInstancing=true};
            var color=Hex(tint);
            if(texture!=null) {
                mat.SetTexture("_BaseColorMap",Resources.Load<Texture2D>("Baked/"+texture+"_diff_1k"));
                mat.SetTexture("_NormalMap",Resources.Load<Texture2D>("Baked/"+texture+"_nor_gl_1k"));
                mat.SetFloat("_NormalScale",.78f);
            }
            mat.SetColor("_BaseColor",new Color(color.r*Mathf.Pow(brightness,.455f),color.g*Mathf.Pow(brightness,.455f),color.b*Mathf.Pow(brightness,.455f)));
            mat.SetFloat("_Metallic",metallic);mat.SetFloat("_Smoothness",smoothness);
            mat.SetFloat("_DoubleSidedEnable",1);
            mat.SetFloat("_CullMode",0);mat.SetFloat("_CullModeForward",0);
            mat.SetFloat("_DoubleSidedNormalMode",1);
            if(key=="ally"||key=="enemy"||key=="plan")mat.SetColor("_EmissiveColor",color.linear*2600);

            mat.EnableKeyword("_DOUBLESIDED_ON");
            mat.SetVector("_DoubleSidedConstants",new Vector4(1,1,-1,0));
            if(texture!=null){mat.EnableKeyword("_NORMALMAP");mat.EnableKeyword("_NORMALMAP_TANGENT_SPACE");}
            materials.Add(key,mat);
            return mat;
        }
        public Model Read(string name)
        {
            if(models.TryGetValue(name,out var cached))return cached;
            var source=Resources.Load<TextAsset>("Baked/"+name);
            if(!source)throw new FileNotFoundException("Run Pipeline bake. Missing "+name);
            using var stream=new BinaryReader(new MemoryStream(source.bytes));
            var model=JsonUtility.FromJson<Model>(Encoding.UTF8.GetString(stream.ReadBytes(stream.ReadInt32())));
            model.parts=new Dictionary<string,Part>();
            foreach(var group in GroupSections(model.entries))
            {
                int count=0;
                foreach(var section in group)count+=section.count;
                var mesh=new Mesh{name=name+" "+group[0].label,indexFormat=count>65535?IndexFormat.UInt32:IndexFormat.UInt16};
                var vertices=new Vector3[count];var normals=new Vector3[count];
                var uv=new Vector2[count];var colors=new Color32[count];
                var courses=group[0].label=="main"&&model.height>0?new byte[count]:null;
                var weights=model.bones>0?new BoneWeight[count]:null;
                var submeshes=new List<List<int>>();
                var mats=new List<Material>();
                int first=0;
                foreach(var section in group) {
                    var bytes=stream.ReadBytes(section.count*(section.skin?44:32));
                    var floats=new float[bytes.Length/4];
                    Buffer.BlockCopy(bytes,0,floats,0,bytes.Length);
                    for(int i=0,k=0;i<section.count;++i,k+=section.skin?11:8) {
                        int j=i+first;
                        vertices[j]=new Vector3(floats[k],floats[k+1],floats[k+2]);
                        normals[j]=new Vector3(floats[k+3],floats[k+4],floats[k+5]);
                        uv[j]=new Vector2(floats[k+6],floats[k+7]);
                        if(!section.skin)continue;
                        int p=k*4+32;
                        weights[j]=new BoneWeight{
                            boneIndex0=bytes[p],boneIndex1=bytes[p+1],boneIndex2=bytes[p+2],boneIndex3=bytes[p+3],
                            weight0=BitConverter.ToUInt16(bytes,p+4)/65535f,weight1=BitConverter.ToUInt16(bytes,p+6)/65535f,
                            weight2=BitConverter.ToUInt16(bytes,p+8)/65535f,weight3=BitConverter.ToUInt16(bytes,p+10)/65535f};
                    }
                    for(int i=0;i<section.count;i++){
                        var c=new Color32(stream.ReadByte(),stream.ReadByte(),stream.ReadByte(),stream.ReadByte());
                        if(courses!=null)courses[first+i]=c.a;
                        var linear=((Color)c).linear;
                        linear.a=section.key switch {
                            "blade"=>.28f,"wheat"=>.302f,"leaves"=>.35f,"sprig"=>.391f,"canopy"=>.417f,"sail"=>.54f,"flag"=>.52f,"flame"=>.246f,
                            "scales"=>.735f,"membrane"=>.761f,
                            "glass"=>.61f,"glow"=>.637f,"brass"=>.584f,"glaze"=>.56f,
                            "wool"=>.934f,"fabric"=>.934f,"skin"=>.961f,"leather"=>.979f,
                            "masonry"=>.47f,"rock"=>.483f,"cliff"=>.81f,_=>1f
                        };
                        colors[first+i]=linear;
                    }
                    var idx=new int[section.indices==0?section.count:section.indices];
                    for(int i=0;i<idx.Length;i+=3) {
                        idx[i]=first+(section.indices==0?i:stream.ReadInt32());
                        idx[i+2]=first+(section.indices==0?i+1:stream.ReadInt32());
                        idx[i+1]=first+(section.indices==0?i+2:stream.ReadInt32());
                    }
                    first+=section.count;
                    // Added ornament commonly uses the same materials as the
                    // shell. Keep one draw per material at each detail level.
                    var material=Surface(section.key);
                    int slot=mats.IndexOf(material);
                    if(slot<0){slot=mats.Count;mats.Add(material);submeshes.Add(new List<int>(idx.Length));}
                    submeshes[slot].AddRange(idx);
                }
                mesh.vertices=vertices;mesh.normals=normals;mesh.uv=uv;mesh.colors32=colors;
                mesh.subMeshCount=submeshes.Count;
                for(int i=0;i<submeshes.Count;i++)mesh.SetTriangles(submeshes[i],i,false);
                if(weights!=null){
                    var binds=new Matrix4x4[model.bones];Array.Fill(binds,Matrix4x4.identity);
                    mesh.bindposes=binds;mesh.boneWeights=weights;
                }
                mesh.RecalculateBounds();mesh.RecalculateTangents();
                model.parts.Add(group[0].label,new Part{mesh=mesh,materials=mats.ToArray(),courses=courses});
            }
            if(model.clips!=null)foreach(var clip in model.clips){
                clip.poses=new float[clip.frames*model.bones*10];
                int length=clip.poses.Length*4;
                Buffer.BlockCopy(stream.ReadBytes(length),0,clip.poses,0,length);
            }
            if(stream.BaseStream.Position!=stream.BaseStream.Length)throw new InvalidDataException(name);
            models.Add(name,model);
            Resources.UnloadAsset(source);
            return model;
        }
        static IEnumerable<List<Section>> GroupSections(Section[] sections) {
            var list=new List<Section>();
            foreach(var s in sections) {
                if(list.Count>0&&list[0].label!=s.label){yield return list;list=new List<Section>();}
                list.Add(s);
            }
            if(list.Count>0)yield return list;
        }
        public static Transform Node(string name,Transform parent,Vector3 position){
            var t=new GameObject(name).transform;t.SetParent(parent,false);t.localPosition=position;return t;
        }
        public static MeshRenderer Show(Transform t,Part p){
            t.gameObject.AddComponent<MeshFilter>().sharedMesh=p.mesh;
            var renderer=t.gameObject.AddComponent<MeshRenderer>();renderer.sharedMaterials=p.materials;
            return renderer;
        }
        public Transform Decor(string name,Transform parent,Vector3 position,float scale=1){
            var t=Node(name,parent,position);t.localScale=Vector3.one*scale;
            Show(t,Read(name).parts["main"]);return t;
        }
        public void Dispose(){
            foreach(var m in models.Values)foreach(var p in m.parts.Values){
                Object.Destroy(p.mesh);
                if(p.lifts!=null)foreach(var lift in p.lifts)Object.Destroy(lift.part.mesh);
            }
            if(skyline!=null){Object.Destroy(skyline.mesh);Object.Destroy(skyline.materials[0]);}
            if(ocean)Object.Destroy(ocean);
            foreach(var m in materials.Values)Object.Destroy(m);
        }
    }
}

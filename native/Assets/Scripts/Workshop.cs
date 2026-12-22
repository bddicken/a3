using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using Unity.Collections;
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
        [Serializable] public class Wheel { public string axis; public float[] at; public float speed,arc,offset; public bool aim; }
        [Serializable] public class Spar { public string cut; public float[] at; public float turn,tilt,free; }
        [Serializable] public class Clip { public string name; public int frames; public int[] marks; public bool once; public float length; [NonSerialized] public float[] poses; }
        [Serializable] public class Anchor { public Vector3 p; public int j,link; public float width; }
        [Serializable] public class Model {
            public Anchor[] targets;
            public Vector3 mouth;
            public Section[] entries;
            public int bones,head,grip,forearm,chest;
            public float height;
            public float[] smoke,plants;
            public Wheel[] spin,flags;
            public Spar[] rig;
            public float[] seats,stalls,bays,hands,hold,stacks;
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
        // Use the same variant as the browser, even after the simulation has
        // removed this tree from its tile and handed it to a woodcutter.
        public static string TreeName(string kind,int id) {
            int variants=kind=="poplar"?2:kind=="birch"?3:4;
            return kind+(id%variants);
        }
        Texture2D ocean,froth,shingle;
        static Texture2D MarineMap(string name,string label){
            var source=Resources.Load<TextAsset>("Baked/"+name);
            var tex=new Texture2D(512,512,TextureFormat.RGBA32,true,true){
                name=label,filterMode=FilterMode.Trilinear,wrapMode=TextureWrapMode.Repeat
            };
            tex.SetPixelData(source.bytes,0);
            tex.Apply(true,true);Resources.UnloadAsset(source);
            return tex;
        }
        void Waves(){
            ocean=MarineMap("Billows","Swell spectrum");
            froth=MarineMap("Spume","Foam cells and bubbles");
            shingle=MarineMap("Shingle","Sand, mica and shingle");
            Shader.SetGlobalTexture("_AcreWaves",ocean);
            Shader.SetGlobalTexture("_AcreSpume",froth);
            Shader.SetGlobalTexture("_AcreShingle",shingle);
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
                case "flint":texture="rock_boulder_dry";brightness=3.43f;break;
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
                case "plan":texture="dirt_floor";tint="eac088";brightness=1.83f;smoothness=.14f;break;
                case "stakes":smoothness=.17f;break;
                case "unknown":tint="1c2735";break;
                case "ally":tint="62d7aa";break;
                case "enemy":tint="ea5836";break;
            }
            mat=new Material(shader){name=key,enableInstancing=true};
            var color=Hex(tint);
            if(texture!=null) {
                mat.SetTexture("_BaseColorMap",Resources.Load<Texture2D>("Baked/"+texture+"_diff_1k"));
                mat.SetTexture("_NormalMap",Resources.Load<Texture2D>("Baked/"+texture+"_nor_gl_1k"));
                mat.SetFloat("_NormalScale",key=="flint"?.262f:.78f);
            }
            mat.SetColor("_BaseColor",new Color(color.r*Mathf.Pow(brightness,.455f),color.g*Mathf.Pow(brightness,.455f),color.b*Mathf.Pow(brightness,.455f)));
            mat.SetFloat("_Metallic",metallic);mat.SetFloat("_Smoothness",smoothness);
            mat.SetFloat("_DoubleSidedEnable",1);
            mat.SetFloat("_CullMode",0);mat.SetFloat("_CullModeForward",0);
            mat.SetFloat("_DoubleSidedNormalMode",1);
            if(key=="ally"||key=="enemy")mat.SetColor("_EmissiveColor",color.linear*2600);

            mat.EnableKeyword("_DOUBLESIDED_ON");
            mat.SetVector("_DoubleSidedConstants",new Vector4(1,1,-1,0));
            if(texture!=null){mat.EnableKeyword("_NORMALMAP");mat.EnableKeyword("_NORMALMAP_TANGENT_SPACE");}
            materials.Add(key,mat);
            return mat;
        }
        // The bake stores little-endian vertices, indices and clip poses
        // contiguously. Borrow the asset only while decoding it. No buffer
        // backed by Unity's TextAsset escapes into the cached model.
        ref struct ModelData {
            ReadOnlySpan<byte> unread;
            public ModelData(TextAsset source)=>unread=source.GetData<byte>().AsReadOnlySpan();
            public bool Complete=>unread.IsEmpty;
            public ReadOnlySpan<byte> Take(int size){
                var result=unread.Slice(0,size);
                unread=unread.Slice(size);
                return result;
            }
        }
        static readonly byte[] linearBytes=LinearBytes();
        static byte[] LinearBytes(){
            var table=new byte[256];
            for(int i=0;i<table.Length;i++){
                Color c=new Color32((byte)i,0,0,255);
                table[i]=((Color32)c.linear).r;
            }
            return table;
        }
        public Model Read(string name)
        {
            if(models.TryGetValue(name,out var cached))return cached;
            var source=Resources.Load<TextAsset>("Baked/"+name);
            if(!source)throw new FileNotFoundException("Run Pipeline bake. Missing "+name);
            try {
                var model=Decode(name,new ModelData(source));
                models.Add(name,model);
                return model;
            } finally { Resources.UnloadAsset(source); }
        }
        Model Decode(string name,ModelData data){
            int header=MemoryMarshal.Read<int>(data.Take(4));
            var model=JsonUtility.FromJson<Model>(Encoding.UTF8.GetString(data.Take(header)));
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
                    var bytes=data.Take(section.count*(section.skin?44:32));
                    var floats=MemoryMarshal.Cast<byte,float>(bytes);
                    var shorts=MemoryMarshal.Cast<byte,ushort>(bytes);
                    for(int i=0,k=0;i<section.count;++i,k+=section.skin?11:8) {
                        int j=i+first;
                        vertices[j]=new Vector3(floats[k],floats[k+1],floats[k+2]);
                        normals[j]=new Vector3(floats[k+3],floats[k+4],floats[k+5]);
                        uv[j]=new Vector2(floats[k+6],floats[k+7]);
                        if(!section.skin)continue;
                        int p=k*4+32;
                        weights[j]=new BoneWeight{
                            boneIndex0=bytes[p],boneIndex1=bytes[p+1],boneIndex2=bytes[p+2],boneIndex3=bytes[p+3],
                            weight0=shorts[p/2+2]/65535f,weight1=shorts[p/2+3]/65535f,
                            weight2=shorts[p/2+4]/65535f,weight3=shorts[p/2+5]/65535f};
                    }
                    // RGB is stored in sRGB. Alpha in the source identifies a
                    // building course. In the renderer it picks a shader branch.
                    var rgb=data.Take(section.count*4);
                    float surface=section.key switch {
                            "blade"=>.28f,"wheat"=>.302f,"leaves"=>.35f,"sprig"=>.391f,"canopy"=>.417f,"sail"=>.54f,"flag"=>.52f,"flame"=>.246f,
                            "scales"=>.735f,"membrane"=>.761f,"sea"=>.087f,
                            "glass"=>.61f,"glow"=>.637f,"brass"=>.584f,"glaze"=>.56f,
                            "wool"=>.934f,"fabric"=>.934f,"skin"=>.961f,"leather"=>.979f,
                            "masonry"=>.47f,"rock"=>.483f,"cliff"=>.81f,"flint"=>.81f,_=>1f
                    };
                    byte alpha=((Color32)new Color(0,0,0,surface)).a;
                    for(int i=0,k=0;i<section.count;i++,k+=4){
                        if(courses!=null)courses[first+i]=rgb[k+3];
                        colors[first+i]=new Color32(linearBytes[rgb[k]],linearBytes[rgb[k+1]],linearBytes[rgb[k+2]],alpha);
                    }
                    var idx=MemoryMarshal.Cast<byte,int>(data.Take(section.indices*4));
                    int length=idx.IsEmpty?section.count:idx.Length;
                    // Added ornament commonly uses the same materials as the
                    // shell. Keep one draw per material at each detail level.
                    var material=Surface(section.key);
                    int slot=mats.IndexOf(material);
                    if(slot<0){slot=mats.Count;mats.Add(material);submeshes.Add(new List<int>(length));}
                    var triangles=submeshes[slot];
                    // Reverse the winding to match the reflected Z axis.
                    for(int i=0;i<length;i+=3){
                        triangles.Add(first+(idx.IsEmpty?i:idx[i]));
                        triangles.Add(first+(idx.IsEmpty?i+2:idx[i+2]));
                        triangles.Add(first+(idx.IsEmpty?i+1:idx[i+1]));
                    }
                    first+=section.count;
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
                int length=clip.frames*model.bones*10;
                clip.poses=MemoryMarshal.Cast<byte,float>(data.Take(length*4)).ToArray();
            }
            if(!data.Complete)throw new InvalidDataException(name);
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
            if(froth)Object.Destroy(froth);
            if(shingle)Object.Destroy(shingle);
            foreach(var m in materials.Values)Object.Destroy(m);
        }
    }
}

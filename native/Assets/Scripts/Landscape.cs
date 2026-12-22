using UnityEngine;
using UnityEngine.Rendering;
using System.Collections.Generic;
using System;
using Object=UnityEngine.Object;

namespace Acre
{
    // Local coordinates are in original map tiles, with south along -Z.
    sealed partial class Landscape : IDisposable
    {
        readonly Workshop kit;
        readonly Transform root;
        readonly Map map;
        readonly MeshCollider terrain;
        readonly Mesh ground=new Mesh{name="Meadows and coastline",indexFormat=IndexFormat.UInt32};
        readonly Mesh roads=new Mesh{name="Ways and fields",indexFormat=IndexFormat.UInt32};
        readonly Mesh water=new Mesh{name="Tidal shallows",indexFormat=IndexFormat.UInt32};
        readonly Dictionary<int,Transform> rocks=new Dictionary<int,Transform>();
        readonly Dictionary<int,Transform> props=new Dictionary<int,Transform>();
        readonly Dictionary<int,Tree> trees=new Dictionary<int,Tree>();
        readonly List<Batch> batches=new List<Batch>();
        readonly List<Vector3> tidalPools=new List<Vector3>();
        readonly List<Vector3> flowers=new List<Vector3>();
        readonly Transform[,] butterflies=new Transform[21,3];
        readonly Transform[,] birds=new Transform[5,3];
        readonly MeshRenderer[,] plumage=new MeshRenderer[5,3];
        readonly Vector3[] roosts=new Vector3[5];
        readonly HashSet<int> alive=new HashSet<int>();
        readonly List<int> gone=new List<int>();

        static readonly int Ship=Shader.PropertyToID("_AcreShip");
        readonly Plane[] frustum=new Plane[6];
        int[] road,known;
        int waterFrame;

        class Tree {public Transform t; public MeshFilter filter; public MeshRenderer renderer; public string name; public bool close,hidden;}
        class Batch {
            public Workshop.Part p,far;
            public bool casts,hedge;
            public Matrix4x4[] poses;
            public Bounds[] bounds;
            public Vector3 center;
        }
        public Landscape(Workshop kit, Transform parent,Map map) {
            this.kit=kit;this.map=map;
            root=Workshop.Node("Valley",parent,Vector3.zero);
            var land=Display(ground,"grass","soil","rock");
            Ground();Outskirts();Season(parent.name);

            terrain=land.gameObject.AddComponent<MeshCollider>();terrain.sharedMesh=ground;
            Display(roads,"road","plan","soil","stakes");
            seaMaterial=kit.Surface("sea");
            Sea();
            Shader.SetGlobalVector(Ship,Vector4.zero);
            for(int n=0;n<butterflies.GetLength(0);n++){
                var body=butterflies[n,0]=Workshop.Node("Butterfly",root,Vector3.zero);
                butterflies[n,1]=kit.Decor("butterfly"+n%3+"_-1",body,Vector3.zero);
                butterflies[n,2]=kit.Decor("butterfly"+n%3+"_1",body,Vector3.zero);
                body.gameObject.SetActive(false);
            }
            for(int n=0;n<birds.GetLength(0);n++){
                var body=birds[n,0]=kit.Decor("gull",root,Vector3.zero,.74f+n*.054f);
                birds[n,1]=kit.Decor("wing-1",body,Vector3.zero);
                birds[n,2]=kit.Decor("wing1",body,Vector3.zero);
                for(int k=0;k<3;k++)plumage[n,k]=birds[n,k].GetComponent<MeshRenderer>();
            }
        }
        MeshRenderer Display(Mesh mesh,params string[] keys) {
            var t=Workshop.Node(mesh.name,root,Vector3.zero);
            return Workshop.Show(t,new Workshop.Part{mesh=mesh,materials=Array.ConvertAll(keys,kit.Surface)});
        }
        // Use the same texture coordinates and grass colours on both sides
        // of the playable border, including at the shoreline.
        static void GroundFinish(Vector3 p,out Vector2 uv,out Color32 tint){
            float x=p.x,z=-p.z;
            float patch=Mathf.PerlinNoise(x*.24f+12,z*.24f+5);
            float broad=Mathf.PerlinNoise(x*.086f,z*.086f);
            uv=new Vector2(x+.13f*patch,z+.12f*broad)*.78f;
            Color c=Color.Lerp(new Color(.21f,.43f,.29f),new Color(.86f,.94f,.4f),
                Mathf.SmoothStep(0,1,(patch*.56f+broad*.44f-.22f)*1.72f));
            c=Color.Lerp(new Color(1,.96f,.76f),c,Smooth(.01f,.22f,p.y));
            c.a=.72f;
            tint=c;
        }
        void Ground() {
            const int n=256;
            var verts=new Vector3[(n+1)*(n+1)];
            var uv=new Vector2[verts.Length];
            var col=new Color32[verts.Length];
            var tris=new[]{new List<int>(),new List<int>(),new List<int>()};
            for(int j=0;j<=n;j++)for(int i=0;i<=n;i++){
                float x=i*.25f,z=j*.25f;
                int k=j*(n+1)+i;
                verts[k]=map.At(x,z);
                GroundFinish(verts[k],out uv[k],out col[k]);
                if(i==n||j==n)continue;
                int type=map.ground[(int)z*64+(int)x];
                var list=tris[type==3?2:0];
                list.Add(k);list.Add(k+1);list.Add(k+n+1);
                list.Add(k+1);list.Add(k+n+2);list.Add(k+n+1);
            }
            ground.vertices=verts;ground.uv=uv;ground.colors32=col;ground.subMeshCount=3;
            for(int i=0;i<3;i++)ground.SetTriangles(tris[i],i);
            ground.RecalculateNormals();ground.RecalculateTangents();
        }
        // Discovery at sea must not remesh the streets and fields of
        // a distant town. Also invalidate for changed adjacent road tiles,
        // since even their hidden edges determine the paving directions.
        readonly int[] paving=new int[4096],surveyed=new int[4096];
        bool Repave(Land land){
            Array.Clear(surveyed,0,surveyed.Length);
            foreach(var f in land.fields){
                int i=(int)f.z*64+(int)f.x;
                if(land.Known(i))surveyed[i]=-1;
            }
            for(int i=0;i<surveyed.Length;i++)
                if(land.road[i]!=0&&land.Known(i))surveyed[i]=land.road[i];
            if(road!=null&&land.heights?.Length!=4225&&!Different(road,land.road)&&!Different(paving,surveyed))
                return false;
            Array.Copy(surveyed,paving,paving.Length);
            road=land.road;
            return true;
        }
        void Paving(Land land) {
            var verts=new List<Vector3>();var uvs=new List<Vector2>();var colors=new List<Color32>();
            var faces=new List<int>[4];
            for(int n=0;n<faces.Length;n++)faces[n]=new List<int>();
            bool RoadAt(int x,int z)=>x>=0&&z>=0&&x<64&&z<64&&paving[x+64*z]>0;
            // Peg out only the verges of an unfinished road. Share stakes at
            // joins so the way through a bend or junction stays open.
            var pegs=new HashSet<Vector2Int>();
            void Face(Vector3 a,Vector3 b,Vector3 c,Vector3 d,Color32 color){
                int k=verts.Count;
                verts.Add(a);verts.Add(b);verts.Add(c);verts.Add(d);
                uvs.Add(Vector2.zero);uvs.Add(Vector2.right);uvs.Add(Vector2.one);uvs.Add(Vector2.up);
                for(int i=0;i<4;i++)colors.Add(color);
                var f=faces[3];
                f.Add(k);f.Add(k+1);f.Add(k+2);f.Add(k);f.Add(k+2);f.Add(k+3);
            }
            Vector3 Stake(float x,float z){
                var foot=map.At(x,z);
                float turn=Mathf.Sin(x*52.3f+z*27.7f);
                var knot=foot+new Vector3(.012f*turn,.117f+.015f*turn,-.009f*turn);
                if(!pegs.Add(new Vector2Int(Mathf.RoundToInt(x*100),Mathf.RoundToInt(z*100))))return knot;
                Vector3 a=new Vector3(.027f,0,.021f),b=new Vector3(-a.z,0,a.x);
                var cap=knot+Vector3.up*.048f;
                for(int i=0;i<4;i++){
                    Face(foot+a,foot+b,knot+b,knot+a,new Color32(96,44,14,255));
                    Face(knot+a,knot+b,cap+b,cap+a,new Color32(208,87,21,255));
                    (a,b)=(b,-a);
                }
                Face(cap+a,cap-b,cap-a,cap+b,new Color32(239,192,107,255));
                return knot;
            }
            void Cord(Vector3 a,Vector3 b){
                var mid=(a+b)*.5f-Vector3.up*.029f;
                var up=Vector3.up*.009f;
                var flat=Vector3.Cross(b-a,Vector3.up).normalized*.009f;
                var hemp=new Color32(199,154,74,255);
                Face(a-up,mid-up,mid+up,a+up,hemp);Face(mid-up,b-up,b+up,mid+up,hemp);
                Face(a-flat,mid-flat,mid+flat,a+flat,hemp);Face(mid-flat,b-flat,b+flat,mid+flat,hemp);
            }
            void Patch(int x,int z,int mat,float lift,float inset) {
                int start=verts.Count;
                int tile=x+64*z;
                bool across=(x>0&&land.road[tile-1]!=0)||(x<63&&land.road[tile+1]!=0);
                float left=inset,right=inset,top=inset,bottom=inset;
                if(mat==1){
                    if(RoadAt(x-1,z))left=0;
                    if(RoadAt(x+1,z))right=0;
                    if(RoadAt(x,z-1))top=0;
                    if(RoadAt(x,z+1))bottom=0;
                }
                for(int b=0;b<=3;b++)for(int a=0;a<=3;a++){
                    float tx=x+Mathf.Lerp(left,1-right,a/3f),tz=z+Mathf.Lerp(top,1-bottom,b/3f);
                    if(mat==1){
                        if(a==0&&left>0||a==3&&right>0)tx+=.034f*Mathf.Sin(32.9f*tz+12.6f*x);
                        if(b==0&&top>0||b==3&&bottom>0)tz+=.034f*Mathf.Cos(19.4f*tx+7.3f*z);
                    }
                    var vertex=map.At(tx,tz,lift);

                    verts.Add(vertex);uvs.Add((across?new Vector2(tz,tx):new Vector2(tx,-tz)));
                    float m=mat==0?Mathf.Lerp(.67f,1,Mathf.PerlinNoise(2*tx,2*tz)):1;
                    if(mat==1&&((a==0&&left>0)||(a==3&&right>0)||(b==0&&top>0)||(b==3&&bottom>0)))m=.49f;
                    if(mat==0&&((a==0&&x>0&&land.road[z*64+x-1]==0)||(a==3&&x<63&&land.road[z*64+x+1]==0)||(b==0&&z>0&&land.road[(z-1)*64+x]==0)||(b==3&&z<63&&land.road[(z+1)*64+x]==0)))m*=.54f;
                    colors.Add(new Color(m,m,m,mat==0?.88f:1f));
                    if(a==3||b==3)continue;
                    int k=start+b*4+a;
                    var face=faces[mat];
                    face.Add(k);face.Add(k+1);face.Add(k+4);
                    face.Add(k+1);face.Add(k+5);face.Add(k+4);
                }
                if(mat!=1)return;
                float x0=x+left,x1=x+1-right,z0=z+top,z1=z+1-bottom;
                if(top>0)Cord(Stake(x0,z0),Stake(x1,z0));
                if(bottom>0)Cord(Stake(x0,z1),Stake(x1,z1));
                if(left>0)Cord(Stake(x0,z0),Stake(x0,z1));
                if(right>0)Cord(Stake(x1,z0),Stake(x1,z1));
            }
            for(int i=0;i<paving.Length;i++){
                if(paving[i]==0)continue;
                int x=i%64,z=i/64;
                if(paving[i]==-1)Patch(x,z,2,.018f,.005f);
                else if(paving[i]==1)Patch(x,z,1,.019f,.115f);
                else Patch(x,z,0,.019f,.002f);
            }
            roads.Clear();roads.SetVertices(verts);roads.SetUVs(0,uvs);roads.SetColors(colors);roads.subMeshCount=faces.Length;
            for(int i=0;i<faces.Length;i++)roads.SetTriangles(faces[i],i);
            if(verts.Count>0){roads.RecalculateNormals();roads.RecalculateTangents();}
        }
        static bool Different(int[] a,int[] b) {
            if(a==null||a.Length!=b.Length)return true;
            for(int i=0;i<a.Length;i++)if(a[i]!=b[i])return true;
            return false;
        }
        int lastCount=-1,lastFields=-1,lastRubble=-1;
        public void Apply(Land land,Entity[] buildings) {
            bool discovered=Different(known,land.seen);
            if(discovered){
                if(known==null)StartSurvey(land.seen);
                else exploration.Discover(land.seen);
                known=land.seen;
            }
            if(land.heights?.Length==4225&&road!=null) {
                bool regrade=ChangesCoast(land.heights);
                map.heights=land.heights;
                Array.Clear(pastures,0,pastures.Length);
                Ground();if(regrade)Sea();
                terrain.sharedMesh=ground;
            }
            bool repave=Repave(land);
            if(repave)Paving(land);
            bool changed=discovered||repave||lastCount!=buildings.Length||lastFields!=land.fields.Length||lastRubble!=land.rubble.Length;
            lastCount=buildings.Length;lastFields=land.fields.Length;lastRubble=land.rubble.Length;
            bool Visible(float x,float z)=>land.Known(Mathf.Clamp((int)z,0,63)*64+Mathf.Clamp((int)x,0,63));
            alive.Clear();
            foreach(var e in land.trees) {
                if(!Visible(e.x,e.z)) continue;
                alive.Add(e.id);
                if(!trees.TryGetValue(e.id,out Tree tree)){
                    string name=Workshop.TreeName(e.kind,e.id);
                    var t=kit.Decor(name+"_far",root,map.At(e.x,e.z,-.024f));
                    t.localRotation=Quaternion.Euler(0,e.rot*57.296f,0);
                    tree=trees[e.id]=new Tree{t=t,name=name,filter=t.GetComponent<MeshFilter>(),renderer=t.GetComponent<MeshRenderer>()};
                }
                tree.t.localScale=Vector3.one*(e.scale*Mathf.Max(.13f,e.growth));
            }
            gone.Clear();
            foreach(var pair in trees)if(!alive.Contains(pair.Key)){Object.Destroy(pair.Value.t.gameObject);gone.Add(pair.Key);}
            foreach(int id in gone) trees.Remove(id);
            alive.Clear();
            foreach(var e in land.rocks) {
                if(!Visible(e.x,e.z)) continue;
                alive.Add(e.id);
                if(!rocks.TryGetValue(e.id,out var t)) {
                    t=rocks[e.id]=kit.Decor("rock"+e.variant,root,map.At(e.x,e.z));
                    t.localRotation=Quaternion.Euler(0,e.rot*57.296f,0);
                }
                t.localScale=Vector3.one*e.scale;
            }
            gone.Clear();
            foreach(var p in rocks)if(!alive.Contains(p.Key)){Object.Destroy(p.Value.gameObject);gone.Add(p.Key);}
            foreach(int id in gone)rocks.Remove(id);
            for(int i=0;i<map.props.Length;i++){
                var p=map.props[i];
                if(props.ContainsKey(i)||!Visible(p.x,p.z))continue;
                var t=props[i]=kit.Decor("camp_"+p.kind,root,p.afloat?new Vector3(p.x,0,-p.z):map.At(p.x,p.z,-.01f),1.8f/3.5f);
                t.localRotation=Quaternion.Euler(0,-p.rot*57.296f,0);
            }
            if(changed){Meadow(land,buildings);Beach(land,buildings);Spray();}
            Plant(land);
        }
        void Meadow(Land land,Entity[] buildings){
            batches.Clear();flowers.Clear();
            var used=new bool[4096];
            foreach(var e in buildings)for(int j=0;j<e.h;j++)for(int i=0;i<e.w;i++)used[((int)(e.z-e.h*.5f)+j)*64+(int)(e.x-e.w*.5f)+i]=true;
            foreach(var f in land.fields)used[(int)f.z*64+(int)f.x]=true;
            Waterfront(buildings,used);
            var stones=new List<Matrix4x4>();var stakes=new List<Matrix4x4>();
            foreach(var r in land.rubble){
                int tile=(int)r.x+(int)r.z*64;
                if(used[tile]||!land.Known(tile))continue;
                used[tile]=true;
                var m=Matrix4x4.TRS(map.At(r.x,r.z,-.016f),Quaternion.Euler(0,tile*103%360,0),Vector3.one);
                (r.active?stakes:stones).Add(root.localToWorldMatrix*m);
            }
            AddBatches("wall_rubble",stones);AddBatches("wall_wreck",stakes);
            Roadside(land,used);CliffFaces(land,used);Wildlife(land,buildings,used);
            Outcrops(land,used);
            var random=new System.Random(34);
            float Next()=>(float)random.NextDouble();
            var curbs=new[]{new List<Matrix4x4>(),new List<Matrix4x4>(),new List<Matrix4x4>()};
            var bushes=new[]{new List<Matrix4x4>(),new List<Matrix4x4>(),new List<Matrix4x4>()};
            for(int j=0;j<4096;j++){
                if(land.road[j]!=2||!land.Known(j))continue;
                int tx=j%64,tz=j/64;
                for(int k=0;k<4;k++){
                    int dx=k==0?1:k==1?-1:0,dz=k==2?1:k==3?-1:0;
                    int nx=tx+dx,nz=tz+dz;
                    if(nx<0||nx>63||nz<0||nz>63||land.road[nz*64+nx]!=0)continue;
                    float x=tx+.5f+dx*.486f,z=tz+.5f+dz*.486f;
                    var a=map.At(x+dz*.5f,z-dx*.5f);var b=map.At(x-dz*.5f,z+dx*.5f);

                    var forward=new Vector3(dx,0,-dz);
                    var rot=Quaternion.LookRotation(forward,Vector3.up)*Quaternion.Euler(0,0,-Mathf.Atan(b.y-a.y)*Mathf.Rad2Deg);
                    curbs[j%3].Add(root.localToWorldMatrix*Matrix4x4.TRS(map.At(x,z,.002f),rot,Vector3.one));
                    if(!used[nz*64+nx]&&Next()<.48f){
                        for(int t=0;t<3;t++){
                            float u=(Next()-.5f)*.9f,v=.21f+Next()*.18f;
                            bushes[random.Next(3)].Add(root.localToWorldMatrix*Matrix4x4.TRS(map.At(x+dx*v+dz*u,z+dz*v-dx*u),Quaternion.Euler(0,Next()*360,0),Vector3.one*(.55f+Next()*.85f)));
                        }
                    }
                }
            }
            for(int i=0;i<3;i++){
                AddBatches("curb"+i,curbs[i]);Hedgerow("shrub"+i,bushes[i]);
            }
            Grass(land,used);
        }

        // A ship revealing a few new tiles used to re-sow every meadow.
        // Each 8 by 8 patch needs just one bit per tile to identify the
        // exact set of clear, explored places. Keep the same seeded order
        // when reusing it, including the flowers that butterflies visit.
        sealed class Pasture {
            public ulong clear;
            public readonly List<Batch> plants=new List<Batch>(4);
            public readonly List<Vector3> blooms=new List<Vector3>();
        }
        readonly Pasture[] pastures=new Pasture[64];
        static readonly string[] Grasses={"pasture","oats","poppies","clover"};
        void Grass(Land land,bool[] used){
            var transform=root.localToWorldMatrix;
            for(int z=0;z<64;z+=8)for(int x=0;x<64;x+=8){
                int slot=z+x/8;
                ulong clear=0;
                for(int dz=0;dz<8;dz++)for(int dx=0;dx<8;dx++){
                    int cell=(z+dz)*64+x+dx;
                    if(!used[cell]&&land.Known(cell)&&land.road[cell]==0&&map.ground[cell]<2)
                        clear|=1ul<<(8*dz+dx);
                }
                if(clear==0)continue;
                var patch=pastures[slot];
                if(patch!=null&&patch.clear==clear){
                    batches.AddRange(patch.plants);flowers.AddRange(patch.blooms);
                    continue;
                }
                pastures[slot]=patch=new Pasture{clear=clear};
                var groups=new List<Matrix4x4>[4];
                for(int i=0;i<4;i++)groups[i]=new List<Matrix4x4>();
                var random=new System.Random(7331+x+z*73);
                float Next()=>(float)random.NextDouble();
                for(int n=0;n<960;n++){
                    float tx=Mathf.Min(x+7.99999f,x+8*Next()),tz=Mathf.Min(z+7.99999f,z+8*Next());
                    float seed=Next(),turn=360*Next(),size=Next();
                    if((clear&(1ul<<(8*((int)tz-z)+(int)tx-x)))==0)continue;
                    int i=(int)tz*64+(int)tx;
                    var foot=map.At(tx,tz);
                    if(foot.y<.04f)continue;
                    // Leave the wave run-up clear. Sheltered banks still
                    // support meadow grass right down to the rushes.
                    float dune=1;
                    if(foot.y<.316f){
                        int at=SurfField.Index(tx,tz);
                        float spray=coast.Atlas[at].a/255f;
                        float grain=Mathf.PerlinNoise(tx*1.41f,tz*1.41f);
                        float line=.135f+spray*.143f+.112f*(grain-.5f);
                        dune=Smooth(line-.086f,line+.105f,foot.y);
                        dune=Mathf.Max(dune,Smooth(2.56f,3.96f,-coast.Distance[at]));
                        if(dune<.107f+seed*.376f)continue;
                    }
                    float lush=Mathf.PerlinNoise(tx*.213f+32,tz*.213f+11);
                    float bloom=Mathf.PerlinNoise(tx*.51f,tz*.51f+41);
                    float dry=Mathf.Max((map.climate[i]>>16)/255f,((map.climate[i]>>8)&255)/255f);
                    if(seed<dry*.96f||lush<.15f&&seed<.56f)continue;
                    int kind=bloom>.615f&&seed<.39f?(lush>.48f?2:3):lush>.568f&&seed<.6f?1:0;
                    float height=(.43f+1.13f*Mathf.SmoothStep(0,1,Mathf.InverseLerp(.22f,.82f,lush)))*(.72f+.54f*size);
                    height*=.227f+.773f*dune;
                    var scale=new Vector3(.78f+size*.51f,height,.82f+size*.44f);
                    if(kind>=2)patch.blooms.Add(foot+Vector3.up*(height*.29f));
                    groups[kind].Add(transform*Matrix4x4.TRS(foot,Quaternion.Euler(0,turn,0),scale));
                }
                for(int j=0;j<4;j++)if(groups[j].Count>0)patch.plants.Add(new Batch{center=map.At(x+4,z+4),
                    p=kit.Read(Grasses[j]).parts["main"],far=kit.Read(Grasses[j]+"_far").parts["main"],poses=groups[j].ToArray()});
                batches.AddRange(patch.plants);flowers.AddRange(patch.blooms);
            }
        }
        // Use nearby wildflowers as deterministic landing spots. Avoid putting
        // detail in unexplored ground or on plots after construction.
        void Pollinators(Vector3 eye,float time,int detail,Vector3 forward){
            int n=0;
            if(detail>=3&&eye.y<20&&flowers.Count>0){
                int count=detail==4?21:9;
                for(int j=0;j<flowers.Count&&n<count;j+=3){
                    var target=flowers[j];
                    var delta=eye-target;
                    if(delta.sqrMagnitude>520||Vector3.Dot(-delta.normalized,forward)<.91f)continue;
                    var body=butterflies[n,0];
                    if(!body.gameObject.activeSelf)body.gameObject.SetActive(true);
                    float seed=target.x*.71f+target.z*2.79f;
                    float t=time*(1.33f+.24f*Mathf.Sin(seed))+seed;
                    float air=Mathf.SmoothStep(0,1,.7f+.66f*Mathf.Cos(.58f*t));
                    float radius=.14f+.81f*air;
                    var p=target+new Vector3(Mathf.Cos(t)*radius,
                        .042f+air*(.37f+.13f*Mathf.Cos(t*3.25f)+.048f*Mathf.Cos(t*8)),.54f*Mathf.Sin(t*2)*radius);
                    body.SetLocalPositionAndRotation(p,Quaternion.Euler(8*Mathf.Cos(t*2),Mathf.Atan2(-Mathf.Sin(t),1.08f*Mathf.Cos(2*t))*Mathf.Rad2Deg,19*Mathf.Sin(t)));
                    float flap=27+Mathf.Sin(32*time+seed)*(7+44*air);
                    butterflies[n,1].localRotation=Quaternion.Euler(0,0,-flap);
                    butterflies[n,2].localRotation=Quaternion.Euler(0,0,flap);
                    n++;
                }
            }
            for(;n<butterflies.GetLength(0);n++)if(butterflies[n,0].gameObject.activeSelf)butterflies[n,0].gameObject.SetActive(false);
        }
        void Gulls(float time){
            bool Watched(Vector3 p)=>GeometryUtility.TestPlanesAABB(frustum,new Bounds(root.TransformPoint(p),Vector3.one*5));
            for(int i=0;i<birds.GetLength(0);i++){
                var t=birds[i,0];
                if(tidalPools.Count<18){t.gameObject.SetActive(false);continue;}
                var pool=tidalPools[(i<3?1:2)*tidalPools.Count/3];
                float wave=time*(.29f+.019f*i)+1.51f*i;
                float angle=wave+.13f*Mathf.Sin(wave*2);
                var p=new Vector3((6.2f+i*.64f)*Mathf.Cos(angle),3.14f+.65f*Mathf.Sin(angle*1.8f+i)+.18f*i,4.63f*Mathf.Sin(angle));
                // The list grows with every stretch of shore that is found. A gull
                // goes to another pool only while nobody is looking at either.
                if(roosts[i]!=pool&&(roosts[i]==Vector3.zero||!Watched(roosts[i]+p)&&!Watched(pool+p)))roosts[i]=pool;
                p+=roosts[i];
                int x=(int)p.x,z=-(int)p.z;
                bool visible=x>=0&&x<64&&z>=0&&z<64&&(known.Length==0||known[z*64+x]!=0);
                // No motion blur in the frame in which it comes back, or moves
                // to another pool, or it is smeared all the way between them.
                bool flies=t.gameObject.activeSelf&&(t.localPosition-p).sqrMagnitude<1;
                var blur=flies?MotionVectorGenerationMode.Object:MotionVectorGenerationMode.Camera;
                if(t.gameObject.activeSelf!=visible)t.gameObject.SetActive(visible);
                if(!visible)continue;
                for(int k=0;k<3;k++)plumage[i,k].motionVectorGenerationMode=blur;
                var direction=new Vector3(-Mathf.Sin(angle),.08f*Mathf.Cos(angle*1.8f+i),.76f*Mathf.Cos(angle));
                t.SetLocalPositionAndRotation(p,Quaternion.LookRotation(direction)*Quaternion.Euler(0,0,16+11*Mathf.Sin(wave)));
                float stroke=Mathf.Sin(time*10+i*4)*Mathf.SmoothStep(0,1,Mathf.Sin(wave*3.4f)) * 31;
                birds[i,1].localRotation=Quaternion.Euler(0,0,-stroke);
                birds[i,2].localRotation=Quaternion.Euler(0,0,stroke);
            }
        }
        // A single bank of shells can stretch from one end of the island
        // to the other. Test these scattered props independently and share
        // one compact buffer across their materials and draw calls.
        readonly Matrix4x4[] inView=new Matrix4x4[511];
        public int Placed {get;private set;}
        public int Submitted {get;private set;}
        void AddBatches(string name,List<Matrix4x4> poses,bool casts=false){
            if(poses.Count==0)return;
            var part=kit.Read(name).parts["main"];
            var local=part.mesh.bounds;
            for(int i=0;i<poses.Count;i+=inView.Length){
                int n=Math.Min(inView.Length,poses.Count-i);
                var b=new Batch{p=part,casts=casts,poses=new Matrix4x4[n],bounds=new Bounds[n]};
                poses.CopyTo(i,b.poses,0,n);
                for(int k=0;k<n;k++){
                    b.bounds[k]=SceneryBounds.Place(local,b.poses[k]);
                    b.bounds[k].Expand(.46f); // wind displacement and screen-edge filter
                }
                batches.Add(b);
            }
        }
        int Collect(Batch b,Vector3 shadow){
            int count=0;
            for(int i=0;i<b.poses.Length;i++){
                var box=b.bounds[i];
                if(b.casts)box=SceneryBounds.IncludeShadow(box,shadow);
                if(GeometryUtility.TestPlanesAABB(frustum,box))inView[count++]=b.poses[i];
            }
            Placed+=b.poses.Length;
            Submitted+=count;
            return count;
        }
        // Keep leaf veins and folded petals for the streets near the camera.
        // Group the taller hedges separately from the meadow so reducing grass
        // density never removes a bush in the middle of a row.
        void Hedgerow(string species,List<Matrix4x4> poses){
            if(poses.Count==0)return;
            var beds=new Dictionary<int,List<Matrix4x4>>();
            foreach(var tr in poses){
                var p=root.InverseTransformPoint(tr.GetColumn(3));
                int bin=Mathf.Clamp((int)(p.x/8),0,7)+8*Mathf.Clamp((int)(-p.z/8),0,7);
                if(!beds.TryGetValue(bin,out var group))beds[bin]=group=new List<Matrix4x4>();
                group.Add(tr);
            }
            var plant=kit.Read(species).parts["main"];
            var thicket=kit.Read(species+"_far").parts["main"];
            foreach(var patch in beds)batches.Add(new Batch{
                center=map.At(4+8*(patch.Key%8),4+8*(patch.Key/8)),p=plant,far=thicket,hedge=true,
                poses=patch.Value.ToArray()});
        }
        public void Draw(Vector3 eye,float time,Camera view,bool rich,int detail,float focus) {
            GeometryUtility.CalculateFrustumPlanes(view,frustum);
            DrawSea();DrawCountry(view,detail);LampLight();
            if(particles)particles.enabled=detail>=3;
            DrawSpray(view,detail);
            Reap(eye,rich);
            Pollinators(eye,time,detail,view.transform.forward);
            Critters(eye,time,detail);
            Waders(eye,detail);
            Gulls(time);
            foreach(var p in props){
                var e=map.props[p.Key];
                if(!e.afloat)continue;
                float seconds=Time.time;
                p.Value.localPosition=new Vector3(e.x,.027f*Mathf.Sin(seconds*1.1f+e.x),-e.z);
                p.Value.localRotation=Quaternion.Euler(1.34f*Mathf.Cos(seconds),-e.rot*57.296f,2.26f*Mathf.Sin(seconds+e.x));
                if(e.kind=="ship"){
                    var pos=p.Value.position;
                    Shader.SetGlobalVector(Ship,new Vector4(pos.x,pos.z,Mathf.Cos(e.rot),Mathf.Sin(e.rot)));
                }
            }
            var light=RenderSettings.sun;
            var shadow=light&&light.shadows!=LightShadows.None?light.transform.forward:Vector3.zero;
            shadow/=Mathf.Max(.1f,-shadow.y);
            Placed=Submitted=0;
            foreach(var b in batches) {
                if(b.center!=Vector3.zero){
                    if((eye-b.center).sqrMagnitude>12544)continue;
                    var region=new Bounds(root.TransformPoint(b.center),new Vector3(9,6,9)*root.lossyScale.x);
                    if(!GeometryUtility.TestPlanesAABB(frustum,region))continue;
                }
                float distance=(eye-b.center).sqrMagnitude;
                var part=b.far!=null&&distance>(b.hedge?(rich?224:74):rich?396:126)?b.far:b.p;
                float amount=b.far==null?1:Mathf.Lerp(rich?1:.7f,rich?.43f:.24f,Mathf.InverseLerp(1156,5500,distance));
                if(b.hedge)amount=1;
                else if(b.far!=null){if(detail==1)continue;amount*=detail==2?.43f:detail==3?.65f:1;}
                var poses=b.poses;
                int count=Mathf.CeilToInt(poses.Length*amount);
                if(b.bounds!=null){
                    count=Collect(b,shadow);
                    if(count==0)continue;
                    poses=inView;
                }
                for(int slot=0;slot<part.materials.Length;slot++){
                    var rp=new RenderParams(part.materials[slot]){
                        shadowCastingMode=b.casts||b.hedge&&distance<361&&rich?ShadowCastingMode.On:ShadowCastingMode.Off,receiveShadows=true};
                    Graphics.RenderMeshInstanced(rp,part.mesh,slot,poses,count);
                }
            }
            bool switchLOD=(waterFrame++%3)==0;
            Vector3 direction=view.transform.forward;
            Vector3 horizontal=new Vector3(direction.x,0,direction.z);
            float span=Mathf.Min(.94f*focus,9.3f);
            horizontal/=Mathf.Max(.04f,horizontal.sqrMagnitude);
            foreach(var p in trees.Values){
                var d=eye-p.t.localPosition;
                float radius=p.t.localScale.y;
                bool hide=false;
                if(d.sqrMagnitude<143){
                    float top=radius*p.filter.sharedMesh.bounds.max.y+.08f;
                    hide=d.y<top&&d.x*d.x+d.z*d.z<.914f*radius*radius;
                    float along=Vector3.Dot(-d,horizontal);
                    if(!hide&&along>.02f&&along<span){
                        // Keep the focus clear while passing under a canopy,
                        // with a small hysteresis at the edge. Preserve the
                        // dappled light and ground shadows of the hidden tree.
                        var axis=d+direction*along;
                        float reach=p.filter.sharedMesh.bounds.extents.x*radius+.095f+(p.hidden?.192f:0);
                        hide=axis.y<top&&axis.y>.18f*radius&&axis.x*axis.x+axis.z*axis.z<reach*reach;
                    }
                }
                if(hide!=p.hidden){
                    p.renderer.shadowCastingMode=hide?ShadowCastingMode.ShadowsOnly:ShadowCastingMode.On;
                    p.hidden=hide;
                }
                if(!switchLOD)continue;
                var near=d.sqrMagnitude<(rich?435:148);
                if(near==p.close)continue;
                p.filter.sharedMesh=kit.Read(p.name+(near?"":"_far")).parts["main"].mesh;p.close=near;
            }
        }
        public void Dispose(){ReleasePlacement();ReleaseCoast();ReleaseSeason();ReleaseCountry();Object.Destroy(root.gameObject);Object.Destroy(ground);Object.Destroy(water);Object.Destroy(roads);}
    }
}

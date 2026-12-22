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
            public Vector3 center;
        }
        public Landscape(Workshop kit, Transform parent,Map map) {
            this.kit=kit;this.map=map;
            root=Workshop.Node("Valley",parent,Vector3.zero);
            var land=Display(ground,"grass","soil","rock");
            Ground();Outskirts();Season(parent.name);

            terrain=land.gameObject.AddComponent<MeshCollider>();terrain.sharedMesh=ground;
            Display(roads,"road","plan","soil","unknown");
            Display(water,"sea").shadowCastingMode=ShadowCastingMode.Off;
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
        void Sea(){
            // One third of a tile by the shore. Space the outer rows farther
            // apart in deep water instead of bridging to the horizon in a
            // single triangle. UV carries distance to shore and steepness.
            const int inner=120,outer=29,side=2*(inner+outer)+1;
            const float step=1f/3;
            float Coordinate(int i){
                int n=i-inner-outer,k=Math.Abs(n)-inner;
                return 32+n*step+(k<=0?0:Math.Sign(n)*.0103f*k*k*k);
            }
            float Elevation(float x,float z){
                if(x>=0&&x<=64&&z>=0&&z<=64)return map.Height(x,z);
                int i=Mathf.FloorToInt(x),j=Mathf.FloorToInt(z);
                return Mathf.Lerp(
                    Mathf.Lerp(BorderHeight(i,j),BorderHeight(i+1,j),x-i),
                    Mathf.Lerp(BorderHeight(i,j+1),BorderHeight(i+1,j+1),x-i),z-j);
            }
            var vertices=new Vector3[side*side];var uv=new Vector2[vertices.Length];
            var colors=new Color32[vertices.Length];
            var bed=new float[vertices.Length];
            var land=new int[vertices.Length];
            var indices=new List<int>();
            for(int j=0;j<side;j++)for(int i=0;i<side;i++){
                int k=j*side+i;
                float x=Coordinate(i),z=Coordinate(j);
                vertices[k]=new Vector3(x,0,-z);
                float h=bed[k]=Elevation(x,z);
                float depth=Mathf.Clamp01(-h*1.27f);
                var tint=Color.Lerp(Color.white,new Color(.11f,.28f,.56f),depth);tint.a=.12f;
                colors[k]=tint;uv[k].x=h>=0?0:12;
                // Prefix sums measure shelter in a neighbourhood of each
                // vertex. A pond should never have the sea's open swell.
                land[k]=(h>=0?1:0)+(i>0?land[k-1]:0)+(j>0?land[k-side]:0)
                       -(i>0&&j>0?land[k-side-1]:0);
            }
            const int radius=19;
            for(int j=0;j<side;j++)for(int i=0;i<side;i++){
                int l=Math.Max(i-radius-1,0),r=Math.Min(i+radius,side-1);
                int a=Math.Max(j-radius-1,0),b=Math.Min(j+radius,side-1);
                int count=land[b*side+r]+land[a*side+l]-land[b*side+l]-land[a*side+r];
                float fraction=count/(float)((b-a)*(r-l));
                float sea=Mathf.SmoothStep(1,0,Mathf.InverseLerp(.04f,.68f,fraction));
                colors[j*side+i].r=(byte)Mathf.RoundToInt(255*sea);
            }
            for(int j=0;j<side-1;j++)for(int i=0;i<side-1;i++){
                int k=j*side+i;
                if(bed[k]>.18f&&bed[k+1]>.18f&&bed[k+side]>.18f&&bed[k+side+1]>.18f)continue;
                indices.Add(k);indices.Add(k+1);indices.Add(k+side);
                indices.Add(k+1);indices.Add(k+side+1);indices.Add(k+side);
            }
            // A bounded distance transform gives a gradually narrowing
            // band of spume against steep cliffs as well as sandy beaches.
            const float metre=step*3.5f;
            for(int sign=1;sign>=-1;sign-=2)for(int row=1;row<side-1;row++){
                int j=sign==1?row:side-1-row;
                for(int col=1;col<side-1;col++){
                    int i=sign==1?col:side-1-col,k=j*side+i;
                    int back=k-sign*side;
                    float orth=Mathf.Min(uv[k-sign].x,uv[back].x)+metre;
                    float diag=Mathf.Min(uv[back-1].x,uv[back+1].x)+1.414f*metre;
                    uv[k].x=Mathf.Min(uv[k].x,Mathf.Min(orth,diag));
                    if(sign<0){
                        float dx=bed[k-1]-bed[k+1],dz=bed[k-side]-bed[k+side];
                        uv[k].y=Mathf.Clamp01(.83f*Mathf.Sqrt(dx*dx+dz*dz));
                    }
                }
            }
            water.Clear();
            water.vertices=vertices;water.uv=uv;water.colors32=colors;water.SetTriangles(indices,0);
            water.RecalculateNormals();water.RecalculateTangents();
            water.bounds=new Bounds(water.bounds.center,water.bounds.size+Vector3.up*.82f);
        }
        void Paving(Land land) {
            var verts=new List<Vector3>();var uvs=new List<Vector2>();var colors=new List<Color32>();
            var faces=new List<int>[4];
            for(int n=0;n<faces.Length;n++)faces[n]=new List<int>();
            void Patch(int x,int z,int mat,float lift,float inset) {
                int start=verts.Count;
                int tile=x+64*z;
                bool across=(x>0&&land.road[tile-1]!=0)||(x<63&&land.road[tile+1]!=0);
                for(int b=0;b<=3;b++)for(int a=0;a<=3;a++){
                    float tx=x+Mathf.Lerp(inset,1-inset,a/3f),tz=z+Mathf.Lerp(inset,1-inset,b/3f);
                    var vertex=map.At(tx,tz,lift);

                    verts.Add(vertex);uvs.Add((across?new Vector2(tz,tx):new Vector2(tx,-tz)));
                    float m=mat==0?Mathf.Lerp(.67f,1,Mathf.PerlinNoise(2*tx,2*tz)):1;
                    if(mat==0&&((a==0&&x>0&&land.road[z*64+x-1]==0)||(a==3&&x<63&&land.road[z*64+x+1]==0)||(b==0&&z>0&&land.road[(z-1)*64+x]==0)||(b==3&&z<63&&land.road[(z+1)*64+x]==0)))m*=.54f;
                    colors.Add(new Color(m,m,m,mat==0?.88f:1f));
                    if(a==3||b==3)continue;
                    int k=start+b*4+a;
                    faces[mat].AddRange(new[]{k,k+1,k+4,k+1,k+5,k+4});
                }
            }
            var fields=new HashSet<int>();
            foreach(var f in land.fields) fields.Add((int)f.z*64+(int)f.x);
            for(int i=0;i<4096;i++){
                int x=i%64,z=i/64;
                if(!land.Known(i))continue;
                if(land.road[i]!=0)Patch(x,z,land.road[i]==1?1:0,.019f,land.road[i]==1?.07f:.002f);
                else if(fields.Contains(i))Patch(x,z,2,.018f,.005f);

            }
            roads.Clear();roads.SetVertices(verts);roads.SetUVs(0,uvs);roads.SetColors(colors);roads.subMeshCount=faces.Length;
            for(int i=0;i<faces.Length;i++)roads.SetTriangles(faces[i],i);
            if(verts.Count>0){roads.RecalculateNormals();roads.RecalculateTangents();}
            road=land.road;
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
            bool changed=discovered||Different(road,land.road)||lastCount!=buildings.Length||lastFields!=land.fields.Length||lastRubble!=land.rubble.Length;
            if(land.heights?.Length==4225&&road!=null) {
                map.heights=land.heights;
                Ground();Sea();terrain.sharedMesh=ground;changed=true;
            }
            if(changed){Paving(land);lastCount=buildings.Length;lastFields=land.fields.Length;lastRubble=land.rubble.Length;}
            bool Visible(float x,float z)=>land.Known(Mathf.Clamp((int)z,0,63)*64+Mathf.Clamp((int)x,0,63));
            alive.Clear();
            foreach(var e in land.trees) {
                if(!Visible(e.x,e.z)) continue;
                alive.Add(e.id);
                if(!trees.TryGetValue(e.id,out Tree tree)){
                    string name=e.kind+(e.id%2);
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
            if(changed){Meadow(land,buildings);Beach(land,buildings);}
            Plant(land);
        }
        void Meadow(Land land,Entity[] buildings){
            batches.Clear();flowers.Clear();
            var used=new bool[4096];
            foreach(var e in buildings)for(int j=0;j<e.h;j++)for(int i=0;i<e.w;i++)used[((int)(e.z-e.h*.5f)+j)*64+(int)(e.x-e.w*.5f)+i]=true;
            foreach(var f in land.fields)used[(int)f.z*64+(int)f.x]=true;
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
            // Stable scatter per cell, independent of roads laid elsewhere.
            string[] kinds={"pasture","oats","poppies","clover"};
            for(int z=0;z<64;z+=8)for(int x=0;x<64;x+=8){
                var groups=new List<Matrix4x4>[4];
                for(int i=0;i<4;i++)groups[i]=new List<Matrix4x4>();
                random=new System.Random(7331+x+z*73);
                for(int n=0;n<960;n++){
                    float tx=x+8*Next(),tz=z+8*Next(),seed=Next(),turn=360*Next(),size=Next();
                    int i=Mathf.Min(63,(int)tz)*64+Mathf.Min(63,(int)tx);
                    if(used[i]||!land.Known(i)||land.road[i]!=0||map.ground[i]>=2||map.Height(tx,tz)<.04f)continue;
                    float lush=Mathf.PerlinNoise(tx*.213f+32,tz*.213f+11);
                    float bloom=Mathf.PerlinNoise(tx*.51f,tz*.51f+41);
                    float dry=Mathf.Max((map.climate[i]>>16)/255f,((map.climate[i]>>8)&255)/255f);
                    if(seed<dry*.96f||lush<.15f&&seed<.56f)continue;
                    int kind=bloom>.615f&&seed<.39f?(lush>.48f?2:3):lush>.568f&&seed<.6f?1:0;
                    float height=(.43f+1.13f*Mathf.SmoothStep(0,1,Mathf.InverseLerp(.22f,.82f,lush)))*(.72f+.54f*size);
                    var scale=new Vector3(.78f+size*.51f,height,.82f+size*.44f);
                    if(kind>=2)flowers.Add(map.At(tx,tz,height*.29f));
                    groups[kind].Add(root.localToWorldMatrix*Matrix4x4.TRS(map.At(tx,tz),Quaternion.Euler(0,turn,0),scale));
                }
                for(int j=0;j<4;j++)if(groups[j].Count>0)batches.Add(new Batch{center=map.At(x+4,z+4),
                    p=kit.Read(kinds[j]).parts["main"],far=kit.Read(kinds[j]+"_far").parts["main"],poses=groups[j].ToArray()});
            }
        }
        void Beach(Land land,Entity[] buildings){
            tidalPools.Clear();
            var pebbles=new List<Matrix4x4>[3];
            var reeds=new List<Matrix4x4>[3];
            for(int i=0;i<3;i++){pebbles[i]=new List<Matrix4x4>();reeds[i]=new List<Matrix4x4>();}
            for(int j=0;j<4096;j++){
                if(!land.Known(j)||land.road[j]!=0)continue;
                int x=j%64,z=j/64;
                float altitude=map.Height(x+.5f,z+.5f);
                if(altitude<-.25f){tidalPools.Add(new Vector3(x+.5f,0,-z-.5f));continue;}
                if(altitude>.21f||altitude<-.19f)continue;
                if(Array.Exists(buildings,e=>Mathf.Abs(x+.5f-e.x)<=.5f*e.w&&Mathf.Abs(z+.5f-e.z)<=.5f*e.h))continue;
                // A newly discovered inlet must leave previously visited shores intact.
                var random=Unity.Mathematics.Random.CreateFromIndex(812u+(uint)j);
                var density=Mathf.PerlinNoise(x*.38f,z*.33f);
                for(int i=0;i<8;i++){
                    var offset=random.NextFloat2();
                    var p=map.At(x+offset.x,z+offset.y);
                    if(p.y<-.09f||p.y>.105f||random.NextFloat()>density+.1f)continue;
                    bool rush=random.NextFloat()<.54f&&density>.47f&&p.y<.07f;
                    var dest=rush?reeds:pebbles;
                    float scale=rush?.83f+.44f*random.NextFloat():.37f+random.NextFloat()*random.NextFloat()*1.28f;
                    dest[j%3].Add(root.localToWorldMatrix*Matrix4x4.TRS(p,Quaternion.Euler(0,random.NextFloat()*360,0),Vector3.one*scale));
                }
            }
            for(int j=0;j<3;j++){AddBatches("pebbles"+j,pebbles[j]);AddBatches("rush"+j,reeds[j]);}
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
            for(int i=0;i<birds.GetLength(0);i++){
                var t=birds[i,0];
                if(tidalPools.Count<18){t.gameObject.SetActive(false);continue;}
                var pool=tidalPools[(i<3?1:2)*tidalPools.Count/3];
                float wave=time*(.29f+.019f*i)+1.51f*i;
                float angle=wave+.13f*Mathf.Sin(wave*2);
                var p=pool+new Vector3((6.2f+i*.64f)*Mathf.Cos(angle),3.14f+.65f*Mathf.Sin(angle*1.8f+i)+.18f*i,4.63f*Mathf.Sin(angle));
                int x=(int)p.x,z=-(int)p.z;
                bool visible=x>=0&&x<64&&z>=0&&z<64&&(known.Length==0||known[z*64+x]!=0);
                if(t.gameObject.activeSelf!=visible)t.gameObject.SetActive(visible);
                if(!visible)continue;
                var direction=new Vector3(-Mathf.Sin(angle),.08f*Mathf.Cos(angle*1.8f+i),.76f*Mathf.Cos(angle));
                t.SetLocalPositionAndRotation(p,Quaternion.LookRotation(direction)*Quaternion.Euler(0,0,16+11*Mathf.Sin(wave)));
                float stroke=Mathf.Sin(time*10+i*4)*Mathf.SmoothStep(0,1,Mathf.Sin(wave*3.4f)) * 31;
                birds[i,1].localRotation=Quaternion.Euler(0,0,-stroke);
                birds[i,2].localRotation=Quaternion.Euler(0,0,stroke);
            }
        }
        void AddBatches(string name,List<Matrix4x4> poses,bool casts=false){
            for(int i=0;i<poses.Count;i+=512)batches.Add(new Batch{p=kit.Read(name).parts["main"],casts=casts,poses=poses.GetRange(i,Math.Min(512,poses.Count-i)).ToArray()});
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
            DrawCountry(view,detail);LampLight();
            if(particles)particles.enabled=detail>=3;
            Reap(eye,rich);
            Pollinators(eye,time,detail,view.transform.forward);
            Critters(eye,time,detail);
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
                for(int slot=0;slot<part.materials.Length;slot++){
                    var rp=new RenderParams(part.materials[slot]){
                        shadowCastingMode=b.casts||b.hedge&&distance<361&&rich?ShadowCastingMode.On:ShadowCastingMode.Off,receiveShadows=true};
                    Graphics.RenderMeshInstanced(rp,part.mesh,slot,b.poses,Mathf.CeilToInt(b.poses.Length*amount));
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
        public void Dispose(){ReleaseSeason();ReleaseCountry();Object.Destroy(root.gameObject);Object.Destroy(ground);Object.Destroy(water);Object.Destroy(roads);}
    }
}

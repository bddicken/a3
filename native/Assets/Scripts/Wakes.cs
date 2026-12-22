using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using Object=UnityEngine.Object;

namespace Acre
{
    // What a ship leaves on the water. Foam, the dark water beside a hull and
    // the folds that a bow throws off are drawn from above into one field the
    // size of the map, and the sea reads it back in wake.hlsl. R is foam, G
    // shade, B and A the lean of the surface along x and z. Places are in map
    // tiles, and time is the play clock: a paused ship keeps her wake.
    sealed class Wakes : IDisposable
    {
        enum Brush { Foam,Fold,Ring,Hull }
        struct Mark {
            public Brush brush;
            public Vector2 p,v;
            public float age,life,size,spread,aspect,angle,force,phase;
        }
        const int Capacity=1792,Field=1024;
        static readonly int Wake=Shader.PropertyToID("_AcreWake");
        readonly Mark[] marks=new Mark[Capacity];
        readonly List<Mark> hulls=new List<Mark>();
        readonly System.Random rng=new System.Random(5113);
        readonly RenderTexture field;
        readonly Material brush;
        readonly Mesh mesh=new Mesh{name="Wakes"};
        readonly CommandBuffer draw=new CommandBuffer{name="Wakes"};
        readonly List<Vector3> corners=new List<Vector3>();
        readonly List<Vector4> uv=new List<Vector4>(),lean=new List<Vector4>();
        readonly List<int> indices=new List<int>();
        int live,next;
        bool dirty=true;
        public Wakes(){
            field=new RenderTexture(Field,Field,0,RenderTextureFormat.ARGBHalf,RenderTextureReadWrite.Linear){
                name="Wakes",wrapMode=TextureWrapMode.Clamp,filterMode=FilterMode.Bilinear
            };
            field.Create();
            brush=new Material(Resources.Load<Shader>("Wake"));
            mesh.MarkDynamic();
            Shader.SetGlobalTexture(Wake,field);
            Draw(0);
        }
        public void Dispose(){
            Shader.SetGlobalTexture(Wake,Texture2D.blackTexture);
            field.Release();Object.Destroy(field);Object.Destroy(brush);Object.Destroy(mesh);draw.Release();
        }
        float Rand()=>(float)rng.NextDouble();
        void Add(Mark m){
            m.phase=Rand()*31;
            marks[live<Capacity?live++:next++%Capacity]=m;
        }
        // `spread`: how much wider it has grown by the time it is gone.
        public void Foam(float x,float z,float size,float spread,float force,float life,float angle=0,float aspect=1,float vx=0,float vz=0)=>
            Add(new Mark{brush=Brush.Foam,p=new Vector2(x,z),v=new Vector2(vx,vz),size=size,spread=spread,force=force,life=life,angle=angle,aspect=aspect});
        // A ridge of water that travels along the way it faces.
        public void Fold(float x,float z,float angle,float speed,float size,float aspect,float force,float life)=>
            Add(new Mark{brush=Brush.Fold,p=new Vector2(x,z),v=new Vector2(Mathf.Sin(angle),Mathf.Cos(angle))*speed,
                size=size,spread=.4f,force=force,life=life,angle=angle,aspect=aspect});
        public void Ring(float x,float z,float size,float force,float life)=>
            Add(new Mark{brush=Brush.Ring,p=new Vector2(x,z),size=.12f,spread=size/.12f,force=force,life=life,aspect=1});
        // The shape of a hull at the waterline, for this frame alone.
        public void Hull(float x,float z,float dir,float len,float beam,float froth)=>
            hulls.Add(new Mark{brush=Brush.Hull,p=new Vector2(x,z),size=len*.5f+.7f,aspect=(beam*.5f+.7f)/(len*.5f+.7f),
                angle=dir,force=froth,phase=beam*.5f});
        void Quad(in Mark m,float size,float force){
            float sn=Mathf.Sin(m.angle),cs=Mathf.Cos(m.angle);
            // Across, and along the way it faces.
            var a=new Vector2(cs,-sn)*(size*(m.brush==Brush.Fold?1:m.aspect));
            var b=new Vector2(sn,cs)*(size*(m.brush==Brush.Fold?m.aspect:1));
            int k=corners.Count;
            for(int i=0;i<4;i++){
                float u=i==1||i==2?1:-1,v=i>1?1:-1;
                var q=m.p+a*u+b*v;
                corners.Add(new Vector3(q.x,0,q.y));
                uv.Add(new Vector4(u,v,(float)m.brush,m.phase));
                lean.Add(new Vector4(sn,-cs,force,m.brush==Brush.Hull?size:m.life>0?m.age/m.life:0));
            }
            indices.Add(k);indices.Add(k+1);indices.Add(k+2);
            indices.Add(k+2);indices.Add(k+3);indices.Add(k);
        }
        public void Draw(float step){
            if(live==0&&hulls.Count==0&&!dirty)return;
            corners.Clear();uv.Clear();lean.Clear();indices.Clear();
            for(int i=live-1;i>=0;i--){
                ref var m=ref marks[i];
                m.age+=step;
                if(m.age>=m.life){marks[i]=marks[--live];continue;}
                float t=m.age/m.life;
                m.p+=m.v*step;
                float grown=Mathf.Lerp(1,m.spread,m.brush==Brush.Ring?Mathf.Sqrt(t):t);
                // The same foam has more water to cover as it spreads.
                float thin=m.brush==Brush.Foam?1/grown:1;
                Quad(m,m.size*grown,m.force*thin*(1-t)*Mathf.Clamp01(.35f+m.age*7));
            }
            foreach(var h in hulls)Quad(h,h.size,h.force);
            hulls.Clear();
            dirty=corners.Count>0;
            draw.Clear();
            draw.SetRenderTarget(field);
            draw.ClearRenderTarget(false,true,Color.clear);
            if(dirty){
                mesh.Clear(false);
                mesh.SetVertices(corners);mesh.SetUVs(0,uv);mesh.SetUVs(1,lean);mesh.SetTriangles(indices,0,false);
                draw.DrawMesh(mesh,Matrix4x4.identity,brush,0,0);
            }
            Graphics.ExecuteCommandBuffer(draw);
        }
    }
}
